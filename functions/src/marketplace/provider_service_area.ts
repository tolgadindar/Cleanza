/**
 * Province and districts of an APPROVED usta (owner, 30 Dec 2026).
 * firestore.rules keeps these fields closed to the usta once approved, so this
 * is the only way they change:
 *
 * - other districts of the same province: at once;
 * - another province: a request the team approves. Without that, naming a
 *   province here would be a way round provider_travel_city.ts, where another
 *   province is opened only from the position of the device;
 * - the team can also set both directly from the usta's record in the CRM.
 *
 * What moves with a new province: districts, service areas, neighborhoods and
 * the fixed-price service fees of the old one are cleared; job prices stay.
 * Offers already given and accepted jobs are not touched. Install zones of
 * products are chosen separately by the seller and stay as they are. The old
 * values are kept on the audit row. Approval, rating and rights are never
 * written here.
 *
 * `providerAreaRequests/{uid}` is server only (no firestore.rules match).
 */
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { assertStaffPermission, loadStaffContext, writeStaffAudit } from '../admin/staff_permissions';
import { canonicalDistrict, canonicalProvince } from '../admin/tr_provinces';
import { createNotificationForUser } from '../notifications/notification_engine';
import { notifyStaffOfEvent } from '../notifications/staff_alert';
import { assertUserRateLimit, RATE_LIMITS } from '../security/abuse_rate_limit';
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { isApprovedProviderDoc, ProviderUserDoc, servedProvince } from './provider_match_helpers';

type Json = Record<string, unknown>;
export type Area = { city: string; districts: string[] };

/** Same limit as the app: ProviderServiceArea.maxDistricts. */
export const MAX_SERVICE_DISTRICTS = 5;

const db = () => adminFirestore();
const userRef = (uid: string) => db().collection('users').doc(uid);
/** Older accounts have a second copy here, and the app lets it win over `users`. */
const copyRef = (uid: string) => db().collection('providers').doc(uid);
const requestRef = (uid: string) => db().collection('providerAreaRequests').doc(uid);
const priceRef = (uid: string) => db().collection('providerFixedPrices').doc(uid);

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const list = (value: unknown): string[] => (Array.isArray(value) ? value.map(text).filter(Boolean) : []);
const millis = (value: unknown): number | null =>
  (value as { toMillis?: () => number } | null | undefined)?.toMillis?.() ?? null;

/** The asked province and 1 to 5 of its districts, spelled as our list does. */
export function parseArea(data: Json): Area {
  const city = canonicalProvince(data.city);
  if (!city) throw new HttpsError('invalid-argument', 'Hizmet ilini seçin.');
  const districts = new Set<string>();
  for (const raw of Array.isArray(data.districts) ? data.districts : []) {
    const district = canonicalDistrict(city, raw);
    if (!district) throw new HttpsError('invalid-argument', `${city} ilinde böyle bir ilçe yok: ${text(raw).slice(0, 40)}`);
    districts.add(district);
  }
  if (districts.size === 0) throw new HttpsError('invalid-argument', 'En az 1 ilçe seçin.');
  if (districts.size > MAX_SERVICE_DISTRICTS) {
    throw new HttpsError('invalid-argument', `En fazla ${MAX_SERVICE_DISTRICTS} ilçe seçilebilir.`);
  }
  return { city, districts: [...districts] };
}

const sameArea = (a: Area, b: Area): boolean =>
  a.city === b.city && [...a.districts].sort().join('|') === [...b.districts].sort().join('|');

function isApprovedUsta(user: Json | undefined): user is Json {
  return !!user && text(user.providerStatus) !== 'closed' && isApprovedProviderDoc(user as ProviderUserDoc);
}

const pendingArea = (request: Json | undefined): Area | null =>
  request?.status === 'pending' ? { city: text(request.city), districts: list(request.districts) } : null;

type Applied = { user: Json; provinceChanged: boolean; before: Json };

/**
 * Writes the new area. [check] sees the usta and the open request inside the
 * same transaction and throws to stop it.
 */
