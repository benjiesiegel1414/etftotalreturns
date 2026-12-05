/* ETF Total Returns scorecard charts. Data: window.SC.data (+ SC.bench for VOO). */
(function(){
var C=window.SC;if(!C||!C.data)return;
function $(i){return document.getElementById(i);}
function j(u){return u?fetch(u).then(function(r){return r.json();}).catch(function(){return null;}):Promise.resolve(null);}
Promise.all([j(C.data),j(C.bench)]).then(function(r){if(r[0])init(r[0],r[1]);});
function init(D,B){
var bm={};if(B)B.p.forEach(function(x){bm[x[0]]=x[2];});
var P=D.p.map(function(r){return{d:r[0],c:r[1],a:r[2],v:bm[r[0]]};}),DV=(D.d||[]).map(function(r){return{d:r[0],x:r[1]};});
var last=P[P.length-1];
function dt(s){return new Date(s+'T12:00:00Z');}
function fd(s){return dt(s).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});}
function fm(v,dp){dp=dp==null?2:dp;return '$'+v.toFixed(dp);}
function pc(v,dp){dp=dp==null?2:dp;return(v>=0?'+':'')+v.toFixed(dp)+'%';}
function back(n){var t=dt(last.d);t.setUTCDate(t.getUTCDate()-n);return t.toISOString().slice(0,10);}
function at(s){var lo=0,hi=P.length-1;while(lo<hi){var m=(lo+hi+1)>>1;if(P[m].d<=s)lo=m;else hi=m-1;}return P[lo];}
function nice(mn,mx,n){var sp=mx-mn||1,s0=sp/n,mg=Math.pow(10,Math.floor(Math.log10(s0))),f=s0/mg,st=(f<1.5?1:f<3?2:f<7?5:10)*mg;return{lo:Math.floor(mn/st)*st,hi:Math.ceil(mx/st)*st,step:st};}
function tabs(id,attr,cb){var el=$(id);if(!el)return;[].forEach.call(el.querySelectorAll('button'),function(bn){bn.onclick=function(){[].forEach.call(el.querySelectorAll('button'),function(z){z.setAttribute('aria-pressed',z===bn);});cb(bn.getAttribute('data-'+attr));};});}
var sel=document.querySelector('#rng [aria-pressed=true]');var mode='price',rng=sel?sel.getAttribute('data-r'):'MAX';
var SYM=C.sym;
function drawLine(){
 var box=$('cbox');if(!box)return;var W=Math.max(320,box.clientWidth||1000),H=W<640?250:340,L=W<640?50:62,R=12,T=14,B=30;$('csvg').setAttribute('viewBox','0 0 '+W+' '+H);
 var start=rng==='MAX'?P[0].d:rng==='YTD'?(last.d.slice(0,4)-1)+'-12-31':back({'1M':31,'6M':183,'1Y':365,'3Y':1096,'5Y':1827}[rng]);
 var pts=P.filter(function(p){return p.d>=start;});if(mode==='voo')pts=pts.filter(function(p){return p.v;});if(pts.length<2)pts=P.slice(-2);
 var b=pts[0],ser;
 if(mode==='price')ser=[{n:SYM+' price',c:'#34D399',f:function(p){return p.c;},fmt:function(v){return fm(v);}}];
 else if(mode==='tr')ser=[{n:'Total return (dividends reinvested)',c:'#34D399',f:function(p){return(p.a/b.a-1)*100;},fmt:function(v){return pc(v,1);}},{n:'Price only',c:'#F5B841',f:function(p){return(p.c/b.c-1)*100;},fmt:function(v){return pc(v,1);}}];
 else ser=[{n:SYM+' total return',c:'#34D399',f:function(p){return(p.a/b.a-1)*100;},fmt:function(v){return pc(v,1);}},{n:'VOO (S&P 500) total return',c:'#7DB7F5',f:function(p){return(p.v/b.v-1)*100;},fmt:function(v){return pc(v,1);}}];
 var step=Math.max(1,Math.floor(pts.length/700)),tp=pts.filter(function(p,i){return i%step===0||i===pts.length-1;});
 var mn=Infinity,mx=-Infinity;ser.forEach(function(s){tp.forEach(function(p){var v=s.f(p);if(v<mn)mn=v;if(v>mx)mx=v;});});
 var nk=nice(mn,mx,5);function x(i){return L+(W-L-R)*i/(tp.length-1);}function y(v){return T+(H-T-B)*(1-(v-nk.lo)/(nk.hi-nk.lo));}
 var g='<defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34D399" stop-opacity=".22"/><stop offset="1" stop-color="#34D399" stop-opacity="0"/></linearGradient></defs>';
 for(var v=nk.lo;v<=nk.hi+1e-9;v+=nk.step)g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y(v)+'" y2="'+y(v)+'" stroke="rgba(255,255,255,.06)"/><text x="'+(L-8)+'" y="'+(y(v)+4)+'" text-anchor="end" font-size="12" fill="#8FA09B">'+(mode==='price'?'$'+v.toFixed(nk.step<1?2:0):v.toFixed(0)+'%')+'</text>';
 var nT=W<640?3:5,short=rng==='1M'||rng==='6M';
 for(var k=0;k<=nT;k++){var i=Math.round((tp.length-1)*k/nT);g+='<text x="'+x(i)+'" y="'+(H-8)+'" text-anchor="'+(k===0?'start':k===nT?'end':'middle')+'" font-size="12" fill="#8FA09B">'+dt(tp[i].d).toLocaleDateString('en-US',short?{month:'short',day:'numeric',timeZone:'UTC'}:{month:'short',year:'2-digit',timeZone:'UTC'})+'</text>';}
 if(mode!=='price')g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y(0)+'" y2="'+y(0)+'" stroke="rgba(255,255,255,.25)" stroke-dasharray="4 4"/>';
 ser.forEach(function(s,si){var d=tp.map(function(p,i){return(i?'L':'M')+x(i).toFixed(1)+','+y(s.f(p)).toFixed(1);}).join('');
  if(si===0)g+='<path d="'+d+'L'+x(tp.length-1)+','+(H-B)+'L'+L+','+(H-B)+'Z" fill="url(#ga)"/>';
  g+='<path d="'+d+'" fill="none" stroke="'+s.c+'" stroke-width="2" stroke-linejoin="round"/>';});
 g+='<line id="cx" y1="'+T+'" y2="'+(H-B)+'" stroke="rgba(255,255,255,.35)" display="none"/>'+ser.map(function(s,i){return '<circle id="cd'+i+'" r="4.5" fill="'+s.c+'" stroke="#0F2A28" stroke-width="2" display="none"/>';}).join('')+'<rect id="hit" x="'+L+'" y="'+T+'" width="'+(W-L-R)+'" height="'+(H-T-B)+'" fill="transparent"/>';
 var sv=$('csvg');sv.innerHTML=g;
 $('chLeg').innerHTML=ser.length>1?ser.map(function(s){return '<span><i style="background:'+s.c+'"></i>'+s.n+'</span>';}).join(''):'';
 $('chSub').textContent=mode==='price'?'Daily closing price':mode==='tr'?'Growth with and without reinvested dividends':'Total return vs. the S&P 500 over the same period';
 var e=tp[tp.length-1];
 $('chHead').innerHTML=ser.map(function(s){return '<div>'+s.n.replace(' (dividends reinvested)','')+'<b style="color:'+(mode==='price'?(e.c>=b.c?'#34D399':'#F87171'):s.c)+'">'+(mode==='price'?fm(s.f(e))+' <span class="'+(e.c>=b.c?'up':'dn')+'" style="font-size:15px">'+pc((e.c/b.c-1)*100)+'</span>':s.fmt(s.f(e)))+'</b></div>';}).join('')+'<div>Period<b style="font-size:15px;color:#C9D3D0">'+fd(b.d)+' &ndash; '+fd(e.d)+'</b></div>';
 var tip=$('ctip'),hit=sv.querySelector('#hit');
 function mv(ev){var r=sv.getBoundingClientRect(),cx=(ev.touches?ev.touches[0].clientX:ev.clientX)-r.left,sx=cx*W/r.width,i=Math.max(0,Math.min(tp.length-1,Math.round((sx-L)/(W-L-R)*(tp.length-1)))),p=tp[i];
  var l=sv.querySelector('#cx');l.setAttribute('x1',x(i));l.setAttribute('x2',x(i));l.removeAttribute('display');
  ser.forEach(function(s,k){var c=sv.querySelector('#cd'+k);c.setAttribute('cx',x(i));c.setAttribute('cy',y(s.f(p)));c.removeAttribute('display');});
  tip.innerHTML='<b>'+fd(p.d)+'</b>'+ser.map(function(s){return '<div><i style="background:'+s.c+'"></i>'+s.fmt(s.f(p))+'</div>';}).join('');
  tip.style.display='block';var px=x(i)*r.width/W;tip.style.left=Math.min(Math.max(px+12,0),r.width-tip.offsetWidth)+'px';tip.style.top='10px';}
 hit.addEventListener('mousemove',mv);hit.addEventListener('touchmove',mv,{passive:true});
 hit.addEventListener('mouseleave',function(){tip.style.display='none';sv.querySelector('#cx').setAttribute('display','none');ser.forEach(function(s,k){sv.querySelector('#cd'+k).setAttribute('display','none');});});
}
function bars(svgId,tipId,items,fmt,o){var sv=$(svgId);if(!sv||!items.length)return;var W=Math.max(320,sv.parentNode.clientWidth||1000),sm=W<640,H=sm?220:+sv.getAttribute('data-h'),L=50,R=8,T=18,B=28;sv.setAttribute('viewBox','0 0 '+W+' '+H);
 var vals=items.map(function(i){return i.v;}),nk=nice(Math.min.apply(0,[0].concat(vals)),Math.max.apply(0,[0].concat(vals)),4);function y(v){return T+(H-T-B)*(1-(v-nk.lo)/(nk.hi-nk.lo));}
 var bw=(W-L-R)/items.length,g='';
 for(var v=nk.lo;v<=nk.hi+1e-9;v+=nk.step)g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y(v)+'" y2="'+y(v)+'" stroke="rgba(255,255,255,'+(Math.abs(v)<1e-9?.25:.06)+')"/><text x="'+(L-8)+'" y="'+(y(v)+4)+'" text-anchor="end" font-size="12" fill="#8FA09B">'+o.axis(v)+'</text>';
 items.forEach(function(it,i){var x0=L+i*bw+bw*.16,w=bw*.68,y0=y(Math.max(0,it.v)),h=Math.abs(y(it.v)-y(0));
  var showL=it.l&&(sm?(i%Math.ceil(items.length/6)===0||i===items.length-1):(o.all||items.length<=20||i%Math.ceil(items.length/14)===0||i===items.length-1));
  g+='<g data-i="'+i+'"><rect x="'+(L+i*bw)+'" y="'+T+'" width="'+bw+'" height="'+(H-T-B)+'" fill="transparent"/><rect x="'+x0+'" y="'+y0+'" width="'+w+'" height="'+Math.max(h,1)+'" rx="3" fill="'+(it.v<0?'#F87171':it.hl?'#F5B841':'#10B981')+'"/>'+
   (showL?'<text x="'+(x0+w/2)+'" y="'+(H-8)+'" text-anchor="middle" font-size="11.5" fill="#8FA09B">'+it.l+'</text>':'')+
   (o.val&&!sm&&items.length<=20?'<text x="'+(x0+w/2)+'" y="'+(it.v<0?y0+h+13:y0-5)+'" text-anchor="middle" font-size="11.5" font-weight="700" fill="#C9D3D0">'+fmt(it.v)+'</text>':'')+'</g>';});
 sv.innerHTML=g;var tip=$(tipId);
 [].forEach.call(sv.querySelectorAll('g[data-i]'),function(gg){gg.onmousemove=function(ev){var it=items[+gg.getAttribute('data-i')],r=sv.getBoundingClientRect();tip.innerHTML='<b>'+(it.t||it.l)+'</b><div>'+fmt(it.v)+'</div>';tip.style.display='block';tip.style.left=Math.min(ev.clientX-r.left+12,r.width-tip.offsetWidth)+'px';tip.style.top='8px';};gg.onmouseleave=function(){tip.style.display='none';};});}
var y0=+P[0].d.slice(0,4),yN=+last.d.slice(0,4),ys=[];
for(var yv=y0;yv<=yN;yv++){var s=yv===y0?P[0]:at((yv-1)+'-12-31'),e=yv===yN?last:at(yv+'-12-31');ys.push({l:String(yv),v:(e.a/s.a-1)*100,t:yv+(yv===y0?' (from launch)':yv===yN?' (year to date)':''),hl:yv===yN});}
function drawYears(){bars('ysvg','ytip',ys,function(v){return pc(v,1);},{axis:function(v){return v.toFixed(0)+'%';},val:1});}
var dm='pay';
function drawDiv(){if(!DV.length)return;if(dm==='pay'){var it=DV.slice(-32).map(function(x,i,a){return{l:(i===0||a[i-1].d.slice(0,4)!==x.d.slice(0,4))?x.d.slice(0,4):'',v:x.x,t:'Ex-date '+fd(x.d)};});bars('dsvg','dtip',it,function(v){return '$'+v.toFixed(4);},{axis:function(v){return '$'+v.toFixed(v<1?2:1);},all:1});}
 else{var by={};DV.forEach(function(x){var k=x.d.slice(0,4);by[k]=(by[k]||0)+x.x;});var it2=Object.keys(by).sort().map(function(k){return{l:k,v:by[k],t:k+(k===last.d.slice(0,4)?' (so far)':''),hl:k===last.d.slice(0,4)};});bars('dsvg','dtip',it2,function(v){return '$'+v.toFixed(3);},{axis:function(v){return '$'+v.toFixed(v<1?2:1);},val:1});}}
tabs('mode','m',function(m){mode=m;drawLine();});tabs('rng','r',function(r){rng=r;drawLine();});tabs('dmode','d',function(d){dm=d;drawDiv();});
function all(){drawLine();drawYears();drawDiv();}all();
var rt;addEventListener('resize',function(){clearTimeout(rt);rt=setTimeout(all,150);});
}
})();
