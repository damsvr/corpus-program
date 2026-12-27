const { chromium } = require('playwright');
const [,, html, pdf] = process.argv;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('file://' + html, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.pdf({ path: pdf, format: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true,
    headerTemplate: '<span></span>',
    footerTemplate: '<div style="width:100%;font-size:7pt;color:#9a958f;padding:0 16mm;display:flex;justify-content:space-between;font-family:sans-serif"><span>20 minutes chrono · DS Coaching</span><span class="pageNumber"></span></div>' });
  await b.close();
})();
