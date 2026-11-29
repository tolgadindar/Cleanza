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
import {
  buildPilotFunnelSummary,
  buildPilotOfferRiskQueue,
  canAutoActivatePilot,
  evaluatePilotReadinessChecks,
  scopePilotRowsToCity,
} from './pilot_core';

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

  it('"doldurdum" is not a false-positive threat match for "oldur"', () => {
    const r = moderatePlatformText('tüm profilimi doldurdum');
    assert.equal(r.action, 'allow');
    assert.equal(r.riskLevel, 'clear');
    assert.ok(!r.deterministicHits.includes('threat'));
  });

  it('"soldurdum" is not a false-positive threat match for "oldur"', () => {
    const r = moderatePlatformText('bahçedeki çiçekleri soldurdum');
    assert.ok(!r.deterministicHits.includes('threat'));
  });

  it('diacritic-less threat form at a word start is still caught', () => {
    const r = moderatePlatformText('Seni oldururum');
    assert.equal(r.riskLevel, 'critical');
    assert.ok(r.deterministicHits.includes('threat'));
  });

  it('"şiddetli yağmur" is not a false-positive threat match for "şiddet"', () => {
    const r = moderatePlatformText('Şiddetli yağmur yüzünden su kaçağı oldu');
    assert.ok(!r.deterministicHits.includes('threat'));
  });

  it('"tehdit değil" explicit negation is not flagged as a threat', () => {
    const r = moderatePlatformText('Bu bir tehdit değil, sadece soruyorum');
    assert.ok(!r.deterministicHits.includes('threat'));
  });

  it('bare "şiddet" without the adjectival suffix is still caught', () => {
    const r = moderatePlatformText('Bana şiddet uyguladı');
    assert.ok(r.deterministicHits.includes('threat'));
  });

  it('threat patterns give the same result on repeated calls (no shared regex state)', () => {
    // Regression test: a `g`-flagged module-level RegExp keeps `lastIndex`
    // across calls, so a real threat right after another message could be
    // missed. Calling moderatePlatformText twice must not change the result.
    moderatePlatformText('Merhaba, yarın gelebilir misiniz?');
    const r = moderatePlatformText('Seni öldürürüm');
    assert.equal(r.riskLevel, 'critical');
    assert.ok(r.deterministicHits.includes('threat'));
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

  it('unverified workflow evidence cannot produce a ready pilot', () => {
    const r = evaluatePilotReadinessChecks({
      enabledDistricts: 2,
      activeProviders: 5,
      categoryCoverage: 4,
      academyCompliantProviders: 5,
      schedulingReady: true,
      paymentSandboxReady: null,
      disputeReady: null,
      pricingReady: null,
      aiReady: null,
      moderationReady: null,
      cleanJobsCompleted: 20,
      criticalOpenIssues: 0,
    });
    assert.equal(r.overall, 'warning');
    assert.equal(r.warningCount, 5);
    assert.ok(r.checks.some((c) => c.checkId === 'payment' && c.status === 'not_tested'));
  });

  it('builds the pilot money funnel without counting cancelled jobs as leakage', () => {
    const summary = buildPilotFunnelSummary({
      jobs: [
        { id: 'j1', status: 'open' },
        { id: 'j2', status: 'completed', selectedOfferId: 'o2' },
        { id: 'j3', status: 'cancelled' },
      ],
      offers: [
        { id: 'o1', jobId: 'j1', status: 'pending' },
        { id: 'o2', jobId: 'j2', status: 'accepted' },
      ],
      payments: [{ id: 'p2', jobId: 'j2', status: 'released' }],
    });
    assert.equal(summary.jobsRequested, 3);
    assert.equal(summary.jobsWithOffer, 2);
    assert.equal(summary.jobsAccepted, 1);
    assert.equal(summary.jobsPaid, 1);
    assert.equal(summary.jobsCompleted, 1);
    assert.equal(summary.activeWithoutOffer, 0);
    assert.equal(summary.completionPercent, 100);
  });

  it('counts mock-paid jobs even without a matching payments collection row', () => {
    const summary = buildPilotFunnelSummary({
      jobs: [
        {
          id: 'j1',
          status: 'completed',
          selectedOfferId: 'o1',
          isMockPayment: true,
        },
        {
          id: 'j2',
          status: 'completed',
          selectedOfferId: 'o2',
          paymentStatus: 'mock_paid',
        },
        { id: 'j3', status: 'completed', selectedOfferId: 'o3' },
      ],
      offers: [
        { id: 'o1', jobId: 'j1', status: 'accepted' },
        { id: 'o2', jobId: 'j2', status: 'accepted' },
        { id: 'o3', jobId: 'j3', status: 'accepted' },
      ],
      payments: [],
    });
    assert.equal(summary.jobsAccepted, 3);
    assert.equal(summary.jobsPaid, 2);
    assert.equal(summary.paymentPercent, 67);
  });

  it('scopes pilot funnel rows to one city so other cities cannot leak into the panel', () => {
    const scoped = scopePilotRowsToCity(
      {
        jobs: [
          { id: 'j1', city: 'İzmir', status: 'open' },
          { id: 'j2', serviceCity: 'izmir', status: 'completed' },
          { id: 'j3', city: 'İstanbul', status: 'completed' },
        ],
        offers: [
          { id: 'o1', jobId: 'j1', status: 'pending' },
          { id: 'o3', jobId: 'j3', status: 'accepted' },
        ],
        payments: [
          { id: 'p2', jobId: 'j2', status: 'paid' },
          { id: 'p3', jobId: 'j3', status: 'paid' },
        ],
      },
      'izmir',
    );
    assert.deepEqual(scoped.jobs.map((j) => j.id), ['j1', 'j2']);
    assert.deepEqual(scoped.offers.map((o) => o.id), ['o1']);
    assert.deepEqual(scoped.payments.map((p) => p.id), ['p2']);
  });

  it('measures first-offer latency and the oldest active job without an offer', () => {
    const minute = 60_000;
    const summary = buildPilotFunnelSummary({
      nowMs: 200 * minute,
      jobs: [
        { id: 'j1', status: 'open', createdAt: 10 * minute },
        { id: 'j2', status: 'open', createdAt: 20 * minute },
        { id: 'j3', status: 'open', createdAt: 30 * minute },
        { id: 'j4', status: 'cancelled', createdAt: 1 * minute },
      ],
      offers: [
        { id: 'o1-late', jobId: 'j1', createdAt: 50 * minute },
        { id: 'o1-first', jobId: 'j1', createdAt: 25 * minute },
        { id: 'o2', jobId: 'j2', createdAt: 80 * minute },
      ],
      payments: [],
    });
    assert.equal(summary.firstOfferMeasuredJobs, 2);
    assert.equal(summary.firstOfferMedianMinutes, 15);
    assert.equal(summary.firstOfferP90Minutes, 60);
    assert.equal(summary.activeWithoutOffer, 1);
    assert.equal(summary.oldestActiveWithoutOfferMinutes, 170);
  });

  it('accepts Firestore-like timestamps and never invents latency without evidence', () => {
    const summary = buildPilotFunnelSummary({
      nowMs: 500_000,
      jobs: [
        { id: 'j1', status: 'open', createdAt: { seconds: 100, nanoseconds: 0 } },
        { id: 'j2', status: 'open' },
      ],
      offers: [
        { id: 'o1', jobId: 'j1', createdAt: { _seconds: 160, _nanoseconds: 0 } },
      ],
      payments: [],
    });
    assert.equal(summary.firstOfferMeasuredJobs, 1);
    assert.equal(summary.firstOfferMedianMinutes, 1);
    assert.equal(summary.firstOfferP90Minutes, 1);
    assert.equal(summary.oldestActiveWithoutOfferMinutes, 0);
  });

  it('orders the pilot concierge queue by oldest offerless job and caps it', () => {
    const minute = 60_000;
    const queue = buildPilotOfferRiskQueue({
      nowMs: 100 * minute,
      limit: 2,
      jobs: [
        { id: 'newer', status: 'open', createdAt: 80 * minute, category: 'Elektrik', district: 'Bornova' },
        { id: 'oldest', status: 'open', createdAt: 10 * minute, categoryName: 'Temizlik', district: 'Konak' },
        { id: 'unknown-age', status: 'open', category: 'Tesisat', district: 'Karşıyaka' },
        { id: 'has-offer', status: 'open', createdAt: 1 * minute },
        { id: 'cancelled', status: 'cancelled', createdAt: 1 * minute },
      ],
      offers: [{ id: 'offer', jobId: 'has-offer' }],
    });
    assert.deepEqual(queue, [
      { jobId: 'oldest', ageMinutes: 90, category: 'Temizlik', district: 'Konak' },
      { jobId: 'newer', ageMinutes: 20, category: 'Elektrik', district: 'Bornova' },
    ]);
  });
});
