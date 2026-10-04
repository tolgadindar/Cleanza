const SC = 'file:///C:/Cleanza/cleanza_phase2_clean/social_media/2026-10-04-ekran-videolari/screens/';
const LOGO = 'file:///C:/Cleanza/cleanza_phase2_clean/assets/brand/cleanza-master.png';
const DARK = '#13201A', GREEN = '#1F3B2D', CREAM = '#F6F1E7', AMBER = '#F59E0B', GREY = '#b9c3bd';

const musteri = {
  name: 'musteri', total: 18.55, logo: LOGO,
  scenes: [
    { type: 'text', t0: 0, t1: 4.6, bg: DARK, lines: [
      { text: '21:40', y: 560, size: 340, color: AMBER, delay: 0.1 },
      { text: 'Sigorta attı.', y: 960, size: 124, color: CREAM, delay: 1.9 },
      { text: 'Ev zifiri karanlık.', y: 1130, size: 80, color: GREY, delay: 3.0 }] },
    { type: 'text', t0: 4.6, t1: 6.4, bg: DARK, lines: [
      { text: 'Şimdi', y: 720, size: 124, color: CREAM, delay: 0.1 },
      { text: 'kimi arasam?', y: 880, size: 140, color: AMBER, delay: 0.55 }] },
    { type: 'device', t0: 6.4, t1: 13.0,
      heads: [
        { t0: 6.5, t1: 8.5, text: 'Talebini birkaç adımda anlat' },
        { t0: 8.55, t1: 10.5, text: 'Sorunu seç' },
        { t0: 10.55, t1: 13.0, text: 'Usta sürpriz yaşamasın' }],
      pages: [
        { img: SC + 'm1c.png', t0: 6.4, t1: 8.55, kf: [{ t: 6.4, fy: 440, s: 1.06 }, { t: 8.5, fy: 570, s: 1.06 }], taps: [{ t: 7.95, x: 390, y: 686 }] },
        { img: SC + 'm7_wizard_b.png', t0: 8.5, t1: 9.6, kf: [{ t: 8.5, fy: 1100, s: 1.0 }, { t: 10.5, fy: 1150, s: 1.0 }], taps: [{ t: 9.35, x: 390, y: 1283 }] },
        { img: SC + 'm8_secili.png', t0: 9.55, t1: 10.55, fade: 0.1, kf: [{ t: 8.5, fy: 1100, s: 1.0 }, { t: 10.5, fy: 1150, s: 1.0 }] },
        { img: SC + 'm9_adim2.png', t0: 10.5, t1: 13.0, kf: [{ t: 10.5, fy: 520, s: 1.0 }, { t: 13.0, fy: 720, s: 1.0 }] }],
      chips: [
        { t0: 6.5, t1: 8.35, text: 'Ustayı önceden gör' },
        { t0: 8.45, t1: 10.3, text: 'Saati yazılı, fiyat belli' },
        { t0: 10.4, t1: 12.95, text: 'Para iş bitince ustaya' }] },
    { type: 'text', t0: 13.0, t1: 15.3, bg: AMBER, lines: [
      { text: 'Işık geldi.', y: 640, size: 120, color: DARK, delay: 0.0 },
      { text: 'Halloldu.', y: 840, size: 220, color: DARK, delay: 0.85 }] },
    { type: 'end', t0: 15.3, t1: 18.55, bg: GREEN, logoY: 240, logoDelay: 0, wa: { text: 'WhatsApp\u2019tan yaz', y: 1180, delay: 1.7 }, lines: [
      { text: 'Cleanza Company', y: 760, size: 104, color: CREAM, delay: 0.25 },
      { text: 'Cleanzala, hallolsun.', y: 930, size: 86, color: AMBER, delay: 1.2 },
      { text: 'İzmir · 0544 199 50 35', y: 1400, size: 58, color: CREAM, delay: 1.9 }] }]
};

const usta = {
  name: 'usta', total: 17.4, logo: LOGO,
  scenes: [
    { type: 'text', t0: 0, t1: 4.35, bg: DARK, lines: [
      { text: 'İşi yaptın.', y: 640, size: 150, color: CREAM, delay: 0.15 },
      { text: 'Para ne zaman', y: 930, size: 124, color: AMBER, delay: 1.6 },
      { text: 'gelecek?', y: 1080, size: 140, color: AMBER, delay: 2.1 }] },
    { type: 'device', t0: 4.35, t1: 12.81,
      heads: [
        { t0: 4.4, t1: 8.45, text: 'Ödeme, iş başlamadan güvenceye alınır' },
        { t0: 8.5, t1: 10.4, text: 'Para havuzda bekler' },
        { t0: 10.45, t1: 12.8, text: 'Sen işini yap. Gerisi kayıtlı.' }],
      pages: [
        { img: SC + 'u2c.png', t0: 4.35, t1: 12.81, kf: [{ t: 4.35, fy: 520, s: 1.0 }, { t: 9.5, fy: 640, s: 1.0 }, { t: 12.8, fy: 760, s: 1.0 }],
          hls: [
            { t0: 5.0, t1: 8.45, x: 62, y: 632, w: 656, h: 135 },
            { t0: 10.45, t1: 12.75, x: 62, y: 778, w: 656, h: 130 }] }],
      chips: [
        { t0: 4.4, t1: 6.9, text: 'Müşteri önce öder' },
        { t0: 7.0, t1: 8.45, text: 'Para havuzda bekler' },
        { t0: 8.55, t1: 10.35, text: 'İş bitince sana geçer' },
        { t0: 10.45, t1: 12.75, text: 'Kayıtlı iş · Rozet · Puan' }] },
    { type: 'end', t0: 12.81, t1: 17.4, bg: GREEN, logoY: 100, logoDelay: 0.1, wa: { text: 'WhatsApp\u2019tan yaz', y: 1130, delay: 3.0 }, lines: [
      { text: 'Hallet, kazan.', y: 640, size: 116, color: AMBER, delay: 0.26 },
      { text: 'Başvuru ücretsiz.', y: 830, size: 92, color: CREAM, delay: 1.5 },
      { text: 'Cleanza Company', y: 1370, size: 70, color: CREAM, delay: 3.4 },
      { text: 'İzmir · 0544 199 50 35', y: 1500, size: 54, color: GREY, delay: 3.6 }] }]
};

