"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.submitCustomerQuickLead = exports.PRODUCT_WAITLIST_CATEGORY = exports.PRODUCT_WAITLIST_SOURCE = exports.GLOBAL_ALERT_LIMIT_PER_HOUR = exports.IP_LIMIT_PER_HOUR = exports.RATE_LIMITS_COLLECTION = exports.MAX_OPEN_LEADS_PER_PHONE = exports.CUSTOMER_QUICK_LEADS_COLLECTION = void 0;
exports.readProductWaitlist = readProductWaitlist;
exports.productWaitlistNote = productWaitlistNote;
exports.sanitizeCategory = sanitizeCategory;
exports.sanitizeFreeText = sanitizeFreeText;
exports.foldTurkish = foldTurkish;
exports.detectProviderIntent = detectProviderIntent;
exports.buildCustomerLeadAlertEmail = buildCustomerLeadAlertEmail;
exports.buildCustomerLeadFloodEmail = buildCustomerLeadFloodEmail;
exports.clientIpFromRequest = clientIpFromRequest;
exports.hashClientIp = hashClientIp;
exports.sendLeadStillWaitingAlert = sendLeadStillWaitingAlert;
exports.submitCustomerQuickLeadHandler = submitCustomerQuickLeadHandler;
/**
 * Anonymous, SMS-free "Cleanza Halletsin" request for the Müşteri ad funnel:
 * ad click -> service + phone -> CRM "Müşteriler" tab, where a human calls,
 * finds the usta and presents the price. Deliberately NOT a job: no job
 * document, no account and no usta visibility — createCustomerJobRequest stays
 * the only job creation path.
 *
 * 2026-11-30: ad traffic reached the 15-category picker + 7-step wizard and no
 * customer got as far as the SMS step.
 */
const crypto_1 = require("crypto");
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const callable_regions_1 = require("../config/callable_regions");
const phone_verification_core_1 = require("../identity/phone_verification_core");
const person_name_1 = require("../identity/person_name");
const email_provider_1 = require("../notifications/email_provider");
const notification_secrets_1 = require("../notifications/notification_secrets");
const staff_alert_1 = require("../notifications/staff_alert");
const provider_quick_lead_1 = require("./provider_quick_lead");
const product_order_core_1 = require("./product_order_core");
const lead_robot_signs_1 = require("./lead_robot_signs");
const db = () => (0, admin_sdk_1.adminFirestore)();
exports.CUSTOMER_QUICK_LEADS_COLLECTION = 'customer_quick_leads';
/** Open ('new') requests one phone may hold before further ones are ignored. */
exports.MAX_OPEN_LEADS_PER_PHONE = 5;
const CATEGORY_MAX = 40;
const NAME_MAX = 120;
const NOTE_MAX = 500;
const ALERT_TIMEOUT_MS = 5000;
/**
 * Abuse limits (Güvenlik raporu 2026-12-01, B1): the endpoint is public and
 * unauthenticated, so bound it per client IP and as a whole.
 * - Per IP: at most IP_LIMIT_PER_HOUR new requests per hour (IP stored only
 *   as a salted hash).
 * - Whole form: past GLOBAL_ALERT_LIMIT_PER_HOUR new requests in an hour the
 *   requests are still saved (a real customer is never lost) but per-request
 *   email/push stop; one summary alert goes out instead.
 */
exports.RATE_LIMITS_COLLECTION = 'customer_quick_lead_limits';
exports.IP_LIMIT_PER_HOUR = 5;
exports.GLOBAL_ALERT_LIMIT_PER_HOUR = 30;
const HOUR_MS = 60 * 60 * 1000;
const IP_HASH_SALT = 'cleanza-customer-quick-lead-v1';
/**
 * Waitlist of the product page (web/go/urun.html, 2026-12-19): a buyer whose
 * district has no install yet leaves a phone instead of being sent to
 * WhatsApp. Not an order and not a call-now request: the row sits in the same
 * CRM list marked by `source`, raises no team alert and is never followed up
 * by SMS or the AI call (customer_lead_follow_up.ts skips it).
 */
