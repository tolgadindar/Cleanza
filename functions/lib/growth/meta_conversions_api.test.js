"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const https_1 = require("firebase-functions/v2/https");
const meta_conversions_api_1 = require("./meta_conversions_api");
const originalToken = process.env.META_CAPI_ACCESS_TOKEN;
const originalFetch = globalThis.fetch;
function fakeRequest(data) {
    return {
        data,
        rawRequest: { ip: '1.2.3.4', headers: { 'user-agent': 'test-agent' } },
    };
}
(0, node_test_1.describe)('Meta Conversions API — server-side corroboration of the browser Pixel', () => {
    (0, node_test_1.beforeEach)(() => {
        delete process.env.META_CAPI_ACCESS_TOKEN;
    });
    (0, node_test_1.afterEach)(() => {
        if (originalToken != null)
            process.env.META_CAPI_ACCESS_TOKEN = originalToken;
        else
            delete process.env.META_CAPI_ACCESS_TOKEN;
        globalThis.fetch = originalFetch;
    });
    (0, node_test_1.it)('is not configured (config_missing, not failed) when the access token secret is absent', async () => {
        const result = await (0, meta_conversions_api_1.sendMetaCapiEvent)({
            eventName: 'JobCreated',
            eventId: 'evt_1',
            eventSourceUrl: null,
            fbp: null,
            fbc: null,
            clientIp: null,
            clientUserAgent: null,
        });
        strict_1.default.equal(result.status, 'config_missing');
    });
    (0, node_test_1.it)('rejects an event name outside the allowlist before ever reading the token', async () => {
        await strict_1.default.rejects(() => (0, meta_conversions_api_1.trackMetaServerEventHandler)(fakeRequest({ eventName: 'PageView', eventId: 'evt_1' })), (error) => error instanceof https_1.HttpsError && error.code === 'invalid-argument');
    });
    (0, node_test_1.it)('rejects a missing eventId — dedup against the browser Pixel is the whole point', async () => {
        await strict_1.default.rejects(() => (0, meta_conversions_api_1.trackMetaServerEventHandler)(fakeRequest({ eventName: 'JobCreated' })), (error) => error instanceof https_1.HttpsError && error.code === 'invalid-argument');
    });
    (0, node_test_1.it)('sends the same event_id it was given, for Meta-side dedup against the Pixel hit', async () => {
        process.env.META_CAPI_ACCESS_TOKEN = 'fake-token';
        const captured = {};
        globalThis.fetch = (async (url, init) => {
            captured.body = JSON.parse(String(init?.body));
            return new Response(JSON.stringify({ events_received: 1 }), { status: 200 });
        });
        const result = await (0, meta_conversions_api_1.sendMetaCapiEvent)({
            eventName: 'JobCreated',
            eventId: 'evt_abc',
            eventSourceUrl: 'https://www.cleanza.com.tr/',
            fbp: 'fb.1.123',
            fbc: null,
            clientIp: '1.2.3.4',
            clientUserAgent: 'test-agent',
        });
        strict_1.default.equal(result.status, 'sent');
        const events = captured.body?.data ?? [];
        strict_1.default.equal(events[0]?.event_id, 'evt_abc');
        strict_1.default.equal(events[0]?.event_name, 'JobCreated');
    });
    (0, node_test_1.it)('makes NO outbound Meta call when the client did not attest consent', async () => {
        process.env.META_CAPI_ACCESS_TOKEN = 'fake-token';
        let fetchCalls = 0;
        globalThis.fetch = (async () => {
            fetchCalls += 1;
            return new Response('{}', { status: 200 });
        });
        for (const data of [
            { eventName: 'JobCreated', eventId: 'evt_1' },
            { eventName: 'JobCreated', eventId: 'evt_1', consentGranted: false },
            { eventName: 'JobCreated', eventId: 'evt_1', consentGranted: 'true' },
        ]) {
            const result = await (0, meta_conversions_api_1.trackMetaServerEventHandler)(fakeRequest(data));
            strict_1.default.deepEqual(result, { status: 'consent_missing' });
        }
        strict_1.default.equal(fetchCalls, 0);
    });
    (0, node_test_1.it)('forwards the event, with a query-free event_source_url, once consent is attested', async () => {
        process.env.META_CAPI_ACCESS_TOKEN = 'fake-token';
        const captured = {};
        globalThis.fetch = (async (_url, init) => {
            captured.body = JSON.parse(String(init?.body));
            return new Response('{}', { status: 200 });
        });
        const result = await (0, meta_conversions_api_1.trackMetaServerEventHandler)(fakeRequest({
            eventName: 'JobCreated',
            eventId: 'evt_2',
            consentGranted: true,
            eventSourceUrl: 'https://www.cleanza.com.tr/?utm_source=meta&fbclid=ABC&gclid=XYZ#/guest-job-start?fbclid=Q',
        }));
        strict_1.default.deepEqual(result, { status: 'sent' });
        const url = String(captured.body?.data[0]?.event_source_url);
        strict_1.default.equal(url, 'https://www.cleanza.com.tr/#/guest-job-start');
        strict_1.default.doesNotMatch(url, /utm_|fbclid|gclid|\?/);
    });
    (0, node_test_1.describe)('sanitizeEventSourceUrl', () => {
        (0, node_test_1.it)('drops query strings and hash-route queries, keeps origin/path/hash route', () => {
            strict_1.default.equal((0, meta_conversions_api_1.sanitizeEventSourceUrl)('https://www.cleanza.com.tr/go/halletsin.html?utm_campaign=a&fbclid=1'), 'https://www.cleanza.com.tr/go/halletsin.html');
            strict_1.default.equal((0, meta_conversions_api_1.sanitizeEventSourceUrl)('https://cleanza-app-35ca2.web.app/#/provider-entry?gclid=z'), 'https://cleanza-app-35ca2.web.app/#/provider-entry');
        });
        (0, node_test_1.it)('returns null for empty, non-https or unparsable input', () => {
            strict_1.default.equal((0, meta_conversions_api_1.sanitizeEventSourceUrl)(null), null);
            strict_1.default.equal((0, meta_conversions_api_1.sanitizeEventSourceUrl)('http://www.cleanza.com.tr/?x=1'), null);
            strict_1.default.equal((0, meta_conversions_api_1.sanitizeEventSourceUrl)('not a url'), null);
        });
    });
});
