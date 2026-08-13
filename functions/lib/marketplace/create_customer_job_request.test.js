"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const create_customer_job_request_1 = require("./create_customer_job_request");
const { isCustomerUser } = create_customer_job_request_1.__createCustomerJobRequestTestHelpers;
(0, node_test_1.describe)('isCustomerUser', () => {
    (0, node_test_1.it)('accepts a real customer profile via userType/isCustomer/roles', () => {
        strict_1.default.equal(isCustomerUser({ userType: 'customer' }), true);
        strict_1.default.equal(isCustomerUser({ isCustomer: true }), true);
        strict_1.default.equal(isCustomerUser({ roles: ['customer'] }), true);
    });
    (0, node_test_1.it)('rejects a plain provider profile', () => {
        strict_1.default.equal(isCustomerUser({ userType: 'provider' }), false);
    });
    (0, node_test_1.it)('accepts a verified SuperTest account currently switched to the customer persona', () => {
        strict_1.default.equal(isCustomerUser({
            userType: 'provider',
            isTestAccount: true,
            isSuperTestAccount: true,
            activeTestPersona: 'customer',
        }), true);
        strict_1.default.equal(isCustomerUser({
            userType: 'provider',
            isTestAccount: true,
            isSuperTestAccount: true,
            activeTestPersona: 'corporate_requester',
        }), true);
    });
    (0, node_test_1.it)('rejects the customer persona override without server-verified test markers (regression: client isTestData alone must never be trusted)', () => {
        strict_1.default.equal(isCustomerUser({
            userType: 'provider',
            isTestAccount: true,
            isSuperTestAccount: false,
            activeTestPersona: 'customer',
        }), false);
        strict_1.default.equal(isCustomerUser({
            userType: 'provider',
            activeTestPersona: 'customer',
        }), false);
    });
    (0, node_test_1.it)('rejects a SuperTest account switched to a non-customer persona', () => {
        strict_1.default.equal(isCustomerUser({
            userType: 'provider',
            isTestAccount: true,
            isSuperTestAccount: true,
            activeTestPersona: 'discovery_operator',
        }), false);
    });
});
