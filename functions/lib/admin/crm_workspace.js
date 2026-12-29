"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSupervisorCrmSnapshot = exports.reassignSuspendedAgentWork = exports.listCrmTasks = exports.completeCrmTask = exports.createCrmTask = exports.listCrmCases = exports.logCaseManualContact = exports.getCrmCaseDetail = exports.reopenCrmCase = exports.resolveCrmCase = exports.addCrmCaseNote = exports.assignCrmCase = exports.updateCrmCase = exports.createCrmCase = exports.getAdminProvider360 = exports.getAdminCustomer360 = exports.getAgentCrmDashboard = exports.resolveCrmCaseAutomation = exports.CRM_AUTOMATION_KEY = exports.adminTriggerCustomAiCall = exports.adminTriggerSatisfactionCall = exports.CRM_ACTIVITY_TYPES = exports.CRM_QUEUES = exports.CRM_CASE_PRIORITIES = exports.CRM_CASE_STATUSES = exports.CRM_CASE_TYPES = void 0;
exports.crmTimeMs = crmTimeMs;
exports.isOpenCaseStatus = isOpenCaseStatus;
exports.orderCasesForList = orderCasesForList;
exports.isTaskOverdue = isTaskOverdue;
exports.filterTasksForView = filterTasksForView;
exports.shouldFilterByTestRun = shouldFilterByTestRun;
exports.routeCaseQueue = routeCaseQueue;
exports.deterministicAgentPick = deterministicAgentPick;
exports.sanitizeCrmProjection = sanitizeCrmProjection;
exports.appendCaseActivity = appendCaseActivity;
exports.nextCaseNumber = nextCaseNumber;
exports.getCaseSummaryCore = getCaseSummaryCore;
exports.loadAgentsForQueue = loadAgentsForQueue;
exports.shouldNotifyProviderApplicationStaff = shouldNotifyProviderApplicationStaff;
exports.getAgentCrmDashboardHandler = getAgentCrmDashboardHandler;
exports.getAdminCustomer360Handler = getAdminCustomer360Handler;
exports.getAdminProvider360Handler = getAdminProvider360Handler;
exports.createCrmCaseHandler = createCrmCaseHandler;
exports.createProviderApplicationCase = createProviderApplicationCase;
exports.createCorporateOnboardingCase = createCorporateOnboardingCase;
exports.createCancellationRequestCase = createCancellationRequestCase;
exports.createAccountDeletionCase = createAccountDeletionCase;
exports.createCustomerSatisfactionCase = createCustomerSatisfactionCase;
exports.updateCrmCaseHandler = updateCrmCaseHandler;
exports.assignCrmCaseHandler = assignCrmCaseHandler;
exports.addCaseNoteCore = addCaseNoteCore;
exports.addCrmCaseNoteHandler = addCrmCaseNoteHandler;
exports.resolveCrmCaseHandler = resolveCrmCaseHandler;
exports.resolveCrmCaseSystemCore = resolveCrmCaseSystemCore;
exports.safeEqualStrings = safeEqualStrings;
exports.reopenCrmCaseHandler = reopenCrmCaseHandler;
exports.getCrmCaseDetailHandler = getCrmCaseDetailHandler;
exports.logManualContactCore = logManualContactCore;
exports.logCaseManualContactHandler = logCaseManualContactHandler;
exports.listCrmCasesHandler = listCrmCasesHandler;
exports.createCrmTaskHandler = createCrmTaskHandler;
exports.completeCrmTaskHandler = completeCrmTaskHandler;
exports.listCrmTasksHandler = listCrmTasksHandler;
exports.reassignSuspendedAgentWorkHandler = reassignSuspendedAgentWorkHandler;
exports.getSupervisorCrmSnapshotHandler = getSupervisorCrmSnapshotHandler;
const crypto_1 = require("crypto");
const firestore_1 = require("firebase-admin/firestore");
const params_1 = require("firebase-functions/params");
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const voice_outbound_satisfaction_call_1 = require("../support/voice_outbound_satisfaction_call");
const phone_verification_core_1 = require("../identity/phone_verification_core");
const admin_control_center_1 = require("./admin_control_center");
const notification_engine_1 = require("../notifications/notification_engine");
const admin_operations_1 = require("./admin_operations");
const staff_permissions_1 = require("./staff_permissions");
const provider_finance_private_1 = require("../payments/provider_finance_private");
const db = () => (0, admin_sdk_1.adminFirestore)();
const MAX_PAGE = 50;
// Red team 2026-12-13 ("rozet görünüyor, tıklayınca ulaşamıyoruz"): the menu
// badges and the lists behind them each read an unordered `limit(50)` slice of
// crm_cases / crm_tasks, so with 166 live cases the badge counted one random
// 50 and the list showed another. Counters now scan every row (only the
// fields they need); lists scan up to LIST_SCAN_LIMIT, order in memory and
// only then cut to the page size.
const COUNT_SCAN_LIMIT = 1000;
const LIST_SCAN_LIMIT = 500;
const MAX_WORK_LIST_PAGE = 200;
const DAY_MS = 24 * 60 * 60 * 1000;
const ISTANBUL_OFFSET_MS = 3 * 60 * 60 * 1000;
exports.CRM_CASE_TYPES = [
    'customer_request', 'provider_request', 'job_problem', 'payment_question',
    'cancellation', 'refund_request', 'correction_required', 'quality_problem',
    'dispute', 'emergency', 'accounting_review', 'technical_problem', 'complaint',
    'corporate_onboarding', 'customer_satisfaction_call', 'custom_ai_call',
];
exports.CRM_CASE_STATUSES = [
    'new', 'assigned', 'in_progress', 'waiting_for_customer', 'waiting_for_provider',
    'waiting_for_internal_team', 'escalated', 'resolved', 'closed', 'reopened',
];
exports.CRM_CASE_PRIORITIES = ['low', 'normal', 'high', 'urgent', 'critical'];
exports.CRM_QUEUES = [
    'customer_support', 'provider_onboarding', 'provider_operations', 'emergency_dispatch',
    'quality_control', 'disputes', 'accounting', 'payment_support', 'technical_support',
    'corporate_onboarding',
];
exports.CRM_ACTIVITY_TYPES = [
    'case_created', 'agent_assigned', 'status_changed', 'priority_changed',
    'customer_contacted', 'provider_contacted', 'note_added', 'task_created',
    'task_completed', 'escalated', 'supervisor_intervention', 'job_action',
    'dispute_action', 'resolution', 'reopened',
];
const PRIVATE_DENY = new Set([
    'iban', 'taxNumber', 'identityNumber', 'homeAddress', 'subMerchantKey',
    'subMerchantExternalId', 'refreshToken', 'apiKey', 'secretKey',
]);
function text(value) {
    return String(value ?? '').trim();
}
/**
 * Page size for the two work lists (cases, tasks): a badge may count more than
 * 50 rows, and the list behind it has to be able to show them. Every other
 * list keeps MAX_PAGE.
 */
function boundedWorkListLimit(value) {
    const n = Number(value ?? 25);
    if (!Number.isFinite(n) || n < 1)
        return 25;
    return Math.min(MAX_WORK_LIST_PAGE, Math.floor(n));
}
/**
 * Epoch ms of a stored time, whatever wrote it: a Firestore Timestamp, a Date,
 * the `{_seconds}` shape a Timestamp has after sanitizeCrmProjection, epoch ms,
 * or an ISO string (createCrmTask stores the client's `dueAt` as sent).
 */
function crmTimeMs(value) {
    if (value == null || value === '')
        return null;
    if (value instanceof Date)
        return Number.isNaN(value.getTime()) ? null : value.getTime();
    if (typeof value === 'number')
        return Number.isFinite(value) ? value : null;
    if (typeof value === 'string') {
        const parsed = Date.parse(value);
        return Number.isNaN(parsed) ? null : parsed;
    }
    if (typeof value === 'object') {
        const v = value;
        if (typeof v.toMillis === 'function')
            return v.toMillis();
        if (typeof v.toDate === 'function')
            return v.toDate().getTime();
        const seconds = Number(v._seconds ?? v.seconds);
        if (Number.isFinite(seconds))
            return seconds * 1000;
    }
    return null;
}
function isOpenCaseStatus(status) {
    return !['resolved', 'closed'].includes(text(status));
}
/** Open cases first, then the newest; the list a support agent works from the top. */
function orderCasesForList(rows, limit) {
    return [...rows]
        .sort((a, b) => {
        const openDiff = Number(isOpenCaseStatus(b.data.status)) - Number(isOpenCaseStatus(a.data.status));
        if (openDiff !== 0)
            return openDiff;
        return (crmTimeMs(b.data.createdAt) ?? 0) - (crmTimeMs(a.data.createdAt) ?? 0);
    })
        .slice(0, limit);
}
/** The one definition of "overdue", shared by the menu badge and the Gecikenler list. */
function isTaskOverdue(task, nowMs) {
    const due = crmTimeMs(task.dueAt);
    return due !== null && due < nowMs && text(task.status) !== 'completed';
}
/** [start, end) of the Türkiye calendar day that contains nowMs. */
function istanbulDayBounds(nowMs) {
    const start = Math.floor((nowMs + ISTANBUL_OFFSET_MS) / DAY_MS) * DAY_MS - ISTANBUL_OFFSET_MS;
    return [start, start + DAY_MS];
}
/**
 * Rows of crm_tasks for one tab of the Görevler screen. Works on the RAW
 * documents: the old filter ran after sanitizeCrmProjection had flattened every
 * Timestamp, so `dueAt.toDate` was gone and "Gecikenler" / "Bugün" were always
 * empty. An unknown view returns every row, as before.
 *
 * Order: unfinished first, then the earliest due date (overdue on top, no due
 * date last), then the newest. "completed" lists the latest completion first.
 */
