"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordUstaFollowUp = exports.listUstaFollowUps = exports.FOLLOW_UP_RESULTS = exports.UNREACHABLE_MIN_DAYS = exports.UNREACHABLE_TRIES = exports.MAX_CONTACTS_PER_WEEK = exports.MONTHLY_GAP_DAYS = exports.CONTACT_GAPS_DAYS = exports.AUTOMATION_DAYS = void 0;
exports.followUpNeed = followUpNeed;
exports.nextContactDay = nextContactDay;
exports.isUnreachable = isUnreachable;
exports.followUpMessage = followUpMessage;
exports.buildFollowUpList = buildFollowUpList;
exports.readContacts = readContacts;
exports.listUstaFollowUpsHandler = listUstaFollowUpsHandler;
exports.recordUstaFollowUpHandler = recordUstaFollowUpHandler;
/**
 * "Bugün kime ulaşalım": the team's daily list of ustas who are stuck before
 * they can work, and the one record of who reached them when.
 *
 * It sends nothing. Staff write or call, then mark the result; the next date
 * follows from that. Covers sign-up, documents and tax/IBAN. Missing or old
 * prices are in the price list (fixed_price_catalog.ts), ad applications
 * without an account in "Hızlı Başvurular".
 *
 * Contacts live in the server-only `ustaFollowUps/{uid}`; "yazmayın" is the same
 * `users.outreachOptOut` every other sender obeys.
 */
const https_1 = require("firebase-functions/v2/https");
const staff_permissions_1 = require("../admin/staff_permissions");
const tr_provinces_1 = require("../admin/tr_provinces");
const phone_verification_core_1 = require("../identity/phone_verification_core");
const provider_finance_private_1 = require("../payments/provider_finance_private");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const fixed_price_stats_1 = require("./fixed_price_stats");
const provider_lead_follow_up_1 = require("./provider_lead_follow_up");
const provider_outreach_1 = require("./provider_outreach");
const query_pages_1 = require("./query_pages");
const db = () => (0, admin_sdk_1.adminFirestore)();
const DAY_MS = 24 * 3600000;
const ISTANBUL_OFFSET_MS = 3 * 3600000; // Türkiye: UTC+3 all year
/** SMS, reminders and Elif work on a new sign-up until the day-8 stop. */
exports.AUTOMATION_DAYS = 8;
/** Days to wait after the 1st, 2nd... contact without progress; then once a month. */
exports.CONTACT_GAPS_DAYS = [1, 2, 4, 7];
exports.MONTHLY_GAP_DAYS = 30;
exports.MAX_CONTACTS_PER_WEEK = 2;
/** Tries without an answer before a record may be proposed for clean-up. */
exports.UNREACHABLE_TRIES = 3;
exports.UNREACHABLE_MIN_DAYS = 14;
exports.FOLLOW_UP_RESULTS = ['written', 'no_answer', 'talked', 'stop'];
/** The one thing this usta has to do next; null when it is our turn or nothing is missing. */
function followUpNeed(user, finance) {
    if (user.userType !== 'provider' || user.isTestAccount === true || user.isTestData === true)
        return null;
    if ((0, provider_outreach_1.isProviderBlocked)(user) || user.duplicateOfUid)
        return null;
    if (!(0, provider_outreach_1.isProviderApproved)(user)) {
        if ((0, provider_outreach_1.missingInterview)(user))
            return { step: 'trade', missing: [], rejected: false };
        const docs = user.verificationDocuments ?? {};
        const missing = (0, provider_outreach_1.missingRequiredDocs)(user);
        if (missing.length === 0)
            return null; // staff review
        return { step: 'documents', missing: missing.map((d) => d.label), rejected: missing.some((d) => docs[d.id]) };
    }
    if ((0, provider_finance_private_1.isApprovedFinanceProfile)(finance))
        return null;
    const rejected = finance.reviewStatus === 'rejected';
    if ((0, provider_finance_private_1.isCompleteFinanceProfile)(finance) && !rejected)
        return null; // accounting's turn
    return { step: 'finance', missing: [], rejected };
}
const istanbulDay = (ms) => Math.floor((ms + ISTANBUL_OFFSET_MS) / DAY_MS);
/**
 * First Istanbul day on which the team may contact this usta again.
 * `automaticAt`: when a cron, Elif or the price list last reached them.
 */
