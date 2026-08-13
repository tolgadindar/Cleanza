import { HttpsError } from 'firebase-functions/v2/https';

export const PRIVATE_FINANCE_FIELDS = [
  'subMerchantType', 'legalCompanyTitle', 'taxOffice', 'taxNumber', 'iban',
  'verifiedAddress', 'contactName', 'contactSurname', 'email', 'phoneNumber',
  'subMerchantKey', 'subMerchantExternalId', 'environment', 'providerId',
  'isTestData', 'testRunId', 'legalStatus', 'registeredTitle',
  'identityNumber', 'expenseVoucherDeclaration', 'expenseVoucherConsent',
  'reviewStatus', 'paymentEligible', 'invoiceCapable', 'reviewedAt', 'reviewedBy',
] as const;

export const LEGAL_STATUSES = [
  'LIMITED_OR_JOINT_STOCK_COMPANY', 'PRIVATE_COMPANY', 'PERSONAL_NON_TAXPAYER',
] as const;
export type ProviderLegalStatus = typeof LEGAL_STATUSES[number];

export const FINANCE_REVIEW_STATUSES = [
  'draft', 'information_incomplete', 'pending_document_review',
  'pending_accounting_review', 'approved_for_invoice',
  'approved_for_expense_voucher', 'tax_registration_required', 'rejected',
  'suspended',
] as const;

export function requiredFinanceFields(type: ProviderLegalStatus): string[] {
  if (type === 'LIMITED_OR_JOINT_STOCK_COMPANY') return [
    'legalCompanyTitle', 'taxOffice', 'taxNumber', 'iban', 'verifiedAddress',
    'contactName', 'contactSurname', 'email', 'phoneNumber',
  ];
  if (type === 'PRIVATE_COMPANY') return [
    'registeredTitle', 'taxOffice', 'taxNumber', 'iban', 'verifiedAddress',
    'email', 'phoneNumber',
  ];
  return [
    'contactName', 'contactSurname', 'identityNumber', 'iban',
    'verifiedAddress', 'email', 'phoneNumber', 'expenseVoucherDeclaration',
    'expenseVoucherConsent',
  ];
}

export function isCompleteFinanceProfile(data: Record<string, unknown>): boolean {
  const type = String(data.legalStatus ?? '') as ProviderLegalStatus;
  if (!LEGAL_STATUSES.includes(type)) return false;
  return requiredFinanceFields(type).every((key) =>
    typeof data[key] === 'boolean' ? data[key] === true : String(data[key] ?? '').trim().length > 0,
  );
}

export function isApprovedFinanceProfile(data: Record<string, unknown>): boolean {
  const legal = String(data.legalStatus ?? '');
  const review = String(data.reviewStatus ?? '');
  return isCompleteFinanceProfile(data) && (
    (legal !== 'PERSONAL_NON_TAXPAYER' && review === 'approved_for_invoice') ||
    (legal === 'PERSONAL_NON_TAXPAYER' && review === 'approved_for_expense_voucher')
  );
}

export function iyzicoTypeForApprovedProfile(data: Record<string, unknown>): string {
  if (!isApprovedFinanceProfile(data)) {
    throw new HttpsError('failed-precondition', 'Ödeme profili muhasebe tarafından onaylanmadı.');
  }
  switch (data.legalStatus) {
    case 'LIMITED_OR_JOINT_STOCK_COMPANY': return 'LIMITED_OR_JOINT_STOCK_COMPANY';
    case 'PRIVATE_COMPANY': return 'PRIVATE_COMPANY';
    case 'PERSONAL_NON_TAXPAYER': return 'PERSONAL';
    default: throw new HttpsError('failed-precondition', 'Geçersiz yasal statü.');
  }
}

function masked(value: unknown, visible = 4): string | null {
  const normalized = String(value ?? '').replace(/\s/g, '');
  return normalized ? `****${normalized.slice(-visible)}` : null;
}

export function maskedFinanceProfile(data: Record<string, unknown>) {
  return {
    legalStatus: data.legalStatus ?? null,
    reviewStatus: data.reviewStatus ?? 'draft',
    paymentEligible: isApprovedFinanceProfile(data),
    invoiceCapable: data.reviewStatus === 'approved_for_invoice',
    ibanMasked: masked(data.iban),
    taxNumberMasked: masked(data.taxNumber),
    identityNumberMasked: masked(data.identityNumber),
    requiredFields: LEGAL_STATUSES.includes(data.legalStatus as ProviderLegalStatus)
      ? requiredFinanceFields(data.legalStatus as ProviderLegalStatus) : [],
    // Non-sensitive fields are returned in full so the provider can see
    // exactly what is on file (previously only masked digits were sent
    // back, so the saved company/contact info was invisible to its owner
    // after submission — a usta had no way to confirm what they'd typed).
    legalCompanyTitle: data.legalCompanyTitle ?? null,
    registeredTitle: data.registeredTitle ?? null,
    taxOffice: data.taxOffice ?? null,
    verifiedAddress: data.verifiedAddress ?? null,
    contactName: data.contactName ?? null,
    contactSurname: data.contactSurname ?? null,
    email: data.email ?? null,
    phoneNumber: data.phoneNumber ?? null,
  };
}

export function assertPrivateFinanceIsolation(finance: Record<string, unknown>, providerId: string, expectedRunId: string): void {
  const runId = String(finance.testRunId ?? '').trim();
  if (!providerId || !expectedRunId || runId !== expectedRunId || finance.providerId !== providerId || finance.isTestData !== true || finance.environment !== 'sandbox' || finance.production === true || finance.isProduction === true) {
    throw new HttpsError('permission-denied', 'Sandbox ödeme hesabı izolasyonu doğrulanamadı.');
  }
}

/**
 * Live (real-money) equivalent of assertPrivateFinanceIsolation. A real
 * payment/payout/sub-merchant request must own the finance profile it
 * targets and must never touch a sandbox-tagged (test) profile — the
 * inverse of the sandbox check above, not a relaxation of it.
 */
export function assertLiveFinanceOwnership(finance: Record<string, unknown>, providerId: string): void {
  if (!providerId || finance.providerId !== providerId || finance.isTestData === true || finance.environment === 'sandbox') {
    throw new HttpsError('permission-denied', 'Ödeme hesabı sahipliği doğrulanamadı.');
  }
}

export function clientSafeFinanceResult(environmentName: 'sandbox' | 'live' = 'sandbox') {
  return {ok: true, status: 'active', environmentName};
}
