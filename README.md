# 1Claw × ElevenLabs hands-on workshop

Darkclaw is a voice chat bot. Type to it, or press **Call Darkclaw** and talk: a model replies, and ElevenLabs reads the reply aloud (in a German accent, by default).

It starts with its API keys in a `.env` file. In about an hour you will:

1. **Move the keys into a 1Claw vault**, so they are no longer on disk.
2. **Put the model behind 1Claw Shroud**, so the app never holds the model key and every prompt is inspected.

## You need

- Node.js 20 or newer
- An [ElevenLabs API key](https://elevenlabs.io/app/settings/api-keys)
- One model key: [OpenAI](https://platform.openai.com/api-keys), [Anthropic](https://console.anthropic.com/settings/keys) or [Gemini](https://aistudio.google.com/apikey)
- A free [1Claw account](https://1claw.co/login)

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

Jump to the finished code for any part:

```bash
npm run solution -- 0   # starting point
npm run solution -- 1   # end of Part 1
npm run solution -- 2   # end of Part 2
```

You still need to do that part's `1claw` commands from the guide.

## Links

- [1Claw docs](https://docs.1claw.co)
- [1Claw for AI tools](https://1claw.co/for-ai)
