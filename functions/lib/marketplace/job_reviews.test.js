"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const job_reviews_1 = require("./job_reviews");
const { REVIEWABLE_STATUSES, isValidRating, resolveReviewedProviderId } = job_reviews_1.__jobReviewsTestHelpers;
(0, node_test_1.describe)('job_reviews validation helpers (usta profili genişletmesi)', () => {
    (0, node_test_1.it)('REVIEWABLE_STATUSES only includes genuinely finished states, not cancellations', () => {
        strict_1.default.ok(REVIEWABLE_STATUSES.has('completed'));
        strict_1.default.ok(REVIEWABLE_STATUSES.has('project_completed'));
        strict_1.default.equal(REVIEWABLE_STATUSES.has('cancelled'), false);
        strict_1.default.equal(REVIEWABLE_STATUSES.has('customer_cancelled'), false);
        strict_1.default.equal(REVIEWABLE_STATUSES.has('rejected'), false);
    });
    (0, node_test_1.it)('isValidRating accepts only integers 1-5', () => {
        strict_1.default.equal(isValidRating(1), true);
        strict_1.default.equal(isValidRating(5), true);
        strict_1.default.equal(isValidRating(3), true);
        strict_1.default.equal(isValidRating(0), false);
        strict_1.default.equal(isValidRating(6), false);
        strict_1.default.equal(isValidRating(3.5), false);
        strict_1.default.equal(isValidRating('5'), true); // Number('5') coerces fine, matches callable's own Number(request.data?.rating)
        strict_1.default.equal(isValidRating('abc'), false);
        strict_1.default.equal(isValidRating(undefined), false);
        strict_1.default.equal(isValidRating(null), false);
    });
    (0, node_test_1.it)('resolveReviewedProviderId prefers acceptedProviderId, falls back through the same chain used elsewhere', () => {
        strict_1.default.equal(resolveReviewedProviderId({ acceptedProviderId: 'p1', assignedProviderId: 'p2', providerId: 'p3' }), 'p1');
        strict_1.default.equal(resolveReviewedProviderId({ assignedProviderId: 'p2', providerId: 'p3' }), 'p2');
        strict_1.default.equal(resolveReviewedProviderId({ providerId: 'p3' }), 'p3');
        strict_1.default.equal(resolveReviewedProviderId({}), '');
    });
});