async function applyArea(
  uid: string,
  area: Area,
  check: (user: Json, request: Json | undefined) => void,
  closeRequest: Json,
): Promise<Applied> {
  return db().runTransaction(async (tx) => {
    const [userSnap, requestSnap, priceSnap, copySnap] = [
      await tx.get(userRef(uid)),
      await tx.get(requestRef(uid)),
      await tx.get(priceRef(uid)),
      await tx.get(copyRef(uid)),
    ];
    const user = userSnap.data() as Json | undefined;
    if (!isApprovedUsta(user)) throw new HttpsError('failed-precondition', 'Usta hesabı onaylı değil.');
    const request = requestSnap.data() as Json | undefined;
    check(user, request);

    const FieldValue = adminFieldValue();
    const ts = FieldValue.serverTimestamp();
    const provinceChanged = servedProvince(user) !== area.city;
    const prices = priceSnap.data() as Json | undefined;
    const movesFees = !!prices && canonicalProvince(prices.city) !== area.city;
    const served = {
      serviceCity: area.city,
      serviceDistricts: area.districts,
      serviceAreas: area.districts.map((district) => `${area.city}/${district}`),
      // Older fields that matching still reads.
      approvedDistricts: FieldValue.delete(),
      districts: FieldValue.delete(),
      ...(provinceChanged ? { serviceNeighborhoods: [] } : {}),
      updatedAt: ts,
    };
    tx.update(userRef(uid), {
      ...served,
      // Opened for the province that is now the usta's own.
      ...(canonicalProvince(user.travelCity) === area.city
        ? { travelCity: FieldValue.delete(), travelCityAt: FieldValue.delete() }
        : {}),
    });
    // Without this the usta (and the CRM) keeps seeing the old districts.
    if (copySnap.data()) tx.update(copyRef(uid), served);
    if (movesFees) tx.update(priceRef(uid), { city: area.city, fees: {}, districts: [], updatedAt: ts });
    // New districts in the same province leave a request for another one open.
    if (request?.status === 'pending' && (provinceChanged || closeRequest.status === 'approved')) {
      tx.update(requestRef(uid), { ...closeRequest, decidedAt: ts });
    }
    return {
      user,
      provinceChanged,
      before: {
        serviceCity: user.serviceCity ?? null,
        serviceDistricts: list(user.serviceDistricts),
        serviceNeighborhoods: list(user.serviceNeighborhoods),
        approvedDistricts: list(user.approvedDistricts),
        ...(movesFees ? { fixedPriceCity: prices.city ?? null, fixedPriceFees: prices.fees ?? {} } : {}),
      },
    };
  });
}

function requestView(request: Json | undefined): Json | null {
  const area = pendingArea(request);
  return area ? { ...area, requestedAtMs: millis(request?.requestedAt) } : null;
}

const nameOf = (user: Json): string => text(user.displayName) || text(user.fullName) || 'Bir usta';

/** The usta's own area. action: get, save (city, districts) or cancel (the open request). */
export async function providerServiceAreaHandler(request: CallableRequest<Json>) {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const action = text(request.data?.action);
  if (action === 'get') return { request: requestView((await requestRef(uid).get()).data()) };

  await assertUserRateLimit({ subjectId: uid, action: 'saveProviderServiceArea', ...RATE_LIMITS.saveProviderServiceArea });
  const ts = adminFieldValue().serverTimestamp();
  if (action === 'cancel') {
    await db().runTransaction(async (tx) => {
      const open = (await tx.get(requestRef(uid))).data();
      if (open?.status === 'pending') tx.update(requestRef(uid), { status: 'cancelled', decidedAt: ts });
    });
    return { request: null };
  }
  if (action !== 'save') throw new HttpsError('invalid-argument', 'Bilinmeyen işlem.');

  const area = parseArea(request.data);
  const user = (await userRef(uid).get()).data() as Json | undefined;
  if (!isApprovedUsta(user)) throw new HttpsError('failed-precondition', 'Bu değişiklik için onaylı usta hesabı gerekir.');

  if (servedProvince(user) === area.city) {
    await applyArea(uid, area, (now) => {
      if (servedProvince(now) !== area.city) throw new HttpsError('aborted', 'Hizmet iliniz az önce değişti. Sayfayı yenileyin.');
    }, {});
    return { status: 'saved' as const, request: requestView((await requestRef(uid).get()).data()) };
  }

  const isTestData = user.isTestAccount === true || user.isTestData === true;
  const announce = await db().runTransaction(async (tx) => {
    const open = pendingArea((await tx.get(requestRef(uid))).data());
    if (open && sameArea(open, area)) return false;
    tx.set(requestRef(uid), {
      providerId: uid,
      status: 'pending',
      ...area,
      isTestData,
      requestedAt: ts,
    });
    return open?.city !== area.city;
  });
  if (announce && !isTestData) {
    await notifyStaffOfEvent(
      'Usta il değiştirmek istiyor',
      `${nameOf(user)}: ${servedProvince(user) ?? 'il yok'} yerine ${area.city} (${area.districts.join(', ')})`,
      { type: 'provider_area_request', userId: uid },
    ).catch((error) => console.error('PROVIDER_AREA_REQUEST_ALERT_FAILED', { error: String(error) }));
  }
  return { status: 'requested' as const, request: requestView((await requestRef(uid).get()).data()) };
}

