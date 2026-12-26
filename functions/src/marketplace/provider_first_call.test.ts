/**
 * The first call after an usta applies (owner, 2026-12-26): Elif calls first, as
 * soon as the calling window allows, stays away from a lead marked as called,
 * and rings once per person, whichever way they applied.
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import { sellerLeadPatch } from '../admin/seller_applications';
import * as adminSdk from '../test_accounts/admin_sdk';
import { callNewLead, decideLead, FollowUpSettings, runProviderLeadFollowUp } from './provider_lead_follow_up';
import { isMarkedCalled, leadCallsAsOutreach, requestProviderCall } from './provider_outreach';
import { decideOutreach, OutreachCall, OutreachFacts } from './provider_outreach_policy';

type Json = Record<string, unknown>;

/** Istanbul wall-clock time. 2026-12-10 is a Thursday, 2026-12-13 a Sunday. */
const at = (stamp: string) => Date.parse(`${stamp}:00+03:00`);
const MIN = 60_000;
const APPLIED = at('2026-12-10T14:00');
const PHONE = '+905551112233';

const facts = (nowMs: number, createdAtMs: number, extra: Partial<OutreachFacts> = {}): OutreachFacts => ({
  nowMs,
  createdAtMs,
  isTestAccount: false,
  optedOut: false,
  hasPhone: true,
  isApproved: false,
  isBlocked: false,
  onboardingIncomplete: true,
  hasProductTrade: false,
  listingCount: 0,
  productScriptApproved: false,
  calls: [],
  ...extra,
});

const settings: FollowUpSettings = {
  enabled: true,
  enabledAtMs: at('2026-12-01T00:00'),
  backlogFromMs: null,
  dailyCallCap: 10,
  instantDailyCallCap: 20,
  taskAssigneeStaffId: '',
};

const leadAt = (createdAtMs: number, extra: Json = {}): Json => ({
  status: 'new',
  phone: PHONE,
  createdAt: new Date(createdAtMs),
  ...extra,
});

describe('Elif calls first: no wait for the owner', () => {
  for (const [applied, now, kind] of [
    ['2026-12-10T14:00', '2026-12-10T14:00', 'call'],
    ['2026-12-10T09:00', '2026-12-10T09:00', 'call'],
    ['2026-12-10T02:00', '2026-12-10T09:00', 'call'],
    ['2026-12-10T22:00', '2026-12-10T22:01', 'wait'],
    ['2026-12-10T22:00', '2026-12-11T09:00', 'call'],
    ['2026-12-12T20:00', '2026-12-13T12:00', 'wait'], // Sunday
    ['2026-12-12T20:00', '2026-12-14T09:00', 'call'],
  ]) {
    it(`applied ${applied}, at ${now} -> ${kind}`, () => {
      assert.equal(decideLead(leadAt(at(applied)), settings, at(now)).kind, kind);
    });
  }
});

describe('account path: the calling rules', () => {
  const verdict = (stamp: string, created = APPLIED, extra: Partial<OutreachFacts> = {}) =>
    decideOutreach('belge_eksik', facts(at(stamp), created, extra));

  it('places the first call at once', () => {
    assert.deepEqual(verdict('2026-12-10T14:00'), { call: true, reason: 'allowed', firstCall: true });
  });

  it('no call at night or on Sunday, however fresh the application', () => {
    const night = at('2026-12-10T22:05');
    assert.deepEqual(verdict('2026-12-10T22:08', night), { call: false, reason: 'outside_hours' });
    assert.deepEqual(verdict('2026-12-11T05:00', night), { call: false, reason: 'outside_hours' });
    assert.equal(verdict('2026-12-11T10:00', night).call, true);
    const sunday = at('2026-12-13T12:00');
    assert.deepEqual(verdict('2026-12-13T15:00', sunday), { call: false, reason: 'outside_hours' });
    assert.equal(verdict('2026-12-14T10:00', sunday).call, true);
  });

  it('an applicant after hours keeps the retry on the day of the first call', () => {
    const created = at('2026-12-10T18:45'); // after the window
    const first: OutreachCall = { at: at('2026-12-11T10:00'), reason: 'belge_eksik', conversationId: 'c', outcome: 'no_answer' };
    assert.equal(verdict('2026-12-11T13:00', created, { calls: [first] }).call, true);
  });

  it('marked as called: no application call, product calls unaffected', () => {
    assert.deepEqual(verdict('2026-12-10T16:00', APPLIED, { calledByStaff: true }), { call: false, reason: 'called_by_staff' });
    assert.equal(decideOutreach('geri_arama', facts(at('2026-12-11T11:00'), APPLIED, { calledByStaff: true })).call, false);
    const approved = { calledByStaff: true, isApproved: true, hasProductTrade: true, productScriptApproved: true };
    assert.equal(decideOutreach('urun_ekle', facts(at('2026-12-11T11:00'), APPLIED, approved)).call, true);
  });

  it('test accounts are still never called', () => {
    assert.deepEqual(verdict('2026-12-10T15:00', APPLIED, { isTestAccount: true }), { call: false, reason: 'test_account' });
  });

  it('a lead call counts for the account opened around it, not an old one', () => {
    const leads = [{ followUp: { calls: [{ at: new Date(APPLIED), conversationId: 'c1', result: 'reached' }] } }];
    assert.equal(leadCallsAsOutreach(leads, APPLIED + 2 * MIN).length, 1);
    assert.equal(leadCallsAsOutreach(leads, APPLIED + 5 * 24 * 3600_000).length, 0);
  });
});

