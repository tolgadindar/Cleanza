const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const campaign = path.join(root, 'social_media', '2026-08-25-soft-launch');
const imageDir = path.join(campaign, 'assets', 'countdown');
const schedulePath = path.join(campaign, 'COUNTDOWN_SCHEDULE.csv');
const calendarPath = path.join(campaign, 'CONTENT_CALENDAR.md');
const generatorPath = path.join(campaign, 'generate_countdown.js');

const failures = [];
const assert = (condition, message) => {
  if (!condition) failures.push(message);
};

const pngSize = (file) => {
  const buffer = fs.readFileSync(file);
  assert(buffer.subarray(1, 4).toString('ascii') === 'PNG', `${file}: PNG değil`);
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
};

const files = fs.readdirSync(imageDir).filter((name) => name.endsWith('.png')).sort();
assert(files.length === 11, `11 geri sayım görseli bekleniyordu, bulunan: ${files.length}`);
for (const file of files) {
  const size = pngSize(path.join(imageDir, file));
  assert(size.width === 1080 && size.height === 1350, `${file}: ${size.width}x${size.height}`);
}

const schedule = fs.readFileSync(schedulePath, 'utf8');
const calendar = fs.readFileSync(calendarPath, 'utf8');
const generator = fs.readFileSync(generatorPath, 'utf8');
const scheduleRows = schedule.trim().split(/\r?\n/).slice(1);
assert(scheduleRows.length === 11, `Takvimde 11 yayın bekleniyordu, bulunan: ${scheduleRows.length}`);
assert(scheduleRows[0].startsWith('2026-08-15,11:00,10,'), 'İlk yayın tarihi/saat/sayaç hatalı');
assert(scheduleRows.at(-1).startsWith('2026-08-25,09:00,0,'), 'Lansman yayını tarihi/saat/sayaç hatalı');
assert(!schedule.includes('0850 303 12 35'), 'Genel yayın takviminde özel 0850 numarası var');
assert(!calendar.includes('0850 303 12 35') || calendar.includes('hiçbir genel profil'), '0850 kullanım kuralı eksik');
assert(schedule.includes('0544 199 50 35'), 'Genel WhatsApp numarası eksik');
assert(schedule.includes('cleanza.com.tr'), 'Web adresi eksik');
assert(calendar.includes('Meta Business Suite'), 'Platformlar arası zamanlama doğrulama kuralı eksik');
assert(generator.includes("assets', 'images', 'cleanza-logo.png"), 'Üretici ana şeffaf logoyu kullanmıyor');
assert(generator.includes('logoData'), 'Logo görsellere gömülmüyor');

const result = {
  status: failures.length ? 'FAIL' : 'PASS',
  images: files.length,
  dimensions: '1080x1350',
  scheduledPosts: scheduleRows.length,
  dateRange: '2026-08-15/2026-08-25',
  failures,
};
console.log(JSON.stringify(result, null, 2));
process.exitCode = failures.length ? 1 : 0;
