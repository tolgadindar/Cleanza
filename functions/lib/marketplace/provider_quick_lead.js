"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.submitProviderQuickLead = exports.FORM_SUBMITS_PER_HOUR = exports.EXPERIENCE_BANDS = exports.PROVIDER_LEAD_MAX_TRADES = exports.DEFAULT_LEAD_ALERT_EMAIL = exports.PROVIDER_QUICK_LEADS_COLLECTION = void 0;
exports.sanitizeTrades = sanitizeTrades;
exports.sanitizeLeadCity = sanitizeLeadCity;
exports.sanitizeExperienceBand = sanitizeExperienceBand;
exports.sanitizeAttribution = sanitizeAttribution;
exports.isSellerCallback = isSellerCallback;
exports.sellerTradeLabels = sellerTradeLabels;
exports.buildLeadAlertEmail = buildLeadAlertEmail;
exports.resolveLeadAlertRecipient = resolveLeadAlertRecipient;
exports.alertTeamOfNewLead = alertTeamOfNewLead;
exports.submitProviderQuickLeadHandler = submitProviderQuickLeadHandler;
/**
 * Anonymous "I want to apply" capture for the Usta ad funnel — ad click ->
 * name + phone + e-mail -> lands in the CRM "Ustalar" tab. Since 2026-12-10
 * the same submission also opens the usta account (pending, no password, no
 * session; see identity/provider_form_account.ts), so the person can get in
 * with Google or an SMS code. Interview, documents and approval run later in
 * the app. E-mail stays optional here only because older app builds and cached
 * pages do not send it: without it the lead is saved and no account is opened.
 *
 * 2026-10-03 (ads went live): usta supply is scarce, so a new lead now
 * (a) alerts the team by email right away — before this, a lead only
 * appeared if someone happened to open the CRM "Ustalar" tab, so ad-driven
 * ustalar could go cold for hours — and (b) stores the campaign attribution
 * (UTM) so cost per usta lead can be measured per campaign.
 */
const crypto_1 = require("crypto");
const https_1 = require("firebase-functions/v2/https");
const tr_provinces_1 = require("../admin/tr_provinces");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const phone_verification_core_1 = require("../identity/phone_verification_core");
const phone_otp_1 = require("../identity/phone_otp");
const person_name_1 = require("../identity/person_name");
const provider_form_account_1 = require("../identity/provider_form_account");
const abuse_rate_limit_1 = require("../security/abuse_rate_limit");
const email_provider_1 = require("../notifications/email_provider");
const notification_secrets_1 = require("../notifications/notification_secrets");
const staff_alert_1 = require("../notifications/staff_alert");
const db = () => (0, admin_sdk_1.adminFirestore)();
exports.PROVIDER_QUICK_LEADS_COLLECTION = 'provider_quick_leads';
/** Owner's inbox by default; override with system_settings/providerLeadAlerts.recipientEmail. */
exports.DEFAULT_LEAD_ALERT_EMAIL = 'tolgaadindaar3535@gmail.com';
/**
 * Trades come from the app's canonical category labels (JobIntakeConfig.
 * mainCategoryLabels). The backend deliberately does NOT keep its own copy of
 * that list — a hand-written allowlist drifted (9 vs 15 labels) and silently
 * dropped trades — so it accepts short, printable labels and bounds the count.
 */
exports.PROVIDER_LEAD_MAX_TRADES = 20;
const TRADE_LABEL_MAX = 40;
exports.EXPERIENCE_BANDS = ['0-2', '3-5', '6-10', '10+'];
/** Keeps short printable labels, deduplicated, in the order given, capped. */
function sanitizeTrades(raw) {
    if (!Array.isArray(raw))
        return [];
    const seen = new Set();
    const out = [];
    for (const value of raw) {
        if (typeof value !== 'string')
            continue;
        const label = value.replace(/[^\p{L}\p{N} /\-.]/gu, '').trim().slice(0, TRADE_LABEL_MAX);
        if (!label || seen.has(label))
            continue;
        seen.add(label);
        out.push(label);
        if (out.length >= exports.PROVIDER_LEAD_MAX_TRADES)
            break;
    }
    return out;
}
/**
 * The applicant's province (2026-12-21: sellers are collected from all of
 * Türkiye, so staff must see where an applicant is). Only one of the 81 names
 * is kept; anything else is dropped, never stored as free text.
 */
