import { LLM_ROUTE } from "@/lib/llm";
import { LLM_MODEL, LLM_PROVIDER, PROVIDERS, SHROUD_BILLING } from "@/lib/providers";
import { SECRET_STORE } from "@/lib/secrets";
import type { AppStatus, KeyStatus } from "@/lib/status";

// Reads the environment on every request, so never prerender it.
export const dynamic = "force-dynamic";

export function GET() {
  const viaShroud = LLM_ROUTE === "shroud";
  const stage: AppStatus["stage"] = viaShroud ? 2 : SECRET_STORE === "vault" ? 1 : 0;
  const provider = PROVIDERS[LLM_PROVIDER];

  const keys: KeyStatus[] = [
    {
      name: "ELEVENLABS_API_KEY",
      provider: "ElevenLabs",
      usedFor: "Voice",
      location: SECRET_STORE,
      rawKeyInEnv: Boolean(process.env.ELEVENLABS_API_KEY),
    },
    {
      name: provider.keyName,
      provider: provider.label,
      usedFor: "Replies",
      location: viaShroud ? (SHROUD_BILLING === "1claw" ? "billed" : "shroud") : SECRET_STORE,
      rawKeyInEnv: Boolean(process.env[provider.keyName]),
    },
  ];

  const agentConfigured = Boolean(
    process.env.ONECLAW_AGENT_ID && process.env.ONECLAW_AGENT_API_KEY && (viaShroud || process.env.ONECLAW_VAULT_ID),
  );

  const warnings: string[] = [];
  if (stage > 0 && !agentConfigured) {
    warnings.push("ONECLAW_VAULT_ID, ONECLAW_AGENT_ID and ONECLAW_AGENT_API_KEY must all be set in .env.");
  }
  if (stage > 0 && !process.env.LLM_PROVIDER) {
    warnings.push(`LLM_PROVIDER is not set in .env, so the app assumes ${LLM_PROVIDER}. Set it to openai, anthropic or gemini.`);
  }
  if (viaShroud && SECRET_STORE === "env") {
    warnings.push("LLM traffic goes through Shroud, but lib/secrets.ts still reads .env. Finish Part 1 first.");
  }
  if (viaShroud && SHROUD_BILLING === "1claw" && !provider.billedModel) {
    warnings.push(
      `1Claw billing does not offer ${provider.label} models yet. Set LLM_PROVIDER to openai or anthropic, or set SHROUD_BILLING=own-key.`,
    );
  }
  if (stage > 0) {
    const raw = ["ELEVENLABS_API_KEY", ...Object.values(PROVIDERS).map((p) => p.keyName)];
    for (const name of raw) {
      if (process.env[name]) warnings.push(`${name} is still in .env. Delete that line and restart the dev server.`);
    }
  }

  const status: AppStatus = { stage, model: LLM_MODEL, agentConfigured, keys, warnings };
  return Response.json(status, { headers: { "Cache-Control": "no-store" } });
}
