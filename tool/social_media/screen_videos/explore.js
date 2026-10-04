// Explores the live guest customer flow in a clean mobile context and saves numbered screenshots.
// Nothing is submitted: it only opens screens.
const puppeteer = require('puppeteer-core');
const path = require('path');
const OUT = process.argv[2];
const URL = process.argv[3];
const steps = JSON.parse(process.argv[4]); // [{a:'click',x,y},{a:'scroll',dy},{a:'wait',ms},{a:'shot',n}]

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    args: ['--no-first-run', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.setUserAgent(
    'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36',
  );
  await page.goto(URL, { waitUntil: 'networkidle2', timeout: 60000 }).catch(() => {});
  await sleep(12000);
  for (const s of steps) {
    if (s.a === 'click') await page.touchscreen.tap(s.x, s.y);
    else if (s.a === 'scroll') await page.mouse.wheel({ deltaY: s.dy });
    else if (s.a === 'drag') {
      await page.touchscreen.touchStart(s.x, s.y);
      await page.touchscreen.touchMove(s.x, s.y + s.dy);
      await page.touchscreen.touchEnd();
    } else if (s.a === 'type') await page.keyboard.type(s.text, { delay: 60 });
    else if (s.a === 'wait') await sleep(s.ms);
    else if (s.a === 'shot') await page.screenshot({ path: path.join(OUT, s.n + '.png') });
  }
  await browser.close();
  console.log('done');
})();
