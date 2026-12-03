"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Hands-free turn-taking for call mode. The mic stays open; this hook decides
// when you started and stopped talking, records that stretch, and hands the
// clip to `onUtterance`. It does not listen while the clip is being handled,
// so the bot never hears itself.

export type CallPhase = "off" | "connecting" | "listening" | "hearing" | "busy";

const TICK_MS = 50;
const SPEECH_START_MS = 150; // this much sound counts as speech
const SPEECH_END_MS = 900; // this much quiet ends your turn
const IDLE_RESTART_MS = 20_000; // drop long silent recordings
const MIN_THRESHOLD = 0.02;

type Engine = { listen: () => void; hold: () => void; stop: () => void };

export function useCall(onUtterance: (audio: Blob) => Promise<void>) {
  const [phase, setPhase] = useState<CallPhase>("off");
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const engine = useRef<Engine | null>(null);
  const handler = useRef(onUtterance);
  useEffect(() => {
    handler.current = onUtterance;
  }, [onUtterance]);

  const stop = useCallback(() => {
    engine.current?.stop();
    engine.current = null;
    setPhase("off");
    setLevel(0);
  }, []);

  useEffect(() => stop, [stop]);

  /** Opens the mic. Resolves true once the call is live; call listen() to start hearing. */
  const start = useCallback(async (): Promise<boolean> => {
    if (engine.current) return true;
    setError(null);
    setPhase("connecting");

    // Created inside the click, before the permission prompt, so the browser lets it run.
    const ctx = new AudioContext();

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch {
      void ctx.close();
      setError("Microphone access was blocked. Allow it in the browser's address bar and try again.");
      setPhase("off");
      return false;
    }
    if (ctx.state === "suspended") await ctx.resume().catch(() => {});

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);

    let stopped = false;
    let listening = false;
    let heard = false;
    let speechMs = 0;
    let quietMs = 0;
    let openedAt = 0;
    let noise = 0.005;
    let shown = 0;
    let recorder: MediaRecorder | null = null;
    let chunks: Blob[] = [];

    const listen = () => {
      if (stopped || listening) return;
      chunks = [];
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      recorder.start();
      listening = true;
      heard = false;
      speechMs = 0;
      quietMs = 0;
      openedAt = performance.now();
      setPhase("listening");
    };

    const close = (deliver: boolean) => {
      listening = false;
      const done = recorder;
      const clip = chunks;
      recorder = null;
      if (!done) return;
      done.onstop = async () => {
        if (!deliver || stopped) return;
        setPhase("busy");
        try {
          await handler.current(new Blob(clip, { type: done.mimeType }));
        } finally {
          listen();
        }
      };
      done.stop();
    };

    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const s of samples) sum += s * s;
      const rms = Math.sqrt(sum / samples.length);

      const meter = Math.min(1, rms * 8);
      if (Math.abs(meter - shown) > 0.04) {
        shown = meter;
        setLevel(meter);
      }
      if (!listening) return;

      if (rms > Math.max(MIN_THRESHOLD, noise * 3)) {
        speechMs += TICK_MS;
        quietMs = 0;
        if (!heard && speechMs >= SPEECH_START_MS) {
          heard = true;
          setPhase("hearing");
        }
        return;
      }

      noise = noise * 0.95 + rms * 0.05;
      if (heard) {
        quietMs += TICK_MS;
        if (quietMs >= SPEECH_END_MS) close(true);
      } else {
        speechMs = 0;
        if (performance.now() - openedAt > IDLE_RESTART_MS) {
          close(false);
          listen();
        }
      }
    }, TICK_MS);

    engine.current = {
      listen,
      hold: () => {
        close(false);
        if (!stopped) setPhase("busy");
      },
      stop: () => {
        stopped = true;
        clearInterval(timer);
        close(false);
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close();
      },
    };
    setPhase("busy");
    return true;
  }, []);

  const listen = useCallback(() => engine.current?.listen(), []);
  const hold = useCallback(() => engine.current?.hold(), []);

  return { phase, level, error, start, stop, listen, hold, active: phase !== "off" && phase !== "connecting" };
}
