/**
 * Ürün + Montaj pazaryeri (Faz A) — satıcı ürünleri, montaj bölgeleri,
 * Cleanza ürün onayı.
 *
 * Gizlilik ayrımı (usta yalnız kendi tutarını görür, müşteri yalnız toplamı):
 *  - `productListings/{id}`: herkese açık (yayındaysa), yalnız müşteri fiyatı
 *    (`customerBasePrice`, komisyon + KDV dahil, montajsız).
 *  - `productListings/{id}/private/seller`: ustanın ürün fiyatı + ek montaj.
 *  - `providerInstallZones/{uid}`: herkese açık ilçe → müşteri montaj fiyatı.
 *  - `providerInstallZones/{uid}/private/seller`: ilçe → ustanın montaj ücreti.
 * Tüm yazımlar yalnız bu callable'lardan (firestore.rules istemciye kapalı).
 */
import { canonicalProvince } from '../admin/tr_provinces';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { readFinanceConfig } from '../pricing/finance_config';
import { assertStaffPermission, loadStaffContext, writeStaffAudit } from '../admin/staff_permissions';
import { createNotificationForUser } from '../notifications/notification_engine';
import { sendEmailNotification } from '../notifications/email_provider';
import { NOTIFICATION_EMAIL_SECRETS } from '../notifications/notification_secrets';
import { notifyStaffOfEvent } from '../notifications/staff_alert';
import { resolveLeadAlertRecipient } from './provider_quick_lead';
import {
  customerDisplayPrice,
  normalizeInstallZoneFees,
  normalizeProductListingInput,
  parseOnBehalfOfProviderId,
  productCity,
  PRODUCT_SELLER_CAPABILITY,
  productSellerAllowed,
  productGateJobs,
  productTypeServiceId,
} from './product_order_core';
import { assertRegulatedWorkEligible } from './regulated_work_gate';
import { canInvoiceBuyer, PRODUCT_TAX_PLATE_MESSAGE } from '../payments/provider_finance_private';
import {
  hasAcceptedSellerTerms,
  recordSellerTermsAcceptance,
  SELLER_TERMS_ITEMS,
  SELLER_TERMS_REQUIRED_MESSAGE,
  SELLER_TERMS_TITLE,
  SELLER_TERMS_VERSION,
} from './product_seller_terms';

const db = () => adminFirestore();
const FieldValue = () => adminFieldValue();
const MAX_LISTINGS_PER_SELLER = 50;

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function requireUid(request: { auth?: { uid?: string } | null }): string {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  return uid;
}

async function loadApprovedSeller(uid: string): Promise<Record<string, unknown>> {
  const [capSnap, userSnap] = await Promise.all([
    db().collection('providerCapabilities').doc(`${uid}_${PRODUCT_SELLER_CAPABILITY}`).get(),
    db().collection('users').doc(uid).get(),
  ]);
  const user = (userSnap.data() ?? {}) as Record<string, unknown>;
  const verdict = productSellerAllowed(user, capSnap.exists ? text(capSnap.data()?.status) : null);
  if (!verdict.ok) {
    if (verdict.reason === 'not_provider') {
      throw new HttpsError('permission-denied', 'Ürün satışı yalnız usta hesaplarına açıktır.');
    }
    throw new HttpsError(
      'failed-precondition',
      verdict.reason === 'blocked'
        ? 'Ürün satışınız Cleanza tarafından durduruldu. Destek ile iletişime geçin.'
        : 'Ürün satmak için usta hesabınızın onaylanmış olması gerekir.',
    );
  }
  return user;
}

/** No tax plate, no product listing. Sandbox sellers only reach sandbox buyers. */
async function assertSellerCanInvoice(
  uid: string,
  user: Record<string, unknown>,
  message: string = PRODUCT_TAX_PLATE_MESSAGE,
): Promise<void> {
  if (user.isTestAccount === true) return;
  const finance = (await db().collection('providerFinancePrivate').doc(uid).get()).data() ?? {};
  if (!canInvoiceBuyer(finance)) throw new HttpsError('failed-precondition', message);
}

