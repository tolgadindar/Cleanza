/**
 * An outbound Elif call that reaches nobody closes its own CRM case — and the
 * follow-up calls carry on regardless.
 */
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import * as adminSdk from '../test_accounts/admin_sdk';
import { requestProviderCall } from '../marketplace/provider_outreach';
import { elevenlabsPostCallWebhook } from './voice_call_webhook';
import { sweepUnansweredOutboundCases } from './voice_outbound_no_answer';

type Json = Record<string, unknown>;

let store: Map<string, Json>;
let autoId = 0;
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
    update: async (data: Json): Promise<void> => void store.set(path, { ...store.get(path), ...data }),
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

/** Thursday 2026-12-10 11:00 Istanbul. */
const NOW = Date.parse('2026-12-10T11:00:00+03:00');
const HOUR = 3600_000;

/** A case as the outbound call flows leave it: waiting, call placed. */
const waiting = (extra: Json = {}): Json => ({
  status: 'waiting_for_internal_team',
  source: 'voice_ai_outbound_custom',
  caseType: 'custom_ai_call',
  description: 'Talimat metni',
  tags: ['voice_ai'],
  environment: 'live',
  outboundCallTriggered: true,
  outboundCallAt: new Date(Date.now()),
  outboundCallConversationId: 'conv_1',
  ...extra,
});

const caseDoc = (id: string) => store.get(`crm_cases/${id}`) as Json;
const notes = (caseId: string) =>
  [...store.entries()]
    .filter(([path, d]) => path.startsWith('crm_case_activities/') && d.caseId === caseId && d.action === 'note_added')
    .map(([, d]) => String((d.metadata as Json).notePreview));

async function webhook(body: Json): Promise<string> {
  const raw = JSON.stringify(body);
  const t = Math.floor(Date.now() / 1000);
  const signature = `t=${t},v0=${createHmac('sha256', 'unit-secret').update(`${t}.${raw}`).digest('hex')}`;
  let sent = '';
  const res = {
    status() {
      return res;
    },
    send(value: string) {
      sent = value;
    },
    on() {},
    setHeader() {},
  };
  const req = {
    method: 'POST',
    rawBody: Buffer.from(raw),
    body,
    headers: {},
    header: (name: string) => (name === 'elevenlabs-signature' ? signature : undefined),
  };
  await (elevenlabsPostCallWebhook as unknown as (q: unknown, s: unknown) => Promise<void>)(req, res);
  return sent;
}

const transcription = (vars: Json, userSays: string | null, seconds = 7): Json => ({
  type: 'post_call_transcription',
  data: {
    conversation_id: 'conv_1',
    transcript: [
      { role: 'agent', message: 'Merhaba, Cleanza.' },
      ...(userSays ? [{ role: 'user', message: userSays }] : []),
    ],
    metadata: { call_duration_secs: seconds },
    conversation_initiation_client_data: { dynamic_variables: vars },
  },
});

const failure = (reason: string, conversationId = 'conv_1'): Json => ({
  type: 'call_initiation_failure',
  data: { agent_id: 'a', conversation_id: conversationId, failure_reason: reason, metadata: {} },
});

const { log, error } = console;
const realFetch = globalThis.fetch;

beforeEach(() => {
  process.env.ELEVENLABS_WEBHOOK_SECRET = 'unit-secret';
  process.env.ELEVENLABS_API_KEY = 'unit-test-key';
  mock.timers.enable({ apis: ['Date'], now: NOW });
  store = new Map();
  console.log = console.error = () => {};
});

afterEach(() => {
  mock.timers.reset();
  globalThis.fetch = realFetch;
  Object.assign(console, { log, error });
});

