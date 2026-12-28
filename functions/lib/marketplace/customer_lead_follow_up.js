"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.customerLeadFollowUpCron = exports.FOLLOW_UP_STEPS = exports.HALLETSIN_SERVICE_LABELS = exports.SMS_TRIED_TO_REACH = exports.SMS_RECEIVED = exports.DEFAULT_DAILY_CALL_CAP = exports.DEFAULT_DAILY_SMS_CAP = exports.ENROLL_WINDOW_MS = exports.CLAIM_MS = exports.PHONE_LOCK_MS = exports.UNREACHED_ALERT_DELAY_MS = exports.MIN_REPEAT_GAP_MS = exports.REPEAT_DAYS = exports.MAX_REPEAT_CALLS = exports.REPEAT_CALL_HOURS = exports.FINAL_SMS_DELAY_MS = exports.SECOND_CALL_DELAY_MS = exports.DAY_MS = exports.HOUR_MS = exports.MINUTE_MS = exports.DAILY_LIMITS_COLLECTION = exports.PHONE_LOCKS_COLLECTION = exports.LEAD_FOLLOW_UP_SETTINGS_DOC = void 0;
exports.readSettings = readSettings;
exports.millisOf = millisOf;
exports.istanbulDayKey = istanbulDayKey;
exports.nextBusinessWindowStart = nextBusinessWindowStart;
exports.nextDayBusinessStart = nextDayBusinessStart;
exports.nextRepeatCallSlot = nextRepeatCallSlot;
exports.repeatDeadline = repeatDeadline;
exports.needsBusinessHours = needsBusinessHours;
exports.channelOf = channelOf;
exports.callNumber = callNumber;
exports.nextDueAfter = nextDueAfter;
exports.advanceFields = advanceFields;
exports.serviceLabelForCall = serviceLabelForCall;
exports.hashPhone = hashPhone;
exports.decideEnrollment = decideEnrollment;
exports.decideStep = decideStep;
exports.earlierCallsToCheck = earlierCallsToCheck;
exports.reasonToEnd = reasonToEnd;
exports.runCustomerLeadFollowUp = runCustomerLeadFollowUp;
/**
 * Automatic follow-up for "Cleanza Halletsin" requests (customer_quick_leads),
 * stage 1. Owner approval to build: 2026-12-01 ("Evet, kurdur"); turning it on
 * is a separate decision — system_settings/leadFollowUp.enabled, default OFF.
 *
 * Sequence per request (stops as soon as status leaves 'new', the request is
 * deleted, followUp.optOut is set, or an earlier call actually reached the
 * customer — then neither the next call nor the "ulaşmaya çalıştık" SMS goes):
 *   0  SMS "talebiniz alındı"                     — right away
 *   1  (no action: was the owner's 30-minute reminder, dropped 2026-12-26)
 *   2  Elif call #1                              — the next run, 09-19 only and
 *                                                 only while status is 'new'
 *                                                 (owner 2026-12-26: Elif calls
 *                                                 every lead first)
 *   3  Elif call #2                              — 1 h after call #1, 09-19 only
 *   4  SMS "size ulaşmaya çalıştık"              — 1 h after call #2, 09-19 only
 *  5-14 repeat calls while unreached             — 10:00 and 16:00, every
 *      day, for at most 5 days after step 4 (owner rule 2026-12-08; Sundays
 *      included since 2026-12-27), no SMS
 *  15  team alert "ulaşılamadı, elle arayın"     — then state 'done'
 * So at most 2 SMS + 12 calls per request, enforced by the step counter.
 * If call results cannot be read at all (API key without permission), no
 * repeat call is made: the team is alerted and the sequence ends (owner rule
 * 2026-12-08).
 *
 * Safety (the form is public and unverified — someone can type another
 * person's number):
 *   - only requests created AFTER the feature was switched on (enabledAt);
 *   - one sequence per phone number per 7 days (hashed phone lock);
 *   - daily SMS / call ceilings for the whole form;
 *   - never for requests marked robotSuspect (lead_robot_signs.ts);
 *   - never for alertSuppressed (flood) requests; honeypot hits are never stored;
 *   - no phone number or name in logs, only the lead id;
 *   - the call prompt carries only the canonical service label, never the
 *     visitor's free text.
 * Idempotency: each step is claimed in a transaction before it runs; a claim
 * that expired without being recorded is treated as "maybe sent" and skipped,
 * so a crash or a double run never sends the same SMS/call twice.
 */
