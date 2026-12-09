import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  AUTO_CONFIRM_DAY_MS,
  canCustomerCancelProductOrder,
  canMarkInstalled,
  canSellerRespond,
  computeProductOrderQuote,
  customerDisplayPrice,
  isSellerResponseExpired,
  isUnpaidOrderExpired,
  isCancelInProgress,
  isOwnStorageObjectUrl,
  isProviderUserDoc,
  izmirDistricts,
  normalizeInstallZoneFees,
  normalizeProductListingInput,
  parseOnBehalfOfProviderId,
  listingCondition,
  MIN_USED_WARRANTY_MONTHS,
  PRODUCT_SERVICES,
  PRODUCT_TYPES,
  productGateJobs,
  productInstallEvidenceOk,
  productOrderService,
  productOrderServiceName,
  productSellerAllowed,
  listingProductType,
  MAX_LINE_QUANTITY,
  resolveAutoConfirmAction,
  SELLER_RESPONSE_WINDOW_MS,
} from './product_order_core';
import { evaluateEvidenceComplete } from './phase10_closure';
import { __regulatedWorkGateTestHelpers } from './regulated_work_gate';
import { assertJobClosureForRelease } from '../payments/payment_verification';

const src = (rel: string) => readFileSync(join(__dirname, '..', '..', 'src', rel), 'utf8');

const line = (overrides: Record<string, unknown> = {}) => ({
  listingId: 'l1',
  title: 'Kristal avize',
  imageUrl: '',
  quantity: 1,
  productPrice: 1000,
  extraInstallFee: 0,
  ...overrides,
});

describe('ürün siparişi fiyatı (sunucu)', () => {
  it('belge örneği: 1.000 TL avize + 1.000 TL montaj → müşteri 2.360, usta 2.000', () => {
    const q = computeProductOrderQuote({ lines: [line()], zoneFee: 1000 });
    assert.equal(q.providerAmount, 2000);
    assert.equal(q.pricing.customerTotal, 2360);
  });

  it('montaj her adet için; kademe toplam adede göre (2 aynı avize = %12)', () => {
    const q = computeProductOrderQuote({ lines: [line({ quantity: 2 })], zoneFee: 500 });
    assert.equal(q.itemCount, 2);
    assert.equal(q.providerAmount, 3000);
    assert.equal(q.pricing.platformCommissionRate, 0.12);
  });

  it('farklı ürünlerin adetleri toplanır (3+ = %10), ek montaj ücreti dahil', () => {
    const q = computeProductOrderQuote({
      lines: [line(), line({ listingId: 'l2', quantity: 2, extraInstallFee: 200 })],
      zoneFee: 300,
    });
    assert.equal(q.itemCount, 3);
    assert.equal(q.providerAmount, 1300 + 2 * 1500);
    assert.equal(q.pricing.platformCommissionRate, 0.1);
  });

  it('ilçeye montaj yoksa sipariş verilemez; adet sınırı uygulanır', () => {
    assert.throws(() => computeProductOrderQuote({ lines: [line()], zoneFee: 0 }));
    assert.throws(() => computeProductOrderQuote({ lines: [line({ quantity: 21 })], zoneFee: 100 }));
    assert.throws(() => computeProductOrderQuote({ lines: [], zoneFee: 100 }));
  });

  it('herkese açık fiyat tek adet oranıyla komisyon + KDV dahil', () => {
    assert.equal(customerDisplayPrice(2000), 2360);
    assert.equal(customerDisplayPrice(0), 0);
  });
});

