const { chromium } = require('../../.tooling/playwright/node_modules/playwright');
const fs = require('fs');
const path = require('path');

const outDir = path.join(__dirname, 'assets', 'countdown');
fs.mkdirSync(outDir, { recursive: true });
const logoPath = path.resolve(__dirname, '..', '..', 'assets', 'images', 'cleanza-logo.png');
const logoData = `data:image/png;base64,${fs.readFileSync(logoPath).toString('base64')}`;

const posts = [
  { date:'15 Ağustos', days:'10', kicker:'GÜVENLE BAŞLIYORUZ', title:'Kontrollü usta ağı', body:'Başvurular incelenir. Uzmanlık, iletişim ve hizmet bölgesi değerlendirilir.', audience:'MÜŞTERİ + USTA', accent:'#F59E0B' },
  { date:'16 Ağustos', days:'9', kicker:'TEK PLATFORM', title:'15 hizmet kategorisi', body:'Temizlikten tesisata, çilingirden su arıtmaya kadar doğru ihtiyacı doğru kategoriyle eşleştir.', audience:'MÜŞTERİ', accent:'#E58A00' },
  { date:'17 Ağustos', days:'8', kicker:'NASIL ÇALIŞIR?', title:'Talebini oluştur', body:'İhtiyacını tanımla, teklifleri değerlendir ve iş sürecini tek yerden takip et.', audience:'MÜŞTERİ', accent:'#F59E0B' },
  { date:'18 Ağustos', days:'7', kicker:'USTALAR İÇİN', title:'İşini sen seç', body:'Uzmanlığına ve hizmet bölgene uygun talepleri incele; teklifini bilinçli şekilde oluştur.', audience:'USTA', accent:'#E97816' },
  { date:'19 Ağustos', days:'6', kicker:'GÜVEN KATMANI', title:'Ön değerlendirme', body:'Kimlik, iletişim, uzmanlık ve kategoriye göre gerekli belgeler kontrol edilir.', audience:'MÜŞTERİ + USTA', accent:'#F59E0B' },
  { date:'20 Ağustos', days:'5', kicker:'ŞEFFAF SÜREÇ', title:'Teklifleri karşılaştır', body:'Kapsamı, fiyatı ve çalışma koşullarını gör; kararını bilgiyle ver.', audience:'MÜŞTERİ', accent:'#E58A00' },
  { date:'21 Ağustos', days:'4', kicker:'MAHREMİYET', title:'Adresin kontrollü paylaşılır', body:'Açık adres, yalnızca gerekli iş aşamasında ve yetkili kullanıcıyla paylaşılır.', audience:'MÜŞTERİ', accent:'#F59E0B' },
  { date:'22 Ağustos', days:'3', kicker:'İZMİR’DE BAŞLIYORUZ', title:'Yerel ve kontrollü', body:'Soft launch sürecinde hizmet talepleri ve usta başvuruları İzmir’de kontrollü açılır.', audience:'MÜŞTERİ + USTA', accent:'#E97816' },
  { date:'23 Ağustos', days:'2', kicker:'BİZE ULAŞIN', title:'WhatsApp hattımız hazır', body:'Sorularınız ve başvuru desteği için: 0544 199 50 35', audience:'MÜŞTERİ + USTA', accent:'#F59E0B' },
  { date:'24 Ağustos', days:'1', kicker:'YARIN BAŞLIYORUZ', title:'Cleanza İzmir’de', body:'İlk kapasite Konak’ta elektrik ve tadilat odağında; diğer hizmetler kademeli açılır.', audience:'MÜŞTERİ + USTA', accent:'#E58A00' },
  { date:'25 Ağustos', days:'0', kicker:'KONTROLLÜ PİLOT BAŞLADI', title:'Cleanza yayında', body:'Konak’ta elektrik ve tadilat talebi oluştur veya kontrollü usta ağına başvur.', audience:'MÜŞTERİ + USTA', accent:'#F59E0B' },
];

