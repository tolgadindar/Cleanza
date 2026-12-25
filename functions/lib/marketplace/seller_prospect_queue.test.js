"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_crypto_1 = require("node:crypto");
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
let store = new Map();
let sent = [];
let knownAccounts = new Set();
let smsStatus = 'sent';
function merge(into, from) {
    const out = { ...into };
    for (const [k, v] of Object.entries(from)) {
        const plain = v && typeof v === 'object' && !(v instanceof Date) && !Array.isArray(v);
        out[k] = plain ? merge(out[k] ?? {}, v) : v;
    }
    return out;
}
function ref(col, id) {
    const path = `${col}/${id}`;
    return {
        id,
        get: async () => ({ id, exists: store.has(path), data: () => store.get(path) }),
        set: async (d, o) => void store.set(path, o?.merge ? merge(store.get(path) ?? {}, d) : d),
    };
}
function query(col) {
    return {
        limit: () => query(col),
        get: async () => {
            const docs = [...store]
                .filter(([p]) => p.startsWith(`${col}/`))
                .map(([p]) => ({ id: p.split('/')[1], ref: ref(col, p.split('/')[1]), data: () => store.get(p) }));
            return { empty: docs.length === 0, docs };
        },
    };
}
let txQueue = Promise.resolve();
const db = {
    collection: (col) => ({ ...query(col), doc: (id) => ref(col, id) }),
    runTransaction: (fn) => {
        const run = txQueue.then(() => fn({ get: (r) => r.get(), set: (r, d, o) => r.set(d, o) }));
        txQueue = run.catch(() => undefined);
        return run;
    },
};
/* eslint-disable @typescript-eslint/no-var-requires */
const adminSdk = require('../test_accounts/admin_sdk');
adminSdk.adminFirestore = () => db;
adminSdk.adminFieldValue = () => ({ serverTimestamp: () => new Date() });
require('../identity/provider_form_account').findAccount = async (phone) => knownAccounts.has(phone) ? 'uid1' : null;
require('../notifications/sms_provider').sendSmsNotification = async (p) => {
    if (smsStatus === 'sent')
        sent.push(p);
    return { status: smsStatus };
};
const q = require('./seller_prospect_queue');
const perms = require('../admin/staff_permissions');
/* eslint-enable @typescript-eslint/no-var-requires */
const MIN = 60000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
/** Friday 11 December 2026, 11:00 in Istanbul. */
const FRI_11 = Date.parse('2026-12-11T08:00:00Z');
const SMS = 'Cleanza: Urunlerinizi montajiyla birlikte satin. Basvuru ucretsiz: https://cleanza-app-35ca2.web.app/s Mesaj istemiyorsaniz arayin: 0850 303 12 35';
const idOf = (phone) => (0, node_crypto_1.createHash)('sha256').update(phone).digest('hex');
function put(phone, data) {
    const id = idOf(phone);
    store.set(`seller_prospects/${id}`, {
        name: `Firma ${phone.slice(-2)}`,
        category: 'mobilya',
        district: 'Bornova',
        phone,
        mobile: phone.startsWith('+905'),
        calls: [],
        ...data,
    });
    return id;
}
const get = (id) => store.get(`seller_prospects/${id}`) ?? {};
const aiCall = (at, outcome) => ({ at: new Date(at), conversationId: 'c', caseId: 'k', outcome });
(0, node_test_1.describe)('seller prospect queue (pure rules)', () => {
    (0, node_test_1.it)('orders the work: hot, then due recalls, then warm, then cold; closed firms never show', () => {
        const now = FRI_11;
        strict_1.default.equal(q.queueBucketOf({ state: 'callback', calls: [aiCall(now - 3 * HOUR, 'callback')] }, now), 'hot');
        strict_1.default.equal(q.queueBucketOf({ state: 'consent_no_mobile' }, now), 'hot');
        strict_1.default.equal(q.queueBucketOf({ state: 'recall', recallAt: new Date(now + 10 * MIN) }, now), 'recall');
        strict_1.default.equal(q.queueBucketOf({ state: 'recall', recallAt: new Date(now + 2 * HOUR) }, now), null);
        strict_1.default.equal(q.queueBucketOf({ state: 'retry', calls: [aiCall(now - DAY, 'not_reached')] }, now), 'warm');
        strict_1.default.equal(q.queueBucketOf({ state: 'new' }, now), 'cold');
        for (const state of [
            'opted_out',
            'declined',
            'not_suitable',
            'wrong_number',
            'known',
            'applied',
            'closed_unreachable',
            'calling',
        ]) {
            strict_1.default.equal(q.queueBucketOf({ state }, now), null, state);
        }
        strict_1.default.equal(q.queueBucketOf({ state: 'new', isTestData: true }, now), null);
    });
    (0, node_test_1.it)('two touches a day at most, two hours apart at least; four unanswered tries close it', () => {
        const now = FRI_11;
        // Elif rang an hour ago: too soon.
        strict_1.default.equal(q.queueBucketOf({ state: 'callback', calls: [aiCall(now - HOUR, 'callback')] }, now), null);
        // Elif at 08:00 and a person at 08:30 today: the day's two touches are used.
        strict_1.default.equal(q.queueBucketOf({
            state: 'human_no_answer',
            calls: [aiCall(now - 3 * HOUR, 'not_reached')],
            humanCalls: [{ at: new Date(now - 2.5 * HOUR), outcome: 'no_answer' }],
        }, now), null);
        const tries = {
            state: 'human_no_answer',
            calls: [aiCall(now - 3 * DAY, 'not_reached'), aiCall(now - 2 * DAY, 'not_reached')],
            humanCalls: [
                { at: new Date(now - DAY), outcome: 'no_answer' },
                { at: new Date(now - DAY + 3 * HOUR), outcome: 'no_answer' },
            ],
        };
        strict_1.default.equal(q.unansweredTries(tries), 4);
        strict_1.default.equal(q.queueBucketOf(tries, now), null);
        strict_1.default.equal(q.queueBucketOf({ ...tries, humanCalls: tries.humanCalls.slice(0, 1) }, now), 'warm');
    });
    (0, node_test_1.it)('checks the outcome: reasons from the list, a recall time in the next 60 days', () => {
        strict_1.default.throws(() => q.parseOutcomeInput({ outcome: 'sil' }, FRI_11), /Geçersiz sonuç/);
        strict_1.default.throws(() => q.parseOutcomeInput({ outcome: 'declined', reason: 'baska' }, FRI_11), /Neden/);
        strict_1.default.throws(() => q.parseOutcomeInput({ outcome: 'not_suitable' }, FRI_11), /Neden/);
        strict_1.default.throws(() => q.parseOutcomeInput({ outcome: 'recall', recallAtMs: FRI_11 - DAY }, FRI_11), /zamanı/);
        strict_1.default.throws(() => q.parseOutcomeInput({ outcome: 'recall', recallAtMs: FRI_11 + 61 * DAY }, FRI_11), /zamanı/);
        strict_1.default.deepEqual(q.parseOutcomeInput({ outcome: 'recall', recallAtMs: FRI_11 + DAY, note: ' <b>yarın</b>\n' }, FRI_11), { outcome: 'recall', recallAtMs: FRI_11 + DAY, reason: '', note: 'b yarın /b', linkPhone: '' });
        strict_1.default.equal(q.parseOutcomeInput({ outcome: 'no_answer', recallAtMs: FRI_11 + DAY }, FRI_11).recallAtMs, 0);
    });
    (0, node_test_1.it)('the link phone: a Turkish mobile as the caller types it, only with the link outcome', () => {
        const link = (linkPhone) => q.parseOutcomeInput({ outcome: 'interested_link', linkPhone }, FRI_11).linkPhone;
        strict_1.default.equal(link('0532 123 45 67'), '+905321234567');
        strict_1.default.equal(link('+90 532 123 45 67'), '+905321234567');
        strict_1.default.equal(link('5321234567'), '+905321234567');
        strict_1.default.equal(link(''), '');
        strict_1.default.equal(link(undefined), '');
        strict_1.default.throws(() => link('0232 123 45 67'), /Cep numarası geçersiz/);
        strict_1.default.throws(() => link('0532 123'), /Cep numarası geçersiz/);
        strict_1.default.throws(() => link('+32 470 12 34 56'), /Cep numarası geçersiz/);
        // Typed with another outcome it is ignored, not stored.
        strict_1.default.equal(q.parseOutcomeInput({ outcome: 'no_answer', linkPhone: '0532 123 45 67' }, FRI_11).linkPhone, '');
        strict_1.default.equal(q.parseOutcomeInput({ outcome: 'no_answer', linkPhone: 'abc' }, FRI_11).linkPhone, '');
        strict_1.default.equal(q.smsTargetOf({ phone: '+902321234567', mobile: false }, { linkPhone: '' }), '');
        strict_1.default.equal(q.smsTargetOf({ phone: '+905320000001', mobile: true }, { linkPhone: '' }), '+905320000001');
        strict_1.default.equal(q.smsTargetOf({ phone: '+902321234567', mobile: false, linkPhone: '+905320000002' }, { linkPhone: '' }), '+905320000002');
        strict_1.default.equal(q.smsTargetOf({ phone: '+905320000001', mobile: true, linkPhone: '+905320000002' }, { linkPhone: '+905320000003' }), '+905320000003');
        strict_1.default.deepEqual(q.applicationPhones({ phone: '+902321234567', linkPhone: '+905320000002' }), [
            '+902321234567',
            '+905320000002',
        ]);
        strict_1.default.deepEqual(q.applicationPhones({ phone: '+905320000001', linkPhone: '+905320000001' }), ['+905320000001']);
        strict_1.default.deepEqual(q.applicationPhones({ phone: '+902321234567', linkPhone: '+905320000003', sms: { toPhone: '+905320000002' } }), ['+902321234567', '+905320000003', '+905320000002']);
    });
    (0, node_test_1.it)('next state: a hot firm stays hot through unanswered calls until the tries run out', () => {
        const input = (outcome, extra = {}) => q.parseOutcomeInput({ outcome, ...extra }, FRI_11);
        strict_1.default.deepEqual(q.nextStateAfter({ state: 'callback' }, input('no_answer'), FRI_11), {
            state: 'callback',
            recallAtMs: 0,
        });
        const threeTries = {
            state: 'callback',
            calls: [aiCall(1, 'not_reached'), aiCall(2, 'not_reached'), aiCall(3, 'not_reached')],
        };
        strict_1.default.equal(q.nextStateAfter(threeTries, input('no_answer'), FRI_11).state, 'closed_unreachable');
        strict_1.default.equal(q.nextStateAfter({ state: 'new' }, input('no_answer'), FRI_11).state, 'human_no_answer');
        strict_1.default.deepEqual(q.nextStateAfter({ state: 'callback' }, input('interested_link'), FRI_11), {
            state: 'link_sent',
            recallAtMs: FRI_11 + 2 * DAY,
        });
        strict_1.default.equal(q.nextStateAfter({}, input('do_not_call'), FRI_11).state, 'opted_out');
        strict_1.default.equal(q.nextStateAfter({}, input('declined', { reason: 'komisyon' }), FRI_11).state, 'declined');
        strict_1.default.equal(q.nextStateAfter({}, input('not_suitable', { reason: 'servis' }), FRI_11).state, 'not_suitable');
    });
});
(0, node_test_1.describe)('seller prospect queue (callables)', () => {
    (0, node_test_1.beforeEach)(() => {
        store = new Map();
        sent = [];
        knownAccounts = new Set();
        smsStatus = 'sent';
    });
    (0, node_test_1.it)('lists the work in order with the funnel, and marks a firm that opened an account as applied', async () => {
        const hot = put('+905320001001', {
            state: 'callback',
            calls: [aiCall(FRI_11 - 3 * HOUR, 'callback')],
            callback: { contactName: 'Ahmet Bey', when: 'öğleden sonra' },
            usedGoods: true,
        });
        put('+905320001002', { state: 'recall', recallAt: new Date(FRI_11 - MIN) });
        put('+905320001003', { state: 'retry', calls: [aiCall(FRI_11 - DAY, 'not_reached')] });
        put('+902321234504', { state: 'new' });
        put('+905320001005', { state: 'opted_out' });
        put('+905320001006', { state: 'link_sent', recallAt: new Date(FRI_11 + DAY) });
        put('+905320001007', {
            state: 'link_sent',
            recallAt: new Date(FRI_11 + DAY),
            humanCalls: [{ at: new Date(FRI_11 - DAY), outcome: 'interested_link' }],
        });
        put('+905320001008', { state: 'new', isTestData: true });
        knownAccounts.add('+905320001007');
        const queue = await q.buildSellerQueue(FRI_11);
        strict_1.default.deepEqual(queue.rows.map((r) => r.bucket), ['hot', 'recall', 'warm', 'cold']);
        const first = queue.rows[0];
        strict_1.default.deepEqual([first.id, first.contactName, first.callbackWhen, first.categoryLabel, first.usedGoods, first.mobile], [hot, 'Ahmet Bey', 'öğleden sonra', 'Mobilya', true, true]);
        strict_1.default.equal(queue.rows[3].mobile, false);
        strict_1.default.deepEqual(queue.totals, { hot: 1, recall: 1, warm: 1, cold: 1 });
        strict_1.default.equal(queue.upcomingRecalls, 1);
        strict_1.default.equal(get(idOf('+905320001007')).state, 'applied');
        // hot and linkSent are cumulative: the firm that applied still counts in both.
        strict_1.default.deepEqual(queue.funnel, { found: 8, aiCalled: 2, hot: 2, linkSent: 2, applied: 1, closed: 1 });
    });
    (0, node_test_1.it)('"link" sends the approved SMS once, to a mobile, within SMS hours', async () => {
        const id = put('+905320001001', { state: 'callback' });
        const r1 = await q.recordOutcome('staff1', id, { outcome: 'interested_link', note: 'ilgili' }, FRI_11);
        strict_1.default.deepEqual(r1, { ok: true, state: 'link_sent', sms: 'sent' });
        strict_1.default.deepEqual(sent, [{ toPhone: '+905320001001', message: SMS }]);
        const p = get(id);
        strict_1.default.equal(p.sms.status, 'sent');
        strict_1.default.equal(p.recallAt.getTime(), FRI_11 + 2 * DAY);
        strict_1.default.deepEqual(p.humanCalls.map((c) => [c.staffId, c.outcome, c.note]), [['staff1', 'interested_link', 'ilgili']]);
        const r2 = await q.recordOutcome('staff1', id, { outcome: 'interested_link' }, FRI_11 + 2 * DAY);
        strict_1.default.equal(r2.sms, 'already_sent');
        strict_1.default.equal(sent.length, 1);
    });
    (0, node_test_1.it)('a landline firm gets the link on the mobile it gave on the call, and applying with that mobile counts', async () => {
        const id = put('+902321234567', { state: 'consent_no_mobile' });
        await strict_1.default.rejects(q.recordOutcome('s', id, { outcome: 'interested_link', linkPhone: '0232 999 88 77' }, FRI_11), /Cep numarası geçersiz/);
        strict_1.default.equal(get(id).state, 'consent_no_mobile');
        const r = await q.recordOutcome('s', id, { outcome: 'interested_link', linkPhone: '0532 000 20 01' }, FRI_11);
        strict_1.default.deepEqual(r, { ok: true, state: 'link_sent', sms: 'sent' });
        strict_1.default.deepEqual(sent, [{ toPhone: '+905320002001', message: SMS }]);
        strict_1.default.equal(get(id).linkPhone, '+905320002001');
        strict_1.default.equal(get(id).sms.toPhone, '+905320002001');
        strict_1.default.equal(get(id).phone, '+902321234567');
        // Once per firm, also when a second mobile is given later.
        const again = await q.recordOutcome('s', id, { outcome: 'interested_link', linkPhone: '0532 000 20 02' }, FRI_11 + 2 * DAY);
        strict_1.default.equal(again.sms, 'already_sent');
        strict_1.default.equal(sent.length, 1);
        // The follow-up row shows the mobile; the firm applies with it, not with the landline.
        const due = await q.buildSellerQueue(FRI_11 + 4 * DAY);
        strict_1.default.equal(due.rows.find((row) => row.id === id)?.linkPhone, '+905320002002');
        // The SMS went to the first mobile; an account under it is this firm's application.
        knownAccounts.add('+905320002001');
        const after = await q.buildSellerQueue(FRI_11 + 4 * DAY);
        strict_1.default.equal(get(id).state, 'applied');
        strict_1.default.equal(after.funnel.applied, 1);
        // A mobile given outside SMS hours is kept; the next "link" sends to it.
        const late = put('+902321234568', { state: 'callback' });
        const night = Date.parse('2026-12-11T20:30:00Z'); // 23:30 in Istanbul
        const first = await q.recordOutcome('s', late, { outcome: 'interested_link', linkPhone: '05320002003' }, night);
        strict_1.default.equal(first.sms, 'outside_hours');
        const second = await q.recordOutcome('s', late, { outcome: 'interested_link' }, FRI_11 + DAY);
        strict_1.default.equal(second.sms, 'sent');
        strict_1.default.equal(sent[1].toPhone, '+905320002003');
    });
    (0, node_test_1.it)('no SMS to a landline, outside SMS hours, or to a firm that already had one', async () => {
        const landline = put('+902321234567', { state: 'consent_no_mobile' });
        strict_1.default.equal((await q.recordOutcome('s', landline, { outcome: 'interested_link' }, FRI_11)).sms, 'landline');
        const late = put('+905320001002', { state: 'callback' });
        const night = Date.parse('2026-12-11T20:30:00Z'); // 23:30 in Istanbul
        strict_1.default.equal((await q.recordOutcome('s', late, { outcome: 'interested_link' }, night)).sms, 'outside_hours');
        const old = put('+905320001003', { state: 'sms_sent', sms: { claimedAt: new Date(FRI_11 - DAY), status: 'sent' } });
        strict_1.default.equal((await q.recordOutcome('s', old, { outcome: 'interested_link' }, FRI_11)).sms, 'already_sent');
        strict_1.default.equal(sent.length, 0);
        // A failed SMS is recorded and not retried on its own.
        smsStatus = 'failed';
        const failed = put('+905320001004', { state: 'callback' });
        strict_1.default.equal((await q.recordOutcome('s', failed, { outcome: 'interested_link' }, FRI_11)).sms, 'failed');
        strict_1.default.equal(get(failed).sms.status, 'failed');
    });
    (0, node_test_1.it)('records the other outcomes; refuses a firm being called now or one that said do not call', async () => {
        const a = put('+905320001001', { state: 'callback' });
        await q.recordOutcome('s', a, { outcome: 'recall', recallAtMs: FRI_11 + DAY }, FRI_11);
        strict_1.default.deepEqual([get(a).state, get(a).recallAt.getTime()], ['recall', FRI_11 + DAY]);
        await q.recordOutcome('s', a, { outcome: 'declined', reason: 'komisyon' }, FRI_11 + DAY);
        strict_1.default.deepEqual([get(a).state, get(a).closedReason, get(a).recallAt], ['declined', 'komisyon', null]);
        const b = put('+905320001002', { state: 'new' });
        await q.recordOutcome('s', b, { outcome: 'do_not_call' }, FRI_11);
        strict_1.default.deepEqual([get(b).state, get(b).optOut.by], ['opted_out', 's']);
        await strict_1.default.rejects(q.recordOutcome('s', b, { outcome: 'recall', recallAtMs: FRI_11 + DAY }, FRI_11), /aranmak istemiyor/);
        const c = put('+905320001003', { state: 'calling' });
        await strict_1.default.rejects(q.recordOutcome('s', c, { outcome: 'no_answer' }, FRI_11), /Elif şu anda/);
        await strict_1.default.rejects(q.recordOutcome('s', 'yok', { outcome: 'no_answer' }, FRI_11), /Geçersiz firma/);
        await strict_1.default.rejects(q.recordOutcome('s', idOf('+905329999999'), { outcome: 'no_answer' }, FRI_11), /bulunamadı/);
        strict_1.default.equal(sent.length, 0);
    });
    (0, node_test_1.it)('both callables need seller_prospects.work and App Check; the new role holds only that and CRM access', () => {
        const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', 'src', 'marketplace', 'seller_prospect_queue.ts'), 'utf8');
        strict_1.default.equal((src.match(/assertStaffPermission\(ctx, 'seller_prospects\.work'\)/g) ?? []).length, 2);
        strict_1.default.equal((src.match(/enforceAppCheck: true/g) ?? []).length, 2);
        strict_1.default.ok(perms.PERMISSION_SCOPES.includes('seller_prospects.work'));
        strict_1.default.deepEqual(Object.entries(perms.defaultPermissionsForRoleTemplate('seller_outreach_agent'))
            .filter(([, on]) => on)
            .map(([scope]) => scope), ['crm.access', 'seller_prospects.work']);
        // Nobody else gets it by default except the super admin.
        for (const role of perms.ROLE_TEMPLATES) {
            const has = perms.defaultPermissionsForRoleTemplate(role)['seller_prospects.work'];
            strict_1.default.equal(has, role === 'super_admin' || role === 'seller_outreach_agent', role);
        }
    });
});
