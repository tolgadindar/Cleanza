"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const landing_funnel_steps_1 = require("./landing_funnel_steps");
const daily_growth_report_1 = require("./daily_growth_report");
(0, node_test_1.it)('separates seller responses, website purchases and CRM totals', () => {
    strict_1.default.equal((0, landing_funnel_steps_1.parseLandingStep)({ f: 'satici', s: 'tekrar' })?.step, 'tekrar');
    strict_1.default.equal((0, landing_funnel_steps_1.parseLandingStep)({ f: 'satici', s: 'siparis_olustu' }), null);
    strict_1.default.equal((0, landing_funnel_steps_1.parseLandingStep)({ f: '__proto__', s: 'acildi' }), null);
    const { body } = (0, daily_growth_report_1.formatDailyGrowthReport)('20.12.2026', { status: 'failed' }, {
        status: 'ok', spend: 20, actionsBreakdown: [
            { actionType: 'offsite_conversion.fb_pixel_purchase', count: 2 },
            { actionType: 'omni_purchase', count: 2 },
        ],
    }, { status: 'failed' }, { day: null, dayLabel: '2026-12-19', satici: { tekrar: { toplam: 3 } }, commerce: 'CRM kontrol' });
    strict_1.default.match(body, /satın alma 2 /);
    strict_1.default.match(body, /CRM kontrol/);
    strict_1.default.match(body, /Mükerrer başvuru yanıtı: 3/);
    strict_1.default.doesNotMatch(body, /UYARI: Harcama/);
});
(0, node_test_1.it)('usta applications are counted and reported apart from seller applications (30 Dec)', () => {
    for (const s of ['acildi', 'form_basladi', 'kaydedildi']) {
        strict_1.default.deepEqual((0, landing_funnel_steps_1.parseLandingStep)({ f: 'usta', s, src: 'meta', app: 'facebook' }), { funnel: 'usta', step: s, source: 'meta', app: 'facebook' });
    }
    strict_1.default.equal((0, landing_funnel_steps_1.parseLandingStep)({ f: 'usta', s: 'siparis_olustu' }), null);
    const page = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', '..', 'web', 'go', 'usta-basvuru.html'), 'utf8');
    strict_1.default.match(page, /m\.stepCounter\(sellerMode \? 'satici' : 'usta'\)/);
    const sent = [...page.matchAll(/countStep\(([^;]+)\);/g)].flatMap((m) => [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]));
    strict_1.default.ok(sent.length >= 8);
    for (const s of sent)
        for (const f of ['usta', 'satici'])
            strict_1.default.ok((0, landing_funnel_steps_1.parseLandingStep)({ f, s }), `${f} ${s}`);
    const { body } = (0, daily_growth_report_1.formatDailyGrowthReport)('31.12.2026', { status: 'failed' }, { status: 'failed' }, { status: 'failed' }, {
        day: null, dayLabel: '2026-12-30', satici: { acildi: { toplam: 2 } }, usta: { acildi: { toplam: 10 }, form_basladi: { toplam: 4 } },
    });
    strict_1.default.match(body, /USTA BAŞVURUSU \(\/go\/usta-basvuru\)[\s\S]*Usta başvuru sayfası açıldı: 10[\s\S]*Başvuruya başladı: 4 \(%40\)/);
    strict_1.default.match(body, /Satıcı sayfası açıldı: 2/);
});
(0, node_test_1.describe)('landing funnel step counter (/go/halletsin, cookie-free)', () => {
    (0, node_test_1.it)('accepts a known step sent by sendBeacon as text/plain JSON', () => {
        const hit = (0, landing_funnel_steps_1.parseLandingStep)('{"f":"halletsin","s":"acildi","src":"meta","app":"instagram"}');
        strict_1.default.deepEqual(hit, { funnel: 'halletsin', step: 'acildi', source: 'meta', app: 'instagram' });
    });
    (0, node_test_1.it)('accepts a Buffer body and an already-parsed object', () => {
        strict_1.default.equal((0, landing_funnel_steps_1.parseLandingStep)(Buffer.from('{"f":"halletsin","s":"kaydedildi"}'))?.step, 'kaydedildi');
        strict_1.default.equal((0, landing_funnel_steps_1.parseLandingStep)({ f: 'halletsin', s: 'gonder_basildi' })?.step, 'gonder_basildi');
    });
    (0, node_test_1.it)('drops unknown funnels, unknown steps, junk and oversize bodies', () => {
        strict_1.default.equal((0, landing_funnel_steps_1.parseLandingStep)('{"f":"other","s":"acildi"}'), null);
        strict_1.default.equal((0, landing_funnel_steps_1.parseLandingStep)('{"f":"halletsin","s":"__proto__"}'), null);
        strict_1.default.equal((0, landing_funnel_steps_1.parseLandingStep)('{"f":"halletsin","s":"phone=5321234567"}'), null);
        strict_1.default.equal((0, landing_funnel_steps_1.parseLandingStep)('not json'), null);
        strict_1.default.equal((0, landing_funnel_steps_1.parseLandingStep)('x'.repeat(600)), null);
        strict_1.default.equal((0, landing_funnel_steps_1.parseLandingStep)(null), null);
    });
    (0, node_test_1.it)('knows the shop window and the product page, each with its own steps', () => {
        strict_1.default.equal((0, landing_funnel_steps_1.parseLandingStep)('{"f":"urunler","s":"urune_tiklandi","src":"meta","app":"facebook"}')?.funnel, 'urunler');
        strict_1.default.equal((0, landing_funnel_steps_1.parseLandingStep)('{"f":"urun","s":"siparis_basildi"}')?.step, 'siparis_basildi');
        strict_1.default.equal((0, landing_funnel_steps_1.parseLandingStep)('{"f":"urunler","s":"siparis_basildi"}'), null);
        strict_1.default.equal((0, landing_funnel_steps_1.parseLandingStep)('{"f":"urun","s":"telefon_yazildi"}'), null);
    });
    (0, node_test_1.it)('every step the two product pages send is one the server keeps, and the other way round', () => {
        const go = (name) => (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', '..', 'web', 'go', name), 'utf8');
        // step('acildi') and step('ilce_secildi', { d: ... }) both count.
        const sent = (html) => [...new Set([...html.matchAll(/\bstep\('([a-z0-9_]+)'[,)]/g)].map((m) => m[1]))];
        const cookie = ['cerez_kabul', 'cerez_red'];
        for (const [page, funnel, steps] of [['urun.html', 'urun', landing_funnel_steps_1.URUN_STEPS], ['urunler.html', 'urunler', landing_funnel_steps_1.URUNLER_STEPS]]) {
            const html = go(page);
            strict_1.default.match(html, new RegExp(`stepCounter\\('${funnel}'\\)`));
            strict_1.default.match(html, /'cerez_kabul' : 'cerez_red'/);
            strict_1.default.deepEqual([...new Set([...sent(html), ...cookie])].sort(), steps.map((s) => s.step).sort(), page);
        }
    });
    (0, node_test_1.it)('a visitor of the video ad or of "see more" sees the products of that video first', () => {
        const html = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', '..', 'web', 'go', 'urunler.html'), 'utf8').replace(/\r\n/g, '\n');
        const source = /const VIDEO_PRODUCTS = (\[[\s\S]*?\]);/.exec(html)?.[1] ?? '';
        const ids = [...source.matchAll(/'([A-Za-z0-9]{20})'/g)].map((m) => m[1]);
        strict_1.default.equal(ids.length, 6);
        strict_1.default.equal(new Set(ids).size, 6);
        const body = /function videoFirst\(items\) \{([\s\S]*?)\n  \}\n/.exec(html)?.[1] ?? '';
        const run = (items, fromVideo = true) => {
            const title = { textContent: '' };
            const cards = new Function('items', 'fromVideo', 'VIDEO_PRODUCTS', 'FIRST_SCREEN', 'district', '$', 'vitrin', 'document', body)(items, fromVideo, ids, 4, '', () => title, { card: (item) => ({ id: item.id, dataset: {} }) }, { createElement: () => ({ id: 'heading' }) });
            return { title: title.textContent, order: cards.map((c) => c.id), counted: cards.filter((c) => c.dataset?.video).length };
        };
        // Server order, one video product sold out: nothing is lost, nothing is shown twice.
        const listed = [{ id: 'x1' }, { id: ids[4] }, { id: ids[1] }, { id: 'x2' }, { id: ids[0] }];
        strict_1.default.deepEqual(run(listed), {
            title: 'Videoda gördüğünüz avizeler',
            order: [ids[0], ids[1], ids[4], 'heading', 'x1', 'x2'],
            counted: 3,
        });
        // "See more" also ends a carousel without a video: same order, neutral title, no video clicks counted.
        strict_1.default.deepEqual(run(listed, false), {
            title: 'Montajıyla birlikte avizeler',
            order: [ids[0], ids[1], ids[4], 'heading', 'x1', 'x2'],
            counted: 0,
        });
        strict_1.default.deepEqual(run([{ id: 'x1' }]), { title: 'Montajıyla birlikte ürünler', order: ['x1'], counted: 0 });
        const pattern = (name) => new RegExp(new RegExp(`const ${name} = /(.+?)/\\.test\\(adLink\\)`).exec(html)?.[1] ?? 'yok');
        const links = ['daha_fazla', 'video', 'video_1', 'videolu', 'urun_3', ''];
        strict_1.default.deepEqual(links.filter((l) => pattern('fromMore').test(l)), ['daha_fazla']);
        strict_1.default.deepEqual(links.filter((l) => pattern('fromVideo').test(l)), ['video', 'video_1']);
        strict_1.default.match(html, /if \(fromVideo\) step\('videodan_geldi'\);/);
    });
    (0, node_test_1.it)('a district step also counts which İzmir district, and nothing that is not one of the 30 (19 Dec)', () => {
        strict_1.default.deepEqual((0, landing_funnel_steps_1.parseLandingStep)({ f: 'urun', s: 'ilce_secildi', src: 'meta', app: 'instagram', d: 'Konak' }), { funnel: 'urun', step: 'ilce_secildi', source: 'meta', app: 'instagram', district: 'Konak' });
        strict_1.default.equal((0, landing_funnel_steps_1.parseLandingStep)({ f: 'urun', s: 'ilce_hizmet_yok', d: 'Torbalı' })?.district, 'Torbalı');
        strict_1.default.equal((0, landing_funnel_steps_1.parseLandingStep)({ f: 'urunler', s: 'ilce_secildi', d: 'Çeşme' })?.district, 'Çeşme');
        // Free text, a phone number or another city: the step still counts, without a district.
        for (const d of ['05321234567', 'Ankara', '<script>', 'konak', '', 42, { a: 1 }]) {
            const hit = (0, landing_funnel_steps_1.parseLandingStep)({ f: 'urun', s: 'ilce_secildi', d });
            strict_1.default.equal(hit?.step, 'ilce_secildi');
            strict_1.default.equal('district' in (hit ?? {}), false, String(d));
        }
        // Only the district steps keep one.
        strict_1.default.equal('district' in ((0, landing_funnel_steps_1.parseLandingStep)({ f: 'urun', s: 'acildi', d: 'Konak' }) ?? {}), false);
        strict_1.default.equal('district' in ((0, landing_funnel_steps_1.parseLandingStep)({ f: 'halletsin', s: 'acildi', d: 'Konak' }) ?? {}), false);
        const patch = (0, landing_funnel_steps_1.counterPatch)({ funnel: 'urun', step: 'ilce_secildi', source: 'meta', app: 'instagram', district: 'Konak' }, (n) => n);
        strict_1.default.deepEqual(patch, {
            urun: { ilce_secildi: { toplam: 1, kaynak_meta: 1, uygulama_instagram: 1, ilce: { Konak: 1 } } },
        });
    });
    (0, node_test_1.it)('counts the district list being opened, half and 90% of the page, and a waitlist entry (19 Dec)', () => {
        for (const funnel of ['urun', 'urunler']) {
            for (const s of ['ilce_listesi_acildi', 'kaydirma_50', 'kaydirma_90']) {
                strict_1.default.equal((0, landing_funnel_steps_1.parseLandingStep)({ f: funnel, s })?.step, s, funnel);
            }
        }
        strict_1.default.equal((0, landing_funnel_steps_1.parseLandingStep)({ f: 'urun', s: 'bekleme_kaydedildi' })?.step, 'bekleme_kaydedildi');
        strict_1.default.equal((0, landing_funnel_steps_1.parseLandingStep)({ f: 'urunler', s: 'bekleme_kaydedildi' }), null);
        // Kept from before.
        strict_1.default.equal((0, landing_funnel_steps_1.parseLandingStep)({ f: 'urun', s: 'ilce_hizmet_yok' })?.step, 'ilce_hizmet_yok');
        for (const s of ['acildi', 'kaydirdi', 'kaldi_10sn', 'ilce_secildi', 'siparis_basildi', 'odeme_sayfasi']) {
            strict_1.default.ok(landing_funnel_steps_1.URUN_STEPS.some((x) => x.step === s), s);
        }
        // The pages have no WhatsApp link any more, so there is nothing to count.
        strict_1.default.equal((0, landing_funnel_steps_1.parseLandingStep)({ f: 'urun', s: 'whatsapp' }), null);
        const go = (name) => (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', '..', 'web', 'go', name), 'utf8');
        for (const name of ['urun.html', 'urunler.html', 'urun-vitrin.js', 'adim-sayaci.js']) {
            strict_1.default.doesNotMatch(go(name), /wa\.me|whatsapp/i, name);
        }
        const counter = go('adim-sayaci.js');
        strict_1.default.match(counter, /export function watchDepth\(onHalf, onMost\)/);
        strict_1.default.match(counter, /extra && extra\.d \? \{ d: extra\.d \} : \{\}/);
        for (const name of ['urun.html', 'urunler.html']) {
            strict_1.default.match(go(name), /m\.watchDepth\(\(\) => step\('kaydirma_50'\), \(\) => step\('kaydirma_90'\)\);/, name);
            strict_1.default.match(go(name), /step\('ilce_secildi', \{ d: /, name);
        }
        strict_1.default.match(go('urun.html'), /step\('ilce_hizmet_yok', \{ d: \$\('district'\)\.value \}\)/);
    });
    (0, node_test_1.it)('both pages load the same copy of the counter script', () => {
        const versions = ['urun.html', 'urunler.html'].flatMap((name) => [
            ...(0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', '..', 'web', 'go', name), 'utf8').matchAll(/adim-sayaci\.js\?v=([0-9a-z]+)/g),
        ].map((m) => m[1]));
        strict_1.default.equal(versions.length, 4);
        strict_1.default.equal(new Set(versions).size, 1);
    });
    (0, node_test_1.it)('link previews and crawlers are not visitors; a Cubot phone is', () => {
        strict_1.default.equal((0, landing_funnel_steps_1.isCrawler)('facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'), true);
        strict_1.default.equal((0, landing_funnel_steps_1.isCrawler)('Mozilla/5.0 (compatible; Googlebot/2.1)'), true);
        strict_1.default.equal((0, landing_funnel_steps_1.isCrawler)('Mozilla/5.0 HeadlessChrome/130'), true);
        strict_1.default.equal((0, landing_funnel_steps_1.isCrawler)('Mozilla/5.0 (Linux; Android 13; SM-A546B; wv) [FB_IAB/FB4A;FBAV/490.0.0.0;]'), false);
        strict_1.default.equal((0, landing_funnel_steps_1.isCrawler)('Mozilla/5.0 (Linux; Android 12; CUBOT NOTE 21)'), false);
        strict_1.default.equal((0, landing_funnel_steps_1.isCrawler)(undefined), false);
    });
    (0, node_test_1.it)('coerces an unknown source/app to the safe default instead of storing free text', () => {
        const hit = (0, landing_funnel_steps_1.parseLandingStep)({ f: 'halletsin', s: 'acildi', src: '05321234567', app: '<script>' });
        strict_1.default.equal(hit?.source, 'yok');
        strict_1.default.equal(hit?.app, 'tarayici');
    });
    (0, node_test_1.it)('one hit increments exactly three counters: total, source, app', () => {
        const patch = (0, landing_funnel_steps_1.counterPatch)({ funnel: 'halletsin', step: 'acildi', source: 'meta', app: 'instagram' }, (n) => n);
        strict_1.default.deepEqual(patch, { halletsin: { acildi: { toplam: 1, kaynak_meta: 1, uygulama_instagram: 1 } } });
    });
    (0, node_test_1.it)('uses the Istanbul calendar day (21:30 UTC is already the next day)', () => {
        strict_1.default.equal((0, landing_funnel_steps_1.istanbulDay)(Date.parse('2026-12-14T21:30:00Z')), '2026-12-15');
        strict_1.default.equal((0, landing_funnel_steps_1.istanbulDay)(Date.parse('2026-12-14T20:30:00Z')), '2026-12-14');
    });
    (0, node_test_1.it)('caps one IP at 60 hits an hour, then lets it in again next hour', () => {
        const t0 = Date.parse('2026-12-14T10:00:00Z');
        for (let i = 0; i < 60; i++)
            strict_1.default.equal((0, landing_funnel_steps_1.allowIp)('ip-a', t0 + i), true);
        strict_1.default.equal((0, landing_funnel_steps_1.allowIp)('ip-a', t0 + 100), false);
        strict_1.default.equal((0, landing_funnel_steps_1.allowIp)('ip-b', t0 + 100), true);
        strict_1.default.equal((0, landing_funnel_steps_1.allowIp)('ip-a', t0 + 3600e3 + 1), true);
    });
});
(0, node_test_1.describe)('daily report — customer ad page step table', () => {
    (0, node_test_1.it)('prints each step with share of page opens, Meta and in-app counts', () => {
        const lines = (0, daily_growth_report_1.formatLandingFunnel)({
            acildi: { toplam: 100, kaynak_meta: 90, uygulama_instagram: 70, uygulama_facebook: 10 },
            telefon_yazildi: { toplam: 8, kaynak_meta: 7, uygulama_instagram: 5 },
            kaydedildi: { toplam: 3, kaynak_meta: 3 },
        }, '2026-12-15').join('\n');
        strict_1.default.match(lines, /Sayfa açıldı: 100 — Meta reklamından: 90 · Instagram\/Facebook içinden: 80/);
        strict_1.default.match(lines, /Telefonu tam yazdı: 8 \(%8\)/);
        strict_1.default.match(lines, /Talep kaydedildi: 3 \(%3\)/);
        strict_1.default.match(lines, /"Gönder"e bastı: 0 \(%0\)/);
    });
    (0, node_test_1.it)('says "no data" when the read failed and "never opened" when the day is empty', () => {
        strict_1.default.match((0, daily_growth_report_1.formatLandingFunnel)(null, '2026-12-15').join('\n'), /Veri okunamadı/);
        strict_1.default.match((0, daily_growth_report_1.formatLandingFunnel)({}, '2026-12-15').join('\n'), /hiç açılmadı/);
    });
    (0, node_test_1.it)('is part of the daily report body only when the caller passes it', () => {
        const ga4 = { status: 'ok', sessions: 1, totalUsers: 1, customerFunnel: [], providerFunnel: [] };
        const meta = { status: 'ok', spend: 0, impressions: 0, clicks: 0, reach: 0, results: 0 };
        const audit = { status: 'ok', activeCampaignCount: 0, nonDirectResponseCampaigns: [] };
        strict_1.default.doesNotMatch((0, daily_growth_report_1.formatDailyGrowthReport)('15.12.2026', ga4, meta, audit).body, /MÜŞTERİ REKLAM SAYFASI/);
        const withLanding = (0, daily_growth_report_1.formatDailyGrowthReport)('15.12.2026', ga4, meta, audit, {
            day: { acildi: { toplam: 5 } },
            dayLabel: '2026-12-14',
        }).body;
        strict_1.default.match(withLanding, /MÜŞTERİ REKLAM SAYFASI \(\/go\/halletsin\) — çerezsiz adım sayacı, 2026-12-14/);
        strict_1.default.match(withLanding, /Sayfa açıldı: 5/);
        strict_1.default.doesNotMatch(withLanding, /ÜRÜN SAYFASI/);
        const withProducts = (0, daily_growth_report_1.formatDailyGrowthReport)('17.12.2026', ga4, meta, audit, {
            day: {},
            urunler: { acildi: { toplam: 40 }, urune_tiklandi: { toplam: 4 } },
            urun: { acildi: { toplam: 50, kaynak_meta: 48 }, siparis_basildi: { toplam: 5 } },
            dayLabel: '2026-12-16',
        }).body;
        strict_1.default.match(withProducts, /ÜRÜN LİSTESİ \(\/go\/urunler\)[\s\S]*Bir ürüne tıkladı: 4 \(%10\)/);
        strict_1.default.match(withProducts, /ÜRÜN SAYFASI \(\/go\/urun\)[\s\S]*"Sipariş ver"e bastı: 5 \(%10\)/);
    });
    (0, node_test_1.it)('lists the chosen districts under a district step, most chosen first (19 Dec)', () => {
        const day = {
            acildi: { toplam: 10 },
            ilce_secildi: { toplam: 4, ilce: { Bornova: 1, Konak: 3 } },
            ilce_hizmet_yok: { toplam: 2, ilce: { 'Torbalı': 2 } },
        };
        const lines = (0, daily_growth_report_1.formatLandingFunnel)(day, '2026-12-20', { title: 'ÜRÜN SAYFASI (/go/urun)', steps: landing_funnel_steps_1.URUN_STEPS });
        const at = lines.findIndex((l) => /İlçe seçti: 4/.test(l));
        strict_1.default.equal(lines[at + 1], '      İlçeler: Konak 3 · Bornova 1');
        strict_1.default.ok(lines.includes('      İlçeler: Torbalı 2'));
        strict_1.default.match(lines.join('\n'), /İlçe listesini açtı: 0[\s\S]*Sayfanın yarısına indi \(%50\): 0|Sayfanın yarısına indi \(%50\): 0[\s\S]*İlçe listesini açtı: 0/);
        strict_1.default.equal(lines.filter((l) => /İlçeler:/.test(l)).length, 2);
    });
});
