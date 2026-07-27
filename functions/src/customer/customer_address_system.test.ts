import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_CORPORATE_ADDRESS_LIMIT,
  DEFAULT_INDIVIDUAL_ADDRESS_LIMIT,
} from './customer_address_system';

describe('customer_address_system limits', () => {
  it('exposes individual limit 10', () => {
    assert.equal(DEFAULT_INDIVIDUAL_ADDRESS_LIMIT, 10);
  });

  it('exposes corporate limit 25', () => {
    assert.equal(DEFAULT_CORPORATE_ADDRESS_LIMIT, 25);
  });
});
