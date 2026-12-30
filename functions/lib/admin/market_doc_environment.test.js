"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const market_location_management_1 = require("./market_location_management");
const market_location_policy_1 = require("./market_location_policy");
const live = { ...(0, market_location_policy_1.defaultCitySettings)('İzmir'), normalJobs: true };
const fixture = { ...(0, market_location_policy_1.defaultCitySettings)('İzmir', 'sandbox'), testRunId: 'run_1' };
(0, node_test_1.default)('a test customer follows the live opening of a place when the request asks for it', () => {
    strict_1.default.equal((0, market_location_management_1.marketDocForEnvironment)(live, { environment: 'sandbox', sandboxReadsLiveMarket: true }), live);
});
(0, node_test_1.default)('elsewhere the test environment still does not see live settings', () => {
    strict_1.default.equal((0, market_location_management_1.marketDocForEnvironment)(live, { environment: 'sandbox' }), null);
});
(0, node_test_1.default)('a real customer never sees test settings', () => {
    for (const sandboxReadsLiveMarket of [true, false]) {
        strict_1.default.equal((0, market_location_management_1.marketDocForEnvironment)(fixture, { environment: 'live', sandboxReadsLiveMarket }), null);
        strict_1.default.equal((0, market_location_management_1.marketDocForEnvironment)(live, { environment: 'live', sandboxReadsLiveMarket }), live);
    }
});
(0, node_test_1.default)('settings of another test run are not used', () => {
    const params = { environment: 'sandbox', sandboxReadsLiveMarket: true };
    strict_1.default.equal((0, market_location_management_1.marketDocForEnvironment)(fixture, { ...params, testRunId: 'run_1' }), fixture);
    strict_1.default.equal((0, market_location_management_1.marketDocForEnvironment)(fixture, { ...params, testRunId: 'run_2' }), null);
});
