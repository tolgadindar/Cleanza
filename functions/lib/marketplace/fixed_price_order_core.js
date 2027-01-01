"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FIXED_PRICE_ORDER_TEXTS = exports.DECLINE_REASONS = exports.FEE_CONSENT_VERSION = exports.isOrderable = exports.ORDERABLE_JOBS = exports.FIXED_PRICE_OFFER = exports.CUSTOMER_PAY_MS = exports.USTA_ANSWER_MS = exports.MAX_ORDER_QUANTITY = void 0;
exports.orderingOpen = orderingOpen;
exports.openOrderDistricts = openOrderDistricts;
exports.feeConsentFor = feeConsentFor;
exports.checkFeeConsent = checkFeeConsent;
exports.orderOptions = orderOptions;
exports.normalizeOrderItems = normalizeOrderItems;
exports.orderJobIds = orderJobIds;
exports.checkOrderAnswers = checkOrderAnswers;
exports.orderService = orderService;
exports.orderTitle = orderTitle;
exports.orderDescription = orderDescription;
/**
 * Ordering at an usta's fixed price (owner decisions 2026-12-30 ten jobs,
 * 2027-01-01 all of Türkiye, simple plumbing jobs added; closed to customers until opened): pure rules, no I/O.
 *
 * The customer picks jobs of one usta, answers a few scope questions and sends
 * the request; the price is locked, but nothing is paid before the usta has
 * looked at the photo and said yes. An answer that puts the job outside the
 * written scope stops the order here, not at the door.
 */
