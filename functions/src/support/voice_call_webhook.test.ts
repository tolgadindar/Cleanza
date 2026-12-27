import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { PROTECTED_SUPER_ADMIN_UID } from '../admin/staff_permissions';
import * as adminSdk from '../test_accounts/admin_sdk';
import {
  buildVoiceCase,
  classifyVoiceCall,
  elevenlabsPostCallWebhook,
  verifyElevenLabsSignature,
  wantsOwner,
} from './voice_call_webhook';
import {
  customerLeadFollowUpInstructions,
  HANDOFF_INSTRUCTION,
  HANDOFF_SENTENCE,
  providerApplicationFollowUpInstructions,
  providerLeadFollowUpInstructions,
} from './voice_outbound_satisfaction_call';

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

const turns = (...lines: Array<[string, string]>) => lines.map(([role, message]) => ({ role, message }));

test('yetkiliye devir: Elif cümleyi söylediyse ya da kişi iki kez insan istediyse', () => {
  assert.equal(wantsOwner(turns(['agent', `Anlıyorum. ${HANDOFF_SENTENCE}`])), true);
  assert.equal(
    wantsOwner(turns(['user', 'Bir insanla görüşmek istiyorum'], ['agent', 'Yardımcı olayım'], ['user', 'Yetkiliniz beni arasın'])),
    true,
  );
  assert.equal(
    wantsOwner(turns(['user', 'Yapay zekayla konuşmak istemiyorum'], ['user', 'Müşteri temsilcisine bağlayın'])),
    true,
  );
  // Tek istek Elif'te kalır.
  assert.equal(wantsOwner(turns(['user', 'Yetkili biriyle görüşebilir miyim?'])), false);
  // Alakasız "yetkili" ve "insan" kullanımları.
  assert.equal(
    wantsOwner(turns(['user', 'Yetkili servis misiniz, arasınlar'], ['user', 'İnsanlar memnun mu?'], ['user', 'Ben yetkiliyim'])),
    false,
  );
  assert.equal(wantsOwner(turns(['agent', 'Ekibimize ileteceğim.'], ['user', 'Tamam'])), false);
  assert.equal(wantsOwner(turns(['agent', 'Yetkililerimiz sizi arayacaktır.'])), true);
  assert.equal(wantsOwner(undefined), false);
});

test('reklamdan gelen her arama talimatında devir cümlesi var', () => {
  for (const instructions of [
    customerLeadFollowUpInstructions('Tadilat'),
    providerLeadFollowUpInstructions(true),
    providerLeadFollowUpInstructions(false),
    providerApplicationFollowUpInstructions({ needsInterview: false, missingDocumentIds: ['identity_document'] }),
  ]) {
    assert.ok(instructions.includes(HANDOFF_INSTRUCTION));
  }
});

// ------------------------------------------ uç, sahte veritabanında

const store = new Map<string, Record<string, unknown>>();
let autoId = 0;
const docRef = (path: string) => ({
  id: path.split('/')[1],
  get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
  set: async (data: Record<string, unknown>, options?: { merge?: boolean }) => {
    store.set(path, { ...(options?.merge ? store.get(path) : {}), ...data });
  },
  create: async (data: Record<string, unknown>) => {
    if (store.has(path)) throw Object.assign(new Error('exists'), { code: 6 });
    store.set(path, data);
  },
});
Object.assign(adminSdk, {
  adminFirestore: () => ({
    collection: (name: string) => ({ doc: (id?: string) => docRef(`${name}/${id ?? `auto${(autoId += 1)}`}`) }),
    runTransaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        get: (ref: ReturnType<typeof docRef>) => ref.get(),
        set: (ref: ReturnType<typeof docRef>, data: Record<string, unknown>, options?: { merge?: boolean }) =>
          void ref.set(data, options),
      }),
  }),
});

async function post(data: Record<string, unknown>): Promise<string> {
  process.env.ELEVENLABS_WEBHOOK_SECRET = 's3cret';
  const body = { type: 'post_call_transcription', data };
  const raw = JSON.stringify(body);
  const header = sign(raw, 's3cret', Math.floor(Date.now() / 1000));
  let sent = '';
  const res = {
    status() { return res; },
    send(value: string) { sent = value; return res; },
    on() { return res; },
    setHeader() { return res; },
    getHeader() { return undefined; },
  };
  const req = { method: 'POST', rawBody: Buffer.from(raw), body, headers: {}, header: () => header };
  await elevenlabsPostCallWebhook(req as never, res as never);
  return sent;
}

const leadCall = (conversationId: string, ...lines: Array<[string, string]>) => ({
  conversation_id: conversationId,
  conversation_initiation_client_data: { dynamic_variables: { case_id: 'lead_abc' } },
  transcript: turns(...lines),
});

test('devredilen arama sahibe atanmış yüksek öncelikli vaka açar', async () => {
  const { log, error } = console;
  console.log = console.error = () => {};
  try {
    assert.equal(await post(leadCall('c1', ['user', 'Fiyat ne kadar'], ['agent', HANDOFF_SENTENCE])), 'ok');
    const owned = store.get('crm_cases/voice_c1')!;
    assert.equal(owned.assignedAgentId, PROTECTED_SUPER_ADMIN_UID);
    assert.equal(owned.status, 'assigned');
    assert.equal(owned.priority, 'high');
    assert.ok((owned.tags as string[]).includes('owner_callback'));
    assert.match(String(owned.description), /İlgili kayıt: lead_abc/);
    assert.equal(await post(leadCall('c1', ['user', 'Fiyat ne kadar'], ['agent', HANDOFF_SENTENCE])), 'duplicate');

    await post(leadCall('c2', ['user', 'Tamam, yarın uygun'], ['agent', 'Ekibimize ileteceğim.']));
    const plain = store.get('crm_cases/voice_c2')!;
    assert.equal(plain.assignedAgentId, null);
    assert.equal(plain.status, 'new');
    assert.equal(plain.priority, 'normal');

    // Satıcı firma araması: "yetkili" dükkânın kendi yetkilisi, sahibe vaka açılmaz.
    const shop = { ...leadCall('c3', ['user', 'Yetkiliyle görüşün'], ['user', 'Yetkiliyi arayın']) };
    shop.conversation_initiation_client_data = { dynamic_variables: { case_id: 'shop1' } };
    store.set('crm_cases/shop1', { tags: ['voice_ai', 'custom_call', 'seller_prospect'], status: 'waiting_for_internal_team' });
    assert.equal(await post(shop), 'outbound_call_recorded_and_resolved');
    assert.equal(store.has('crm_cases/voice_c3'), false);
  } finally {
    console.log = log;
    console.error = error;
  }
});
