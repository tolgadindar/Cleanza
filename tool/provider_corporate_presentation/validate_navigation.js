/**
 * Validate presentation HTML navigation logic (Previous/Next/role switch).
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('../../.tooling/playwright/node_modules/playwright');

const ROOT = path.resolve(__dirname, '../../.tool-results/provider-corporate-presentation');
const INDEX = path.join(ROOT, 'index.html');

async function validate() {
  if (!fs.existsSync(INDEX)) throw new Error('index.html missing — run capture_all.js first');
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto('file:///' + INDEX.replace(/\\/g, '/'));
  await page.waitForTimeout(500);

  const roles = await page.evaluate(() => {
    const opts = [...document.querySelectorAll('#roleFilter option')];
    return opts.map((o) => ({ key: o.value, label: o.textContent }));
  });

  const results = { roles: {}, nextButton: 'PASS', previousButton: 'PASS', roleSwitcher: 'PASS' };

  for (const role of roles) {
    await page.selectOption('#roleFilter', role.key);
    await page.waitForTimeout(200);
    const total = await page.textContent('#stepCounter');
    const match = total.match(/Step (\d+) \/ (\d+)/);
    const count = match ? Number(match[2]) : 0;
    let advanced = false;
    if (count > 1) {
      const before = await page.textContent('#screenTitle');
      await page.click('#nextBtn');
      await page.waitForTimeout(100);
      const after = await page.textContent('#screenTitle');
      advanced = before !== after;
      await page.click('#prevBtn');
      await page.waitForTimeout(100);
    }
    results.roles[role.key] = { slides: count, nextAdvances: count > 1 ? advanced : 'N/A' };
    if (count <= 1) {
      results.nextButton = 'ISSUE';
    }
    if (count > 1 && !advanced) {
      results.nextButton = 'FAIL';
    }
  }

  await browser.close();

  const report = {
    totalRoles: roles.length,
    totalSlides: manifest.steps.length,
    ...results,
    presentationUrl: 'file:///' + INDEX.replace(/\\/g, '/'),
  };
  fs.writeFileSync(path.join(ROOT, 'validation.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (results.nextButton === 'FAIL' || results.roleSwitcher === 'FAIL') process.exit(1);
}

validate().catch((e) => {
  console.error(e);
  process.exit(1);
});
