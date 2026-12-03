# Part 0 · Run the bot the insecure way

**Time:** 10 minutes. **Goal:** a talking chat bot, with both provider keys in a plaintext `.env` file.

## You need

- Node.js 20 or newer
- An ElevenLabs API key: <https://elevenlabs.io/app/settings/api-keys>
- An OpenAI API key: <https://platform.openai.com/api-keys>
- A 1Claw account (free): <https://1claw.co/login>

## Steps

1. Install and create your `.env`:

   ```bash
   npm install
   cp .env.example .env
   ```

2. Open `.env` and paste in both keys:

   ```bash
   ELEVENLABS_API_KEY=...
   OPENAI_API_KEY=...
   ```

3. Start the app and open <http://localhost:3000>:

   ```bash
   npm run dev
   ```

4. Send a message. The reply streams in as text, then ElevenLabs reads it aloud.

## Look at what you just built

The panel on the right says **Stage 0 / 2** and marks both keys **Plaintext in .env**.

Three files matter for the rest of the workshop:

| File | What it does | Changes in |
| --- | --- | --- |
| `lib/secrets.ts` | The only place the app reads a provider key | Part 1 |
| `lib/llm.ts` | Calls the model | Part 2 |
| `lib/voice.ts` | Calls ElevenLabs | Never |

What is wrong with a `.env` file:

- The keys are plaintext on disk. Any process, dependency, coding agent or backup that can read the folder can read them.
- Every copy of the file is a full-power copy of the key. Nothing limits what a copy can do.
- Nothing records who used a key, and the only way to cut someone off is to rotate it for everyone.

Next: [Part 1 · Move the keys into a 1Claw vault](01-vault.md)
