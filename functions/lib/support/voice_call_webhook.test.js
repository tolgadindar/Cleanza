"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_crypto_1 = require("node:crypto");
const node_test_1 = __importDefault(require("node:test"));
const voice_call_webhook_1 = require("./voice_call_webhook");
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
