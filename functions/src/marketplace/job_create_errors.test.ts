import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  throwJobCreateError,
  type JobCreateClientErrorDetails,
} from './job_create_errors';

describe('throwJobCreateError client sanitization', () => {
  it('exposes only reasonCode and message to the client', () => {
    try {
      throwJobCreateError('failed-precondition', {
        reasonCode: 'super_test_run_mismatch',
        message:
          'Aktif test oturumu güncellendi. Bilgileriniz korundu; lütfen tekrar deneyin.',
        city: 'İzmir',
        district: 'Konak',
        neighborhood: 'Kestelli',
        categoryId: 'renovation',
        serviceName: 'Banyo Tadilatı',
        debug: {
          uid: 'should-not-reach-client',
          email: 'cleanza.supertest@cleanza.com.tr',
          fullAddress: 'secret street',
        },
      });
      assert.fail('expected throw');
    } catch (err: unknown) {
      const e = err as {
        code?: string;
        message?: string;
        details?: JobCreateClientErrorDetails & Record<string, unknown>;
      };
      assert.equal(e.code, 'failed-precondition');
      assert.match(e.message ?? '', /Aktif test oturumu güncellendi/);
      assert.deepEqual(Object.keys(e.details ?? {}).sort(), [
        'message',
        'reasonCode',
      ]);
      assert.equal(e.details?.reasonCode, 'super_test_run_mismatch');
      assert.equal(e.details?.city, undefined);
      assert.equal(e.details?.debug, undefined);
      assert.equal(e.details?.neighborhood, undefined);
    }
  });
});
