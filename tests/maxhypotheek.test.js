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
function ref({ ink, single = false, aow = false, rente, rvp = 10, box1 = 1, duo = 0, kred = 0, kbrut = false, norm = 'acc', werk = true }) {
  const beheer = norm === 'beheer', tr = beheer ? rente : (rvp >= 10 ? rente : Math.max(rente, 5));
  let t1, t3;
  if (beheer) { const k = single ? (aow ? 'alleenAow' : werk ? 'alleen' : 'alleenZonderWerk') : (aow ? 'paarAow' : werk ? 'paar' : 'paarZonderWerk'); t1 = BH[k].b1; t3 = BH[k].b3; }
  else { t1 = R.FL[aow ? 2 : 1]; t3 = R.FL[aow ? 4 : 3]; }
  const a = R.annF(tr, 360), m = duoMnd(duo, 2.33, 35), p1 = rij(t1, ink, tr), p3 = rij(t3, ink, tr), b = BRUT[kol(tr)];
  // Nibud 2027 § 5.2: box 1-ruimte, box 3-lasten × p1/p3, verplichtingen één keer (niet-aftrekbaar gebruteerd); volledig box 3: box 3-tabel zonder brutering
  const basis = box1 > 0
    ? Math.max(0, ink * p1 / 1200 - m * b - kred * 0.02 * (kbrut ? b : 1)) / (a * (box1 + (1 - box1) * p1 / p3))
    : Math.max(0, ink * p3 / 1200 - m - kred * 0.02) / a;
  return basis + ((!beheer && single && ink > 31000) ? 18000 : 0);
}