const crypto_1 = require("crypto");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const sms_provider_1 = require("../notifications/sms_provider");
const notification_secrets_1 = require("../notifications/notification_secrets");
const voice_outbound_satisfaction_call_1 = require("../support/voice_outbound_satisfaction_call");
const customer_quick_lead_1 = require("./customer_quick_lead");
const customer_request_link_core_1 = require("./customer_request_link_core");
const db = () => (0, admin_sdk_1.adminFirestore)();
exports.LEAD_FOLLOW_UP_SETTINGS_DOC = 'leadFollowUp';
exports.PHONE_LOCKS_COLLECTION = 'customer_lead_follow_up_phones';
exports.DAILY_LIMITS_COLLECTION = 'customer_lead_follow_up_limits';
exports.MINUTE_MS = 60 * 1000;
exports.HOUR_MS = 60 * exports.MINUTE_MS;
exports.DAY_MS = 24 * exports.HOUR_MS;
// Owner rule 2026-12-08: missed first call is retried after 1 hour.
exports.SECOND_CALL_DELAY_MS = exports.HOUR_MS;
exports.FINAL_SMS_DELAY_MS = exports.HOUR_MS;
/** Repeat calls after the last SMS: Istanbul hours, every day (owner 2026-12-27). */
exports.REPEAT_CALL_HOURS = [10, 16];
exports.MAX_REPEAT_CALLS = 10;
exports.REPEAT_DAYS = 5;
/** A repeat slot this close to the previous step is skipped. */
exports.MIN_REPEAT_GAP_MS = 30 * exports.MINUTE_MS;
/** Gives the last call's result time to arrive before the team is alerted. */
exports.UNREACHED_ALERT_DELAY_MS = exports.HOUR_MS;
exports.PHONE_LOCK_MS = 7 * exports.DAY_MS;
exports.CLAIM_MS = 10 * exports.MINUTE_MS;
/** Requests older than this when first seen are never enrolled. */
exports.ENROLL_WINDOW_MS = 2 * exports.HOUR_MS;
exports.DEFAULT_DAILY_SMS_CAP = 40;
exports.DEFAULT_DAILY_CALL_CAP = 15;
exports.SMS_RECEIVED = 'Cleanza: Talebiniz alındı. AI asistanımız Elif sizi arayacak.';
exports.SMS_TRIED_TO_REACH = 'Cleanza: Talebiniz için size ulaşmaya çalıştık.';
/** Same 15 labels as the forms (JobIntakeConfig.mainCategoryLabels). */
exports.HALLETSIN_SERVICE_LABELS = [
    'Temizlik', 'Su Tesisatı', 'Elektrik', 'Boya/Badana', 'Montaj', 'Tadilat',
    'Beyaz Eşya', 'Kombi ve Klima', 'Peyzaj', 'Kapı/Pencere', 'İlaçlama / Haşere',
    'Periyodik Bakım', 'Çilingir', 'Su Arıtma', 'Demir Doğrama',
];
// followUp.step indexes this list, so earlier entries must never move.
exports.FOLLOW_UP_STEPS = [
    'sms_received',
    'team_realert',
    'call_1',
    'call_2',
    'sms_tried',
    ...Array(exports.MAX_REPEAT_CALLS).fill('call_repeat'),
    'team_unreached',
];
// ---- Pure helpers (unit tested) ----
function readSettings(raw) {
    const data = raw ?? {};
    const at = data.enabledAt;
    const enabledAtMs = typeof at === 'number' ? at : at && typeof at.toMillis === 'function' ? at.toMillis() : null;
    const cap = (v, d) => (typeof v === 'number' && v >= 0 ? Math.floor(v) : d);
    return {
        enabled: data.enabled === true,
        enabledAtMs,
        dailySmsCap: cap(data.dailySmsCap, exports.DEFAULT_DAILY_SMS_CAP),
        dailyCallCap: cap(data.dailyCallCap, exports.DEFAULT_DAILY_CALL_CAP),
    };
}
function millisOf(value) {
    if (typeof value === 'number')
        return value;
    if (value instanceof Date)
        return value.getTime();
    const t = value;
    return t && typeof t.toMillis === 'function' ? t.toMillis() : null;
}
/** Istanbul is UTC+3 all year (no DST since 2016). */
const ISTANBUL_OFFSET_MS = 3 * exports.HOUR_MS;
function istanbulDayKey(nowMs) {
    return new Date(nowMs + ISTANBUL_OFFSET_MS).toISOString().slice(0, 10);
}
/** `now` if inside 09:00-19:00 Istanbul, else the next 09:00. */
function nextBusinessWindowStart(nowMs) {
    const local = new Date(nowMs + ISTANBUL_OFFSET_MS);
    const hour = local.getUTCHours();
    if (hour >= 9 && hour < 19)
        return nowMs;
    const nineToday = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 9) -
        ISTANBUL_OFFSET_MS;
    return hour < 9 ? nineToday : nineToday + exports.DAY_MS;
}
function nextDayBusinessStart(nowMs) {
    const local = new Date(nowMs + ISTANBUL_OFFSET_MS);
    return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1, 9) -
        ISTANBUL_OFFSET_MS;
}
/** `hour`:00 Istanbul, `dayOffset` days after the Istanbul date of `fromMs`. */
function istanbulTime(fromMs, dayOffset, hour) {
    const local = new Date(fromMs + ISTANBUL_OFFSET_MS);
    return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + dayOffset, hour) -
        ISTANBUL_OFFSET_MS;
}
/** The first 10:00 or 16:00 Istanbul strictly after `afterMs`. */
function nextRepeatCallSlot(afterMs) {
    for (let day = 0;; day++) {
        for (const hour of exports.REPEAT_CALL_HOURS) {
            const slot = istanbulTime(afterMs, day, hour);
            if (slot > afterMs)
                return slot;
        }
    }
}
/** 19:00 Istanbul on the 5th day after the day of `fromMs`. */
function repeatDeadline(fromMs) {
    return istanbulTime(fromMs, exports.REPEAT_DAYS, 19);
}
function needsBusinessHours(action) {
    return action !== 'sms_received' && action !== 'team_realert' && action !== 'team_unreached';
}
function channelOf(action) {
    if (action === 'sms_received' || action === 'sms_tried')
        return 'sms';
    if (action === 'call_1' || action === 'call_2' || action === 'call_repeat')
        return 'call';
    return 'alert';
}
/** Which call of the sequence the step at `step` is (1-based). */
function callNumber(step) {
    return exports.FOLLOW_UP_STEPS.slice(0, step + 1).filter((a) => channelOf(a) === 'call').length;
}
/** When the step after `doneStep` is due. */
function nextDueAfter(doneStep, createdAtMs, nowMs) {
    switch (exports.FOLLOW_UP_STEPS[doneStep]) {
        case 'sms_received':
        case 'team_realert':
            return nowMs;
        case 'call_1':
            return nowMs + exports.SECOND_CALL_DELAY_MS;
        case 'call_2':
            return nowMs + exports.FINAL_SMS_DELAY_MS;
        case 'sms_tried':
            return nextRepeatCallSlot(nowMs + exports.MIN_REPEAT_GAP_MS);
        case 'call_repeat':
            return exports.FOLLOW_UP_STEPS[doneStep + 1] === 'team_unreached'
                ? nowMs + exports.UNREACHED_ALERT_DELAY_MS
                : nextRepeatCallSlot(nowMs + exports.MIN_REPEAT_GAP_MS);
        default:
            return nowMs;
    }
}
/** Fields written once step `doneStep` has been performed (or given up on). */
function advanceFields(doneStep, createdAtMs, nowMs) {
    // 'team_realert' stays in the list so stored step numbers keep their meaning,
    // but nothing is due there any more: go straight to the first call.
    const next = exports.FOLLOW_UP_STEPS[doneStep + 1] === 'team_realert' ? doneStep + 2 : doneStep + 1;
    return {
        'followUp.step': next,
        'followUp.lastActionAt': nowMs,
        'followUp.nextActionAt': nextDueAfter(doneStep, createdAtMs, nowMs),
        'followUp.claimStep': null,
        'followUp.claimUntil': null,
        ...(exports.FOLLOW_UP_STEPS[doneStep] === 'sms_tried' ? { 'followUp.repeatUntil': repeatDeadline(nowMs) } : {}),
        ...(next >= exports.FOLLOW_UP_STEPS.length ? { 'followUp.state': 'done' } : {}),
    };
}
/** Canonical label for the call prompt — anything else becomes a neutral word. */
function serviceLabelForCall(category) {
    return exports.HALLETSIN_SERVICE_LABELS.includes(String(category))
        ? String(category)
        : 'hizmet';
}
function hashPhone(phone) {
    return (0, crypto_1.createHash)('sha256').update(`cleanza-lead-follow-up-v1:${phone}`).digest('hex').slice(0, 40);
}
/**
 * Whether a newly seen request starts a sequence. `skip: true` writes a
 * terminal followUp {state:'skipped'} so it is never reconsidered.
 */
