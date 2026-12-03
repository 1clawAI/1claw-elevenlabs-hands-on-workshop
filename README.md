# 1Claw × ElevenLabs hands-on workshop

Darkclaw is a voice chat bot. Type to it, or press **Call Darkclaw** and talk: a model replies, and ElevenLabs reads the reply aloud in a German accent.

It starts with its API keys in a `.env` file. In about an hour you will:

1. **Move the keys into a 1Claw vault**, so they are no longer on disk.
2. **Put the model behind 1Claw Shroud**, so the app never holds the model key and every prompt is inspected. Shroud pays the provider with your key from the vault, or 1Claw bills you for the tokens and there is no model key at all.

## You need

- Node.js 20 or newer
- An [ElevenLabs API key](https://elevenlabs.io/app/settings/api-keys)
- One model key: [OpenAI](https://platform.openai.com/api-keys), [Anthropic](https://console.anthropic.com/settings/keys) or [Gemini](https://aistudio.google.com/apikey)
- A free [1Claw account](https://1claw.co/login) and the 1Claw CLI (`npm install -g @1claw/cli`, then `1claw login`)

## Run it

```bash
npm install
cp .env.example .env
```

Open `.env` and fill in two keys: ElevenLabs, and your model provider. Then:

```bash
npm run dev
```

Open <http://localhost:3000> and say hello. To talk instead of type, press **Call Darkclaw** and allow the microphone.

## Do the workshop

| Part | What you do | Time |
| --- | --- | --- |
| [0 · Setup](workshop/00-setup.md) | Run the bot with keys in `.env` | 10 min |
| [1 · Vault](workshop/01-vault.md) | Move the keys into a 1Claw vault | 20 min |
| [2 · Shroud](workshop/02-shroud.md) | Route the model through Shroud | 20 min |

The panel on the right of the app shows which stage you are at and where each key lives.

## Stuck?

Check where you are and what is wrong. It changes nothing and prints a fix for each problem:

```bash
npm run lab:check
```

Or let a script do a whole part for you. Each one shows the `1claw` command for every step as it goes, and is safe to run again:

```bash
npm run lab:1   # Part 1: vault, keys, agent, policies, .env and code
npm run lab:2   # Part 2 with your own model key, guardrails included (asks before deleting)
npm run lab:2 -- --billing=1claw   # Part 2 with 1Claw paying for model tokens: no model key at all
```

Add `-- --dry-run` to see what a script would do without changing anything. Before changing `.env`, the scripts save a copy as `.env.backup`.

To reset only the code to the start of a part, use `npm run solution -- 0`, `1` or `2`.

## Links

- [1Claw docs](https://docs.1claw.co)
- [1Claw for AI tools](https://1claw.co/for-ai)