describe('ürün ve montaj bölgesi doğrulaması', () => {
  const url = (uid: string, n: number) =>
    `https://firebasestorage.googleapis.com/v0/b/x/o/productListings%2F${uid}%2Fa%2F${n}.jpg?alt=media`;
  const valid = {
    title: 'Modern sarkıt avize',
    description: 'Siyah metal gövde, 5 başlıklı, salon için uygun avize.',
    subType: 'sarkit',
    images: [url('u1', 1), url('u1', 2), url('u1', 3)],
    productPrice: 1000,
  };

  it('geçerli ürün kabul edilir', () => {
    const out = normalizeProductListingInput(valid, 'u1');
    assert.equal(out.extraInstallFee, 0);
    assert.equal(out.inStock, true);
  });

  it('en az 3 görsel ve yalnız ustanın kendi yolu', () => {
    assert.throws(() => normalizeProductListingInput({ ...valid, images: valid.images.slice(0, 2) }, 'u1'));
    assert.throws(() => normalizeProductListingInput(valid, 'baska_usta'));
    assert.throws(() =>
      normalizeProductListingInput({ ...valid, images: [...valid.images.slice(0, 2), 'https://evil.example/x.jpg'] }, 'u1'),
    );
  });

  it('fiyat ve tip doğrulanır', () => {
    assert.throws(() => normalizeProductListingInput({ ...valid, productPrice: 0 }, 'u1'));
    assert.throws(() => normalizeProductListingInput({ ...valid, subType: 'yogusmali' }, 'u1'));
  });

  it('kategori yoksa avize sayılır (eski istemci / eski ilan geriye uyumlu)', () => {
    assert.equal(normalizeProductListingInput(valid, 'u1').productType, 'avize');
    assert.equal(listingProductType({}), 'avize');
    assert.equal(listingProductType({ productType: 'priz_anahtar' }), 'priz_anahtar');
  });

  it('tüm kategoriler kendi alt türleriyle kabul edilir', () => {
    const out = normalizeProductListingInput({ ...valid, productType: 'priz_anahtar', subType: 'dimmer' }, 'u1');
    assert.equal(out.productType, 'priz_anahtar');
    assert.equal(out.subType, 'dimmer');
    for (const [type, cfg] of Object.entries(PRODUCT_TYPES)) {
      assert.ok(cfg.subTypes.length > 0, type);
      normalizeProductListingInput({ ...valid, productType: type, subType: cfg.subTypes[0] }, 'u1');
    }
  });

  it('alt tür kategoriyle eşleşmeli; bilinmeyen kategori reddedilir', () => {
    assert.throws(() => normalizeProductListingInput({ ...valid, productType: 'priz_anahtar', subType: 'sarkit' }, 'u1'));
    assert.throws(() => normalizeProductListingInput({ ...valid, productType: 'televizyon', subType: 'diger' }, 'u1'));
  });

  it('belgeli türler: sigorta (elektrik), klima (F-gaz), kombi (doğalgaz); diğerleri kapıya gitmez', () => {
    const { matchIndicator } = __regulatedWorkGateTestHelpers;
    const elektrikIndicators = ['panel_yenileme', 'tesisat_yenileme', 'komple_tesisat', 'topraklama'];
    const regulated = Object.entries(PRODUCT_TYPES).filter(([, c]) => c.regulatedIndicator).map(([t]) => t);
    assert.deepEqual(regulated.sort(), ['klima', 'kombi', 'sigorta']);
    const [sigorta] = productGateJobs(['sigorta'], 'Takılı Kaçak akım rölesi');
    assert.equal(sigorta.serviceId, 'elektrik');
    assert.equal(matchIndicator(sigorta, elektrikIndicators), 'panel_yenileme');
    // Belgesiz türler kapı kaydı üretmez (basit montaj).
    for (const t of Object.keys(PRODUCT_TYPES).filter((x) => !regulated.includes(x))) {
      assert.deepEqual(productGateJobs([t], 'Takılı ürün'), [], t);
    }
    // Karışık sepet: her belgeli tür kendi hizmetiyle ayrı kayıt.
    const jobs = productGateJobs(['avize', 'klima', 'kombi', 'klima'], '4 ürün');
    assert.deepEqual(jobs.map((j) => j.serviceId), ['klima', 'klima']);
    assert.match(String(jobs[0].description), /klima_fgaz_montaj/);
    assert.match(String(jobs[1].description), /\(kombi\)/);
  });

  it('her tür ürün satılabilen bir hizmete bağlı; sipariş hizmeti sepetten gelir', () => {
    for (const [type, cfg] of Object.entries(PRODUCT_TYPES)) {
      assert.ok(cfg.serviceId in PRODUCT_SERVICES, type);
    }
    assert.deepEqual(productOrderService(['avize', 'priz_anahtar']), { serviceId: 'elektrik', category: 'Elektrik' });
    assert.deepEqual(productOrderService(['buzdolabi']), { serviceId: 'beyaz_esya', category: 'Beyaz Eşya' });
    assert.deepEqual(productOrderService(['avize', 'tv_aski', 'kilit']), { serviceId: 'montaj', category: 'Montaj' });
  });

  it('2. el: yalnız izinli türde, kusur beyanı + en az 3 ay garanti zorunlu', () => {
    const fridge = { ...valid, productType: 'buzdolabi', subType: 'no_frost' };
    const used = { usageMonths: 24, defects: 'Kapakta küçük çizik var', warrantyMonths: 3 };
    const out = normalizeProductListingInput({ ...fridge, condition: 'used', usedDetails: used }, 'u1');
    assert.equal(out.condition, 'used');
    assert.deepEqual(out.usedDetails, used);
    assert.equal(MIN_USED_WARRANTY_MONTHS, 3);
    const bad = (u: Record<string, unknown>) =>
      assert.throws(() => normalizeProductListingInput({ ...fridge, condition: 'used', usedDetails: { ...used, ...u } }, 'u1'));
    bad({ warrantyMonths: 2 });
    bad({ warrantyMonths: 3.5 });
    bad({ defects: '' });
    bad({ usageMonths: -1 });
    // Hijyen/güvenlik/gaz türlerinde 2. el reddedilir.
    for (const [type, subType] of [['su_aritma', 'tezgah_alti'], ['batarya', 'dus_seti'], ['kilit', 'barel'], ['kombi', 'yogusmali'], ['sigorta', 'kacak_akim']]) {
      assert.throws(() => normalizeProductListingInput({ ...valid, productType: type, subType, condition: 'used', usedDetails: used }, 'u1'), type);
    }
    assert.throws(() => normalizeProductListingInput({ ...fridge, condition: 'yenilenmis' }, 'u1'));
  });

  it('açık pazaryeri: onaylı her usta satıcıdır, ekip engeli geçerli kalır', () => {
    const approved = { userType: 'provider', providerStatus: 'approved', isProviderApproved: true };
    assert.deepEqual(productSellerAllowed(approved, null), { ok: true });
    assert.deepEqual(productSellerAllowed(approved, 'pending'), { ok: true });
    for (const blocked of ['rejected', 'suspended', 'revoked']) {
      assert.deepEqual(productSellerAllowed(approved, blocked), { ok: false, reason: 'blocked' }, blocked);
    }
    assert.deepEqual(productSellerAllowed({ userType: 'provider', providerStatus: 'pending_review' }, null), {
      ok: false,
      reason: 'not_approved',
    });
    assert.deepEqual(productSellerAllowed({ userType: 'provider', providerStatus: 'suspended', isProviderApproved: true }, null), {
      ok: false,
      reason: 'not_approved',
    });
    assert.deepEqual(productSellerAllowed({ userType: 'customer', providerStatus: 'approved' }, 'approved'), {
      ok: false,
      reason: 'not_provider',
    });
    // Eski istemcideki başvuru düğmesi: onaylı usta anında onaylanır, engel başvuruyla kalkmaz.
    const gate = src('marketplace/regulated_work_gate.ts');
    assert.match(gate, /status: verdict\.ok \? 'approved' : 'pending'/);
    assert.match(gate, /verdict\.reason === 'blocked'\) \{\s*throw new HttpsError/);
    // Eski onaylı satıcı kaydı geriye uyum için yeterli.
    assert.deepEqual(productSellerAllowed({ userType: 'provider', providerStatus: 'pending_review' }, 'approved'), { ok: true });
  });

  it('sıfır ilan 2. el alanı taşımaz; eski ilan sıfır sayılır', () => {
    const out = normalizeProductListingInput({ ...valid, usedDetails: { warrantyMonths: 1 } }, 'u1');
    assert.equal(out.condition, 'new');
    assert.equal(out.usedDetails, null);
    assert.equal(listingCondition({}), 'new');
    assert.equal(listingCondition({ condition: 'used' }), 'used');
  });

  it('sipariş hizmet adı türden gelir', () => {
    assert.equal(productOrderServiceName(['avize']), 'Avize montajı');
    assert.equal(productOrderServiceName(['avize', 'avize']), 'Avize montajı');
    assert.equal(productOrderServiceName(['avize', 'priz_anahtar']), 'Ürün montajı');
  });

  it('satır başı adet sınırı 20', () => {
    assert.equal(MAX_LINE_QUANTITY, 20);
    const ok = computeProductOrderQuote({ lines: [line({ quantity: 20 })], zoneFee: 100 });
    assert.equal(ok.itemCount, 20);
    assert.throws(() => computeProductOrderQuote({ lines: [line({ quantity: 21 })], zoneFee: 100 }));
  });

  it('ilçe listesi İzmir; boş ücret = gitmiyor', () => {
    assert.equal(izmirDistricts().length, 30);
    assert.deepEqual(normalizeInstallZoneFees({ Bornova: 500, Buca: '', Konak: 0 }), { Bornova: 500 });
    assert.throws(() => normalizeInstallZoneFees({ Kadıköy: 500 }));
  });
});

