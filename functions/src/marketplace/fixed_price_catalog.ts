/**
 * "Fiyatlarım": the usta's fixed prices and district service fees.
 *
 * `providerFixedPrices/{uid}` is server only (no firestore.rules match), so the
 * usta's own amounts and other ustas' prices never reach a client directly.
 * Customers see nothing until `system_settings/fixedPrices.customerOpen` is
 * true; an usta can always look at their own page.
 */
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { assertStaffPermission, loadStaffContext } from '../admin/staff_permissions';
import { canonicalProvince } from '../admin/tr_provinces';
import { notifyStaffOfEvent } from '../notifications/staff_alert';
import { readFinanceConfig } from '../pricing/finance_config';
import { assertUserRateLimit, RATE_LIMITS } from '../security/abuse_rate_limit';
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import {
  FIXED_PRICE_SERVICES,
  FIXED_PRICE_TERMS,
  FIXED_PRICE_TERMS_VERSION,
  FixedPriceEntry,
  fixedPriceEntry,
  fixedPriceJobsFor,
  MAX_JOB_SUGGESTION_LENGTH,
  normalizeFixedPrices,
  normalizeServiceFees,
  pricesToConfirm,
  publicProviderProfile,
} from './fixed_price_core';
import { productCity } from './product_order_core';

type Json = Record<string, unknown>;
const db = () => adminFirestore();
const priceRef = (uid: string) => db().collection('providerFixedPrices').doc(uid);

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function requireUid(request: CallableRequest<Json>): string {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  return uid;
}

async function loadUser(uid: string): Promise<Json> {
  return (await db().collection('users').doc(uid).get()).data() ?? {};
}

function amounts(raw: unknown): Record<string, number> {
  const entries = Object.entries((raw ?? {}) as Json);
  return Object.fromEntries(entries.filter((e): e is [string, number] => typeof e[1] === 'number'));
}

export async function getMyFixedPricesHandler(request: CallableRequest<Json>) {
  const uid = requireUid(request);
  const [user, snap] = await Promise.all([loadUser(uid), priceRef(uid).get()]);
  const saved = snap.data() ?? {};
  const jobs = fixedPriceJobsFor(user);
  const city = productCity(saved.city ?? user.serviceCity ?? user.city);
  return {
    eligible: jobs.length > 0,
    city,
    services: Object.entries(FIXED_PRICE_SERVICES)
      .map(([serviceId, name]) => ({ serviceId, name, jobs: jobs.filter((job) => job.serviceId === serviceId) }))
      .filter((service) => service.jobs.length > 0),
    prices: amounts(saved.prices),
    fees: amounts(saved.fees),
    terms: {
      version: FIXED_PRICE_TERMS_VERSION,
      items: [...FIXED_PRICE_TERMS],
      accepted: saved.termsVersion === FIXED_PRICE_TERMS_VERSION,
    },
  };
}

export async function setMyFixedPricesHandler(request: CallableRequest<Json>) {
  const uid = requireUid(request);
  await assertUserRateLimit({ subjectId: uid, action: 'setMyFixedPrices', ...RATE_LIMITS.setMyFixedPrices });
  const data = request.data ?? {};
  const user = await loadUser(uid);
  const jobs = fixedPriceJobsFor(user);
  if (jobs.length === 0) {
    throw new HttpsError('failed-precondition', 'Sabit fiyat için onaylı usta hesabı ve listemizdeki bir hizmet alanı gerekir.');
  }
  const city = canonicalProvince(data.city);
  if (!city) throw new HttpsError('invalid-argument', 'İl seçin.');
  const prices = normalizeFixedPrices(data.prices, jobs);
  const fees = normalizeServiceFees(data.fees, city);
  const confirmed = Array.isArray(data.confirmedJobIds) ? data.confirmedJobIds.map(text) : [];

  // The confirm check compares with what is stored, so it reads in the same transaction.
  return db().runTransaction(async (tx) => {
    const before = (await tx.get(priceRef(uid))).data() ?? {};
    const termsKnown = before.termsVersion === FIXED_PRICE_TERMS_VERSION;
    if (!termsKnown && text(data.acceptedTermsVersion) !== FIXED_PRICE_TERMS_VERSION) {
      throw new HttpsError('failed-precondition', 'Kaydetmek için sabit fiyat kurallarını onaylayın.');
    }
    const ask = pricesToConfirm(prices, amounts(before.prices), confirmed);
    if (ask.length > 0) return { ok: false as const, confirmJobIds: ask };
    const ts = adminFieldValue().serverTimestamp();
    const isTestData = user.isTestAccount === true;
    // Whole record on purpose: a job or district left out is taken away.
    tx.set(priceRef(uid), {
      providerId: uid,
      city,
      prices,
      fees,
      jobIds: Object.keys(prices).sort(),
      districts: Object.keys(fees).sort(),
      termsVersion: FIXED_PRICE_TERMS_VERSION,
      termsAcceptedAt: termsKnown ? before.termsAcceptedAt ?? ts : ts,
      // Every save confirms the whole list; the stale-price reminder counts from here.
      confirmedAt: ts,
      createdAt: before.createdAt ?? ts,
      updatedAt: ts,
      isTestData,
      testRunId: isTestData ? text(user.activeSuperTestRunId) || text(user.testRunId) || null : null,
    });
    return { ok: true as const, jobCount: Object.keys(prices).length, districtCount: Object.keys(fees).length };
  });
}