/**
 * Kimin hesabına yazılıyor? Normalde çağıran usta. `onBehalfOfProviderId`
 * verilirse çağıran `providers.approve` yetkili aktif ekip üyesi olmalı
 * (CRM "usta adına ürün ekle"); ilan yine ustanın adına açılır, satıcı
 * uygunluğu + belge kapısı ustaya göre çalışır, ürün yine Cleanza onayına düşer.
 */
async function resolveSellerActor(
  request: Parameters<typeof loadStaffContext>[0],
): Promise<{ sellerUid: string; staffUid: string | null }> {
  const uid = requireUid(request);
  const onBehalf = parseOnBehalfOfProviderId((request.data as Record<string, unknown> | undefined)?.onBehalfOfProviderId);
  if (!onBehalf) return { sellerUid: uid, staffUid: null };
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'providers.approve');
  return { sellerUid: onBehalf, staffUid: ctx.uid };
}

async function recordStaffSellerAction(input: {
  staffUid: string;
  sellerUid: string;
  eventType: 'product_listing_staff_upsert' | 'install_zones_staff_set';
  isTestData: boolean;
  listingId?: string;
  title?: string;
  notifyBody: string;
}): Promise<void> {
  await writeStaffAudit({
    eventType: input.eventType,
    targetType: input.listingId ? 'productListing' : 'providerInstallZones',
    actorUid: input.staffUid,
    providerId: input.sellerUid,
    listingId: input.listingId ?? null,
    title: input.title ?? null,
    isTestData: input.isTestData,
  });
  await createNotificationForUser(
    input.sellerUid,
    SELLER_NOTICE_EVENT,
    { title: "Cleanza ekibi Ürünlerim'i güncelledi", body: input.notifyBody, actionRoute: '/provider_products' },
    { channelAllowlist: ['inApp'] },
  ).catch(() => null);
}

/** Not 'jobStatusChanged': notification_policy drops it, so the seller never heard. */
export const SELLER_NOTICE_EVENT = 'providerApplicationStatus' as const;

export function listingReviewNotice(approved: boolean, title: string, reason: string) {
  const heading = approved ? 'Ürününüz yayında' : 'Ürününüz onaylanmadı';
  return {
    title: heading,
    body: approved ? `${title} artık müşterilere görünüyor.` : `${title}: ${reason}`,
    emailSubject: `Cleanza: ${heading}`,
    actionRoute: '/provider_products',
  };
}

/** A new submission by a real seller; editing a product already waiting stays quiet. */
export function listingNeedsTeamAlert(input: {
  staffUid: string | null;
  isTestData: boolean;
  previousStatus: string;
}): boolean {
  return !input.staffUid && !input.isTestData && input.previousStatus !== 'pending_review';
}

const TEAM_ALERT_TIMEOUT_MS = 5000;

/** Push + e-mail. Never throws: the product is already saved and waiting in the CRM. */
async function alertTeamOfListing(listingId: string, sellerName: string, title: string): Promise<void> {
  const line = `${sellerName} • ${title}`;
  const sends = [
    notifyStaffOfEvent('Yeni ürün onay bekliyor', line, { type: 'product_listing_review', listingId }),
    resolveLeadAlertRecipient().then((toEmail) =>
      sendEmailNotification({
        toEmail,
        subject: `Cleanza: Yeni ürün onay bekliyor — ${title}`,
        body: `${line}\n\nCRM > Ürünler bölümünden onaylayın ya da reddedin.`,
      }),
    ),
  ].map((send) =>
    Promise.resolve(send).catch((error) => console.error('PRODUCT_LISTING_TEAM_ALERT_FAILED', { listingId, error: String(error) })),
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.all(sends),
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, TEAM_ALERT_TIMEOUT_MS);
    }),
  ]);
  clearTimeout(timer);
}

