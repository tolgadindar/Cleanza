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
import { canonicalDistrict, canonicalProvince } from '../admin/tr_provinces';
import { notifyStaffOfEvent } from '../notifications/staff_alert';
import { readFinanceConfig } from '../pricing/finance_config';
import { assertUserRateLimit, RATE_LIMITS } from '../security/abuse_rate_limit';
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import {
  CALL_REASONS,
  compareFixedPrices,
  FIXED_PRICE_REMINDER_PAUSE_MS,
  FIXED_PRICE_TERMS,
  FIXED_PRICE_TERMS_VERSION,
  FixedPriceEntry,
  fixedPriceCallReason,
  fixedPriceCatalog,
  fixedPriceEntry,
  fixedPriceJob,
  fixedPriceJobsFor,
  fixedPriceProgress,
  isStalePrice,
  keptJobIds,
  livePrices,
  MAX_JOB_SUGGESTION_LENGTH,
  mayPriceJob,
  missingFixedPriceStep,
  normalizeFixedPrices,
  normalizeServiceFees,
  PRICE_CONFIRM_ASK_MS,
  pricedCoverage,
  pricedUstasOf,
  pricesToConfirm,
  publicProviderProfile,
  SEEN_WITHOUT_ORDER,
  timeMs as millis,
} from './fixed_price_core';
import { FIXED_PRICE_SERVICES } from './fixed_price_jobs';
import { isOrderable, openOrderDistricts } from './fixed_price_order_core';
import { FIXED_PRICE_ORDERS, fixedPriceOrderOptions, ustaCanTakeOrder } from './fixed_price_orders';
import { countOrders, PRICE_GAPS, PRICE_STATS, recordPriceSearch, seenInWindow, STATS_DAYS } from './fixed_price_stats';
import { productCity, productDistricts } from './product_order_core';
import { servedProvince } from './provider_match_helpers';
import { districtsNearFirst } from './provider_travel_city';
import { refreshUstaTierQuietly } from './usta_tier';
import { nextTierSteps, TIER_FOR_SCOPE, TIER_LABELS, ustaTierOf } from './usta_tier_core';