function decideEnrollment(params) {
    const { lead, settings, nowMs, phoneLockedUntilMs } = params;
    if (!settings.enabled || settings.enabledAtMs == null) {
        return { enroll: false, reason: 'disabled', skip: false };
    }
    if (lead.followUp)
        return { enroll: false, reason: 'already_has_follow_up', skip: false };
    const createdAt = millisOf(lead.createdAt);
    if (createdAt == null || createdAt < settings.enabledAtMs) {
        return { enroll: false, reason: 'before_enabled', skip: true };
    }
    if (nowMs - createdAt > exports.ENROLL_WINDOW_MS)
        return { enroll: false, reason: 'too_old', skip: true };
    if ((lead.status ?? 'new') !== 'new')
        return { enroll: false, reason: 'not_new', skip: true };
    if (lead.alertSuppressed === true)
        return { enroll: false, reason: 'flood', skip: true };
    // Looks like Google Play's app check (lead_robot_signs.ts): the number may be
    // a stranger's, so a person decides in the CRM instead.
    if (lead.robotSuspect === true)
        return { enroll: false, reason: 'robot_suspect', skip: true };
    // An usta who used the customer form: no customer SMS / AI call
    // (customer_quick_lead.ts forwards it to the usta list instead).
    if (lead.providerIntent === true)
        return { enroll: false, reason: 'provider_intent', skip: true };
    // The product page's waitlist ("no install in my district yet"): nobody
    // asked to be called, so no SMS and no AI call.
    if (lead.source === customer_quick_lead_1.PRODUCT_WAITLIST_SOURCE)
        return { enroll: false, reason: 'product_waitlist', skip: true };
    if (typeof lead.phone !== 'string' || !lead.phone) {
        return { enroll: false, reason: 'no_phone', skip: true };
    }
    if (phoneLockedUntilMs != null && phoneLockedUntilMs > nowMs) {
        return { enroll: false, reason: 'phone_recent', skip: true };
    }
    return { enroll: true };
}
/** What to do with an active request now (before caps are checked). */
function decideStep(lead, nowMs) {
    if (!lead)
        return { kind: 'stop', reason: 'deleted' };
    const f = lead.followUp;
    if (!f || f.state !== 'active')
        return { kind: 'none' };
    if ((lead.status ?? 'new') !== 'new')
        return { kind: 'stop', reason: 'status_changed' };
    if (f.optOut === true)
        return { kind: 'stop', reason: 'opt_out' };
    if (f.step >= exports.FOLLOW_UP_STEPS.length)
        return { kind: 'stop', reason: 'finished' };
    if (f.claimUntil != null && f.claimUntil > nowMs)
        return { kind: 'none' };
    if (f.claimStep === f.step)
        return { kind: 'skip_unknown' };
    if (f.nextActionAt > nowMs)
        return { kind: 'none' };
    const action = exports.FOLLOW_UP_STEPS[f.step];
    if (action === 'call_repeat') {
        if (f.repeatUntil != null && nowMs > f.repeatUntil)
            return { kind: 'expire_repeats' };
        if (nextBusinessWindowStart(nowMs) > nowMs) {
            return { kind: 'defer', until: nextRepeatCallSlot(nowMs), reason: 'off_hours' };
        }
    }
    else if (needsBusinessHours(action)) {
        const start = nextBusinessWindowStart(nowMs);
        if (start > nowMs)
            return { kind: 'defer', until: start, reason: 'off_hours' };
    }
    return { kind: 'run', action };
}
/**
 * Conversation ids to check before running `action`: every step that assumes
 * the customer was NOT reached, so everything after call #1.
 */
