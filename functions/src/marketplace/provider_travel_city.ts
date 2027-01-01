/**
 * An usta away from home opens the province they are in for bids. The province
 * comes from the position of the device, worked out here with the same district
 * borders as the app; the usta cannot name one. `users.travelCity` and
 * `travelCityAt` are server only (firestore.rules), read by `activeTravelCity`
 * in provider_match_helpers.ts.
 *
 * What this cannot prove: a position is always reported by the device. Mock
 * locations Android marks are refused and App Check asks for a genuine app, but
 * a modified phone or a browser's developer tools can still send a false one.
 *
 * The position is never stored or logged.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { assertUserRateLimit, RATE_LIMITS } from '../security/abuse_rate_limit';
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { isApprovedProviderDoc, ProviderUserDoc } from './provider_match_helpers';

/** province -> district -> polygons -> rings; a ring is [lat, lng, lat, lng...] in units of `unit`. */
type Areas = { unit: number; areas: Record<string, Record<string, number[][][]>> };

/** A coarser fix (an address guessed from the internet line) could be in another province. */
const MAX_ACCURACY_M = 5000;

let areas: Areas | undefined;
/** Same file as the app's assets/data/tr_district_areas.json (test); loaded on first use. */
function loadAreas(): Areas {
  return (areas ??= JSON.parse(readFileSync(join(__dirname, '../../data/tr_district_areas.json'), 'utf8')) as Areas);
}

function crossesOdd(ring: number[], lat: number, lng: number): boolean {
  let odd = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const latI = ring[i], lngI = ring[i + 1], latJ = ring[j], lngJ = ring[j + 1];
    if (latI > lat !== latJ > lat && lng < ((lngJ - lngI) * (lat - latI)) / (latJ - latI) + lngI) odd = !odd;
  }
  return odd;
}

/** The province of a point, or null outside the provinces we have borders for. */
export function provinceAt(latitude: number, longitude: number): string | null {
  const { unit, areas: provinces } = loadAreas();
  const lat = latitude / unit, lng = longitude / unit;
  for (const [province, districts] of Object.entries(provinces)) {
    for (const polygons of Object.values(districts)) {
      // Odd number of crossings over all rings, so holes are left out.
      if (polygons.some((rings) => rings.filter((ring) => crossesOdd(ring, lat, lng)).length % 2 === 1)) return province;
    }
  }
  return null;
}

/**
 * The districts of one province from near to far, seen from `from`, measured
 * between their middles. Where we have no borders the order is alphabetical.
 */
export function districtsNearFirst(province: string, from: string, names: readonly string[]): string[] {
  const districts = loadAreas().areas[province] ?? {};
  const middle = (name: string): [number, number] | null => {
    const points = (districts[name] ?? []).flatMap((rings) => rings[0] ?? []);
    if (!points.length) return null;
    let lat = 0, lng = 0;
    for (let i = 0; i < points.length; i += 2) {
      lat += points[i];
      lng += points[i + 1];
    }
    return [(2 * lat) / points.length, (2 * lng) / points.length];
  };
  const start = middle(from);
  const distance = new Map(names.map((name) => {
    const to = start && middle(name);
    // 0.78: a degree of longitude against one of latitude in Türkiye.
    return [name, to ? Math.hypot(to[0] - start![0], (to[1] - start![1]) * 0.78) : Number.MAX_VALUE] as const;
  }));
  return [...names].sort((a, b) => distance.get(a)! - distance.get(b)! || a.localeCompare(b, 'tr'));
}

/** `{ close: true }`, or the position: `{ latitude, longitude, accuracy, mocked }`. */
export async function setProviderTravelCityHandler(request: CallableRequest<Record<string, unknown>>) {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const data = request.data ?? {};
  const ref = adminFirestore().collection('users').doc(uid);
  const FieldValue = adminFieldValue();
  if (data.close === true) {
    await ref.update({ travelCity: FieldValue.delete(), travelCityAt: FieldValue.delete() });
    return { travelCity: null };
  }

  await assertUserRateLimit({ subjectId: uid, action: 'setProviderTravelCity', ...RATE_LIMITS.setProviderTravelCity });
  const user = (await ref.get()).data() as ProviderUserDoc | undefined;
  if (!user || !isApprovedProviderDoc(user)) {
    throw new HttpsError('failed-precondition', 'Şehir dışı çalışma için onaylı usta hesabı gerekir.');
  }
  const { latitude, longitude, accuracy, mocked } = data;
  const inRange = (value: unknown, limit: number): value is number =>
    typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit;
  if (!inRange(latitude, 90) || !inRange(longitude, 180) || typeof accuracy !== 'number' || !(accuracy >= 0)) {
    throw new HttpsError('invalid-argument', 'Konumun alınamadı. Tekrar deneyebilirsin.');
  }
  if (mocked !== false) {
    throw new HttpsError('failed-precondition', 'Telefonunda sahte konum açık görünüyor. Kapatıp tekrar dene.');
  }
  if (accuracy > MAX_ACCURACY_M) {
    throw new HttpsError(
      'failed-precondition',
      'Konumun yeterince net değil. Telefonunun konumunu açıp açık bir yerde tekrar dene.',
    );
  }
  const travelCity = provinceAt(latitude, longitude);
  if (!travelCity) {
    throw new HttpsError('failed-precondition', 'Bulunduğun yerde henüz şehir dışı çalışma açılamıyor.');
  }
  await ref.update({ travelCity, travelCityAt: FieldValue.serverTimestamp() });
  return { travelCity };
}

export const setProviderTravelCity = onCall({ enforceAppCheck: true }, setProviderTravelCityHandler);
