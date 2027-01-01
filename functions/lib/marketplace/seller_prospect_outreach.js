"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sellerProspectOutreachCron = exports.sellerProspectAutomation = exports.dayKeyOf = exports.PROSPECT_OUTCOME_LABELS = exports.ANSWER_CALLBACK_TIME = exports.ANSWER_CONTACT_NAME = exports.ANSWER_CALLBACK = exports.ANSWER_WRONG_NUMBER = exports.ANSWER_DO_NOT_CALL = exports.ANSWER_SMS_CONSENT = exports.SELLER_PROSPECT_CATEGORIES = exports.MAX_ATTEMPTS = exports.DEFAULT_DAILY_CAP = exports.HARD_DAILY_CAP = exports.openingFor = exports.smsText = exports.SPOKEN_CATEGORIES = exports.SELLER_PROSPECT_TEXTS = exports.SELLER_PROSPECT_SHORT_LINK = exports.SELLER_PROSPECT_SETTINGS = exports.SELLER_PROSPECTS_COLLECTION = void 0;
exports.textsApproved = textsApproved;
exports.spokenFirmName = spokenFirmName;
exports.scriptFor = scriptFor;
exports.readSettings = readSettings;
exports.isCallWindow = isCallWindow;
exports.prospectPhone = prospectPhone;
exports.firmKey = firmKey;
exports.ownWebHost = ownWebHost;
exports.normalizeProspect = normalizeProspect;
exports.readVerdict = readVerdict;
exports.pickProspects = pickProspects;
exports.importProspects = importProspects;
exports.runSellerProspectOutreach = runSellerProspectOutreach;
exports.summarizeProspects = summarizeProspects;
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
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const tr_provinces_1 = require("../admin/tr_provinces");
const crm_workspace_1 = require("../admin/crm_workspace");
const phone_identity_registry_1 = require("../identity/phone_identity_registry");
const provider_form_account_1 = require("../identity/provider_form_account");
const phone_verification_core_1 = require("../identity/phone_verification_core");
const notification_secrets_1 = require("../notifications/notification_secrets");
const sms_provider_1 = require("../notifications/sms_provider");
const voice_outbound_satisfaction_call_1 = require("../support/voice_outbound_satisfaction_call");
const voice_outbound_no_answer_1 = require("../support/voice_outbound_no_answer");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const customer_quick_lead_1 = require("./customer_quick_lead");
const provider_document_nudge_1 = require("./provider_document_nudge");
const provider_outreach_policy_1 = require("./provider_outreach_policy");
const provider_quick_lead_1 = require("./provider_quick_lead");
const db = () => (0, admin_sdk_1.adminFirestore)();
exports.SELLER_PROSPECTS_COLLECTION = 'seller_prospects';
exports.SELLER_PROSPECT_SETTINGS = 'sellerProspectOutreach';
const DAYS_COLLECTION = 'seller_prospect_outreach_days';
/** The short path in firebase.json that lands on the usta application form. */
exports.SELLER_PROSPECT_SHORT_LINK = 'https://cleanza-app-35ca2.web.app/s';
/**
 * What Elif says, word for word as the owner approved it on 2026-12-12
 * ("Evet, onaylıyorum": the short 4-sentence opening that hands interested
 * firms to a person). The SMS is the one approved on 2026-12-11, the İstanbul
 * and Ankara pitch on 2026-12-30; on 2027-01-01 the owner had "İzmir'de" taken out
 * of the general pitch. Change any of them only with a new approval.
 */
