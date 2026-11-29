import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { HttpsError } from 'firebase-functions/v2/https';
import { sendMetaCapiEvent, trackMetaServerEventHandler } from './meta_conversions_api';

const originalToken = process.env.META_CAPI_ACCESS_TOKEN;
const originalFetch = globalThis.fetch;

function fakeRequest(data: Record<string, unknown>) {
  return {
    data,
    rawRequest: { ip: '1.2.3.4', headers: { 'user-agent': 'test-agent' } },
  } as unknown as Parameters<typeof trackMetaServerEventHandler>[0];
}

describe('Meta Conversions API — server-side corroboration of the browser Pixel', () => {
  beforeEach(() => {
    delete process.env.META_CAPI_ACCESS_TOKEN;
  });
  afterEach(() => {
    if (originalToken != null) process.env.META_CAPI_ACCESS_TOKEN = originalToken;
    else delete process.env.META_CAPI_ACCESS_TOKEN;
    globalThis.fetch = originalFetch;
  });

  it('is not configured (config_missing, not failed) when the access token secret is absent', async () => {
    const result = await sendMetaCapiEvent({
      eventName: 'JobCreated',
      eventId: 'evt_1',
      eventSourceUrl: null,
      fbp: null,
      fbc: null,
      clientIp: null,
      clientUserAgent: null,
    });
    assert.equal(result.status, 'config_missing');
  });

  it('rejects an event name outside the allowlist before ever reading the token', async () => {
    await assert.rejects(
      () => trackMetaServerEventHandler(fakeRequest({ eventName: 'PageView', eventId: 'evt_1' })),
      (error: unknown) => error instanceof HttpsError && error.code === 'invalid-argument',
    );
  });

  it('rejects a missing eventId — dedup against the browser Pixel is the whole point', async () => {
    await assert.rejects(
      () => trackMetaServerEventHandler(fakeRequest({ eventName: 'JobCreated' })),
      (error: unknown) => error instanceof HttpsError && error.code === 'invalid-argument',
    );
  });

  it('sends the same event_id it was given, for Meta-side dedup against the Pixel hit', async () => {
    process.env.META_CAPI_ACCESS_TOKEN = 'fake-token';
    const captured: { body?: { data: Array<Record<string, unknown>> } } = {};
    globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
      captured.body = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ events_received: 1 }), { status: 200 });
    }) as typeof fetch;

    const result = await sendMetaCapiEvent({
      eventName: 'JobCreated',
      eventId: 'evt_abc',
      eventSourceUrl: 'https://www.cleanza.com.tr/',
      fbp: 'fb.1.123',
      fbc: null,
      clientIp: '1.2.3.4',
      clientUserAgent: 'test-agent',
    });

    assert.equal(result.status, 'sent');
    const events = captured.body?.data ?? [];
    assert.equal(events[0]?.event_id, 'evt_abc');
    assert.equal(events[0]?.event_name, 'JobCreated');
  });
});
