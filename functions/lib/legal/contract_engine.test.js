"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const contract_engine_1 = require("./contract_engine");
const { seedTemplates, REAL_CONTENT, ATTORNEY_BANNER, substitute, sha256 } = contract_engine_1.__legalTestHelpers;
(0, node_test_1.describe)('contract_engine seedTemplates content integrity', () => {
    (0, node_test_1.it)('every approved_for_production template has no attorney-review banner', () => {
        for (const t of seedTemplates()) {
            if (t.legalReviewStatus === 'approved_for_production') {
                strict_1.default.ok(!String(t.contentTemplate).includes(ATTORNEY_BANNER), `${t.documentType} is approved_for_production but still carries the attorney-review banner`);
                strict_1.default.equal(t.isTestTemplate, false, `${t.documentType} should not be flagged isTestTemplate`);
            }
        }
    });
    (0, node_test_1.it)('every REAL_CONTENT entry is wired into seedTemplates as approved_for_production', () => {
        const byType = new Map(seedTemplates().map((t) => [String(t.documentType), t]));
        for (const documentType of Object.keys(REAL_CONTENT)) {
            const entry = byType.get(documentType);
            strict_1.default.ok(entry, `REAL_CONTENT has ${documentType} but seedTemplates() has no matching entry`);
            strict_1.default.equal(entry.legalReviewStatus, 'approved_for_production', `${documentType} has real content but is not approved_for_production`);
            strict_1.default.equal(entry.contentTemplate, REAL_CONTENT[documentType]);
        }
    });
    (0, node_test_1.it)('every template placeholder token used in content is covered by requiredDataFields (regression guard: swapping in real content must not silently require an unsupplied field)', () => {
        for (const t of seedTemplates()) {
            const content = String(t.contentTemplate);
            const tokens = new Set([...content.matchAll(/\{\{([a-zA-Z0-9_.]+)\}\}/g)].map((m) => m[1]));
            const required = new Set(t.requiredDataFields ?? []);
            for (const token of tokens) {
                strict_1.default.ok(required.has(token), `${t.documentType} content references {{${token}}} but requiredDataFields does not list it`);
            }
        }
    });
    (0, node_test_1.it)('cleanza_constitution is real content, approved_for_production, no banner', () => {
        const constitution = seedTemplates().find((t) => t.documentType === 'cleanza_constitution');
        strict_1.default.equal(constitution.legalReviewStatus, 'approved_for_production');
        strict_1.default.ok(!String(constitution.contentTemplate).includes(ATTORNEY_BANNER));
        strict_1.default.match(String(constitution.contentTemplate), /18\./);
    });
    (0, node_test_1.it)('terms_of_use is real content, approved_for_production, and matches platform_membership_agreement (regression guard: public_account_create requires both types — a real Google/email sign-in must not hit LEGAL_TEMPLATE_NOT_PRODUCTION_APPROVED for terms_of_use)', () => {
        const terms = seedTemplates().find((t) => t.documentType === 'terms_of_use');
        const membership = seedTemplates().find((t) => t.documentType === 'platform_membership_agreement');
        strict_1.default.equal(terms.legalReviewStatus, 'approved_for_production');
        strict_1.default.ok(!String(terms.contentTemplate).includes(ATTORNEY_BANNER));
        strict_1.default.equal(terms.contentTemplate, membership.contentTemplate);
    });
    (0, node_test_1.it)('prohibited_conduct_policy and sanctions_policy are real content, approved_for_production (regression guard: discoveryAccept/discoveryReportSubmit require both — a real discovery operator must not hit LEGAL_TEMPLATE_NOT_PRODUCTION_APPROVED)', () => {
        for (const documentType of ['prohibited_conduct_policy', 'sanctions_policy']) {
            const t = seedTemplates().find((tpl) => tpl.documentType === documentType);
            strict_1.default.equal(t.legalReviewStatus, 'approved_for_production');
            strict_1.default.equal(t.isTestTemplate, false);
            strict_1.default.ok(!String(t.contentTemplate).includes(ATTORNEY_BANNER));
            strict_1.default.equal(t.contentTemplate, REAL_CONTENT[documentType]);
        }
    });
    (0, node_test_1.it)('multi_team_membership_agreement is real content, approved_for_production (regression guard: teamLeaderActivate/teamMemberActivate require it — a real team role must not hit LEGAL_TEMPLATE_NOT_PRODUCTION_APPROVED)', () => {
        const t = seedTemplates().find((tpl) => tpl.documentType === 'multi_team_membership_agreement');
        strict_1.default.equal(t.legalReviewStatus, 'approved_for_production');
        strict_1.default.equal(t.isTestTemplate, false);
        strict_1.default.ok(!String(t.contentTemplate).includes(ATTORNEY_BANNER));
        strict_1.default.equal(t.contentTemplate, REAL_CONTENT.multi_team_membership_agreement);
    });
    (0, node_test_1.it)('discovery_service_agreement content only references fields the confirmed live caller (job_detail_screen.dart customerDiscoveryPayment) actually supplies', () => {
        const discovery = seedTemplates().find((t) => t.documentType === 'discovery_service_agreement');
        strict_1.default.equal(discovery.legalReviewStatus, 'approved_for_production');
        const tokens = new Set([...String(discovery.contentTemplate).matchAll(/\{\{([a-zA-Z0-9_.]+)\}\}/g)].map((m) => m[1]));
        for (const token of tokens) {
            strict_1.default.ok(['customer.fullName', 'workPackage.title', 'contractDate'].includes(token), `discovery_service_agreement references {{${token}}}, which the live caller does not supply`);
        }
    });
    (0, node_test_1.it)('substitute() still renders real content with all fields supplied (no unresolved tokens)', () => {
        const direct = seedTemplates().find((t) => t.documentType === 'direct_service_agreement');
        const data = {};
        for (const field of direct.requiredDataFields) {
            data[field] = 'X';
        }
        const rendered = substitute(String(direct.contentTemplate), data);
        strict_1.default.deepEqual(rendered.missing, []);
        strict_1.default.ok(sha256(rendered.content).length === 64);
    });
});
