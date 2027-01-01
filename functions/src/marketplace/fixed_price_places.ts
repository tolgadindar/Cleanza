type Json = Record<string, unknown>;

/**
 * The districts staff did not close in system_settings/fixedPrices.closedPlaces:
 * "Ankara" or "Ankara|Merkez", as a district name alone exists in several provinces.
 */
export function withoutClosedPlaces(settings: Json, city: string, districts: readonly string[]): string[] {
  const list = Array.isArray(settings.closedPlaces) ? settings.closedPlaces : [];
  const closed = new Set(list.map((place) => (typeof place === 'string' ? place.trim() : '')));
  return closed.has(city) ? [] : districts.filter((district) => !closed.has(`${city}|${district}`));
}
