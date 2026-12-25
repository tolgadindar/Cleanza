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
/**
 * An outbound Elif call that reaches nobody closes its own CRM case — and the
 * follow-up calls carry on regardless.
 */
const strict_1 = __importDefault(require("node:assert/strict"));
const node_crypto_1 = require("node:crypto");
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const adminSdk = __importStar(require("../test_accounts/admin_sdk"));
const provider_outreach_1 = require("../marketplace/provider_outreach");
const voice_call_webhook_1 = require("./voice_call_webhook");
const voice_outbound_no_answer_1 = require("./voice_outbound_no_answer");
let store;
let autoId = 0;
const DELETE = Symbol('delete');
function merge(target, patch) {
    const out = { ...target };
    for (const [key, value] of Object.entries(patch)) {
        if (value === DELETE)
            delete out[key];
        else if (value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
            out[key] = merge(out[key] ?? {}, value);
        }
        else
            out[key] = value;
    }
    return out;
}
function docRef(path) {
    return {
        id: path.split('/')[1],
        get: async () => ({ exists: store.has(path), data: () => store.get(path), ref: docRef(path) }),
        set: async (data, options) => {
            store.set(path, merge(options?.merge ? (store.get(path) ?? {}) : {}, data));
        },
        update: async (data) => void store.set(path, { ...store.get(path), ...data }),
        delete: async () => void store.delete(path),
    };
}
function query(name, filters) {
    return {
        where: (field, op, value) => query(name, [...filters, [field, op, value]]),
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
        collection: (name) => ({
            ...query(name, []),
            doc: (id) => docRef(`${name}/${id ?? `auto${(autoId += 1)}`}`),
        }),
        runTransaction: async (fn) => fn({
            get: (ref) => ref.get(),
            set: (ref, data, options) => void ref.set(data, options),
        }),
    }),
    adminFieldValue: () => ({ serverTimestamp: () => new Date(), delete: () => DELETE }),
});
/** Thursday 2026-12-10 11:00 Istanbul. */
const NOW = Date.parse('2026-12-10T11:00:00+03:00');
const HOUR = 3600000;
/** A case as the outbound call flows leave it: waiting, call placed. */
const waiting = (extra = {}) => ({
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
const caseDoc = (id) => store.get(`crm_cases/${id}`);
const notes = (caseId) => [...store.entries()]
    .filter(([path, d]) => path.startsWith('crm_case_activities/') && d.caseId === caseId && d.action === 'note_added')
    .map(([, d]) => String(d.metadata.notePreview));
async function webhook(body) {
    const raw = JSON.stringify(body);
    const t = Math.floor(Date.now() / 1000);
    const signature = `t=${t},v0=${(0, node_crypto_1.createHmac)('sha256', 'unit-secret').update(`${t}.${raw}`).digest('hex')}`;
    let sent = '';
    const res = {
        status() {
            return res;
        },
        send(value) {
            sent = value;
        },
        on() { },
        setHeader() { },
    };
    const req = {
        method: 'POST',
        rawBody: Buffer.from(raw),
        body,
        headers: {},
        header: (name) => (name === 'elevenlabs-signature' ? signature : undefined),
    };
    await voice_call_webhook_1.elevenlabsPostCallWebhook(req, res);
    return sent;
}
const transcription = (vars, userSays, seconds = 7) => ({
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
const failure = (reason, conversationId = 'conv_1') => ({
    type: 'call_initiation_failure',
    data: { agent_id: 'a', conversation_id: conversationId, failure_reason: reason, metadata: {} },
});
const { log, error } = console;
const realFetch = globalThis.fetch;
(0, node_test_1.beforeEach)(() => {
    process.env.ELEVENLABS_WEBHOOK_SECRET = 'unit-secret';
    process.env.ELEVENLABS_API_KEY = 'unit-test-key';
    node_test_1.mock.timers.enable({ apis: ['Date'], now: NOW });
    store = new Map();
    console.log = console.error = () => { };
});
(0, node_test_1.afterEach)(() => {
    node_test_1.mock.timers.reset();
    globalThis.fetch = realFetch;
    Object.assign(console, { log, error });
});
(0, node_test_1.describe)('outbound call nobody spoke on: webhook', () => {
    (0, node_test_1.it)('picked up and dropped without a word: closed as unreached, with a note', async () => {
        store.set('crm_cases/c1', waiting());
        strict_1.default.equal(await webhook(transcription({ case_id: 'c1' }, null)), 'outbound_call_unreached');
        strict_1.default.equal(caseDoc('c1').status, 'resolved');
        strict_1.default.equal(caseDoc('c1').resolutionCode, 'auto_resolved_no_answer');
        strict_1.default.equal(caseDoc('c1').description, 'Talimat metni');
        strict_1.default.deepEqual(notes('c1'), ['Ulaşılamadı: arama 7 saniye sürdü, karşı taraf konuşmadı.']);
    });
    (0, node_test_1.it)('never answered (0 seconds)', async () => {
        store.set('crm_cases/c1', waiting());
        await webhook(transcription({ case_id: 'c1' }, null, 0));
        strict_1.default.deepEqual(notes('c1'), ['Ulaşılamadı: telefon açılmadı.']);
    });
    (0, node_test_1.it)('delivered twice: one note', async () => {
        store.set('crm_cases/c1', waiting());
        await webhook(transcription({ case_id: 'c1' }, null));
        strict_1.default.equal(await webhook(transcription({ case_id: 'c1' }, null)), 'ignored_empty_call');
        strict_1.default.equal(notes('c1').length, 1);
    });
    (0, node_test_1.it)('satisfaction call, found by job id', async () => {
        store.set('crm_cases/satisfaction_j1', { status: 'new', caseType: 'customer_satisfaction_call', environment: 'live' });
        await webhook(transcription({ job_id: 'j1' }, null));
        strict_1.default.equal(caseDoc('satisfaction_j1').resolutionCode, 'auto_resolved_no_answer');
    });
    (0, node_test_1.it)('a real conversation closes exactly as before', async () => {
        store.set('crm_cases/c1', waiting());
        strict_1.default.equal(await webhook(transcription({ case_id: 'c1' }, 'Evet, belgeleri yükleyeceğim.')), 'outbound_call_recorded_and_resolved');
        strict_1.default.equal(caseDoc('c1').resolutionCode, 'auto_resolved_call_completed');
        strict_1.default.match(String(caseDoc('c1').description), /belgeleri yükleyeceğim/);
        strict_1.default.deepEqual(notes('c1'), []);
    });
    (0, node_test_1.it)('a silent inbound call still creates nothing', async () => {
        strict_1.default.equal(await webhook(transcription({}, null)), 'ignored_empty_call');
        strict_1.default.equal(store.size, 0);
    });
    (0, node_test_1.it)('a case someone on the team picked up stays theirs', async () => {
        store.set('crm_cases/c1', waiting({ status: 'in_progress' }));
        await webhook(transcription({ case_id: 'c1' }, null));
        strict_1.default.equal(caseDoc('c1').status, 'in_progress');
    });
    (0, node_test_1.it)('call that never connected: found by conversation id', async () => {
        store.set('crm_cases/c1', waiting());
        strict_1.default.equal(await webhook(failure('busy')), 'outbound_call_unreached');
        strict_1.default.equal(caseDoc('c1').resolutionCode, 'auto_resolved_no_answer');
        strict_1.default.deepEqual(notes('c1'), ['Ulaşılamadı: hat meşguldü.']);
        strict_1.default.equal(await webhook(failure('no-answer', 'someone_else')), 'ignored_failure');
    });
    (0, node_test_1.it)("a customer's own call-back request is not closed", async () => {
        store.set('crm_cases/c1', waiting({ status: 'new', tags: ['customer_support'] }));
        strict_1.default.equal(await webhook(failure('no-answer')), 'ignored_failure');
        strict_1.default.equal(caseDoc('c1').status, 'new');
    });
});
(0, node_test_1.describe)('outbound call with no result at all: sweep', () => {
    const old = new Date(NOW - 3 * HOUR);
    (0, node_test_1.it)('closes both kinds of outbound case after two hours', async () => {
        store.set('crm_cases/auto', waiting({ source: 'voice_ai_outbound', outboundCallAt: old }));
        store.set('crm_cases/custom', waiting({ outboundCallAt: old }));
        strict_1.default.equal(await (0, voice_outbound_no_answer_1.sweepUnansweredOutboundCases)(NOW), 2);
        strict_1.default.equal(caseDoc('auto').resolutionCode, 'auto_resolved_no_answer');
        strict_1.default.equal(caseDoc('custom').resolutionCode, 'auto_resolved_no_answer');
    });
    (0, node_test_1.it)('leaves a case that was never called (like CS-2026-000107)', async () => {
        const neverCalled = waiting({ createdAt: old });
        delete neverCalled.outboundCallTriggered;
        delete neverCalled.outboundCallAt;
        store.set('crm_cases/c1', neverCalled);
        strict_1.default.equal(await (0, voice_outbound_no_answer_1.sweepUnansweredOutboundCases)(NOW), 0);
        strict_1.default.equal(caseDoc('c1').status, 'waiting_for_internal_team');
    });
    (0, node_test_1.it)('leaves recent, completed, test, non-call and picked-up cases', async () => {
        store.set('crm_cases/recent', waiting({ outboundCallAt: new Date(NOW - HOUR) }));
        store.set('crm_cases/completed', waiting({ outboundCallAt: old, outboundCallCompletedAt: old }));
        store.set('crm_cases/test', waiting({ outboundCallAt: old, isTestData: true }));
        store.set('crm_cases/other', waiting({ outboundCallAt: old, source: 'voice_ai' }));
        store.set('crm_cases/taken', waiting({ outboundCallAt: old, status: 'in_progress' }));
        strict_1.default.equal(await (0, voice_outbound_no_answer_1.sweepUnansweredOutboundCases)(NOW), 0);
    });
});
(0, node_test_1.describe)('closing the case does not stop follow-up', () => {
    (0, node_test_1.it)('the usta is called again the next business day', async () => {
        let dialled = 0;
        globalThis.fetch = (async (_url, init) => {
            if (init?.method !== 'POST') {
                const body = { status: 'done', metadata: { phone_call: { call_result: 'no-answer' } }, transcript: [] };
                return { ok: true, status: 200, json: async () => body };
            }
            dialled += 1;
            return { ok: true, status: 200, json: async () => ({ conversation_id: `conv_${dialled}` }) };
        });
        store.set('users/u1', {
            userType: 'provider',
            isProvider: true,
            providerStatus: 'pending_review',
            phoneNumberE164: '+905551112233',
            createdAt: new Date(NOW - 24 * HOUR),
        });
        const call = () => (0, provider_outreach_1.requestProviderCall)({ providerId: 'u1', reason: 'belge_eksik', nowMs: Date.now(), manualCalls: [] });
        const caseId = 'provider_onboarding_call_u1';
        strict_1.default.equal((await call()).called, true);
        strict_1.default.equal(await webhook(transcription({ case_id: caseId }, null)), 'outbound_call_unreached');
        strict_1.default.equal(caseDoc(caseId).status, 'resolved');
        node_test_1.mock.timers.tick(24 * HOUR);
        strict_1.default.equal((await call()).called, true);
        strict_1.default.equal(dialled, 2);
    });
    (0, node_test_1.it)('the lead follow-ups keep their own records and never look at CRM cases', () => {
        for (const file of ['customer_lead_follow_up.ts', 'provider_lead_follow_up.ts']) {
            const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', 'src', 'marketplace', file), 'utf8');
            strict_1.default.doesNotMatch(src, /crm_cases/, file);
        }
    });
});
