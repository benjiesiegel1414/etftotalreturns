/**
 * generate-etf-pages.js
 * ---------------------------------------------------------------
 * Builds a static scorecard page for every ETF in the Google Sheet.
 *
 *   Output:  /etf/spyi.html, /etf/schd.html, ... plus /etf/index.html
 *
 * Run:      node generate-etf-pages.js
 * ---------------------------------------------------------------
 */

const fs = require('fs');
const path = require('path');

const CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTxCiod-Cwry7E6k9Un9dgrM_ANymC36_IO_wLyNj-YDo2KI7mp_1ZzyNBnBGZOxT48QPM8TCwtsmA4/pub?gid=0&single=true&output=csv';

const OUT_DIR = path.join(__dirname, 'etf');
const SITE = 'https://etftotalreturns.com';
const NETBAR = `<!-- NETWORK BAR --><style>.etr-net{background:#071513;border-bottom:1px solid rgba(52,211,153,.14);font:600 12.5px/1.2 'Sora',system-ui,-apple-system,sans-serif;position:relative;z-index:1001}.etr-net-in{max-width:1200px;margin:0 auto;padding:7px 20px;display:flex;align-items:center;gap:8px;overflow-x:auto;scrollbar-width:none;white-space:nowrap}.etr-net-in::-webkit-scrollbar{display:none}.etr-net-in>:first-child{margin-left:auto}.etr-net-in>:last-child{margin-right:auto}.etr-net-l{text-transform:uppercase;letter-spacing:.08em;font-weight:700;color:#7d8f8a;font-size:10.5px;margin-right:4px;flex-shrink:0}.etr-net a{flex-shrink:0;display:inline-flex;align-items:center;padding:3px 10px;border:1px solid rgba(255,255,255,.16);border-radius:999px;color:#C9D3D0;text-decoration:none;transition:background .15s,color .15s,border-color .15s}.etr-net a:hover{background:#10B981;border-color:#10B981;color:#06231b}</style><div class="etr-net" role="navigation" aria-label="Our network"><div class="etr-net-in"><span class="etr-net-l">Our network</span><a href="https://topdividendetfs.com/" target="_blank" rel="noopener">TopDividendETFs.com</a><a href="https://weeklyetfs.com/" target="_blank" rel="noopener">WeeklyETFs.com</a><a href="https://monthlyetfs.com/" target="_blank" rel="noopener">MonthlyETFs.com</a><a href="https://growthetfs.com/" target="_blank" rel="noopener">GrowthETFs.com</a><a href="https://topetfs.com/" target="_blank" rel="noopener">TopETFs.com</a><a href="https://topdividendtools.com/" target="_blank" rel="noopener">TopDividendTools.com</a><a href="https://dividendprojection.com/" target="_blank" rel="noopener">DividendProjection.com</a><a href="https://everythingetfs.com/" target="_blank" rel="noopener">EverythingETFs.com</a><a href="https://everystocktool.com/" target="_blank" rel="noopener">EveryStockTool.com</a></div></div><!-- /NETWORK BAR -->`;
const SC_VER = '20261205';
let TDE_ETFS = new Set();


/* ═══════════════════════════════════════════════════════════════
   MATCHUP TICKERS
   Only tickers listed here will get /vs/ links generated, so we
   never link to a matchup page that doesn't exist.
   Add tickers here as you add matchup pages in /vs/.
   ═══════════════════════════════════════════════════════════════ */
const VS_TICKERS = [
  'SCHD','VYM','VIG','DGRO','VOO','SPY','JEPI','JEPQ','QYLD','XYLD',
  'RYLD','SPYI','QQQI','DIVO','GPIX','GPIQ','SCHY','HDV','DVY','SDY',
  'NOBL','FDVV','SPHD','JEPY','QQQ','VTI','DGRW','PEY','SPYD'
];

/* ═══════════════════════════════════════════════════════════════
   PROMO SLOT
   House promo for TopDividendETFsPRO.com. Turned OFF while the site has
   a paid sponsor (see SPONSOR BANNER below).
   ═══════════════════════════════════════════════════════════════ */
const PROMO = {
  enabled: false,
  href: 'https://TopDividendETFsPRO.com'
};

/* ═══════════════════════════════════════════════════════════════
   SPONSOR BANNER
   Tuttle Capital Income Blast ETFs sponsors ETFTotalReturns.com
   (3 months from Oct 23, 2026). One banner at the top and one at the
   bottom of every page, with a "Sponsored By" line linking out.
   ═══════════════════════════════════════════════════════════════ */
const SPONSOR_URL = 'https://www.incomeblastetfs.com/';
function sponsorBannerHtml(pos) {
  return `<!-- SPONSOR: Tuttle Capital Income Blast ETFs (${pos.toUpperCase()}) -->
<div class="sponsor-banner" style="width:90%;max-width:1000px;margin:20px auto;display:flex;flex-direction:column;align-items:center;gap:6px;">
  <a href="${SPONSOR_URL}" target="_blank" rel="noopener sponsored" style="display:block;max-width:100%;"><img src="/Income_Blast_Banner_1456x180-rev.png" alt="Tuttle Capital Income Blast ETFs. Visit IncomeBlastETFs.com" width="1456" height="180" loading="${pos === 'top' ? 'eager' : 'lazy'}" style="display:block;width:auto;height:auto;max-width:100%;"></a>
  <small style="color:#9CA3AF;font-size:12px;font-weight:600;">Sponsored By <a href="${SPONSOR_URL}" target="_blank" rel="noopener sponsored" style="color:#9CA3AF;text-decoration:underline;">IncomeBlastETFs.com</a></small>
</div>`;
}

/* ───────────────────────────── helpers ───────────────────────── */

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function num(v) {
  if (v === undefined || v === null) return NaN;
  const n = parseFloat(String(v).replace(/[%$,\s]/g, ''));
  return isNaN(n) ? NaN : n;
}

