"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const new_job_alert_1 = require("./new_job_alert");
// Fields as approval (applyProviderAccountStatus) and the usta profile really write them.
const usta = (uid, over = {}) => ({
    uid,
    userType: 'provider',
    isProvider: true,
    providerStatus: 'approved',
    isProviderApproved: true,
    isActive: true,
    documentsApproved: true,
    city: 'İzmir',
    serviceCategories: ['Su Tesisatı'],
    ...over,
});
const job = (over = {}) => ({
    customerId: 'musteri',
    status: 'open',
    category: 'Su Tesisatı',
    categoryId: 'su_tesisati',
    city: 'İzmir',
    district: 'Bornova',
    requiresDiscovery: false,
    ...over,
});
const told = (j, providers) => (0, new_job_alert_1.providersToAlert)(j, providers).map((p) => p.uid);
(0, node_test_1.describe)('new job alert', () => {
    (0, node_test_1.it)('leaves out the usta who asked for the job from a separate customer account', () => {
        const all = [usta('uygun'), usta('kendisi')];
        strict_1.default.deepEqual((0, new_job_alert_1.providersToAlert)(job(), all, 'kendisi').map((p) => p.uid), ['uygun']);
    });
    (0, node_test_1.it)('tells approved ustas of the same service and city, and nobody else', () => {
        const all = [
            usta('uygun'),
            usta('boyaci', { serviceCategories: ['Boya/Badana'] }),
            usta('ankara', { city: 'Ankara' }),
            usta('gezen', { city: 'Ankara', travelCity: 'İzmir', travelCityAt: { toMillis: () => Date.now() - 1000 } }),
            usta('bekleyen', { providerStatus: 'pending_review', isProviderApproved: false }),
            usta('durdurulan', { isActive: false }),
            usta('deneme', { isTestAccount: true }),
            usta('musteri'),
        ];
        strict_1.default.deepEqual(told(job(), all), ['uygun', 'gezen']);
    });
    (0, node_test_1.it)('stays silent for test jobs, Cleanza Halletsin, product orders, company jobs and jobs that are not open', () => {
        for (const over of [
            { isTestData: true },
            { cleanzaManaged: true },
            { jobKind: 'product_install' },
            { organizationId: 'firma' },
            { status: 'pending_phone_verification' },
            { status: 'project_review_required' },
        ]) {
            strict_1.default.deepEqual(told(job(over), [usta('uygun')]), [], JSON.stringify(over));
        }
    });
    (0, node_test_1.it)('a job that needs a site visit goes to discovery operators only', () => {
        const operator = usta('kesif', { isDiscoveryProvider: true, serviceCategories: [] });
        const paint = job({ category: 'Boya/Badana', categoryId: 'boya_badana', requiresDiscovery: true, status: 'discovery_request_open' });
        strict_1.default.deepEqual(told(paint, [operator, usta('boyaci', { serviceCategories: ['Boya/Badana'] })]), ['kesif']);
        strict_1.default.deepEqual(told(job(), [operator, usta('uygun')]), ['uygun']);
    });
});
