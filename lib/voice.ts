// The chat bot's voice: ElevenLabs text-to-speech.
// This file never changes during the workshop. It asks getSecret() for the
// key, so it follows wherever lib/secrets.ts points.

import { getSecret } from "./secrets";

// "Klaus - English with German accent" from the ElevenLabs voice library.
// Any voice ID works here; the accent comes from the voice itself.
export const VOICE_ID = process.env.ELEVENLABS_VOICE_ID || "Jvf6TAXwMUVTSR20U0f9";
export const VOICE_MODEL = process.env.ELEVENLABS_MODEL_ID || "eleven_v3";

/** Optional extra accent direction, e.g. ELEVENLABS_ACCENT=German. Off by default. */
const accent = (process.env.ELEVENLABS_ACCENT ?? "").trim();
export const VOICE_ACCENT = accent && accent.toLowerCase() !== "none" ? accent : "";

/** Longest reply we will send to ElevenLabs, to protect workshop credits. */
export const MAX_SPEECH_CHARS = 1200;

export class VoiceError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "VoiceError";
  }
}

/** Eleven v3 reads a leading [strong X accent] tag as a direction, not as words. */
const withAccent = (text: string) => (VOICE_ACCENT ? `[strong ${VOICE_ACCENT} accent] ${text}` : text);

/** Returns an MP3 stream of `text` spoken by the configured voice. */
export async function speak(text: string, signal?: AbortSignal): Promise<ReadableStream<Uint8Array>> {
  const apiKey = await getSecret("ELEVENLABS_API_KEY");

  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(VOICE_ID)}/stream?output_format=mp3_44100_128`,
    {
      method: "POST",
      signal,
      headers: {
        "xi-api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({ text: withAccent(text.slice(0, MAX_SPEECH_CHARS)), model_id: VOICE_MODEL }),
    },
  );

  if (!res.ok || !res.body) {
    const body = await res.text().catch(() => "");
    let message = body.slice(0, 300) || `ElevenLabs returned ${res.status}`;
    try {
      const detail = JSON.parse(body)?.detail;
      message = (typeof detail === "string" ? detail : detail?.message) || message;
    } catch {
      // not JSON
    }
    throw new VoiceError(res.status, message);
  }
  return res.body;
}

// ── Hearing: ElevenLabs speech-to-text, used by call mode ────────────────────

export const LISTEN_MODEL = process.env.ELEVENLABS_STT_MODEL_ID || "scribe_v1";

/** Returns what was said in a short audio clip recorded by the browser. */
export async function transcribe(audio: Blob, signal?: AbortSignal): Promise<string> {
  const apiKey = await getSecret("ELEVENLABS_API_KEY");

  const form = new FormData();
  form.append("model_id", LISTEN_MODEL);
  form.append("tag_audio_events", "false");
  form.append("file", audio, audio.type.includes("mp4") ? "speech.mp4" : "speech.webm");

  const res = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
    method: "POST",
    signal,
    headers: { "xi-api-key": apiKey },
    body: form,
  });

  const body = await res.text().catch(() => "");
  if (!res.ok) {
    let message = body.slice(0, 300) || `ElevenLabs returned ${res.status}`;
    try {
      const detail = JSON.parse(body)?.detail;
      message = (typeof detail === "string" ? detail : detail?.message) || message;
    } catch {
      // not JSON
    }
    throw new VoiceError(res.status, message);
  }

  try {
    const text = JSON.parse(body)?.text;
    return typeof text === "string" ? text.trim() : "";
  } catch {
    return "";
  }
}
