// Test van de rekentool (normen 2027): maximale hypotheek, ingroei- en opnamehypotheek.
// Draaien: node tests/rekentool.test.js   (VERBOSE=1 toont ook geslaagde controles)
const R = require('./referentie');
const { URL_BASE, openBrowser, teller, setInput } = require('./helpers');

(async () => {
  const { browser, page, errors } = await openBrowser();
  const t = teller();
  await page.goto(URL_BASE + 'ingroeihypotheek'); await page.waitForTimeout(200);

  console.log('1. Maximale hypotheek — validatie tegen Nibud Advies hypotheeknormen 2027 (tabel 3 en 4)');
  const NIBUD = { 4.25: [142887, 204124, 294074, 467537], 5: [135830, 194043, 279267, 442419] };
  for (const r of [4.25, 5]) {
    const got = await page.evaluate(r => [35000, 50000, 70000, 100000].map(i => Math.round(maxHypotheek({ inkomen: i, aow: false, alleenstaand: false, rente: r, rvp: 10, label: 'E, F, G', ebv: 0 }).max)), r);
    t.check(`Nibud-voorbeelden bij ${r}%`, JSON.stringify(got) === JSON.stringify(NIBUD[r]), got.join(' / '));
  }
  const st = await page.evaluate(() => { const a = { inkomen: 50000, aow: false, alleenstaand: false, rente: 3.75, rvp: 10, label: 'E, F, G', ebv: 0 }; return Math.round(maxHypotheek(a).max - maxHypotheek({ ...a, studie: 72.21 }).max); });
  t.check('Nibud-voorbeeld studieschuld (€ 72,21 bij 3,75% → € 18.711 lager)', st === 18711, String(st));

  console.log('2. Maximale hypotheek — raster van 2.400 combinaties tegen de Trhk-tabellen 2027');
  let n = 0, bad = 0;
  for (const ink of [12000, 30999, 31000, 31500, 45000, 57000, 80819, 99999, 125000, 180000])
    for (const r of [1.2, 1.5, 1.501, 3.0, 4.25, 4.5, 4.501, 6.5, 6.51, 8])
      for (const rvp of [5, 10]) for (const aow of [false, true]) for (const single of [false, true])
        for (const label of ['E, F, G', 'C, D', 'A++++']) {
          const tool = await page.evaluate(a => maxHypotheek(a).max, { inkomen: ink, aow, alleenstaand: single, rente: r, rvp, label, ebv: 12000, studie: 150 });
          const ref = R.maxHyp({ ink, aow, single, rente: r, rvp, label, ebv: 12000, studie: 150 }).max;
          n++; if (Math.abs(tool - ref) > 0.01) { bad++; if (bad <= 5) console.log('  afwijking', { ink, r, rvp, aow, single, label, tool, ref }); }
        }
  t.check(`Raster ${n - bad}/${n} gelijk`, bad === 0);

  console.log('2b. AOW-leeftijd binnen 10 jaar — laagste van toets vóór (tabel 1) en na AOW (tabel 2)');
  for (const [ink, na, r, rvp, single] of [[70000, 32000, 4.2, 10, false], [55000, 48000, 3.8, 20, false], [42000, 40000, 4.6, 5, true], [90000, 25000, 4.0, 10, true]]) {
    const tool = await page.evaluate(([ink, na, r, rvp, single]) => { const m = maxHypotheekAow({ inkomen: ink, alleenstaand: single, rente: r, rvp, label: 'E, F, G', ebv: 0 }, na); return [m.max, m.bindend]; }, [ink, na, r, rvp, single]);
    const voor = R.maxHyp({ ink, aow: false, single, rente: r, rvp }).max, naM = R.maxHyp({ ink: na, aow: true, single, rente: r, rvp }).max;
    t.near(`  inkomen ${ink} / na AOW ${na}: maximum`, tool[0], Math.min(voor, naM));
    t.check(`  inkomen ${ink} / na AOW ${na}: bindend ${naM < voor ? 'na' : 'voor'} AOW`, tool[1] === (naM < voor ? 'na' : 'voor'));
  }
  // via de invoer van de rekentool (ingroei)
  await page.goto(URL_BASE + 'ingroeihypotheek'); await page.waitForTimeout(150);
  for (const [id, v] of [['i_eigauto', false], ['i_w', 450000], ['i_eigen', 0], ['i_bpct', 20], ['i_rente', 4.2], ['i_rvp', 10], ['i_label', 'E, F, G'], ['i_ink1', 70000], ['i_ink2', 0], ['i_aow', false], ['i_aow10', true], ['i_na1', 32000], ['i_na2', 0], ['i_ebv', 0]]) await setInput(page, id, v);
  const kpiAow = await page.evaluate(() => [...document.querySelectorAll('#i_kpis .kpi .v')].map(e => e.textContent));
  t.near('  rekentool ingroei: max. hypotheek met AOW binnen 10 jaar', R.num(kpiAow[3]), Math.min(R.maxHyp({ ink: 70000, rente: 4.2, rvp: 10 }).max, R.maxHyp({ ink: 32000, aow: true, rente: 4.2, rvp: 10 }).max));
  t.check('  invoervelden "inkomen na AOW" zichtbaar', await page.isVisible('#i_na1'));
  await setInput(page, 'i_aow10', false);
  t.check('  invoervelden "inkomen na AOW" verborgen zonder vinkje', !(await page.isVisible('#i_na1')));

  console.log('3. Ingroeihypotheek');
  const ING = [
    { W: 450000, eig: 0, b: 20, g: 3, r: 4.2, rvp: 10, afl: 'ann', label: 'C, D', i1: 62000, i2: 30000, woz: 450000 },
    { W: 600000, eig: 50000, b: 30, g: 3, r: 3.8, rvp: 5, afl: 'lin', label: 'A, B', i1: 95000, i2: 0, woz: 580000 },
  ];
  for (const s of ING) {
    await page.goto(URL_BASE + 'ingroeihypotheek'); await page.waitForTimeout(150);
    for (const [id, v] of [['i_bvar', 'eigen'], ['i_bdeel', 100], ['i_eigauto', false], ['i_w', s.W], ['i_eigen', s.eig], ['i_bpct', s.b], ['i_g', s.g], ['i_rente', s.r], ['i_rvp', s.rvp], ['i_afl', s.afl], ['i_label', s.label], ['i_ink1', s.i1], ['i_ink2', s.i2], ['i_woz', s.woz], ['i_ebv', 0], ['i_tax', 'auto'], ['i_bb', 4.5], ['i_bo', 0.5]]) await setInput(page, id, v);
    const B = s.W * s.b / 100, A = s.W - B - s.eig, ink = s.i1 + s.i2;
    const l = R.lening(A, s.r, 30, 12, s.afl), bruto = (l.rente1 + l.aflossing1) / 12;
    const netto = bruto - R.fiscaalVoordeel(l.rente1, s.woz, Math.max(s.i1, s.i2)) / 12;
    const kpi = await page.evaluate(() => [...document.querySelectorAll('#i_kpis .kpi .v')].map(e => e.textContent));
    const pre = `  W ${s.W}:`;
    t.near(`${pre} A-deel`, R.num(kpi[0]), A); t.near(`${pre} B-deel`, R.num(kpi[1]), B);
    t.near(`${pre} max. hypotheek`, R.num(kpi[3]), R.maxHyp({ ink, rente: s.r, rvp: s.rvp, label: s.label }).max);
    t.near(`${pre} B-deel na 10 jaar`, R.num(kpi[2]), Math.max(s.b / 100 * s.W * Math.pow(1 + s.g / 100, 10), B * Math.pow(1.05, 10)));
    t.near(`${pre} netto maandlast`, R.num(await page.textContent('#i_mb1')), netto);
    const maand = await page.evaluate(() => [...document.querySelectorAll('#i_maand tr')].map(tr => [...tr.children].map(td => td.textContent)));
    const brutoRij = maand.find(r => r[0] === 'Bruto maandlast'); t.near(`${pre} bruto maandlast`, R.num(brutoRij[1]), bruto);
    const rij = await page.evaluate(() => [...[...document.querySelectorAll('#i_pad tr')][1].children].map(td => td.textContent));
    t.near(`${pre} ingroeipad jaar 2 woningwaarde`, R.num(rij[1]), s.W * Math.pow(1 + s.g / 100, 2));
    t.near(`${pre} ingroeipad jaar 2 waarde B-deel`, R.num(rij[2]), Math.max(s.b / 100 * s.W * Math.pow(1 + s.g / 100, 2), B * Math.pow(1.05, 2)));
  }

  console.log('3-. Eigen geld en kosten koper (standaardvoorbeeld € 75.000, woning € 450.000)');
  await page.goto(URL_BASE + 'ingroeihypotheek'); await page.waitForTimeout(150);
  for (const [id, v] of [['i_eigauto', true], ['i_w', 450000], ['i_bpct', 20], ['i_ink1', 45000], ['i_ink2', 30000], ['i_single', false], ['i_aow', false], ['i_aow10', false], ['i_ver', 0], ['i_rente', 4.2], ['i_rvp', '10'], ['i_label', 'C, D'], ['i_ebv', 0], ['i_starter', false], ['i_nhg', false], ['i_kk_not', ''], ['i_kk_mak', ''], ['i_kk_tax', '']]) await setInput(page, id, v);
  const mx = R.maxHyp({ ink: 75000, rente: 4.2, rvp: 10, label: 'C, D' }).max, nodig = 450000 - 90000 - mx;
  let L = await page.evaluate(() => ({ e: LAST.ing.eigenInbreng, A: LAST.ing.A, okA: LAST.ing.okA, ovb: LAST.ing.ovb, kk: LAST.ing.kkBekend, min: LAST.ing.minEigen, aanvraag: LAST.ing.kkOpAanvraag.length }));
  t.near('  eigen inbreng automatisch = woning − B-deel − max. hypotheek', L.e, nodig);
  t.check('  A-deel past dan precies binnen de toets', L.okA && Math.abs(L.A - mx) < 1);
  t.near('  overdrachtsbelasting 2% van € 450.000', L.ovb, 9000);
  t.near('  minimaal eigen geld = eigen inbreng + kosten koper (posten op aanvraag leeg)', L.min, nodig + 9000);
  t.check('  6 posten op aanvraag zolang er geen offerte is ingevuld', L.aanvraag === 6);
  await setInput(page, 'i_starter', true); await setInput(page, 'i_nhg', true); await setInput(page, 'i_kk_not', 2500); await setInput(page, 'i_kk_tax', 800);
  L = await page.evaluate(() => ({ ovb: LAST.ing.ovb, nhg: LAST.ing.nhgProv, kk: LAST.ing.kkBekend, min: LAST.ing.minEigen, aanvraag: LAST.ing.kkOpAanvraag.length }));
  t.check('  starter en woning ≤ € 615.000 → geen overdrachtsbelasting', L.ovb === 0);
  t.near('  NHG-provisie 0,4% over A-deel', L.nhg, 0.004 * mx);
  t.near('  kosten koper met offertes notaris € 2.500 en taxatie € 800', L.kk, 0.004 * mx + 3300);
  t.check('  nog 4 posten op aanvraag', L.aanvraag === 4);
  await setInput(page, 'i_w', 700000);
  t.near('  starter maar woning boven € 615.000 → volledig 2%', await page.evaluate(() => LAST.ing.ovb), 14000);
  t.check('  leeg kostenveld blijft "op aanvraag" na opmaak', await page.evaluate(() => { const el = document.getElementById('i_kk_mak'); el.dispatchEvent(new Event('blur')); return el.value === '' && el.placeholder === 'op aanvraag'; }));
  for (const [id, v] of [['i_w', 450000], ['i_starter', false], ['i_nhg', false], ['i_kk_not', 1500], ['i_kk_mak', 3500], ['i_kk_tax', 850], ['i_eigauto', false], ['i_eigen', 0]]) await setInput(page, id, v);
  t.check('  richtbedragen herkend (notaris, makelaar, taxatie)', await page.evaluate(() => LAST.ing.kkPosten.filter(x => x.rb).length === 3 && Math.abs(LAST.ing.kkBekend - 9000 - 5850) < 1));

  console.log('3a. Ingroeipad met leenruimte-toets (onafhankelijk nagespeeld)');
  for (const s of [
    { W: 450000, eig: 0, b: 20, g: 3, r: 4.2, rvp: 10, afl: 'ann', label: 'C, D', i1: 62000, i2: 30000, single: false, stap: 25000, fin: 'a' },
    { W: 277655, eig: 0, b: 20, g: 3, r: 4.25, rvp: 10, afl: 'ann', label: 'E, F, G', i1: 50000, i2: 0, single: true, stap: 25000, fin: 'a' },
    { W: 317320, eig: 0, b: 30, g: 3, r: 4.25, rvp: 10, afl: 'ann', label: 'E, F, G', i1: 50000, i2: 0, single: true, stap: 50000, fin: 'a' },
    { W: 277655, eig: 0, b: 20, g: 3, r: 4.25, rvp: 10, afl: 'lin', label: 'E, F, G', i1: 50000, i2: 0, single: true, stap: 25000, fin: 'e' },
  ]) {
    await page.goto(URL_BASE + 'ingroeihypotheek'); await page.waitForTimeout(120);
    for (const [id, v] of [['i_bvar', 'eigen'], ['i_bdeel', 100], ['i_eigauto', false], ['i_w', s.W], ['i_eigen', s.eig], ['i_bpct', s.b], ['i_g', s.g], ['i_rente', s.r], ['i_rvp', s.rvp], ['i_afl', s.afl], ['i_label', s.label], ['i_ink1', s.i1], ['i_ink2', s.i2], ['i_single', s.single], ['i_aow', false], ['i_aow10', false], ['i_ver', 0], ['i_inkg', 2], ['i_ebv', 0], ['i_bmode', 'eigen'], ['i_bb', 4.5], ['i_bo', 0.5], ['i_stap', s.stap], ['i_start', '2'], ['i_fin', s.fin]]) await setInput(page, id, v);
    const tool = await page.evaluate(() => ({ steps: LAST.ing.steps.map(x => x.uitgesteld ? { y: x.y, u: 1 } : { y: x.y, k: Math.round(x.koop) }), f: LAST.ing.fracEind }));
    const ref = R.ingroeiPad({ W: s.W, bpct: s.b / 100, eig: s.eig, rente: s.r, rvp: s.rvp, afl: s.afl, g: s.g / 100, bodem: 0.05, ink: s.i1 + s.i2, inkg: 0.02, single: s.single, label: s.label, stap: s.stap, start: 2, fin: s.fin });
    const refS = ref.steps.map(x => x.uitgesteld ? { y: x.y, u: 1 } : { y: x.y, k: Math.round(x.koop) });
    const gelijk = tool.steps.length === refS.length && tool.steps.every((x, i) => x.y === refS[i].y && !!x.u === !!refS[i].u && (x.u || Math.abs(x.k - refS[i].k) <= 1)) && Math.abs(tool.f - ref.fracEind) < 1e-6;
    t.check(`  ${s.single ? 'alleenstaand' : 'paar'} € ${s.i1 + s.i2}, B ${s.b}%, ${s.fin === 'a' ? 'via A-deel' : 'eigen middelen'}: ${refS.map(x => x.u ? x.y + ':uitgesteld' : x.y + ':' + x.k).join(' ')}`, gelijk, gelijk ? '' : 'tool: ' + JSON.stringify(tool.steps));
  }

  console.log('3b. Bodemrente: eigen percentage of gelijk aan rente A-deel; voorbeeld 10% waardestijging');
  await page.goto(URL_BASE + 'ingroeihypotheek'); await page.waitForTimeout(150);
  for (const [id, v] of [['i_bvar', 'eigen'], ['i_bdeel', 100], ['i_eigauto', false], ['i_w', 450000], ['i_eigen', 0], ['i_bpct', 20], ['i_g', 1], ['i_rente', 4.2], ['i_bmode', 'rente']]) await setInput(page, id, v);
  let kb = await page.evaluate(() => [...document.querySelectorAll('#i_kpis .kpi .v')].map(e => e.textContent));
  t.near('  bodem = rente A-deel (4,2%): B-deel na 10 jaar', R.num(kb[2]), Math.max(0.2 * 450000 * Math.pow(1.01, 10), 90000 * Math.pow(1.042, 10)));
  await setInput(page, 'i_bmode', 'eigen'); await setInput(page, 'i_bb', 2); await setInput(page, 'i_bo', 0);
  kb = await page.evaluate(() => [...document.querySelectorAll('#i_kpis .kpi .v')].map(e => e.textContent));
  t.near('  bodem 2%, waardestijging 1%: bodem bepalend', R.num(kb[2]), 90000 * Math.pow(1.02, 10));
  await setInput(page, 'i_g', 10);
  kb = await page.evaluate(() => [...document.querySelectorAll('#i_kpis .kpi .v')].map(e => e.textContent));
  t.near('  bodem 2%, waardestijging 10%: aandeel in de waarde bepalend', R.num(kb[2]), 90000 * Math.pow(1.10, 10));
  t.check('  voorbeeldtekst: B-deel € 90.000, 10% stijging → € 9.000', /€\s9\.000/.test(await page.textContent('#i_bvb')));
  await setInput(page, 'i_bb', 4.5); await setInput(page, 'i_bo', 0.5); await setInput(page, 'i_g', 3);

  console.log('3c. Drie varianten B-deel (B-deel € 90.000, na 10 jaar)');
  const V = { v5: [0.05, 0], v2: [0.02, 0.5], v0: [0, 1.2] };
  const afr = (bod, deel, g) => Math.max(90000 * (1 + deel * (Math.pow(1 + g, 10) - 1)), 90000 * Math.pow(1 + bod, 10));
  for (const [k, [bod, deel]] of Object.entries(V)) for (const g of [-1, 0, 2, 4, 8]) {
    await setInput(page, 'i_bvar', k); await setInput(page, 'i_g', g);
    kb = await page.evaluate(() => [...document.querySelectorAll('#i_kpis .kpi .v')].map(e => e.textContent));
    t.near(`  ${k} (bodem ${bod * 100}%, ${deel * 100}% waardestijging) bij ${g}% p.j.`, R.num(kb[2]), afr(bod, deel, g / 100));
  }
  await setInput(page, 'i_g', 4);
  const tb = await page.evaluate(() => [...document.querySelectorAll('#i_bvartbl tr')].slice(1, 4).map(r => [...r.cells].map(c => c.textContent)));
  t.near('  vergelijkingstabel: v5 bij 0%', R.num(tb[0][1]), 90000 * Math.pow(1.05, 10));
  t.near('  vergelijkingstabel: v2 bij 6%', R.num(tb[1][4]), afr(0.02, 0.5, 0.06));
  t.near('  vergelijkingstabel: v0 bij 4%', R.num(tb[2][3]), afr(0, 1.2, 0.04));
  t.check('  omslagpunt v2 ≈ 3,7% p.j.', /3,7%/.test(tb[1][6]), tb[1][6]);
  t.check('  bodemkeuzes verborgen bij vaste variant', await page.evaluate(() => document.getElementById('i_beigw').hidden));
  await setInput(page, 'i_bvar', 'eigen'); await setInput(page, 'i_bdeel', 100); await setInput(page, 'i_g', 3);

  console.log('4. Opnamehypotheek');
  const OP = [
    { W: 550000, age: 72, O: 110000, g: 3, H: 12, rs: 80000, rr: 3.9, afl: 'avr', loop: 20, prem: 1 },
    { W: 400000, age: 80, O: 120000, g: 6, H: 20, rs: 60000, rr: 4.5, afl: 'ann', loop: 15, prem: 1 },
    { W: 300000, age: 85, O: 120000, g: -2, H: 15, rs: 100000, rr: 4, afl: 'avr', loop: 20, prem: 1.5 },
  ];
  await page.goto(URL_BASE + 'opnamehypotheek'); await page.waitForTimeout(150);
  for (const s of OP) {
    for (const [id, v] of [['o_bvar', 'eigen'], ['o_bdeel', 100], ['o_w', s.W], ['o_age', s.age], ['o_opn', s.O], ['o_g', s.g], ['o_h', s.H], ['o_rs', s.rs], ['o_rr', s.rr], ['o_afl', s.afl], ['o_loop', s.loop], ['o_prem', s.prem], ['o_bb', 4.5], ['o_bo', 0.5]]) await setInput(page, id, v);
    const Wt = s.W * Math.pow(1 + s.g / 100, s.H);
    const rs = s.afl === 'ann' ? (s.H >= s.loop ? 0 : R.lening(s.rs, s.rr, s.loop, s.H * 12, 'ann').saldo) : s.rs;
    const claim = Math.min(Math.max(s.O / s.W * Wt, s.O * Math.pow(1.05, s.H)), Math.max(0, Wt - rs));
    const kpi = await page.evaluate(() => [...document.querySelectorAll('#o_kpis .kpi .v')].map(e => e.textContent));
    const pre = `  W ${s.W}, ${s.age} jr, groei ${s.g}%:`;
    t.near(`${pre} staffelmaximum`, R.num(kpi[0]), s.W * R.staffel(s.age) / 100);
    t.near(`${pre} netto uitkering`, R.num(await page.textContent('#o_mb1')), s.O * (1 - s.prem / 100));
    t.near(`${pre} afrekening na ${s.H} jaar`, R.num(kpi[2]), claim);
    t.near(`${pre} netto erfgenamen`, R.num(kpi[3]), Math.max(0, Wt - claim - rs));
  }

  console.log('4b. Opnamehypotheek: drie varianten, opname € 0 en restschuld boven woningwaarde');
  for (const [id, v] of [['o_w', 500000], ['o_age', 75], ['o_opn', 100000], ['o_rs', 0], ['o_h', 15], ['o_prem', 1], ['o_afl', 'avr']]) await setInput(page, id, v);
  const ov = { v5: [0.05, 0], v2: [0.02, 0.5], v0: [0, 1.2] };
  for (const [k, [bod, dl]] of Object.entries(ov)) for (const g of [0, 3, 6]) {
    await setInput(page, 'o_bvar', k); await setInput(page, 'o_g', g);
    const c = await page.evaluate(() => LAST.op.c.claim);
    t.near(`  ${k} bij ${g}% p.j.: afrekening na 15 jaar`, c, Math.max(100000 * (1 + dl * (Math.pow(1 + g / 100, 15) - 1)), 100000 * Math.pow(1 + bod, 15)));
  }
  const ot = await page.evaluate(() => [...document.querySelectorAll('#o_bvartbl tr')].slice(1, 4).map(r => [...r.cells].map(c => c.textContent)));
  t.near('  vergelijkingstabel v2 bij 4%', R.num(ot[1][3]), Math.max(100000 * (1 + 0.5 * (Math.pow(1.04, 15) - 1)), 100000 * Math.pow(1.02, 15)));
  t.check('  omslagpunt v2 getoond', /p\.j\./.test(ot[1][7]), ot[1][7]);
  await setInput(page, 'o_opn', 0);
  t.check('  opname € 0: "Vul een gewenste opname in"', (await page.textContent('#o_hero')).includes('Vul een gewenste opname in'));
  await setInput(page, 'o_opn', 50000); await setInput(page, 'o_rs', 600000); await setInput(page, 'o_g', 0);
  t.check('  restschuld > woningwaarde: tekort € 100.000 in afrekening', /Niet gedekte restschuld[\s\S]*100\.000/.test(await page.textContent('#o_exit1')));
  t.check('  restschuld > woningwaarde: toetsregel', (await page.textContent('#o_checks')).includes('niet gedekt'));
  for (const [id, v] of [['o_bvar', 'eigen'], ['o_bdeel', 100], ['o_rs', 80000], ['o_g', 3]]) await setInput(page, id, v);

  console.log('5. Afdrukken: rekenrapporten en handouts worden zonder fouten opgebouwd');
  await page.evaluate(() => { window.__printed = []; window.open = () => { const doc = { html: '', write(h) { this.html += h; }, close() { window.__printed.push(this.html); } }; return { document: doc, focus() {}, print() {} }; }; });
  for (const [route, knop, moet] of [
    ['ingroeihypotheek', '#p-ingroei .intro .btn', ['Rekenrapport Ingroeihypotheek', 'Uitgangspunten', 'Toetsing aan de normen 2027', 'Ingroeipad', 'Aandachtspunten en compliance']],
    ['opnamehypotheek', '#p-opname .intro .btn', ['Rekenrapport Opnamehypotheek', 'Uitgangspunten', 'Scenario', 'Vergelijking met de opeethypotheek', 'Aandachtspunten en compliance']],
    ['presentatie-ingroeihypotheek', '#deck-ingroei [data-a=print]', ['Uitleg', 'Ingroeihypotheek', 'Belangrijk']],
    ['presentatie-opnamehypotheek', '#deck-opname [data-a=print]', ['Uitleg', 'Opnamehypotheek', 'Belangrijk']],
  ]) {
    await page.goto(URL_BASE + route); await page.waitForTimeout(200);
    await page.evaluate(() => { window.__printed = []; window.open = () => { const doc = { html: '', write(h) { this.html += h; }, close() { window.__printed.push(this.html); } }; return { document: doc, focus() {}, print() {} }; }; });
    await page.click(knop); await page.waitForTimeout(150);
    const html = await page.evaluate(() => window.__printed[0] || '');
    const mist = moet.filter(m => !html.includes(m));
    t.check(`  afdruk ${route}`, html.length > 2000 && mist.length === 0, mist.length ? 'ontbreekt: ' + mist.join(', ') : `${Math.round(html.length / 1024)} kB`);
    if (route.startsWith('presentatie')) { const n = (html.match(/<h4>Uitleg<\/h4>/g) || []).length; const s = await page.evaluate(r => document.querySelectorAll('#deck-' + (r.includes('ingroei') ? 'ingroei' : 'opname') + ' .slide').length, route); t.check(`  handout ${route}: uitleg bij elke dia (${n}/${s})`, n === s); }
  }

  t.check('Site staat op noindex', await page.evaluate(() => /noindex/.test(document.querySelector('meta[name=robots]')?.content || '')));
  t.check('Geen JavaScript-fouten', errors.length === 0, errors.join('; '));
  console.log(`\nRekentool: ${t.ok} geslaagd, ${t.fout} mislukt`);
  await browser.close(); process.exit(t.fout ? 1 : 0);
})();
