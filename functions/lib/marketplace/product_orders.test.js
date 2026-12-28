"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const product_order_core_1 = require("./product_order_core");
const phase10_closure_1 = require("./phase10_closure");
const regulated_work_gate_1 = require("./regulated_work_gate");
const payment_verification_1 = require("../payments/payment_verification");
const src = (rel) => (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', 'src', rel), 'utf8');
const line = (overrides = {}) => ({
    listingId: 'l1',
    title: 'Kristal avize',
    imageUrl: '',
    quantity: 1,
    productPrice: 1000,
    extraInstallFee: 0,
    ...overrides,
});
(0, node_test_1.describe)('ürün siparişi fiyatı (sunucu)', () => {
    (0, node_test_1.it)('belge örneği: 1.000 TL avize + 1.000 TL montaj → müşteri 2.360, usta 2.000', () => {
        const q = (0, product_order_core_1.computeProductOrderQuote)({ lines: [line()], zoneFee: 1000 });
        strict_1.default.equal(q.providerAmount, 2000);
        strict_1.default.equal(q.pricing.customerTotal, 2360);
    });
    (0, node_test_1.it)('montaj her adet için; kademe toplam adede göre (2 aynı avize = %12)', () => {
        const q = (0, product_order_core_1.computeProductOrderQuote)({ lines: [line({ quantity: 2 })], zoneFee: 500 });
        strict_1.default.equal(q.itemCount, 2);
        strict_1.default.equal(q.providerAmount, 3000);
        strict_1.default.equal(q.pricing.platformCommissionRate, 0.12);
    });
    (0, node_test_1.it)('farklı ürünlerin adetleri toplanır (3+ = %10), ek montaj ücreti dahil', () => {
        const q = (0, product_order_core_1.computeProductOrderQuote)({
            lines: [line(), line({ listingId: 'l2', quantity: 2, extraInstallFee: 200 })],
            zoneFee: 300,
        });
        strict_1.default.equal(q.itemCount, 3);
        strict_1.default.equal(q.providerAmount, 1300 + 2 * 1500);
        strict_1.default.equal(q.pricing.platformCommissionRate, 0.1);
    });
    (0, node_test_1.it)('ilçeye montaj yoksa sipariş verilemez; adet sınırı uygulanır', () => {
        strict_1.default.throws(() => (0, product_order_core_1.computeProductOrderQuote)({ lines: [line()], zoneFee: 0 }));
        strict_1.default.throws(() => (0, product_order_core_1.computeProductOrderQuote)({ lines: [line({ quantity: 21 })], zoneFee: 100 }));
        strict_1.default.throws(() => (0, product_order_core_1.computeProductOrderQuote)({ lines: [], zoneFee: 100 }));
    });
    (0, node_test_1.it)('herkese açık fiyat tek adet oranıyla komisyon + KDV dahil', () => {
        strict_1.default.equal((0, product_order_core_1.customerDisplayPrice)(2000), 2360);
        strict_1.default.equal((0, product_order_core_1.customerDisplayPrice)(0), 0);
    });
});
(0, node_test_1.describe)('ürün ve montaj bölgesi doğrulaması', () => {
    const url = (uid, n) => `https://firebasestorage.googleapis.com/v0/b/x/o/productListings%2F${uid}%2Fa%2F${n}.jpg?alt=media`;
    const valid = {
        title: 'Modern sarkıt avize',
        description: 'Siyah metal gövde, 5 başlıklı, salon için uygun avize.',
        subType: 'sarkit',
        images: [url('u1', 1), url('u1', 2), url('u1', 3)],
        productPrice: 1000,
    };
    (0, node_test_1.it)('geçerli ürün kabul edilir', () => {
        const out = (0, product_order_core_1.normalizeProductListingInput)(valid, 'u1');
        strict_1.default.equal(out.extraInstallFee, 0);
        strict_1.default.equal(out.inStock, true);
    });
    (0, node_test_1.it)('en az 3 görsel ve yalnız ustanın kendi yolu', () => {
        strict_1.default.throws(() => (0, product_order_core_1.normalizeProductListingInput)({ ...valid, images: valid.images.slice(0, 2) }, 'u1'));
        strict_1.default.throws(() => (0, product_order_core_1.normalizeProductListingInput)(valid, 'baska_usta'));
        strict_1.default.throws(() => (0, product_order_core_1.normalizeProductListingInput)({ ...valid, images: [...valid.images.slice(0, 2), 'https://evil.example/x.jpg'] }, 'u1'));
    });
    (0, node_test_1.it)('fiyat ve tip doğrulanır', () => {
        strict_1.default.throws(() => (0, product_order_core_1.normalizeProductListingInput)({ ...valid, productPrice: 0 }, 'u1'));
        strict_1.default.throws(() => (0, product_order_core_1.normalizeProductListingInput)({ ...valid, subType: 'yogusmali' }, 'u1'));
    });
    (0, node_test_1.it)('kategori yoksa avize sayılır (eski istemci / eski ilan geriye uyumlu)', () => {
        strict_1.default.equal((0, product_order_core_1.normalizeProductListingInput)(valid, 'u1').productType, 'avize');
        strict_1.default.equal((0, product_order_core_1.listingProductType)({}), 'avize');
        strict_1.default.equal((0, product_order_core_1.listingProductType)({ productType: 'priz_anahtar' }), 'priz_anahtar');
    });
    (0, node_test_1.it)('tüm kategoriler kendi alt türleriyle kabul edilir', () => {
        const out = (0, product_order_core_1.normalizeProductListingInput)({ ...valid, productType: 'priz_anahtar', subType: 'dimmer' }, 'u1');
        strict_1.default.equal(out.productType, 'priz_anahtar');
        strict_1.default.equal(out.subType, 'dimmer');
        for (const [type, cfg] of Object.entries(product_order_core_1.PRODUCT_TYPES)) {
            strict_1.default.ok(cfg.subTypes.length > 0, type);
            (0, product_order_core_1.normalizeProductListingInput)({ ...valid, productType: type, subType: cfg.subTypes[0] }, 'u1');
        }
    });
    (0, node_test_1.it)('alt tür kategoriyle eşleşmeli; bilinmeyen kategori reddedilir', () => {
        strict_1.default.throws(() => (0, product_order_core_1.normalizeProductListingInput)({ ...valid, productType: 'priz_anahtar', subType: 'sarkit' }, 'u1'));
        strict_1.default.throws(() => (0, product_order_core_1.normalizeProductListingInput)({ ...valid, productType: 'televizyon', subType: 'diger' }, 'u1'));
    });
    (0, node_test_1.it)('belgeli türler: sigorta (elektrik), klima (F-gaz), kombi (doğalgaz); diğerleri kapıya gitmez', () => {
        const { matchIndicator } = regulated_work_gate_1.__regulatedWorkGateTestHelpers;
        const elektrikIndicators = ['panel_yenileme', 'tesisat_yenileme', 'komple_tesisat', 'topraklama'];
        const regulated = Object.entries(product_order_core_1.PRODUCT_TYPES).filter(([, c]) => c.regulatedIndicator).map(([t]) => t);
        strict_1.default.deepEqual(regulated.sort(), ['klima', 'kombi', 'sigorta']);
        const [sigorta] = (0, product_order_core_1.productGateJobs)(['sigorta'], 'Takılı Kaçak akım rölesi');
        strict_1.default.equal(sigorta.serviceId, 'elektrik');
        strict_1.default.equal(matchIndicator(sigorta, elektrikIndicators), 'panel_yenileme');
        // Belgesiz türler kapı kaydı üretmez (basit montaj).
        for (const t of Object.keys(product_order_core_1.PRODUCT_TYPES).filter((x) => !regulated.includes(x))) {
            strict_1.default.deepEqual((0, product_order_core_1.productGateJobs)([t], 'Takılı ürün'), [], t);
        }
        // Karışık sepet: her belgeli tür kendi hizmetiyle ayrı kayıt.
        const jobs = (0, product_order_core_1.productGateJobs)(['avize', 'klima', 'kombi', 'klima'], '4 ürün');
        strict_1.default.deepEqual(jobs.map((j) => j.serviceId), ['klima', 'klima']);
        strict_1.default.match(String(jobs[0].description), /klima_fgaz_montaj/);
        strict_1.default.match(String(jobs[1].description), /\(kombi\)/);
    });
    (0, node_test_1.it)('her tür ürün satılabilen bir hizmete bağlı; sipariş hizmeti sepetten gelir', () => {
        for (const [type, cfg] of Object.entries(product_order_core_1.PRODUCT_TYPES)) {
            strict_1.default.ok(cfg.serviceId in product_order_core_1.PRODUCT_SERVICES, type);
        }
        strict_1.default.deepEqual((0, product_order_core_1.productOrderService)(['avize', 'priz_anahtar']), { serviceId: 'elektrik', category: 'Elektrik' });
        strict_1.default.deepEqual((0, product_order_core_1.productOrderService)(['buzdolabi']), { serviceId: 'beyaz_esya', category: 'Beyaz Eşya' });
        strict_1.default.deepEqual((0, product_order_core_1.productOrderService)(['avize', 'tv_aski', 'kilit']), { serviceId: 'montaj', category: 'Montaj' });
    });
    (0, node_test_1.it)('2. el: yalnız izinli türde, kusur beyanı + en az 3 ay garanti zorunlu', () => {
        const fridge = { ...valid, productType: 'buzdolabi', subType: 'no_frost' };
        const used = { usageMonths: 24, defects: 'Kapakta küçük çizik var', warrantyMonths: 3 };
        const out = (0, product_order_core_1.normalizeProductListingInput)({ ...fridge, condition: 'used', usedDetails: used }, 'u1');
        strict_1.default.equal(out.condition, 'used');
        strict_1.default.deepEqual(out.usedDetails, used);
        strict_1.default.equal(product_order_core_1.MIN_USED_WARRANTY_MONTHS, 3);
        const bad = (u) => strict_1.default.throws(() => (0, product_order_core_1.normalizeProductListingInput)({ ...fridge, condition: 'used', usedDetails: { ...used, ...u } }, 'u1'));
        bad({ warrantyMonths: 2 });
        bad({ warrantyMonths: 3.5 });
        bad({ defects: '' });
        bad({ usageMonths: -1 });
        // Hijyen/güvenlik/gaz türlerinde 2. el reddedilir.
        for (const [type, subType] of [['su_aritma', 'tezgah_alti'], ['batarya', 'dus_seti'], ['kilit', 'barel'], ['kombi', 'yogusmali'], ['sigorta', 'kacak_akim']]) {
            strict_1.default.throws(() => (0, product_order_core_1.normalizeProductListingInput)({ ...valid, productType: type, subType, condition: 'used', usedDetails: used }, 'u1'), type);
        }
        strict_1.default.throws(() => (0, product_order_core_1.normalizeProductListingInput)({ ...fridge, condition: 'yenilenmis' }, 'u1'));
    });
    (0, node_test_1.it)('açık pazaryeri: onaylı her usta satıcıdır, ekip engeli geçerli kalır', () => {
        const approved = { userType: 'provider', providerStatus: 'approved', isProviderApproved: true };
        strict_1.default.deepEqual((0, product_order_core_1.productSellerAllowed)(approved, null), { ok: true });
        strict_1.default.deepEqual((0, product_order_core_1.productSellerAllowed)(approved, 'pending'), { ok: true });
        for (const blocked of ['rejected', 'suspended', 'revoked']) {
            strict_1.default.deepEqual((0, product_order_core_1.productSellerAllowed)(approved, blocked), { ok: false, reason: 'blocked' }, blocked);
        }
        strict_1.default.deepEqual((0, product_order_core_1.productSellerAllowed)({ userType: 'provider', providerStatus: 'pending_review' }, null), {
            ok: false,
            reason: 'not_approved',
        });
        strict_1.default.deepEqual((0, product_order_core_1.productSellerAllowed)({ userType: 'provider', providerStatus: 'suspended', isProviderApproved: true }, null), {
            ok: false,
            reason: 'not_approved',
        });
        strict_1.default.deepEqual((0, product_order_core_1.productSellerAllowed)({ userType: 'customer', providerStatus: 'approved' }, 'approved'), {
            ok: false,
            reason: 'not_provider',
        });
        // Eski istemcideki başvuru düğmesi: onaylı usta anında onaylanır, engel başvuruyla kalkmaz.
        const gate = src('marketplace/regulated_work_gate.ts');
        strict_1.default.match(gate, /status: verdict\.ok \? 'approved' : 'pending'/);
        strict_1.default.match(gate, /verdict\.reason === 'blocked'\) \{\s*throw new HttpsError/);
        // Eski onaylı satıcı kaydı geriye uyum için yeterli.
        strict_1.default.deepEqual((0, product_order_core_1.productSellerAllowed)({ userType: 'provider', providerStatus: 'pending_review' }, 'approved'), { ok: true });
    });
    (0, node_test_1.it)('sıfır ilan 2. el alanı taşımaz; eski ilan sıfır sayılır', () => {
        const out = (0, product_order_core_1.normalizeProductListingInput)({ ...valid, usedDetails: { warrantyMonths: 1 } }, 'u1');
        strict_1.default.equal(out.condition, 'new');
        strict_1.default.equal(out.usedDetails, null);
        strict_1.default.equal((0, product_order_core_1.listingCondition)({}), 'new');
        strict_1.default.equal((0, product_order_core_1.listingCondition)({ condition: 'used' }), 'used');
    });
    (0, node_test_1.it)('sipariş hizmet adı türden gelir', () => {
        strict_1.default.equal((0, product_order_core_1.productOrderServiceName)(['avize']), 'Avize montajı');
        strict_1.default.equal((0, product_order_core_1.productOrderServiceName)(['avize', 'avize']), 'Avize montajı');
        strict_1.default.equal((0, product_order_core_1.productOrderServiceName)(['avize', 'priz_anahtar']), 'Ürün montajı');
    });
    (0, node_test_1.it)('satır başı adet sınırı 20', () => {
        strict_1.default.equal(product_order_core_1.MAX_LINE_QUANTITY, 20);
        const ok = (0, product_order_core_1.computeProductOrderQuote)({ lines: [line({ quantity: 20 })], zoneFee: 100 });
        strict_1.default.equal(ok.itemCount, 20);
        strict_1.default.throws(() => (0, product_order_core_1.computeProductOrderQuote)({ lines: [line({ quantity: 21 })], zoneFee: 100 }));
    });
    (0, node_test_1.it)('ilçe listesi İzmir; boş ücret = gitmiyor', () => {
        strict_1.default.equal((0, product_order_core_1.izmirDistricts)().length, 30);
        strict_1.default.deepEqual((0, product_order_core_1.normalizeInstallZoneFees)({ Bornova: 500, Buca: '', Konak: 0 }), { Bornova: 500 });
        strict_1.default.throws(() => (0, product_order_core_1.normalizeInstallZoneFees)({ Kadıköy: 500 }));
    });
    (0, node_test_1.it)('her ilin kendi ilçeleri; ilsiz kayıt İzmir sayılır', () => {
        strict_1.default.deepEqual((0, product_order_core_1.productDistricts)('İzmir'), (0, product_order_core_1.izmirDistricts)());
        strict_1.default.ok((0, product_order_core_1.productDistricts)('Ankara').includes('Çankaya'));
        strict_1.default.ok((0, product_order_core_1.productDistricts)('istanbul').includes('Kadıköy'));
        strict_1.default.deepEqual((0, product_order_core_1.productDistricts)('Atlantis'), []);
        strict_1.default.equal((0, product_order_core_1.productCity)(undefined), 'İzmir');
        strict_1.default.equal((0, product_order_core_1.productCity)('ankara'), 'Ankara');
        strict_1.default.deepEqual((0, product_order_core_1.normalizeInstallZoneFees)({ Çankaya: 500, Mamak: 0 }, 'Ankara'), { Çankaya: 500 });
        // Başka ilin ilçesi kabul edilmez.
        strict_1.default.throws(() => (0, product_order_core_1.normalizeInstallZoneFees)({ Bornova: 500 }, 'Ankara'));
        strict_1.default.throws(() => (0, product_order_core_1.normalizeInstallZoneFees)({ Çankaya: 500 }));
    });
});
(0, node_test_1.describe)('sipariş yaşam döngüsü', () => {
    (0, node_test_1.it)('müşteri montajdan önce iptal edebilir, sonra edemez', () => {
        for (const s of ['awaiting_payment', 'awaiting_seller', 'accepted'])
            strict_1.default.equal((0, product_order_core_1.canCustomerCancelProductOrder)(s), true);
        for (const s of ['installed', 'completed', 'cancelled'])
            strict_1.default.equal((0, product_order_core_1.canCustomerCancelProductOrder)(s), false);
    });
    (0, node_test_1.it)('satıcı yalnız ödenmiş siparişe yanıt verir; montaj yalnız onaydan sonra', () => {
        strict_1.default.equal((0, product_order_core_1.canSellerRespond)('awaiting_seller'), true);
        strict_1.default.equal((0, product_order_core_1.canSellerRespond)('awaiting_payment'), false);
        strict_1.default.equal((0, product_order_core_1.canMarkInstalled)('accepted'), true);
        strict_1.default.equal((0, product_order_core_1.canMarkInstalled)('awaiting_seller'), false);
    });
    (0, node_test_1.it)('24 saat satıcı onay süresi ve ödenmemiş sipariş süresi', () => {
        const paid = 1000000;
        const deadline = paid + product_order_core_1.SELLER_RESPONSE_WINDOW_MS;
        strict_1.default.equal((0, product_order_core_1.isSellerResponseExpired)(deadline, deadline - 1), false);
        strict_1.default.equal((0, product_order_core_1.isSellerResponseExpired)(deadline, deadline), true);
        strict_1.default.equal((0, product_order_core_1.isSellerResponseExpired)(0, deadline), false);
        strict_1.default.equal((0, product_order_core_1.isUnpaidOrderExpired)(paid, paid + product_order_core_1.SELLER_RESPONSE_WINDOW_MS), true);
    });
    (0, node_test_1.it)('3 gün kuralı: 1. ve 2. gün hatırlatma, 3. gün tamamlama, açık sorunda dokunma', () => {
        const t0 = 5000000;
        const at = (days, sent, open = false) => (0, product_order_core_1.resolveAutoConfirmAction)({ installedAtMs: t0, nowMs: t0 + days * product_order_core_1.AUTO_CONFIRM_DAY_MS, remindersSent: sent, hasOpenIssue: open });
        strict_1.default.equal(at(0.5, 0), 'none');
        strict_1.default.equal(at(1, 0), 'remind_1');
        strict_1.default.equal(at(1.5, 1), 'none');
        strict_1.default.equal(at(2, 1), 'remind_2');
        strict_1.default.equal(at(2, 2), 'none');
        strict_1.default.equal(at(3, 2), 'complete');
        strict_1.default.equal(at(10, 0, true), 'none');
    });
});
(0, node_test_1.describe)('kanıt ve hakediş kapısı', () => {
    const productJob = (workflow) => ({ jobKind: 'product_install', category: 'Elektrik', workflow });
    (0, node_test_1.it)('ürün siparişinde tek "takılı ürün" fotoğrafı yeter, Elektrik 4 etiketi aranmaz', () => {
        const withPhoto = productJob({ afterMedia: [{ label: 'installed_product', url: 'https://x/y.jpg' }] });
        strict_1.default.equal((0, product_order_core_1.productInstallEvidenceOk)(withPhoto), true);
        strict_1.default.equal((0, phase10_closure_1.evaluateEvidenceComplete)(withPhoto).ok, true);
        strict_1.default.equal((0, phase10_closure_1.evaluateEvidenceComplete)(productJob({})).ok, false);
    });
    (0, node_test_1.it)('normal Elektrik işi tek fotoğrafla geçmez (davranış değişmedi)', () => {
        const normal = { category: 'Elektrik', workflow: { afterMedia: [{ label: 'installed_product', url: 'x' }] } };
        strict_1.default.equal((0, phase10_closure_1.evaluateEvidenceComplete)(normal).ok, false);
    });
    (0, node_test_1.it)('autoConfirmedAt yalnız ürün siparişinde OTP yerine geçer', () => {
        const closed = { status: 'completed', completedAt: 1, autoConfirmedAt: 1 };
        strict_1.default.doesNotThrow(() => (0, payment_verification_1.assertJobClosureForRelease)({ ...closed, jobKind: 'product_install' }, true, false));
        strict_1.default.throws(() => (0, payment_verification_1.assertJobClosureForRelease)(closed, true, false));
        strict_1.default.throws(() => (0, payment_verification_1.assertJobClosureForRelease)({ ...closed, jobKind: 'product_install', paymentStage: 'dispute' }, true, false));
    });
});
(0, node_test_1.describe)('mevcut akışlarla bağlantı (kaynak kontrolü)', () => {
    (0, node_test_1.it)('müşterinin doğrudan iade çağrısı ürün siparişinde reddedilir', () => {
        strict_1.default.match(src('payments/iyzico_reversal.ts'), /jobKind \?\? ''\) === 'product_install'\) \{\s*throw new HttpsError/);
    });
    (0, node_test_1.it)('checkout ürün siparişinde teklif kaydı yerine productOrderPrivate okur', () => {
        const s = src('payments/iyzico_checkout.ts');
        strict_1.default.match(s, /collection\('productOrderPrivate'\)\.doc\(jobId\)/);
        strict_1.default.match(s, /itemCount: productItemCount/);
    });
    (0, node_test_1.it)('iptal edilmiş siparişe geç gelen ödeme iade edilir', () => {
        strict_1.default.match(src('payments/iyzico_callback.ts'), /outcome === 'cancelled'\) \{\s*await systemRefundIyzicoPayment/);
    });
    (0, node_test_1.it)('confirmJobOtp ürün siparişinde usta kilidi aramaz ve koymaz', () => {
        const s = src('payments/confirm_job_otp.ts');
        strict_1.default.match(s, /actorIsProvider && !actorIsCustomer && !productOrder/);
        strict_1.default.match(s, /providerId && !productOrder/);
    });
    (0, node_test_1.it)('elektrikçilere "yeni iş" bildirimi gitmez; normal iptal ürün siparişini reddeder', () => {
        strict_1.default.match(src('index.ts'), /job\.jobKind === 'product_install'\) return;/);
        strict_1.default.match(src('marketplace/customer_job_cancellation.ts'), /'product_install'\) \{\s*throw new HttpsError/);
    });
});
(0, node_test_1.describe)('kırmızı takım düzeltmeleri', () => {
    (0, node_test_1.it)('product_seller test işareti istemci bayrağından değil sunucu kullanıcısından gelir', () => {
        const gate = src('marketplace/regulated_work_gate.ts');
        const block = gate.slice(gate.indexOf("categoryId === 'product_seller'"), gate.indexOf('resolveServiceConfig({ serviceId: categoryId'));
        strict_1.default.ok(block.length > 0);
        strict_1.default.doesNotMatch(block, /request\.data\?\.isTestData/);
        strict_1.default.doesNotMatch(block, /request\.data\?\.testRunId/);
        strict_1.default.match(block, /user\.isTestAccount === true/);
        // Müşteri hesabı satıcı başvurusu açamaz (canlı kırmızı takım bulgusu).
        strict_1.default.match(block, /if \(!isProviderUserDoc\(user\)\)/);
        // Satıcı kontrolü (açık pazaryeri) usta olmayanı reddeder; ilan ve sipariş aynı kuralı kullanır.
        strict_1.default.match(src('marketplace/product_order_core.ts'), /if \(!isProviderUserDoc\(user\)\) return \{ ok: false, reason: 'not_provider' \}/);
        strict_1.default.match(src('marketplace/product_catalog.ts'), /productSellerAllowed\(user,/);
        strict_1.default.match(src('marketplace/product_orders.ts'), /productSellerAllowed\(/);
    });
    (0, node_test_1.it)('isProviderUserDoc yalnız usta işaretli kullanıcıyı kabul eder', () => {
        strict_1.default.equal((0, product_order_core_1.isProviderUserDoc)({ roles: ['provider'] }), true);
        strict_1.default.equal((0, product_order_core_1.isProviderUserDoc)({ userType: 'provider' }), true);
        strict_1.default.equal((0, product_order_core_1.isProviderUserDoc)({ isProvider: true }), true);
        strict_1.default.equal((0, product_order_core_1.isProviderUserDoc)({ roles: ['customer'] }), false);
        strict_1.default.equal((0, product_order_core_1.isProviderUserDoc)({ roles: 'provider' }), false);
        strict_1.default.equal((0, product_order_core_1.isProviderUserDoc)({}), false);
    });
    const base = 'https://firebasestorage.googleapis.com/v0/b/cleanza-d4662.appspot.com/o/';
    (0, node_test_1.it)('Storage URL yalnız yol kısmından doğrulanır', () => {
        const own = `${base}productOrders%2Fjob1%2Fseller1%2F1.jpg?alt=media&token=x`;
        strict_1.default.equal((0, product_order_core_1.isOwnStorageObjectUrl)(own, 'productOrders/job1/seller1/'), true);
        // Sorgu dizesine gömülü sahte yol reddedilir.
        strict_1.default.equal((0, product_order_core_1.isOwnStorageObjectUrl)(`${base}other%2Fx.jpg?alt=media&p=productOrders%2Fjob1%2Fseller1%2F`, 'productOrders/job1/seller1/'), false);
        // Başka kullanıcının klasörü, yol gezintisi, başka alan adı, http reddedilir.
        strict_1.default.equal((0, product_order_core_1.isOwnStorageObjectUrl)(`${base}productOrders%2Fjob1%2Fseller2%2F1.jpg`, 'productOrders/job1/seller1/'), false);
        strict_1.default.equal((0, product_order_core_1.isOwnStorageObjectUrl)(`${base}productOrders%2Fjob1%2Fseller1%2F..%2F..%2Fx.jpg`, 'productOrders/job1/seller1/'), false);
        strict_1.default.equal((0, product_order_core_1.isOwnStorageObjectUrl)('https://evil.example/v0/b/x/o/productOrders%2Fjob1%2Fseller1%2F1.jpg', 'productOrders/job1/seller1/'), false);
        strict_1.default.equal((0, product_order_core_1.isOwnStorageObjectUrl)(`${base.replace('https', 'http')}productOrders%2Fjob1%2Fseller1%2F1.jpg`, 'productOrders/job1/seller1/'), false);
        strict_1.default.equal((0, product_order_core_1.isOwnStorageObjectUrl)(`${base}productOrders%2Fjob1%2Fseller1%2F`, 'productOrders/job1/seller1/'), false);
        strict_1.default.equal((0, product_order_core_1.isOwnStorageObjectUrl)('not a url', 'productOrders/'), false);
    });
    (0, node_test_1.it)('iptal kilidi 10 dakika geçerli', () => {
        const now = 1000000000;
        strict_1.default.equal((0, product_order_core_1.isCancelInProgress)({}, now), false);
        strict_1.default.equal((0, product_order_core_1.isCancelInProgress)({ productOrder: { cancelLockAtMs: now - 60000 } }, now), true);
        strict_1.default.equal((0, product_order_core_1.isCancelInProgress)({ productOrder: { cancelLockAtMs: now - 11 * 60000 } }, now), false);
    });
    (0, node_test_1.it)('iptal kilitli, ödeme kilitte iade yoluna düşer, onay/montaj işlem içinde', () => {
        const orders = src('marketplace/product_orders.ts');
        strict_1.default.match(orders, /cancelLockAtMs: Date\.now\(\)/);
        strict_1.default.match(orders, /if \(isCancelInProgress\(job, Date\.now\(\)\)\) return 'cancelled' as const;/);
        strict_1.default.match(orders, /iyz_\$\{params\.jobId\}_\$\{productOrderOfferId\(params\.jobId\)\}/);
        strict_1.default.match(orders, /isCancelInProgress\(fresh, Date\.now\(\)\) \|\|\s*isSellerResponseExpired/);
        strict_1.default.doesNotMatch(orders, /photoUrl\.includes\(/);
    });
    (0, node_test_1.it)('test ödemesi girişi iş kaydına bakmadan önce ister (iş kimliği sızmaz)', () => {
        const body = src('payments/mark_mock_payment_received.ts').split('export const markMockPaymentReceived')[1];
        const authAt = body.indexOf("throw new HttpsError('unauthenticated'");
        const lookupAt = body.indexOf(".collection('jobs')");
        strict_1.default.ok(authAt > 0 && lookupAt > 0 && authAt < lookupAt);
    });
    (0, node_test_1.it)('gerçek ürün siparişi test ödemesiyle ödenmiş sayılamaz', () => {
        strict_1.default.match(src('payments/mark_mock_payment_received.ts'), /isProductInstallJob\(job\)\) \{[\s\S]{0,300}job\.isTestData !== true\) \{\s*throw new HttpsError\('permission-denied'/);
    });
});
(0, node_test_1.describe)('uçtan uca test bulguları (7 Ara)', () => {
    const rules = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', '..', 'firestore.rules'), 'utf8');
    (0, node_test_1.it)('komisyon kırılımı yalnız staff; müşteri yalnız toplam özetini okur', () => {
        const block = rules.slice(rules.indexOf('match /productOrderPrivate/{jobId}'), rules.indexOf('match /reviews/{reviewId}'));
        strict_1.default.match(block, /match \/productOrderPrivate\/\{jobId\} \{[\s\S]*?allow read: if isActiveStaff\(\);/);
        strict_1.default.match(block, /match \/customer\/\{docId\}[\s\S]*?resource\.data\.customerId == request\.auth\.uid/);
        const orders = src('marketplace/product_orders.ts');
        strict_1.default.match(orders, /collection\('productOrderPrivate'\)\.doc\(jobId\)\.collection\('customer'\)\.doc\('summary'\)/);
        const write = orders.indexOf(".collection('customer').doc('summary')", orders.indexOf('...pricingFieldsForFirestore(quote.pricing)'));
        strict_1.default.ok(write > 0);
        const summary = orders.slice(write, orders.indexOf('await batch.commit();', write));
        strict_1.default.doesNotMatch(summary, /pricingFieldsForFirestore|providerAmount|platformFee|cleanzaNet/);
    });
    (0, node_test_1.it)('usta/operatör adres erişimi iş kapanınca (tamamlanma, iptal) biter', () => {
        const fn = rules.slice(rules.indexOf('function canReadJobPrivateCustomer'), rules.indexOf('function isValidCustomerPhonePublishUpdate'));
        strict_1.default.match(fn, /isJobCustomer\(job\)\s*\|\| isActiveStaff\(\)\s*\|\| \(isJobAddressWindowOpen\(job\) && \(/);
        const win = rules.slice(rules.indexOf('function isJobAddressWindowOpen'), rules.indexOf('function canReadJobPrivateCustomer'));
        strict_1.default.match(win, /operationalAddressRevoked', false\) != true/);
        for (const s of ['completed', 'cancelled', 'customer_cancelled', 'provider_cancelled', 'refunded']) {
            strict_1.default.ok(win.includes(`'${s}'`), s);
        }
    });
});
(0, node_test_1.describe)('CRM usta adına ürün ekle (8 Ara)', () => {
    (0, node_test_1.it)('onBehalfOfProviderId: boş = usta kendisi, geçersiz kimlik reddedilir', () => {
        strict_1.default.equal((0, product_order_core_1.parseOnBehalfOfProviderId)(undefined), null);
        strict_1.default.equal((0, product_order_core_1.parseOnBehalfOfProviderId)('  '), null);
        strict_1.default.equal((0, product_order_core_1.parseOnBehalfOfProviderId)(' Ab12_cd-3 '), 'Ab12_cd-3');
        strict_1.default.throws(() => (0, product_order_core_1.parseOnBehalfOfProviderId)('a/b'));
        strict_1.default.throws(() => (0, product_order_core_1.parseOnBehalfOfProviderId)('x'.repeat(129)));
    });
    (0, node_test_1.it)('usta adına yazım yalnız providers.approve yetkili ekip; ilan ve ilçe aynı yoldan, denetim + bildirim', () => {
        const catalog = src('marketplace/product_catalog.ts');
        const actor = catalog.slice(catalog.indexOf('async function resolveSellerActor'), catalog.indexOf('async function recordStaffSellerAction'));
        strict_1.default.match(actor, /if \(!onBehalf\) return \{ sellerUid: uid, staffUid: null \};/);
        strict_1.default.match(actor, /loadStaffContext\(request\);\s*assertStaffPermission\(ctx, 'providers\.approve'\);/);
        for (const fn of ['upsertProductListing', 'setProviderInstallZones']) {
            const body = catalog.slice(catalog.indexOf(`export const ${fn}`));
            strict_1.default.match(body.slice(0, 400), /const \{ sellerUid: uid, staffUid \} = await resolveSellerActor\(request\);\s*const user = await loadApprovedSeller\(uid\);/, fn);
        }
        strict_1.default.match(catalog, /eventType: 'product_listing_staff_upsert'/);
        strict_1.default.match(catalog, /eventType: 'install_zones_staff_set'/);
        // Ekip girişi de onaya düşer; yayın/stok (setProductListingAvailability) yalnız ustada kalır.
        const availability = catalog.slice(catalog.indexOf('export const setProductListingAvailability'), catalog.indexOf('export const setProviderInstallZones'));
        strict_1.default.doesNotMatch(availability, /resolveSellerActor/);
        strict_1.default.match(catalog, /status: 'pending_review'/);
    });
    (0, node_test_1.it)('storage: ekip yalnız ürün görseli klasörüne, görsel tipi ve 8 MB sınırıyla yükler', () => {
        const storage = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', '..', 'storage.rules'), 'utf8');
        const block = storage.slice(storage.indexOf('match /productListings/{providerId}'), storage.indexOf('match /productOrders/{jobId}'));
        strict_1.default.match(block, /\|\| isActiveStaff\(\)\s*\)\s*&& request\.resource\.contentType in \['image\/jpeg', 'image\/png', 'image\/webp'\]\s*&& request\.resource\.size <= 8 \* 1024 \* 1024;/);
        strict_1.default.match(block, /allow delete: if request\.auth != null && request\.auth\.uid == providerId;/);
    });
});
(0, node_test_1.describe)('usta gözünden: sipariş düştü, usta kaçırmasın, erken işaret parayı erken çözmesin', () => {
    const HOUR = 60 * 60 * 1000;
    // Istanbul is UTC+3: 13 Dec 2026 12:00 Istanbul = 09:00 UTC.
    const istanbul = (day, hour, minute = 0) => Date.UTC(2026, 11, day, hour - 3, minute);
    const remind = (paidAtMs, nowMs, remindersSent) => (0, product_order_core_1.resolveSellerReminder)({ paidAtMs, deadlineMs: paidAtMs + product_order_core_1.SELLER_RESPONSE_WINDOW_MS, nowMs, remindersSent });
    (0, node_test_1.it)('gece 22:00-08:00 arası hatırlatma yok', () => {
        strict_1.default.equal((0, product_order_core_1.isQuietHourInIstanbul)(istanbul(13, 21, 59)), false);
        strict_1.default.equal((0, product_order_core_1.isQuietHourInIstanbul)(istanbul(13, 22)), true);
        strict_1.default.equal((0, product_order_core_1.isQuietHourInIstanbul)(istanbul(14, 3)), true);
        strict_1.default.equal((0, product_order_core_1.isQuietHourInIstanbul)(istanbul(14, 7, 59)), true);
        strict_1.default.equal((0, product_order_core_1.isQuietHourInIstanbul)(istanbul(14, 8)), false);
    });
    (0, node_test_1.it)('gündüz ödenen sipariş: 3. saatte ilk, son 4 saatte ikinci hatırlatma, her biri bir kez', () => {
        const paid = istanbul(13, 10);
        strict_1.default.equal(remind(paid, istanbul(13, 12), 0), 'none');
        strict_1.default.equal(remind(paid, istanbul(13, 13), 0), 'remind_1');
        strict_1.default.equal(remind(paid, istanbul(13, 13, 30), 1), 'none');
        // Deadline 14 Dec 10:00 -> four hours before is 06:00, in the night: moved to 20:00 the evening before.
        strict_1.default.equal((0, product_order_core_1.sellerLastReminderDueMs)(paid + product_order_core_1.SELLER_RESPONSE_WINDOW_MS), istanbul(13, 20));
        strict_1.default.equal(remind(paid, istanbul(13, 19, 30), 1), 'none');
        strict_1.default.equal(remind(paid, istanbul(13, 20), 1), 'remind_2');
        strict_1.default.equal(remind(paid, istanbul(13, 20, 30), 2), 'none');
        // Deadline passed: the expiry job takes over, no reminder.
        strict_1.default.equal(remind(paid, istanbul(14, 10), 1), 'none');
    });
    (0, node_test_1.it)('öğleden sonra ödenen sipariş: son hatırlatma gerçekten son 4 saatte', () => {
        const paid = istanbul(13, 16);
        strict_1.default.equal((0, product_order_core_1.sellerLastReminderDueMs)(paid + product_order_core_1.SELLER_RESPONSE_WINDOW_MS), istanbul(14, 12));
        strict_1.default.equal(remind(paid, istanbul(14, 11, 30), 1), 'none');
        strict_1.default.equal(remind(paid, istanbul(14, 12), 1), 'remind_2');
    });
    (0, node_test_1.it)('gece ödenen sipariş: ilk hatırlatma sabah 08:00, son hatırlatma önceki akşam 20:00 (gece yarısı değil)', () => {
        const paid = istanbul(13, 2);
        strict_1.default.equal(remind(paid, istanbul(13, 5), 0), 'none');
        strict_1.default.equal(remind(paid, istanbul(13, 7, 30), 0), 'none');
        strict_1.default.equal(remind(paid, istanbul(13, 8), 0), 'remind_1');
        // Deadline 14 Dec 02:00 -> 22:00 the night before is quiet -> 20:00 that evening.
        strict_1.default.equal((0, product_order_core_1.sellerLastReminderDueMs)(paid + product_order_core_1.SELLER_RESPONSE_WINDOW_MS), istanbul(13, 20));
        strict_1.default.equal(remind(paid, istanbul(13, 20), 1), 'remind_2');
        strict_1.default.equal(remind(paid, istanbul(13, 23), 1), 'none');
    });
    (0, node_test_1.it)('ilk hatırlatma hiç gitmediyse son hatırlatma yine gider; süresi olmayan siparişe dokunulmaz', () => {
        const paid = istanbul(13, 16);
        strict_1.default.equal(remind(paid, istanbul(14, 13), 0), 'remind_2');
        strict_1.default.equal((0, product_order_core_1.resolveSellerReminder)({ paidAtMs: paid, deadlineMs: 0, nowMs: istanbul(13, 20), remindersSent: 0 }), 'none');
    });
    (0, node_test_1.it)('onaylanıp montaj saati bir gün geçen sipariş gecikmiş sayılır', () => {
        const scheduled = istanbul(15, 9);
        strict_1.default.equal((0, product_order_core_1.isInstallOverdue)(scheduled, scheduled + 23 * HOUR), false);
        strict_1.default.equal((0, product_order_core_1.isInstallOverdue)(scheduled, scheduled + 24 * HOUR), true);
        strict_1.default.equal((0, product_order_core_1.isInstallOverdue)(0, scheduled), false);
    });
    (0, node_test_1.it)('montaj tarihinden önce "takıldı" işaretlenirse 3 günlük otomatik tamamlama montaj tarihinden sayılır', () => {
        const scheduled = istanbul(20, 9);
        const markedEarly = istanbul(14, 12);
        const start = (0, product_order_core_1.autoConfirmClockStartMs)(markedEarly, scheduled);
        strict_1.default.equal(start, scheduled);
        const action = (nowMs) => (0, product_order_core_1.resolveAutoConfirmAction)({ installedAtMs: start, nowMs, remindersSent: 2, hasOpenIssue: false });
        // Three days after the early mark the order used to complete and pay out: before the install date.
        strict_1.default.equal(action(markedEarly + 3 * product_order_core_1.AUTO_CONFIRM_DAY_MS), 'none');
        strict_1.default.equal(action(scheduled + 3 * product_order_core_1.AUTO_CONFIRM_DAY_MS), 'complete');
        // Marked on time or late: unchanged.
        strict_1.default.equal((0, product_order_core_1.autoConfirmClockStartMs)(scheduled + 2 * HOUR, scheduled), scheduled + 2 * HOUR);
        strict_1.default.equal((0, product_order_core_1.autoConfirmClockStartMs)(scheduled, 0), scheduled);
        strict_1.default.equal((0, product_order_core_1.autoConfirmClockStartMs)(0, scheduled), 0);
    });
    (0, node_test_1.it)('hatırlatma, gecikme uyarısı ve personel bildirimi sipariş akışına bağlı', () => {
        const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', 'src', 'marketplace', 'product_orders.ts'), 'utf8');
        strict_1.default.match(src, /if \(!isSellerResponseExpired\(millis\(order\.sellerDeadlineAt\), nowMs\)\) \{\s*await remindSellerToRespond\(/);
        strict_1.default.match(src, /installedAtMs: autoConfirmClockStartMs\(millis\(order\.installedAt\), millis\(order\.scheduledAt\)\)/);
        strict_1.default.match(src, /await alertOverdueInstalls\(Date\.now\(\)\)/);
        strict_1.default.match(src, /job\.isPaid === true && params\.actor !== 'customer'\) \{\s*await notifyStaffOfEvent\(/);
        // The reminder is marked before it is sent, and has its own notification id.
        strict_1.default.match(src, /sellerRemindersSent: last \? 2 : 1[\s\S]{0,1500}notificationId: `\$\{jobId\}_product_seller_\$\{action\}`/);
    });
});
(0, node_test_1.describe)('usta gözünden: müşterinin SMS kodu teslim onayıdır, usta telefonundan haberdar olur', () => {
    const read = (rel) => (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', 'src', rel), 'utf8');
    (0, node_test_1.it)('usta, müşteriye SMS ile giden kodu girerse uygulamadaki "Teslimatı onayla" adımı aranmaz', () => {
        const base = { isProductOrder: true, actorIsProvider: true, actorIsCustomer: false, matchedSmsCode: true };
        strict_1.default.equal((0, product_order_core_1.smsCodeIsDeliveryAcceptance)(base), true);
        // Ordinary job, a buyer confirming in the app, or a test code: the rule is unchanged.
        strict_1.default.equal((0, product_order_core_1.smsCodeIsDeliveryAcceptance)({ ...base, isProductOrder: false }), false);
        strict_1.default.equal((0, product_order_core_1.smsCodeIsDeliveryAcceptance)({ ...base, actorIsCustomer: true }), false);
        strict_1.default.equal((0, product_order_core_1.smsCodeIsDeliveryAcceptance)({ ...base, actorIsProvider: false }), false);
        strict_1.default.equal((0, product_order_core_1.smsCodeIsDeliveryAcceptance)({ ...base, matchedSmsCode: false }), false);
    });
    (0, node_test_1.it)('confirmJobOtp: SMS koduyla eşleşen ürün siparişinde sözleşme şartı atlanır ve kayda yazılır', () => {
        const src = read('payments/confirm_job_otp.ts');
        strict_1.default.match(src, /matchedSmsCode: otpMatchesHash,/);
        strict_1.default.match(src, /if \(customerId && !acceptedBySmsCode\) \{\s*await assertLegalRequirements\(/);
        strict_1.default.match(src, /\.\.\.\(acceptedBySmsCode\s*\?/);
        strict_1.default.match(src, /'sms_code_given_to_seller'/);
        // The wrong-code branch still comes first: a wrong code never reaches the waiver.
        strict_1.default.ok(src.indexOf("throw new HttpsError('invalid-argument', 'Onay kodu hatalı.')") < src.indexOf('const acceptedBySmsCode'));
        // The buyer's SMS says what handing the code over means.
        strict_1.default.match(read('marketplace/product_orders.ts'), /Memnunsaniz kodu ustaya verin/);
    });
    (0, node_test_1.it)('yeni sipariş, hatırlatma, iptal ve geciken montajda ustanın telefonuna anlık bildirim gider', () => {
        const src = read('marketplace/product_orders.ts');
        strict_1.default.match(src, /sendPushToUser\(sellerId, title, body, \{ jobId, type: 'product_order' \}\)\.catch\(/);
        strict_1.default.match(src, /pushSeller\(sellerId, 'Yeni ürün siparişi'/);
        strict_1.default.match(src, /last \? 'Siparişin onay süresi doluyor' : 'Onay bekleyen siparişiniz var',\s*last \?/);
        strict_1.default.match(src, /pushSeller\(sellerId, 'Sipariş iptal edildi'/);
        strict_1.default.match(src, /pushSeller\(sellerId, `\$\{visit\.cap\} tamamlandı mı\?`/);
        // A paid order cancelled by the buyer reaches the seller by SMS too, not only the in-app bell.
        strict_1.default.match(src, /smsOverride: smsPlain\(`Cleanza: Siparis iptal edildi \(\$\{title\}\)\. \$\{pickup \? 'Ürünü teslim etmeyin' : 'Montaja gitmeyin'\}\.`\)/);
    });
});
(0, node_test_1.describe)('usta gözünden: onaydan sonra tarih değiştirme / vazgeçme, adres onayda açılır', () => {
    const read = (rel) => (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', 'src', rel), 'utf8');
    const HOUR = 60 * 60 * 1000;
    const now = Date.UTC(2026, 11, 14, 9);
    const check = (over = {}) => (0, product_order_core_1.checkSellerReschedule)({ stage: 'accepted', reschedulesUsed: 0, newAtMs: now + 24 * HOUR, nowMs: now, orderedAtMs: now, ...over });
    (0, node_test_1.it)('tarih yalnız onaylanmış siparişte, ileri bir saate, 30 gün içinde ve en fazla 2 kez değişir', () => {
        strict_1.default.equal(product_order_core_1.MAX_SELLER_RESCHEDULES, 2);
        strict_1.default.equal(check(), 'ok');
        strict_1.default.equal(check({ reschedulesUsed: 1 }), 'ok');
        strict_1.default.equal(check({ reschedulesUsed: 2 }), 'limit');
        for (const stage of ['awaiting_payment', 'awaiting_seller', 'installed', 'completed', 'cancelled', '']) {
            strict_1.default.equal(check({ stage }), 'stage', stage);
        }
        strict_1.default.equal(check({ newAtMs: now }), 'date');
        strict_1.default.equal(check({ newAtMs: now - HOUR }), 'date');
        // The limit is the end of the 30th Istanbul day after the order, not 30 days from today.
        const last = Date.parse('2027-01-13T23:59:59.999+03:00');
        strict_1.default.equal((0, product_order_core_1.latestInstallMs)(now), last);
        strict_1.default.equal(check({ newAtMs: last }), 'ok');
        strict_1.default.equal(check({ newAtMs: last + 1 }), 'date');
        strict_1.default.equal(check({ newAtMs: last, nowMs: now + 20 * 24 * HOUR }), 'ok');
        strict_1.default.equal(check({ newAtMs: last + HOUR, nowMs: now + 20 * 24 * HOUR }), 'date');
        // An order placed just after midnight in Istanbul counts from the new day.
        strict_1.default.equal((0, product_order_core_1.latestInstallMs)(Date.parse('2026-12-15T00:30+03:00')), Date.parse('2027-01-14T23:59:59.999+03:00'));
        strict_1.default.equal(check({ newAtMs: Number.NaN }), 'date');
    });
    (0, node_test_1.it)('usta yalnız onay ile "takıldı" arasında siparişi bırakabilir', () => {
        strict_1.default.equal((0, product_order_core_1.canSellerWithdraw)('accepted'), true);
        for (const stage of ['awaiting_payment', 'awaiting_seller', 'installed', 'completed', 'cancelled']) {
            strict_1.default.equal((0, product_order_core_1.canSellerWithdraw)(stage), false, stage);
        }
    });
    (0, node_test_1.it)('respondProductOrder: tarih değişikliği sayılır, saat dilimi el değiştirir, müşteriye SMS gider', () => {
        const src = read('marketplace/product_orders.ts');
        strict_1.default.match(src, /\['accept', 'reject', 'reschedule', 'withdraw'\]\.includes\(decision\)/);
        const fn = src.slice(src.indexOf('async function rescheduleAcceptedOrder'), src.indexOf('export const markProductInstalled'));
        // New window is taken before the write and given back if the write fails; the old one is freed after.
        strict_1.default.match(fn, /if \(chosen && !sameSlot && !\(await bookInstallSlot\(uid, jobId, chosen\)\)\)/);
        strict_1.default.match(fn, /catch \(error\) \{\s*if \(chosen && !sameSlot\) await releaseInstallSlot\(uid, jobId, chosen\)/);
        strict_1.default.match(fn, /if \(previous && !sameSlot\) await releaseInstallSlot\(uid, jobId, previous\)/);
        // Checked again inside the transaction, with a cancel in progress winning.
        strict_1.default.match(fn, /isCancelInProgress\(fresh, Date\.now\(\)\)\s*\? 'stage'\s*: checkSellerReschedule\(/);
        strict_1.default.match(fn, /sellerRescheduleCount: next,/);
        strict_1.default.match(fn, /overdueInstallAlerted: false,/);
        strict_1.default.match(fn, /smsOverride: smsPlain\(\s*`Cleanza: Usta \$\{visitWords\(job\)\.low\} tarihini degistirdi\. Yeni tarih: \$\{dateText\}\./);
    });
    (0, node_test_1.it)('usta vazgeçerse: neden zorunlu, müşteriye tam iade ve doğru metin, personele bildirim', () => {
        const src = read('marketplace/product_orders.ts');
        strict_1.default.match(src, /if \(decision === 'withdraw'\) \{\s*if \(!canSellerWithdraw\(stage\)\) throw/);
        strict_1.default.match(src, /if \(why\.length < 5\) throw new HttpsError\('invalid-argument'/);
        strict_1.default.match(src, /reason: `seller_withdrew: \$\{why\}`,\s*sellerWithdrew: true,/);
        // The stage is checked again under the cancel lock.
        strict_1.default.match(src, /if \(params\.sellerWithdrew === true && !canSellerWithdraw\(stage\)\) \{/);
        strict_1.default.match(src, /'usta montaja gelemeyeceğini bildirdi\.'/);
        strict_1.default.match(src, /Usta montaja gelemeyecegini bildirdi, siparisiniz iptal edildi\. Odemenizin tamami iade edildi\./);
        strict_1.default.match(src, /'Usta onayladığı siparişten vazgeçti'/);
    });
    (0, node_test_1.it)('tam adres ödemede değil, usta onaylayınca açılır (sunucu + kural)', () => {
        strict_1.default.equal((0, product_order_core_1.sellerSeesBuyerAddress)('awaiting_seller'), false);
        strict_1.default.equal((0, product_order_core_1.sellerSeesBuyerAddress)('awaiting_payment'), false);
        strict_1.default.equal((0, product_order_core_1.sellerSeesBuyerAddress)('accepted'), true);
        strict_1.default.equal((0, product_order_core_1.sellerSeesBuyerAddress)('installed'), true);
        strict_1.default.equal((0, product_order_core_1.sellerSeesBuyerAddress)('completed'), false);
        strict_1.default.equal((0, product_order_core_1.sellerSeesBuyerAddress)('cancelled'), false);
        const src = read('marketplace/product_orders.ts');
        const paid = src.slice(src.indexOf('export async function markProductOrderPaid'), src.indexOf('async function bookRequestedSlot'));
        strict_1.default.doesNotMatch(paid, /fullAddressHidden: false/);
        const respond = src.slice(src.indexOf('export const respondProductOrder'), src.indexOf('async function rescheduleAcceptedOrder'));
        strict_1.default.match(respond, /fullAddressHidden: false,\s*addressHiddenUntilPayment: false,\s*productOrder: \{\s*stage: 'accepted',/);
        const rules = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', '..', 'firestore.rules'), 'utf8').replace(/\r\n/g, '\n');
        strict_1.default.match(rules, /function isProductOrderAwaitingSeller\(job\) \{\s*return job\.get\('jobKind', ''\) == 'product_install'\s*&& job\.get\('productOrder', \{\}\)\.get\('stage', ''\) == 'awaiting_seller';/);
        strict_1.default.match(rules, /request\.auth\.uid == job\.acceptedProviderId\s*&& isPaymentSuccessful\(job\)\s*&& !isProductOrderAwaitingSeller\(job\)/);
        // The buyer and staff keep their own access, untouched by the new condition.
        strict_1.default.match(rules, /return isJobCustomer\(job\)\s*\|\| isActiveStaff\(\)\s*\|\| \(isJobAddressWindowOpen\(job\) && \(/);
    });
});
(0, node_test_1.describe)('Test ödemesi: hesabını test hesabı gösteren gerçek iş ödenmiş sayılamaz', () => {
    const read = (rel) => (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', 'src', rel), 'utf8').replace(/\r\n/g, '\n');
    (0, node_test_1.it)('müşteri yolunda hem test hesabı hem sunucunun test işi diye işaretlediği iş gerekir', () => {
        const src = read('payments/mark_mock_payment_received.ts');
        // The rule itself (kept textual: importing the callable module would load firebase-functions).
        strict_1.default.match(src, /export function customerMayMockPay\(params: \{\s*isTestAccount: boolean;\s*jobIsTestData: boolean;\s*\}\): boolean \{\s*return params\.isTestAccount && params\.jobIsTestData;\s*\}/);
        // It is applied to the customer branch, with the job's server-set marker.
        const assertFn = src.slice(src.indexOf('async function assertCanMarkMockPayment'), src.indexOf('export function customerMayMockPay'));
        strict_1.default.match(assertFn, /customerMayMockPay\(\{ isTestAccount, jobIsTestData: jobData\.isTestData === true \}\)/);
        // Admin/owner branch returns before the customer check, as before.
        strict_1.default.ok(assertFn.indexOf('isActiveAdminOrOwner(uid, email)') < assertFn.indexOf('customerMayMockPay('));
        // Product orders keep their own stricter guard (admin included).
        strict_1.default.match(src, /if \(job\.isTestData !== true\) \{\s*throw new HttpsError\('permission-denied', 'Ürün siparişinde test ödemesi/);
    });
    (0, node_test_1.it)('kullanıcı kendi profiline test işaretlerini yazamaz (oluştururken de, güncellerken de)', () => {
        const rules = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', '..', 'firestore.rules'), 'utf8').replace(/\r\n/g, '\n');
        strict_1.default.match(rules, /function userTestMarkerFields\(\) \{\s*return \['isTestAccount', 'isSuperTestAccount', 'isTestData', 'testRunId', 'activeSuperTestRunId'\];/);
        strict_1.default.match(rules, /allow create: if isOwner\(userId\)\s*&& !request\.resource\.data\.keys\(\)\.hasAny\(userTestMarkerFields\(\)\)\s*&& ownerGrantsNothing\(\{\}, request\.resource\.data\);/);
        strict_1.default.match(rules, /isOwner\(userId\)\s*&& isValidOwnerProfileUpdate\(request\.resource\.data\)\s*&& providerProfileServiceFieldsUnchanged\(\)\s*&& ownerLeavesTestMarkersUnchanged\(\)/);
        strict_1.default.match(rules, /function ownerLeavesTestMarkersUnchanged\(\) \{\s*return !request\.resource\.data\.diff\(resource\.data\)\.affectedKeys\(\)\.hasAny\(userTestMarkerFields\(\)\);/);
    });
});
