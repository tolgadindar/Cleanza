import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { submitCustomerSupportCaseHandler } from './customer_support_case';

describe('customer support case contract', () => {
  it('rejects unauthenticated submit', async () => {
    await assert.rejects(
      () =>
        submitCustomerSupportCaseHandler({
          auth: undefined,
          data: { subject: 'Test', description: 'Açıklama yeterince uzun' },
        } as never),
      /giriş gerekli/i,
    );
  });

  it('rejects short description', async () => {
    await assert.rejects(
      () =>
        submitCustomerSupportCaseHandler({
          auth: { uid: 'cust-1' },
          data: { subject: 'Konu', description: 'kısa' },
        } as never),
      /en az 10 karakter/i,
    );
  });
});
