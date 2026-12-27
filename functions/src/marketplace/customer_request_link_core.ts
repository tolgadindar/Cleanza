/**
 * Pure rules and texts of the personal link a customer gets by SMS after Elif's
 * call (customer_request_link.ts does the I/O). Owner, 2026-12-26: the caller
 * finishes the request on the web, becomes a member with the SMS code and
 * follows the offers there.
 * The SMS texts are WAITING FOR THE OWNER'S APPROVAL; change them only with a
 * new approval. Off until system_settings/customerRequestLink.enabled is true.
 */
import { createHash } from 'crypto';

type Json = Record<string, unknown>;

export const REQUEST_LINK_SETTINGS_DOC = 'customerRequestLink';
export const REQUEST_LINKS_COLLECTION = 'customer_request_links';
/** jobs/{id} -> firm details for the staff invoice list; server only. */
export const FIRM_INVOICES_COLLECTION = 'customer_firm_invoices';
export const HOUR_MS = 60 * 60 * 1000;
export const REQUEST_LINK_TTL_MS = 7 * 24 * HOUR_MS;
export const DEFAULT_DAILY_LINK_SMS_CAP = 60;
/** One SMS. */
export const LINK_SMS_MAX_CHARS = 150;

/** Short addresses on the main site; firebase.json sends them to the customer web app. */
export const REQUEST_LINK_PAGE = 'https://cleanza.com.tr/t';
export const TRACK_PAGE = 'https://cleanza.com.tr/takip';
export const DOWNLOAD_PAGE = 'https://cleanza.com.tr/indir';

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{16}$/;

export const REQUEST_LINK_SMS = {
  link: (url: string) => `Cleanza: Talebiniz hazır. Adresinizi ve 1 fotoğraf ekleyip gönderin, ustalar teklif versin: ${url}`,
  reminder: (url: string) => `Cleanza: Talebiniz henüz gönderilmedi. Ustaların görmesi için tamamlayın: ${url}`,
  noUsta: () => 'Cleanza: Şu an ilçenizde bu iş için usta bulamadık. Talebiniz kayıtlı.',
  track: () => `Cleanza üyeliğiniz açıldı. Teklifleri takip edin: ${TRACK_PAGE} Android uygulaması: ${DOWNLOAD_PAGE}`,
  /** The customer chose "Cleanza Halletsin": no offers come, Cleanza finds the usta. */
  trackManaged: () => `Cleanza üyeliğiniz açıldı. Talebinizi takip edin: ${TRACK_PAGE} Android uygulaması: ${DOWNLOAD_PAGE}`,
} as const;

/** The token rides in the fragment, so it never reaches a server log or referrer. */
export function requestLinkUrl(token: string): string {
  return `${REQUEST_LINK_PAGE}#${token}`;
}

export function isRequestLinkToken(value: unknown): value is string {
  return typeof value === 'string' && TOKEN_PATTERN.test(value);
}

export function requestLinkId(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export interface RequestLinkSettings {
  enabled: boolean;
  dailySmsCap: number;
}

export function readRequestLinkSettings(raw: Json | undefined): RequestLinkSettings {
  const cap = raw?.dailySmsCap;
  return {
    enabled: raw?.enabled === true,
    dailySmsCap: typeof cap === 'number' && cap >= 0 ? Math.floor(cap) : DEFAULT_DAILY_LINK_SMS_CAP,
  };
}

/** Same ids as lib/core/marketplace/category_id_registry.dart. */
export const SERVICE_CATEGORY_IDS: Record<string, string> = {
  Temizlik: 'temizlik',
  'Su Tesisatı': 'su_tesisati',
  Elektrik: 'elektrik',
  'Boya/Badana': 'boya_badana',
  Montaj: 'montaj',
  Tadilat: 'tadilat',
  'Beyaz Eşya': 'beyaz_esya',
  'Kombi ve Klima': 'klima',
  Peyzaj: 'peyzaj',
  'Kapı/Pencere': 'kapi_pencere',
  'İlaçlama / Haşere': 'pest_control',
  'Periyodik Bakım': 'periodic_maintenance',
  Çilingir: 'cilingir',
  'Su Arıtma': 'su_aritma',
  'Demir Doğrama': 'demir_dograma',
};

const lower = (line: string) => line.toLocaleLowerCase('tr-TR');
/** Elif's link sentence (CUSTOMER_LINK_CALL_TEXTS) as it comes back in a transcript. */
const LINK_PROMISED = /sms[^.?!]{0,30}bağlantı/u;
/** Her goodbye to someone who does not want to be called, or who is an usta. */
const REFUSED = /bir daha ara(ma|n)|hizmet talebi içindi/u;

/** The SMS goes only to someone who spoke, was told about it and did not refuse. */
export function linkWasPromised(agentLines: string[], userLines: string[]): boolean {
  if (!userLines.some((line) => /\p{L}/u.test(line))) return false;
  const agent = agentLines.map(lower);
  return agent.some((line) => LINK_PROMISED.test(line)) && !agent.some((line) => REFUSED.test(line));
}

export interface RequestPrefill {
  city: string;
  district: string;
  neighborhood: string;
  problem: string;
  when: string;
}

function spoken(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  const clean = value.replace(/[\p{Cc}<>]+/gu, ' ').replace(/\s+/g, ' ').trim();
  return /^(yok|bilinmiyor|belirtilmedi|null|none|unknown|n\/a|-)$/iu.test(clean) ? '' : clean.slice(0, max);
}

/**
 * What the caller told Elif, from the agent's data-collection fields. A field
 * the agent does not have stays empty: the customer fills it in on the page.
 * An İzmir district without a city means İzmir; any other place needs both.
 */
export function prefillFromAnswers(answers: Json, izmirDistricts: readonly string[]): RequestPrefill {
  const said = spoken(answers.ilce, 40);
  const izmir = izmirDistricts.find((d) => lower(d) === lower(said)) ?? '';
  const city = spoken(answers.sehir, 40) || (izmir ? 'İzmir' : '');
  const known = Boolean(city && said);
  return {
    city: known ? city : '',
    district: known ? (lower(city) === lower('İzmir') && izmir ? izmir : said) : '',
    neighborhood: known ? spoken(answers.mahalle, 60) : '',
    problem: spoken(answers.sorun, 300),
    when: spoken(answers.zaman, 80),
  };
}

const ISTANBUL_OFFSET_MS = 3 * HOUR_MS;
const istanbul = (ms: number) => new Date(ms + ISTANBUL_OFFSET_MS);

/** 10:00 Istanbul on the next day, Monday when that is a Sunday. */
export function reminderTime(sentAtMs: number): number {
  const local = istanbul(sentAtMs);
  const at = (days: number) =>
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + days, 10) - ISTANBUL_OFFSET_MS;
  return istanbul(at(1)).getUTCDay() === 0 ? at(2) : at(1);
}

