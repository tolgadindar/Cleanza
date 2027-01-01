import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildFollowUpList,
  FollowUpContact,
  followUpMessage,
  followUpNeed,
  FollowUpSource,
  isUnreachable,
} from './usta_follow_up';

const DAY = 24 * 3600_000;
/** 2027-01-15 12:00 Istanbul. */
const NOW = Date.parse('2027-01-15T09:00:00Z');
const ago = (days: number) => NOW - days * DAY;
const uploaded = (status = 'pending') => ({
  identity_document: { status },
  residence_address_document: { status: 'approved' },
  criminal_record_document: { status: 'approved' },
});
const usta = (extra: Record<string, unknown> = {}) => ({
  userType: 'provider',
  displayName: 'Ayşe Kaya',
  phoneNumber: '+905321112233',
  createdAt: ago(40),
  ...extra,
});
const source = (uid: string, user: Record<string, unknown>, extra: Partial<FollowUpSource> = {}): FollowUpSource => ({
  uid,
  user,
  finance: {},
  contacts: [],
  priceContactAtMs: null,
  ...extra,
});
const contact = (days: number, result: FollowUpContact['result'] = 'written', step: FollowUpContact['step'] = 'trade') => ({
  at: ago(days),
  result,
  step,
});
const row = (user: Record<string, unknown>, extra: Partial<FollowUpSource> = {}) =>
  buildFollowUpList([source('u1', user, extra)], NOW)[0];

const withTrade = { serviceCategories: ['elektrik'] };
const approved = { ...withTrade, providerStatus: 'approved', verificationDocuments: uploaded('approved') };
const fullFinance = {
  legalStatus: 'PRIVATE_COMPANY', registeredTitle: 'x', taxOffice: 'x', taxNumber: 'x', iban: 'x',
  verifiedAddress: 'x', email: 'x', phoneNumber: 'x',
};

describe('usta follow-up: what is missing', () => {
  it('asks for one thing at a time, in order', () => {
    assert.equal(followUpNeed(usta(), {})?.step, 'trade');
    assert.deepEqual(followUpNeed(usta({ ...withTrade, verificationDocuments: {} }), {})?.missing.length, 3);
    assert.equal(followUpNeed(usta(approved), {})?.step, 'finance');
  });

  it('a rejected document comes back, one under review does not', () => {
    const rejected = followUpNeed(usta({ ...withTrade, verificationDocuments: uploaded('rejected') }), {});
    assert.deepEqual(rejected, { step: 'documents', missing: ['Kimlik Belgesi'], rejected: true });
    assert.equal(followUpNeed(usta({ ...withTrade, verificationDocuments: uploaded() }), {}), null);
  });

  it('finance: nobody is chased while accounting has to look', () => {
    assert.equal(followUpNeed(usta(approved), { ...fullFinance, reviewStatus: 'pending_accounting_review' }), null);
    assert.equal(followUpNeed(usta(approved), { ...fullFinance, reviewStatus: 'approved_for_invoice' }), null);
    assert.equal(followUpNeed(usta(approved), { ...fullFinance, reviewStatus: 'rejected' })?.rejected, true);
  });

  it('leaves out test, blocked, second and opted-out accounts', () => {
    for (const extra of [
      { isTestAccount: true }, { isTestData: true }, { providerStatus: 'suspended' },
      { duplicateOfUid: 'u2' }, { userType: 'customer' }, { outreachOptOut: true },
    ]) {
      assert.equal(row(usta(extra)), undefined, JSON.stringify(extra));
    }
  });
});

describe('usta follow-up: when', () => {
  it('the first eight days belong to the automatic reminders', () => {
    assert.equal(row(usta({ createdAt: ago(7) })).due, false);
    assert.equal(row(usta({ createdAt: ago(8) })).due, true);
  });

  it('waits 1, 2, 4, 7 days, then a month', () => {
    const due = (contacts: FollowUpContact[]) => row(usta(), { contacts }).due;
    assert.equal(due([contact(0)]), false);
    assert.equal(due([contact(1)]), true);
    // Two contacts within a week are the limit.
    assert.equal(due([contact(3), contact(2)]), false);
    assert.equal(due([contact(9), contact(2)]), true);
    assert.equal(due([contact(30), contact(20), contact(3)]), false);
    assert.equal(due([contact(30), contact(20), contact(4)]), true);
    const five = [60, 50, 40, 30].map((d) => contact(d));
    assert.equal(due([...five, contact(29)]), false);
    assert.equal(due([...five, contact(31)]), true);
  });

  it('a call by Elif, a reminder or a price talk today counts as a contact', () => {
    assert.equal(row(usta({ outreachCalls: [{ at: NOW - 3600_000 }] })).due, false);
    assert.equal(row(usta({ lastOnboardingReminderAt: NOW - 3600_000 })).due, false);
    assert.equal(row(usta(approved), { priceContactAtMs: NOW - 3600_000 }).due, false);
    assert.equal(row(usta(approved)).due, true);
  });

  it('due first, and the closest to working on top', () => {
    const list = buildFollowUpList([
      source('trade', usta()),
      source('later', usta({ ...approved }), { contacts: [contact(0, 'talked', 'finance')] }),
      source('finance', usta(approved)),
      source('docs', usta(withTrade)),
    ], NOW);
    assert.deepEqual(list.map((r) => r.providerId), ['finance', 'docs', 'trade', 'later']);
  });
});

describe('usta follow-up: clean-up hints', () => {
  it('unreachable needs three tries, both ways, over two weeks, and no talk since', () => {
    const tries = [contact(15), contact(8, 'no_answer'), contact(1)];
    assert.equal(isUnreachable(tries, NOW), true);
    assert.equal(isUnreachable(tries.slice(1), NOW), false);
    assert.equal(isUnreachable([contact(15), contact(8), contact(1)], NOW), false);
    assert.equal(isUnreachable([contact(10), contact(8, 'no_answer'), contact(1)], NOW), false);
    assert.equal(isUnreachable([...tries, contact(0, 'talked')], NOW), false);
  });

  it('points at an approved account with the same name', () => {
    const list = buildFollowUpList([
      source('a', usta({ displayName: 'ayşe  KAYA' })),
      source('b', usta({ ...approved, displayName: 'Ayşe Kaya' }), { finance: { ...fullFinance, reviewStatus: 'approved_for_invoice' } }),
    ], NOW);
    assert.deepEqual(list.map((r) => [r.providerId, r.sameNameApproved]), [['a', true]]);
    assert.equal(row(usta(approved)).sameNameApproved, false);
  });
});

describe('usta follow-up: text', () => {
  it('names what is missing and keeps documents and IBAN out of the chat', () => {
    const text = followUpMessage('Ayşe Kaya', { step: 'documents', missing: ['Kimlik Belgesi'], rejected: false });
    assert.match(text, /^Merhaba Ayşe Usta,/);
    assert.match(text, /Kimlik Belgesi/);
    for (const step of ['documents', 'finance'] as const) {
      assert.match(followUpMessage('Ayşe', { step, missing: [], rejected: false }), /buradan gönderme/);
    }
    assert.match(followUpMessage('ayse@ornek.com', { step: 'trade', missing: [], rejected: false }), /^Merhaba Usta,/);
  });
});
