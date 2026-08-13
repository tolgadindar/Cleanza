"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const root = (0, node_path_1.join)(__dirname, '..', '..');
const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'regulated_reports.ts'), 'utf8');
(0, node_test_1.describe)('P1: regulated field reports carry categoryId — the corporate dashboard "Raporlar" section was hardcoded to an empty list and had no way to filter/label these', () => {
    (0, node_test_1.it)('submitPestApplicationReport stamps categoryId from the job', () => {
        const body = src.slice(src.indexOf('export const submitPestApplicationReport'), src.indexOf('/** Periodic maintenance visit report'));
        strict_1.default.match(body, /categoryId: String\(job\.category \?\? job\.serviceId \?\? ''\)/);
    });
    (0, node_test_1.it)('submitMaintenanceVisitReport stamps categoryId from the job', () => {
        const body = src.slice(src.indexOf('export const submitMaintenanceVisitReport'), src.indexOf('/** Correction creates a new record'));
        strict_1.default.match(body, /categoryId: String\(job\.category \?\? job\.serviceId \?\? ''\)/);
    });
    (0, node_test_1.it)('both reports still require organizationId to be carried from the job (needed for the corporate query)', () => {
        strict_1.default.match(src, /organizationId: job\.organizationId \?\? null/);
    });
    (0, node_test_1.it)('both reports remain immutable and require both before and after evidence', () => {
        strict_1.default.match(src, /immutable: true/);
        strict_1.default.match(src, /if \(beforeEvidence\.length === 0 \|\| afterEvidence\.length === 0\) \{/);
    });
    (0, node_test_1.it)('all four callables are registered in index.ts', () => {
        const indexSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'index.ts'), 'utf8');
        for (const name of [
            'submitPestApplicationReport',
            'submitMaintenanceVisitReport',
            'submitReportCorrection',
            'acknowledgeRegulatedReport',
        ]) {
            strict_1.default.match(indexSrc, new RegExp(name));
        }
    });
});
