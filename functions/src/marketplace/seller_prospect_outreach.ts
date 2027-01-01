/**
 * Seller-firm prospects (owner, 2026-12-11: "satış yapabilecek firmaları bulup
 * tanıtım yapmamız gerekli ... Ai araması yapılsın her gün. 10 farklı firmaya").
 *
 * The office finds shops and posts them here (`sellerProspectAutomation`,
 * x-ofis-automation-key). Elif rings at most 40 different firms a day (the
 * dailyCap setting, 10 without it) with a short opening and asks whether our
 * sales colleague may call; a yes makes the firm hot for CRM > Satıcı Adayları
 * (seller_prospect_queue.ts). Calls placed with the 2026-12-11 script asked
 * about an SMS instead: one SMS still goes only to a firm that clearly said
 * yes. A firm that says "don't call" is closed for good.
 *
 * Nothing happens after a deploy: the run does nothing until
 * system_settings/sellerProspectOutreach.enabled is true.
 *
 * seller_prospects/{sha256(phone)} is server only. Each call is a CRM
 * "Özel AI Araması" case (tag `seller_prospect`), so the existing webhook files
 * the transcript and the recording link; this module adds the outcome.
 */
import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';

import { canonicalProvince } from '../admin/tr_provinces';
import { appendCaseActivity, CRM_AUTOMATION_KEY, nextCaseNumber, safeEqualStrings } from '../admin/crm_workspace';
import { phoneIdentityKey } from '../identity/phone_identity_registry';
import { findAccount } from '../identity/provider_form_account';
import { isValidTurkishMobileE164, normalizePhoneE164 } from '../identity/phone_verification_core';
import { NOTIFICATION_SMS_SECRETS } from '../notifications/notification_secrets';
import { sendSmsNotification } from '../notifications/sms_provider';
import {
  CallAnswers,
  ELEVENLABS_API_KEY,
  fetchCallWithAnswers,
  triggerCustomOutboundCall,
  UstaCallReport,
} from '../support/voice_outbound_satisfaction_call';
import { closeUnansweredOutboundCase } from '../support/voice_outbound_no_answer';
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { CUSTOMER_QUICK_LEADS_COLLECTION } from './customer_quick_lead';
import { isWithinSmsHours, SMS_MAX_CHARS } from './provider_document_nudge';
import { saysDoNotCall } from './provider_outreach_policy';
import { PROVIDER_QUICK_LEADS_COLLECTION } from './provider_quick_lead';

const db = () => adminFirestore();
type Json = Record<string, unknown>;

export const SELLER_PROSPECTS_COLLECTION = 'seller_prospects';
export const SELLER_PROSPECT_SETTINGS = 'sellerProspectOutreach';
const DAYS_COLLECTION = 'seller_prospect_outreach_days';

/** The short path in firebase.json that lands on the usta application form. */
export const SELLER_PROSPECT_SHORT_LINK = 'https://cleanza-app-35ca2.web.app/s';

export type ProspectTexts = {
  /** Elif's first sentence; {firma} is the shop's name. */
  opening: string;
  pitch: string;
  /** The same sentence for the two cities where the network is new. */
  pitchIstanbul: string;
  pitchAnkara: string;
  /** May our colleague call you? */
  callbackQuestion: string;
  /** Asked after a yes: when, and whom to ask for. */
  askWhen: string;
  ifYes: string;
  ifNo: string;
  ifFeeAsked: string;
  /** {link} is the short link. Sent when the firm asks for it (Elif's SMS
   * question in the old flow, or staff's "link gönder" outcome). */
  sms: string;
};

/**
 * What Elif says, word for word as the owner approved it on 2026-12-12
 * ("Evet, onaylıyorum": the short 4-sentence opening that hands interested
 * firms to a person). The SMS is the one approved on 2026-12-11, the İstanbul
 * and Ankara pitch on 2026-12-30; on 2027-01-01 the owner had "İzmir'de" taken out
 * of the general pitch. Change any of them only with a new approval.
 */
export const SELLER_PROSPECT_TEXTS: ProspectTexts = {
  opening: "Merhaba, ben Cleanza'nın yapay zekâ asistanı Elif. {firma} ile mi görüşüyorum? Yarım dakikanızı alabilir miyim?",
  pitch: "Cleanza, dükkânların ürünlerini montajıyla birlikte internetten satabildiği bir pazaryeri.",
  pitchIstanbul: "Cleanza, dükkânların ürünlerini montajıyla birlikte internetten satabildiği bir pazaryeri. İstanbul'da satıcı ağımızı yeni kuruyoruz.",
  pitchAnkara: "Cleanza, dükkânların ürünlerini montajıyla birlikte internetten satabildiği bir pazaryeri. Ankara'da satıcı ağımızı yeni kuruyoruz.",
  callbackQuestion: 'Ayrıntıyı yetkili arkadaşımız kısaca anlatsın isteriz; sizi aramasında sakınca var mı?',
  askWhen: 'Hangi saat uygun, kimi sormalıyız?',
  ifYes: 'Teşekkür ederim, arkadaşım belirttiğiniz saatte arayacak. İyi çalışmalar.',
  ifNo: 'Rahatsız ettim, kusura bakmayın. Sizi bir daha aramayacağız. İyi günler.',
  ifFeeAsked: 'Ücret ve ödeme ayrıntılarını yetkili arkadaşım net olarak anlatacak.',
  sms: 'Cleanza: Urunlerinizi montajiyla birlikte satin. Basvuru ucretsiz: {link} Mesaj istemiyorsaniz arayin: 0850 303 12 35',
};