describe('sipariş yaşam döngüsü', () => {
  it('müşteri montajdan önce iptal edebilir, sonra edemez', () => {
    for (const s of ['awaiting_payment', 'awaiting_seller', 'accepted']) assert.equal(canCustomerCancelProductOrder(s), true);
    for (const s of ['installed', 'completed', 'cancelled']) assert.equal(canCustomerCancelProductOrder(s), false);
  });

  it('satıcı yalnız ödenmiş siparişe yanıt verir; montaj yalnız onaydan sonra', () => {
    assert.equal(canSellerRespond('awaiting_seller'), true);
    assert.equal(canSellerRespond('awaiting_payment'), false);
    assert.equal(canMarkInstalled('accepted'), true);
    assert.equal(canMarkInstalled('awaiting_seller'), false);
  });

  it('24 saat satıcı onay süresi ve ödenmemiş sipariş süresi', () => {
    const paid = 1_000_000;
    const deadline = paid + SELLER_RESPONSE_WINDOW_MS;
    assert.equal(isSellerResponseExpired(deadline, deadline - 1), false);
    assert.equal(isSellerResponseExpired(deadline, deadline), true);
    assert.equal(isSellerResponseExpired(0, deadline), false);
    assert.equal(isUnpaidOrderExpired(paid, paid + SELLER_RESPONSE_WINDOW_MS), true);
  });

  it('3 gün kuralı: 1. ve 2. gün hatırlatma, 3. gün tamamlama, açık sorunda dokunma', () => {
    const t0 = 5_000_000;
    const at = (days: number, sent: number, open = false) =>
      resolveAutoConfirmAction({ installedAtMs: t0, nowMs: t0 + days * AUTO_CONFIRM_DAY_MS, remindersSent: sent, hasOpenIssue: open });
    assert.equal(at(0.5, 0), 'none');
    assert.equal(at(1, 0), 'remind_1');
    assert.equal(at(1.5, 1), 'none');
    assert.equal(at(2, 1), 'remind_2');
    assert.equal(at(2, 2), 'none');
    assert.equal(at(3, 2), 'complete');
    assert.equal(at(10, 0, true), 'none');
  });
});

