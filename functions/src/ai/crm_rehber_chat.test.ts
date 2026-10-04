import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = join(__dirname, '..', '..');
const src = readFileSync(join(root, 'src', 'ai', 'crm_rehber_chat.ts'), 'utf8');
const sharedSrc = readFileSync(join(root, 'src', 'ai', 'llm_chat_shared.ts'), 'utf8');

describe('CRM Rehber chat (staff-facing real-LLM callable with a live operational snapshot)', () => {
  it('requires staff auth via loadStaffContext and the ai.copilot.use permission', () => {
    assert.match(src, /observeAppCheckToken\(request, 'sendCrmRehberMessage'\)/);
    assert.match(src, /loadStaffContext\(request\)/);
    assert.match(src, /staffHasPermission\(ctx, 'ai\.copilot\.use'\)/);
    assert.match(src, /HttpsError\('permission-denied'/);
  });

  it('rate-limits per staff member before calling the paid Claude API, in its own bucket', () => {
    assert.match(src, /assertUserRateLimit\(\{/);
    assert.match(src, /action: 'crm_rehber_chat'/);
  });

  it('moderates the incoming message and always records a moderation event', () => {
    assert.match(src, /moderatePlatformText\(message\)/);
    assert.match(src, /writeModerationEvent\(\{/);
  });

  it('escalates a genuine threat to a real CRM case instead of silently continuing', () => {
    assert.match(src, /moderation\.requiresUrgentCase/);
    assert.match(src, /writeUrgentWorkflow\(\{/);
  });

  it('does not hard-block on the peer-to-peer bypass pattern (a legitimate internal IBAN/finance question must not be blocked)', () => {
    assert.doesNotMatch(src, /moderation\.action === 'block_message'/);
  });

  it('sends the redacted text (not raw PII) to Claude when phone/email/IBAN is detected', () => {
    assert.match(src, /moderation\.action === 'redact_sensitive_part' \|\| moderation\.action === 'hold_for_review'/);
    assert.match(src, /moderation\.redactedText/);
    assert.match(src, /\$\{safeMessage\}/);
  });

  it('a staff member can never read or write another staff member\'s conversation', () => {
    const rulesSrc = readFileSync(join(root, '..', 'firestore.rules'), 'utf8');
    const block = rulesSrc.slice(
      rulesSrc.indexOf('match /crmRehberConversations/'),
      rulesSrc.indexOf('match /crmRehberConversations/') + 200,
    );
    assert.match(block, /resource\.data\.userId == request\.auth\.uid/);
    assert.match(block, /allow write: if false/);

    const handlerCheck = src.slice(
      src.indexOf('export async function sendCrmRehberMessageHandler'),
    );
    assert.match(handlerCheck, /existing\.userId !== uid/);
  });

  it('scopes each operational-snapshot section to a distinct staff permission and omits sections the caller lacks', () => {
    assert.match(src, /staffHasPermission\(ctx, 'disputes\.read'\)/);
    assert.match(src, /staffHasPermission\(ctx, 'jobs\.read'\)/);
    assert.match(src, /staffHasPermission\(ctx, 'providers\.approve'\)/);
    assert.match(src, /omittedSections\.push/);
  });

  it('the system prompt explicitly forbids the model from executing or deciding restricted actions itself', () => {
    assert.match(src, /ASLA YAPAMAYACAKLARIN/);
    assert.match(src, /İade onaylama, tazminat onaylama, anlaşmazlık kararı verme/);
  });

  it('the Anthropic API key is only referenced as a declared secret, never inlined', () => {
    assert.match(sharedSrc, /defineSecret\('ANTHROPIC_API_KEY'\)/);
    assert.match(src, /secrets: \[ANTHROPIC_API_KEY\]/);
    assert.doesNotMatch(src, /sk-ant-/);
  });

  it('falls back to a Turkish message instead of throwing when Claude fails', () => {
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
    assert.match(indexSrc, /sendCrmRehberMessage/);
  });
});