function esc(s) {
  return String(s === undefined || s === null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function slug(sym) {
  return String(sym).toLowerCase().replace(/[^a-z0-9]/g, '');
}

function yearsSince(inceptionStr) {
  if (!inceptionStr || inceptionStr === 'N/A') return NaN;
  const p = String(inceptionStr).trim().split('/');
  if (p.length !== 3) return NaN;
  const d = new Date(parseInt(p[2], 10), parseInt(p[0], 10) - 1, parseInt(p[1], 10));
  if (isNaN(d.getTime())) return NaN;
  const yrs = (Date.now() - d.getTime()) / (1000 * 60 * 60 * 24 * 365.25);
  return yrs > 0 ? yrs : NaN;
}

function annualizedFrom(totalReturn, inceptionStr) {
  const t = num(totalReturn);
  const yrs = yearsSince(inceptionStr);
  if (isNaN(t) || isNaN(yrs)) return NaN;
  return (Math.pow(1 + t / 100, 1 / yrs) - 1) * 100;
}

function fmtAum(v) {
  const n = num(v); if (isNaN(n)) return (v || '').trim();
  const m = /b/i.test(v) ? n * 1000 : n; // sheet is in millions (e.g. 123445M)
  return m >= 1000 ? '$' + (m / 1000).toFixed(1) + 'B' : '$' + Math.round(m) + 'M';
}

function fmtPct(v, dp = 2) {
  return isNaN(v) ? 'N/A' : v.toFixed(dp) + '%';
}

/* ───────────────────────── scoring model ─────────────────────── */
/*
   Three components, 100 points total. The model deliberately
   rewards funds whose annualized return exceeds their yield —
   that's the whole thesis of the site.
*/
function scoreReturn(a) {
  if (isNaN(a)) return 0;
  if (a >= 20) return 50;
  if (a >= 15) return 45;
  if (a >= 12) return 40;
  if (a >= 10) return 35;
  if (a >= 8) return 29;
  if (a >= 6) return 23;
  if (a >= 4) return 17;
  if (a >= 2) return 11;
  if (a > 0) return 5;
  return 0;
}

function scoreTotal(t) {
  if (isNaN(t)) return 0;
  if (t >= 200) return 25;
  if (t >= 120) return 22;
  if (t >= 70) return 19;
  if (t >= 40) return 16;
  if (t >= 20) return 13;
  if (t >= 10) return 10;
  if (t >= 5) return 7;
  if (t > 0) return 4;
  return 0;
}

function scoreSustain(a, y) {
  if (isNaN(a)) return 0;
  if (isNaN(y) || y <= 0) return 12;
  const ratio = a / y;
  if (ratio >= 1.5) return 25;
  if (ratio >= 1.2) return 22;
  if (ratio >= 1.0) return 18;
  if (ratio >= 0.8) return 13;
  if (ratio >= 0.6) return 8;
  if (ratio >= 0.4) return 4;
  return 0;
}

function gradeFor(score) {
  if (score >= 90) return { letter: 'A+', tone: 'elite' };
  if (score >= 82) return { letter: 'A',  tone: 'elite' };
  if (score >= 75) return { letter: 'A-', tone: 'strong' };
  if (score >= 68) return { letter: 'B+', tone: 'strong' };
  if (score >= 60) return { letter: 'B',  tone: 'strong' };
  if (score >= 53) return { letter: 'B-', tone: 'fair' };
  if (score >= 46) return { letter: 'C+', tone: 'fair' };
  if (score >= 38) return { letter: 'C',  tone: 'fair' };
  if (score >= 30) return { letter: 'C-', tone: 'weak' };
  if (score >= 22) return { letter: 'D',  tone: 'weak' };
  return { letter: 'F', tone: 'weak' };
}

function verdictFor(e) {
  const a = e.annual, y = e.yieldNum;
  if (isNaN(a)) return 'Not enough history to judge this fund on total return yet.';
  if (!isNaN(y) && y > 0 && a >= y * 1.2) {
    return 'Total return is comfortably ahead of the distribution rate — this fund has been growing capital while paying you.';
  }
  if (!isNaN(y) && y > 0 && a >= y) {
    return 'Total return edges out the distribution rate. The income has not been coming out of your principal.';
  }
  if (!isNaN(y) && y > 0 && a > 0) {
    return 'The distribution rate is higher than the annualized total return — part of that yield is being funded by NAV decay.';
  }
  if (a > 0) return 'Positive total return since inception.';
  return 'Negative total return since inception. The headline yield has not made investors whole.';
}

/* ───────────────────────── shared chrome ─────────────────────── */

const STYLES = `
    *{margin:0;padding:0;box-sizing:border-box}
    :root{--dark-bg:#0A1F1E;--surface-dark:#0F2A28;--surface-light:#152D2A;--green-primary:#10B981;--green-light:#34D399;--green-dark:#059669;--white:#fff;--text-primary:#fff;--text-secondary:#E5E7EB;--text-muted:#9CA3AF;--border-color:rgba(16,185,129,.2);--border-light:rgba(16,185,129,.15);--danger:#EF4444;--accent-gold:#F59E0B}
    html,body{margin:0;padding:0;overflow-x:hidden}
    body{font-family:'Sora',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:linear-gradient(135deg,var(--dark-bg) 0%,var(--surface-dark) 50%,var(--dark-bg) 100%);background-attachment:fixed;color:var(--text-primary);display:flex;flex-direction:column;min-height:100vh;line-height:1.6}
    body::before{content:'';position:fixed;inset:0;background:radial-gradient(circle at 20% 50%,rgba(16,185,129,.08) 0%,transparent 50%),radial-gradient(circle at 80% 80%,rgba(16,185,129,.05) 0%,transparent 50%);pointer-events:none;z-index:0}
    .container{width:100%;max-width:1200px;margin:0 auto;padding:0 32px;position:relative;z-index:1}
    a{color:inherit}
    header{position:sticky;top:0;z-index:1000;background:rgba(10,31,30,.9);backdrop-filter:blur(20px);border-bottom:1px solid var(--border-color);padding:16px 0;box-shadow:0 8px 32px rgba(0,0,0,.4)}
    .header-content{display:flex;justify-content:space-between;align-items:center;gap:16px}
    .header-buttons{display:flex;gap:12px;align-items:center}
    .logo{font-size:20px;font-weight:800;letter-spacing:-.5px;background:linear-gradient(135deg,var(--green-light),var(--green-primary));-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;text-decoration:none}
    .compare-btn{padding:10px 20px;background:linear-gradient(135deg,var(--green-primary),var(--green-light));color:var(--dark-bg);font-weight:800;font-size:14px;text-decoration:none;border-radius:8px;box-shadow:0 0 20px rgba(16,185,129,.4);white-space:nowrap;transition:all .3s}
    .compare-btn:hover{transform:translateY(-2px);box-shadow:0 0 35px rgba(16,185,129,.6)}
    .matchups-btn{padding:10px 20px;background:transparent;color:var(--green-light);font-weight:800;font-size:14px;text-decoration:none;border-radius:8px;border:1.5px solid var(--green-primary);white-space:nowrap;transition:all .3s}
    .matchups-btn:hover{transform:translateY(-2px);background:rgba(16,185,129,.1)}
    .premium-btn{padding:10px 20px;background:linear-gradient(135deg,#F59E0B,#FBBF24);color:var(--dark-bg);font-weight:800;font-size:14px;text-decoration:none;border-radius:8px;box-shadow:0 0 20px rgba(245,158,11,.4);white-space:nowrap;transition:all .3s}
    .premium-btn:hover{transform:translateY(-2px);box-shadow:0 0 35px rgba(245,158,11,.6)}
    .pro-bar{width:90%;max-width:1000px;margin:24px auto 32px;padding:18px 24px;display:flex;align-items:center;justify-content:space-between;gap:20px;background:linear-gradient(135deg,rgba(245,158,11,.12),rgba(16,185,129,.05));border:1.5px solid rgba(245,158,11,.3);border-radius:14px;text-decoration:none;color:var(--text-primary);transition:all .3s}
    .pro-bar:hover{border-color:var(--accent-gold);box-shadow:0 8px 32px rgba(245,158,11,.18);transform:translateY(-2px)}
    .pro-bar-left{display:flex;align-items:center;gap:16px;min-width:0}
    .pro-badge{flex-shrink:0;background:var(--accent-gold);color:var(--dark-bg);font-size:11px;font-weight:900;letter-spacing:1.5px;padding:5px 12px;border-radius:20px}
    .pro-bar-copy strong{display:block;font-size:16px;font-weight:800;color:var(--accent-gold);line-height:1.3;margin-bottom:3px}
    .pro-bar-copy span{display:block;font-size:13.5px;color:var(--text-secondary);line-height:1.45}
    .pro-bar-cta{flex-shrink:0;padding:11px 22px;background:linear-gradient(135deg,#F59E0B,#FBBF24);color:var(--dark-bg);font-weight:800;font-size:14px;border-radius:10px;white-space:nowrap;box-shadow:0 0 20px rgba(245,158,11,.35);transition:all .3s}
    .pro-bar:hover .pro-bar-cta{box-shadow:0 0 32px rgba(245,158,11,.55)}
    .pro-card-promo{width:90%;max-width:1000px;margin:24px auto 32px;padding:34px 28px;display:block;text-align:center;background:linear-gradient(135deg,rgba(245,158,11,.1),rgba(16,185,129,.05));border:1.5px solid rgba(245,158,11,.3);border-radius:14px;text-decoration:none;color:var(--text-primary);transition:all .3s}
    .pro-card-promo:hover{border-color:var(--accent-gold);box-shadow:0 8px 32px rgba(245,158,11,.18);transform:translateY(-3px)}
    .pro-card-promo h3{font-size:24px;font-weight:800;margin:14px 0 10px;line-height:1.25;color:#FBBF24}
    .pro-card-promo p{font-size:14px;color:var(--text-secondary);max-width:620px;margin:0 auto 20px;line-height:1.6}
    .pro-chips{display:flex;flex-wrap:wrap;gap:9px;justify-content:center;margin-bottom:24px}
    .pro-chips span{padding:8px 15px;background:var(--surface-dark);border:1px solid rgba(245,158,11,.25);border-radius:999px;color:#FBBF24;font-family:'JetBrains Mono',monospace;font-size:12.5px;font-weight:700}
    .pro-card-cta{display:inline-block;padding:13px 30px;background:linear-gradient(135deg,#F59E0B,#FBBF24);color:var(--dark-bg);font-weight:800;font-size:15px;border-radius:10px;box-shadow:0 0 24px rgba(245,158,11,.4);transition:all .3s}
    .pro-card-promo:hover .pro-card-cta{box-shadow:0 0 38px rgba(245,158,11,.6)}
    @media (max-width:760px){.pro-bar,.pro-card-promo{width:100%;max-width:none;margin:16px auto 24px}.pro-bar{flex-direction:column;align-items:stretch;text-align:center;gap:14px;padding:18px}.pro-bar-left{flex-direction:column;gap:10px}.pro-bar-cta{text-align:center}.pro-card-promo{padding:26px 18px}.pro-card-promo h3{font-size:19px}.pro-chips span{font-size:11.5px;padding:7px 12px}}
    .crumbs{padding:20px 0 0;font-size:13px;color:var(--text-muted)}
    .crumbs a{color:var(--green-light);text-decoration:none}
    .crumbs a:hover{text-decoration:underline}
    .scorecard-hero{display:grid;grid-template-columns:auto 1fr;gap:32px;align-items:center;padding:32px 0 8px}
    .grade-orb{width:150px;height:150px;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:900;border:4px solid;position:relative}
    .grade-orb .letter{font-size:56px;line-height:1;letter-spacing:-2px}
    .grade-orb .out-of{font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;opacity:.85;margin-top:6px}
    .tone-elite{border-color:var(--green-primary);color:var(--green-light);background:radial-gradient(circle,rgba(16,185,129,.22),rgba(16,185,129,.05));box-shadow:0 0 50px rgba(16,185,129,.35)}
    .tone-strong{border-color:var(--green-dark);color:var(--green-light);background:radial-gradient(circle,rgba(16,185,129,.14),rgba(16,185,129,.03));box-shadow:0 0 40px rgba(16,185,129,.22)}
    .tone-fair{border-color:var(--accent-gold);color:var(--accent-gold);background:radial-gradient(circle,rgba(245,158,11,.14),rgba(245,158,11,.03));box-shadow:0 0 40px rgba(245,158,11,.22)}
    .tone-weak{border-color:var(--danger);color:var(--danger);background:radial-gradient(circle,rgba(239,68,68,.14),rgba(239,68,68,.03));box-shadow:0 0 40px rgba(239,68,68,.22)}
    .ticker-line{font-family:'JetBrains Mono',monospace;font-size:clamp(38px,6vw,60px);font-weight:900;letter-spacing:-1px;line-height:1;background:linear-gradient(135deg,var(--green-light),var(--white));-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text}
    .fund-name{font-size:18px;color:var(--text-secondary);margin-top:8px;font-weight:500}
    .verdict{margin-top:16px;padding:14px 18px;border-left:3px solid var(--green-primary);background:rgba(16,185,129,.07);border-radius:0 10px 10px 0;font-size:15px;color:var(--text-secondary)}
    .metrics-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:16px;margin:36px 0 8px}
    .metric{background:linear-gradient(135deg,rgba(16,185,129,.08),rgba(16,185,129,.03));border:1px solid var(--border-color);border-radius:14px;padding:20px 18px;text-align:center}
    .metric .lbl{font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:var(--text-muted);font-weight:700;margin-bottom:10px}
    .metric .val{font-family:'JetBrains Mono',monospace;font-size:26px;font-weight:900;line-height:1.1}
    .metric .sub{font-size:11px;color:var(--text-muted);margin-top:6px}
    .pos{color:var(--green-light)}.neg{color:var(--danger)}.neutral{color:var(--white)}.gold{color:var(--accent-gold)}
    .section{margin:56px 0}
    .sec-title{font-size:24px;font-weight:800;margin-bottom:8px;display:flex;align-items:center;gap:10px}
    .sec-sub{color:var(--text-muted);font-size:14px;margin-bottom:24px;max-width:720px}
    .panel{background:linear-gradient(135deg,rgba(16,185,129,.06),rgba(16,185,129,.02));border:1px solid var(--border-color);border-radius:16px;padding:28px}
    .bar-row{margin-bottom:22px}
    .bar-row:last-child{margin-bottom:0}
    .bar-head{display:flex;justify-content:space-between;font-size:13px;font-weight:700;margin-bottom:8px}
    .bar-head .pts{font-family:'JetBrains Mono',monospace;color:var(--green-light)}
    .bar-track{height:10px;background:rgba(255,255,255,.07);border-radius:999px;overflow:hidden}
    .bar-fill{height:100%;border-radius:999px;background:linear-gradient(90deg,var(--green-dark),var(--green-light))}
    .bar-note{font-size:12px;color:var(--text-muted);margin-top:7px}
    .calc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:18px;margin-bottom:26px}
    .calc-field label{display:block;font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:var(--text-muted);font-weight:700;margin-bottom:9px}
    .calc-field input,.calc-field select{width:100%;padding:13px 15px;background:var(--surface-dark);border:1.5px solid var(--border-light);color:var(--text-primary);border-radius:10px;font-family:'JetBrains Mono',monospace;font-size:16px;outline:none;transition:all .3s}
    .calc-field input:focus,.calc-field select:focus{border-color:var(--green-primary);box-shadow:0 0 0 3px rgba(16,185,129,.15)}
    .calc-out{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:14px}
    .calc-cell{background:rgba(16,185,129,.08);border:1px solid var(--border-color);border-radius:12px;padding:18px 14px;text-align:center}
    .calc-cell .k{font-size:10.5px;letter-spacing:1.1px;text-transform:uppercase;color:var(--text-muted);font-weight:700;margin-bottom:9px}
    .calc-cell .v{font-family:'JetBrains Mono',monospace;font-size:22px;font-weight:900;color:var(--green-light)}
    .calc-disclaim{margin-top:18px;font-size:12px;color:var(--text-muted);line-height:1.6}
    .vs-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(215px,1fr));gap:12px}
    .vs-card{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:15px 17px;background:var(--surface-dark);border:1px solid var(--border-color);border-radius:12px;text-decoration:none;transition:all .25s}
    .vs-card:hover{border-color:var(--green-primary);background:rgba(16,185,129,.1);transform:translateY(-3px)}
    .vs-card .pair{font-family:'JetBrains Mono',monospace;font-weight:800;font-size:13.5px;color:var(--green-light)}
    .vs-card .go{color:var(--text-muted);font-size:15px}
    .peer-table{width:100%;border-collapse:collapse;font-size:15px}
    .peer-table th{text-align:left;padding:14px 12px;font-size:11.5px;letter-spacing:.9px;text-transform:uppercase;color:var(--green-light);font-weight:700;border-bottom:2px solid var(--border-color)}
    .peer-table th.c,.peer-table td.c{text-align:center}
    .peer-table td{padding:13px 12px;border-bottom:1px solid rgba(16,185,129,.1)}
    .peer-table tr:last-child td{border-bottom:none}
    .peer-table tbody tr{transition:background .25s;cursor:pointer}
    .peer-table tbody tr:hover{background:rgba(16,185,129,.08)}
    .peer-table a{text-decoration:none;font-family:'JetBrains Mono',monospace;font-weight:900;color:var(--white)}
    .peer-table tbody tr:hover a{color:var(--green-light)}
    .peer-name{color:var(--text-secondary);font-size:13.5px}
    .az-wrap{display:flex;flex-wrap:wrap;gap:8px}
    .az-chip{padding:8px 14px;background:var(--surface-dark);border:1px solid var(--border-light);border-radius:999px;font-family:'JetBrains Mono',monospace;font-weight:700;font-size:12.5px;color:var(--green-light);text-decoration:none;transition:all .2s}
    .az-chip:hover{border-color:var(--green-primary);background:rgba(16,185,129,.12);transform:translateY(-2px)}
    .faq-item{border-bottom:1px solid var(--border-light);padding:20px 0}
    .faq-item:last-child{border-bottom:none}
    .faq-q{font-weight:800;font-size:16px;margin-bottom:9px;color:var(--white)}
    .faq-a{color:var(--text-secondary);font-size:14.5px;line-height:1.7}
    .site-cards-grid{display:grid;grid-template-columns:1fr;gap:16px}
    @media(min-width:640px){.site-cards-grid{grid-template-columns:repeat(2,1fr)}}
    @media(min-width:1024px){.site-cards-grid{grid-template-columns:repeat(auto-fit,minmax(240px,1fr))}}
    .network-card{background:linear-gradient(135deg,rgba(16,185,129,.08),rgba(16,185,129,.04));border:1.5px solid var(--border-color);border-radius:14px;padding:22px 18px;text-decoration:none;color:var(--text-primary);display:flex;flex-direction:column;align-items:center;text-align:center;transition:all .3s}
    .network-card:hover{border-color:var(--green-primary);transform:translateY(-4px);box-shadow:0 8px 32px rgba(16,185,129,.2)}
    .network-card.pro-card{background:linear-gradient(135deg,rgba(245,158,11,.1),rgba(245,158,11,.05));border-color:rgba(245,158,11,.3)}
    .network-card.pro-card:hover{border-color:var(--accent-gold)}
    .card-icon{font-size:30px;margin-bottom:10px}
    .card-name{font-weight:800;font-size:14.5px;color:var(--green-light);margin-bottom:7px}
    .network-card.pro-card .card-name{color:var(--accent-gold)}
    .card-desc{font-size:12.5px;color:var(--text-secondary);line-height:1.5;flex:1}
    footer{background:linear-gradient(135deg,rgba(16,185,129,.08),rgba(16,185,129,.04));border-top:1px solid var(--border-color);padding:50px 0 30px;margin-top:auto}
    .footer-content{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:26px}
    .footer-links{display:flex;gap:22px;flex-wrap:wrap}
    .footer-links a{color:var(--text-secondary);text-decoration:none;font-size:13.5px}
    .footer-links a:hover{color:var(--green-light)}
    .footer-disclaimer{font-size:12.5px;color:var(--text-muted);max-width:640px;line-height:1.55}
    .footer-copyright{color:var(--text-muted);font-size:12.5px;white-space:nowrap}
    @media(max-width:820px){
      .container{padding:0 16px}
      .header-content{flex-direction:column;gap:8px}
      .header-buttons{width:100%;flex-direction:column;gap:8px}
      .compare-btn,.matchups-btn,.premium-btn{width:100%;text-align:center;font-size:12px;padding:9px 14px}
      .scorecard-hero{grid-template-columns:1fr;justify-items:center;text-align:center;gap:20px}
      .grade-orb{width:120px;height:120px}
      .grade-orb .letter{font-size:44px}
      .verdict{text-align:left}
      .peer-table{font-size:13.5px}
      .peer-table th,.peer-table td{padding:11px 8px}
      .footer-content{flex-direction:column;text-align:center}
    }

/* ===== PRO DISPLAY AD (high-visibility) ===== */
.pro-ad{position:relative;overflow:hidden;width:90%;max-width:1000px;margin:26px auto 34px;display:grid;grid-template-columns:1.25fr 1fr auto;gap:22px;align-items:center;padding:22px 24px;border-radius:18px;text-decoration:none;color:#0A1F1E;background:linear-gradient(120deg,#FDE68A 0%,#FBBF24 38%,#F59E0B 100%);border:2px solid #FCD34D;box-shadow:0 10px 40px rgba(245,158,11,.35),0 0 0 1px rgba(0,0,0,.15) inset;transition:transform .25s ease,box-shadow .25s ease;font-family:inherit}
.pro-ad:hover{transform:translateY(-3px);box-shadow:0 16px 52px rgba(245,158,11,.55)}
.pro-ad::after{content:"";position:absolute;top:0;left:-60%;width:40%;height:100%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.55),transparent);transform:skewX(-18deg);animation:paShine 4.5s ease-in-out infinite;pointer-events:none}
@keyframes paShine{0%,55%{left:-60%}100%{left:130%}}
.pa-kicker{display:flex;align-items:center;gap:10px;font-size:12px;font-weight:800;letter-spacing:1.4px;text-transform:uppercase;color:#7C2D12;margin-bottom:8px}
.pa-badge{background:#0A1F1E;color:#FBBF24;font-size:12px;font-weight:900;letter-spacing:2px;padding:5px 11px;border-radius:7px}
.pa-head{font-size:24px;line-height:1.2;font-weight:900;margin:0 0 10px;color:#0A1F1E}
.pa-list{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:5px 16px;font-size:14px;font-weight:700;color:#1F2937}
.pa-list li::before{content:"✓";display:inline-block;width:18px;height:18px;line-height:18px;text-align:center;margin-right:7px;border-radius:50%;background:#0A1F1E;color:#FBBF24;font-size:11px;font-weight:900}
.pa-preview{background:#0A1F1E;border-radius:12px;padding:12px 12px 10px;box-shadow:0 6px 18px rgba(0,0,0,.3);font-family:'JetBrains Mono',ui-monospace,monospace;font-size:11.5px;color:#E5E7EB}
.pa-row{display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:8px;align-items:center;padding:6px 4px;border-bottom:1px solid rgba(16,185,129,.18)}
.pa-row:last-of-type{border-bottom:0}
.pa-row.pa-th{color:#FBBF24;font-weight:800;font-size:10px;letter-spacing:.8px;text-transform:uppercase}
.pa-row b{color:#34D399;font-weight:800}
.pa-lock{height:11px;border-radius:4px;background:linear-gradient(90deg,rgba(251,191,36,.55),rgba(251,191,36,.18));filter:blur(1.5px)}
.pa-note{margin-top:8px;text-align:center;font-family:inherit;font-size:11px;font-weight:700;color:#FBBF24}
.pa-cta-col{display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center}
.pa-cta{display:inline-block;background:#0A1F1E;color:#FBBF24;font-size:17px;font-weight:900;padding:15px 24px;border-radius:12px;white-space:nowrap;box-shadow:0 6px 18px rgba(0,0,0,.3);animation:paPulse 2.4s ease-in-out infinite}
.pro-ad:hover .pa-cta{background:#000;color:#FDE68A}
@keyframes paPulse{0%,100%{box-shadow:0 6px 18px rgba(0,0,0,.3),0 0 0 0 rgba(10,31,30,.45)}50%{box-shadow:0 6px 18px rgba(0,0,0,.3),0 0 0 9px rgba(10,31,30,0)}}
.pa-price{font-size:12.5px;font-weight:800;color:#0A1F1E}
.pa-sub{font-size:11.5px;font-weight:700;color:#7C2D12}
@media (max-width:900px){.pro-ad{grid-template-columns:1fr auto}.pa-preview{display:none}}
@media (max-width:640px){.pro-ad{width:100%;grid-template-columns:1fr;gap:16px;padding:20px 18px;margin:16px auto 24px;text-align:left}.pa-head{font-size:21px}.pa-list{font-size:13px}.pa-cta-col{align-items:stretch}.pa-cta{text-align:center}}
@media (prefers-reduced-motion:reduce){.pro-ad::after,.pa-cta{animation:none}}
`;

function headerHtml() {
  return `<header>
    <div class="container">
      <div class="header-content">
        <a href="/" class="logo">📈 ETF Total Returns</a>
        <div class="header-buttons">
          <a href="/vs/" class="matchups-btn">🥊 ETF Matchups</a>
          <a href="/compare" class="compare-btn">⚖️ Compare ETFs</a>
          <a href="https://TopDividendETFsPRO.com" target="_blank" rel="noopener" class="premium-btn">🌟 Premium</a>
        </div>
      </div>
    </div>
  </header>`;
}

function proBarHtml() {
  if (!PROMO.enabled) return '';
  return `<a href="https://topdividendetfspro.com/?utm_source=etftotalreturns&amp;utm_medium=display&amp;utm_campaign=pro_ad&amp;utm_content=etf_page" target="_blank" rel="noopener" class="pro-ad" onclick="window.gtag&amp;&amp;gtag('event','pro_ad_click',{placement:'etf_page'})">
  <div class="pa-left">
    <div class="pa-kicker"><span class="pa-badge">PRO</span>Top Dividend ETFs PRO</div>
    <div class="pa-head">Total return is only half the story.</div>
    <ul class="pa-list">
      <li>Tax grades</li><li>Expense ratios</li>
      <li>Price decay</li><li>Payout frequency</li>
    </ul>
  </div>
  <div class="pa-preview" aria-hidden="true">
    <div class="pa-row pa-th"><span>ETF</span><span>Tax</span><span>Expense</span><span>Decay</span></div>
    <div class="pa-row"><b>SCHD</b><i class="pa-lock"></i><i class="pa-lock"></i><i class="pa-lock"></i></div>
    <div class="pa-row"><b>JEPI</b><i class="pa-lock"></i><i class="pa-lock"></i><i class="pa-lock"></i></div>
    <div class="pa-row"><b>QQQI</b><i class="pa-lock"></i><i class="pa-lock"></i><i class="pa-lock"></i></div>
    <div class="pa-note">&#128274; 100+ dividend ETFs, updated daily</div>
  </div>
  <div class="pa-cta-col">
    <span class="pa-cta">Unlock PRO &rarr;</span>
    <span class="pa-price">From $12.95/mo</span>
    <span class="pa-sub">Cancel anytime</span>
  </div>
</a>`;
}

function proCardHtml() {
  if (!PROMO.enabled) return '';
  return `<a href="${PROMO.href}" target="_blank" rel="noopener" class="pro-card-promo">
  <span class="pro-badge">PRO</span>
  <h3>The full ETF terminal, updated every day</h3>
  <p>This page gives you yields and total returns. TopDividendETFsPRO.com gives you everything else &mdash; the data set behind the whole network, in one filterable, sortable terminal.</p>
  <div class="pro-chips">
    <span>Dividend Yield</span><span>Total Return</span><span>Tax Treatment</span><span>AUM</span>
    <span>Inception Date</span><span>Price Decay</span><span>Advanced Filtering</span><span>Daily Updates</span>
  </div>
  <span class="pro-card-cta">Explore PRO &rarr;</span>
</a>`;
}

function networkHtml() {
  return `<section class="section">
    <h2 class="sec-title">🌐 More Dividend Research</h2>
    <p class="sec-sub">Built by dividend investors. For dividend investors.</p>
    <div class="site-cards-grid">
      <a href="https://topdividendetfs.com" target="_blank" rel="noopener" class="network-card">
        <div class="card-icon">📊</div><div class="card-name">TopDividendETFs.com</div>
        <div class="card-desc">Rankings of the top dividend ETFs by yield, growth, and reliability.</div>
      </a>
      <a href="https://weeklyetfs.com" target="_blank" rel="noopener" class="network-card">
        <div class="card-icon">📅</div><div class="card-name">WeeklyETFs.com</div>
        <div class="card-desc">Every ETF that pays a dividend each and every week.</div>
      </a>
      <a href="https://monthlyetfs.com" target="_blank" rel="noopener" class="network-card">
        <div class="card-icon">📆</div><div class="card-name">MonthlyETFs.com</div>
        <div class="card-desc">Match your dividend income to your monthly bills.</div>
      </a>
      <a href="https://topdividendtools.com" target="_blank" rel="noopener" class="network-card">
        <div class="card-icon">🛠️</div><div class="card-name">TopDividendTools.com</div>
        <div class="card-desc">Free calculators, screeners, and planning tools.</div>
      </a>
      <a href="https://topdividendetfspro.com" target="_blank" rel="noopener" class="network-card pro-card">
        <div class="card-icon">⭐</div><div class="card-name">TopDividendETFsPro.com</div>
        <div class="card-desc">Deep data, advanced filters, tax grades, daily pro insights.</div>
      </a>
    </div>
  </section>`;
}

function footerHtml() {
  return `<footer>
    <div class="container">
      <div class="footer-content">
        <div class="footer-links">
          <a href="/">Home</a>
          <a href="/etf/">All ETFs</a>
          <a href="/vs/">ETF Comparisons</a>
          <a href="/terms">Terms of Use</a>
          <a href="/privacy">Privacy Policy</a>
          <a href="/faq">FAQ</a>
          <a href="/disclaimer">Disclaimer</a>
                    <a href="/advertise">Advertise</a>
        </div>
        <div class="footer-disclaimer">
          This site is 100% free and for entertainment purposes only. All data is curated from public sources and may be inaccurate or delayed. Not financial advice. Past performance does not guarantee future results.
        </div>
        <p class="footer-copyright">© ${new Date().getFullYear()} ETF Total Returns. All rights reserved.</p>
      </div>
    </div>
  </footer>`;
}

/* ───────────────── market data (Yahoo Finance, cached) ───────────────── */

const DATA_DIR = path.join(__dirname, 'data', 'etf');
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; ETFTotalReturns/1.0)' };

async function fetchYahoo(sym) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?period1=0&period2=9999999999&interval=1d&events=div`;
  for (let t = 1; t <= 3; t++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      const res = j && j.chart && j.chart.result && j.chart.result[0];
      if (!res || !res.timestamp) throw new Error('no data');
      const q = res.indicators.quote[0].close, a = res.indicators.adjclose ? res.indicators.adjclose[0].adjclose : q;
      const p = [];
      res.timestamp.forEach((ts, i) => {
        if (q[i] == null || a[i] == null) return;
        const d = new Date(ts * 1000).toISOString().slice(0, 10);
        if (p.length && p[p.length - 1][0] === d) p.pop();
        p.push([d, +q[i].toFixed(4), +a[i].toFixed(5)]);
      });
      const dv = Object.values((res.events && res.events.dividends) || {})
        .map(x => [new Date(x.date * 1000).toISOString().slice(0, 10), +x.amount.toFixed(6)])
        .sort((x, y) => x[0].localeCompare(y[0]));
      if (p.length < 5) throw new Error('too few rows');
      return { p, d: dv };
    } catch (err) {
      if (t === 3) { console.log(`  Yahoo ${sym}: ${err.message}`); return null; }
      await new Promise(r => setTimeout(r, 1500 * t));
    }
  }
}

async function loadMarketData(symbols) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const out = {};
  let fresh = 0, cached = 0;
  const queue = symbols.slice();
  async function worker() {
    while (queue.length) {
      const sym = queue.shift(), file = path.join(DATA_DIR, slug(sym) + '.json');
      const got = await fetchYahoo(sym);
      if (got) { fs.writeFileSync(file, JSON.stringify(got)); out[sym] = got; fresh++; }
      else if (fs.existsSync(file)) { try { out[sym] = JSON.parse(fs.readFileSync(file, 'utf8')); cached++; } catch (e) {} }
      await new Promise(r => setTimeout(r, 200));
    }
  }
  await Promise.all(Array.from({ length: 5 }, worker));
  console.log(`Market data: ${fresh} fresh, ${cached} from cache, ${symbols.length - fresh - cached} missing`);
  return out;
}

const PER_YEAR = { weekly: 52, monthly: 12, quarterly: 4, 'semi-annually': 2, 'semi-annual': 2, semiannual: 2, annually: 1, annual: 1 };

function computeStats(D, B, freq) {
  if (!D || !D.p || D.p.length < 5) return null;
  const P = D.p.map(r => ({ d: r[0], c: r[1], a: r[2] }));
  const last = P[P.length - 1], prev = P[P.length - 2];
  const dt = s => new Date(s + 'T12:00:00Z');
  const back = days => { const t = dt(last.d); t.setUTCDate(t.getUTCDate() - days); return t.toISOString().slice(0, 10); };
  const at = s => { let lo = 0, hi = P.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (P[m].d <= s) lo = m; else hi = m - 1; } return P[lo]; };
  const BM = B && B.p ? new Map(B.p.map(r => [r[0], r[2]])) : new Map();
  const bAt = s => { if (!B || !B.p) return null; let v = null; for (let i = B.p.length - 1; i >= 0; i--) { if (B.p[i][0] <= s) { v = B.p[i][2]; break; } } return v; };
  const bLast = B && B.p ? B.p[B.p.length - 1][2] : null;
  const y1 = P.filter(p => p.d >= back(365));
  const hi = Math.max(...y1.map(p => p.c)), lo = Math.min(...y1.map(p => p.c));
  const DV = (D.d || []).map(x => ({ d: x[0], x: x[1] }));
  const ttm = DV.filter(x => x.d > back(365)).reduce((s, x) => s + x.x, 0);
  const yrs = (dt(last.d) - dt(P[0].d)) / 31557600000;
  const first = P[0];
  const trInc = (last.a / first.a - 1) * 100, prInc = (last.c / first.c - 1) * 100;
  const annInc = yrs > 1 ? (Math.pow(last.a / first.a, 1 / yrs) - 1) * 100 : NaN;
  const per = [['1 Month', 31], ['3 Months', 92], ['YTD', 'ytd'], ['1 Year', 365], ['3 Years', 1096], ['5 Years', 1827], ['10 Years', 3653], ['Since Launch', 'max']]
    .filter(([, k]) => k === 'max' || k === 'ytd' || back(k) >= first.d)
    .map(([lab, k]) => {
      const s = k === 'max' ? first : k === 'ytd' ? at((+last.d.slice(0, 4) - 1) + '-12-31') : at(back(k));
      const y = (dt(last.d) - dt(s.d)) / 31557600000, an = v => y > 1.05 ? (Math.pow(1 + v / 100, 1 / y) - 1) * 100 : v;
      const b0 = bAt(s.d);
      return { lab, pr: an((last.c / s.c - 1) * 100), tr: an((last.a / s.a - 1) * 100), bm: b0 && bLast ? an((bLast / b0 - 1) * 100) : null };
    });
  const years = [];
  const y0 = +first.d.slice(0, 4), yN = +last.d.slice(0, 4);
  for (let y = y0; y <= yN; y++) {
    const s = y === y0 ? first : at((y - 1) + '-12-31'), e = y === yN ? last : at(y + '-12-31');
    years.push({ y, v: (e.a / s.a - 1) * 100, partial: y === y0 || y === yN });
  }
  const full = years.filter(x => !x.partial);
  const best = full.length ? full.reduce((a, b) => b.v > a.v ? b : a) : null;
  const worst = full.length ? full.reduce((a, b) => b.v < a.v ? b : a) : null;
  const byYear = {}; DV.forEach(x => { const k = x.d.slice(0, 4); byYear[k] = (byYear[k] || 0) + x.x; });
  const ly = String(yN - 1);
  const g = n => byYear[ly] && byYear[String(yN - 1 - n)] && +String(yN - 1 - n) > y0 ? (Math.pow(byYear[ly] / byYear[String(yN - 1 - n)], 1 / n) - 1) * 100 : null;
  const k = PER_YEAR[String(freq || '').toLowerCase()] || null;
  const recentDivs = DV.slice(-12).reverse().map((x, i, arr) => {
    const pv = DV[DV.length - 2 - i];
    return { d: x.d, x: x.x, chg: pv ? (x.x / pv.x - 1) * 100 : null, yld: k ? x.x * k / at(x.d).c * 100 : null };
  });
  return {
    last, prev, hi, lo, ttm, yrs, first, trInc, prInc, annInc, per, years, best, worst,
    divCount: DV.length, totalPaid: DV.reduce((s, x) => s + x.x, 0), latestDiv: DV.length ? DV[DV.length - 1] : null,
    g5: g(5), g10: g(10), recentDivs,
    g10k: 10000 * last.a / first.a, g10kPrice: 10000 * last.c / first.c
  };
}

/* ───────────────────── related links (more to click) ───────────────────── */

let VS_FILES = null;
function matchupsFor(sym) {
  if (!VS_FILES) {
    const dir = path.join(__dirname, 'vs');
    VS_FILES = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /-vs-/.test(f) && f.endsWith('.html')).map(f => f.slice(0, -5)) : [];
  }
  const s = slug(sym);
  return VS_FILES.filter(f => { const [a, b] = f.split('-vs-'); return a === s || b === s; })
    .map(f => { const [a, b] = f.split('-vs-'); return { slug: f, other: (a === s ? b : a).toUpperCase() }; });
}

let ARTICLES = null;
function articlesFor(sym) {
  if (!ARTICLES) {
    ARTICLES = fs.readdirSync(__dirname).filter(f => f.endsWith('.html') && !/^(index|blog|compare|faq|terms|privacy|disclaimer|404)\.html$/.test(f)).map(f => {
      const h = fs.readFileSync(path.join(__dirname, f), 'utf8');
      const t = (h.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || f;
      return { url: '/' + f.slice(0, -5), tokens: f.slice(0, -5).split('-'), title: t.replace(/\s*\|.*$/, '').replace(/&amp;/g, '&').trim() };
    });
  }
  const s = slug(sym);
  return ARTICLES.filter(a => a.tokens.includes(s));
}

const miniCard = (x, note) => `<a class="sc-mini" href="/etf/${slug(x.symbol)}"><span class="sc-mt">${esc(x.symbol)}<em class="g-${x.grade.tone}">${x.grade.letter}</em></span><span class="sc-mn">${esc(x.name)}</span><span class="sc-mf"><span>${esc(x.yieldRaw)} yield</span><span class="${x.annual >= 0 ? 'up' : 'dn'}">${fmtPct(x.annual, 1)}/yr</span></span>${note ? `<span class="sc-mx">${note}</span>` : ''}</a>`;
const chip = (href, label, ext) => `<a class="sc-chip" href="${href}"${ext ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`;
const strip = (title, inner, cls) => `<section class="sc-strip${cls ? ' ' + cls : ''}"><div class="sc-sh">${title}</div>${inner}</section>`;

/* ─────────────────── scorecard page builder ──────────────────── */

function buildEtfPage(e, all, M) {
  const s = slug(e.symbol), S = e.symbol;
  const url = `${SITE}/etf/${s}`;
  const g = e.grade;
  const yrs = yearsSince(e.inception);
  const st = computeStats(M[S], M.VOO, e.freq);
  const money = (v, dp = 2) => '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
  const pc = (v, dp = 2) => v == null || isNaN(v) ? '&ndash;' : (v >= 0 ? '+' : '') + v.toFixed(dp) + '%';
  const cls = v => v == null || isNaN(v) ? '' : v >= 0 ? 'up' : 'dn';
  const fd = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const ranked = all.slice().sort((a, b) => a.rank - b.rank);
  const used = new Set([S]);
  const pick = (arr, n) => { const o = []; for (const x of arr) { if (o.length >= n) break; if (!used.has(x.symbol)) { used.add(x.symbol); o.push(x); } } return o; };

  /* --- related: matchups, rank neighbors, beaters, issuer, frequency, grade, articles, network --- */
  const mus = matchupsFor(S);
  const muChips = mus.slice(0, 10).map(m => chip(`/vs/${m.slug}`, `${esc(S)} vs ${esc(m.other)}`)).join('');
  const neighbors = ranked.filter(x => x.symbol !== S && Math.abs(x.rank - e.rank) <= 2).sort((a, b) => a.rank - b.rank);
  const beaters = pick(all.filter(x => x.symbol !== S && yearsSince(x.inception) >= 1 && !isNaN(x.annual) && !isNaN(e.annual) && x.annual > e.annual && !isNaN(x.yieldNum) && !isNaN(e.yieldNum) && x.yieldNum >= e.yieldNum * 0.75)
    .sort((a, b) => b.score - a.score || b.annual - a.annual), 4);
  const higherYield = beaters.length ? [] : pick(all.filter(x => x.symbol !== S && !isNaN(x.yieldNum) && x.yieldNum > e.yieldNum && x.score >= e.score)
    .sort((a, b) => b.score - a.score), 4);
  const issuerPeers = all.filter(x => x.symbol !== S && e.provider && x.provider === e.provider).sort((a, b) => b.score - a.score);
  const freqPeers = pick(all.filter(x => x.symbol !== S && e.freq && x.freq === e.freq && !isNaN(x.yieldNum) && !isNaN(e.yieldNum) && Math.abs(x.yieldNum - e.yieldNum) <= Math.max(1.5, e.yieldNum * 0.4))
    .sort((a, b) => b.score - a.score), 4);
  const gradePeers = all.filter(x => x.symbol !== S && x.grade.letter === g.letter).sort((a, b) => b.score - a.score).slice(0, 14);
  const arts = articlesFor(S);
  const net = [];
  if (TDE_ETFS.has(s)) net.push(chip(`https://topdividendetfs.com/etfs/${s}`, `${esc(S)} on TopDividendETFs &rarr;`, 1));
  if (TDE_ETFS.has(s)) net.push(chip(`https://topdividendetfs.com/etfs/${s}/dividend-history`, `${esc(S)} dividend history &rarr;`, 1));
  if (/weekly/i.test(e.freq)) net.push(chip('https://weeklyetfs.com/', 'More weekly payers on WeeklyETFs &rarr;', 1));
  if (/monthly/i.test(e.freq)) net.push(chip('https://monthlyetfs.com/', 'More monthly payers on MonthlyETFs &rarr;', 1));
  net.push(chip('https://dividendprojection.com/', `Project your ${esc(S)} income &rarr;`, 1));

  /* --- head-to-head section (every existing matchup) --- */
  const vsSection = mus.length ? `<section class="section" id="h2h">
    <h2 class="sec-title">🥊 ${esc(S)} Head-to-Head</h2>
    <p class="sec-sub">Every ${esc(S)} matchup we've built, measured on average annual total return since inception.</p>
    <div class="vs-grid">${mus.map(m => `<a class="vs-card" href="/vs/${m.slug}"><span class="pair">${esc(S)} vs ${esc(m.other)}</span><span class="go">→</span></a>`).join('\n')}</div>
    <p style="margin-top:20px"><a href="/vs/" class="compare-btn">Browse all 300+ ETF matchups →</a></p>
  </section>` : `<section class="section" id="h2h">
    <h2 class="sec-title">🥊 Compare ${esc(S)} Head-to-Head</h2>
    <p class="sec-sub">Put ${esc(S)} up against another fund on total return, yield and annualized performance.</p>
    <p><a href="/compare?tickers=${esc(S)}" class="compare-btn">Compare ${esc(S)} in the interactive tool →</a> &nbsp; <a href="/vs/" class="matchups-btn">Browse all matchups</a></p>
  </section>`;

  /* --- similar yield band --- */
  const band = isNaN(e.yieldNum) ? null : (e.yieldNum < 3 ? [0, 3] : e.yieldNum < 6 ? [3, 6] : e.yieldNum < 10 ? [6, 10] : [10, 999]);
  const similar = band ? all.filter(x => x.symbol !== S && !isNaN(x.yieldNum) && x.yieldNum >= band[0] && x.yieldNum < band[1]).sort((a, b) => (b.score - a.score)).slice(0, 12) : [];
  const peerRow = x => `<tr onclick="location.href='/etf/${slug(x.symbol)}'"><td><a href="/etf/${slug(x.symbol)}">${esc(x.symbol)}</a></td><td class="peer-name">${esc(x.name)}</td><td class="c">${esc(x.yieldRaw)}</td><td class="c ${x.annual >= 0 ? 'pos' : 'neg'}">${fmtPct(x.annual)}</td><td class="c gold"><strong>${x.grade.letter}</strong></td></tr>`;
  const similarSection = similar.length ? `<section class="section">
    <h2 class="sec-title">💵 Similar Yield to ${esc(S)}</h2>
    <p class="sec-sub">Other funds paying in the ${band[1] === 999 ? '10%+' : band[0] + '–' + band[1] + '%'} range, ranked by our scorecard.</p>
    <div class="panel" style="padding:8px 20px;overflow-x:auto"><table class="peer-table"><thead><tr><th>Symbol</th><th>Name</th><th class="c">Yield</th><th class="c">Annualized</th><th class="c">Grade</th></tr></thead><tbody>${similar.map(peerRow).join('')}</tbody></table></div>
  </section>` : '';
  const top = all.filter(x => x.symbol !== S && !isNaN(x.annual)).sort((a, b) => b.annual - a.annual).slice(0, 10);
  const topSection = `<section class="section">
    <h2 class="sec-title">🏆 Highest Annualized Returns</h2>
    <p class="sec-sub">The strongest average annual total returns since inception across every fund we track.</p>
    <div class="panel" style="padding:8px 20px;overflow-x:auto"><table class="peer-table"><thead><tr><th>#</th><th>Symbol</th><th>Name</th><th class="c">Yield</th><th class="c">Annualized</th></tr></thead><tbody>
    ${top.map((x, i) => `<tr onclick="location.href='/etf/${slug(x.symbol)}'"><td class="c" style="color:var(--text-muted)">${i + 1}</td><td><a href="/etf/${slug(x.symbol)}">${esc(x.symbol)}</a></td><td class="peer-name">${esc(x.name)}</td><td class="c">${esc(x.yieldRaw)}</td><td class="c ${x.annual >= 0 ? 'pos' : 'neg'}">${fmtPct(x.annual)}</td></tr>`).join('')}
    </tbody></table></div>
  </section>`;
  const azChips = all.filter(x => x.symbol !== S).map(x => `<a class="az-chip" href="/etf/${slug(x.symbol)}">${esc(x.symbol)}</a>`).join('');

  /* --- FAQ --- */
  const faqs = [
    { q: `What is the dividend yield of ${S}?`, a: `${S} currently shows a distribution yield of ${e.yieldRaw || 'N/A'}.${st && st.ttm ? ` Over the last 12 months it paid $${st.ttm.toFixed(3)} per share.` : ''} Yield reflects recent distributions and can change with every payment.` },
    { q: `What is the total return of ${S} since inception?`, a: `${S} has returned ${e.totalRaw || 'N/A'} in total since it launched${e.inception && e.inception !== 'N/A' ? ' on ' + e.inception : ''}, which works out to roughly ${fmtPct(e.annual)} per year on average.` }
  ];
  if (st && st.latestDiv) faqs.push({ q: `How much has ${S} paid in dividends?`, a: `${S}'s most recent distribution was $${st.latestDiv.x.toFixed(4)} per share (ex-date ${fd(st.latestDiv.d)}). It has paid ${st.divCount} distributions totaling about $${st.totalPaid.toFixed(2)} per share in our price history.${st.g5 != null ? ` Its annual payout grew about ${st.g5.toFixed(1)}% a year over the last five years.` : ''}` });
  if (st && st.best) faqs.push({ q: `What was ${S}'s best year?`, a: `${S}'s best full calendar year was ${st.best.y}, with a total return of ${st.best.v >= 0 ? '+' : ''}${st.best.v.toFixed(1)}% including reinvested dividends. Its worst was ${st.worst.y} at ${st.worst.v >= 0 ? '+' : ''}${st.worst.v.toFixed(1)}%.` });
  faqs.push({ q: `Is the ${S} yield sustainable?`, a: verdictFor(e) + ' A distribution rate that runs persistently ahead of total return generally means capital is being returned rather than earned.' });
  faqs.push({ q: `How is the ${S} grade calculated?`, a: `Our ${g.letter} grade combines three things: annualized total return (50 points), cumulative total return since inception (25 points), and whether annualized return keeps pace with the distribution rate (25 points). ${S} scored ${e.score} out of 100. This is our opinion only, not investment advice.` });

  const faqSchema = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) };
  const breadcrumbSchema = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: 'ETFs', item: SITE + '/etf/' }, { '@type': 'ListItem', position: 3, name: S, item: url }] };

  const title = `${S} ETF Scorecard — Yield ${e.yieldRaw || 'N/A'}, Total Return ${e.totalRaw || 'N/A'} | ETF Total Returns`;
  const desc = `${S} (${e.name}) scorecard: ${e.yieldRaw || 'N/A'} yield, ${e.totalRaw || 'N/A'} total return since inception, ${fmtPct(e.annual)} annualized. Grade ${g.letter}. Price chart, dividend history, income calculator and head-to-head comparisons.`;

  /* --- data-driven blocks --- */
  const chg = st ? st.last.c - st.prev.c : 0;
  const statCells = [
    ['Price', st ? money(st.last.c) : '&ndash;'],
    ['Distribution Yield', esc(e.yieldRaw || 'N/A')],
    ['Last 12 Mo. Dividends', st && st.ttm ? money(st.ttm, 3) + '<small> /share</small>' : '&ndash;'],
    ['Expense Ratio', esc(e.er || 'N/A')],
    ['Assets (AUM)', esc(e.aum || 'N/A')],
    ['Inception', esc(e.inception || 'N/A')],
    ['Total Return', `<span class="${e.totalNum >= 0 ? 'up' : 'dn'}">${esc(e.totalRaw || 'N/A')}</span><small> since launch</small>`],
    ['Annualized', `<span class="${cls(e.annual)}">${fmtPct(e.annual)}</span><small> /yr</small>`],
    ['Payouts', esc(e.freq || 'N/A')],
    ['Price Decay', /^no/i.test(e.decay) ? 'None <small>&#10003;</small>' : /^yes/i.test(e.decay) ? '<span class="dn">Yes</span>' : esc(e.decay || 'N/A')],
    ['Tax Grade', esc(e.tax || 'N/A')],
    st ? ['52-Week Range', `<span style="font-size:14px">${money(st.lo)} &ndash; ${money(st.hi)}</span><div class="sc-rng"><i style="left:${st.hi > st.lo ? ((st.last.c - st.lo) / (st.hi - st.lo) * 100).toFixed(1) : 50}%"></i></div>`] : ['Scorecard Rank', `#${e.rank} <small>of ${all.length}</small>`]
  ];

  const chartCard = st ? `<section class="sc-card" id="chart">
    <div class="sc-ch"><div><h2>${esc(S)} Price Chart</h2><div class="sc-sub" id="chSub">Daily closing price</div></div>
      <div class="sc-tabs" id="mode"><button aria-pressed="true" data-m="price">Price</button><button aria-pressed="false" data-m="tr">Total Return</button>${S !== 'VOO' && M.VOO ? '<button aria-pressed="false" data-m="voo">vs $VOO</button>' : ''}</div></div>
    <div class="sc-head" id="chHead"></div><div class="sc-legend" id="chLeg"></div>
    <div class="sc-box" id="cbox"><svg id="csvg" viewBox="0 0 1000 340" role="img" aria-label="${esc(S)} price chart"></svg><div class="sc-tip" id="ctip"></div></div>
    <div class="sc-ch" style="margin:10px 0 0"><div class="sc-tabs" id="rng">${['1M', '6M', 'YTD', '1Y', '3Y', '5Y', 'MAX'].filter(r => r === 'MAX' || r === '1M' || r === '6M' || r === 'YTD' || st.yrs >= { '1Y': 0.9, '3Y': 2.5, '5Y': 4.5 }[r]).map(r => `<button data-r="${r}" aria-pressed="${r === (st.yrs >= 0.9 ? '1Y' : 'MAX')}">${r === 'MAX' ? 'Max' : r}</button>`).join('')}</div><div class="sc-note" style="margin:0">Total return assumes every dividend is reinvested.</div></div>
  </section>
  <div class="sc-callout"><b>Why total return matters:</b> since ${fd(st.first.d)}, ${esc(S)}'s share price is ${st.prInc >= 0 ? 'up' : 'down'} ${Math.abs(st.prInc).toFixed(0)}%, but with dividends reinvested investors ${st.trInc >= 0 ? 'made' : 'lost'} ${Math.abs(st.trInc).toFixed(0)}%. ${st.trInc - st.prInc > 0 ? `Dividends added ${(st.trInc - st.prInc).toFixed(0)} percentage points on top of the price move.` : ''}</div>` : '';

  const perfCard = st ? `<section class="sc-card" id="perf">
    <div class="sc-ch"><div><h2>${esc(S)} Performance</h2><div class="sc-sub">Price return vs. total return with dividends reinvested. Periods over 1 year are annualized.</div></div></div>
    <div class="sc-tw"><table class="sc-t"><thead><tr><th>Period</th><th>Price return</th><th>Total return</th>${M.VOO && S !== 'VOO' ? '<th>$VOO total return</th>' : ''}<th>Added by dividends</th></tr></thead><tbody>
    ${st.per.map(r => `<tr><td>${r.lab}</td><td class="${cls(r.pr)}">${pc(r.pr)}</td><td class="${cls(r.tr)}">${pc(r.tr)}</td>${M.VOO && S !== 'VOO' ? `<td class="${cls(r.bm)}">${pc(r.bm)}</td>` : ''}<td>${pc(r.tr - r.pr)}</td></tr>`).join('')}
    </tbody></table></div></section>` : '';

  const yearsCard = st && st.years.length > 1 ? `<section class="sc-card" id="years">
    <div class="sc-ch"><div><h2>${esc(S)} Returns by Year</h2><div class="sc-sub">Calendar-year total return, dividends reinvested${st.best ? `. Best year: ${st.best.y} (${pc(st.best.v, 1)}). Worst: ${st.worst.y} (${pc(st.worst.v, 1)}).` : ''}</div></div></div>
    <div class="sc-box" id="ybox"><svg id="ysvg" data-h="260" viewBox="0 0 1000 260" role="img" aria-label="${esc(S)} total return by year"></svg><div class="sc-tip" id="ytip"></div></div>
  </section>` : '';

  const divCard = st && st.divCount ? `<section class="sc-card" id="divs">
    <div class="sc-ch"><div><h2>${esc(S)} Dividend History</h2><div class="sc-sub">Every payout, split-adjusted</div></div>
      <div class="sc-tabs" id="dmode"><button aria-pressed="true" data-d="pay">Each payout</button><button aria-pressed="false" data-d="yr">Per year</button></div></div>
    <div class="sc-head"><div>Latest payout<b>${money(st.latestDiv.x, 4)}</b></div><div>Last 12 months<b>${money(st.ttm, 3)}</b></div>${st.g5 != null ? `<div>5-yr dividend growth<b class="${cls(st.g5)}">${pc(st.g5, 1)}/yr</b></div>` : ''}${st.g10 != null ? `<div>10-yr dividend growth<b class="${cls(st.g10)}">${pc(st.g10, 1)}/yr</b></div>` : ''}<div>Total paid<b>${money(st.totalPaid)}</b></div></div>
    <div class="sc-box" id="dbox"><svg id="dsvg" data-h="250" viewBox="0 0 1000 250" role="img" aria-label="${esc(S)} dividend history chart"></svg><div class="sc-tip" id="dtip"></div></div>
    <div class="sc-tw" style="margin-top:14px"><table class="sc-t"><thead><tr><th>Ex-date</th><th>Amount</th><th>Change</th>${st.recentDivs[0] && st.recentDivs[0].yld != null ? '<th>Annualized yield then</th>' : ''}</tr></thead><tbody>
    ${st.recentDivs.map(x => `<tr><td>${fd(x.d)}</td><td class="mono">${money(x.x, 4)}</td><td class="${cls(x.chg)}">${pc(x.chg, 1)}</td>${x.yld != null ? `<td>${x.yld.toFixed(2)}%</td>` : ''}</tr>`).join('')}
    </tbody></table></div>
    <div class="sc-note">Amounts are split-adjusted. Source: Yahoo Finance. Data may be delayed.</div>
  </section>` : '';

  const growthScore = `<div class="sc-grid2">
  ${st ? `<section class="sc-card" id="growth"><h2>Growth of $10,000</h2><div class="sc-sub">Invested at the first close on ${fd(st.first.d)}, through ${fd(st.last.d)}.</div>
    <div class="sc-head" style="margin-top:14px"><div>With dividends reinvested<b class="${cls(st.g10k - 10000)}">$${Math.round(st.g10k).toLocaleString()}</b></div><div>Price only, dividends spent<b style="color:var(--sc-gold)">$${Math.round(st.g10kPrice).toLocaleString()}</b></div></div>
    <div class="sc-note">${st.g10k > st.g10kPrice ? `Reinvesting the dividends added about $${Math.round(st.g10k - st.g10kPrice).toLocaleString()} compared with spending them. ` : ''}Before taxes. Fund expenses are already reflected in the price.</div></section>` : ''}
  <section class="sc-card" id="score"><h2>How ${esc(S)} Scored</h2><div class="sc-sub">We grade on total return, not headline yield.</div>
    <div class="sc-row"><div class="sc-lab"><span>Annualized return strength</span><span class="mono">${e.parts.ret} / 50</span></div><div class="sc-bar"><i style="width:${(e.parts.ret / 50 * 100).toFixed(0)}%"></i></div><div class="sc-ex">Average yearly total return of ${fmtPct(e.annual)} since inception.</div></div>
    <div class="sc-row"><div class="sc-lab"><span>Total return since launch</span><span class="mono">${e.parts.tot} / 25</span></div><div class="sc-bar"><i style="width:${(e.parts.tot / 25 * 100).toFixed(0)}%"></i></div><div class="sc-ex">${esc(e.totalRaw || 'N/A')} in total return since the fund launched.</div></div>
    <div class="sc-row"><div class="sc-lab"><span>Yield backed by returns</span><span class="mono">${e.parts.sus} / 25</span></div><div class="sc-bar"><i style="width:${(e.parts.sus / 25 * 100).toFixed(0)}%"></i></div><div class="sc-ex">Compares the ${esc(e.yieldRaw || 'N/A')} distribution rate against ${fmtPct(e.annual)} annualized return. Higher is healthier.</div></div>
    <p style="margin-top:12px"><a class="sc-link" href="/etf/">See all ${all.length} scorecards ranked &rarr;</a></p>
  </section></div>`;

  /* --- interleaved "keep exploring" strips --- */
  const sCompare = (muChips || true) ? strip(`Compare ${esc(S)}`, `<div class="sc-chips">${muChips}${chip(`/compare?tickers=${esc(S)}`, `Build your own ${esc(S)} comparison &rarr;`)}</div>`) : '';
  const sRank = neighbors.length ? strip(`${esc(S)} ranks #${e.rank} of ${all.length}. Funds ranked next to it`, `<div class="sc-cards">${neighbors.map(x => miniCard(x, `#${x.rank} overall`)).join('')}</div>`) : '';
  const sBeat = beaters.length ? strip(`ETFs that beat ${esc(S)}'s annualized return with a similar or higher yield`, `<div class="sc-cards">${beaters.map(x => miniCard(x, x.yieldNum >= e.yieldNum ? 'Higher yield and return' : 'Higher return')).join('')}</div>`)
    : higherYield.length ? strip(`Higher-yield funds that score as well as ${esc(S)}`, `<div class="sc-cards">${higherYield.map(x => miniCard(x)).join('')}</div>`) : '';
  const sIssuer = issuerPeers.length ? strip(`More ${esc(e.provider)} ETF scorecards`, `<div class="sc-chips">${issuerPeers.slice(0, 16).map(x => chip(`/etf/${slug(x.symbol)}`, `${esc(x.symbol)} <em>${x.grade.letter}</em>`)).join('')}</div>`) : '';
  const sFreq = (freqPeers.length || net.length) ? strip(freqPeers.length ? `Other ${esc(String(e.freq).toLowerCase())} payers with a similar yield` : `Keep researching ${esc(S)}`, `${freqPeers.length ? `<div class="sc-cards">${freqPeers.map(x => miniCard(x)).join('')}</div>` : ''}<div class="sc-chips" style="margin-top:${freqPeers.length ? 12 : 0}px">${net.join('')}</div>`) : '';
  const sGrade = gradePeers.length ? strip(`Other ${g.letter}-rated ETFs`, `<div class="sc-chips">${gradePeers.map(x => chip(`/etf/${slug(x.symbol)}`, esc(x.symbol))).join('')}</div>`) : '';
  const sArts = arts.length ? strip(`${esc(S)} articles and deep dives`, `<div class="sc-chips">${arts.map(a => chip(a.url, esc(a.title) + ' &rarr;')).join('')}</div>`) : '';

  const toc = [st && ['#chart', 'Price chart'], st && ['#perf', 'Performance'], st && st.years.length > 1 && ['#years', 'Returns by year'], st && st.divCount && ['#divs', 'Dividend history'], st && ['#growth', '$10K growth'], ['#score', 'Scorecard'], ['#calc', 'Calculator'], ['#h2h', 'Head-to-head'], ['#faq', 'FAQ']].filter(Boolean);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="https://raw.githubusercontent.com/benjiesiegel1414/etftotalreturns/main/etf.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@TopDividendETFs">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="https://raw.githubusercontent.com/benjiesiegel1414/etftotalreturns/main/etf.png">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700;800&family=JetBrains+Mono:wght@500;700&display=swap" rel="stylesheet">
<script async src="https://www.googletagmanager.com/gtag/js?id=G-VYCX30S0EC"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-VYCX30S0EC');</script>
<script type="application/ld+json">${JSON.stringify(breadcrumbSchema)}</script>
<script type="application/ld+json">${JSON.stringify(faqSchema)}</script>
<style>${STYLES}</style>
<link rel="stylesheet" href="/assets/scorecard.css?v=${SC_VER}">
</head>
<body>
${NETBAR}
${headerHtml()}
<main class="sc">
  <div class="container">
    <nav class="crumbs"><a href="/">Home</a> › <a href="/etf/">ETFs</a> › <span>${esc(S)}</span></nav>

    <section class="sc-quote">
      <div>
        <div class="sc-tk"><h1>$${esc(S)}</h1>${e.provider ? `<span class="sc-pill">${esc(e.provider)}</span>` : ''}${e.freq ? `<span class="sc-pill">Pays ${esc(e.freq)}</span>` : ''}</div>
        <div class="sc-fname">${esc(e.name)}</div>
        ${st ? `<div class="sc-px"><span class="sc-p">${money(st.last.c)}</span><span class="sc-chg ${chg >= 0 ? 'up' : 'dn'}">${chg >= 0 ? '+' : ''}${chg.toFixed(2)} (${pc(chg / st.prev.c * 100)})</span></div><div class="sc-asof">Close on ${fd(st.last.d)}. Updated daily.</div>` : ''}
        <p class="verdict">${esc(verdictFor(e))}</p>
      </div>
      <div class="sc-gradebox">
        <div class="sc-ring tone-${g.tone}"><div><b>${g.letter}</b><small>${e.score} / 100</small></div></div>
        <div><div class="sc-gl1">Total Return Scorecard</div><div class="sc-gl3">#${e.rank} of ${all.length} funds</div><a class="sc-link" href="#score">How it's graded &darr;</a></div>
      </div>
    </section>

    <dl class="sc-stats">${statCells.map(c => `<div class="sc-st"><dt>${c[0]}</dt><dd>${c[1]}</dd></div>`).join('')}</dl>

    <nav class="sc-toc">${toc.map(t => `<a href="${t[0]}">${t[1]}</a>`).join('')}</nav>

    ${sponsorBannerHtml('top')}

    ${chartCard}
    ${sCompare}
    ${perfCard}
    ${sRank}
    ${yearsCard}
    ${sBeat}
    ${divCard}
    ${sFreq}
    ${growthScore}
    ${sIssuer}

    <section class="section" id="calc">
      <h2 class="sec-title">🧮 ${esc(S)} Income &amp; Growth Calculator</h2>
      <p class="sec-sub">Enter what you'd invest. We'll show the income at the current distribution rate and project growth at the fund's historical annualized return.</p>
      <div class="panel">
        <div class="calc-grid">
          <div class="calc-field"><label>Amount invested ($)</label><input type="number" id="cAmt" value="10000" min="0" step="500"></div>
          <div class="calc-field"><label>Years held</label><input type="number" id="cYrs" value="10" min="1" max="50" step="1"></div>
          <div class="calc-field"><label>Reinvest dividends</label><select id="cDrip"><option value="yes">Yes — DRIP on</option><option value="no">No — take the cash</option></select></div>
        </div>
        <div class="calc-out">
          <div class="calc-cell"><div class="k">Annual income</div><div class="v" id="oAnnual">—</div></div>
          <div class="calc-cell"><div class="k">Monthly income</div><div class="v" id="oMonthly">—</div></div>
          <div class="calc-cell"><div class="k">Weekly income</div><div class="v" id="oWeekly">—</div></div>
          <div class="calc-cell"><div class="k">Projected value</div><div class="v" id="oFuture">—</div></div>
          <div class="calc-cell"><div class="k">Total gain</div><div class="v" id="oGain">—</div></div>
        </div>
        <p class="calc-disclaim">Projections use ${esc(S)}'s historical annualized total return of ${fmtPct(e.annual)} and its current ${esc(e.yieldRaw || 'N/A')} distribution rate, both held flat. Real returns will differ, distributions can be cut, and past performance does not predict future results. Taxes, fees, and return of capital are not modeled. For entertainment only — not financial advice.</p>
      </div>
    </section>

    ${vsSection}
    ${sGrade}
    ${similarSection}
    ${topSection}
    ${sArts}

    <section class="section" id="faq">
      <h2 class="sec-title">❓ ${esc(S)} FAQ</h2>
      <div class="panel">${faqs.map(f => `<div class="faq-item"><h3 class="faq-q">${esc(f.q)}</h3><div class="faq-a">${esc(f.a)}</div></div>`).join('\n')}</div>
    </section>

    <section class="section">
      <h2 class="sec-title">🔤 Every ETF We Track</h2>
      <p class="sec-sub">Jump straight to any fund's scorecard.</p>
      <div class="az-wrap">${azChips}</div>
    </section>

    ${networkHtml()}
  </div>
  ${sponsorBannerHtml('bottom')}
</main>
${footerHtml()}
<script>
window.SC=${JSON.stringify({ sym: S, data: st ? `/data/etf/${s}.json?v=${st.last.d}` : null, bench: st && M.VOO && S !== 'VOO' ? `/data/etf/voo.json?v=${st.last.d}` : null, freq: e.freq || '' })};
(function(){
  var YIELD=${isNaN(e.yieldNum) ? 0 : e.yieldNum}, CAGR=${isNaN(e.annual) ? 0 : e.annual};
  var amt=document.getElementById('cAmt'),yrs=document.getElementById('cYrs'),drip=document.getElementById('cDrip');
  function money(n){return isFinite(n)?'$'+n.toLocaleString('en-US',{maximumFractionDigits:0}):'—';}
  function calc(){var a=parseFloat(amt.value)||0,y=Math.max(1,Math.min(50,parseInt(yrs.value,10)||1)),income=a*(YIELD/100);
    document.getElementById('oAnnual').textContent=money(income);document.getElementById('oMonthly').textContent=money(income/12);document.getElementById('oWeekly').textContent=money(income/52);
    var future=drip.value==='yes'?a*Math.pow(1+CAGR/100,y):a*Math.pow(1+(CAGR-YIELD)/100,y)+income*y;
    document.getElementById('oFuture').textContent=money(future);document.getElementById('oGain').textContent=money(future-a);}
  [amt,yrs].forEach(function(el){el.addEventListener('input',calc);});drip.addEventListener('change',calc);calc();
})();
</script>
${st ? `<script src="/assets/scorecard.js?v=${SC_VER}" defer></script>` : ''}
</body>
</html>`;
}

/* ───────────────────── directory index page ──────────────────── */

function buildIndexPage(all) {
  const url = `${SITE}/etf/`;
  const rows = all.map((x, i) => `<tr onclick="location.href='/etf/${slug(x.symbol)}'">
    <td class="c" style="color:var(--text-muted)">${i + 1}</td>
    <td><a href="/etf/${slug(x.symbol)}">${esc(x.symbol)}</a></td>
    <td class="peer-name">${esc(x.name)}</td>
    <td class="c">${esc(x.yieldRaw)}</td>
    <td class="c ${x.totalNum >= 0 ? 'pos' : 'neg'}">${esc(x.totalRaw)}</td>
    <td class="c ${x.annual >= 0 ? 'pos' : 'neg'}">${fmtPct(x.annual)}</td>
    <td class="c gold"><strong>${x.grade.letter}</strong></td></tr>`).join('\n');

  const title = 'All ETF Scorecards — Yield, Total Return & Grades | ETF Total Returns';
  const desc = `Free scorecards for ${all.length} dividend and income ETFs. Compare distribution yield against real total return, with an income calculator on every page.`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="https://raw.githubusercontent.com/benjiesiegel1414/etftotalreturns/main/etf.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<script async src="https://www.googletagmanager.com/gtag/js?id=G-VYCX30S0EC"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-VYCX30S0EC');</script>
<style>${STYLES}</style>
</head>
<body>
${NETBAR}
${headerHtml()}
<main>
  <div class="container">
    <nav class="crumbs"><a href="/">Home</a> › <span>ETFs</span></nav>
    <section class="section" style="margin-top:24px">
      <h1 class="ticker-line" style="font-size:clamp(30px,5vw,46px)">All ETF Scorecards</h1>
      <p class="sec-sub" style="margin-top:12px">Every fund we track, graded on total return rather than headline yield. Click any row for the full scorecard, income calculator, and head-to-head comparisons.</p>
      ${sponsorBannerHtml('top')}
      <div class="panel" style="padding:8px 20px">
        <table class="peer-table">
          <thead><tr><th class="c">#</th><th>Symbol</th><th>Name</th><th class="c">Yield</th><th class="c">Total Return</th><th class="c">Annualized</th><th class="c">Grade</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>
    ${networkHtml()}
  </div>
  ${sponsorBannerHtml('bottom')}
</main>
${footerHtml()}
</body>
</html>`;
}

