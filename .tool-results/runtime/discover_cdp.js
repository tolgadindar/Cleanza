const { execFileSync } = require('child_process');
try {
  const raw = execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Select-Object -ExpandProperty CommandLine",
    ],
    { encoding: 'utf8', windowsHide: true },
  );
  const ports = [...raw.matchAll(/--remote-debugging-port=(\d+)/g)].map((m) => m[1]);
  console.log(JSON.stringify({ ports, chromeLines: raw.split(/\r?\n/).filter((l) => l.includes('remote-debugging')).length }));
} catch (e) {
  console.log(JSON.stringify({ error: e.message }));
}
