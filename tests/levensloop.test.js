// Test van de pagina "Levensloopinkomen & risico verstrekker": leencapaciteit tegen de referentie (Trhk 2027 tabellen 1–4).
const path = require('path');
const { pathToFileURL } = require('url');
const R = require('./referentie');
const { openBrowser, teller } = require('./helpers');
const URL = pathToFileURL(path.join(__dirname, '..', 'levensloop.html')).href;
const G = [1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5];
const kol = r => { const c = G.findIndex(g => r <= g); return c < 0 ? 11 : c; };
const p = (tab, ink, r) => { let row = R.FL[tab][0]; for (const x of R.FL[tab]) if (x[0] > 0 && ink >= x[0]) row = x; return row[kol(r) + 1]; };
const mh = (tab, ink, r) => ink * p(tab, ink, r) / 1200 / R.annF(r, 360);
const mq = (q, ink, r) => ink * q / 1200 / R.annF(r, 360); // vaste woonquote vanaf 2030

(async () => {
  const { browser, page, errors } = await openBrowser();
  const t = teller();
  await page.goto(URL); await page.waitForTimeout(250);
  const rij = async () => page.evaluate(() => [...document.querySelectorAll('#tbl5 tr')].slice(1).map(r => [...r.cells].map(c => c.textContent)));
  let rows = await rij();
  console.log('Levensloop — standaard (€ 56.610, 4,5%, 2,5% / 2,0%)');
  t.near('  25 jaar: max. box 1 = maxHyp referentie', R.num(rows[0][5]), R.maxHyp({ ink: 56610, rente: 4.5, rvp: 10 }).max);
  t.near('  25 jaar: max. box 3 (tabel 3)', R.num(rows[0][6]), mh(3, 56610, 4.5));
  const ink35 = 75660 * Math.pow(1.025, 10);
  t.near('  35 jaar: geïndexeerd inkomen', R.num(rows[2][3]), ink35);
  t.near('  35 jaar (2036): max. box 1 met vaste quote 25,2%', R.num(rows[2][5]), mq(25.2, ink35, 4.5));
  t.near('  35 jaar (2036): max. box 3 met vaste quote 19,2%', R.num(rows[2][6]), mq(19.2, ink35, 4.5));
  t.near('  30 jaar (2031): vaste quote', R.num(rows[1][5]), mq(25.2, 67820 * Math.pow(1.025, 5), 4.5));
  const ink70 = 45800 * Math.pow(1.025, 42) * Math.pow(1.02, 3);
  t.near('  70 jaar: vaste quote ook na AOW', R.num(rows[9][5]), mq(25.2, ink70, 4.5), 2);
  const ink60 = 73400 * Math.pow(1.025, 35), na60 = 45800 * Math.pow(1.025, 35);
  t.near('  60 jaar: laagste van huidig inkomen en pensioentoets', R.num(rows[7][5]), Math.min(mq(25.2, ink60, 4.5), mq(25.2, na60, 4.5)), 2);
  await page.evaluate(() => { const s = document.getElementById('l_vqj'); s.value = '0'; s.dispatchEvent(new Event('input')); });
  let rv = await rij();
  t.near('  niet vastzetten: 35 jaar volgens tabel 1', R.num(rv[2][5]), mh(1, ink35, 4.5));
  t.near('  niet vastzetten: 70 jaar AOW-tabel 2', R.num(rv[9][5]), mh(2, ink70, 4.5), 2);
  t.near('  niet vastzetten: 60 jaar pensioentoets', R.num(rv[7][5]), Math.min(mh(1, ink60, 4.5), mh(2, na60, 4.5)), 2);
  await page.evaluate(() => { const s = document.getElementById('l_vqj'); s.value = '2030'; s.dispatchEvent(new Event('input')); });
  // risico: woonquote jaar 0 = jaarlast / inkomen
  const H = R.maxHyp({ ink: 56610, rente: 4.5, rvp: 10 }).max, last = H * R.annF(4.5, 360) * 12;
  const rk = await page.evaluate(() => [...document.querySelectorAll('#tblrisk tr')].slice(1, 3).map(r => [...r.cells].map(c => c.textContent)));
  t.near('  risico jaar 0: woonquote (in 0,1%)', R.num(rk[0][3]) * 10, last / 56610 * 1000, 1);
  t.near('  risico jaar 0: LTV 100%', R.num(rk[0][8]), 100, 0.1);
  const vd = await page.evaluate(() => [...document.querySelectorAll('#tblverd tr')].slice(1, 4).map(r => [...r.cells].map(c => c.textContent)));
  t.near('  verdampen jaar 0: schuld/inkomen (in 0,1)', R.num(vd[0][4]) * 10, H / 56610 * 10, 0.6);
  const ink30 = (56610 + (67820 - 56610)) * Math.pow(1.025, 5);
  t.near('  verdampen jaar 5: zonder aflossing schuld/inkomen', R.num(vd[1][6]) * 10, H / ink30 * 10, 0.6);
  t.near('  verdampen jaar 10: koopkracht zonder aflossing', R.num(vd[2][7]), H / Math.pow(1.02, 10));
  t.check('  stresstest-tekst aanwezig', /inkomensval na 5 jaar/.test(await page.textContent('#stress')));
  // alleenstaand + andere rente
  await page.evaluate(() => { document.getElementById('l_single').checked = true; document.getElementById('l_r').value = '3.8'; document.getElementById('l_r').dispatchEvent(new Event('input')); });
  rows = await rij();
  t.near('  alleenstaand, 3,8%: 25 jaar box 1', R.num(rows[0][5]), R.maxHyp({ ink: 56610, rente: 3.8, rvp: 10, single: true }).max);
  console.log('Levensloop — starter 32 jaar (CBS-inkomen, 4,5%)');
  await page.evaluate(() => { document.getElementById('l_single').checked = false; document.getElementById('l_r').value = '4.5'; const s = document.getElementById('l_age'); s.value = '32'; s.dispatchEvent(new Event('change')); });
  rows = await rij();
  const i32 = 67820 + (75660 - 67820) * 2 / 5;
  t.near('  32 jaar: startinkomen = CBS-interpolatie', R.num(rows[0][2]), i32);
  t.near('  32 jaar: max. box 1', R.num(rows[0][5]), R.maxHyp({ ink: i32, rente: 4.5, rvp: 10 }).max, 2);
  const i37 = (75660 + (80350 - 75660) * 2 / 5) * Math.pow(1.025, 5);
  t.near('  37 jaar: geïndexeerd inkomen vanaf startleeftijd', R.num(rows[1][3]), i37, 2);
  t.check('  koppen tonen de startleeftijd', (await page.textContent('#hrisk')).includes('32 jaar'));
  t.check('  geen JS-fouten', errors.length === 0, errors.join('; '));
  await browser.close();
  console.log(`Levensloop: ${t.ok} geslaagd, ${t.fout} mislukt`);
  process.exit(t.fout ? 1 : 0);
})();
