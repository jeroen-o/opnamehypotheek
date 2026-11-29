// Fuzz-test opnamehypotheek: 400 willekeurige scenario's (ook de drie varianten) tegen een onafhankelijke herberekening.
const path=require('path');const R=require('./referentie');const {chromium}=require('playwright');const base=path.join(__dirname,'..');
let seed=4242;const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;};const pick=a=>a[Math.floor(rnd()*a.length)];
(async()=>{const b=await chromium.launch();const c=await b.newContext();await c.addInitScript(()=>sessionStorage.setItem('wf_ok','1'));const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(require('url').pathToFileURL(path.join(base,'index.html')).href+'#opnamehypotheek');await p.waitForTimeout(300);
const H=await p.evaluate(()=>[...document.getElementById('o_h').options].map(o=>+o.value)), LOOP=await p.evaluate(()=>[...document.getElementById('o_loop').options].map(o=>+o.value));
const set=(id,v)=>p.evaluate(([id,v])=>{const el=document.getElementById(id);if(el.type==='checkbox')el.checked=v;else el.value=v;el.dispatchEvent(new Event('input'));},[id,v]);
let bad=0,n=0,nan=0;const fails=[];
for(let k=0;k<400;k++){const W=pick([150000,250000,400000,550000,900000]),age=pick([55,60,65,69,70,74,75,79,80,84,85,90,95]),O=pick([0,20000,60000,110000,200000,300000]),
 g=pick([-3,-1,0,2,3,5,8]),h=pick(H),rs=pick([0,0,50000,80000,150000,300000]),rr=pick([2.5,3.9,4.5,6]),afl=pick(['avr','ann']),loop=pick(LOOP),prem=pick([0,1,1.5]),bb=pick([0,2,4.5]),bo=pick([0,0.5]),bvar=pick(['v5','v2','v0','eigen','eigen']),bdeel=pick([0,50,100,120]),
 single=rnd()<.5,i1=pick([20000,30000,45000]),i2=single?0:pick([0,15000,30000]),aow=rnd()<.7;
 for(const [id,v] of [['o_w',W],['o_age',age],['o_opn',O],['o_g',g],['o_h',String(h)],['o_rs',rs],['o_rr',rr],['o_afl',afl],['o_loop',String(loop)],['o_prem',prem],['o_bvar',bvar],['o_bdeel',bdeel],['o_bb',bb],['o_bo',bo],['o_single',single],['o_ink1',i1],['o_ink2',i2],['o_aow',aow],['o_aow10',false],['o_rvp','10']]) await set(id,v);
 const T=await p.evaluate(()=>{const L=LAST.op;return {claim:L.c.claim,netto:L.netto,spMax:L.spMax,ok:L.okStaffel,ltv:L.ltv,mh:L.mh.max,werk:L.werkelijk,txt:document.getElementById('p-opname').innerText}});
 const Wt=W*Math.pow(1+g/100,h), rsT=afl==='ann'?(h>=loop?0:R.lening(rs,rr,loop,h*12,'ann').saldo):rs, VV={v5:[0.05,0],v2:[0.02,0.5],v0:[0,1.2]}, bod=bvar==='eigen'?(bb+bo)/100:VV[bvar][0], dl=bvar==='eigen'?bdeel/100:VV[bvar][1];
 const raw=Math.max(O*(1+dl*(Math.pow(1+g/100,h)-1)),O*Math.pow(1+bod,h)), claim=Math.min(raw,Math.max(0,Wt-rsT)), netto=Math.max(0,Wt-claim-rsT);
 const mh=R.maxHyp({ink:i1+i2,aow,single,rente:rr,rvp:10}).max, werk=afl==='avr'?rs*rr/1200:(rs>0?rs*R.annF(rr,loop*12):0);
 const chk=[['claim',T.claim,claim],['netto',T.netto,netto],['spMax',T.spMax,W*R.staffel(age)/100],['ltv',T.ltv,(rs+O)/W],['mh',T.mh,mh],['werk',T.werk,werk]];
 n++; let f=chk.filter(([nm,a,b2])=>Math.abs(a-b2)>Math.max(1,Math.abs(b2)*1e-6)); if(f.length){bad++; if(fails.length<5) fails.push({W,age,O,g,h,rs,rr,afl,loop,f});}
 if(/NaN|Infinity|undefined/.test(T.txt)){nan++; if(fails.length<8) fails.push({W,O,rs,nan:T.txt.match(/.{30}(NaN|Infinity|undefined).{30}/)?.[0]});}
}
console.log(`Opname-fuzz: ${n-bad}/${n} gelijk · NaN/Infinity in tekst: ${nan} · JS-fouten: ${errs.length?errs.slice(0,3).join('; '):'geen'}`);fails.forEach(x=>console.log(JSON.stringify(x)));
await b.close(); process.exit(bad||nan||errs.length?1:0);})();
