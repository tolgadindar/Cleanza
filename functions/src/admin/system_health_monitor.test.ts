import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { emailReasonText, evaluateSystemHealth, HealthPayment, STUCK_PAYMENT_MINUTES } from './system_health_monitor';

const now = Date.UTC(2026, 9, 4, 12, 0, 0);
const minutesAgo = (m: number) => now - m * 60 * 1000;
const pay = (over: Partial<HealthPayment>): HealthPayment => ({
  id: 'p1',
  state: 'paid_held',
  updatedAtMs: minutesAgo(5),
  isTestData: false,
  jobIsPaid: true,
  ...over,
});
const keys = (payments: HealthPayment[], email = true, sms = true) =>
  evaluateSystemHealth({ nowMs: now, payments, emailConfigured: email, smsConfigured: sms }).map((p) => p.key);

describe('evaluateSystemHealth', () => {
  it('reports nothing when everything is healthy', () => {
    assert.deepEqual(keys([pay({})]), []);
  });

  it('flags a payment pending longer than the threshold, not a fresh one', () => {
    assert.deepEqual(
      keys([pay({ state: 'awaiting_customer_payment', updatedAtMs: minutesAgo(STUCK_PAYMENT_MINUTES + 1) })]),
      ['payments_stuck'],
    );
    assert.deepEqual(keys([pay({ state: 'awaiting_customer_payment', updatedAtMs: minutesAgo(10) })]), []);
  });

  it('flags a paid payment whose job is not marked paid', () => {
    assert.deepEqual(keys([pay({ jobIsPaid: false })]), ['paid_job_not_marked']);
    assert.deepEqual(keys([pay({ jobIsPaid: null })]), []);
  });

  it('ignores sandbox payments', () => {
    assert.deepEqual(
      keys([pay({ isTestData: true, state: 'awaiting_customer_payment', updatedAtMs: minutesAgo(500) })]),
      [],
    );
  });

  it('explains why e-mail is down without exposing any value', () => {
    const [problem] = evaluateSystemHealth({
      nowMs: now,
      payments: [],
      emailConfigured: false,
      emailMissingReason: 'EMAIL_PROVIDER_not_smtp',
      smsConfigured: true,
    });
    assert.match(problem.body, /EMAIL_PROVIDER/);
    assert.match(problem.body, /smtp/);
    assert.match(emailReasonText('SMTP_PASS_missing'), /SMTP_PASS/);
  });

  it('flags dead notification channels', () => {
    assert.deepEqual(keys([], false, true), ['email_channel_down']);
    assert.deepEqual(keys([], true, false), ['sms_channel_down']);
    assert.deepEqual(keys([], false, false), ['email_channel_down', 'sms_channel_down']);
  });
});
