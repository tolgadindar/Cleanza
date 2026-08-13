import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { __createCustomerJobRequestTestHelpers } from './create_customer_job_request';

const { isCustomerUser } = __createCustomerJobRequestTestHelpers;

describe('isCustomerUser', () => {
  it('accepts a real customer profile via userType/isCustomer/roles', () => {
    assert.equal(isCustomerUser({ userType: 'customer' }), true);
    assert.equal(isCustomerUser({ isCustomer: true }), true);
    assert.equal(isCustomerUser({ roles: ['customer'] }), true);
  });

  it('rejects a plain provider profile', () => {
    assert.equal(isCustomerUser({ userType: 'provider' }), false);
  });

  it('accepts a verified SuperTest account currently switched to the customer persona', () => {
    assert.equal(
      isCustomerUser({
        userType: 'provider',
        isTestAccount: true,
        isSuperTestAccount: true,
        activeTestPersona: 'customer',
      }),
      true,
    );
    assert.equal(
      isCustomerUser({
        userType: 'provider',
        isTestAccount: true,
        isSuperTestAccount: true,
        activeTestPersona: 'corporate_requester',
      }),
      true,
    );
  });

  it('rejects the customer persona override without server-verified test markers (regression: client isTestData alone must never be trusted)', () => {
    assert.equal(
      isCustomerUser({
        userType: 'provider',
        isTestAccount: true,
        isSuperTestAccount: false,
        activeTestPersona: 'customer',
      }),
      false,
    );
    assert.equal(
      isCustomerUser({
        userType: 'provider',
        activeTestPersona: 'customer',
      }),
      false,
    );
  });

  it('rejects a SuperTest account switched to a non-customer persona', () => {
    assert.equal(
      isCustomerUser({
        userType: 'provider',
        isTestAccount: true,
        isSuperTestAccount: true,
        activeTestPersona: 'discovery_operator',
      }),
      false,
    );
  });
});
