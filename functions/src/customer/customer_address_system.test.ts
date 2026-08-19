import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_CORPORATE_ADDRESS_LIMIT,
  DEFAULT_INDIVIDUAL_ADDRESS_LIMIT,
  normalizeAddressKey,
} from './customer_address_system';

describe('customer_address_system limits', () => {
  it('exposes individual limit 10', () => {
    assert.equal(DEFAULT_INDIVIDUAL_ADDRESS_LIMIT, 10);
  });

  it('exposes corporate limit 25', () => {
    assert.equal(DEFAULT_CORPORATE_ADDRESS_LIMIT, 25);
  });
});

describe('normalizeAddressKey duplicate detection', () => {
  it('regression: two different addresses in the same neighborhood do not collide', () => {
    // Client never populates `street` — keying on it (old behavior) collapsed
    // every address in the same city/district/neighborhood onto one key and
    // falsely rejected a second, genuinely different address as a duplicate.
    const home = normalizeAddressKey({
      city: 'İzmir',
      district: 'Konak',
      neighborhood: 'Alsancak',
      fullAddress: 'Kıbrıs Şehitleri Cad. No:12 Daire:5',
    });
    const office = normalizeAddressKey({
      city: 'İzmir',
      district: 'Konak',
      neighborhood: 'Alsancak',
      fullAddress: 'Test Sokak No:5',
    });
    assert.notEqual(home, office);
  });

  it('still catches a true duplicate (same full address text)', () => {
    const first = normalizeAddressKey({
      city: 'İzmir',
      district: 'Konak',
      neighborhood: 'Alsancak',
      fullAddress: 'Kıbrıs Şehitleri Cad. No:12 Daire:5',
    });
    const second = normalizeAddressKey({
      city: '  İzmir ',
      district: ' Konak',
      neighborhood: 'Alsancak ',
      fullAddress: ' Kıbrıs Şehitleri Cad. No:12 Daire:5 ',
    });
    assert.equal(first, second);
  });
});
