import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  resolveCustomerJobCreateSandboxContext,
  simpleTestLegalRunId,
} from './customer_job_create_sandbox_context';

describe('resolveCustomerJobCreateSandboxContext', () => {
  it('simple test account uses sandbox legal context without super test isolation', () => {
    const ctx = resolveCustomerJobCreateSandboxContext(
      {
        isTestAccount: true,
        isSuperTestAccount: false,
        createdFor: 'cleanza_simple_test',
        testRunId: 'manual_flow_role_testing',
      },
      'uid_customer_test',
      {},
    );
    assert.equal(ctx.userIsSuperTest, false);
    assert.equal(ctx.isSuperTestIsolation, false);
    assert.equal(ctx.legalIsTestData, true);
    assert.equal(ctx.legalTestRunId, simpleTestLegalRunId('uid_customer_test'));
    assert.equal(ctx.sandboxEnvironment, 'sandbox');
    assert.equal(ctx.markJobAsSandboxData, true);
    assert.equal(ctx.superTestAvailabilityBypass, false);
    assert.equal(ctx.sandboxAvailabilityBypass, true);
  });

  it('super test account with payload isolation enables run checks', () => {
    const ctx = resolveCustomerJobCreateSandboxContext(
      {
        isTestAccount: true,
        isSuperTestAccount: true,
        activeSuperTestRunId: 'run_abc',
      },
      'uid_super',
      { isTestData: true, testRunId: 'run_abc' },
    );
    assert.equal(ctx.isSuperTestIsolation, true);
    assert.equal(ctx.legalIsTestData, true);
    assert.equal(ctx.legalTestRunId, 'run_abc');
    assert.equal(ctx.superTestAvailabilityBypass, true);
    assert.equal(ctx.sandboxAvailabilityBypass, true);
    assert.equal(ctx.jobSandboxTestRunId, 'run_abc');
  });

  it('production customer has live environment and no sandbox legal', () => {
    const ctx = resolveCustomerJobCreateSandboxContext(
      { isTestAccount: false, isSuperTestAccount: false },
      'uid_prod',
      {},
    );
    assert.equal(ctx.legalIsTestData, false);
    assert.equal(ctx.sandboxEnvironment, 'live');
    assert.equal(ctx.markJobAsSandboxData, false);
    assert.equal(ctx.sandboxAvailabilityBypass, false);
  });
});