type Json = Record<string, unknown>;
const db = () => adminFirestore();
const priceRef = (uid: string) => db().collection('providerFixedPrices').doc(uid);
/** Server only, like the prices: first shown / opened and last dismissed time of the home page card. */
const reminderRef = (uid: string) => db().collection('fixedPriceReminders').doc(uid);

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
  const standing = await refreshUstaTierQuietly(uid);
  const [user, snap, stats, orders] = await Promise.all([
    loadUser(uid),
    priceRef(uid).get(),
    db().collection(PRICE_STATS).doc(uid).get(),
    db().collection(FIXED_PRICE_ORDERS).where('providerId', '==', uid).get(),
  ]);
  const now = Date.now();
  const seen = seenInWindow(stats.data()?.days, now);
  const orderCount = countOrders(orders.docs.map((doc) => doc.data()), now).get(uid) ?? 0;
  const saved = snap.data() ?? {};
  const kept = keptJobIds(saved);
  const trade = fixedPriceJobsFor(user);
  const jobs = trade.filter((job) => mayPriceJob(user, job, kept));
  const locked = trade.filter((job) => !jobs.includes(job));
  const city = servedProvince(user) ?? productCity(saved.city);
  // Fees written for another province say nothing about this one.
  const fees = productCity(saved.city) === city ? amounts(saved.fees) : {};
  return {
    eligible: jobs.length > 0,
    city,
    services: Object.entries(FIXED_PRICE_SERVICES)
      .map(([serviceId, name]) => ({ serviceId, name, jobs: jobs.filter((job) => job.serviceId === serviceId) }))
      .filter((service) => service.jobs.length > 0),
    prices: livePrices(user, saved),
    tier: {
      id: ustaTierOf(user),
      label: TIER_LABELS[ustaTierOf(user)],
      next: standing && nextTierSteps(standing),
      // Named, not priced: what the usta works towards.
      locked: (['orta', 'genis'] as const)
        .map((scope) => ({
          label: TIER_LABELS[TIER_FOR_SCOPE[scope]],
          jobs: locked.filter((job) => job.scope === scope).map((job) => job.title),
        }))
        .filter((group) => group.jobs.length > 0),
    },
    fees: Object.fromEntries(Object.entries(fees).map(([name, fee]) => [canonicalDistrict(city, name) ?? name, fee])),
    // The usta's own numbers only.
    activity: { days: STATS_DAYS, seen, orders: orderCount, review: seen >= SEEN_WITHOUT_ORDER && orderCount === 0 },
    stale: isStalePrice(millis(saved.confirmedAt), now),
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
  const home = servedProvince(user);
  if (home && city !== home) {
    throw new HttpsError(
      'failed-precondition',
      `Servis ücretleri hizmet verdiğiniz il (${home}) için yazılır. İlinizi Çalışma Bölgeleri ekranından değiştirebilirsiniz.`,
    );
  }
  const prices = normalizeFixedPrices(data.prices, jobs);
  const fees = normalizeServiceFees(data.fees, city);
  const confirmed = Array.isArray(data.confirmedJobIds) ? data.confirmedJobIds.map(text) : [];

  // The confirm check compares with what is stored, so it reads in the same transaction.
  return db().runTransaction(async (tx) => {
    const before = (await tx.get(priceRef(uid))).data() ?? {};
    const kept = keptJobIds(before);
    const locked = jobs.find((job) => prices[job.id] !== undefined && !mayPriceJob(user, job, kept));
    if (locked) {
      throw new HttpsError('failed-precondition', `${locked.title}: bu işe fiyat yazmak ${TIER_LABELS[TIER_FOR_SCOPE[locked.scope]]} kademesinde açılır.`);
    }
    const termsKnown = before.termsVersion === FIXED_PRICE_TERMS_VERSION;
    if (!termsKnown && text(data.acceptedTermsVersion) !== FIXED_PRICE_TERMS_VERSION) {
      throw new HttpsError('failed-precondition', 'Kaydetmek için sabit fiyat kurallarını onaylayın.');
    }
    const ask = pricesToConfirm(prices, amounts(before.prices), confirmed);
    if (ask.length > 0) return { ok: false as const, confirmJobIds: ask };
    const ts = adminFieldValue().serverTimestamp();
    const isTestData = user.isTestAccount === true;
    const step = (doc: { prices: Record<string, number>; fees: Record<string, number> }) => {
      const { jobCount, feeCount } = fixedPriceProgress(user, doc);
      return missingFixedPriceStep(jobCount, feeCount);
    };
    // A list that was already complete before this field existed was completed at its last save.
    const completedBefore = before.completedAt
      ?? (step({ prices: amounts(before.prices), fees: amounts(before.fees) }) === null ? before.confirmedAt : null)
      ?? null;
    // Whole record on purpose: a job or district left out is taken away.
    tx.set(priceRef(uid), {
      providerId: uid,
      city,
      prices,
      keptJobIds: kept.filter((id) => prices[id] !== undefined),
      fees,
      jobIds: Object.keys(prices).sort(),
      districts: Object.keys(fees).sort(),
      termsVersion: FIXED_PRICE_TERMS_VERSION,
      termsAcceptedAt: termsKnown ? before.termsAcceptedAt ?? ts : ts,
      // Every save confirms the whole list; the stale-price reminder counts from here.
      confirmedAt: ts,
      completedAt: completedBefore ?? (step({ prices, fees }) === null ? ts : null),
      createdAt: before.createdAt ?? ts,
      updatedAt: ts,
      isTestData,
      testRunId: isTestData ? text(user.activeSuperTestRunId) || text(user.testRunId) || null : null,
    });
    return { ok: true as const, jobCount: Object.keys(prices).length, districtCount: Object.keys(fees).length };
  });
}

/**
 * The card on the usta's home page that asks for the missing prices. The pause
 * after closing it is kept here, so it is the same on the phone and the web.
 * `event` records what the usta did; without one the call only reads.
 */
