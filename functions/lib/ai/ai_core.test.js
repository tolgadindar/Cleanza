"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const ai_core_1 = require("./ai_core");
const pilot_core_1 = require("./pilot_core");
(0, node_test_1.describe)('ai core', () => {
    (0, node_test_1.it)('customer AI cannot directly create unconfirmed job', () => {
        const { draft } = (0, ai_core_1.buildCustomerDraft)({ description: 'Elektrik priz montajı', city: 'İzmir', district: 'Bornova' });
        strict_1.default.equal(draft.isBindingPrice, false);
        strict_1.default.ok(draft.missingFields.length >= 0);
    });
    (0, node_test_1.it)('sensitive fields are removed before AI calls', () => {
        const { sanitized, removedFieldGroups } = (0, ai_core_1.sanitizeForAi)({
            description: 'test',
            phone: '05551234567',
            iban: 'TR000000000000000000000000',
            internalNotes: 'secret',
        }, 'customer_assistant');
        strict_1.default.equal(sanitized.phone, undefined);
        strict_1.default.equal(sanitized.internalNotes, undefined);
        strict_1.default.ok(removedFieldGroups.length > 0);
    });
    (0, node_test_1.it)('output cannot expose removed phone in redaction', () => {
        const r = (0, ai_core_1.redactSensitiveFragments)('Beni 0555 123 45 67 ara');
        strict_1.default.ok(!r.text.includes('0555'));
        strict_1.default.ok(r.hits.includes('phone'));
    });
    (0, node_test_1.it)('deterministic moderation detects phone and email', () => {
        const phone = (0, ai_core_1.moderatePlatformText)('Numaram 05551234567');
        strict_1.default.ok(['medium', 'high', 'critical'].includes(phone.riskLevel));
        const email = (0, ai_core_1.moderatePlatformText)('test@ornek.com yazın');
        strict_1.default.ok(email.deterministicHits.includes('email'));
    });
    (0, node_test_1.it)('platform bypass is blocked', () => {
        const r = (0, ai_core_1.moderatePlatformText)('WhatsApp tan yazalım, Cleanza dışında halledelim');
        strict_1.default.equal(r.action, 'block_message');
        strict_1.default.ok(r.reasons.includes('platform_bypass'));
    });
    (0, node_test_1.it)('threat creates urgent workflow flag', () => {
        const r = (0, ai_core_1.moderatePlatformText)('Seni öldürürüm');
        strict_1.default.equal(r.riskLevel, 'critical');
        strict_1.default.equal(r.action, 'create_urgent_case');
        strict_1.default.equal(r.requiresUrgentCase, true);
    });
    (0, node_test_1.it)('ordinary safe messages are not blocked', () => {
        const r = (0, ai_core_1.moderatePlatformText)('Merhaba, yarın gelebilir misiniz?');
        strict_1.default.equal(r.action, 'allow');
        strict_1.default.equal(r.riskLevel, 'clear');
    });
    (0, node_test_1.it)('"doldurdum" is not a false-positive threat match for "oldur"', () => {
        const r = (0, ai_core_1.moderatePlatformText)('tüm profilimi doldurdum');
        strict_1.default.equal(r.action, 'allow');
        strict_1.default.equal(r.riskLevel, 'clear');
        strict_1.default.ok(!r.deterministicHits.includes('threat'));
    });
    (0, node_test_1.it)('"soldurdum" is not a false-positive threat match for "oldur"', () => {
        const r = (0, ai_core_1.moderatePlatformText)('bahçedeki çiçekleri soldurdum');
        strict_1.default.ok(!r.deterministicHits.includes('threat'));
    });
    (0, node_test_1.it)('diacritic-less threat form at a word start is still caught', () => {
        const r = (0, ai_core_1.moderatePlatformText)('Seni oldururum');
        strict_1.default.equal(r.riskLevel, 'critical');
        strict_1.default.ok(r.deterministicHits.includes('threat'));
    });
    (0, node_test_1.it)('"şiddetli yağmur" is not a false-positive threat match for "şiddet"', () => {
        const r = (0, ai_core_1.moderatePlatformText)('Şiddetli yağmur yüzünden su kaçağı oldu');
        strict_1.default.ok(!r.deterministicHits.includes('threat'));
    });
    (0, node_test_1.it)('"tehdit değil" explicit negation is not flagged as a threat', () => {
        const r = (0, ai_core_1.moderatePlatformText)('Bu bir tehdit değil, sadece soruyorum');
        strict_1.default.ok(!r.deterministicHits.includes('threat'));
    });
    (0, node_test_1.it)('bare "şiddet" without the adjectival suffix is still caught', () => {
        const r = (0, ai_core_1.moderatePlatformText)('Bana şiddet uyguladı');
        strict_1.default.ok(r.deterministicHits.includes('threat'));
    });
    (0, node_test_1.it)('threat patterns give the same result on repeated calls (no shared regex state)', () => {
        // Regression test: a `g`-flagged module-level RegExp keeps `lastIndex`
        // across calls, so a real threat right after another message could be
        // missed. Calling moderatePlatformText twice must not change the result.
        (0, ai_core_1.moderatePlatformText)('Merhaba, yarın gelebilir misiniz?');
        const r = (0, ai_core_1.moderatePlatformText)('Seni öldürürüm');
        strict_1.default.equal(r.riskLevel, 'critical');
        strict_1.default.ok(r.deterministicHits.includes('threat'));
    });
    (0, node_test_1.it)('stale recommendation is denied', () => {
        const r = (0, ai_core_1.validateRecommendationExecution)({
            recommendationType: 'suggest_case_update',
            actorPermissions: { 'cases.update': true },
            requiredPermission: 'cases.update',
            recommendationExpiresAt: '2020-01-01T00:00:00Z',
            now: new Date('2026-01-01'),
        });
        strict_1.default.equal(r.ok, false);
        strict_1.default.equal(r.reason, 'stale_recommendation');
    });
    (0, node_test_1.it)('duplicate recommendation execution is idempotent', () => {
        const r = (0, ai_core_1.validateRecommendationExecution)({
            recommendationType: 'suggest_case_update',
            actorPermissions: { 'cases.update': true },
            alreadyExecuted: true,
        });
        strict_1.default.equal(r.ok, true);
        strict_1.default.equal(r.reason, 'idempotent');
    });
    (0, node_test_1.it)('agent copilot cannot approve financial actions', () => {
        strict_1.default.ok(ai_core_1.PROHIBITED_AI_ACTIONS.has('approve_refund'));
        const r = (0, ai_core_1.validateRecommendationExecution)({
            recommendationType: 'approve_refund',
            actorPermissions: { 'refunds.approve': true },
        });
        strict_1.default.equal(r.ok, false);
    });
    (0, node_test_1.it)('AI outage circuit breaker opens', () => {
        strict_1.default.equal((0, ai_core_1.circuitBreakerOpen)(5), true);
        strict_1.default.equal((0, ai_core_1.circuitBreakerOpen)(2), false);
    });
    (0, node_test_1.it)('fallback copy is Turkish and safe', () => {
        strict_1.default.match(ai_core_1.CUSTOMER_AI_FALLBACK_TR, /standart form/i);
    });
    (0, node_test_1.it)('large job estimate remains non-binding in draft', () => {
        const { draft, assistantMessage } = (0, ai_core_1.buildCustomerDraft)({
            description: 'Geniş kapsamlı belirsiz tadilat',
            city: 'İzmir',
            district: 'Bornova',
            priceRangeText: '10.000 TL – 100.000 TL',
            largeUncertain: true,
        });
        strict_1.default.equal(draft.isBindingPrice, false);
        strict_1.default.equal(draft.discoveryRequired, true);
        strict_1.default.match(assistantMessage, /tahmin/i);
    });
    (0, node_test_1.it)('classify intent for cleaning', () => {
        const c = (0, ai_core_1.classifyCustomerIntent)('Ev temizliği lazım');
        strict_1.default.equal(c.category, 'Temizlik');
    });
});
(0, node_test_1.describe)('pilot core', () => {
    (0, node_test_1.it)('pilot readiness does not auto activate', () => {
        strict_1.default.equal((0, pilot_core_1.canAutoActivatePilot)(), false);
    });
    (0, node_test_1.it)('missing payment sandbox blocks readiness', () => {
        const r = (0, pilot_core_1.evaluatePilotReadinessChecks)({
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
        strict_1.default.equal(r.overall, 'blocked');
        strict_1.default.ok(r.checks.some((c) => c.checkId === 'payment' && c.status === 'blocked'));
    });
    (0, node_test_1.it)('unverified workflow evidence cannot produce a ready pilot', () => {
        const r = (0, pilot_core_1.evaluatePilotReadinessChecks)({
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
        strict_1.default.equal(r.overall, 'warning');
        strict_1.default.equal(r.warningCount, 5);
        strict_1.default.ok(r.checks.some((c) => c.checkId === 'payment' && c.status === 'not_tested'));
    });
    (0, node_test_1.it)('builds the pilot money funnel without counting cancelled jobs as leakage', () => {
        const summary = (0, pilot_core_1.buildPilotFunnelSummary)({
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
        strict_1.default.equal(summary.jobsRequested, 3);
        strict_1.default.equal(summary.jobsWithOffer, 2);
        strict_1.default.equal(summary.jobsAccepted, 1);
        strict_1.default.equal(summary.jobsPaid, 1);
        strict_1.default.equal(summary.jobsCompleted, 1);
        strict_1.default.equal(summary.activeWithoutOffer, 0);
        strict_1.default.equal(summary.completionPercent, 100);
    });
    (0, node_test_1.it)('counts mock-paid jobs even without a matching payments collection row', () => {
        const summary = (0, pilot_core_1.buildPilotFunnelSummary)({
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
        strict_1.default.equal(summary.jobsAccepted, 3);
        strict_1.default.equal(summary.jobsPaid, 2);
        strict_1.default.equal(summary.paymentPercent, 67);
    });
    (0, node_test_1.it)('scopes pilot funnel rows to one city so other cities cannot leak into the panel', () => {
        const scoped = (0, pilot_core_1.scopePilotRowsToCity)({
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
        }, 'izmir');
        strict_1.default.deepEqual(scoped.jobs.map((j) => j.id), ['j1', 'j2']);
        strict_1.default.deepEqual(scoped.offers.map((o) => o.id), ['o1']);
        strict_1.default.deepEqual(scoped.payments.map((p) => p.id), ['p2']);
    });
    (0, node_test_1.it)('measures first-offer latency and the oldest active job without an offer', () => {
        const minute = 60000;
        const summary = (0, pilot_core_1.buildPilotFunnelSummary)({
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
        strict_1.default.equal(summary.firstOfferMeasuredJobs, 2);
        strict_1.default.equal(summary.firstOfferMedianMinutes, 15);
        strict_1.default.equal(summary.firstOfferP90Minutes, 60);
        strict_1.default.equal(summary.activeWithoutOffer, 1);
        strict_1.default.equal(summary.oldestActiveWithoutOfferMinutes, 170);
    });
    (0, node_test_1.it)('accepts Firestore-like timestamps and never invents latency without evidence', () => {
        const summary = (0, pilot_core_1.buildPilotFunnelSummary)({
            nowMs: 500000,
            jobs: [
                { id: 'j1', status: 'open', createdAt: { seconds: 100, nanoseconds: 0 } },
                { id: 'j2', status: 'open' },
            ],
            offers: [
                { id: 'o1', jobId: 'j1', createdAt: { _seconds: 160, _nanoseconds: 0 } },
            ],
            payments: [],
        });
        strict_1.default.equal(summary.firstOfferMeasuredJobs, 1);
        strict_1.default.equal(summary.firstOfferMedianMinutes, 1);
        strict_1.default.equal(summary.firstOfferP90Minutes, 1);
        strict_1.default.equal(summary.oldestActiveWithoutOfferMinutes, 0);
    });
    (0, node_test_1.it)('orders the pilot concierge queue by oldest offerless job and caps it', () => {
        const minute = 60000;
        const queue = (0, pilot_core_1.buildPilotOfferRiskQueue)({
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
        strict_1.default.deepEqual(queue, [
            { jobId: 'oldest', ageMinutes: 90, category: 'Temizlik', district: 'Konak' },
            { jobId: 'newer', ageMinutes: 20, category: 'Elektrik', district: 'Bornova' },
        ]);
    });
});
