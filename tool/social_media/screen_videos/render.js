// usage: node render.js <name> <outFramesDir> [fps] [onlyTimesCsv]
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const cfgs = require('./configs.js');
const name = process.argv[2];
const outDir = process.argv[3];
const fps = Number(process.argv[4] || 30);
const only = process.argv[5] ? process.argv[5].split(',').map(Number) : null;
const CFG = cfgs[name];
fs.mkdirSync(outDir, { recursive: true });
(async () => {
  const browser = await puppeteer.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true, args: ['--no-first-run', '--allow-file-access-from-files'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
  await page.goto('file:///' + path.join(__dirname, 'engine.html').replace(/\\/g, '/'));
  await page.evaluate((c) => build(c), CFG);
  await page.evaluate(() => Promise.all([...document.images].map((i) => (i.complete ? 1 : new Promise((r) => { i.onload = r; i.onerror = r; })))));
  if (only) {
    for (const t of only) {
      await page.evaluate((t) => setT(t), t);
      await page.screenshot({ path: path.join(outDir, 'f_' + t.toFixed(2) + '.jpg'), type: 'jpeg', quality: 85 });
    }
  } else {
    const n = Math.round(CFG.total * fps);
    for (let i = 0; i < n; i++) {
      await page.evaluate((t) => setT(t), i / fps);
      await page.screenshot({ path: path.join(outDir, 'f' + String(i).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 92 });
    }
  }
  await browser.close();
  console.log('done', name);
})();
