"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.elevenLabsSynthesizeNarration = exports.elevenLabsListVoices = void 0;
const https_1 = require("firebase-functions/v2/https");
const voice_outbound_satisfaction_call_1 = require("./voice_outbound_satisfaction_call");
const staff_permissions_1 = require("../admin/staff_permissions");
/**
 * One-off staff tool for generating marketing narration audio (promo
 * videos, etc.) with the same ElevenLabs account already used for the
 * outbound satisfaction/onboarding calls. Kept separate from the call
 * flow — this is plain Text-to-Speech, not Conversational AI — but reuses
 * ELEVENLABS_API_KEY so the key only ever lives server-side.
 */
function text(value) {
    return String(value ?? '').trim();
}
exports.elevenLabsListVoices = (0, https_1.onCall)({ secrets: [voice_outbound_satisfaction_call_1.ELEVENLABS_API_KEY] }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'jobs.force_closure');
    const resp = await fetch('https://api.elevenlabs.io/v1/voices', {
        headers: { 'xi-api-key': voice_outbound_satisfaction_call_1.ELEVENLABS_API_KEY.value() },
    });
    if (!resp.ok) {
        const body = await resp.text();
        throw new https_1.HttpsError('internal', `ElevenLabs voices list failed: ${resp.status} ${body}`);
    }
    const data = (await resp.json());
    const voices = (data.voices ?? []).map((v) => ({
        voiceId: v.voice_id,
        name: v.name,
        labels: v.labels,
    }));
    return { ok: true, voices };
});
exports.elevenLabsSynthesizeNarration = (0, https_1.onCall)({ secrets: [voice_outbound_satisfaction_call_1.ELEVENLABS_API_KEY], timeoutSeconds: 120 }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'jobs.force_closure');
    const scriptText = text(request.data?.text);
    const voiceId = text(request.data?.voiceId);
    const modelId = text(request.data?.modelId) || 'eleven_multilingual_v2';
    if (!scriptText)
        throw new https_1.HttpsError('invalid-argument', 'text gerekli.');
    if (!voiceId)
        throw new https_1.HttpsError('invalid-argument', 'voiceId gerekli.');
    const resp = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
        method: 'POST',
        headers: {
            'xi-api-key': voice_outbound_satisfaction_call_1.ELEVENLABS_API_KEY.value(),
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            text: scriptText,
            model_id: modelId,
            // 0.32/0.75 (tried first) sits in ElevenLabs' documented
            // "unstable" zone — low stability + high style is their own
            // recipe for random vocalizations / artifacts. This is the
            // moderate zone: still warmer than the flat 0.5 default, without
            // the instability risk.
            voice_settings: {
                stability: 0.45,
                similarity_boost: 0.78,
                style: 0.35,
                use_speaker_boost: true,
            },
        }),
    });
    if (!resp.ok) {
        const body = await resp.text();
        throw new https_1.HttpsError('internal', `ElevenLabs TTS failed: ${resp.status} ${body}`);
    }
    const arrayBuffer = await resp.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString('base64');
    return { ok: true, audioBase64: base64, mimeType: 'audio/mpeg' };
});