function testMarkers(user: Record<string, unknown>, uid: string) {
  const isTestData = user.isTestAccount === true;
  return {
    isTestData,
    testRunId: isTestData
      ? text(user.activeSuperTestRunId ?? user.testRunId) || `legal_gate_${uid}`
      : null,
  };
}

export const upsertProductListing = onCall(
  { enforceAppCheck: true, secrets: [...NOTIFICATION_EMAIL_SECRETS] },
  async (request) => {
  const { sellerUid: uid, staffUid } = await resolveSellerActor(request);
  const user = await loadApprovedSeller(uid);
  await assertSellerCanInvoice(uid, user);
  const data = (request.data ?? {}) as Record<string, unknown>;
  const input = normalizeProductListingInput(data, uid);
  const listingId = text(data.listingId);
  const markers = testMarkers(user, uid);
  // Belgeli tür (sigorta, klima F-gaz, kombi doğalgaz): satıcı ilanı açarken
  // de türün hizmetindeki belge kapısından geçer, müşteri satın alınamayacak
  // ürün görmesin. grandfather modunda etkisiz; sipariş anında yeniden çalışır.
  for (const gateJob of productGateJobs([input.productType], input.title)) {
    await assertRegulatedWorkEligible({ providerId: uid, job: { ...gateJob, ...markers } });
  }

  let ref: FirebaseFirestore.DocumentReference;
  let creating = false;
  let previousStatus = '';
  if (listingId) {
    ref = db().collection('productListings').doc(listingId);
    const snap = await ref.get();
    if (!snap.exists || text(snap.data()?.providerId) !== uid) {
      throw new HttpsError('permission-denied', 'Bu ürün size ait değil.');
    }
    previousStatus = text(snap.data()?.status);
  } else {
    const count = await db().collection('productListings').where('providerId', '==', uid).count().get();
    if (count.data().count >= MAX_LISTINGS_PER_SELLER) {
      throw new HttpsError('resource-exhausted', `En fazla ${MAX_LISTINGS_PER_SELLER} ürün eklenebilir.`);
    }
    ref = db().collection('productListings').doc();
    creating = true;
  }

  // Satıcı şartları: yalnız satıcının kendisi onaylar. Ekip usta adına
  // kaydedebilir, ama onay ustada bekler (yayına alma o zaman açılır).
  let termsPending = false;
  if (!(await hasAcceptedSellerTerms(uid))) {
    if (staffUid) termsPending = true;
    else if (text(data.acceptedSellerTermsVersion) === SELLER_TERMS_VERSION) {
      await recordSellerTermsAcceptance(uid, markers);
    } else {
      throw new HttpsError('failed-precondition', SELLER_TERMS_REQUIRED_MESSAGE);
    }
  }

  const config = await readFinanceConfig();
  const ts = FieldValue().serverTimestamp();
  // A product is sold where its seller installs: the province of their zones.
  const zones = (await db().collection('providerInstallZones').doc(uid).get()).data() ?? {};
  const publicDoc: Record<string, unknown> = {
    listingId: ref.id,
    providerId: uid,
    providerName: text(user.fullName ?? user.name ?? user.displayName) || 'Cleanza Satıcısı',
    providerPhotoUrl: text(user.photoUrl ?? user.profileImageUrl) || null,
    serviceId: productTypeServiceId(input.productType),
    productType: input.productType,
    subType: input.subType,
    condition: input.condition,
    // 2. el beyanı müşteriye aynen gösterilir; sıfıra dönen ilanda silinir.
    usedDetails: input.usedDetails ?? FieldValue().delete(),
    title: input.title,
    description: input.description,
    dimensions: input.dimensions || null,
    images: input.images,
    inStock: input.inStock,
    city: productCity(zones.city),
    customerBasePrice: customerDisplayPrice(input.productPrice + input.extraInstallFee, config),
    // Her yeni ya da değişen ürün Cleanza onayına gider (belge §3.2).
    status: 'pending_review',
    submittedAt: ts,
    rejectionReason: FieldValue().delete(),
    ...markers,
    updatedAt: ts,
  };
  if (staffUid) {
    // Ekip girdi: kim girdi izi (onay ekranında ve denetimde görünür).
    publicDoc.lastEditedByStaffUid = staffUid;
    if (creating) publicDoc.createdByStaffUid = staffUid;
  }
  if (creating) {
    publicDoc.createdAt = ts;
    publicDoc.salesCount = 0;
    publicDoc.ratingSum = 0;
    publicDoc.ratingCount = 0;
  }
  const batch = db().batch();
  batch.set(ref, publicDoc, { merge: true });
  batch.set(ref.collection('private').doc('seller'), {
    providerId: uid,
    productPrice: input.productPrice,
    extraInstallFee: input.extraInstallFee,
    updatedAt: ts,
  });
  await batch.commit();
  if (staffUid) {
    await recordStaffSellerAction({
      staffUid,
      sellerUid: uid,
      eventType: 'product_listing_staff_upsert',
      isTestData: markers.isTestData,
      listingId: ref.id,
      title: input.title,
      notifyBody: termsPending
        ? `${input.title} adınıza eklendi. Yayına çıkması için Ürünlerim'den satıcı şartlarını onaylayın, fiyatı kontrol edin.`
        : `${input.title} adınıza eklendi, onaydan sonra yayında. Fiyatı Ürünlerim'den kontrol edin.`,
    });
  }
  if (listingNeedsTeamAlert({ staffUid, isTestData: markers.isTestData, previousStatus })) {
    await alertTeamOfListing(ref.id, String(publicDoc.providerName), input.title);
  }
  return { ok: true, listingId: ref.id, status: 'pending_review' };
  },
);

