"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SERVICE_CATEGORY_IDS = exports.REQUEST_LINK_SMS = exports.DOWNLOAD_PAGE = exports.TRACK_PAGE = exports.REQUEST_LINK_PAGE = exports.LINK_SMS_MAX_CHARS = exports.DEFAULT_DAILY_LINK_SMS_CAP = exports.REQUEST_LINK_TTL_MS = exports.HOUR_MS = exports.FIRM_INVOICES_COLLECTION = exports.REQUEST_LINKS_COLLECTION = exports.REQUEST_LINK_SETTINGS_DOC = void 0;
exports.requestLinkUrl = requestLinkUrl;
exports.isRequestLinkToken = isRequestLinkToken;
exports.requestLinkId = requestLinkId;
exports.readRequestLinkSettings = readRequestLinkSettings;
exports.linkWasPromised = linkWasPromised;
exports.prefillFromAnswers = prefillFromAnswers;
exports.reminderTime = reminderTime;
exports.decideLinkCare = decideLinkCare;
exports.isValidTaxNumber = isValidTaxNumber;
exports.readFirmInvoice = readFirmInvoice;
/**
 * Pure rules and texts of the personal link a customer gets by SMS after Elif's
 * call (customer_request_link.ts does the I/O). Owner, 2026-12-26: the caller
 * finishes the request on the web, becomes a member with the SMS code and
 * follows the offers there.
 * The SMS texts are WAITING FOR THE OWNER'S APPROVAL; change them only with a
 * new approval. Off until system_settings/customerRequestLink.enabled is true.
 */
