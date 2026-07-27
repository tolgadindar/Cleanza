import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { moderatePlatformText } from '../ai/ai_core';

const root = join(__dirname, '..', '..');

describe('platform message moderation gate', () => {
  it('blocks phone and WhatsApp bypass deterministically', () => {
    const phone = moderatePlatformText('Numaram 05551234567');
    assert.equal(phone.action, 'redact_sensitive_part');
    const bypass = moderatePlatformText('WhatsApp tan yazalım, Cleanza dışında halledelim');
    assert.equal(bypass.action, 'block_message');
  });

  it('creates urgent case for threats', () => {
    const threat = moderatePlatformText('Seni öldürürüm');
    assert.equal(threat.action, 'create_urgent_case');
    assert.equal(threat.requiresUrgentCase, true);
  });

  it('allows safe messages', () => {
    const safe = moderatePlatformText('Merhaba, yarın gelebilir misiniz?');
    assert.equal(safe.action, 'allow');
  });

  it('denies direct client message writes in rules', () => {
    const rules = readFileSync(join(root, '..', 'firestore.rules'), 'utf8');
    assert.match(rules, /match \/messages\/\{messageId\}/);
    assert.doesNotMatch(
      rules,
      /match \/messages\/\{messageId\}[\s\S]*?allow create: if isSignedIn\(\) && request\.resource\.data\.senderId == request\.auth\.uid/,
    );
  });

  it('exports trusted send and read callables', () => {
    const indexSrc = readFileSync(join(root, 'src', 'index.ts'), 'utf8');
    assert.match(indexSrc, /sendPlatformMessage/);
    assert.match(indexSrc, /markPlatformMessagesRead/);
  });

  it('read receipt rule cannot alter message body', () => {
    const rules = readFileSync(join(root, '..', 'firestore.rules'), 'utf8');
    const messagesBlock = rules.match(/match \/messages\/\{messageId\} \{[\s\S]*?\n    \}/);
    assert.ok(messagesBlock);
    assert.match(messagesBlock![0], /affectedKeys\(\)\.hasOnly\(\['isRead'/);
    assert.match(messagesBlock![0], /request\.resource\.data\.text == resource\.data\.text/);
  });
});
