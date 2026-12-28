"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const lead_robot_signs_1 = require("./lead_robot_signs");
let store = new Map();
let autoId = 0;
const emails = [];
const pushes = [];
function ref(col, id) {
    const path = `${col}/${id}`;
    return {
        id,
        get: async () => ({ id, exists: store.has(path), data: () => store.get(path) }),
        set: async (d) => void store.set(path, { ...d }),
        update: async (d) => void store.set(path, { ...store.get(path), ...d }),
    };
}
const docsOf = (col) => [...store].filter(([p]) => p.startsWith(`${col}/`)).map(([p, d]) => ({ id: p.split('/')[1], data: () => d, ref: ref(col, p.split('/')[1]) }));
function query(col, filters) {
    return {
        where: (field, _op, value) => query(col, [...filters, [field, value]]),
        limit: () => query(col, filters),
        get: async () => {
            const docs = docsOf(col).filter((d) => filters.every(([f, v]) => d.data()[f] === v));
            return { docs, empty: docs.length === 0 };
        },
    };
}
const db = {
    collection: (col) => ({
        ...query(col, []),
        doc: (id) => ref(col, id),
        add: async (d) => {
            const added = ref(col, `auto${++autoId}`);
            await added.set(d);
            return added;
        },
    }),
    runTransaction: async (fn) => fn({ get: (r) => r.get(), set: (r, d) => r.set(d) }),
};
/* eslint-disable @typescript-eslint/no-var-requires */
require('../test_accounts/admin_sdk').adminFirestore = () => db;
require('../notifications/email_provider').sendEmailNotification = async (m) => {
    emails.push(m.subject);
    return { status: 'sent' };
};
require('../notifications/staff_alert').notifyStaffOfEvent = async (title) => void pushes.push(title);
const { submitCustomerQuickLeadHandler } = require('./customer_quick_lead');
const { decideEnrollment, readSettings } = require('./customer_lead_follow_up');
/* eslint-enable @typescript-eslint/no-var-requires */
const ROBOT_IP = '66.102.6.10';
const PHONE_IP = '88.230.10.20';
const send = (ip, data = {}) => submitCustomerQuickLeadHandler({
    data: { category: 'Temizlik', phone: '+905551110001', ...data },
    rawRequest: { headers: { 'x-forwarded-for': ip } },
});
const lead = (id) => store.get(`customer_quick_leads/${id}`);
const enrollment = (id) => decideEnrollment({
    lead: lead(id),
    settings: readSettings({ enabled: true, enabledAt: 1 }),
    nowMs: Date.now(),
    phoneLockedUntilMs: null,
});
(0, node_test_1.beforeEach)(() => {
    store = new Map();
    emails.length = 0;
    pushes.length = 0;
});
(0, node_test_1.describe)('Google Play robot requests', () => {
    (0, node_test_1.it)('knows the networks the December robot requests came from', () => {
        for (const ip of ['66.102.6.10', '192.178.4.4', '74.125.9.9', '::ffff:66.102.6.10', '2001:4860:7:1::1']) {
            strict_1.default.equal((0, lead_robot_signs_1.isGoogleNetwork)(ip), true, ip);
        }
    });
    (0, node_test_1.it)('leaves phones, Google Cloud (VPN) addresses and unreadable values alone', () => {
        for (const ip of ['88.230.10.20', '151.135.1.1', '34.90.1.1', '35.200.1.1', '66.102.16.1', '2a02:e0::1', '', 'unknown', null]) {
            strict_1.default.equal((0, lead_robot_signs_1.isGoogleNetwork)(ip), false, String(ip));
        }
    });
    (0, node_test_1.it)('keeps the request, tells the team, but never starts the automatic SMS and calls', async () => {
        const { leadId } = await send(ROBOT_IP);
        strict_1.default.equal(lead(leadId).robotSuspect, true);
        strict_1.default.equal(lead(leadId).status, 'new');
        strict_1.default.deepEqual(emails, ['Robot olabilir, kontrol edin: Temizlik']);
        strict_1.default.deepEqual(pushes, ['Robot olabilir, kontrol edin']);
        strict_1.default.deepEqual(enrollment(leadId), { enroll: false, reason: 'robot_suspect', skip: true });
    });
    (0, node_test_1.it)('changes nothing for a normal request', async () => {
        const { leadId } = await send(PHONE_IP);
        strict_1.default.equal('robotSuspect' in lead(leadId), false);
        strict_1.default.deepEqual(emails, ['Yeni müşteri talebi: Temizlik']);
        strict_1.default.deepEqual(enrollment(leadId), { enroll: true });
    });
    (0, node_test_1.it)('a real customer with the same number gets an own row and follow-up', async () => {
        const robot = await send(ROBOT_IP);
        const real = await send(PHONE_IP);
        strict_1.default.equal(real.duplicate, false);
        strict_1.default.notEqual(real.leadId, robot.leadId);
        strict_1.default.deepEqual(enrollment(real.leadId), { enroll: true });
        // The other way round the first, normal row stays as it is.
        strict_1.default.deepEqual(await send(ROBOT_IP, { category: 'Temizlik' }), { leadId: robot.leadId, duplicate: true });
    });
});
