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
import { FinanceConfig, roundMoney } from '../pricing/cleanza_pricing';
import { adminFirestore } from '../test_accounts/admin_sdk';
import {
  computeProductOrderQuote,
  DEFAULT_PRODUCT_TYPE,
  PRODUCT_TYPES,
  productInstallEvidenceOk,
  ProductOrderQuote,
} from './product_order_core';

export type InstallationMode = 'included' | 'separate' | 'none';

/** Changes whenever the text the buyer accepts changes. */
export const INSTALL_CONSENT_VERSION = '2026-12-27';
/** `{montaj}`: the seller's installation fee. `{iade}`: what comes back after a change of mind. */
export const INSTALL_CONSENT_TEXT =
  'Montajı ayrı bir hizmet olarak satın alıyorum ve 14 günlük cayma süresi dolmadan, seçtiğim günde yapılmasını istiyorum. ' +
  'Montaj yapıldıktan sonra üründen vazgeçersem ustanın {montaj} montaj ücreti geri ödenmez, kalan {iade} iade edilir.';
export const INSTALL_DEFECT_TEXT =
  'Ürün ayıplı veya yanlışsa ya da montaj hatalıysa ödemenizin tamamı, montaj dahil, iade edilir.';
export const INSTALL_PICKUP_TEXT =
  'Ürünü seçtiğiniz gün ve saatte satıcının adresinden kendiniz teslim alırsınız. Montaj yapılmaz.';

/** What the buyer sees. Amounts are what the buyer pays, except `installFee`. */
export type InstallationPrices = {
  /** The product alone; also the total without installation. */
  productTotal: number;
  installTotal: number;
  /** The seller's fee: the part that is not refunded once installed. */
  installFee: number;
  refundAfterInstall: number;
};

const money = (value: number) =>
  `${new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)} TL`;

export function installConsentText(prices: InstallationPrices): string {
  return INSTALL_CONSENT_TEXT.replace('{montaj}', money(prices.installFee)).replace(
    '{iade}',
    money(prices.refundAfterInstall),
  );
}

export async function separateInstallationOn(): Promise<boolean> {
  const snap = await adminFirestore().collection('system_settings').doc('productInstallation').get();
  return snap.data()?.separateSale === true;
}

/**
 * Work that only a certified usta may do (air conditioner, boiler, fuse box)
 * is not sold without its installation, so there the installation is no
 * choice and those products keep the single price.
 */
export function installationIsOptional(productTypes: string[]): boolean {
  return productTypes.every((type) => PRODUCT_TYPES[type] !== undefined && !PRODUCT_TYPES[type].regulatedIndicator);
}

/** The same basket without the installation. */
export function productOnlyQuote(quote: ProductOrderQuote, config?: FinanceConfig): ProductOrderQuote {
  return computeProductOrderQuote({ lines: quote.lines, zoneFee: 0, withoutInstallation: true, config });
}

/** Null when this basket is sold at one price, installation included. */
export function separateInstallation(quote: ProductOrderQuote, config?: FinanceConfig): InstallationPrices | null {
  if (!installationIsOptional(quote.lines.map((l) => l.productType ?? DEFAULT_PRODUCT_TYPE))) return null;
  const without = productOnlyQuote(quote, config);
  const total = quote.pricing.customerTotal;
  const installFee = roundMoney(quote.providerAmount - without.providerAmount);
  const installTotal = roundMoney(total - without.pricing.customerTotal);
  // Around the 100.000 TL commission step the installation would look cheaper
  // than the seller's own fee; such a basket keeps the single price.
  if (!(installFee > 0) || installTotal < installFee) return null;
  return {
    productTotal: without.pricing.customerTotal,
    installTotal,
    installFee,
    refundAfterInstall: roundMoney(total - installFee),
  };
}

export function installationMode(job: Record<string, unknown>): InstallationMode {
  const order = (job.productOrder ?? {}) as Record<string, unknown>;
  const mode = ((order.installation ?? {}) as Record<string, unknown>).mode;
  return mode === 'separate' || mode === 'none' ? mode : 'included';
}

export type WithdrawalSettlement = {
  mode: InstallationMode;
  installFeeKept: number;
  customerRefund: number;
  sellerRepays: number;
};

/**
 * A change of mind after delivery. A defective or wrong product or a faulty
 * installation is not one: then the buyer gets everything back and staff
 * decide by hand. An installation without its photo does not count as done.
 */
export function withdrawalSettlement(job: Record<string, unknown>, customerTotal: number): WithdrawalSettlement {
  const amount = (value: unknown) => {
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
  const items = Array.isArray(job.productItems) ? (job.productItems as Record<string, unknown>[]) : [];
  const fee = items.reduce(
    (sum, item) => sum + (amount(item.unitInstallFee) + amount(item.unitExtraInstallFee)) * amount(item.quantity),
    0,
  );
  const installFeeKept =
    mode === 'separate' && productInstallEvidenceOk(job) ? roundMoney(Math.min(fee, sellerAmount)) : 0;
  return {
    mode,
    installFeeKept,
    customerRefund: roundMoney(Math.max(0, total - installFeeKept)),
    sellerRepays: roundMoney(sellerAmount - installFeeKept),
  };
}
