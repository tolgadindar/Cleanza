"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const abuse_rate_limit_1 = require("./abuse_rate_limit");
(0, node_test_1.default)('sensitive actions have documented rate limits', () => {
    const actions = [
        'sendPlatformMessage',
        'reportPlatformMessage',
        'blockPlatformParticipant',
        'saveCustomerPriceEstimate',
        'searchMarketplaceProviders',
        'claimVerifiedPhone',
        'createCustomerJobRequest',
        'submitProviderOffer',
    ];
    for (const action of actions) {
        const limit = abuse_rate_limit_1.RATE_LIMITS[action];
        strict_1.default.ok(limit.maxAttempts > 0, action);
        strict_1.default.ok(limit.windowSeconds > 0, action);
    }
});
