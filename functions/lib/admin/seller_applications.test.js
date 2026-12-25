"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const seller_applications_1 = require("./seller_applications");
(0, node_test_1.it)('records who called and who received a product commitment without rewriting the first touch', () => {
    const now = new Date('2026-12-22T09:00:00Z');
    strict_1.default.deepEqual((0, seller_applications_1.sellerContactPatch)('contacted', {}, 'staff1', now), {
        contactedAt: now, contactedBy: 'staff1',
    });
    strict_1.default.deepEqual((0, seller_applications_1.sellerContactPatch)('contacted', { contactedAt: now }, 'staff2', now), {});
    strict_1.default.deepEqual((0, seller_applications_1.sellerContactPatch)('product_promised', { contactedAt: now }, 'staff2', now), {
        productPromisedAt: now, productPromisedBy: 'staff2',
    });
    strict_1.default.deepEqual((0, seller_applications_1.sellerContactPatch)('product_promised', {
        contactedAt: now, productPromisedAt: now,
    }, 'staff3', now), {});
});
(0, node_test_1.it)('does not accept a commitment before contact or let CRM mark a product published', () => {
    strict_1.default.throws(() => (0, seller_applications_1.sellerContactPatch)('product_promised', {}, 'staff1', new Date()), { code: 'failed-precondition' });
    strict_1.default.throws(() => (0, seller_applications_1.sellerContactPatch)('first_published', {}, 'staff1', new Date()), { code: 'invalid-argument' });
});