export async function fixedPriceReminderHandler(request: CallableRequest<Json>) {
  const uid = requireUid(request);
  const event = text(request.data?.event);
  if (event && !['shown', 'opened', 'dismissed'].includes(event)) {
    throw new HttpsError('invalid-argument', 'Bilinmeyen işlem.');
  }
  const [user, priceSnap] = await Promise.all([loadUser(uid), priceRef(uid).get()]);
  const saved = priceSnap.data() ?? {};
  const { jobCount, feeCount } = fixedPriceProgress(user, { prices: livePrices(user, saved), fees: amounts(saved.fees) });
  const step = fixedPriceJobsFor(user).length === 0
    ? null
    : missingFixedPriceStep(jobCount, feeCount)
      // Complete, but due to be looked at again. An app from before this step shows no card.
      ?? (isStalePrice(millis(saved.confirmedAt), Date.now(), PRICE_CONFIRM_ASK_MS) ? 'confirm' as const : null);
  if (!step) return { show: false as const };

  if (event) {
    await assertUserRateLimit({ subjectId: uid, action: 'fixedPriceReminder', ...RATE_LIMITS.fixedPriceReminder });
    await db().runTransaction(async (tx) => {
      const before = (await tx.get(reminderRef(uid))).data() ?? {};
      const ts = adminFieldValue().serverTimestamp();
      tx.set(reminderRef(uid), {
        ...before,
        providerId: uid,
        shownAt: before.shownAt ?? ts,
        ...(event === 'opened' ? { openedAt: before.openedAt ?? ts } : {}),
        ...(event === 'dismissed' ? { dismissedAt: ts } : {}),
        isTestData: user.isTestAccount === true,
      });
    });
    return { ok: true as const };
  }

  const reminder = (await reminderRef(uid).get()).data() ?? {};
  const pauseLeft = (millis(reminder.dismissedAt) ?? 0) + FIXED_PRICE_REMINDER_PAUSE_MS - Date.now();
  if (pauseLeft > 0) return { show: false as const, againInMs: pauseLeft };
  return { show: true as const, step, jobCount, feeCount };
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

const coverageOf = (user: Json, saved: Json) => pricedCoverage(
  user,
  { city: saved.city, prices: livePrices(user, saved), fees: amounts(saved.fees), confirmedAtMs: millis(saved.confirmedAt) },
  Date.now(),
);

async function openToCustomers(): Promise<boolean> {
  return (await db().collection('system_settings').doc('fixedPrices').get()).data()?.customerOpen === true;
}

/** Prices are open to customers, or this is a test account trying them before that. */
async function customersMayLook(viewer: Json): Promise<boolean> {
  return viewer.isTestAccount === true || openToCustomers();
}

/**
 * Prices are for customers. An usta account sees only its own, never those of
 * another usta (owner decision 30 Dec 2026).
 */
function isOtherUsta(viewer: Json): boolean {
  return viewer.userType === 'provider' || viewer.isProvider === true;
}

export async function getPublicProviderProfileHandler(request: CallableRequest<Json>) {
  const providerId = text(request.data?.providerId);
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(providerId)) throw new HttpsError('invalid-argument', 'Usta bilgisi gerekli.');
  const own = request.auth?.uid === providerId;
  const notFound = () => new HttpsError('not-found', 'Usta profili bulunamadı.');
  const viewer = request.auth?.uid && !own ? await loadUser(request.auth.uid) : {};
  if (!own && (isOtherUsta(viewer) || !(await customersMayLook(viewer)))) throw notFound();
  const [user, snap, config] = await Promise.all([loadUser(providerId), priceRef(providerId).get(), readFinanceConfig()]);
  const saved = snap.data();
  // Test accounts see test ustas only, and nobody else sees those.
  if (!saved || (!own && (user.isTestAccount === true) !== (viewer.isTestAccount === true)) || fixedPriceJobsFor(user).length === 0) throw notFound();
  if (!own && !coverageOf(user, saved)) throw notFound();
  return {
    ...publicProviderProfile(
      providerId,
      user,
      { city: productCity(saved.city), prices: livePrices(user, saved), fees: amounts(saved.fees) },
      config,
    ),
    // Tells the usta whether customers see this page yet.
    customerOpen: own ? await openToCustomers() : true,
    order: own ? null : await fixedPriceOrderOptions({ viewer, viewerId: text(request.auth?.uid), user, saved }),
  };
}

