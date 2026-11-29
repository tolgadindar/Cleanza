"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const daily_growth_report_1 = require("./daily_growth_report");
(0, node_test_1.default)('formatDailyGrowthReport flags spend-with-zero-results as an anomaly', () => {
    const { body } = (0, daily_growth_report_1.formatDailyGrowthReport)('04.11.2026', { status: 'ok', sessions: 10, totalUsers: 8, customerFunnel: [], providerFunnel: [] }, { status: 'ok', spend: 50, impressions: 1000, clicks: 20, reach: 800, results: 0 }, { status: 'ok', activeCampaignCount: 1, nonDirectResponseCampaigns: [] });
    strict_1.default.match(body, /UYARI: Harcama var ama hiç iş oluşturma sonucu yok/);
});
(0, node_test_1.default)('formatDailyGrowthReport does not flag spend when results are present', () => {
    const { body } = (0, daily_growth_report_1.formatDailyGrowthReport)('04.11.2026', { status: 'ok', sessions: 10, totalUsers: 8, customerFunnel: [], providerFunnel: [] }, { status: 'ok', spend: 50, impressions: 1000, clicks: 20, reach: 800, results: 3 }, { status: 'ok', activeCampaignCount: 1, nonDirectResponseCampaigns: [] });
    strict_1.default.doesNotMatch(body, /UYARI: Harcama var ama hiç iş oluşturma sonucu yok/);
});
(0, node_test_1.default)('formatDailyGrowthReport surfaces non-direct-response campaigns by name and objective', () => {
    const { body } = (0, daily_growth_report_1.formatDailyGrowthReport)('04.11.2026', { status: 'ok', sessions: 0, totalUsers: 0, customerFunnel: [], providerFunnel: [] }, { status: 'config_missing', reason: 'meta_ads_read_token_not_configured' }, {
        status: 'ok',
        activeCampaignCount: 2,
        nonDirectResponseCampaigns: [{ name: 'Marka Bilinirliği Kampanyası', objective: 'OUTCOME_AWARENESS' }],
    });
    strict_1.default.match(body, /UYARI: 1 aktif kampanya doğrudan-tepki kuralına aykırı/);
    strict_1.default.match(body, /Marka Bilinirliği Kampanyası.*OUTCOME_AWARENESS/);
});
(0, node_test_1.default)('formatDailyGrowthReport reports config_missing and failed states without throwing', () => {
    const { body } = (0, daily_growth_report_1.formatDailyGrowthReport)('04.11.2026', { status: 'failed', reason: 'exception' }, { status: 'failed', reason: 'http_403' }, { status: 'failed', reason: 'http_403' });
    strict_1.default.match(body, /Veri alınamadı \(exception\)/);
    strict_1.default.match(body, /Veri alınamadı \(http_403\)/);
    strict_1.default.match(body, /Denetlenemedi \(http_403\)/);
});
(0, node_test_1.default)('formatDailyGrowthReport always notes Google Ads is not yet included', () => {
    const { body } = (0, daily_growth_report_1.formatDailyGrowthReport)('04.11.2026', { status: 'ok', sessions: 0, totalUsers: 0, customerFunnel: [], providerFunnel: [] }, { status: 'ok', spend: 0, impressions: 0, clicks: 0, reach: 0, results: 0 }, { status: 'ok', activeCampaignCount: 0, nonDirectResponseCampaigns: [] });
    strict_1.default.match(body, /GOOGLE ADS\n {2}Bu rapora henüz dahil değil/);
});
