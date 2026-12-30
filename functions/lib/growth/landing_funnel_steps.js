"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logLandingFunnelStep = exports.USTA_STEPS = exports.SATICI_STEPS = exports.URUN_STEPS = exports.URUNLER_STEPS = exports.HALLETSIN_STEPS = exports.LANDING_FUNNEL_COLLECTION = void 0;
exports.parseLandingStep = parseLandingStep;
exports.isCrawler = isCrawler;
exports.istanbulDay = istanbulDay;
exports.counterPatch = counterPatch;
exports.allowIp = allowIp;
/**
 * Cookie-free step counter for the static customer ad pages: /go/halletsin, and
 * since 2026-12-16 the shop window (/go/urunler) and the product page (/go/urun).
 *
 * Why: the owner asked on 2026-12-14 to see, step by step, where customers
 * drop off. The daily report's GA4 "MÜŞTERİ HUNİSİ" counts the Flutter app's
 * screens, but the customer ads point to /go/halletsin, and that page only
 * loads GA4/Pixel after the visitor accepts cookies — so ~1,075 Meta clicks
 * (30 Nov–12 Dec) showed up as nothing between "click" and "request saved".
 *
 * Privacy: no cookie, no identifier, no phone/name/note, no IP stored. Each
 * hit only increments anonymous per-day totals in `landingFunnelDaily/{date}`
 * (Istanbul calendar day): the step, a coarse traffic source taken from the
 * page's own UTM/fbclid reading, and whether the page was opened inside the
 * Instagram/Facebook app browser. Unknown funnels/steps are dropped. Written
 * only through the Admin SDK; no client rule exists for the collection.
 *
 * Since 2026-12-19 the two district steps also say which İzmir district was
 * chosen (of 144 ad visitors on 18 Dec nobody chose one, and 12 of the 30
 * districts have no install). The name is kept only if it is one of the 30;
 * it is a total per district and day, never tied to a visitor.
 *
 * Abuse bound: a public endpoint can be spammed to inflate counts (never to
 * read or change anything else). maxInstances plus a per-instance hourly cap
 * per hashed IP keeps that cheap; the totals are always read next to Meta's
 * own click count, which an attacker cannot move.
 */
