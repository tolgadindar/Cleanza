"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const cleanza_pricing_1 = require("./cleanza_pricing");
const finance_config_1 = require("./finance_config");
const root = (0, node_path_1.join)(__dirname, '..', '..');
(0, node_test_1.describe)('readFinanceConfig — commission/VAT/iyzico rates are not admin-editable', () => {
    (0, node_test_1.it)('resolves to the fixed defaults, ignoring any system_settings/finance document', async () => {
        const config = await (0, finance_config_1.readFinanceConfig)();
        strict_1.default.deepEqual(config, cleanza_pricing_1.DEFAULT_FINANCE_CONFIG);
    });
    (0, node_test_1.it)('no longer reads system_settings/finance from Firestore', () => {
        const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'pricing', 'finance_config.ts'), 'utf8');
        strict_1.default.doesNotMatch(src, /collection\('system_settings'\)/);
        strict_1.default.doesNotMatch(src, /admin\.firestore\(\)/);
    });
    (0, node_test_1.it)('the three call sites (iyzico checkout, team system, offer admin financials) still resolve to the same fixed config as offer submit', () => {
        const iyzico = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'payments', 'iyzico_checkout.ts'), 'utf8');
        const team = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'team_system.ts'), 'utf8');
        const adminFinancials = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'pricing', 'offer_admin_financials.ts'), 'utf8');
        for (const src of [iyzico, team, adminFinancials]) {
            strict_1.default.match(src, /readFinanceConfig\(\)/);
        }
    });
});
