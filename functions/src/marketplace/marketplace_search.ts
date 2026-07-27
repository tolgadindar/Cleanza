/**
 * Phase 20 P1 — Customer marketplace provider search (privacy-safe, filtered).
 */
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { assertUserRateLimit, RATE_LIMITS } from '../security/abuse_rate_limit';
import { observeAppCheckToken } from '../security/app_check_policy';
import { text } from '../identity/phone_verification_core';

const db = () => adminFirestore();
const PAGE_SIZE = 20;

const CATEGORY_ALIASES: Record<string, string[]> = {
  pest_control: ['ilaçlama', 'ilaclama', 'pest', 'haşere', 'hasere'],
  periodic_maintenance: ['periyodik bakım', 'periyodik bakim', 'bakım', 'maintenance'],
};

function normalizeQuery(q: string): string {
  return q.toLowerCase().replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c').trim();
}

function matchesCategory(provider: Record<string, unknown>, query: string): boolean {
  const categories = [
    ...(Array.isArray(provider.categories) ? provider.categories : []),
    ...(Array.isArray(provider.serviceCategories) ? provider.serviceCategories : []),
    text(provider.primaryCategory),
    text(provider.profession),
  ].map((c) => normalizeQuery(String(c)));
  if (!query) return true;
  const nq = normalizeQuery(query);
  if (categories.some((c) => c.includes(nq) || nq.includes(c))) return true;
  for (const aliases of Object.values(CATEGORY_ALIASES)) {
    if (aliases.some((a) => normalizeQuery(a).includes(nq) || nq.includes(normalizeQuery(a)))) {
      if (categories.some((c) => aliases.some((a) => c.includes(normalizeQuery(a))))) return true;
    }
  }
  return false;
}

function isEligibleProvider(data: Record<string, unknown>): boolean {
  if (data.isActive === false || data.active === false) return false;
  if (data.approvalStatus && text(data.approvalStatus) !== 'approved') return false;
  if (data.marketplaceEligible === false) return false;
  if (data.suspended === true || data.isSuspended === true) return false;
  return true;
}

function sanitizeProviderResult(id: string, data: Record<string, unknown>) {
  return {
    providerId: id,
    displayName: text(data.publicDisplayName ?? data.displayName ?? data.name) || 'Usta',
    profession: text(data.profession ?? data.specialty),
    categories: Array.isArray(data.categories) ? data.categories : [],
    city: text(data.city),
    district: text(data.district),
    rating: Number(data.rating ?? data.averageRating ?? 0) || null,
    reviewCount: Number(data.reviewCount ?? 0) || 0,
    resultType: 'provider',
  };
}

function sanitizeCategoryResult(categoryId: string, title: string) {
  return { categoryId, title, resultType: 'category' };
}

export async function searchMarketplaceProvidersHandler(request: CallableRequest) {
  observeAppCheckToken(request, 'searchMarketplaceProviders');
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');

  await assertUserRateLimit({
    subjectId: uid,
    action: 'searchMarketplaceProviders',
    ...RATE_LIMITS.searchMarketplaceProviders,
  });

  const query = text(request.data?.query);
  const city = text(request.data?.city);
  const district = text(request.data?.district);
  const cursor = text(request.data?.cursor);
  const limit = Math.min(Math.max(Number(request.data?.limit ?? PAGE_SIZE), 1), PAGE_SIZE);

  let ref = db().collection('providers').where('approvalStatus', '==', 'approved').limit(200);
  if (city) ref = ref.where('city', '==', city) as typeof ref;

  const snap = await ref.get();
  const providers: ReturnType<typeof sanitizeProviderResult>[] = [];
  const categories: ReturnType<typeof sanitizeCategoryResult>[] = [];
  let skipped = 0;
  const start = cursor ? Number(cursor) : 0;

  for (const doc of snap.docs) {
    const data = doc.data() as Record<string, unknown>;
    if (!isEligibleProvider(data)) continue;
    if (district && text(data.district) !== district) continue;
    if (!matchesCategory(data, query)) continue;
    if (skipped < start) {
      skipped++;
      continue;
    }
    if (providers.length < limit) {
      providers.push(sanitizeProviderResult(doc.id, data));
    }
  }

  if (query) {
    const nq = normalizeQuery(query);
    for (const [categoryId, aliases] of Object.entries(CATEGORY_ALIASES)) {
      if (aliases.some((a) => normalizeQuery(a).includes(nq) || nq.includes(normalizeQuery(a)))) {
        categories.push(sanitizeCategoryResult(categoryId, aliases[0]));
      }
    }
  }

  const nextCursor = providers.length === limit ? String(start + limit) : null;
  return {
    ok: true,
    providers,
    categories,
    nextCursor,
    empty: providers.length === 0 && categories.length === 0,
  };
}

export const searchMarketplaceProviders = onCall({ region: 'us-central1' }, searchMarketplaceProvidersHandler);
