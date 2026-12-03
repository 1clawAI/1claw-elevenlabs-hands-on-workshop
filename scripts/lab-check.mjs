#!/usr/bin/env node
// Read-only health check for the workshop: what stage you are at, what is
// wrong, and how to fix it. Changes nothing. Run it whenever you are stuck:
//   npm run lab:check

import { existsSync } from "node:fs";
import {
  agentClient,
  agentPolicies,
  bold,
  codeStage,
  covers,
  ENV_FILE,
  findAgent,
  findVault,
  humanClient,
  LabError,
  modelFor,
  normBilling,
  PROVIDERS,
  readEnv,
  resolveProvider,
  say,
  tokenBillingOn,
  VOICE_KEY,
} from "./lib/lab.mjs";

let problems = 0;
const fail = (msg, fix) => {
  problems++;
  say.fail(fix ? `${msg}\n      Fix: ${fix}` : msg);
};

const stage = codeStage();
const stageName = ["Part 0 (keys in .env)", "Part 1 (vault)", "Part 2 (vault + Shroud)"][stage];
console.log(`\n${bold("Workshop check")}  ·  your code is at ${bold(stageName)}`);

// ── .env ──
say.step(".env");
if (!existsSync(ENV_FILE)) {
  fail(".env does not exist", "cp .env.example .env, then fill it in");
  finish();
}
const { values: env } = readEnv();

let providerId;
try {
  providerId = resolveProvider(env);
  say.ok(`Model provider: ${PROVIDERS[providerId].label}`);
} catch (err) {
  fail(err instanceof LabError ? err.message : String(err), "set LLM_PROVIDER=openai, anthropic or gemini in .env");
  finish();
}
const provider = PROVIDERS[providerId];
const rawKeys = [VOICE_KEY, ...Object.values(PROVIDERS).map((p) => p.key)].filter((k) => env[k]);

if (stage === 0 && env.ONECLAW_AGENT_API_KEY && !env[VOICE_KEY]) {
  fail("Your .env is set up for Part 1, but the code is at the starting point", "npm run solution -- 1, then restart the dev server");
  finish();
}

if (stage === 0) {
  for (const key of [VOICE_KEY, provider.key]) {
    if (env[key]) say.ok(`${key} is set`);
    else fail(`${key} is empty`, `paste your key into .env as ${key}=...`);
  }
  if (env.LLM_PROVIDER === undefined) say.warn("LLM_PROVIDER is not set. Set it now: Part 1 needs it once the keys leave .env.");
  finish("Part 0 looks good. Next: workshop/01-vault.md (or npm run lab:1).");
}

for (const name of ["ONECLAW_VAULT_ID", "ONECLAW_AGENT_ID", "ONECLAW_AGENT_API_KEY"]) {
  if (env[name]) say.ok(`${name} is set`);
  else fail(`${name} is empty`, "see workshop/01-vault.md step 5, or run npm run lab:1");
}
if (!env.LLM_PROVIDER) fail("LLM_PROVIDER is not set", `add LLM_PROVIDER=${providerId} to .env`);
for (const key of rawKeys) fail(`${key} is still in .env`, "delete that line, then restart the dev server");
if (!env.ONECLAW_VAULT_ID || !env.ONECLAW_AGENT_ID || !env.ONECLAW_AGENT_API_KEY) finish();

// ── 1Claw, as you ──
say.step("1Claw (signed in as you)");
let client;
let baseUrl;
try {
  ({ client, baseUrl } = humanClient());
  say.ok("CLI login is valid");
} catch (err) {
  fail(err.message);
  finish();
}

const vault = await findVault(client, env).catch(() => undefined);
if (vault?.id === env.ONECLAW_VAULT_ID) say.ok(`Vault found: ${vault.name}`);
else fail(`No vault with ID ${env.ONECLAW_VAULT_ID}`, "copy the right ID from: 1claw vault list");

const agent = await findAgent(client, env).catch(() => undefined);
if (agent?.id === env.ONECLAW_AGENT_ID) say.ok(`Agent found: ${agent.name}`);
else fail(`No agent with ID ${env.ONECLAW_AGENT_ID}`, "copy the right ID from: 1claw agent list");
if (vault?.id !== env.ONECLAW_VAULT_ID || agent?.id !== env.ONECLAW_AGENT_ID) finish();

