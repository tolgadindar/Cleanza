"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordSellerProspectOutcome = exports.listSellerProspectQueue = exports.everLinked = exports.everHot = exports.MAX_TOTAL_TRIES = exports.NOT_SUITABLE_REASONS = exports.DECLINE_REASONS = exports.STAFF_OUTCOMES = void 0;
exports.touchTimes = touchTimes;
exports.unansweredTries = unansweredTries;
exports.queueBucketOf = queueBucketOf;
exports.linkPhoneOf = linkPhoneOf;
exports.parseOutcomeInput = parseOutcomeInput;
exports.nextStateAfter = nextStateAfter;
exports.applicationPhones = applicationPhones;
exports.buildSellerQueue = buildSellerQueue;
exports.smsTargetOf = smsTargetOf;
exports.recordOutcome = recordOutcome;
/**
 * The sales caller's work list for seller-firm prospects (owner, 2026-12-12:
 * "Olumlu olanlara ablam geri dönüş yapacak ve onlara sistemi anlatacak").
 *
 * Elif's opening call fills `seller_prospects` (seller_prospect_outreach.ts).
 * A person then works the firms from CRM > Satıcı Adayları, in this order:
 *   hot     Elif's "yes, call me" (and older SMS yeses, landlines that said yes)
 *   recall  a time the firm gave (or a link follow-up), now due
 *   warm    Elif could not get through, the firm hung up mid-pitch, or our
 *           own earlier call went unanswered
 *   cold    not called yet
 * A firm that said no, "don't call", or is not a seller never appears. A firm
 * is touched at most twice a day (Elif included) and never twice within two
 * hours; after four unanswered tries in all it is closed.
 *
 * Staff record one outcome per call. "Link" sends the approved SMS once, to a
 * mobile number, within SMS hours: the firm's listed number when that is a
 * mobile, or the mobile the firm gave on the call (`linkPhone`; four in five
 * listed numbers are landlines). Both callables need `seller_prospects.work`.
 */
