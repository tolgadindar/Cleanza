import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEFAULT_NOTIFICATION_SETTINGS } from '../notifications/notification_settings_defaults';
import { EVENT_COPY } from '../notifications/event_catalog';
import { cleanzaInvitePatch, evaluateCleanzaInvite } from './cleanza_job_invite';
import { cleanzaManagedJobPatch } from './create_customer_job_request';
import { assertCleanzaManagedAccess, assertProviderCanSubmitOffer } from './provider_offer_eligibility';

const job = {
  customerId: 'cleanza-account',
  cleanzaManaged: true,
  status: 'open',
  paymentStatus: 'not_paid',
};
const owner = { assistedBookingEnabled: true };
const provider = { providerStatus: 'approved' };

function decide(overrides: {
  job?: Record<string, unknown>;
  owner?: Record<string, unknown>;
  provider?: Record<string, unknown>;
  providerId?: string;
} = {}) {
  return evaluateCleanzaInvite({
    job: { ...job, ...overrides.job },
    owner: overrides.owner ?? owner,
    providerId: overrides.providerId ?? 'usta-1',
    provider: overrides.provider ?? provider,
  });
}

const denied = { code: 'failed-precondition' };

describe('Cleanza managed job offer access', () => {
  it('leaves ordinary jobs alone', () => {
    assert.equal(assertCleanzaManagedAccess('usta-1', { status: 'open' }), false);
    // An invite field on a non-managed job grants nothing.
    assert.equal(assertCleanzaManagedAccess('usta-1', { invitedProviderId: 'usta-1' }), false);
  });

  it('refuses every usta on a managed job nobody was invited to', () => {
    assert.throws(() => assertCleanzaManagedAccess('usta-1', { cleanzaManaged: true }), denied);
    assert.throws(() => assertCleanzaManagedAccess('', { cleanzaManaged: true }), denied);
  });

  it('admits only the invited usta', () => {
    const invited = { cleanzaManaged: true, invitedProviderId: 'usta-1' };
    assert.equal(assertCleanzaManagedAccess('usta-1', invited), true);
    assert.throws(() => assertCleanzaManagedAccess('usta-2', invited), denied);
  });

  it('blocks a managed job in the offer gate even if it was re-opened to everyone', async () => {
    await assert.rejects(
      assertProviderCanSubmitOffer({
        providerId: 'usta-2',
        provider: {},
        job: { cleanzaManaged: true, visibleToNormalProviders: true },
      }),
      (error: { details?: { code?: string } }) => error.details?.code === 'cleanza-managed-job',
    );
  });

  it('lets the invitee past the hidden flag, then applies the normal gates', async () => {
    await assert.rejects(
      assertProviderCanSubmitOffer({
        providerId: 'usta-1',
        provider: {},
        job: { cleanzaManaged: true, invitedProviderId: 'usta-1', visibleToNormalProviders: false },
      }),
      (error: { details?: { code?: string } }) => error.details?.code === 'provider-not-approved',
    );
  });
});

describe('Cleanza invite guard', () => {
  it("accepts Cleanza's own open managed job and an approved usta", () => {
    assert.deepEqual(decide(), { ok: true });
    assert.deepEqual(decide({ job: { status: 'discovery_request_open' } }), { ok: true });
    assert.deepEqual(decide({ job: { status: 'offer_received' } }), { ok: true });
  });

  it("never invites onto a customer's own managed job", () => {
    for (const other of [{}, { assistedBookingEnabled: 'true' }, { assistedBookingEnabled: false }]) {
      assert.equal(decide({ owner: other }).ok, false);
    }
  });

  it('refuses ordinary, assigned, paying, closed and project desk jobs', () => {
    const blocked: Array<Record<string, unknown>> = [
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
      assert.equal(decide({ job: change }).ok, false, JSON.stringify(change));
    }
  });

  it('refuses unapproved, mismatched test and self invites', () => {
    assert.equal(decide({ provider: { providerStatus: 'pending_review' } }).ok, false);
    assert.equal(decide({ provider: { providerStatus: 'approved', isTestAccount: true } }).ok, false);
    assert.equal(decide({ job: { isTestData: true } }).ok, false);
    assert.equal(decide({ providerId: 'cleanza-account' }).ok, false);
  });
});

describe('Cleanza invite writes', () => {
  it('opens offers for the invitee but stays hidden for old app builds', () => {
    const patch = cleanzaInvitePatch('usta-1');
    assert.equal(patch.invitedProviderId, 'usta-1');
    assert.equal(patch.status, 'open');
    assert.equal(patch.cleanzaManaged, true);
    assert.equal(patch.visibleToNormalProviders, false);
    assert.equal(patch.visibleToDiscoveryOperators, false);
    assert.equal(patch.requiresDiscovery, false);
  });

  it('marks only Cleanza bookings as invitable at creation', () => {
    assert.equal(cleanzaManagedJobPatch(true, true).cleanzaOperationalJob, true);
    assert.equal('cleanzaOperationalJob' in cleanzaManagedJobPatch(true, false), false);
    assert.deepEqual(cleanzaManagedJobPatch(false, true), {});
  });

  it('has a transactional notification for the invited usta', () => {
    assert.equal(EVENT_COPY.jobInvitation.isMarketing, undefined);
    assert.equal(EVENT_COPY.jobInvitation.actionRoute, '/provider_job_detail');
    assert.deepEqual(DEFAULT_NOTIFICATION_SETTINGS.jobInvitation, {
      email: true,
      sms: true,
      inApp: true,
    });
  });
});
