/**
 * Who hears about a newly opened job (onJobCreated in index.ts). Same rules as
 * bidding (provider_match_helpers.ts), so an usta is told about exactly the
 * jobs they may bid on. The old query asked for `categories` and
 * `status: 'active'`, which no account writes, so it matched nobody.
 */
import {
  isEligibleDiscoveryProvider,
  isEligibleNormalProvider,
  providerCoversLocation,
  providerHasServiceAreaConfigured,
  providerMayWorkAt,
  providerServesCategory,
  ProviderUserDoc,
} from './provider_match_helpers';

type Json = Record<string, unknown>;

/** Statuses a job can be created in while nobody may bid on it yet. */
const NOT_OPEN_YET = new Set(['pending_phone_verification', 'project_review_required']);

/** false for test data, and for jobs no usta may see yet. */
export function announcesToProviders(job: Json): boolean {
  if (job.isTestData === true || job.jobKind === 'product_install' || job.cleanzaManaged === true) return false;
  // The chosen usta alone is asked (fixed_price_orders.ts).
  if (job.organizationId || job.fixedPriceOrder) return false;
  return !NOT_OPEN_YET.has(String(job.status ?? ''));
}

/** Ustas (discovery operators for a job that needs a site visit first) to tell about this job. */
export function providersToAlert(
  job: Json,
  providers: ProviderUserDoc[],
  /** The usta behind the customer's separate account: not told about their own job. */
  customerOwnerUid = '',
): ProviderUserDoc[] {
  if (!announcesToProviders(job)) return [];
  const discovery = job.requiresDiscovery === true;
  const location = {
    city: String(job.city ?? ''),
    district: String(job.district ?? ''),
    neighborhood: String(job.neighborhood ?? ''),
  };
  return providers.filter(
    (provider) =>
      provider.isTestAccount !== true &&
      provider.uid !== job.customerId &&
      provider.uid !== customerOwnerUid &&
      (discovery ? isEligibleDiscoveryProvider(provider) : isEligibleNormalProvider(provider)) &&
      (discovery || providerServesCategory(provider, job)) &&
      providerHasServiceAreaConfigured(provider) &&
      (discovery ? providerCoversLocation(provider, location) : providerMayWorkAt(provider, location)),
  );
}
