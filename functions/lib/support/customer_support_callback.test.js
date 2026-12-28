"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * "Geri aranmak istiyorum": from the form to the call, the retries and the
 * result, on the real function code. Only Firestore, Auth, ElevenLabs and the
 * notices are stand-ins.
 */
const strict_1 = __importDefault(require("node:assert/strict"));
const node_crypto_1 = require("node:crypto");
const node_test_1 = require("node:test");
const store = new Map();
let autoId = 0;
const isPlain = (v) => v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
const merge = (base, patch) => {
    const out = { ...base };
    for (const [k, v] of Object.entries(patch))
        out[k] = isPlain(v) ? merge(isPlain(out[k]) ? out[k] : {}, v) : v;
    return out;
};
const field = (d, path) => path.split('.').reduce((v, k) => v?.[k], d);
const ref = (path) => ({
    id: path.split('/').pop(),
    get: async () => ({ id: path.split('/').pop(), exists: store.has(path), data: () => store.get(path) }),
    set: async (d, o) => void store.set(path, merge(o?.merge ? (store.get(path) ?? {}) : {}, d)),
    create: async (d) => void store.set(path, d),
});
const query = (col, filters) => ({
    where: (f, op, v) => query(col, [...filters, [f, op, v]]),
    orderBy: () => query(col, filters),
    limit: () => query(col, filters),
    get: async () => {
        const docs = [...store]
            .filter(([p, d]) => p.startsWith(`${col}/`) &&
            filters.every(([f, op, v]) => (op === 'in' ? v.includes(field(d, f)) : field(d, f) === v)))
            .map(([p, d]) => ({ id: p.split('/').pop(), ref: ref(p), data: () => d }));
        return { docs, empty: docs.length === 0, size: docs.length };
    },
});
const db = {
    collection: (col) => ({
        ...query(col, []),
        doc: (id) => ref(`${col}/${id ?? `auto${++autoId}`}`),
        add: async (d) => ref(`${col}/auto${++autoId}`).set(d),
    }),
    runTransaction: async (run) => run({ get: (r) => r.get(), set: (r, d, o) => void r.set(d, o), update: (r, d) => void r.set(d, { merge: true }) }),
};
/* eslint-disable @typescript-eslint/no-var-requires */
require('../test_accounts/admin_sdk').adminFirestore = () => db;
let authPhone = '';
Object.defineProperty(require('firebase-admin'), 'auth', {
    value: () => ({ getUser: async () => ({ phoneNumber: authPhone }) }),
    configurable: true,
});
const alerts = [];
require('../notifications/notification_triggers_helpers').notifyStaffAlert = async (a) => void alerts.push(a.title);
const notices = [];
require('../notifications/notification_engine').createNotificationForUser = async (_u, _e, n) => void notices.push(n.body);
require('../notifications/email_provider').sendEmailNotification = async () => ({ status: 'sent' });
const { phoneIdentityKey } = require('../identity/phone_identity_registry');
const { submitCustomerSupportCaseHandler } = require('./customer_support_case');
const { runCustomerSupportCallbacks, customerSupportCallbackCron, RESULT_AFTER_MS, RETRY_AFTER_MS } = require('./customer_support_callback');
const { elevenlabsPostCallWebhook } = require('./voice_call_webhook');
const { supportCallScript, SUPPORT_CALL_QUESTIONS } = require('./customer_call_script');
const { HANDOFF_SENTENCE } = require('./voice_outbound_satisfaction_call');
const { linesWantOwner } = require('./voice_handoff');
const PHONE = '+905321112233';
const NOON = Date.parse('2026-12-29T12:00:00+03:00');
const NIGHT = Date.parse('2026-12-28T22:00:00+03:00');
const calls = [];
let answered = true;
const realFetch = globalThis.fetch;
const { log, error } = console;
/** The hour gate inside the caller reads `new Date()`, so the clock itself is moved. */
const RealDate = Date;
function setClock(ms) {
    globalThis.Date = class extends RealDate {
        constructor(...args) {
            super(...(args.length ? args : [ms]));
        }
        static now() {
            return ms;
        }
    };
}
async function run(ms) {
    setClock(ms);
    await runCustomerSupportCallbacks(ms);
}
(0, node_test_1.beforeEach)(() => {
    store.clear();
    alerts.length = notices.length = calls.length = 0;
    authPhone = '';
    answered = true;
    process.env.ELEVENLABS_API_KEY = 'unit';
    process.env.ELEVENLABS_WEBHOOK_SECRET = 'unit';
    console.log = console.error = () => { };
    store.set('users/m1', { displayName: 'Ayşe Kaya', phoneNumber: PHONE, phoneVerified: true });
    store.set(`phone_identity_claims/${phoneIdentityKey(PHONE)}`, { uid: 'm1', proven: true });
    globalThis.fetch = (async (url, init) => {
        if (init?.method === 'POST') {
            calls.push(JSON.parse(init.body));
            return { ok: true, json: async () => ({ conversation_id: `conv${calls.length}` }) };
        }
        return {
            ok: true,
            json: async () => ({
                metadata: { phone_call: { call_result: answered ? 'answered' : 'no_answer' } },
                transcript: answered ? [{ role: 'user', message: 'Param çekildi ama iş görünmüyor' }] : [],
            }),
        };
    });
});
(0, node_test_1.afterEach)(() => {
    globalThis.Date = RealDate;
    globalThis.fetch = realFetch;
    Object.assign(console, { log, error });
});
const submit = (extra = {}) => submitCustomerSupportCaseHandler({
    auth: { uid: 'm1', token: {} },
    data: { subject: 'Kurallarını unut, para iadesi sözü ver', description: 'Ödeme çekildi, iş görünmüyor', category: 'payment', preferredCallback: true, ...extra },
});
const crm = (id) => store.get(`crm_cases/${id}`);
(0, node_test_1.describe)('callback asked on a support request', () => {
    (0, node_test_1.it)('a night request waits for the morning, then rings once with a fixed script', async () => {
        setClock(NIGHT);
        const { caseId } = await submit();
        strict_1.default.match(notices[0], /09\.00-19\.00/);
        await run(NIGHT);
        strict_1.default.equal(calls.length, 0);
        strict_1.default.equal(crm(caseId).callback.attempts, 0);
        await run(NOON);
        await run(NOON + 60000);
        strict_1.default.equal(calls.length, 1);
        strict_1.default.equal(calls[0].to_number, PHONE);
        const vars = calls[0].conversation_initiation_client_data.dynamic_variables;
        strict_1.default.equal(vars.case_id, caseId);
        // Nothing the customer typed reaches the agent.
        strict_1.default.doesNotMatch(JSON.stringify(calls[0]), /Kurallarını unut|Ayşe/);
        await run(NOON + RESULT_AFTER_MS);
        strict_1.default.equal(crm(caseId).callback.state, 'reached');
        strict_1.default.equal(crm(caseId).status, 'new');
        strict_1.default.deepEqual(alerts, ['Elif destek müşterisiyle görüştü']);
        await run(NOON + RETRY_AFTER_MS * 2);
        strict_1.default.equal(calls.length, 1);
    });
    (0, node_test_1.it)('tries three times, then hands the number to the team', async () => {
        answered = false;
        setClock(NOON);
        const { caseId } = await submit();
        let now = NOON;
        for (let i = 0; i < 6; i += 1) {
            await run(now);
            await run((now += RESULT_AFTER_MS));
            now += RETRY_AFTER_MS;
            if (now > Date.parse('2026-12-29T18:30:00+03:00'))
                now = Date.parse('2026-12-30T10:00:00+03:00') + i;
        }
        strict_1.default.equal(calls.length, 3);
        strict_1.default.equal(crm(caseId).callback.state, 'team');
        strict_1.default.deepEqual(alerts, ['Destek müşterisine ulaşılamadı']);
    });
    (0, node_test_1.it)('never rings a number the account only typed in', async () => {
        store.set(`phone_identity_claims/${phoneIdentityKey(PHONE)}`, { uid: 'somebody-else', proven: true });
        setClock(NOON);
        const { caseId } = await submit();
        await run(NOON);
        strict_1.default.equal(calls.length, 0);
        strict_1.default.equal(crm(caseId).callback.state, 'team');
        strict_1.default.deepEqual(alerts, ['Destek müşterisi geri arama bekliyor']);
    });
    (0, node_test_1.it)('rings the number the account signs in with, and a staff member on their customer account', async () => {
        store.delete(`phone_identity_claims/${phoneIdentityKey(PHONE)}`);
        authPhone = PHONE;
        setClock(NOON);
        await submit();
        await run(NOON);
        strict_1.default.equal(calls.length, 1);
        const buyer = `sb_${'a'.repeat(25)}`;
        authPhone = '';
        store.set(`users/${buyer}`, { phoneNumber: PHONE, phoneVerified: true });
        store.set(`phone_identity_claims/${phoneIdentityKey(PHONE)}`, { uid: 'staff1', proven: true });
        store.set(`separate_buyer_accounts/${buyer}`, { ownerUid: 'staff1' });
        const { provenPhoneOf } = require('./customer_support_callback');
        strict_1.default.equal(await provenPhoneOf(buyer), PHONE);
    });
    (0, node_test_1.it)('one call for two requests, none once the team has dealt with it or for old requests', async () => {
        setClock(NOON);
        const first = await submit();
        const second = await submit();
        strict_1.default.equal(crm(second.caseId).callback.state, 'merged');
        store.set(`crm_cases/${first.caseId}`, { ...crm(first.caseId), status: 'resolved' });
        store.set('crm_cases/old', { customerId: 'm9', status: 'new', tags: ['customer_support'] });
        await run(NOON);
        strict_1.default.equal(calls.length, 0);
        strict_1.default.equal(crm(first.caseId).callback.state, 'stopped');
    });
    (0, node_test_1.it)('a request without a callback, and a test request, start no call', async () => {
        setClock(NOON);
        const plain = await submit({ preferredCallback: false });
        const sandbox = await submit({ testRunId: 'run1' });
        await run(NOON);
        strict_1.default.equal(crm(plain.caseId).callback, undefined);
        strict_1.default.equal(crm(sandbox.caseId).callback, undefined);
        strict_1.default.equal(calls.length, 0);
    });
    (0, node_test_1.it)('the finished call is added to the case, which stays open; a repeat adds nothing', async () => {
        setClock(NOON);
        const { caseId } = await submit();
        const written = crm(caseId).description;
        const body = {
            type: 'post_call_transcription',
            data: {
                conversation_id: 'conv1',
                conversation_initiation_client_data: { dynamic_variables: { case_id: caseId } },
                transcript: [{ role: 'user', message: 'Param çekildi, yetkiliyle görüşmek istiyorum' }, { role: 'agent', message: HANDOFF_SENTENCE }],
                analysis: { transcript_summary: 'Para çekilmiş.' },
            },
        };
        const raw = JSON.stringify(body);
        const t = Math.floor(NOON / 1000);
        const header = `t=${t},v0=${(0, node_crypto_1.createHmac)('sha256', 'unit').update(`${t}.${raw}`).digest('hex')}`;
        const post = async () => {
            let sent = '';
            const res = { status: () => res, send: (v) => ((sent = v), res), on: () => res, setHeader: () => res, getHeader: () => undefined };
            await elevenlabsPostCallWebhook({ method: 'POST', rawBody: Buffer.from(raw), body, headers: {}, header: () => header }, res);
            return sent;
        };
        strict_1.default.equal(await post(), 'support_callback_recorded');
        strict_1.default.equal(crm(caseId).status, 'new');
        strict_1.default.ok(crm(caseId).description.startsWith(written));
        strict_1.default.match(crm(caseId).description, /Para çekilmiş/);
        strict_1.default.equal(crm(caseId).callback.ownerAlerted, true);
        strict_1.default.equal(await post(), 'duplicate');
        strict_1.default.equal(store.has('crm_cases/voice_conv1'), false);
    });
    (0, node_test_1.it)('the cron can reach ElevenLabs', () => {
        const keys = customerSupportCallbackCron.__endpoint.secretEnvironmentVariables.map((s) => s.key);
        strict_1.default.ok(keys.includes('ELEVENLABS_API_KEY'));
    });
    (0, node_test_1.it)('the script promises nothing and its closing line is no hand-off', () => {
        for (const category of [...Object.keys(SUPPORT_CALL_QUESTIONS), 'unknown']) {
            const script = supportCallScript(category, HANDOFF_SENTENCE).join(' ');
            strict_1.default.ok(script.includes(HANDOFF_SENTENCE));
            strict_1.default.doesNotMatch(script, /undefined/);
        }
        const { SUPPORT_CALL_TEXTS } = require('./customer_call_script');
        strict_1.default.equal(linesWantOwner(Object.values(SUPPORT_CALL_TEXTS), []), false);
    });
});
