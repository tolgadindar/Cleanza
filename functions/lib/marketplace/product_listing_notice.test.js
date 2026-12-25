"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const notification_policy_1 = require("../notifications/notification_policy");
const product_catalog_1 = require("./product_catalog");
(0, node_test_1.describe)('product listing notices', () => {
    (0, node_test_1.it)('uses an event the engine actually delivers', () => {
        strict_1.default.equal((0, notification_policy_1.isEventSuppressed)(product_catalog_1.SELLER_NOTICE_EVENT), false);
        strict_1.default.equal((0, notification_policy_1.isEventSuppressed)('jobStatusChanged'), true);
    });
    (0, node_test_1.it)('tells the seller whether the product is live or why not', () => {
        const ok = (0, product_catalog_1.listingReviewNotice)(true, 'Salon avizesi', '');
        strict_1.default.equal(ok.title, 'Ürününüz yayında');
        strict_1.default.equal(ok.emailSubject, 'Cleanza: Ürününüz yayında');
        strict_1.default.match(ok.body, /Salon avizesi/);
        const no = (0, product_catalog_1.listingReviewNotice)(false, 'Salon avizesi', 'Fotoğraf bulanık');
        strict_1.default.equal(no.title, 'Ürününüz onaylanmadı');
        strict_1.default.equal(no.body, 'Salon avizesi: Fotoğraf bulanık');
        strict_1.default.equal(no.actionRoute, '/provider_products');
    });
    (0, node_test_1.it)('alerts the team once per real submission', () => {
        const real = { staffUid: null, isTestData: false, previousStatus: '' };
        strict_1.default.equal((0, product_catalog_1.listingNeedsTeamAlert)(real), true);
        strict_1.default.equal((0, product_catalog_1.listingNeedsTeamAlert)({ ...real, previousStatus: 'rejected' }), true);
        strict_1.default.equal((0, product_catalog_1.listingNeedsTeamAlert)({ ...real, previousStatus: 'active' }), true);
        strict_1.default.equal((0, product_catalog_1.listingNeedsTeamAlert)({ ...real, previousStatus: 'pending_review' }), false);
        strict_1.default.equal((0, product_catalog_1.listingNeedsTeamAlert)({ ...real, isTestData: true }), false);
        strict_1.default.equal((0, product_catalog_1.listingNeedsTeamAlert)({ ...real, staffUid: 'staff-1' }), false);
    });
});
