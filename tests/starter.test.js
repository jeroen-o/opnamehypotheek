// Test van de losse pagina "Opties starter € 75.000": cijfers op de pagina tegen de onafhankelijke referentie (Trhk 2027).
const path = require('path');
const { pathToFileURL } = require('url');
const R = require('./referentie');
const { openBrowser, teller } = require('./helpers');
const URL = pathToFileURL(path.join(__dirname, '..', 'starter-75000.html')).href;
const studie = (s => s * (0.0233 / 12) / (1 - Math.pow(1 + 0.0233 / 12, -420)))(20000);

(async () => {
  const { browser, page, errors } = await openBrowser();
  const t = teller();
  await page.goto(URL); await page.waitForTimeout(250);
  const D = await page.evaluate(() => DATA);
  for (const [k, single] of [['alleen', true], ['samen', false]]) {
    console.log(`Starter € 75.000 — ${k}`);
    const m = (rente, rvp, label, ebv = 0, st = 0) => R.maxHyp({ ink: 75000, single, rente, rvp, label, ebv, studie: st }).max;
    const o = D[k].opties, b = m(4.2, 10, 'E, F, G');
    const verw = [b, m(3.9, 5, 'E, F, G'), m(4.5, 20, 'E, F, G'), m(4.2, 10, 'A, B'), m(4.2, 10, 'A++++'), m(4.2, 10, 'E, F, G', 20000), b, b, b];
    o.forEach((x, i) => t.near(`  ${x.naam}: max. hypotheek`, x.maxh, verw[i]));
    [20, 30, 40].forEach((p, j) => { const x = o[6 + j]; t.near(`  ingroei ${p}%: max. woning = max / (1 − ${p}%)`, x.woning, b / (1 - p / 100)); t.near(`  ingroei ${p}%: eigen geld bij € 450.000`, x.eigen, Math.max(0, 450000 * (1 - p / 100) - b)); });
    t.near('  gewone hypotheek: eigen geld bij € 450.000', o[0].eigen, 450000 - b);
    t.near('  bruto last 10 jaar vast (4,2%, 30 jaar)', o[0].bruto, b * R.annF(4.2, 360));
    t.near('  studieschuld € 20.000', D[k].studie, m(4.2, 10, 'E, F, G', 0, studie));
  }
  await page.click('.seg button[data-k="samen"]');
  t.check('  wisselen naar samen werkt', (await page.textContent('#kpis')).includes(new Intl.NumberFormat('nl-NL').format(D.samen.basis)));
  t.check('  geen JS-fouten', errors.length === 0, errors.join('; '));
  await browser.close();
  console.log(`Starterspagina: ${t.ok} geslaagd, ${t.fout} mislukt`);
  process.exit(t.fout ? 1 : 0);
})();
