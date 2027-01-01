import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  accountSms,
  decideAccountNudge,
  decideLeadNudge,
  DOCUMENT_NUDGE_LAUNCH_MS,
  HOUR_MS,
  isWithinSmsHours,
  LEAD_SMS,
  MINUTE_MS,
  missingDocumentLabels,
  SMS_MAX_CHARS,
} from './provider_document_nudge';

const root = join(__dirname, '..', '..');
const src = readFileSync(join(root, 'src', 'marketplace', 'provider_document_nudge.ts'), 'utf8');
const indexSrc = readFileSync(join(root, 'src', 'index.ts'), 'utf8');

// 2026-12-07 12:00 Istanbul (09:00 UTC): inside SMS hours.
const NOON = Date.parse('2026-12-07T09:00:00Z');
const lead = (extra: Record<string, unknown> = {}) => ({
  phone: '+905321112233',
  status: 'new',
  createdAt: NOON - 10 * MINUTE_MS,
  ...extra,
});
const user = (extra: Record<string, unknown> = {}) => ({
  userType: 'provider',
  phoneNumberE164: '+905321112233',
  createdAt: NOON - 20 * MINUTE_MS,
  ...extra,
});

describe('usta belge SMS (2026-12-06)', () => {
  it('uses the texts Tolga approved (lead 2026-12-09, account 2026-12-07), word for word', () => {
    assert.equal(
      LEAD_SMS,
      'Cleanza: Usta başvurun alındı. Telefonunla 1 dakikada hesabını aç, bölgendeki işleri gör. Belgeleri sonra yüklersin: https://cleanza-app-35ca2.web.app',
    );
    assert.equal(
      accountSms('Kimlik Belgesi, Adli Sicil Kaydı'),
      'Cleanza: Kaydınız tamam. Kimlik Belgesi, Adli Sicil Kaydı yükleyin, başvurunuz incelensin: https://cleanza-app-35ca2.web.app',
    );
  });

  it('every text fits one SMS (netgsm_20 otherwise), even with all documents missing', () => {
    assert.ok(LEAD_SMS.length <= SMS_MAX_CHARS, `lead SMS is ${LEAD_SMS.length} chars`);
    const worst = accountSms(missingDocumentLabels({}).join(', '));
    assert.ok(worst.length <= SMS_MAX_CHARS, `account SMS is ${worst.length} chars`);
  });

  it('sends only between 09:00 and 21:00 Istanbul time', () => {
    assert.equal(isWithinSmsHours(Date.parse('2026-12-07T05:59:00Z')), false); // 08:59
    assert.equal(isWithinSmsHours(Date.parse('2026-12-07T06:00:00Z')), true); // 09:00
    assert.equal(isWithinSmsHours(Date.parse('2026-12-07T17:59:00Z')), true); // 20:59
    assert.equal(isWithinSmsHours(Date.parse('2026-12-07T18:00:00Z')), false); // 21:00
  });

  it('lead: SMS 1 after 5 minutes, SMS 2 a day later, never a third', () => {
    assert.deepEqual(decideLeadNudge(lead({ createdAt: NOON - 2 * MINUTE_MS }), false, NOON), { kind: 'wait' });
    assert.deepEqual(decideLeadNudge(lead(), false, NOON), { kind: 'send', step: 0 });
    const afterFirst = lead({
      createdAt: NOON - 10 * HOUR_MS,
      documentNudge: { smsCount: 1, lastSentAt: NOON - 10 * HOUR_MS },
    });
    assert.deepEqual(decideLeadNudge(afterFirst, false, NOON), { kind: 'wait' });
    const next = Date.parse('2026-12-08T09:00:00Z');
    const dayLater = lead({
      createdAt: next - 25 * HOUR_MS,
      documentNudge: { smsCount: 1, lastSentAt: next - 25 * HOUR_MS },
    });
    assert.deepEqual(decideLeadNudge(dayLater, false, next), { kind: 'send', step: 1 });
    assert.deepEqual(decideLeadNudge(lead({ documentNudge: { smsCount: 2 } }), false, NOON), {
      kind: 'done',
      reason: 'finished',
    });
  });

  it('lead: stops once the usta has an account, and never touches old leads', () => {
    assert.equal(decideLeadNudge(lead({ status: 'registered' }), false, NOON).kind, 'done');
    assert.equal(decideLeadNudge(lead(), true, NOON).kind, 'done');
    assert.deepEqual(decideLeadNudge(lead({ createdAt: DOCUMENT_NUDGE_LAUNCH_MS - 1 }), false, NOON), {
      kind: 'done',
      reason: 'before_launch',
    });
    const later = Date.parse('2026-12-10T09:00:00Z');
    assert.deepEqual(decideLeadNudge(lead({ createdAt: later - 73 * HOUR_MS }), false, later), {
      kind: 'done',
      reason: 'too_old',
    });
  });

  it('lead: waits for the morning instead of texting at night', () => {
    const night = Date.parse('2026-12-07T20:00:00Z'); // 23:00
    assert.deepEqual(decideLeadNudge(lead({ createdAt: night - HOUR_MS }), false, night), { kind: 'wait' });
  });

  it('account: one SMS 15 minutes after sign-up naming the missing documents', () => {
    assert.deepEqual(decideAccountNudge(user({ createdAt: NOON - 5 * MINUTE_MS }), NOON), { kind: 'wait' });
    assert.deepEqual(decideAccountNudge(user(), NOON), { kind: 'send', step: 0 });
    assert.equal(decideAccountNudge(user({ documentNudgeSmsAt: NOON - MINUTE_MS }), NOON).kind, 'done');
    assert.equal(decideAccountNudge(user({ createdAt: NOON - 21 * HOUR_MS }), NOON).kind, 'done');
    assert.equal(decideAccountNudge(user({ userType: 'customer' }), NOON).kind, 'done');
    assert.equal(decideAccountNudge(user({ isProviderApproved: true }), NOON).kind, 'done');
    const allUploaded = {
      identity_document: { status: 'pending' },
      residence_address_document: { status: 'approved' },
      criminal_record_document: { status: 'pending' },
    };
    assert.deepEqual(decideAccountNudge(user({ outreachOptOut: true }), NOON), { kind: 'done', reason: 'opt_out' });
    assert.deepEqual(decideAccountNudge(user({ verificationDocuments: allUploaded }), NOON), {
      kind: 'done',
      reason: 'documents_uploaded',
    });
    assert.deepEqual(
      missingDocumentLabels({ verificationDocuments: { identity_document: { status: 'rejected' } } }),
      ['Kimlik Belgesi', 'İkamet Adresi Belgesi', 'Adli Sicil Kaydı'],
    );
  });

  it('claims each SMS in a transaction before sending, and is registered', () => {
    assert.match(src, /runTransaction[\s\S]*smsCount: decision\.step \+ 1[\s\S]*sendSmsNotification/);
    assert.match(src, /runTransaction[\s\S]*documentNudgeSmsAt: new Date\(nowMs\)[\s\S]*sendSmsNotification/);
    assert.match(indexSrc, /import \{ providerDocumentNudgeCron \} from '\.\/marketplace\/provider_document_nudge'/);
    assert.match(indexSrc, /\r?\n {2}providerDocumentNudgeCron,\r?\n/);
  });
});