describe('kanıt ve hakediş kapısı', () => {
  const productJob = (workflow: Record<string, unknown>) => ({ jobKind: 'product_install', category: 'Elektrik', workflow });

  it('ürün siparişinde tek "takılı ürün" fotoğrafı yeter, Elektrik 4 etiketi aranmaz', () => {
    const withPhoto = productJob({ afterMedia: [{ label: 'installed_product', url: 'https://x/y.jpg' }] });
    assert.equal(productInstallEvidenceOk(withPhoto), true);
    assert.equal(evaluateEvidenceComplete(withPhoto).ok, true);
    assert.equal(evaluateEvidenceComplete(productJob({})).ok, false);
  });

  it('normal Elektrik işi tek fotoğrafla geçmez (davranış değişmedi)', () => {
    const normal = { category: 'Elektrik', workflow: { afterMedia: [{ label: 'installed_product', url: 'x' }] } };
    assert.equal(evaluateEvidenceComplete(normal).ok, false);
  });

  it('autoConfirmedAt yalnız ürün siparişinde OTP yerine geçer', () => {
    const closed = { status: 'completed', completedAt: 1, autoConfirmedAt: 1 };
    assert.doesNotThrow(() => assertJobClosureForRelease({ ...closed, jobKind: 'product_install' }, true, false));
    assert.throws(() => assertJobClosureForRelease(closed, true, false));
    assert.throws(() => assertJobClosureForRelease({ ...closed, jobKind: 'product_install', paymentStage: 'dispute' }, true, false));
  });
});

