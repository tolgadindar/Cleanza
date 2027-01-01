"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.providerLeadFollowUpDigestCron = exports.providerLeadFollowUpCron = exports.providerLeadFirstCall = exports.PRODUCT_MARKETPLACE_LAUNCH_MS = exports.PRODUCT_TASK_AFTER_MS = exports.APPROVAL_TASK_AFTER_MS = exports.DEFAULT_INSTANT_DAILY_CALL_CAP = exports.DEFAULT_DAILY_CALL_CAP = exports.CALL_CLAIM_MS = exports.LINK_REPAIR_MAX_AGE_MS = exports.LEAD_MAX_AGE_MS = exports.MAX_CALLS_PER_LEAD = exports.RESULT_READ_DELAY_MS = exports.SECOND_CALL_EARLIEST_HOUR = exports.SECOND_CALL_MIN_GAP_MS = exports.DAY_MS = exports.HOUR_MS = exports.MINUTE_MS = exports.DAILY_LIMITS_COLLECTION = exports.SETTINGS_DOC = void 0;
exports.millisOf = millisOf;
exports.readSettings = readSettings;
exports.eligibleFromMs = eligibleFromMs;
exports.isCallWindow = isCallWindow;
exports.istanbulDayKey = istanbulDayKey;
exports.callsOf = callsOf;
exports.decideLead = decideLead;
exports.userCategoriesText = userCategoriesText;
exports.isProductCategoryUsta = isProductCategoryUsta;
exports.needsApprovalTask = needsApprovalTask;
exports.needsProductTask = needsProductTask;
exports.displayNameOf = displayNameOf;
exports.taskId = taskId;
exports.callNewLead = callNewLead;
exports.runProviderLeadFollowUp = runProviderLeadFollowUp;
exports.buildDigest = buildDigest;
/**
 * "Usta karşılama" — the hourly digital worker for the usta funnel. Owner
 * approval to build: 2026-12-09 ("Evet, kur"), after 40 ad leads sat in the
 * CRM uncalled and 13 accounts waited for approval with nobody assigned.
 * Turning it on is a separate decision: system_settings/providerLeadFollowUp
 * `enabled`, default OFF.
 *
 * It only fills the gaps the existing automations leave (never duplicates them):
 *   - provider_document_nudge.ts: 2 SMS to a lead, ~15-min SMS to a new account
 *   - provider_onboarding_nurture.ts: day 1 SMS, day 3/7 Elif call, day 8 suspend
 *     — but only while the usta is missing the interview or documents
 *   - phone_otp.ts matchAndBackfillProviderFromLead: links a lead at quick signup
 *
 * Hourly run (providerLeadFollowUpCron):
 *   1. Link repair: a lead still "new" whose phone already has a provider
 *      account is linked (same canonical matchAndBackfillProviderFromLead).
 *   2. Lead calls: Elif calls first (owner 2026-12-26; ends the 2026-12-24
 *      one-hour wait). A lead with no account that nobody marked as called gets
 *      call #1 at once inside Mon-Sat 09-19, else at the next run in it; call #2
 *      the next business day (>= 20 h later) if #1 did not reach a person. At
 *      most 2 calls per lead, daily ceiling (first calls have their own).
 *      Result is read back from ElevenLabs (fetchCallResult) before deciding.
 *   3. Approval tasks: an usta whose interview + documents are complete and who
 *      has waited 12 h in pending_review gets one CRM task "Belgeleri tamam,
 *      onaylayın" (the nurture cron explicitly skips this case).
 *   4. Product tasks: an approved usta in a product category with no listing
 *      3 days after approval gets one CRM task "usta adına ürün ekleyin".
 * Daily 09:00 digest (providerLeadFollowUpDigestCron): email + ownerReports doc
 * + one staff push, listing who is stuck where and whom to call by hand.
 *
 * Safety: approval stays human (tasks only, never auto-approve); leads created
 * before `enabledAt` are never called unless the owner sets `backlogFrom`;
 * every call is claimed in a transaction first so a retry or an overlapping run
 * never calls twice; no name or phone in logs, only ids; CRM tasks use
 * deterministic ids so each is created once.
 */