(async () => {
  const { browser, page, errors } = await openBrowser();
  const t = teller();
  await page.goto(URL_BASE + 'maximale-hypotheek'); await page.waitForTimeout(250);
  const tool = p => page.evaluate(p => maxInkomen({ ...p, duoMnd: duoMaand(p.duo || 0, 2.33, 35) }).maxExcl, p);

  console.log('1. Acceptatie: gelijk aan maxHypotheek en de Nibud-voorbeelden 2027');
  for (const [ink, r, exp] of [[35000, 4.25, 142887], [50000, 4.25, 204124], [70000, 4.25, 294074], [100000, 5, 442419]])
    t.check(`  € ${ink} bij ${r}% = € ${exp}`, Math.round(await tool({ ink, rente: r, rvp: 10 })) === exp);

  console.log('2. Raster: huishouden × AOW × rente × box 1 × studieschuld × krediet × normen');
  let n = 0, bad = 0;
  for (const ink of [28000, 45000, 65000, 90000, 130000]) for (const single of [false, true]) for (const aow of [false, true])
    for (const rente of [1.5, 3.25, 4.25, 5, 6.75]) for (const box1 of [1, 0.75, 0.5, 0.25, 0]) for (const duo of [0, 15000, 50000])
      for (const kred of [0, 10000]) for (const kbrut of kred ? [false, true] : [false]) for (const norm of ['acc', 'beheer']) for (const werk of norm === 'beheer' ? [true, false] : [true]) {
        const p = { ink, single, aow, rente, rvp: 10, box1, duo, kred, kbrut, norm, werk };
        const a = await tool(p), b = ref(p); n++;
        if (Math.abs(a - b) > 0.01) { bad++; if (bad <= 5) console.log('  afwijking', p, a, b); }
      }
  t.check(`  ${n - bad}/${n} combinaties gelijk aan de referentie`, bad === 0);

  console.log('3. Beheertabellen: paar met werk = Trhk tabel 1/3, paar AOW = tabel 2/4');
  t.check('  paar met werk = acceptatie (zonder alleenstaandenbedrag)', Math.round(await tool({ ink: 65000, rente: 4.25, rvp: 10, norm: 'beheer' })) === Math.round(await tool({ ink: 65000, rente: 4.25, rvp: 10 })));
  t.check('  paar AOW = acceptatie AOW', Math.round(await tool({ ink: 40000, aow: true, rente: 4.25, rvp: 10, norm: 'beheer' })) === Math.round(await tool({ ink: 40000, aow: true, rente: 4.25, rvp: 10 })));

  console.log('3b. Nibud-voorbeeld studieschuld 2027: € 20.000, 35 jaar, 2,33% → € 69,69/mnd, € 17.708 lager bij 4,25%');
  const nib = await page.evaluate(() => { const m = duoMaand(20000, 2.33, 35); const a = maxInkomen({ ink: 65000, rente: 4.25, rvp: 10 }).maxExcl, b = maxInkomen({ ink: 65000, rente: 4.25, rvp: 10, duoMnd: m }).maxExcl; return [Math.round(m * 100) / 100, Math.round(a - b)]; });
  t.check(`  maandbedrag ${nib[0]} en verschil ${nib[1]}`, nib[0] === 69.69 && nib[1] === 17708);

  console.log('3c. AOW-leeftijd en tijdlijn');
  const aow = await page.evaluate(() => [['1960-10-10'], ['1961-01-31'], ['1962-03-15'], ['1996-06-01']].map(([g]) => aowDatum(parseDatum(g)).toISOString().slice(0, 10)));
  t.check('  AOW-data: 1960 → 67 jaar, vanaf 1961 → 67 jaar en 3 maanden', JSON.stringify(aow) === JSON.stringify(['2027-10-10', '2028-04-30', '2029-06-15', '2063-09-01']), aow.join(', '));
  for (const [id, v] of [['m_hh', 'alleen'], ['m_ink1', 70000], ['m_geb1', '1962-03-15'], ['m_na1', 35000], ['m_peil', '2027-01-01'], ['m_rente', 4.25], ['m_rvp', 10], ['m_box1', '1'], ['m_jr1', 30], ['m_duo', '0'], ['m_kred', '0'], ['m_label', ''], ['m_norm', 'acc']]) await setInput(page, id, v);
  let k = await page.evaluate(() => [...document.querySelectorAll('#m_kpis .kpi .v')].map(e => e.textContent));
  t.near('  AOW binnen 10 jaar: laagste van vóór (€ 70.000, tabel 1) en na AOW (€ 35.000, tabel 2)', R.num(k[0]), Math.min(ref({ ink: 70000, single: true, rente: 4.25 }), ref({ ink: 35000, single: true, aow: true, rente: 4.25 })));
  await setInput(page, 'm_hh', 'samen'); await setInput(page, 'm_ink2', 40000); await setInput(page, 'm_geb2', '1990-01-01'); await setInput(page, 'm_na2', 0);
  k = await page.evaluate(() => [...document.querySelectorAll('#m_kpis .kpi .v')].map(e => e.textContent));
  // na AOW aanvrager: inkomens 35.000 + 40.000, hoogste inkomen = partner (niet-AOW) → tabel 1 (art. 3 lid 7)
  t.near('  paar: na AOW geldt tabel van consument met hoogste inkomen', R.num(k[0]), Math.min(ref({ ink: 110000, rente: 4.25 }), ref({ ink: 75000, rente: 4.25 })));
  console.log('3d. Einde renteaftrek binnen 10 jaar → vanaf dat moment box 3');
  await setInput(page, 'm_geb1', '1996-06-01'); await setInput(page, 'm_geb2', '1996-06-01'); await setInput(page, 'm_ink2', 0); await setInput(page, 'm_ink1', 65000);
  await setInput(page, 'm_box1', '0.75'); await setInput(page, 'm_jr1', 8);
  k = await page.evaluate(() => [...document.querySelectorAll('#m_kpis .kpi .v')].map(e => e.textContent));
  t.near('  75% box 1 met nog 8 jaar aftrek → toets als 100% box 3 bepalend', R.num(k[0]), Math.min(ref({ ink: 65000, rente: 4.25, box1: 0.75 }), ref({ ink: 65000, rente: 4.25, box1: 0 })));
  await setInput(page, 'm_jr1', 30);
  k = await page.evaluate(() => [...document.querySelectorAll('#m_kpis .kpi .v')].map(e => e.textContent));
  t.near('  75% box 1 met 30 jaar aftrek → gesplitst 75/25', R.num(k[0]), ref({ ink: 65000, rente: 4.25, box1: 0.75 }));

  console.log('4. Bediening: invoer → resultaat, overzicht per rente en effect-tabellen');
  for (const [id, v] of [['m_hh', 'samen'], ['m_ink1', 65000], ['m_ink2', 0], ['m_geb1', '1996-06-01'], ['m_geb2', '1996-06-01'], ['m_jr1', 30], ['m_rente', 4.25], ['m_rvp', 10], ['m_box1', '1'], ['m_duo', '0'], ['m_kred', '0'], ['m_label', ''], ['m_norm', 'acc']]) await setInput(page, id, v);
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

  console.log('5. Afdrukken rekenrapport');
  await page.goto(URL_BASE + 'maximale-hypotheek'); await page.waitForTimeout(200);
  await page.evaluate(() => { window.__p = []; window.open = () => { const doc = { html: '', write(h) { this.html += h; }, close() { window.__p.push(this.html); } }; return { document: doc, focus() {}, print() {} }; }; });
  await page.click('#p-max .intro .btn'); await page.waitForTimeout(150);
  const html = await page.evaluate(() => window.__p[0] || '');
  t.check('  rapport bevat samenvatting, uitgangspunten, opbouw, rente-overzicht en effect-tabellen', ['Rekenrapport Maximale hypotheek', 'Uitgangspunten', 'Opbouw', 'Overzicht per rente', 'Effect studieschuld'].every(s => html.includes(s)));

  t.check('Geen JavaScript-fouten', errors.length === 0, errors.join('; '));
  console.log(`\nMax. hypotheek: ${t.ok} geslaagd, ${t.fout} mislukt`);
  await browser.close(); process.exit(t.fout ? 1 : 0);
})();
