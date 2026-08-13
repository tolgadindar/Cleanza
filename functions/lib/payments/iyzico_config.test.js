"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const iyzico_config_1 = require("./iyzico_config");
function config(overrides) {
    return {
        apiKey: 'key',
        secretKey: 'secret',
        baseUrl: iyzico_config_1.IYZICO_SANDBOX_BASE_URL,
        callbackUrl: 'https://example.com/cb',
        environment: 'sandbox',
        ...overrides,
    };
}
(0, node_test_1.describe)('P0: assertIyzicoConfigured — going live must be a deliberate, consistent pair, never a silent default', () => {
    (0, node_test_1.it)('accepts a fully valid sandbox config (the untouched default)', () => {
        strict_1.default.doesNotThrow(() => (0, iyzico_config_1.assertIyzicoConfigured)(config({})));
    });
    (0, node_test_1.it)('accepts a fully valid live config once both baseUrl and environment are deliberately set together', () => {
        strict_1.default.doesNotThrow(() => (0, iyzico_config_1.assertIyzicoConfigured)(config({ baseUrl: iyzico_config_1.IYZICO_LIVE_BASE_URL, environment: 'live' })));
    });
    (0, node_test_1.it)('rejects a mismatched pair — live baseUrl with sandbox flag', () => {
        strict_1.default.throws(() => (0, iyzico_config_1.assertIyzicoConfigured)(config({ baseUrl: iyzico_config_1.IYZICO_LIVE_BASE_URL, environment: 'sandbox' })));
    });
    (0, node_test_1.it)('rejects a mismatched pair — sandbox baseUrl with live flag', () => {
        strict_1.default.throws(() => (0, iyzico_config_1.assertIyzicoConfigured)(config({ baseUrl: iyzico_config_1.IYZICO_SANDBOX_BASE_URL, environment: 'live' })));
    });
    (0, node_test_1.it)('rejects missing credentials even with a valid live pair', () => {
        strict_1.default.throws(() => (0, iyzico_config_1.assertIyzicoConfigured)(config({ baseUrl: iyzico_config_1.IYZICO_LIVE_BASE_URL, environment: 'live', apiKey: '' })));
        strict_1.default.throws(() => (0, iyzico_config_1.assertIyzicoConfigured)(config({ baseUrl: iyzico_config_1.IYZICO_LIVE_BASE_URL, environment: 'live', secretKey: '' })));
    });
    (0, node_test_1.it)('rejects an unrecognized baseUrl entirely', () => {
        strict_1.default.throws(() => (0, iyzico_config_1.assertIyzicoConfigured)(config({ baseUrl: 'https://not-iyzipay.example.com' })));
    });
});
(0, node_test_1.describe)('P0: payment data and deployed iyzico environment cannot cross', () => {
    (0, node_test_1.it)('accepts sandbox only for isolated test records', () => {
        strict_1.default.equal((0, iyzico_config_1.assertIyzicoEnvironmentForRecord)(config({}), true), 'sandbox');
        strict_1.default.throws(() => (0, iyzico_config_1.assertIyzicoEnvironmentForRecord)(config({ baseUrl: iyzico_config_1.IYZICO_LIVE_BASE_URL, environment: 'live' }), true));
    });
    (0, node_test_1.it)('accepts live only for production records and rejects stored mismatch', () => {
        const live = config({ baseUrl: iyzico_config_1.IYZICO_LIVE_BASE_URL, environment: 'live' });
        strict_1.default.equal((0, iyzico_config_1.assertIyzicoEnvironmentForRecord)(live, false, 'live'), 'live');
        strict_1.default.throws(() => (0, iyzico_config_1.assertIyzicoEnvironmentForRecord)(config({}), false));
        strict_1.default.throws(() => (0, iyzico_config_1.assertIyzicoEnvironmentForRecord)(live, false, 'sandbox'));
    });
});
