# 1Claw × ElevenLabs hands-on workshop

You start with a working voice chat bot whose API keys sit in a `.env` file. In about an hour you move them into a 1Claw vault, then put the model traffic behind 1Claw Shroud.

| Part | What you do | Time |
| --- | --- | --- |
| [0 · Setup](00-setup.md) | Run the bot with keys in `.env` | 10 min |
| [1 · Vault](01-vault.md) | Import the keys into a 1Claw vault and read them as an agent | 20 min |
| [2 · Shroud](02-shroud.md) | Route model calls through Shroud so the app never holds the OpenAI key | 20 min |

The panel on the right of the app always shows which stage your code is at and where each key lives.

## Checkpoints

If you fall behind, jump to any stage. This overwrites `lib/secrets.ts` and `lib/llm.ts`:

```bash
npm run solution -- 0   # starting point
npm run solution -- 1   # end of Part 1
npm run solution -- 2   # end of Part 2
```

The code is only half of each part. You still need the vault, agent and policies from the guide.

## Reference

- 1Claw docs: <https://docs.1claw.co>
- 1Claw for AI tools: <https://1claw.co/for-ai>
- ElevenLabs text-to-speech API: <https://elevenlabs.io/docs/api-reference/text-to-speech/convert>
