"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const admin = __importStar(require("firebase-admin"));
const create_customer_job_request_1 = require("./create_customer_job_request");
const { isCustomerUser, removeUndefinedDeep } = create_customer_job_request_1.__createCustomerJobRequestTestHelpers;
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
(0, node_test_1.it)('removeUndefinedDeep keeps server timestamps, so the job gets a real createdAt', () => {
    const createdAt = admin.firestore.FieldValue.serverTimestamp();
    const scheduledDate = admin.firestore.Timestamp.fromMillis(0);
    const cleaned = removeUndefinedDeep({
        createdAt,
        scheduledDate,
        title: 'Raf',
        note: undefined,
        media: [{ url: 'a', width: null }, undefined],
    });
    strict_1.default.equal(cleaned.createdAt, createdAt);
    strict_1.default.equal(cleaned.scheduledDate, scheduledDate);
    strict_1.default.deepEqual(cleaned.media, [{ url: 'a' }]);
    strict_1.default.equal('note' in cleaned, false);
});