describe('lead path: no account yet', () => {
  const decide = (stamp: string, created = APPLIED, extra: Json = {}) =>
    decideLead(leadAt(created, extra), settings, at(stamp));

  it('call #1 at once inside the window', () => {
    assert.deepEqual(decide('2026-12-10T14:00'), { kind: 'call', attempt: 1 });
  });

  it('an overnight application is rung from 09:00', () => {
    const night = at('2026-12-10T22:05');
    assert.deepEqual(decide('2026-12-10T22:08', night), { kind: 'wait' });
    assert.deepEqual(decide('2026-12-11T08:59', night), { kind: 'wait' });
    assert.deepEqual(decide('2026-12-11T09:00', night), { kind: 'call', attempt: 1 });
  });

  it('marked as called: the sequence ends', () => {
    assert.deepEqual(decide('2026-12-10T15:00', APPLIED, { status: 'contacted' }), {
      kind: 'end', state: 'skipped', reason: 'not_new',
    });
    assert.deepEqual(decide('2026-12-10T15:00', APPLIED, { calledAt: new Date(APPLIED) }), {
      kind: 'end', state: 'skipped', reason: 'called_by_staff',
    });
  });
});

describe('CRM "called" mark', () => {
  it('is calledAt, or the older contacted status; registered alone is not', () => {
    assert.equal(isMarkedCalled({ status: 'registered' }), false);
    assert.equal(isMarkedCalled({ status: 'registered', calledAt: new Date() }), true);
    assert.equal(isMarkedCalled({ status: 'contacted' }), true);
  });

  it('the seller screen marks the lead too, once', () => {
    const now = new Date(APPLIED);
    assert.deepEqual(sellerLeadPatch('contacted', {}, now), { calledAt: now });
    assert.deepEqual(sellerLeadPatch('contacted', { calledAt: now }, now), {});
    assert.deepEqual(sellerLeadPatch('product_promised', {}, now), {});
  });
});

// ------------------------------------------ both ways in, on a fake database

let store: Map<string, Json>;
let dialled: string[];
let spoken: string[];

const DELETE = Symbol('delete');

function merge(target: Json, patch: Json): Json {
  const out = { ...target };
  for (const [key, value] of Object.entries(patch)) {
    if (value === DELETE) delete out[key];
    else if (value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
      out[key] = merge((out[key] as Json) ?? {}, value as Json);
    } else out[key] = value;
  }
  return out;
}

function docRef(path: string) {
  return {
    id: path.split('/')[1],
    get: async () => ({ exists: store.has(path), data: () => store.get(path), ref: docRef(path) }),
    set: async (data: Json, options?: { merge?: boolean }): Promise<void> => {
      store.set(path, merge(options?.merge ? (store.get(path) ?? {}) : {}, data));
    },
    delete: async () => void store.delete(path),
  };
}

