// Test van de wachtwoordpagina. Het juiste wachtwoord wordt via WF_PASSWORD meegegeven
// (lokaal of als GitHub-secret); zonder die variabele worden alleen de afwijzingen getest.
process.env.WF_LOCKED = '1';
const { URL_BASE, openBrowser, teller } = require('./helpers');

(async () => {
  const { browser, page, errors } = await openBrowser();
  const t = teller();
  await page.goto(URL_BASE + 'opnamehypotheek'); await page.waitForTimeout(200);
  const vergrendeld = () => page.evaluate(() => document.documentElement.classList.contains('locked'));
  t.check('Wachtwoordpagina zichtbaar bij openen', await page.isVisible('#gate_pw') && await vergrendeld());
  t.check('Inhoud verborgen zolang vergrendeld', await page.evaluate(() => getComputedStyle(document.querySelector('main')).visibility === 'hidden'));
  for (const fout of ['', 'oninkk', 'woonfixx']) {
    await page.fill('#gate_pw', fout); await page.click('#gate button');
    t.check(`Fout wachtwoord "${fout}" geweigerd`, await vergrendeld() && /Onjuist/.test(await page.textContent('#gate_err')));
  }
  t.check('Wachtwoord staat niet leesbaar in de pagina', await page.evaluate(() => !/onink/i.test(document.documentElement.outerHTML.replace(/ef42177ca7[0-9a-f]+/, ''))));
  const pw = process.env.WF_PASSWORD;
  if (pw) {
    for (const variant of [pw, pw.toLowerCase(), pw.charAt(0).toUpperCase() + pw.slice(1).toLowerCase(), ' ' + pw.toUpperCase() + ' ']) {
      await page.reload(); await page.evaluate(() => { try { sessionStorage.clear(); } catch (e) {} }); await page.reload(); await page.waitForTimeout(100);
      await page.fill('#gate_pw', variant); await page.click('#gate button');
      t.check(`Wachtwoordvariant "${variant}" opent de site`, !(await vergrendeld()) && await page.isVisible('#o_w'));
    }
    await page.reload(); await page.waitForTimeout(100);
    t.check('Na herladen in dezelfde sessie blijft de site open', !(await vergrendeld()));
  } else console.log('  (WF_PASSWORD niet gezet: test met juist wachtwoord overgeslagen)');
  t.check('Geen JavaScript-fouten', errors.length === 0, errors.join('; '));
  console.log(`\nWachtwoord: ${t.ok} geslaagd, ${t.fout} mislukt`);
  await browser.close(); process.exit(t.fout ? 1 : 0);
})();