exports.PRODUCT_WAITLIST_SOURCE = 'urun_bekleme';
exports.PRODUCT_WAITLIST_CATEGORY = 'Ürün bekleme listesi';
/** The district must be one of the 30 of İzmir and the product id well formed; nothing is read yet. */
function readProductWaitlist(data) {
    const district = String(data?.district ?? '').trim();
    const listingId = String(data?.listingId ?? '').trim();
    if (!(0, product_order_core_1.izmirDistricts)().includes(district)) {
        throw new https_1.HttpsError('invalid-argument', 'Lütfen ilçenizi seçin.');
    }
    if (!/^[A-Za-z0-9_-]{4,128}$/.test(listingId)) {
        throw new https_1.HttpsError('invalid-argument', 'Ürün bulunamadı.');
    }
    return { district, listingId };
}
/** What the CRM card shows: the product's own title (read here, never taken from the visitor) and the district. */
function productWaitlistNote(title, district) {
    return sanitizeFreeText(`Bekleme listesi: ${title.slice(0, 160)} · İlçe: ${district}`, NOTE_MAX);
}
/** Only a product that is on the public pages can be waited for. */
async function waitlistProductTitle(listingId) {
    const listing = (await db().collection('productListings').doc(listingId).get()).data();
    if (!listing || listing.isTestData === true || String(listing.status ?? '') !== 'active') {
        throw new https_1.HttpsError('invalid-argument', 'Ürün bulunamadı.');
    }
    return String(listing.title ?? '').trim();
}
/** Canonical category labels come from the app; the backend only bounds them. */
function sanitizeCategory(raw) {
    if (typeof raw !== 'string')
        return '';
    return raw.replace(/[^\p{L}\p{N} /\-.]/gu, '').trim().slice(0, CATEGORY_MAX);
}
/** Free text typed by an anonymous visitor: no control characters, bounded. */
function sanitizeFreeText(raw, max) {
    if (typeof raw !== 'string')
        return '';
    return raw.replace(/\p{Cc}+/gu, ' ').trim().slice(0, max);
}
/** Lower-case + Turkish letters to ASCII, so "FAYANSÇIYIM" and "fayanscıyım" read alike. */
function foldTurkish(raw) {
    return raw
        .toLocaleLowerCase('tr')
        .replace(/ı/g, 'i')
        .replace(/ş/g, 's')
        .replace(/ğ/g, 'g')
        .replace(/ü/g, 'u')
        .replace(/ö/g, 'o')
        .replace(/ç/g, 'c')
        .replace(/â/g, 'a');
}
/**
 * 2026-12-06: ustalar see the customer ads ("Tadilat, fayans, küçük tamirat?")
 * and fill this form as a job application ("Not: FAYANSÇIYIM"). These phrases
 * are first-person trade claims or job seeking. Customer phrasing ("usta
 * arıyorum", "boyacı lazım", "yaptırmak istiyorum", "yapabilir misiniz") must
 * not match. Mirrored in web/go/halletsin.html (looksLikeUsta): keep in sync.
 */
const PROVIDER_INTENT_PATTERNS = [
    /\busta(yim|yiz|siyim|siyiz)\b/, // ustayım, boya ustasıyım
    /\b[a-z]+c[iu]y[iu][mz]\b/, // fayansçıyım, boyacıyım, tesisatçıyız
    /\b[a-z]+c[iu]l[iu]k yap/, // fayansçılık yapıyorum
    /\bis ar(iyorum|iyoruz)\b/,
    /\bis (istiyorum|ver(in|ir misiniz))\b/,
    /\bbasvur/, // başvuru, başvurmak
    /\bcalismak ist/,
    /\bcalisabilir(im|iz)\b/,
    /\busta olarak\b/,
    /\b(yapiyorum|yapiyoruz|yapabilirim|yapabiliriz)\b/,
];
/** True when the free text reads like an usta applying, not a customer asking. */
function detectProviderIntent(...texts) {
    return texts.some((text) => {
        const folded = foldTurkish(text || '');
        return folded.length > 0 && PROVIDER_INTENT_PATTERNS.some((p) => p.test(folded));
    });
}
/**
 * Copies a misfiled usta application into the usta list (CRM > Ustalar >
 * Hızlı Başvurular) unless that phone already applied. Never throws: the
 * customer row itself is already saved.
 */