/**
 * "Fiyat Araştırması": what the ustas of a district ask for one job. With a
 * place alone it answers with every usta who has a price there, with neither it
 * answers with the job list. `open: false` tells the app to keep its
 * older estimate form. `ordering` says whether this job can be ordered at the
 * price in this district at all, `canOrder` which usta can take it now; those
 * come first.
 */
export async function getFixedPriceComparisonHandler(request: CallableRequest<Json>) {
  const viewer = request.auth?.uid ? await loadUser(request.auth.uid) : {};
  const forTest = viewer.isTestAccount === true;
  if (isOtherUsta(viewer) || !(await customersMayLook(viewer))) return { open: false as const };
  const jobId = text(request.data?.jobId);
  if (!jobId && !text(request.data?.district)) return { open: true as const, services: fixedPriceCatalog() };
  const city = canonicalProvince(request.data?.city);
  const district = text(request.data?.district);
  if (jobId && !fixedPriceJob(jobId)) throw new HttpsError('invalid-argument', 'Listeden bir iş seçin.');
  if (!city || !productDistricts(city).includes(district)) {
    throw new HttpsError('invalid-argument', 'İl ve ilçe seçin.');
  }
  const lists = db().collection('providerFixedPrices');
  const snap = await (jobId ? lists.where('jobIds', 'array-contains', jobId) : lists.where('city', '==', city)).get();
  const saved = snap.docs.filter((doc) => (doc.data().isTestData === true) === forTest
    && canonicalProvince(doc.data().city) === city);
  const [config, all] = await Promise.all([
    readFinanceConfig(),
    Promise.all(saved.map(async (doc) => {
      const user = await loadUser(doc.id);
      return {
        providerId: doc.id,
        user,
        doc: doc.data(),
        saved: { city, prices: livePrices(user, doc.data()), fees: amounts(doc.data().fees) },
      };
    })),
  ]);
  const ustas = all.filter((usta) => coverageOf(usta.user, usta.doc) !== null);
  if (!jobId) {
    const found = pricedUstasOf({ ustas, city, district, config, forTest });
    return { open: true as const, ustas: found.ustas, otherDistricts: districtsNearFirst(city, district, found.otherDistricts) };
  }
  const { offers, otherDistricts } = compareFixedPrices({ ustas, jobId, city, district, config, forTest });
  if (!forTest) await recordPriceSearch({ jobId, city, district, providerIds: offers.map((offer) => offer.providerId) });

  const settings = (await db().collection('system_settings').doc('fixedPrices').get()).data() ?? {};
  const ordering = isOrderable(jobId) && openOrderDistricts(settings, { id: text(request.auth?.uid), isTest: forTest }, city, [district]).length > 0;
  const userById = new Map(ustas.map((usta) => [usta.providerId, usta.user]));
  const answered = await Promise.all(offers.map(async (offer) => ({
    ...offer,
    canOrder: ordering && await ustaCanTakeOrder({
      viewer,
      viewerId: request.auth?.uid ?? '',
      providerId: offer.providerId,
      user: userById.get(offer.providerId)!,
      jobId,
      city,
      district,
    }),
  })));
  return {
    open: true as const,
    ordering,
    // Stable: inside each half the lowest total stays first.
    offers: answered.sort((a, b) => Number(b.canOrder) - Number(a.canOrder)),
    otherDistricts: districtsNearFirst(city, district, otherDistricts),
  };
}

/**
 * CRM: which approved ustas have entered prices and which have not, whom to talk
 * to today and why, and the searches that found no price. Read only.
 */