/**
 * Satıcı şartları: metin, sürüm ve satıcının onayı. `acceptVersion` yalnız
 * satıcının kendisinden kabul edilir; ekip usta adına yalnız durumu görür.
 */
export const productSellerTerms = onCall({ enforceAppCheck: true }, async (request) => {
  const { sellerUid, staffUid } = await resolveSellerActor(request);
  const acceptVersion = text(request.data?.acceptVersion);
  let accepted = await hasAcceptedSellerTerms(sellerUid);
  if (acceptVersion && !accepted) {
    if (staffUid) throw new HttpsError('permission-denied', 'Satıcı şartlarını yalnız usta kendisi onaylar.');
    if (acceptVersion !== SELLER_TERMS_VERSION) {
      throw new HttpsError('failed-precondition', 'Satıcı şartları güncellendi. Ekranı yenileyip yeniden okuyun.');
    }
    const user = await loadApprovedSeller(sellerUid);
    await recordSellerTermsAcceptance(sellerUid, testMarkers(user, sellerUid));
    accepted = true;
  }
  return { version: SELLER_TERMS_VERSION, title: SELLER_TERMS_TITLE, items: [...SELLER_TERMS_ITEMS], accepted };
});

export const setProductListingAvailability = onCall({ enforceAppCheck: true }, async (request) => {
  const uid = requireUid(request);
  const listingId = text(request.data?.listingId);
  const action = text(request.data?.action);
  if (!listingId || !['pause', 'activate', 'in_stock', 'out_of_stock'].includes(action)) {
    throw new HttpsError('invalid-argument', 'Ürün ve işlem gerekli.');
  }
  const ref = db().collection('productListings').doc(listingId);
  const listing = (await ref.get()).data() ?? {};
  if (text(listing.providerId) !== uid) throw new HttpsError('permission-denied', 'Bu ürün size ait değil.');
  const status = text(listing.status);
  const ts = FieldValue().serverTimestamp();
  if (action === 'in_stock' || action === 'out_of_stock') {
    await ref.set({ inStock: action === 'in_stock', updatedAt: ts }, { merge: true });
    return { ok: true, status };
  }
  if (action === 'pause') {
    if (status !== 'active') throw new HttpsError('failed-precondition', 'Yalnız yayındaki ürün durdurulabilir.');
    await ref.set({ status: 'paused', updatedAt: ts }, { merge: true });
    return { ok: true, status: 'paused' };
  }
  // activate: yalnız daha önce onaylanıp durdurulmuş, değişmemiş ürün.
  if (status !== 'paused' || listing.approvedAt == null) {
    throw new HttpsError('failed-precondition', 'Ürün Cleanza onayı bekliyor.');
  }
  await assertSellerCanInvoice(uid, await loadApprovedSeller(uid));
  if (!(await hasAcceptedSellerTerms(uid))) {
    throw new HttpsError('failed-precondition', SELLER_TERMS_REQUIRED_MESSAGE);
  }
  await ref.set({ status: 'active', updatedAt: ts }, { merge: true });
  return { ok: true, status: 'active' };
});

