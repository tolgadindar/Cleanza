import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { HttpsError } from 'firebase-functions/v2/https';
import {
  sanitizeEventSourceUrl,
  sendMetaCapiEvent,
  trackMetaServerEventHandler,
} from './meta_conversions_api';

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

  it('makes NO outbound Meta call when the client did not attest consent', async () => {
    process.env.META_CAPI_ACCESS_TOKEN = 'fake-token';
    let fetchCalls = 0;
    globalThis.fetch = (async () => {
      fetchCalls += 1;
      return new Response('{}', { status: 200 });
    }) as typeof fetch;

    for (const data of [
      { eventName: 'JobCreated', eventId: 'evt_1' },
      { eventName: 'JobCreated', eventId: 'evt_1', consentGranted: false },
      { eventName: 'JobCreated', eventId: 'evt_1', consentGranted: 'true' },
    ]) {
      const result = await trackMetaServerEventHandler(fakeRequest(data));
      assert.deepEqual(result, { status: 'consent_missing' });
    }
    assert.equal(fetchCalls, 0);
  });

  it('forwards the event, with a query-free event_source_url, once consent is attested', async () => {
    process.env.META_CAPI_ACCESS_TOKEN = 'fake-token';
    const captured: { body?: { data: Array<Record<string, unknown>> } } = {};
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      captured.body = JSON.parse(String(init?.body));
      return new Response('{}', { status: 200 });
    }) as typeof fetch;

    const result = await trackMetaServerEventHandler(
      fakeRequest({
        eventName: 'JobCreated',
        eventId: 'evt_2',
        consentGranted: true,
        eventSourceUrl: 'https://www.cleanza.com.tr/?utm_source=meta&fbclid=ABC&gclid=XYZ#/guest-job-start?fbclid=Q',
      }),
    );
    assert.deepEqual(result, { status: 'sent' });
    const url = String(captured.body?.data[0]?.event_source_url);
    assert.equal(url, 'https://www.cleanza.com.tr/#/guest-job-start');
    assert.doesNotMatch(url, /utm_|fbclid|gclid|\?/);
  });

  describe('sanitizeEventSourceUrl', () => {
    it('drops query strings and hash-route queries, keeps origin/path/hash route', () => {
      assert.equal(
        sanitizeEventSourceUrl('https://www.cleanza.com.tr/go/halletsin.html?utm_campaign=a&fbclid=1'),
        'https://www.cleanza.com.tr/go/halletsin.html',
      );
      assert.equal(
        sanitizeEventSourceUrl('https://cleanza-app-35ca2.web.app/#/provider-entry?gclid=z'),
        'https://cleanza-app-35ca2.web.app/#/provider-entry',
      );
    });
    it('returns null for empty, non-https or unparsable input', () => {
      assert.equal(sanitizeEventSourceUrl(null), null);
      assert.equal(sanitizeEventSourceUrl('http://www.cleanza.com.tr/?x=1'), null);
      assert.equal(sanitizeEventSourceUrl('not a url'), null);
    });
  });
});
