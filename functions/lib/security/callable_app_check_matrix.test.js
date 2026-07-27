"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = __importDefault(require("node:test"));
const app_check_policy_1 = require("./app_check_policy");
const srcRoot = (0, node_path_1.join)(__dirname, '..', '..', 'src');
function walk(dir, acc = []) {
    for (const name of (0, node_fs_1.readdirSync)(dir)) {
        const full = (0, node_path_1.join)(dir, name);
        if ((0, node_fs_1.statSync)(full).isDirectory())
            walk(full, acc);
        else if (full.endsWith('.ts'))
            acc.push(full);
    }
    return acc;
}
const allSrc = walk(srcRoot).map((f) => (0, node_fs_1.readFileSync)(f, 'utf8')).join('\n');
(0, node_test_1.default)('Phase 20 sensitive callables are documented in rollout matrix', () => {
    const required = [
        'sendPlatformMessage',
        'markPlatformMessagesRead',
        'reportPlatformMessage',
        'blockPlatformParticipant',
        'getPlatformUnreadCount',
        'createCustomerJobRequest',
        'submitProviderOffer',
        'claimVerifiedPhone',
        'auditPhoneIdentityConflicts',
        'listCustomerSavedAddresses',
        'upsertCustomerSavedAddress',
        'archiveCustomerSavedAddress',
        'saveCustomerPriceEstimate',
        'listCustomerPriceEstimates',
        'getCustomerPriceEstimateRecord',
        'searchMarketplaceProviders',
        'getProviderAcademyStatus',
    ];
    const documented = new Set(app_check_policy_1.PHASE20_SENSITIVE_CALLABLES.map((e) => e.name));
    for (const name of required) {
        strict_1.default.ok(documented.has(name), `missing matrix entry: ${name}`);
    }
});
(0, node_test_1.default)('Phase 20 callables remain monitor phase (not enforce) until client rollout', () => {
    for (const entry of app_check_policy_1.PHASE20_SENSITIVE_CALLABLES) {
        strict_1.default.equal(entry.enforceAppCheck, false, entry.name);
        strict_1.default.equal(entry.rolloutClass, 'monitor_then_enforce', entry.name);
    }
});
(0, node_test_1.default)('payment and CRM callables enforce App Check in source', () => {
    for (const name of app_check_policy_1.ENFORCE_NOW_CALLABLES) {
        const marker = `export const ${name}`;
        const idx = allSrc.indexOf(marker);
        strict_1.default.ok(idx >= 0, `missing export ${name}`);
        const slice = allSrc.slice(idx, idx + 600);
        strict_1.default.match(slice, /enforceAppCheck:\s*true/, `expected enforceAppCheck: true for ${name}`);
    }
});
(0, node_test_1.default)('observeAppCheckToken does not call getToken', () => {
    const policySrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(srcRoot, 'security', 'app_check_policy.ts'), 'utf8');
    strict_1.default.doesNotMatch(policySrc, /getToken\s*\(/);
});
(0, node_test_1.default)('marketplace search sanitizes provider fields', () => {
    const searchSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(srcRoot, 'marketplace', 'marketplace_search.ts'), 'utf8');
    strict_1.default.match(searchSrc, /sanitizeProviderResult/);
    strict_1.default.doesNotMatch(searchSrc, /iban|identityNumber/i);
});
(0, node_test_1.default)('sensitive handlers wire observeAppCheckToken', () => {
    const messaging = (0, node_fs_1.readFileSync)((0, node_path_1.join)(srcRoot, 'messaging', 'platform_message_system.ts'), 'utf8');
    strict_1.default.match(messaging, /observeAppCheckToken\(request, 'sendPlatformMessage'\)/);
    const jobCreate = (0, node_fs_1.readFileSync)((0, node_path_1.join)(srcRoot, 'marketplace', 'create_customer_job_request.ts'), 'utf8');
    strict_1.default.match(jobCreate, /observeAppCheckToken\(request, 'createCustomerJobRequest'\)/);
});
