"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const growth_dashboard_1 = require("./growth_dashboard");
const originalMetaToken = process.env.META_ADS_READ_TOKEN;
const originalFetch = globalThis.fetch;
(0, node_test_1.describe)('CRM growth dashboard — GA4 + Meta Ads read-only snapshot', () => {
    (0, node_test_1.beforeEach)(() => {
        delete process.env.META_ADS_READ_TOKEN;
    });
    (0, node_test_1.afterEach)(() => {
        if (originalMetaToken != null)
            process.env.META_ADS_READ_TOKEN = originalMetaToken;
        else
            delete process.env.META_ADS_READ_TOKEN;
        globalThis.fetch = originalFetch;
    });
    (0, node_test_1.it)('Meta Ads: is not configured (config_missing, not failed) when the read token secret is absent', async () => {
        const result = await (0, growth_dashboard_1.fetchMetaAdsSnapshot)(7);
        strict_1.default.equal(result.status, 'config_missing');
        strict_1.default.equal(result.reason, 'meta_ads_read_token_not_configured');
    });
    (0, node_test_1.it)('Meta Ads: reports a real zero state (not an error) when the account has no campaigns in the window', async () => {
        process.env.META_ADS_READ_TOKEN = 'fake-token';
        globalThis.fetch = (async () => new Response(JSON.stringify({ data: [] }), { status: 200 }));
        const result = await (0, growth_dashboard_1.fetchMetaAdsSnapshot)(7);
        strict_1.default.equal(result.status, 'ok');
        strict_1.default.equal(result.spend, 0);
        strict_1.default.equal(result.impressions, 0);
    });
    (0, node_test_1.it)('Meta Ads: results counts only JobCreated-matching actions, not every action type', async () => {
        process.env.META_ADS_READ_TOKEN = 'fake-token';
        globalThis.fetch = (async () => new Response(JSON.stringify({
            data: [
                {
                    spend: '12.50',
                    impressions: '1000',
                    clicks: '20',
                    reach: '800',
                    actions: [
                        // Decoys: real traffic/engagement actions that must NOT be
                        // folded into `results` — see the 2026-10-26 red-team note
                        // in growth_dashboard.ts about double-counting.
                        { action_type: 'link_click', value: '20' },
                        { action_type: 'page_engagement', value: '15' },
                        // The actual JobCreated custom conversion — Meta reports it
                        // with the event name folded into the action_type string,
                        // matched case-insensitively by substring (see the
                        // `includes('jobcreated')` filter in growth_dashboard.ts).
                        { action_type: 'offsite_conversion.custom.JobCreated', value: '3' },
                    ],
                },
            ],
        }), { status: 200 }));
        const result = await (0, growth_dashboard_1.fetchMetaAdsSnapshot)(7);
        strict_1.default.equal(result.status, 'ok');
        strict_1.default.equal(result.spend, 12.5);
        strict_1.default.equal(result.results, 3);
        strict_1.default.equal(result.actionsBreakdown?.length, 3);
    });
    (0, node_test_1.it)('GA4: never throws — a missing/unauthorized service account surfaces as a graceful status, not an exception', async () => {
        const result = await (0, growth_dashboard_1.fetchGa4Snapshot)(7);
        strict_1.default.ok(['ok', 'config_missing', 'failed'].includes(result.status));
    });
});
