import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { buildVoiceCase, classifyVoiceCall, verifyElevenLabsSignature } from './voice_call_webhook';

function sign(body: string, secret: string, t: number): string {
  const v0 = createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');
  return `t=${t},v0=${v0}`;
}

test('imza doğrulama: doğru imza kabul, yanlış imza ve eski zaman reddedilir', () => {
  const now = 1_800_000_000;
  const body = '{"type":"post_call_transcription"}';
  assert.equal(verifyElevenLabsSignature(sign(body, 's3cret', now), body, 's3cret', now), true);
  assert.equal(verifyElevenLabsSignature(sign(body, 'yanlis', now), body, 's3cret', now), false);
  assert.equal(verifyElevenLabsSignature(sign(body + 'x', 's3cret', now), body, 's3cret', now), false);
  assert.equal(verifyElevenLabsSignature(sign(body, 's3cret', now - 7200), body, 's3cret', now), false);
  assert.equal(verifyElevenLabsSignature('', body, 's3cret', now), false);
  assert.equal(verifyElevenLabsSignature('saçma', body, 's3cret', now), false);
});

test('sınıflandırma: acil, usta, kurumsal, şikâyet, müşteri', () => {
  assert.equal(classifyVoiceCall('evde gaz kokusu var', ''), 'emergency');
  assert.equal(classifyVoiceCall('su baskını oldu', ''), 'emergency');
  assert.equal(classifyVoiceCall('usta olarak çalışmak istiyorum', ''), 'provider_request');
  assert.equal(classifyVoiceCall('apartman yöneticisiyim arıza listemiz var', ''), 'corporate_onboarding');
  assert.equal(classifyVoiceCall('çok memnun değilim şikayet etmek istiyorum', ''), 'complaint');
  assert.equal(classifyVoiceCall('elektrik gitti sigorta atıyor', ''), 'customer_request');
});

test('vaka kurulumu: acil kritik öncelik, sessiz çağrı atlanır, açıklama özet ve kayıt bağlantısı içerir', () => {
  const emergency = buildVoiceCase({
    conversation_id: 'conv_1',
    transcript: [
      { role: 'agent', message: 'Merhaba' },
      { role: 'user', message: 'Gaz kokusu var' },
    ],
    analysis: { transcript_summary: 'Arayan gaz kokusu bildirdi.', call_summary_title: 'Gaz kokusu' },
    metadata: { call_duration_secs: 42, phone_call: { external_number: '+905551112233' } },
  });
  assert.equal(emergency.skip, false);
  assert.equal(emergency.kind, 'emergency');
  assert.equal(emergency.priority, 'critical');
  assert.match(emergency.description, /conv_1/);
  assert.match(emergency.description, /gaz kokusu/i);
  assert.match(emergency.subject, /Gaz kokusu/);

  const silent = buildVoiceCase({
    conversation_id: 'conv_2',
    transcript: [{ role: 'agent', message: 'Merhaba' }],
  });
  assert.equal(silent.skip, true);
});