export type RequestLinkState = 'sending' | 'sent' | 'no_usta' | 'failed' | 'used' | 'expired';
/** customer_quick_leads/{id}.requestLink; written only by the server. */
export interface LeadRequestLink {
  state: RequestLinkState;
  conversationId?: string;
  sentAt?: number;
  remindAt?: number;
  reminded?: boolean;
  openedAt?: number;
  jobId?: string;
}

/** `interrupted`: the sending run died, so the promised SMS may never have left. */
export type LinkCareAction = 'none' | 'remind' | 'expire' | 'interrupted';
const INTERRUPTED_AFTER_MS = 10 * 60 * 1000;

/** What the cron does with a request whose link was sent but not finished. */
export function decideLinkCare(lead: Json, nowMs: number): LinkCareAction {
  const link = lead.requestLink as LeadRequestLink | undefined;
  if (link?.state === 'sending') return nowMs - (link.sentAt ?? 0) > INTERRUPTED_AFTER_MS ? 'interrupted' : 'none';
  if (link?.state !== 'sent' || !link.sentAt) return 'none';
  if (nowMs - link.sentAt >= REQUEST_LINK_TTL_MS) return 'expire';
  if (link.reminded === true || nowMs < (link.remindAt ?? Infinity)) return 'none';
  // Staff took the request over, or the person asked not to be contacted.
  if ((lead.status ?? 'new') !== 'new') return 'none';
  if ((lead.followUp as { optOut?: boolean } | undefined)?.optOut === true) return 'none';
  const local = istanbul(nowMs);
  return local.getUTCHours() >= 9 && local.getUTCHours() < 19 && local.getUTCDay() !== 0 ? 'remind' : 'none';
}

export interface FirmInvoice {
  title: string;
  taxOffice: string;
  taxNumber: string;
}

/** Check digit of a Turkish tax number (VKN, 10 digits). */
export function isValidTaxNumber(value: string): boolean {
  if (!/^\d{10}$/.test(value)) return false;
  const digits = [...value].map(Number);
  const sum = digits.slice(0, 9).reduce((total, digit, i) => {
    const shifted = (digit + 9 - i) % 10;
    if (shifted === 0) return total;
    return total + ((shifted * 2 ** (9 - i)) % 9 || 9);
  }, 0);
  return (10 - (sum % 10)) % 10 === digits[9];
}

/** null = no firm invoice asked for; 'invalid' = asked for but incomplete or wrong. */
export function readFirmInvoice(raw: unknown): FirmInvoice | null | 'invalid' {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Json;
  const title = spoken(data.title, 160);
  const taxOffice = spoken(data.taxOffice, 60);
  const taxNumber = String(data.taxNumber ?? '').replace(/\s/g, '');
  if (!title && !taxOffice && !taxNumber) return null;
  if (title.length < 3 || taxOffice.length < 2 || !isValidTaxNumber(taxNumber)) return 'invalid';
  return { title, taxOffice, taxNumber };
}
