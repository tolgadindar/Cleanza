"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CUSTOMER_JOB_LINK = void 0;
exports.customerJobLink = customerJobLink;
exports.formatTl = formatTl;
exports.offerCustomerTotal = offerCustomerTotal;
exports.offerReceivedCopy = offerReceivedCopy;
/**
 * Texts of the "new offer" notification: they carry the amount the customer
 * will actually pay and a link that opens that very job (2026-12-28: the SMS
 * had neither, so the customer could not find the price).
 * Pure; the two senders are onOfferCreated and dispatchNotification.
 */
const cleanza_pricing_1 = require("../pricing/cleanza_pricing");
/** The customer app opens `is` on start (home_screen.dart). No landing redirect: the query must survive. */
exports.CUSTOMER_JOB_LINK = 'https://app.cleanza.com.tr/#/customer-home?is=';
function customerJobLink(jobId) {
    return `${exports.CUSTOMER_JOB_LINK}${encodeURIComponent(jobId)}`;
}
/** 1180 -> "1.180", 1180.5 -> "1.180,50" (no dependency on the server's locale data). */
function formatTl(amount) {
    const [whole, cents] = amount.toFixed(2).split('.');
    const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return cents === '00' ? grouped : `${grouped},${cents}`;
}
/** Same formula as the checkout (iyzico_checkout.ts); null when the offer has no usable amount. */
function offerCustomerTotal(offer, job) {
    // A discovery visit is priced separately, never from the offer amount.
    if (offer.offerType === 'discovery' || String(offer.providerRole ?? '').includes('discovery'))
        return null;
    const providerAmount = (0, cleanza_pricing_1.readProviderAmountFromOffer)(offer);
    if (!Number.isFinite(providerAmount) || providerAmount <= 0)
        return null;
    return (0, cleanza_pricing_1.calculateCleanzaPricing)(providerAmount, undefined, {
        isEmergency: job?.isEmergency === true,
        quiet: true,
    }).customerTotal;
}
function offerReceivedCopy(params) {
    const total = offerCustomerTotal(params.offer, params.job);
    const amount = total == null ? '' : `, toplam ${formatTl(total)} TL`;
    const link = customerJobLink(params.jobId);
    // Priced by Cleanza ("Halletsin") or ordered at the usta's fixed price: nobody left to choose, only to approve and pay.
    if (params.offer.offerType === 'internal_team_dispatch' || params.offer.offerType === 'fixed_price') {
        return {
            title: 'Teklifiniz hazır',
            body: `İşiniz için teklif hazır${amount}. Onaylıyorsanız ödeme adımına geçin.`,
            smsBody: `Cleanza: Teklifiniz hazır${amount}. İnceleyin: ${link}`,
        };
    }
    return {
        title: 'Yeni teklif aldınız',
        body: `İşinize yeni teklif geldi${amount}. Teklifleri inceleyip ustanızı seçin.`,
        smsBody: `Cleanza: İşinize yeni teklif geldi${amount}. İnceleyin: ${link}`,
    };
}
