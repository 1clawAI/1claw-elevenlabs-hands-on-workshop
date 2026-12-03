# 1Claw × ElevenLabs hands-on workshop

A small voice chat bot (Next.js). It thinks with OpenAI and speaks with ElevenLabs. It starts with both API keys in a `.env` file, and the workshop moves them into a 1Claw vault, then puts the model traffic behind 1Claw Shroud.

```bash
npm install
cp .env.example .env    # add your ElevenLabs and OpenAI keys
npm run dev             # http://localhost:3000
```

Then follow [workshop/README.md](workshop/README.md).

## Layout

| Path | Purpose |
| --- | --- |
| `lib/secrets.ts` | The only place a provider key is read. Part 1 rewrites it. |
| `lib/llm.ts` | The model call. Part 2 points it at Shroud. |
| `lib/voice.ts` | ElevenLabs text-to-speech. |
| `app/api/` | `chat` (streams the reply), `speak` (returns MP3), `status` (where each key lives, never its value) |
| `app/components/` | The chat and the key-status panel |
| `solutions/` | Checkpoint files for each part: `npm run solution -- <0\|1\|2>` |
| `workshop/` | The step-by-step guide |
