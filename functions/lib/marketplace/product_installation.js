"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.INSTALL_PICKUP_TEXT = exports.INSTALL_DEFECT_TEXT = exports.INSTALL_CONSENT_TEXT = exports.INSTALL_CONSENT_VERSION = void 0;
exports.installConsentText = installConsentText;
exports.separateInstallationOn = separateInstallationOn;
exports.installationIsOptional = installationIsOptional;
exports.productOnlyQuote = productOnlyQuote;
exports.separateInstallation = separateInstallation;
exports.installationMode = installationMode;
exports.withdrawalSettlement = withdrawalSettlement;
/**
 * Installation sold as its own, optional service next to the product (owner,
 * 2026-12-27): own price, own consent, and once it is done the seller keeps
 * the installation fee even if the buyer returns the product.
 *
 *   included  one "montaj dahil" price; a withdrawal refunds everything
 *   separate  the buyer chose the installation and accepted the notice
 *   none      product only, collected from the seller
 *
 * An order without a mode is `included`: every order placed before this, and
 * every order from an app that does not know the choice yet.
 * Off until system_settings/productInstallation.separateSale is true.
 */
const cleanza_pricing_1 = require("../pricing/cleanza_pricing");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const product_order_core_1 = require("./product_order_core");
/** Changes whenever the text the buyer accepts changes. */
exports.INSTALL_CONSENT_VERSION = '2026-12-27';
/** `{montaj}`: the seller's installation fee. `{iade}`: what comes back after a change of mind. */
exports.INSTALL_CONSENT_TEXT = 'Montajı ayrı bir hizmet olarak satın alıyorum ve 14 günlük cayma süresi dolmadan, seçtiğim günde yapılmasını istiyorum. ' +
    'Montaj yapıldıktan sonra üründen vazgeçersem ustanın {montaj} montaj ücreti geri ödenmez, kalan {iade} iade edilir.';
exports.INSTALL_DEFECT_TEXT = 'Ürün ayıplı veya yanlışsa ya da montaj hatalıysa ödemenizin tamamı, montaj dahil, iade edilir.';
exports.INSTALL_PICKUP_TEXT = 'Ürünü seçtiğiniz gün ve saatte satıcının adresinden kendiniz teslim alırsınız. Montaj yapılmaz.';
const money = (value) => `${new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)} TL`;
function installConsentText(prices) {
    return exports.INSTALL_CONSENT_TEXT.replace('{montaj}', money(prices.installFee)).replace('{iade}', money(prices.refundAfterInstall));
}
async function separateInstallationOn() {
    const snap = await (0, admin_sdk_1.adminFirestore)().collection('system_settings').doc('productInstallation').get();
    return snap.data()?.separateSale === true;
}
/**
 * Work that only a certified usta may do (air conditioner, boiler, fuse box)
 * is not sold without its installation, so there the installation is no
 * choice and those products keep the single price.
 */
function installationIsOptional(productTypes) {
    return productTypes.every((type) => product_order_core_1.PRODUCT_TYPES[type] !== undefined && !product_order_core_1.PRODUCT_TYPES[type].regulatedIndicator);
}
/** The same basket without the installation. */
function productOnlyQuote(quote, config) {
    return (0, product_order_core_1.computeProductOrderQuote)({ lines: quote.lines, zoneFee: 0, withoutInstallation: true, config });
}
/** Null when this basket is sold at one price, installation included. */
function separateInstallation(quote, config) {
    if (!installationIsOptional(quote.lines.map((l) => l.productType ?? product_order_core_1.DEFAULT_PRODUCT_TYPE)))
        return null;
    const without = productOnlyQuote(quote, config);
    const total = quote.pricing.customerTotal;
    const installFee = (0, cleanza_pricing_1.roundMoney)(quote.providerAmount - without.providerAmount);
    const installTotal = (0, cleanza_pricing_1.roundMoney)(total - without.pricing.customerTotal);
    // Around the 100.000 TL commission step the installation would look cheaper
    // than the seller's own fee; such a basket keeps the single price.
    if (!(installFee > 0) || installTotal < installFee)
        return null;
    return {
        productTotal: without.pricing.customerTotal,
        installTotal,
        installFee,
        refundAfterInstall: (0, cleanza_pricing_1.roundMoney)(total - installFee),
    };
}
function installationMode(job) {
    const order = (job.productOrder ?? {});
    const mode = (order.installation ?? {}).mode;
    return mode === 'separate' || mode === 'none' ? mode : 'included';
}
/**
 * A change of mind after delivery. A defective or wrong product or a faulty
 * installation is not one: then the buyer gets everything back and staff
 * decide by hand. An installation without its photo does not count as done.
 */
function withdrawalSettlement(job, customerTotal) {
    const amount = (value) => {
        const n = Number(value ?? 0);
        return Number.isFinite(n) && n > 0 ? n : 0;
    };
    const mode = installationMode(job);
    const sellerAmount = amount(job.agreedPrice);
    const total = amount(customerTotal);
    // One price: the rule of 24 December, the seller also covers Cleanza's fee.
    if (mode === 'included') {
        return { mode, installFeeKept: 0, customerRefund: total, sellerRepays: Math.max(total, sellerAmount) };
    }
    const items = Array.isArray(job.productItems) ? job.productItems : [];
    const fee = items.reduce((sum, item) => sum + (amount(item.unitInstallFee) + amount(item.unitExtraInstallFee)) * amount(item.quantity), 0);
    const installFeeKept = mode === 'separate' && (0, product_order_core_1.productInstallEvidenceOk)(job) ? (0, cleanza_pricing_1.roundMoney)(Math.min(fee, sellerAmount)) : 0;
    return {
        mode,
        installFeeKept,
        customerRefund: (0, cleanza_pricing_1.roundMoney)(Math.max(0, total - installFeeKept)),
        sellerRepays: (0, cleanza_pricing_1.roundMoney)(sellerAmount - installFeeKept),
    };
}
