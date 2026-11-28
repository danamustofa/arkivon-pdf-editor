// MUC: open the app in headless Edge, upload a PDF, and report CSP violations, page errors and
// every host the page tried to reach. Called by runtime-test.ps1; prints one JSON object.
//   node scripts/muc/ui-check.cjs <url> <pdf> <screenshot dir>
const path = require('path');
const { createRequire } = require('module');
// playwright-core comes with the frontend's dev dependencies; Edge is already on Windows
const { chromium } = createRequire(path.join(__dirname, '..', '..', 'frontend', 'package.json'))('playwright-core');

const [, , url, pdfPath, outDir] = process.argv;

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const hosts = new Set();
  const pageErrors = [];
  page.on('request', (r) => {
    const u = r.url();
    hosts.add(/^(blob|data):/.test(u) ? u.split(':')[0] : new URL(u).host);
  });
  page.on('pageerror', (e) => pageErrors.push(String(e.stack || e).slice(0, 600)));
  await page.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) =>
      window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });

  await page.goto(url, { waitUntil: 'networkidle', timeout: 120000 });
  await page.waitForTimeout(5000);
  await page.screenshot({ path: path.join(outDir, 'ui-1-home.png') });

  const input = page.locator('input[type=file]').first();
  const uploaded = (await input.count()) > 0;
  if (uploaded) {
    await input.setInputFiles(pdfPath);
    await page.waitForTimeout(8000);
    await page.screenshot({ path: path.join(outDir, 'ui-2-uploaded.png') });
  }

  const bodyText = await page.locator('body').innerText();
  // the footer attribution "Built on Stirling-PDF" is intended; any other mention is a missed rename
  const stirlingMentions = (bodyText.replace(/Built on Stirling-PDF|Dibangun dari Stirling-PDF/g, '').match(/Stirling/g) || []).length;
  const result = {
    uploaded,
    visibleText: bodyText.length,
    stirlingMentions,
    title: await page.title(),
    hosts: [...hosts],
    cspViolations: await page.evaluate(() => window.__csp),
    pageErrors,
  };
  console.log(JSON.stringify(result));
  await browser.close();
})().catch((e) => {
  console.log(JSON.stringify({ fatal: String(e) }));
  process.exit(1);
});