function nextContactDay(input) {
    const { createdAtMs, need, contacts, automaticAt } = input;
    const all = [...contacts.map((c) => c.at), ...automaticAt].sort((a, b) => b - a);
    // An approved usta is past the sign-up reminders.
    let day = need.step === 'finance' ? 0 : istanbulDay(createdAtMs) + exports.AUTOMATION_DAYS;
    const thisStep = contacts.filter((c) => c.step === need.step);
    if (thisStep.length > 0) {
        const gap = exports.CONTACT_GAPS_DAYS[thisStep.length - 1] ?? exports.MONTHLY_GAP_DAYS;
        day = Math.max(day, istanbulDay(Math.max(...thisStep.map((c) => c.at))) + gap);
    }
    if (all.length > 0)
        day = Math.max(day, istanbulDay(all[0]) + 1);
    // The weekly limit counts every channel.
    if (all.length >= exports.MAX_CONTACTS_PER_WEEK)
        day = Math.max(day, istanbulDay(all[exports.MAX_CONTACTS_PER_WEEK - 1]) + 7);
    return day;
}
/** Three tries without an answer since the last talk, both written and by phone, over two weeks. */
function isUnreachable(contacts, nowMs) {
    const talked = Math.max(0, ...contacts.filter((c) => c.result === 'talked').map((c) => c.at));
    const tries = contacts.filter((c) => c.at > talked && c.result !== 'talked');
    return (tries.length >= exports.UNREACHABLE_TRIES &&
        tries.some((c) => c.result === 'written') &&
        tries.some((c) => c.result === 'no_answer') &&
        nowMs - Math.min(...tries.map((c) => c.at)) >= exports.UNREACHABLE_MIN_DAYS * DAY_MS);
}
const PROVIDER_LINK = 'https://cleanza-app-35ca2.web.app/?utm_source=whatsapp&utm_medium=crm&utm_campaign=usta_takip';
/** The text staff send; documents and account numbers are asked for in the app only. */
function followUpMessage(name, need) {
    const first = /[@\d]/.test(name) || name === 'İsimsiz usta' ? '' : ` ${name.split(/\s+/)[0]}`;
    const hello = `Merhaba${first} Usta, Cleanza'dan yazıyoruz.`;
    const list = need.missing.join(', ');
    const ask = {
        trade: 'Hesabın açık ama hangi işleri yaptığın ve ilin eksik. Uygulamaya girip ikisini seçersen kaydın ilerler.',
        documents: need.rejected
            ? `Yüklediğin belgelerden bazıları onaylanmadı ya da eksik: ${list}. Uygulamada "Belgelerimi Yükle" bölümünden yeniden yükler misin?`
            : `Başvurunu inceleyebilmemiz için şu belgeler eksik: ${list}. Uygulamada "Belgelerimi Yükle" bölümünden yükleyebilirsin.`,
        finance: need.rejected
            ? 'Vergi ve IBAN bilgilerin onaylanmadı. Uygulamadan kontrol edip yeniden gönderir misin?'
            : 'Hesabın onaylı. Ödeme alabilmen için uygulamada vergi ve IBAN bilgilerini tamamlaman gerekiyor.',
    }[need.step];
    const safety = need.step === 'trade' ? '' : '\n\nGüvenliğin için bu bilgileri buradan gönderme, yalnız uygulamaya gir.';
    return `${hello}\n\n${ask}\n${PROVIDER_LINK}${safety}\n\nTakıldığın yeri buraya yazabilirsin. Mesaj istemiyorsan "yazmayın" demen yeterli.`;
}
const nameKey = (name) => name.toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim();
const STEP_ORDER = { finance: 0, documents: 1, trade: 2 };
/** Everybody who is stuck: due first, closest to working first, then the longest without contact. */
function buildFollowUpList(sources, nowMs) {
    const approvedNames = new Map();
    for (const { uid, user } of sources) {
        if (!(0, provider_outreach_1.isProviderApproved)(user))
            continue;
        const key = nameKey((0, provider_lead_follow_up_1.displayNameOf)(user));
        approvedNames.set(key, [...(approvedNames.get(key) ?? []), uid]);
    }
    const rows = [];
    for (const { uid, user, finance, contacts, priceContactAtMs } of sources) {
        if (user.outreachOptOut === true)
            continue;
        const need = followUpNeed(user, finance);
        if (!need)
            continue;
        const name = (0, provider_lead_follow_up_1.displayNameOf)(user);
        const createdAtMs = (0, provider_lead_follow_up_1.millisOf)(user.createdAt) ?? 0;
        const calls = (user.outreachCalls ?? [])
            .filter((c) => c.outcome !== 'not_placed')
            .map((c) => (0, provider_lead_follow_up_1.millisOf)(c.at));
        const automaticAt = [
            ...calls,
            (0, provider_lead_follow_up_1.millisOf)(user.lastOnboardingReminderAt),
            (0, provider_lead_follow_up_1.millisOf)(user.documentNudgeSmsAt),
            priceContactAtMs,
        ].filter((at) => at != null);
        const nextDay = nextContactDay({ createdAtMs, need, contacts, automaticAt });
        const last = [...contacts].sort((a, b) => b.at - a.at)[0];
        rows.push({
            providerId: uid,
            name,
            phone: (0, phone_verification_core_1.normalizePhoneE164)(user.phoneNumberE164 ?? user.phoneNumber) ?? '',
            email: String(user.email ?? ''),
            city: (0, tr_provinces_1.canonicalProvince)(user.serviceCity) ?? (0, tr_provinces_1.canonicalProvince)(user.city) ?? '',
            step: need.step,
            missing: need.missing,
            rejected: need.rejected,
            createdAtMs,
            contactCount: contacts.length,
            lastContactAtMs: last?.at ?? null,
            lastResult: last?.result ?? null,
            due: nextDay <= istanbulDay(nowMs),
            nextContactAtMs: nextDay * DAY_MS - ISTANBUL_OFFSET_MS,
            unreachable: isUnreachable(contacts, nowMs),
            sameNameApproved: (approvedNames.get(nameKey(name)) ?? []).some((other) => other !== uid),
            message: followUpMessage(name, need),
        });
    }
    return rows.sort((a, b) => Number(b.due) - Number(a.due) ||
        (a.due ? 0 : a.nextContactAtMs - b.nextContactAtMs) ||
        STEP_ORDER[a.step] - STEP_ORDER[b.step] ||
        (a.lastContactAtMs ?? 0) - (b.lastContactAtMs ?? 0) ||
        b.createdAtMs - a.createdAtMs);
}
function readContacts(raw) {
    return (raw ?? []).map((c) => ({
        at: (0, provider_lead_follow_up_1.millisOf)(c.at) ?? 0,
        result: c.result,
        step: c.step,
    }));
}
// ---------------------------------------------------------------- I/O below
async function staffOf(request) {
    const staff = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(staff, 'providers.review');
    return staff;
}
async function listUstaFollowUpsHandler(request) {
    await staffOf(request);
    const [users, finance, followUps, priceStats, staff] = await Promise.all([
        (0, query_pages_1.allDocs)(db().collection('users').where('userType', '==', 'provider')),
        db().collection('providerFinancePrivate').get(),
        db().collection('ustaFollowUps').get(),
        db().collection(fixed_price_stats_1.PRICE_STATS).get(),
        db().collection('staff').get(),
    ]);
    const byId = (snap) => new Map(snap.docs.map((d) => [d.id, d.data()]));
    const financeById = byId(finance);
    const followUpById = byId(followUps);
    const priceById = byId(priceStats);
    const staffIds = new Set(staff.docs.map((d) => d.id));
    const sources = users
        .filter((d) => !staffIds.has(d.id))
        .map((d) => ({
        uid: d.id,
        user: d.data(),
        finance: financeById.get(d.id) ?? {},
        contacts: readContacts(followUpById.get(d.id)?.contacts),
        priceContactAtMs: (0, provider_lead_follow_up_1.millisOf)(priceById.get(d.id)?.contactedAt),
    }));
    return { ustas: buildFollowUpList(sources, Date.now()) };
}
/** Notes one contact staff made themselves. */
async function recordUstaFollowUpHandler(request) {
    const staff = await staffOf(request);
    const providerId = String(request.data?.providerId ?? '').trim();
    const result = exports.FOLLOW_UP_RESULTS.find((r) => r === request.data?.result);
    if (!providerId || providerId.includes('/') || !result) {
        throw new https_1.HttpsError('invalid-argument', 'Usta ve sonuç gerekli.');
    }
    const userRef = db().collection('users').doc(providerId);
    const followUpRef = db().collection('ustaFollowUps').doc(providerId);
    const financeRef = db().collection('providerFinancePrivate').doc(providerId);
    const now = new Date();
    await db().runTransaction(async (tx) => {
        const user = (await tx.get(userRef)).data();
        const need = user ? followUpNeed(user, ((await tx.get(financeRef)).data() ?? {})) : null;
        if (!need)
            throw new https_1.HttpsError('failed-precondition', 'Bu ustanın eksiği kalmamış. Listeyi yenileyin.');
        tx.set(followUpRef, {
            providerId,
            contacts: (0, admin_sdk_1.adminFieldValue)().arrayUnion({ at: now, result, step: need.step, staffId: staff.uid }),
            updatedAt: now,
        }, { merge: true });
        // Approved ustas may be on the price list too: it pauses after a contact.
        if (need.step === 'finance') {
            tx.set(db().collection(fixed_price_stats_1.PRICE_STATS).doc(providerId), { contactedAt: now, contactedBy: staff.uid }, { merge: true });
        }
        // The onboarding cron reads `staffContactAt`, so Elif does not ring the same day.
        tx.update(userRef, {
            staffContactAt: now,
            ...(result === 'stop' ? { outreachOptOut: true, outreachOptOutAt: now, outreachOptOutBy: staff.uid } : {}),
        });
    });
    console.log('USTA_FOLLOW_UP_RECORDED', { providerId, result });
    return { ok: true };
}
exports.listUstaFollowUps = (0, https_1.onCall)({ enforceAppCheck: true }, listUstaFollowUpsHandler);
exports.recordUstaFollowUp = (0, https_1.onCall)({ enforceAppCheck: true }, recordUstaFollowUpHandler);
