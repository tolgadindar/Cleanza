/**
 * Where is an usta priced? The one definition behind "a district and category
 * open only where an usta with a price is" (owner, 1 Jan 2027). Pure.
 */
import { canonicalDistrict } from '../admin/tr_provinces';
import { fixedPriceJobsFor, isStalePrice, timeMs } from './fixed_price_core';
import { productCity } from './product_order_core';

type Json = Record<string, unknown>;

export type PricedPlaces = {
  city: string;
  /** Districts with a service fee; 0 means the usta comes for free. */
  districts: string[];
  /** Services with at least one job price. */
  serviceIds: string[];
};

const amounts = (raw: unknown): [string, number][] =>
  Object.entries((raw ?? {}) as Json).filter((e): e is [string, number] => typeof e[1] === 'number');

/**
 * Null: not approved, no job price, no district, or a list nobody confirmed for
 * 60 days. `saved` is the usta's `providerFixedPrices` record.
 */
export function pricedPlaces(user: Json, saved: Json | undefined, nowMs: number): PricedPlaces | null {
  if (!saved || isStalePrice(timeMs(saved.confirmedAt), nowMs)) return null;
  const priced = new Set(amounts(saved.prices).map(([id]) => id));
  const serviceIds = [...new Set(fixedPriceJobsFor(user).filter((job) => priced.has(job.id)).map((job) => job.serviceId))];
  const city = productCity(saved.city);
  const districts = amounts(saved.fees).map(([name]) => canonicalDistrict(city, name) ?? name);
  return serviceIds.length > 0 && districts.length > 0 ? { city, districts, serviceIds } : null;
}

/**
 * The districts staff did not close in system_settings/fixedPrices.closedPlaces:
 * "Ankara" or "Ankara|Merkez", as a district name alone exists in several provinces.
 */
export function withoutClosedPlaces(settings: Json, city: string, districts: readonly string[]): string[] {
  const list = Array.isArray(settings.closedPlaces) ? settings.closedPlaces : [];
  const closed = new Set(list.map((place) => (typeof place === 'string' ? place.trim() : '')));
  return closed.has(city) ? [] : districts.filter((district) => !closed.has(`${city}|${district}`));
}
