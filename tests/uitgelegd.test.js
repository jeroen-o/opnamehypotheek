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
    t.near('  samen bij start', k[6], h1 + h2);
    t.near('  samen na 15 jaar', k[7], a.s + b15);
    t.near('  samen na 30 jaar (annuïteit afgelost)', k[8], b30);
  }
  t.check('  drie grafieken', (await page.$$('#doc svg')).length === 3);
  t.check('  noindex', (await page.getAttribute('meta[name=robots]', 'content')).includes('noindex'));
  t.check('  menu-item Uitgelegd actief', (await page.textContent('.menu a.on')) === 'Uitgelegd');
  t.check('  geen NaN/undefined', !/NaN|undefined/.test(await page.textContent('#doc')));
  t.check('  geen JS-fouten', errors.length === 0, errors.join('; '));
  await browser.close();
  console.log(`Uitgelegd: ${t.ok} geslaagd, ${t.fout} mislukt`);
  process.exit(t.fout ? 1 : 0);
})();
