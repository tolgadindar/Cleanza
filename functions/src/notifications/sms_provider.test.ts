import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { checkNetgsmAccess, isSmsConfigured, sendInfoSmsBatch, sendSmsNotification } from './sms_provider';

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

  it('an information text goes to everyone in one request on the normal route, not the OTP route', async () => {
    setEnv({ SMS_PROVIDER: 'netgsm', SMS_API_KEY: 'user1', SMS_API_SECRET: 'pass1', SMS_SENDER: 'CLEANZA' });
    const calls: { url: string; body: unknown }[] = [];
    globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
      calls.push({ url: String(input), body: JSON.parse(String(init?.body)) });
      return { text: async () => '{"code":"00","jobid":"99"}' } as Response;
    }) as typeof fetch;
    const result = await sendInfoSmsBatch({ toPhones: ['+905551234567', '+905321112233'], message: 'bilgi' });
    assert.deepEqual(result, { status: 'sent', jobId: '99' });
    assert.deepEqual(calls, [
      {
        url: 'https://api.netgsm.com.tr/sms/rest/v2/send',
        body: {
          msgheader: 'CLEANZA',
          iysfilter: '0',
          messages: [
            { msg: 'bilgi', no: '5551234567' },
            { msg: 'bilgi', no: '5321112233' },
          ],
        },
      },
    ]);
  });

  it('a refusal is told apart from an unclear answer, which may have gone out', async () => {
    setEnv({ SMS_PROVIDER: 'netgsm', SMS_API_KEY: 'k', SMS_API_SECRET: 's', SMS_SENDER: 'CLEANZA' });
    const send = () => sendInfoSmsBatch({ toPhones: ['+905551234567'], message: 'x' });
    globalThis.fetch = (async () => ({ text: async () => '{"code":"30"}' }) as Response) as typeof fetch;
    assert.deepEqual([(await send()).status, (await send()).errorCode], ['refused', 'netgsm_30']);
    globalThis.fetch = (async () => ({ text: async () => '<html>Bad gateway</html>' }) as Response) as typeof fetch;
    assert.equal((await send()).status, 'unknown');
    globalThis.fetch = (async () => {
      throw new Error('timeout');
    }) as typeof fetch;
    assert.equal((await send()).status, 'unknown');
  });

  it('the access check only reads the sender names', async () => {
    setEnv({ SMS_PROVIDER: 'netgsm', SMS_API_KEY: 'k', SMS_API_SECRET: 's', SMS_SENDER: 'CLEANZA' });
    let url = '';
    let method: string | undefined;
    globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
      url = String(input);
      method = init?.method;
      return { text: async () => '{"code":"00","msgheaders":["CLEANZA"]}' } as Response;
    }) as typeof fetch;
    assert.deepEqual(await checkNetgsmAccess(), { ok: true, code: '00', senderFound: true });
    assert.deepEqual([url, method], ['https://api.netgsm.com.tr/sms/rest/v2/msgheader', undefined]);
    globalThis.fetch = (async () => ({ text: async () => '{"code":"30"}' }) as Response) as typeof fetch;
    assert.deepEqual(await checkNetgsmAccess(), { ok: false, code: '30', senderFound: false });
  });
});
