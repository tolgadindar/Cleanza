import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, it } from 'node:test';
import * as storage from 'firebase-admin/storage';
import * as adminSdk from '../test_accounts/admin_sdk';
import * as staffPermissions from './staff_permissions';
import { officeSummaryLine } from './agent_activity_report';
import { providerReviewAutomation, providerReviewDocsAutomation, reviewProviderByOffice } from './provider_review_automation';
import {
  CapabilityRequest,
  dailyApprovalLimit,
  evaluateProviderReview,
  istanbulDayKey,
  parseReviewChecks,
  planCategoryApprovals,
  ReviewChecks,
} from './provider_review_policy';

type Json = Record<string, unknown>;

const THREE = ['identity_document', 'residence_address_document', 'criminal_record_document'];

const pendingUsta = (extra: Json = {}): Json => ({
  isProvider: true,
  providerStatus: 'pending_review',
  fullName: 'Ali Usta',
  serviceCity: 'İzmir',
  serviceCategories: ['elektrik'],
  verificationDocuments: Object.fromEntries(THREE.map((d) => [d, { status: 'pending' }])),
  ...extra,
});

const passed = parseReviewChecks({ identity: { ok: true }, residence: { ok: true }, criminalRecord: { ok: true } });

function verdict(extra: Partial<Parameters<typeof evaluateProviderReview>[0]> = {}) {
  const result = evaluateProviderReview({
    user: pendingUsta(),
    uploadedFiles: new Set(THREE),
    checks: passed,
    approvedToday: 0,
    dailyLimit: 15,
    ...extra,
  });
  return result.approve ? 'approve' : result.reason;
}

describe('office approval rules', () => {
  it('approves a pending usta whose three documents passed', () => {
    assert.equal(verdict(), 'approve');
  });

  it('only a real, non-test usta', () => {
    assert.equal(verdict({ user: undefined }), 'not_provider');
    assert.equal(verdict({ user: pendingUsta({ isProvider: false }) }), 'not_provider');
    assert.equal(verdict({ user: pendingUsta({ isTestAccount: true }) }), 'test_account');
    assert.equal(verdict({ user: pendingUsta({ isTestData: true }) }), 'test_account');
  });

  it('only pending_review: never overrides a decision already made', () => {
    for (const status of ['rejected', 'suspended', 'closed']) {
      assert.equal(verdict({ user: pendingUsta({ providerStatus: status }) }), 'account_blocked');
    }
    assert.equal(verdict({ user: pendingUsta({ providerStatus: 'approved' }) }), 'already_approved');
    assert.equal(verdict({ user: pendingUsta({ providerStatus: undefined }) }), 'not_pending_review');
  });

  it('all three documents must exist as files and none may be rejected', () => {
    assert.equal(verdict({ uploadedFiles: new Set(THREE.slice(1)) }), 'documents_missing');
    assert.equal(verdict({ user: pendingUsta({ verificationDocuments: {} }) }), 'documents_missing');
    const rejected = pendingUsta();
    (rejected.verificationDocuments as Json).criminal_record_document = { status: 'rejected' };
    assert.equal(verdict({ user: rejected }), 'document_rejected');
  });

  it('any check that is not literally ok goes to a human', () => {
    const ok = { ok: true };
    for (const checks of [
      {},
      { identity: ok, residence: ok },
      { identity: ok, residence: ok, criminalRecord: { ok: false, note: 'okunmuyor' } },
      { identity: ok, residence: ok, criminalRecord: { ok: 'true' } },
      { identity: true, residence: ok, criminalRecord: ok },
      { identity: ok, residence: ok, criminalRecord: ok, professional: { ok: false } },
    ]) {
      assert.equal(verdict({ checks: parseReviewChecks(checks) }), 'needs_human', JSON.stringify(checks));
    }
  });

  it('daily limit: 15 unless the setting says otherwise', () => {
    assert.equal(verdict({ approvedToday: 14 }), 'approve');
    assert.equal(verdict({ approvedToday: 15 }), 'daily_limit');
    assert.equal(dailyApprovalLimit(undefined), 15);
    assert.equal(dailyApprovalLimit('100'), 15);
    assert.equal(dailyApprovalLimit(-1), 15);
    assert.equal(dailyApprovalLimit(3), 3);
    assert.equal(verdict({ dailyLimit: dailyApprovalLimit(0) }), 'daily_limit');
    assert.equal(istanbulDayKey(Date.parse('2026-12-10T21:30:00Z')), '2026-12-11');
  });
});