const https_1 = require("firebase-functions/v2/https");
const fixed_price_jobs_1 = require("./fixed_price_jobs");
const fixed_price_core_1 = require("./fixed_price_core");
exports.MAX_ORDER_QUANTITY = 10;
/** The usta answers in this time, or the order closes by itself. */
exports.USTA_ANSWER_MS = 24 * 60 * 60 * 1000;
/** After the usta's yes the price is held this long for the payment. */
exports.CUSTOMER_PAY_MS = 72 * 60 * 60 * 1000;
/** Marks the offer made from an approved order; its price cannot be changed. */
exports.FIXED_PRICE_OFFER = 'fixed_price';
const ASK_FOR_OFFER = 'Talep oluşturun, ustalar size özel teklif versin.';
const READY_WIRE = {
    id: 'baglanti',
    text: 'Takılacağı yerde hazır elektrik bağlantısı var mı?',
    options: [
        { id: 'var', label: 'Var' },
        { id: 'yok', label: 'Yok', blocks: `Yeni kablo çekmek bu fiyata dahil değil. ${ASK_FOR_OFFER}` },
    ],
};
const CEILING = {
    id: 'tavan',
    text: 'Tavan ne kadar yüksek?',
    options: [
        { id: 'normal', label: '3 metreye kadar' },
        { id: 'yuksek', label: '3 metreden yüksek', blocks: `Bu fiyat 3 metreye kadar tavan içindir. ${ASK_FOR_OFFER}` },
    ],
};
const wall = (text) => ({
    id: 'zemin',
    text,
    options: [
        { id: 'beton', label: 'Beton ya da tuğla' },
        { id: 'alcipan', label: 'Alçıpan' },
        { id: 'bilmiyorum', label: 'Bilmiyorum' },
    ],
});
/** The part is never in the price: without it the usta would come for nothing. */
const part = (name) => ({
    id: 'parca',
    text: `Yeni ${name} elinizde mi?`,
    options: [
        { id: 'var', label: 'Evet' },
        { id: 'yok', label: 'Hayır', blocks: `Yeni ${name} bu fiyata dahil değil. Aldıktan sonra sipariş verin ya da talep oluşturun, ustalar size özel teklif versin.` },
    ],
});
/** The jobs that can be ordered, with what has to be known before the usta sets off. */
exports.ORDERABLE_JOBS = {
    tv_askisi: [
        {
            id: 'boyut',
            text: 'TV kaç inç?',
            options: [
                { id: 'kadar65', label: '65 inç ya da daha küçük' },
                { id: 'buyuk', label: '65 inçten büyük', blocks: `Bu fiyat 65 inçe kadar TV içindir. ${ASK_FOR_OFFER}` },
            ],
        },
        {
            id: 'zemin',
            text: 'TV nasıl bir duvara asılacak?',
            options: [
                { id: 'beton', label: 'Beton ya da tuğla' },
                { id: 'alcipan', label: 'Alçıpan', blocks: `Alçıpan duvarın güçlendirilmesi bu fiyata dahil değil. ${ASK_FOR_OFFER}` },
                { id: 'bilmiyorum', label: 'Bilmiyorum' },
            ],
        },
    ],
    avize_takma: [READY_WIRE, CEILING],
    aplik: [READY_WIRE],
    tavan_armaturu: [READY_WIRE, CEILING],
    priz_anahtar: [
        {
            id: 'yer',
            text: 'Yeni priz ya da anahtar nereye takılacak?',
            options: [
                { id: 'ayni', label: 'Eskisinin yerine' },
                { id: 'yeni', label: 'Yeni bir yere', blocks: `Yeni hat çekmek bu fiyata dahil değil. ${ASK_FOR_OFFER}` },
            ],
        },
        {
            id: 'belirti',
            text: 'Yanık izi, koku ya da çıtırtı var mı?',
            options: [
                { id: 'yok', label: 'Yok' },
                {
                    id: 'var',
                    label: 'Var',
                    blocks: `Bu, hatta bir arıza olduğunu gösterebilir. O prizi kullanmayın. ${ASK_FOR_OFFER}`,
                },
            ],
        },
    ],
    kornis: [
        {
            id: 'boy',
            text: 'Korniş ne kadar uzun?',
            options: [
                { id: 'kadar3', label: '3 metreye kadar' },
                { id: 'uzun', label: '3 metreden uzun', blocks: `Bu fiyat 3 metreye kadar korniş içindir. ${ASK_FOR_OFFER}` },
            ],
        },
        wall('Korniş nereye takılacak?'),
    ],
    stor_perde: [wall('Perde nereye takılacak?')],
    raf: [wall('Raf nasıl bir duvara takılacak?')],
    gardirop_kurulum: [
        {
            id: 'kapi',
            text: 'Gardırobun kapıları nasıl?',
            options: [
                { id: 'menteseli', label: 'Dışa açılan, en fazla 3 kapı' },
                { id: 'cok_kapili', label: '4 kapı ya da daha fazla', blocks: `Bu fiyat en fazla 3 kapı içindir. ${ASK_FOR_OFFER}` },
                { id: 'surgulu', label: 'Sürgülü', blocks: `Sürgülü kapılı gardırop bu fiyata dahil değil. ${ASK_FOR_OFFER}` },
            ],
        },
        {
            id: 'eski',
            text: 'Önce sökülecek eski bir dolap var mı?',
            options: [
                { id: 'yok', label: 'Yok' },
                { id: 'var', label: 'Var', blocks: `Eski dolabın sökülmesi bu fiyata dahil değil. ${ASK_FOR_OFFER}` },
            ],
        },
    ],
    klozet_kapagi: [part('klozet kapağı')],
    batarya: [
        part('batarya'),
        {
            id: 'tur',
            text: 'Batarya nasıl?',
            options: [
                { id: 'disarida', label: 'Lavabo, tezgâh ya da duvar üstünde' },
                { id: 'ankastre', label: 'Gövdesi duvarın içinde (ankastre)', blocks: `Ankastre batarya bu fiyata dahil değil. ${ASK_FOR_OFFER}` },
            ],
        },
    ],
    sifon: [
        part('sifon'),
        {
            id: 'yer',
            text: 'Hangi sifon değişecek?',
            options: [
                { id: 'lavabo', label: 'Lavabo ya da eviye sifonu' },
                { id: 'diger', label: 'Küvet, duş ya da başka bir yer', blocks: `Bu fiyat lavabo ve eviye sifonu içindir. ${ASK_FOR_OFFER}` },
            ],
        },
    ],
    klozet_ic_takim: [
        part('iç takım'),
        {
            id: 'rezervuar',
            text: 'Rezervuar (su haznesi) nerede?',
            options: [
                { id: 'gorunur', label: 'Görünüyor, kapağı açılabiliyor' },
                { id: 'gomme', label: 'Duvarın içinde (gömme)', blocks: `Gömme rezervuar bu fiyata dahil değil. ${ASK_FOR_OFFER}` },
            ],
        },
    ],
    basit_gider_acma: [
        {
            id: 'yer',
            text: 'Nerede tıkanıklık var?',
            options: [
                { id: 'tek', label: 'Yalnız bir lavabo, eviye ya da duş' },
                { id: 'klozet', label: 'Klozet', blocks: `Klozet bu fiyata dahil değil. ${ASK_FOR_OFFER}` },
                { id: 'cok', label: 'Birden fazla yerde', blocks: `Bu, ana hattın tıkalı olduğunu gösterebilir; ana hat bu fiyata dahil değil. ${ASK_FOR_OFFER}` },
            ],
        },
    ],
    ara_musluk: [
        part('musluk'),
        {
            id: 'boru',
            text: 'Musluğun bağlı olduğu boru kırık mı ya da duvardan su geliyor mu?',
            options: [
                { id: 'hayir', label: 'Hayır' },
                { id: 'evet', label: 'Evet', blocks: `Duvar içindeki boru işi bu fiyata dahil değil. ${ASK_FOR_OFFER}` },
            ],
        },
    ],
    dus_seti: [
        part('duş seti'),
        {
            id: 'tur',
            text: 'Duş sistemi nasıl?',
            options: [
                { id: 'disarida', label: 'Hortum bataryaya dışarıdan bağlı' },
                { id: 'ankastre', label: 'Duvarın içinde (ankastre)', blocks: `Ankastre sistem bu fiyata dahil değil. ${ASK_FOR_OFFER}` },
            ],
        },
    ],
    karyola_baza: [
        {
            id: 'eski',
            text: 'Önce sökülecek eski bir yatak var mı?',
            options: [
                { id: 'yok', label: 'Yok' },
                { id: 'var', label: 'Var', blocks: `Eski yatağın sökülmesi bu fiyata dahil değil. ${ASK_FOR_OFFER}` },
            ],
        },
    ],
};
const text = (value) => (typeof value === 'string' ? value.trim() : '');
const isOrderable = (id) => Object.prototype.hasOwnProperty.call(exports.ORDERABLE_JOBS, id);
exports.isOrderable = isOrderable;
/**
 * Two switches: customers may look (`customerOpen`) and may also order
 * (`orderOpen`). Before `orderOpen`, only the accounts named by uid in
 * `orderTrialUids` can order: a real payment cannot be tried with a test account.
 */
