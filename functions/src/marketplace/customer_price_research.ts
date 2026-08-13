/**
 * Canonical customer price-research requests (non-binding, not executable jobs).
 */
import { randomUUID } from 'crypto';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { assertUserRateLimit, RATE_LIMITS } from '../security/abuse_rate_limit';
import { observeAppCheckToken } from '../security/app_check_policy';
import { canonicalCategoryKey, isEligiblePriceResearchCategory } from './category_id_registry';
import { normalizeTr, hasText } from './text_normalize';

type Json = Record<string, unknown>;
type Environment = 'sandbox' | 'live';

export const PRICE_RESEARCH_STATUSES = [
  'collecting_prices',
  'price_indications_received',
  'customer_reviewing',
  'converted_to_job',
  'expired',
  'cancelled',
] as const;

export type PriceResearchStatus = (typeof PRICE_RESEARCH_STATUSES)[number];

const EXPIRY_DAYS = 14;

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function db() {
  return adminFirestore();
}

function correlationId(): string {
  return `pr_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function requestEnvironment(request: CallableRequest, testRunId?: string): Environment {
  const env = text(request.data?.environment);
  if (env === 'live' || env === 'sandbox') return env;
  if (testRunId) return 'sandbox';
  return 'live';
}

function researchRef(requestId: string) {
  return db().collection('customer_price_research').doc(requestId);
}

function indicationsCol(requestId: string) {
  return researchRef(requestId).collection('indications');
}

function expiresAtFromNow(days = EXPIRY_DAYS): Timestamp {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return Timestamp.fromDate(d);
}

function publicLocationLabel(city: string, district: string, neighborhood?: string): string {
  const parts = [neighborhood, district, city].filter((p): p is string => !!p && p.length > 0);
  return parts.join(', ');
}

function scopeSummary(description: string, serviceType: string): string {
  const desc = description.trim();
  if (desc.length <= 120) return desc;
  return `${desc.slice(0, 117)}...`;
}

function assertOpenForIndications(status: string): void {
  if (!['collecting_prices', 'price_indications_received', 'customer_reviewing'].includes(status)) {
    throw new HttpsError('failed-precondition', 'Bu fiyat araştırması artık yanıt kabul etmiyor.');
  }
}

export async function submitCustomerPriceResearchHandler(request: CallableRequest) {
  observeAppCheckToken(request, 'submitCustomerPriceResearch');
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');

  await assertUserRateLimit({
    subjectId: uid,
    action: 'submitCustomerPriceResearch',
    ...RATE_LIMITS.submitCustomerPriceResearch,
  });

  const categoryId = canonicalCategoryKey(request.data?.categoryId ?? request.data?.categoryName);
  const categoryName = text(request.data?.categoryName);
  const serviceType = text(request.data?.serviceType);
  const description = text(request.data?.description);
  const city = text(request.data?.city);
  const district = text(request.data?.district);
  const neighborhood = text(request.data?.neighborhood);
  const testRunId = text(request.data?.testRunId);
  const environment = requestEnvironment(request, testRunId);

  if (!isEligiblePriceResearchCategory(categoryId)) {
    throw new HttpsError('invalid-argument', 'Bu kategori için fiyat araştırması desteklenmiyor.');
  }
  if (!hasText(categoryName) || !hasText(serviceType)) {
    throw new HttpsError('invalid-argument', 'Kategori ve hizmet türü gerekli.');
  }
  if (!hasText(city) || !hasText(district)) {
    throw new HttpsError('invalid-argument', 'İl ve ilçe gerekli.');
  }
  if (description.length < 30) {
    throw new HttpsError('invalid-argument', 'İş açıklaması çok kısa veya geçersiz.');
  }

  const requestId = text(request.data?.requestId) || db().collection('customer_price_research').doc().id;
  const ref = researchRef(requestId);
  const categoryAnswers =
    request.data?.categoryAnswers && typeof request.data.categoryAnswers === 'object'
      ? (request.data.categoryAnswers as Json)
      : {};
  const media = Array.isArray(request.data?.media)
    ? (request.data.media as Json[]).slice(0, 12)
    : [];

  const record = {
    requestId,
    customerId: uid,
    categoryId,
    categoryName,
    serviceType,
    serviceId: text(request.data?.serviceId) || null,
    requestIntent: 'price_research_only',
    categoryAnswers,
    description,
    scopeSummary: scopeSummary(description, serviceType),
    media,
    mediaCount: media.length,
    city,
    district,
    neighborhood: neighborhood || null,
    publicLocation: publicLocationLabel(city, district, neighborhood),
    preferredDateType: text(request.data?.preferredDateType) || null,
    preferredTimeRange: text(request.data?.preferredTimeRange) || null,
    preferredDate: request.data?.preferredDate ?? null,
    urgency: text(request.data?.urgency) || 'price_research_only',
    status: 'collecting_prices' as PriceResearchStatus,
    indicationCount: 0,
    environment,
    isTestData: environment === 'sandbox' || Boolean(testRunId),
    testRunId: testRunId || null,
    convertedJobId: null,
    cancelledAt: null,
    expiresAt: expiresAtFromNow(),
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    correlationId: correlationId(),
  };

  await ref.set(record);

  const fullAddress = text(request.data?.fullAddress);
  if (fullAddress.length >= 10) {
    await ref.collection('private').doc('customer').set({
      fullAddress,
      addressNote: text(request.data?.addressNote) || null,
      customerId: uid,
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  return {
    ok: true,
    requestId,
    status: record.status,
    expiresAt: record.expiresAt.toDate().toISOString(),
  };
}

export async function listCustomerPriceResearchHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const limit = Math.min(Math.max(Number(request.data?.limit ?? 20), 1), 50);
  const snap = await db()
    .collection('customer_price_research')
    .where('customerId', '==', uid)
    .orderBy('createdAt', 'desc')
    .limit(limit)
    .get();
  const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return { ok: true, items };
}

export async function getCustomerPriceResearchHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const requestId = text(request.data?.requestId);
  if (!requestId) throw new HttpsError('invalid-argument', 'Kayıt kimliği gerekli.');

  const snap = await researchRef(requestId).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Fiyat araştırması bulunamadı.');
  const data = snap.data() as Json;
  if (text(data.customerId) !== uid) {
    throw new HttpsError('permission-denied', 'Bu kayda erişim yetkiniz yok.');
  }

  const indications = await indicationsCol(requestId).orderBy('createdAt', 'desc').get();
  const privateSnap = await researchRef(requestId).collection('private').doc('customer').get();

  return {
    ok: true,
    research: {
      id: snap.id,
      ...data,
      fullAddress: privateSnap.exists ? text(privateSnap.data()?.fullAddress) : null,
    },
    indications: indications.docs.map((d) => ({ id: d.id, ...d.data() })),
  };
}

export async function cancelCustomerPriceResearchHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const requestId = text(request.data?.requestId);
  if (!requestId) throw new HttpsError('invalid-argument', 'Kayıt kimliği gerekli.');

  const ref = researchRef(requestId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Fiyat araştırması bulunamadı.');
  const data = snap.data() as Json;
  if (text(data.customerId) !== uid) {
    throw new HttpsError('permission-denied', 'Bu kayda erişim yetkiniz yok.');
  }
  const status = text(data.status);
  if (status === 'converted_to_job' || status === 'cancelled') {
    throw new HttpsError('failed-precondition', 'Bu fiyat araştırması iptal edilemez.');
  }

  await ref.set(
    {
      status: 'cancelled',
      cancelledAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  return { ok: true, requestId, status: 'cancelled' };
}

export async function listProviderPriceResearchFeedHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');

  const city = text(request.data?.city);
  const limit = Math.min(Math.max(Number(request.data?.limit ?? 20), 1), 50);
  let query = db()
    .collection('customer_price_research')
    .where('status', '==', 'collecting_prices')
    .orderBy('createdAt', 'desc')
    .limit(limit);
  if (city) {
    query = db()
      .collection('customer_price_research')
      .where('status', '==', 'collecting_prices')
      .where('city', '==', city)
      .orderBy('createdAt', 'desc')
      .limit(limit);
  }
  const snap = await query.get();
  const items = snap.docs.map((d) => {
    const row = d.data() as Json;
    return {
      requestId: d.id,
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      serviceType: row.serviceType,
      publicLocation: row.publicLocation,
      scopeSummary: row.scopeSummary,
      mediaCount: row.mediaCount ?? 0,
      preferredDateType: row.preferredDateType,
      preferredTimeRange: row.preferredTimeRange,
      urgency: row.urgency,
      status: row.status,
      expiresAt: row.expiresAt,
      indicationCount: row.indicationCount ?? 0,
      isPriceResearch: true,
    };
  });
  return { ok: true, items };
}

export async function submitProviderPriceIndicationHandler(request: CallableRequest) {
  observeAppCheckToken(request, 'submitProviderPriceIndication');
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');

  await assertUserRateLimit({
    subjectId: uid,
    action: 'submitProviderPriceIndication',
    ...RATE_LIMITS.submitProviderPriceIndication,
  });

  const requestId = text(request.data?.requestId);
  const amountMin = Number(request.data?.amountMin ?? 0);
  const amountMax = Number(request.data?.amountMax ?? 0);
  const note = text(request.data?.note);
  const validityDays = Math.min(Math.max(Number(request.data?.validityDays ?? 7), 1), 30);
  const completionDays = Math.min(Math.max(Number(request.data?.completionDays ?? 3), 1), 90);
  const includedScope = text(request.data?.includedScope);
  const excludedScope = text(request.data?.excludedScope);

  if (!requestId) throw new HttpsError('invalid-argument', 'Kayıt kimliği gerekli.');
  if (amountMin <= 0 && amountMax <= 0) {
    throw new HttpsError('invalid-argument', 'Tahmini fiyat aralığı gerekli.');
  }

  const ref = researchRef(requestId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Fiyat araştırması bulunamadı.');
  const data = snap.data() as Json;
  assertOpenForIndications(text(data.status));

  const indicationRef = indicationsCol(requestId).doc();
  await indicationRef.set({
    indicationId: indicationRef.id,
    requestId,
    providerId: uid,
    amountMin: amountMin || amountMax,
    amountMax: amountMax || amountMin,
    currency: 'TRY',
    validityDays,
    completionDays,
    includedScope: includedScope || null,
    excludedScope: excludedScope || null,
    note: note || null,
    isBinding: false,
    status: 'submitted',
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    correlationId: correlationId(),
  });

  const newCount = Number(data.indicationCount ?? 0) + 1;
  const nextStatus: PriceResearchStatus =
    newCount > 0 ? 'price_indications_received' : 'collecting_prices';

  await ref.set(
    {
      indicationCount: newCount,
      status: nextStatus,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  return { ok: true, indicationId: indicationRef.id, status: nextStatus };
}

export async function convertPriceResearchToJobHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const requestId = text(request.data?.requestId);
  const selectedIndicationId = text(request.data?.selectedIndicationId);
  if (!requestId) throw new HttpsError('invalid-argument', 'Kayıt kimliği gerekli.');

  const ref = researchRef(requestId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Fiyat araştırması bulunamadı.');
  const data = snap.data() as Json;
  if (text(data.customerId) !== uid) {
    throw new HttpsError('permission-denied', 'Bu kayda erişim yetkiniz yok.');
  }
  const status = text(data.status);
  if (status === 'converted_to_job') {
    return { ok: true, requestId, convertedJobId: text(data.convertedJobId), alreadyConverted: true };
  }
  if (status === 'cancelled' || status === 'expired') {
    throw new HttpsError('failed-precondition', 'Bu fiyat araştırması işe dönüştürülemez.');
  }

  const jobId = text(request.data?.jobId) || db().collection('jobs').doc().id;
  const privateSnap = await ref.collection('private').doc('customer').get();
  const privateData = (privateSnap.data() ?? {}) as Json;

  const jobPayload = {
    jobId,
    customerId: uid,
    categoryId: text(data.categoryId),
    categoryName: text(data.categoryName),
    serviceType: text(data.serviceType),
    serviceName: text(data.serviceType),
    title: `${text(data.categoryName)} - ${text(data.serviceType)}`,
    description: text(data.description),
    city: text(data.city),
    district: text(data.district),
    neighborhood: text(data.neighborhood) || null,
    fullAddress: text(privateData.fullAddress) || null,
    answers: data.categoryAnswers ?? {},
    media: data.media ?? [],
    requestIntent: 'job_from_price_research',
    sourcePriceResearchId: requestId,
    selectedIndicationId: selectedIndicationId || null,
    urgency: text(data.urgency) || 'planli',
    preferredDateType: data.preferredDateType ?? null,
    preferredTimeRange: data.preferredTimeRange ?? null,
    environment: text(data.environment) || 'sandbox',
    testRunId: text(data.testRunId) || null,
    isTestData: data.isTestData === true,
    publish: request.data?.publish === true,
  };

  await ref.set(
    {
      status: 'converted_to_job',
      convertedJobId: jobId,
      selectedIndicationId: selectedIndicationId || null,
      convertedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      conversionPayload: jobPayload,
    },
    { merge: true },
  );

  return { ok: true, requestId, convertedJobId: jobId, conversionPayload: jobPayload };
}

export const submitCustomerPriceResearch = onCall(
  { region: 'us-central1' },
  submitCustomerPriceResearchHandler,
);
export const listCustomerPriceResearch = onCall(
  { region: 'us-central1' },
  listCustomerPriceResearchHandler,
);
export const getCustomerPriceResearch = onCall(
  { region: 'us-central1' },
  getCustomerPriceResearchHandler,
);
export const cancelCustomerPriceResearch = onCall(
  { region: 'us-central1' },
  cancelCustomerPriceResearchHandler,
);
export const listProviderPriceResearchFeed = onCall(
  { region: 'us-central1' },
  listProviderPriceResearchFeedHandler,
);
export const submitProviderPriceIndication = onCall(
  { region: 'us-central1' },
  submitProviderPriceIndicationHandler,
);
export const convertPriceResearchToJob = onCall(
  { region: 'us-central1' },
  convertPriceResearchToJobHandler,
);
