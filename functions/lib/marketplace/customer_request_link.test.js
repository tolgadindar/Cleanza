"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
let store = new Map();
let autoId = 0;
const sms = [];
const alerts = [];
let smsStatus = 'sent';
let ustaAvailable = true;
function setDeep(target, path, value) {
    const keys = path.split('.');
    let node = target;
    for (const key of keys.slice(0, -1))
        node = node[key] = { ...(node[key] ?? {}) };
    node[keys[keys.length - 1]] = value;
}
const getDeep = (data, path) => path.split('.').reduce((node, key) => node?.[key], data);
function ref(col, id) {
    const path = `${col}/${id}`;
    return {
        id,
        get: async () => ({ id, exists: store.has(path), data: () => store.get(path), ref: ref(col, id) }),
        set: async (d, o) => void store.set(path, o?.merge ? { ...(store.get(path) ?? {}), ...d } : { ...d }),
        update: async (d) => {
            if (!store.has(path))
                throw new Error('not-found');
            const next = { ...store.get(path) };
            for (const [k, v] of Object.entries(d))
                setDeep(next, k, v);
            store.set(path, next);
        },
        delete: async () => void store.delete(path),
    };
}
const num = (v) => (v instanceof Date ? v.getTime() : v);
const matches = (data, [field, op, value]) => {
    const have = getDeep(data, field);
    if (op === 'in')
        return value.includes(have);
    if (op === '==')
        return have === value;
    if (have === undefined)
        return false;
    return op === '>=' ? num(have) >= num(value) : num(have) < num(value);
};
function query(col, filters) {
    return {
        where: (f, op, v) => query(col, [...filters, [f, op, v]]),
        limit: () => query(col, filters),
        get: async () => {
            const docs = [...store]
                .filter(([p, d]) => p.startsWith(`${col}/`) && filters.every((f) => matches(d, f)))
                .map(([p, d]) => ({ id: p.split('/')[1], data: () => d, ref: ref(col, p.split('/')[1]) }));
            return { empty: docs.length === 0, docs, size: docs.length };
        },
    };
}
const db = {
    collection: (col) => ({ ...query(col, []), doc: (id) => ref(col, id ?? `auto${++autoId}`) }),
    runTransaction: async (fn) => fn({
        get: (r) => r.get(),
        set: (r, d, o) => r.set(d, o),
        update: (r, d) => r.update(d),
    }),
};
/* eslint-disable @typescript-eslint/no-var-requires */
require('../test_accounts/admin_sdk').adminFirestore = () => db;
require('../notifications/sms_provider').sendSmsNotification = async (m) => {
    sms.push(m);
    return { status: smsStatus };
};
require('./customer_quick_lead').sendLeadStillWaitingAlert = async (_id, _c, kind) => void alerts.push(kind);
require('./resolve_service_availability').resolveServiceAvailability = async () => ({ available: ustaAvailable });
const core = require('./customer_request_link_core');
const { customerRequestLinkHandler, runCustomerRequestLinks, sendRequestLinkAfterCall } = require('./customer_request_link');
const { customerCallScript, CUSTOMER_LINK_CALL_TEXTS } = require('../support/customer_call_script');
const { izmirDistricts } = require('./product_order_core');
const { requiresDiscoveryForJob } = require('./discovery_rules');
/* eslint-enable @typescript-eslint/no-var-requires */
const PHONE = '+905551110001';
const OTHER_PHONE = '+905551110002';
/** Saturday 26 Dec 2026, 14:00 Istanbul. */
const NOW = Date.UTC(2026, 11, 26, 11);
const HOUR = 3600000;
const ANSWERS = { ilce: 'bornova', mahalle: 'Kazımdirik', sorun: 'Mutfak musluğu damlatıyor', zaman: 'yarın öğlen' };
const lead = () => store.get('customer_quick_leads/L1');
const finishedCall = (over = {}) => ({
    leadId: 'L1',
    conversationId: 'c1',
    agentLines: ['Mutfakta mı?', CUSTOMER_LINK_CALL_TEXTS.close],
    userLines: ['Evet, mutfakta'],
    answers: ANSWERS,
    ...over,
});
let ip = 0;
const call = (data, uid) => customerRequestLinkHandler({ data, auth: uid ? { uid, token: {} } : undefined, rawRequest: { ip: `10.0.${++ip}.1` } });
const tokenOf = (message) => message.match(/\/t#([A-Za-z0-9_-]{16})$/)?.[1] ?? '';
(0, node_test_1.beforeEach)(() => {
    store = new Map([
        ['system_settings/customerRequestLink', { enabled: true }],
        ['customer_quick_leads/L1', { phone: PHONE, category: 'Su Tesisatı', status: 'new', followUp: { state: 'active' } }],
        ['users/u1', { userType: 'customer', phoneVerified: true, phoneNumberE164: PHONE }],
        ['jobs/J1', { customerId: 'u1', createdAt: new Date(NOW + HOUR) }],
    ]);
    sms.length = 0;
    alerts.length = 0;
    smsStatus = 'sent';
    ustaAvailable = true;
});
(0, node_test_1.describe)('SMS after the call', () => {
    (0, node_test_1.it)('sends one link to the number of the request and stores only its hash', async () => {
        strict_1.default.equal(await sendRequestLinkAfterCall(finishedCall(), NOW), 'sent');
        strict_1.default.equal(await sendRequestLinkAfterCall(finishedCall(), NOW), 'already_handled');
        strict_1.default.equal(sms.length, 1);
        strict_1.default.equal(sms[0].toPhone, PHONE);
        const token = tokenOf(sms[0].message);
        strict_1.default.ok(token);
        strict_1.default.equal(JSON.stringify([...store]).includes(token), false);
        strict_1.default.equal(lead().requestLink.state, 'sent');
    });
    (0, node_test_1.it)('stays silent when switched off, when nothing was promised, after a refusal and when nobody spoke', async () => {
        strict_1.default.equal(await sendRequestLinkAfterCall(finishedCall({ agentLines: ['İyi günler.'] }), NOW), 'not_promised');
        const refused = [CUSTOMER_LINK_CALL_TEXTS.whereIsRequest, 'Tamam, sizi bir daha aramayız. İyi günler.'];
        strict_1.default.equal(await sendRequestLinkAfterCall(finishedCall({ agentLines: refused }), NOW), 'not_promised');
        strict_1.default.equal(await sendRequestLinkAfterCall(finishedCall({ userLines: ['...'] }), NOW), 'not_promised');
        lead().followUp.optOut = true;
        strict_1.default.equal(await sendRequestLinkAfterCall(finishedCall(), NOW), 'already_handled');
        store.set('system_settings/customerRequestLink', {});
        strict_1.default.equal(await sendRequestLinkAfterCall(finishedCall(), NOW), 'off');
        strict_1.default.equal(sms.length, 0);
    });
    (0, node_test_1.it)('says so when nobody can take the job, and tells the team', async () => {
        ustaAvailable = false;
        strict_1.default.equal(await sendRequestLinkAfterCall(finishedCall(), NOW), 'no_usta');
        strict_1.default.equal(sms[0].message, core.REQUEST_LINK_SMS.noUsta());
        strict_1.default.deepEqual(alerts, ['no_usta']);
    });
    (0, node_test_1.it)('a failed SMS or a used-up daily limit reaches the team', async () => {
        smsStatus = 'failed';
        strict_1.default.equal(await sendRequestLinkAfterCall(finishedCall(), NOW), 'failed');
        strict_1.default.deepEqual(alerts, ['link_failed']);
        delete lead().requestLink;
        store.set('system_settings/customerRequestLink', { enabled: true, dailySmsCap: 0 });
        strict_1.default.equal(await sendRequestLinkAfterCall(finishedCall(), NOW), 'failed');
        strict_1.default.equal(sms.length, 1);
    });
});
(0, node_test_1.describe)('the link itself', () => {
    async function newLink() {
        await sendRequestLinkAfterCall(finishedCall(), Date.now());
        return tokenOf(sms[0].message);
    }
    (0, node_test_1.it)('shows the call answers and never a number, a name or an address', async () => {
        const token = await newLink();
        Object.assign(lead(), { fullName: 'Ayşe Yılmaz', address: 'Gizli Sokak 5' });
        const opened = await call({ token });
        strict_1.default.deepEqual(opened, {
            ok: true,
            status: 'ready',
            requestKey: core.requestLinkId('request:L1').slice(0, 16),
            service: 'Su Tesisatı',
            city: 'İzmir',
            district: 'Bornova',
            neighborhood: 'Kazımdirik',
            problem: 'Mutfak musluğu damlatıyor',
            when: 'yarın öğlen',
        });
        strict_1.default.doesNotMatch(JSON.stringify(opened), /555111|Ayşe|Gizli/);
    });
    (0, node_test_1.it)('refuses unknown, malformed and expired links and those of a deleted request', async () => {
        const token = await newLink();
        for (const bad of [undefined, '', 'x', 'AAAAAAAAAAAAAAAA', { $ne: '' }])
            await strict_1.default.rejects(call({ token: bad }));
        const id = `customer_request_links/${core.requestLinkId(token)}`;
        const good = store.get(id);
        store.set(id, { ...good, expiresAt: new Date(Date.now() - 1) });
        await strict_1.default.rejects(call({ token }));
        store.set(id, good);
        store.delete('customer_quick_leads/L1');
        await strict_1.default.rejects(call({ token }));
    });
    (0, node_test_1.it)('becomes the caller\'s own job once and texts the tracking addresses to the member\'s proven number', async () => {
        const token = await newLink();
        store.set('users/u2', { userType: 'customer', phoneVerified: true, phoneNumberE164: OTHER_PHONE });
        await strict_1.default.rejects(call({ token, action: 'attach', jobId: 'J1' }), /Giriş/);
        await strict_1.default.rejects(call({ token, action: 'attach', jobId: 'J1' }, 'u2'), /bulunamadı/);
        await strict_1.default.rejects(call({ token, action: 'attach', jobId: 'J1/../x' }, 'u1'), /bulunamadı/);
        strict_1.default.deepEqual(await call({ token, action: 'attach', jobId: 'J1' }, 'u1'), { ok: true, status: 'attached', smsSent: true });
        strict_1.default.deepEqual(await call({ token, action: 'attach', jobId: 'J1' }, 'u1'), { ok: true, status: 'used' });
        strict_1.default.deepEqual(await call({ token }), { ok: true, status: 'used' });
        strict_1.default.deepEqual(sms.slice(1), [{ toPhone: PHONE, message: core.REQUEST_LINK_SMS.track() }]);
        strict_1.default.equal(lead().requestLink.jobId, 'J1');
        strict_1.default.equal(lead().followUp.state, 'stopped');
    });
    (0, node_test_1.it)('a forwarded link texts the person who proved a number, and nobody else', async () => {
        const token = await newLink();
        store.set('users/u2', { userType: 'customer', phoneVerified: true, phoneNumberE164: OTHER_PHONE });
        store.set('jobs/J2', { customerId: 'u2', cleanzaManaged: true });
        await call({ token, action: 'attach', jobId: 'J2' }, 'u2');
        strict_1.default.deepEqual(sms[1], { toPhone: OTHER_PHONE, message: core.REQUEST_LINK_SMS.trackManaged() });
    });
    (0, node_test_1.it)('keeps firm invoice details for staff and rejects a wrong tax number without using the link up', async () => {
        const token = await newLink();
        const invoice = { title: 'Örnek Ltd. Şti.', taxOffice: 'Bornova', taxNumber: '1234567890' };
        strict_1.default.equal(core.isValidTaxNumber('1234567890'), true);
        await strict_1.default.rejects(call({ token, action: 'attach', jobId: 'J1', invoice: { ...invoice, taxNumber: '1234567891' } }, 'u1'));
        strict_1.default.equal(lead().requestLink.state, 'sent');
        await call({ token, action: 'attach', jobId: 'J1', invoice }, 'u1');
        strict_1.default.equal(store.get('customer_firm_invoices/J1').title, invoice.title);
    });
});
(0, node_test_1.describe)('reminder and closing', () => {
    const sunday = Date.UTC(2026, 11, 27, 7);
    const monday = Date.UTC(2026, 11, 28, 7);
    (0, node_test_1.it)('reminds once, on the next weekday at 10:00, with a new link; the first link keeps working', async () => {
        await sendRequestLinkAfterCall(finishedCall(), NOW);
        store.delete('jobs/J1');
        await runCustomerRequestLinks(sunday + HOUR);
        strict_1.default.equal(sms.length, 1);
        await runCustomerRequestLinks(monday);
        await runCustomerRequestLinks(monday + HOUR);
        strict_1.default.equal(sms.length, 2);
        strict_1.default.match(sms[1].message, /henüz gönderilmedi/);
        strict_1.default.notEqual(tokenOf(sms[0].message), tokenOf(sms[1].message));
    });
    (0, node_test_1.it)('never reminds somebody whose job is already there, whom staff took over, or who opted out', async () => {
        await sendRequestLinkAfterCall(finishedCall(), NOW);
        lead().status = 'contacted';
        await runCustomerRequestLinks(monday);
        lead().status = 'new';
        lead().followUp = { optOut: true };
        await runCustomerRequestLinks(monday);
        lead().followUp = {};
        await runCustomerRequestLinks(monday);
        strict_1.default.equal(sms.length, 1);
        strict_1.default.deepEqual([lead().requestLink.state, lead().requestLink.jobId], ['used', 'J1']);
    });
    (0, node_test_1.it)('closes after 7 days, reports an interrupted SMS and deletes old links', async () => {
        await sendRequestLinkAfterCall(finishedCall(), NOW);
        store.delete('jobs/J1');
        await runCustomerRequestLinks(NOW + 7 * 24 * HOUR);
        strict_1.default.equal(lead().requestLink.state, 'expired');
        lead().requestLink = { state: 'sending', sentAt: NOW };
        await runCustomerRequestLinks(NOW + HOUR);
        strict_1.default.deepEqual(alerts, ['link_failed']);
        await runCustomerRequestLinks(NOW + 38 * 24 * HOUR);
        strict_1.default.equal([...store.keys()].some((k) => k.startsWith('customer_request_links/')), false);
    });
    (0, node_test_1.it)('does nothing while switched off', async () => {
        await sendRequestLinkAfterCall(finishedCall(), NOW);
        store.delete('jobs/J1');
        store.set('system_settings/customerRequestLink', { enabled: false });
        await runCustomerRequestLinks(monday);
        strict_1.default.equal(sms.length, 1);
    });
});
(0, node_test_1.describe)('texts and wiring', () => {
    (0, node_test_1.it)('every SMS fits one message, promises no price or time and does not advertise', () => {
        const url = core.requestLinkUrl('A'.repeat(16));
        const t = core.REQUEST_LINK_SMS;
        for (const m of [t.link(url), t.reminder(url), t.noUsta(), t.track(), t.trackManaged()]) {
            strict_1.default.ok(m.length <= core.LINK_SMS_MAX_CHARS, `${m.length}: ${m}`);
            strict_1.default.match(m, /^Cleanza/);
            strict_1.default.doesNotMatch(m, /ekibimiz|indirim|kampanya|ücretsiz|dakika|\d ?TL/i);
        }
    });
    (0, node_test_1.it)('Elif speaks of the link only when it is switched on, in words the detector knows', () => {
        const off = customerCallScript('Elektrik').join(' ');
        const on = customerCallScript('Elektrik', true).join(' ');
        strict_1.default.doesNotMatch(off, /bağlantı/);
        strict_1.default.ok(on.includes(CUSTOMER_LINK_CALL_TEXTS.close));
        strict_1.default.equal(core.linkWasPromised([CUSTOMER_LINK_CALL_TEXTS.close], ['evet']), true);
        for (const text of Object.values(CUSTOMER_LINK_CALL_TEXTS)) {
            strict_1.default.doesNotMatch(text, /ekibimiz|dönüş yap|ücretsiz|harika|hemen/i);
        }
    });
    (0, node_test_1.it)('a service that needs a site visit first gets no link, and no other service does', () => {
        for (const [label, categoryId] of Object.entries(core.SERVICE_CATEGORY_IDS)) {
            const visitFirst = requiresDiscoveryForJob({ categoryId, categoryName: label });
            strict_1.default.equal(/bağlantı/.test(customerCallScript(label, true).join(' ')), !visitFirst, label);
        }
    });
    (0, node_test_1.it)('reads places carefully: nothing is guessed', () => {
        const districts = izmirDistricts();
        strict_1.default.equal(core.prefillFromAnswers({ ilce: 'Çankaya' }, districts).district, '');
        strict_1.default.equal(core.prefillFromAnswers({ sehir: 'Ankara', ilce: 'Çankaya' }, districts).city, 'Ankara');
        const none = core.prefillFromAnswers({ ilce: null, sorun: 'bilinmiyor', zaman: 5 }, districts);
        strict_1.default.deepEqual(none, { city: '', district: '', neighborhood: '', problem: '', when: '' });
        strict_1.default.doesNotMatch(core.prefillFromAnswers({ sorun: '<script>x\n' }, districts).problem, /[<>\n]/);
    });
    (0, node_test_1.it)('new collections have no client rule and the short addresses exist', () => {
        const root = (0, node_path_1.resolve)(__dirname, '../../..');
        const rules = (0, node_fs_1.readFileSync)((0, node_path_1.resolve)(root, 'firestore.rules'), 'utf8');
        for (const col of ['customer_request_links', 'customer_firm_invoices', 'customer_app_handoffs']) {
            strict_1.default.equal(rules.includes(col), false, col);
        }
        const hosting = JSON.parse((0, node_fs_1.readFileSync)((0, node_path_1.resolve)(root, 'firebase.json'), 'utf8')).hosting;
        const landing = hosting.find((h) => h.target === 'landing');
        strict_1.default.deepEqual(landing.redirects.map((r) => r.source), ['/t', '/takip', '/indir', '/izmir/konak-elektrik-ustasi', '/izmir/konak-tadilat-ustasi']);
    });
});