describe('mevcut akışlarla bağlantı (kaynak kontrolü)', () => {
  it('müşterinin doğrudan iade çağrısı ürün siparişinde reddedilir', () => {
    assert.match(src('payments/iyzico_reversal.ts'), /jobKind \?\? ''\) === 'product_install'\) \{\s*throw new HttpsError/);
  });

  it('checkout ürün siparişinde teklif kaydı yerine productOrderPrivate okur', () => {
    const s = src('payments/iyzico_checkout.ts');
    assert.match(s, /collection\('productOrderPrivate'\)\.doc\(jobId\)/);
    assert.match(s, /itemCount: productItemCount/);
  });

  it('iptal edilmiş siparişe geç gelen ödeme iade edilir', () => {
    assert.match(src('payments/iyzico_callback.ts'), /outcome === 'cancelled'\) \{\s*await systemRefundIyzicoPayment/);
  });

  it('confirmJobOtp ürün siparişinde usta kilidi aramaz ve koymaz', () => {
    const s = src('payments/confirm_job_otp.ts');
    assert.match(s, /actorIsProvider && !actorIsCustomer && !productOrder/);
    assert.match(s, /providerId && !productOrder/);
  });

  it('elektrikçilere "yeni iş" bildirimi gitmez; normal iptal ürün siparişini reddeder', () => {
    assert.match(src('index.ts'), /job\.jobKind === 'product_install'\) return;/);
    assert.match(src('marketplace/customer_job_cancellation.ts'), /'product_install'\) \{\s*throw new HttpsError/);
  });
});

