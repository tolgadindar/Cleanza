import assert from 'node:assert/strict';
import test from 'node:test';
import { formatDailyGrowthReport } from './daily_growth_report';

test('formatDailyGrowthReport flags spend-with-zero-results as an anomaly', () => {
  const { body } = formatDailyGrowthReport(
    '04.11.2026',
    { status: 'ok', sessions: 10, totalUsers: 8, customerFunnel: [], providerFunnel: [] },
    { status: 'ok', spend: 50, impressions: 1000, clicks: 20, reach: 800, results: 0 },
    { status: 'ok', activeCampaignCount: 1, nonDirectResponseCampaigns: [] },
  );
  assert.match(body, /UYARI: Harcama var ama hiç iş oluşturma sonucu yok/);
});

test('formatDailyGrowthReport does not flag spend when results are present', () => {
  const { body } = formatDailyGrowthReport(
    '04.11.2026',
    { status: 'ok', sessions: 10, totalUsers: 8, customerFunnel: [], providerFunnel: [] },
    { status: 'ok', spend: 50, impressions: 1000, clicks: 20, reach: 800, results: 3 },
    { status: 'ok', activeCampaignCount: 1, nonDirectResponseCampaigns: [] },
  );
  assert.doesNotMatch(body, /UYARI: Harcama var ama hiç iş oluşturma sonucu yok/);
});

test('formatDailyGrowthReport surfaces non-direct-response campaigns by name and objective', () => {
  const { body } = formatDailyGrowthReport(
    '04.11.2026',
    { status: 'ok', sessions: 0, totalUsers: 0, customerFunnel: [], providerFunnel: [] },
    { status: 'config_missing', reason: 'meta_ads_read_token_not_configured' },
    {
      status: 'ok',
      activeCampaignCount: 2,
      nonDirectResponseCampaigns: [{ name: 'Marka Bilinirliği Kampanyası', objective: 'OUTCOME_AWARENESS' }],
    },
  );
  assert.match(body, /UYARI: 1 aktif kampanya doğrudan-tepki kuralına aykırı/);
  assert.match(body, /Marka Bilinirliği Kampanyası.*OUTCOME_AWARENESS/);
});

test('formatDailyGrowthReport reports config_missing and failed states without throwing', () => {
  const { body } = formatDailyGrowthReport(
    '04.11.2026',
    { status: 'failed', reason: 'exception' },
    { status: 'failed', reason: 'http_403' },
    { status: 'failed', reason: 'http_403' },
  );
  assert.match(body, /Veri alınamadı \(exception\)/);
  assert.match(body, /Veri alınamadı \(http_403\)/);
  assert.match(body, /Denetlenemedi \(http_403\)/);
});

test('formatDailyGrowthReport always notes Google Ads is not yet included', () => {
  const { body } = formatDailyGrowthReport(
    '04.11.2026',
    { status: 'ok', sessions: 0, totalUsers: 0, customerFunnel: [], providerFunnel: [] },
    { status: 'ok', spend: 0, impressions: 0, clicks: 0, reach: 0, results: 0 },
    { status: 'ok', activeCampaignCount: 0, nonDirectResponseCampaigns: [] },
  );
  assert.match(body, /GOOGLE ADS\n {2}Bu rapora henüz dahil değil/);
});
