import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { URUN_STEPS, URUNLER_STEPS, allowIp, counterPatch, isCrawler, istanbulDay, parseLandingStep } from './landing_funnel_steps';
import { formatDailyGrowthReport, formatLandingFunnel } from './daily_growth_report';

it('separates seller responses, website purchases and CRM totals', () => {
  assert.equal(parseLandingStep({ f: 'satici', s: 'tekrar' })?.step, 'tekrar');
  assert.equal(parseLandingStep({ f: 'satici', s: 'siparis_olustu' }), null);
  assert.equal(parseLandingStep({ f: '__proto__', s: 'acildi' }), null);
  const {body} = formatDailyGrowthReport('20.12.2026', {status:'failed'}, {
    status:'ok', spend:20, actionsBreakdown:[
      {actionType:'offsite_conversion.fb_pixel_purchase', count:2},
      {actionType:'omni_purchase', count:2},
    ],
  }, {status:'failed'}, {day:null, dayLabel:'2026-12-19', satici:{tekrar:{toplam:3}}, commerce:'CRM kontrol'});
  assert.match(body, /satın alma 2 /);
  assert.match(body, /CRM kontrol/);
  assert.match(body, /Mükerrer başvuru yanıtı: 3/);
  assert.doesNotMatch(body, /UYARI: Harcama/);
});

it('usta applications are counted and reported apart from seller applications (30 Dec)', () => {
  for (const s of ['acildi', 'form_basladi', 'kaydedildi']) {
    assert.deepEqual(parseLandingStep({ f: 'usta', s, src: 'meta', app: 'facebook' }),
      { funnel: 'usta', step: s, source: 'meta', app: 'facebook' });
  }
  assert.equal(parseLandingStep({ f: 'usta', s: 'siparis_olustu' }), null);
  const page = readFileSync(join(__dirname, '..', '..', '..', 'web', 'go', 'usta-basvuru.html'), 'utf8');
  assert.match(page, /m\.stepCounter\(sellerMode \? 'satici' : 'usta'\)/);
  const sent = [...page.matchAll(/countStep\(([^;]+)\);/g)].flatMap((m) => [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]));
  assert.ok(sent.length >= 8);
  for (const s of sent) for (const f of ['usta', 'satici']) assert.ok(parseLandingStep({ f, s }), `${f} ${s}`);
  const { body } = formatDailyGrowthReport('31.12.2026', { status: 'failed' }, { status: 'failed' }, { status: 'failed' }, {
    day: null, dayLabel: '2026-12-30', satici: { acildi: { toplam: 2 } }, usta: { acildi: { toplam: 10 }, form_basladi: { toplam: 4 } },
  });
  assert.match(body, /USTA BAŞVURUSU \(\/go\/usta-basvuru\)[\s\S]*Usta başvuru sayfası açıldı: 10[\s\S]*Başvuruya başladı: 4 \(%40\)/);
  assert.match(body, /Satıcı sayfası açıldı: 2/);
});

