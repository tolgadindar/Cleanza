import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { isSmsConfigured, sendSmsNotification } from './sms_provider';

const ENV_KEYS = ['SMS_PROVIDER', 'SMS_API_KEY', 'SMS_API_SECRET', 'SMS_SENDER'] as const;
const originalEnv: Record<string, string | undefined> = {};
const originalFetch = globalThis.fetch;

function setEnv(values: Partial<Record<(typeof ENV_KEYS)[number], string>>) {
  for (const key of ENV_KEYS) {
    if (values[key] != null) process.env[key] = values[key];
    else delete process.env[key];
  }
}

describe('P0: real Netgsm SMS send — registration OTP and notifications depend on this actually reaching a carrier', () => {
  beforeEach(() => {
    for (const key of ENV_KEYS) originalEnv[key] = process.env[key];
  });
  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (originalEnv[key] != null) process.env[key] = originalEnv[key];
      else delete process.env[key];
    }
    globalThis.fetch = originalFetch;
  });

  it('is not configured (config_missing, not failed) when secrets are absent', async () => {
    setEnv({});
    assert.equal(isSmsConfigured(), false);
    const result = await sendSmsNotification({ toPhone: '+905551234567', message: 'test' });
    assert.equal(result.status, 'config_missing');
  });

  it('treats a non-netgsm provider as not configured rather than guessing an integration', async () => {
    setEnv({ SMS_PROVIDER: 'some_other_provider', SMS_API_KEY: 'k', SMS_API_SECRET: 's', SMS_SENDER: 'CLEANZA' });
    const result = await sendSmsNotification({ toPhone: '+905551234567', message: 'test' });
    assert.equal(result.status, 'config_missing');
  });

  it('uses Netgsm REST v2 OTP with Basic Auth and the domestic phone format', async () => {
    setEnv({ SMS_PROVIDER: 'netgsm', SMS_API_KEY: 'user1', SMS_API_SECRET: 'pass1', SMS_SENDER: 'CLEANZA' });
    let calledUrl = '';
    let calledInit: RequestInit | undefined;
    globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
      calledUrl = String(input);
      calledInit = init;
      return { text: async () => '{"code":"00","jobid":"123456789"}' } as Response;
    }) as typeof fetch;

    const result = await sendSmsNotification({ toPhone: '+905551234567', message: 'kod: 111111' });
    assert.equal(result.status, 'sent');
    assert.equal(calledUrl, 'https://api.netgsm.com.tr/sms/rest/v2/otp');
    assert.equal(calledInit?.method, 'POST');
    assert.deepEqual(calledInit?.headers, {
      Authorization: `Basic ${Buffer.from('user1:pass1').toString('base64')}`,
      'Content-Type': 'application/json',
    });
    assert.deepEqual(JSON.parse(String(calledInit?.body)), {
      msgheader: 'CLEANZA',
      msg: 'kod: 111111',
      no: '5551234567',
    });
  });

  it('reports failed with the Netgsm error code on a rejected response (e.g. bad credentials)', async () => {
    setEnv({ SMS_PROVIDER: 'netgsm', SMS_API_KEY: 'bad', SMS_API_SECRET: 'bad', SMS_SENDER: 'CLEANZA' });
    globalThis.fetch = (async () => ({ text: async () => '{"code":"30","description":"invalid credentials"}' }) as Response) as typeof fetch;

    const result = await sendSmsNotification({ toPhone: '+905551234567', message: 'test' });
    assert.equal(result.status, 'failed');
    assert.equal(result.errorCode, 'netgsm_30');
  });

  it('reports failed (not throwing) on a network error', async () => {
    setEnv({ SMS_PROVIDER: 'netgsm', SMS_API_KEY: 'k', SMS_API_SECRET: 's', SMS_SENDER: 'CLEANZA' });
    globalThis.fetch = (async () => {
      throw new Error('ECONNRESET');
    }) as typeof fetch;

    const result = await sendSmsNotification({ toPhone: '+905551234567', message: 'test' });
    assert.equal(result.status, 'failed');
    assert.equal(result.errorCode, 'netgsm_network_error');
  });
});
