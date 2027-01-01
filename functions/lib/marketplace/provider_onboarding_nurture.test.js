"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const voice_outbound_satisfaction_call_1 = require("../support/voice_outbound_satisfaction_call");
const provider_onboarding_nurture_1 = require("./provider_onboarding_nurture");
const root = (0, node_path_1.join)(__dirname, '..', '..');
const nurtureSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'provider_onboarding_nurture.ts'), 'utf8');
const voiceSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'support', 'voice_outbound_satisfaction_call.ts'), 'utf8');
const HOUR = 3600000;
/** Istanbul wall-clock time (UTC+3 all year). */
const at = (stamp) => Date.parse(`${stamp}+03:00`);
(0, node_test_1.describe)('usta onboarding: written reminders', () => {
    const signedUp = at('2026-12-10T11:00:00');
    const pick = (hours, sent = [], lastSentMs) => (0, provider_onboarding_nurture_1.pickNextTier)({ createdAtMs: signedUp, nowMs: signedUp + hours * HOUR, sentTiers: new Set(sent), lastSentMs })?.key ??
        null;
    (0, node_test_1.it)('day 1, 3 and 7, each once, at least 20 hours apart', () => {
        strict_1.default.equal(pick(1), null);
        strict_1.default.equal(pick(24), 'd1');
        strict_1.default.equal(pick(72, ['d1']), 'd3Call');
        strict_1.default.equal(pick(168, ['d1', 'd3Call']), 'd7Call');
        strict_1.default.equal(pick(169, ['d1', 'd3Call', 'd7Call']), null);
        strict_1.default.equal(pick(72, ['d1'], signedUp + 60 * HOUR), null);
    });
    (0, node_test_1.it)('day 3 and 7 wait for business hours', () => {
        const night = at('2026-12-13T23:00:00');
        strict_1.default.equal((0, provider_onboarding_nurture_1.pickNextTier)({ createdAtMs: night - 73 * HOUR, nowMs: night, sentTiers: new Set(['d1']) }), null);
    });
    (0, node_test_1.it)('reminders no longer promise a phone call', () => {
        strict_1.default.doesNotMatch(nurtureSrc, /sizi arıyoruz|Sizi tekrar arıyoruz|sizi arayıp/i);
    });
    (0, node_test_1.it)('every 5 minutes; calls only new sign-ups and only through the calling rules', () => {
        strict_1.default.match(nurtureSrc, /schedule: 'every 5 minutes'/);
        strict_1.default.match(nurtureSrc, /createdAtMs >= instantCallFromMs && isWithinOutreachWindow\(now\)/);
        strict_1.default.match(nurtureSrc, /await requestProviderCall\(/);
        strict_1.default.doesNotMatch(nurtureSrc, /triggerProviderOnboardingCall|triggerProviderApplicationFollowUpCall/);
    });
    (0, node_test_1.it)('leaves an usta alone who asked us to stop, and never suspends one whose document was turned down', () => {
        strict_1.default.match(nurtureSrc, /if \(user\.outreachOptOut === true\) continue;/);
        strict_1.default.match(nurtureSrc, /const noResponse = needsInterview \|\| !hasRejectedDoc\(user\);\s+if \(noResponse && /);
    });
});
(0, node_test_1.describe)('usta application call: approved script', () => {
    const all = ['identity_document', 'residence_address_document', 'criminal_record_document'];
    (0, node_test_1.it)('with all three documents missing the text is the owner-approved one, word for word', () => {
        strict_1.default.equal((0, voice_outbound_satisfaction_call_1.providerApplicationFollowUpInstructions)({ needsInterview: false, missingDocumentIds: all }), "Usta başvurusu takip araması. Ustaya Cleanza'ya başvurduğu için teşekkür et. Başvurusunun onaylanması için uygulamaya girince ana ekrandaki 'Belgelerimi Yükle' butonundan üç belge yüklemesi gerektiğini söyle: kimlik kartının fotoğrafı, ikamet belgesi ve adli sicil kaydı. Hesap menüsündeki 'Sözleşmelerim ve Belgelerim' bölümü değil. Belge güvenliğini şu cümleyle aynen anlat: \"Belgeleriniz sadece kimlik ve güvenlik doğrulaması için kullanılır. İsterseniz önce uygulamada bölgenizdeki işlere bakın, teklif vermek istediğinizde belgelerinizi yükleyin.\" İkamet ve adli sicil e-Devlet'ten ücretsiz alınır. Belgeler yüklenince inceliyoruz; onaylanınca bölgesindeki işleri görüp teklif verebilir. Ayrıca montajını yapabileceği ürünler satıyorsa (avize, TV askı, korniş, klima, kombi, su arıtma, batarya gibi) onaydan sonra sağ üstteki hesap menüsündeki 'Ürünlerim (Montaj Dahil Satış)' bölümünden fiyatı ve montaj ücretiyle ekleyebileceğini söyle. Ustadan üyelik ya da başvuru ücreti alınmadığını söyleyebilirsin. Belge yüklemede zorlanırsa yardım isteyip istemediğini sor ve not al. Kişi yetkiliyle ya da gerçek bir insanla görüşmekte ısrar ederse veya sorununu çözemediğini görürsen şu cümleyi aynen söyle: \"Yetkilimiz sizi arayacak.\" Gün ve saat sözü verme; bu cümleyi başka durumda söyleme. Kısa ve kibar ol, baskı yapma.");
    });
    (0, node_test_1.it)('only the document list follows what is still missing', () => {
        const one = (0, voice_outbound_satisfaction_call_1.providerApplicationFollowUpInstructions)({ needsInterview: false, missingDocumentIds: ['identity_document'] });
        strict_1.default.match(one, /bir belge yüklemesi gerektiğini söyle: kimlik kartının fotoğrafı\./);
        strict_1.default.doesNotMatch(one, /e-Devlet/);
        const two = (0, voice_outbound_satisfaction_call_1.providerApplicationFollowUpInstructions)({ needsInterview: false, missingDocumentIds: all.slice(1) });
        strict_1.default.match(two, /iki belge yüklemesi gerektiğini söyle: ikamet belgesi ve adli sicil kaydı\./);
        strict_1.default.match(two, /e-Devlet'ten ücretsiz/);
    });
    (0, node_test_1.it)('with no document missing, nothing is said about document privacy', () => {
        const none = (0, voice_outbound_satisfaction_call_1.providerApplicationFollowUpInstructions)({ needsInterview: true, missingDocumentIds: [] });
        strict_1.default.doesNotMatch(none, /Belge güvenliğini|güvenlik doğrulaması/);
    });
    (0, node_test_1.it)('does not promise who can see the documents until that is true', () => {
        const text = (0, voice_outbound_satisfaction_call_1.providerApplicationFollowUpInstructions)({ needsInterview: false, missingDocumentIds: all });
        strict_1.default.doesNotMatch(text, /doğrulama ekibince|gösterilmez/);
    });
    (0, node_test_1.it)('an usta without category/city hears that first', () => {
        const text = (0, voice_outbound_satisfaction_call_1.providerApplicationFollowUpInstructions)({ needsInterview: true, missingDocumentIds: all });
        strict_1.default.ok(text.startsWith('Önce uygulamayı açıp hizmet kategorisini ve şehrini seçmesi gerektiğini'));
        strict_1.default.ok(text.length <= 2000);
    });
    (0, node_test_1.it)('uses the custom path with a short spoken topic and the same CRM case', () => {
        const fn = voiceSrc.slice(voiceSrc.indexOf('export async function triggerProviderApplicationFollowUpCall'), voiceSrc.indexOf('const SPOKEN_DOCUMENT_NAMES'));
        strict_1.default.match(fn, /call_purpose: 'custom'/);
        strict_1.default.match(fn, /call_topic: spokenTopic/);
        strict_1.default.match(fn, /custom_instructions: instructions/);
        strict_1.default.match(fn, /case_id: providerOnboardingCallCaseId\(providerId\)/);
        strict_1.default.match(fn, /recordProviderOnboardingCall\(/);
        strict_1.default.match(voiceSrc, /caseType: 'provider_onboarding_call'/);
        strict_1.default.match(voiceSrc, /outboundCallConversationId: conversationId \|\| null/);
    });
});
(0, node_test_1.describe)('staff custom AI call: the instructions are never read aloud', () => {
    const instructions = (0, voice_outbound_satisfaction_call_1.providerApplicationFollowUpInstructions)({
        needsInterview: false,
        missingDocumentIds: ['identity_document', 'residence_address_document', 'criminal_record_document'],
    });
    const base = { caseId: 'c1', targetName: 'Ali', topic: instructions };
    (0, node_test_1.it)('with no short topic, a neutral default is spoken and no part of the instructions', () => {
        const v = (0, voice_outbound_satisfaction_call_1.customCallVariables)(base);
        strict_1.default.equal(v.call_topic, voice_outbound_satisfaction_call_1.DEFAULT_CUSTOM_CALL_TOPIC);
        strict_1.default.equal(v.custom_instructions, instructions);
        for (const sentence of instructions.split(/[.:;]/).map((s) => s.trim()).filter((s) => s.length > 5)) {
            strict_1.default.ok(!v.call_topic.includes(sentence), sentence);
        }
        // Instructions that open with other words give the same spoken topic.
        strict_1.default.equal((0, voice_outbound_satisfaction_call_1.customCallVariables)({ ...base, topic: 'Gizli talimat' }).call_topic, voice_outbound_satisfaction_call_1.DEFAULT_CUSTOM_CALL_TOPIC);
    });
    (0, node_test_1.it)('a short topic given by staff is spoken, cut at 60 characters', () => {
        strict_1.default.equal((0, voice_outbound_satisfaction_call_1.customCallVariables)({ ...base, callTopic: 'usta başvurunuz' }).call_topic, 'usta başvurunuz');
        strict_1.default.equal((0, voice_outbound_satisfaction_call_1.customCallVariables)({ ...base, callTopic: 'a'.repeat(90) }).call_topic.length, 60);
        strict_1.default.equal((0, voice_outbound_satisfaction_call_1.customCallVariables)({ ...base, callTopic: '   ' }).call_topic, voice_outbound_satisfaction_call_1.DEFAULT_CUSTOM_CALL_TOPIC);
    });
});
