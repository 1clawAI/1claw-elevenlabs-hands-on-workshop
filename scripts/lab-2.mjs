#!/usr/bin/env node
// Lab 2 catch-up: does every step of workshop/02-shroud.md for you.
//   npm run lab:2              do it (asks before deleting anything)
//   npm run lab:2 -- --dry-run show what it would do
//   npm run lab:2 -- --yes     don't ask
// Safe to re-run. Needs Lab 1 done first (run npm run lab:1 if not).

import {
  act,
  agentClient,
  agentPolicies,
  applyCheckpoint,
  bold,
  codeStage,
  confirm,
  covers,
  done,
  DRY_RUN,
  findAgent,
  findVault,
  humanClient,
  LabError,
  main,
  must,
  PROVIDERS,
  readEnv,
  resolveProvider,
  say,
  secretPaths,
} from "./lib/lab.mjs";

let pingFailed = false;

await main(async () => {
  say.title("Lab 2 · Put the model traffic behind Shroud");

  say.step("Check Lab 1 is done");
  const { client, baseUrl } = humanClient();
  const { values: env } = readEnv();
  if (!env.ONECLAW_VAULT_ID || !env.ONECLAW_AGENT_ID || !env.ONECLAW_AGENT_API_KEY) {
    throw new LabError("The ONECLAW_* values are missing from .env. Finish Lab 1 first: npm run lab:1");
  }
  const vault = await findVault(client, env);
  const agent = await findAgent(client, env);
  if (!vault || vault.id !== env.ONECLAW_VAULT_ID) throw new LabError("The vault in .env was not found. Run: npm run lab:1");
  if (!agent || agent.id !== env.ONECLAW_AGENT_ID) throw new LabError("The agent in .env was not found. Run: npm run lab:1");
  const providerId = resolveProvider(env);
  const provider = PROVIDERS[providerId];
  const shroudPath = `providers/${provider.shroud}/api-key`;
  say.ok(`Vault ${vault.id}, agent ${agent.id}, provider ${provider.label}`);

  // 1. Shroud on
  say.step("Turn Shroud on for the agent");
  if (agent.shroud_enabled) {
    say.skip("Already on");
  } else {
    await act(`1claw agent update ${agent.id} --shroud true`, async () => {
      must(await client.agents.update(agent.id, { shroud_enabled: true }), "Enabling Shroud");
      say.ok("Shroud is on");
    });
  }

  // 2. Key to the path Shroud reads
  say.step(`Copy the model key to ${shroudPath}`);
  const paths = await secretPaths(client, vault.id);
  if (paths.has(shroudPath)) {
    say.skip("Already there");
  } else if (!paths.has(provider.key)) {
    throw new LabError(`Neither ${shroudPath} nor ${provider.key} is in the vault. Run npm run lab:1 first.`);
  } else {
    await act(`1claw secret get ${provider.key} --quiet | 1claw secret set ${shroudPath} --stdin`, async () => {
      const { value } = must(await client.secrets.get(vault.id, provider.key), `Reading ${provider.key}`);
      must(await client.secrets.set(vault.id, shroudPath, value, { type: "api_key" }), `Storing ${shroudPath}`);
      say.ok(`Copied (${value.length} characters)`);
    });
  }

  // 3. use, not read
  say.step(`Let Shroud use the key: grant "use" on providers/${provider.shroud}/*`);
  const pattern = `providers/${provider.shroud}/*`;
  let policies = await agentPolicies(client, vault.id, agent.id);
  if (policies.some((p) => p.permissions.includes("use") && covers(p.secret_path_pattern, shroudPath))) {
    say.skip("Already allowed");
  } else {
    await act(
      `1claw policy create --vault ${vault.id} --principal-type agent --principal-id ${agent.id} --path "${pattern}" --permissions use`,
      async () => {
        must(await client.access.grantAgent(vault.id, agent.id, ["use"], { secretPathPattern: pattern }), "Granting use");
        say.ok(`Allowed: use ${pattern}`);
      },
    );
  }

  // 4. Close the old route
  say.step(`Remove the old route to ${provider.key}`);
  policies = await agentPolicies(client, vault.id, agent.id);
  const oldReads = policies.filter((p) => p.secret_path_pattern === provider.key && p.permissions.includes("read"));
  const oldSecret = (await secretPaths(client, vault.id)).has(provider.key);
  if (!oldReads.length && !oldSecret) {
    say.skip("Already removed");
  } else if (await confirm(`Delete the agent's read policy on ${provider.key} and the old ${provider.key} secret?`)) {
    for (const p of oldReads) {
      await act(`1claw policy delete ${p.id} --vault ${vault.id}`, async () => {
        done(await client.access.revoke(vault.id, p.id), "Deleting the read policy");
        say.ok(`Deleted policy ${p.id}`);
      });
    }
    if (oldSecret) {
      await act(`1claw secret delete ${provider.key} --vault ${vault.id}`, async () => {
        done(await client.secrets.delete(vault.id, provider.key), `Deleting ${provider.key}`);
        say.ok(`Deleted secret ${provider.key}`);
      });
    }
  } else {
    say.warn("Left in place. The app still works, but the agent can still read the raw model key.");
  }

  // 5. Code
  say.step("Point the model calls at Shroud (lib/llm.ts, lib/secrets.ts)");
  if (codeStage() >= 2) {
    say.skip("The code already uses Shroud");
  } else {
    await act("npm run solution -- 2", async () => {
      applyCheckpoint(2);
      say.ok("Applied checkpoint 2");
    });
  }

  // 6. Prove it
  say.step("Check: the agent can no longer read the model key, but Shroud can use it");
  if (DRY_RUN) {
    say.skip("dry run: skipped");
  } else {
    const as = agentClient(env, baseUrl);
    const read = await as.secrets.get(vault.id, shroudPath);
    if (read.data) say.warn(`The agent can still read ${shroudPath}. Check its policies for a read grant on that path.`);
    else say.ok(`The agent cannot read ${shroudPath} (${read.meta?.status})`);

    const res = await shroudPing(providerId, env);
    if (res.ok) say.ok(`Shroud answered with ${provider.label} (${res.status})`);
    else {
      say.warn(`Shroud returned ${res.status}: ${res.message}`);
      if (res.viaStripe) {
        say.info(
          "  This org has 1Claw LLM Token Billing on, so Shroud sent the request through Stripe's AI gateway\n" +
            "    instead of using the key in your vault, and that gateway rejected the model. Use a fresh 1Claw\n" +
            "    account for the workshop, or turn LLM Token Billing off for this org.",
        );
      }
      pingFailed = true;
    }
  }

  if (DRY_RUN) {
    console.log(`\n${bold("Dry run finished.")} Run it without --dry-run to do these steps.\n`);
    return;
  }
  if (pingFailed) {
    console.log(`\n${bold("Lab 2 set up, but Shroud did not answer.")} See the message above, then run npm run lab:check.\n`);
    return;
  }
  console.log(`\n${bold("Lab 2 done.")}`);
  say.next("restart the dev server (Ctrl+C, then npm run dev) and reload the page. The panel should say Stage 2 / 2.");
});