function filterTasksForView(rows, view, staffId, nowMs) {
    const done = (t) => text(t.status) === 'completed';
    const [dayStart, dayEnd] = istanbulDayBounds(nowMs);
    const keep = (t) => {
        switch (view) {
            case 'mine':
                return text(t.assignedAgentId) === staffId;
            case 'unassigned':
                return !text(t.assignedAgentId) && !done(t);
            case 'all':
                return !done(t);
            case 'overdue':
                return isTaskOverdue(t, nowMs);
            case 'today': {
                const due = crmTimeMs(t.dueAt);
                return due !== null && due >= dayStart && due < dayEnd;
            }
            case 'completed':
                return done(t);
            default:
                return true;
        }
    };
    const picked = rows.filter((r) => keep(r.data));
    if (view === 'completed') {
        return picked.sort((a, b) => (crmTimeMs(b.data.completedAt) ?? 0) - (crmTimeMs(a.data.completedAt) ?? 0));
    }
    return picked.sort((a, b) => {
        const doneDiff = Number(done(a.data)) - Number(done(b.data));
        if (doneDiff !== 0)
            return doneDiff;
        const dueA = crmTimeMs(a.data.dueAt) ?? Number.POSITIVE_INFINITY;
        const dueB = crmTimeMs(b.data.dueAt) ?? Number.POSITIVE_INFINITY;
        if (dueA !== dueB)
            return dueA < dueB ? -1 : 1;
        return (crmTimeMs(b.data.createdAt) ?? 0) - (crmTimeMs(a.data.createdAt) ?? 0);
    });
}
function correlationId() {
    return `crm_${(0, crypto_1.randomUUID)().replace(/-/g, '').slice(0, 16)}`;
}
// Sandbox testRunId isolates concurrent test runs and is always non-empty
// by construction. For live, different writers have stored this field
// inconsistently (null vs '' vs missing, depending on which handler wrote
// the doc) — an exact-match `.where('testRunId', '==', '')` filter excludes
// every doc that doesn't happen to hold that exact representation, which
// silently hid every live crm_cases/crm_tasks document from every live
// dashboard, queue, and supervisor screen. Scope by environment alone for
// live; only filter by testRunId in sandbox, where isolation actually
// matters and the value is guaranteed.
function shouldFilterByTestRun(environment, testRunId) {
    return environment === 'sandbox' && Boolean(testRunId);
}
function scopeByTestRun(query, environment, testRunId) {
    return shouldFilterByTestRun(environment, testRunId)
        ? query.where('testRunId', '==', testRunId)
        : query;
}
function requestEnvironment(request, ctx) {
    const fromRequest = text(request.data?.environment);
    if (fromRequest === 'live' || fromRequest === 'sandbox')
        return fromRequest;
    const testRunId = text(request.data?.testRunId);
    if (testRunId)
        return 'sandbox';
    return ctx.environment === 'live' ? 'live' : 'sandbox';
}
function assertSandboxCtx(ctx, data, testRunId, requestedEnvironment) {
    const environment = requestedEnvironment ?? ctx.environment;
    (0, admin_control_center_1.assertEnvironmentIsolation)({ ...data, environment: data.environment ?? (data.isTestData ? 'sandbox' : 'live') }, environment, testRunId ?? ctx.testRunId);
}
function routeCaseQueue(caseType, priority) {
    const type = text(caseType);
    const prio = text(priority);
    if (type === 'emergency')
        return 'emergency_dispatch';
    if (type === 'payment_question' || type === 'refund_request')
        return 'payment_support';
    if (type === 'accounting_review')
        return 'accounting';
    if (type === 'dispute' || type === 'complaint')
        return 'disputes';
    if (type === 'quality_problem' || type === 'correction_required')
        return 'quality_control';
    if (type === 'technical_problem')
        return 'technical_support';
    if (type === 'provider_request')
        return 'provider_onboarding';
    if (type === 'corporate_onboarding')
        return 'corporate_onboarding';
    if (type.startsWith('provider'))
        return 'provider_operations';
    if (prio === 'critical' || prio === 'urgent')
        return 'customer_support';
    return 'customer_support';
}
function deterministicAgentPick(queue, agents, seed) {
    if (!agents.length)
        return null;
    const sorted = [...agents].sort((a, b) => a.workload - b.workload || a.id.localeCompare(b.id));
    const hash = (0, crypto_1.createHash)('sha256').update(`${queue}:${seed}`).digest('hex');
    const idx = parseInt(hash.slice(0, 8), 16) % sorted.length;
    const bucket = sorted.filter((a) => a.workload === sorted[0].workload);
    const pick = bucket[parseInt(hash.slice(8, 16), 16) % bucket.length] ?? sorted[idx];
    return pick?.id ?? null;
}
function sanitizeCrmProjection(input) {
    const out = {};
    for (const [key, value] of Object.entries(input)) {
        if (PRIVATE_DENY.has(key))
            continue;
        if (Array.isArray(value)) {
            out[key] = value.map((item) => (item && typeof item === 'object' ? sanitizeCrmProjection(item) : item));
        }
        else if (value && typeof value === 'object') {
            out[key] = sanitizeCrmProjection(value);
        }
        else {
            out[key] = value;
        }
    }
    return out;
}
async function appendCaseActivity(params) {
    const ref = db().collection('crm_case_activities').doc();
    await ref.set({
        activityId: ref.id,
        caseId: params.caseId,
        action: params.action,
        actorStaffId: params.actorStaffId,
        actorRole: params.actorRole,
        targetType: params.targetType,
        targetId: params.targetId,
        metadata: sanitizeCrmProjection(params.metadata ?? {}),
        correlationId: params.correlation,
        environment: params.environment,
        testRunId: params.testRunId || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        immutable: true,
    });
    return ref.id;
}
async function nextCaseNumber() {
    const year = new Date().getFullYear();
    const counterRef = db().collection('crm_counters').doc(`cases_${year}`);
    const next = await db().runTransaction(async (tx) => {
        const snap = await tx.get(counterRef);
        const seq = Number(snap.data()?.seq ?? 0) + 1;
        tx.set(counterRef, { seq, updatedAt: firestore_1.FieldValue.serverTimestamp() }, { merge: true });
        return seq;
    });
    return `CS-${year}-${String(next).padStart(6, '0')}`;
}
function caseProjection(id, data) {
    return sanitizeCrmProjection({
        caseId: id,
        caseNumber: data.caseNumber,
        caseType: data.caseType,
        priority: data.priority,
        status: data.status,
        customerId: data.customerId,
        providerId: data.providerId,
        jobId: data.jobId,
        assignedAgentId: data.assignedAgentId,
        assignedTeam: data.assignedTeam,
        queue: data.queue,
        subject: data.subject,
        description: data.description,
        tags: data.tags,
        slaDeadlineAt: data.slaDeadlineAt,
        nextActionAt: data.nextActionAt,
        resolutionCode: data.resolutionCode,
        environment: data.environment,
        testRunId: data.testRunId,
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
        resolvedAt: data.resolvedAt,
        isLocked: data.isLocked === true,
        // 2026-10-12 red-team denetimi: bu alanlar Firestore'da zaten yazılıyordu
        // (voice_call_webhook.ts, voice_outbound_satisfaction_call.ts) ama bu
        // projeksiyon onları süzüyordu — "arandı mı?" sorusuna CRM'den hiç
        // cevap verilemiyordu çünkü veri vardı, ekrana gelmiyordu.
        source: data.source,
        voiceConversationId: data.voiceConversationId,
        recordingUrl: data.recordingUrl,
        outboundCallTriggered: data.outboundCallTriggered === true,
        outboundCallAt: data.outboundCallAt,
        outboundCallConversationId: data.outboundCallConversationId,
        outboundCallCompletedAt: data.outboundCallCompletedAt,
        lastManualContactAt: data.lastManualContactAt,
        lastManualContactKind: data.lastManualContactKind,
    });
}
/**
 * Owner request 2026-10-16 (live, while reviewing the CRM "Destek Kayıtları"
 * screen): "başvuran ismi ve mesleği gözüksün, İsimsiz başvuru istemiyorum" —
 * a case's `subject` froze the applicant's name as of case-creation time
 * (often blank then, see phone_otp.ts's root-cause fix for why), so a name
 * added to the user doc later never showed up. Joins the CURRENT name/trade
 * off `users/{providerId or customerId}` at read time instead, so it stays
 * correct even after a backfill or a later profile edit. Read-only, bounded
 * by the caller's own case-list limit.
 */
async function joinApplicantInfo(cases) {
    const ids = Array.from(new Set(cases.map((c) => text(c.providerId) || text(c.customerId)).filter(Boolean)));
    if (ids.length === 0)
        return cases;
    const snaps = await Promise.all(ids.map((id) => db().collection('users').doc(id).get()));
    const byId = new Map(snaps.map((s) => [s.id, (s.data() ?? {})]));
    return cases.map((c) => {
        const personId = text(c.providerId) || text(c.customerId);
        const person = personId ? byId.get(personId) : undefined;
        if (!person)
            return c;
        return {
            ...c,
            applicantName: text(person.fullName) || text(person.displayName) || text(person.firstName) || '',
            applicantProfession: text(person.primaryCategory) || text(person.profession) || '',
            // Owner request 2026-10-18: the new "Özel AI Araması" screen should
            // open pre-filled from a case instead of staff retyping the number —
            // reuses this same join rather than a second users/{id} read.
            applicantPhone: (0, phone_verification_core_1.normalizePhoneE164)(text(person.phoneNumberE164 ?? person.phoneNumber)) || '',
        };
    });
}
/**
 * Owner request 2026-10-19: "chat ai sistem içerisinde gezinsin, chatgpt
 * gibi davranmasın" — when staff open the Rehber chat from inside a
 * specific case (caseId passed on the request), fetch that case's current
 * full detail synchronously before calling Claude, instead of only the
 * generic top-5-per-category snapshot. Same `cases.read` gate as every
 * other case read path.
 */
