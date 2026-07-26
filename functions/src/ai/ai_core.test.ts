import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCustomerDraft,
  classifyCustomerIntent,
  circuitBreakerOpen,
  CUSTOMER_AI_FALLBACK_TR,
  moderatePlatformText,
  PROHIBITED_AI_ACTIONS,
  redactSensitiveFragments,
  sanitizeForAi,
  validateRecommendationExecution,
} from './ai_core';
import { canAutoActivatePilot, evaluatePilotReadinessChecks } from './pilot_core';

describe('ai core', () => {
  it('customer AI cannot directly create unconfirmed job', () => {
    const { draft } = buildCustomerDraft({ description: 'Elektrik priz montajı', city: 'İzmir', district: 'Bornova' });
    assert.equal((draft as { isBindingPrice?: boolean }).isBindingPrice, false);
    assert.ok(draft.missingFields.length >= 0);
  });

  it('sensitive fields are removed before AI calls', () => {
    const { sanitized, removedFieldGroups } = sanitizeForAi({
      description: 'test',
      phone: '05551234567',
      iban: 'TR000000000000000000000000',
      internalNotes: 'secret',
    }, 'customer_assistant');
    assert.equal(sanitized.phone, undefined);
    assert.equal(sanitized.internalNotes, undefined);
    assert.ok(removedFieldGroups.length > 0);
  });

  it('output cannot expose removed phone in redaction', () => {
    const r = redactSensitiveFragments('Beni 0555 123 45 67 ara');
    assert.ok(!r.text.includes('0555'));
    assert.ok(r.hits.includes('phone'));
  });

  it('deterministic moderation detects phone and email', () => {
    const phone = moderatePlatformText('Numaram 05551234567');
    assert.ok(['medium', 'high', 'critical'].includes(phone.riskLevel));
    const email = moderatePlatformText('test@ornek.com yazın');
    assert.ok(email.deterministicHits.includes('email'));
  });

  it('platform bypass is blocked', () => {
    const r = moderatePlatformText('WhatsApp tan yazalım, Cleanza dışında halledelim');
    assert.equal(r.action, 'block_message');
    assert.ok(r.reasons.includes('platform_bypass'));
  });

  it('threat creates urgent workflow flag', () => {
    const r = moderatePlatformText('Seni öldürürüm');
    assert.equal(r.riskLevel, 'critical');
    assert.equal(r.action, 'create_urgent_case');
    assert.equal(r.requiresUrgentCase, true);
  });

  it('ordinary safe messages are not blocked', () => {
    const r = moderatePlatformText('Merhaba, yarın gelebilir misiniz?');
    assert.equal(r.action, 'allow');
    assert.equal(r.riskLevel, 'clear');
  });

  it('stale recommendation is denied', () => {
    const r = validateRecommendationExecution({
      recommendationType: 'suggest_case_update',
      actorPermissions: { 'cases.update': true },
      requiredPermission: 'cases.update',
      recommendationExpiresAt: '2020-01-01T00:00:00Z',
      now: new Date('2026-01-01'),
    });
    assert.equal(r.ok, false);
    assert.equal(r.reason, 'stale_recommendation');
  });

  it('duplicate recommendation execution is idempotent', () => {
    const r = validateRecommendationExecution({
      recommendationType: 'suggest_case_update',
      actorPermissions: { 'cases.update': true },
      alreadyExecuted: true,
    });
    assert.equal(r.ok, true);
    assert.equal(r.reason, 'idempotent');
  });

  it('agent copilot cannot approve financial actions', () => {
    assert.ok(PROHIBITED_AI_ACTIONS.has('approve_refund'));
    const r = validateRecommendationExecution({
      recommendationType: 'approve_refund',
      actorPermissions: { 'refunds.approve': true },
    });
    assert.equal(r.ok, false);
  });

  it('AI outage circuit breaker opens', () => {
    assert.equal(circuitBreakerOpen(5), true);
    assert.equal(circuitBreakerOpen(2), false);
  });

  it('fallback copy is Turkish and safe', () => {
    assert.match(CUSTOMER_AI_FALLBACK_TR, /standart form/i);
  });

  it('large job estimate remains non-binding in draft', () => {
    const { draft, assistantMessage } = buildCustomerDraft({
      description: 'Geniş kapsamlı belirsiz tadilat',
      city: 'İzmir',
      district: 'Bornova',
      priceRangeText: '10.000 TL – 100.000 TL',
      largeUncertain: true,
    });
    assert.equal(draft.isBindingPrice, false);
    assert.equal(draft.discoveryRequired, true);
    assert.match(assistantMessage, /tahmin/i);
  });

  it('classify intent for cleaning', () => {
    const c = classifyCustomerIntent('Ev temizliği lazım');
    assert.equal(c.category, 'Temizlik');
  });
});

describe('pilot core', () => {
  it('pilot readiness does not auto activate', () => {
    assert.equal(canAutoActivatePilot(), false);
  });

  it('missing payment sandbox blocks readiness', () => {
    const r = evaluatePilotReadinessChecks({
      enabledDistricts: 2,
      activeProviders: 5,
      categoryCoverage: 4,
      academyCompliantProviders: 5,
      schedulingReady: true,
      paymentSandboxReady: false,
      disputeReady: true,
      pricingReady: true,
      aiReady: true,
      moderationReady: true,
      cleanJobsCompleted: 0,
      criticalOpenIssues: 0,
    });
    assert.equal(r.overall, 'blocked');
    assert.ok(r.checks.some((c) => c.checkId === 'payment' && c.status === 'blocked'));
  });
});