function orderingOpen(settings, viewerId) {
    if (settings.customerOpen !== true)
        return false;
    const trial = Array.isArray(settings.orderTrialUids) ? settings.orderTrialUids : [];
    return settings.orderOpen === true || (viewerId !== '' && trial.includes(viewerId));
}
/**
 * The districts of the usta's province where this viewer can order; empty =
 * closed. A district opens by itself: an usta who wrote a price and a service
 * fee for it is enough. Staff close a place with `closedPlaces`, "Ankara" or
 * "Ankara|Merkez": a district name alone exists in several provinces.
 */
function openOrderDistricts(settings, viewer, city, served) {
    // A test account tries the flow with a test usta before it opens.
    if (viewer.isTest)
        return [...served];
    if (!orderingOpen(settings, viewer.id))
        return [];
    const closed = new Set(Array.isArray(settings.closedPlaces) ? settings.closedPlaces.map(text) : []);
    return closed.has(city) ? [] : served.filter((district) => !closed.has(`${city}|${district}`));
}
/**
 * What the customer agrees to apart from the order itself (owner decision
 * 2026-12-27; wording approved by the owner on 2027-01-01). A new wording needs
 * a new approval and a new version.
 */
exports.FEE_CONSENT_VERSION = '2027-01-01';
/** Null when the usta comes for free: then there is nothing to keep. */
function feeConsentFor(fee) {
    if (fee <= 0)
        return null;
    return {
        version: exports.FEE_CONSENT_VERSION,
        fee,
        text: `Usta adrese geldiğinde iş anlattığımdan farklı çıkar ve ben vazgeçersem, usta durumu fotoğraflar ve Cleanza onaylarsa ` +
            `ödediğim tutardan ${fee.toLocaleString('tr-TR')} TL servis ücretinin ustada kalmasını, kalanının bana iade edilmesini kabul ediyorum.`,
    };
}
/** The consent to store with the order; throws unless it was given for this very fee. */
function checkFeeConsent(fee, raw) {
    const asked = feeConsentFor(fee);
    const given = (raw ?? {});
    if (asked && (given.version !== asked.version || given.fee !== asked.fee)) {
        throw new https_1.HttpsError('failed-precondition', 'Servis ücretiyle ilgili onay kutusunu işaretleyin. Kutuyu görmüyorsanız sayfayı ya da uygulamayı yenileyin.');
    }
    return asked;
}
/** What the order screen needs, or null when nothing of this usta can be ordered. */
function orderOptions(params) {
    const jobs = params.jobIds.filter(exports.isOrderable).map((id) => ({ id, questions: exports.ORDERABLE_JOBS[id] }));
    if (!params.districts.length || !jobs.length)
        return null;
    return { districts: [...params.districts], jobs, maxQuantity: exports.MAX_ORDER_QUANTITY };
}
function normalizeOrderItems(raw) {
    const list = Array.isArray(raw) ? raw : [];
    const seen = new Set();
    const items = list.map((entry) => {
        const id = text(entry?.jobId);
        const quantity = entry?.quantity;
        const job = (0, exports.isOrderable)(id) ? (0, fixed_price_core_1.fixedPriceJob)(id) : undefined;
        if (!job || seen.has(id))
            throw new https_1.HttpsError('invalid-argument', 'Listeden bir iş seçin.');
        if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > exports.MAX_ORDER_QUANTITY) {
            throw new https_1.HttpsError('invalid-argument', `${job.title}: adet 1 ile ${exports.MAX_ORDER_QUANTITY} arasında olmalı.`);
        }
        seen.add(id);
        return { job, quantity };
    });
    if (!items.length)
        throw new https_1.HttpsError('invalid-argument', 'Listeden bir iş seçin.');
    return items;
}
/** One entry per piece, as fixedPriceCustomerTotal counts them. */
function orderJobIds(items) {
    return items.flatMap(({ job, quantity }) => Array(quantity).fill(job.id));
}
/** Every question answered and inside the scope; returns "question: answer" lines. */
function checkOrderAnswers(items, raw) {
    const all = (raw ?? {});
    return items.flatMap(({ job }) => exports.ORDERABLE_JOBS[job.id].map((question) => {
        const option = question.options.find((o) => o.id === all[job.id]?.[question.id]);
        if (!option)
            throw new https_1.HttpsError('invalid-argument', `${job.title}: "${question.text}" sorusunu yanıtlayın.`);
        if (option.blocks)
            throw new https_1.HttpsError('failed-precondition', option.blocks);
        return `${items.length > 1 ? `${job.title}, ` : ''}${question.text} ${option.label}`;
    }));
}
/**
 * The one service the job is filed under: always one this usta has a price in,
 * so the offer gate finds a trade they have. Montaj wins in a mixed basket.
 */
