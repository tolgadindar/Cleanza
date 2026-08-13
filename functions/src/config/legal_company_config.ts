/**
 * Kanonik şirket profili — functions bundle copy: functions/config/legal_company_config.json
 * Repo mirror: config/legal_company_config.json (Flutter); keep both in sync.
 */
// eslint-disable-next-line @typescript-eslint/no-var-requires
const profile = require('../../config/legal_company_config.json') as LegalCompanyProfile;

export type LegalCompanyProfile = {
  legalEntityTitle: string;
  companyType: string;
  companyStatus: string;
  registrationDate: string;
  mersisNumber: string;
  tradeRegistryOffice: string;
  tradeRegistryNumber: string;
  taxOffice: string;
  taxNumber: string;
  registeredAddress: string;
  legalEmail: string;
  supportPhoneDisplay: string;
  supportPhoneNormalized: string;
  brandName: string;
  brandAlt: string;
  website: string;
  appUrl: string;
  kepAddress: string | null;
  etbisConfirmed: boolean;
  etbisReference: string | null;
};

export const LegalCompanyConfig: LegalCompanyProfile = profile;

export function missingVerifiedCompanyFields(): string[] {
  const missing: string[] = [];
  const c = LegalCompanyConfig;
  if (!c.legalEntityTitle?.trim()) missing.push('legalCompanyTitle');
  if (!c.mersisNumber?.trim()) missing.push('mersisNumber');
  if (!c.tradeRegistryOffice?.trim()) missing.push('tradeRegistryOffice');
  if (!c.tradeRegistryNumber?.trim()) missing.push('tradeRegistryNumber');
  if (!c.taxOffice?.trim()) missing.push('taxOffice');
  if (!c.taxNumber?.trim()) missing.push('taxNumber');
  if (!c.registeredAddress?.trim()) missing.push('registeredAddress');
  if (!c.legalEmail?.trim()) missing.push('legalEmail');
  if (!c.supportPhoneDisplay?.trim()) missing.push('supportPhone');
  if (!c.supportPhoneNormalized?.trim()) missing.push('supportPhoneNormalized');
  return missing;
}

export function missingPendingReleaseFields(): string[] {
  const missing: string[] = [];
  if (!LegalCompanyConfig.kepAddress?.trim()) missing.push('kepAddress');
  if (!LegalCompanyConfig.etbisConfirmed) missing.push('etbisConfirmed');
  return missing;
}

export function missingProductionFields(): string[] {
  return [...missingVerifiedCompanyFields(), ...missingPendingReleaseFields()];
}
