"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
let store = new Map();
let dialed = [];
let sent = [];
let notes = [];
let knownAccounts = new Set();
/** What ElevenLabs will say about a number's call; unset = nobody picked up. */
let callResults = new Map();
let placeCalls = true;
let smsStatus = 'sent';
function merge(into, from) {
    const out = { ...into };
    for (const [k, v] of Object.entries(from)) {
        const plain = v && typeof v === 'object' && !(v instanceof Date) && !Array.isArray(v);
        out[k] = plain ? merge(out[k] ?? {}, v) : v;
    }
    return out;
}
function ref(col, id) {
    const path = `${col}/${id}`;
    return {
        id,
        get: async () => ({ id, exists: store.has(path), data: () => store.get(path) }),
        set: async (d, o) => void store.set(path, o?.merge ? merge(store.get(path) ?? {}, d) : d),
        create: async (d) => {
            if (store.has(path))
                throw Object.assign(new Error('ALREADY_EXISTS'), { code: 6 });
            store.set(path, d);
        },
    };
}
function query(col, filters) {
    return {
        where: (f, op, v) => query(col, [...filters, [f, op, v]]),
        limit: () => query(col, filters),
        get: async () => {
            const docs = [...store]
                .filter(([p, d]) => p.startsWith(`${col}/`) && filters.every(([f, op, v]) => (op === 'in' ? v.includes(d[f]) : d[f] === v)))
                .map(([p]) => ({ id: p.split('/')[1], ref: ref(col, p.split('/')[1]), data: () => store.get(p) }));
            return { empty: docs.length === 0, docs };
        },
    };
}
// Transactions run one at a time, as Firestore guarantees for the same documents.
let txQueue = Promise.resolve();
const db = {
    collection: (col) => ({ ...query(col, []), doc: (id) => ref(col, id) }),
    runTransaction: (fn) => {
        const run = txQueue.then(() => fn({ get: (r) => r.get(), set: (r, d, o) => r.set(d, o) }));
        txQueue = run.catch(() => undefined);
        return run;
    },
};
/* eslint-disable @typescript-eslint/no-var-requires */
const adminSdk = require('../test_accounts/admin_sdk');
adminSdk.adminFirestore = () => db;
adminSdk.adminFieldValue = () => ({ serverTimestamp: () => new Date() });
require('../identity/provider_form_account').findAccount = async (phone) => knownAccounts.has(phone) ? 'uid1' : null;
require('../notifications/sms_provider').sendSmsNotification = async (p) => {
    if (smsStatus === 'sent')
        sent.push(p);
    return { status: smsStatus };
};
const crm = require('../admin/crm_workspace');
crm.nextCaseNumber = async () => 'T-1';
crm.appendCaseActivity = async (p) => void notes.push({ caseId: p.caseId, note: p.metadata.notePreview });
require('../support/voice_outbound_no_answer').closeUnansweredOutboundCase = async () => true;
const voice = require('../support/voice_outbound_satisfaction_call');
voice.triggerCustomOutboundCall = async (p) => {
    if (!placeCalls)
        return { ok: false };
    dialed.push(p);
    return { ok: true, conversationId: `conv_${p.toNumber}_${dialed.length}` };
};
voice.fetchCallWithAnswers = async (conversationId) => {
    const result = callResults.get(conversationId.split('_')[1]);
    if (result === 'unreadable')
        return 'unreadable';
    return {
        report: { outcome: result?.outcome ?? 'no_answer', userLines: result?.userLines ?? [], agentLines: result?.agentLines ?? [], phone: '' },
        answers: result?.answers ?? {},
    };
};
const o = require('./seller_prospect_outreach');
/* eslint-enable @typescript-eslint/no-var-requires */
const TEXTS = o.SELLER_PROSPECT_TEXTS;
const SMS = 'Cleanza: Urunlerinizi montajiyla birlikte satin. Basvuru ucretsiz: https://cleanza-app-35ca2.web.app/s Mesaj istemiyorsaniz arayin: 0850 303 12 35';
const MIN = 60000;
/** Friday 11 December 2026, 10:00 in Istanbul. */
const FRI_10 = Date.parse('2026-12-11T07:00:00Z');
const DAY = 24 * 60 * MIN;
const CATEGORIES = Object.keys(o.SELLER_PROSPECT_CATEGORIES);
const row = (n, extra = {}) => ({
    tarih: '2026-12-11',
    ad: `Firma ${n}`,
    ilce: 'Bornova',
    kategori: CATEGORIES[n % CATEGORIES.length],
    ikinciEl: false,
    telefon: `+90532000${String(1000 + n)}`,
    eposta: '',
    web: '',
    kaynak: 'harita',
    not: '',
    ...extra,
});
const phoneOf = (n) => `+90532000${String(1000 + n)}`;
const prospect = (phone) => store.get(`seller_prospects/${require('crypto').createHash('sha256').update(phone).digest('hex')}`) ?? {};
const enable = (extra = {}) => store.set('system_settings/sellerProspectOutreach', { enabled: true, ...extra });
/** Every 10 minutes, as the schedule does. */
async function runFor(fromMs, minutes) {
    for (let t = fromMs; t < fromMs + minutes * MIN; t += 10 * MIN)
        await o.runSellerProspectOutreach(t, TEXTS);
}
(0, node_test_1.describe)('seller prospects', () => {
    (0, node_test_1.beforeEach)(() => {
        store = new Map();
        dialed = [];
        sent = [];
        notes = [];
        knownAccounts = new Set();
        callResults = new Map();
        placeCalls = true;
        smsStatus = 'sent';
    });
    (0, node_test_1.it)('says the approved texts word for word (owner, 2026-12-12)', () => {
        strict_1.default.equal(o.openingFor(TEXTS, 'Işık Avize & Aydınlatma <script>'), "Merhaba, ben Cleanza'nın yapay zekâ asistanı Elif. Işık Avize & Aydınlatma script ile mi görüşüyorum? Yarım dakikanızı alabilir miyim?");
        const script = o.scriptFor(TEXTS, 'montaj');
        for (const sentence of [
            "\"Cleanza, İzmir'de dükkânların ürünlerini montajıyla birlikte internetten satabildiği bir pazaryeri.\"",
            '"Ayrıntıyı yetkili arkadaşımız kısaca anlatsın isteriz; sizi aramasında sakınca var mı?"',
            '"Hangi saat uygun, kimi sormalıyız?"',
            '"Teşekkür ederim, arkadaşım belirttiğiniz saatte arayacak. İyi çalışmalar."',
            '"Rahatsız ettim, kusura bakmayın. Sizi bir daha aramayacağız. İyi günler."',
            '"Ücret ve ödeme ayrıntılarını yetkili arkadaşım net olarak anlatacak."',
            'Yanlış numara ya da şahıs çıkarsa özür dile',
            'iş, kazanç, müşteri sayısı ya da satış sözü verme',
        ]) {
            strict_1.default.ok(script.includes(sentence), sentence);
        }
        // The SMS question of 2026-12-11 is gone from the call; the SMS text stays.
        strict_1.default.doesNotMatch(script, /SMS|\{kategori\}|\{firma\}/);
        strict_1.default.deepEqual(Object.keys(o.SPOKEN_CATEGORIES), Object.keys(o.SELLER_PROSPECT_CATEGORIES));
        strict_1.default.equal(o.smsText(TEXTS), SMS);
        strict_1.default.ok(SMS.length <= 150, String(SMS.length));
        strict_1.default.equal(o.textsApproved(TEXTS), true);
    });
    (0, node_test_1.it)('İstanbul and Ankara hear their own approved sentence, everyone else the İzmir one (owner, 2026-12-30)', async () => {
        const izmir = "Cleanza, İzmir'de dükkânların ürünlerini montajıyla birlikte internetten satabildiği bir pazaryeri.";
        const istanbul = "Cleanza, dükkânların ürünlerini montajıyla birlikte internetten satabildiği bir pazaryeri. İstanbul'da satıcı ağımızı yeni kuruyoruz.";
        const ankara = "Cleanza, dükkânların ürünlerini montajıyla birlikte internetten satabildiği bir pazaryeri. Ankara'da satıcı ağımızı yeni kuruyoruz.";
        await o.importProspects([row(1, { il: 'İstanbul' }), row(2, { il: 'Ankara' }), row(3)], FRI_10 - DAY);
        enable();
        await runFor(FRI_10, 60);
        strict_1.default.equal(dialed.length, 3);
        for (const [n, said] of [[1, istanbul], [2, ankara], [3, izmir]]) {
            const topic = dialed.find((d) => d.toNumber === phoneOf(n)).topic;
            for (const pitch of [istanbul, ankara, izmir])
                strict_1.default.equal(topic.includes(`"${pitch}"`), pitch === said, `${n} ${pitch}`);
        }
    });
    (0, node_test_1.it)('reads the office line; a switchboard number or an unknown category is refused', () => {
        strict_1.default.equal(o.normalizeProspect(row(1))?.phone, '+905320001001');
        strict_1.default.equal(o.normalizeProspect(row(1, { telefon: '0232 123 45 67' }))?.phone, '+902321234567');
        strict_1.default.equal(o.normalizeProspect(row(1, { telefon: '0850 303 12 35' })), null);
        strict_1.default.equal(o.normalizeProspect(row(1, { kategori: 'oyuncak' })), null);
        strict_1.default.equal(o.normalizeProspect(row(1, { kategori: 'mobilya', ikinciEl: true }))?.usedGoods, true);
        strict_1.default.equal(o.normalizeProspect(row(1, { kategori: 'ev_esyasi' }))?.category, 'ev_esyasi');
        strict_1.default.equal(o.normalizeProspect(row(1, { ad: '' })), null);
        strict_1.default.equal(o.normalizeProspect(row(1, { ad: '***' })), null);
        strict_1.default.equal(o.normalizeProspect(row(1, { eposta: 'yok' }))?.email, '');
    });
    (0, node_test_1.it)('adds a firm once: same number, same shop or someone we already know is skipped', async () => {
        knownAccounts.add(phoneOf(5));
        store.set('provider_quick_leads/l1', { phone: phoneOf(6) });
        store.set('customer_quick_leads/l2', { phone: phoneOf(7) });
        const result = await o.importProspects([
            row(1, { web: 'https://www.firmabir.com.tr/iletisim' }),
            row(1),
            row(2, { ad: 'FİRMA 1', ilce: 'bornova' }),
            row(3, { web: 'firmabir.com.tr' }),
            row(4, { web: 'https://instagram.com/firma4' }),
            row(5),
            row(6),
            row(7),
            row(8, { telefon: '123' }),
            row(9, { web: 'https://instagram.com/firma9' }),
        ], FRI_10);
        strict_1.default.deepEqual(result.rows, [
            'added',
            'duplicate',
            'same_firm',
            'same_firm',
            'added',
            'known',
            'known',
            'known',
            'invalid',
            'added',
        ]);
        strict_1.default.deepEqual([result.received, result.added], [10, 3]);
        strict_1.default.deepEqual(result.skipped, { duplicate: 1, same_firm: 2, known: 3, invalid: 1 });
        strict_1.default.equal(prospect(phoneOf(1)).state, 'new');
    });
    (0, node_test_1.it)('keeps the province: İzmir when the line has none, never a guess for an unknown name', async () => {
        strict_1.default.equal(o.normalizeProspect(row(1))?.province, 'İzmir');
        strict_1.default.equal(o.normalizeProspect(row(1, { il: 'İstanbul' }))?.province, 'İstanbul');
        strict_1.default.equal(o.normalizeProspect(row(1, { il: ' ankara ' }))?.province, 'Ankara');
        strict_1.default.equal(o.normalizeProspect(row(1, { il: 'Marmara' }))?.province, '');
        await o.importProspects([row(1, { il: 'İstanbul', ilce: 'Kadıköy' })], FRI_10 - DAY);
        enable();
        strict_1.default.deepEqual((await o.summarizeProspects(FRI_10)).next, [
            { ad: 'Firma 1', kategori: CATEGORIES[1], il: 'İstanbul', ilce: 'Kadıköy' },
        ]);
        await runFor(FRI_10, 10);
        const opened = store.get(`crm_cases/${prospect(phoneOf(1)).calls[0].caseId}`);
        strict_1.default.match(opened?.subject, /, Kadıköy, İstanbul\)/);
        strict_1.default.match(opened?.description, /İl: İstanbul\nİlçe: Kadıköy/);
    });
    (0, node_test_1.it)('a firm imported before provinces were kept gets its own when the same line comes again', async () => {
        await o.importProspects([row(1)], FRI_10 - DAY);
        const id = `seller_prospects/${require('crypto').createHash('sha256').update(phoneOf(1)).digest('hex')}`;
        const { province: _dropped, ...old } = prospect(phoneOf(1));
        store.set(id, { ...old, state: 'opted_out' });
        // A line without a province says nothing about an old record.
        await o.importProspects([row(1)], FRI_10);
        strict_1.default.equal(prospect(phoneOf(1)).province, undefined);
        const again = await o.importProspects([row(1, { il: 'Ankara' })], FRI_10);
        strict_1.default.deepEqual([again.added, again.rows], [0, ['duplicate']]);
        strict_1.default.deepEqual([prospect(phoneOf(1)).province, prospect(phoneOf(1)).state], ['Ankara', 'opted_out']);
        // Once known it is not rewritten.
        await o.importProspects([row(1, { il: 'İstanbul' })], FRI_10);
        strict_1.default.equal(prospect(phoneOf(1)).province, 'Ankara');
    });
    (0, node_test_1.it)('does nothing until it is switched on', async () => {
        await o.importProspects([row(1)], FRI_10);
        strict_1.default.equal(await o.runSellerProspectOutreach(FRI_10, TEXTS), null);
        strict_1.default.equal(dialed.length, 0);
    });
    (0, node_test_1.it)('calls nobody with a text missing or an SMS too long for one message', async () => {
        await o.importProspects([row(1)], FRI_10);
        enable();
        strict_1.default.equal(o.textsApproved({ ...TEXTS, sms: `${TEXTS.sms} ${'x'.repeat(10)}` }), false);
        const stats = await o.runSellerProspectOutreach(FRI_10, { ...TEXTS, ifNo: '' });
        strict_1.default.deepEqual(stats?.skipped, { script_not_approved: 1 });
        strict_1.default.equal(dialed.length, 0);
    });
    (0, node_test_1.it)('takes the iron door and railing firms the office sends', async () => {
        const result = await o.importProspects([row(1, { kategori: 'demir_dograma' })], FRI_10 - DAY);
        strict_1.default.equal(prospect(phoneOf(1)).category, 'demir_dograma', JSON.stringify(result));
    });
    (0, node_test_1.it)('without a dailyCap setting it still rings ten different firms a day at most', async () => {
        await o.importProspects(Array.from({ length: 16 }, (_, n) => row(n)), FRI_10 - DAY);
        enable();
        await runFor(FRI_10, 8 * 60);
        strict_1.default.equal(dialed.length, 10);
        strict_1.default.equal(new Set(dialed.map((d) => d.toNumber)).size, 10);
        strict_1.default.equal(store.get('seller_prospect_outreach_days/2026-12-11')?.calls, 10);
        // Mixed: the first ten calls are ten different categories.
        strict_1.default.equal(CATEGORIES.length, 11);
        strict_1.default.equal(new Set(dialed.slice(0, 10).map((d) => prospect(d.toNumber).category)).size, 10);
        // The firm's name is said in the opening only, never in the instructions.
        strict_1.default.match(dialed[0].firstMessage, /Firma 0 ile mi görüşüyorum\?/);
        strict_1.default.match(dialed[0].topic, /internetten satabildiği bir pazaryeri/);
        strict_1.default.doesNotMatch(dialed[0].topic, /Firma 0/);
        strict_1.default.equal(dialed[0].targetName, '');
    });
    (0, node_test_1.it)('dailyCap 40 rings forty firms in a day; a bigger setting is held at 40', async () => {
        strict_1.default.equal(o.HARD_DAILY_CAP, 40);
        strict_1.default.equal(o.readSettings({ dailyCap: 40 }).dailyCap, 40);
        strict_1.default.equal(o.readSettings({ dailyCap: 500 }).dailyCap, 40);
        strict_1.default.equal(o.readSettings({ dailyCap: 0 }).dailyCap, 0);
        strict_1.default.equal(o.readSettings({ dailyCap: 'x' }).dailyCap, 10);
        await o.importProspects(Array.from({ length: 50 }, (_, n) => row(n)), FRI_10 - DAY);
        enable({ dailyCap: 500 });
        await runFor(FRI_10, 8 * 60);
        strict_1.default.equal(dialed.length, 40);
        strict_1.default.equal(new Set(dialed.map((d) => d.toNumber)).size, 40);
        strict_1.default.equal(store.get('seller_prospect_outreach_days/2026-12-11')?.calls, 40);
    });
    (0, node_test_1.it)('a yes to "may our colleague call" makes the firm hot: no SMS, no second call, a high-priority case', async () => {
        await o.importProspects([row(1)], FRI_10 - DAY);
        enable({ callbackStaffId: 'ablaStaff01' });
        callResults.set(phoneOf(1), {
            outcome: 'reached',
            userLines: ['olur arasın'],
            answers: { geri_arama_izni: true, yetkili_adi: 'Ahmet <b>Bey</b>', uygun_zaman: 'yarın 14:00' },
        });
        await runFor(FRI_10, 60);
        await runFor(FRI_10 + DAY, 8 * 60);
        const p = prospect(phoneOf(1));
        strict_1.default.equal(p.state, 'callback');
        strict_1.default.equal(p.callback.contactName, 'Ahmet b Bey /b');
        strict_1.default.equal(p.callback.when, 'yarın 14:00');
        strict_1.default.equal(p.callback.conversationId, `conv_${phoneOf(1)}_1`);
        strict_1.default.equal(p.callback.caseId, p.calls[0].caseId);
        strict_1.default.equal(p.callback.at.getTime(), FRI_10);
        strict_1.default.deepEqual([dialed.length, sent.length], [1, 0]);
        const kase = store.get(`crm_cases/${p.calls[0].caseId}`);
        strict_1.default.equal(kase?.priority, 'high');
        strict_1.default.equal(kase?.assignedAgentId, 'ablaStaff01');
        strict_1.default.equal(kase?.sellerProspectOutcome, 'callback');
        strict_1.default.ok(notes.some((n) => n.note === 'Sonuç: SICAK: aranmak istiyor, satış ekibi arayacak'));
    });
    (0, node_test_1.it)('a hot firm without a callbackStaffId keeps the case unassigned; a no to the callback closes the firm', async () => {
        await o.importProspects([row(1), row(2)], FRI_10 - DAY);
        enable({ callbackStaffId: 'bad id!' });
        callResults.set(phoneOf(1), { outcome: 'reached', userLines: ['evet'], answers: { geri_arama_izni: 'evet' } });
        callResults.set(phoneOf(2), { outcome: 'reached', userLines: ['istemiyoruz'], answers: { geri_arama_izni: false } });
        await runFor(FRI_10, 120);
        await runFor(FRI_10 + DAY, 8 * 60);
        const hot = prospect(phoneOf(1));
        strict_1.default.equal(hot.state, 'callback');
        strict_1.default.deepEqual([hot.callback.contactName, hot.callback.when], ['', '']);
        strict_1.default.equal(store.get(`crm_cases/${hot.calls[0].caseId}`)?.assignedAgentId ?? null, null);
        strict_1.default.equal(prospect(phoneOf(2)).state, 'opted_out');
        strict_1.default.equal(prospect(phoneOf(2)).optOut.conversationId, `conv_${phoneOf(2)}_2`);
        strict_1.default.deepEqual([dialed.length, sent.length], [2, 0]);
    });
    (0, node_test_1.it)('two runs at the same moment neither pass the limit nor ring a firm twice', async () => {
        await o.importProspects([row(1), row(2)], FRI_10 - DAY);
        enable({ dailyCap: 1 });
        await Promise.all([o.runSellerProspectOutreach(FRI_10, TEXTS), o.runSellerProspectOutreach(FRI_10, TEXTS)]);
        strict_1.default.equal(dialed.length, 1);
        await runFor(FRI_10 + 10 * MIN, 120);
        strict_1.default.equal(dialed.length, 1);
    });
    (0, node_test_1.it)('calls only 10:00-18:00, Monday to Saturday', async () => {
        await o.importProspects([row(1)], FRI_10 - DAY);
        enable();
        for (const t of [FRI_10 - 30 * MIN, FRI_10 + 8 * 60 * MIN, FRI_10 + 2 * DAY]) {
            await o.runSellerProspectOutreach(t, TEXTS);
        }
        strict_1.default.equal(dialed.length, 0);
        await o.runSellerProspectOutreach(FRI_10 + DAY, TEXTS);
        strict_1.default.equal(dialed.length, 1);
    });
    (0, node_test_1.it)('a call placed with the old script: a clear yes to the SMS still sends one SMS and keeps the consent record', async () => {
        await o.importProspects([row(1)], FRI_10 - DAY);
        enable();
        callResults.set(phoneOf(1), { outcome: 'reached', userLines: ['olur gönderin'], answers: { sms_izni: true } });
        await runFor(FRI_10, 60);
        const p = prospect(phoneOf(1));
        strict_1.default.deepEqual(sent, [{ toPhone: phoneOf(1), message: SMS }]);
        strict_1.default.equal(p.state, 'sms_sent');
        strict_1.default.equal(p.smsConsent.conversationId, `conv_${phoneOf(1)}_1`);
        strict_1.default.equal(p.smsConsent.at.getTime(), FRI_10);
        strict_1.default.equal(dialed.length, 1);
        strict_1.default.ok(notes.some((n) => n.note === 'Sonuç: İlgileniyor, SMS gitti'));
        strict_1.default.match(store.get(`crm_cases/${p.calls[0].caseId}`)?.subject, /Firma 1 \(Beyaz eşya, Bornova, İzmir\): İlgileniyor, SMS gitti/);
    });
    (0, node_test_1.it)('no SMS without a yes in the consent field, whatever was said; a no closes the firm', async () => {
        await o.importProspects([row(1), row(2), row(3)], FRI_10 - DAY);
        enable();
        callResults.set(phoneOf(1), { outcome: 'reached', userLines: ['evet sms gönderin lütfen'] });
        callResults.set(phoneOf(2), { outcome: 'reached', userLines: ['tamam'], answers: { sms_izni: null } });
        callResults.set(phoneOf(3), { outcome: 'reached', userLines: ['hayır'], answers: { sms_izni: false } });
        await runFor(FRI_10, 120);
        strict_1.default.equal(sent.length, 0);
        strict_1.default.deepEqual([1, 2, 3].map((n) => prospect(phoneOf(n)).state), ['reached', 'reached', 'opted_out']);
        strict_1.default.equal(prospect(phoneOf(3)).optOut.conversationId, `conv_${phoneOf(3)}_3`);
        await runFor(FRI_10 + DAY, 8 * 60);
        strict_1.default.equal(dialed.length, 3);
    });
    (0, node_test_1.it)('a refusal before any question, or a promise not to call again, closes the firm', () => {
        const opening = "merhaba, ben cleanza'nın yapay zekâ asistanı elif. firma 1 ile mi görüşüyorum? yarım dakikanızı alabilir miyim?";
        const pitch = "cleanza, izmir'de dükkânların ürünlerini montajıyla birlikte internetten satabil...";
        const question = 'ayrıntıyı yetkili arkadaşımız kısaca anlatsın isteriz; sizi aramasında sakınca var mı?';
        const verdict = (userLines, agentLines, answers = {}) => o.readVerdict({ outcome: 'reached', userLines, agentLines, phone: '' }, { tekrar_arama_istemiyor: false, yanlis_numara: false, ...answers });
        // The three real calls of 11 and 15 December.
        strict_1.default.equal(verdict(['evet.', 'hayır.'], [opening, '[anlayışlı] anlıyorum, o zaman sizi bir daha aramayacağız. iyi...']), 'opted_out');
        strict_1.default.equal(verdict(['hayır, alamazsın.'], [opening]), 'opted_out');
        strict_1.default.equal(verdict(['müsait değilim şu anda.'], [opening, 'sizi bir daha aramayacağız, iyi günler dilerim.']), 'opted_out');
        // Not refusals: these stay in the staff call list.
        for (const said of [['evet.'], ['ne için?'], ['bir dakika.'], ['hayır.', 'evet, dinliyorum'], ['hayır, müsait değilim'], ['hayır, buyurun']]) {
            strict_1.default.equal(verdict(said, [opening, pitch]), 'reached', said.join(' / '));
        }
        // "Sakınca var mı?" - "Hayır" is a yes; without the field nothing is concluded.
        strict_1.default.equal(verdict(['evet.', 'hayır.'], [opening, question]), 'reached');
        strict_1.default.equal(verdict(['evet.', 'hayır, yok.'], [opening, question], { geri_arama_izni: true }), 'callback');
        strict_1.default.equal(verdict(['hayır.'], [opening], { yanlis_numara: true }), 'wrong_number');
        // As ElevenLabs returns it.
        const report = voice.parseUstaCall({
            status: 'done',
            metadata: { phone_call: { call_result: 'answered' } },
            transcript: [
                { role: 'agent', message: 'Yarım dakikanızı alabilir miyim?' },
                { role: 'user', message: 'Müsait değilim şu anda.' },
                { role: 'agent', message: 'Anlıyorum, rahatsız etmek istemem. Sizi bir daha aramayacağız, iyi günler dilerim.\n' },
                { role: 'agent', message: null },
            ],
        });
        strict_1.default.equal(o.readVerdict(report, {}), 'opted_out');
    });
    (0, node_test_1.it)('"do not call" closes the firm for good, even with a yes to the SMS', async () => {
        await o.importProspects([row(1), row(2)], FRI_10 - DAY);
        enable();
        callResults.set(phoneOf(1), { outcome: 'reached', userLines: ['bir daha aramayın'], answers: { sms_izni: true } });
        callResults.set(phoneOf(2), { outcome: 'reached', userLines: ['yok'], answers: { tekrar_arama_istemiyor: true } });
        await runFor(FRI_10, 60);
        await runFor(FRI_10 + DAY, 8 * 60);
        strict_1.default.deepEqual([prospect(phoneOf(1)).state, prospect(phoneOf(2)).state], ['opted_out', 'opted_out']);
        strict_1.default.equal(prospect(phoneOf(1)).optOut.conversationId, `conv_${phoneOf(1)}_1`);
        strict_1.default.equal(sent.length, 0);
        strict_1.default.equal(dialed.length, 2);
        // The office finding the same shop again changes nothing.
        strict_1.default.deepEqual((await o.importProspects([row(1), row(9, { ad: 'Firma 1' })], FRI_10 + DAY)).rows, [
            'duplicate',
            'same_firm',
        ]);
    });
    (0, node_test_1.it)('a wrong number is not rung again', async () => {
        await o.importProspects([row(1)], FRI_10 - DAY);
        enable();
        callResults.set(phoneOf(1), { outcome: 'reached', userLines: ['yanlış numara'], answers: { yanlis_numara: true, sms_izni: true } });
        await runFor(FRI_10, 60);
        await runFor(FRI_10 + DAY, 60);
        strict_1.default.equal(prospect(phoneOf(1)).state, 'wrong_number');
        strict_1.default.deepEqual([dialed.length, sent.length], [1, 0]);
    });
    (0, node_test_1.it)('no answer: once more the next working day, then it stops', async () => {
        await o.importProspects([row(1)], FRI_10 - DAY);
        enable();
        await runFor(FRI_10, 8 * 60);
        strict_1.default.equal(dialed.length, 1);
        strict_1.default.deepEqual([prospect(phoneOf(1)).state, prospect(phoneOf(1)).nextCallDay], ['retry', '2026-12-12']);
        await runFor(FRI_10 + DAY, 8 * 60);
        await runFor(FRI_10 + 3 * DAY, 8 * 60);
        strict_1.default.equal(dialed.length, 2);
        strict_1.default.equal(prospect(phoneOf(1)).state, 'unreachable');
    });
    (0, node_test_1.it)('a call we could not place costs the firm nothing, and never passes the day limit', async () => {
        await o.importProspects([row(1)], FRI_10 - DAY);
        enable();
        placeCalls = false;
        await runFor(FRI_10, 8 * 60);
        strict_1.default.deepEqual([prospect(phoneOf(1)).state, prospect(phoneOf(1)).calls], ['new', []]);
        strict_1.default.equal(store.get('seller_prospect_outreach_days/2026-12-11')?.calls, 10);
        placeCalls = true;
        await runFor(FRI_10 + DAY, 8 * 60);
        await runFor(FRI_10 + 3 * DAY, 8 * 60);
        strict_1.default.equal(dialed.length, 2);
        strict_1.default.equal(prospect(phoneOf(1)).state, 'unreachable');
    });
    (0, node_test_1.it)('results we cannot read stop there: no second call, no SMS', async () => {
        await o.importProspects([row(1)], FRI_10 - DAY);
        enable();
        callResults.set(phoneOf(1), 'unreadable');
        await runFor(FRI_10, 8 * 60);
        await runFor(FRI_10 + DAY, 8 * 60);
        strict_1.default.equal(prospect(phoneOf(1)).state, 'calling');
        strict_1.default.deepEqual([dialed.length, sent.length], [1, 0]);
    });
    (0, node_test_1.it)('a landline that says yes gets no SMS; staff are told to call', async () => {
        await o.importProspects([row(1, { telefon: '0232 123 45 67' })], FRI_10 - DAY);
        enable();
        callResults.set('+902321234567', { outcome: 'reached', userLines: ['olur'], answers: { sms_izni: 'evet' } });
        await runFor(FRI_10, 60);
        strict_1.default.equal(prospect('+902321234567').state, 'consent_no_mobile');
        strict_1.default.equal(sent.length, 0);
    });
    (0, node_test_1.it)('never rings test data, or a firm that applied in the meantime', async () => {
        await o.importProspects([row(1, { isTestData: true }), row(2)], FRI_10 - DAY);
        store.set('provider_quick_leads/l1', { phone: phoneOf(2) });
        enable();
        await runFor(FRI_10, 60);
        strict_1.default.equal(dialed.length, 0);
        strict_1.default.deepEqual([prospect(phoneOf(1)).state, prospect(phoneOf(2)).state], ['new', 'known']);
    });
    (0, node_test_1.it)('a failed SMS is not sent again', async () => {
        await o.importProspects([row(1)], FRI_10 - DAY);
        enable();
        smsStatus = 'failed';
        callResults.set(phoneOf(1), { outcome: 'reached', userLines: ['olur'], answers: { sms_izni: true } });
        await runFor(FRI_10, 60);
        smsStatus = 'sent';
        await runFor(FRI_10 + 60 * MIN, 60);
        strict_1.default.equal(prospect(phoneOf(1)).state, 'sms_failed');
        strict_1.default.equal(sent.length, 0);
    });
    (0, node_test_1.it)('tells the office where things stand', async () => {
        await o.importProspects([row(1), row(2)], FRI_10 - DAY);
        enable();
        await o.runSellerProspectOutreach(FRI_10, TEXTS);
        const summary = await o.summarizeProspects(FRI_10);
        strict_1.default.deepEqual([summary.enabled, summary.scriptApproved, summary.callsToday], [true, true, 1]);
        strict_1.default.deepEqual(summary.states, { calling: 1, new: 1 });
        strict_1.default.deepEqual(summary.next, [{ ad: 'Firma 2', kategori: 'klima', il: 'İzmir', ilce: 'Bornova' }]);
    });
});