export async function listProviderFixedPricesHandler(request: CallableRequest<Json>) {
  requireUid(request);
  assertStaffPermission(await loadStaffContext(request), 'providers.read');
  const users = db().collection('users');
  const [byType, byFlag, saved, cards, stats, gaps, orders] = await Promise.all([
    users.where('userType', '==', 'provider').get(),
    users.where('isProvider', '==', true).get(),
    db().collection('providerFixedPrices').get(),
    db().collection('fixedPriceReminders').get(),
    db().collection(PRICE_STATS).get(),
    db().collection(PRICE_GAPS).orderBy('count', 'desc').limit(20).get(),
    db().collection(FIXED_PRICE_ORDERS).get(),
  ]);
  const now = Date.now();
  const statsById = new Map(stats.docs.map((doc) => [doc.id, doc.data()]));
  const ordersById = countOrders(orders.docs.map((doc) => doc.data()), now);
  const cardById = new Map(cards.docs.map((doc) => [doc.id, doc.data()]));
  const savedById = new Map(saved.docs.map((doc) => [doc.id, doc.data()]));
  const userById = new Map([...byType.docs, ...byFlag.docs].map((doc) => [doc.id, doc.data()]));
  const ustas: (FixedPriceEntry & { seen: number; orders: number; contactedAtMs: number | null; callReason: string | null })[] = [];
  for (const [uid, user] of userById) {
    const doc = savedById.get(uid);
    const entry = fixedPriceEntry(uid, user, doc ? {
      city: doc.city,
      prices: livePrices(user, doc),
      fees: amounts(doc.fees),
      confirmedAtMs: millis(doc.confirmedAt),
    } : null, {
      shownAtMs: millis(cardById.get(uid)?.shownAt),
      openedAtMs: millis(cardById.get(uid)?.openedAt),
      completedAtMs: millis(doc?.completedAt),
    });
    if (!entry) continue;
    const seen = seenInWindow(statsById.get(uid)?.days, now);
    const orderCount = ordersById.get(uid) ?? 0;
    const contactedAtMs = millis(statsById.get(uid)?.contactedAt);
    const callReason = fixedPriceCallReason({
      entry, seen, orders: orderCount, contactedAtMs, optedOut: user.outreachOptOut === true, nowMs: now,
    });
    ustas.push({ ...entry, seen, orders: orderCount, contactedAtMs, callReason });
  }
  return {
    ustas: ustas.sort((a, b) => a.name.localeCompare(b.name, 'tr')),
    callReasons: [...CALL_REASONS],
    gaps: gaps.docs.map((doc) => doc.data()).map((gap) => ({
      title: fixedPriceJob(text(gap.jobId))?.title ?? text(gap.jobId),
      city: gap.city,
      district: gap.district,
      count: gap.count,
    })),
  };
}

/** CRM "Görüşüldü": keeps the usta off the call list for a week. Sends nothing. */
export async function markFixedPriceContactHandler(request: CallableRequest<Json>) {
  const uid = requireUid(request);
  assertStaffPermission(await loadStaffContext(request), 'providers.read');
  const providerId = text(request.data?.providerId);
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(providerId) || fixedPriceJobsFor(await loadUser(providerId)).length === 0) {
    throw new HttpsError('invalid-argument', 'Usta bilgisi gerekli.');
  }
  await db().collection(PRICE_STATS).doc(providerId).set(
    { contactedAt: adminFieldValue().serverTimestamp(), contactedBy: uid },
    { merge: true },
  );
  return { ok: true as const };
}

export const getMyFixedPrices = onCall({ enforceAppCheck: true }, getMyFixedPricesHandler);
export const setMyFixedPrices = onCall({ enforceAppCheck: true }, setMyFixedPricesHandler);
export const fixedPriceReminder = onCall({ enforceAppCheck: true }, fixedPriceReminderHandler);
export const suggestFixedPriceJob = onCall({ enforceAppCheck: true }, suggestFixedPriceJobHandler);
export const getPublicProviderProfile = onCall({ enforceAppCheck: true }, getPublicProviderProfileHandler);
export const getFixedPriceComparison = onCall({ enforceAppCheck: true }, getFixedPriceComparisonHandler);
export const markFixedPriceContact = onCall({ enforceAppCheck: true }, markFixedPriceContactHandler);
export const listProviderFixedPrices = onCall({ enforceAppCheck: true }, listProviderFixedPricesHandler);