function query(name: string, filters: Array<[string, string, unknown]>) {
  return {
    where: (field: string, op: string, value: unknown) => query(name, [...filters, [field, op, value]]),
    orderBy: () => query(name, filters),
    limit: () => query(name, filters),
    get: async () => {
      const docs = [...store.entries()]
        .filter(([path, data]) => path.startsWith(`${name}/`) && filters.every(([f, op, v]) => op !== '==' || data[f] === v))
        .map(([path, data]) => ({ id: path.split('/')[1], data: () => data, ref: docRef(path) }));
      return { docs, size: docs.length, empty: docs.length === 0 };
    },
  };
}

let autoId = 0;
Object.assign(adminSdk, {
  adminFirestore: () => ({
    collection: (name: string) => ({
      ...query(name, []),
      doc: (id?: string) => docRef(`${name}/${id ?? `auto${(autoId += 1)}`}`),
    }),
    runTransaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        get: (ref: ReturnType<typeof docRef>) => ref.get(),
        set: (ref: ReturnType<typeof docRef>, data: Json, options?: { merge?: boolean }) => void ref.set(data, options),
      }),
  }),
  adminFieldValue: () => ({ serverTimestamp: () => new Date(), delete: () => DELETE }),
});

const account = (extra: Json = {}): Json => ({
  userType: 'provider',
  isProvider: true,
  providerStatus: 'pending_review',
  phoneNumberE164: PHONE,
  createdAt: new Date(APPLIED),
  ...extra,
});

const callAccount = () => requestProviderCall({ providerId: 'u1', reason: 'belge_eksik', nowMs: Date.now(), manualCalls: [] });