async function tellUsta(uid: string, title: string, body: string): Promise<void> {
  await createNotificationForUser(
    uid,
    'providerApplicationStatus',
    { title, body, actionRoute: '/provider_home' },
    { channelAllowlist: ['inApp', 'email'] },
  ).catch((error) => console.error('PROVIDER_AREA_NOTICE_FAILED', { error: String(error) }));
}

/**
 * The team's side. action: list (open requests), get (one usta), approve
 * (with the city and districts shown on screen), reject (reason), set (city,
 * districts, reason).
 */
export async function reviewProviderServiceAreaHandler(request: CallableRequest<Json>) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'providers.approve');
  const data = request.data ?? {};
  const action = text(data.action);

  if (action === 'list') {
    const open = await db().collection('providerAreaRequests').where('status', '==', 'pending').get();
    const rows = await Promise.all(
      open.docs
        .filter((doc) => doc.data().isTestData !== true)
        .map(async (doc) => {
          const user = ((await userRef(doc.id).get()).data() ?? {}) as Json;
          return {
            providerId: doc.id,
            name: nameOf(user),
            phoneNumber: text(user.phoneNumber),
            currentCity: servedProvince(user) ?? '',
            ...requestView(doc.data()),
          };
        }),
    );
    return { requests: rows };
  }

  const providerId = text(data.providerId);
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(providerId)) throw new HttpsError('invalid-argument', 'Usta bilgisi gerekli.');
  if (action === 'get') return { request: requestView((await requestRef(providerId).get()).data()) };

  const reason = text(data.reason).slice(0, 500);
  const decided = { decidedBy: ctx.uid, reason: reason || null };
  const gone = () => new HttpsError('aborted', 'Talep bu arada değişti ya da kapandı. Sayfayı yenileyin.');
  const audit = (eventType: string, user: Json, extra: Json) =>
    writeStaffAudit({
      eventType,
      targetType: 'providerServiceArea',
      actorUid: ctx.uid,
      providerId,
      reason: reason || null,
      isTestData: user.isTestData === true || user.isTestAccount === true,
      ...extra,
    });

  if (action === 'reject') {
    if (reason.length < 5) throw new HttpsError('invalid-argument', 'Ustaya gidecek nedeni yazın (en az 5 karakter).');
    const ts = adminFieldValue().serverTimestamp();
    const asked = await db().runTransaction(async (tx) => {
      const open = pendingArea((await tx.get(requestRef(providerId))).data());
      if (!open) throw gone();
      tx.update(requestRef(providerId), { status: 'rejected', ...decided, decidedAt: ts });
      return open;
    });
    const user = ((await userRef(providerId).get()).data() ?? {}) as Json;
    await audit('provider_service_area_rejected', user, { asked });
    await tellUsta(
      providerId,
      'İl değişikliği talebiniz onaylanmadı',
      `${asked.city} talebiniz onaylanmadı. Neden: ${reason} Hizmet iliniz aynı kaldı.`,
    );
    return { ok: true as const };
  }

  if (action !== 'approve' && action !== 'set') throw new HttpsError('invalid-argument', 'Bilinmeyen işlem.');
  if (action === 'set' && reason.length < 5) throw new HttpsError('invalid-argument', 'Nedeni yazın (en az 5 karakter).');
  const area = parseArea(data);
  const { user, provinceChanged, before } = await applyArea(
    providerId,
    area,
    (_, open) => {
      if (action !== 'approve') return;
      const asked = pendingArea(open);
      if (!asked || !sameArea(asked, area)) throw gone();
    },
    { ...decided, status: action === 'approve' ? 'approved' : 'closed_by_staff' },
  );
  await audit(action === 'approve' ? 'provider_service_area_approved' : 'provider_service_area_set', user, { before, after: area });
  await tellUsta(
    providerId,
    provinceChanged ? `Hizmet iliniz artık ${area.city}` : 'Hizmet ilçeleriniz güncellendi',
    `${area.city}: ${area.districts.join(', ')}. ` +
      (provinceChanged
        ? 'Verdiğiniz teklifler ve aldığınız işler aynen sürüyor. Eski ildeki servis ücretleriniz kaldırıldı, ' +
          'yenilerini Fiyatlarım ekranından yazın. Ürün satıyorsanız montaj ilçelerinizi Ürünlerim ekranından kontrol edin.'
        : 'Fiyatlarım ekranındaki servis ücretlerinizi kontrol edin.'),
  );
  return { ok: true as const };
}

export const providerServiceArea = onCall({ enforceAppCheck: true }, providerServiceAreaHandler);
export const reviewProviderServiceArea = onCall({ enforceAppCheck: true }, reviewProviderServiceAreaHandler);
