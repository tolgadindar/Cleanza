/**
 * The avize shop window on the home page. The list, order and prices come
 * from the same public callable the product pages use
 * (getProductSalesPage { view: 'showcase' }, functions/src/marketplace/
 * product_sales_page.ts); nothing is priced here. The product pages
 * themselves live on the app host under /go/urun.
 */
import { APP_URL } from "./site";

export const SHOWCASE_URL =
  "https://europe-west1-cleanza-d4662.cloudfunctions.net/getProductSalesPage";
export const HOME_SHOWCASE_LIMIT = 8;

export type AvizeCard = {
  id: string;
  title: string;
  image: string;
  price: number;
  priceKind: "district" | "from";
  badge?: string | null;
  used?: boolean;
};

export type AvizeShowcase = { total: number; items: AvizeCard[] };

/** Reads the shop window; returns null on any failure so the page still renders. */
export async function fetchAvizeShowcase(
  limit = HOME_SHOWCASE_LIMIT,
  init?: RequestInit,
): Promise<AvizeShowcase | null> {
  try {
    const response = await fetch(SHOWCASE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: { view: "showcase", limit } }),
      ...init,
    });
    if (!response.ok) return null;
    const body = await response.json();
    const result = body?.result;
    if (!result || result.view !== "showcase" || !Array.isArray(result.items)) return null;
    const items = (result.items as AvizeCard[]).filter(
      (item) => item && item.id && item.title && item.image && Number.isFinite(item.price),
    );
    return { total: Number(result.total) || items.length, items };
  } catch {
    return null;
  }
}

const whole = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatPrice(value: number): string {
  return (Number.isInteger(value) ? whole : cents).format(value) + " TL";
}

const CARRIED = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid", "gclid"];

/** Product and shop links keep the visitor's ad parameters, and say they came from the home page. */
export function avizeLink(path: string, extra: Record<string, string>, search: string): string {
  const from = new URLSearchParams(search);
  const to = new URLSearchParams(extra);
  for (const key of CARRIED) {
    const value = from.get(key);
    if (value) to.set(key, value);
  }
  if (!to.has("utm_source")) {
    to.set("utm_source", "site");
    to.set("utm_medium", "anasayfa");
    to.set("utm_campaign", "avize_vitrin");
  }
  const query = to.toString();
  return `${APP_URL}${path}${query ? `?${query}` : ""}`;
}
