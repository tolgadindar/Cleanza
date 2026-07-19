"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * Client/backend parity for discovery media validation + duplicate report guard.
 */
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const discovery_media_validation_1 = require("./discovery_media_validation");
(0, node_test_1.describe)('discovery media validation', () => {
    (0, node_test_1.it)('normalizes risk aliases to risk_area', () => {
        strict_1.default.equal((0, discovery_media_validation_1.normalizeMediaGroupId)('risky_area'), 'risk_area');
        strict_1.default.equal((0, discovery_media_validation_1.normalizeMediaGroupId)('Riskli Alan'), 'risk_area');
    });
    (0, node_test_1.it)('requires risk_area only when any risk answer is true', () => {
        strict_1.default.deepEqual((0, discovery_media_validation_1.requiredMediaGroupIds)({}), [
            'general_area',
            'problem_area',
            'measurement_proof',
        ]);
        strict_1.default.deepEqual((0, discovery_media_validation_1.requiredMediaGroupIds)({ demolition_needed: true }), ['general_area', 'problem_area', 'measurement_proof', 'risk_area']);
    });
    (0, node_test_1.it)('marks media invalid when risk_area missing after risk flagged', () => {
        const manifest = (0, discovery_media_validation_1.buildMediaManifest)({
            answers: { electrical_risk: true },
            mediaByGroup: {
                general_area: [{ mediaId: '1', captureType: 'photo' }],
                problem_area: [{ mediaId: '2', captureType: 'photo' }],
                measurement_proof: [{ mediaId: '3', captureType: 'photo' }],
            },
        });
        strict_1.default.equal(manifest.isMediaValid, false);
        strict_1.default.deepEqual(manifest.missingMediaGroupIds, ['risk_area']);
    });
    (0, node_test_1.it)('accepts alias keys and ignores videos for photo count', () => {
        const manifest = (0, discovery_media_validation_1.buildMediaManifest)({
            answers: { demolition_needed: true },
            mediaByGroup: {
                general_area: [{ mediaId: 'g', captureType: 'photo' }],
                problem_area: [{ mediaId: 'p', captureType: 'photo' }],
                measurement_proof: [{ mediaId: 'm', captureType: 'photo' }],
                risky_area: [
                    { mediaId: 'v', captureType: 'video' },
                    { mediaId: 'r', captureType: 'photo', mediaGroupId: 'risky_area' },
                ],
            },
        });
        strict_1.default.equal(manifest.isMediaValid, true);
    });
    (0, node_test_1.it)('assertDiscoveryMediaReady throws Turkish message when missing', () => {
        strict_1.default.throws(() => (0, discovery_media_validation_1.assertDiscoveryMediaReady)({
            formAnswers: { plumbing_risk: true },
            mediaByGroup: {
                general_area: [{ mediaId: 'g', captureType: 'photo' }],
                problem_area: [{ mediaId: 'p', captureType: 'photo' }],
                measurement_proof: [{ mediaId: 'm', captureType: 'photo' }],
            },
        }), (err) => err.message.includes('Riskli Alan'));
    });
    (0, node_test_1.it)('duplicate report guard detects already submitted jobs', () => {
        strict_1.default.equal((0, discovery_media_validation_1.isDiscoveryReportAlreadySubmitted)({ discoveryReportCompleted: true }), true);
        strict_1.default.equal((0, discovery_media_validation_1.isDiscoveryReportAlreadySubmitted)({ discoveryStatus: 'report_submitted' }), true);
        strict_1.default.equal((0, discovery_media_validation_1.isDiscoveryReportAlreadySubmitted)({
            discoveryReport: { operatorId: 'op', submittedAt: 'x' },
        }), true);
        strict_1.default.equal((0, discovery_media_validation_1.isDiscoveryReportAlreadySubmitted)({}), false);
    });
});
