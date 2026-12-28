"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const offer_received_copy_1 = require("./offer_received_copy");
const jobId = 'Be1G76r2x22HoykmlDaB';
(0, node_test_1.describe)('offer received texts', () => {
    (0, node_test_1.it)('an offer priced by Cleanza tells the total to pay, not the usta amount', () => {
        const copy = (0, offer_received_copy_1.offerReceivedCopy)({
            jobId,
            offer: { price: 1000, providerAmount: 1000, offerType: 'internal_team_dispatch' },
            job: {},
        });
        strict_1.default.equal(copy.smsBody, `Cleanza: Teklifiniz hazır, toplam 1.180 TL. İnceleyin: https://app.cleanza.com.tr/#/customer-home?is=${jobId}`);
        strict_1.default.match(copy.body, /1\.180 TL/);
        strict_1.default.doesNotMatch(copy.body, /ustanızı seçin/);
    });
    (0, node_test_1.it)('a usta offer asks to compare', () => {
        const copy = (0, offer_received_copy_1.offerReceivedCopy)({ jobId, offer: { price: 2500 }, job: {} });
        strict_1.default.match(copy.smsBody, /yeni teklif geldi, toplam 2\.950 TL/);
        strict_1.default.match(copy.body, /ustanızı seçin/);
    });
    (0, node_test_1.it)('counts the urgent-job fee the checkout will charge', () => {
        strict_1.default.equal((0, offer_received_copy_1.offerCustomerTotal)({ price: 1000 }, { isEmergency: true }), 1360);
    });
    (0, node_test_1.it)('leaves the amount out when it is unknown or a discovery visit', () => {
        strict_1.default.doesNotMatch((0, offer_received_copy_1.offerReceivedCopy)({ jobId, offer: {}, job: null }).smsBody, /toplam|NaN/);
        strict_1.default.equal((0, offer_received_copy_1.offerCustomerTotal)({ price: 500, offerType: 'discovery' }, {}), null);
        strict_1.default.equal((0, offer_received_copy_1.offerCustomerTotal)({ price: 500, providerRole: 'provider_discovery' }, {}), null);
    });
    (0, node_test_1.it)('stays within one 150 character SMS even for long ids and amounts', () => {
        const sms = (0, offer_received_copy_1.offerReceivedCopy)({ jobId: 'a'.repeat(20), offer: { price: 123456.78 }, job: {} }).smsBody;
        strict_1.default.ok(sms.length <= 150, String(sms.length));
    });
    (0, node_test_1.it)('writes amounts the Turkish way', () => {
        strict_1.default.equal((0, offer_received_copy_1.formatTl)(1180), '1.180');
        strict_1.default.equal((0, offer_received_copy_1.formatTl)(1180.5), '1.180,50');
        strict_1.default.equal((0, offer_received_copy_1.formatTl)(999), '999');
        strict_1.default.equal((0, offer_received_copy_1.formatTl)(1234567), '1.234.567');
    });
});