const crypto_1 = require("crypto");
const https_1 = require("firebase-functions/v2/https");
const product_order_core_1 = require("../marketplace/product_order_core");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
exports.LANDING_FUNNEL_COLLECTION = 'landingFunnelDaily';
/** Steps, in funnel order. The labels are what the daily report prints. */
exports.HALLETSIN_STEPS = [
    { step: 'acildi', label: 'Sayfa açıldı' },
    { step: 'cerez_kabul', label: 'Çerez: kabul etti' },
    { step: 'cerez_red', label: 'Çerez: reddetti' },
    { step: 'hizmet_secildi', label: 'Hizmet seçti' },
    { step: 'telefon_yazildi', label: 'Telefonu tam yazdı' },
    { step: 'gonder_basildi', label: '"Gönder"e bastı' },
    { step: 'form_hatasi', label: 'Form uyarısı aldı (eksik hizmet/telefon)' },
    { step: 'kaydedildi', label: 'Talep kaydedildi' },
    { step: 'sonuc_izin_soruldu', label: 'Talep sonrası reklam izni soruldu' },
    { step: 'sonuc_izin_kabul', label: 'Talep sonrası izin verdi' },
    { step: 'sonuc_izin_red', label: 'Talep sonrası izin vermedi' },
    { step: 'gonderim_hatasi', label: 'Gönderim hatası (sunucu/bağlantı)' },
];
/** The shop window (web/go/urunler.html). */
exports.URUNLER_STEPS = [
    { step: 'acildi', label: 'Sayfa açıldı' },
    { step: 'videodan_geldi', label: 'Reklam videosundan geldi' },
    { step: 'urunler_gorundu', label: 'Ürün listesi yüklendi' },
    { step: 'kaydirdi', label: 'Sayfayı kaydırdı' },
    { step: 'kaydirma_50', label: 'Sayfanın yarısına indi (%50)' },
    { step: 'kaydirma_90', label: 'Sayfanın sonuna indi (%90)' },
    { step: 'kaldi_10sn', label: 'En az 10 saniye baktı' },
    { step: 'cerez_kabul', label: 'Çerez: kabul etti' },
    { step: 'cerez_red', label: 'Çerez: reddetti' },
    { step: 'ilce_listesi_acildi', label: 'İlçe listesini açtı' },
    { step: 'ilce_secildi', label: 'İlçe seçti' },
    { step: 'urune_tiklandi', label: 'Bir ürüne tıkladı' },
    { step: 'video_urunu_tiklandi', label: 'Videodaki bir ürüne tıkladı' },
    { step: 'hata', label: 'Liste yüklenemedi' },
];
/** The product page (web/go/urun.html), up to the payment page. */
exports.URUN_STEPS = [
    { step: 'acildi', label: 'Sayfa açıldı' },
    { step: 'urun_gorundu', label: 'Ürün ve fiyat yüklendi' },
    { step: 'kaydirdi', label: 'Sayfayı kaydırdı' },
    { step: 'kaydirma_50', label: 'Sayfanın yarısına indi (%50)' },
    { step: 'kaydirma_90', label: 'Sayfanın sonuna indi (%90)' },
    { step: 'kaldi_10sn', label: 'En az 10 saniye baktı' },
    { step: 'satista_degil', label: 'Ürün satışta değildi' },
    { step: 'cerez_kabul', label: 'Çerez: kabul etti' },
    { step: 'cerez_red', label: 'Çerez: reddetti' },
    { step: 'ilce_listesi_acildi', label: 'İlçe listesini açtı' },
    { step: 'ilce_secildi', label: 'İlçe seçti' },
    { step: 'ilce_hizmet_yok', label: 'Seçtiği ilçeye montaj yok' },
    { step: 'bekleme_kaydedildi', label: 'Bekleme listesine yazıldı' },
    { step: 'siparis_basildi', label: '"Sipariş ver"e bastı' },
    { step: 'form_basladi', label: 'Sipariş formunu doldurmaya başladı' },
    { step: 'form_hatasi', label: 'Form uyarısı aldı (eksik bilgi)' },
    { step: 'gonder_basildi', label: 'Formu tamamlayıp onayladı' },
    { step: 'sms_istendi', label: 'SMS kodu gönderildi' },
    { step: 'sms_dogrulandi', label: 'SMS kodunu doğruladı' },
    { step: 'siparis_olustu', label: 'Sipariş oluştu' },
    { step: 'odeme_sayfasi', label: 'Ödeme sayfasına geçti' },
    { step: 'hata', label: 'Hata mesajı gördü' },
    // 'whatsapp' ("WhatsApp'a bastı") left the list on 2026-12-19 together with
    // the page's WhatsApp links (orders only by form and online payment). The
    // totals of earlier days stay in the collection.
];
exports.SATICI_STEPS = [
    { step: 'acildi', label: 'Satıcı sayfası açıldı' },
    { step: 'piksel_istendi', label: 'İzinli PageView çağrısı' },
    { step: 'form_basladi', label: 'Başvuruya başladı' },
    { step: 'gonder_basildi', label: 'Geçerli form gönderildi' },
    { step: 'kaydedildi', label: 'Yeni başvuru yanıtı' },
    { step: 'tekrar', label: 'Mükerrer başvuru yanıtı' },
    { step: 'hesap_hazir', label: 'Hesap hazır (mevcut dahil)' },
    { step: 'lead_istendi', label: 'İzinli Lead çağrısı (Meta teyidi değil)' },
    { step: 'hata', label: 'Gönderim hatası' },
];
/** The usta application on the same page (web/go/usta-basvuru.html), counted apart since 2026-12-30. */
exports.USTA_STEPS = exports.SATICI_STEPS.map((s) => (s.step === 'acildi' ? { ...s, label: 'Usta başvuru sayfası açıldı' } : s));
const FUNNELS = {
    satici: new Set(exports.SATICI_STEPS.map((s) => s.step)),
    usta: new Set(exports.USTA_STEPS.map((s) => s.step)),
    halletsin: new Set(exports.HALLETSIN_STEPS.map((s) => s.step)),
    urunler: new Set(exports.URUNLER_STEPS.map((s) => s.step)),
    urun: new Set(exports.URUN_STEPS.map((s) => s.step)),
};
const SOURCES = new Set(['meta', 'google', 'diger', 'yok']);
const APPS = new Set(['instagram', 'facebook', 'tarayici']);
/** The steps that also say which district: `{ d: 'Konak' }` next to the step. */
const DISTRICT_STEPS = {
    urunler: new Set(['ilce_secildi']),
    urun: new Set(['ilce_secildi', 'ilce_hizmet_yok']),
};
/** Strict allowlist parse; anything unexpected becomes null (dropped). */
function parseLandingStep(raw) {
    let body = raw;
    if (Buffer.isBuffer(body))
        body = body.toString('utf8');
    if (typeof body === 'string') {
        if (body.length > 500)
            return null;
        try {
            body = JSON.parse(body);
        }
        catch {
            return null;
        }
    }
    if (!body || typeof body !== 'object')
        return null;
    const b = body;
    const funnel = typeof b.f === 'string' ? b.f : '';
    const step = typeof b.s === 'string' ? b.s : '';
    const steps = FUNNELS[funnel];
    if (!(steps instanceof Set) || !steps.has(step))
        return null;
    const source = typeof b.src === 'string' && SOURCES.has(b.src) ? b.src : 'yok';
    const app = typeof b.app === 'string' && APPS.has(b.app) ? b.app : 'tarayici';
    // Only one of the 30 İzmir districts is kept; anything else counts the step without a district.
    const district = DISTRICT_STEPS[funnel]?.has(step) && typeof b.d === 'string' && (0, product_order_core_1.izmirDistricts)().includes(b.d) ? b.d : '';
    return { funnel, step, source, app, ...(district ? { district } : {}) };
}
/**
 * Link previews and crawlers run the page's script too (about half of the
 * /go/halletsin opens on 14-16 Dec 2026). "Cubot" is a phone brand.
 */
