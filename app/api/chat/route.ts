import { LlmError, openChatStream, type ChatMessage } from "@/lib/llm";
import { SecretError } from "@/lib/secrets";

const SYSTEM_PROMPT =
  "You are Claw, a friendly voice assistant in a hands-on security workshop. " +
  "Your replies are read aloud, so keep them to one to three short sentences of plain spoken English. " +
  "No markdown, lists, emoji or code.";

const MAX_TURNS = 20;
const MAX_CHARS = 4000;

export async function POST(req: Request) {
  let messages: ChatMessage[];
  try {
    messages = parseMessages(await req.json());
  } catch {
    return Response.json({ error: "Send { messages: [{ role, content }] }." }, { status: 400 });
  }

  let upstream: Response;
  try {
    upstream = await openChatStream([{ role: "system", content: SYSTEM_PROMPT }, ...messages], req.signal);
  } catch (err) {
    return errorResponse(err);
  }

  // Anything Shroud tells us about the request (inspection mode, budget) is
  // passed to the browser so the UI can show it. Direct OpenAI calls have none.
  const headers = new Headers({ "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
  upstream.headers.forEach((value, key) => {
    if (key.toLowerCase().startsWith("x-shroud-")) headers.set(key, value);
  });

  return new Response(sseToText(upstream.body!), { headers });
}

function parseMessages(body: unknown): ChatMessage[] {
  const raw = (body as { messages?: unknown })?.messages;
  if (!Array.isArray(raw) || raw.length === 0) throw new Error("no messages");
  return raw.slice(-MAX_TURNS).map((m) => {
    if ((m?.role !== "user" && m?.role !== "assistant") || typeof m?.content !== "string") {
      throw new Error("bad message");
    }
    return { role: m.role, content: m.content.slice(0, MAX_CHARS) };
  });
}

function errorResponse(err: unknown): Response {
  if (err instanceof LlmError) {
    return Response.json({ error: err.message, upstreamStatus: err.status, source: "llm" }, { status: 502 });
  }
  if (err instanceof SecretError) {
    return Response.json({ error: err.message, source: "secrets" }, { status: 500 });
  }
  console.error("[chat]", err);
  return Response.json({ error: "Could not reach the model." }, { status: 500 });
}

/** Turns an OpenAI-style SSE stream into a plain text stream of the reply. */
function sseToText(body: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";

  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        buffer += decoder.decode(chunk, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const data = line.trim();
          if (!data.startsWith("data:")) continue;
          const payload = data.slice(5).trim();
          if (!payload || payload === "[DONE]") continue;
          try {
            const text = JSON.parse(payload)?.choices?.[0]?.delta?.content;
            if (typeof text === "string" && text) controller.enqueue(encoder.encode(text));
          } catch {
            // ignore keep-alives and partial frames
          }
        }
      },
    }),
  );
}
