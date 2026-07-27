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
