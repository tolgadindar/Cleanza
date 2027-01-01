"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const provider_document_nudge_1 = require("./provider_document_nudge");
const root = (0, node_path_1.join)(__dirname, '..', '..');
const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'provider_document_nudge.ts'), 'utf8');
const indexSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'index.ts'), 'utf8');
// 2026-12-07 12:00 Istanbul (09:00 UTC): inside SMS hours.
const NOON = Date.parse('2026-12-07T09:00:00Z');
const lead = (extra = {}) => ({
    phone: '+905321112233',
    status: 'new',
    createdAt: NOON - 10 * provider_document_nudge_1.MINUTE_MS,
    ...extra,
});
const user = (extra = {}) => ({
    userType: 'provider',
    phoneNumberE164: '+905321112233',
    createdAt: NOON - 20 * provider_document_nudge_1.MINUTE_MS,
    ...extra,
});
(0, node_test_1.describe)('usta belge SMS (2026-12-06)', () => {
    (0, node_test_1.it)('uses the texts Tolga approved (lead 2026-12-09, account 2026-12-07), word for word', () => {
        strict_1.default.equal(provider_document_nudge_1.LEAD_SMS, 'Cleanza: Usta başvurun alındı. Telefonunla 1 dakikada hesabını aç, bölgendeki işleri gör. Belgeleri sonra yüklersin: https://cleanza-app-35ca2.web.app');
        strict_1.default.equal((0, provider_document_nudge_1.accountSms)('Kimlik Belgesi, Adli Sicil Kaydı'), 'Cleanza: Kaydınız tamam. Kimlik Belgesi, Adli Sicil Kaydı yükleyin, başvurunuz incelensin: https://cleanza-app-35ca2.web.app');
    });
    (0, node_test_1.it)('every text fits one SMS (netgsm_20 otherwise), even with all documents missing', () => {
        strict_1.default.ok(provider_document_nudge_1.LEAD_SMS.length <= provider_document_nudge_1.SMS_MAX_CHARS, `lead SMS is ${provider_document_nudge_1.LEAD_SMS.length} chars`);
        const worst = (0, provider_document_nudge_1.accountSms)((0, provider_document_nudge_1.missingDocumentLabels)({}).join(', '));
        strict_1.default.ok(worst.length <= provider_document_nudge_1.SMS_MAX_CHARS, `account SMS is ${worst.length} chars`);
    });
    (0, node_test_1.it)('sends only between 09:00 and 21:00 Istanbul time', () => {
        strict_1.default.equal((0, provider_document_nudge_1.isWithinSmsHours)(Date.parse('2026-12-07T05:59:00Z')), false); // 08:59
        strict_1.default.equal((0, provider_document_nudge_1.isWithinSmsHours)(Date.parse('2026-12-07T06:00:00Z')), true); // 09:00
        strict_1.default.equal((0, provider_document_nudge_1.isWithinSmsHours)(Date.parse('2026-12-07T17:59:00Z')), true); // 20:59
        strict_1.default.equal((0, provider_document_nudge_1.isWithinSmsHours)(Date.parse('2026-12-07T18:00:00Z')), false); // 21:00
    });
    (0, node_test_1.it)('lead: SMS 1 after 5 minutes, SMS 2 a day later, never a third', () => {
        strict_1.default.deepEqual((0, provider_document_nudge_1.decideLeadNudge)(lead({ createdAt: NOON - 2 * provider_document_nudge_1.MINUTE_MS }), false, NOON), { kind: 'wait' });
        strict_1.default.deepEqual((0, provider_document_nudge_1.decideLeadNudge)(lead(), false, NOON), { kind: 'send', step: 0 });
        const afterFirst = lead({
            createdAt: NOON - 10 * provider_document_nudge_1.HOUR_MS,
            documentNudge: { smsCount: 1, lastSentAt: NOON - 10 * provider_document_nudge_1.HOUR_MS },
        });
        strict_1.default.deepEqual((0, provider_document_nudge_1.decideLeadNudge)(afterFirst, false, NOON), { kind: 'wait' });
        const next = Date.parse('2026-12-08T09:00:00Z');
        const dayLater = lead({
            createdAt: next - 25 * provider_document_nudge_1.HOUR_MS,
            documentNudge: { smsCount: 1, lastSentAt: next - 25 * provider_document_nudge_1.HOUR_MS },
        });
        strict_1.default.deepEqual((0, provider_document_nudge_1.decideLeadNudge)(dayLater, false, next), { kind: 'send', step: 1 });
        strict_1.default.deepEqual((0, provider_document_nudge_1.decideLeadNudge)(lead({ documentNudge: { smsCount: 2 } }), false, NOON), {
            kind: 'done',
            reason: 'finished',
        });
    });
    (0, node_test_1.it)('lead: stops once the usta has an account, and never touches old leads', () => {
        strict_1.default.equal((0, provider_document_nudge_1.decideLeadNudge)(lead({ status: 'registered' }), false, NOON).kind, 'done');
        strict_1.default.equal((0, provider_document_nudge_1.decideLeadNudge)(lead(), true, NOON).kind, 'done');
        strict_1.default.deepEqual((0, provider_document_nudge_1.decideLeadNudge)(lead({ createdAt: provider_document_nudge_1.DOCUMENT_NUDGE_LAUNCH_MS - 1 }), false, NOON), {
            kind: 'done',
            reason: 'before_launch',
        });
        const later = Date.parse('2026-12-10T09:00:00Z');
        strict_1.default.deepEqual((0, provider_document_nudge_1.decideLeadNudge)(lead({ createdAt: later - 73 * provider_document_nudge_1.HOUR_MS }), false, later), {
            kind: 'done',
            reason: 'too_old',
        });
    });
    (0, node_test_1.it)('lead: waits for the morning instead of texting at night', () => {
        const night = Date.parse('2026-12-07T20:00:00Z'); // 23:00
        strict_1.default.deepEqual((0, provider_document_nudge_1.decideLeadNudge)(lead({ createdAt: night - provider_document_nudge_1.HOUR_MS }), false, night), { kind: 'wait' });
    });
    (0, node_test_1.it)('account: one SMS 15 minutes after sign-up naming the missing documents', () => {
        strict_1.default.deepEqual((0, provider_document_nudge_1.decideAccountNudge)(user({ createdAt: NOON - 5 * provider_document_nudge_1.MINUTE_MS }), NOON), { kind: 'wait' });
        strict_1.default.deepEqual((0, provider_document_nudge_1.decideAccountNudge)(user(), NOON), { kind: 'send', step: 0 });
        strict_1.default.equal((0, provider_document_nudge_1.decideAccountNudge)(user({ documentNudgeSmsAt: NOON - provider_document_nudge_1.MINUTE_MS }), NOON).kind, 'done');
        strict_1.default.equal((0, provider_document_nudge_1.decideAccountNudge)(user({ createdAt: NOON - 21 * provider_document_nudge_1.HOUR_MS }), NOON).kind, 'done');
        strict_1.default.equal((0, provider_document_nudge_1.decideAccountNudge)(user({ userType: 'customer' }), NOON).kind, 'done');
        strict_1.default.equal((0, provider_document_nudge_1.decideAccountNudge)(user({ isProviderApproved: true }), NOON).kind, 'done');
        const allUploaded = {
            identity_document: { status: 'pending' },
            residence_address_document: { status: 'approved' },
            criminal_record_document: { status: 'pending' },
        };
        strict_1.default.deepEqual((0, provider_document_nudge_1.decideAccountNudge)(user({ outreachOptOut: true }), NOON), { kind: 'done', reason: 'opt_out' });
        strict_1.default.deepEqual((0, provider_document_nudge_1.decideAccountNudge)(user({ verificationDocuments: allUploaded }), NOON), {
            kind: 'done',
            reason: 'documents_uploaded',
        });
        strict_1.default.deepEqual((0, provider_document_nudge_1.missingDocumentLabels)({ verificationDocuments: { identity_document: { status: 'rejected' } } }), ['Kimlik Belgesi', 'İkamet Adresi Belgesi', 'Adli Sicil Kaydı']);
    });
    (0, node_test_1.it)('claims each SMS in a transaction before sending, and is registered', () => {
        strict_1.default.match(src, /runTransaction[\s\S]*smsCount: decision\.step \+ 1[\s\S]*sendSmsNotification/);
        strict_1.default.match(src, /runTransaction[\s\S]*documentNudgeSmsAt: new Date\(nowMs\)[\s\S]*sendSmsNotification/);
        strict_1.default.match(indexSrc, /import \{ providerDocumentNudgeCron \} from '\.\/marketplace\/provider_document_nudge'/);
        strict_1.default.match(indexSrc, /\r?\n {2}providerDocumentNudgeCron,\r?\n/);
    });
});