async function forwardToProviderLeads(params) {
    try {
        const col = db().collection(provider_quick_lead_1.PROVIDER_QUICK_LEADS_COLLECTION);
        const existing = await col.where('phone', '==', params.phone).limit(1).get();
        if (!existing.empty)
            return;
        const trades = (0, provider_quick_lead_1.sanitizeTrades)([params.category]);
        const fullName = params.fullName || 'İsimsiz (Halletsin formundan)';
        const ref = await col.add({
            fullName,
            phone: params.phone,
            source: 'halletsin_form',
            status: 'new',
            ...(trades.length > 0 ? { trades } : {}),
            ...(params.attribution ? { attribution: params.attribution } : {}),
            customerLeadId: params.customerLeadId,
            createdAt: new Date(),
        });
        if (params.alert) {
            await (0, provider_quick_lead_1.alertTeamOfNewLead)({
                leadId: ref.id,
                fullName,
                phone: params.phone,
                attribution: params.attribution,
                trades,
                experienceBand: null,
            });
        }
    }
    catch (error) {
        console.error('CUSTOMER_QUICK_LEAD_PROVIDER_FORWARD_ERROR', {
            message: error instanceof Error ? error.message : String(error),
        });
    }
}
/**
 * Team alert email. Carries NO personal data (phone, name, note): those stay
 * in the CRM card only (Hukuk + Güvenlik 2026-12-01: e-posta yalnız panel
 * yönlendirmesi).
 */
function buildCustomerLeadAlertEmail(params) {
    const campaign = params.attribution?.utm_campaign ?? 'bilinmiyor';
    const source = params.attribution?.utm_source ?? 'bilinmiyor';
    return {
        subject: params.robotSuspect
            ? `Robot olabilir, kontrol edin: ${params.category}`
            : `Yeni müşteri talebi: ${params.category}`,
        body: [
            params.robotSuspect
                ? '"Cleanza Halletsin" formundan gelen bu talep Google\'ın uygulama deneyen robotuna benziyor. Otomatik SMS ve Elif araması yapılmaz. Gerçek müşteri olabilir, CRM\'den bakın.'
                : '"Cleanza Halletsin" formundan yeni bir müşteri talebi geldi. İlk aramayı Elif yapar.',
            '',
            `Hizmet: ${params.category}`,
            `Kaynak: ${source} / kampanya: ${campaign}`,
            '',
            'Telefon ve detaylar yalnızca CRM > Müşteriler > "Halletsin talepleri" kartında.',
        ].join('\n'),
    };
}
function buildCustomerLeadFloodEmail(limit) {
    return {
        subject: 'Halletsin formu: olağandışı talep yoğunluğu',
        body: [
            `Son bir saatte ${limit} talebi aşan başvuru geldi. Bu saat içindeki diğer talepler`,
            'kaydediliyor ama tek tek e-posta/bildirim gönderilmiyor.',
            '',
            'CRM > Müşteriler > "Halletsin talepleri" kartını kontrol edin; sahte talep olabilir.',
        ].join('\n'),
    };
}
/** Client IP from the callable's raw request; null when unknown (never a constant fallback). */
function clientIpFromRequest(request) {
    const raw = request.rawRequest;
    const forwarded = raw?.headers?.['x-forwarded-for'];
    const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim();
    const ip = first || raw?.ip?.trim() || '';
    return ip ? ip : null;
}
function hashClientIp(ip) {
    return (0, crypto_1.createHash)('sha256').update(`${IP_HASH_SALT}:${ip}`).digest('hex').slice(0, 32);
}
/** Increments an hourly window counter; returns the count including this call. */
async function bumpHourlyCounter(docId, now) {
    const ref = db().collection(exports.RATE_LIMITS_COLLECTION).doc(docId);
    return db().runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const data = snap.exists ? snap.data() ?? {} : {};
        const windowStart = typeof data.windowStart === 'number' ? data.windowStart : 0;
        const fresh = now - windowStart >= HOUR_MS;
        const count = (fresh ? 0 : Number(data.count) || 0) + 1;
        tx.set(ref, { windowStart: fresh ? now : windowStart, count, updatedAt: new Date(now) });
        return count;
    });
}
async function emailTeam(message) {
    try {
        const toEmail = await (0, provider_quick_lead_1.resolveLeadAlertRecipient)();
        const { subject, body } = message;
        const result = await Promise.race([
            (0, email_provider_1.sendEmailNotification)({ toEmail, subject, body }),
            new Promise((resolve) => setTimeout(() => resolve(null), ALERT_TIMEOUT_MS)),
        ]);
        if (!result || result.status !== 'sent') {
            console.error('CUSTOMER_QUICK_LEAD_ALERT_NOT_SENT', {
                status: result ? result.status : 'timeout',
            });
        }
    }
    catch (error) {
        console.error('CUSTOMER_QUICK_LEAD_ALERT_ERROR', {
            message: error instanceof Error ? error.message : String(error),
        });
    }
}
async function pushTeam(leadId, category, title = 'Yeni müşteri talebi') {
    try {
        await Promise.race([
            (0, staff_alert_1.notifyStaffOfEvent)(title, category, { type: 'customer_quick_lead', leadId }),
            new Promise((resolve) => setTimeout(resolve, ALERT_TIMEOUT_MS)),
        ]);
    }
    catch (error) {
        console.error('CUSTOMER_QUICK_LEAD_PUSH_ERROR', {
            message: error instanceof Error ? error.message : String(error),
        });
    }
}
const FOLLOW_UP_ALERTS = {
    unreached: {
        subject: 'Ulaşılamadı, elle arayın',
        push: 'Ulaşılamadı, elle arayın',
        detail: 'talebinde müşteriye ulaşılamadı; otomatik aramalar bitti.',
    },
    result_unreadable: {
        subject: 'Arama sonucu okunamadı, elle kontrol edin',
        push: 'Arama sonucu okunamadı',
        detail: 'talebinde arama sonucu okunamadı (ElevenLabs API izni). Müşteriye ulaşılıp ulaşılmadığı bilinmiyor; otomatik aramalar durdu.',
    },
    link_failed: {
        subject: 'Bağlantı SMS\'i gitmedi, elle arayın',
        push: 'Bağlantı SMS\'i gitmedi',
        detail: 'talebinde Elif SMS geleceğini söyledi ama SMS gönderilemedi.',
    },
    no_usta: {
        subject: 'Bu ilçede usta yok',
        push: 'Bu ilçede usta yok',
        detail: 'talebi için müşterinin ilçesinde usta bulunamadı. Usta bulursanız müşteriyi arayın.',
    },
};
/**
 * Team alerts from the follow-up cron (customer_lead_follow_up.ts), no
 * personal data:
 * `unreached` = the automatic calls ran out, `result_unreadable` = they were
 * stopped because we cannot tell whether the customer was reached. From
 * customer_request_link.ts: `link_failed`, `no_usta`.
 */
