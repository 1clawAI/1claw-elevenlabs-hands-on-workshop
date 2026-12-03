// ─────────────────────────────────────────────────────────────────────────────
// WORKSHOP · PART 2 SOLUTION
//
// LLM traffic now goes through 1Claw Shroud. The app no longer fetches the
// OpenAI key at all: it identifies itself as an agent, and Shroud resolves the
// key from the vault (providers/openai/api-key), inspects the prompt and the
// reply, and forwards the request.
// ─────────────────────────────────────────────────────────────────────────────

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

/** How LLM traffic leaves the app. The status panel in the UI shows this. */
export const LLM_ROUTE: "direct" | "shroud" = "shroud";

export const LLM_MODEL = process.env.LLM_MODEL || "gpt-4o-mini";

const LLM_URL = "https://shroud.1claw.co/v1/chat/completions";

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
  const agentId = process.env.ONECLAW_AGENT_ID;
  const agentKey = process.env.ONECLAW_AGENT_API_KEY;
  if (!agentId || !agentKey) {
    throw new LlmError(500, "Set ONECLAW_AGENT_ID and ONECLAW_AGENT_API_KEY in .env.");
  }

  const res = await fetch(LLM_URL, {
    method: "POST",
    signal,
    headers: {
      "X-Shroud-Agent-Key": `${agentId}:${agentKey}`,
      "X-Shroud-Provider": "openai",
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
