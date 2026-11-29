// Draaien: node tests/maxhypotheek.fuzz.test.js   (N=1000 voor een grotere steekproef)
// Onafhankelijke fuzz-controle van het tabblad Max. hypotheek (eigen datumrekening, tijdlijn en Nibud-formule)
const path=require('path').join(__dirname,'..');
const FL=require(path+'/data/trhk-2027-financieringslastpercentages.json'), BH=require(path+'/data/nhg-2027-beheertabellen.json');
const {chromium}=require('playwright'); const CH=process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{};
const G=[1.5,2,2.5,3,3.5,4,4.5,5,5.5,6,6.5], BR=[1.05,1.05,1.10,1.15,1.20,1.20,1.25,1.30,1.30,1.35,1.40,1.40];
const LAB={'':0,'E, F, G':0,'C, D':5000,'A, B':10000,'A+, A++':20000,'A+++':25000,'A++++':30000,'A++++ met EPG ≥ 10 jr':40000};
const kol=r=>{const x=Math.round(r*1000)/1000;let c=0;while(c<11&&x>G[c])c++;return c;};
const pctOf=(rows,ink,r)=>{let row=rows[0];for(const x of rows)if(x[0]>0&&ink>=x[0])row=x;return row[kol(r)+1];};
const ann=(r,n)=>{const i=r/1200;return i/(1-Math.pow(1+i,-n));};
// datum: dagen sinds epoch, maanden optellen met maandeinde-clamp
function addM(y,m,d,k){const mm=m-1+k, yy=y+Math.floor(mm/12), m2=((mm%12)+12)%12; const dim=[31,(yy%4===0&&(yy%100!==0||yy%400===0))?29:28,31,30,31,30,31,31,30,31,30,31][m2]; return [yy,m2+1,Math.min(d,dim)];}
const toMs=([y,m,d])=>Date.UTC(y,m-1,d);
function aow(geb){ if(!geb) return null; const [y,m,d]=geb.split('-').map(Number); return toMs(addM(y,m,d, y<=1960?804:807)); }
function moment(s,ink,aowT,box1){ // s=scenario
  const beheer=s.norm==='beheer', tr=beheer?s.rente:(s.rvp>=10?s.rente:Math.max(s.rente,5));
  let t1,t3; if(beheer){const k=s.single?(aowT?'alleenAow':s.werk?'alleen':'alleenZonderWerk'):(aowT?'paarAow':s.werk?'paar':'paarZonderWerk');t1=BH[k].b1;t3=BH[k].b3;} else {t1=FL[aowT?2:1];t3=FL[aowT?4:3];}
  const p1=pctOf(t1,ink,tr),p3=pctOf(t3,ink,tr),a=ann(tr,360),b=BR[kol(tr)],kr=s.kred*0.02;
  const i=s.duoR/1200,n=s.duoN*12, duo=s.duo? s.duo*i/(1-Math.pow(1+i,-n)) : 0;
  let H; if(box1>0) H=Math.max(0,ink*p1/1200-duo*b-kr*(s.kbrut?b:1))/(a*(box1+(1-box1)*p1/p3)); else H=Math.max(0,ink*p3/1200-duo-kr)/a;
  return H + ((!beheer&&s.single&&ink>31000)?18000:0);
}
function referentie(s){
  const peil=toMs(s.peil.split('-').map(Number)), Y=365.2425*864e5;
  const P=[{ink:s.ink1,na:s.na1,aow:aow(s.geb1)}]; if(!s.single) P.push({ink:s.ink2,na:s.na2,aow:aow(s.geb2)});
  const ts=[0]; P.forEach(p=>{const t=(p.aow-peil)/Y; if(t>0&&t<10) ts.push(t);}); s.delen.forEach(d=>{ if(d.box===1&&d.jr<10) ts.push(Math.max(0,d.jr)); });
  let best=Infinity;
  for(const t of ts){
    const st=P.map(p=>{const tA=(p.aow-peil)/Y; const a=tA<=t+1e-9; return {a, ink:(a&&tA>0)?p.na:p.ink};});
    const ink=st.reduce((x,y)=>x+y.ink,0); let h=0; st.forEach((x,i)=>{ if(x.ink>st[h].ink) h=i; });
    const som=s.delen.reduce((x,d)=>x+d.pct,0); const box1=s.delen.reduce((x,d)=>x+(d.box===1&&d.jr>t+1e-9?d.pct:0),0)/som;
    best=Math.min(best, moment(s,ink,st[h].a,box1));
  }
  return best;
}
// willekeurige scenario's
let seed=20271; const rnd=()=>{seed=(seed*1103515245+12345)%2147483648; return seed/2147483648;}; const pick=a=>a[Math.floor(rnd()*a.length)];
const datum=(y0,y1)=>{const y=y0+Math.floor(rnd()*(y1-y0+1)), m=1+Math.floor(rnd()*12); const dim=new Date(Date.UTC(y,m,0)).getUTCDate(); const d=1+Math.floor(rnd()*dim); return `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;};
function scenario(){
  const single=rnd()<0.4, eigen=rnd()<0.5;
  let delen; if(eigen){ delen=[]; const n=1+Math.floor(rnd()*4); for(let i=0;i<n;i++) delen.push({pct:pick([10,15,20,25,40,50,60]), box:pick([1,1,3]), jr:pick([0,2,5,8,9.5,10,15,30])}); }
  else { const f=pick([1,0.75,0.5,0.25,0]); const jr=pick([30,30,8,3]); delen=[]; if(f>0) delen.push({pct:f*100,box:1,jr}); if(f<1) delen.push({pct:(1-f)*100,box:3,jr:0}); }
  return {single, ink1:pick([25000,32000,45000,65000,90000,140000]), ink2:single?0:pick([0,20000,38000,60000]), geb1:datum(1952,2000), geb2:datum(1952,2000),
    na1:pick([0,22000,30000,45000]), na2:pick([0,15000,25000]), peil:pick(['2027-01-01','2027-06-15','2027-12-31']), rente:pick([1.5,2.9,3.75,4.25,4.6,5,5.4,6.75]), rvp:pick([5,10,20]),
    delen, eigen, duo:pick([0,0,5000,25000,50000]), duoR:pick([2.33,2.57,0.5]), duoN:pick([35,15]), kred:pick([0,0,5000,10000,50000]), kbrut:rnd()<0.3,
    label:pick(['','','C, D','A++++']), norm:pick(['acc','acc','beheer']), werk:rnd()<0.7};
}
(async()=>{const b=await chromium.launch(CH);const ctx=await b.newContext();await ctx.addInitScript(()=>{try{sessionStorage.setItem('wf_ok','1')}catch(e){}});
const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
await p.goto(require('url').pathToFileURL(require('path').join(path,'index.html')).href+'#maximale-hypotheek'); await p.waitForTimeout(300);
const set=(id,v)=>p.evaluate(([id,v])=>{const el=document.getElementById(id); if(el.type==='checkbox') el.checked=v; else el.value=v; el.dispatchEvent(new Event('input'));},[id,v]);
let n=0,bad=0,lbad=0; const N=+process.env.N||150;
for(let k=0;k<N;k++){
  const s=scenario();
  const sets=[['m_hh',s.single?'alleen':'samen'],['m_ink1',s.ink1],['m_ink2',s.ink2],['m_geb1',s.geb1],['m_geb2',s.geb2],['m_na1',s.na1],['m_na2',s.na2],['m_peil',s.peil],['m_rente',s.rente],['m_rvp',String(s.rvp)],
    ['m_duo',s.duo?'eigen':'0'],['m_duo_eigen',s.duo],['m_duo_r',s.duoR],['m_duo_n',String(s.duoN)],['m_kred',s.kred?'eigen':'0'],['m_kred_eigen',s.kred],['m_kbrut',s.kbrut],['m_label',s.label],['m_norm',s.norm],['m_werk',s.werk?'1':'0']];
  if(s.eigen){ sets.push(['m_box1','eigen']); for(let i=1;i<=4;i++){ const d=s.delen[i-1]; sets.push(['m_ld'+i+'_pct', d?d.pct:0],['m_ld'+i+'_box', d?String(d.box):'1'],['m_ld'+i+'_jr', d?d.jr:30]); } }
  else { const f=s.delen.reduce((x,d)=>x+(d.box===1?d.pct:0),0)/100; sets.push(['m_box1',String(f)],['m_jr1', s.delen.find(d=>d.box===1)?.jr??30]); }
  for(const [id,v] of sets) await set(id,v);
  const tool=await p.evaluate(()=>[...document.querySelectorAll('#m_kpis .kpi .v')].map(e=>e.textContent));
  const num=x=>{const neg=/−|-/.test(x); const v=parseFloat(x.replace(/[^\d,]/g,'').replace(',','.')); return neg?-v:v;};
  const ref=referentie(s); const tv=num(tool[0]); n++;
  if(Math.abs(tv-ref)>1){ bad++; if(bad<=6) console.log('AFWIJKING', JSON.stringify(s), 'tool', tv, 'ref', Math.round(ref)); }
  if(s.label){ const tl=num(tool[1]); if(Math.abs(tl-(ref+LAB[s.label]))>1){ lbad++; if(lbad<=3) console.log('LABEL', s.label, tl, Math.round(ref+LAB[s.label])); } }
}
console.log(`Fuzz: ${n-bad}/${n} scenario's gelijk · label-opslag fout: ${lbad} · JS-fouten: ${errs.length?errs:'geen'}`);
await b.close(); process.exit(bad||lbad?1:0);})();
