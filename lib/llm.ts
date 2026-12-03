// ─────────────────────────────────────────────────────────────────────────────
// WORKSHOP · STARTING POINT
//
// The chat bot's brain: a streaming chat completion. Right now the app fetches
// the OpenAI key itself and calls OpenAI directly. Part 2 points this at
// 1Claw Shroud, which holds the key and inspects the traffic.
// ─────────────────────────────────────────────────────────────────────────────

import { getSecret } from "./secrets";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

/** How LLM traffic leaves the app. The status panel in the UI shows this. */
export const LLM_ROUTE: "direct" | "shroud" = "direct";

export const LLM_MODEL = process.env.LLM_MODEL || "gpt-4o-mini";

const LLM_URL = "https://api.openai.com/v1/chat/completions";

export class LlmError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "LlmError";
  }
}

/** Opens a streaming chat completion and returns the raw upstream response. */
export async function openChatStream(messages: ChatMessage[], signal?: AbortSignal): Promise<Response> {
  const apiKey = await getSecret("OPENAI_API_KEY");

  const res = await fetch(LLM_URL, {
    method: "POST",
    signal,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ model: LLM_MODEL, messages, stream: true, max_tokens: 400 }),
  });

  if (!res.ok || !res.body) {
    throw new LlmError(res.status, await readUpstreamError(res));
  }
  return res;
}

/** Pulls a human-readable message out of an OpenAI-style or RFC 7807 error body. */
export async function readUpstreamError(res: Response): Promise<string> {
  const text = await res.text().catch(() => "");
  try {
    const json = JSON.parse(text);
    const message = json?.error?.message ?? json?.detail ?? json?.message ?? json?.error ?? json?.title;
    if (typeof message === "string" && message) return message;
  } catch {
    // not JSON; fall through
  }
  return text.slice(0, 500) || `Upstream returned ${res.status}`;
}
