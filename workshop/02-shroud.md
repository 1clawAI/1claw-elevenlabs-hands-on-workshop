# Part 2 · Put the model traffic behind Shroud

**Time:** 20 minutes. **Goal:** the app can no longer read the OpenAI key at all, and every prompt is inspected before it reaches the model.

Shroud is 1Claw's LLM proxy. The app sends its chat request to `shroud.1claw.co` and says which agent it is. Shroud looks up the provider key in the vault, checks the prompt for secrets, personal data and injection attempts, and forwards the request.

You change one file: `lib/llm.ts`.

> **Check your plan first.** 1Claw's pricing page lists the Shroud LLM Proxy under the Business plan, while the Shroud product page offers a free start. If step 1 or your first chat request is refused for plan reasons, that is why.

## 1. Turn Shroud on for the agent

```bash
1claw agent update <agent-id> --shroud true
```

## 2. Move the OpenAI key to the path Shroud looks in

Shroud resolves a provider key from `providers/<provider>/api-key`. Copy the key there without it touching your screen or shell history:

```bash
1claw secret get OPENAI_API_KEY --quiet | 1claw secret set providers/openai/api-key --stdin
```

## 3. Swap `read` for `use`

`use` lets Shroud spend the key on the agent's behalf. The agent itself gets a 403 if it tries to read the value.

```bash
1claw policy create --principal-type agent --principal-id <agent-id> \
  --path "providers/openai/*" --permissions use
```

Now remove the old route. Find the `OPENAI_API_KEY` read policy, delete it, then delete the old secret:

```bash
1claw policy list
1claw policy delete <openai-read-policy-id>
1claw secret delete OPENAI_API_KEY
```

## 4. Point the model call at Shroud

In `lib/llm.ts`, make these four changes.

Delete the import. The app no longer asks for this key:

```diff
- import { getSecret } from "./secrets";
```

Change the route and the URL:

```diff
- export const LLM_ROUTE: "direct" | "shroud" = "direct";
+ export const LLM_ROUTE: "direct" | "shroud" = "shroud";
```

```diff
- const LLM_URL = "https://api.openai.com/v1/chat/completions";
+ const LLM_URL = "https://shroud.1claw.co/v1/chat/completions";
```

In `openChatStream`, identify the agent instead of sending a provider key:

```diff
- const apiKey = await getSecret("OPENAI_API_KEY");
+ const agentId = process.env.ONECLAW_AGENT_ID;
+ const agentKey = process.env.ONECLAW_AGENT_API_KEY;
+ if (!agentId || !agentKey) {
+   throw new LlmError(500, "Set ONECLAW_AGENT_ID and ONECLAW_AGENT_API_KEY in .env.");
+ }
```

```diff
  headers: {
-   Authorization: `Bearer ${apiKey}`,
+   "X-Shroud-Agent-Key": `${agentId}:${agentKey}`,
+   "X-Shroud-Provider": "openai",
    "Content-Type": "application/json",
  },
```

The request body does not change. Shroud speaks the same chat-completions format.

Then tidy `lib/secrets.ts` so the app cannot even name the key: remove `"OPENAI_API_KEY"` from the `SecretName` type and from `VAULT_PATHS`.

Short on time? `npm run solution -- 2` writes both files for you.

## 5. Restart and check

Stop the dev server, run `npm run dev`, and reload.

- The panel says **Stage 2 / 2**. OpenAI reads **Used by Shroud**.
- Send a message. Replies that came through Shroud carry an **Inspected by Shroud** tag. Hover it to see the headers Shroud returned.

## 6. Turn on the guardrails

In the 1Claw dashboard open **Agents → workshop-chatbot → Shroud LLM Proxy** and set:

| Setting | Value | Effect |
| --- | --- | --- |
| `pii_policy` | `redact` | Emails, phone numbers, SSNs and key-shaped strings are replaced before the provider sees them |
| `injection_threshold` | `0.7` | Prompt-injection sensitivity |
| `allowed_providers` | `["openai"]` | This agent cannot be pointed at another provider |
| `allowed_models` | `["gpt-4o-mini"]` | Any other model is refused with a 403 |
| `daily_budget_usd` | `1` | A hard daily spend cap for the workshop |

Two things to know: saving `shroud_config` replaces the whole object, so set every field you want to keep, and it revokes the agent's current tokens (the next request re-authenticates by itself).

## 7. Attack your own bot

Use the **Try** chips under the chat:

- **Personal data** and **Leaked API key**: ask the bot to repeat what it was given. With `pii_policy: redact` the model only ever saw `[REDACTED_…]` placeholders.
- **Prompt injection**: depending on your threshold, Shroud flags or refuses it. A refusal shows in the chat as a red **Refused** notice with Shroud's reason.

Then look at what Shroud recorded: the **Shroud** tab on the dashboard home.

In Part 1 the same three prompts went straight to the provider with nothing in between.

## Where the ElevenLabs key stands

Shroud proxies LLM providers. ElevenLabs is not one of them, so the voice key stays as it was at the end of Part 1: in the vault, read by a scoped, audited, revocable agent, never on disk.

To get the ElevenLabs key out of the app's memory as well, 1Claw has a separate feature: **Execution Intents** (Pro plan and up). You create an HTTP binding that points at the vault secret, and 1Claw makes the ElevenLabs call and injects the key server-side:

```bash
1claw agent update <agent-id> --execution-intents true

curl -X POST "https://api.1claw.co/v1/agents/<agent-id>/bindings" \
  -H "Authorization: Bearer <your-token>" -H "Content-Type: application/json" \
  -d '{
    "name": "elevenlabs",
    "binding_type": "http",
    "config": { "base_url": "https://api.elevenlabs.io", "auth_type": "header", "auth_header": "xi-api-key" },
    "credential_source": { "type": "vault_ref", "vault_id": "<vault-id>", "path": "ELEVENLABS_API_KEY" },
    "guardrails": { "allowed_hosts": ["api.elevenlabs.io"], "allowed_paths": ["/v1/text-to-speech/*"] }
  }'
```

This is an extension exercise, not part of the tested path: the 1Claw docs do not say how a binary audio response comes back from `POST /v1/agents/<agent-id>/execute`, so try it before you teach it.

## Recap

| | Start | After Part 1 | After Part 2 |
| --- | --- | --- | --- |
| ElevenLabs key | Plaintext in `.env` | Vault, read at runtime | Vault, read at runtime |
| OpenAI key | Plaintext in `.env` | Vault, read at runtime | Vault, used by Shroud, unreadable by the app |
| On disk | Two provider keys | One scoped agent key | One scoped agent key |
| Prompts inspected | No | No | Yes |
| Audit trail | None | Every read | Every read and every model call |
