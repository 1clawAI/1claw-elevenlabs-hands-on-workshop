// Which model providers the bot can use, and the plumbing they share.
// This file never changes during the workshop.

export type ProviderId = "openai" | "anthropic" | "gemini";
export type LlmKeyName = "OPENAI_API_KEY" | "ANTHROPIC_API_KEY" | "GEMINI_API_KEY";

export type Provider = {
  label: string;
  /** The .env variable (and, after `1claw import .env`, the vault path) holding the key. */
  keyName: LlmKeyName;
  defaultModel: string;
  /** The value Shroud expects in X-Shroud-Provider, and in providers/<name>/api-key. */
  shroudName: string;
  /** OpenAI-style chat completions endpoint. Anthropic uses its own SDK instead. */
  chatUrl?: string;
  /**
   * Default model when 1Claw bills the tokens (SHROUD_BILLING=1claw). That route
   * goes through Stripe's AI gateway, which accepts fewer models. Undefined means
   * the gateway takes no model from this provider.
   */
  billedModel?: string;
};

export const PROVIDERS: Record<ProviderId, Provider> = {
  openai: {
    label: "OpenAI",
    keyName: "OPENAI_API_KEY",
    defaultModel: "gpt-4o-mini",
    shroudName: "openai",
    chatUrl: "https://api.openai.com/v1/chat/completions",
    billedModel: "gpt-4o-mini",
  },
  anthropic: {
    label: "Anthropic",
    keyName: "ANTHROPIC_API_KEY",
    defaultModel: "claude-opus-5-5",
    shroudName: "anthropic",
    billedModel: "claude-sonnet-4-6",
  },
  gemini: {
    label: "Google Gemini",
    keyName: "GEMINI_API_KEY",
    defaultModel: "gemini-3.5-flash-lite",
    shroudName: "google",
    chatUrl: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  },
};

/**
 * LLM_PROVIDER wins. Without it, use whichever provider key is in the
 * environment, which only works while the keys are still in .env.
 */
function resolveProvider(): ProviderId {
  const asked = process.env.LLM_PROVIDER?.trim().toLowerCase();
  if (asked === "google") return "gemini";
  if (asked && asked in PROVIDERS) return asked as ProviderId;
  const present = (Object.keys(PROVIDERS) as ProviderId[]).find((id) => process.env[PROVIDERS[id].keyName]);
  return present ?? "openai";
}

export const LLM_PROVIDER: ProviderId = resolveProvider();

/**
 * Part 2 only: who pays for the model tokens once calls go through Shroud.
 *   own-key  Shroud uses your provider key from the vault (default)
 *   1claw    1Claw bills the tokens (LLM Token Billing); no provider key at all
 */
export type ShroudBilling = "own-key" | "1claw";
export const SHROUD_BILLING: ShroudBilling = /^(1claw|token|billed)/i.test(process.env.SHROUD_BILLING?.trim() ?? "")
  ? "1claw"
  : "own-key";

const provider = PROVIDERS[LLM_PROVIDER];
export const LLM_MODEL =
  process.env.LLM_MODEL || (SHROUD_BILLING === "1claw" && provider.billedModel) || provider.defaultModel;

export type ChatMessage = { role: "user" | "assistant"; content: string };
export type ChatRequest = { system: string; messages: ChatMessage[] };

export type ChatReply = {
  /** The reply as a plain UTF-8 text stream. */
  text: ReadableStream<Uint8Array>;
  /** Response headers of the upstream call, so the UI can show what Shroud added. */
  headers: Headers;
};

export class LlmError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "LlmError";
  }
}

/** Pulls a human-readable message out of an OpenAI-style or RFC 7807 error body. */
export async function readUpstreamError(res: Response): Promise<string> {
  const text = await res.text().catch(() => "");
  try {
    const json = JSON.parse(text);
    const body = Array.isArray(json) ? json[0] : json;
    const message = body?.error?.message ?? body?.detail ?? body?.message ?? body?.error ?? body?.title;
    if (typeof message === "string" && message) return message;
  } catch {
    // not JSON; fall through
  }
  return text.slice(0, 500) || `Upstream returned ${res.status}`;
}

/**
 * Turns an OpenAI-style chat completion into a plain text stream. Handles both
 * a streamed (SSE) response and a buffered JSON one, because a proxy may
 * answer `stream: true` with a single JSON body.
 */
export function chatCompletionToText(res: Response): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const isJson = (res.headers.get("content-type") ?? "").includes("application/json");
  let buffer = "";

  const readFrame = (payload: string): string => {
    try {
      const json = JSON.parse(payload);
      if (json?.error) return "";
      const choice = json?.choices?.[0];
      const text = choice?.delta?.content ?? choice?.message?.content;
      return typeof text === "string" ? text : "";
    } catch {
      return ""; // keep-alives and partial frames
    }
  };

  return res.body!.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        buffer += decoder.decode(chunk, { stream: true });
        if (isJson) return; // wait for the whole body
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const data = line.trim();
          if (!data.startsWith("data:")) continue;
          const payload = data.slice(5).trim();
          if (!payload || payload === "[DONE]") continue;
          const text = readFrame(payload);
          if (text) controller.enqueue(encoder.encode(text));
        }
      },
      flush(controller) {
        if (!isJson) return;
        const text = readFrame(buffer);
        if (text) controller.enqueue(encoder.encode(text));
      },
    }),
  );
}
