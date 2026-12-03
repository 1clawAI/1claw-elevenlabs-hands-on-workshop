// ─────────────────────────────────────────────────────────────────────────────
// WORKSHOP · STARTING POINT
//
// The chat bot's brain: a streaming reply from OpenAI, Anthropic or Gemini.
// Right now the app fetches the provider key itself and calls the provider
// directly. Part 2 points both calls at 1Claw Shroud, which holds the key and
// inspects the traffic.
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
import { getSecret } from "./secrets";

/** How LLM traffic leaves the app. The status panel in the UI shows this. */
export const LLM_ROUTE: "direct" | "shroud" = "direct";

export async function streamChat(chat: ChatRequest, signal?: AbortSignal): Promise<ChatReply> {
  return LLM_PROVIDER === "anthropic" ? claude(chat, signal) : chatCompletions(chat, signal);
}

/** OpenAI and Gemini: the OpenAI-style chat completions format. */
async function chatCompletions({ system, messages }: ChatRequest, signal?: AbortSignal): Promise<ChatReply> {
  const provider = PROVIDERS[LLM_PROVIDER];
  const apiKey = await getSecret(provider.keyName);

  const res = await fetch(provider.chatUrl!, {
    method: "POST",
    signal,
    headers: {
      Authorization: `Bearer ${apiKey}`,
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

/** Anthropic: the Messages API through the official SDK. */
async function claude({ system, messages }: ChatRequest, signal?: AbortSignal): Promise<ChatReply> {
  const client = new Anthropic({ apiKey: await getSecret("ANTHROPIC_API_KEY") });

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
