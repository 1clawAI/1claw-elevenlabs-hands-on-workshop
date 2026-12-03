// Shared helpers for the lab scripts. They talk to 1Claw through the SDK,
// signed in as you (the 1Claw CLI login), and never print a secret value.

import { chmodSync, copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { createClient } from "@1claw/sdk";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const ENV_FILE = join(ROOT, ".env");
// Overridable so instructors can test the scripts without touching their own setup.
export const VAULT_NAME = process.env.LAB_VAULT_NAME || "elevenlabs-workshop";
export const AGENT_NAME = process.env.LAB_AGENT_NAME || "workshop-chatbot";
export const VOICE_KEY = "ELEVENLABS_API_KEY";

// Keep in step with lib/providers.ts. billedModel: the default when 1Claw bills
// the tokens; none means 1Claw billing takes no model from that provider.
export const PROVIDERS = {
  openai: { label: "OpenAI", key: "OPENAI_API_KEY", shroud: "openai", model: "gpt-4o-mini", billedModel: "gpt-4o-mini" },
  anthropic: { label: "Anthropic", key: "ANTHROPIC_API_KEY", shroud: "anthropic", model: "claude-opus-5-5", billedModel: "claude-sonnet-4-6" },
  gemini: { label: "Google Gemini", key: "GEMINI_API_KEY", shroud: "google", model: "gemini-3.5-flash-lite" },
};

/** "1claw" or "own-key" from a SHROUD_BILLING value. Same rule as lib/providers.ts. */
export const normBilling = (value) => (/^(1claw|token|billed)/i.test((value ?? "").trim()) ? "1claw" : "own-key");

/** Part 2: who pays for model tokens. --billing=... wins over SHROUD_BILLING in .env. */
export function billingMode(env) {
  const flag = [...flags].find((f) => f.startsWith("--billing="))?.split("=")[1];
  if (flag !== undefined && !/^(1claw|token|billed|own-key|own)$/i.test(flag)) {
    throw new LabError(`--billing=${flag} is not valid. Use --billing=1claw or --billing=own-key.`);
  }
  return normBilling(flag ?? env.SHROUD_BILLING);
}

/** The model the app will use, mirroring LLM_MODEL in lib/providers.ts. */
export function modelFor(providerId, env, mode) {
  const p = PROVIDERS[providerId];
  return env.LLM_MODEL || (mode === "1claw" && p.billedModel) || p.model;
}

/** Whether the org has 1Claw LLM Token Billing turned on. Undefined if it could not tell. */
export async function tokenBillingOn(client) {
  const res = await client.billing.llmTokenBilling();
  return res.data ? Boolean(res.data.enabled) : undefined;
}

export const flags = new Set(process.argv.slice(2));
export const DRY_RUN = flags.has("--dry-run");
export const YES = flags.has("--yes") || flags.has("-y");

// ── Output ───────────────────────────────────────────────────────────────────

const c = (code) => (s) => (process.stdout.isTTY ? `\x1b[${code}m${s}\x1b[0m` : s);
export const bold = c("1");
export const dim = c("2");
const red = c("31");
const green = c("32");
const yellow = c("33");
const cyan = c("36");

export const say = {
  title: (s) => console.log(`\n${bold(s)}${DRY_RUN ? yellow("  (dry run: nothing will change)") : ""}\n`),
  step: (s) => console.log(`\n${bold("▸")} ${s}`),
  cmd: (s) => console.log(dim(`  $ ${s}`)),
  ok: (s) => console.log(`  ${green("✓")} ${s}`),
  skip: (s) => console.log(`  ${dim("·")} ${dim(s)}`),
  warn: (s) => console.log(`  ${yellow("!")} ${s}`),
  fail: (s) => console.log(`  ${red("✗")} ${s}`),
  info: (s) => console.log(`  ${s}`),
  next: (s) => console.log(`\n${cyan("Next:")} ${s}\n`),
};

export class LabError extends Error {}

/** Runs a script body and turns LabError into a clean message and exit code. */
export async function main(fn) {
  try {
    await fn();
  } catch (err) {
    if (err instanceof LabError) {
      console.log(`\n${red("Stopped:")} ${err.message}\n`);
      process.exit(1);
    }
    throw err;
  }
}

/** Throws with context if an SDK call that returns nothing (204) failed. */
export function done(result, what) {
  if (result.error) {
    throw new LabError(`${what} failed (${result.meta?.status ?? "no response"}): ${result.error.message}`);
  }
}

/** Unwraps an SDK { data, error, meta } result or throws with context. */
export function must(result, what) {
  if (result.error || result.data === null) {
    throw new LabError(`${what} failed (${result.meta?.status ?? "no response"}): ${result.error?.message ?? "empty"}`);
  }
  return result.data;
}

/** Does `fn` unless this is a dry run. Shows the equivalent CLI command first. */
export async function act(command, fn) {
  if (command) say.cmd(command);
  if (DRY_RUN) {
    say.skip("dry run: skipped");
    return undefined;
  }
  return fn();
}

export async function confirm(question) {
  if (YES || DRY_RUN) return true;
  if (!process.stdin.isTTY) throw new LabError(`${question} Re-run with --yes to allow it.`);
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question(`  ${yellow("?")} ${question} [y/N] `)).trim().toLowerCase();
  rl.close();
  return answer === "y" || answer === "yes";
}

// ── 1Claw clients ────────────────────────────────────────────────────────────

