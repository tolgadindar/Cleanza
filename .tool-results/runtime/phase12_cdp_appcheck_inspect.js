/**
 * CDP inspect: locate App Check debug token without printing it.
 */
const https = require('https');
const http = require('http');

let chromium;
try {
  chromium = require('../../.tooling/playwright/node_modules/playwright').chromium;
} catch (_) {
  chromium = require('playwright').chromium;
}

const DEBUG_PORTS = (process.env.CLEANZA_CHROME_DEBUG_PORT || '58464,64579,49317,62823,9222').split(',');
const TOKEN_RE = /app check debug token:\s*([0-9a-f-]{36})/i;

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https') ? https : http;
    lib
      .get(url, (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          try {
            resolve(JSON.parse(raw));
          } catch (_) {
            resolve(null);
          }
        });
      })
      .on('error', reject);
  });
}

async function discoverCdpPorts() {
  const found = [];
  for (const port of DEBUG_PORTS) {
    const p = port.trim();
    try {
      const ver = await fetchJson(`http://127.0.0.1:${p}/json/version`);
      if (ver && ver.Browser) found.push(p);
    } catch (_) {}
  }
  return found;
}

async function inspectPage(page) {
  const result = {
    tokenFound: false,
    tokenSource: null,
    alreadyRegistered: 'UNKNOWN',
    consoleHit: false,
    indexedDbHit: false,
  };

  const onConsole = (msg) => {
    const text = msg.text();
    if (TOKEN_RE.test(text)) {
      result.tokenFound = true;
      result.consoleHit = true;
      if (!result.tokenSource) result.tokenSource = 'browser_console';
    }
    if (/app check.*(invalid|rejected|403|not authorized|unauthorized)/i.test(text)) {
      result.alreadyRegistered = 'NO';
    }
    if (/app check.*(debug token added|debug token registered|exchange.*success)/i.test(text)) {
      result.alreadyRegistered = 'YES';
    }
  };
  page.on('console', onConsole);

  // CDP console history if available
  try {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    cdp.on('Runtime.consoleAPICalled', (evt) => {
      const text = (evt.args || [])
        .map((a) => a.value || a.description || '')
        .join(' ');
      if (TOKEN_RE.test(text)) {
        result.tokenFound = true;
        result.consoleHit = true;
        if (!result.tokenSource) result.tokenSource = 'browser_console_cdp';
      }
    });
    cdp.on('Log.entryAdded', (evt) => {
      const text = evt.entry?.text || '';
      if (TOKEN_RE.test(text)) {
        result.tokenFound = true;
        result.consoleHit = true;
        if (!result.tokenSource) result.tokenSource = 'browser_console_cdp_log';
      }
    });
  } catch (_) {}

  await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(20000);

  const idb = await page.evaluate(async () => {
    const out = { dbs: [], debugKey: false, appCheckDb: false };
    if (!indexedDB.databases) return out;
    const dbs = await indexedDB.databases();
    out.dbs = dbs.map((d) => d.name);
    const scanDb = (name) =>
      new Promise((resolve) => {
        const req = indexedDB.open(name);
        req.onerror = () => resolve(false);
        req.onsuccess = () => {
          const db = req.result;
          let hit = false;
          try {
            for (const store of db.objectStoreNames) {
              const tx = db.transaction(store, 'readonly');
              const all = tx.objectStore(store).getAll();
              all.onsuccess = () => {
                const rows = all.result || [];
                for (const row of rows) {
                  const blob = JSON.stringify(row).toLowerCase();
                  if (blob.includes('debug') && blob.includes('token')) hit = true;
                }
              };
            }
          } catch (_) {}
          db.close();
          resolve(hit);
        };
      });
    for (const name of out.dbs) {
      if (/app-check|appcheck/i.test(name)) out.appCheckDb = true;
      const hit = await scanDb(name);
      if (hit) out.debugKey = true;
    }
    return out;
  });

  if (idb.debugKey) {
    result.tokenFound = true;
    result.indexedDbHit = true;
    if (!result.tokenSource) result.tokenSource = 'indexeddb';
  } else if (idb.appCheckDb && result.tokenFound) {
    result.tokenSource = result.tokenSource || 'indexeddb_and_console';
  }

  // Callable probe: registered debug token yields non-401 App Check on exchange path
  try {
    const probe = await page.evaluate(async () => {
      if (typeof firebase === 'undefined' || !firebase.appCheck) return { ok: null };
      try {
        const t = await firebase.appCheck().getToken(false);
        return { ok: !!t?.token };
      } catch (e) {
        const m = String(e?.message || e);
        if (/403|unauthorized|invalid/i.test(m)) return { ok: false };
        return { ok: null };
      }
    });
    if (probe.ok === true) result.alreadyRegistered = 'YES';
    else if (probe.ok === false) result.alreadyRegistered = 'NO';
  } catch (_) {}

  return result;
}

async function main() {
  const ports = await discoverCdpPorts();
  let connected = false;
  let inspect = {
    tokenFound: false,
    tokenSource: null,
    alreadyRegistered: 'UNKNOWN',
  };

  for (const port of ports.length ? ports : DEBUG_PORTS) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port.trim()}`, {
        timeout: 10000,
      });
      const page = browser
        .contexts()
        .flatMap((c) => c.pages())
        .find((p) => /localhost:5000|127\.0\.0\.1:5000/i.test(p.url()));
      if (!page) {
        await browser.close().catch(() => {});
        continue;
      }
      inspect = await inspectPage(page);
      connected = true;
      break;
    } catch (_) {}
  }

  if (!connected) {
    console.log('TOKEN_FOUND: NO');
    console.log('TOKEN_SOURCE: none (no CDP session on localhost:5000)');
    console.log('FIREBASE_DEBUG_TOKEN_ALREADY_REGISTERED: UNKNOWN');
    process.exit(1);
  }

  console.log(`TOKEN_FOUND: ${inspect.tokenFound ? 'YES' : 'NO'}`);
  console.log(`TOKEN_SOURCE: ${inspect.tokenSource || 'none'}`);
  console.log(`FIREBASE_DEBUG_TOKEN_ALREADY_REGISTERED: ${inspect.alreadyRegistered}`);
}

main().catch(() => {
  console.log('TOKEN_FOUND: NO');
  console.log('TOKEN_SOURCE: none (cdp_error)');
  console.log('FIREBASE_DEBUG_TOKEN_ALREADY_REGISTERED: UNKNOWN');
  process.exit(1);
});