async function getCaseSummaryCore(ctx, caseId) {
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'cases.read');
    if (!caseId)
        return null;
    const snap = await db().collection('crm_cases').doc(caseId).get();
    if (!snap.exists)
        return null;
    const data = snap.data();
    assertSandboxCtx(ctx, data, ctx.testRunId, ctx.environment);
    const [withApplicant] = await joinApplicantInfo([caseProjection(snap.id, data)]);
    return withApplicant;
}
async function loadAgentsForQueue(queue, testRunId) {
    const snap = await db().collection('staff').where('employmentStatus', '==', 'active').limit(100).get();
    return snap.docs
        .map((doc) => ({ id: doc.id, data: doc.data() }))
        .filter((row) => {
        if (testRunId && text(row.data.testRunId) !== testRunId)
            return false;
        const perms = row.data.permissions;
        if (queue === 'accounting')
            return perms?.['accounting.review'] === true;
        if (queue === 'payment_support')
            return perms?.['payments.read_masked'] === true;
        if (queue === 'disputes')
            return perms?.['disputes.manage'] === true;
        if (queue === 'quality_control')
            return perms?.['quality.manage'] === true;
        if (queue === 'emergency_dispatch')
            return perms?.['emergency.read'] === true;
        return perms?.['cases.read'] === true || perms?.['crm.access'] === true;
    })
        .map((row) => ({
        id: row.id,
        workload: Number(row.data.assignedOpenCases ?? row.data.assignedOpenTasks ?? 0),
    }));
}
function shouldNotifyProviderApplicationStaff(staffId, staff, assignedAgentId, testRunId) {
    if (text(staff.employmentStatus) !== 'active')
        return false;
    if (testRunId && text(staff.testRunId) !== testRunId)
        return false;
    if (!testRunId && text(staff.testRunId))
        return false;
    if (staffId === assignedAgentId)
        return true;
    const permissions = staff.permissions;
    const role = text(staff.roleTemplate ?? staff.role);
    return role === 'super_admin'
        || role === 'admin'
        || permissions?.['providers.approve'] === true;
}
async function getAgentCrmDashboardHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'dashboard.read');
    const environment = text(request.data?.environment) === 'live' ? 'live' : 'sandbox';
    const testRunId = text(request.data?.testRunId) || ctx.testRunId;
    const agentId = ctx.staffId;
    // Counters cover every row, not a page: only the counted fields are read.
    const cases = await scopeByTestRun(db().collection('crm_cases').where('environment', '==', environment), environment, testRunId).select('status', 'caseType', 'priority', 'assignedAgentId', 'resolvedAt').limit(COUNT_SCAN_LIMIT).get();
    const tasks = await scopeByTestRun(db().collection('crm_tasks').where('environment', '==', environment), environment, testRunId).select('dueAt', 'status').limit(COUNT_SCAN_LIMIT).get();
    if (cases.size >= COUNT_SCAN_LIMIT || tasks.size >= COUNT_SCAN_LIMIT) {
        console.warn('CRM_DASHBOARD_COUNT_TRUNCATED', { environment, cases: cases.size, tasks: tasks.size });
    }
    const now = Date.now();
    const mine = cases.docs.filter((d) => text(d.data().assignedAgentId) === agentId);
    const countBy = (pred) => cases.docs.filter((d) => pred(d.data())).length;
    const taskCount = (pred) => tasks.docs.filter((d) => pred(d.data())).length;
    const isOpen = (s) => isOpenCaseStatus(s);
    // "Bugün kaç müşteri / kaç usta kayıt oldu" — daily signup counters.
    // isTestData is scoped in-memory (matchesEnvironmentScope), not via a
    // Firestore `==` filter, for the same reason as listAdminCustomers /
    // listAdminApprovedProviders: real accounts that never wrote isTestData
    // would otherwise be silently excluded from the live count.
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todaySignupsSnap = await db().collection('users')
        .where('createdAt', '>=', firestore_1.Timestamp.fromDate(todayStart))
        .limit(500)
        .get();
    const isTest = environment === 'sandbox';
    const todaySignups = todaySignupsSnap.docs
        .map((d) => d.data())
        .filter((data) => (0, admin_operations_1.matchesEnvironmentScope)(data, isTest));
    const pendingFinance = await db().collection('providerFinancePrivate')
        .where('reviewStatus', 'in', [...provider_finance_private_1.PENDING_FINANCE_REVIEW_STATUSES])
        .select('isTestData')
        .get();
    return {
        assignedCases: mine.filter((d) => isOpen(text(d.data().status))).length,
        urgentCases: countBy((d) => isOpen(text(d.status)) && ['urgent', 'critical'].includes(text(d.priority))),
        overdueTasks: taskCount((d) => isTaskOverdue(d, now)),
        // Menu badge for "Destek Kayıtları": every case that is not resolved/closed.
        openCases: countBy((d) => isOpen(text(d.status))),
        waitingForCustomer: countBy((d) => text(d.status) === 'waiting_for_customer'),
        waitingForProvider: countBy((d) => text(d.status) === 'waiting_for_provider'),
        waitingForInternalTeam: countBy((d) => text(d.status) === 'waiting_for_internal_team'),
        unresolvedComplaints: countBy((d) => text(d.caseType) === 'complaint' && isOpen(text(d.status))),
        emergencyCases: countBy((d) => text(d.caseType) === 'emergency' && isOpen(text(d.status))),
        resolvedToday: countBy((d) => {
            const resolvedAt = d.resolvedAt?.toDate?.();
            if (!resolvedAt)
                return false;
            const start = new Date();
            start.setHours(0, 0, 0, 0);
            return resolvedAt >= start;
        }),
        myQueueCount: mine.length,
        newCustomersToday: todaySignups.filter((d) => (0, admin_operations_1.isCustomerUser)(d)).length,
        newProvidersToday: todaySignups.filter((d) => (0, admin_operations_1.isAnyProviderUser)(d)).length,
        // Menu badge and card: ustas whose IBAN/tax details wait for a decision.
        providerFinancePending: pendingFinance.docs.filter((d) => (0, admin_operations_1.matchesEnvironmentScope)(d.data(), isTest)).length,
        environment,
        testRunId,
    };
}
async function getAdminCustomer360Handler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'customers.read');
    const customerId = text(request.data?.customerId);
    if (!customerId)
        throw new https_1.HttpsError('invalid-argument', 'Müşteri kimliği gerekli.');
    const userSnap = await db().collection('users').doc(customerId).get();
    if (!userSnap.exists)
        throw new https_1.HttpsError('not-found', 'Müşteri bulunamadı.');
    const user = userSnap.data();
    assertSandboxCtx(ctx, user, text(request.data?.testRunId) || ctx.testRunId, requestEnvironment(request, ctx));
    const identity = (0, admin_operations_1.customerIdentityProjection)(customerId, user);
    const jobsSnap = await db().collection('jobs').where('customerId', '==', customerId).limit(25).get();
    const jobs = jobsSnap.docs.map((d) => sanitizeCrmProjection({
        id: d.id,
        status: d.data().status,
        paymentState: d.data().paymentState,
        title: d.data().title,
        createdAt: d.data().createdAt,
    }));
    const casesSnap = await db().collection('crm_cases').where('customerId', '==', customerId).limit(25).get();
    const cases = casesSnap.docs.map((d) => caseProjection(d.id, d.data()));
    const notesSnap = await db().collection('crm_case_activities')
        .where('targetType', '==', 'customer')
        .where('targetId', '==', customerId)
        .orderBy('createdAt', 'desc')
        .limit(25)
        .get().catch(async () => ({ docs: [] }));
    return {
        identity,
        accountStatus: identity.accountStatus,
        identityWarnings: identity.warnings,
        activeJobs: jobs.filter((j) => !['completed', 'cancelled', 'closed'].includes(text(j.status))),
        historicalJobs: jobs,
        cancellations: jobs.filter((j) => text(j.status).includes('cancel')),
        paymentSummary: {
            paidHeld: jobs.filter((j) => text(j.paymentState) === 'paid_held').length,
            released: jobs.filter((j) => text(j.paymentState) === 'provider_release_approved').length,
        },
        supportCases: cases,
        disputes: cases.filter((c) => text(c.caseType) === 'dispute'),
        contactHistory: notesSnap.docs.map((d) => sanitizeCrmProjection(d.data())),
        communicationPreferences: {
            email: Boolean(user.emailNotificationsEnabled ?? true),
            sms: Boolean(user.smsNotificationsEnabled ?? true),
            inApp: Boolean(user.inAppNotificationsEnabled ?? true),
        },
    };
}
async function getAdminProvider360Handler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'providers.read');
    const providerId = text(request.data?.providerId);
    if (!providerId)
        throw new https_1.HttpsError('invalid-argument', 'Usta kimliği gerekli.');
    const userSnap = await db().collection('users').doc(providerId).get();
    if (!userSnap.exists)
        throw new https_1.HttpsError('not-found', 'Usta bulunamadı.');
    const user = userSnap.data();
    assertSandboxCtx(ctx, user, text(request.data?.testRunId) || ctx.testRunId, requestEnvironment(request, ctx));
    const operational = (0, admin_operations_1.providerMapProjection)(providerId, user);
    const financeSnap = await db().collection('providerFinancePrivate').doc(providerId).get();
    const finance = financeSnap.exists ? financeSnap.data() : {};
    const trustSnap = await db().collection('provider_trust_profiles').doc(providerId).get();
    const trust = trustSnap.exists ? trustSnap.data() : {};
    return sanitizeCrmProjection({
        ...operational,
        // providerMapProjection masks contact info by default (it's shared with
        // the provider map, a lower-trust surface). This handler is already
        // gated on providers.read above, so agents calling/emailing an
        // applicant need the real values — override the masked fields here
        // rather than loosening the shared map projection.
        maskedEmail: text(user.email),
        maskedPhone: text(user.phoneNumber),
        approvalStatus: user.providerStatus ?? user.reviewStatus,
        suspensionStatus: user.providerStatus === 'suspended' ? 'suspended' : 'active',
        documentReviewStatus: user.documentsApproved === true ? 'approved' : 'pending',
        financeEligibilityStatus: finance.status ?? user.paymentEligible ?? false,
        invoiceCapability: user.invoiceCapable === true,
        expenseVoucherEligible: user.expenseVoucherEligible === true,
        qualityHistoryCount: Number(user.qualityReviewCount ?? 0),
        supportHistoryCount: Number(user.supportCaseCount ?? 0),
        // Call-center agents (provider_operations_agent) read this while
        // interviewing a new applicant, to know at a glance what's still
        // missing — a brand-new applicant has no trust profile yet at all,
        // which is itself the "zayıf profil" signal.
        hasTrustProfile: trustSnap.exists,
        academyStatus: text(trust.mandatoryTrainingStatus) || 'not_started',
        trustScore: trust.trustScore ?? null,
        trustLevel: trust.trustLevel ?? 'yeni',
        acceptsDiscoveryJobs: user.acceptsDiscoveryJobs === true,
        mapCoverage: {
            city: operational.serviceCity,
            districts: operational.serviceDistricts,
            neighborhoods: operational.serviceNeighborhoods,
        },
    });
}
async function createCrmCaseHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'cases.create');
    const environment = text(request.data?.environment) === 'live' ? 'live' : 'sandbox';
    const testRunId = text(request.data?.testRunId) || ctx.testRunId;
    const caseType = text(request.data?.caseType);
    const priority = text(request.data?.priority) || 'normal';
    if (!exports.CRM_CASE_TYPES.includes(caseType)) {
        throw new https_1.HttpsError('invalid-argument', 'Geçersiz kayıt türü.');
    }
    if (!exports.CRM_CASE_PRIORITIES.includes(priority)) {
        throw new https_1.HttpsError('invalid-argument', 'Geçersiz öncelik.');
    }
    const queue = routeCaseQueue(caseType, priority);
    const corr = correlationId();
    const caseNumber = await nextCaseNumber();
    const ref = db().collection('crm_cases').doc();
    const agents = await loadAgentsForQueue(queue, testRunId);
    const assignedAgentId = deterministicAgentPick(queue, agents, `${caseNumber}:${caseType}`);
    const payload = {
        caseId: ref.id,
        caseNumber,
        caseType,
        priority,
        status: assignedAgentId ? 'assigned' : 'new',
        customerId: text(request.data?.customerId) || null,
        providerId: text(request.data?.providerId) || null,
        jobId: text(request.data?.jobId) || null,
        assignedAgentId,
        assignedTeam: text(request.data?.assignedTeam) || queue,
        queue,
        subject: text(request.data?.subject),
        description: text(request.data?.description),
        tags: Array.isArray(request.data?.tags) ? (request.data?.tags).map(String) : [],
        slaDeadlineAt: null,
        nextActionAt: null,
        environment,
        isTestData: environment === 'sandbox',
        testRunId,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
        resolvedAt: null,
        resolutionCode: null,
        isLocked: false,
    };
    if (!payload.subject)
        throw new https_1.HttpsError('invalid-argument', 'Konu gerekli.');
    await ref.set(payload);
    await appendCaseActivity({
        caseId: ref.id,
        action: 'case_created',
        actorStaffId: ctx.staffId,
        actorRole: ctx.roleTemplate,
        targetType: 'case',
        targetId: ref.id,
        metadata: { queue, caseType, priority },
        environment,
        testRunId,
        correlation: corr,
    });
    if (assignedAgentId) {
        await appendCaseActivity({
            caseId: ref.id,
            action: 'agent_assigned',
            actorStaffId: ctx.staffId,
            actorRole: ctx.roleTemplate,
            targetType: 'staff',
            targetId: assignedAgentId,
            metadata: { queue },
            environment,
            testRunId,
            correlation: corr,
        });
    }
    await (0, staff_permissions_1.writeStaffAudit)({
        action: 'crm_case_created',
        actorStaffId: ctx.staffId,
        targetType: 'crm_case',
        targetId: ref.id,
        correlationId: corr,
        environment,
        testRunId,
    });
    return { ok: true, case: caseProjection(ref.id, payload) };
}
/**
 * Shared by every system-triggered (non-staff-initiated) case auto-creation
 * path below — same crm_cases/crm_case_activities shape createCrmCaseHandler
 * writes for a staff-created case, just with actorStaffId/actorRole:'system'
 * instead of a human ctx, and no writeStaffAudit (there is no staff actor).
 */
