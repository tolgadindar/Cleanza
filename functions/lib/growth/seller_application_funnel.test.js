"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const seller_application_funnel_1 = require("./seller_application_funnel");
(0, node_test_1.it)('tracks an unmatched lead, account, pending product, and first published product', () => {
    strict_1.default.equal((0, seller_application_funnel_1.sellerProgress)(5000, '', []).stage, 'awaiting_account');
    strict_1.default.equal((0, seller_application_funnel_1.sellerProgress)(5000, 'seller', []).stage, 'awaiting_product');
    strict_1.default.equal((0, seller_application_funnel_1.sellerProgress)(5000, 'seller', [{ id: 'p', data: { status: 'pending_review' } }]).stage, 'product_in_review');
    strict_1.default.deepEqual((0, seller_application_funnel_1.sellerProgress)(5000, 'seller', [
        { id: 'later', data: { status: 'active', approvedAt: new Date(8000) } },
        { id: 'first', data: { status: 'paused', approvedAt: new Date(6000) } },
        { id: 'test', data: { isTestData: true, approvedAt: new Date(1000) } },
    ]), { stage: 'first_published', firstProductId: 'first', firstPublishedAt: '1970-01-01T00:00:06.000Z' });
});
(0, node_test_1.it)('does not call a repeat seller, missing history or incomplete search a new publication', () => {
    const old = { id: 'old', data: { status: 'active', approvedAt: new Date(4000) } };
    const current = { id: 'new', data: { status: 'active', approvedAt: new Date(8000) } };
    strict_1.default.equal((0, seller_application_funnel_1.sellerProgress)(5000, 'seller', [old, current]).stage, 'existing_seller');
    strict_1.default.equal((0, seller_application_funnel_1.sellerProgress)(5000, 'seller', [current], true).stage, 'unconfirmed');
    strict_1.default.equal((0, seller_application_funnel_1.sellerProgress)(5000, 'seller', [{ id: 'legacy', data: { status: 'active' } }]).stage, 'unconfirmed');
    strict_1.default.equal((0, seller_application_funnel_1.sellerProgress)(5000, 'seller', [{ id: 'edited', data: {
                status: 'active', firstApprovedAt: new Date(4000), approvedAt: new Date(8000),
            } }]).stage, 'existing_seller');
});
