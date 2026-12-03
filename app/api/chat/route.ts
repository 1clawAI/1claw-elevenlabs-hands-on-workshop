import { streamChat } from "@/lib/llm";
import { LlmError, type ChatMessage } from "@/lib/providers";
import { SecretError } from "@/lib/secrets";

const SYSTEM_PROMPT =
  "You are Darkclaw, a friendly voice assistant in a hands-on security workshop. " +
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

  try {
    const reply = await streamChat({ system: SYSTEM_PROMPT, messages }, req.signal);

    // Anything Shroud tells us about the request (inspection mode, budget) is
    // passed to the browser so the UI can show it. Direct provider calls have none.
    const headers = new Headers({ "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
    reply.headers.forEach((value, key) => {
      if (key.toLowerCase().startsWith("x-shroud-")) headers.set(key, value);
    });
    return new Response(reply.text, { headers });
  } catch (err) {
    if (err instanceof LlmError) {
      return Response.json({ error: err.message, upstreamStatus: err.status, source: "llm" }, { status: 502 });
    }
    if (err instanceof SecretError) {
      return Response.json({ error: err.message, source: "secrets" }, { status: 500 });
    }
    console.error("[chat]", err);
    return Response.json({ error: "Could not reach the model." }, { status: 500 });
  }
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