function isCrawler(userAgent) {
    return /(?<!cu)bot|crawl|spider|externalhit|externalagent|headless/i.test(String(userAgent ?? ''));
}
/** Istanbul (UTC+3, no DST) calendar day — same convention as the reports. */
function istanbulDay(nowMs) {
    return new Date(nowMs + 3 * 3600e3).toISOString().slice(0, 10);
}
/** One hit = three counters: total, by source, by app browser; a district step also counts its district. */
function counterPatch(hit, inc) {
    return {
        [hit.funnel]: {
            [hit.step]: {
                toplam: inc(1),
                [`kaynak_${hit.source}`]: inc(1),
                [`uygulama_${hit.app}`]: inc(1),
                ...(hit.district ? { ilce: { [hit.district]: inc(1) } } : {}),
            },
        },
    };
}
const HOUR_MS = 3600e3;
const PER_IP_PER_HOUR = 60;
const ipWindows = new Map();
/** Per-instance, in-memory cap; returns false when this IP is over it. */
function allowIp(ipKey, nowMs) {
    const w = ipWindows.get(ipKey);
    if (!w || nowMs - w.start >= HOUR_MS) {
        if (ipWindows.size > 5000)
            ipWindows.clear();
        ipWindows.set(ipKey, { start: nowMs, count: 1 });
        return true;
    }
    w.count += 1;
    return w.count <= PER_IP_PER_HOUR;
}
exports.logLandingFunnelStep = (0, https_1.onRequest)({ cors: true, invoker: 'public', maxInstances: 3, memory: '256MiB' }, async (req, res) => {
    if (req.method !== 'POST') {
        res.status(204).end();
        return;
    }
    const hit = parseLandingStep(req.body ?? req.rawBody);
    if (!hit || isCrawler(req.header('user-agent'))) {
        res.status(204).end();
        return;
    }
    const forwarded = req.header('x-forwarded-for')?.split(',')[0]?.trim() || req.ip || '';
    const ipKey = forwarded ? (0, crypto_1.createHash)('sha256').update(forwarded).digest('hex').slice(0, 24) : 'bilinmiyor';
    const now = Date.now();
    if (!allowIp(ipKey, now)) {
        res.status(204).end();
        return;
    }
    const fv = (0, admin_sdk_1.adminFieldValue)();
    try {
        await (0, admin_sdk_1.adminFirestore)()
            .collection(exports.LANDING_FUNNEL_COLLECTION)
            .doc(istanbulDay(now))
            .set({ ...counterPatch(hit, (n) => fv.increment(n)), updatedAt: fv.serverTimestamp() }, { merge: true });
    }
    catch (error) {
        console.log('LANDING_FUNNEL_STEP_WRITE_FAILED', { error: error instanceof Error ? error.message : String(error) });
    }
    res.status(204).end();
});
