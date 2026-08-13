import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = join(__dirname, '..', '..');
const src = readFileSync(join(root, 'src', 'ai', 'provider_rehber_chat.ts'), 'utf8');
const sharedSrc = readFileSync(join(root, 'src', 'ai', 'llm_chat_shared.ts'), 'utf8');

describe('Usta Rehber chat (provider-facing real-LLM callable)', () => {
  it('requires an authenticated user and observes App Check before touching Claude', () => {
    assert.match(src, /observeAppCheckToken\(request, 'sendProviderRehberMessage'\)/);
    assert.match(src, /if \(!uid\) throw new HttpsError\('unauthenticated'/);
  });

  it('rate-limits per user before calling the paid Claude API, in its own bucket', () => {
    assert.match(src, /assertUserRateLimit\(\{/);
    assert.match(src, /action: 'provider_rehber_chat'/);
  });

  it('moderates the incoming message before sending it to the model', () => {
    assert.match(src, /moderatePlatformText\(message\)/);
    assert.match(src, /block_message/);
  });

  it('a provider can never read or write another user\'s conversation', () => {
    const rulesSrc = readFileSync(join(root, '..', 'firestore.rules'), 'utf8');
    const block = rulesSrc.slice(
      rulesSrc.indexOf('match /providerRehberConversations/'),
      rulesSrc.indexOf('match /providerRehberConversations/') + 200,
    );
    assert.match(block, /resource\.data\.userId == request\.auth\.uid/);
    assert.match(block, /allow write: if false/);

    const handlerCheck = src.slice(
      src.indexOf('export async function sendProviderRehberMessageHandler'),
    );
    assert.match(handlerCheck, /existing\.userId !== uid/);
  });

  it('states the fixed commission tiers and never implies they are editable', () => {
    assert.match(src, /100\.000 TL'ye kadar %15/);
    assert.match(src, /8/);
    assert.match(src, /sabittir/);
  });

  it('the Anthropic API key is only referenced as a declared secret, never inlined', () => {
    assert.match(sharedSrc, /defineSecret\('ANTHROPIC_API_KEY'\)/);
    assert.match(src, /secrets: \[ANTHROPIC_API_KEY\]/);
    assert.doesNotMatch(src, /sk-ant-/);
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

  it('caps stored conversation history so it cannot grow unbounded', () => {
    assert.match(sharedSrc, /MAX_HISTORY_MESSAGES = 20/);
    assert.match(src, /\.slice\(-MAX_HISTORY_MESSAGES\)/);
  });

  it('is registered in index.ts', () => {
    const indexSrc = readFileSync(join(root, 'src', 'index.ts'), 'utf8');
    assert.match(indexSrc, /sendProviderRehberMessage/);
  });
});