/** One tiny request through Shroud as the agent. */
async function shroudPing(providerId, env) {
  const provider = PROVIDERS[providerId];
  const model =
    env.LLM_MODEL || { openai: "gpt-4o-mini", anthropic: "claude-opus-5-5", gemini: "gemini-3.5-flash-lite" }[providerId];
  const headers = {
    "X-Shroud-Agent-Key": `${env.ONECLAW_AGENT_ID}:${env.ONECLAW_AGENT_API_KEY}`,
    "X-Shroud-Provider": provider.shroud,
    "Content-Type": "application/json",
  };
  const anthropic = providerId === "anthropic";
  const res = await fetch(`https://shroud.1claw.co/v1/${anthropic ? "messages" : "chat/completions"}`, {
    method: "POST",
    headers: anthropic ? { ...headers, "anthropic-version": "2023-06-01" } : headers,
    body: JSON.stringify({ model, max_tokens: 200, messages: [{ role: "user", content: "Say OK." }] }),
  });
  const text = await res.text().catch(() => "");
  let message = text.slice(0, 200);
  try {
    const j = JSON.parse(text);
    message = j?.error?.message ?? j?.detail ?? j?.message ?? message;
  } catch {
    // not JSON
  }
  const viaStripe = /stripe\.com/.test(res.headers.get("reporting-endpoints") ?? "");
  return { ok: res.ok, status: res.status, message, viaStripe };
}