async function createSystemCase(params) {
    const { caseType, environment, testRunId, subject, description, tags, source, } = params;
    const queue = routeCaseQueue(caseType, 'normal');
    const corr = correlationId();
    const deterministicProviderCaseId = caseType === 'provider_request'
        ? `provider_application_${(0, crypto_1.createHash)('sha256').update(source).digest('hex').slice(0, 32)}`
        // Satisfaction case id is derived from jobId (not a source hash) so the
        // outbound AI call trigger and its post-call webhook can both compute
        // the same doc id from jobId alone, without passing a caseId around.
        : caseType === 'customer_satisfaction_call' && params.jobId
            ? (0, voice_outbound_satisfaction_call_1.satisfactionCaseId)(params.jobId)
            : '';
    const ref = deterministicProviderCaseId
        ? db().collection('crm_cases').doc(deterministicProviderCaseId)
        : db().collection('crm_cases').doc();
    const existing = await ref.get();
    if (existing.exists)
        return;
    const caseNumber = await nextCaseNumber();
    const agents = await loadAgentsForQueue(queue, testRunId);
    const assignedAgentId = deterministicAgentPick(queue, agents, `${caseNumber}:${source}`);
    const payload = {
        caseId: ref.id,
        caseNumber,
        caseType,
        priority: 'normal',
        status: assignedAgentId ? 'assigned' : 'new',
        customerId: params.customerId ?? null,
        providerId: params.providerId ?? null,
        jobId: params.jobId ?? null,
        assignedAgentId,
        assignedTeam: queue,
        queue,
        subject,
        description,
        tags,
        slaDeadlineAt: null,
        nextActionAt: null,
        environment,
        isTestData: environment === 'sandbox',
        testRunId: testRunId || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
        resolvedAt: null,
        resolutionCode: null,
        isLocked: false,
    };
    await ref.set(payload);
    await appendCaseActivity({
        caseId: ref.id,
        action: 'case_created',
        actorStaffId: 'system',
        actorRole: 'system',
        targetType: 'case',
        targetId: ref.id,
        metadata: { queue, caseType, source },
        environment,
        testRunId,
        correlation: corr,
    });
    if (assignedAgentId) {
        await appendCaseActivity({
            caseId: ref.id,
            action: 'agent_assigned',
            actorStaffId: 'system',
            actorRole: 'system',
            targetType: 'staff',
            targetId: assignedAgentId,
            metadata: { queue },
            environment,
            testRunId,
            correlation: corr,
        });
    }
    if (caseType === 'provider_request') {
        const staffSnap = await db().collection('staff')
            .where('employmentStatus', '==', 'active')
            .limit(100)
            .get();
        const recipients = new Set();
        if (assignedAgentId)
            recipients.add(assignedAgentId);
        for (const staffDoc of staffSnap.docs) {
            const staff = staffDoc.data();
            if (shouldNotifyProviderApplicationStaff(staffDoc.id, staff, assignedAgentId, testRunId))
                recipients.add(staffDoc.id);
        }
        await Promise.all([...recipients].map(async (recipientId) => {
            const isAssignedAgent = recipientId === assignedAgentId;
            await (0, notification_engine_1.createNotificationForUser)(recipientId, 'providerApplicationReceived', {
                title: isAssignedAgent ? 'Yeni usta başvurusu size atandı' : 'Yeni usta başvurusu geldi',
                body: isAssignedAgent
                    ? 'Başvuru CRM Usta Kazanımı kuyruğunuzda mülakat ve belge kontrolü bekliyor.'
                    : 'Yeni başvuru CRM Usta Kazanımı kuyruğuna alındı.',
                actionRoute: '/crm/dashboard',
            }, {
                notificationId: `provider_application_received_${ref.id}_${recipientId}`,
                channelAllowlist: ['inApp'],
            });
        }));
    }
}
/**
 * Auto-creates a provider_onboarding case the moment a usta/keşif operatörü
 * application reaches pending_review, so it lands in a call-center agent's
 * "Kayıtlarım" queue for outbound interview — previously nothing routed a
 * new application anywhere; it only sat on the applicant's own user doc
 * until a staff member happened to open Usta Belge Onayı and notice it.
 * Called from onUserProviderStatusUpdated (index.ts) on the pending_review
 * transition; never called directly by a client.
 */