const esc = (s) => s.replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const html = (p, i) => `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box}html,body{margin:0;width:1080px;height:1350px;overflow:hidden;font-family:Arial,"Segoe UI",sans-serif;background:#f7f1e7;color:#123d2d}
.canvas{position:relative;width:1080px;height:1350px;padding:76px 78px;background:radial-gradient(circle at 88% 8%,#fff 0 14%,transparent 42%),linear-gradient(145deg,#fffaf1 0%,#f2e8d8 100%)}
.orb{position:absolute;border-radius:50%;filter:blur(1px);opacity:.72}.o1{width:430px;height:430px;background:#dce8dc;right:-170px;top:355px}.o2{width:310px;height:310px;background:#ffe0a3;left:-125px;bottom:80px}
.top{display:flex;align-items:flex-start;justify-content:space-between;position:relative;z-index:2}.brand{font-size:30px;font-weight:900;letter-spacing:4px}.identity{display:flex;flex-direction:column;align-items:flex-end;gap:8px}.logo{display:block;width:174px;height:174px;object-fit:contain;filter:drop-shadow(0 8px 12px rgba(18,61,45,.12))}.date{font-size:22px;font-weight:700;color:#59665e}
.count{position:relative;z-index:2;margin-top:92px}.num{font-size:${p.days==='10'?'300':'360'}px;line-height:.78;font-weight:900;letter-spacing:-24px;color:#103e2d;text-shadow:0 12px 0 rgba(255,255,255,.7)}
.days{margin-left:18px;font-size:48px;font-weight:900;letter-spacing:3px;color:${p.accent}}.left{font-size:38px;font-weight:800;color:#214936;margin-left:14px}
.copy{position:absolute;z-index:3;left:78px;right:78px;bottom:210px;background:rgba(255,255,255,.91);border:1px solid rgba(16,62,45,.13);border-left:12px solid ${p.accent};border-radius:30px;padding:38px 44px;box-shadow:0 22px 60px rgba(18,61,45,.12)}
.kicker{font-size:25px;font-weight:900;color:${p.accent};letter-spacing:2.5px}.title{font-size:60px;line-height:1.04;font-weight:900;margin:12px 0 18px}.body{font-size:30px;line-height:1.34;color:#2e473c;max-width:820px}.footer{position:absolute;z-index:3;left:78px;right:78px;bottom:72px;display:flex;align-items:center;justify-content:space-between}.aud{font-size:20px;font-weight:900;letter-spacing:1.6px;padding:13px 20px;border:2px solid #174a35;border-radius:999px}.url{font-size:31px;font-weight:900}.dot{color:${p.accent}}
</style></head><body><main class="canvas"><div class="orb o1"></div><div class="orb o2"></div><div class="top"><div class="brand">CLEANZA<span class="dot">.</span></div><div class="identity"><img class="logo" src="${logoData}" alt="Cleanza"><div class="date">${esc(p.date)} 2026</div></div></div><section class="count">${p.days === '0' ? '<div class="num" style="font-size:112px;letter-spacing:-4px;line-height:.95;margin-top:148px">YAYINDAYIZ</div>' : `<div class="num">${p.days}</div><div><span class="days">GÜN</span><span class="left">KALDI</span></div>`}</section><section class="copy"><div class="kicker">${esc(p.kicker)}</div><div class="title">${esc(p.title)}</div><div class="body">${esc(p.body)}</div></section><footer class="footer"><div class="aud">${esc(p.audience)}</div><div class="url">cleanza.com.tr</div></footer></main></body></html>`;

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
  for (let i = 0; i < posts.length; i++) {
    await page.setContent(html(posts[i], i), { waitUntil: 'load' });
    await page.screenshot({ path: path.join(outDir, `${String(i + 1).padStart(2,'0')}-${posts[i].days}-gun-kaldi.png`) });
  }
  await browser.close();
  console.log(`Created ${posts.length} countdown images in ${outDir}`);
})();