/** A client signed in as you, using the token `1claw login` saved. */
export function humanClient() {
  const path = join(homedir(), ".config", "1claw", "config.json");
  if (!existsSync(path)) throw new LabError("You are not signed in to the 1Claw CLI. Run: 1claw login");
  const cfg = JSON.parse(readFileSync(path, "utf8"));
  const token = cfg.auth?.token;
  if (!token) throw new LabError("You are not signed in to the 1Claw CLI. Run: 1claw login");
  const expires = cfg.auth?.expiresAt ? Date.parse(cfg.auth.expiresAt) : NaN;
  if (Number.isFinite(expires) && expires < Date.now()) {
    throw new LabError("Your 1Claw CLI login has expired. Run: 1claw login");
  }
  return {
    client: createClient({ baseUrl: cfg.apiUrl || "https://api.1claw.co", token }),
    email: cfg.auth?.email,
    baseUrl: cfg.apiUrl || "https://api.1claw.co",
  };
}

/** A client signed in as the app's agent, from the values in .env. */
export function agentClient(env, baseUrl = "https://api.1claw.co") {
  return createClient({ baseUrl, agentId: env.ONECLAW_AGENT_ID, apiKey: env.ONECLAW_AGENT_API_KEY });
}

// ── .env ─────────────────────────────────────────────────────────────────────

export function readEnv() {
  if (!existsSync(ENV_FILE)) return { values: {}, lines: [] };
  const lines = readFileSync(ENV_FILE, "utf8").split("\n");
  const values = {};
  for (const line of lines) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if (/^(['"]).*\1$/.test(v)) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, "");
    values[m[1]] = v;
  }
  return { values, lines };
}

/** Rewrites .env: drops `remove` names, sets `set` names. Backs up first. Returns what changed. */
export function writeEnv({ set = {}, remove = [] }, note) {
  const { lines } = readEnv();
  if (existsSync(ENV_FILE)) copyFileSync(ENV_FILE, `${ENV_FILE}.backup`);
  const names = new Set([...remove, ...Object.keys(set)]);
  const removed = [];
  const kept = lines.filter((line) => {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/);
    if (m && names.has(m[1])) {
      if (remove.includes(m[1])) removed.push(m[1]);
      return false;
    }
    return true;
  });
  while (kept.length && kept.at(-1).trim() === "") kept.pop();
  const entries = Object.entries(set);
  if (entries.length) kept.push("", `# ${note}`, ...entries.map(([k, v]) => `${k}=${v}`));
  writeFileSync(ENV_FILE, `${kept.join("\n")}\n`);
  chmodSync(ENV_FILE, 0o600);
  return { removed: [...new Set(removed)], set: entries.map(([k]) => k) };
}

/** The provider from LLM_PROVIDER, or the one whose key is filled in. */
export function resolveProvider(env) {
  const asked = env.LLM_PROVIDER?.trim().toLowerCase();
  if (asked === "google") return "gemini";
  if (asked && PROVIDERS[asked]) return asked;
  if (asked) throw new LabError(`LLM_PROVIDER=${asked} is not one of: openai, anthropic, gemini.`);
  const found = Object.keys(PROVIDERS).find((id) => env[PROVIDERS[id].key]);
  if (found) return found;
  throw new LabError("No model provider found. Set LLM_PROVIDER in .env (openai, anthropic or gemini).");
}

// ── Code checkpoints ─────────────────────────────────────────────────────────

/** Which stage the code in lib/ is at: 0, 1 or 2. */
export function codeStage() {
  const secrets = readFileSync(join(ROOT, "lib", "secrets.ts"), "utf8");
  const llm = readFileSync(join(ROOT, "lib", "llm.ts"), "utf8");
  if (/LLM_ROUTE[^=]*=\s*"shroud"/.test(llm)) return 2;
  if (/SECRET_STORE[^=]*=\s*"vault"/.test(secrets)) return 1;
  return 0;
}

const LAYERS = ["solutions/part-0-start", "solutions/part-1-vault", "solutions/part-2-shroud"];

export function applyCheckpoint(stage) {
  for (const layer of LAYERS.slice(0, stage + 1)) {
    const from = join(ROOT, layer, "lib");
    for (const file of ["secrets.ts", "llm.ts"]) {
      const src = join(from, file);
      if (existsSync(src)) copyFileSync(src, join(ROOT, "lib", file));
    }
  }
}

// ── Lookups ──────────────────────────────────────────────────────────────────

export async function findVault(client, env) {
  const { vaults } = must(await client.vault.list(), "Listing vaults");
  if (env.ONECLAW_VAULT_ID) {
    const byId = vaults.find((v) => v.id === env.ONECLAW_VAULT_ID);
    if (byId) return byId;
  }
  return vaults.find((v) => v.name === VAULT_NAME);
}

export async function findAgent(client, env) {
  const { agents } = must(await client.agents.list(), "Listing agents");
  if (env.ONECLAW_AGENT_ID) {
    const byId = agents.find((a) => a.id === env.ONECLAW_AGENT_ID);
    if (byId) return byId;
  }
  return agents.find((a) => a.name === AGENT_NAME);
}

export async function secretPaths(client, vaultId) {
  const { secrets } = must(await client.secrets.list(vaultId), "Listing secrets");
  return new Set(secrets.map((s) => s.path));
}

export async function agentPolicies(client, vaultId, agentId) {
  const res = must(await client.access.listGrants(vaultId), "Listing policies");
  const all = res.policies ?? res;
  return all.filter((p) => p.principal_type === "agent" && p.principal_id === agentId);
}

/** True if a policy pattern covers a path. Supports * (one segment) and ** (any depth). */
export function covers(pattern, path) {
  const re = pattern
    .split("**")
    .map((part) => part.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join("[^/]*"))
    .join(".*");
  return new RegExp(`^${re}$`).test(path);
}
