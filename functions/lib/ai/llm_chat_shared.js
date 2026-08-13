"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_MESSAGE_LENGTH = exports.MAX_HISTORY_MESSAGES = exports.CLAUDE_MAX_TOKENS = exports.CLAUDE_MODEL = exports.ANTHROPIC_API_KEY = void 0;
exports.callClaude = callClaude;
/**
 * Shared plumbing for Cleanza's real-LLM chat callables (customer/provider/
 * staff Rehber). The rest of ai/ (ai_core.ts / ai_system.ts) is deterministic;
 * these are the only callables that talk to Anthropic Claude.
 */
const params_1 = require("firebase-functions/params");
exports.ANTHROPIC_API_KEY = (0, params_1.defineSecret)('ANTHROPIC_API_KEY');
exports.CLAUDE_MODEL = 'claude-sonnet-5';
exports.CLAUDE_MAX_TOKENS = 700;
exports.MAX_HISTORY_MESSAGES = 20;
exports.MAX_MESSAGE_LENGTH = 2000;
async function callClaude(apiKey, systemPrompt, history, logTag) {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
            'content-type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
            model: exports.CLAUDE_MODEL,
            max_tokens: exports.CLAUDE_MAX_TOKENS,
            system: systemPrompt,
            messages: history.map((m) => ({ role: m.role, content: m.text })),
        }),
    });
    if (!response.ok) {
        const bodyText = await response.text().catch(() => '');
        console.error(`${logTag}_CLAUDE_ERROR`, { status: response.status, bodyText: bodyText.slice(0, 500) });
        throw new Error(`claude_http_${response.status}`);
    }
    const data = (await response.json());
    const textBlock = data.content?.find((b) => b.type === 'text');
    const reply = textBlock?.text?.trim();
    if (!reply)
        throw new Error('claude_empty_reply');
    return reply;
}