describe('office approval: category documents', () => {
  const request = (categoryId: string, extra: Partial<CapabilityRequest> = {}): CapabilityRequest => ({
    categoryId,
    subcategoryId: '',
    status: 'pending',
    requiredDocuments: ['mesleki_belge'],
    ...extra,
  });
  const user = pendingUsta();
  (user.verificationDocuments as Json).mesleki_belge = { status: 'pending' };
  const files = new Set([...THREE, 'mesleki_belge']);
  const professional = { ...passed, professional: { ok: true, note: '' } };
  const plan = (requests: CapabilityRequest[], checks: ReviewChecks = professional, uploadedFiles = files) =>
    planCategoryApprovals({ user, uploadedFiles, requests, checks });

  it('approved only with the document and a passed professional check', () => {
    assert.deepEqual(plan([request('elektrik')]).approve.map((r) => r.categoryId), ['elektrik']);
    assert.equal(plan([request('elektrik')], passed).skipped[0].reason, 'not_checked');
    assert.equal(plan([request('elektrik')], professional, new Set(THREE)).skipped[0].reason, 'documents_missing');
  });

  it('a missing category document does not block the account', () => {
    assert.equal(verdict(), 'approve');
  });

  it('leaves alone: decided requests, product seller, dedicated domains', () => {
    const result = plan([
      request('elektrik', { status: 'rejected' }),
      request('product_seller', { requiredDocuments: [] }),
      request('pest_control'),
      request('periodic_maintenance'),
    ]);
    assert.deepEqual(result, { approve: [], skipped: [] });
  });
});

// ------------------------------------------------ the write path, on a fake db

let store: Map<string, Json>;
let audit: Json[];
let files: string[];

function merge(target: Json, patch: Json): Json {
  const out = { ...target };
  for (const [key, value] of Object.entries(patch)) {
    const plain = value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
    out[key] = plain ? merge((out[key] as Json) ?? {}, value as Json) : value;
  }
  return out;
}

const docRef = (path: string) => ({
  get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
  set: async (data: Json) => {
    store.set(path, merge(store.get(path) ?? {}, data));
  },
});

const fakeDb = {
  collection: (name: string) => ({
    doc: (id: string) => docRef(`${name}/${id}`),
    where: (field: string, _op: string, value: unknown) => ({
      limit: () => ({
        get: async () => ({
          docs: [...store.entries()]
            .filter(([path, data]) => path.startsWith(`${name}/`) && data[field] === value)
            .map(([, data]) => ({ data: () => data })),
        }),
      }),
    }),
  }),
  runTransaction: async (fn: (tx: unknown) => Promise<unknown>) =>
    fn({
      get: (ref: ReturnType<typeof docRef>) => ref.get(),
      set: (ref: ReturnType<typeof docRef>, data: Json) => ref.set(data),
    }),
};

Object.assign(adminSdk, {
  adminFirestore: () => fakeDb,
  adminFieldValue: () => ({
    serverTimestamp: () => 'now',
    arrayUnion: (v: string) => [v],
    arrayRemove: () => [],
  }),
});
Object.assign(staffPermissions, {
  writeStaffAudit: async (entry: Json) => {
    audit.push(entry);
    return 'audit';
  },
});
Object.defineProperty(storage, 'getStorage', {
  configurable: true,
  value: () => ({
    bucket: () => ({
      getFiles: async ({ prefix }: { prefix: string }) => [
        files.map((docType) => ({
          name: `${prefix}${docType}.jpg`,
          metadata: { updated: '2026-12-10', contentType: 'image/jpeg' },
          getSignedUrl: async () => [`https://signed.example/${docType}`],
        })),
      ],
    }),
  }),
});

beforeEach(() => {
  const user = pendingUsta();
  (user.verificationDocuments as Json).mesleki_belge = { status: 'pending' };
  store = new Map<string, Json>([
    ['users/u1', user],
    [
      'providerCapabilities/u1_elektrik',
      { providerId: 'u1', categoryId: 'elektrik', status: 'pending', requiredDocuments: ['mesleki_belge'] },
    ],
  ]);
  audit = [];
  files = [...THREE, 'mesleki_belge'];
});

const run = (checks: unknown, providerId = 'u1') =>
  reviewProviderByOffice({ providerId, checks: parseReviewChecks(checks), note: 'kontrol edildi', nowMs: Date.now() });

const allOk = {
  identity: { ok: true, note: 'ad uyuyor' },
  residence: { ok: true },
  criminalRecord: { ok: true },
  professional: { ok: true },
};

describe('office approval: what gets written', () => {
  it('documents, category and account, all audited as Ofis İK', async () => {
    const result = await run(allOk);
    assert.deepEqual(result, { approved: true, categoriesApproved: ['elektrik'], categoriesSkipped: [] });

    const user = store.get('users/u1') as Json;
    assert.equal(user.providerStatus, 'approved');
    assert.equal(user.canSubmitOffers, true);
    assert.equal(user.approvedByUid, 'ofis_automation');
    for (const docType of [...THREE, 'mesleki_belge']) {
      assert.equal((user.verificationDocuments as Record<string, Json>)[docType].status, 'approved');
    }
    assert.equal(store.get('providerCapabilities/u1_elektrik')?.status, 'approved');

    assert.equal(audit.length, 6);
    assert.ok(audit.every((a) => a.actorType === 'ofis_automation' && a.actorLabel === 'Ofis İK'));
    const account = audit[audit.length - 1];
    assert.equal(account.eventType, 'provider_account_status_changed');
    assert.equal((account.checks as { identity: { note: string } }).identity.note, 'ad uyuyor');
  });

  it('needs_human writes nothing at all', async () => {
    const before = JSON.stringify([...store]);
    assert.deepEqual(await run({ ...allOk, residence: { ok: false } }), { approved: false, reason: 'needs_human' });
    assert.equal(JSON.stringify([...store]), before);
    assert.equal(audit.length, 0);
  });

  it('the daily limit holds, and asking twice does not approve twice', async () => {
    store.set('system_settings/providerReviewAutomation', { dailyApprovalLimit: 1 });
    store.set('users/u2', pendingUsta());
    assert.equal((await run(allOk)).approved, true);
    assert.deepEqual(await run(allOk), { approved: false, reason: 'already_approved' });
    assert.deepEqual(await run(allOk, 'u2'), { approved: false, reason: 'daily_limit' });
  });
});

