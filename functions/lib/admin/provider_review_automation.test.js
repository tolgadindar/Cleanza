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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const storage = __importStar(require("firebase-admin/storage"));
const adminSdk = __importStar(require("../test_accounts/admin_sdk"));
const staffPermissions = __importStar(require("./staff_permissions"));
const agent_activity_report_1 = require("./agent_activity_report");
const provider_review_automation_1 = require("./provider_review_automation");
const provider_review_policy_1 = require("./provider_review_policy");
const THREE = ['identity_document', 'residence_address_document', 'criminal_record_document'];
const pendingUsta = (extra = {}) => ({
    isProvider: true,
    providerStatus: 'pending_review',
    fullName: 'Ali Usta',
    serviceCity: 'İzmir',
    serviceCategories: ['elektrik'],
    verificationDocuments: Object.fromEntries(THREE.map((d) => [d, { status: 'pending' }])),
    ...extra,
});
const passed = (0, provider_review_policy_1.parseReviewChecks)({ identity: { ok: true }, residence: { ok: true }, criminalRecord: { ok: true } });
function verdict(extra = {}) {
    const result = (0, provider_review_policy_1.evaluateProviderReview)({
        user: pendingUsta(),
        uploadedFiles: new Set(THREE),
        checks: passed,
        approvedToday: 0,
        dailyLimit: 15,
        ...extra,
    });
    return result.approve ? 'approve' : result.reason;
}
(0, node_test_1.describe)('office approval rules', () => {
    (0, node_test_1.it)('approves a pending usta whose three documents passed', () => {
        strict_1.default.equal(verdict(), 'approve');
    });
    (0, node_test_1.it)('only a real, non-test usta', () => {
        strict_1.default.equal(verdict({ user: undefined }), 'not_provider');
        strict_1.default.equal(verdict({ user: pendingUsta({ isProvider: false }) }), 'not_provider');
        strict_1.default.equal(verdict({ user: pendingUsta({ isTestAccount: true }) }), 'test_account');
        strict_1.default.equal(verdict({ user: pendingUsta({ isTestData: true }) }), 'test_account');
    });
    (0, node_test_1.it)('only pending_review: never overrides a decision already made', () => {
        for (const status of ['rejected', 'suspended', 'closed']) {
            strict_1.default.equal(verdict({ user: pendingUsta({ providerStatus: status }) }), 'account_blocked');
        }
        strict_1.default.equal(verdict({ user: pendingUsta({ providerStatus: 'approved' }) }), 'already_approved');
        strict_1.default.equal(verdict({ user: pendingUsta({ providerStatus: undefined }) }), 'not_pending_review');
    });
    (0, node_test_1.it)('all three documents must exist as files and none may be rejected', () => {
        strict_1.default.equal(verdict({ uploadedFiles: new Set(THREE.slice(1)) }), 'documents_missing');
        strict_1.default.equal(verdict({ user: pendingUsta({ verificationDocuments: {} }) }), 'documents_missing');
        const rejected = pendingUsta();
        rejected.verificationDocuments.criminal_record_document = { status: 'rejected' };
        strict_1.default.equal(verdict({ user: rejected }), 'document_rejected');
    });
    (0, node_test_1.it)('any check that is not literally ok goes to a human', () => {
        const ok = { ok: true };
        for (const checks of [
            {},
            { identity: ok, residence: ok },
            { identity: ok, residence: ok, criminalRecord: { ok: false, note: 'okunmuyor' } },
            { identity: ok, residence: ok, criminalRecord: { ok: 'true' } },
            { identity: true, residence: ok, criminalRecord: ok },
            { identity: ok, residence: ok, criminalRecord: ok, professional: { ok: false } },
        ]) {
            strict_1.default.equal(verdict({ checks: (0, provider_review_policy_1.parseReviewChecks)(checks) }), 'needs_human', JSON.stringify(checks));
        }
    });
    (0, node_test_1.it)('daily limit: 15 unless the setting says otherwise', () => {
        strict_1.default.equal(verdict({ approvedToday: 14 }), 'approve');
        strict_1.default.equal(verdict({ approvedToday: 15 }), 'daily_limit');
        strict_1.default.equal((0, provider_review_policy_1.dailyApprovalLimit)(undefined), 15);
        strict_1.default.equal((0, provider_review_policy_1.dailyApprovalLimit)('100'), 15);
        strict_1.default.equal((0, provider_review_policy_1.dailyApprovalLimit)(-1), 15);
        strict_1.default.equal((0, provider_review_policy_1.dailyApprovalLimit)(3), 3);
        strict_1.default.equal(verdict({ dailyLimit: (0, provider_review_policy_1.dailyApprovalLimit)(0) }), 'daily_limit');
        strict_1.default.equal((0, provider_review_policy_1.istanbulDayKey)(Date.parse('2026-12-10T21:30:00Z')), '2026-12-11');
    });
});
(0, node_test_1.describe)('office approval: category documents', () => {
    const request = (categoryId, extra = {}) => ({
        categoryId,
        subcategoryId: '',
        status: 'pending',
        requiredDocuments: ['mesleki_belge'],
        ...extra,
    });
    const user = pendingUsta();
    user.verificationDocuments.mesleki_belge = { status: 'pending' };
    const files = new Set([...THREE, 'mesleki_belge']);
    const professional = { ...passed, professional: { ok: true, note: '' } };
    const plan = (requests, checks = professional, uploadedFiles = files) => (0, provider_review_policy_1.planCategoryApprovals)({ user, uploadedFiles, requests, checks });
    (0, node_test_1.it)('approved only with the document and a passed professional check', () => {
        strict_1.default.deepEqual(plan([request('elektrik')]).approve.map((r) => r.categoryId), ['elektrik']);
        strict_1.default.equal(plan([request('elektrik')], passed).skipped[0].reason, 'not_checked');
        strict_1.default.equal(plan([request('elektrik')], professional, new Set(THREE)).skipped[0].reason, 'documents_missing');
    });
    (0, node_test_1.it)('a missing category document does not block the account', () => {
        strict_1.default.equal(verdict(), 'approve');
    });
    (0, node_test_1.it)('leaves alone: decided requests, product seller, dedicated domains', () => {
        const result = plan([
            request('elektrik', { status: 'rejected' }),
            request('product_seller', { requiredDocuments: [] }),
            request('pest_control'),
            request('periodic_maintenance'),
        ]);
        strict_1.default.deepEqual(result, { approve: [], skipped: [] });
    });
});
// ------------------------------------------------ the write path, on a fake db
let store;
let audit;
let files;
function merge(target, patch) {
    const out = { ...target };
    for (const [key, value] of Object.entries(patch)) {
        const plain = value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
        out[key] = plain ? merge(out[key] ?? {}, value) : value;
    }
    return out;
}
const docRef = (path) => ({
    get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
    set: async (data) => {
        store.set(path, merge(store.get(path) ?? {}, data));
    },
});
const fakeDb = {
    collection: (name) => ({
        doc: (id) => docRef(`${name}/${id}`),
        where: (field, _op, value) => ({
            limit: () => ({
                get: async () => ({
                    docs: [...store.entries()]
                        .filter(([path, data]) => path.startsWith(`${name}/`) && data[field] === value)
                        .map(([, data]) => ({ data: () => data })),
                }),
            }),
        }),
    }),
    runTransaction: async (fn) => fn({
        get: (ref) => ref.get(),
        set: (ref, data) => ref.set(data),
    }),
};
Object.assign(adminSdk, {
    adminFirestore: () => fakeDb,
    adminFieldValue: () => ({
        serverTimestamp: () => 'now',
        arrayUnion: (v) => [v],
        arrayRemove: () => [],
    }),
});
Object.assign(staffPermissions, {
    writeStaffAudit: async (entry) => {
        audit.push(entry);
        return 'audit';
    },
});
Object.defineProperty(storage, 'getStorage', {
    configurable: true,
    value: () => ({
        bucket: () => ({
            getFiles: async ({ prefix }) => [
                files.map((docType) => ({
                    name: `${prefix}${docType}.jpg`,
                    metadata: { updated: '2026-12-10', contentType: 'image/jpeg' },
                    getSignedUrl: async () => [`https://signed.example/${docType}`],
                })),
            ],
        }),
    }),
});
(0, node_test_1.beforeEach)(() => {
    const user = pendingUsta();
    user.verificationDocuments.mesleki_belge = { status: 'pending' };
    store = new Map([
        ['users/u1', user],
        [
            'providerCapabilities/u1_elektrik',
            { providerId: 'u1', categoryId: 'elektrik', status: 'pending', requiredDocuments: ['mesleki_belge'] },
        ],
    ]);
    audit = [];
    files = [...THREE, 'mesleki_belge'];
});
const run = (checks, providerId = 'u1') => (0, provider_review_automation_1.reviewProviderByOffice)({ providerId, checks: (0, provider_review_policy_1.parseReviewChecks)(checks), note: 'kontrol edildi', nowMs: Date.now() });
const allOk = {
    identity: { ok: true, note: 'ad uyuyor' },
    residence: { ok: true },
    criminalRecord: { ok: true },
    professional: { ok: true },
};
(0, node_test_1.describe)('office approval: what gets written', () => {
    (0, node_test_1.it)('documents, category and account, all audited as Ofis İK', async () => {
        const result = await run(allOk);
        strict_1.default.deepEqual(result, { approved: true, categoriesApproved: ['elektrik'], categoriesSkipped: [] });
        const user = store.get('users/u1');
        strict_1.default.equal(user.providerStatus, 'approved');
        strict_1.default.equal(user.canSubmitOffers, true);
        strict_1.default.equal(user.approvedByUid, 'ofis_automation');
        for (const docType of [...THREE, 'mesleki_belge']) {
            strict_1.default.equal(user.verificationDocuments[docType].status, 'approved');
        }
        strict_1.default.equal(store.get('providerCapabilities/u1_elektrik')?.status, 'approved');
        strict_1.default.equal(audit.length, 6);
        strict_1.default.ok(audit.every((a) => a.actorType === 'ofis_automation' && a.actorLabel === 'Ofis İK'));
        const account = audit[audit.length - 1];
        strict_1.default.equal(account.eventType, 'provider_account_status_changed');
        strict_1.default.equal(account.checks.identity.note, 'ad uyuyor');
    });
    (0, node_test_1.it)('needs_human writes nothing at all', async () => {
        const before = JSON.stringify([...store]);
        strict_1.default.deepEqual(await run({ ...allOk, residence: { ok: false } }), { approved: false, reason: 'needs_human' });
        strict_1.default.equal(JSON.stringify([...store]), before);
        strict_1.default.equal(audit.length, 0);
    });
    (0, node_test_1.it)('the daily limit holds, and asking twice does not approve twice', async () => {
        store.set('system_settings/providerReviewAutomation', { dailyApprovalLimit: 1 });
        store.set('users/u2', pendingUsta());
        strict_1.default.equal((await run(allOk)).approved, true);
        strict_1.default.deepEqual(await run(allOk), { approved: false, reason: 'already_approved' });
        strict_1.default.deepEqual(await run(allOk, 'u2'), { approved: false, reason: 'daily_limit' });
    });
});
(0, node_test_1.describe)('office endpoints', () => {
    process.env.CRM_AUTOMATION_KEY = 'unit-test-key';
    async function post(handler, body, key = 'unit-test-key') {
        const out = { status: 0, body: undefined };
        const res = {
            status(code) {
                out.status = code;
                return res;
            },
            json(value) {
                out.body = value;
            },
            send(value) {
                out.body = value;
            },
            set() { },
            on() { },
            setHeader() { },
            getHeader() { },
        };
        const req = {
            method: 'POST',
            body,
            headers: {},
            header: (name) => (name === 'x-ofis-automation-key' ? key : undefined),
        };
        await handler(req, res);
        return out;
    }
    (0, node_test_1.it)('refuses a wrong key and any action other than approve', async () => {
        strict_1.default.equal((await post(provider_review_automation_1.providerReviewAutomation, { providerId: 'u1' }, 'wrong')).status, 401);
        strict_1.default.equal((await post(provider_review_automation_1.providerReviewDocsAutomation, { providerId: 'u1' }, 'wrong')).status, 401);
        for (const action of ['reject', 'suspend', 'revoke', undefined]) {
            strict_1.default.equal((await post(provider_review_automation_1.providerReviewAutomation, { providerId: 'u1', action, checks: allOk })).status, 400);
        }
        strict_1.default.equal(store.get('users/u1')?.providerStatus, 'pending_review');
    });
    (0, node_test_1.it)('gives document links for a pending usta and never logs them', async () => {
        const logged = [];
        const { log, error } = console;
        console.log = console.error = (...args) => void logged.push(JSON.stringify(args));
        let answer;
        try {
            answer = await post(provider_review_automation_1.providerReviewDocsAutomation, { providerId: 'u1' });
        }
        finally {
            Object.assign(console, { log, error });
        }
        const body = answer.body;
        strict_1.default.equal(answer.status, 200);
        strict_1.default.equal(body.name, 'Ali Usta');
        strict_1.default.equal(body.city, 'İzmir');
        strict_1.default.deepEqual(body.documents.map((d) => d.docType), [...THREE, 'mesleki_belge']);
        strict_1.default.equal(body.documents[3].kind, 'category');
        strict_1.default.ok(body.documents.every((d) => d.url.startsWith('https://signed.example/')));
        strict_1.default.doesNotMatch(logged.join(' ') + JSON.stringify(audit), /signed\.example/);
    });
    (0, node_test_1.it)('gives no links once the application is no longer pending', async () => {
        store.set('users/u1', pendingUsta({ providerStatus: 'approved' }));
        const answer = await post(provider_review_automation_1.providerReviewDocsAutomation, { providerId: 'u1' });
        strict_1.default.deepEqual(answer.body, { ok: true, skipped: 'already_approved', reason: 'already_approved' });
    });
    (0, node_test_1.it)('are exported with the shared-secret pattern', () => {
        const root = (0, node_path_1.join)(__dirname, '..', '..', 'src');
        const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'admin', 'provider_review_automation.ts'), 'utf8');
        const index = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'index.ts'), 'utf8');
        strict_1.default.match(src, /cors: false, invoker: 'public' as const, secrets: \[CRM_AUTOMATION_KEY\]/);
        strict_1.default.match(src, /safeEqualStrings\(providedKey, CRM_AUTOMATION_KEY\.value\(\)\)/);
        strict_1.default.match(index, /\n  providerReviewAutomation,\r?\n  providerReviewDocsAutomation,/);
    });
    (0, node_test_1.it)('the CRM callables and the office use the same write functions', () => {
        const admin = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', 'src', 'admin', 'provider_capability_admin.ts'), 'utf8');
        for (const core of ['applyVerificationDocumentStatus', 'applyProviderCapabilityStatus', 'applyProviderAccountStatus']) {
            strict_1.default.match(admin, new RegExp(`await ${core}\\(`));
        }
    });
    (0, node_test_1.it)('owner report counts office approvals on their own line', () => {
        const row = { eventType: 'provider_account_status_changed', actorUid: 'x', status: 'approved', isTestData: false };
        strict_1.default.equal((0, agent_activity_report_1.officeSummaryLine)([row]), null);
        strict_1.default.match((0, agent_activity_report_1.officeSummaryLine)([row, { ...row, actorType: 'ofis_automation', actorLabel: 'Ofis İK' }]) ?? '', /Ofis İK\): 1 usta onayı/);
    });
});
