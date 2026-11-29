// Test van het tabblad "Max. hypotheek": acceptatie (Trhk 2027), studieschuld, krediet, box 1/box 3 en NHG-beheercriteria.
const path = require('path');
const R = require('./referentie');
const BH = require(path.join(__dirname, '..', 'data', 'nhg-2027-beheertabellen.json'));
const { URL_BASE, openBrowser, teller, setInput } = require('./helpers');

const G = [1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5];
const kol = r => { const rr = Math.round(r * 1000) / 1000; const c = G.findIndex(g => rr <= g); return c < 0 ? 11 : c; };
const rij = (rows, ink, r) => { let row = rows[0]; for (const x of rows) if (x[0] > 0 && ink >= x[0]) row = x; return row[kol(r) + 1]; };
const BRUT = [1.05, 1.05, 1.10, 1.15, 1.20, 1.20, 1.25, 1.30, 1.30, 1.35, 1.40, 1.40];
const duoMnd = (s, r, j) => { if (!s) return 0; const i = r / 1200, n = j * 12; return s * i / (1 - Math.pow(1 + i, -n)); };
function ref({ ink, single = false, aow = false, rente, rvp = 10, box1 = 1, duo = 0, kred = 0, norm = 'acc', werk = true }) {
  const beheer = norm === 'beheer', tr = beheer ? rente : (rvp >= 10 ? rente : Math.max(rente, 5));
  let t1, t3;
  if (beheer) { const k = single ? (aow ? 'alleenAow' : werk ? 'alleen' : 'alleenZonderWerk') : (aow ? 'paarAow' : werk ? 'paar' : 'paarZonderWerk'); t1 = BH[k].b1; t3 = BH[k].b3; }
  else { t1 = R.FL[aow ? 2 : 1]; t3 = R.FL[aow ? 4 : 3]; }
  const a = R.annF(tr, 360), m = duoMnd(duo, 2.57, 35);
  const M1 = Math.max(0, ink * rij(t1, ink, tr) / 1200 - m * BRUT[kol(tr)] - kred * 0.02) / a;
  const M3 = Math.max(0, ink * rij(t3, ink, tr) / 1200 - m - kred * 0.02) / a;
  const basis = box1 >= 1 ? M1 : box1 <= 0 ? M3 : (M1 > 0 && M3 > 0 ? 1 / (box1 / M1 + (1 - box1) / M3) : 0);
  return basis + ((!beheer && single && ink > 31000) ? 18000 : 0);
}

(async () => {
  const { browser, page, errors } = await openBrowser();
  const t = teller();
  await page.goto(URL_BASE + 'maximale-hypotheek'); await page.waitForTimeout(250);
  const tool = p => page.evaluate(p => maxInkomen({ ...p, duoMnd: duoMaand(p.duo || 0, 2.57, 35) }).maxExcl, p);

  console.log('1. Acceptatie: gelijk aan maxHypotheek en de Nibud-voorbeelden 2027');
  for (const [ink, r, exp] of [[35000, 4.25, 142887], [50000, 4.25, 204124], [70000, 4.25, 294074], [100000, 5, 442419]])
    t.check(`  € ${ink} bij ${r}% = € ${exp}`, Math.round(await tool({ ink, rente: r, rvp: 10 })) === exp);

  console.log('2. Raster: huishouden × AOW × rente × box 1 × studieschuld × krediet × normen');
  let n = 0, bad = 0;
  for (const ink of [28000, 45000, 65000, 90000, 130000]) for (const single of [false, true]) for (const aow of [false, true])
    for (const rente of [1.5, 3.25, 4.25, 5, 6.75]) for (const box1 of [1, 0.75, 0.5, 0.25, 0]) for (const duo of [0, 15000, 50000])
      for (const kred of [0, 10000]) for (const norm of ['acc', 'beheer']) for (const werk of norm === 'beheer' ? [true, false] : [true]) {
        const p = { ink, single, aow, rente, rvp: 10, box1, duo, kred, norm, werk };
        const a = await tool(p), b = ref(p); n++;
        if (Math.abs(a - b) > 0.01) { bad++; if (bad <= 5) console.log('  afwijking', p, a, b); }
      }
  t.check(`  ${n - bad}/${n} combinaties gelijk aan de referentie`, bad === 0);

  console.log('3. Beheertabellen: paar met werk = Trhk tabel 1/3, paar AOW = tabel 2/4');
  t.check('  paar met werk = acceptatie (zonder alleenstaandenbedrag)', Math.round(await tool({ ink: 65000, rente: 4.25, rvp: 10, norm: 'beheer' })) === Math.round(await tool({ ink: 65000, rente: 4.25, rvp: 10 })));
  t.check('  paar AOW = acceptatie AOW', Math.round(await tool({ ink: 40000, aow: true, rente: 4.25, rvp: 10, norm: 'beheer' })) === Math.round(await tool({ ink: 40000, aow: true, rente: 4.25, rvp: 10 })));

  console.log('4. Bediening: invoer → resultaat, overzicht per rente en effect-tabellen');
  for (const [id, v] of [['m_hh', 'samen'], ['m_ink1', 65000], ['m_ink2', 0], ['m_aow', false], ['m_rente', 4.25], ['m_rvp', 10], ['m_box1', '1'], ['m_duo', '0'], ['m_kred', '0'], ['m_label', ''], ['m_norm', 'acc']]) await setInput(page, id, v);
  const kpi = await page.evaluate(() => [...document.querySelectorAll('#m_kpis .kpi .v')].map(e => e.textContent));
  t.near('  KPI max. hypotheek (€ 65.000, 4,25%)', R.num(kpi[0]), 265361);
  const rt = await page.evaluate(() => [...document.querySelectorAll('#m_rtbl tr')].slice(1, 14).map(tr => tr.children[2].textContent));
  const rentes = [1.5, 1.75, 2.25, 2.75, 3.25, 3.75, 4.25, 4.75, 5, 5.25, 5.75, 6.25, 6.75];
  t.check('  overzicht per rente: 13 rijen gelijk aan referentie', rt.length === 13 && rentes.every((r, i) => Math.abs(R.num(rt[i]) - ref({ ink: 65000, rente: r })) <= 1));
  await setInput(page, 'm_duo', '25000'); await setInput(page, 'm_kred', '10000'); await setInput(page, 'm_box1', '0.5'); await setInput(page, 'm_label', 'A, B');
  const k2 = await page.evaluate(() => [...document.querySelectorAll('#m_kpis .kpi .v')].map(e => e.textContent));
  const r2 = ref({ ink: 65000, rente: 4.25, box1: 0.5, duo: 25000, kred: 10000 });
  t.near('  DUO € 25.000 + krediet € 10.000 + 50% box 1', R.num(k2[0]), r2);
  t.near('  + energielabel A/B (€ 10.000)', R.num(k2[1]), r2 + 10000);
  t.check('  effect-tabellen gevuld (DUO 6, box 1 5, krediet 4 rijen)', await page.evaluate(() => [document.querySelectorAll('#m_gduo tr').length, document.querySelectorAll('#m_gbox tr').length, document.querySelectorAll('#m_gkred tr').length].join()) === '8,6,5');

  t.check('Geen JavaScript-fouten', errors.length === 0, errors.join('; '));
  console.log(`\nMax. hypotheek: ${t.ok} geslaagd, ${t.fout} mislukt`);
  await browser.close(); process.exit(t.fout ? 1 : 0);
})();