/* ─────────────────────────── sitemap ─────────────────────────── */

function buildSitemap(all) {
  const today = new Date().toISOString().split('T')[0];
  const urls = [`${SITE}/etf/`].concat(all.map(x => `${SITE}/etf/${slug(x.symbol)}`));
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url><loc>${u}</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>0.8</priority></url>`).join('\n')}
</urlset>`;
}

/* ──────────────────────────── main ───────────────────────────── */

async function main() {
  console.log('Fetching CSV…');
  // Google's published-CSV link sometimes hangs or returns a temporary error,
  // so retry a few times (with a timeout) before giving up
  let txt = '';
  const MAX_TRIES = 4;
  for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
    try {
      const res = await fetch(CSV_URL + '&t=' + Date.now(), { signal: AbortSignal.timeout(60000) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      txt = await res.text();
      break;
    } catch (err) {
      console.log(`CSV fetch attempt ${attempt} of ${MAX_TRIES} failed: ${err.message}`);
      if (attempt === MAX_TRIES) throw new Error('CSV fetch failed after ' + MAX_TRIES + ' attempts: ' + err.message);
      await new Promise(r => setTimeout(r, attempt * 30000));
    }
  }

  const lines = txt.split('\n');
  const etfs = [];
  const seen = new Set();

  for (let i = 1; i < lines.length; i++) {
    if (!lines[i] || !lines[i].trim()) continue;
    const p = parseCsvLine(lines[i]);
    if (p.length < 10 || !p[0]) continue;

    const symbol = p[0].toUpperCase();
    if (seen.has(symbol)) continue;
    seen.add(symbol);

    const yieldRaw = p[3] || 'N/A';
    const totalRaw = p[7] || 'N/A';
    const inception = p[9] || 'N/A';

    const yieldNum = num(yieldRaw);
    const totalNum = num(totalRaw);
    const annual = annualizedFrom(totalRaw, inception);

    const parts = {
      ret: scoreReturn(annual),
      tot: scoreTotal(totalNum),
      sus: scoreSustain(annual, yieldNum)
    };
    const score = parts.ret + parts.tot + parts.sus;

    etfs.push({
      symbol, name: p[1] || symbol,
      provider: (p[2] || '').trim(), tax: (p[4] || '').trim(), er: (p[5] || '').trim(),
      aum: fmtAum(p[6]), decay: (p[8] || '').trim(), freq: (p[10] || '').trim(),
      yieldRaw, totalRaw, inception,
      yieldNum, totalNum, annual,
      parts, score, grade: gradeFor(score)
    });
  }

  if (!etfs.length) throw new Error('No ETF rows parsed — check the CSV column layout.');

  // rank by score
  const ranked = etfs.slice().sort((a, b) => b.score - a.score);
  ranked.forEach((e, i) => { e.rank = i + 1; });

  const alpha = etfs.slice().sort((a, b) => a.symbol.localeCompare(b.symbol));

  if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });

  try {
    const r = await fetch('https://topdividendetfs.com/data/search-index.json', { signal: AbortSignal.timeout(30000) });
    const idx = await r.json();
    TDE_ETFS = new Set(idx.filter(x => x.t === 'e' && x.u).map(x => x.u.replace('/etfs/', '')));
    console.log('TopDividendETFs pages:', TDE_ETFS.size);
  } catch (err) { console.log('TopDividendETFs index unavailable:', err.message); }

  const syms = [...new Set(alpha.map(e => e.symbol).concat(['VOO']))];
  const M = await loadMarketData(syms);

  let written = 0;
  for (const e of alpha) {
    fs.writeFileSync(path.join(OUT_DIR, slug(e.symbol) + '.html'), buildEtfPage(e, alpha, M), 'utf8');
    written++;
  }

  fs.writeFileSync(path.join(OUT_DIR, 'index.html'), buildIndexPage(ranked), 'utf8');
  fs.writeFileSync(path.join(__dirname, 'sitemap-etf.xml'), buildSitemap(alpha), 'utf8');

  console.log(`Wrote ${written} scorecard pages to /etf/`);
  console.log('Wrote /etf/index.html and sitemap-etf.xml');
}

main().catch(err => { console.error(err); process.exit(1); });
