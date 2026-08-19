"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const customer_address_system_1 = require("./customer_address_system");
(0, node_test_1.describe)('customer_address_system limits', () => {
    (0, node_test_1.it)('exposes individual limit 10', () => {
        strict_1.default.equal(customer_address_system_1.DEFAULT_INDIVIDUAL_ADDRESS_LIMIT, 10);
    });
    (0, node_test_1.it)('exposes corporate limit 25', () => {
        strict_1.default.equal(customer_address_system_1.DEFAULT_CORPORATE_ADDRESS_LIMIT, 25);
    });
});
(0, node_test_1.describe)('normalizeAddressKey duplicate detection', () => {
    (0, node_test_1.it)('regression: two different addresses in the same neighborhood do not collide', () => {
        // Client never populates `street` — keying on it (old behavior) collapsed
        // every address in the same city/district/neighborhood onto one key and
        // falsely rejected a second, genuinely different address as a duplicate.
        const home = (0, customer_address_system_1.normalizeAddressKey)({
            city: 'İzmir',
            district: 'Konak',
            neighborhood: 'Alsancak',
            fullAddress: 'Kıbrıs Şehitleri Cad. No:12 Daire:5',
        });
        const office = (0, customer_address_system_1.normalizeAddressKey)({
            city: 'İzmir',
            district: 'Konak',
            neighborhood: 'Alsancak',
            fullAddress: 'Test Sokak No:5',
        });
        strict_1.default.notEqual(home, office);
    });
    (0, node_test_1.it)('still catches a true duplicate (same full address text)', () => {
        const first = (0, customer_address_system_1.normalizeAddressKey)({
            city: 'İzmir',
            district: 'Konak',
            neighborhood: 'Alsancak',
            fullAddress: 'Kıbrıs Şehitleri Cad. No:12 Daire:5',
        });
        const second = (0, customer_address_system_1.normalizeAddressKey)({
            city: '  İzmir ',
            district: ' Konak',
            neighborhood: 'Alsancak ',
            fullAddress: ' Kıbrıs Şehitleri Cad. No:12 Daire:5 ',
        });
        strict_1.default.equal(first, second);
    });
});
