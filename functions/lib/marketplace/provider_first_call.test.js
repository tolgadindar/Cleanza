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
 * The first call after an usta applies (owner, 2026-12-26): Elif calls first, as
 * soon as the calling window allows, stays away from a lead marked as called,
 * and rings once per person, whichever way they applied.
 */
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const seller_applications_1 = require("../admin/seller_applications");
const adminSdk = __importStar(require("../test_accounts/admin_sdk"));
const provider_lead_follow_up_1 = require("./provider_lead_follow_up");
const provider_outreach_1 = require("./provider_outreach");
const provider_outreach_policy_1 = require("./provider_outreach_policy");
/** Istanbul wall-clock time. 2026-12-10 is a Thursday, 2026-12-13 a Sunday. */
const at = (stamp) => Date.parse(`${stamp}:00+03:00`);
const MIN = 60000;
const APPLIED = at('2026-12-10T14:00');
const PHONE = '+905551112233';
const facts = (nowMs, createdAtMs, extra = {}) => ({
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
const settings = {
    enabled: true,
    enabledAtMs: at('2026-12-01T00:00'),
    backlogFromMs: null,
    dailyCallCap: 10,
    instantDailyCallCap: 20,
    taskAssigneeStaffId: '',
};
const leadAt = (createdAtMs, extra = {}) => ({
    status: 'new',
    phone: PHONE,
    createdAt: new Date(createdAtMs),
    ...extra,
});
(0, node_test_1.describe)('Elif calls first: no wait for the owner', () => {
    for (const [applied, now, kind] of [
        ['2026-12-10T14:00', '2026-12-10T14:00', 'call'],
        ['2026-12-10T09:00', '2026-12-10T09:00', 'call'],
        ['2026-12-10T02:00', '2026-12-10T09:00', 'call'],
        ['2026-12-10T22:00', '2026-12-10T22:01', 'wait'],
        ['2026-12-10T22:00', '2026-12-11T09:00', 'call'],
        ['2026-12-12T20:00', '2026-12-13T12:00', 'wait'], // Sunday
        ['2026-12-12T20:00', '2026-12-14T09:00', 'call'],
    ]) {
        (0, node_test_1.it)(`applied ${applied}, at ${now} -> ${kind}`, () => {
            strict_1.default.equal((0, provider_lead_follow_up_1.decideLead)(leadAt(at(applied)), settings, at(now)).kind, kind);
        });
    }
});
(0, node_test_1.describe)('account path: the calling rules', () => {
    const verdict = (stamp, created = APPLIED, extra = {}) => (0, provider_outreach_policy_1.decideOutreach)('belge_eksik', facts(at(stamp), created, extra));
    (0, node_test_1.it)('places the first call at once', () => {
        strict_1.default.deepEqual(verdict('2026-12-10T14:00'), { call: true, reason: 'allowed', firstCall: true });
    });
    (0, node_test_1.it)('no call at night or on Sunday, however fresh the application', () => {
        const night = at('2026-12-10T22:05');
        strict_1.default.deepEqual(verdict('2026-12-10T22:08', night), { call: false, reason: 'outside_hours' });
        strict_1.default.deepEqual(verdict('2026-12-11T05:00', night), { call: false, reason: 'outside_hours' });
        strict_1.default.equal(verdict('2026-12-11T10:00', night).call, true);
        const sunday = at('2026-12-13T12:00');
        strict_1.default.deepEqual(verdict('2026-12-13T15:00', sunday), { call: false, reason: 'outside_hours' });
        strict_1.default.equal(verdict('2026-12-14T10:00', sunday).call, true);
    });
    (0, node_test_1.it)('an applicant after hours keeps the retry on the day of the first call', () => {
        const created = at('2026-12-10T18:45'); // after the window
        const first = { at: at('2026-12-11T10:00'), reason: 'belge_eksik', conversationId: 'c', outcome: 'no_answer' };
        strict_1.default.equal(verdict('2026-12-11T13:00', created, { calls: [first] }).call, true);
    });
    (0, node_test_1.it)('marked as called: no application call, product calls unaffected', () => {
        strict_1.default.deepEqual(verdict('2026-12-10T16:00', APPLIED, { calledByStaff: true }), { call: false, reason: 'called_by_staff' });
        strict_1.default.equal((0, provider_outreach_policy_1.decideOutreach)('geri_arama', facts(at('2026-12-11T11:00'), APPLIED, { calledByStaff: true })).call, false);
        const approved = { calledByStaff: true, isApproved: true, hasProductTrade: true, productScriptApproved: true };
        strict_1.default.equal((0, provider_outreach_policy_1.decideOutreach)('urun_ekle', facts(at('2026-12-11T11:00'), APPLIED, approved)).call, true);
    });
    (0, node_test_1.it)('test accounts are still never called', () => {
        strict_1.default.deepEqual(verdict('2026-12-10T15:00', APPLIED, { isTestAccount: true }), { call: false, reason: 'test_account' });
    });
    (0, node_test_1.it)('a lead call counts for the account opened around it, not an old one', () => {
        const leads = [{ followUp: { calls: [{ at: new Date(APPLIED), conversationId: 'c1', result: 'reached' }] } }];
        strict_1.default.equal((0, provider_outreach_1.leadCallsAsOutreach)(leads, APPLIED + 2 * MIN).length, 1);
        strict_1.default.equal((0, provider_outreach_1.leadCallsAsOutreach)(leads, APPLIED + 5 * 24 * 3600000).length, 0);
    });
});
(0, node_test_1.describe)('lead path: no account yet', () => {
    const decide = (stamp, created = APPLIED, extra = {}) => (0, provider_lead_follow_up_1.decideLead)(leadAt(created, extra), settings, at(stamp));
    (0, node_test_1.it)('call #1 at once inside the window', () => {
        strict_1.default.deepEqual(decide('2026-12-10T14:00'), { kind: 'call', attempt: 1 });
    });
    (0, node_test_1.it)('an overnight application is rung from 09:00', () => {
        const night = at('2026-12-10T22:05');
        strict_1.default.deepEqual(decide('2026-12-10T22:08', night), { kind: 'wait' });
        strict_1.default.deepEqual(decide('2026-12-11T08:59', night), { kind: 'wait' });
        strict_1.default.deepEqual(decide('2026-12-11T09:00', night), { kind: 'call', attempt: 1 });
    });
    (0, node_test_1.it)('marked as called: the sequence ends', () => {
        strict_1.default.deepEqual(decide('2026-12-10T15:00', APPLIED, { status: 'contacted' }), {
            kind: 'end', state: 'skipped', reason: 'not_new',
        });
        strict_1.default.deepEqual(decide('2026-12-10T15:00', APPLIED, { calledAt: new Date(APPLIED) }), {
            kind: 'end', state: 'skipped', reason: 'called_by_staff',
        });
    });
});
(0, node_test_1.describe)('CRM "called" mark', () => {
    (0, node_test_1.it)('is calledAt, or the older contacted status; registered alone is not', () => {
        strict_1.default.equal((0, provider_outreach_1.isMarkedCalled)({ status: 'registered' }), false);
        strict_1.default.equal((0, provider_outreach_1.isMarkedCalled)({ status: 'registered', calledAt: new Date() }), true);
        strict_1.default.equal((0, provider_outreach_1.isMarkedCalled)({ status: 'contacted' }), true);
    });
    (0, node_test_1.it)('the seller screen marks the lead too, once', () => {
        const now = new Date(APPLIED);
        strict_1.default.deepEqual((0, seller_applications_1.sellerLeadPatch)('contacted', {}, now), { calledAt: now });
        strict_1.default.deepEqual((0, seller_applications_1.sellerLeadPatch)('contacted', { calledAt: now }, now), {});
        strict_1.default.deepEqual((0, seller_applications_1.sellerLeadPatch)('product_promised', {}, now), {});
    });
});
// ------------------------------------------ both ways in, on a fake database
let store;
let dialled;
let spoken;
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
let autoId = 0;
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
const account = (extra = {}) => ({
    userType: 'provider',
    isProvider: true,
    providerStatus: 'pending_review',
    phoneNumberE164: PHONE,
    createdAt: new Date(APPLIED),
    ...extra,
});
const callAccount = () => (0, provider_outreach_1.requestProviderCall)({ providerId: 'u1', reason: 'belge_eksik', nowMs: Date.now(), manualCalls: [] });
(0, node_test_1.describe)('first call: at once, one person, one call', () => {
    const realFetch = globalThis.fetch;
    const { log, error } = console;
    /** Sets the clock (tests start at the moment of the application, 14:00). */
    const clock = (nowMs) => {
        node_test_1.mock.timers.reset();
        node_test_1.mock.timers.enable({ apis: ['Date'], now: nowMs });
    };
    const hourLater = () => clock(APPLIED + 60 * MIN);
    (0, node_test_1.beforeEach)(() => {
        process.env.ELEVENLABS_API_KEY = 'unit-test-key';
        node_test_1.mock.timers.enable({ apis: ['Date'], now: APPLIED });
        store = new Map([
            ['system_settings/providerLeadFollowUp', { enabled: true, enabledAt: new Date(at('2026-12-01T00:00')) }],
        ]);
        dialled = [];
        spoken = [];
        globalThis.fetch = (async (_url, init) => {
            if (init?.method !== 'POST')
                return { ok: true, status: 200, json: async () => ({ status: 'in-progress' }) };
            dialled.push(JSON.parse(String(init.body)).to_number);
            spoken.push(String(init.body));
            return { ok: true, status: 200, json: async () => ({ conversation_id: `conv${dialled.length}` }) };
        });
        console.log = console.error = () => { };
    });
    (0, node_test_1.afterEach)(() => {
        node_test_1.mock.timers.reset();
        globalThis.fetch = realFetch;
        Object.assign(console, { log, error });
    });
    const addLead = (extra = {}) => store.set('provider_quick_leads/l1', leadAt(APPLIED, extra));
    (0, node_test_1.it)('the account is dialled at once; the lead path does not dial again', async () => {
        addLead();
        store.set('users/u1', account());
        strict_1.default.deepEqual(await callAccount(), { called: true, reason: 'belge_eksik' });
        node_test_1.mock.timers.tick(MIN);
        strict_1.default.equal(await (0, provider_lead_follow_up_1.callNewLead)('l1', Date.now()), 'taken');
        strict_1.default.deepEqual(dialled, [PHONE]);
    });
    (0, node_test_1.it)('the hourly cron dials a lead without an account; the account path then does not', async () => {
        addLead();
        hourLater();
        strict_1.default.equal((await (0, provider_lead_follow_up_1.runProviderLeadFollowUp)(Date.now()))?.called, 1);
        strict_1.default.equal(store.get('provider_lead_follow_up_limits/2026-12-10')?.instantCalls, 1);
        node_test_1.mock.timers.tick(2 * MIN);
        store.set('users/u1', account());
        strict_1.default.equal((await callAccount()).called, false);
        strict_1.default.deepEqual(dialled, [PHONE]);
    });
    (0, node_test_1.it)('a registered application marked as called is left alone', async () => {
        addLead({ status: 'registered', registeredUid: 'u1', calledAt: new Date(APPLIED) });
        store.set('users/u1', account());
        hourLater();
        strict_1.default.deepEqual(await callAccount(), { called: false, reason: 'called_by_staff' });
        strict_1.default.equal(dialled.length, 0);
    });
    (0, node_test_1.it)('a registered application nobody marked is dialled', async () => {
        addLead({ status: 'registered', registeredUid: 'u1' });
        store.set('users/u1', account());
        hourLater();
        strict_1.default.equal((await callAccount()).called, true);
    });
    (0, node_test_1.it)('the cron never dials a lead marked as called', async () => {
        addLead({ calledAt: new Date(APPLIED) });
        hourLater();
        strict_1.default.equal((await (0, provider_lead_follow_up_1.runProviderLeadFollowUp)(Date.now()))?.called, 0);
        strict_1.default.equal(dialled.length, 0);
    });
    (0, node_test_1.it)('never a test account, a test lead, or while switched off', async () => {
        hourLater();
        store.set('users/u1', account({ isTestAccount: true }));
        strict_1.default.equal((await callAccount()).reason, 'test_account');
        addLead({ isTestData: true });
        strict_1.default.equal(await (0, provider_lead_follow_up_1.callNewLead)('l1', Date.now()), 'test_lead');
        store.set('system_settings/providerLeadFollowUp', { enabled: false });
        addLead();
        strict_1.default.equal(await (0, provider_lead_follow_up_1.callNewLead)('l1', Date.now()), 'disabled');
        strict_1.default.equal(dialled.length, 0);
    });
    (0, node_test_1.it)('the public form cannot ring more than its own daily ceiling', async () => {
        store.set('provider_lead_follow_up_limits/2026-12-10', { instantCalls: 20 });
        addLead();
        hourLater();
        strict_1.default.equal(await (0, provider_lead_follow_up_1.callNewLead)('l1', Date.now()), 'daily_cap');
        strict_1.default.equal(dialled.length, 0);
        strict_1.default.equal([...store.keys()].some((k) => k.startsWith('provider_first_call_claims/')), false);
    });
    (0, node_test_1.it)('a full follow-up quota does not hold back a first call', async () => {
        store.set('provider_lead_follow_up_limits/2026-12-10', { calls: 10 });
        addLead();
        hourLater();
        strict_1.default.equal(await (0, provider_lead_follow_up_1.callNewLead)('l1', Date.now()), 'called');
    });
    (0, node_test_1.it)('says the sign-up SMS was sent only when it was', async () => {
        addLead({ signupSms: { status: 'sent', sentAt: new Date(APPLIED) } });
        hourLater();
        await (0, provider_lead_follow_up_1.callNewLead)('l1', Date.now());
        strict_1.default.match(spoken[0], /gönderdiğimizi/);
        store.delete(`provider_first_call_claims/${[...store.keys()].find((k) => k.startsWith('provider_first_call_claims/')).split('/')[1]}`);
        addLead();
        await (0, provider_lead_follow_up_1.callNewLead)('l1', Date.now());
        strict_1.default.match(spoken[1], /göndereceğimizi/);
    });
    (0, node_test_1.it)('an unused application-form account hears about the link, not the document list', async () => {
        store.set('users/u1', account({ signupSource: 'provider_lead_form', phoneVerified: false, formLeadId: 'l1' }));
        addLead({ status: 'registered', signupSms: { sentAt: new Date() } });
        hourLater();
        strict_1.default.equal((await callAccount()).called, true);
        strict_1.default.match(spoken[0], /gönderdiğimizi/);
        strict_1.default.doesNotMatch(spoken[0], /Usta başvurusu takip araması/);
    });
    (0, node_test_1.it)('once signed up, the same account hears the document script', async () => {
        store.set('users/u1', account({ signupSource: 'provider_lead_form', phoneVerified: true }));
        hourLater();
        strict_1.default.equal((await callAccount()).called, true);
        strict_1.default.match(spoken[0], /Usta başvurusu takip araması/);
    });
    (0, node_test_1.it)('an usta Elif handed over to the owner is not rung again', async () => {
        store.set('users/u1', account());
        strict_1.default.equal((await callAccount()).called, true);
        globalThis.fetch = (async (_url, init) => {
            if (init?.method === 'POST')
                dialled.push('again');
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
        });
        // Four business days later: past the 3-day pause that follows a real conversation.
        clock(at('2026-12-15T11:00'));
        strict_1.default.deepEqual(await callAccount(), { called: false, reason: 'handed_to_owner' });
        strict_1.default.equal(store.get('users/u1')?.outreachHandedToOwner, true);
        strict_1.default.deepEqual(await callAccount(), { called: false, reason: 'handed_to_owner' });
        strict_1.default.deepEqual(dialled, [PHONE]);
    });
});