const https_1 = require("firebase-functions/v2/https");
const staff_permissions_1 = require("../admin/staff_permissions");
const phone_verification_core_1 = require("../identity/phone_verification_core");
const provider_form_account_1 = require("../identity/provider_form_account");
const notification_secrets_1 = require("../notifications/notification_secrets");
const sms_provider_1 = require("../notifications/sms_provider");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const provider_document_nudge_1 = require("./provider_document_nudge");
const seller_prospect_outreach_1 = require("./seller_prospect_outreach");
const db = () => (0, admin_sdk_1.adminFirestore)();
exports.STAFF_OUTCOMES = ['no_answer', 'recall', 'interested_link', 'declined', 'do_not_call', 'not_suitable'];
exports.DECLINE_REASONS = ['kategori_yok', 'komisyon', 'ilgisiz', 'guven', 'diger'];
exports.NOT_SUITABLE_REASONS = ['servis', 'yanlis_numara', 'sahis', 'kapanmis', 'diger'];
/** Unanswered tries in all (Elif's and ours) before a firm is closed. */
exports.MAX_TOTAL_TRIES = 4;
const MIN_GAP_MS = 2 * 3600000;
const MAX_TOUCHES_PER_DAY = 2;
/** After a link: look again in two days whether they applied. */
const LINK_FOLLOW_UP_MS = 2 * 24 * 3600000;
const RECALL_EARLY_MS = 15 * 60000;
const QUEUE_LIMIT_PER_BUCKET = 40;
const text = (value) => String(value ?? '').trim();
const plain = (value, max) => text(value)
    .replace(/[\u0000-\u001f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
function millisOf(value) {
    if (value instanceof Date)
        return value.getTime();
    if (typeof value === 'number')
        return value;
    const t = value;
    return t && typeof t.toMillis === 'function' ? t.toMillis() : 0;
}
/** Every time someone rang the firm: Elif's calls and ours. */
function touchTimes(prospect) {
    const ai = (prospect.calls ?? []).map((c) => millisOf(c.at));
    const human = (prospect.humanCalls ?? []).map((c) => millisOf(c.at));
    return [...ai, ...human].filter((t) => t > 0).sort((a, b) => a - b);
}
/** Unanswered tries so far, Elif's and ours. */
function unansweredTries(prospect) {
    const ai = (prospect.calls ?? []).filter((c) => text(c.outcome) === 'not_reached').length;
    const human = (prospect.humanCalls ?? []).filter((c) => text(c.outcome) === 'no_answer').length;
    return ai + human;
}
const HOT_STATES = new Set(['callback', 'consent', 'consent_no_mobile', 'sms_sent', 'sms_failed']);
const WARM_STATES = new Set(['retry', 'unreachable', 'reached', 'human_no_answer']);
/** Where the firm sits in the work list now, or null when it is not to be called now. */
function queueBucketOf(prospect, nowMs) {
    if (prospect.isTestData === true)
        return null;
    const state = text(prospect.state);
    const touches = touchTimes(prospect);
    const last = touches[touches.length - 1] ?? 0;
    const today = (0, seller_prospect_outreach_1.dayKeyOf)(nowMs);
    const todayTouches = touches.filter((t) => (0, seller_prospect_outreach_1.dayKeyOf)(t) === today).length;
    if (state === 'recall' || state === 'link_sent') {
        const due = millisOf(prospect.recallAt);
        return due > 0 && due - RECALL_EARLY_MS <= nowMs ? 'recall' : null;
    }
    // The day's limits apply to everything below.
    if (todayTouches >= MAX_TOUCHES_PER_DAY || (last > 0 && nowMs - last < MIN_GAP_MS))
        return null;
    if (HOT_STATES.has(state))
        return 'hot';
    if (WARM_STATES.has(state))
        return unansweredTries(prospect) >= exports.MAX_TOTAL_TRIES ? null : 'warm';
    if (state === 'new')
        return 'cold';
    return null;
}
/** A mobile typed by the caller ("0532 123 45 67", "+90532..."), as E.164; '' when it is not one. */
function linkPhoneOf(raw) {
    const phone = (0, seller_prospect_outreach_1.prospectPhone)(raw);
    return phone && (0, phone_verification_core_1.isValidTurkishMobileE164)(phone) ? phone : '';
}
function parseOutcomeInput(data, nowMs) {
    const d = (data ?? {});
    const outcome = text(d.outcome);
    if (!exports.STAFF_OUTCOMES.includes(outcome))
        throw new https_1.HttpsError('invalid-argument', 'Geçersiz sonuç.');
    const recallAtMs = Number(d.recallAtMs) || 0;
    if (outcome === 'recall' && (recallAtMs < nowMs - 60000 || recallAtMs > nowMs + 60 * 24 * 3600000)) {
        throw new https_1.HttpsError('invalid-argument', 'Tekrar arama zamanı geçersiz.');
    }
    const reason = text(d.reason);
    if (outcome === 'declined' && !exports.DECLINE_REASONS.includes(reason)) {
        throw new https_1.HttpsError('invalid-argument', 'Neden seçin.');
    }
    if (outcome === 'not_suitable' && !exports.NOT_SUITABLE_REASONS.includes(reason)) {
        throw new https_1.HttpsError('invalid-argument', 'Neden seçin.');
    }
    const typedLinkPhone = outcome === 'interested_link' ? text(d.linkPhone) : '';
    const linkPhone = linkPhoneOf(typedLinkPhone);
    if (typedLinkPhone && !linkPhone) {
        throw new https_1.HttpsError('invalid-argument', 'Cep numarası geçersiz. 05 ile başlayan 11 haneli numarayı yazın.');
    }
    return { outcome, recallAtMs: outcome === 'recall' ? recallAtMs : 0, reason, note: plain(d.note, 500), linkPhone };
}
/** The firm's next state after a person's call. */
function nextStateAfter(prospect, input, nowMs) {
    switch (input.outcome) {
        case 'no_answer': {
            const tries = unansweredTries(prospect) + 1;
            // A hot firm stays hot until the tries run out.
            if (HOT_STATES.has(text(prospect.state)) && tries < exports.MAX_TOTAL_TRIES)
                return { state: text(prospect.state), recallAtMs: 0 };
            return { state: tries >= exports.MAX_TOTAL_TRIES ? 'closed_unreachable' : 'human_no_answer', recallAtMs: 0 };
        }
        case 'recall':
            return { state: 'recall', recallAtMs: input.recallAtMs };
        case 'interested_link':
            return { state: 'link_sent', recallAtMs: nowMs + LINK_FOLLOW_UP_MS };
        case 'declined':
            return { state: 'declined', recallAtMs: 0 };
        case 'do_not_call':
            return { state: 'opted_out', recallAtMs: 0 };
        case 'not_suitable':
            return { state: 'not_suitable', recallAtMs: 0 };
    }
}
/** What the screen shows for one firm. The phone is shown: the caller dials it. */
function rowOf(id, p, bucket) {
    const calls = p.calls ?? [];
    const human = p.humanCalls ?? [];
    const callback = p.callback ?? {};
    const lastHuman = human[human.length - 1];
    return {
        id,
        bucket,
        name: text(p.name),
        category: text(p.category),
        categoryLabel: seller_prospect_outreach_1.SELLER_PROSPECT_CATEGORIES[text(p.category)] ?? text(p.category),
        province: text(p.province),
        district: text(p.district),
        usedGoods: p.usedGoods === true,
        phone: text(p.phone),
        mobile: p.mobile === true,
        web: text(p.web),
        source: text(p.source),
        note: text(p.note),
        linkPhone: text(p.linkPhone),
        state: text(p.state),
        contactName: text(callback.contactName),
        callbackWhen: text(callback.when),
        recallAtMs: millisOf(p.recallAt),
        aiCalls: calls.length,
        humanCalls: human.length,
        lastAiCaseId: text(calls[calls.length - 1]?.caseId),
        lastHumanOutcome: text(lastHuman?.outcome),
        lastHumanNote: text(lastHuman?.note),
        lastTouchMs: touchTimes(p).slice(-1)[0] ?? 0,
    };
}
const BUCKET_ORDER = ['hot', 'recall', 'warm', 'cold'];
const humanOutcomes = (p) => (p.humanCalls ?? []).map((c) => text(c.outcome));
/** Elif's yes (either script) or a person's "interested": the firm was hot at some point. */
const everHot = (p) => HOT_STATES.has(text(p.state)) || !!p.callback || !!p.smsConsent || humanOutcomes(p).includes('interested_link');
exports.everHot = everHot;
const everLinked = (p) => ['link_sent', 'applied'].includes(text(p.state)) || humanOutcomes(p).includes('interested_link');
exports.everLinked = everLinked;
/** The numbers a firm may apply with: the listed one, the mobile it gave, and the one the SMS went to. */
function applicationPhones(p) {
    const smsTo = text(p.sms?.toPhone);
    return [...new Set([text(p.phone), text(p.linkPhone), smsTo].filter(Boolean))];
}
async function hasAccount(p) {
    for (const phone of applicationPhones(p)) {
        if (await (0, provider_form_account_1.findAccount)(phone))
            return true;
    }
    return false;
}
/** A firm we sent the link to that now has an account: it applied. */
async function markApplied(docs, nowMs) {
    let n = 0;
    for (const d of docs) {
        if (text(d.data.state) !== 'link_sent' || !(await hasAccount(d.data)))
            continue;
        await db()
            .collection(seller_prospect_outreach_1.SELLER_PROSPECTS_COLLECTION)
            .doc(d.id)
            .set({ state: 'applied', appliedAt: new Date(nowMs), updatedAt: new Date(nowMs) }, { merge: true });
        d.data.state = 'applied';
        n += 1;
    }
    return n;
}
async function buildSellerQueue(nowMs) {
    const snap = await db().collection(seller_prospect_outreach_1.SELLER_PROSPECTS_COLLECTION).limit(3000).get();
    const docs = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
    await markApplied(docs, nowMs);
    const buckets = { hot: [], recall: [], warm: [], cold: [] };
    const states = {};
    let upcomingRecalls = 0;
    let humanCallsToday = 0;
    const today = (0, seller_prospect_outreach_1.dayKeyOf)(nowMs);
    for (const d of docs) {
        const state = text(d.data.state);
        states[state] = (states[state] ?? 0) + 1;
        for (const c of d.data.humanCalls ?? [])
            if ((0, seller_prospect_outreach_1.dayKeyOf)(millisOf(c.at)) === today)
                humanCallsToday += 1;
        const bucket = queueBucketOf(d.data, nowMs);
        if (bucket)
            buckets[bucket].push(rowOf(d.id, d.data, bucket));
        else if ((state === 'recall' || state === 'link_sent') && millisOf(d.data.recallAt) > nowMs)
            upcomingRecalls += 1;
    }
    buckets.hot.sort((a, b) => a.lastTouchMs - b.lastTouchMs);
    buckets.recall.sort((a, b) => a.recallAtMs - b.recallAtMs);
    buckets.warm.sort((a, b) => a.lastTouchMs - b.lastTouchMs);
    buckets.cold.sort((a, b) => a.category.localeCompare(b.category));
    const count = (...keys) => keys.reduce((sum, k) => sum + (states[k] ?? 0), 0);
    return {
        rows: BUCKET_ORDER.flatMap((b) => buckets[b].slice(0, QUEUE_LIMIT_PER_BUCKET)),
        totals: Object.fromEntries(BUCKET_ORDER.map((b) => [b, buckets[b].length])),
        upcomingRecalls,
        humanCallsToday,
        funnel: {
            found: docs.length,
            aiCalled: docs.filter((d) => (d.data.calls ?? []).length > 0).length,
            // Cumulative: a hot firm that later got the link (or said no) still counts as having been hot.
            hot: docs.filter((d) => (0, exports.everHot)(d.data)).length,
            linkSent: docs.filter((d) => (0, exports.everLinked)(d.data)).length,
            applied: count('applied'),
            closed: count('opted_out', 'declined', 'not_suitable', 'wrong_number', 'closed_unreachable', 'known'),
        },
    };
}
exports.listSellerProspectQueue = (0, https_1.onCall)({ region: 'us-central1', enforceAppCheck: true }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'seller_prospects.work');
    return { ok: true, ...(await buildSellerQueue(Date.now())) };
});
/** Where the link SMS goes: the mobile the firm just gave, else the one it gave before, else its listed mobile. */
function smsTargetOf(prospect, input) {
    if (input.linkPhone)
        return input.linkPhone;
    const earlier = linkPhoneOf(prospect.linkPhone);
    if (earlier)
        return earlier;
    return prospect.mobile === true ? text(prospect.phone) : '';
}
async function recordOutcome(staffId, prospectId, data, nowMs) {
    const input = parseOutcomeInput(data, nowMs);
    if (!/^[A-Za-z0-9_-]{8,128}$/.test(prospectId))
        throw new https_1.HttpsError('invalid-argument', 'Geçersiz firma.');
    const ref = db().collection(seller_prospect_outreach_1.SELLER_PROSPECTS_COLLECTION).doc(prospectId);
    const result = await db().runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists)
            throw new https_1.HttpsError('not-found', 'Firma bulunamadı.');
        const p = (snap.data() ?? {});
        if (text(p.state) === 'calling') {
            throw new https_1.HttpsError('failed-precondition', 'Elif şu anda bu firmayı arıyor, biraz sonra tekrar deneyin.');
        }
        if (['opted_out', 'wrong_number'].includes(text(p.state))) {
            throw new https_1.HttpsError('failed-precondition', 'Bu firma aranmak istemiyor.');
        }
        const next = nextStateAfter(p, input, nowMs);
        const entry = { at: new Date(nowMs), staffId, outcome: input.outcome, reason: input.reason, note: input.note };
        const smsAlready = !!p.sms?.claimedAt;
        const smsPhone = smsTargetOf(p, input);
        const sendSms = input.outcome === 'interested_link' && !!smsPhone && !smsAlready && (0, provider_document_nudge_1.isWithinSmsHours)(nowMs);
        tx.set(ref, {
            state: next.state,
            recallAt: next.recallAtMs ? new Date(next.recallAtMs) : null,
            humanCalls: [...(p.humanCalls ?? []), entry],
            ...(input.outcome === 'do_not_call' ? { optOut: { at: new Date(nowMs), by: staffId } } : {}),
            ...(input.outcome === 'declined' || input.outcome === 'not_suitable' ? { closedReason: input.reason } : {}),
            ...(input.linkPhone ? { linkPhone: input.linkPhone } : {}),
            ...(sendSms ? { sms: { claimedAt: new Date(nowMs), by: staffId, toPhone: smsPhone } } : {}),
            updatedAt: new Date(nowMs),
        }, { merge: true });
        return { state: next.state, smsPhone, sendSms, smsAlready };
    });
    let sms = 'not_requested';
    if (input.outcome === 'interested_link') {
        if (result.sendSms) {
            const sent = await (0, sms_provider_1.sendSmsNotification)({ toPhone: result.smsPhone, message: (0, seller_prospect_outreach_1.smsText)(seller_prospect_outreach_1.SELLER_PROSPECT_TEXTS) });
            sms = sent.status === 'sent' ? 'sent' : 'failed';
            await ref.set({ sms: { status: sms } }, { merge: true });
        }
        else {
            sms = result.smsAlready ? 'already_sent' : !result.smsPhone ? 'landline' : 'outside_hours';
        }
    }
    console.log('SELLER_PROSPECT_STAFF_OUTCOME', { prospectId, outcome: input.outcome, state: result.state, sms });
    return { ok: true, state: result.state, sms };
}
exports.recordSellerProspectOutcome = (0, https_1.onCall)({ region: 'us-central1', enforceAppCheck: true, secrets: [...notification_secrets_1.NOTIFICATION_SMS_SECRETS] }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'seller_prospects.work');
    const data = (request.data ?? {});
    return recordOutcome(ctx.uid, text(data.prospectId), data, Date.now());
});
