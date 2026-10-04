"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.elevenlabsPostCallWebhook = exports.ELEVENLABS_WEBHOOK_SECRET = void 0;
exports.verifyElevenLabsSignature = verifyElevenLabsSignature;
exports.classifyVoiceCall = classifyVoiceCall;
exports.buildVoiceCase = buildVoiceCase;
const crypto_1 = require("crypto");
const firestore_1 = require("firebase-admin/firestore");
const params_1 = require("firebase-functions/params");
const https_1 = require("firebase-functions/v2/https");
const crm_workspace_1 = require("../admin/crm_workspace");
const notification_secrets_1 = require("../notifications/notification_secrets");
const notification_triggers_helpers_1 = require("../notifications/notification_triggers_helpers");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
/**
 * ElevenLabs sesli yapay zeka ajanı (0850 hattı) görüşme bitince "post_call_transcription"
 * webhook'u gönderir. Burada imza doğrulanır, görüşme CRM'e `crm_cases` kaydı olarak
 * (kaynak: voice_ai) yazılır; acil durumda personele ayrıca bildirim gider.
 * Vaka kimliği görüşme kimliğinden türetilir, tekrar gelen webhook çift kayıt oluşturmaz.
 */
exports.ELEVENLABS_WEBHOOK_SECRET = (0, params_1.defineSecret)('ELEVENLABS_WEBHOOK_SECRET');
const SIGNATURE_TOLERANCE_SECONDS = 30 * 60;
const EMERGENCY_PATTERN = /gaz kokus|gaz kaçağ|yangın|kıvılcım|elektrik çarp|çarpıl|su baskın|su bas(tı|ıyor)|yaralan|duman|patlama|acil/i;
const PROVIDER_PATTERN = /usta olarak|çalışmak istiyorum|başvuru|iş arıyorum/i;
const CORPORATE_PATTERN = /site yönet|apartman yönet|yönetici|işletme|şirket|emlak|kurumsal|arıza listesi/i;
const COMPLAINT_PATTERN = /şikayet|şikâyet|memnun değil|rezalet|berbat|dolandır/i;
function text(value) {
    return String(value ?? '').trim();
}
function verifyElevenLabsSignature(header, rawBody, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
    if (!header || !secret)
        return false;
    const parts = Object.fromEntries(header.split(',').map((part) => {
        const idx = part.indexOf('=');
        return [part.slice(0, idx).trim(), part.slice(idx + 1).trim()];
    }));
    const timestamp = Number(parts.t);
    const provided = parts.v0;
    if (!Number.isFinite(timestamp) || !provided)
        return false;
    if (Math.abs(nowSeconds - timestamp) > SIGNATURE_TOLERANCE_SECONDS)
        return false;
    const expected = (0, crypto_1.createHmac)('sha256', secret).update(`${parts.t}.${rawBody}`).digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(provided, 'utf8');
    return a.length === b.length && (0, crypto_1.timingSafeEqual)(a, b);
}
function classifyVoiceCall(userText, summary) {
    const all = `${userText} ${summary}`;
    if (EMERGENCY_PATTERN.test(userText) || /ACİL/.test(summary))
        return 'emergency';
    if (COMPLAINT_PATTERN.test(all))
        return 'complaint';
    if (CORPORATE_PATTERN.test(userText))
        return 'corporate_onboarding';
    if (PROVIDER_PATTERN.test(userText))
        return 'provider_request';
    return 'customer_request';
}
const KIND_LABEL = {
    emergency: 'ACİL',
    provider_request: 'Usta başvurusu',
    corporate_onboarding: 'Kurumsal',
    complaint: 'Şikâyet',
    customer_request: 'Müşteri talebi',
};
function buildVoiceCase(payloadData) {
    const conversationId = text(payloadData.conversation_id);
    const transcript = (Array.isArray(payloadData.transcript) ? payloadData.transcript : []);
    const userText = transcript
        .filter((turn) => text(turn.role) === 'user')
        .map((turn) => text(turn.message))
        .filter(Boolean)
        .join(' ');
    const analysis = (payloadData.analysis ?? {});
    const metadata = (payloadData.metadata ?? {});
    const phoneCall = (metadata.phone_call ?? {});
    const summary = text(analysis.transcript_summary);
    const title = text(analysis.call_summary_title);
    const caller = text(phoneCall.external_number);
    const durationSecs = Number(metadata.call_duration_secs ?? 0);
    const kind = classifyVoiceCall(userText, summary);
    const skip = !conversationId || userText.length < 2;
    const lines = [
        `Kaynak: 0850 sesli yapay zeka (Baran)`,
        `Arayan: ${caller || 'bilinmiyor'}`,
        `Süre: ${Number.isFinite(durationSecs) ? Math.round(durationSecs) : 0} sn`,
        `Tür: ${KIND_LABEL[kind]}`,
        '',
        `Özet: ${summary || 'Özet üretilemedi.'}`,
        '',
        'Arayan sözleri:',
        userText.slice(0, 1500),
        '',
        `Kayıt: https://elevenlabs.io/app/agents/history/${conversationId}`,
    ];
    return {
        skip,
        conversationId,
        kind,
        subject: `Telefon (YZ): ${title || KIND_LABEL[kind]}`.slice(0, 140),
        description: lines.join('\n'),
        priority: kind === 'emergency' ? 'critical' : kind === 'complaint' ? 'high' : 'normal',
    };
}
exports.elevenlabsPostCallWebhook = (0, https_1.onRequest)({ cors: false, invoker: 'public', secrets: [exports.ELEVENLABS_WEBHOOK_SECRET, ...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, async (req, res) => {
    if (req.method !== 'POST') {
        res.status(405).send('method_not_allowed');
        return;
    }
    const rawBody = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(req.body ?? {});
    const signature = text(req.header('elevenlabs-signature'));
    if (!verifyElevenLabsSignature(signature, rawBody, exports.ELEVENLABS_WEBHOOK_SECRET.value())) {
        res.status(401).send('invalid_signature');
        return;
    }
    const body = (req.body ?? {});
    if (text(body.type) !== 'post_call_transcription') {
        res.status(200).send('ignored_type');
        return;
    }
    const built = buildVoiceCase((body.data ?? {}));
    if (built.skip) {
        res.status(200).send('ignored_empty_call');
        return;
    }
    const db = (0, admin_sdk_1.adminFirestore)();
    const ref = db.collection('crm_cases').doc(`voice_${built.conversationId}`);
    const queue = (0, crm_workspace_1.routeCaseQueue)(built.kind, built.priority);
    try {
        await ref.create({
            caseId: ref.id,
            caseNumber: await (0, crm_workspace_1.nextCaseNumber)(),
            caseType: built.kind,
            priority: built.priority,
            status: 'new',
            customerId: null,
            providerId: null,
            jobId: null,
            assignedAgentId: null,
            assignedTeam: queue,
            queue,
            subject: built.subject,
            description: built.description,
            tags: ['voice_ai', 'phone', ...(built.kind === 'emergency' ? ['emergency'] : [])],
            source: 'voice_ai',
            voiceConversationId: built.conversationId,
            environment: 'live',
            isTestData: false,
            testRunId: null,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
            resolvedAt: null,
            resolutionCode: null,
            isLocked: false,
        });
        await db.collection('crm_case_activities').doc().set({
            caseId: ref.id,
            action: 'case_created',
            actorStaffId: 'system',
            actorRole: 'system',
            metadata: { source: 'voice_ai' },
            environment: 'live',
            isTestData: false,
            testRunId: null,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
        });
    }
    catch (error) {
        const code = error.code;
        if (code === 6 || code === 'already-exists') {
            res.status(200).send('duplicate');
            return;
        }
        console.error('VOICE_CALL_CASE_FAILED', error instanceof Error ? error.message : String(error));
        res.status(500).send('case_failed');
        return;
    }
    if (built.kind === 'emergency') {
        await (0, notification_triggers_helpers_1.notifyStaffAlert)({
            dedupeKey: `voice_emergency_${built.conversationId}`,
            title: 'ACİL: Telefon araması',
            body: 'Sesli yapay zeka hattına acil durum içeren bir arama geldi. Detay ve arayan numara CRM vakasında.',
        }).catch((error) => console.error('VOICE_EMERGENCY_ALERT_FAILED', error instanceof Error ? error.message : String(error)));
    }
    res.status(200).send('ok');
});
