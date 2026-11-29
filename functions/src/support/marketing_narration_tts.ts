import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { ELEVENLABS_API_KEY } from './voice_outbound_satisfaction_call';
import { assertStaffPermission, loadStaffContext } from '../admin/staff_permissions';

/**
 * One-off staff tool for generating marketing narration audio (promo
 * videos, etc.) with the same ElevenLabs account already used for the
 * outbound satisfaction/onboarding calls. Kept separate from the call
 * flow — this is plain Text-to-Speech, not Conversational AI — but reuses
 * ELEVENLABS_API_KEY so the key only ever lives server-side.
 */

function text(value: unknown): string {
  return String(value ?? '').trim();
}

export const elevenLabsListVoices = onCall(
  { secrets: [ELEVENLABS_API_KEY] },
  async (request: CallableRequest<unknown>) => {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'jobs.force_closure');

    const resp = await fetch('https://api.elevenlabs.io/v1/voices', {
      headers: { 'xi-api-key': ELEVENLABS_API_KEY.value() },
    });
    if (!resp.ok) {
      const body = await resp.text();
      throw new HttpsError('internal', `ElevenLabs voices list failed: ${resp.status} ${body}`);
    }
    const data = (await resp.json()) as { voices?: Array<Record<string, unknown>> };
    const voices = (data.voices ?? []).map((v) => ({
      voiceId: v.voice_id,
      name: v.name,
      labels: v.labels,
    }));
    return { ok: true, voices };
  },
);

export const elevenLabsSynthesizeNarration = onCall(
  { secrets: [ELEVENLABS_API_KEY], timeoutSeconds: 120 },
  async (
    request: CallableRequest<{ text?: string; voiceId?: string; modelId?: string }>,
  ) => {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'jobs.force_closure');

    const scriptText = text(request.data?.text);
    const voiceId = text(request.data?.voiceId);
    const modelId = text(request.data?.modelId) || 'eleven_multilingual_v2';
    if (!scriptText) throw new HttpsError('invalid-argument', 'text gerekli.');
    if (!voiceId) throw new HttpsError('invalid-argument', 'voiceId gerekli.');

    const resp = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': ELEVENLABS_API_KEY.value(),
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
      },
    );
    if (!resp.ok) {
      const body = await resp.text();
      throw new HttpsError('internal', `ElevenLabs TTS failed: ${resp.status} ${body}`);
    }
    const arrayBuffer = await resp.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString('base64');
    return { ok: true, audioBase64: base64, mimeType: 'audio/mpeg' };
  },
);