describe('office endpoints', () => {
  process.env.CRM_AUTOMATION_KEY = 'unit-test-key';

  async function post(handler: unknown, body: Json, key = 'unit-test-key') {
    const out = { status: 0, body: undefined as unknown };
    const res = {
      status(code: number) {
        out.status = code;
        return res;
      },
      json(value: unknown) {
        out.body = value;
      },
      send(value: unknown) {
        out.body = value;
      },
      set() {},
      on() {},
      setHeader() {},
      getHeader() {},
    };
    const req = {
      method: 'POST',
      body,
      headers: {},
      header: (name: string) => (name === 'x-ofis-automation-key' ? key : undefined),
    };
    await (handler as (a: unknown, b: unknown) => Promise<void>)(req, res);
    return out;
  }

  it('refuses a wrong key and any action other than approve', async () => {
    assert.equal((await post(providerReviewAutomation, { providerId: 'u1' }, 'wrong')).status, 401);
    assert.equal((await post(providerReviewDocsAutomation, { providerId: 'u1' }, 'wrong')).status, 401);
    for (const action of ['reject', 'suspend', 'revoke', undefined]) {
      assert.equal((await post(providerReviewAutomation, { providerId: 'u1', action, checks: allOk })).status, 400);
    }
    assert.equal(store.get('users/u1')?.providerStatus, 'pending_review');
  });

  it('gives document links for a pending usta and never logs them', async () => {
    const logged: string[] = [];
    const { log, error } = console;
    console.log = console.error = (...args: unknown[]) => void logged.push(JSON.stringify(args));
    let answer: { status: number; body: unknown };
    try {
      answer = await post(providerReviewDocsAutomation, { providerId: 'u1' });
    } finally {
      Object.assign(console, { log, error });
    }
    const body = answer.body as { name: string; city: string; documents: Array<{ docType: string; url: string; kind: string }> };
    assert.equal(answer.status, 200);
    assert.equal(body.name, 'Ali Usta');
    assert.equal(body.city, 'İzmir');
    assert.deepEqual(body.documents.map((d) => d.docType), [...THREE, 'mesleki_belge']);
    assert.equal(body.documents[3].kind, 'category');
    assert.ok(body.documents.every((d) => d.url.startsWith('https://signed.example/')));
    assert.doesNotMatch(logged.join(' ') + JSON.stringify(audit), /signed\.example/);
  });

  it('gives no links once the application is no longer pending', async () => {
    store.set('users/u1', pendingUsta({ providerStatus: 'approved' }));
    const answer = await post(providerReviewDocsAutomation, { providerId: 'u1' });
    assert.deepEqual(answer.body, { ok: true, skipped: 'already_approved', reason: 'already_approved' });
  });

  it('are exported with the shared-secret pattern', () => {
    const root = join(__dirname, '..', '..', 'src');
    const src = readFileSync(join(root, 'admin', 'provider_review_automation.ts'), 'utf8');
    const index = readFileSync(join(root, 'index.ts'), 'utf8');
    assert.match(src, /cors: false, invoker: 'public' as const, secrets: \[CRM_AUTOMATION_KEY\]/);
    assert.match(src, /safeEqualStrings\(providedKey, CRM_AUTOMATION_KEY\.value\(\)\)/);
    assert.match(index, /\n  providerReviewAutomation,\r?\n  providerReviewDocsAutomation,/);
  });

  it('the CRM callables and the office use the same write functions', () => {
    const admin = readFileSync(join(__dirname, '..', '..', 'src', 'admin', 'provider_capability_admin.ts'), 'utf8');
    for (const core of ['applyVerificationDocumentStatus', 'applyProviderCapabilityStatus', 'applyProviderAccountStatus']) {
      assert.match(admin, new RegExp(`await ${core}\\(`));
    }
  });

  it('owner report counts office approvals on their own line', () => {
    const row = { eventType: 'provider_account_status_changed', actorUid: 'x', status: 'approved', isTestData: false };
    assert.equal(officeSummaryLine([row]), null);
    assert.match(
      officeSummaryLine([row, { ...row, actorType: 'ofis_automation', actorLabel: 'Ofis İK' }]) ?? '',
      /Ofis İK\): 1 usta onayı/,
    );
  });
});
