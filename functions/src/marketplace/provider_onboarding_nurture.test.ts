import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  customCallVariables,
  DEFAULT_CUSTOM_CALL_TOPIC,
  providerApplicationFollowUpInstructions,
} from '../support/voice_outbound_satisfaction_call';
import { pickNextTier } from './provider_onboarding_nurture';

const root = join(__dirname, '..', '..');
const nurtureSrc = readFileSync(join(root, 'src', 'marketplace', 'provider_onboarding_nurture.ts'), 'utf8');
const voiceSrc = readFileSync(join(root, 'src', 'support', 'voice_outbound_satisfaction_call.ts'), 'utf8');

const HOUR = 3600_000;
/** Istanbul wall-clock time (UTC+3 all year). */
const at = (stamp: string) => Date.parse(`${stamp}+03:00`);

describe('usta onboarding: written reminders', () => {
  const signedUp = at('2026-12-10T11:00:00');
  const pick = (hours: number, sent: string[] = [], lastSentMs?: number) =>
    pickNextTier({ createdAtMs: signedUp, nowMs: signedUp + hours * HOUR, sentTiers: new Set(sent), lastSentMs })?.key ??
    null;

  it('day 1, 3 and 7, each once, at least 20 hours apart', () => {
    assert.equal(pick(1), null);
    assert.equal(pick(24), 'd1');
    assert.equal(pick(72, ['d1']), 'd3Call');
    assert.equal(pick(168, ['d1', 'd3Call']), 'd7Call');
    assert.equal(pick(169, ['d1', 'd3Call', 'd7Call']), null);
    assert.equal(pick(72, ['d1'], signedUp + 60 * HOUR), null);
  });

  it('day 3 and 7 wait for business hours', () => {
    const night = at('2026-12-13T23:00:00');
    assert.equal(
      pickNextTier({ createdAtMs: night - 73 * HOUR, nowMs: night, sentTiers: new Set(['d1']) }),
      null,
    );
  });

  it('reminders no longer promise a phone call', () => {
    assert.doesNotMatch(nurtureSrc, /sizi arıyoruz|Sizi tekrar arıyoruz|sizi arayıp/i);
  });

  it('every 5 minutes; calls only new sign-ups and only through the calling rules', () => {
    assert.match(nurtureSrc, /schedule: 'every 5 minutes'/);
    assert.match(nurtureSrc, /createdAtMs >= instantCallFromMs && isWithinOutreachWindow\(now\)/);
    assert.match(nurtureSrc, /await requestProviderCall\(/);
    assert.doesNotMatch(nurtureSrc, /triggerProviderOnboardingCall|triggerProviderApplicationFollowUpCall/);
  });

  it('leaves an usta alone who asked us to stop, and never suspends one whose document was turned down', () => {
    assert.match(nurtureSrc, /if \(user\.outreachOptOut === true\) continue;/);
    assert.match(nurtureSrc, /const noResponse = needsInterview \|\| !hasRejectedDoc\(user\);\s+if \(noResponse && /);
  });
});

describe('usta application call: approved script', () => {
  const all = ['identity_document', 'residence_address_document', 'criminal_record_document'];

  it('with all three documents missing the text is the owner-approved one, word for word', () => {
    assert.equal(
      providerApplicationFollowUpInstructions({ needsInterview: false, missingDocumentIds: all }),
      "Usta başvurusu takip araması. Ustaya Cleanza'ya başvurduğu için teşekkür et. Başvurusunun onaylanması için uygulamaya girince ana ekrandaki 'Belgelerimi Yükle' butonundan üç belge yüklemesi gerektiğini söyle: kimlik kartının fotoğrafı, ikamet belgesi ve adli sicil kaydı. Hesap menüsündeki 'Sözleşmelerim ve Belgelerim' bölümü değil. Belge güvenliğini şu cümleyle aynen anlat: \"Belgeleriniz sadece kimlik ve güvenlik doğrulaması için kullanılır. İsterseniz önce uygulamada bölgenizdeki işlere bakın, teklif vermek istediğinizde belgelerinizi yükleyin.\" İkamet ve adli sicil e-Devlet'ten ücretsiz alınır. Belgeler yüklenince inceliyoruz; onaylanınca bölgesindeki işleri görüp teklif verebilir. Ayrıca montajını yapabileceği ürünler satıyorsa (avize, TV askı, korniş, klima, kombi, su arıtma, batarya gibi) onaydan sonra sağ üstteki hesap menüsündeki 'Ürünlerim (Montaj Dahil Satış)' bölümünden fiyatı ve montaj ücretiyle ekleyebileceğini söyle. Ustadan üyelik ya da başvuru ücreti alınmadığını söyleyebilirsin. Belge yüklemede zorlanırsa yardım isteyip istemediğini sor ve not al. Kişi yetkiliyle ya da gerçek bir insanla görüşmekte ısrar ederse veya sorununu çözemediğini görürsen şu cümleyi aynen söyle: \"Yetkilimiz sizi arayacak.\" Gün ve saat sözü verme; bu cümleyi başka durumda söyleme. Kısa ve kibar ol, baskı yapma.",
    );
  });

  it('only the document list follows what is still missing', () => {
    const one = providerApplicationFollowUpInstructions({ needsInterview: false, missingDocumentIds: ['identity_document'] });
    assert.match(one, /bir belge yüklemesi gerektiğini söyle: kimlik kartının fotoğrafı\./);
    assert.doesNotMatch(one, /e-Devlet/);
    const two = providerApplicationFollowUpInstructions({ needsInterview: false, missingDocumentIds: all.slice(1) });
    assert.match(two, /iki belge yüklemesi gerektiğini söyle: ikamet belgesi ve adli sicil kaydı\./);
    assert.match(two, /e-Devlet'ten ücretsiz/);
  });

  it('with no document missing, nothing is said about document privacy', () => {
    const none = providerApplicationFollowUpInstructions({ needsInterview: true, missingDocumentIds: [] });
    assert.doesNotMatch(none, /Belge güvenliğini|güvenlik doğrulaması/);
  });

  it('does not promise who can see the documents until that is true', () => {
    const text = providerApplicationFollowUpInstructions({ needsInterview: false, missingDocumentIds: all });
    assert.doesNotMatch(text, /doğrulama ekibince|gösterilmez/);
  });

  it('an usta without category/city hears that first', () => {
    const text = providerApplicationFollowUpInstructions({ needsInterview: true, missingDocumentIds: all });
    assert.ok(text.startsWith('Önce uygulamayı açıp hizmet kategorisini ve şehrini seçmesi gerektiğini'));
    assert.ok(text.length <= 2000);
  });

  it('uses the custom path with a short spoken topic and the same CRM case', () => {
    const fn = voiceSrc.slice(
      voiceSrc.indexOf('export async function triggerProviderApplicationFollowUpCall'),
      voiceSrc.indexOf('const SPOKEN_DOCUMENT_NAMES'),
    );
    assert.match(fn, /call_purpose: 'custom'/);
    assert.match(fn, /call_topic: spokenTopic/);
    assert.match(fn, /custom_instructions: instructions/);
    assert.match(fn, /case_id: providerOnboardingCallCaseId\(providerId\)/);
    assert.match(fn, /recordProviderOnboardingCall\(/);
    assert.match(voiceSrc, /caseType: 'provider_onboarding_call'/);
    assert.match(voiceSrc, /outboundCallConversationId: conversationId \|\| null/);
  });
});

describe('staff custom AI call: the instructions are never read aloud', () => {
  const instructions = providerApplicationFollowUpInstructions({
    needsInterview: false,
    missingDocumentIds: ['identity_document', 'residence_address_document', 'criminal_record_document'],
  });
  const base = { caseId: 'c1', targetName: 'Ali', topic: instructions };

  it('with no short topic, a neutral default is spoken and no part of the instructions', () => {
    const v = customCallVariables(base);
    assert.equal(v.call_topic, DEFAULT_CUSTOM_CALL_TOPIC);
    assert.equal(v.custom_instructions, instructions);
    for (const sentence of instructions.split(/[.:;]/).map((s) => s.trim()).filter((s) => s.length > 5)) {
      assert.ok(!v.call_topic.includes(sentence), sentence);
    }
    // Instructions that open with other words give the same spoken topic.
    assert.equal(customCallVariables({ ...base, topic: 'Gizli talimat' }).call_topic, DEFAULT_CUSTOM_CALL_TOPIC);
  });

  it('a short topic given by staff is spoken, cut at 60 characters', () => {
    assert.equal(customCallVariables({ ...base, callTopic: 'usta başvurunuz' }).call_topic, 'usta başvurunuz');
    assert.equal(customCallVariables({ ...base, callTopic: 'a'.repeat(90) }).call_topic.length, 60);
    assert.equal(customCallVariables({ ...base, callTopic: '   ' }).call_topic, DEFAULT_CUSTOM_CALL_TOPIC);
  });
});
