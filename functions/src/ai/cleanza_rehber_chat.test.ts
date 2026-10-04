import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = join(__dirname, '..', '..');
const src = readFileSync(join(root, 'src', 'ai', 'cleanza_rehber_chat.ts'), 'utf8');
const sharedSrc = readFileSync(join(root, 'src', 'ai', 'llm_chat_shared.ts'), 'utf8');

describe('Cleanza Rehber chat (the only real-LLM callable — the rest of ai/ is deterministic)', () => {
  it('identifies the caller (signed-in uid or a validated guest session) and observes App Check before touching Claude', () => {
    assert.match(src, /observeAppCheckToken\(request, 'sendCleanzaRehberMessage'\)/);
    // Guests may chat (2026-10-01), but only with a well-formed session id;
    // anything else is rejected before rate limiting or the Claude call.
    assert.match(src, /GUEST_SESSION_ID_PATTERN\.test\(guestSessionId\)/);
    assert.match(src, /throw new HttpsError\('invalid-argument', 'Oturum tanımlanamadı\.'\)/);
  });

  it('rate-limits per user before calling the paid Claude API', () => {
    assert.match(src, /assertUserRateLimit\(\{/);
    assert.match(src, /action: 'cleanza_rehber_chat'/);
  });

  it('moderates the incoming message and always records a moderation event', () => {
    assert.match(src, /moderatePlatformText\(message\)/);
    assert.match(src, /writeModerationEvent\(\{/);
  });

  it('escalates a genuine threat to a real CRM case instead of silently continuing', () => {
    assert.match(src, /moderation\.requiresUrgentCase/);
    assert.match(src, /writeUrgentWorkflow\(\{/);
  });

  it('does not hard-block on the peer-to-peer bypass pattern (no human counterparty in an AI chat)', () => {
    assert.doesNotMatch(src, /moderation\.action === 'block_message'/);
  });

  it('sends the redacted text (not raw PII) to Claude when phone/email/IBAN is detected', () => {
    assert.match(src, /moderation\.action === 'redact_sensitive_part' \|\| moderation\.action === 'hold_for_review'/);
    assert.match(src, /moderation\.redactedText/);
    assert.match(src, /text: safeMessage/);
  });

  it('a user can never read or write another user\'s conversation', () => {
    const rulesSrc = readFileSync(join(root, '..', 'firestore.rules'), 'utf8');
    const block = rulesSrc.slice(
      rulesSrc.indexOf('match /cleanzaRehberConversations/'),
      rulesSrc.indexOf('match /cleanzaRehberConversations/') + 200,
    );
    assert.match(block, /resource\.data\.userId == request\.auth\.uid/);
    assert.match(block, /allow write: if false/);

    const handlerCheck = src.slice(
      src.indexOf('export async function sendCleanzaRehberMessageHandler'),
    );
    assert.match(handlerCheck, /existing\.userId !== subjectId/);
  });

  it('the Anthropic API key is only referenced as a declared secret, never inlined', () => {
    assert.match(sharedSrc, /defineSecret\('ANTHROPIC_API_KEY'\)/);
    assert.match(src, /secrets: \[ANTHROPIC_API_KEY\]/);
    assert.doesNotMatch(src, /sk-ant-/);
    assert.doesNotMatch(sharedSrc, /sk-ant-/);
  });

  it('falls back to a Turkish human-support message instead of throwing when Claude fails', () => {
    const tryBlock = src.slice(
      src.indexOf('let reply: string;'),
      src.indexOf('const assistantMessage'),
    );
    assert.match(tryBlock, /catch \(error\)/);
    assert.match(tryBlock, /reply = FALLBACK_REPLY_TR/);
    assert.doesNotMatch(tryBlock, /throw/);
  });

  it('caps stored conversation history so it cannot grow Firestore docs or Claude context unbounded', () => {
    assert.match(sharedSrc, /MAX_HISTORY_MESSAGES = 20/);
    assert.match(src, /\.slice\(-MAX_HISTORY_MESSAGES\)/);
  });

  it('is registered in index.ts', () => {
    const indexSrc = readFileSync(join(root, 'src', 'index.ts'), 'utf8');
    assert.match(indexSrc, /sendCleanzaRehberMessage/);
  });
});
