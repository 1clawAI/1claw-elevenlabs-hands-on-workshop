// ─────────────────────────────────────────────────────────────────────────────
// WORKSHOP · PART 1 SOLUTION
//
// Provider keys now live in a 1Claw vault. The app signs in as an agent
// (ONECLAW_AGENT_ID + ONECLAW_AGENT_API_KEY) and reads only the paths its
// policy allows. Nothing else in the app changed.
// ─────────────────────────────────────────────────────────────────────────────

import { createClient } from "@1claw/sdk";

export type SecretName = "ELEVENLABS_API_KEY" | "OPENAI_API_KEY";

/** Where getSecret() reads from. The status panel in the UI shows this. */
export const SECRET_STORE: "env" | "vault" = "vault";

export class SecretError extends Error {
  constructor(
    public secret: SecretName,
    message: string,
  ) {
    super(message);
    this.name = "SecretError";
  }
}

// `1claw import .env` stores each variable at a path equal to its name.
const VAULT_PATHS: Record<SecretName, string> = {
  ELEVENLABS_API_KEY: "ELEVENLABS_API_KEY",
  OPENAI_API_KEY: "OPENAI_API_KEY",
};

// Keep values in memory for a few minutes: fewer vault reads, and a rotated
// key is picked up without a restart.
const CACHE_TTL_MS = 5 * 60 * 1000;
const cache = new Map<SecretName, { value: string; expires: number }>();

let client: ReturnType<typeof createClient> | undefined;

function vault() {
  const vaultId = process.env.ONECLAW_VAULT_ID;
  const agentId = process.env.ONECLAW_AGENT_ID;
  const apiKey = process.env.ONECLAW_AGENT_API_KEY;
  if (!vaultId || !agentId || !apiKey) return undefined;

  // The SDK exchanges the agent key for a short-lived token and refreshes it.
  client ??= createClient({ baseUrl: "https://api.1claw.co", agentId, apiKey });
  return { client, vaultId };
}

export async function getSecret(name: SecretName): Promise<string> {
  const hit = cache.get(name);
  if (hit && hit.expires > Date.now()) return hit.value;

  const v = vault();
  if (!v) {
    throw new SecretError(name, "Set ONECLAW_VAULT_ID, ONECLAW_AGENT_ID and ONECLAW_AGENT_API_KEY in .env.");
  }

  const { data, error, meta } = await v.client.secrets.get(v.vaultId, VAULT_PATHS[name]);
  if (error || !data) {
    throw new SecretError(
      name,
      `1Claw refused ${VAULT_PATHS[name]} (${meta?.status ?? "no response"}): ${error?.message ?? "empty response"}`,
    );
  }

  cache.set(name, { value: data.value, expires: Date.now() + CACHE_TTL_MS });
  return data.value;
}