exports.SELLER_PROSPECT_TEXTS = {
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
exports.SPOKEN_CATEGORIES = {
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
function textsApproved(texts) {
    return Object.values(texts).every((t) => t.trim().length > 0) && (0, exports.smsText)(texts).length <= provider_document_nudge_1.SMS_MAX_CHARS;
}
const smsText = (texts) => texts.sms.replace('{link}', exports.SELLER_PROSPECT_SHORT_LINK);
exports.smsText = smsText;
/**
 * The shop's name as Elif says it. It comes from the web, so only letters,
 * digits and a few name characters survive, and it is said only in the opening
 * sentence: it never enters the instructions.
 */
function spokenFirmName(name) {
    return name
        .replace(/[^\p{L}\p{N} &.'-]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 60);
}
const openingFor = (texts, name) => texts.opening.replace('{firma}', spokenFirmName(name));
exports.openingFor = openingFor;
const pitchFor = (texts, province) => province === 'İstanbul' ? texts.pitchIstanbul : province === 'Ankara' ? texts.pitchAnkara : texts.pitch;
/** Elif's instructions: the approved sentences, quoted, and when to say each. */
function scriptFor(texts, _category, province = '') {
    const say = (sentence) => `"${sentence}"`;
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
exports.HARD_DAILY_CAP = 40;
/**
 * Without a dailyCap setting the day stays at the 2026-12-11 ten: the move to
 * 40 is the owner's settings write after the deploy, not the deploy itself.
 */
exports.DEFAULT_DAILY_CAP = 10;
exports.MAX_ATTEMPTS = 2;
/** One call per 10-minute run: 10:00-18:00 has 48 runs, room for the day's 40. */
const MAX_CALLS_PER_RUN = 1;
const MAX_IMPORT_ROWS = 200;
const READ_RESULT_AFTER_MS = 5 * 60000;
/** A call ElevenLabs still lists as "initiated" after this never connected. */
const GIVE_UP_ON_RESULT_MS = 60 * 60000;
const ISTANBUL_OFFSET_MS = 3 * 3600000; // Türkiye: UTC+3 all year
exports.SELLER_PROSPECT_CATEGORIES = {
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
exports.ANSWER_SMS_CONSENT = 'sms_izni';
exports.ANSWER_DO_NOT_CALL = 'tekrar_arama_istemiyor';
exports.ANSWER_WRONG_NUMBER = 'yanlis_numara';
/** 2026-12-12 flow: may our colleague call, and when / whom to ask for. */
exports.ANSWER_CALLBACK = 'geri_arama_izni';
exports.ANSWER_CONTACT_NAME = 'yetkili_adi';
exports.ANSWER_CALLBACK_TIME = 'uygun_zaman';
/** What staff read in the CRM case. */
exports.PROSPECT_OUTCOME_LABELS = {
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
function text(value) {
    return String(value ?? '').trim();
}
function plain(value, max) {
    return text(value)
        .replace(/[\u0000-\u001f<>]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max);
}
function readSettings(data) {
    const d = data ?? {};
    const int = (value, min, max, fallback) => {
        const n = Number(value);
        return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
    };
    return {
        enabled: d.enabled === true,
        dailyCap: Math.min(int(d.dailyCap, 0, 10000, exports.DEFAULT_DAILY_CAP), exports.HARD_DAILY_CAP),
        // placeOutboundCall itself refuses anything outside 09:00-19:00.
        startHour: int(d.startHour, 9, 18, 10),
        endHour: int(d.endHour, 10, 19, 18),
        callOnSunday: d.callOnSunday === true,
        callbackStaffId: /^[A-Za-z0-9_-]{6,128}$/.test(text(d.callbackStaffId)) ? text(d.callbackStaffId) : '',
    };
}
function istanbul(nowMs) {
    const d = new Date(nowMs + ISTANBUL_OFFSET_MS);
    return { hour: d.getUTCHours(), weekday: d.getUTCDay(), dayKey: d.toISOString().slice(0, 10) };
}
const dayKeyOf = (nowMs) => istanbul(nowMs).dayKey;
exports.dayKeyOf = dayKeyOf;
function isCallWindow(settings, nowMs) {
    const { hour, weekday } = istanbul(nowMs);
    return (settings.callOnSunday || weekday !== 0) && hour >= settings.startHour && hour < settings.endHour;
}
/** Mobile or landline in Türkiye. 0850/444 switchboards are not called. */
function prospectPhone(raw) {
    const phone = (0, phone_verification_core_1.normalizePhoneE164)(raw) ?? '';
    return /^\+90[2-5]\d{9}$/.test(phone) ? phone : '';
}
const letters = (value) => value.toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N}]/gu, '');
/** Same shop under a second number: same name in the same district. */
function firmKey(name, district) {
    return `${letters(name)}|${letters(district)}`;
}
const SHARED_HOSTS = /(instagram|facebook|google|sahibinden|trendyol|hepsiburada|n11|letgo|linktr|wa\.me|whatsapp|youtube|tiktok)/;
/** The firm's own site; marketplace and social pages say nothing about identity. */
function ownWebHost(raw) {
    const value = text(raw).toLowerCase();
    if (!value)
        return '';
    try {
        const host = new URL(/^https?:\/\//.test(value) ? value : `https://${value}`).hostname.replace(/^www\./, '');
        return host.includes('.') && !SHARED_HOSTS.test(host) ? host : '';
    }
    catch {
        return '';
    }
}
/** Missing = İzmir (the office's rule); a name that is not a province = unknown, never guessed. */
const provinceOf = (il) => (text(il) ? (0, tr_provinces_1.canonicalProvince)(il) ?? '' : 'İzmir');
/** One line of the office's jsonl. Null = not usable. */
function normalizeProspect(row) {
    const r = (row ?? {});
    const name = plain(r.ad, 120);
    const category = text(r.kategori);
    const phone = prospectPhone(r.telefon);
    if (spokenFirmName(name).length < 2 || !exports.SELLER_PROSPECT_CATEGORIES[category] || !phone)
        return null;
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
const answerIs = (value, flag, words) => value === flag || (typeof value === 'string' && words.includes(value.trim().toLocaleLowerCase('tr-TR')));
const saidYes = (value) => answerIs(value, true, ['true', 'evet', 'yes']);
const saidNo = (value) => answerIs(value, false, ['false', 'hayır', 'hayir', 'no']);
/** Elif told the firm "sizi bir daha aramayacağız": that promise is kept. */
const promisedNotToCall = (agentLines) => agentLines.some((line) => /bir daha aramayaca[ğk]/u.test(line));
const REFUSAL = /^(hayır|istemiyor(um|uz)|gerek yok)(?!\p{L})/u;
const NOT_A_REFUSAL = /müsait|meşgul|sonra|yarın|buyur/u;
/**
 * The firm turned the opening down ("Hayır, alamazsın") and said nothing more.
 * Once Elif has asked "sizi aramasında sakınca var mı?" a "hayır" means yes, so
 * from there on only the `geri_arama_izni` field decides.
 */
function refusedOpening(report) {
    if (report.agentLines.some((line) => line.includes('sakınca var mı')))
        return false;
    const last = report.userLines[report.userLines.length - 1] ?? '';
    return REFUSAL.test(last) && !NOT_A_REFUSAL.test(last);
}
/**
 * SMS consent is only what the agent's own `sms_izni` field says. Nothing is
 * inferred from the transcript, except a refusal ("don't call", a flat no to
 * the opening) or Elif's own promise not to call again, which can only close a
 * firm, never open one. A no to the SMS closes the firm for good: Elif
 * has just told them "sizi bir daha aramayacağız".
 */
function readVerdict(report, answers) {
    if (saidYes(answers[exports.ANSWER_DO_NOT_CALL]) || (0, provider_outreach_policy_1.saysDoNotCall)(report.userLines))
        return 'opted_out';
    if (report.outcome !== 'reached')
        return 'not_reached';
    if (saidYes(answers[exports.ANSWER_WRONG_NUMBER]))
        return 'wrong_number';
    // 2026-12-12 flow: a yes to "may our colleague call you" makes the firm hot;
    // a no closes it (Elif has just said "sizi bir daha aramayacağız").
    if (saidYes(answers[exports.ANSWER_CALLBACK]))
        return 'callback';
    if (saidNo(answers[exports.ANSWER_CALLBACK]))
        return 'opted_out';
    // Calls placed with the 2026-12-11 script still carry the SMS question.
    if (saidYes(answers[exports.ANSWER_SMS_CONSENT]))
        return 'consent';
    if (saidNo(answers[exports.ANSWER_SMS_CONSENT]))
        return 'opted_out';
    // Refused before either question was asked: the fields above stay empty
    // (2026-12-18: three such firms were still in the staff call list).
    return promisedNotToCall(report.agentLines) || refusedOpening(report) ? 'opted_out' : 'reached';
}
/** Who to ring next: retries that are due and new firms, one category at a time. */
function pickProspects(candidates, dayKey, limit) {
    const groups = new Map();
    for (const c of candidates) {
        const due = c.state === 'new' || (c.state === 'retry' && c.nextCallDay <= dayKey);
        if (due)
            groups.set(c.category, [...(groups.get(c.category) ?? []), c]);
    }
    const queues = [...groups.values()]
        .map((g) => g.sort((a, b) => a.createdAtMs - b.createdAtMs))
        .sort((a, b) => a[0].createdAtMs - b[0].createdAtMs);
    const picked = [];
    while (picked.length < limit && queues.some((q) => q.length > 0)) {
        for (const queue of queues) {
            const next = queue.shift();
            if (next && picked.length < limit)
                picked.push(next.id);
        }
    }
    return picked;
}
// ------------------------------------------------------------------ I/O below
function millisOf(value) {
    if (value instanceof Date)
        return value.getTime();
    const t = value;
    return t && typeof t.toMillis === 'function' ? t.toMillis() : 0;
}
/** A number we already know: an account, an usta application or a customer request. */
async function isKnownPhone(phone) {
    if (await (0, provider_form_account_1.findAccount)(phone))
        return true;
    for (const collection of [provider_quick_lead_1.PROVIDER_QUICK_LEADS_COLLECTION, customer_quick_lead_1.CUSTOMER_QUICK_LEADS_COLLECTION]) {
        if (!(await db().collection(collection).where('phone', '==', phone).limit(1).get()).empty)
            return true;
    }
    return false;
}
async function importOne(row, nowMs) {
    const input = normalizeProspect(row);
    if (!input)
        return 'invalid';
    const col = db().collection(exports.SELLER_PROSPECTS_COLLECTION);
    const ref = col.doc((0, phone_identity_registry_1.phoneIdentityKey)(input.phone));
    const existing = await ref.get();
    if (existing.exists) {
        // Firms imported before 2026-12-30 lost their province: the same line sent again fills it in.
        if (!text(existing.data()?.province) && text(row.il) && input.province) {
            await ref.set({ province: input.province }, { merge: true });
        }
        return 'duplicate';
    }
    const key = firmKey(input.name, input.district);
    const host = ownWebHost(input.web);
    if (!(await col.where('firmKey', '==', key).limit(1).get()).empty)
        return 'same_firm';
    if (host && !(await col.where('webHost', '==', host).limit(1).get()).empty)
        return 'same_firm';
    if (await isKnownPhone(input.phone))
        return 'known';
    try {
        await ref.create({
            ...input,
            mobile: (0, phone_verification_core_1.isValidTurkishMobileE164)(input.phone),
            firmKey: key,
            webHost: host,
            state: 'new',
            calls: [],
            nextCallDay: '',
            createdAt: new Date(nowMs),
            updatedAt: new Date(nowMs),
        });
        return 'added';
    }
    catch (error) {
        // Two imports at once: the other one won.
        const e = error;
        if (e?.code === 6 || /already.?exists/i.test(`${e?.code} ${e?.message}`))
            return 'duplicate';
        throw error;
    }
}
async function importProspects(rows, nowMs) {
    const skipped = {};
    const statuses = [];
    for (const row of rows) {
        const status = await importOne(row, nowMs);
        statuses.push(status);
        if (status !== 'added')
            skipped[status] = (skipped[status] ?? 0) + 1;
    }
    return { received: rows.length, added: statuses.filter((s) => s === 'added').length, skipped, rows: statuses };
}
function callsOf(prospect) {
    return (prospect.calls ?? []).map((c) => ({
        at: millisOf(c.at),
        conversationId: text(c.conversationId) || null,
        caseId: text(c.caseId),
        outcome: text(c.outcome) || null,
    }));
}
const storedCalls = (calls) => calls.map((c) => ({ ...c, at: new Date(c.at) }));
/** The outcome, where staff look: on the call's CRM case. */
async function noteOnCase(caseId, prospect, state, hotAssignee = '') {
    if (!caseId)
        return;
    const label = exports.PROSPECT_OUTCOME_LABELS[state];
    await db()
        .collection('crm_cases')
        .doc(caseId)
        .set({
        subject: `${caseSubject(prospect)}: ${label}`,
        sellerProspectOutcome: state,
        // The call's case is auto-closed when the call ends; the sales caller
        // works hot firms from CRM > Satıcı Adayları. The case only records who.
        ...(state === 'callback' ? { priority: 'high', ...(hotAssignee ? { assignedAgentId: hotAssignee } : {}) } : {}),
    }, { merge: true });
    await (0, crm_workspace_1.appendCaseActivity)({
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
function caseSubject(prospect) {
    const category = exports.SELLER_PROSPECT_CATEGORIES[text(prospect.category)] ?? text(prospect.category);
    const place = [text(prospect.district), text(prospect.province)].filter(Boolean).join(', ');
    return `Satıcı firma araması: ${text(prospect.name)} (${category}${place ? `, ${place}` : ''})`;
}
async function openCase(prospect, phone, caseId) {
    const details = [
        ['Firma', prospect.name],
        ['Kategori', exports.SELLER_PROSPECT_CATEGORIES[text(prospect.category)]],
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
        caseNumber: await (0, crm_workspace_1.nextCaseNumber)(),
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
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        resolvedAt: null,
        resolutionCode: null,
        isLocked: false,
        createdByStaffId: 'system',
    });
}
const bump = (stats, reason) => (stats.skipped[reason] = (stats.skipped[reason] ?? 0) + 1);
/** How earlier calls went. Consent, opt-out and the retry day are decided here. */
async function readResults(nowMs, stats, settings) {
    const snap = await db().collection(exports.SELLER_PROSPECTS_COLLECTION).where('state', '==', 'calling').limit(50).get();
    for (const doc of snap.docs) {
        const prospect = doc.data();
        const calls = callsOf(prospect);
        const last = calls[calls.length - 1];
        if (!last || nowMs - last.at < READ_RESULT_AFTER_MS)
            continue;
        let verdict = last.conversationId ? null : 'not_reached';
        let callback = null;
        if (last.conversationId) {
            const call = await (0, voice_outbound_satisfaction_call_1.fetchCallWithAnswers)(last.conversationId);
            if (call === 'unreadable') {
                bump(stats, 'results_unreadable');
                continue;
            }
            verdict = call ? readVerdict(call.report, call.answers) : nowMs - last.at > GIVE_UP_ON_RESULT_MS ? 'not_reached' : null;
            if (call && verdict === 'callback') {
                callback = {
                    contactName: plain(call.answers[exports.ANSWER_CONTACT_NAME], 80),
                    when: plain(call.answers[exports.ANSWER_CALLBACK_TIME], 120),
                };
            }
        }
        if (!verdict)
            continue;
        const state = verdict === 'not_reached'
            ? calls.length >= exports.MAX_ATTEMPTS
                ? 'unreachable'
                : 'retry'
            : verdict === 'consent' && prospect.mobile !== true
                ? 'consent_no_mobile'
                : verdict;
        last.outcome = verdict;
        await doc.ref.set({
            state,
            calls: storedCalls(calls),
            // The next working day at the earliest; a Sunday is skipped by the call window.
            ...(state === 'retry' ? { nextCallDay: (0, exports.dayKeyOf)(nowMs + 24 * 3600000) } : {}),
            ...(verdict === 'consent' ? { smsConsent: { at: new Date(last.at), conversationId: last.conversationId } } : {}),
            ...(verdict === 'callback'
                ? { callback: { ...callback, at: new Date(last.at), conversationId: last.conversationId, caseId: last.caseId } }
                : {}),
            ...(verdict === 'opted_out' ? { optOut: { at: new Date(nowMs), conversationId: last.conversationId } } : {}),
            updatedAt: new Date(nowMs),
        }, { merge: true });
        await noteOnCase(last.caseId, prospect, state, settings.callbackStaffId);
        stats.results += 1;
    }
}
/** One SMS to each firm that said yes. Claimed first, so it never goes twice. */
async function sendConsentSms(texts, nowMs, stats) {
    if (!(0, provider_document_nudge_1.isWithinSmsHours)(nowMs))
        return;
    const snap = await db().collection(exports.SELLER_PROSPECTS_COLLECTION).where('state', '==', 'consent').limit(20).get();
    for (const doc of snap.docs) {
        const claimed = await db().runTransaction(async (tx) => {
            const current = ((await tx.get(doc.ref)).data() ?? {});
            const ok = current.state === 'consent' &&
                current.mobile === true &&
                current.isTestData !== true &&
                !!current.smsConsent?.conversationId &&
                !current.sms?.claimedAt;
            if (ok)
                tx.set(doc.ref, { sms: { claimedAt: new Date(nowMs) } }, { merge: true });
            return ok ? current : null;
        });
        if (!claimed)
            continue;
        const result = await (0, sms_provider_1.sendSmsNotification)({ toPhone: text(claimed.phone), message: (0, exports.smsText)(texts) });
        const state = result.status === 'sent' ? 'sms_sent' : 'sms_failed';
        await doc.ref.set({ state, sms: { status: result.status }, updatedAt: new Date(nowMs) }, { merge: true });
        const calls = callsOf(claimed);
        await noteOnCase(calls[calls.length - 1]?.caseId ?? '', claimed, state);
        if (state === 'sms_sent')
            stats.sms += 1;
        console.log('SELLER_PROSPECT_SMS', { prospectId: doc.id, status: result.status });
    }
}
async function loadCandidates() {
    const snap = await db().collection(exports.SELLER_PROSPECTS_COLLECTION).where('state', 'in', ['new', 'retry']).limit(500).get();
    return snap.docs.map((d) => ({ id: d.id, data: d.data() })).filter((p) => p.data.isTestData !== true);
}
const asCandidate = (p) => ({
    id: p.id,
    category: text(p.data.category),
    state: text(p.data.state),
    nextCallDay: text(p.data.nextCallDay),
    createdAtMs: millisOf(p.data.createdAt),
});
async function callOne(id, settings, texts, nowMs) {
    const ref = db().collection(exports.SELLER_PROSPECTS_COLLECTION).doc(id);
    const dayKey = (0, exports.dayKeyOf)(nowMs);
    const dayRef = db().collection(DAYS_COLLECTION).doc(dayKey);
    const before = ((await ref.get()).data() ?? {});
    // They applied or signed up since the office found them: we know them now.
    if (await isKnownPhone(text(before.phone))) {
        await ref.set({ state: 'known', updatedAt: new Date(nowMs) }, { merge: true });
        return 'known';
    }
    // The firm and the day's count are claimed together: an overlapping run can
    // neither ring the same firm twice nor go past the day's limit.
    const claim = await db().runTransaction(async (tx) => {
        const current = ((await tx.get(ref)).data() ?? {});
        const used = Number((await tx.get(dayRef)).data()?.calls) || 0;
        if (pickProspects([asCandidate({ id, data: current })], dayKey, 1).length === 0)
            return 'taken';
        if (current.isTestData === true || callsOf(current).length >= exports.MAX_ATTEMPTS)
            return 'taken';
        if (used >= Math.min(settings.dailyCap, exports.HARD_DAILY_CAP))
            return 'daily_cap';
        const attempt = callsOf(current).length + 1;
        const caseId = `seller_prospect_${id.slice(0, 20)}_${attempt}`;
        const calls = [...callsOf(current), { at: nowMs, conversationId: null, caseId, outcome: null }];
        tx.set(ref, { state: 'calling', calls: storedCalls(calls), updatedAt: new Date(nowMs) }, { merge: true });
        tx.set(dayRef, { calls: used + 1, updatedAt: new Date(nowMs) }, { merge: true });
        return { current, calls, caseId };
    });
    if (typeof claim === 'string')
        return claim;
    const phone = text(claim.current.phone);
    await openCase(claim.current, phone, claim.caseId);
    const placed = await (0, voice_outbound_satisfaction_call_1.triggerCustomOutboundCall)({
        caseId: claim.caseId,
        targetName: '',
        toNumber: phone,
        topic: scriptFor(texts, text(claim.current.category), text(claim.current.province)),
        firstMessage: (0, exports.openingFor)(texts, text(claim.current.name)),
    });
    console.log('SELLER_PROSPECT_CALL', { prospectId: id, attempt: claim.calls.length, placed: placed.ok });
    if (!placed.ok) {
        // Our side failed (ElevenLabs, a setting): the firm was not rung, so it
        // keeps its attempt. The day's count stays used, which bounds the retries.
        await ref.set({ state: text(claim.current.state), calls: storedCalls(callsOf(claim.current)), updatedAt: new Date(nowMs) }, { merge: true });
        await (0, voice_outbound_no_answer_1.closeUnansweredOutboundCase)({ caseId: claim.caseId, conversationId: '', detail: 'arama başlatılamadı.' });
        return 'call_failed';
    }
    claim.calls[claim.calls.length - 1].conversationId = placed.conversationId ?? null;
    await ref.set({ calls: storedCalls(claim.calls) }, { merge: true });
    return 'called';
}
/** One pass. Returns null when switched off. */
async function runSellerProspectOutreach(nowMs, texts = exports.SELLER_PROSPECT_TEXTS) {
    const settings = readSettings((await db().collection('system_settings').doc(exports.SELLER_PROSPECT_SETTINGS).get()).data());
    if (!settings.enabled)
        return null;
    const stats = { results: 0, sms: 0, called: 0, skipped: {} };
    await readResults(nowMs, stats, settings);
    if (!textsApproved(texts)) {
        bump(stats, 'script_not_approved');
        return stats;
    }
    await sendConsentSms(texts, nowMs, stats);
    if (!isCallWindow(settings, nowMs))
        return stats;
    const picked = pickProspects((await loadCandidates()).map(asCandidate), (0, exports.dayKeyOf)(nowMs), MAX_CALLS_PER_RUN * 3);
    for (const id of picked) {
        if (stats.called >= MAX_CALLS_PER_RUN)
            break;
        const outcome = await callOne(id, settings, texts, nowMs);
        if (outcome === 'called')
            stats.called += 1;
        else
            bump(stats, outcome);
        if (outcome === 'daily_cap' || outcome === 'call_failed')
            break;
    }
    return stats;
}
/** For the office: where things stand and who is next. Reads only. */
async function summarizeProspects(nowMs) {
    const settings = readSettings((await db().collection('system_settings').doc(exports.SELLER_PROSPECT_SETTINGS).get()).data());
    const snap = await db().collection(exports.SELLER_PROSPECTS_COLLECTION).limit(2000).get();
    const states = {};
    for (const doc of snap.docs) {
        const state = text(doc.data().state);
        states[state] = (states[state] ?? 0) + 1;
    }
    const byId = new Map(snap.docs.map((d) => [d.id, d.data()]));
    const next = pickProspects((await loadCandidates()).map(asCandidate), (0, exports.dayKeyOf)(nowMs), exports.HARD_DAILY_CAP).map((id) => ({ ad: text(byId.get(id)?.name), kategori: text(byId.get(id)?.category), il: text(byId.get(id)?.province), ilce: text(byId.get(id)?.district) }));
    const callsToday = Number((await db().collection(DAYS_COLLECTION).doc((0, exports.dayKeyOf)(nowMs)).get()).data()?.calls) || 0;
    return {
        enabled: settings.enabled,
        scriptApproved: textsApproved(exports.SELLER_PROSPECT_TEXTS),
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
exports.sellerProspectAutomation = (0, https_1.onRequest)({ cors: false, invoker: 'public', secrets: [crm_workspace_1.CRM_AUTOMATION_KEY] }, async (req, res) => {
    if (req.method !== 'POST') {
        res.status(405).send('method_not_allowed');
        return;
    }
    const providedKey = text(req.header('x-ofis-automation-key'));
    if (!providedKey || !(0, crm_workspace_1.safeEqualStrings)(providedKey, crm_workspace_1.CRM_AUTOMATION_KEY.value())) {
        res.status(401).json({ error: 'unauthorized' });
        return;
    }
    const body = (req.body ?? {});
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
    }
    catch (error) {
        console.error('SELLER_PROSPECT_AUTOMATION_FAILED', {
            message: error instanceof Error ? error.message : String(error),
        });
        res.status(500).json({ error: 'internal' });
    }
});
exports.sellerProspectOutreachCron = (0, scheduler_1.onSchedule)({
    schedule: 'every 10 minutes',
    timeZone: 'Europe/Istanbul',
    secrets: [voice_outbound_satisfaction_call_1.ELEVENLABS_API_KEY, ...notification_secrets_1.NOTIFICATION_SMS_SECRETS],
}, async () => {
    const stats = await runSellerProspectOutreach(Date.now());
    if (stats)
        console.log('SELLER_PROSPECT_OUTREACH_RUN', stats);
});
