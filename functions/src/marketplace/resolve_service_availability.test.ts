import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { requiresDiscoveryForJob } from './discovery_rules';
import { resolveServiceAvailability } from './resolve_service_availability';

describe('resolveServiceAvailability discovery requests', () => {
  it('treats boya / badana category label as discovery-capable', () => {
    assert.equal(
      requiresDiscoveryForJob({
        categoryId: 'boya_badana',
        categoryName: 'Boya / Badana',
        serviceName: 'Dekoratif Boya',
      }),
      true,
    );
  });

  it('allows discovery create with zero matched operators', async () => {
    const result = await resolveServiceAvailability({
      city: 'İzmir',
      district: 'Konak',
      categoryId: 'boya_badana',
      categoryName: 'Boya / Badana',
      serviceName: 'Dekoratif Boya',
      requiresDiscoveryHint: true,
      skipMarketCheck: true,
      loadApprovedProviders: async () => [],
    });

    assert.equal(result.available, true);
    assert.equal(result.requiresDiscovery, true);
    assert.equal(result.matchedProviderCount, 0);
    assert.equal(result.reasonCode, 'available');
  });

  it('never returns available=false with reasonCode available', async () => {
    const result = await resolveServiceAvailability({
      city: 'İzmir',
      district: 'Konak',
      categoryId: 'electric',
      categoryName: 'Elektrik',
      serviceName: 'Arıza',
      requiresDiscoveryHint: false,
      skipMarketCheck: true,
      loadApprovedProviders: async () => [],
    });

    if (!result.available) {
      assert.notEqual(result.reasonCode, 'available');
    }
  });

  it('sandbox bypass allows normal job with zero providers', async () => {
    const result = await resolveServiceAvailability({
      city: 'İzmir',
      district: 'Konak',
      categoryId: 'temizlik',
      categoryName: 'Temizlik',
      serviceName: 'Ev Temizliği',
      requiresDiscoveryHint: false,
      skipMarketCheck: true,
      sandboxAvailabilityBypass: true,
      loadApprovedProviders: async () => [],
    });

    assert.equal(result.available, true);
    assert.equal(result.reasonCode, 'available');
    assert.equal(result.matchedProviderCount, 0);
  });

  it('admin categoryOverrides=true bypasses zero-provider unavailability', async () => {
    const result = await resolveServiceAvailability({
      city: 'İzmir',
      district: 'Konak',
      categoryId: 'cilingir',
      categoryName: 'Çilingir',
      requiresDiscoveryHint: false,
      skipMarketCheck: true,
      categoryOverrides: { cilingir: true },
      loadApprovedProviders: async () => [],
    });

    assert.equal(result.available, true);
    assert.equal(result.reasonCode, 'available');
    assert.equal(result.matchedProviderCount, 0);
  });

  it('admin categoryOverrides=false forces unavailable even with real providers', async () => {
    const result = await resolveServiceAvailability({
      city: 'İzmir',
      district: 'Konak',
      categoryId: 'cilingir',
      categoryName: 'Çilingir',
      requiresDiscoveryHint: false,
      skipMarketCheck: true,
      categoryOverrides: { cilingir: false },
      loadApprovedProviders: async () => [
        {
          uid: 'provider-1',
          providerStatus: 'approved',
          isProviderApproved: true,
          normalJobRoles: ['normal'],
          serviceAreas: [{ city: 'İzmir', district: 'Konak' }],
          services: ['cilingir'],
        } as never,
      ],
    });

    assert.equal(result.available, false);
    assert.equal(result.reasonCode, 'no_provider');
  });

  it('no categoryOverrides entry preserves old automatic behavior (zero providers => unavailable)', async () => {
    const result = await resolveServiceAvailability({
      city: 'İzmir',
      district: 'Konak',
      categoryId: 'cilingir',
      categoryName: 'Çilingir',
      requiresDiscoveryHint: false,
      skipMarketCheck: true,
      categoryOverrides: { su_aritma: true },
      loadApprovedProviders: async () => [],
    });

    assert.equal(result.available, false);
    assert.equal(result.reasonCode, 'no_provider');
  });
});
