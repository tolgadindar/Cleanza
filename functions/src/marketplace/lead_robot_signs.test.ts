import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { isGoogleNetwork } from './lead_robot_signs';

// In-memory Firestore, e-mail and push; the form handler and the follow-up
// decision are the real code.
type Doc = Record<string, any>;
let store = new Map<string, Doc>();
let autoId = 0;
const emails: string[] = [];
const pushes: string[] = [];

function ref(col: string, id: string): any {
  const path = `${col}/${id}`;
  return {
    id,
    get: async () => ({ id, exists: store.has(path), data: () => store.get(path) }),
    set: async (d: Doc) => void store.set(path, { ...d }),
    update: async (d: Doc) => void store.set(path, { ...store.get(path), ...d }),
  };
}
const docsOf = (col: string) =>
  [...store].filter(([p]) => p.startsWith(`${col}/`)).map(([p, d]) => ({ id: p.split('/')[1], data: () => d, ref: ref(col, p.split('/')[1]) }));
function query(col: string, filters: [string, unknown][]): any {
  return {
    where: (field: string, _op: string, value: unknown) => query(col, [...filters, [field, value]]),
    limit: () => query(col, filters),
    get: async () => {
      const docs = docsOf(col).filter((d) => filters.every(([f, v]) => d.data()[f] === v));
      return { docs, empty: docs.length === 0 };
    },
  };
}
const db = {
  collection: (col: string) => ({
    ...query(col, []),
    doc: (id: string) => ref(col, id),
    add: async (d: Doc) => {
      const added = ref(col, `auto${++autoId}`);
      await added.set(d);
      return added;
    },
  }),
  runTransaction: async (fn: (tx: any) => unknown) =>
    fn({ get: (r: any) => r.get(), set: (r: any, d: Doc) => r.set(d) }),
};

/* eslint-disable @typescript-eslint/no-var-requires */
require('../test_accounts/admin_sdk').adminFirestore = () => db;
require('../notifications/email_provider').sendEmailNotification = async (m: { subject: string }) => {
  emails.push(m.subject);
  return { status: 'sent' };
};
require('../notifications/staff_alert').notifyStaffOfEvent = async (title: string) => void pushes.push(title);
const { submitCustomerQuickLeadHandler } = require('./customer_quick_lead');
const { decideEnrollment, readSettings } = require('./customer_lead_follow_up');
/* eslint-enable @typescript-eslint/no-var-requires */

const ROBOT_IP = '66.102.6.10';
const PHONE_IP = '88.230.10.20';
const send = (ip: string, data: Doc = {}) =>
  submitCustomerQuickLeadHandler({
    data: { category: 'Temizlik', phone: '+905551110001', ...data },
    rawRequest: { headers: { 'x-forwarded-for': ip } },
  });
const lead = (id: string) => store.get(`customer_quick_leads/${id}`) as Doc;
const enrollment = (id: string) =>
  decideEnrollment({
    lead: lead(id),
    settings: readSettings({ enabled: true, enabledAt: 1 }),
    nowMs: Date.now(),
    phoneLockedUntilMs: null,
  });

beforeEach(() => {
  store = new Map();
  emails.length = 0;
  pushes.length = 0;
});

describe('Google Play robot requests', () => {
  it('knows the networks the December robot requests came from', () => {
    for (const ip of ['66.102.6.10', '192.178.4.4', '74.125.9.9', '::ffff:66.102.6.10', '2001:4860:7:1::1']) {
      assert.equal(isGoogleNetwork(ip), true, ip);
    }
  });

  it('leaves phones, Google Cloud (VPN) addresses and unreadable values alone', () => {
    for (const ip of ['88.230.10.20', '151.135.1.1', '34.90.1.1', '35.200.1.1', '66.102.16.1', '2a02:e0::1', '', 'unknown', null]) {
      assert.equal(isGoogleNetwork(ip), false, String(ip));
    }
  });

  it('keeps the request, tells the team, but never starts the automatic SMS and calls', async () => {
    const { leadId } = await send(ROBOT_IP);
    assert.equal(lead(leadId).robotSuspect, true);
    assert.equal(lead(leadId).status, 'new');
    assert.deepEqual(emails, ['Robot olabilir, kontrol edin: Temizlik']);
    assert.deepEqual(pushes, ['Robot olabilir, kontrol edin']);
    assert.deepEqual(enrollment(leadId), { enroll: false, reason: 'robot_suspect', skip: true });
  });

  it('changes nothing for a normal request', async () => {
    const { leadId } = await send(PHONE_IP);
    assert.equal('robotSuspect' in lead(leadId), false);
    assert.deepEqual(emails, ['Yeni müşteri talebi: Temizlik']);
    assert.deepEqual(enrollment(leadId), { enroll: true });
  });

  it('a real customer with the same number gets an own row and follow-up', async () => {
    const robot = await send(ROBOT_IP);
    const real = await send(PHONE_IP);
    assert.equal(real.duplicate, false);
    assert.notEqual(real.leadId, robot.leadId);
    assert.deepEqual(enrollment(real.leadId), { enroll: true });
    // The other way round the first, normal row stays as it is.
    assert.deepEqual(await send(ROBOT_IP, { category: 'Temizlik' }), { leadId: robot.leadId, duplicate: true });
  });
});