async function createProviderApplicationCase(providerId, user) {
    const environment = user.isTestData === true ? 'sandbox' : 'live';
    const testRunId = text(user.testRunId ?? user.activeSuperTestRunId);
    const fullName = text(user.fullName) || 'İsimsiz başvuru';
    const category = text(user.primaryCategory) || text(user.profession) || 'Kategori belirtilmedi';
    const city = text(user.serviceCity);
    const isDiscovery = user.acceptsDiscoveryJobs === true;
    const isEmergency = user.acceptsEmergencyJobs === true;
    const roleLabel = isDiscovery ? 'Keşif Operatörü' : 'Usta';
    const phone = text(user.phoneNumber);
    await createSystemCase({
        caseType: 'provider_request',
        environment,
        testRunId,
        providerId,
        subject: `Yeni ${roleLabel.toLowerCase()} başvurusu: ${fullName} — ${category}`,
        description: [
            `Rol: ${roleLabel}`,
            `Kategori: ${category}`,
            city ? `Şehir: ${city}` : null,
            phone ? `Telefon: ${phone}` : null,
            isDiscovery ? 'Keşif işlerini kabul ediyor.' : null,
            isEmergency ? 'Acil işleri kabul ediyor.' : null,
            'Mülakat için arayın ve belge/onay sürecini yürütün.',
        ]
            .filter(Boolean)
            .join('\n'),
        tags: ['provider_onboarding', ...(isDiscovery ? ['discovery_operator'] : [])],
        source: `provider_application_auto:${providerId}`,
    });
}
/**
 * Auto-creates a corporate_onboarding case the moment a new organization is
 * created (createOrganization, organization_system.ts), so a call-center
 * agent follows up with a welcome/onboarding call — previously a corporate
 * signup produced no outbound action for staff at all.
 * Called from onOrganizationCreated (index.ts); never called by a client.
 */
async function createCorporateOnboardingCase(organizationId, org) {
    const environment = org.isTestData === true ? 'sandbox' : 'live';
    const testRunId = text(org.testRunId);
    const name = text(org.displayName) || 'İsimsiz kurum';
    const city = text(org.branchCity ?? org.serviceCity);
    const invoiceEmail = text(org.invoiceEmail);
    await createSystemCase({
        caseType: 'corporate_onboarding',
        environment,
        testRunId,
        customerId: text(org.ownerUserId) || null,
        subject: `Yeni kurumsal kayıt: ${name}`,
        description: [
            `Kurum: ${name}`,
            city ? `Şehir: ${city}` : null,
            invoiceEmail ? `Fatura e-postası: ${invoiceEmail}` : null,
            'Kurumu arayıp sisteme tam entegrasyon için karşılama görüşmesi yapın.',
        ]
            .filter(Boolean)
            .join('\n'),
        tags: ['corporate_onboarding'],
        source: `corporate_onboarding_auto:${organizationId}`,
    });
}
/**
 * A customer asked to cancel a job that is already paid. Nothing moves until a
 * person decides, so it must land in the CRM queue, not only in a log.
 * Called from onJobStatusUpdated (index.ts).
 */
async function createCancellationRequestCase(jobId, job) {
    const title = text(job.title) || text(job.category) || 'İş';
    const reason = text(job.cancelReason);
    await createSystemCase({
        caseType: 'cancellation',
        environment: job.isTestData === true ? 'sandbox' : 'live',
        testRunId: text(job.testRunId),
        customerId: text(job.customerId ?? job.userId) || null,
        providerId: text(job.acceptedProviderId ?? job.providerId) || null,
        jobId,
        subject: `Ödemesi alınmış işte iptal talebi: ${title}`,
        description: [
            `İş: ${title}`,
            reason ? `Müşterinin nedeni: ${reason}` : null,
            `Talepten önceki durum: ${text(job.previousStatus) || 'bilinmiyor'}`,
            'Müşteriyi ve ustayı arayın; iade gerekiyorsa iyzico panelinden yapın.',
        ]
            .filter(Boolean)
            .join('\n'),
        tags: ['cancellation', 'refund'],
        source: `cancel_request_auto:${jobId}`,
    });
}
/** An account deletion must be finished within the promised days, so it needs an owner. */
async function createAccountDeletionCase(uid, processingDays) {
    await createSystemCase({
        caseType: 'customer_request',
        environment: 'live',
        testRunId: '',
        customerId: uid,
        subject: 'Hesap silme talebi',
        description: `Hesap: ${uid}\nEn geç ${processingDays} gün içinde silinmeli. ` +
            'Fatura, ödeme ve uyuşmazlık kayıtları yasal süre boyunca saklanır.',
        tags: ['account_deletion'],
        source: `account_deletion_auto:${uid}`,
    });
}
/**
 * Auto-creates a customer satisfaction-call case the moment a job reaches
 * 'completed', so a call-center agent follows up — previously a completed
 * job produced no outbound customer-satisfaction action for staff.
 * Called from onJobStatusUpdated (index.ts) on the completed transition;
 * never called directly by a client.
 */
async function createCustomerSatisfactionCase(jobId, job) {
    const environment = job.isTestData === true ? 'sandbox' : 'live';
    const testRunId = text(job.testRunId);
    const customerId = text(job.customerId ?? job.userId);
    if (!customerId)
        return;
    const title = text(job.title) || text(job.category) || 'İş';
    const city = text(job.city);
    await createSystemCase({
        caseType: 'customer_satisfaction_call',
        environment,
        testRunId,
        customerId,
        jobId,
        subject: `Memnuniyet araması: ${title}`,
        description: [
            `İş: ${title}`,
            city ? `Şehir: ${city}` : null,
            'İş tamamlandı. Müşteriyi arayıp memnuniyetini teyit edin.',
        ]
            .filter(Boolean)
            .join('\n'),
        tags: ['customer_satisfaction'],
        source: `job_completed_auto:${jobId}`,
    });
    // Real jobs only — never place an actual phone call for a sandbox/test job.
    if (environment === 'live') {
        void (0, voice_outbound_satisfaction_call_1.triggerSatisfactionCall)({ jobId, customerId, job });
    }
}
/**
 * Manual retrigger for a job that completed BEFORE the outbound AI call
 * existed (2026-10-10) — the automatic path only fires on the live
 * `completed` status transition, so an already-completed job never gets a
 * second chance at it. Ensures the CRM case exists (idempotent, same as the
 * automatic path) before placing the call, so the case doc always has its
 * full standard fields rather than just the 3 the call itself writes.
 */
exports.adminTriggerSatisfactionCall = (0, https_1.onCall)({ secrets: [voice_outbound_satisfaction_call_1.ELEVENLABS_API_KEY] }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'jobs.force_closure');
    const jobId = text(request.data?.jobId);
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'jobId gerekli.');
    const jobSnap = await db().collection('jobs').doc(jobId).get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
    const job = jobSnap.data();
    const customerId = text(job.customerId ?? job.userId);
    if (!customerId)
        throw new https_1.HttpsError('failed-precondition', 'İşe bağlı müşteri bulunamadı.');
    await createCustomerSatisfactionCase(jobId, job);
    return { ok: true };
});
/**
 * Owner request 2026-10-18: "konusunu ben belirleyeyim, AI ona göre
 * konuşsun" — a free-form outbound AI call. Staff give a target phone (or a
 * known customer/provider uid to look the phone up from) plus a plain-text
 * topic/instruction; Elif uses that text as her talking points for the call
 * instead of one of the fixed purposes the other triggers use. Creates its
 * own case up front (there's nothing to attach to — unlike satisfaction/
 * onboarding/interview, this call doesn't exist until a staff member starts
 * it) so there's a case_id to echo back on; the shared outbound-call webhook
 * path (voice_call_webhook.ts) auto-resolves it once the call concludes,
 * same as every other outbound call type.
 */
