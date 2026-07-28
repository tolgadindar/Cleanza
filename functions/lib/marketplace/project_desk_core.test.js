"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const project_desk_core_1 = require("./project_desk_core");
(0, node_test_1.describe)('project desk core', () => {
    (0, node_test_1.it)('keeps standard low-risk jobs in standard flow', () => {
        const risk = (0, project_desk_core_1.classifyProjectRisk)({
            description: 'Salon boyası yapılacak, iki oda, net ölçüler mevcut.',
            categoryName: 'Boya Badana',
            budgetMax: 25000,
        });
        strict_1.default.equal(risk.classification, 'standard_service');
        strict_1.default.equal(risk.marketplaceBlocked, false);
        const patch = (0, project_desk_core_1.buildProjectDeskJobPatch)(risk);
        strict_1.default.equal(patch.status, undefined);
    });
    (0, node_test_1.it)('routes risky multi-signal jobs to project desk review', () => {
        const risk = (0, project_desk_core_1.classifyProjectRisk)({
            description: 'Ticari ofiste taşıyıcı duvar yıkımı ve elektrik pano yenileme',
            categoryName: 'Tadilat',
            budgetMax: 250000,
            commercialProperty: true,
            durationDaysEstimate: 21,
        });
        strict_1.default.equal(risk.classification, 'major_project');
        strict_1.default.equal(risk.marketplaceBlocked, true);
        const patch = (0, project_desk_core_1.buildProjectDeskJobPatch)(risk);
        strict_1.default.equal(patch.status, 'project_review_required');
        strict_1.default.equal(patch.offerStatus, 'project_desk_review');
        strict_1.default.equal(patch.visibleToNormalProviders, false);
        const desk = patch.projectDesk;
        strict_1.default.equal(desk.customerVisibleStatus, project_desk_core_1.CUSTOMER_PROJECT_DESK_MESSAGE);
    });
    (0, node_test_1.it)('flags specialist trade without full project desk block when single risk', () => {
        const risk = (0, project_desk_core_1.classifyProjectRisk)({
            description: 'Mutfak priz hattı ve sigorta değişimi yapılacak.',
            categoryName: 'Elektrik',
            budgetMax: 8000,
        });
        strict_1.default.equal(risk.classification, 'specialist_service');
        strict_1.default.equal(risk.marketplaceBlocked, false);
        strict_1.default.ok(risk.riskReasons.includes('electrical_risk'));
    });
    (0, node_test_1.it)('blocks marketplace visibility for restricted jobs', () => {
        strict_1.default.equal((0, project_desk_core_1.isProjectDeskMarketplaceBlocked)({ status: 'project_review_required' }), true);
        strict_1.default.equal((0, project_desk_core_1.isProjectDeskMarketplaceBlocked)({
            status: 'open',
            projectDesk: { marketplaceBlocked: true },
        }), true);
        strict_1.default.equal((0, project_desk_core_1.isProjectDeskMarketplaceBlocked)({ status: 'open', projectClassification: 'major_project' }), true);
        strict_1.default.equal((0, project_desk_core_1.isProjectDeskMarketplaceBlocked)({ status: 'open' }), false);
    });
});
