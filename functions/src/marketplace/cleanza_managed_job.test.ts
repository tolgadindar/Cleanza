import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isDispatchableJob } from '../admin/internal_team_dispatch';
import { cleanzaManagedJobPatch } from './create_customer_job_request';

describe('Cleanza Halletsin job', () => {
  it('hides the job from every provider feed', () => {
    const patch = cleanzaManagedJobPatch(true);
    assert.equal(patch.cleanzaManaged, true);
    assert.equal(patch.visibleToNormalProviders, false);
    assert.equal(patch.visibleToDiscoveryOperators, false);
  });

  it('changes nothing unless the flag is exactly true', () => {
    for (const value of [undefined, false, 'true', 1]) {
      assert.deepEqual(cleanzaManagedJobPatch(value), {});
    }
  });

  it('lets staff quote a managed discovery job, not an ordinary one', () => {
    assert.equal(isDispatchableJob({ cleanzaManaged: true, status: 'discovery_request_open' }), true);
    assert.equal(isDispatchableJob({ status: 'discovery_request_open' }), false);
    assert.equal(isDispatchableJob({ cleanzaManaged: true, status: 'payment_pending' }), false);
  });
});
