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
});