function sanitizeLeadCity(raw) {
    return (0, tr_provinces_1.canonicalProvince)(raw);
}
function sanitizeExperienceBand(raw) {
    return typeof raw === 'string' && exports.EXPERIENCE_BANDS.includes(raw) ? raw : null;
}
const ATTRIBUTION_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'funnel'];
const ATTRIBUTION_VALUE_MAX = 80;
/**
 * Google Ads click ids, so a paid job can later be uploaded to Google as an
 * offline sale. Case-sensitive and useless if altered: kept whole or dropped.
 */
const CLICK_ID_KEYS = ['gclid', 'gbraid', 'wbraid'];
const CLICK_ID_PATTERN = /^[A-Za-z0-9_-]{1,512}$/;
const ALERT_TIMEOUT_MS = 5000;
const ACCOUNT_OUTCOME_NOTES = {
    created: 'Hesap: açıldı, onay bekliyor.',
    linked: 'Hesap: bu telefon ya da e-postayla zaten bir usta hesabı vardı, başvuru ona bağlandı.',
    needs_staff: 'Hesap: açılmadı. Bu telefon ya da e-posta usta olmayan bir hesaba ait, kişiyle görüşün.',
    not_opened: 'Hesap: açılamadı. Kişiyle görüşün.',
};
/** Per-caller ceiling on submissions that can open an account. */
exports.FORM_SUBMITS_PER_HOUR = 10;
/** Keeps only known, short, printable attribution fields from client input. */
function sanitizeAttribution(raw) {
    if (!raw || typeof raw !== 'object')
        return null;
    const out = {};
    for (const key of ATTRIBUTION_KEYS) {
        const value = raw[key];
        if (typeof value !== 'string')
            continue;
        const cleaned = value.replace(/[^\p{L}\p{N}_\-. ]/gu, '').trim().slice(0, ATTRIBUTION_VALUE_MAX);
        if (cleaned)
            out[key] = cleaned;
    }
    for (const key of CLICK_ID_KEYS) {
        const value = raw[key];
        if (typeof value === 'string' && CLICK_ID_PATTERN.test(value))
            out[key] = value;
    }
    // Only next to a click id: the visitor had already allowed ad measurement
    // when the form was sent. An upload to Google may use these rows only.
    if (CLICK_ID_KEYS.some((key) => out[key]) && raw.ad_consent === 'yes') {
        out.ad_consent = 'yes';
    }
    return Object.keys(out).length > 0 ? out : null;
}
function isSellerCallback(attribution) {
    return attribution?.funnel === 'satici_html' &&
        ['usta_urun_montaj', 'satici_firma'].includes(attribution.utm_campaign);
}
const SELLER_TRADE_LABEL = 'Ürün satışı ve montajı';
function sellerTradeLabels(value) {
    const trades = Array.isArray(value) ? value : [];
    return trades.includes(SELLER_TRADE_LABEL) ? null : [...trades, SELLER_TRADE_LABEL];
}
function buildLeadAlertEmail(params) {
    const { fullName, phone, attribution } = params;
    const trades = params.trades ?? [];
    const digits = phone.replace(/\D/g, '');
    const campaign = attribution?.utm_campaign ?? 'bilinmiyor';
    const source = attribution?.utm_source ?? 'bilinmiyor';
    const seller = isSellerCallback(attribution);
    return {
        subject: `${seller ? 'Yeni satıcı başvurusu' : 'Yeni usta başvurusu'}: ${fullName}`,
        body: [
            seller ? 'Yeni bir ürün ve montaj satıcısı ön başvuru bıraktı.' :
                'Reklamdan yeni bir usta başvurusu geldi. İlk aramayı Elif yapar.',
            '',
            `Ad soyad: ${fullName}`,
            `Telefon: ${phone}`,
            `İl: ${params.city || 'belirtmedi'}`,
            `E-posta: ${params.email || 'yazmadı'}`,
            `İş kolları: ${trades.length > 0 ? trades.join(', ') : 'belirtmedi'}`,
            `Tecrübe: ${params.experienceBand ? `${params.experienceBand} yıl` : 'belirtmedi'}`,
            `WhatsApp: https://wa.me/${digits}`,
            `Kaynak: ${source} / kampanya: ${campaign}`,
            ...(params.accountOutcome ? ['', ACCOUNT_OUTCOME_NOTES[params.accountOutcome]] : []),
            '',
            seller ? 'CRM > Ustalar > Hızlı Başvurular (Reklam)' : 'CRM > Ustalar sekmesinde görünür.',
        ].join('\n'),
    };
}
/** Shared by every ad-funnel lead alert (usta + müşteri "Cleanza Halletsin"). */
async function resolveLeadAlertRecipient() {
    try {
        const snap = await db().collection('system_settings').doc('providerLeadAlerts').get();
        const configured = String(snap.data()?.recipientEmail ?? '').trim();
        return configured || exports.DEFAULT_LEAD_ALERT_EMAIL;
    }
    catch {
        return exports.DEFAULT_LEAD_ALERT_EMAIL;
    }
}
async function emailTeamOfNewLead(params) {
    try {
        const toEmail = await resolveLeadAlertRecipient();
        const { subject, body } = buildLeadAlertEmail(params);
        const result = await Promise.race([
            (0, email_provider_1.sendEmailNotification)({ toEmail, subject, body }),
            new Promise((resolve) => setTimeout(() => resolve(null), ALERT_TIMEOUT_MS)),
        ]);
        // Anything other than 'sent' (timeout, failed, config_missing) is logged
        // so a silent alert outage is visible in Cloud Logging; the lead itself
        // is already saved and appears in the CRM either way.
        if (!result || result.status !== 'sent') {
            console.error('PROVIDER_QUICK_LEAD_ALERT_NOT_SENT', {
                status: result ? result.status : 'timeout',
            });
        }
    }
    catch (error) {
        console.error('PROVIDER_QUICK_LEAD_ALERT_ERROR', {
            message: error instanceof Error ? error.message : String(error),
        });
    }
}
/**
 * Push to every active CRM staff device via the same owner as the new-job and
 * new-signup alerts (staff_alert.ts). Added 2026-10-03: the email channel above
 * was silently dead in production (EMAIL_PROVIDER secret is not 'smtp' ->
 * `config_missing`), so a lead appeared only in the CRM list and nobody was
 * told. Push does not depend on the SMTP secrets.
 */
