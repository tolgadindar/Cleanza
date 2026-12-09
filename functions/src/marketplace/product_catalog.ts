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
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { readFinanceConfig } from '../pricing/finance_config';
import { assertStaffPermission, loadStaffContext, writeStaffAudit } from '../admin/staff_permissions';
import { createNotificationForUser } from '../notifications/notification_engine';
import {
  customerDisplayPrice,
  normalizeInstallZoneFees,
  normalizeProductListingInput,
  parseOnBehalfOfProviderId,
  PRODUCT_PILOT_CITY,
  PRODUCT_SELLER_CAPABILITY,
  productSellerAllowed,
  productGateJobs,
  productTypeServiceId,
} from './product_order_core';
import { assertRegulatedWorkEligible } from './regulated_work_gate';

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
  await createNotificationForUser(input.sellerUid, 'jobStatusChanged', {
    title: "Cleanza ekibi Ürünlerim'i güncelledi",
    body: input.notifyBody,
    actionRoute: '/provider_products',
  }).catch(() => null);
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

export const upsertProductListing = onCall({ enforceAppCheck: true }, async (request) => {
  const { sellerUid: uid, staffUid } = await resolveSellerActor(request);
  const user = await loadApprovedSeller(uid);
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
  if (listingId) {
    ref = db().collection('productListings').doc(listingId);
    const snap = await ref.get();
    if (!snap.exists || text(snap.data()?.providerId) !== uid) {
      throw new HttpsError('permission-denied', 'Bu ürün size ait değil.');
    }
  } else {
    const count = await db().collection('productListings').where('providerId', '==', uid).count().get();
    if (count.data().count >= MAX_LISTINGS_PER_SELLER) {
      throw new HttpsError('resource-exhausted', `En fazla ${MAX_LISTINGS_PER_SELLER} ürün eklenebilir.`);
    }
    ref = db().collection('productListings').doc();
    creating = true;
  }

  const config = await readFinanceConfig();
  const ts = FieldValue().serverTimestamp();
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
    city: PRODUCT_PILOT_CITY,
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
      notifyBody: `${input.title} adınıza eklendi, onaydan sonra yayında. Fiyatı Ürünlerim'den kontrol edin.`,
    });
  }
  return { ok: true, listingId: ref.id, status: 'pending_review' };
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
  await loadApprovedSeller(uid);
  await ref.set({ status: 'active', updatedAt: ts }, { merge: true });
  return { ok: true, status: 'active' };
});

export const setProviderInstallZones = onCall({ enforceAppCheck: true }, async (request) => {
  const { sellerUid: uid, staffUid } = await resolveSellerActor(request);
  const user = await loadApprovedSeller(uid);
  const fees = normalizeInstallZoneFees(request.data?.fees);
  const config = await readFinanceConfig();
  const customerFees: Record<string, number> = {};
  for (const [district, fee] of Object.entries(fees)) {
    customerFees[district] = customerDisplayPrice(fee, config);
  }
  const ts = FieldValue().serverTimestamp();
  const ref = db().collection('providerInstallZones').doc(uid);
  const batch = db().batch();
  batch.set(ref, {
    providerId: uid,
    city: PRODUCT_PILOT_CITY,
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

export const reviewProductListing = onCall({ enforceAppCheck: true }, async (request) => {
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
  const ts = FieldValue().serverTimestamp();
  await ref.set(
    decision === 'approve'
      ? { status: 'active', approvedAt: ts, reviewedAt: ts, reviewedBy: ctx.uid, updatedAt: ts }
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
  await createNotificationForUser(text(listing.providerId), 'jobStatusChanged', {
    title: decision === 'approve' ? 'Ürününüz yayında' : 'Ürününüz onaylanmadı',
    body: decision === 'approve'
      ? `${text(listing.title)} artık müşterilere görünüyor.`
      : `${text(listing.title)}: ${reason}`,
    actionRoute: '/provider_products',
  }).catch(() => null);
  return { ok: true, status: decision === 'approve' ? 'active' : 'rejected' };
});
