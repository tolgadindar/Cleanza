/**
 * Phase 04: discovery travel step order contract.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isDiscoveryAdvanceAllowed,
  isDiscoveryAdvanceIdempotent,
} from './discovery_workflow_order';

describe('discovery workflow order', () => {
  it('allows depart from paid_assigned', () => {
    assert.equal(
      isDiscoveryAdvanceAllowed('on_the_way', 'discovery_paid_assigned'),
      true,
    );
  });

  it('allows arrive only from on_the_way', () => {
    assert.equal(
      isDiscoveryAdvanceAllowed('arrived', 'discovery_operator_on_the_way'),
      true,
    );
    assert.equal(
      isDiscoveryAdvanceAllowed('arrived', 'discovery_paid_assigned'),
      false,
    );
  });

  it('allows start only from arrived', () => {
    assert.equal(
      isDiscoveryAdvanceAllowed('started', 'discovery_operator_arrived'),
      true,
    );
    assert.equal(
      isDiscoveryAdvanceAllowed('started', 'discovery_operator_on_the_way'),
      false,
    );
  });

  it('denies out-of-order after report / workplan decision', () => {
    for (const step of ['on_the_way', 'arrived', 'started'] as const) {
      assert.equal(
        isDiscoveryAdvanceAllowed(step, 'workplan_waiting_first_job_approval'),
        false,
        step,
      );
      assert.equal(
        isDiscoveryAdvanceAllowed(step, 'execution_model_selection_pending'),
        false,
        step,
      );
    }
  });

  it('treats already-at-target as idempotent', () => {
    assert.equal(
      isDiscoveryAdvanceIdempotent(
        'on_the_way',
        'discovery_operator_on_the_way',
      ),
      true,
    );
    assert.equal(
      isDiscoveryAdvanceAllowed('on_the_way', 'discovery_operator_on_the_way'),
      true,
    );
  });
});
