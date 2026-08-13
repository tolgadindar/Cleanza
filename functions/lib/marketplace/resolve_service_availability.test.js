"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const discovery_rules_1 = require("./discovery_rules");
const resolve_service_availability_1 = require("./resolve_service_availability");
(0, node_test_1.describe)('resolveServiceAvailability discovery requests', () => {
    (0, node_test_1.it)('treats boya / badana category label as discovery-capable', () => {
        strict_1.default.equal((0, discovery_rules_1.requiresDiscoveryForJob)({
            categoryId: 'boya_badana',
            categoryName: 'Boya / Badana',
            serviceName: 'Dekoratif Boya',
        }), true);
    });
    (0, node_test_1.it)('allows discovery create with zero matched operators', async () => {
        const result = await (0, resolve_service_availability_1.resolveServiceAvailability)({
            city: 'İzmir',
            district: 'Konak',
            categoryId: 'boya_badana',
            categoryName: 'Boya / Badana',
            serviceName: 'Dekoratif Boya',
            requiresDiscoveryHint: true,
            skipMarketCheck: true,
            loadApprovedProviders: async () => [],
        });
        strict_1.default.equal(result.available, true);
        strict_1.default.equal(result.requiresDiscovery, true);
        strict_1.default.equal(result.matchedProviderCount, 0);
        strict_1.default.equal(result.reasonCode, 'available');
    });
    (0, node_test_1.it)('never returns available=false with reasonCode available', async () => {
        const result = await (0, resolve_service_availability_1.resolveServiceAvailability)({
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
            strict_1.default.notEqual(result.reasonCode, 'available');
        }
    });
    (0, node_test_1.it)('sandbox bypass allows normal job with zero providers', async () => {
        const result = await (0, resolve_service_availability_1.resolveServiceAvailability)({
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
        strict_1.default.equal(result.available, true);
        strict_1.default.equal(result.reasonCode, 'available');
        strict_1.default.equal(result.matchedProviderCount, 0);
    });
    (0, node_test_1.it)('admin categoryOverrides=true bypasses zero-provider unavailability', async () => {
        const result = await (0, resolve_service_availability_1.resolveServiceAvailability)({
            city: 'İzmir',
            district: 'Konak',
            categoryId: 'cilingir',
            categoryName: 'Çilingir',
            requiresDiscoveryHint: false,
            skipMarketCheck: true,
            categoryOverrides: { cilingir: true },
            loadApprovedProviders: async () => [],
        });
        strict_1.default.equal(result.available, true);
        strict_1.default.equal(result.reasonCode, 'available');
        strict_1.default.equal(result.matchedProviderCount, 0);
    });
    (0, node_test_1.it)('admin categoryOverrides=false forces unavailable even with real providers', async () => {
        const result = await (0, resolve_service_availability_1.resolveServiceAvailability)({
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
                },
            ],
        });
        strict_1.default.equal(result.available, false);
        strict_1.default.equal(result.reasonCode, 'no_provider');
    });
    (0, node_test_1.it)('no categoryOverrides entry preserves old automatic behavior (zero providers => unavailable)', async () => {
        const result = await (0, resolve_service_availability_1.resolveServiceAvailability)({
            city: 'İzmir',
            district: 'Konak',
            categoryId: 'cilingir',
            categoryName: 'Çilingir',
            requiresDiscoveryHint: false,
            skipMarketCheck: true,
            categoryOverrides: { su_aritma: true },
            loadApprovedProviders: async () => [],
        });
        strict_1.default.equal(result.available, false);
        strict_1.default.equal(result.reasonCode, 'no_provider');
    });
});
