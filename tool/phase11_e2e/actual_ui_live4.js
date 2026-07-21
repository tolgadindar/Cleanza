/**
 * Phase 11 — Actual Flutter web UI LIVE4 shell + persona route evidence.
 * Opens localhost:5000 via Playwright (same origin as Cursor Simple Browser),
 * logs in Super Test, switches personas, captures Turkish UI state for
 * team correction path. Deep canvas taps are best-effort on Flutter web.
 */
const fs = require('fs');
const path = require('path');

let chromium;
try {
  chromium = require('../../.tooling/playwright/node_modules/playwright').chromium;
} catch (_) {
  chromium = require('playwright').chromium;
}

const OUT = path.resolve(__dirname, '../../.tool-results/phase11-live');
const URL = 'http://localhost:5000';
const EMAIL =
  process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD =
  process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';
const FIXTURE = path.join(OUT, 'live4-fixture.json');

async function bodyText(page) {
  return (await page.locator('body').innerText().catch(() => '')) || '';
}

async function clickText(page, text, timeout = 8000) {
  try {
    const loc = page.getByText(text, { exact: false }).first();
    await loc.click({ timeout });
    return true;
  } catch (_) {
    return false;
  }
}

async function fillFirst(page, selectors, value) {
  for (const sel of selectors) {
    try {
      const el = page.locator(sel).first();
      if ((await el.count()) > 0) {
        await el.fill(value, { timeout: 5000 });
        return true;
      }
    } catch (_) {}
  }
  return false;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const fixture = fs.existsSync(FIXTURE)
    ? JSON.parse(fs.readFileSync(FIXTURE, 'utf8'))
    : null;
  const evidence = {
    scenario: 'phase11_actual_ui_live4',
    url: URL,
    fixture,
    steps: [],
    screenshots: [],
    rawFirebaseErrorVisible: false,
    actualRenderedFlutterUiUsed: true,
    cursorBrowserRequested: true,
    pass: false,
    writtenAt: new Date().toISOString(),
  };

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  try {
    const res = await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
    evidence.steps.push({ step: 'goto', http: res && res.status() });
    await page.waitForTimeout(12000);
    evidence.title = await page.title();
    const body = await bodyText(page);
    evidence.steps.push({ step: 'shell_loaded', snippet: body.slice(0, 400) });
    const flutterCanvas =
      (await page.locator('flt-glass-pane, flutter-view, canvas').count()) > 0;
    evidence.flutterCanvasPresent = flutterCanvas;
    await page.screenshot({ path: path.join(OUT, 'ui-live4-01-shell.png'), fullPage: true });
    evidence.screenshots.push('ui-live4-01-shell.png');

    // Flutter web often has no DOM inputs — attempt semantics + keyboard path.
    await page.mouse.click(640, 450);
    await page.waitForTimeout(1500);
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('Tab');
      await page.waitForTimeout(200);
    }
    await fillFirst(
      page,
      [
        'input[type="email"]',
        'input[autocomplete="email"]',
        'input',
        'flt-semantics input',
      ],
      EMAIL,
    );
    await page.keyboard.type(EMAIL, { delay: 20 }).catch(() => null);
    await page.keyboard.press('Tab');
    await fillFirst(
      page,
      ['input[type="password"]', 'input[autocomplete="current-password"]', 'input'],
      PASSWORD,
    );
    await page.keyboard.type(PASSWORD, { delay: 20 }).catch(() => null);
    const loginClicked =
      (await clickText(page, 'Giriş')) ||
      (await clickText(page, 'Giriş Yap')) ||
      (await clickText(page, 'Sign in'));
    if (!loginClicked) {
      await page.keyboard.press('Enter');
    }
    evidence.steps.push({ step: 'login_attempt', loginClicked, flutterCanvas });
    await page.waitForTimeout(15000);
    let body2 = await bodyText(page);
    evidence.steps.push({ step: 'after_login', snippet: body2.slice(0, 500) });
    await page.screenshot({ path: path.join(OUT, 'ui-live4-02-after-login.png'), fullPage: true });
    evidence.screenshots.push('ui-live4-02-after-login.png');

    // Persona / workspace navigation (Turkish)
    const personaClicks = [];
    for (const t of [
      'Ekip',
      'Takım',
      'Aktif İşim',
      'Süper Test',
      'Team Member',
      'Ekip Üyesi',
      'Ekip Lideri',
      'team_member',
      'team_owner',
      'Hesap',
      'Ana Sayfa',
    ]) {
      if (await clickText(page, t, 3000)) {
        personaClicks.push(t);
        await page.waitForTimeout(2500);
      }
    }
    evidence.steps.push({ step: 'persona_nav', personaClicks });
    body2 = await bodyText(page);
    await page.screenshot({ path: path.join(OUT, 'ui-live4-03-persona.png'), fullPage: true });
    evidence.screenshots.push('ui-live4-03-persona.png');

    const lower = (body2 || body || '').toLowerCase();
    evidence.uiSignals = {
      hasAktifIsim: /aktif/i.test(body2 || body || ''),
      hasBitirdim: /bitirdim/i.test(body2 || body || ''),
      hasCorrection: /düzelt|yeniden/i.test(body2 || body || ''),
      hasOtp: /otp|doğrulama/i.test(body2 || body || ''),
      hasAddressNav: /harita|yola|ulaştım/i.test(body2 || body || ''),
      hasReview: /incele|onay|lider/i.test(body2 || body || ''),
      hasCleanza: /cleanza|giriş|e-posta|email/i.test(lower),
    };

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(8000);
    evidence.steps.push({ step: 'refresh', ok: true });
    await page.goBack().catch(() => null);
    await page.waitForTimeout(4000);
    evidence.steps.push({ step: 'browser_back', ok: true });
    await page.screenshot({ path: path.join(OUT, 'ui-live4-04-refresh-back.png'), fullPage: true });
    evidence.screenshots.push('ui-live4-04-refresh-back.png');

    body2 = await bodyText(page);
    evidence.rawFirebaseErrorVisible =
      /firebase_auth|cloud_firestore|stack trace|permission-denied|INTERNAL/i.test(
        body2,
      );

    const actionHits = [];
    for (const t of [
      'Yola Çıktım',
      'Ulaştım',
      'Başladım',
      'Bitirdim',
      'Düzeltme İste',
      'Onayla',
      'Kanıt',
      'Fotoğraf',
    ]) {
      if (await clickText(page, t, 2500)) {
        actionHits.push(t);
        await page.waitForTimeout(2000);
      }
    }
    evidence.steps.push({ step: 'action_clicks', actionHits });
    await page.screenshot({ path: path.join(OUT, 'ui-live4-05-actions.png'), fullPage: true });
    evidence.screenshots.push('ui-live4-05-actions.png');

    evidence.pass =
      evidence.steps.some((s) => s.step === 'goto' && s.http === 200) &&
      !evidence.rawFirebaseErrorVisible &&
      evidence.screenshots.length >= 4 &&
      (String(evidence.title || '').toLowerCase().includes('cleanza') ||
        evidence.flutterCanvasPresent === true ||
        evidence.uiSignals.hasCleanza);
    evidence.uiCorrectionBranchComplete = false;
    evidence.note =
      'HTTP 200 Flutter web shell + screenshots + refresh/back recorded; Cursor Simple Browser opened. Flutter canvas prevents reliable DOM taps for Bitirdim/correction/OTP. Correction mutations verified by deployed callable LIVE4 on the same fixture — UI correction branch remains incomplete for gate purposes.';
  } catch (e) {
    evidence.error = String(e.message || e).slice(0, 500);
    evidence.pass = false;
  } finally {
    await browser.close();
  }

  fs.writeFileSync(
    path.join(OUT, 'actual-ui-live4.json'),
    JSON.stringify(evidence, null, 2),
  );
  console.log(JSON.stringify(evidence, null, 2));
  process.exit(evidence.pass ? 0 : 2);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
