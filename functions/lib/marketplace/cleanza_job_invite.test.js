"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const notification_settings_defaults_1 = require("../notifications/notification_settings_defaults");
const event_catalog_1 = require("../notifications/event_catalog");
const cleanza_job_invite_1 = require("./cleanza_job_invite");
const create_customer_job_request_1 = require("./create_customer_job_request");
const provider_offer_eligibility_1 = require("./provider_offer_eligibility");
const job = {
    customerId: 'cleanza-account',
    cleanzaManaged: true,
    status: 'open',
    paymentStatus: 'not_paid',
};
const owner = { assistedBookingEnabled: true };
const provider = { providerStatus: 'approved' };
function decide(overrides = {}) {
    return (0, cleanza_job_invite_1.evaluateCleanzaInvite)({
        job: { ...job, ...overrides.job },
        owner: overrides.owner ?? owner,
        providerId: overrides.providerId ?? 'usta-1',
        provider: overrides.provider ?? provider,
    });
}
const denied = { code: 'failed-precondition' };
(0, node_test_1.describe)('Cleanza managed job offer access', () => {
    (0, node_test_1.it)('leaves ordinary jobs alone', () => {
        strict_1.default.equal((0, provider_offer_eligibility_1.assertCleanzaManagedAccess)('usta-1', { status: 'open' }), false);
        // An invite field on a non-managed job grants nothing.
        strict_1.default.equal((0, provider_offer_eligibility_1.assertCleanzaManagedAccess)('usta-1', { invitedProviderId: 'usta-1' }), false);
    });
    (0, node_test_1.it)('refuses every usta on a managed job nobody was invited to', () => {
        strict_1.default.throws(() => (0, provider_offer_eligibility_1.assertCleanzaManagedAccess)('usta-1', { cleanzaManaged: true }), denied);
        strict_1.default.throws(() => (0, provider_offer_eligibility_1.assertCleanzaManagedAccess)('', { cleanzaManaged: true }), denied);
    });
    (0, node_test_1.it)('admits only the invited usta', () => {
        const invited = { cleanzaManaged: true, invitedProviderId: 'usta-1' };
        strict_1.default.equal((0, provider_offer_eligibility_1.assertCleanzaManagedAccess)('usta-1', invited), true);
        strict_1.default.throws(() => (0, provider_offer_eligibility_1.assertCleanzaManagedAccess)('usta-2', invited), denied);
    });
    (0, node_test_1.it)('blocks a managed job in the offer gate even if it was re-opened to everyone', async () => {
        await strict_1.default.rejects((0, provider_offer_eligibility_1.assertProviderCanSubmitOffer)({
            providerId: 'usta-2',
            provider: {},
            job: { cleanzaManaged: true, visibleToNormalProviders: true },
        }), (error) => error.details?.code === 'cleanza-managed-job');
    });
    (0, node_test_1.it)('lets the invitee past the hidden flag, then applies the normal gates', async () => {
        await strict_1.default.rejects((0, provider_offer_eligibility_1.assertProviderCanSubmitOffer)({
            providerId: 'usta-1',
            provider: {},
            job: { cleanzaManaged: true, invitedProviderId: 'usta-1', visibleToNormalProviders: false },
        }), (error) => error.details?.code === 'provider-not-approved');
    });
});
(0, node_test_1.describe)('Cleanza invite guard', () => {
    (0, node_test_1.it)("accepts Cleanza's own open managed job and an approved usta", () => {
        strict_1.default.deepEqual(decide(), { ok: true });
        strict_1.default.deepEqual(decide({ job: { status: 'discovery_request_open' } }), { ok: true });
        strict_1.default.deepEqual(decide({ job: { status: 'offer_received' } }), { ok: true });
    });
    (0, node_test_1.it)("never invites onto a customer's own managed job", () => {
        for (const other of [{}, { assistedBookingEnabled: 'true' }, { assistedBookingEnabled: false }]) {
            strict_1.default.equal(decide({ owner: other }).ok, false);
        }
    });
    (0, node_test_1.it)('refuses ordinary, assigned, paying, closed and project desk jobs', () => {
        const blocked = [
            { cleanzaManaged: false },
            { providerId: 'usta-9' },
            { acceptedProviderId: 'usta-9' },
            { dispatchedToInternalTeam: true },
            { organizationId: 'org-1' },
            { status: 'payment_pending' },
            { status: 'completed' },
            { status: 'pending_phone_verification' },
            { paymentStatus: 'pending' },
            { projectDesk: { marketplaceBlocked: true } },
        ];
        for (const change of blocked) {
            strict_1.default.equal(decide({ job: change }).ok, false, JSON.stringify(change));
        }
    });
    (0, node_test_1.it)('refuses unapproved, mismatched test and self invites', () => {
        strict_1.default.equal(decide({ provider: { providerStatus: 'pending_review' } }).ok, false);
        strict_1.default.equal(decide({ provider: { providerStatus: 'approved', isTestAccount: true } }).ok, false);
        strict_1.default.equal(decide({ job: { isTestData: true } }).ok, false);
        strict_1.default.equal(decide({ providerId: 'cleanza-account' }).ok, false);
    });
});
(0, node_test_1.describe)('Cleanza invite writes', () => {
    (0, node_test_1.it)('opens offers for the invitee but stays hidden for old app builds', () => {
        const patch = (0, cleanza_job_invite_1.cleanzaInvitePatch)('usta-1');
        strict_1.default.equal(patch.invitedProviderId, 'usta-1');
        strict_1.default.equal(patch.status, 'open');
        strict_1.default.equal(patch.cleanzaManaged, true);
        strict_1.default.equal(patch.visibleToNormalProviders, false);
        strict_1.default.equal(patch.visibleToDiscoveryOperators, false);
        strict_1.default.equal(patch.requiresDiscovery, false);
    });
    (0, node_test_1.it)('marks only Cleanza bookings as invitable at creation', () => {
        strict_1.default.equal((0, create_customer_job_request_1.cleanzaManagedJobPatch)(true, true).cleanzaOperationalJob, true);
        strict_1.default.equal('cleanzaOperationalJob' in (0, create_customer_job_request_1.cleanzaManagedJobPatch)(true, false), false);
        strict_1.default.deepEqual((0, create_customer_job_request_1.cleanzaManagedJobPatch)(false, true), {});
    });
    (0, node_test_1.it)('has a transactional notification for the invited usta', () => {
        strict_1.default.equal(event_catalog_1.EVENT_COPY.jobInvitation.isMarketing, undefined);
        strict_1.default.equal(event_catalog_1.EVENT_COPY.jobInvitation.actionRoute, '/provider_job_detail');
        strict_1.default.deepEqual(notification_settings_defaults_1.DEFAULT_NOTIFICATION_SETTINGS.jobInvitation, {
            email: true,
            sms: true,
            inApp: true,
        });
    });
});