async function pushTeamOfNewLead(params) {
    try {
        const details = [
            params.city ?? '',
            params.trades.length > 0 ? params.trades.join(', ') : '',
            params.experienceBand ? `${params.experienceBand} yıl` : '',
        ].filter(Boolean);
        await Promise.race([
            isSellerCallback(params.attribution ?? null) ? (0, staff_alert_1.notifyStaffOfEvent)('Yeni satıcı başvurusu', 'CRM > Ustalar > Hızlı Başvurular (Reklam)', { type: 'provider_quick_lead', leadKind: 'seller', leadId: params.leadId }) : (0, staff_alert_1.notifyStaffOfEvent)('Yeni usta başvurusu', details.length > 0 ? `${params.fullName} • ${details.join(' • ')}` : params.fullName, { type: 'provider_quick_lead', leadId: params.leadId }),
            new Promise((resolve) => setTimeout(resolve, ALERT_TIMEOUT_MS)),
        ]);
    }
    catch (error) {
        console.error('PROVIDER_QUICK_LEAD_PUSH_ERROR', {
            message: error instanceof Error ? error.message : String(error),
        });
    }
}
/**
 * Never throws and never delays the applicant more than ALERT_TIMEOUT_MS.
 * Also used by customer_quick_lead.ts for ustas who used the customer form.
 */