function earlierCallsToCheck(action, f) {
    if (action === 'sms_received' || action === 'team_realert' || action === 'call_1')
        return [];
    const ids = [f.call1ConversationId, f.call2ConversationId, ...(f.callConversationIds ?? [])];
    return [...new Set(ids.filter((id) => !!id))];
}
/**
 * Why the sequence must end before `action`, given the earlier call results;
 * null = carry on. Unreadable results only block the repeat phase: call #2 and
 * the SMS were approved to go when the result is unknown.
 */
function reasonToEnd(action, results) {
    if (results.includes('reached'))
        return 'reached';
    const repeatPhase = action === 'call_repeat' || action === 'team_unreached';
    return repeatPhase && results.includes('unreadable') ? 'result_unreadable' : null;
}
// ---- Firestore side ----
async function loadSettings() {
    const ref = db().collection('system_settings').doc(exports.LEAD_FOLLOW_UP_SETTINGS_DOC);
    const snap = await ref.get();
    const settings = readSettings(snap.data());
    // First run after someone flips enabled:true without a timestamp: pin it to
    // now so only requests from this moment on are followed up.
    if (settings.enabled && settings.enabledAtMs == null) {
        const now = Date.now();
        await ref.set({ enabledAt: new Date(now) }, { merge: true });
        return { ...settings, enabledAtMs: now };
    }
    return settings;
}
async function enrollNewLeads(settings, nowMs) {
    if (!settings.enabled || settings.enabledAtMs == null)
        return 0;
    const since = new Date(Math.max(settings.enabledAtMs, nowMs - exports.ENROLL_WINDOW_MS));
    const snap = await db()
        .collection(customer_quick_lead_1.CUSTOMER_QUICK_LEADS_COLLECTION)
        .where('createdAt', '>=', since)
        .orderBy('createdAt', 'asc')
        .limit(100)
        .get();
    let enrolled = 0;
    for (const doc of snap.docs) {
        if (doc.data().followUp)
            continue;
        const started = await db().runTransaction(async (tx) => {
            const fresh = await tx.get(doc.ref);
            if (!fresh.exists)
                return false;
            const lead = fresh.data() ?? {};
            const phone = typeof lead.phone === 'string' ? lead.phone : '';
            const lockRef = phone ? db().collection(exports.PHONE_LOCKS_COLLECTION).doc(hashPhone(phone)) : null;
            const lock = lockRef ? await tx.get(lockRef) : null;
            const lockedUntil = lock?.exists ? millisOf(lock.data()?.lockedUntil) : null;
            const decision = decideEnrollment({ lead, settings, nowMs, phoneLockedUntilMs: lockedUntil });
            if (!decision.enroll) {
                if (decision.skip) {
                    tx.update(doc.ref, {
                        followUp: { state: 'skipped', reason: decision.reason, step: 0, smsCount: 0, callCount: 0, nextActionAt: nowMs },
                    });
                }
                return false;
            }
            if (lockRef)
                tx.set(lockRef, { lockedUntil: nowMs + exports.PHONE_LOCK_MS, leadId: doc.id });
            const followUp = {
                state: 'active',
                step: 0,
                smsCount: 0,
                callCount: 0,
                nextActionAt: nowMs,
                startedAt: nowMs,
            };
            tx.update(doc.ref, { followUp });
            return true;
        });
        if (started) {
            enrolled++;
            console.log('LEAD_FOLLOW_UP_ENROLLED', { leadId: doc.id });
        }
    }
    return enrolled;
}
async function claimStep(leadRef, settings, nowMs) {
    return db().runTransaction(async (tx) => {
        const snap = await tx.get(leadRef);
        const lead = snap.exists ? snap.data() ?? {} : null;
        const decision = decideStep(lead, nowMs);
        if (decision.kind === 'none')
            return { claimed: false };
        if (decision.kind === 'stop') {
            if (snap.exists) {
                tx.update(leadRef, { 'followUp.state': 'stopped', 'followUp.reason': decision.reason });
            }
            return { claimed: false };
        }
        const f = lead.followUp;
        const createdAtMs = millisOf(lead.createdAt) ?? nowMs;
        if (decision.kind === 'defer') {
            tx.update(leadRef, { 'followUp.nextActionAt': decision.until });
            return { claimed: false };
        }
        if (decision.kind === 'skip_unknown') {
            tx.update(leadRef, {
                ...advanceFields(f.step, createdAtMs, nowMs),
                'followUp.lastAction': `${exports.FOLLOW_UP_STEPS[f.step]}_unconfirmed`,
            });
            return { claimed: false };
        }
        if (decision.kind === 'expire_repeats') {
            tx.update(leadRef, {
                'followUp.step': exports.FOLLOW_UP_STEPS.indexOf('team_unreached'),
                'followUp.nextActionAt': nowMs,
            });
            return { claimed: false };
        }
        // Daily ceilings for the whole form.
        const channel = channelOf(decision.action);
        if (channel !== 'alert') {
            const capRef = db().collection(exports.DAILY_LIMITS_COLLECTION).doc(`daily_${istanbulDayKey(nowMs)}`);
            const capSnap = await tx.get(capRef);
            const used = Number(capSnap.data()?.[channel]) || 0;
            const cap = channel === 'sms' ? settings.dailySmsCap : settings.dailyCallCap;
            if (used >= cap) {
                const tomorrow = nextDayBusinessStart(nowMs);
                tx.update(leadRef, {
                    'followUp.nextActionAt': decision.action === 'call_repeat' ? nextRepeatCallSlot(tomorrow) : tomorrow,
                });
                console.log('LEAD_FOLLOW_UP_DAILY_CAP', { leadId: leadRef.id, channel });
                return { claimed: false };
            }
            tx.set(capRef, { [channel]: used + 1, updatedAt: new Date(nowMs) }, { merge: true });
        }
        tx.update(leadRef, { 'followUp.claimStep': f.step, 'followUp.claimUntil': nowMs + exports.CLAIM_MS });
        return {
            claimed: true,
            action: decision.action,
            step: f.step,
            phone: String(lead.phone ?? ''),
            category: String(lead.category ?? ''),
            createdAtMs,
        };
    });
}
/**
 * Ends the sequence when an earlier call reached the customer, or when that
 * cannot be known (see reasonToEnd). Runs before the claim, so no call/SMS goes
 * and no daily cap unit is used. The lead's `status` is left alone: staff still
 * has to handle the request. Returns true when this run must skip the request.
 */
