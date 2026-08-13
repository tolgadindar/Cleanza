const fs = require('fs');
const path = require('path');
const https = require('http');

const OUT = path.resolve(__dirname, '../phase20-live');

function fetch(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ status: res.statusCode, len: data.length, hasFlutter: data.includes('flutter') || data.includes('main.dart') }));
    }).on('error', reject);
  });
}

(async () => {
  const report = { refreshes: [], pass: false };
  for (let i = 1; i <= 3; i++) {
    const r = await fetch('http://localhost:5000/');
    report.refreshes.push({ i, status: r.status, len: r.len, white: r.status !== 200 || r.len < 1000 });
  }
  report.pass = report.refreshes.every((x) => !x.white);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'phase20-stability-gate.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.pass ? 0 : 1);
})();
