#!/usr/bin/env node
// Lab 1 catch-up: does every step of workshop/01-vault.md for you.
//   npm run lab:1              do it
//   npm run lab:1 -- --dry-run show what it would do
// Safe to re-run: it finds the vault, agent and policies you already made.

import {
  act,
  agentClient,
  agentPolicies,
  applyCheckpoint,
  AGENT_NAME,
  bold,
  codeStage,
  covers,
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
  VAULT_NAME,
  VOICE_KEY,
  writeEnv,
} from "./lib/lab.mjs";

await main(async () => {
  say.title("Lab 1 · Move the keys into a 1Claw vault");

  // 1. Signed in?
  say.step("Check your 1Claw CLI login");
  const { client, email, baseUrl } = humanClient();
  say.ok(`Signed in as ${email ?? "you"}`);

  const { values: env } = readEnv();
  const provider = PROVIDERS[resolveProvider(env)];
  const keys = [VOICE_KEY, provider.key];
  say.ok(`Model provider: ${provider.label}`);

  // 2. Vault
  say.step(`Vault "${VAULT_NAME}"`);
  let vault = await findVault(client, env);
  if (vault) {
    say.skip(`Already exists: ${vault.id}`);
  } else {
    vault = await act(`1claw vault create ${VAULT_NAME}`, async () =>
      must(await client.vault.create({ name: VAULT_NAME, description: "1Claw x ElevenLabs workshop" }), "Creating the vault"),
    );
    if (vault) say.ok(`Created: ${vault.id}`);
  }
  const vaultId = vault?.id ?? "<new-vault-id>";

  // 3. Keys into the vault (only the two the app needs, only non-empty ones)
  say.step("Store the keys in the vault");
  const stored = vault ? await secretPaths(client, vault.id) : new Set();
  for (const key of keys) {
    if (stored.has(key)) {
      say.skip(`${key} is already in the vault`);
      continue;
    }
    const value = env[key];
    if (!value) {
      throw new LabError(`${key} is not in the vault and not in .env. Add it to .env and run this again.`);
    }
    await act(`1claw secret set ${key} --vault ${vaultId} --stdin   (value read from .env)`, async () => {
      must(await client.secrets.set(vault.id, key, value, { type: "api_key" }), `Storing ${key}`);
      say.ok(`Stored ${key} (${value.length} characters)`);
    });
  }

  // 4. Agent: the app's own identity
  say.step(`Agent "${AGENT_NAME}"`);
  let agent = await findAgent(client, env);
  let agentKey = env.ONECLAW_AGENT_API_KEY && agent && env.ONECLAW_AGENT_ID === agent.id ? env.ONECLAW_AGENT_API_KEY : "";
  if (agent && agentKey) {
    say.skip(`Already exists and its key is in .env: ${agent.id}`);
  } else if (agent) {
    say.warn("The agent exists but its key is not in .env (keys are shown only once). Issuing a new one.");
    agentKey = await act(`(no CLI command for this: the script calls the 1Claw API to rotate the agent key)`, async () => {
      return must(await client.agents.rotateKey(agent.id), "Issuing a new agent key").api_key;
    });
    if (agentKey) say.ok("New key issued. The old one no longer works.");
  } else {
    const created = await act(`1claw agent create ${AGENT_NAME}`, async () =>
      must(await client.agents.create({ name: AGENT_NAME, description: "1Claw x ElevenLabs workshop chat bot" }), "Creating the agent"),
    );
    if (created) {
      agent = created.agent;
      agentKey = created.api_key;
      say.ok(`Created: ${agent.id}`);
    }
  }
  const agentId = agent?.id ?? "<new-agent-id>";

  // 5. Policies: read access to exactly the two paths
  say.step("Grant the agent read access to the two keys");
  const policies = vault && agent ? await agentPolicies(client, vault.id, agent.id) : [];
  for (const key of keys) {
    const has = policies.some((p) => p.permissions.includes("read") && covers(p.secret_path_pattern, key));
    if (has) {
      say.skip(`Already allowed: read ${key}`);
      continue;
    }
    await act(
      `1claw policy create --vault ${vaultId} --principal-type agent --principal-id ${agentId} --path ${key} --permissions read`,
      async () => {
        must(await client.access.grantAgent(vault.id, agent.id, ["read"], { secretPathPattern: key }), `Granting read on ${key}`);
        say.ok(`Allowed: read ${key}`);
      },
    );
  }

  // 6. .env: keys out, agent identity in
  say.step("Update .env");
  const rawKeys = [VOICE_KEY, ...Object.values(PROVIDERS).map((p) => p.key)];
  await act("edit .env   (a copy is saved as .env.backup)", async () => {
    const changed = writeEnv(
      {
        remove: rawKeys,
        set: {
          LLM_PROVIDER: env.LLM_PROVIDER || Object.keys(PROVIDERS).find((id) => PROVIDERS[id] === provider),
          ONECLAW_VAULT_ID: vault.id,
          ONECLAW_AGENT_ID: agent.id,
          ONECLAW_AGENT_API_KEY: agentKey,
        },
      },
      "Lab 1: the app's 1Claw identity. The provider keys live in the vault now.",
    );
    say.ok(`Removed: ${changed.removed.join(", ") || "nothing"}`);
    say.ok(`Set: ${changed.set.join(", ")} (the agent key is not shown)`);
  });

  // 7. Code
  say.step("Point the app at the vault (lib/secrets.ts)");
  if (codeStage() >= 1) {
    say.skip("The code already reads from the vault");
  } else {
    await act("npm run solution -- 1", async () => {
      applyCheckpoint(1);
      say.ok("Applied checkpoint 1");
    });
  }

  // 8. Prove the agent can read both keys
  say.step("Check: sign in as the agent and read both keys");
  if (DRY_RUN) {
    say.skip("dry run: skipped");
  } else {
    const as = agentClient({ ONECLAW_AGENT_ID: agent.id, ONECLAW_AGENT_API_KEY: agentKey }, baseUrl);
    for (const key of keys) {
      const res = await as.secrets.get(vault.id, key);
      if (res.error || !res.data) throw new LabError(`The agent could not read ${key} (${res.meta?.status}): ${res.error?.message}`);
      say.ok(`The agent can read ${key} (${res.data.value.length} characters)`);
    }
  }

  if (DRY_RUN) {
    console.log(`\n${bold("Dry run finished.")} Run it without --dry-run to do these steps.\n`);
    return;
  }
  console.log(`\n${bold("Lab 1 done.")}`);
  say.next("restart the dev server (Ctrl+C, then npm run dev) and reload the page. The panel should say Stage 1 / 2.");
});
