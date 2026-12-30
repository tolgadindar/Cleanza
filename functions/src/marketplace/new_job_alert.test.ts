import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { providersToAlert } from './new_job_alert';
import type { ProviderUserDoc } from './provider_match_helpers';

// Fields as approval (applyProviderAccountStatus) and the usta profile really write them.
const usta = (uid: string, over: Record<string, unknown> = {}): ProviderUserDoc => ({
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
const job = (over: Record<string, unknown> = {}) => ({
  customerId: 'musteri',
  status: 'open',
  category: 'Su Tesisatı',
  categoryId: 'su_tesisati',
  city: 'İzmir',
  district: 'Bornova',
  requiresDiscovery: false,
  ...over,
});
const told = (j: Record<string, unknown>, providers: ProviderUserDoc[]) => providersToAlert(j, providers).map((p) => p.uid);

describe('new job alert', () => {
  it('leaves out the usta who asked for the job from a separate customer account', () => {
    const all = [usta('uygun'), usta('kendisi')];
    assert.deepEqual(providersToAlert(job(), all, 'kendisi').map((p) => p.uid), ['uygun']);
  });

  it('tells approved ustas of the same service and city, and nobody else', () => {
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
    assert.deepEqual(told(job(), all), ['uygun', 'gezen']);
  });

  it('stays silent for test jobs, Cleanza Halletsin, product orders, company jobs and jobs that are not open', () => {
    for (const over of [
      { isTestData: true },
      { cleanzaManaged: true },
      { jobKind: 'product_install' },
      { organizationId: 'firma' },
      { status: 'pending_phone_verification' },
      { status: 'project_review_required' },
    ]) {
      assert.deepEqual(told(job(over), [usta('uygun')]), [], JSON.stringify(over));
    }
  });

  it('a job that needs a site visit goes to discovery operators only', () => {
    const operator = usta('kesif', { isDiscoveryProvider: true, serviceCategories: [] });
    const paint = job({ category: 'Boya/Badana', categoryId: 'boya_badana', requiresDiscovery: true, status: 'discovery_request_open' });
    assert.deepEqual(told(paint, [operator, usta('boyaci', { serviceCategories: ['Boya/Badana'] })]), ['kesif']);
    assert.deepEqual(told(job(), [operator, usta('uygun')]), ['uygun']);
  });
});