export const setProviderInstallZones = onCall({ enforceAppCheck: true }, async (request) => {
  const { sellerUid: uid, staffUid } = await resolveSellerActor(request);
  const user = await loadApprovedSeller(uid);
  const ref = db().collection('providerInstallZones').doc(uid);
  // The seller picks one province and installs in its districts. An app that
  // sends none (before 2026-12-21) keeps the province already saved.
  const asked = text(request.data?.city);
  const city = asked ? canonicalProvince(asked) : productCity((await ref.get()).data()?.city);
  if (!city) throw new HttpsError('invalid-argument', 'İl seçin.');
  const fees = normalizeInstallZoneFees(request.data?.fees, city);
  const config = await readFinanceConfig();
  const customerFees: Record<string, number> = {};
  for (const [district, fee] of Object.entries(fees)) {
    customerFees[district] = customerDisplayPrice(fee, config);
  }
  const ts = FieldValue().serverTimestamp();
  const batch = db().batch();
  // Their products follow them: a product is sold in its seller's province.
  const listings = await db().collection('productListings').where('providerId', '==', uid).get();
  for (const doc of listings.docs) {
    if (productCity(doc.data().city) !== city) batch.update(doc.ref, { city, updatedAt: ts });
  }
  batch.set(ref, {
    providerId: uid,
    city,
    districts: Object.keys(fees).sort(),
    customerFees,
    ...testMarkers(user, uid),
    updatedAt: ts,
  });
  batch.set(ref.collection('private').doc('seller'), { providerId: uid, fees, updatedAt: ts });
  await batch.commit();
  if (staffUid) {
    await recordStaffSellerAction({
      staffUid,
      sellerUid: uid,
      eventType: 'install_zones_staff_set',
      isTestData: testMarkers(user, uid).isTestData,
      notifyBody: `Montaj ilçeleriniz adınıza kaydedildi (${Object.keys(fees).length} ilçe). Ücretleri Ürünlerim'den kontrol edin.`,
    });
  }
  return { ok: true, districtCount: Object.keys(fees).length };
});

