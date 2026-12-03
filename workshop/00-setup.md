# Part 0 · Run the bot the insecure way

**Time:** 10 minutes. **Goal:** a talking chat bot, with its provider keys in a plaintext `.env` file.

## Steps

1. Install and create your `.env`:

   ```bash
   npm install
   cp .env.example .env
   ```

2. Open `.env` and fill in two keys:

   - `ELEVENLABS_API_KEY`
   - Your model key. OpenAI is the default. For Anthropic or Gemini, change `LLM_PROVIDER` and uncomment that provider's key line instead (comment out the empty `OPENAI_API_KEY=` line).

   ```bash
   ELEVENLABS_API_KEY=...
   LLM_PROVIDER=openai        # or anthropic, or gemini
   OPENAI_API_KEY=...         # or ANTHROPIC_API_KEY, or GEMINI_API_KEY
   ```

3. Start the app and open <http://localhost:3000>:

   ```bash
   npm run dev
   ```

4. Send a message. The reply streams in as text, then ElevenLabs reads it aloud.

5. Press **Call Darkclaw** and allow the microphone. Now just talk: when you pause, ElevenLabs transcribes what you said, the model answers, and the answer is spoken back. Press **Hang up** to end the call.

   The default voice is Klaus, an ElevenLabs library voice that speaks English with a German accent. To use another voice, set `ELEVENLABS_VOICE_ID` in `.env`.

## Look at what you just built

The panel on the right says **Stage 0 / 2** and marks both keys **Plaintext in .env**.

Two files matter for the rest of the workshop:

| File | What it does | Changes in |
| --- | --- | --- |
| `lib/secrets.ts` | The only place the app reads a provider key | Part 1 |
| `lib/llm.ts` | Calls the model | Part 2 |

What is wrong with a `.env` file:

- The keys are plaintext on disk. Any process, dependency, coding agent or backup that can read the folder can read them.
- Every copy of the file is a full-power copy of the key.
- Nothing records who used a key, and the only way to cut someone off is to rotate it for everyone.

Next: [Part 1 · Move the keys into a 1Claw vault](01-vault.md)