/** How the category is said (kept for the CRM and staff screens). */
export const SPOKEN_CATEGORIES: Record<string, string> = {
  avize: 'avize ve aydınlatma',
  beyaz_esya: 'beyaz eşya',
  klima: 'klima',
  kombi: 'kombi',
  su_aritma: 'su arıtma',
  kilit: 'kilit',
  montaj: 'TV askısı, korniş ve stor',
  kapi_dolap: 'kapı ve dolap',
  demir_dograma: 'demir doğrama',
  mobilya: 'mobilya',
  ev_esyasi: 'ev eşyası',
};

/** A text set with a gap, or an SMS that does not fit one message, calls nobody. */
export function textsApproved(texts: ProspectTexts): boolean {
  return Object.values(texts).every((t) => t.trim().length > 0) && smsText(texts).length <= SMS_MAX_CHARS;
}

export const smsText = (texts: ProspectTexts) => texts.sms.replace('{link}', SELLER_PROSPECT_SHORT_LINK);

/**
 * The shop's name as Elif says it. It comes from the web, so only letters,
 * digits and a few name characters survive, and it is said only in the opening
 * sentence: it never enters the instructions.
 */
export function spokenFirmName(name: string): string {
  return name
    .replace(/[^\p{L}\p{N} &.'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

export const openingFor = (texts: ProspectTexts, name: string) => texts.opening.replace('{firma}', spokenFirmName(name));

const pitchFor = (texts: ProspectTexts, province: string) =>
  province === 'İstanbul' ? texts.pitchIstanbul : province === 'Ankara' ? texts.pitchAnkara : texts.pitch;

/** Elif's instructions: the approved sentences, quoted, and when to say each. */
export function scriptFor(texts: ProspectTexts, _category: string, province = ''): string {
  const say = (sentence: string) => `"${sentence}"`;
  return [
    'Açılış cümlen söylendi: kendini tanıttın, firmayı sordun ve yarım dakika istedin. Tekrar etme.',
    `Kişi dinlemeyi kabul ederse aynen şunu söyle: ${say(pitchFor(texts, province))}`,
    `Hemen ardından aynen şunu sor: ${say(texts.callbackQuestion)}`,
    `Evet derse aynen şunu sor: ${say(texts.askWhen)} Cevabı dinle, sonra aynen şunu söyle ve görüşmeyi bitir: ${say(texts.ifYes)}`,
    `Hayır derse ya da aranmak istemezse aynen şunu söyle ve görüşmeyi bitir: ${say(texts.ifNo)}`,
    `Ücret, komisyon ya da ödeme sorulursa yalnızca aynen şunu söyle: ${say(texts.ifFeeAsked)}`,
    'Yanlış numara ya da şahıs çıkarsa özür dile ve görüşmeyi kibarca bitir.',
    'Bunların dışında bilgi verme; iş, kazanç, müşteri sayısı ya da satış sözü verme. Uzun anlatma.',
  ].join(' ');
}

/** Never more than this in a day, whatever the setting says. */
export const HARD_DAILY_CAP = 40;
/**
 * Without a dailyCap setting the day stays at the 2026-12-11 ten: the move to
 * 40 is the owner's settings write after the deploy, not the deploy itself.
 */
export const DEFAULT_DAILY_CAP = 10;
export const MAX_ATTEMPTS = 2;
/** One call per 10-minute run: 10:00-18:00 has 48 runs, room for the day's 40. */
const MAX_CALLS_PER_RUN = 1;
const MAX_IMPORT_ROWS = 200;
const READ_RESULT_AFTER_MS = 5 * 60_000;
/** A call ElevenLabs still lists as "initiated" after this never connected. */
const GIVE_UP_ON_RESULT_MS = 60 * 60_000;
const ISTANBUL_OFFSET_MS = 3 * 3600_000; // Türkiye: UTC+3 all year

export const SELLER_PROSPECT_CATEGORIES: Record<string, string> = {
  avize: 'Avize',
  beyaz_esya: 'Beyaz eşya',
  klima: 'Klima',
  kombi: 'Kombi',
  su_aritma: 'Su arıtma',
  kilit: 'Kilit',
  montaj: 'Montaj',
  kapi_dolap: 'Kapı / dolap',
  // Iron doors and railings: the office collects these firms since 2026-12-21,
  // and the import refused every row while the category was missing here.
  demir_dograma: 'Demir doğrama',
  mobilya: 'Mobilya',
  ev_esyasi: 'Ev eşyası',
};

/** Data-collection fields of the Elif agent this module reads. */
export const ANSWER_SMS_CONSENT = 'sms_izni';
export const ANSWER_DO_NOT_CALL = 'tekrar_arama_istemiyor';
export const ANSWER_WRONG_NUMBER = 'yanlis_numara';
/** 2026-12-12 flow: may our colleague call, and when / whom to ask for. */
export const ANSWER_CALLBACK = 'geri_arama_izni';
export const ANSWER_CONTACT_NAME = 'yetkili_adi';
export const ANSWER_CALLBACK_TIME = 'uygun_zaman';

export type ProspectState =
  | 'new'
  | 'calling'
  | 'retry'
  | 'unreachable'
  | 'reached'
  | 'consent'
  | 'sms_sent'
  | 'sms_failed'
  | 'consent_no_mobile'
  | 'opted_out'
  | 'wrong_number'
  | 'known'
  // A person's work (staff queue, 2026-12-12)
  | 'callback'
  | 'recall'
  | 'human_no_answer'
  | 'link_sent'
  | 'declined'
  | 'not_suitable'
  | 'applied'
  | 'closed_unreachable';

/** What staff read in the CRM case. */
export const PROSPECT_OUTCOME_LABELS: Record<Exclude<ProspectState, 'new' | 'calling'>, string> = {
  retry: 'Ulaşılamadı, bir kez daha aranacak',
  unreachable: 'Ulaşılamadı',
  reached: 'Görüşüldü, SMS sorusu yanıtsız kaldı',
  consent: 'İlgileniyor, SMS gönderilecek',
  sms_sent: 'İlgileniyor, SMS gitti',
  sms_failed: 'İlgileniyor, SMS gönderilemedi. Elle arayın',
  consent_no_mobile: 'İlgileniyor, numara sabit hat. Elle arayın',
  opted_out: 'İstemiyor, bir daha aranmayacak',
  wrong_number: 'Yanlış numara',
  known: 'Zaten kayıtlı, aranmadı',
  callback: 'SICAK: aranmak istiyor, satış ekibi arayacak',
  recall: 'Tekrar aranacak (saat verildi)',
  human_no_answer: 'Satış ekibi ulaşamadı',
  link_sent: 'İlgileniyor, başvuru linki gönderildi',
  declined: 'İstemiyor',
  not_suitable: 'Uygun değil',
  applied: 'Başvurdu',
  closed_unreachable: 'Ulaşılamadı, kapatıldı',
};

// ------------------------------------------------------------------ pure rules

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function plain(value: unknown, max: number): string {
  return text(value)
    .replace(/[\u0000-\u001f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export type Settings = {
  enabled: boolean;
  dailyCap: number;
  startHour: number;
  endHour: number;
  callOnSunday: boolean;
  /** The staff uid that gets the hot firms' CRM cases (the sales caller). */
  callbackStaffId: string;
};

export function readSettings(data: Json | undefined): Settings {
  const d = data ?? {};
  const int = (value: unknown, min: number, max: number, fallback: number) => {
    const n = Number(value);
    return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
  };
  return {
    enabled: d.enabled === true,
    dailyCap: Math.min(int(d.dailyCap, 0, 10_000, DEFAULT_DAILY_CAP), HARD_DAILY_CAP),
    // placeOutboundCall itself refuses anything outside 09:00-19:00.
    startHour: int(d.startHour, 9, 18, 10),
    endHour: int(d.endHour, 10, 19, 18),
    callOnSunday: d.callOnSunday === true,
    callbackStaffId: /^[A-Za-z0-9_-]{6,128}$/.test(text(d.callbackStaffId)) ? text(d.callbackStaffId) : '',
  };
}

function istanbul(nowMs: number): { hour: number; weekday: number; dayKey: string } {
  const d = new Date(nowMs + ISTANBUL_OFFSET_MS);
  return { hour: d.getUTCHours(), weekday: d.getUTCDay(), dayKey: d.toISOString().slice(0, 10) };
}

export const dayKeyOf = (nowMs: number) => istanbul(nowMs).dayKey;

export function isCallWindow(settings: Settings, nowMs: number): boolean {
  const { hour, weekday } = istanbul(nowMs);
  return (settings.callOnSunday || weekday !== 0) && hour >= settings.startHour && hour < settings.endHour;
}

/** Mobile or landline in Türkiye. 0850/444 switchboards are not called. */
export function prospectPhone(raw: unknown): string {
  const phone = normalizePhoneE164(raw) ?? '';
  return /^\+90[2-5]\d{9}$/.test(phone) ? phone : '';
}

const letters = (value: string) => value.toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N}]/gu, '');

/** Same shop under a second number: same name in the same district. */
export function firmKey(name: string, district: string): string {
  return `${letters(name)}|${letters(district)}`;
}

const SHARED_HOSTS = /(instagram|facebook|google|sahibinden|trendyol|hepsiburada|n11|letgo|linktr|wa\.me|whatsapp|youtube|tiktok)/;

/** The firm's own site; marketplace and social pages say nothing about identity. */
export function ownWebHost(raw: unknown): string {
  const value = text(raw).toLowerCase();
  if (!value) return '';
  try {
    const host = new URL(/^https?:\/\//.test(value) ? value : `https://${value}`).hostname.replace(/^www\./, '');
    return host.includes('.') && !SHARED_HOSTS.test(host) ? host : '';
  } catch {
    return '';
  }
}

export type ProspectInput = {
  name: string;
  /** The office writes it for İstanbul and Ankara; a line without one is İzmir. */
  province: string;
  district: string;
  category: string;
  usedGoods: boolean;
  phone: string;
  email: string;
  web: string;
  source: string;
  note: string;
  listedAt: string;
  isTestData: boolean;
};

/** Missing = İzmir (the office's rule); a name that is not a province = unknown, never guessed. */
const provinceOf = (il: unknown) => (text(il) ? canonicalProvince(il) ?? '' : 'İzmir');

/** One line of the office's jsonl. Null = not usable. */
export function normalizeProspect(row: unknown): ProspectInput | null {
  const r = (row ?? {}) as Json;
  const name = plain(r.ad, 120);
  const category = text(r.kategori);
  const phone = prospectPhone(r.telefon);
  if (spokenFirmName(name).length < 2 || !SELLER_PROSPECT_CATEGORIES[category] || !phone) return null;
  const email = text(r.eposta).toLowerCase();
  return {
    name,
    province: provinceOf(r.il),
    district: plain(r.ilce, 60),
    category,
    usedGoods: r.ikinciEl === true,
    phone,
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 120 ? email : '',
    web: plain(r.web, 200),
    source: plain(r.kaynak, 200),
    note: plain(r.not, 300),
    listedAt: plain(r.tarih, 10),
    isTestData: r.isTestData === true,
  };
}

const answerIs = (value: unknown, flag: boolean, words: string[]) =>
  value === flag || (typeof value === 'string' && words.includes(value.trim().toLocaleLowerCase('tr-TR')));
const saidYes = (value: unknown) => answerIs(value, true, ['true', 'evet', 'yes']);
const saidNo = (value: unknown) => answerIs(value, false, ['false', 'hayır', 'hayir', 'no']);

/** Elif told the firm "sizi bir daha aramayacağız": that promise is kept. */
const promisedNotToCall = (agentLines: string[]) => agentLines.some((line) => /bir daha aramayaca[ğk]/u.test(line));

const REFUSAL = /^(hayır|istemiyor(um|uz)|gerek yok)(?!\p{L})/u;
const NOT_A_REFUSAL = /müsait|meşgul|sonra|yarın|buyur/u;

/**
 * The firm turned the opening down ("Hayır, alamazsın") and said nothing more.
 * Once Elif has asked "sizi aramasında sakınca var mı?" a "hayır" means yes, so
 * from there on only the `geri_arama_izni` field decides.
 */
function refusedOpening(report: UstaCallReport): boolean {
  if (report.agentLines.some((line) => line.includes('sakınca var mı'))) return false;
  const last = report.userLines[report.userLines.length - 1] ?? '';
  return REFUSAL.test(last) && !NOT_A_REFUSAL.test(last);
}

export type CallVerdict = 'opted_out' | 'wrong_number' | 'callback' | 'consent' | 'reached' | 'not_reached';

/**
 * SMS consent is only what the agent's own `sms_izni` field says. Nothing is
 * inferred from the transcript, except a refusal ("don't call", a flat no to
 * the opening) or Elif's own promise not to call again, which can only close a
 * firm, never open one. A no to the SMS closes the firm for good: Elif
 * has just told them "sizi bir daha aramayacağız".
 */
export function readVerdict(report: UstaCallReport, answers: CallAnswers): CallVerdict {
  if (saidYes(answers[ANSWER_DO_NOT_CALL]) || saysDoNotCall(report.userLines)) return 'opted_out';
  if (report.outcome !== 'reached') return 'not_reached';
  if (saidYes(answers[ANSWER_WRONG_NUMBER])) return 'wrong_number';
  // 2026-12-12 flow: a yes to "may our colleague call you" makes the firm hot;
  // a no closes it (Elif has just said "sizi bir daha aramayacağız").
  if (saidYes(answers[ANSWER_CALLBACK])) return 'callback';
  if (saidNo(answers[ANSWER_CALLBACK])) return 'opted_out';
  // Calls placed with the 2026-12-11 script still carry the SMS question.
  if (saidYes(answers[ANSWER_SMS_CONSENT])) return 'consent';
  if (saidNo(answers[ANSWER_SMS_CONSENT])) return 'opted_out';
  // Refused before either question was asked: the fields above stay empty
  // (2026-12-18: three such firms were still in the staff call list).
  return promisedNotToCall(report.agentLines) || refusedOpening(report) ? 'opted_out' : 'reached';
}

export type Candidate = { id: string; category: string; state: string; nextCallDay: string; createdAtMs: number };

/** Who to ring next: retries that are due and new firms, one category at a time. */
export function pickProspects(candidates: Candidate[], dayKey: string, limit: number): string[] {
  const groups = new Map<string, Candidate[]>();
  for (const c of candidates) {
    const due = c.state === 'new' || (c.state === 'retry' && c.nextCallDay <= dayKey);
    if (due) groups.set(c.category, [...(groups.get(c.category) ?? []), c]);
  }
  const queues = [...groups.values()]
    .map((g) => g.sort((a, b) => a.createdAtMs - b.createdAtMs))
    .sort((a, b) => a[0].createdAtMs - b[0].createdAtMs);
  const picked: string[] = [];
  while (picked.length < limit && queues.some((q) => q.length > 0)) {
    for (const queue of queues) {
      const next = queue.shift();
      if (next && picked.length < limit) picked.push(next.id);
    }
  }
  return picked;
}

// ------------------------------------------------------------------ I/O below

function millisOf(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  const t = value as { toMillis?: () => number } | null | undefined;
  return t && typeof t.toMillis === 'function' ? t.toMillis() : 0;
}

/** A number we already know: an account, an usta application or a customer request. */
async function isKnownPhone(phone: string): Promise<boolean> {
  if (await findAccount(phone)) return true;
  for (const collection of [PROVIDER_QUICK_LEADS_COLLECTION, CUSTOMER_QUICK_LEADS_COLLECTION]) {
    if (!(await db().collection(collection).where('phone', '==', phone).limit(1).get()).empty) return true;
  }
  return false;
}

type ImportStatus = 'added' | 'duplicate' | 'same_firm' | 'known' | 'invalid';

async function importOne(row: unknown, nowMs: number): Promise<ImportStatus> {
  const input = normalizeProspect(row);
  if (!input) return 'invalid';
  const col = db().collection(SELLER_PROSPECTS_COLLECTION);
  const ref = col.doc(phoneIdentityKey(input.phone));
  const existing = await ref.get();
  if (existing.exists) {
    // Firms imported before 2026-12-30 lost their province: the same line sent again fills it in.
    if (!text(existing.data()?.province) && text((row as Json).il) && input.province) {
      await ref.set({ province: input.province }, { merge: true });
    }
    return 'duplicate';
  }
  const key = firmKey(input.name, input.district);
  const host = ownWebHost(input.web);
  if (!(await col.where('firmKey', '==', key).limit(1).get()).empty) return 'same_firm';
  if (host && !(await col.where('webHost', '==', host).limit(1).get()).empty) return 'same_firm';
  if (await isKnownPhone(input.phone)) return 'known';
  try {
    await ref.create({
      ...input,
      mobile: isValidTurkishMobileE164(input.phone),
      firmKey: key,
      webHost: host,
      state: 'new',
      calls: [],
      nextCallDay: '',
      createdAt: new Date(nowMs),
      updatedAt: new Date(nowMs),
    });
    return 'added';
  } catch (error) {
    // Two imports at once: the other one won.
    const e = error as { code?: unknown; message?: unknown } | null;
    if (e?.code === 6 || /already.?exists/i.test(`${e?.code} ${e?.message}`)) return 'duplicate';
    throw error;
  }
}

export async function importProspects(rows: unknown[], nowMs: number) {
  const skipped: Partial<Record<Exclude<ImportStatus, 'added'>, number>> = {};
  const statuses: ImportStatus[] = [];
  for (const row of rows) {
    const status = await importOne(row, nowMs);
    statuses.push(status);
    if (status !== 'added') skipped[status] = (skipped[status] ?? 0) + 1;
  }
  return { received: rows.length, added: statuses.filter((s) => s === 'added').length, skipped, rows: statuses };
}

type Call = { at: number; conversationId: string | null; caseId: string; outcome: string | null };

function callsOf(prospect: Json): Call[] {
  return ((prospect.calls as Json[] | undefined) ?? []).map((c) => ({
    at: millisOf(c.at),
    conversationId: text(c.conversationId) || null,
    caseId: text(c.caseId),
    outcome: text(c.outcome) || null,
  }));
}

const storedCalls = (calls: Call[]) => calls.map((c) => ({ ...c, at: new Date(c.at) }));

/** The outcome, where staff look: on the call's CRM case. */
async function noteOnCase(
  caseId: string,
  prospect: Json,
  state: Exclude<ProspectState, 'new' | 'calling'>,
  hotAssignee = '',
) {
  if (!caseId) return;
  const label = PROSPECT_OUTCOME_LABELS[state];
  await db()
    .collection('crm_cases')
    .doc(caseId)
    .set(
      {
        subject: `${caseSubject(prospect)}: ${label}`,
        sellerProspectOutcome: state,
        // The call's case is auto-closed when the call ends; the sales caller
        // works hot firms from CRM > Satıcı Adayları. The case only records who.
        ...(state === 'callback' ? { priority: 'high', ...(hotAssignee ? { assignedAgentId: hotAssignee } : {}) } : {}),
      },
      { merge: true },
    );
  await appendCaseActivity({
    caseId,
    action: 'note_added',
    actorStaffId: 'system',
    actorRole: 'system',
    targetType: 'case',
    targetId: caseId,
    // No `kind`: the usta calling rules count activities with a kind as calls.
    metadata: { source: 'seller_prospect_outreach', notePreview: `Sonuç: ${label}` },
    environment: 'live',
    testRunId: '',
    correlation: `seller_prospect_${caseId}_${state}`,
  });
}

function caseSubject(prospect: Json): string {
  const category = SELLER_PROSPECT_CATEGORIES[text(prospect.category)] ?? text(prospect.category);
  const place = [text(prospect.district), text(prospect.province)].filter(Boolean).join(', ');
  return `Satıcı firma araması: ${text(prospect.name)} (${category}${place ? `, ${place}` : ''})`;
}

async function openCase(prospect: Json, phone: string, caseId: string): Promise<void> {
  const details = [
    ['Firma', prospect.name],
    ['Kategori', SELLER_PROSPECT_CATEGORIES[text(prospect.category)]],
    ['İl', prospect.province],
    ['İlçe', prospect.district],
    ['İkinci el', prospect.usedGoods === true ? 'evet' : ''],
    ['Web', prospect.web],
    ['Kaynak', prospect.source],
    ['Not', prospect.note],
  ]
    .filter(([, value]) => text(value))
    .map(([label, value]) => `${label}: ${text(value)}`);
  await db()
    .collection('crm_cases')
    .doc(caseId)
    .set({
      caseId,
      caseNumber: await nextCaseNumber(),
      caseType: 'custom_ai_call',
      priority: 'normal',
      status: 'waiting_for_internal_team',
      customerId: null,
      providerId: null,
      targetPhoneE164: phone,
      jobId: null,
      assignedAgentId: null,
      assignedTeam: 'provider_operations',
      queue: 'provider_operations',
      subject: caseSubject(prospect),
      description: details.join('\n'),
      tags: ['voice_ai', 'custom_call', 'seller_prospect'],
      // Same source as a staff-started call: the no-answer sweep covers it too.
      source: 'voice_ai_outbound_custom',
      environment: 'live',
      isTestData: false,
      testRunId: null,
      createdAt: adminFieldValue().serverTimestamp(),
      updatedAt: adminFieldValue().serverTimestamp(),
      resolvedAt: null,
      resolutionCode: null,
      isLocked: false,
      createdByStaffId: 'system',
    });
}

type Stats = { results: number; sms: number; called: number; skipped: Record<string, number> };

const bump = (stats: Stats, reason: string) => (stats.skipped[reason] = (stats.skipped[reason] ?? 0) + 1);

/** How earlier calls went. Consent, opt-out and the retry day are decided here. */
async function readResults(nowMs: number, stats: Stats, settings: Settings): Promise<void> {
  const snap = await db().collection(SELLER_PROSPECTS_COLLECTION).where('state', '==', 'calling').limit(50).get();
  for (const doc of snap.docs) {
    const prospect = doc.data() as Json;
    const calls = callsOf(prospect);
    const last = calls[calls.length - 1];
    if (!last || nowMs - last.at < READ_RESULT_AFTER_MS) continue;
    let verdict: CallVerdict | null = last.conversationId ? null : 'not_reached';
    let callback: { contactName: string; when: string } | null = null;
    if (last.conversationId) {
      const call = await fetchCallWithAnswers(last.conversationId);
      if (call === 'unreadable') {
        bump(stats, 'results_unreadable');
        continue;
      }
      verdict = call ? readVerdict(call.report, call.answers) : nowMs - last.at > GIVE_UP_ON_RESULT_MS ? 'not_reached' : null;
      if (call && verdict === 'callback') {
        callback = {
          contactName: plain(call.answers[ANSWER_CONTACT_NAME], 80),
          when: plain(call.answers[ANSWER_CALLBACK_TIME], 120),
        };
      }
    }
    if (!verdict) continue;
    const state: ProspectState =
      verdict === 'not_reached'
        ? calls.length >= MAX_ATTEMPTS
          ? 'unreachable'
          : 'retry'
        : verdict === 'consent' && prospect.mobile !== true
          ? 'consent_no_mobile'
          : verdict;
    last.outcome = verdict;
    await doc.ref.set(
      {
        state,
        calls: storedCalls(calls),
        // The next working day at the earliest; a Sunday is skipped by the call window.
        ...(state === 'retry' ? { nextCallDay: dayKeyOf(nowMs + 24 * 3600_000) } : {}),
        ...(verdict === 'consent' ? { smsConsent: { at: new Date(last.at), conversationId: last.conversationId } } : {}),
        ...(verdict === 'callback'
          ? { callback: { ...callback, at: new Date(last.at), conversationId: last.conversationId, caseId: last.caseId } }
          : {}),
        ...(verdict === 'opted_out' ? { optOut: { at: new Date(nowMs), conversationId: last.conversationId } } : {}),
        updatedAt: new Date(nowMs),
      },
      { merge: true },
    );
    await noteOnCase(last.caseId, prospect, state, settings.callbackStaffId);
    stats.results += 1;
  }
}

/** One SMS to each firm that said yes. Claimed first, so it never goes twice. */
async function sendConsentSms(texts: ProspectTexts, nowMs: number, stats: Stats): Promise<void> {
  if (!isWithinSmsHours(nowMs)) return;
  const snap = await db().collection(SELLER_PROSPECTS_COLLECTION).where('state', '==', 'consent').limit(20).get();
  for (const doc of snap.docs) {
    const claimed = await db().runTransaction(async (tx) => {
      const current = ((await tx.get(doc.ref)).data() ?? {}) as Json;
      const ok =
        current.state === 'consent' &&
        current.mobile === true &&
        current.isTestData !== true &&
        !!(current.smsConsent as Json | undefined)?.conversationId &&
        !(current.sms as Json | undefined)?.claimedAt;
      if (ok) tx.set(doc.ref, { sms: { claimedAt: new Date(nowMs) } }, { merge: true });
      return ok ? current : null;
    });
    if (!claimed) continue;
    const result = await sendSmsNotification({ toPhone: text(claimed.phone), message: smsText(texts) });
    const state: ProspectState = result.status === 'sent' ? 'sms_sent' : 'sms_failed';
    await doc.ref.set({ state, sms: { status: result.status }, updatedAt: new Date(nowMs) }, { merge: true });
    const calls = callsOf(claimed);
    await noteOnCase(calls[calls.length - 1]?.caseId ?? '', claimed, state);
    if (state === 'sms_sent') stats.sms += 1;
    console.log('SELLER_PROSPECT_SMS', { prospectId: doc.id, status: result.status });
  }
}

async function loadCandidates(): Promise<{ id: string; data: Json }[]> {
  const snap = await db().collection(SELLER_PROSPECTS_COLLECTION).where('state', 'in', ['new', 'retry']).limit(500).get();
  return snap.docs.map((d) => ({ id: d.id, data: d.data() as Json })).filter((p) => p.data.isTestData !== true);
}

const asCandidate = (p: { id: string; data: Json }): Candidate => ({
  id: p.id,
  category: text(p.data.category),
  state: text(p.data.state),
  nextCallDay: text(p.data.nextCallDay),
  createdAtMs: millisOf(p.data.createdAt),
});

async function callOne(
  id: string,
  settings: Settings,
  texts: ProspectTexts,
  nowMs: number,
): Promise<'called' | 'known' | 'taken' | 'daily_cap' | 'call_failed'> {
  const ref = db().collection(SELLER_PROSPECTS_COLLECTION).doc(id);
  const dayKey = dayKeyOf(nowMs);
  const dayRef = db().collection(DAYS_COLLECTION).doc(dayKey);
  const before = ((await ref.get()).data() ?? {}) as Json;
  // They applied or signed up since the office found them: we know them now.
  if (await isKnownPhone(text(before.phone))) {
    await ref.set({ state: 'known', updatedAt: new Date(nowMs) }, { merge: true });
    return 'known';
  }
  // The firm and the day's count are claimed together: an overlapping run can
  // neither ring the same firm twice nor go past the day's limit.
  const claim = await db().runTransaction(async (tx) => {
    const current = ((await tx.get(ref)).data() ?? {}) as Json;
    const used = Number((await tx.get(dayRef)).data()?.calls) || 0;
    if (pickProspects([asCandidate({ id, data: current })], dayKey, 1).length === 0) return 'taken' as const;
    if (current.isTestData === true || callsOf(current).length >= MAX_ATTEMPTS) return 'taken' as const;
    if (used >= Math.min(settings.dailyCap, HARD_DAILY_CAP)) return 'daily_cap' as const;
    const attempt = callsOf(current).length + 1;
    const caseId = `seller_prospect_${id.slice(0, 20)}_${attempt}`;
    const calls = [...callsOf(current), { at: nowMs, conversationId: null, caseId, outcome: null }];
    tx.set(ref, { state: 'calling', calls: storedCalls(calls), updatedAt: new Date(nowMs) }, { merge: true });
    tx.set(dayRef, { calls: used + 1, updatedAt: new Date(nowMs) }, { merge: true });
    return { current, calls, caseId };
  });
  if (typeof claim === 'string') return claim;

  const phone = text(claim.current.phone);
  await openCase(claim.current, phone, claim.caseId);
  const placed = await triggerCustomOutboundCall({
    caseId: claim.caseId,
    targetName: '',
    toNumber: phone,
    topic: scriptFor(texts, text(claim.current.category), text(claim.current.province)),
    firstMessage: openingFor(texts, text(claim.current.name)),
  });
  console.log('SELLER_PROSPECT_CALL', { prospectId: id, attempt: claim.calls.length, placed: placed.ok });
  if (!placed.ok) {
    // Our side failed (ElevenLabs, a setting): the firm was not rung, so it
    // keeps its attempt. The day's count stays used, which bounds the retries.
    await ref.set(
      { state: text(claim.current.state), calls: storedCalls(callsOf(claim.current)), updatedAt: new Date(nowMs) },
      { merge: true },
    );
    await closeUnansweredOutboundCase({ caseId: claim.caseId, conversationId: '', detail: 'arama başlatılamadı.' });
    return 'call_failed';
  }
  claim.calls[claim.calls.length - 1].conversationId = placed.conversationId ?? null;
  await ref.set({ calls: storedCalls(claim.calls) }, { merge: true });
  return 'called';
}

/** One pass. Returns null when switched off. */
export async function runSellerProspectOutreach(
  nowMs: number,
  texts: ProspectTexts = SELLER_PROSPECT_TEXTS,
): Promise<Stats | null> {
  const settings = readSettings((await db().collection('system_settings').doc(SELLER_PROSPECT_SETTINGS).get()).data());
  if (!settings.enabled) return null;
  const stats: Stats = { results: 0, sms: 0, called: 0, skipped: {} };
  await readResults(nowMs, stats, settings);
  if (!textsApproved(texts)) {
    bump(stats, 'script_not_approved');
    return stats;
  }
  await sendConsentSms(texts, nowMs, stats);
  if (!isCallWindow(settings, nowMs)) return stats;
  const picked = pickProspects((await loadCandidates()).map(asCandidate), dayKeyOf(nowMs), MAX_CALLS_PER_RUN * 3);
  for (const id of picked) {
    if (stats.called >= MAX_CALLS_PER_RUN) break;
    const outcome = await callOne(id, settings, texts, nowMs);
    if (outcome === 'called') stats.called += 1;
    else bump(stats, outcome);
    if (outcome === 'daily_cap' || outcome === 'call_failed') break;
  }
  return stats;
}

/** For the office: where things stand and who is next. Reads only. */
export async function summarizeProspects(nowMs: number) {
  const settings = readSettings((await db().collection('system_settings').doc(SELLER_PROSPECT_SETTINGS).get()).data());
  const snap = await db().collection(SELLER_PROSPECTS_COLLECTION).limit(2000).get();
  const states: Record<string, number> = {};
  for (const doc of snap.docs) {
    const state = text((doc.data() as Json).state);
    states[state] = (states[state] ?? 0) + 1;
  }
  const byId = new Map(snap.docs.map((d) => [d.id, d.data() as Json]));
  const next = pickProspects(
    (await loadCandidates()).map(asCandidate),
    dayKeyOf(nowMs),
    HARD_DAILY_CAP,
  ).map((id) => ({ ad: text(byId.get(id)?.name), kategori: text(byId.get(id)?.category), il: text(byId.get(id)?.province), ilce: text(byId.get(id)?.district) }));
  const callsToday = Number((await db().collection(DAYS_COLLECTION).doc(dayKeyOf(nowMs)).get()).data()?.calls) || 0;
  return {
    enabled: settings.enabled,
    scriptApproved: textsApproved(SELLER_PROSPECT_TEXTS),
    dailyCap: settings.dailyCap,
    callsToday,
    states,
    next,
  };
}

/**
 * Office automation, POST with the x-ofis-automation-key header:
 *   {action: 'import', prospects: [<jsonl line>, ...]}  (200 lines at most)
 *     -> {ok, received, added, skipped: {duplicate?, same_firm?, known?, invalid?}, rows: [status per line]}
 *   {action: 'summary'}
 *     -> {ok, enabled, scriptApproved, dailyCap, callsToday, states, next}
 * It can only add firms and read counts: calling is the scheduled run's job.
 */
export const sellerProspectAutomation = onRequest(
  { cors: false, invoker: 'public', secrets: [CRM_AUTOMATION_KEY] },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).send('method_not_allowed');
      return;
    }
    const providedKey = text(req.header('x-ofis-automation-key'));
    if (!providedKey || !safeEqualStrings(providedKey, CRM_AUTOMATION_KEY.value())) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }
    const body = (req.body ?? {}) as Json;
    try {
      if (body.action === 'summary') {
        res.status(200).json({ ok: true, ...(await summarizeProspects(Date.now())) });
        return;
      }
      const rows = body.prospects;
      if (body.action !== 'import' || !Array.isArray(rows) || rows.length === 0 || rows.length > MAX_IMPORT_ROWS) {
        res.status(400).json({ error: 'invalid_request' });
        return;
      }
      res.status(200).json({ ok: true, ...(await importProspects(rows, Date.now())) });
    } catch (error) {
      console.error('SELLER_PROSPECT_AUTOMATION_FAILED', {
        message: error instanceof Error ? error.message : String(error),
      });
      res.status(500).json({ error: 'internal' });
    }
  },
);

export const sellerProspectOutreachCron = onSchedule(
  {
    schedule: 'every 10 minutes',
    timeZone: 'Europe/Istanbul',
    secrets: [ELEVENLABS_API_KEY, ...NOTIFICATION_SMS_SECRETS],
  },
  async () => {
    const stats = await runSellerProspectOutreach(Date.now());
    if (stats) console.log('SELLER_PROSPECT_OUTREACH_RUN', stats);
  },
);
