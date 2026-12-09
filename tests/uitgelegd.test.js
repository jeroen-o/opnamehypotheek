// Test van de pagina "Uitgelegd": annuïteit, rente bijschrijven en de samengevoegde schuld tegen een eigen herberekening.
const path = require('path');
const { pathToFileURL } = require('url');
const R = require('./referentie');
const { openBrowser, teller, setInput } = require('./helpers');
const URL = pathToFileURL(path.join(__dirname, '..', 'uitgelegd.html')).href;
const rest = (H, r, jaar) => { const i = r / 1200, n = 360, m = i > 0 ? H * i / (1 - Math.pow(1 + i, -n)) : H / n; let s = H; for (let k = 0; k < jaar * 12; k++) s -= m - s * i; return { m, s: Math.max(0, s) }; };
const kpis = page => page.evaluate(() => [...document.querySelectorAll('.uk b')].map(x => x.textContent));
const nl = n => n.toLocaleString('nl-NL');

(async () => {
  const { browser, page, errors } = await openBrowser();
  const t = teller();
  await page.goto(URL); await page.waitForTimeout(250);
  for (const [h1, r1, h2, r2] of [[400000, 5, 100000, 2], [300000, 3.5, 150000, 4], [250000, 0, 50000, 0]]) {
    await setInput(page, 'a_h', nl(h1)); await setInput(page, 'a_r', String(r1).replace('.', ','));
    await setInput(page, 'b_h', nl(h2)); await setInput(page, 'b_r', String(r2).replace('.', ','));
    const k = (await kpis(page)).map(R.num), a = rest(h1, r1, 15), b15 = h2 * Math.pow(1 + r2 / 100, 15), b30 = h2 * Math.pow(1 + r2 / 100, 30);
    const tot = a.m * 360 - h1;
    console.log(`Uitgelegd — € ${nl(h1)} à ${r1}% + € ${nl(h2)} à ${r2}%`);
    t.near('  maandlast annuïteit', k[0], a.m);
    t.near('  schuldrest annuïteit na 15 jaar', k[1], a.s);
    t.near('  totaal betaalde rente', k[2], tot, 2);
    t.near('  bijgeschreven schuld na 15 jaar', k[4], b15);
    t.near('  bijgeschreven schuld na 30 jaar', k[5], b30);
    t.near('  waardestijging 2,5% na 30 jaar', k[6], h2 * Math.pow(1.025, 30));
    t.near('  samen bij start', k[7], h1 + h2);
    t.near('  restschuld na 30 jaar (annuïteit afgelost)', k[8], b30);
    const w30 = 500000 * Math.pow(1.025, 30);
    t.near('  woningwaarde na 30 jaar (€ 500.000, 2,5%)', k[9], w30);
    t.near('  overwaarde na 30 jaar', k[10], w30 - b30, 2);
  }
  await setInput(page, 'w_h', '600.000'); await setInput(page, 'w_g', '1,5');
  let k = (await kpis(page)).map(R.num);
  t.near('  woningwaarde aanpasbaar (€ 600.000, 1,5%)', k[9], 600000 * Math.pow(1.015, 30));
  t.check('  groene woningwaardelijn getekend', (await page.$$('#g3 path[stroke="#1a8f5c"]')).length === 1);
  await setInput(page, 'w_on', false);
  k = (await kpis(page)).map(R.num);
  t.check('  zonder woningwaarde: 3 kaartjes en geen lijn', k.length === 10 && (await page.$$('#g3 path[stroke="#1a8f5c"]')).length === 0);
  await setInput(page, 'b_h', '100.000'); await setInput(page, 'b_g', '3');
  k = (await kpis(page)).map(R.num);
  t.near('  waardestijging aanpasbaar (3%)', k[6], 100000 * Math.pow(1.03, 30));
  t.check('  groene lijn waardestijging in plaatje 2', (await page.$$('#g2 path[stroke="#1a8f5c"]')).length === 1);
  t.check('  invoer woningwaarde verborgen', !(await page.isVisible('#w_h')));
  t.check('  drie grafieken', (await page.$$('#doc svg')).length === 3);
  t.check('  noindex', (await page.getAttribute('meta[name=robots]', 'content')).includes('noindex'));
  t.check('  menu-item Uitgelegd actief', (await page.textContent('.menu a.on')) === 'Uitgelegd');
  t.check('  geen NaN/undefined', !/NaN|undefined/.test(await page.textContent('#doc')));
  t.check('  geen JS-fouten', errors.length === 0, errors.join('; '));
  await browser.close();
  console.log(`Uitgelegd: ${t.ok} geslaagd, ${t.fout} mislukt`);
  process.exit(t.fout ? 1 : 0);
})();