async function alertTeamOfNewLead(params) {
    await Promise.all([emailTeamOfNewLead(params), pushTeamOfNewLead(params)]);
}
/**
 * Opens (or links) the account and records it on the lead. Never throws: the
 * application is already saved and a failed account must not lose it.
 */
async function openAccountForLead(ref, input) {
    try {
        const result = await (0, provider_form_account_1.openProviderAccountForLead)(input);
        if (Object.keys(result.leadPatch).length > 0)
            await ref.update(result.leadPatch);
        return result.outcome;
    }
    catch (error) {
        console.error('PROVIDER_QUICK_LEAD_ACCOUNT_FAILED', {
            leadId: input.leadId,
            message: error instanceof Error ? error.message : String(error),
        });
        return 'not_opened';
    }
}
/** SMS with the personal sign-up link; does nothing until staff switch it on. */
async function sendSignupLinkSms(leadId) {
    // Loaded here: that module reads this one's collection name.
    const { queueSignupSmsForApplication } = await Promise.resolve().then(() => __importStar(require('../identity/provider_signup_sms')));
    await queueSignupSmsForApplication(leadId);
}
function callerKey(request) {
    const ip = String(request.rawRequest?.ip ?? 'unknown');
    return (0, crypto_1.createHash)('sha256').update(ip).digest('hex').slice(0, 32);
}
async function saveSellerCallback(fullName, phone, attribution, city) {
    const col = db().collection(exports.PROVIDER_QUICK_LEADS_COLLECTION);
    const newRef = col.doc();
    const now = new Date();
    const trades = [SELLER_TRADE_LABEL];
    const sellerData = { sellerApplicationAt: now, sellerAttribution: attribution };
    const result = await db().runTransaction(async (tx) => {
        const existing = await tx.get(col.where('phone', '==', phone).limit(1));
        const old = existing.docs[0];
        if (old) {
            const taggedTrades = sellerTradeLabels(old.get('trades'));
            if (old.get('sellerApplicationAt')) {
                if (taggedTrades)
                    tx.update(old.ref, { trades: taggedTrades });
                return { leadId: old.id, duplicate: true };
            }
            tx.update(old.ref, { ...sellerData, ...(taggedTrades ? { trades: taggedTrades } : {}),
                ...(city && !old.get('city') ? { city } : {}) });
            return { leadId: old.id, duplicate: false };
        }
        tx.create(newRef, {
            fullName, phone, trades, attribution, ...sellerData,
            ...(city ? { city } : {}),
            source: 'web_ad', status: 'new', createdAt: now,
        });
        return { leadId: newRef.id, duplicate: false };
    });
    if (!result.duplicate) {
        await alertTeamOfNewLead({ leadId: result.leadId, fullName, phone, attribution, trades, experienceBand: null, city });
    }
    return result;
}
async function submitProviderQuickLeadHandler(request) {
    const fullName = (0, person_name_1.tidyName)((0, phone_verification_core_1.text)(request.data?.fullName));
    const phone = (0, phone_verification_core_1.normalizePhoneE164)(request.data?.phone);
    if (!fullName || fullName.length > 120) {
        throw new https_1.HttpsError('invalid-argument', 'Lütfen ad soyad girin.');
    }
    if (!phone || !(0, phone_verification_core_1.isValidTurkishMobileE164)(phone)) {
        throw new https_1.HttpsError('invalid-argument', 'Geçerli bir telefon numarası girin.');
    }
    const attribution = sanitizeAttribution(request.data?.attribution);
    const city = sanitizeLeadCity(request.data?.city);
    if (attribution && isSellerCallback(attribution)) {
        await (0, abuse_rate_limit_1.assertUserRateLimit)({
            subjectId: callerKey(request), action: 'providerQuickLead',
            maxAttempts: exports.FORM_SUBMITS_PER_HOUR, windowSeconds: 3600,
        });
        if (!(0, person_name_1.looksLikeBusinessName)(fullName) && (0, person_name_1.personNameProblem)(fullName)) {
            throw new https_1.HttpsError('invalid-argument', person_name_1.REAL_NAME_MESSAGE);
        }
        return saveSellerCallback(fullName, phone, attribution, city);
    }
    // This form opens an account, so it asks for a first and last name.
    if ((0, person_name_1.personNameProblem)(fullName))
        throw new https_1.HttpsError('invalid-argument', person_name_1.REAL_NAME_MESSAGE);
    const typedEmail = (0, phone_verification_core_1.text)(request.data?.email);
    const email = (0, provider_form_account_1.normalizeEmail)(typedEmail);
    if (typedEmail && !email) {
        throw new https_1.HttpsError('invalid-argument', 'Geçerli bir e-posta adresi girin.');
    }
    if (email) {
        await (0, abuse_rate_limit_1.assertUserRateLimit)({
            subjectId: callerKey(request),
            action: 'providerQuickLead',
            maxAttempts: exports.FORM_SUBMITS_PER_HOUR,
            windowSeconds: 3600,
        });
    }
    const accountName = (0, phone_otp_1.sanitizeDisplayName)(fullName);
    const col = db().collection(exports.PROVIDER_QUICK_LEADS_COLLECTION);
    // Same number applying again (double-tap, retry) just touches the
    // existing lead instead of spamming the CRM list with duplicates.
    const trades = sanitizeTrades(request.data?.trades);
    const experienceBand = sanitizeExperienceBand(request.data?.experienceBand);
    const existing = await col.where('phone', '==', phone).limit(1).get();
    if (!existing.empty) {
        // A returning applicant may now provide the trade/experience they left
        // out the first time — fill the gaps, never overwrite what is there.
        const doc = existing.docs[0];
        const current = doc.data();
        const patch = {};
        if (trades.length > 0 && !(Array.isArray(current.trades) && current.trades.length > 0)) {
            patch.trades = trades;
        }
        if (experienceBand && !current.experienceBand)
            patch.experienceBand = experienceBand;
        if (email && !current.email)
            patch.email = email;
        if (city && !current.city)
            patch.city = city;
        if (Object.keys(patch).length > 0)
            await doc.ref.update(patch);
        if (!email)
            return { leadId: doc.id, duplicate: true };
        // An older application that now has an e-mail gets its account here.
        const outcome = current.registeredUid
            ? 'linked'
            : await openAccountForLead(doc.ref, {
                leadId: doc.id,
                fullName: accountName,
                phone,
                email,
                trades,
            });
        await sendSignupLinkSms(doc.id);
        return { leadId: doc.id, duplicate: true, accountReady: outcome !== 'not_opened' };
    }
    const ref = await col.add({
        fullName,
        phone,
        source: 'web_ad',
        status: 'new',
        ...(email ? { email } : {}),
        ...(trades.length > 0 ? { trades } : {}),
        ...(experienceBand ? { experienceBand } : {}),
        ...(city ? { city } : {}),
        ...(attribution ? { attribution } : {}),
        createdAt: new Date(),
    });
    const accountOutcome = email
        ? await openAccountForLead(ref, { leadId: ref.id, fullName: accountName, phone, email, trades })
        : undefined;
    await sendSignupLinkSms(ref.id);
    await alertTeamOfNewLead({
        leadId: ref.id,
        fullName,
        phone,
        attribution,
        trades,
        experienceBand,
        email,
        city,
        accountOutcome,
    });
    // The answer is the same for a new and an existing account, so the form does
    // not reveal which phone numbers or addresses are registered.
    return {
        leadId: ref.id,
        duplicate: false,
        ...(accountOutcome ? { accountReady: accountOutcome !== 'not_opened' } : {}),
    };
}
exports.submitProviderQuickLead = (0, https_1.onCall)({ secrets: [...notification_secrets_1.NOTIFICATION_EMAIL_SECRETS, ...notification_secrets_1.NOTIFICATION_SMS_SECRETS] }, submitProviderQuickLeadHandler);
