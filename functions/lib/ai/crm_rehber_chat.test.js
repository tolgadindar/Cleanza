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
const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'ai', 'crm_rehber_chat.ts'), 'utf8');
const sharedSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'ai', 'llm_chat_shared.ts'), 'utf8');
(0, node_test_1.describe)('CRM Rehber chat (staff-facing real-LLM callable with a live operational snapshot)', () => {
    (0, node_test_1.it)('requires staff auth via loadStaffContext and the ai.copilot.use permission', () => {
        strict_1.default.match(src, /observeAppCheckToken\(request, 'sendCrmRehberMessage'\)/);
        strict_1.default.match(src, /loadStaffContext\(request\)/);
        strict_1.default.match(src, /staffHasPermission\(ctx, 'ai\.copilot\.use'\)/);
        strict_1.default.match(src, /HttpsError\('permission-denied'/);
    });
    (0, node_test_1.it)('rate-limits per staff member before calling the paid Claude API, in its own bucket', () => {
        strict_1.default.match(src, /assertUserRateLimit\(\{/);
        strict_1.default.match(src, /action: 'crm_rehber_chat'/);
    });
    (0, node_test_1.it)('moderates the incoming message and always records a moderation event', () => {
        strict_1.default.match(src, /moderatePlatformText\(message\)/);
        strict_1.default.match(src, /writeModerationEvent\(\{/);
    });
    (0, node_test_1.it)('escalates a genuine threat to a real CRM case instead of silently continuing', () => {
        strict_1.default.match(src, /moderation\.requiresUrgentCase/);
        strict_1.default.match(src, /writeUrgentWorkflow\(\{/);
    });
    (0, node_test_1.it)('does not hard-block on the peer-to-peer bypass pattern (a legitimate internal IBAN/finance question must not be blocked)', () => {
        strict_1.default.doesNotMatch(src, /moderation\.action === 'block_message'/);
    });
    (0, node_test_1.it)('sends the redacted text (not raw PII) to Claude when phone/email/IBAN is detected', () => {
        strict_1.default.match(src, /moderation\.action === 'redact_sensitive_part' \|\| moderation\.action === 'hold_for_review'/);
        strict_1.default.match(src, /moderation\.redactedText/);
        strict_1.default.match(src, /\$\{safeMessage\}/);
    });
    (0, node_test_1.it)('a staff member can never read or write another staff member\'s conversation', () => {
        const rulesSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, '..', 'firestore.rules'), 'utf8');
        const block = rulesSrc.slice(rulesSrc.indexOf('match /crmRehberConversations/'), rulesSrc.indexOf('match /crmRehberConversations/') + 200);
        strict_1.default.match(block, /resource\.data\.userId == request\.auth\.uid/);
        strict_1.default.match(block, /allow write: if false/);
        const handlerCheck = src.slice(src.indexOf('export async function sendCrmRehberMessageHandler'));
        strict_1.default.match(handlerCheck, /existing\.userId !== uid/);
    });
    (0, node_test_1.it)('scopes each operational-snapshot section to a distinct staff permission and omits sections the caller lacks', () => {
        strict_1.default.match(src, /staffHasPermission\(ctx, 'disputes\.read'\)/);
        strict_1.default.match(src, /staffHasPermission\(ctx, 'jobs\.read'\)/);
        strict_1.default.match(src, /staffHasPermission\(ctx, 'providers\.approve'\)/);
        strict_1.default.match(src, /omittedSections\.push/);
    });
    (0, node_test_1.it)('the system prompt explicitly forbids the model from executing or deciding restricted actions itself', () => {
        strict_1.default.match(src, /ASLA YAPAMAYACAKLARIN/);
        strict_1.default.match(src, /İade onaylama, tazminat onaylama, anlaşmazlık kararı verme/);
    });
    (0, node_test_1.it)('the Anthropic API key is only referenced as a declared secret, never inlined', () => {
        strict_1.default.match(sharedSrc, /defineSecret\('ANTHROPIC_API_KEY'\)/);
        strict_1.default.match(src, /secrets: \[ANTHROPIC_API_KEY\]/);
        strict_1.default.doesNotMatch(src, /sk-ant-/);
    });
    (0, node_test_1.it)('falls back to a Turkish message instead of throwing when Claude fails', () => {
        const tryBlock = src.slice(src.indexOf('let reply: string;'), src.indexOf('const assistantMessage'));
        strict_1.default.match(tryBlock, /catch \(error\)/);
        strict_1.default.match(tryBlock, /reply = FALLBACK_REPLY_TR/);
        strict_1.default.doesNotMatch(tryBlock, /throw/);
    });
    (0, node_test_1.it)('caps stored conversation history so it cannot grow unbounded', () => {
        strict_1.default.match(sharedSrc, /MAX_HISTORY_MESSAGES = 20/);
        strict_1.default.match(src, /\.slice\(-MAX_HISTORY_MESSAGES\)/);
    });
    (0, node_test_1.it)('is registered in index.ts', () => {
        const indexSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'index.ts'), 'utf8');
        strict_1.default.match(indexSrc, /sendCrmRehberMessage/);
    });
});