exports.adminTriggerCustomAiCall = (0, https_1.onCall)({ secrets: [voice_outbound_satisfaction_call_1.ELEVENLABS_API_KEY] }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'cases.create');
    const topic = text(request.data?.topic);
    if (!topic)
        throw new https_1.HttpsError('invalid-argument', 'Aramanın konusu/talimatı gerekli.');
    if (topic.length > 2000) {
        throw new https_1.HttpsError('invalid-argument', 'Talimat metni çok uzun (en fazla 2000 karakter).');
    }
    const callTopic = text(request.data?.callTopic);
    if (callTopic.length > voice_outbound_satisfaction_call_1.CUSTOM_CALL_TOPIC_MAX_CHARS) {
        throw new https_1.HttpsError('invalid-argument', `Kısa konu en fazla ${voice_outbound_satisfaction_call_1.CUSTOM_CALL_TOPIC_MAX_CHARS} karakter olabilir.`);
    }
    const customerId = text(request.data?.customerId);
    const providerId = text(request.data?.providerId);
    let toNumber = (0, phone_verification_core_1.normalizePhoneE164)(text(request.data?.toNumber));
    let targetName = text(request.data?.targetName);
    if (!toNumber && (customerId || providerId)) {
        const userSnap = await db().collection('users').doc(customerId || providerId).get();
        const user = (userSnap.data() ?? {});
        toNumber = (0, phone_verification_core_1.normalizePhoneE164)(text(user.phoneNumberE164 ?? user.phoneNumber));
        targetName = targetName || text(user.fullName) || text(user.displayName);
    }
    if (!toNumber)
        throw new https_1.HttpsError('invalid-argument', 'Aranacak telefon numarası bulunamadı.');
    const caseRef = db().collection('crm_cases').doc();
    await caseRef.set({
        caseId: caseRef.id,
        caseNumber: await nextCaseNumber(),
        caseType: 'custom_ai_call',
        priority: 'normal',
        status: 'waiting_for_internal_team',
        customerId: customerId || null,
        providerId: providerId || null,
        // Lets the usta calling rules count this call when no providerId was given.
        targetPhoneE164: toNumber,
        jobId: null,
        assignedAgentId: null,
        assignedTeam: 'customer_support',
        queue: 'customer_support',
        subject: `Özel AI araması: ${topic.slice(0, 80)}`,
        description: topic,
        tags: ['voice_ai', 'custom_call'],
        source: 'voice_ai_outbound_custom',
        environment: 'live',
        isTestData: false,
        testRunId: null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
        resolvedAt: null,
        resolutionCode: null,
        isLocked: false,
        createdByStaffId: ctx.staffId,
    });
    await appendCaseActivity({
        caseId: caseRef.id,
        action: 'case_created',
        actorStaffId: ctx.staffId,
        actorRole: ctx.roleTemplate,
        targetType: 'case',
        targetId: caseRef.id,
        metadata: { source: 'voice_ai_outbound_custom' },
        environment: 'live',
        testRunId: '',
        correlation: correlationId(),
    });
    const callResult = await (0, voice_outbound_satisfaction_call_1.triggerCustomOutboundCall)({
        caseId: caseRef.id,
        targetName: targetName || 'Kullanıcı',
        toNumber,
        topic,
        callTopic,
    });
    if (!callResult.ok) {
        throw new https_1.HttpsError('failed-precondition', 'Arama başlatılamadı — saat 09.00-19.00 dışında olabilir ya da AI arama özelliği kapalı. Kayıt oluşturuldu, CRM\'den tekrar deneyebilirsiniz.');
    }
    return { ok: true, caseId: caseRef.id };
});
async function updateCrmCaseHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'cases.update');
    const caseId = text(request.data?.caseId);
    if (!caseId)
        throw new https_1.HttpsError('invalid-argument', 'Kayıt kimliği gerekli.');
    const ref = db().collection('crm_cases').doc(caseId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Kayıt bulunamadı.');
    const current = snap.data();
    assertSandboxCtx(ctx, current, text(request.data?.testRunId) || ctx.testRunId, requestEnvironment(request, ctx));
    if (current.isLocked === true && !(0, staff_permissions_1.staffHasPermission)(ctx, 'supervisor.manage')) {
        throw new https_1.HttpsError('permission-denied', 'Kritik kayıt kilitli.');
    }
    const corr = correlationId();
    const updates = { updatedAt: firestore_1.FieldValue.serverTimestamp() };
    const status = text(request.data?.status);
    const priority = text(request.data?.priority);
    if (status) {
        if (!exports.CRM_CASE_STATUSES.includes(status)) {
            throw new https_1.HttpsError('invalid-argument', 'Geçersiz durum.');
        }
        updates.status = status;
        await appendCaseActivity({
            caseId,
            action: 'status_changed',
            actorStaffId: ctx.staffId,
            actorRole: ctx.roleTemplate,
            targetType: 'case',
            targetId: caseId,
            metadata: { from: current.status, to: status },
            environment: ctx.environment,
            testRunId: text(current.testRunId),
            correlation: corr,
        });
    }
    if (priority) {
        if (!exports.CRM_CASE_PRIORITIES.includes(priority)) {
            throw new https_1.HttpsError('invalid-argument', 'Geçersiz öncelik.');
        }
        updates.priority = priority;
        await appendCaseActivity({
            caseId,
            action: 'priority_changed',
            actorStaffId: ctx.staffId,
            actorRole: ctx.roleTemplate,
            targetType: 'case',
            targetId: caseId,
            metadata: { from: current.priority, to: priority },
            environment: ctx.environment,
            testRunId: text(current.testRunId),
            correlation: corr,
        });
    }
    await ref.update(updates);
    return { ok: true, caseId };
}
async function assignCrmCaseHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'cases.assign');
    const caseId = text(request.data?.caseId);
    const assignedAgentId = text(request.data?.assignedAgentId);
    if (!caseId || !assignedAgentId)
        throw new https_1.HttpsError('invalid-argument', 'Kayıt ve temsilci gerekli.');
    const ref = db().collection('crm_cases').doc(caseId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Kayıt bulunamadı.');
    const current = snap.data();
    assertSandboxCtx(ctx, current, text(request.data?.testRunId) || ctx.testRunId, requestEnvironment(request, ctx));
    const corr = correlationId();
    await ref.update({
        assignedAgentId,
        status: 'assigned',
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    await appendCaseActivity({
        caseId,
        action: 'agent_assigned',
        actorStaffId: ctx.staffId,
        actorRole: ctx.roleTemplate,
        targetType: 'staff',
        targetId: assignedAgentId,
        metadata: { from: current.assignedAgentId },
        environment: ctx.environment,
        testRunId: text(current.testRunId),
        correlation: corr,
    });
    await (0, staff_permissions_1.writeStaffAudit)({
        action: 'crm_case_assigned',
        actorStaffId: ctx.staffId,
        targetType: 'crm_case',
        targetId: caseId,
        correlationId: corr,
        metadata: { assignedAgentId },
    });
    return { ok: true, caseId, assignedAgentId };
}
/**
 * Shared by the staff-facing callable and the CRM Rehber tool-use loop
 * (crm_rehber_chat.ts) — owner request 2026-10-19: "önemsiz durumları AI
 * kendi halletsin", starting with the lowest-risk action there is, an
 * internal note (never customer/usta-visible, fully reversible). Same
 * permission check either way — the AI can never note something the signed-
 * in staff member couldn't already note themselves.
 */
async function addCaseNoteCore(ctx, caseId, note) {
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'cases.update');
    if (!caseId || !note)
        throw new https_1.HttpsError('invalid-argument', 'Kayıt ve not gerekli.');
    const snap = await db().collection('crm_cases').doc(caseId).get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Kayıt bulunamadı.');
    const current = snap.data();
    assertSandboxCtx(ctx, current, ctx.testRunId, ctx.environment);
    await appendCaseActivity({
        caseId,
        action: 'note_added',
        actorStaffId: ctx.staffId,
        actorRole: ctx.roleTemplate,
        targetType: 'case',
        targetId: caseId,
        metadata: { notePreview: note.slice(0, 120) },
        environment: ctx.environment,
        testRunId: text(current.testRunId),
        correlation: correlationId(),
    });
    return { ok: true, caseId };
}
async function addCrmCaseNoteHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    return addCaseNoteCore(ctx, text(request.data?.caseId), text(request.data?.note));
}
async function writeCaseResolution(params) {
    const { caseId, current, resolutionCode, actorStaffId, actorRole, environment, extraMetadata } = params;
    if (['resolved', 'closed'].includes(text(current.status))) {
        return { ok: true, caseId, idempotent: true, status: text(current.status) };
    }
    const ref = db().collection('crm_cases').doc(caseId);
    await ref.update({
        status: 'resolved',
        resolutionCode,
        resolvedAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    await appendCaseActivity({
        caseId,
        action: 'resolution',
        actorStaffId,
        actorRole,
        targetType: 'case',
        targetId: caseId,
        metadata: { resolutionCode, ...extraMetadata },
        environment,
        testRunId: text(current.testRunId),
        correlation: correlationId(),
    });
    if (text(current.caseType) === 'security_threat' && text(current.correlationId)) {
        const linkedRiskEvents = await db()
            .collection('ai_risk_events')
            .where('correlationId', '==', text(current.correlationId))
            .where('status', '==', 'open')
            .get();
        await Promise.all(linkedRiskEvents.docs.map((doc) => doc.ref.update({
            status: 'resolved',
            resolutionCode,
            resolvedByCaseId: caseId,
            resolvedAt: firestore_1.FieldValue.serverTimestamp(),
        })));
    }
    return { ok: true, caseId, status: 'resolved' };
}
async function resolveCrmCaseHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'cases.close');
    const caseId = text(request.data?.caseId);
    const resolutionCode = text(request.data?.resolutionCode) || 'resolved';
    if (!caseId)
        throw new https_1.HttpsError('invalid-argument', 'Kayıt kimliği gerekli.');
    const ref = db().collection('crm_cases').doc(caseId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Kayıt bulunamadı.');
    const current = snap.data();
    assertSandboxCtx(ctx, current, text(request.data?.testRunId) || ctx.testRunId, requestEnvironment(request, ctx));
    return writeCaseResolution({
        caseId,
        current,
        resolutionCode,
        actorStaffId: ctx.staffId,
        actorRole: ctx.roleTemplate,
        environment: ctx.environment,
    });
}
/**
 * Owner request 2026-10-18: "destek kayıtları neden kendi kendine
 * kapanmıyor işlem yapıldıktan sonra" — the automated outbound-call flows
 * (satisfaction, provider onboarding, provider application interview) only
 * ever marked a case "contacted"; a human had to open every single one and
 * press the manual resolve button. Shared entry point for a system actor
 * (the ElevenLabs post-call webhook) to auto-resolve a case once the
 * underlying automated action has actually concluded. Never throws —
 * callers are a webhook that must keep responding 200 either way.
 */
async function resolveCrmCaseSystemCore(params) {
    const { caseId, resolutionCode, extraMetadata } = params;
    try {
        const ref = db().collection('crm_cases').doc(caseId);
        const snap = await ref.get();
        if (!snap.exists)
            return { ok: false };
        const current = snap.data();
        const environment = text(current.environment) === 'sandbox' ? 'sandbox' : 'live';
        return await writeCaseResolution({
            caseId,
            current,
            resolutionCode,
            actorStaffId: 'system',
            actorRole: 'system',
            environment,
            extraMetadata,
        });
    }
    catch (error) {
        console.error('CRM_CASE_SYSTEM_RESOLVE_FAILED', {
            caseId,
            message: error instanceof Error ? error.message : String(error),
        });
        return { ok: false };
    }
}
exports.CRM_AUTOMATION_KEY = (0, params_1.defineSecret)('CRM_AUTOMATION_KEY');
/**
 * Owner request 2026-11-16: CRM Nöbetçisi (ofis automation, personal ADC,
 * read-only elsewhere) needs a way to close support cases it already
 * confirmed were handled (e.g. a call was made and the matter settled)
 * without bypassing authorization/audit like a raw Firestore write would.
 * Narrow on purpose: a shared-secret HTTPS endpoint (same pattern as the
 * ElevenLabs webhook), never usable on security_threat/message_abuse/dispute
 * cases (those stay human-only via resolveCrmCaseHandler), and requires the
 * caller to state the evidence in `note` — logged on the activity record.
 */
const AUTOMATION_EXCLUDED_CASE_TYPES = new Set(['security_threat', 'message_abuse', 'dispute']);
const AUTOMATION_ALLOWED_RESOLUTION_CODES = new Set(['support_call_handled']);
function safeEqualStrings(a, b) {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length)
        return false;
    return (0, crypto_1.timingSafeEqual)(bufA, bufB);
}
exports.resolveCrmCaseAutomation = (0, https_1.onRequest)({ cors: false, invoker: 'public', secrets: [exports.CRM_AUTOMATION_KEY] }, async (req, res) => {
    if (req.method !== 'POST') {
        res.status(405).send('method_not_allowed');
        return;
    }
    const providedKey = text(req.header('x-ofis-automation-key'));
    if (!providedKey || !safeEqualStrings(providedKey, exports.CRM_AUTOMATION_KEY.value())) {
        res.status(401).json({ error: 'unauthorized' });
        return;
    }
    const body = (req.body ?? {});
    const caseId = text(body.caseId);
    const resolutionCode = text(body.resolutionCode);
    const note = text(body.note);
    if (!caseId || !AUTOMATION_ALLOWED_RESOLUTION_CODES.has(resolutionCode) || !note) {
        res.status(400).json({ error: 'invalid_request' });
        return;
    }
    const ref = db().collection('crm_cases').doc(caseId);
    const snap = await ref.get();
    if (!snap.exists) {
        res.status(404).json({ error: 'not_found' });
        return;
    }
    const current = snap.data();
    if (AUTOMATION_EXCLUDED_CASE_TYPES.has(text(current.caseType))) {
        res.status(403).json({ error: 'case_type_requires_human' });
        return;
    }
    try {
        const environment = text(current.environment) === 'sandbox' ? 'sandbox' : 'live';
        const result = await writeCaseResolution({
            caseId,
            current,
            resolutionCode,
            actorStaffId: 'ofis_automation',
            actorRole: 'automation',
            environment,
            extraMetadata: { note, source: 'crm_nobetcisi' },
        });
        res.status(200).json(result);
    }
    catch (error) {
        console.error('CRM_CASE_AUTOMATION_RESOLVE_FAILED', {
            caseId,
            message: error instanceof Error ? error.message : String(error),
        });
        res.status(500).json({ error: 'internal' });
    }
});
async function reopenCrmCaseHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'cases.reopen');
    const caseId = text(request.data?.caseId);
    if (!caseId)
        throw new https_1.HttpsError('invalid-argument', 'Kayıt kimliği gerekli.');
    const ref = db().collection('crm_cases').doc(caseId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Kayıt bulunamadı.');
    const current = snap.data();
    assertSandboxCtx(ctx, current, text(request.data?.testRunId) || ctx.testRunId, requestEnvironment(request, ctx));
    const corr = correlationId();
    await ref.update({
        status: 'reopened',
        resolvedAt: null,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    await appendCaseActivity({
        caseId,
        action: 'reopened',
        actorStaffId: ctx.staffId,
        actorRole: ctx.roleTemplate,
        targetType: 'case',
        targetId: caseId,
        metadata: {},
        environment: ctx.environment,
        testRunId: text(current.testRunId),
        correlation: corr,
    });
    return { ok: true, caseId, status: 'reopened' };
}
/**
 * 2026-10-12 red-team denetimi: "hangi ustaya/müşteriye ne yapıldı — arandı
 * mı, SMS atıldı mı, orijinal talebi neydi" sorularına CRM'den cevap
 * verilemiyordu. `notifications` koleksiyonunda `relatedCaseId` alanı yok
 * (onlarca gönderim noktasını değiştirmeden eklenecek kadar invaziv), bu
 * yüzden case'in customerId/providerId'sine göre o kişiye giden TÜM
 * bildirim geçmişini (sadece bu case'e değil) dolaylı eşleştirerek
 * getiriyoruz — staff için "bu kişiye son zamanlarda ne gönderildi"
 * sorusuna da cevap verir. `where+orderBy` farklı alanlarda composite index
 * ister (expense_voucher.ts'teki 2026-10-07 INTERNAL hatası incident'i) —
 * onun yerine sıralamayı burada, bellekte yapıyoruz.
 */
async function loadCaseContactHistory(data) {
    const contactUserId = text(data.customerId) || text(data.providerId);
    const [notificationsSnap, supportSnap] = await Promise.all([
        contactUserId
            ? db().collection('notifications').where('userId', '==', contactUserId).limit(80).get()
            : Promise.resolve(null),
        text(data.caseId)
            ? db().collection('customer_support_cases').where('caseId', '==', text(data.caseId)).limit(1).get()
            : Promise.resolve(null),
    ]);
    const contactHistory = (notificationsSnap?.docs ?? [])
        .map((d) => {
        const n = d.data();
        return {
            notificationId: d.id,
            eventKey: n.eventKey,
            title: n.title,
            channelResults: n.channelResults,
            createdAt: n.createdAt,
        };
    })
        .sort((a, b) => {
        const am = a.createdAt?.toMillis?.() ?? 0;
        const bm = b.createdAt?.toMillis?.() ?? 0;
        return bm - am;
    })
        .slice(0, 30)
        .map((n) => sanitizeCrmProjection(n));
    const supportDoc = supportSnap?.docs[0];
    const originalRequest = supportDoc
        ? sanitizeCrmProjection({
            subject: supportDoc.data().subject,
            description: supportDoc.data().description,
            category: supportDoc.data().category,
            categoryLabelTr: supportDoc.data().categoryLabelTr,
            preferredCallback: supportDoc.data().preferredCallback,
            callbackPhone: supportDoc.data().callbackPhone,
            customerStatus: supportDoc.data().customerStatus,
            createdAt: supportDoc.data().createdAt,
        })
        : null;
    return { contactHistory, originalRequest };
}
async function getCrmCaseDetailHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'cases.read');
    const caseId = text(request.data?.caseId);
    if (!caseId)
        throw new https_1.HttpsError('invalid-argument', 'Kayıt kimliği gerekli.');
    const snap = await db().collection('crm_cases').doc(caseId).get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Kayıt bulunamadı.');
    const data = snap.data();
    assertSandboxCtx(ctx, data, text(request.data?.testRunId) || ctx.testRunId, requestEnvironment(request, ctx));
    const timeline = await db().collection('crm_case_activities')
        .where('caseId', '==', caseId)
        .orderBy('createdAt', 'asc')
        .limit(100)
        .get();
    const { contactHistory, originalRequest } = await loadCaseContactHistory(data);
    const [withApplicant] = await joinApplicantInfo([caseProjection(snap.id, data)]);
    return {
        case: withApplicant,
        timeline: timeline.docs.map((d) => sanitizeCrmProjection(d.data())),
        contactHistory,
        originalRequest,
    };
}
/**
 * Personelin elle "aradım" / "SMS attım" / "mesaj gönderdim" diye
 * işaretleyebilmesi için — AI aramaları otomatik loglanıyor ama insan
 * aramalarını loglayan hiçbir mekanizma yoktu (2026-10-12 red-team
 * denetimi). `lastManualContactAt/Kind` liste ekranında hızlı gösterim
 * için case dokümanına da yazılır.
 */