export const reviewProductListing = onCall(
  { enforceAppCheck: true, secrets: [...NOTIFICATION_EMAIL_SECRETS] },
  async (request) => {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'providers.approve');
  const listingId = text(request.data?.listingId);
  const decision = text(request.data?.decision);
  const reason = text(request.data?.reason).slice(0, 500);
  if (!listingId || !['approve', 'reject'].includes(decision)) {
    throw new HttpsError('invalid-argument', 'Ürün ve karar gerekli.');
  }
  if (decision === 'reject' && reason.length < 5) {
    throw new HttpsError('invalid-argument', 'Ret gerekçesi yazın.');
  }
  const ref = db().collection('productListings').doc(listingId);
  const listing = (await ref.get()).data();
  if (!listing) throw new HttpsError('not-found', 'Ürün bulunamadı.');
  if (text(listing.status) !== 'pending_review') {
    throw new HttpsError('failed-precondition', 'Ürün onay beklemiyor.');
  }
  if (decision === 'approve' && listing.isTestData !== true) {
    await assertSellerCanInvoice(
      text(listing.providerId),
      {},
      'Bu ustanın fatura için onaylanmış finans profili yok. Önce vergi bilgileri onaylanmalı.',
    );
  }
  if (decision === 'approve' && !(await hasAcceptedSellerTerms(text(listing.providerId)))) {
    throw new HttpsError(
      'failed-precondition',
      'Usta satıcı şartlarını henüz onaylamadı. Ürünlerim ekranından onaylayınca yayına alabilirsiniz.',
    );
  }
  const ts = FieldValue().serverTimestamp();
  await ref.set(
    decision === 'approve'
      ? { status: 'active', approvedAt: ts, firstApprovedAt: listing.firstApprovedAt ?? listing.approvedAt ?? ts,
          reviewedAt: ts, reviewedBy: ctx.uid, updatedAt: ts }
      : { status: 'rejected', rejectionReason: reason, reviewedAt: ts, reviewedBy: ctx.uid, updatedAt: ts },
    { merge: true },
  );
  await writeStaffAudit({
    eventType: 'product_listing_reviewed',
    targetType: 'productListing',
    actorUid: ctx.uid,
    listingId,
    providerId: text(listing.providerId),
    decision,
    reason: reason || null,
    isTestData: listing.isTestData === true,
  });
  // No SMS: a new SMS text needs the owner's approval.
  await createNotificationForUser(
    text(listing.providerId),
    SELLER_NOTICE_EVENT,
    listingReviewNotice(decision === 'approve', text(listing.title), reason),
    { channelAllowlist: ['inApp', 'email'] },
  ).catch(() => null);
  return { ok: true, status: decision === 'approve' ? 'active' : 'rejected' };
  },
);

/**
 * Staff put a live product at the front of the shop window ("Öne çıkan") or
 * take it back (owner, 2026-12-13). Nothing else writes `featured`: clients
 * cannot write a listing at all. `rank` 1-999, smaller comes first.
 */
export const setProductListingFeatured = onCall({ enforceAppCheck: true }, async (request) => {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'providers.approve');
  const listingId = text(request.data?.listingId);
  const featured = request.data?.featured;
  if (!listingId || typeof featured !== 'boolean') {
    throw new HttpsError('invalid-argument', 'Ürün ve öne çıkarma kararı gerekli.');
  }
  const rawRank = request.data?.rank;
  const rank = Math.floor(Number(rawRank));
  if (featured && rawRank != null && !(rank >= 1 && rank <= 999)) {
    throw new HttpsError('invalid-argument', 'Sıra 1 ile 999 arasında olmalı.');
  }
  const ref = db().collection('productListings').doc(listingId);
  const listing = (await ref.get()).data();
  if (!listing) throw new HttpsError('not-found', 'Ürün bulunamadı.');
  if (featured && text(listing.status) !== 'active') {
    throw new HttpsError('failed-precondition', 'Yalnız yayındaki ürün öne çıkarılabilir.');
  }
  const remove = FieldValue().delete();
  await ref.set(
    featured
      ? {
          featured: true,
          featuredRank: rawRank != null ? rank : remove,
          featuredAt: FieldValue().serverTimestamp(),
          featuredBy: ctx.uid,
        }
      : { featured: false, featuredRank: remove, featuredAt: remove, featuredBy: remove },
    { merge: true },
  );
  await writeStaffAudit({
    eventType: 'product_listing_featured',
    targetType: 'productListing',
    actorUid: ctx.uid,
    listingId,
    providerId: text(listing.providerId),
    featured,
    rank: featured && rawRank != null ? rank : null,
    isTestData: listing.isTestData === true,
  });
  return { ok: true, featured };
});
