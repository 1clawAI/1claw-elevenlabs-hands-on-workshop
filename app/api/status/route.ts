import { LLM_MODEL, LLM_ROUTE } from "@/lib/llm";
import { SECRET_STORE } from "@/lib/secrets";
import type { AppStatus, KeyStatus } from "@/lib/status";

// Reads the environment on every request, so never prerender it.
export const dynamic = "force-dynamic";

export function GET() {
  const viaShroud = LLM_ROUTE === "shroud";
  const stage: AppStatus["stage"] = viaShroud ? 2 : SECRET_STORE === "vault" ? 1 : 0;

  const keys: KeyStatus[] = [
    {
      name: "ELEVENLABS_API_KEY",
      provider: "ElevenLabs",
      usedFor: "Voice",
      location: SECRET_STORE,
      rawKeyInEnv: Boolean(process.env.ELEVENLABS_API_KEY),
    },
    {
      name: "OPENAI_API_KEY",
      provider: "OpenAI",
      usedFor: "Replies",
      location: viaShroud ? "shroud" : SECRET_STORE,
      rawKeyInEnv: Boolean(process.env.OPENAI_API_KEY),
    },
  ];

  const agentConfigured = Boolean(
    process.env.ONECLAW_AGENT_ID && process.env.ONECLAW_AGENT_API_KEY && (viaShroud || process.env.ONECLAW_VAULT_ID),
  );

  const warnings: string[] = [];
  if (stage > 0 && !agentConfigured) {
    warnings.push("ONECLAW_VAULT_ID, ONECLAW_AGENT_ID and ONECLAW_AGENT_API_KEY must all be set in .env.");
  }
  if (viaShroud && SECRET_STORE === "env") {
    warnings.push("LLM traffic goes through Shroud, but lib/secrets.ts still reads .env. Finish Part 1 first.");
  }
  for (const key of keys) {
    if (key.location !== "env" && key.rawKeyInEnv) {
      warnings.push(`${key.name} is still in .env. Delete that line and restart the dev server.`);
    }
  }

  const status: AppStatus = { stage, model: LLM_MODEL, agentConfigured, keys, warnings };
  return Response.json(status, { headers: { "Cache-Control": "no-store" } });
}
