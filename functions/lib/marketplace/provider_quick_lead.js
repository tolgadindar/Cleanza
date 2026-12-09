"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.submitProviderQuickLead = exports.EXPERIENCE_BANDS = exports.PROVIDER_LEAD_MAX_TRADES = exports.DEFAULT_LEAD_ALERT_EMAIL = exports.PROVIDER_QUICK_LEADS_COLLECTION = void 0;
exports.sanitizeTrades = sanitizeTrades;
exports.sanitizeExperienceBand = sanitizeExperienceBand;
exports.sanitizeAttribution = sanitizeAttribution;
exports.buildLeadAlertEmail = buildLeadAlertEmail;
exports.resolveLeadAlertRecipient = resolveLeadAlertRecipient;
exports.alertTeamOfNewLead = alertTeamOfNewLead;
exports.submitProviderQuickLeadHandler = submitProviderQuickLeadHandler;
/**
 * Anonymous, no-signup "I want to apply" lead capture for the Usta ad
 * funnel — ad click -> name + phone only -> lands in the CRM "Ustalar" tab
 * for a human to WhatsApp and collect documents manually. Deliberately NOT
 * the full provider registration/interview flow (lib/screens/
 * provider_interview_screen.dart) — this is the pre-funnel step that feeds
 * into it once staff makes contact.
 *
 * 2026-10-03 (ads went live): usta supply is scarce, so a new lead now
 * (a) alerts the team by email right away — before this, a lead only
 * appeared if someone happened to open the CRM "Ustalar" tab, so ad-driven
 * ustalar could go cold for hours — and (b) stores the campaign attribution
 * (UTM) so cost per usta lead can be measured per campaign.
 */
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const phone_verification_core_1 = require("../identity/phone_verification_core");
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
function sanitizeExperienceBand(raw) {
    return typeof raw === 'string' && exports.EXPERIENCE_BANDS.includes(raw) ? raw : null;
}
const ATTRIBUTION_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'funnel'];
const ATTRIBUTION_VALUE_MAX = 80;
const ALERT_TIMEOUT_MS = 5000;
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
    return Object.keys(out).length > 0 ? out : null;
}
function buildLeadAlertEmail(params) {
    const { fullName, phone, attribution } = params;
    const trades = params.trades ?? [];
    const digits = phone.replace(/\D/g, '');
    const campaign = attribution?.utm_campaign ?? 'bilinmiyor';
    const source = attribution?.utm_source ?? 'bilinmiyor';
    return {
        subject: `Yeni usta başvurusu: ${fullName}`,
        body: [
            'Reklamdan yeni bir usta başvurusu geldi. Soğumadan arayın / WhatsApp\'tan yazın.',
            '',
            `Ad soyad: ${fullName}`,
            `Telefon: ${phone}`,
            `İş kolları: ${trades.length > 0 ? trades.join(', ') : 'belirtmedi'}`,
            `Tecrübe: ${params.experienceBand ? `${params.experienceBand} yıl` : 'belirtmedi'}`,
            `WhatsApp: https://wa.me/${digits}`,
            `Kaynak: ${source} / kampanya: ${campaign}`,
            '',
            'CRM > Ustalar sekmesinde "yeni" durumunda görünür.',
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
            params.trades.length > 0 ? params.trades.join(', ') : '',
            params.experienceBand ? `${params.experienceBand} yıl` : '',
        ].filter(Boolean);
        await Promise.race([
            (0, staff_alert_1.notifyStaffOfEvent)('Yeni usta başvurusu', details.length > 0 ? `${params.fullName} • ${details.join(' • ')}` : params.fullName, { type: 'provider_quick_lead', leadId: params.leadId }),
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
async function submitProviderQuickLeadHandler(request) {
    const fullName = (0, phone_verification_core_1.text)(request.data?.fullName);
    const phone = (0, phone_verification_core_1.normalizePhoneE164)(request.data?.phone);
    if (!fullName || fullName.length > 120) {
        throw new https_1.HttpsError('invalid-argument', 'Lütfen ad soyad girin.');
    }
    if (!phone || !(0, phone_verification_core_1.isValidTurkishMobileE164)(phone)) {
        throw new https_1.HttpsError('invalid-argument', 'Geçerli bir telefon numarası girin.');
    }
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
        if (Object.keys(patch).length > 0)
            await doc.ref.update(patch);
        return { leadId: doc.id, duplicate: true };
    }
    const attribution = sanitizeAttribution(request.data?.attribution);
    const ref = await col.add({
        fullName,
        phone,
        source: 'web_ad',
        status: 'new',
        ...(trades.length > 0 ? { trades } : {}),
        ...(experienceBand ? { experienceBand } : {}),
        ...(attribution ? { attribution } : {}),
        createdAt: new Date(),
    });
    await alertTeamOfNewLead({ leadId: ref.id, fullName, phone, attribution, trades, experienceBand });
    return { leadId: ref.id, duplicate: false };
}
exports.submitProviderQuickLead = (0, https_1.onCall)({ secrets: [...notification_secrets_1.NOTIFICATION_EMAIL_SECRETS] }, submitProviderQuickLeadHandler);
