import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { beforeEach, describe, it } from 'node:test';

type Doc = Record<string, unknown>;

const PHONE = '+905551112233';
const CODE = '123456';
const claimId = createHash('sha256').update(PHONE).digest('hex');

let store: Map<string, Doc>;
let authUsers: Map<string, Doc>;

function docRef(path: string) {
  return {
    get: async () => ({
      exists: store.has(path),
      data: () => store.get(path),
      ref: docRef(path),
    }),
    set: async (value: Doc) => {
      store.set(path, { ...(store.get(path) ?? {}), ...value });
    },
    delete: async () => {
      store.delete(path);
    },
    update: async () => {},
  };
}

const noRows = { limit: () => noRows, get: async () => ({ empty: true, docs: [] }) };
const fakeFirestore = Object.assign(
  () => ({
    collection: (name: string) => ({ doc: (id: string) => docRef(`${name}/${id}`), where: () => noRows }),
    runTransaction: async (run: (tx: unknown) => Promise<unknown>) =>
      run({
        get: (ref: { get: () => Promise<unknown> }) => ref.get(),
        set: (ref: { set: (value: Doc) => Promise<void> }, value: Doc) => void ref.set(value),
        update: (ref: { update: (value: Doc) => Promise<void> }, value: Doc) => void ref.update(value),
      }),
  }),
  {
    FieldValue: { serverTimestamp: () => 'now', increment: (n: number) => n },
    Timestamp: { fromMillis: (ms: number) => ms },
  },
);
const fakeAuth = () => ({
  getUser: async (uid: string) => {
    const user = authUsers.get(uid);
    if (!user) throw Object.assign(new Error('auth/user-not-found'), { code: 'auth/user-not-found' });
    return user;
  },
  createCustomToken: async (uid: string) => `token-for-${uid}`,
});

const adminModule = require('firebase-admin');
Object.defineProperty(adminModule, 'firestore', { get: () => fakeFirestore, configurable: true });
Object.defineProperty(adminModule, 'auth', { get: () => fakeAuth, configurable: true });

const { evaluatePhoneAccountSwitch, verifyPhoneOtpHandler } = require('./phone_otp');

const NOW = Date.parse('2026-12-10T12:00:00Z');
const base = {
  phone: PHONE,
  nowMs: NOW,
  callerSignInProvider: 'google.com',
  callerCreatedAtMs: NOW - 60_000,
  callerData: { userType: 'provider' },
  ownerAuthPhone: PHONE,
  ownerAuthDisabled: false,
  ownerData: { userType: 'provider', providerStatus: 'pending_review' },
  ownerIsStaff: false,
};

describe('second account from Google sign-in: when the session may move to the phone owner', () => {
  it('moves a brand-new Google usta to the usta account that signed up by phone', () => {
    assert.equal(evaluatePhoneAccountSwitch(base), true);
  });

  it('moves a brand-new Google customer to the customer account that signed up by phone', () => {
    assert.equal(
      evaluatePhoneAccountSwitch({
        ...base,
        callerData: { userType: 'customer' },
        ownerData: { userType: 'customer' },
      }),
      true,
    );
  });

  const refusals: [string, Partial<typeof base>][] = [
    ['a caller who did not sign in with Google', { callerSignInProvider: 'password' }],
    ['an account older than a day', { callerCreatedAtMs: NOW - 25 * 3600_000 }],
    ['a caller that already has its own verified phone', { callerData: { userType: 'provider', phoneVerified: true } as never }],
    ['an owner whose Auth record does not hold the phone (claim only)', { ownerAuthPhone: '' }],
    ['a disabled owner', { ownerAuthDisabled: true }],
    ['an owner without a profile', { ownerData: undefined }],
    ['a staff owner', { ownerIsStaff: true }],
    ['an approved usta', { ownerData: { userType: 'provider', providerStatus: 'approved' } }],
    ['a suspended usta', { ownerData: { userType: 'provider', providerStatus: 'suspended' } }],
    ['a customer caller aiming at an usta account', { callerData: { userType: 'customer' } }],
    ['an usta caller aiming at a customer account', { ownerData: { userType: 'customer' } as never }],
  ];
  for (const [name, change] of refusals) {
    it(`refuses ${name}`, () => {
      assert.equal(evaluatePhoneAccountSwitch({ ...base, ...change }), false);
    });
  }
});

describe('verifyPhoneOtp with a Google session whose phone already has an account', () => {
  beforeEach(() => {
    store = new Map<string, Doc>([
      [
        `phoneOtpChallenges/${PHONE}`,
        {
          codeHash: createHash('sha256').update(`${PHONE}:${CODE}`).digest('hex'),
          attempts: 0,
          expiresAt: { toMillis: () => Date.now() + 60_000 },
        },
      ],
      [`phone_identity_claims/${claimId}`, { uid: 'phoneUid' }],
      ['users/phoneUid', { userType: 'provider', providerStatus: 'pending_review' }],
      ['users/googleUid', { userType: 'provider' }],
    ]);
    authUsers = new Map<string, Doc>([
      ['phoneUid', { phoneNumber: PHONE, metadata: { creationTime: '2026-10-12T00:00:00Z' } }],
      ['googleUid', { metadata: { creationTime: new Date().toUTCString() } }],
    ]);
  });

  const request = (data: Doc) => ({
    data: { phone: PHONE, code: CODE, ...data },
    auth: { uid: 'googleUid', token: { firebase: { sign_in_provider: 'google.com' } } },
  });

  it('returns the existing account session and only marks the new profile', async () => {
    const result = await verifyPhoneOtpHandler(request({ allowAccountSwitch: true }));
    assert.equal(result.switchedToExistingAccount, true);
    assert.equal(result.customToken, 'token-for-phoneUid');
    assert.equal(store.get('users/googleUid')?.duplicateOfUid, 'phoneUid');
    assert.equal(store.get('users/googleUid')?.phoneNumber, undefined);
    assert.equal(store.has(`phoneOtpChallenges/${PHONE}`), false);
  });

  it('never switches on a wrong code', async () => {
    await assert.rejects(
      verifyPhoneOtpHandler(request({ allowAccountSwitch: true, code: '000000' })),
      { code: 'invalid-argument' },
    );
    assert.equal(store.get('users/googleUid')?.duplicateOfUid, undefined);
  });
});
