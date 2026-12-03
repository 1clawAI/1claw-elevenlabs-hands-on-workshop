# Workshop guide

| Part | What you do | Time |
| --- | --- | --- |
| [0 · Setup](00-setup.md) | Run the bot with keys in `.env` | 10 min |
| [1 · Vault](01-vault.md) | Move the keys into a 1Claw vault and read them as an agent | 20 min |
| [2 · Shroud](02-shroud.md) | Route model calls through Shroud so the app never holds the model key | 20 min |

Setup is in the [main README](../README.md).

If you get stuck: `npm run lab:check` says what is wrong, and `npm run lab:1` or `npm run lab:2` does that part for you.

## Provider names

The guide uses these placeholders. Pick your row once and use it throughout.

| You use | `LLM_PROVIDER` | `<MODEL_KEY>` | `<shroud-name>` |
| --- | --- | --- | --- |
| OpenAI | `openai` | `OPENAI_API_KEY` | `openai` |
| Anthropic | `anthropic` | `ANTHROPIC_API_KEY` | `anthropic` |
| Gemini | `gemini` | `GEMINI_API_KEY` | `google` |
