import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { fetchGa4Snapshot, fetchMetaAdsSnapshot, fetchMetaGraphWithRetry } from './growth_dashboard';

const originalMetaToken = process.env.META_ADS_READ_TOKEN;
const originalFetch = globalThis.fetch;

describe('CRM growth dashboard — GA4 + Meta Ads read-only snapshot', () => {
  beforeEach(() => {
    delete process.env.META_ADS_READ_TOKEN;
  });
  afterEach(() => {
    if (originalMetaToken != null) process.env.META_ADS_READ_TOKEN = originalMetaToken;
    else delete process.env.META_ADS_READ_TOKEN;
    globalThis.fetch = originalFetch;
  });

  it('Meta Ads: is not configured (config_missing, not failed) when the read token secret is absent', async () => {
    const result = await fetchMetaAdsSnapshot(7);
    assert.equal(result.status, 'config_missing');
    assert.equal(result.reason, 'meta_ads_read_token_not_configured');
  });

  it('Meta Ads: reports a real zero state (not an error) when the account has no campaigns in the window', async () => {
    process.env.META_ADS_READ_TOKEN = 'fake-token';
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ data: [] }), { status: 200 })) as typeof fetch;

    const result = await fetchMetaAdsSnapshot(7);
    assert.equal(result.status, 'ok');
    assert.equal(result.spend, 0);
    assert.equal(result.impressions, 0);
  });

  it('Meta Ads: results counts only JobCreated-matching actions, not every action type', async () => {
    process.env.META_ADS_READ_TOKEN = 'fake-token';
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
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
        }),
        { status: 200 },
      )) as typeof fetch;

    const result = await fetchMetaAdsSnapshot(7);
    assert.equal(result.status, 'ok');
    assert.equal(result.spend, 12.5);
    assert.equal(result.results, 3);
    assert.equal(result.actionsBreakdown?.length, 3);
  });

  // The exact body Meta returned on 2026-12-14 08:00 (trimmed): HTTP 400 with
  // Graph error code 2, and — misleadingly — is_transient:false.
  const transientBody = JSON.stringify({
    error: { message: 'Service temporarily unavailable', code: 2, type: 'OAuthException', is_transient: false },
  });

  it('Meta Graph: a transient failure (HTTP 400 + code 2) is retried and the later good answer is used', async () => {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      return calls < 3
        ? new Response(transientBody, { status: 400 })
        : new Response(JSON.stringify({ data: [{ spend: '239.46' }] }), { status: 200 });
    }) as typeof fetch;

    const res = await fetchMetaGraphWithRetry('https://graph.facebook.test/x', [0, 0]);
    assert.equal(res.status, 200);
    assert.equal(calls, 3);
    assert.equal(((await res.json()) as { data: Array<{ spend: string }> }).data[0].spend, '239.46');
  });

  it('Meta Graph: gives up after the configured retries and hands back the last failure with a readable body', async () => {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      return new Response(transientBody, { status: 400 });
    }) as typeof fetch;

    const res = await fetchMetaGraphWithRetry('https://graph.facebook.test/x', [0, 0]);
    assert.equal(res.status, 400);
    assert.equal(calls, 3);
    assert.match(await res.text(), /Service temporarily unavailable/);
  });

  it('Meta Graph: a network error is retried, then rethrown once the retries are used up', async () => {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      throw new Error('socket hang up');
    }) as typeof fetch;

    await assert.rejects(fetchMetaGraphWithRetry('https://graph.facebook.test/x', [0]), /socket hang up/);
    assert.equal(calls, 2);
  });

  it('Meta Ads: a real 400 (expired token) is NOT retried — one call, reported as http_400', async () => {
    process.env.META_ADS_READ_TOKEN = 'fake-token';
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      return new Response(
        JSON.stringify({ error: { message: 'Error validating access token', code: 190, type: 'OAuthException' } }),
        { status: 400 },
      );
    }) as typeof fetch;

    const result = await fetchMetaAdsSnapshot(1);
    assert.equal(result.status, 'failed');
    assert.equal(result.reason, 'http_400');
    assert.equal(calls, 1);
  });

  it('Meta Ads: the snapshot itself rides out one transient failure (real 2 s wait) instead of losing the day', async () => {
    process.env.META_ADS_READ_TOKEN = 'fake-token';
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      return calls === 1
        ? new Response(transientBody, { status: 400 })
        : new Response(JSON.stringify({ data: [{ spend: '239.46', impressions: '4225' }] }), { status: 200 });
    }) as typeof fetch;

    const result = await fetchMetaAdsSnapshot(1);
    assert.equal(result.status, 'ok');
    assert.equal(result.spend, 239.46);
    assert.equal(calls, 2);
  });

  it('GA4: never throws — a missing/unauthorized service account surfaces as a graceful status, not an exception', async () => {
    const result = await fetchGa4Snapshot(7);
    assert.ok(['ok', 'config_missing', 'failed'].includes(result.status));
  });
});