describe('outbound call nobody spoke on: webhook', () => {
  it('picked up and dropped without a word: closed as unreached, with a note', async () => {
    store.set('crm_cases/c1', waiting());
    assert.equal(await webhook(transcription({ case_id: 'c1' }, null)), 'outbound_call_unreached');
    assert.equal(caseDoc('c1').status, 'resolved');
    assert.equal(caseDoc('c1').resolutionCode, 'auto_resolved_no_answer');
    assert.equal(caseDoc('c1').description, 'Talimat metni');
    assert.deepEqual(notes('c1'), ['Ulaşılamadı: arama 7 saniye sürdü, karşı taraf konuşmadı.']);
  });

  it('never answered (0 seconds)', async () => {
    store.set('crm_cases/c1', waiting());
    await webhook(transcription({ case_id: 'c1' }, null, 0));
    assert.deepEqual(notes('c1'), ['Ulaşılamadı: telefon açılmadı.']);
  });

  it('delivered twice: one note', async () => {
    store.set('crm_cases/c1', waiting());
    await webhook(transcription({ case_id: 'c1' }, null));
    assert.equal(await webhook(transcription({ case_id: 'c1' }, null)), 'ignored_empty_call');
    assert.equal(notes('c1').length, 1);
  });

  it('satisfaction call, found by job id', async () => {
    store.set('crm_cases/satisfaction_j1', { status: 'new', caseType: 'customer_satisfaction_call', environment: 'live' });
    await webhook(transcription({ job_id: 'j1' }, null));
    assert.equal(caseDoc('satisfaction_j1').resolutionCode, 'auto_resolved_no_answer');
  });

  it('a real conversation closes exactly as before', async () => {
    store.set('crm_cases/c1', waiting());
    assert.equal(
      await webhook(transcription({ case_id: 'c1' }, 'Evet, belgeleri yükleyeceğim.')),
      'outbound_call_recorded_and_resolved',
    );
    assert.equal(caseDoc('c1').resolutionCode, 'auto_resolved_call_completed');
    assert.match(String(caseDoc('c1').description), /belgeleri yükleyeceğim/);
    assert.deepEqual(notes('c1'), []);
  });

  it('a silent inbound call still creates nothing', async () => {
    assert.equal(await webhook(transcription({}, null)), 'ignored_empty_call');
    assert.equal(store.size, 0);
  });

  it('a case someone on the team picked up stays theirs', async () => {
    store.set('crm_cases/c1', waiting({ status: 'in_progress' }));
    await webhook(transcription({ case_id: 'c1' }, null));
    assert.equal(caseDoc('c1').status, 'in_progress');
  });

  it('call that never connected: found by conversation id', async () => {
    store.set('crm_cases/c1', waiting());
    assert.equal(await webhook(failure('busy')), 'outbound_call_unreached');
    assert.equal(caseDoc('c1').resolutionCode, 'auto_resolved_no_answer');
    assert.deepEqual(notes('c1'), ['Ulaşılamadı: hat meşguldü.']);
    assert.equal(await webhook(failure('no-answer', 'someone_else')), 'ignored_failure');
  });

  it("a customer's own call-back request is not closed", async () => {
    store.set('crm_cases/c1', waiting({ status: 'new', tags: ['customer_support'] }));
    assert.equal(await webhook(failure('no-answer')), 'ignored_failure');
    assert.equal(caseDoc('c1').status, 'new');
  });
});

describe('outbound call with no result at all: sweep', () => {
  const old = new Date(NOW - 3 * HOUR);

  it('closes both kinds of outbound case after two hours', async () => {
    store.set('crm_cases/auto', waiting({ source: 'voice_ai_outbound', outboundCallAt: old }));
    store.set('crm_cases/custom', waiting({ outboundCallAt: old }));
    assert.equal(await sweepUnansweredOutboundCases(NOW), 2);
    assert.equal(caseDoc('auto').resolutionCode, 'auto_resolved_no_answer');
    assert.equal(caseDoc('custom').resolutionCode, 'auto_resolved_no_answer');
  });

  it('leaves a case that was never called (like CS-2026-000107)', async () => {
    const neverCalled = waiting({ createdAt: old });
    delete neverCalled.outboundCallTriggered;
    delete neverCalled.outboundCallAt;
    store.set('crm_cases/c1', neverCalled);
    assert.equal(await sweepUnansweredOutboundCases(NOW), 0);
    assert.equal(caseDoc('c1').status, 'waiting_for_internal_team');
  });

  it('leaves recent, completed, test, non-call and picked-up cases', async () => {
    store.set('crm_cases/recent', waiting({ outboundCallAt: new Date(NOW - HOUR) }));
    store.set('crm_cases/completed', waiting({ outboundCallAt: old, outboundCallCompletedAt: old }));
    store.set('crm_cases/test', waiting({ outboundCallAt: old, isTestData: true }));
    store.set('crm_cases/other', waiting({ outboundCallAt: old, source: 'voice_ai' }));
    store.set('crm_cases/taken', waiting({ outboundCallAt: old, status: 'in_progress' }));
    assert.equal(await sweepUnansweredOutboundCases(NOW), 0);
  });
});

describe('closing the case does not stop follow-up', () => {
  it('the usta is called again the next business day', async () => {
    let dialled = 0;
    globalThis.fetch = (async (_url: unknown, init?: { method?: string }) => {
      if (init?.method !== 'POST') {
        const body = { status: 'done', metadata: { phone_call: { call_result: 'no-answer' } }, transcript: [] };
        return { ok: true, status: 200, json: async () => body };
      }
      dialled += 1;
      return { ok: true, status: 200, json: async () => ({ conversation_id: `conv_${dialled}` }) };
    }) as unknown as typeof fetch;
    store.set('users/u1', {
      userType: 'provider',
      isProvider: true,
      providerStatus: 'pending_review',
      phoneNumberE164: '+905551112233',
      createdAt: new Date(NOW - 24 * HOUR),
    });
    const call = () => requestProviderCall({ providerId: 'u1', reason: 'belge_eksik', nowMs: Date.now(), manualCalls: [] });
    const caseId = 'provider_onboarding_call_u1';

    assert.equal((await call()).called, true);
    assert.equal(await webhook(transcription({ case_id: caseId }, null)), 'outbound_call_unreached');
    assert.equal(caseDoc(caseId).status, 'resolved');

    mock.timers.tick(24 * HOUR);
    assert.equal((await call()).called, true);
    assert.equal(dialled, 2);
  });

  it('the lead follow-ups keep their own records and never look at CRM cases', () => {
    for (const file of ['customer_lead_follow_up.ts', 'provider_lead_follow_up.ts']) {
      const src = readFileSync(join(__dirname, '..', '..', 'src', 'marketplace', file), 'utf8');
      assert.doesNotMatch(src, /crm_cases/, file);
    }
  });
});
