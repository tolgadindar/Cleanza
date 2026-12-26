"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_crypto_1 = require("node:crypto");
const node_test_1 = __importDefault(require("node:test"));
const staff_permissions_1 = require("../admin/staff_permissions");
const adminSdk = __importStar(require("../test_accounts/admin_sdk"));
const voice_call_webhook_1 = require("./voice_call_webhook");
const voice_outbound_satisfaction_call_1 = require("./voice_outbound_satisfaction_call");
function sign(body, secret, t) {
    const v0 = (0, node_crypto_1.createHmac)('sha256', secret).update(`${t}.${body}`).digest('hex');
    return `t=${t},v0=${v0}`;
}
(0, node_test_1.default)('imza doğrulama: doğru imza kabul, yanlış imza ve eski zaman reddedilir', () => {
    const now = 1800000000;
    const body = '{"type":"post_call_transcription"}';
    strict_1.default.equal((0, voice_call_webhook_1.verifyElevenLabsSignature)(sign(body, 's3cret', now), body, 's3cret', now), true);
    strict_1.default.equal((0, voice_call_webhook_1.verifyElevenLabsSignature)(sign(body, 'yanlis', now), body, 's3cret', now), false);
    strict_1.default.equal((0, voice_call_webhook_1.verifyElevenLabsSignature)(sign(body + 'x', 's3cret', now), body, 's3cret', now), false);
    strict_1.default.equal((0, voice_call_webhook_1.verifyElevenLabsSignature)(sign(body, 's3cret', now - 7200), body, 's3cret', now), false);
    strict_1.default.equal((0, voice_call_webhook_1.verifyElevenLabsSignature)('', body, 's3cret', now), false);
    strict_1.default.equal((0, voice_call_webhook_1.verifyElevenLabsSignature)('saçma', body, 's3cret', now), false);
});
(0, node_test_1.default)('sınıflandırma: acil, usta, kurumsal, şikâyet, müşteri', () => {
    strict_1.default.equal((0, voice_call_webhook_1.classifyVoiceCall)('evde gaz kokusu var', ''), 'emergency');
    strict_1.default.equal((0, voice_call_webhook_1.classifyVoiceCall)('su baskını oldu', ''), 'emergency');
    strict_1.default.equal((0, voice_call_webhook_1.classifyVoiceCall)('usta olarak çalışmak istiyorum', ''), 'provider_request');
    strict_1.default.equal((0, voice_call_webhook_1.classifyVoiceCall)('apartman yöneticisiyim arıza listemiz var', ''), 'corporate_onboarding');
    strict_1.default.equal((0, voice_call_webhook_1.classifyVoiceCall)('çok memnun değilim şikayet etmek istiyorum', ''), 'complaint');
    strict_1.default.equal((0, voice_call_webhook_1.classifyVoiceCall)('elektrik gitti sigorta atıyor', ''), 'customer_request');
});
(0, node_test_1.default)('vaka kurulumu: acil kritik öncelik, sessiz çağrı atlanır, açıklama özet ve kayıt bağlantısı içerir', () => {
    const emergency = (0, voice_call_webhook_1.buildVoiceCase)({
        conversation_id: 'conv_1',
        transcript: [
            { role: 'agent', message: 'Merhaba' },
            { role: 'user', message: 'Gaz kokusu var' },
        ],
        analysis: { transcript_summary: 'Arayan gaz kokusu bildirdi.', call_summary_title: 'Gaz kokusu' },
        metadata: { call_duration_secs: 42, phone_call: { external_number: '+905551112233' } },
    });
    strict_1.default.equal(emergency.skip, false);
    strict_1.default.equal(emergency.kind, 'emergency');
    strict_1.default.equal(emergency.priority, 'critical');
    strict_1.default.match(emergency.description, /conv_1/);
    strict_1.default.match(emergency.description, /gaz kokusu/i);
    strict_1.default.match(emergency.subject, /Gaz kokusu/);
    const silent = (0, voice_call_webhook_1.buildVoiceCase)({
        conversation_id: 'conv_2',
        transcript: [{ role: 'agent', message: 'Merhaba' }],
    });
    strict_1.default.equal(silent.skip, true);
});
const turns = (...lines) => lines.map(([role, message]) => ({ role, message }));
(0, node_test_1.default)('yetkiliye devir: Elif cümleyi söylediyse ya da kişi iki kez insan istediyse', () => {
    strict_1.default.equal((0, voice_call_webhook_1.wantsOwner)(turns(['agent', `Anlıyorum. ${voice_outbound_satisfaction_call_1.HANDOFF_SENTENCE}`])), true);
    strict_1.default.equal((0, voice_call_webhook_1.wantsOwner)(turns(['user', 'Bir insanla görüşmek istiyorum'], ['agent', 'Yardımcı olayım'], ['user', 'Yetkiliniz beni arasın'])), true);
    strict_1.default.equal((0, voice_call_webhook_1.wantsOwner)(turns(['user', 'Yapay zekayla konuşmak istemiyorum'], ['user', 'Müşteri temsilcisine bağlayın'])), true);
    // Tek istek Elif'te kalır.
    strict_1.default.equal((0, voice_call_webhook_1.wantsOwner)(turns(['user', 'Yetkili biriyle görüşebilir miyim?'])), false);
    // Alakasız "yetkili" ve "insan" kullanımları.
    strict_1.default.equal((0, voice_call_webhook_1.wantsOwner)(turns(['user', 'Yetkili servis misiniz, arasınlar'], ['user', 'İnsanlar memnun mu?'], ['user', 'Ben yetkiliyim'])), false);
    strict_1.default.equal((0, voice_call_webhook_1.wantsOwner)(turns(['agent', 'Ekibimize ileteceğim.'], ['user', 'Tamam'])), false);
    strict_1.default.equal((0, voice_call_webhook_1.wantsOwner)(turns(['agent', 'Yetkililerimiz sizi arayacaktır.'])), true);
    strict_1.default.equal((0, voice_call_webhook_1.wantsOwner)(undefined), false);
});
(0, node_test_1.default)('reklamdan gelen her arama talimatında devir cümlesi var', () => {
    for (const instructions of [
        (0, voice_outbound_satisfaction_call_1.customerLeadFollowUpInstructions)('Tadilat'),
        (0, voice_outbound_satisfaction_call_1.providerLeadFollowUpInstructions)(true),
        (0, voice_outbound_satisfaction_call_1.providerLeadFollowUpInstructions)(false),
        (0, voice_outbound_satisfaction_call_1.providerApplicationFollowUpInstructions)({ needsInterview: false, missingDocumentIds: ['identity_document'] }),
    ]) {
        strict_1.default.ok(instructions.includes(voice_outbound_satisfaction_call_1.HANDOFF_INSTRUCTION));
    }
});
// ------------------------------------------ uç, sahte veritabanında
const store = new Map();
let autoId = 0;
const docRef = (path) => ({
    id: path.split('/')[1],
    get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
    set: async (data, options) => {
        store.set(path, { ...(options?.merge ? store.get(path) : {}), ...data });
    },
    create: async (data) => {
        if (store.has(path))
            throw Object.assign(new Error('exists'), { code: 6 });
        store.set(path, data);
    },
});
Object.assign(adminSdk, {
    adminFirestore: () => ({
        collection: (name) => ({ doc: (id) => docRef(`${name}/${id ?? `auto${(autoId += 1)}`}`) }),
        runTransaction: async (fn) => fn({
            get: (ref) => ref.get(),
            set: (ref, data, options) => void ref.set(data, options),
        }),
    }),
});
async function post(data) {
    process.env.ELEVENLABS_WEBHOOK_SECRET = 's3cret';
    const body = { type: 'post_call_transcription', data };
    const raw = JSON.stringify(body);
    const header = sign(raw, 's3cret', Math.floor(Date.now() / 1000));
    let sent = '';
    const res = {
        status() { return res; },
        send(value) { sent = value; return res; },
        on() { return res; },
        setHeader() { return res; },
        getHeader() { return undefined; },
    };
    const req = { method: 'POST', rawBody: Buffer.from(raw), body, headers: {}, header: () => header };
    await (0, voice_call_webhook_1.elevenlabsPostCallWebhook)(req, res);
    return sent;
}
const leadCall = (conversationId, ...lines) => ({
    conversation_id: conversationId,
    conversation_initiation_client_data: { dynamic_variables: { case_id: 'lead_abc' } },
    transcript: turns(...lines),
});
(0, node_test_1.default)('devredilen arama sahibe atanmış yüksek öncelikli vaka açar', async () => {
    const { log, error } = console;
    console.log = console.error = () => { };
    try {
        strict_1.default.equal(await post(leadCall('c1', ['user', 'Fiyat ne kadar'], ['agent', voice_outbound_satisfaction_call_1.HANDOFF_SENTENCE])), 'ok');
        const owned = store.get('crm_cases/voice_c1');
        strict_1.default.equal(owned.assignedAgentId, staff_permissions_1.PROTECTED_SUPER_ADMIN_UID);
        strict_1.default.equal(owned.status, 'assigned');
        strict_1.default.equal(owned.priority, 'high');
        strict_1.default.ok(owned.tags.includes('owner_callback'));
        strict_1.default.match(String(owned.description), /İlgili kayıt: lead_abc/);
        strict_1.default.equal(await post(leadCall('c1', ['user', 'Fiyat ne kadar'], ['agent', voice_outbound_satisfaction_call_1.HANDOFF_SENTENCE])), 'duplicate');
        await post(leadCall('c2', ['user', 'Tamam, yarın uygun'], ['agent', 'Ekibimize ileteceğim.']));
        const plain = store.get('crm_cases/voice_c2');
        strict_1.default.equal(plain.assignedAgentId, null);
        strict_1.default.equal(plain.status, 'new');
        strict_1.default.equal(plain.priority, 'normal');
        // Satıcı firma araması: "yetkili" dükkânın kendi yetkilisi, sahibe vaka açılmaz.
        const shop = { ...leadCall('c3', ['user', 'Yetkiliyle görüşün'], ['user', 'Yetkiliyi arayın']) };
        shop.conversation_initiation_client_data = { dynamic_variables: { case_id: 'shop1' } };
        store.set('crm_cases/shop1', { tags: ['voice_ai', 'custom_call', 'seller_prospect'], status: 'waiting_for_internal_team' });
        strict_1.default.equal(await post(shop), 'outbound_call_recorded_and_resolved');
        strict_1.default.equal(store.has('crm_cases/voice_c3'), false);
    }
    finally {
        console.log = log;
        console.error = error;
    }
});
