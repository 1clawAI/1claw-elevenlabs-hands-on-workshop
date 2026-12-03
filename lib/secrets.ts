// ─────────────────────────────────────────────────────────────────────────────
// WORKSHOP · STARTING POINT
//
// Every provider key the app uses is read through getSecret(). Right now that
// means "whatever is in .env". Part 1 replaces the body of this file so the
// keys come from a 1Claw vault instead. Nothing else in the app has to change.
// ─────────────────────────────────────────────────────────────────────────────

import type { LlmKeyName } from "./providers";

export type SecretName = "ELEVENLABS_API_KEY" | LlmKeyName;

/** Where getSecret() reads from. The status panel in the UI shows this. */
export const SECRET_STORE: "env" | "vault" = "env";

export class SecretError extends Error {
  constructor(
    public secret: SecretName,
    message: string,
  ) {
    super(message);
    this.name = "SecretError";
  }
}

export async function getSecret(name: SecretName): Promise<string> {
  const value = process.env[name];
  if (!value) {
    throw new SecretError(name, `${name} is not set. Add it to .env and restart the dev server.`);
  }
  return value;
}
