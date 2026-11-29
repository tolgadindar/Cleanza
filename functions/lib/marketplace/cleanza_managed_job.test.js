"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const internal_team_dispatch_1 = require("../admin/internal_team_dispatch");
const create_customer_job_request_1 = require("./create_customer_job_request");
(0, node_test_1.describe)('Cleanza Halletsin job', () => {
    (0, node_test_1.it)('hides the job from every provider feed', () => {
        const patch = (0, create_customer_job_request_1.cleanzaManagedJobPatch)(true);
        strict_1.default.equal(patch.cleanzaManaged, true);
        strict_1.default.equal(patch.visibleToNormalProviders, false);
        strict_1.default.equal(patch.visibleToDiscoveryOperators, false);
    });
    (0, node_test_1.it)('changes nothing unless the flag is exactly true', () => {
        for (const value of [undefined, false, 'true', 1]) {
            strict_1.default.deepEqual((0, create_customer_job_request_1.cleanzaManagedJobPatch)(value), {});
        }
    });
    (0, node_test_1.it)('lets staff quote a managed discovery job, not an ordinary one', () => {
        strict_1.default.equal((0, internal_team_dispatch_1.isDispatchableJob)({ cleanzaManaged: true, status: 'discovery_request_open' }), true);
        strict_1.default.equal((0, internal_team_dispatch_1.isDispatchableJob)({ status: 'discovery_request_open' }), false);
        strict_1.default.equal((0, internal_team_dispatch_1.isDispatchableJob)({ cleanzaManaged: true, status: 'payment_pending' }), false);
    });
});
