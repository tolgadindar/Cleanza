"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const provider_match_helpers_1 = require("./provider_match_helpers");
(0, node_test_1.default)('isActiveProvider: an approved provider that never set isActive stays active (regression: live provider-not-approved false rejection)', () => {
    // Reproduces the exact production diagnostic: providerStatus='approved',
    // status='approved', isActive=undefined (field never set). The old code
    // (`parseTruthy(provider.isActive) === false`) treated "missing" the same
    // as "explicitly false" and rejected every provider that predates this
    // field — blocking all real offer submissions.
    const result = (0, provider_match_helpers_1.isActiveProvider)({
        uid: 'p1',
        providerStatus: 'approved',
        status: 'approved',
        isProviderApproved: true,
    });
    strict_1.default.equal(result, true);
});
(0, node_test_1.default)('isActiveProvider: explicit isActive=false still deactivates', () => {
    const result = (0, provider_match_helpers_1.isActiveProvider)({
        uid: 'p1',
        providerStatus: 'approved',
        isProviderApproved: true,
        isActive: false,
    });
    strict_1.default.equal(result, false);
});
(0, node_test_1.default)('isActiveProvider: status=suspended still deactivates regardless of isActive', () => {
    const result = (0, provider_match_helpers_1.isActiveProvider)({
        uid: 'p1',
        providerStatus: 'approved',
        isProviderApproved: true,
        status: 'suspended',
        isActive: true,
    });
    strict_1.default.equal(result, false);
});
(0, node_test_1.default)('isActiveProvider: explicit isActive=true stays active', () => {
    const result = (0, provider_match_helpers_1.isActiveProvider)({
        uid: 'p1',
        providerStatus: 'approved',
        isProviderApproved: true,
        isActive: true,
    });
    strict_1.default.equal(result, true);
});
(0, node_test_1.default)('isEligibleNormalProvider: full live-production shape (approved, documents/interview confirmed, isActive unset) is eligible', () => {
    const result = (0, provider_match_helpers_1.isEligibleNormalProvider)({
        uid: 'p1',
        providerStatus: 'approved',
        isProviderApproved: true,
        interviewCompleted: true,
        documentsApproved: true,
    });
    strict_1.default.equal(result, true);
});
