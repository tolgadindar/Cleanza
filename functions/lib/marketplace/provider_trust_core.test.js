"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const provider_trust_core_1 = require("./provider_trust_core");
(0, node_test_1.describe)('provider trust core', () => {
    (0, node_test_1.it)('does not inflate new provider score', () => {
        const result = (0, provider_trust_core_1.calculateTrustScore)([]);
        strict_1.default.ok(result.trustScore <= 62);
        strict_1.default.equal(result.minimumSampleApplied, true);
    });
    (0, node_test_1.it)('dedupes events by eventKey', () => {
        const now = new Date();
        const events = (0, provider_trust_core_1.dedupeEvents)([
            { eventType: 'job_completed_clean', eventKey: 'a', occurredAt: now },
            { eventType: 'job_completed_clean', eventKey: 'a', occurredAt: now },
        ]);
        strict_1.default.equal(events.length, 1);
    });
    (0, node_test_1.it)('penalizes provider cancellation not customer cancellation', () => {
        const now = new Date();
        const provider = (0, provider_trust_core_1.calculateTrustScore)([
            { eventType: 'provider_cancellation', eventKey: 'p1', occurredAt: now },
            { eventType: 'job_completed_clean', eventKey: 'j1', occurredAt: now },
            { eventType: 'job_completed_clean', eventKey: 'j2', occurredAt: now },
            { eventType: 'job_completed_clean', eventKey: 'j3', occurredAt: now },
            { eventType: 'job_completed_clean', eventKey: 'j4', occurredAt: now },
            { eventType: 'job_completed_clean', eventKey: 'j5', occurredAt: now },
        ]);
        const customer = (0, provider_trust_core_1.calculateTrustScore)([
            { eventType: 'customer_cancellation', eventKey: 'c1', occurredAt: now },
            { eventType: 'job_completed_clean', eventKey: 'j1', occurredAt: now },
            { eventType: 'job_completed_clean', eventKey: 'j2', occurredAt: now },
            { eventType: 'job_completed_clean', eventKey: 'j3', occurredAt: now },
            { eventType: 'job_completed_clean', eventKey: 'j4', occurredAt: now },
            { eventType: 'job_completed_clean', eventKey: 'j5', occurredAt: now },
        ]);
        strict_1.default.ok(provider.trustScore < customer.trustScore);
    });
    (0, node_test_1.it)('treats upheld and rejected complaints differently', () => {
        const now = new Date();
        const base = [
            { eventType: 'job_completed_clean', eventKey: 'j1', occurredAt: now },
            { eventType: 'job_completed_clean', eventKey: 'j2', occurredAt: now },
            { eventType: 'job_completed_clean', eventKey: 'j3', occurredAt: now },
            { eventType: 'job_completed_clean', eventKey: 'j4', occurredAt: now },
            { eventType: 'job_completed_clean', eventKey: 'j5', occurredAt: now },
        ];
        const upheld = (0, provider_trust_core_1.calculateTrustScore)([...base, { eventType: 'complaint_upheld', eventKey: 'cu1', occurredAt: now }]);
        const rejected = (0, provider_trust_core_1.calculateTrustScore)([...base, { eventType: 'complaint_rejected', eventKey: 'cr1', occurredAt: now }]);
        strict_1.default.ok(upheld.trustScore < rejected.trustScore);
    });
    (0, node_test_1.it)('applies safety override to critical risk', () => {
        const now = new Date();
        const result = (0, provider_trust_core_1.calculateTrustScore)([
            { eventType: 'fraud_signal', eventKey: 'f1', occurredAt: now, riskOverride: 'critical' },
        ]);
        strict_1.default.equal(result.riskLevel, 'critical');
    });
    (0, node_test_1.it)('maps trust levels from score', () => {
        strict_1.default.equal((0, provider_trust_core_1.trustLevelFromScore)(20), 'restricted');
        strict_1.default.equal((0, provider_trust_core_1.trustLevelFromScore)(40), 'probation');
        strict_1.default.equal((0, provider_trust_core_1.trustLevelFromScore)(60), 'standard');
        strict_1.default.equal((0, provider_trust_core_1.trustLevelFromScore)(75), 'trusted');
        strict_1.default.equal((0, provider_trust_core_1.trustLevelFromScore)(90), 'elite');
    });
    (0, node_test_1.it)('blocks self-rating and duplicate rating', () => {
        strict_1.default.equal((0, provider_trust_core_1.validateCustomerRatingAttempt)({
            jobStatus: 'completed',
            jobCustomerId: 'c1',
            raterId: 'p1',
            providerIdOnJob: 'p1',
            existingRatingKeys: [],
            ratingKey: 'job1',
        }).ok, false);
        strict_1.default.equal((0, provider_trust_core_1.validateCustomerRatingAttempt)({
            jobStatus: 'completed',
            jobCustomerId: 'c1',
            raterId: 'c1',
            providerIdOnJob: 'p1',
            existingRatingKeys: ['job1'],
            ratingKey: 'job1',
        }).ok, false);
    });
    (0, node_test_1.it)('customer badges hide internal risk', () => {
        const badges = (0, provider_trust_core_1.customerTrustBadges)({
            trustLevel: 'restricted',
            trustScore: 10,
            customerRatingCount: 10,
            customerRatingAverage: 4.8,
            documentsValid: true,
            identityVerified: true,
            academyCompletionRate: 1,
            completedJobCount: 20,
            ustaTier: 'rozetli',
        });
        strict_1.default.ok(!badges.some((b) => b.includes('risk')));
        strict_1.default.ok(badges.includes('Kimliği doğrulandı'));
        strict_1.default.ok(badges.includes('Rozetli Usta'));
    });
});