const crypto_1 = require("crypto");
const firestore_1 = require("firebase-functions/v2/firestore");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const phone_otp_1 = require("../identity/phone_otp");
const phone_identity_registry_1 = require("../identity/phone_identity_registry");
const phone_verification_core_1 = require("../identity/phone_verification_core");
const email_provider_1 = require("../notifications/email_provider");
const notification_secrets_1 = require("../notifications/notification_secrets");
const staff_alert_1 = require("../notifications/staff_alert");
const voice_outbound_satisfaction_call_1 = require("../support/voice_outbound_satisfaction_call");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const provider_document_nudge_1 = require("./provider_document_nudge");
const provider_outreach_1 = require("./provider_outreach");
const provider_outreach_policy_1 = require("./provider_outreach_policy");
const provider_quick_lead_1 = require("./provider_quick_lead");
const query_pages_1 = require("./query_pages");
const db = () => (0, admin_sdk_1.adminFirestore)();
exports.SETTINGS_DOC = 'providerLeadFollowUp';
exports.DAILY_LIMITS_COLLECTION = 'provider_lead_follow_up_limits';
exports.MINUTE_MS = 60 * 1000;
exports.HOUR_MS = 60 * exports.MINUTE_MS;
exports.DAY_MS = 24 * exports.HOUR_MS;
const ISTANBUL_OFFSET_MS = 3 * exports.HOUR_MS; // Türkiye: UTC+3 all year
exports.SECOND_CALL_MIN_GAP_MS = 20 * exports.HOUR_MS;
/** Second call not before this Istanbul hour (first business slot of the next day). */
exports.SECOND_CALL_EARLIEST_HOUR = 10;
/** Gives a call's result time to arrive before it is read. */
exports.RESULT_READ_DELAY_MS = 30 * exports.MINUTE_MS;
exports.MAX_CALLS_PER_LEAD = 2;
/** A lead older than this is no longer called (it goes to the digest instead). */
exports.LEAD_MAX_AGE_MS = 21 * exports.DAY_MS;
/** Signing up by phone links the lead at once (phone_otp.ts); the repair here only covers misses. */
exports.LINK_REPAIR_MAX_AGE_MS = 60 * exports.DAY_MS;
exports.CALL_CLAIM_MS = 10 * exports.MINUTE_MS;
exports.DEFAULT_DAILY_CALL_CAP = 10;
/** Separate from the follow-up ceiling so a backlog never delays a new applicant;
 * still bounded because the form is public. */
exports.DEFAULT_INSTANT_DAILY_CALL_CAP = 20;
exports.APPROVAL_TASK_AFTER_MS = 12 * exports.HOUR_MS;
exports.PRODUCT_TASK_AFTER_MS = 3 * exports.DAY_MS;
/** Product marketplace opened to all approved ustas (2026-12-08). */
exports.PRODUCT_MARKETPLACE_LAUNCH_MS = Date.parse('2026-12-08T09:00:00Z');
const MAX_CALLS_PER_RUN = 5;
const MAX_TASKS_PER_RUN = 20;
/** Text matched against an usta's categories (labels or ids) — the product services in product_order_core.ts. */
const PRODUCT_CATEGORY_KEYWORDS = [
    'elektrik', 'klima', 'kombi', 'beyaz', 'arıtma', 'aritma', 'su tesisat', 'su_tesisat',
    'çilingir', 'cilingir', 'montaj', 'marangoz', 'dolap', 'avize', 'ürün',
];
function millisOf(value) {
    if (typeof value === 'number' && Number.isFinite(value))
        return value;
    if (typeof value === 'string') {
        const parsed = Date.parse(value);
        return Number.isFinite(parsed) ? parsed : null;
    }
    if (value instanceof Date)
        return value.getTime();
    const t = value;
    return t && typeof t.toMillis === 'function' ? t.toMillis() : null;
}
function readSettings(data) {
    const d = data ?? {};
    const bounded = (value, fallback) => {
        const n = Number(value);
        return Number.isInteger(n) && n >= 0 && n <= 50 ? n : fallback;
    };
    return {
        enabled: d.enabled === true,
        enabledAtMs: millisOf(d.enabledAt),
        backlogFromMs: millisOf(d.backlogFrom),
        dailyCallCap: bounded(d.dailyCallCap, exports.DEFAULT_DAILY_CALL_CAP),
        instantDailyCallCap: bounded(d.instantDailyCallCap, exports.DEFAULT_INSTANT_DAILY_CALL_CAP),
        taskAssigneeStaffId: typeof d.taskAssigneeStaffId === 'string' ? d.taskAssigneeStaffId.trim() : '',
    };
}
/** Leads created on/after this are eligible for calls. */
function eligibleFromMs(settings) {
    const candidates = [settings.enabledAtMs, settings.backlogFromMs].filter((v) => v != null);
    return candidates.length > 0 ? Math.min(...candidates) : null;
}
function istanbulParts(nowMs) {
    const d = new Date(nowMs + ISTANBUL_OFFSET_MS);
    return { hour: d.getUTCHours(), weekday: d.getUTCDay(), dayKey: d.toISOString().slice(0, 10) };
}
/** Mon-Sat 09:00-19:00 Istanbul (placeOutboundCall also enforces 09-19). */
function isCallWindow(nowMs) {
    const { hour, weekday } = istanbulParts(nowMs);
    return weekday !== 0 && hour >= 9 && hour < 19;
}
function istanbulDayKey(nowMs) {
    return istanbulParts(nowMs).dayKey;
}
function callsOf(lead) {
    const raw = lead.followUp?.calls ?? [];
    return raw
        .map((c) => c)
        .map((c) => ({
        at: millisOf(c.at) ?? 0,
        conversationId: typeof c.conversationId === 'string' && c.conversationId ? c.conversationId : null,
        result: ['reached', 'not_reached', 'unreadable'].find((r) => r === c.result) ?? null,
    }));
}
/**
 * Pure decision for one lead that still has no account (link repair runs first).
 * `pendingClaimMs`: an in-flight claim from an earlier run, if any.
 */
