# Part 1 · Move the keys into a 1Claw vault

**Time:** 20 minutes. **Goal:** no provider key on disk. The app signs in to 1Claw as an agent and reads the two keys at runtime.

You change one file: `lib/secrets.ts`.

> **Stuck?** `npm run lab:check` tells you what is wrong and how to fix it. `npm run lab:1` does this whole part for you, and is safe to run after doing some steps by hand.

## 1. Install the CLI and sign in

```bash
npm install -g @1claw/cli
1claw login
```

`1claw login` opens the browser. (Homebrew also works: `brew install 1clawAI/tap/oneclaw`.)

## 2. Create a vault

```bash
1claw vault create elevenlabs-workshop
```

The CLI prints `Vault created: elevenlabs-workshop (<vault-id>)`. Save the ID in your terminal so the next commands can use it:

```bash
VAULT=<vault-id>
```

Keep this terminal open for the rest of the part. If you open a new one, set `VAULT` again.

## 3. Import the `.env` file

Preview first. It lists each variable and its vault path, with the value masked:

```bash
1claw import .env --dry-run --vault $VAULT
```

You should see three rows: `ELEVENLABS_API_KEY`, your model key (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY` or `GEMINI_API_KEY`) and `LLM_PROVIDER`. Each is stored at a path equal to its name. `LLM_PROVIDER` is a setting, not a secret; importing it is harmless.

**Watch for empty lines.** A row whose preview is only `****` is an empty line such as `OPENAI_API_KEY=`. The import would store it as a blank secret. Comment that line out in `.env` (put `#` in front) and preview again.

Now do it for real:

```bash
1claw import .env --vault $VAULT
1claw secret list --vault $VAULT
```

Both keys are now encrypted in the vault.

Below, `<MODEL_KEY>` means your model key's name. See the [provider table](README.md#provider-names).

## 4. Give the app its own identity

A person signed in to import the keys. The app should not use that person's access. Register an agent for it:

```bash
1claw agent create workshop-chatbot
```

It prints an API key that starts with `ocv_`. **The key is shown once.** Copy it somewhere safe now (you paste it into `.env` in step 5). If you lose it, run `npm run lab:1`, which issues the agent a new one.

The CLI does not print the agent's ID. Find it in the agent list (the `"id"` just above `"name": "workshop-chatbot"`) and save it:

```bash
1claw agent list
AGENT=<agent-id>
```

A new agent can read nothing. Grant it read access to exactly the two paths it needs:

```bash
1claw policy create --vault $VAULT --principal-type agent --principal-id $AGENT \
  --path ELEVENLABS_API_KEY --permissions read

1claw policy create --vault $VAULT --principal-type agent --principal-id $AGENT \
  --path <MODEL_KEY> --permissions read
```

## 5. Take the keys out of `.env`

Open `.env`. **Delete** the `ELEVENLABS_API_KEY` line and your model key line. **Keep** `LLM_PROVIDER`: with the keys gone, it is how the app knows which provider to use. Then fill in:

```bash
ONECLAW_VAULT_ID=<vault-id>
ONECLAW_AGENT_ID=<agent-id>
ONECLAW_AGENT_API_KEY=ocv_...
```

## 6. Point the app at the vault

`@1claw/sdk` is already in `package.json`. Replace the contents of `lib/secrets.ts` with:

```ts
import { createClient } from "@1claw/sdk";
import type { LlmKeyName } from "./providers";

export type SecretName = "ELEVENLABS_API_KEY" | LlmKeyName;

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
const vaultPath = (name: SecretName): string => name;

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

  const { data, error, meta } = await v.client.secrets.get(v.vaultId, vaultPath(name));
  if (error || !data) {
    throw new SecretError(
      name,
      `1Claw refused ${vaultPath(name)} (${meta?.status ?? "no response"}): ${error?.message ?? "empty response"}`,
    );
  }

  cache.set(name, { value: data.value, expires: Date.now() + CACHE_TTL_MS });
  return data.value;
}
```

Short on time? `npm run solution -- 1` writes this file for you.

## 7. Restart and check

Stop the dev server, run `npm run dev` again, and reload the page.

- The panel says **Stage 1 / 2** and both keys read **1Claw vault**.
- If a **Fix** line appears, a raw key is still in `.env`. Delete it and restart.
- Send a message. It works exactly as before.
- Run `npm run lab:check`. Every line should be a green tick.

## 8. See what you gained

**An audit trail.** Every read is recorded with the agent that made it:

```bash
1claw audit list --vault $VAULT --action secret.read
```

**A kill switch that does not touch the provider key.** List the policies, delete the ElevenLabs one, and restart the dev server (the app caches values for five minutes):

```bash
1claw policy list --vault $VAULT
1claw policy delete <policy-id> --vault $VAULT
```

The bot still answers in text, and the voice request is now refused by 1Claw (a red notice in the chat). The ElevenLabs key itself was never rotated. Re-create the policy from step 4 to restore the voice.

## What is still in `.env`

One credential: the agent key. Compared with what was there before, it:

- can read two paths in one vault, and nothing else
- can be revoked or given an expiry (`1claw agent create --api-key-expires-at 30d`) without touching ElevenLabs or your model provider
- leaves an audit record every time it is used

## What is still exposed

The app still fetches both raw keys into memory, and every prompt still goes straight to the model provider with nothing inspecting it. Part 2 fixes that for the model.

**Free plan note:** the free plan covers this workshop (1 vault, 1 agent, 10 secrets) and includes 100 API calls a month. The cache in `getSecret()` keeps a session to a handful of calls.

Next: [Part 2 · Put the model traffic behind Shroud](02-shroud.md)
