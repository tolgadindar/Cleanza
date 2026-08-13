"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const corporate_recurring_system_1 = require("./corporate_recurring_system");
const root = (0, node_path_1.join)(__dirname, '..', '..');
const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'corporate_recurring_system.ts'), 'utf8');
(0, node_test_1.describe)('P0: branch/location isolation — assertLocationAllowed', () => {
    (0, node_test_1.it)('allows unrestricted roles (empty allowedLocationIds) to act on any location', () => {
        strict_1.default.doesNotThrow(() => (0, corporate_recurring_system_1.assertLocationAllowed)({ permissions: { allowedLocationIds: [] } }, 'loc_a'));
        strict_1.default.doesNotThrow(() => (0, corporate_recurring_system_1.assertLocationAllowed)({ permissions: {} }, 'loc_a'));
    });
    (0, node_test_1.it)('allows a scoped member to act on their own allowed location', () => {
        strict_1.default.doesNotThrow(() => (0, corporate_recurring_system_1.assertLocationAllowed)({ permissions: { allowedLocationIds: ['loc_a', 'loc_b'] } }, 'loc_a'));
    });
    (0, node_test_1.it)('rejects a scoped member acting on a different branch location', () => {
        strict_1.default.throws(() => (0, corporate_recurring_system_1.assertLocationAllowed)({ permissions: { allowedLocationIds: ['loc_a'] } }, 'loc_b'));
    });
});
(0, node_test_1.describe)('P0: cumulative corporate budget enforcement is wired at approval time', () => {
    (0, node_test_1.it)('createCorporateRequest enforces branch/location scoping before creating a request', () => {
        const body = src.slice(src.indexOf('export const createCorporateRequest'), src.indexOf('export const approveCorporateRequest'));
        strict_1.default.match(body, /assertLocationAllowed\(membership, serviceLocationId\)/);
    });
    (0, node_test_1.it)('approveCorporateRequest enforces branch/location scoping and cumulative budget before reserving spend', () => {
        const body = src.slice(src.indexOf('export const approveCorporateRequest'), src.indexOf('export const recordCorporateServiceReport'));
        strict_1.default.match(body, /assertLocationAllowed\(membership, serviceLocationId\)/);
        strict_1.default.match(body, /assertCumulativeBudget\(\{/);
    });
    (0, node_test_1.it)('the cumulative budget helper rejects on monthly, location, and category overage', () => {
        const body = src.slice(src.indexOf('async function assertCumulativeBudget'), src.indexOf('export const createCorporateRequest'));
        strict_1.default.match(body, /MONTHLY_BUDGET_EXCEEDED/);
        strict_1.default.match(body, /LOCATION_BUDGET_EXCEEDED/);
        strict_1.default.match(body, /CATEGORY_BUDGET_EXCEEDED/);
    });
    (0, node_test_1.it)('the cumulative check sums only reserved/consumed reservations for the current organization', () => {
        const body = src.slice(src.indexOf('export async function assertCumulativeBudget'), src.indexOf('export const createCorporateRequest'));
        strict_1.default.match(body, /where\('organizationId', '==', organizationId\)/);
        strict_1.default.match(body, /where\('status', 'in', \['reserved', 'consumed'\]\)/);
        strict_1.default.match(body, /where\('createdAt', '>=', monthStart\)/);
    });
    (0, node_test_1.it)('supports excluding a reservation from the sum, so a job can be re-checked against its own final amount instead of double-counting its estimate', () => {
        const body = src.slice(src.indexOf('export async function assertCumulativeBudget'), src.indexOf('export const createCorporateRequest'));
        strict_1.default.match(body, /excludeReservationId\?: string/);
        strict_1.default.match(body, /if \(excludeReservationId && doc\.id === excludeReservationId\) continue;/);
    });
});
