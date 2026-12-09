# Tests

Controleren de rekentool en de presentaties in `index.html` met een **onafhankelijke** narekening (`referentie.js`) op basis van de normen 2027 (`data/trhk-2027-financieringslastpercentages.json`).

| Script | Wat wordt getest |
|---|---|
| `rekentool.test.js` | Maximale hypotheek tegen de voorbeelden uit het Nibud-advies 2027 (tabel 3 en 4) en het studieschuldvoorbeeld, een raster van 2.400 combinaties tegen de Trhk-tabellen, en de uitkomsten van de ingroei- en opnamehypotheek in meerdere scenario's. |
| `ingroeipad.fuzz.test.js` | Steekproef ingroeipad: elke stap (uitgesteld/overname, prijs, aandeel, A-deel, extra maandlast) en elk jaarpunt van de grafiek tegen een onafhankelijke naspeling. `N=1000` voor meer. |
| `maxhypotheek.test.js` | Tabblad Max. hypotheek: Nibud-voorbeelden 2027 en een raster (huishouden, AOW, rente, box 1/box 3, studieschuld, krediet, acceptatie/beheer) tegen een eigen referentie, plus de bediening, het overzicht per rente en de effect-tabellen. |
| `maxhypotheek.fuzz.test.js` | Steekproef van willekeurige scenario's (geboortedata/AOW, leningdelen met eindigende aftrek, studieschuld, krediet, box 1/3, beheer, label) tegen een volledig onafhankelijke referentie. `N=1000` voor een grotere steekproef. |
| `opname.fuzz.test.js` | 400 willekeurige opnamescenario's (incl. de drie varianten) tegen een onafhankelijke herberekening: afrekening, restschuldgarantie, netto erfgenamen, staffel, LTV, Trhk-toets. |
| `starter.test.js` | Losse pagina `starter-75000.html`: alle opties tegen de referentie (Trhk 2027), alleenstaand en samen. |
| `levensloop.test.js` | Pagina `levensloop.html`: leencapaciteit box 1/box 3, AOW- en pensioentoets en risicotabel tegen de referentie (Trhk 2027). |
| `uitgelegd.test.js` | Pagina `uitgelegd.html`: maandlast en schuldrest annuïteit, bijgeschreven rente en de samengevoegde schuld tegen een eigen herberekening. |
| `wachtwoord.test.js` | Wachtwoordpagina (juist wachtwoord via `WF_PASSWORD`). |
| `presentaties.test.js` | Elk bedrag in beide presentaties wordt nagerekend en moet exact op de juiste dia staan (2 scenario's per presentatie). |

## Draaien

```bash
npm install
npx playwright install chromium
npm test
```

- `VERBOSE=1 npm test` toont ook de geslaagde controles.
- Een eigen Chromium gebruiken: `CHROMIUM_PATH=/pad/naar/chromium npm test`.
- Exitcode `0` = alles geslaagd, `1` = minstens één controle mislukt.

Pas bij nieuwe normen (bijv. 2028) zowel de tool als `referentie.js` en de verwachte Nibud-voorbeelden in `rekentool.test.js` aan.