/**
 * Shared by the staff-facing callable and the CRM Rehber tool-use loop —
 * same reasoning as addCaseNoteCore: this only RECORDS a contact that
 * already happened (staff said "I called them"), it never sends anything
 * itself, so it stays on the "AI can just do it" side of the line.
 */
async function logManualContactCore(ctx, caseId, kind, note) {
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'cases.update');
    if (!caseId)
        throw new https_1.HttpsError('invalid-argument', 'Kayıt kimliği gerekli.');
    if (!['call', 'sms', 'message'].includes(kind)) {
        throw new https_1.HttpsError('invalid-argument', 'kind "call", "sms" veya "message" olmalı.');
    }
    const trimmedNote = note.slice(0, 500);
    const caseRef = db().collection('crm_cases').doc(caseId);
    const snap = await caseRef.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Kayıt bulunamadı.');
    const data = snap.data();
    assertSandboxCtx(ctx, data, ctx.testRunId, ctx.environment);
    await caseRef.set({
        lastManualContactAt: firestore_1.FieldValue.serverTimestamp(),
        lastManualContactKind: kind,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    }, { merge: true });
    await appendCaseActivity({
        caseId,
        action: 'manual_contact_logged',
        actorStaffId: ctx.staffId,
        actorRole: ctx.roleTemplate,
        targetType: 'case',
        targetId: caseId,
        metadata: { kind, note: trimmedNote || null },
        environment: ctx.environment,
        testRunId: text(data.testRunId),
        correlation: correlationId(),
    });
    return { ok: true, caseId };
}
async function logCaseManualContactHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    return logManualContactCore(ctx, text(request.data?.caseId), text(request.data?.kind), text(request.data?.note));
}
async function listCrmCasesHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'cases.read');
    const environment = text(request.data?.environment) === 'live' ? 'live' : 'sandbox';
    const testRunId = text(request.data?.testRunId) || ctx.testRunId;
    const limit = boundedWorkListLimit(request.data?.limit);
    const queue = text(request.data?.queue);
    const assignedToMe = request.data?.assignedToMe === true;
    let query = scopeByTestRun(db().collection('crm_cases').where('environment', '==', environment), environment, testRunId);
    if (queue)
        query = query.where('queue', '==', queue);
    if (assignedToMe)
        query = query.where('assignedAgentId', '==', ctx.staffId);
    // Read first, order in memory, cut last: an unordered `limit(page)` hid new
    // and open cases behind whichever rows Firestore happened to return.
    const snap = await query.limit(LIST_SCAN_LIMIT).get();
    if (snap.size >= LIST_SCAN_LIMIT) {
        console.warn('CRM_CASE_LIST_SCAN_TRUNCATED', { environment, queue, assignedToMe });
    }
    const rows = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
    const page = orderCasesForList(rows, limit);
    const projected = page.map((r) => caseProjection(r.id, r.data));
    return {
        cases: await joinApplicantInfo(projected),
        count: projected.length,
        openCount: rows.filter((r) => isOpenCaseStatus(r.data.status)).length,
        totalCount: rows.length,
    };
}
async function createCrmTaskHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'tasks.create');
    const environment = text(request.data?.environment) === 'live' ? 'live' : 'sandbox';
    const testRunId = text(request.data?.testRunId) || ctx.testRunId;
    const title = text(request.data?.title);
    if (!title)
        throw new https_1.HttpsError('invalid-argument', 'Görev başlığı gerekli.');
    const ref = db().collection('crm_tasks').doc();
    const assignedAgentId = text(request.data?.assignedAgentId) || ctx.staffId;
    const payload = {
        taskId: ref.id,
        title,
        description: text(request.data?.description),
        priority: text(request.data?.priority) || 'normal',
        status: 'open',
        assignedAgentId,
        assignedTeam: text(request.data?.assignedTeam) || null,
        customerId: text(request.data?.customerId) || null,
        providerId: text(request.data?.providerId) || null,
        jobId: text(request.data?.jobId) || null,
        caseId: text(request.data?.caseId) || null,
        dueAt: request.data?.dueAt ?? null,
        reminderAt: request.data?.reminderAt ?? null,
        environment,
        isTestData: environment === 'sandbox',
        testRunId: environment === 'sandbox' ? testRunId : null,
        createdByStaffId: ctx.staffId,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
        completedAt: null,
        completionNote: null,
    };
    await ref.set(payload);
    if (payload.caseId) {
        await appendCaseActivity({
            caseId: text(payload.caseId),
            action: 'task_created',
            actorStaffId: ctx.staffId,
            actorRole: ctx.roleTemplate,
            targetType: 'task',
            targetId: ref.id,
            metadata: { title },
            environment,
            testRunId,
            correlation: correlationId(),
        });
    }
    return { ok: true, task: sanitizeCrmProjection(payload) };
}
async function completeCrmTaskHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'tasks.complete');
    const taskId = text(request.data?.taskId);
    if (!taskId)
        throw new https_1.HttpsError('invalid-argument', 'Görev kimliği gerekli.');
    const ref = db().collection('crm_tasks').doc(taskId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Görev bulunamadı.');
    const current = snap.data();
    assertSandboxCtx(ctx, current, text(request.data?.testRunId) || ctx.testRunId, requestEnvironment(request, ctx));
    if (text(current.status) === 'completed')
        return { ok: true, idempotent: true };
    const completionNote = text(request.data?.completionNote);
    await ref.update({
        status: 'completed',
        completionNote: completionNote || null,
        completedAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    if (current.caseId) {
        await appendCaseActivity({
            caseId: text(current.caseId),
            action: 'task_completed',
            actorStaffId: ctx.staffId,
            actorRole: ctx.roleTemplate,
            targetType: 'task',
            targetId: taskId,
            metadata: { completionNote: completionNote.slice(0, 120) },
            environment: ctx.environment,
            testRunId: text(current.testRunId),
            correlation: correlationId(),
        });
    }
    return { ok: true, taskId };
}
async function listCrmTasksHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'tasks.read');
    const environment = text(request.data?.environment) === 'live' ? 'live' : 'sandbox';
    const testRunId = text(request.data?.testRunId) || ctx.testRunId;
    const view = text(request.data?.view) || 'mine';
    const limit = boundedWorkListLimit(request.data?.limit);
    let query = scopeByTestRun(db().collection('crm_tasks').where('environment', '==', environment), environment, testRunId);
    if (view === 'mine')
        query = query.where('assignedAgentId', '==', ctx.staffId);
    // Filter the raw documents, then cut to the page, then sanitize. "unassigned"
    // is matched in memory: an `== ''` query misses tasks with no such field.
    const snap = await query.limit(LIST_SCAN_LIMIT).get();
    if (snap.size >= LIST_SCAN_LIMIT) {
        console.warn('CRM_TASK_LIST_SCAN_TRUNCATED', { environment, view });
    }
    const rows = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
    const picked = filterTasksForView(rows, view, ctx.staffId, Date.now());
    const tasks = picked
        .slice(0, limit)
        .map((r) => sanitizeCrmProjection({ ...r.data, taskId: text(r.data.taskId) || r.id }));
    return { tasks, count: tasks.length, totalCount: picked.length };
}
async function reassignSuspendedAgentWorkHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'supervisor.manage');
    const suspendedAgentId = text(request.data?.suspendedAgentId);
    const targetAgentId = text(request.data?.targetAgentId);
    const environment = requestEnvironment(request, ctx);
    const testRunId = text(request.data?.testRunId) || ctx.testRunId;
    if (!suspendedAgentId || !targetAgentId) {
        throw new https_1.HttpsError('invalid-argument', 'Kaynak ve hedef temsilci gerekli.');
    }
    const cases = await scopeByTestRun(db().collection('crm_cases').where('assignedAgentId', '==', suspendedAgentId), environment, testRunId).limit(MAX_PAGE).get();
    const tasks = await scopeByTestRun(db().collection('crm_tasks').where('assignedAgentId', '==', suspendedAgentId), environment, testRunId).limit(MAX_PAGE).get();
    const batch = db().batch();
    for (const doc of cases.docs) {
        batch.update(doc.ref, { assignedAgentId: targetAgentId, updatedAt: firestore_1.FieldValue.serverTimestamp() });
    }
    for (const doc of tasks.docs) {
        batch.update(doc.ref, { assignedAgentId: targetAgentId, updatedAt: firestore_1.FieldValue.serverTimestamp() });
    }
    await batch.commit();
    await (0, staff_permissions_1.writeStaffAudit)({
        action: 'crm_work_reassigned_from_suspended_agent',
        actorStaffId: ctx.staffId,
        targetType: 'staff',
        targetId: suspendedAgentId,
        metadata: { targetAgentId, cases: cases.size, tasks: tasks.size },
        testRunId,
    });
    return { ok: true, casesMoved: cases.size, tasksMoved: tasks.size };
}
async function getSupervisorCrmSnapshotHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'supervisor.read');
    const environment = text(request.data?.environment) === 'live' ? 'live' : 'sandbox';
    const testRunId = text(request.data?.testRunId) || ctx.testRunId;
    const staffSnap = await db().collection('staff').where('employmentStatus', '==', 'active').limit(100).get();
    const casesSnap = await scopeByTestRun(db().collection('crm_cases').where('environment', '==', environment), environment, testRunId).limit(MAX_PAGE).get();
    const now = Date.now();
    const openCases = casesSnap.docs.filter((d) => !['resolved', 'closed'].includes(text(d.data().status)));
    const overdue = openCases.filter((d) => {
        const sla = d.data().slaDeadlineAt?.toDate?.();
        return sla && sla.getTime() < now;
    });
    const escalated = openCases.filter((d) => text(d.data().status) === 'escalated');
    const critical = openCases.filter((d) => ['critical', 'urgent'].includes(text(d.data().priority)));
    const workload = staffSnap.docs.map((d) => ({
        staffId: d.id,
        name: `${text(d.data().firstName)} ${text(d.data().lastName)}`.trim(),
        openCases: casesSnap.docs.filter((c) => text(c.data().assignedAgentId) === d.id && !['resolved', 'closed'].includes(text(c.data().status))).length,
        availability: text(d.data().workStatus) || 'available',
    }));
    return {
        teamWorkload: workload,
        queueBacklog: exports.CRM_QUEUES.map((queue) => ({
            queue,
            count: openCases.filter((d) => text(d.data().queue) === queue).length,
        })),
        assignedCaseCount: openCases.length,
        overdueCaseCount: overdue.length,
        escalatedCases: escalated.length,
        criticalCases: critical.length,
        slaViolations: overdue.length,
        reopenedCases: casesSnap.docs.filter((d) => text(d.data().status) === 'reopened').length,
        environment,
        testRunId,
    };
}
exports.getAgentCrmDashboard = (0, https_1.onCall)(getAgentCrmDashboardHandler);
exports.getAdminCustomer360 = (0, https_1.onCall)(getAdminCustomer360Handler);
exports.getAdminProvider360 = (0, https_1.onCall)(getAdminProvider360Handler);
exports.createCrmCase = (0, https_1.onCall)(createCrmCaseHandler);
exports.updateCrmCase = (0, https_1.onCall)(updateCrmCaseHandler);
exports.assignCrmCase = (0, https_1.onCall)(assignCrmCaseHandler);
exports.addCrmCaseNote = (0, https_1.onCall)(addCrmCaseNoteHandler);
exports.resolveCrmCase = (0, https_1.onCall)(resolveCrmCaseHandler);
exports.reopenCrmCase = (0, https_1.onCall)(reopenCrmCaseHandler);
exports.getCrmCaseDetail = (0, https_1.onCall)(getCrmCaseDetailHandler);
exports.logCaseManualContact = (0, https_1.onCall)(logCaseManualContactHandler);
exports.listCrmCases = (0, https_1.onCall)(listCrmCasesHandler);
exports.createCrmTask = (0, https_1.onCall)(createCrmTaskHandler);
exports.completeCrmTask = (0, https_1.onCall)(completeCrmTaskHandler);
exports.listCrmTasks = (0, https_1.onCall)(listCrmTasksHandler);
exports.reassignSuspendedAgentWork = (0, https_1.onCall)(reassignSuspendedAgentWorkHandler);
exports.getSupervisorCrmSnapshot = (0, https_1.onCall)(getSupervisorCrmSnapshotHandler);