function orderService(items) {
    const serviceId = (items.find(({ job }) => job.serviceId === 'montaj') ?? items[0]).job.serviceId;
    return { serviceId, name: fixed_price_jobs_1.FIXED_PRICE_SERVICES[serviceId] };
}
function orderTitle(items) {
    return items.map(({ job, quantity }) => (quantity > 1 ? `${job.title} (${quantity} adet)` : job.title)).join(', ');
}
function orderDescription(items, answers) {
    const scope = items.map(({ job }) => `${job.title}. Dahil: ${job.includes} Hariç: ${job.excludes}`);
    return ['Hazır fiyattan sipariş.', ...scope, ...answers].join('\n');
}
exports.DECLINE_REASONS = {
    busy: 'Bu tarihte müsait değilim',
    scope: 'İş bu fiyatın kapsamına uymuyor',
    other: 'Bu işi alamıyorum',
};
/** Texts people receive. New wording needs the owner's approval. */
exports.FIXED_PRICE_ORDER_TEXTS = {
    toUsta: {
        title: 'Yazdığınız fiyattan sipariş geldi',
        body: 'Fotoğrafı ve cevapları inceleyin. 24 saat içinde onaylamazsanız sipariş kapanır.',
        sms: 'Cleanza: Yazdiginiz fiyattan siparis geldi. 24 saat icinde inceleyip onaylayin:',
    },
    cancelledToUsta: {
        title: 'Müşteri siparişinden vazgeçti',
        body: 'Hazır fiyattan gelen sipariş iptal edildi. Bir şey yapmanız gerekmiyor.',
    },
    declined: {
        title: 'Usta bu siparişi alamadı',
        body: 'Sizden ödeme alınmadı. Başka bir ustanın fiyatını seçebilir ya da talep oluşturabilirsiniz.',
    },
    outOfScope: {
        title: 'İşiniz hazır fiyata uymadı',
        body: 'Usta, işin yazılı kapsamın dışında kaldığını bildirdi. Sizden ödeme alınmadı. Talep oluşturursanız ustalar size özel teklif verebilir.',
    },
    noAnswer: {
        title: 'Usta siparişinize yanıt vermedi',
        body: 'Siparişiniz kapandı, sizden ödeme alınmadı. Başka bir ustanın fiyatını seçebilirsiniz.',
    },
    payTimeOver: {
        title: 'Siparişinizin süresi doldu',
        body: 'Ödeme yapılmadığı için sipariş kapandı. İsterseniz yeniden sipariş verebilirsiniz.',
    },
};
