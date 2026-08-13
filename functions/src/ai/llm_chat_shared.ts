/**
 * Shared plumbing for Cleanza's real-LLM chat callables (customer/provider/
 * staff Rehber). The rest of ai/ (ai_core.ts / ai_system.ts) is deterministic;
 * these are the only callables that talk to Anthropic Claude.
 */
import { defineSecret } from 'firebase-functions/params';

export const ANTHROPIC_API_KEY = defineSecret('ANTHROPIC_API_KEY');

export const CLAUDE_MODEL = 'claude-sonnet-5';
export const CLAUDE_MAX_TOKENS = 700;
export const MAX_HISTORY_MESSAGES = 20;
export const MAX_MESSAGE_LENGTH = 2000;

export type StoredMessage = { role: 'user' | 'assistant'; text: string };

export async function callClaude(
  apiKey: string,
  systemPrompt: string,
  history: StoredMessage[],
  logTag: string,
): Promise<string> {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: CLAUDE_MODEL,
      max_tokens: CLAUDE_MAX_TOKENS,
      system: systemPrompt,
      messages: history.map((m) => ({ role: m.role, content: m.text })),
    }),
  });

  if (!response.ok) {
    const bodyText = await response.text().catch(() => '');
    console.error(`${logTag}_CLAUDE_ERROR`, { status: response.status, bodyText: bodyText.slice(0, 500) });
    throw new Error(`claude_http_${response.status}`);
  }

  const data = (await response.json()) as {
    content?: Array<{ type: string; text?: string }>;
  };
  const textBlock = data.content?.find((b) => b.type === 'text');
  const reply = textBlock?.text?.trim();
  if (!reply) throw new Error('claude_empty_reply');
  return reply;
}
