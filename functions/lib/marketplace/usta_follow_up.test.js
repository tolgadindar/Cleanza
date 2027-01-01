"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const usta_follow_up_1 = require("./usta_follow_up");
const DAY = 24 * 3600000;
/** 2027-01-15 12:00 Istanbul. */
const NOW = Date.parse('2027-01-15T09:00:00Z');
const ago = (days) => NOW - days * DAY;
const uploaded = (status = 'pending') => ({
    identity_document: { status },
    residence_address_document: { status: 'approved' },
    criminal_record_document: { status: 'approved' },
});
const usta = (extra = {}) => ({
    userType: 'provider',
    displayName: 'Ayşe Kaya',
    phoneNumber: '+905321112233',
    createdAt: ago(40),
    ...extra,
});
const source = (uid, user, extra = {}) => ({
    uid,
    user,
    finance: {},
    contacts: [],
    priceContactAtMs: null,
    ...extra,
});
const contact = (days, result = 'written', step = 'trade') => ({
    at: ago(days),
    result,
    step,
});
const row = (user, extra = {}) => (0, usta_follow_up_1.buildFollowUpList)([source('u1', user, extra)], NOW)[0];
const withTrade = { serviceCategories: ['elektrik'] };
const approved = { ...withTrade, providerStatus: 'approved', verificationDocuments: uploaded('approved') };
const fullFinance = {
    legalStatus: 'PRIVATE_COMPANY', registeredTitle: 'x', taxOffice: 'x', taxNumber: 'x', iban: 'x',
    verifiedAddress: 'x', email: 'x', phoneNumber: 'x',
};
(0, node_test_1.describe)('usta follow-up: what is missing', () => {
    (0, node_test_1.it)('asks for one thing at a time, in order', () => {
        strict_1.default.equal((0, usta_follow_up_1.followUpNeed)(usta(), {})?.step, 'trade');
        strict_1.default.deepEqual((0, usta_follow_up_1.followUpNeed)(usta({ ...withTrade, verificationDocuments: {} }), {})?.missing.length, 3);
        strict_1.default.equal((0, usta_follow_up_1.followUpNeed)(usta(approved), {})?.step, 'finance');
    });
    (0, node_test_1.it)('a rejected document comes back, one under review does not', () => {
        const rejected = (0, usta_follow_up_1.followUpNeed)(usta({ ...withTrade, verificationDocuments: uploaded('rejected') }), {});
        strict_1.default.deepEqual(rejected, { step: 'documents', missing: ['Kimlik Belgesi'], rejected: true });
        strict_1.default.equal((0, usta_follow_up_1.followUpNeed)(usta({ ...withTrade, verificationDocuments: uploaded() }), {}), null);
    });
    (0, node_test_1.it)('finance: nobody is chased while accounting has to look', () => {
        strict_1.default.equal((0, usta_follow_up_1.followUpNeed)(usta(approved), { ...fullFinance, reviewStatus: 'pending_accounting_review' }), null);
        strict_1.default.equal((0, usta_follow_up_1.followUpNeed)(usta(approved), { ...fullFinance, reviewStatus: 'approved_for_invoice' }), null);
        strict_1.default.equal((0, usta_follow_up_1.followUpNeed)(usta(approved), { ...fullFinance, reviewStatus: 'rejected' })?.rejected, true);
    });
    (0, node_test_1.it)('leaves out test, blocked, second and opted-out accounts', () => {
        for (const extra of [
            { isTestAccount: true }, { isTestData: true }, { providerStatus: 'suspended' },
            { duplicateOfUid: 'u2' }, { userType: 'customer' }, { outreachOptOut: true },
        ]) {
            strict_1.default.equal(row(usta(extra)), undefined, JSON.stringify(extra));
        }
    });
});
(0, node_test_1.describe)('usta follow-up: when', () => {
    (0, node_test_1.it)('the first eight days belong to the automatic reminders', () => {
        strict_1.default.equal(row(usta({ createdAt: ago(7) })).due, false);
        strict_1.default.equal(row(usta({ createdAt: ago(8) })).due, true);
    });
    (0, node_test_1.it)('waits 1, 2, 4, 7 days, then a month', () => {
        const due = (contacts) => row(usta(), { contacts }).due;
        strict_1.default.equal(due([contact(0)]), false);
        strict_1.default.equal(due([contact(1)]), true);
        // Two contacts within a week are the limit.
        strict_1.default.equal(due([contact(3), contact(2)]), false);
        strict_1.default.equal(due([contact(9), contact(2)]), true);
        strict_1.default.equal(due([contact(30), contact(20), contact(3)]), false);
        strict_1.default.equal(due([contact(30), contact(20), contact(4)]), true);
        const five = [60, 50, 40, 30].map((d) => contact(d));
        strict_1.default.equal(due([...five, contact(29)]), false);
        strict_1.default.equal(due([...five, contact(31)]), true);
    });
    (0, node_test_1.it)('a call by Elif, a reminder or a price talk today counts as a contact', () => {
        strict_1.default.equal(row(usta({ outreachCalls: [{ at: NOW - 3600000 }] })).due, false);
        strict_1.default.equal(row(usta({ lastOnboardingReminderAt: NOW - 3600000 })).due, false);
        strict_1.default.equal(row(usta(approved), { priceContactAtMs: NOW - 3600000 }).due, false);
        strict_1.default.equal(row(usta(approved)).due, true);
    });
    (0, node_test_1.it)('due first, and the closest to working on top', () => {
        const list = (0, usta_follow_up_1.buildFollowUpList)([
            source('trade', usta()),
            source('later', usta({ ...approved }), { contacts: [contact(0, 'talked', 'finance')] }),
            source('finance', usta(approved)),
            source('docs', usta(withTrade)),
        ], NOW);
        strict_1.default.deepEqual(list.map((r) => r.providerId), ['finance', 'docs', 'trade', 'later']);
    });
});
(0, node_test_1.describe)('usta follow-up: clean-up hints', () => {
    (0, node_test_1.it)('unreachable needs three tries, both ways, over two weeks, and no talk since', () => {
        const tries = [contact(15), contact(8, 'no_answer'), contact(1)];
        strict_1.default.equal((0, usta_follow_up_1.isUnreachable)(tries, NOW), true);
        strict_1.default.equal((0, usta_follow_up_1.isUnreachable)(tries.slice(1), NOW), false);
        strict_1.default.equal((0, usta_follow_up_1.isUnreachable)([contact(15), contact(8), contact(1)], NOW), false);
        strict_1.default.equal((0, usta_follow_up_1.isUnreachable)([contact(10), contact(8, 'no_answer'), contact(1)], NOW), false);
        strict_1.default.equal((0, usta_follow_up_1.isUnreachable)([...tries, contact(0, 'talked')], NOW), false);
    });
    (0, node_test_1.it)('points at an approved account with the same name', () => {
        const list = (0, usta_follow_up_1.buildFollowUpList)([
            source('a', usta({ displayName: 'ayşe  KAYA' })),
            source('b', usta({ ...approved, displayName: 'Ayşe Kaya' }), { finance: { ...fullFinance, reviewStatus: 'approved_for_invoice' } }),
        ], NOW);
        strict_1.default.deepEqual(list.map((r) => [r.providerId, r.sameNameApproved]), [['a', true]]);
        strict_1.default.equal(row(usta(approved)).sameNameApproved, false);
    });
});
(0, node_test_1.describe)('usta follow-up: text', () => {
    (0, node_test_1.it)('names what is missing and keeps documents and IBAN out of the chat', () => {
        const text = (0, usta_follow_up_1.followUpMessage)('Ayşe Kaya', { step: 'documents', missing: ['Kimlik Belgesi'], rejected: false });
        strict_1.default.match(text, /^Merhaba Ayşe Usta,/);
        strict_1.default.match(text, /Kimlik Belgesi/);
        for (const step of ['documents', 'finance']) {
            strict_1.default.match((0, usta_follow_up_1.followUpMessage)('Ayşe', { step, missing: [], rejected: false }), /buradan gönderme/);
        }
        strict_1.default.match((0, usta_follow_up_1.followUpMessage)('ayse@ornek.com', { step: 'trade', missing: [], rejected: false }), /^Merhaba Usta,/);
    });
});
