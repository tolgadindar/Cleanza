import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  assertIyzicoConfigured,
  assertIyzicoEnvironmentForRecord,
  IYZICO_LIVE_BASE_URL,
  IYZICO_SANDBOX_BASE_URL,
  type IyzicoConfig,
} from './iyzico_config';

function config(overrides: Partial<IyzicoConfig>): IyzicoConfig {
  return {
    apiKey: 'key',
    secretKey: 'secret',
    baseUrl: IYZICO_SANDBOX_BASE_URL,
    callbackUrl: 'https://example.com/cb',
    environment: 'sandbox',
    ...overrides,
  };
}

describe('P0: assertIyzicoConfigured — going live must be a deliberate, consistent pair, never a silent default', () => {
  it('accepts a fully valid sandbox config (the untouched default)', () => {
    assert.doesNotThrow(() => assertIyzicoConfigured(config({})));
  });

  it('accepts a fully valid live config once both baseUrl and environment are deliberately set together', () => {
    assert.doesNotThrow(() =>
      assertIyzicoConfigured(
        config({ baseUrl: IYZICO_LIVE_BASE_URL, environment: 'live' }),
      ),
    );
  });

  it('rejects a mismatched pair — live baseUrl with sandbox flag', () => {
    assert.throws(() =>
      assertIyzicoConfigured(
        config({ baseUrl: IYZICO_LIVE_BASE_URL, environment: 'sandbox' }),
      ),
    );
  });

  it('rejects a mismatched pair — sandbox baseUrl with live flag', () => {
    assert.throws(() =>
      assertIyzicoConfigured(
        config({ baseUrl: IYZICO_SANDBOX_BASE_URL, environment: 'live' }),
      ),
    );
  });

  it('rejects missing credentials even with a valid live pair', () => {
    assert.throws(() =>
      assertIyzicoConfigured(
        config({ baseUrl: IYZICO_LIVE_BASE_URL, environment: 'live', apiKey: '' }),
      ),
    );
    assert.throws(() =>
      assertIyzicoConfigured(
        config({ baseUrl: IYZICO_LIVE_BASE_URL, environment: 'live', secretKey: '' }),
      ),
    );
  });

  it('rejects an unrecognized baseUrl entirely', () => {
    assert.throws(() =>
      assertIyzicoConfigured(config({ baseUrl: 'https://not-iyzipay.example.com' })),
    );
  });
});

describe('P0: payment data and deployed iyzico environment cannot cross', () => {
  it('accepts sandbox only for isolated test records', () => {
    assert.equal(assertIyzicoEnvironmentForRecord(config({}), true), 'sandbox');
    assert.throws(() =>
      assertIyzicoEnvironmentForRecord(
        config({baseUrl: IYZICO_LIVE_BASE_URL, environment: 'live'}),
        true,
      ),
    );
  });

  it('accepts live only for production records and rejects stored mismatch', () => {
    const live = config({baseUrl: IYZICO_LIVE_BASE_URL, environment: 'live'});
    assert.equal(assertIyzicoEnvironmentForRecord(live, false, 'live'), 'live');
    assert.throws(() => assertIyzicoEnvironmentForRecord(config({}), false));
    assert.throws(() => assertIyzicoEnvironmentForRecord(live, false, 'sandbox'));
  });
});
