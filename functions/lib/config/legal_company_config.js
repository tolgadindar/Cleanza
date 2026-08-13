"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LegalCompanyConfig = void 0;
exports.missingVerifiedCompanyFields = missingVerifiedCompanyFields;
exports.missingPendingReleaseFields = missingPendingReleaseFields;
exports.missingProductionFields = missingProductionFields;
/**
 * Kanonik şirket profili — functions bundle copy: functions/config/legal_company_config.json
 * Repo mirror: config/legal_company_config.json (Flutter); keep both in sync.
 */
// eslint-disable-next-line @typescript-eslint/no-var-requires
const profile = require('../../config/legal_company_config.json');
exports.LegalCompanyConfig = profile;
function missingVerifiedCompanyFields() {
    const missing = [];
    const c = exports.LegalCompanyConfig;
    if (!c.legalEntityTitle?.trim())
        missing.push('legalCompanyTitle');
    if (!c.mersisNumber?.trim())
        missing.push('mersisNumber');
    if (!c.tradeRegistryOffice?.trim())
        missing.push('tradeRegistryOffice');
    if (!c.tradeRegistryNumber?.trim())
        missing.push('tradeRegistryNumber');
    if (!c.taxOffice?.trim())
        missing.push('taxOffice');
    if (!c.taxNumber?.trim())
        missing.push('taxNumber');
    if (!c.registeredAddress?.trim())
        missing.push('registeredAddress');
    if (!c.legalEmail?.trim())
        missing.push('legalEmail');
    if (!c.supportPhoneDisplay?.trim())
        missing.push('supportPhone');
    if (!c.supportPhoneNormalized?.trim())
        missing.push('supportPhoneNormalized');
    return missing;
}
function missingPendingReleaseFields() {
    const missing = [];
    if (!exports.LegalCompanyConfig.kepAddress?.trim())
        missing.push('kepAddress');
    if (!exports.LegalCompanyConfig.etbisConfirmed)
        missing.push('etbisConfirmed');
    return missing;
}
function missingProductionFields() {
    return [...missingVerifiedCompanyFields(), ...missingPendingReleaseFields()];
}
