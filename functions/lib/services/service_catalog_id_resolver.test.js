"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const assert_1 = __importDefault(require("assert"));
const service_catalog_id_resolver_1 = require("./service_catalog_id_resolver");
function run() {
    assert_1.default.strictEqual((0, service_catalog_id_resolver_1.resolveCanonicalServiceId)('demolition'), 'kirim_sokum');
    assert_1.default.strictEqual((0, service_catalog_id_resolver_1.resolveCanonicalServiceId)('removal'), 'moloz_nakliye');
    assert_1.default.deepStrictEqual((0, service_catalog_id_resolver_1.normalizeRequirementList)(['demolition,removal']), ['kirim_sokum', 'moloz_nakliye']);
    assert_1.default.ok(!(0, service_catalog_id_resolver_1.displayNameTr)('demolition').toLowerCase().includes('demolition'));
    assert_1.default.ok((0, service_catalog_id_resolver_1.displayNameTr)('demolition').includes('Kırım'));
    assert_1.default.ok((0, service_catalog_id_resolver_1.displayNameTr)('removal').includes('Moloz'));
    console.log('service_catalog_id_resolver tests passed');
}
run();
