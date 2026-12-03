// ─────────────────────────────────────────────────────────────────────────────
// WORKSHOP · PART 2 SOLUTION
//
// LLM traffic now goes through 1Claw Shroud. The app no longer fetches the
// provider key at all: it identifies itself as an agent, and Shroud resolves
// the key from the vault (providers/<provider>/api-key), inspects the prompt
// and the reply, and forwards the request.
// ─────────────────────────────────────────────────────────────────────────────

import Anthropic from "@anthropic-ai/sdk";
import {
  chatCompletionToText,
  LLM_MODEL,
  LLM_PROVIDER,
  LlmError,
  PROVIDERS,
  readUpstreamError,
  type ChatReply,
  type ChatRequest,
} from "./providers";

/** How LLM traffic leaves the app. The status panel in the UI shows this. */
export const LLM_ROUTE: "direct" | "shroud" = "shroud";

const SHROUD_URL = "https://shroud.1claw.co";

/** The app's only credential: who it is, not what it can spend. */
function agentKey(): string {
  const agentId = process.env.ONECLAW_AGENT_ID;
  const apiKey = process.env.ONECLAW_AGENT_API_KEY;
  if (!agentId || !apiKey) {
    throw new LlmError(500, "Set ONECLAW_AGENT_ID and ONECLAW_AGENT_API_KEY in .env.");
  }
  return `${agentId}:${apiKey}`;
}

export async function streamChat(chat: ChatRequest, signal?: AbortSignal): Promise<ChatReply> {
  return LLM_PROVIDER === "anthropic" ? claude(chat, signal) : chatCompletions(chat, signal);
}

/** OpenAI and Gemini: the OpenAI-style chat completions format. */
async function chatCompletions({ system, messages }: ChatRequest, signal?: AbortSignal): Promise<ChatReply> {
  const provider = PROVIDERS[LLM_PROVIDER];

  const res = await fetch(`${SHROUD_URL}/v1/chat/completions`, {
    method: "POST",
    signal,
    headers: {
      "X-Shroud-Agent-Key": agentKey(),
      "X-Shroud-Provider": provider.shroudName,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: LLM_MODEL,
      messages: [{ role: "system", content: system }, ...messages],
      stream: true,
      max_tokens: 2000,
    }),
  });

  if (!res.ok || !res.body) throw new LlmError(res.status, await readUpstreamError(res));
  return { text: chatCompletionToText(res), headers: res.headers };
}

/** Anthropic: the Messages API through the official SDK, with Shroud as the base URL. */
async function claude({ system, messages }: ChatRequest, signal?: AbortSignal): Promise<ChatReply> {
  const client = new Anthropic({
    baseURL: SHROUD_URL,
    authToken: agentKey(),
    defaultHeaders: { "X-Shroud-Agent-Key": agentKey(), "X-Shroud-Provider": "anthropic" },
  });

  try {
    const { data: events, response } = await client.beta.messages
      .stream(
        {
          model: LLM_MODEL,
          max_tokens: 16000,
          system,
          messages,
          // Short spoken replies: keep thinking light so the voice starts sooner.
          output_config: { effort: "low" },
          // If a safety classifier declines, let the API retry on a fallback model.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
        },
        { signal },
      )
      .withResponse();

    return { text: claudeEventsToText(events), headers: response.headers };
  } catch (err) {
    if (err instanceof Anthropic.APIError) {
      const detail = (err.error as { error?: { message?: string } } | undefined)?.error?.message;
      throw new LlmError(err.status ?? 502, detail || err.message);
    }
    throw err;
  }
}

type ClaudeEvents = AsyncIterable<Anthropic.Beta.BetaRawMessageStreamEvent>;

function claudeEventsToText(events: ClaudeEvents): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let spoke = false;
      try {
        for await (const event of events) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            spoke = true;
            controller.enqueue(encoder.encode(event.delta.text));
          } else if (event.type === "message_delta" && event.delta.stop_reason === "refusal" && !spoke) {
            controller.enqueue(encoder.encode("Sorry, I can't help with that one."));
          }
        }
        controller.close();
      } catch (err) {
        controller.error(err);
      }
    },
  });
}