const crypto_1 = require("crypto");
exports.REQUEST_LINK_SETTINGS_DOC = 'customerRequestLink';
exports.REQUEST_LINKS_COLLECTION = 'customer_request_links';
/** jobs/{id} -> firm details for the staff invoice list; server only. */
exports.FIRM_INVOICES_COLLECTION = 'customer_firm_invoices';
exports.HOUR_MS = 60 * 60 * 1000;
exports.REQUEST_LINK_TTL_MS = 7 * 24 * exports.HOUR_MS;
exports.DEFAULT_DAILY_LINK_SMS_CAP = 60;
/** One SMS. */
exports.LINK_SMS_MAX_CHARS = 150;
/** Short addresses on the main site; firebase.json sends them to the customer web app. */
exports.REQUEST_LINK_PAGE = 'https://cleanza.com.tr/t';
exports.TRACK_PAGE = 'https://cleanza.com.tr/takip';
exports.DOWNLOAD_PAGE = 'https://cleanza.com.tr/indir';
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{16}$/;
exports.REQUEST_LINK_SMS = {
    link: (url) => `Cleanza: Talebiniz hazır. Adresinizi ve 1 fotoğraf ekleyip gönderin, ustalar teklif versin: ${url}`,
    reminder: (url) => `Cleanza: Talebiniz henüz gönderilmedi. Ustaların görmesi için tamamlayın: ${url}`,
    noUsta: () => 'Cleanza: Şu an ilçenizde bu iş için usta bulamadık. Talebiniz kayıtlı.',
    track: () => `Cleanza üyeliğiniz açıldı. Teklifleri takip edin: ${exports.TRACK_PAGE} Android uygulaması: ${exports.DOWNLOAD_PAGE}`,
    /** The customer chose "Cleanza Halletsin": no offers come, Cleanza finds the usta. */
    trackManaged: () => `Cleanza üyeliğiniz açıldı. Talebinizi takip edin: ${exports.TRACK_PAGE} Android uygulaması: ${exports.DOWNLOAD_PAGE}`,
};
/** The token rides in the fragment, so it never reaches a server log or referrer. */
function requestLinkUrl(token) {
    return `${exports.REQUEST_LINK_PAGE}#${token}`;
}
function isRequestLinkToken(value) {
    return typeof value === 'string' && TOKEN_PATTERN.test(value);
}
function requestLinkId(token) {
    return (0, crypto_1.createHash)('sha256').update(token).digest('hex');
}
function readRequestLinkSettings(raw) {
    const cap = raw?.dailySmsCap;
    return {
        enabled: raw?.enabled === true,
        dailySmsCap: typeof cap === 'number' && cap >= 0 ? Math.floor(cap) : exports.DEFAULT_DAILY_LINK_SMS_CAP,
    };
}
/** Same ids as lib/core/marketplace/category_id_registry.dart. */
exports.SERVICE_CATEGORY_IDS = {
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
const lower = (line) => line.toLocaleLowerCase('tr-TR');
/** Elif's link sentence (CUSTOMER_LINK_CALL_TEXTS) as it comes back in a transcript. */
const LINK_PROMISED = /sms[^.?!]{0,30}bağlantı/u;
/** Her goodbye to someone who does not want to be called, or who is an usta. */
const REFUSED = /bir daha ara(ma|n)|hizmet talebi içindi/u;
/** The SMS goes only to someone who spoke, was told about it and did not refuse. */
function linkWasPromised(agentLines, userLines) {
    if (!userLines.some((line) => /\p{L}/u.test(line)))
        return false;
    const agent = agentLines.map(lower);
    return agent.some((line) => LINK_PROMISED.test(line)) && !agent.some((line) => REFUSED.test(line));
}
function spoken(value, max) {
    if (typeof value !== 'string')
        return '';
    const clean = value.replace(/[\p{Cc}<>]+/gu, ' ').replace(/\s+/g, ' ').trim();
    return /^(yok|bilinmiyor|belirtilmedi|null|none|unknown|n\/a|-)$/iu.test(clean) ? '' : clean.slice(0, max);
}
/**
 * What the caller told Elif, from the agent's data-collection fields. A field
 * the agent does not have stays empty: the customer fills it in on the page.
 * An İzmir district without a city means İzmir; any other place needs both.
 */
function prefillFromAnswers(answers, izmirDistricts) {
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
const ISTANBUL_OFFSET_MS = 3 * exports.HOUR_MS;
const istanbul = (ms) => new Date(ms + ISTANBUL_OFFSET_MS);
/** 10:00 Istanbul on the next day, Monday when that is a Sunday. */
function reminderTime(sentAtMs) {
    const local = istanbul(sentAtMs);
    const at = (days) => Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + days, 10) - ISTANBUL_OFFSET_MS;
    return istanbul(at(1)).getUTCDay() === 0 ? at(2) : at(1);
}
const INTERRUPTED_AFTER_MS = 10 * 60 * 1000;
/** What the cron does with a request whose link was sent but not finished. */
function decideLinkCare(lead, nowMs) {
    const link = lead.requestLink;
    if (link?.state === 'sending')
        return nowMs - (link.sentAt ?? 0) > INTERRUPTED_AFTER_MS ? 'interrupted' : 'none';
    if (link?.state !== 'sent' || !link.sentAt)
        return 'none';
    if (nowMs - link.sentAt >= exports.REQUEST_LINK_TTL_MS)
        return 'expire';
    if (link.reminded === true || nowMs < (link.remindAt ?? Infinity))
        return 'none';
    // Staff took the request over, or the person asked not to be contacted.
    if ((lead.status ?? 'new') !== 'new')
        return 'none';
    if (lead.followUp?.optOut === true)
        return 'none';
    const local = istanbul(nowMs);
    return local.getUTCHours() >= 9 && local.getUTCHours() < 19 && local.getUTCDay() !== 0 ? 'remind' : 'none';
}
/** Check digit of a Turkish tax number (VKN, 10 digits). */
function isValidTaxNumber(value) {
    if (!/^\d{10}$/.test(value))
        return false;
    const digits = [...value].map(Number);
    const sum = digits.slice(0, 9).reduce((total, digit, i) => {
        const shifted = (digit + 9 - i) % 10;
        if (shifted === 0)
            return total;
        return total + ((shifted * 2 ** (9 - i)) % 9 || 9);
    }, 0);
    return (10 - (sum % 10)) % 10 === digits[9];
}
/** null = no firm invoice asked for; 'invalid' = asked for but incomplete or wrong. */
function readFirmInvoice(raw) {
    if (!raw || typeof raw !== 'object')
        return null;
    const data = raw;
    const title = spoken(data.title, 160);
    const taxOffice = spoken(data.taxOffice, 60);
    const taxNumber = String(data.taxNumber ?? '').replace(/\s/g, '');
    if (!title && !taxOffice && !taxNumber)
        return null;
    if (title.length < 3 || taxOffice.length < 2 || !isValidTaxNumber(taxNumber))
        return 'invalid';
    return { title, taxOffice, taxNumber };
}
