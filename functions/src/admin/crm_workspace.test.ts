import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  CRM_CASE_TYPES,
  deterministicAgentPick,
  routeCaseQueue,
  sanitizeCrmProjection,
} from './crm_workspace';

describe('crm_workspace routing', () => {
  it('routes emergency to emergency_dispatch', () => {
    assert.equal(routeCaseQueue('emergency', 'normal'), 'emergency_dispatch');
  });

  it('routes payment questions to payment_support', () => {
    assert.equal(routeCaseQueue('payment_question', 'normal'), 'payment_support');
  });

  it('routes disputes to disputes queue', () => {
    assert.equal(routeCaseQueue('dispute', 'high'), 'disputes');
  });

  it('deterministic agent pick is stable for same seed', () => {
    const agents = [
      { id: 'agent_b', workload: 1 },
      { id: 'agent_a', workload: 1 },
      { id: 'agent_c', workload: 3 },
    ];
    const first = deterministicAgentPick('customer_support', agents, 'CS-2026-000001:complaint');
    const second = deterministicAgentPick('customer_support', agents, 'CS-2026-000001:complaint');
    assert.equal(first, second);
    assert.ok(first === 'agent_a' || first === 'agent_b');
  });
});

describe('crm_workspace sanitization', () => {
  it('strips private finance fields from projections', () => {
    const out = sanitizeCrmProjection({
      displayName: 'Test Usta',
      subMerchantKey: 'secret-key',
      taxNumber: '1234567890',
      iban: 'TR000000000000000000000000',
    });
    assert.equal(out.displayName, 'Test Usta');
    assert.equal('subMerchantKey' in out, false);
    assert.equal('taxNumber' in out, false);
    assert.equal('iban' in out, false);
  });
});

describe('crm_workspace case types', () => {
  it('includes required support case types', () => {
    for (const type of ['customer_request', 'dispute', 'emergency', 'refund_request']) {
      assert.equal(CRM_CASE_TYPES.includes(type as typeof CRM_CASE_TYPES[number]), true);
    }
  });
});
