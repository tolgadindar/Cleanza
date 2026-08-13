"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.readFinanceConfig = readFinanceConfig;
const cleanza_pricing_1 = require("./cleanza_pricing");
/**
 * Cleanza commission/VAT/iyzico rates are fixed and must never be
 * admin-editable (CLEANZA_PRICING_ARCHITECTURE §21.20/§22.31 — "Sabit
 * oranları yönetici panelinden düzenlenebilir hâle getirmek" is a critical
 * error). This used to read overrides from the `system_settings/finance`
 * Firestore document; that made this callable's pricing diverge from
 * submit_provider_offer.ts (which never read it) whenever an admin edited
 * that document. Always return the fixed defaults instead.
 */
async function readFinanceConfig() {
    return { ...cleanza_pricing_1.DEFAULT_FINANCE_CONFIG };
}