const policies = await agentPolicies(client, vault.id, agent.id);
const allowed = (perm, path) => policies.some((p) => p.permissions.includes(perm) && covers(p.secret_path_pattern, path));
const shroudPath = `providers/${provider.shroud}/api-key`;
const billing = normBilling(env.SHROUD_BILLING);
const needs =
  stage === 1
    ? [[VOICE_KEY, "read"], [provider.key, "read"]]
    : billing === "1claw"
      ? [[VOICE_KEY, "read"]]
      : [[VOICE_KEY, "read"], [shroudPath, "use"]];
for (const [path, perm] of needs) {
  if (allowed(perm, path)) say.ok(`Policy: agent may ${perm} ${path}`);
  else
    fail(
      `The agent has no "${perm}" policy on ${path}`,
      `1claw policy create --vault ${vault.id} --principal-type agent --principal-id ${agent.id} --path "${perm === "use" ? `providers/${provider.shroud}/*` : path}" --permissions ${perm}`,
    );
}
if (stage === 2) {
  if (agent.shroud_enabled) say.ok("Shroud is on for the agent");
  else fail("Shroud is off for the agent", `1claw agent update ${agent.id} --shroud true`);
  const billingOn = await tokenBillingOn(client).catch(() => undefined);
  if (billing === "1claw") {
    say.ok(`Billing: 1Claw pays for model tokens (model ${modelFor(providerId, env, billing)})`);
    if (billingOn === false)
      fail("SHROUD_BILLING=1claw, but LLM Token Billing is off for your org", "turn it on in the dashboard (Settings → Billing), or set SHROUD_BILLING=own-key");
    if (!provider.billedModel)
      fail(`1Claw billing does not offer ${provider.label} models yet`, "set LLM_PROVIDER=openai or anthropic, or SHROUD_BILLING=own-key");
  } else {
    say.ok("Billing: Shroud uses your own key from the vault");
    if (billingOn)
      say.warn("Your org has LLM Token Billing on. When we tested, Shroud then ignored the vault key. If replies fail, set SHROUD_BILLING=1claw.");
  }
  if (allowed("read", provider.key)) say.warn(`The agent can still read ${provider.key}. Lab 2 step 3 removes that policy.`);
}

// ── 1Claw, as the app's agent ──
say.step("1Claw (signed in as the app's agent)");
const as = agentClient(env, baseUrl);
const readable = stage === 1 ? [VOICE_KEY, provider.key] : [VOICE_KEY];
for (const key of readable) {
  const res = await as.secrets.get(vault.id, key);
  if (res.data) say.ok(`The agent can read ${key}`);
  else if (res.meta?.status === 401)
    fail("The agent could not sign in", "ONECLAW_AGENT_API_KEY is wrong or was replaced. Run npm run lab:1 to issue a new one");
  else if (res.meta?.status === 404) fail(`${key} is not in the vault`, `1claw secret set ${key} --vault ${vault.id}`);
  else fail(`The agent could not read ${key} (${res.meta?.status}): ${res.error?.message}`);
}

// ── Running app ──
say.step("Dev server");
try {
  const res = await fetch("http://localhost:3000/api/status", { signal: AbortSignal.timeout(3000) });
  const status = await res.json();
  if (status.stage === stage) say.ok(`Running, and showing Stage ${status.stage}`);
  else fail(`Running, but showing Stage ${status.stage} while your code is at Stage ${stage}`, "restart it: Ctrl+C, then npm run dev");
  for (const w of status.warnings ?? []) say.warn(w);
} catch {
  say.skip("Not running on http://localhost:3000 (start it with npm run dev)");
}

finish(
  stage === 1
    ? "Part 1 looks good. Next: workshop/02-shroud.md (or npm run lab:2)."
    : "Part 2 looks good. You've finished the workshop.",
);

function finish(success) {
  if (problems) console.log(`\n${bold(`${problems} problem${problems > 1 ? "s" : ""} found.`)} Fix the first one, then run npm run lab:check again.\n`);
  else if (success) console.log(`\n${bold("All good.")} ${success}\n`);
  process.exit(problems ? 1 : 0);
}