describe('kırmızı takım düzeltmeleri', () => {
  it('product_seller test işareti istemci bayrağından değil sunucu kullanıcısından gelir', () => {
    const gate = src('marketplace/regulated_work_gate.ts');
    const block = gate.slice(
      gate.indexOf("categoryId === 'product_seller'"),
      gate.indexOf('resolveServiceConfig({ serviceId: categoryId'),
    );
    assert.ok(block.length > 0);
    assert.doesNotMatch(block, /request\.data\?\.isTestData/);
    assert.doesNotMatch(block, /request\.data\?\.testRunId/);
    assert.match(block, /user\.isTestAccount === true/);
    // Müşteri hesabı satıcı başvurusu açamaz (canlı kırmızı takım bulgusu).
    assert.match(block, /if \(!isProviderUserDoc\(user\)\)/);
    // Satıcı kontrolü (açık pazaryeri) usta olmayanı reddeder; ilan ve sipariş aynı kuralı kullanır.
    assert.match(src('marketplace/product_order_core.ts'), /if \(!isProviderUserDoc\(user\)\) return \{ ok: false, reason: 'not_provider' \}/);
    assert.match(src('marketplace/product_catalog.ts'), /productSellerAllowed\(user,/);
    assert.match(src('marketplace/product_orders.ts'), /productSellerAllowed\(/);
  });

  it('isProviderUserDoc yalnız usta işaretli kullanıcıyı kabul eder', () => {
    assert.equal(isProviderUserDoc({ roles: ['provider'] }), true);
    assert.equal(isProviderUserDoc({ userType: 'provider' }), true);
    assert.equal(isProviderUserDoc({ isProvider: true }), true);
    assert.equal(isProviderUserDoc({ roles: ['customer'] }), false);
    assert.equal(isProviderUserDoc({ roles: 'provider' }), false);
    assert.equal(isProviderUserDoc({}), false);
  });

  const base = 'https://firebasestorage.googleapis.com/v0/b/cleanza-d4662.appspot.com/o/';

  it('Storage URL yalnız yol kısmından doğrulanır', () => {
    const own = `${base}productOrders%2Fjob1%2Fseller1%2F1.jpg?alt=media&token=x`;
    assert.equal(isOwnStorageObjectUrl(own, 'productOrders/job1/seller1/'), true);
    // Sorgu dizesine gömülü sahte yol reddedilir.
    assert.equal(
      isOwnStorageObjectUrl(`${base}other%2Fx.jpg?alt=media&p=productOrders%2Fjob1%2Fseller1%2F`, 'productOrders/job1/seller1/'),
      false,
    );
    // Başka kullanıcının klasörü, yol gezintisi, başka alan adı, http reddedilir.
    assert.equal(isOwnStorageObjectUrl(`${base}productOrders%2Fjob1%2Fseller2%2F1.jpg`, 'productOrders/job1/seller1/'), false);
    assert.equal(
      isOwnStorageObjectUrl(`${base}productOrders%2Fjob1%2Fseller1%2F..%2F..%2Fx.jpg`, 'productOrders/job1/seller1/'),
      false,
    );
    assert.equal(isOwnStorageObjectUrl('https://evil.example/v0/b/x/o/productOrders%2Fjob1%2Fseller1%2F1.jpg', 'productOrders/job1/seller1/'), false);
    assert.equal(isOwnStorageObjectUrl(`${base.replace('https', 'http')}productOrders%2Fjob1%2Fseller1%2F1.jpg`, 'productOrders/job1/seller1/'), false);
    assert.equal(isOwnStorageObjectUrl(`${base}productOrders%2Fjob1%2Fseller1%2F`, 'productOrders/job1/seller1/'), false);
    assert.equal(isOwnStorageObjectUrl('not a url', 'productOrders/'), false);
  });

  it('iptal kilidi 10 dakika geçerli', () => {
    const now = 1_000_000_000;
    assert.equal(isCancelInProgress({}, now), false);
    assert.equal(isCancelInProgress({ productOrder: { cancelLockAtMs: now - 60_000 } }, now), true);
    assert.equal(isCancelInProgress({ productOrder: { cancelLockAtMs: now - 11 * 60_000 } }, now), false);
  });

  it('iptal kilitli, ödeme kilitte iade yoluna düşer, onay/montaj işlem içinde', () => {
    const orders = src('marketplace/product_orders.ts');
    assert.match(orders, /cancelLockAtMs: Date\.now\(\)/);
    assert.match(orders, /if \(isCancelInProgress\(job, Date\.now\(\)\)\) return 'cancelled' as const;/);
    assert.match(orders, /iyz_\$\{params\.jobId\}_\$\{productOrderOfferId\(params\.jobId\)\}/);
    assert.match(orders, /isCancelInProgress\(fresh, Date\.now\(\)\) \|\|\s*isSellerResponseExpired/);
    assert.doesNotMatch(orders, /photoUrl\.includes\(/);
  });

  it('test ödemesi girişi iş kaydına bakmadan önce ister (iş kimliği sızmaz)', () => {
    const body = src('payments/mark_mock_payment_received.ts').split('export const markMockPaymentReceived')[1];
    const authAt = body.indexOf("throw new HttpsError('unauthenticated'");
    const lookupAt = body.indexOf(".collection('jobs')");
    assert.ok(authAt > 0 && lookupAt > 0 && authAt < lookupAt);
  });

  it('gerçek ürün siparişi test ödemesiyle ödenmiş sayılamaz', () => {
    assert.match(
      src('payments/mark_mock_payment_received.ts'),
      /isProductInstallJob\(job\)\) \{[\s\S]{0,300}job\.isTestData !== true\) \{\s*throw new HttpsError\('permission-denied'/,
    );
  });
});

describe('uçtan uca test bulguları (7 Ara)', () => {
  const rules = readFileSync(join(__dirname, '..', '..', '..', 'firestore.rules'), 'utf8');

  it('komisyon kırılımı yalnız staff; müşteri yalnız toplam özetini okur', () => {
    const block = rules.slice(rules.indexOf('match /productOrderPrivate/{jobId}'), rules.indexOf('match /reviews/{reviewId}'));
    assert.match(block, /match \/productOrderPrivate\/\{jobId\} \{[\s\S]*?allow read: if isActiveStaff\(\);/);
    assert.match(block, /match \/customer\/\{docId\}[\s\S]*?resource\.data\.customerId == request\.auth\.uid/);
    const orders = src('marketplace/product_orders.ts');
    assert.match(orders, /collection\('productOrderPrivate'\)\.doc\(jobId\)\.collection\('customer'\)\.doc\('summary'\)/);
    const summary = orders.slice(orders.indexOf(".collection('customer').doc('summary')"), orders.indexOf('await batch.commit();', orders.indexOf(".collection('customer').doc('summary')")));
    assert.doesNotMatch(summary, /pricingFieldsForFirestore|providerAmount|platformFee|cleanzaNet/);
  });

  it('usta/operatör adres erişimi iş kapanınca (tamamlanma, iptal) biter', () => {
    const fn = rules.slice(rules.indexOf('function canReadJobPrivateCustomer'), rules.indexOf('function isValidCustomerPhonePublishUpdate'));
    assert.match(fn, /isJobCustomer\(job\)\s*\|\| isActiveStaff\(\)\s*\|\| \(isJobAddressWindowOpen\(job\) && \(/);
    const win = rules.slice(rules.indexOf('function isJobAddressWindowOpen'), rules.indexOf('function canReadJobPrivateCustomer'));
    assert.match(win, /operationalAddressRevoked', false\) != true/);
    for (const s of ['completed', 'cancelled', 'customer_cancelled', 'provider_cancelled', 'refunded']) {
      assert.ok(win.includes(`'${s}'`), s);
    }
  });
});

describe('CRM usta adına ürün ekle (8 Ara)', () => {
  it('onBehalfOfProviderId: boş = usta kendisi, geçersiz kimlik reddedilir', () => {
    assert.equal(parseOnBehalfOfProviderId(undefined), null);
    assert.equal(parseOnBehalfOfProviderId('  '), null);
    assert.equal(parseOnBehalfOfProviderId(' Ab12_cd-3 '), 'Ab12_cd-3');
    assert.throws(() => parseOnBehalfOfProviderId('a/b'));
    assert.throws(() => parseOnBehalfOfProviderId('x'.repeat(129)));
  });

  it('usta adına yazım yalnız providers.approve yetkili ekip; ilan ve ilçe aynı yoldan, denetim + bildirim', () => {
    const catalog = src('marketplace/product_catalog.ts');
    const actor = catalog.slice(catalog.indexOf('async function resolveSellerActor'), catalog.indexOf('async function recordStaffSellerAction'));
    assert.match(actor, /if \(!onBehalf\) return \{ sellerUid: uid, staffUid: null \};/);
    assert.match(actor, /loadStaffContext\(request\);\s*assertStaffPermission\(ctx, 'providers\.approve'\);/);
    for (const fn of ['upsertProductListing', 'setProviderInstallZones']) {
      const body = catalog.slice(catalog.indexOf(`export const ${fn}`));
      assert.match(body.slice(0, 400), /const \{ sellerUid: uid, staffUid \} = await resolveSellerActor\(request\);\s*const user = await loadApprovedSeller\(uid\);/, fn);
    }
    assert.match(catalog, /eventType: 'product_listing_staff_upsert'/);
    assert.match(catalog, /eventType: 'install_zones_staff_set'/);
    // Ekip girişi de onaya düşer; yayın/stok (setProductListingAvailability) yalnız ustada kalır.
    const availability = catalog.slice(catalog.indexOf('export const setProductListingAvailability'), catalog.indexOf('export const setProviderInstallZones'));
    assert.doesNotMatch(availability, /resolveSellerActor/);
    assert.match(catalog, /status: 'pending_review'/);
  });

  it('storage: ekip yalnız ürün görseli klasörüne, görsel tipi ve 8 MB sınırıyla yükler', () => {
    const storage = readFileSync(join(__dirname, '..', '..', '..', 'storage.rules'), 'utf8');
    const block = storage.slice(storage.indexOf('match /productListings/{providerId}'), storage.indexOf('match /productOrders/{jobId}'));
    assert.match(block, /\|\| isActiveStaff\(\)\s*\)\s*&& request\.resource\.contentType in \['image\/jpeg', 'image\/png', 'image\/webp'\]\s*&& request\.resource\.size <= 8 \* 1024 \* 1024;/);
    assert.match(block, /allow delete: if request\.auth != null && request\.auth\.uid == providerId;/);
  });
});
