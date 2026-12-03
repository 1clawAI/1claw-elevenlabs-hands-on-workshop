// The chat bot's voice: ElevenLabs text-to-speech.
// This file never changes during the workshop. It asks getSecret() for the
// key, so it follows wherever lib/secrets.ts points.

import { getSecret } from "./secrets";

export const VOICE_ID = process.env.ELEVENLABS_VOICE_ID || "JBFqnCBsd6RMkjVDRZzb";
export const VOICE_MODEL = process.env.ELEVENLABS_MODEL_ID || "eleven_flash_v2_5";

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
      body: JSON.stringify({ text: text.slice(0, MAX_SPEECH_CHARS), model_id: VOICE_MODEL }),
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