describe('landing funnel step counter (/go/halletsin, cookie-free)', () => {
  it('accepts a known step sent by sendBeacon as text/plain JSON', () => {
    const hit = parseLandingStep('{"f":"halletsin","s":"acildi","src":"meta","app":"instagram"}');
    assert.deepEqual(hit, { funnel: 'halletsin', step: 'acildi', source: 'meta', app: 'instagram' });
  });

  it('accepts a Buffer body and an already-parsed object', () => {
    assert.equal(parseLandingStep(Buffer.from('{"f":"halletsin","s":"kaydedildi"}'))?.step, 'kaydedildi');
    assert.equal(parseLandingStep({ f: 'halletsin', s: 'gonder_basildi' })?.step, 'gonder_basildi');
  });

  it('drops unknown funnels, unknown steps, junk and oversize bodies', () => {
    assert.equal(parseLandingStep('{"f":"other","s":"acildi"}'), null);
    assert.equal(parseLandingStep('{"f":"halletsin","s":"__proto__"}'), null);
    assert.equal(parseLandingStep('{"f":"halletsin","s":"phone=5321234567"}'), null);
    assert.equal(parseLandingStep('not json'), null);
    assert.equal(parseLandingStep('x'.repeat(600)), null);
    assert.equal(parseLandingStep(null), null);
  });

  it('knows the shop window and the product page, each with its own steps', () => {
    assert.equal(parseLandingStep('{"f":"urunler","s":"urune_tiklandi","src":"meta","app":"facebook"}')?.funnel, 'urunler');
    assert.equal(parseLandingStep('{"f":"urun","s":"siparis_basildi"}')?.step, 'siparis_basildi');
    assert.equal(parseLandingStep('{"f":"urunler","s":"siparis_basildi"}'), null);
    assert.equal(parseLandingStep('{"f":"urun","s":"telefon_yazildi"}'), null);
  });

  it('every step the two product pages send is one the server keeps, and the other way round', () => {
    const go = (name: string) => readFileSync(join(__dirname, '..', '..', '..', 'web', 'go', name), 'utf8');
    // step('acildi') and step('ilce_secildi', { d: ... }) both count.
    const sent = (html: string) => [...new Set([...html.matchAll(/\bstep\('([a-z0-9_]+)'[,)]/g)].map((m) => m[1]))];
    const cookie = ['cerez_kabul', 'cerez_red'];
    for (const [page, funnel, steps] of [['urun.html', 'urun', URUN_STEPS], ['urunler.html', 'urunler', URUNLER_STEPS]] as const) {
      const html = go(page);
      assert.match(html, new RegExp(`stepCounter\\('${funnel}'\\)`));
      assert.match(html, /'cerez_kabul' : 'cerez_red'/);
      assert.deepEqual([...new Set([...sent(html), ...cookie])].sort(), steps.map((s) => s.step).sort(), page);
    }
  });

  it('a visitor of the video ad or of "see more" sees the products of that video first', () => {
    const html = readFileSync(join(__dirname, '..', '..', '..', 'web', 'go', 'urunler.html'), 'utf8').replace(/\r\n/g, '\n');
    const source = /const VIDEO_PRODUCTS = (\[[\s\S]*?\]);/.exec(html)?.[1] ?? '';
    const ids = [...source.matchAll(/'([A-Za-z0-9]{20})'/g)].map((m) => m[1]);
    assert.equal(ids.length, 6);
    assert.equal(new Set(ids).size, 6);

    const body = /function videoFirst\(items\) \{([\s\S]*?)\n  \}\n/.exec(html)?.[1] ?? '';
    const run = (items: Array<{ id: string }>, fromVideo = true) => {
      const title = { textContent: '' };
      const cards = new Function('items', 'fromVideo', 'VIDEO_PRODUCTS', 'FIRST_SCREEN', 'district', '$', 'vitrin', 'document', body)(
        items, fromVideo, ids, 4, '', () => title,
        { card: (item: { id: string }) => ({ id: item.id, dataset: {} }) },
        { createElement: () => ({ id: 'heading' }) },
      ) as Array<{ id: string; dataset?: { video?: string } }>;
      return { title: title.textContent, order: cards.map((c) => c.id), counted: cards.filter((c) => c.dataset?.video).length };
    };
    // Server order, one video product sold out: nothing is lost, nothing is shown twice.
    const listed = [{ id: 'x1' }, { id: ids[4] }, { id: ids[1] }, { id: 'x2' }, { id: ids[0] }];
    assert.deepEqual(run(listed), {
      title: 'Videoda gördüğünüz avizeler',
      order: [ids[0], ids[1], ids[4], 'heading', 'x1', 'x2'],
      counted: 3,
    });
    // "See more" also ends a carousel without a video: same order, neutral title, no video clicks counted.
    assert.deepEqual(run(listed, false), {
      title: 'Montajıyla birlikte avizeler',
      order: [ids[0], ids[1], ids[4], 'heading', 'x1', 'x2'],
      counted: 0,
    });
    assert.deepEqual(run([{ id: 'x1' }]), { title: 'Montajıyla birlikte ürünler', order: ['x1'], counted: 0 });

    const pattern = (name: string) => new RegExp(new RegExp(`const ${name} = /(.+?)/\\.test\\(adLink\\)`).exec(html)?.[1] ?? 'yok');
    const links = ['daha_fazla', 'video', 'video_1', 'videolu', 'urun_3', ''];
    assert.deepEqual(links.filter((l) => pattern('fromMore').test(l)), ['daha_fazla']);
    assert.deepEqual(links.filter((l) => pattern('fromVideo').test(l)), ['video', 'video_1']);
    assert.match(html, /if \(fromVideo\) step\('videodan_geldi'\);/);
  });

  it('a district step also counts which İzmir district, and nothing that is not one of the 30 (19 Dec)', () => {
    assert.deepEqual(
      parseLandingStep({ f: 'urun', s: 'ilce_secildi', src: 'meta', app: 'instagram', d: 'Konak' }),
      { funnel: 'urun', step: 'ilce_secildi', source: 'meta', app: 'instagram', district: 'Konak' },
    );
    assert.equal(parseLandingStep({ f: 'urun', s: 'ilce_hizmet_yok', d: 'Torbalı' })?.district, 'Torbalı');
    assert.equal(parseLandingStep({ f: 'urunler', s: 'ilce_secildi', d: 'Çeşme' })?.district, 'Çeşme');
    // Free text, a phone number or another city: the step still counts, without a district.
    for (const d of ['05321234567', 'Ankara', '<script>', 'konak', '', 42, { a: 1 }]) {
      const hit = parseLandingStep({ f: 'urun', s: 'ilce_secildi', d });
      assert.equal(hit?.step, 'ilce_secildi');
      assert.equal('district' in (hit ?? {}), false, String(d));
    }
    // Only the district steps keep one.
    assert.equal('district' in (parseLandingStep({ f: 'urun', s: 'acildi', d: 'Konak' }) ?? {}), false);
    assert.equal('district' in (parseLandingStep({ f: 'halletsin', s: 'acildi', d: 'Konak' }) ?? {}), false);

    const patch = counterPatch(
      { funnel: 'urun', step: 'ilce_secildi', source: 'meta', app: 'instagram', district: 'Konak' }, (n) => n,
    );
    assert.deepEqual(patch, {
      urun: { ilce_secildi: { toplam: 1, kaynak_meta: 1, uygulama_instagram: 1, ilce: { Konak: 1 } } },
    });
  });

  it('counts the district list being opened, half and 90% of the page, and a waitlist entry (19 Dec)', () => {
    for (const funnel of ['urun', 'urunler']) {
      for (const s of ['ilce_listesi_acildi', 'kaydirma_50', 'kaydirma_90']) {
        assert.equal(parseLandingStep({ f: funnel, s })?.step, s, funnel);
      }
    }
    assert.equal(parseLandingStep({ f: 'urun', s: 'bekleme_kaydedildi' })?.step, 'bekleme_kaydedildi');
    assert.equal(parseLandingStep({ f: 'urunler', s: 'bekleme_kaydedildi' }), null);
    // Kept from before.
    assert.equal(parseLandingStep({ f: 'urun', s: 'ilce_hizmet_yok' })?.step, 'ilce_hizmet_yok');
    for (const s of ['acildi', 'kaydirdi', 'kaldi_10sn', 'ilce_secildi', 'siparis_basildi', 'odeme_sayfasi']) {
      assert.ok(URUN_STEPS.some((x) => x.step === s), s);
    }
    // The pages have no WhatsApp link any more, so there is nothing to count.
    assert.equal(parseLandingStep({ f: 'urun', s: 'whatsapp' }), null);
    const go = (name: string) => readFileSync(join(__dirname, '..', '..', '..', 'web', 'go', name), 'utf8');
    for (const name of ['urun.html', 'urunler.html', 'urun-vitrin.js', 'adim-sayaci.js']) {
      assert.doesNotMatch(go(name), /wa\.me|whatsapp/i, name);
    }
    const counter = go('adim-sayaci.js');
    assert.match(counter, /export function watchDepth\(onHalf, onMost\)/);
    assert.match(counter, /extra && extra\.d \? \{ d: extra\.d \} : \{\}/);
    for (const name of ['urun.html', 'urunler.html']) {
      assert.match(go(name), /m\.watchDepth\(\(\) => step\('kaydirma_50'\), \(\) => step\('kaydirma_90'\)\);/, name);
      assert.match(go(name), /step\('ilce_secildi', \{ d: /, name);
    }
    assert.match(go('urun.html'), /step\('ilce_hizmet_yok', \{ d: \$\('district'\)\.value \}\)/);
  });

  it('both pages load the same copy of the counter script', () => {
    const versions = ['urun.html', 'urunler.html'].flatMap((name) => [
      ...readFileSync(join(__dirname, '..', '..', '..', 'web', 'go', name), 'utf8').matchAll(/adim-sayaci\.js\?v=([0-9a-z]+)/g),
    ].map((m) => m[1]));
    assert.equal(versions.length, 4);
    assert.equal(new Set(versions).size, 1);
  });

  it('link previews and crawlers are not visitors; a Cubot phone is', () => {
    assert.equal(isCrawler('facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'), true);
    assert.equal(isCrawler('Mozilla/5.0 (compatible; Googlebot/2.1)'), true);
    assert.equal(isCrawler('Mozilla/5.0 HeadlessChrome/130'), true);
    assert.equal(isCrawler('Mozilla/5.0 (Linux; Android 13; SM-A546B; wv) [FB_IAB/FB4A;FBAV/490.0.0.0;]'), false);
    assert.equal(isCrawler('Mozilla/5.0 (Linux; Android 12; CUBOT NOTE 21)'), false);
    assert.equal(isCrawler(undefined), false);
  });

  it('coerces an unknown source/app to the safe default instead of storing free text', () => {
    const hit = parseLandingStep({ f: 'halletsin', s: 'acildi', src: '05321234567', app: '<script>' });
    assert.equal(hit?.source, 'yok');
    assert.equal(hit?.app, 'tarayici');
  });

  it('one hit increments exactly three counters: total, source, app', () => {
    const patch = counterPatch({ funnel: 'halletsin', step: 'acildi', source: 'meta', app: 'instagram' }, (n) => n);
    assert.deepEqual(patch, { halletsin: { acildi: { toplam: 1, kaynak_meta: 1, uygulama_instagram: 1 } } });
  });

  it('uses the Istanbul calendar day (21:30 UTC is already the next day)', () => {
    assert.equal(istanbulDay(Date.parse('2026-12-14T21:30:00Z')), '2026-12-15');
    assert.equal(istanbulDay(Date.parse('2026-12-14T20:30:00Z')), '2026-12-14');
  });

  it('caps one IP at 60 hits an hour, then lets it in again next hour', () => {
    const t0 = Date.parse('2026-12-14T10:00:00Z');
    for (let i = 0; i < 60; i++) assert.equal(allowIp('ip-a', t0 + i), true);
    assert.equal(allowIp('ip-a', t0 + 100), false);
    assert.equal(allowIp('ip-b', t0 + 100), true);
    assert.equal(allowIp('ip-a', t0 + 3600e3 + 1), true);
  });
});

describe('daily report — customer ad page step table', () => {
  it('prints each step with share of page opens, Meta and in-app counts', () => {
    const lines = formatLandingFunnel(
      {
        acildi: { toplam: 100, kaynak_meta: 90, uygulama_instagram: 70, uygulama_facebook: 10 },
        telefon_yazildi: { toplam: 8, kaynak_meta: 7, uygulama_instagram: 5 },
        kaydedildi: { toplam: 3, kaynak_meta: 3 },
      },
      '2026-12-15',
    ).join('\n');
    assert.match(lines, /Sayfa açıldı: 100 — Meta reklamından: 90 · Instagram\/Facebook içinden: 80/);
    assert.match(lines, /Telefonu tam yazdı: 8 \(%8\)/);
    assert.match(lines, /Talep kaydedildi: 3 \(%3\)/);
    assert.match(lines, /"Gönder"e bastı: 0 \(%0\)/);
  });

  it('says "no data" when the read failed and "never opened" when the day is empty', () => {
    assert.match(formatLandingFunnel(null, '2026-12-15').join('\n'), /Veri okunamadı/);
    assert.match(formatLandingFunnel({}, '2026-12-15').join('\n'), /hiç açılmadı/);
  });

  it('is part of the daily report body only when the caller passes it', () => {
    const ga4 = { status: 'ok' as const, sessions: 1, totalUsers: 1, customerFunnel: [], providerFunnel: [] };
    const meta = { status: 'ok' as const, spend: 0, impressions: 0, clicks: 0, reach: 0, results: 0 };
    const audit = { status: 'ok' as const, activeCampaignCount: 0, nonDirectResponseCampaigns: [] };
    assert.doesNotMatch(formatDailyGrowthReport('15.12.2026', ga4, meta, audit).body, /MÜŞTERİ REKLAM SAYFASI/);
    const withLanding = formatDailyGrowthReport('15.12.2026', ga4, meta, audit, {
      day: { acildi: { toplam: 5 } },
      dayLabel: '2026-12-14',
    }).body;
    assert.match(withLanding, /MÜŞTERİ REKLAM SAYFASI \(\/go\/halletsin\) — çerezsiz adım sayacı, 2026-12-14/);
    assert.match(withLanding, /Sayfa açıldı: 5/);
    assert.doesNotMatch(withLanding, /ÜRÜN SAYFASI/);
    const withProducts = formatDailyGrowthReport('17.12.2026', ga4, meta, audit, {
      day: {},
      urunler: { acildi: { toplam: 40 }, urune_tiklandi: { toplam: 4 } },
      urun: { acildi: { toplam: 50, kaynak_meta: 48 }, siparis_basildi: { toplam: 5 } },
      dayLabel: '2026-12-16',
    }).body;
    assert.match(withProducts, /ÜRÜN LİSTESİ \(\/go\/urunler\)[\s\S]*Bir ürüne tıkladı: 4 \(%10\)/);
    assert.match(withProducts, /ÜRÜN SAYFASI \(\/go\/urun\)[\s\S]*"Sipariş ver"e bastı: 5 \(%10\)/);
  });

  it('lists the chosen districts under a district step, most chosen first (19 Dec)', () => {
    const day = {
      acildi: { toplam: 10 },
      ilce_secildi: { toplam: 4, ilce: { Bornova: 1, Konak: 3 } },
      ilce_hizmet_yok: { toplam: 2, ilce: { 'Torbalı': 2 } },
    } as unknown as Parameters<typeof formatLandingFunnel>[0];
    const lines = formatLandingFunnel(day, '2026-12-20', { title: 'ÜRÜN SAYFASI (/go/urun)', steps: URUN_STEPS });
    const at = lines.findIndex((l) => /İlçe seçti: 4/.test(l));
    assert.equal(lines[at + 1], '      İlçeler: Konak 3 · Bornova 1');
    assert.ok(lines.includes('      İlçeler: Torbalı 2'));
    assert.match(lines.join('\n'), /İlçe listesini açtı: 0[\s\S]*Sayfanın yarısına indi \(%50\): 0|Sayfanın yarısına indi \(%50\): 0[\s\S]*İlçe listesini açtı: 0/);
    assert.equal(lines.filter((l) => /İlçeler:/.test(l)).length, 2);
  });
});