const kurumsal = {
  name: 'kurumsal', total: 19.25, logo: LOGO,
  scenes: [
    { type: 'text', t0: 0, t1: 5.56, bg: DARK, lines: [
      { text: 'Her ay aynı', y: 560, size: 116, color: CREAM, delay: 0.1 },
      { text: 'arıza listesi.', y: 700, size: 116, color: CREAM, delay: 0.7 },
      { text: 'Her biri için', y: 1000, size: 84, color: GREY, delay: 2.2 },
      { text: 'ayrı usta,', y: 1110, size: 84, color: GREY, delay: 3.1 },
      { text: 'ayrı pazarlık.', y: 1240, size: 116, color: AMBER, delay: 4.3 }] },
    { type: 'device', t0: 5.56, t1: 12.2,
      heads: [
        { t0: 5.6, t1: 7.15, text: 'İşiniz kayıtlı, kontrol altında' },
        { t0: 7.2, t1: 10.35, text: 'Apartman ortak alanı da, dükkân da' },
        { t0: 10.4, t1: 12.15, text: 'Onaylı ustalar teklif verir' }],
      pages: [
        { img: SC + 'm1c.png', t0: 5.56, t1: 7.2, kf: [{ t: 5.56, fy: 440, s: 1.06 }, { t: 7.2, fy: 480, s: 1.06 }], hls: [{ t0: 6.0, t1: 7.1, x: 70, y: 366, w: 610, h: 66 }] },
        { img: SC + 'm9_adim2.png', t0: 7.15, t1: 8.8, kf: [{ t: 7.15, fy: 950, s: 1.0 }, { t: 10.4, fy: 1020, s: 1.0 }], taps: [{ t: 8.55, x: 390, y: 1090 }] },
        { img: SC + 'm10_apartman.png', t0: 8.75, t1: 10.4, fade: 0.1, kf: [{ t: 7.15, fy: 950, s: 1.0 }, { t: 10.4, fy: 1020, s: 1.0 }] },
        { img: SC + 'm1c.png', t0: 10.35, t1: 12.2, kf: [{ t: 10.35, fy: 460, s: 1.06 }, { t: 12.2, fy: 600, s: 1.06 }] }],
      chips: [
        { t0: 5.65, t1: 7.1, text: 'Her iş kayıtlı' },
        { t0: 7.2, t1: 10.3, text: 'Kim geldi, ne yapıldı: kayıtlı' },
        { t0: 10.4, t1: 12.1, text: 'Fiyat baştan onaylı' }] },
    { type: 'text', t0: 12.2, t1: 13.86, bg: AMBER, lines: [
      { text: 'Ödeme de', y: 700, size: 130, color: DARK, delay: 0.0 },
      { text: 'iş bitince.', y: 870, size: 160, color: DARK, delay: 0.5 }] },
    { type: 'text', t0: 13.86, t1: 17.0, bg: DARK, lines: [
      { text: 'Arıza listeni', y: 560, size: 120, color: CREAM, delay: 0.1 },
      { text: 'gönder.', y: 710, size: 140, color: CREAM, delay: 0.8 },
      { text: 'Sabit fiyatı', y: 1050, size: 112, color: AMBER, delay: 2.0 },
      { text: 'biz verelim.', y: 1190, size: 112, color: AMBER, delay: 2.35 }] },
    { type: 'end', t0: 17.0, t1: 19.25, bg: GREEN, logoY: 240, logoDelay: 0, wa: { text: 'WhatsApp\u2019tan yaz', y: 1150, delay: 1.0 }, lines: [
      { text: 'Cleanza Company', y: 740, size: 104, color: CREAM, delay: 0.45 },
      { text: 'Cleanzala, hallolsun.', y: 900, size: 82, color: AMBER, delay: 0.8 },
      { text: 'İzmir · 0544 199 50 35', y: 1380, size: 58, color: CREAM, delay: 1.1 }] }]
};

module.exports = { musteri, usta, kurumsal };
