"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const root = (0, node_path_1.join)(__dirname, '..', '..');
const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'ai', 'cleanza_rehber_chat.ts'), 'utf8');
const sharedSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'ai', 'llm_chat_shared.ts'), 'utf8');
(0, node_test_1.describe)('Cleanza Rehber chat (the only real-LLM callable — the rest of ai/ is deterministic)', () => {
    (0, node_test_1.it)('identifies the caller (signed-in uid or a validated guest session) and observes App Check before touching Claude', () => {
        strict_1.default.match(src, /observeAppCheckToken\(request, 'sendCleanzaRehberMessage'\)/);
        // Guests may chat (2026-10-01), but only with a well-formed session id;
        // anything else is rejected before rate limiting or the Claude call.
        strict_1.default.match(src, /GUEST_SESSION_ID_PATTERN\.test\(guestSessionId\)/);
        strict_1.default.match(src, /throw new HttpsError\('invalid-argument', 'Oturum tanımlanamadı\.'\)/);
    });
    (0, node_test_1.it)('rate-limits per user before calling the paid Claude API', () => {
        strict_1.default.match(src, /assertUserRateLimit\(\{/);
        strict_1.default.match(src, /action: 'cleanza_rehber_chat'/);
    });
    (0, node_test_1.it)('moderates the incoming message and always records a moderation event', () => {
        strict_1.default.match(src, /moderatePlatformText\(message\)/);
        strict_1.default.match(src, /writeModerationEvent\(\{/);
    });
    (0, node_test_1.it)('escalates a genuine threat to a real CRM case instead of silently continuing', () => {
        strict_1.default.match(src, /moderation\.requiresUrgentCase/);
        strict_1.default.match(src, /writeUrgentWorkflow\(\{/);
    });
    (0, node_test_1.it)('does not hard-block on the peer-to-peer bypass pattern (no human counterparty in an AI chat)', () => {
        strict_1.default.doesNotMatch(src, /moderation\.action === 'block_message'/);
    });
    (0, node_test_1.it)('sends the redacted text (not raw PII) to Claude when phone/email/IBAN is detected', () => {
        strict_1.default.match(src, /moderation\.action === 'redact_sensitive_part' \|\| moderation\.action === 'hold_for_review'/);
        strict_1.default.match(src, /moderation\.redactedText/);
        strict_1.default.match(src, /text: safeMessage/);
    });
    (0, node_test_1.it)('a user can never read or write another user\'s conversation', () => {
        const rulesSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, '..', 'firestore.rules'), 'utf8');
        const block = rulesSrc.slice(rulesSrc.indexOf('match /cleanzaRehberConversations/'), rulesSrc.indexOf('match /cleanzaRehberConversations/') + 200);
        strict_1.default.match(block, /resource\.data\.userId == request\.auth\.uid/);
        strict_1.default.match(block, /allow write: if false/);
        const handlerCheck = src.slice(src.indexOf('export async function sendCleanzaRehberMessageHandler'));
        strict_1.default.match(handlerCheck, /existing\.userId !== subjectId/);
    });
    (0, node_test_1.it)('the Anthropic API key is only referenced as a declared secret, never inlined', () => {
        strict_1.default.match(sharedSrc, /defineSecret\('ANTHROPIC_API_KEY'\)/);
        strict_1.default.match(src, /secrets: \[ANTHROPIC_API_KEY\]/);
        strict_1.default.doesNotMatch(src, /sk-ant-/);
        strict_1.default.doesNotMatch(sharedSrc, /sk-ant-/);
    });
    (0, node_test_1.it)('falls back to a Turkish human-support message instead of throwing when Claude fails', () => {
        const tryBlock = src.slice(src.indexOf('let reply: string;'), src.indexOf('const assistantMessage'));
        strict_1.default.match(tryBlock, /catch \(error\)/);
        strict_1.default.match(tryBlock, /reply = FALLBACK_REPLY_TR/);
        strict_1.default.doesNotMatch(tryBlock, /throw/);
    });
    (0, node_test_1.it)('caps stored conversation history so it cannot grow Firestore docs or Claude context unbounded', () => {
        strict_1.default.match(sharedSrc, /MAX_HISTORY_MESSAGES = 20/);
        strict_1.default.match(src, /\.slice\(-MAX_HISTORY_MESSAGES\)/);
    });
    (0, node_test_1.it)('is registered in index.ts', () => {
        const indexSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'index.ts'), 'utf8');
        strict_1.default.match(indexSrc, /sendCleanzaRehberMessage/);
    });
});
