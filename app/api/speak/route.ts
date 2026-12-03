import { SecretError } from "@/lib/secrets";
import { speak, VoiceError } from "@/lib/voice";

export async function POST(req: Request) {
  let text = "";
  try {
    text = String((await req.json())?.text ?? "").trim();
  } catch {
    // handled below
  }
  if (!text) return Response.json({ error: "Send { text }." }, { status: 400 });

  try {
    const audio = await speak(text, req.signal);
    return new Response(audio, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof VoiceError) {
      return Response.json({ error: err.message, upstreamStatus: err.status, source: "voice" }, { status: 502 });
    }
    if (err instanceof SecretError) {
      return Response.json({ error: err.message, source: "secrets" }, { status: 500 });
    }
    console.error("[speak]", err);
    return Response.json({ error: "Could not reach ElevenLabs." }, { status: 500 });
  }
}