/** "My job is not on the list": the team decides whether it is added. */
export async function suggestFixedPriceJobHandler(request: CallableRequest<Json>) {
  const uid = requireUid(request);
  const suggestion = text(request.data?.suggestion).replace(/\s+/g, ' ');
  if (suggestion.length < 5 || suggestion.length > MAX_JOB_SUGGESTION_LENGTH) {
    throw new HttpsError('invalid-argument', `İşi 5 ile ${MAX_JOB_SUGGESTION_LENGTH} harf arasında yazın.`);
  }
  await assertUserRateLimit({ subjectId: uid, action: 'suggestFixedPriceJob', ...RATE_LIMITS.suggestFixedPriceJob });
  const user = await loadUser(uid);
  if (fixedPriceJobsFor(user).length === 0) {
    throw new HttpsError('failed-precondition', 'Sabit fiyat için onaylı usta hesabı ve listemizdeki bir hizmet alanı gerekir.');
  }
  const isTestData = user.isTestAccount === true;
  await db().collection('fixedPriceJobSuggestions').add({
    providerId: uid,
    suggestion,
    status: 'new',
    isTestData,
    createdAt: adminFieldValue().serverTimestamp(),
  });
  if (!isTestData) {
    await notifyStaffOfEvent('Usta yeni sabit fiyatlı iş önerdi', suggestion, { type: 'fixed_price_suggestion' }).catch(
      (error) => console.error('FIXED_PRICE_SUGGESTION_ALERT_FAILED', { error: String(error) }),
    );
  }
  return { ok: true };
}

export async function getPublicProviderProfileHandler(request: CallableRequest<Json>) {
  const providerId = text(request.data?.providerId);
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(providerId)) throw new HttpsError('invalid-argument', 'Usta bilgisi gerekli.');
  const own = request.auth?.uid === providerId;
  const notFound = () => new HttpsError('not-found', 'Usta profili bulunamadı.');
  if (!own) {
    const settings = (await db().collection('system_settings').doc('fixedPrices').get()).data() ?? {};
    if (settings.customerOpen !== true) throw notFound();
  }
  const [user, snap, config] = await Promise.all([loadUser(providerId), priceRef(providerId).get(), readFinanceConfig()]);
  const saved = snap.data();
  // A test usta's page is only ever their own.
  if (!saved || (!own && user.isTestAccount === true) || fixedPriceJobsFor(user).length === 0) throw notFound();
  return publicProviderProfile(
    providerId,
    user,
    { city: productCity(saved.city), prices: amounts(saved.prices), fees: amounts(saved.fees) },
    config,
  );
}

/** CRM: which approved ustas have entered prices and which have not. Read only. */
export async function listProviderFixedPricesHandler(request: CallableRequest<Json>) {
  requireUid(request);
  assertStaffPermission(await loadStaffContext(request), 'providers.read');
  const users = db().collection('users');
  const [byType, byFlag, saved] = await Promise.all([
    users.where('userType', '==', 'provider').get(),
    users.where('isProvider', '==', true).get(),
    db().collection('providerFixedPrices').get(),
  ]);
  const savedById = new Map(saved.docs.map((doc) => [doc.id, doc.data()]));
  const userById = new Map([...byType.docs, ...byFlag.docs].map((doc) => [doc.id, doc.data()]));
  const ustas: FixedPriceEntry[] = [];
  for (const [uid, user] of userById) {
    const doc = savedById.get(uid);
    const entry = fixedPriceEntry(uid, user, doc ? {
      city: doc.city,
      prices: amounts(doc.prices),
      fees: amounts(doc.fees),
      confirmedAtMs: doc.confirmedAt?.toMillis?.() ?? null,
    } : null);
    if (entry) ustas.push(entry);
  }
  return { ustas: ustas.sort((a, b) => a.name.localeCompare(b.name, 'tr')) };
}

export const getMyFixedPrices = onCall({ enforceAppCheck: true }, getMyFixedPricesHandler);
export const setMyFixedPrices = onCall({ enforceAppCheck: true }, setMyFixedPricesHandler);
export const suggestFixedPriceJob = onCall({ enforceAppCheck: true }, suggestFixedPriceJobHandler);
export const getPublicProviderProfile = onCall({ enforceAppCheck: true }, getPublicProviderProfileHandler);
export const listProviderFixedPrices = onCall({ enforceAppCheck: true }, listProviderFixedPricesHandler);
