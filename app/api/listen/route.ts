import { SecretError } from "@/lib/secrets";
import { transcribe, VoiceError } from "@/lib/voice";

const MAX_BYTES = 10 * 1024 * 1024;

/** Takes a short audio clip as the request body and returns { text }. */
export async function POST(req: Request) {
  const audio = await req.blob().catch(() => null);
  if (!audio || audio.size === 0) return Response.json({ error: "Send audio as the request body." }, { status: 400 });
  if (audio.size > MAX_BYTES) return Response.json({ error: "That clip is too long." }, { status: 413 });

  try {
    const type = req.headers.get("content-type") || "audio/webm";
    const text = await transcribe(new Blob([audio], { type }), req.signal);
    return Response.json({ text }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof VoiceError) {
      return Response.json({ error: err.message, upstreamStatus: err.status, source: "voice" }, { status: 502 });
    }
    if (err instanceof SecretError) {
      return Response.json({ error: err.message, source: "secrets" }, { status: 500 });
    }
    console.error("[listen]", err);
    return Response.json({ error: "Could not reach ElevenLabs." }, { status: 500 });
  }
}