function decideLead(lead, settings, nowMs) {
    const followUp = lead.followUp ?? {};
    if (followUp.state === 'reached' || followUp.state === 'unreached' || followUp.state === 'skipped') {
        return { kind: 'wait' }; // already finished; caller skips these
    }
    if (lead.status !== 'new' || lead.registeredUid)
        return { kind: 'end', state: 'skipped', reason: 'not_new' };
    if (followUp.optOut === true)
        return { kind: 'end', state: 'skipped', reason: 'opt_out' };
    // Marked from a screen that cannot change `status`.
    if (lead.calledAt != null)
        return { kind: 'end', state: 'skipped', reason: 'called_by_staff' };
    const createdAt = millisOf(lead.createdAt);
    const from = eligibleFromMs(settings);
    if (createdAt == null || from == null || createdAt < from) {
        return { kind: 'end', state: 'skipped', reason: 'before_enrollment' };
    }
    if (!(0, phone_verification_core_1.normalizePhoneE164)(lead.phone))
        return { kind: 'end', state: 'skipped', reason: 'no_phone' };
    const calls = callsOf(lead);
    const claimAt = millisOf(followUp.claimAt);
    if (claimAt != null && nowMs - claimAt < exports.CALL_CLAIM_MS)
        return { kind: 'wait' };
    // Read back every earlier call's result before deciding the next step.
    for (let i = 0; i < calls.length; i += 1) {
        const call = calls[i];
        if (call.result != null)
            continue;
        if (!call.conversationId) {
            calls[i] = { ...call, result: 'not_reached' };
            continue;
        }
        if (nowMs - call.at < exports.RESULT_READ_DELAY_MS)
            return { kind: 'wait' };
        return { kind: 'read_result', index: i };
    }
    if (calls.some((c) => c.result === 'reached'))
        return { kind: 'end', state: 'reached', reason: 'reached' };
    // Results cannot be read at all (API key without permission): never call
    // blind again, hand the lead to a human (same owner rule as customer leads).
    if (calls.some((c) => c.result === 'unreadable'))
        return { kind: 'end', state: 'unreached', reason: 'unreadable' };
    if (calls.length >= exports.MAX_CALLS_PER_LEAD)
        return { kind: 'end', state: 'unreached', reason: 'max_calls' };
    if (nowMs - createdAt > exports.LEAD_MAX_AGE_MS)
        return { kind: 'end', state: 'unreached', reason: 'too_old' };
    if (!isCallWindow(nowMs))
        return { kind: 'wait' };
    if (calls.length === 0)
        return { kind: 'call', attempt: 1 };
    const last = calls[calls.length - 1];
    if (nowMs - last.at < exports.SECOND_CALL_MIN_GAP_MS)
        return { kind: 'wait' };
    if (istanbulParts(nowMs).hour < exports.SECOND_CALL_EARLIEST_HOUR)
        return { kind: 'wait' };
    return { kind: 'call', attempt: calls.length + 1 };
}
function userCategoriesText(user) {
    const list = [user.primaryCategory, ...(Array.isArray(user.serviceCategories) ? user.serviceCategories : [])];
    return list
        .filter((v) => typeof v === 'string')
        .join(' ')
        .toLocaleLowerCase('tr-TR');
}
function isProductCategoryUsta(user) {
    const cats = userCategoriesText(user);
    return PRODUCT_CATEGORY_KEYWORDS.some((k) => cats.includes(k));
}
function isApproved(user) {
    return user.isProviderApproved === true || user.providerStatus === 'approved';
}
function isBlocked(user) {
    const status = String(user.providerStatus ?? '');
    return status === 'suspended' || status === 'rejected' || status === 'closed';
}
function interviewDone(user) {
    if (user.interviewCompleted === true)
        return true;
    return Array.isArray(user.serviceCategories) && user.serviceCategories.length > 0;
}
/** Pending usta with nothing left to upload, waiting for a human decision. */
function needsApprovalTask(user, nowMs) {
    if (user.userType !== 'provider' || user.isTestData === true)
        return false;
    if (isApproved(user) || isBlocked(user))
        return false;
    if (String(user.providerStatus ?? '') !== 'pending_review')
        return false;
    if (!interviewDone(user) || (0, provider_document_nudge_1.missingDocumentLabels)(user).length > 0)
        return false;
    const since = millisOf(user.updatedAt) ?? millisOf(user.createdAt);
    return since != null && nowMs - since >= exports.APPROVAL_TASK_AFTER_MS;
}
/** Approved product-category usta, 3 days past approval (or launch), still without a listing. */
function needsProductTask(user, listingCount, nowMs) {
    if (user.userType !== 'provider' || user.isTestData === true)
        return false;
    if (!isApproved(user) || isBlocked(user) || listingCount > 0)
        return false;
    if (!isProductCategoryUsta(user))
        return false;
    const approvedAt = millisOf(user.providerApprovedAt) ?? millisOf(user.approvedAt) ?? 0;
    const start = Math.max(approvedAt, exports.PRODUCT_MARKETPLACE_LAUNCH_MS);
    return nowMs - start >= exports.PRODUCT_TASK_AFTER_MS;
}
function displayNameOf(user) {
    for (const key of ['fullName', 'displayName', 'firstName']) {
        const v = user[key];
        if (typeof v === 'string' && v.trim())
            return v.trim().slice(0, 80);
    }
    return 'İsimsiz usta';
}
function taskId(kind, uid) {
    return `pf_${kind}_${(0, crypto_1.createHash)('sha256').update(uid).digest('hex').slice(0, 24)}`;
}
// ---------------------------------------------------------------- I/O below
async function loadSettings(nowMs) {
    const ref = db().collection('system_settings').doc(exports.SETTINGS_DOC);
    const snap = await ref.get();
    const settings = readSettings(snap.data());
    if (settings.enabled && settings.enabledAtMs == null) {
        // First run after the owner switched it on: stamp the enrollment start.
        await ref.set({ enabledAt: new Date(nowMs) }, { merge: true });
        settings.enabledAtMs = nowMs;
    }
    return settings;
}
async function providerAccountForPhone(phone) {
    const claim = await db().collection('phone_identity_claims').doc((0, phone_identity_registry_1.phoneIdentityKey)(phone)).get();
    const uid = claim.exists && claim.data()?.status === 'active' ? String(claim.data()?.uid ?? '') : '';
    if (!uid)
        return null;
    const userSnap = await db().collection('users').doc(uid).get();
    const user = (userSnap.data() ?? {});
    return userSnap.exists && user.userType === 'provider' ? { uid, user } : null;
}
async function claimDailyCall(nowMs, cap, counter) {
    const ref = db().collection(exports.DAILY_LIMITS_COLLECTION).doc(istanbulDayKey(nowMs));
    return db().runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const used = Number(snap.data()?.[counter]) || 0;
        if (used >= cap)
            return false;
        tx.set(ref, { [counter]: used + 1, updatedAt: new Date(nowMs) }, { merge: true });
        return true;
    });
}
async function runLeads(settings, nowMs, stats) {
    const leads = await (0, query_pages_1.allDocs)(db().collection(provider_quick_lead_1.PROVIDER_QUICK_LEADS_COLLECTION).where('status', '==', 'new'));
    let callsLeft = MAX_CALLS_PER_RUN;
    for (const doc of leads) {
        const lead = doc.data();
        if (lead.isTestData === true)
            continue;
        const followUp = lead.followUp ?? {};
        const finished = ['reached', 'unreached', 'skipped'].includes(String(followUp.state));
        // Finished leads stay "new" for good; without this the run grows for ever.
        const createdAt = millisOf(lead.createdAt);
        if (finished && createdAt != null && nowMs - createdAt > exports.LINK_REPAIR_MAX_AGE_MS)
            continue;
        const phone = (0, phone_verification_core_1.normalizePhoneE164)(lead.phone);
        // 1. Link repair — the account exists, the lead just never got linked.
        // Runs for finished leads too: an usta Elif could not reach may sign up later.
        if (phone) {
            const account = await providerAccountForPhone(phone);
            if (account) {
                await (0, phone_otp_1.matchAndBackfillProviderFromLead)(account.uid, phone, account.user);
                stats.linked += 1;
                console.log('PROVIDER_LEAD_FOLLOW_UP_LINKED', { leadId: doc.id, providerId: account.uid });
                continue;
            }
        }
        if (finished)
            continue;
        // 2. Calls.
        const decision = decideLead(lead, settings, nowMs);
        if (decision.kind === 'wait')
            continue;
        if (decision.kind === 'end') {
            await doc.ref.set({ followUp: { state: decision.state, endReason: decision.reason, endedAt: new Date(nowMs) } }, { merge: true });
            stats.ended += 1;
            continue;
        }
        if (decision.kind === 'read_result') {
            const calls = callsOf(lead);
            const call = calls[decision.index];
            const result = await (0, voice_outbound_satisfaction_call_1.fetchCallResult)(doc.id, call.conversationId ?? '');
            calls[decision.index] = { ...call, result };
            await doc.ref.set({ followUp: { calls: calls.map(toStored) } }, { merge: true });
            console.log('PROVIDER_LEAD_FOLLOW_UP_RESULT', { leadId: doc.id, attempt: decision.index + 1, result });
            continue;
        }
        // First calls have their own daily ceiling and are not held back by the backlog.
        const later = decision.attempt > 1;
        if (!phone || (later && callsLeft <= 0))
            continue;
        const outcome = await placeLeadCall({ ref: doc.ref, lead, phone, decision, settings, nowMs });
        if (outcome === 'daily_cap' && later)
            callsLeft = 0;
        if (outcome === 'called') {
            if (later)
                callsLeft -= 1;
            stats.called += 1;
        }
    }
}
async function placeLeadCall(params) {
    const { ref, lead, phone, decision, settings, nowMs } = params;
    const first = decision.attempt === 1;
    const phoneClaim = first ? (0, provider_outreach_1.firstCallClaimRef)(phone) : null;
    // Claim the step first: an overlapping run or retry never calls twice.
    const claimed = await db().runTransaction(async (tx) => {
        const current = ((await tx.get(ref)).data() ?? {});
        const freshDecision = decideLead(current, settings, nowMs);
        if (freshDecision.kind !== 'call' || freshDecision.attempt !== decision.attempt)
            return false;
        if (phoneClaim) {
            if ((0, provider_outreach_1.isFirstCallClaimed)((await tx.get(phoneClaim)).data(), nowMs))
                return false;
            tx.set(phoneClaim, { at: new Date(nowMs), leadId: ref.id });
        }
        tx.set(ref, { followUp: { claimAt: new Date(nowMs), state: 'active' } }, { merge: true });
        return true;
    });
    if (!claimed)
        return 'taken';
    const allowed = first
        ? await claimDailyCall(nowMs, settings.instantDailyCallCap, 'instantCalls')
        : await claimDailyCall(nowMs, settings.dailyCallCap, 'calls');
    if (!allowed) {
        await ref.set({ followUp: { claimAt: (0, admin_sdk_1.adminFieldValue)().delete() } }, { merge: true });
        if (phoneClaim)
            await phoneClaim.delete();
        console.log('PROVIDER_LEAD_FOLLOW_UP_DAILY_CAP', { leadId: ref.id, first });
        return 'daily_cap';
    }
    const placed = await (0, voice_outbound_satisfaction_call_1.triggerProviderLeadFollowUpCall)({
        smsSent: await (0, provider_outreach_1.signupLinkSmsSent)(ref.id),
        leadId: ref.id,
        toNumber: phone,
        attempt: decision.attempt,
    });
    const calls = callsOf(lead);
    // A call that could not be placed still counts as an attempt (result
    // not_reached): it never loops, and the lead ends in the digest for a human.
    calls.push({ at: nowMs, conversationId: placed.conversationId ?? null, result: placed.ok ? null : 'not_reached' });
    await ref.set({ followUp: { calls: calls.map(toStored), claimAt: (0, admin_sdk_1.adminFieldValue)().delete(), lastCallAt: new Date(nowMs) } }, { merge: true });
    console.log('PROVIDER_LEAD_FOLLOW_UP_CALL', { leadId: ref.id, attempt: decision.attempt, placed: placed.ok });
    return 'called';
}
/**
 * Calls this lead now if a call is due. Does nothing for someone who already
 * has an account (the account path calls them), a test lead, or while the
 * automation is switched off.
 */