async function endBeforeStep(doc, nowMs) {
    const lead = doc.data();
    const decision = decideStep(lead, nowMs);
    if (decision.kind !== 'run')
        return false;
    const ids = earlierCallsToCheck(decision.action, lead.followUp);
    const reason = reasonToEnd(decision.action, await Promise.all(ids.map((id) => (0, voice_outbound_satisfaction_call_1.fetchCallResult)(doc.id, id))));
    if (!reason)
        return false;
    try {
        // 'done', not 'stopped', for the unreadable case: the CRM card prints the
        // raw reason key of a stopped sequence.
        await doc.ref.update({
            'followUp.state': reason === 'reached' ? 'stopped' : 'done',
            'followUp.reason': reason,
            'followUp.lastActionAt': nowMs,
        });
    }
    catch (error) {
        // Not recorded (or deleted meanwhile): no alert, the next run decides again.
        console.error('LEAD_FOLLOW_UP_RECORD_FAILED', {
            leadId: doc.id,
            message: error instanceof Error ? error.message : String(error),
        });
        return true;
    }
    if (reason === 'result_unreadable') {
        // Recorded first, so the alert goes at most once.
        await (0, customer_quick_lead_1.sendLeadStillWaitingAlert)(doc.id, String(lead.category ?? ''), 'result_unreadable');
    }
    console.log('LEAD_FOLLOW_UP_ENDED', { leadId: doc.id, reason, skipped: decision.action });
    return true;
}
async function requestLinkIsOn() {
    const snap = await db().collection('system_settings').doc(customer_request_link_core_1.REQUEST_LINK_SETTINGS_DOC).get();
    return (0, customer_request_link_core_1.readRequestLinkSettings)(snap.data()).enabled;
}
async function performAction(leadId, claim) {
    switch (claim.action) {
        case 'sms_received':
        case 'sms_tried': {
            const result = await (0, sms_provider_1.sendSmsNotification)({
                toPhone: claim.phone,
                message: claim.action === 'sms_received' ? exports.SMS_RECEIVED : exports.SMS_TRIED_TO_REACH,
            });
            return { ok: result.status === 'sent' };
        }
        case 'team_realert':
            // Only requests already waiting at this step when it was dropped.
            return { ok: true };
        case 'team_unreached':
            await (0, customer_quick_lead_1.sendLeadStillWaitingAlert)(leadId, claim.category, 'unreached');
            return { ok: true };
        case 'call_1':
        case 'call_2':
        case 'call_repeat':
            return (0, voice_outbound_satisfaction_call_1.triggerCustomerLeadFollowUpCall)({
                leadId,
                toNumber: claim.phone,
                serviceLabel: serviceLabelForCall(claim.category),
                attempt: callNumber(claim.step),
                withLink: await requestLinkIsOn(),
            });
    }
}
async function advanceActiveLeads(settings, nowMs) {
    const snap = await db()
        .collection(customer_quick_lead_1.CUSTOMER_QUICK_LEADS_COLLECTION)
        .where('followUp.state', '==', 'active')
        // Unreached requests now stay active for about a week.
        .limit(300)
        .get();
    let done = 0;
    for (const doc of snap.docs) {
        if (await endBeforeStep(doc, nowMs))
            continue;
        const claim = await claimStep(doc.ref, settings, nowMs);
        if (!claim.claimed)
            continue;
        let ok = false;
        let conversationId;
        try {
            ({ ok, conversationId } = await performAction(doc.id, claim));
        }
        catch (error) {
            console.error('LEAD_FOLLOW_UP_ACTION_ERROR', {
                leadId: doc.id,
                action: claim.action,
                message: error instanceof Error ? error.message : String(error),
            });
        }
        const channel = channelOf(claim.action);
        const update = {
            ...advanceFields(claim.step, claim.createdAtMs, Date.now()),
            'followUp.lastAction': `${claim.action}_${ok ? 'ok' : 'failed'}`,
        };
        // Attempts count even when the provider failed: the step limit is the cap.
        if (channel === 'sms')
            update['followUp.smsCount'] = claim.action === 'sms_received' ? 1 : 2;
        if (channel === 'call')
            update['followUp.callCount'] = callNumber(claim.step);
        if (conversationId) {
            update['followUp.callConversationIds'] = (0, admin_sdk_1.adminFieldValue)().arrayUnion(conversationId);
            if (claim.action === 'call_1')
                update['followUp.call1ConversationId'] = conversationId;
            if (claim.action === 'call_2')
                update['followUp.call2ConversationId'] = conversationId;
        }
        await doc.ref.update(update).catch((error) => {
            // Deleted meanwhile: nothing left to follow up.
            console.error('LEAD_FOLLOW_UP_RECORD_FAILED', {
                leadId: doc.id,
                message: error instanceof Error ? error.message : String(error),
            });
        });
        console.log('LEAD_FOLLOW_UP_STEP', { leadId: doc.id, action: claim.action, ok });
        done++;
    }
    return done;
}
async function runCustomerLeadFollowUp(nowMs = Date.now()) {
    const settings = await loadSettings();
    // Sequences already running always finish their stop checks; when the
    // feature is switched off, active ones halt here too.
    if (!settings.enabled) {
        const active = await db()
            .collection(customer_quick_lead_1.CUSTOMER_QUICK_LEADS_COLLECTION)
            .where('followUp.state', '==', 'active')
            .limit(300)
            .get();
        await Promise.all(active.docs.map((d) => d.ref.update({ 'followUp.state': 'stopped', 'followUp.reason': 'disabled' })));
        return;
    }
    const enrolled = await enrollNewLeads(settings, nowMs);
    const steps = await advanceActiveLeads(settings, nowMs);
    if (enrolled || steps)
        console.log('LEAD_FOLLOW_UP_RUN', { enrolled, steps });
}
// Keep within an always-safe cadence: SMS #1 goes out ≤5 min after the request.
exports.customerLeadFollowUpCron = (0, scheduler_1.onSchedule)({
    schedule: 'every 5 minutes',
    timeZone: 'Europe/Istanbul',
    secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS, voice_outbound_satisfaction_call_1.ELEVENLABS_API_KEY],
    maxInstances: 1,
    // Repeat calls all fall due at 10:00 / 16:00; give one run room for them.
    timeoutSeconds: 300,
}, async () => {
    await runCustomerLeadFollowUp();
});
