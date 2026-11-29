// Draaien: node tests/ingroeipad.fuzz.test.js   (N=1000 voor een grotere steekproef)
// Onafhankelijke controle van het ingroeipad: elke rij in de tabel en elk jaarpunt in de grafiek
const path=require('path'), base=path.join(__dirname,'..');
const R=require('./referentie');
const {chromium}=require('playwright'); const CH=process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{};
function lening(P,r,jaren,vorm){ return {P,i:r/1200,n:jaren*12,vorm,bal:P,m:0,pmt:P*(r/1200)/(1-Math.pow(1+r/1200,-jaren*12))}; }
function saldoNa(l,maanden){ let b=l.P; for(let m=0;m<Math.min(maanden,l.n);m++){ const int=b*l.i; const a=Math.min(l.vorm==='ann'?l.pmt-int:l.P/l.n, b); b-=a; } return maanden>=l.n?0:b; }
function jaar1(l){ let b=l.P,ri=0,af=0; for(let m=0;m<12&&m<l.n;m++){ const int=b*l.i, a=Math.min(l.vorm==='ann'?l.pmt-int:l.P/l.n,b); ri+=int; af+=a; b-=a; } return (ri+af)/12; }
function ref(s){
  const B=s.W*s.b/100, A=s.W-B-s.eig, bodem=s.bodem/100, g=s.g/100, stap=Math.max(20000,s.stap);
  const basis=lening(A,s.r,30,s.afl); const extra=[]; let frac=s.b/100, hb=B; const steps=[], sa=[], sb=[];
  const saldo=y=> (y===0?A:saldoNa(basis,y*12)) + extra.reduce((x,e)=> x + (y>e.jaar? saldoNa(e.l,(y-e.jaar)*12) : y===e.jaar? e.l.P : 0),0);
  for(let y=0;y<=30;y++){
    const Wy=s.W*Math.pow(1+g,y), aS=saldo(y), markt=hb*(1+s.deel*(Wy/s.W-1)), bod=hb*Math.pow(1+bodem,y), claim=frac>0?Math.max(markt,bod):0;
    if(y>=s.start && (y-s.start)%2===0 && frac>1e-9 && y<30){
      const ink=(s.i1+s.i2)*Math.pow(1+s.inkg/100,y);
      const ruimte = s.fin==='a' ? R.maxHyp({ink, single:s.single, rente:s.r, rvp:s.rvp, label:s.label, studie:s.studie}).max - aS - 1000 : Infinity;
      const koop=Math.min(stap,claim,Math.max(0,ruimte));
      if(koop < Math.min(20000,claim)-0.5){ steps.push({y,u:1,Wy,claim,aS}); }
      else { const d=koop/claim, nf=frac*(1-d); let extraLast=0, nA=aS;
        if(s.fin==='a'){ const l=lening(koop+1000,s.r,30-y,s.afl); extra.push({jaar:y,l}); extraLast=jaar1(l); nA=aS+koop+1000; }
        steps.push({y,Wy,claim,koop,frac,nf,extraLast,nA,markt:markt>=bod}); frac=nf; hb*=1-d; if(frac<1e-6) frac=0; }
    }
    sa.push(aS); sb.push(frac>0?Math.max(hb*(1+s.deel*(Wy/s.W-1)),hb*Math.pow(1+bodem,y)):0);
  }
  return {steps, sa, sb, fracEind:frac};
}
let seed=777; const rnd=()=>{seed=(seed*1103515245+12345)%2147483648; return seed/2147483648;}; const pick=a=>a[Math.floor(rnd()*a.length)];
function scen(){ const single=rnd()<0.5; const b=pick([10,15,20,25,30,40]); const W=pick([250000,300000,380000,450000,550000]);
  return {W, eig:pick([0,0,20000,50000]), b, g:pick([-1,0,2,3,5,8]), r:pick([2.5,3.6,4.25,4.9,5.5]), rvp:pick([5,10,20]), afl:pick(['ann','ann','lin']), label:pick(['E, F, G','C, D','A, B']),
   i1:pick([40000,50000,65000,90000,120000]), i2:single?0:pick([0,25000,45000]), single, studie:pick([0,0,60,150]), inkg:pick([0,2,3.5,6]),
   bvar:pick(['v5','v2','v0','eigen','eigen']), bdeel:pick([0,50,100,120,150]), bmode:pick(['eigen','eigen','rente']), bb:pick([1.5,2,4.5]), bo:pick([0,0.5,1]), stap:pick([20000,25000,40000,100000]), start:pick([2,4,6]), fin:pick(['a','a','a','e'])}; }