describe('first call: at once, one person, one call', () => {
  const realFetch = globalThis.fetch;
  const { log, error } = console;

  /** Sets the clock (tests start at the moment of the application, 14:00). */
  const clock = (nowMs: number) => {
    mock.timers.reset();
    mock.timers.enable({ apis: ['Date'], now: nowMs });
  };
  const hourLater = () => clock(APPLIED + 60 * MIN);

  beforeEach(() => {
    process.env.ELEVENLABS_API_KEY = 'unit-test-key';
    mock.timers.enable({ apis: ['Date'], now: APPLIED });
    store = new Map<string, Json>([
      ['system_settings/providerLeadFollowUp', { enabled: true, enabledAt: new Date(at('2026-12-01T00:00')) }],
    ]);
    dialled = [];
    spoken = [];
    globalThis.fetch = (async (_url: unknown, init?: { method?: string; body?: string }) => {
      if (init?.method !== 'POST') return { ok: true, status: 200, json: async () => ({ status: 'in-progress' }) };
      dialled.push(JSON.parse(String(init.body)).to_number);
      spoken.push(String(init.body));
      return { ok: true, status: 200, json: async () => ({ conversation_id: `conv${dialled.length}` }) };
    }) as unknown as typeof fetch;
    console.log = console.error = () => {};
  });

  afterEach(() => {
    mock.timers.reset();
    globalThis.fetch = realFetch;
    Object.assign(console, { log, error });
  });

  const addLead = (extra: Json = {}) => store.set('provider_quick_leads/l1', leadAt(APPLIED, extra));

  it('the account is dialled at once; the lead path does not dial again', async () => {
    addLead();
    store.set('users/u1', account());
    assert.deepEqual(await callAccount(), { called: true, reason: 'belge_eksik' });
    mock.timers.tick(MIN);
    assert.equal(await callNewLead('l1', Date.now()), 'taken');
    assert.deepEqual(dialled, [PHONE]);
  });

  it('the hourly cron dials a lead without an account; the account path then does not', async () => {
    addLead();
    hourLater();
    assert.equal((await runProviderLeadFollowUp(Date.now()))?.called, 1);
    assert.equal(store.get('provider_lead_follow_up_limits/2026-12-10')?.instantCalls, 1);
    mock.timers.tick(2 * MIN);
    store.set('users/u1', account());
    assert.equal((await callAccount()).called, false);
    assert.deepEqual(dialled, [PHONE]);
  });

  it('a registered application marked as called is left alone', async () => {
    addLead({ status: 'registered', registeredUid: 'u1', calledAt: new Date(APPLIED) });
    store.set('users/u1', account());
    hourLater();
    assert.deepEqual(await callAccount(), { called: false, reason: 'called_by_staff' });
    assert.equal(dialled.length, 0);
  });

  it('a registered application nobody marked is dialled', async () => {
    addLead({ status: 'registered', registeredUid: 'u1' });
    store.set('users/u1', account());
    hourLater();
    assert.equal((await callAccount()).called, true);
  });

  it('the cron never dials a lead marked as called', async () => {
    addLead({ calledAt: new Date(APPLIED) });
    hourLater();
    assert.equal((await runProviderLeadFollowUp(Date.now()))?.called, 0);
    assert.equal(dialled.length, 0);
  });

  it('never a test account, a test lead, or while switched off', async () => {
    hourLater();
    store.set('users/u1', account({ isTestAccount: true }));
    assert.equal((await callAccount()).reason, 'test_account');
    addLead({ isTestData: true });
    assert.equal(await callNewLead('l1', Date.now()), 'test_lead');
    store.set('system_settings/providerLeadFollowUp', { enabled: false });
    addLead();
    assert.equal(await callNewLead('l1', Date.now()), 'disabled');
    assert.equal(dialled.length, 0);
  });

  it('the public form cannot ring more than its own daily ceiling', async () => {
    store.set('provider_lead_follow_up_limits/2026-12-10', { instantCalls: 20 });
    addLead();
    hourLater();
    assert.equal(await callNewLead('l1', Date.now()), 'daily_cap');
    assert.equal(dialled.length, 0);
    assert.equal([...store.keys()].some((k) => k.startsWith('provider_first_call_claims/')), false);
  });

  it('a full follow-up quota does not hold back a first call', async () => {
    store.set('provider_lead_follow_up_limits/2026-12-10', { calls: 10 });
    addLead();
    hourLater();
    assert.equal(await callNewLead('l1', Date.now()), 'called');
  });

  it('says the sign-up SMS was sent only when it was', async () => {
    addLead({ signupSms: { status: 'sent', sentAt: new Date(APPLIED) } });
    hourLater();
    await callNewLead('l1', Date.now());
    assert.match(spoken[0], /gönderdiğimizi/);
    store.delete(`provider_first_call_claims/${[...store.keys()].find((k) => k.startsWith('provider_first_call_claims/'))!.split('/')[1]}`);
    addLead();
    await callNewLead('l1', Date.now());
    assert.match(spoken[1], /göndereceğimizi/);
  });

  it('an unused application-form account hears about the link, not the document list', async () => {
    store.set('users/u1', account({ signupSource: 'provider_lead_form', phoneVerified: false, formLeadId: 'l1' }));
    addLead({ status: 'registered', signupSms: { sentAt: new Date() } });
    hourLater();
    assert.equal((await callAccount()).called, true);
    assert.match(spoken[0], /gönderdiğimizi/);
    assert.doesNotMatch(spoken[0], /Usta başvurusu takip araması/);
  });

  it('once signed up, the same account hears the document script', async () => {
    store.set('users/u1', account({ signupSource: 'provider_lead_form', phoneVerified: true }));
    hourLater();
    assert.equal((await callAccount()).called, true);
    assert.match(spoken[0], /Usta başvurusu takip araması/);
  });

  it('an usta Elif handed over to the owner is not rung again', async () => {
    store.set('users/u1', account());
    assert.equal((await callAccount()).called, true);
    globalThis.fetch = (async (_url: unknown, init?: { method?: string }) => {
      if (init?.method === 'POST') dialled.push('again');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: 'done',
          metadata: { phone_call: { call_result: 'answered' } },
          transcript: [
            { role: 'user', message: 'Yetkili biriyle görüşeceğim' },
            { role: 'agent', message: 'Yetkilimiz sizi arayacak.' },
          ],
        }),
      };
    }) as unknown as typeof fetch;
    // Four business days later: past the 3-day pause that follows a real conversation.
    clock(at('2026-12-15T11:00'));
    assert.deepEqual(await callAccount(), { called: false, reason: 'handed_to_owner' });
    assert.equal(store.get('users/u1')?.outreachHandedToOwner, true);
    assert.deepEqual(await callAccount(), { called: false, reason: 'handed_to_owner' });
    assert.deepEqual(dialled, [PHONE]);
  });
});