async function sendLeadStillWaitingAlert(leadId, category, kind) {
    const alert = FOLLOW_UP_ALERTS[kind];
    await Promise.all([
        emailTeam({
            subject: `${alert.subject}: ${category}`,
            body: [
                `"Cleanza Halletsin" ${category} ${alert.detail}`,
                '',
                'CRM > Müşteriler > "Halletsin talepleri" kartından arayın ve "Arandı" olarak işaretleyin.',
            ].join('\n'),
        }),
        pushTeam(leadId, category, alert.push),
    ]);
}
async function submitCustomerQuickLeadHandler(request) {
    const waitlist = request.data?.source === exports.PRODUCT_WAITLIST_SOURCE ? readProductWaitlist(request.data) : null;
    const category = waitlist ? exports.PRODUCT_WAITLIST_CATEGORY : sanitizeCategory(request.data?.category);
    const phone = (0, phone_verification_core_1.normalizePhoneE164)(request.data?.phone);
    if (!category) {
        throw new https_1.HttpsError('invalid-argument', 'Lütfen bir hizmet seçin.');
    }
    if (!phone || !(0, phone_verification_core_1.isValidTurkishMobileE164)(phone)) {
        throw new https_1.HttpsError('invalid-argument', 'Geçerli bir telefon numarası girin.');
    }
    // Honeypot: the plain HTML form has a hidden "website" field humans never fill.
    if (typeof request.data?.website === 'string' && request.data.website.trim()) {
        return { leadId: null, duplicate: false };
    }
    // Optional on this form: spelled properly, never a reason to refuse a request.
    const typedName = sanitizeFreeText(request.data?.fullName, NAME_MAX);
    const fullName = typedName ? (0, person_name_1.tidyName)(typedName) : typedName;
    const note = waitlist
        ? productWaitlistNote(await waitlistProductTitle(waitlist.listingId), waitlist.district)
        : sanitizeFreeText(request.data?.note, NOTE_MAX);
    const ip = clientIpFromRequest(request);
    const robotSuspect = !waitlist && (0, lead_robot_signs_1.isGoogleNetwork)(ip);
    const col = db().collection(exports.CUSTOMER_QUICK_LEADS_COLLECTION);
    // A normal request never disappears into a marked row: it gets its own row
    // and its own follow-up, even with the same number.
    const open = (await col.where('phone', '==', phone).limit(50).get()).docs.filter((doc) => doc.data().status === 'new' && (robotSuspect || doc.data().robotSuspect !== true));
    // Double-tap / retry for the same service: keep one row, fill the gaps only.
    // On the waitlist the same product in the same district is one row.
    const same = open.find((doc) => doc.data().category === category &&
        (!waitlist ||
            (doc.data().listingId === waitlist.listingId && doc.data().district === waitlist.district)));
    if (same) {
        const current = same.data();
        const patch = {};
        if (fullName && !current.fullName)
            patch.fullName = fullName;
        if (note && !current.note)
            patch.note = note;
        if (Object.keys(patch).length > 0)
            await same.ref.update(patch);
        return { leadId: same.id, duplicate: true };
    }
    if (open.length >= exports.MAX_OPEN_LEADS_PER_PHONE) {
        return { leadId: open[0].id, duplicate: true };
    }
    const now = Date.now();
    if (ip) {
        const ipCount = await bumpHourlyCounter(`ip_${hashClientIp(ip)}`, now);
        if (ipCount > exports.IP_LIMIT_PER_HOUR) {
            throw new https_1.HttpsError('resource-exhausted', 'Kısa sürede çok fazla talep gönderildi. Lütfen biraz sonra tekrar deneyin.');
        }
    }
    const globalCount = await bumpHourlyCounter('global', now);
    const alertsSuppressed = globalCount > exports.GLOBAL_ALERT_LIMIT_PER_HOUR;
    const attribution = (0, provider_quick_lead_1.sanitizeAttribution)(request.data?.attribution);
    // An usta applying through the customer form: the row stays here (flagged,
    // never auto-followed-up as a customer) and is copied to the usta list.
    const providerIntent = !waitlist && detectProviderIntent(note, fullName);
    const ref = await col.add({
        category,
        phone,
        status: 'new',
        ...(waitlist
            ? { source: exports.PRODUCT_WAITLIST_SOURCE, district: waitlist.district, listingId: waitlist.listingId }
            : {}),
        ...(fullName ? { fullName } : {}),
        ...(note ? { note } : {}),
        ...(attribution ? { attribution } : {}),
        ...(alertsSuppressed ? { alertSuppressed: true } : {}),
        ...(providerIntent ? { providerIntent: true } : {}),
        ...(robotSuspect ? { robotSuspect: true } : {}),
        createdAt: new Date(now),
    });
    if (providerIntent) {
        // The usta alert replaces the "Yeni müşteri talebi" alert.
        await forwardToProviderLeads({
            customerLeadId: ref.id,
            phone,
            fullName,
            category,
            attribution,
            alert: !alertsSuppressed,
        });
    }
    else if (!alertsSuppressed) {
        // A waitlist row is not a "call before it cools" request: it waits in the CRM list.
        if (!waitlist) {
            await Promise.all([
                emailTeam(buildCustomerLeadAlertEmail({ category, attribution, robotSuspect })),
                robotSuspect
                    ? pushTeam(ref.id, category, 'Robot olabilir, kontrol edin')
                    : pushTeam(ref.id, category),
            ]);
        }
    }
    if (alertsSuppressed && globalCount === exports.GLOBAL_ALERT_LIMIT_PER_HOUR + 1) {
        await emailTeam(buildCustomerLeadFloodEmail(exports.GLOBAL_ALERT_LIMIT_PER_HOUR));
    }
    return { leadId: ref.id, duplicate: false, ...(providerIntent ? { providerIntent: true } : {}) };
}
// Public endpoint: maxInstances bounds the cost of a flood. In both regions
// since 2026-12-19: the product page calls the European copy like its other
// callables, /go/halletsin and the app keep calling us-central1.
exports.submitCustomerQuickLead = (0, https_1.onCall)({ region: callable_regions_1.PRODUCT_PAGE_CALLABLE_REGIONS, secrets: [...notification_secrets_1.NOTIFICATION_EMAIL_SECRETS], maxInstances: 5 }, submitCustomerQuickLeadHandler);