async function callNewLead(leadId, nowMs) {
    const ref = db().collection(provider_quick_lead_1.PROVIDER_QUICK_LEADS_COLLECTION).doc(leadId);
    const lead = ((await ref.get()).data() ?? {});
    if (lead.isTestData === true)
        return 'test_lead';
    const phone = (0, phone_verification_core_1.normalizePhoneE164)(lead.phone);
    if (!phone)
        return 'no_phone';
    // If this is the first run since the switch, enrollment starts with this lead.
    const settings = await loadSettings(Math.min(millisOf(lead.createdAt) ?? nowMs, nowMs));
    if (!settings.enabled)
        return 'disabled';
    if (await providerAccountForPhone(phone))
        return 'has_account';
    const decision = decideLead(lead, settings, nowMs);
    if (decision.kind !== 'call')
        return 'not_due';
    return placeLeadCall({ ref, lead, phone, decision, settings, nowMs });
}
/**
 * Runs when the quick form is sent: inside Mon-Sat 09-19 Elif calls at once,
 * otherwise the hourly cron places the call.
 */
exports.providerLeadFirstCall = (0, firestore_1.onDocumentCreated)({ document: 'provider_quick_leads/{leadId}', secrets: [voice_outbound_satisfaction_call_1.ELEVENLABS_API_KEY] }, async (event) => {
    const outcome = await callNewLead(event.params.leadId, Date.now());
    console.log('PROVIDER_LEAD_FIRST_CALL', { leadId: event.params.leadId, outcome });
});
function toStored(call) {
    return { at: new Date(call.at), conversationId: call.conversationId, result: call.result };
}
async function createTaskOnce(params) {
    const ref = db().collection('crm_tasks').doc(params.id);
    try {
        await ref.create({
            taskId: ref.id,
            title: params.title,
            description: params.description,
            priority: params.priority,
            status: 'open',
            assignedAgentId: params.assignee,
            assignedTeam: 'provider_operations',
            customerId: null,
            providerId: params.providerId,
            jobId: null,
            caseId: null,
            dueAt: new Date(params.nowMs + exports.DAY_MS),
            reminderAt: null,
            environment: 'live',
            isTestData: false,
            testRunId: null,
            createdByStaffId: 'system',
            source: 'provider_lead_follow_up',
            createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            completedAt: null,
            completionNote: null,
        });
        return true;
    }
    catch (error) {
        // ALREADY_EXISTS (code 6): the task was created on an earlier run.
        if (error.code === 6)
            return false;
        throw error;
    }
}
async function runTasks(settings, nowMs, stats) {
    let left = MAX_TASKS_PER_RUN;
    const pending = await (0, query_pages_1.allDocs)(db().collection('users').where('providerStatus', '==', 'pending_review'));
    for (const doc of pending) {
        if (left <= 0)
            return;
        const user = doc.data();
        if (!needsApprovalTask(user, nowMs))
            continue;
        const name = displayNameOf(user);
        const created = await createTaskOnce({
            id: taskId('approval', doc.id),
            title: `Usta onayı bekliyor: ${name}`,
            description: 'Kategori ve belgeler tamam, başvuru 12 saattir onay bekliyor. CRM > Usta Belge Onayı ekranından ' +
                'belgeleri kontrol edip onaylayın ya da eksik varsa ustaya bildirin.',
            providerId: doc.id,
            priority: 'high',
            assignee: settings.taskAssigneeStaffId,
            nowMs,
        });
        if (created) {
            left -= 1;
            stats.approvalTasks += 1;
            await (0, staff_alert_1.notifyStaffOfEvent)('Usta onayı bekliyor', `${name} • belgeler tamam`, {
                type: 'provider_approval_task',
                providerId: doc.id,
            }).catch(() => undefined);
        }
    }
    const approved = await (0, query_pages_1.allDocs)(db().collection('users').where('providerStatus', '==', 'approved'));
    for (const doc of approved) {
        if (left <= 0)
            return;
        const user = doc.data();
        if (!needsProductTask(user, 0, nowMs))
            continue; // cheap checks first
        const listings = await db().collection('productListings').where('providerId', '==', doc.id).limit(1).get();
        if (!needsProductTask(user, listings.size, nowMs))
            continue;
        const name = displayNameOf(user);
        const created = await createTaskOnce({
            id: taskId('product', doc.id),
            title: `Ürün ekleme yardımı: ${name}`,
            description: 'Onaylı usta, ürün satılabilen bir kategoride ama hiç ürünü yok. Arayın; sattığı ürünlerin ' +
                "fotoğraf ve fiyatlarını WhatsApp'tan isteyin, CRM > Usta 360 > 'usta adına ürün ekle' ile girin.",
            providerId: doc.id,
            priority: 'normal',
            assignee: settings.taskAssigneeStaffId,
            nowMs,
        });
        if (created) {
            left -= 1;
            stats.productTasks += 1;
        }
    }
}
async function runProviderLeadFollowUp(nowMs) {
    const settings = await loadSettings(nowMs);
    if (!settings.enabled)
        return null;
    const stats = { linked: 0, called: 0, ended: 0, approvalTasks: 0, productTasks: 0 };
    await runLeads(settings, nowMs, stats);
    await runTasks(settings, nowMs, stats);
    console.log('PROVIDER_LEAD_FOLLOW_UP_RUN', stats);
    return stats;
}
exports.providerLeadFollowUpCron = (0, scheduler_1.onSchedule)({
    schedule: 'every 60 minutes',
    timeZone: 'Europe/Istanbul',
    // First calls now all go out from here, a morning's worth in one run.
    timeoutSeconds: 300,
    secrets: [voice_outbound_satisfaction_call_1.ELEVENLABS_API_KEY],
}, async () => {
    await runProviderLeadFollowUp(Date.now());
});
function leadStateLabel(lead) {
    const calls = callsOf(lead);
    if (calls.length === 0)
        return 'henüz aranmadı';
    if (calls.some((c) => c.result === 'reached'))
        return "Elif ulaştı, hesap açması bekleniyor";
    return `Elif ${calls.length} kez aradı, ulaşamadı`;
}
function buildDigest(input) {
    const ready = input.pendingApproval.filter((p) => p.ready);
    const lines = [
        `Usta takip özeti — ${input.dayKey}`,
        '',
        `Son 24 saatte yeni başvuru: ${input.newLeads24h}`,
        `Hesap açmamış başvuru: ${input.waitingLeads.length}`,
        `Elle aranması gereken (Elif ulaşamadı): ${input.unreachedLeads.length}`,
        `Onay bekleyen usta hesabı: ${input.pendingApproval.length} (belgesi tamam: ${ready.length})`,
        `Onaylı ama ürünü olmayan ürün ustası: ${input.approvedNoProduct.length}`,
    ];
    if (input.unreachedLeads.length > 0) {
        lines.push('', 'ELLE ARAYIN (Elif ulaşamadı):');
        for (const l of input.unreachedLeads.slice(0, 30))
            lines.push(`- ${l.name} ${l.phone} https://wa.me/${l.phone.replace(/\D/g, '')}`);
    }
    if (ready.length > 0) {
        lines.push('', 'BELGESİ TAMAM, ONAYINIZI BEKLİYOR (CRM > Usta Belge Onayı):');
        for (const p of ready.slice(0, 30))
            lines.push(`- ${p.name}`);
    }
    const ended = input.pendingApproval.filter((p) => !p.ready && p.remindersEnded);
    if (ended.length > 0) {
        lines.push('', 'BELGE/KATEGORİ EKSİK, OTOMATİK HATIRLATMA BİTTİ (elle ulaşın):');
        for (const p of ended.slice(0, 30))
            lines.push(`- ${p.name}`);
    }
    const missing = input.pendingApproval.filter((p) => !p.ready && !p.remindersEnded);
    if (missing.length > 0) {
        lines.push('', 'Hesap açmış, belge/kategori eksik (SMS ve Elif hatırlatıyor):');
        for (const p of missing.slice(0, 30))
            lines.push(`- ${p.name}`);
    }
    if (input.approvedNoProduct.length > 0) {
        lines.push('', "ÜRÜN EKLEME YARDIMI (CRM > Usta 360 > 'usta adına ürün ekle'):");
        for (const n of input.approvedNoProduct.slice(0, 30))
            lines.push(`- ${n}`);
    }
    if (input.waitingLeads.length > 0) {
        lines.push('', 'Hesap açmamış başvurular:');
        for (const l of input.waitingLeads.slice(0, 50))
            lines.push(`- ${l.name} ${l.phone} — ${l.state}`);
    }
    return {
        subject: `Usta takip: ${input.unreachedLeads.length} elle arama, ${ready.length} onay bekliyor`,
        body: lines.join('\n'),
        pushBody: `${input.unreachedLeads.length} başvuru elle aranmalı, ${ready.length} usta onay bekliyor, ` +
            `${input.approvedNoProduct.length} ustaya ürün yardımı.`,
    };
}
async function collectDigest(nowMs) {
    const leads = await (0, query_pages_1.allDocs)(db().collection(provider_quick_lead_1.PROVIDER_QUICK_LEADS_COLLECTION).where('status', '==', 'new'));
    const waitingLeads = [];
    const unreachedLeads = [];
    for (const doc of leads) {
        const lead = doc.data();
        if (lead.isTestData === true)
            continue;
        const name = typeof lead.fullName === 'string' ? lead.fullName.slice(0, 80) : 'İsimsiz';
        const phone = typeof lead.phone === 'string' ? lead.phone : '';
        if (lead.followUp?.state === 'unreached')
            unreachedLeads.push({ name, phone });
        else
            waitingLeads.push({ name, phone, state: leadStateLabel(lead) });
    }
    const recentSnap = await db()
        .collection(provider_quick_lead_1.PROVIDER_QUICK_LEADS_COLLECTION)
        .where('createdAt', '>=', new Date(nowMs - exports.DAY_MS))
        .orderBy('createdAt')
        .get();
    const pending = await (0, query_pages_1.allDocs)(db().collection('users').where('providerStatus', '==', 'pending_review'));
    const pendingApproval = pending
        .map((d) => d.data())
        .filter((u) => u.userType === 'provider' && u.isTestData !== true && !isApproved(u))
        .map((u) => ({
        name: displayNameOf(u),
        ready: interviewDone(u) && (0, provider_document_nudge_1.missingDocumentLabels)(u).length === 0,
        remindersEnded: nowMs - (millisOf(u.createdAt) ?? 0) > provider_outreach_policy_1.ONBOARDING_MAX_AGE_MS,
        optedOut: u.outreachOptOut === true,
    }))
        // Nobody is told to chase an usta who asked us to stop; approving them still counts.
        .filter((p) => p.ready || !p.optedOut);
    const approved = await (0, query_pages_1.allDocs)(db().collection('users').where('providerStatus', '==', 'approved'));
    const approvedNoProduct = [];
    for (const doc of approved) {
        const user = doc.data();
        if (user.userType !== 'provider' || user.isTestData === true || !isProductCategoryUsta(user))
            continue;
        const listings = await db().collection('productListings').where('providerId', '==', doc.id).limit(1).get();
        if (listings.empty)
            approvedNoProduct.push(displayNameOf(user));
    }
    return {
        dayKey: istanbulDayKey(nowMs),
        newLeads24h: recentSnap.docs.filter((d) => d.data().isTestData !== true).length,
        waitingLeads,
        unreachedLeads,
        pendingApproval,
        approvedNoProduct,
    };
}
exports.providerLeadFollowUpDigestCron = (0, scheduler_1.onSchedule)({
    schedule: '0 9 * * *',
    timeZone: 'Europe/Istanbul',
    secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS],
}, async () => {
    const nowMs = Date.now();
    const settings = await loadSettings(nowMs);
    if (!settings.enabled)
        return;
    const digest = buildDigest(await collectDigest(nowMs));
    const recipientEmail = await (0, provider_quick_lead_1.resolveLeadAlertRecipient)();
    const emailResult = await (0, email_provider_1.sendEmailNotification)({
        toEmail: recipientEmail,
        subject: digest.subject,
        body: digest.body,
    }).catch((error) => ({ status: 'failed', errorMessage: error instanceof Error ? error.message : String(error) }));
    // Always also stored, so the digest exists even when email is down.
    await db()
        .collection('ownerReports')
        .doc(`usta-takip-${istanbulDayKey(nowMs)}`)
        .set({
        kind: 'provider_lead_follow_up_digest',
        subject: digest.subject,
        body: digest.body,
        recipientEmail,
        emailStatus: emailResult.status ?? 'unknown',
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    await (0, staff_alert_1.notifyStaffOfEvent)('Usta takip özeti', digest.pushBody, { type: 'provider_lead_follow_up_digest' }).catch(() => undefined);
    console.log('PROVIDER_LEAD_FOLLOW_UP_DIGEST', { emailStatus: emailResult.status });
});