(async()=>{ const b=await chromium.launch(CH); const c=await b.newContext(); await c.addInitScript(()=>{try{sessionStorage.setItem('wf_ok','1')}catch(e){}});
 const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.goto(require('url').pathToFileURL(path.join(base,'index.html')).href+'#ingroeihypotheek'); await p.waitForTimeout(300);
 const set=(id,v)=>p.evaluate(([id,v])=>{const el=document.getElementById(id); if(el.type==='checkbox') el.checked=v; else el.value=v; el.dispatchEvent(new Event('input'));},[id,v]);
 const N=+process.env.N||120; let ok=0, bad=0, cmp=0;
 for(let k=0;k<N;k++){ const s=scen(); const VV={v5:[5,0],v2:[2,0.5],v0:[0,1.2]}; s.bodem = s.bvar!=='eigen'? VV[s.bvar][0] : s.bmode==='rente'? s.r : s.bb+s.bo; s.deel = s.bvar!=='eigen'? VV[s.bvar][1] : s.bdeel/100;
  for(const [id,v] of [['i_eigauto',false],['i_w',s.W],['i_eigen',s.eig],['i_bpct',s.b],['i_g',s.g],['i_rente',s.r],['i_rvp',String(s.rvp)],['i_afl',s.afl],['i_label',s.label],['i_ebv',0],['i_ink1',s.i1],['i_ink2',s.i2],['i_single',s.single],['i_aow',false],['i_aow10',false],['i_ver',s.studie],['i_inkg',s.inkg],['i_bvar',s.bvar],['i_bdeel',s.bdeel],['i_bmode',s.bmode],['i_bb',s.bb],['i_bo',s.bo],['i_stap',s.stap],['i_start',String(s.start)],['i_fin',s.fin]]) await set(id,v);
  const T=await p.evaluate(()=>({steps:LAST.ing.steps, sa:LAST.ing.series.a, sb:LAST.ing.series.b, f:LAST.ing.fracEind,
     rows:[...document.querySelectorAll('#i_pad tr')].slice(1).map(tr=>[...tr.children].map(td=>td.textContent))}));
  const Rf=ref(s); const fout=[];
  const near=(a,b,tol,nm)=>{ cmp++; if(!(Math.abs(a-b)<=tol)) fout.push(`${nm}: tool ${a?.toFixed?.(2)} ref ${b?.toFixed?.(2)}`); };
  if(T.steps.length!==Rf.steps.length) fout.push(`aantal stappen ${T.steps.length} vs ${Rf.steps.length}`);
  Rf.steps.forEach((r,i)=>{ const t=T.steps[i]; if(!t) return; if(t.y!==r.y) fout.push(`jaar ${t.y} vs ${r.y}`); if(!!t.uitgesteld!==!!r.u){ fout.push(`jaar ${r.y}: uitgesteld ${!!t.uitgesteld} vs ${!!r.u}`); return; }
    near(t.Wy,r.Wy,0.01,`jr${r.y} woningwaarde`); near(t.claim,r.claim,0.01,`jr${r.y} waarde B`);
    if(!r.u){ near(t.koop,r.koop,0.01,`jr${r.y} overname`); near(t.nieuwFrac,r.nf,1e-9,`jr${r.y} aandeel`); near(t.nieuwA,r.nA,0.5,`jr${r.y} A-deel na`); if(t.markt!==r.markt) fout.push(`jr${r.y} prijsbasis`);
      const row=T.rows[i]; const num=x=>{const neg=/−|-/.test(x); const v=parseFloat(String(x).replace(/[^\d,]/g,'').replace(',','.')); return neg?-v:v;};
      if(s.fin==='a') near(num(row[6]), Math.round(r.extraLast), 0.5, `jr${r.y} extra bruto/mnd (tabel)`); }
    else near(t.nieuwA,r.aS,0.5,`jr${r.y} A-deel (uitgesteld)`); });
  for(let y=0;y<=30;y++){ near(T.sa[y],Rf.sa[y],0.5,`grafiek A jr${y}`); near(T.sb[y],Rf.sb[y],0.5,`grafiek B jr${y}`); }
  near(T.f,Rf.fracEind,1e-9,'aandeel na 30 jaar');
  if(fout.length){ bad++; if(bad<=5) console.log('AFWIJKING', JSON.stringify(s), '\n   ', fout.slice(0,6).join(' | ')); } else ok++;
 }
 console.log(`Ingroeipad: ${ok}/${N} scenario's volledig gelijk · ${cmp} vergelijkingen · JS-fouten: ${errs.length?errs:'geen'}`);
 await b.close(); process.exit(bad?1:0); })();
