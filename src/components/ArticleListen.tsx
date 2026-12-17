"use client";

import { useEffect, useRef, useState } from "react";

type Status = "idle" | "playing" | "paused";

type Props = {
  title: string;
  subtitle?: string | null;
  html: string;
};

const SPEEDS = [1, 1.25, 1.5] as const;

function articleText(title: string, subtitle: string | null | undefined, html: string) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  doc.querySelectorAll("script, style, noscript, iframe, figcaption").forEach((node) => node.remove());
  const body = (doc.body.textContent || "").replace(/\s+/g, " ").trim();
  const lead = [title.trim(), subtitle?.trim()].filter(Boolean).join(". ");
  return [lead, body].filter(Boolean).join(". ").replace(/\s+/g, " ").trim();
}

function chunks(text: string) {
  const sentences = text.split(/(?<=[.!?…])\s+/);
  const packed: string[] = [];
  let buffer = "";

  for (const sentence of sentences) {
    const piece = sentence.trim();
    if (!piece) continue;
    if (buffer && buffer.length + piece.length + 1 > 180) {
      packed.push(buffer);
      buffer = piece;
    } else {
      buffer = buffer ? `${buffer} ${piece}` : piece;
    }
  }
  if (buffer) packed.push(buffer);

  return packed.flatMap((piece) => {
    if (piece.length <= 220) return [piece];
    const words = piece.split(/\s+/);
    const slices: string[] = [];
    let current = "";
    for (const word of words) {
      if (current && current.length + word.length + 1 > 180) {
        slices.push(current);
        current = word;
      } else {
        current = current ? `${current} ${word}` : word;
      }
    }
    if (current) slices.push(current);
    return slices;
  });
}

function portugueseVoice() {
  const voices = window.speechSynthesis.getVoices();
  const portuguese = voices.filter((voice) => voice.lang.toLowerCase().startsWith("pt"));
  return (
    portuguese.find(
      (voice) => voice.lang.toLowerCase() === "pt-br" && /natural|neural|online/i.test(voice.name)
    ) ||
    portuguese.find((voice) => voice.lang.toLowerCase() === "pt-br") ||
    portuguese[0] ||
    null
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="currentColor">
      <path d="M8 5.5v13l11-6.5-11-6.5Z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="currentColor">
      <path d="M6.5 5h3.5v14H6.5V5Zm7.5 0H17.5v14H14V5Z" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-3.5 w-3.5" fill="currentColor">
      <path d="M7 7h10v10H7V7Z" />
    </svg>
  );
}

export function ArticleListen({ title, subtitle, html }: Props) {
  const [status, setStatus] = useState<Status>("idle");
  const [supported, setSupported] = useState(false);
  const [ready, setReady] = useState(false);
  const [missingVoice, setMissingVoice] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const partsRef = useRef<string[]>([]);
  const indexRef = useRef(0);
  const runRef = useRef(0);
  const statusRef = useRef<Status>("idle");
  const speedRef = useRef(speed);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    const available =
      typeof window.speechSynthesis !== "undefined" && typeof window.SpeechSynthesisUtterance !== "undefined";
    setSupported(available);
    setReady(true);
    if (!available) return;

    const synth = window.speechSynthesis;
    const warm = () => {
      synth.getVoices();
    };
    warm();
    synth.addEventListener("voiceschanged", warm);
    return () => {
      runRef.current += 1;
      statusRef.current = "idle";
      synth.cancel();
      synth.removeEventListener("voiceschanged", warm);
    };
  }, []);

  useEffect(() => {
    if (!supported) return;
    runRef.current += 1;
    statusRef.current = "idle";
    indexRef.current = 0;
    window.speechSynthesis.cancel();
    setStatus("idle");
    setMissingVoice(false);
  }, [title, subtitle, html, supported]);

  function setPlayback(next: Status) {
    statusRef.current = next;
    setStatus(next);
  }

  function stop() {
    runRef.current += 1;
    indexRef.current = 0;
    window.speechSynthesis.cancel();
    setPlayback("idle");
  }

  function speakFrom(start: number) {
    const synth = window.speechSynthesis;
    const parts = partsRef.current;
    const run = ++runRef.current;
    const restarting = synth.speaking || synth.pending || synth.paused;
    synth.cancel();

    const voice = portugueseVoice();
    setMissingVoice(!voice);

    function next(position: number) {
      if (run !== runRef.current) return;
      if (position >= parts.length) {
        indexRef.current = 0;
        setPlayback("idle");
        return;
      }

      const utterance = new SpeechSynthesisUtterance(parts[position]);
      utterance.lang = "pt-BR";
      utterance.rate = speedRef.current;
      if (voice) utterance.voice = voice;
      utterance.onend = () => {
        if (run !== runRef.current) return;
        indexRef.current = position + 1;
        next(position + 1);
      };
      utterance.onerror = () => {
        if (run !== runRef.current) return;
        indexRef.current = 0;
        setPlayback("idle");
      };
      synth.speak(utterance);
    }

    indexRef.current = start;
    setPlayback("playing");
    if (restarting) {
      window.setTimeout(() => next(start), 60);
      return;
    }
    next(start);
  }

  function toggle() {
    if (statusRef.current === "playing") {
      const position = indexRef.current;
      runRef.current += 1;
      window.speechSynthesis.cancel();
      indexRef.current = position;
      setPlayback("paused");
      return;
    }
    if (statusRef.current === "paused") {
      speakFrom(indexRef.current);
      return;
    }

    const text = articleText(title, subtitle, html);
    const parts = chunks(text);
    if (!parts.length) return;
    partsRef.current = parts;
    speakFrom(0);
  }

  function cycleSpeed() {
    const current = SPEEDS.indexOf(speedRef.current);
    const next = SPEEDS[(current + 1) % SPEEDS.length];
    speedRef.current = next;
    setSpeed(next);
    if (statusRef.current === "idle") return;
    speakFrom(indexRef.current);
  }

  if (!ready || !supported) return null;

  const playing = status === "playing";
  const paused = status === "paused";
  const label = playing ? "Pausar" : paused ? "Continuar" : "Ouvir esta matéria";
  const buttonClass =
    "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)]";

  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={
          playing || paused
            ? `${buttonClass} border-[var(--gold)] bg-[color-mix(in_srgb,var(--gold)_12%,transparent)] text-[var(--text)]`
            : `${buttonClass} border-[var(--line-strong)] bg-[var(--bg-elevated)] text-[var(--text)] hover:border-[var(--gold)] hover:text-[var(--gold)]`
        }
        onClick={toggle}
        aria-pressed={playing}
        aria-label={label}
      >
        {playing ? <PauseIcon /> : <PlayIcon />}
        {label}
      </button>
      {status !== "idle" && (
        <>
          <button
            type="button"
            className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--line-strong)] bg-[var(--bg-elevated)] px-3.5 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--gold)] hover:text-[var(--gold)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)]"
            onClick={stop}
          >
            <StopIcon />
            Parar
          </button>
          <button
            type="button"
            className="inline-flex h-10 items-center rounded-full border border-[var(--line-strong)] bg-[var(--bg-elevated)] px-3.5 text-sm font-semibold tabular-nums text-[var(--text)] transition hover:border-[var(--gold)] hover:text-[var(--gold)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)]"
            onClick={cycleSpeed}
            aria-label={`Velocidade ${speed.toLocaleString("pt-BR")} vezes. Toque para mudar.`}
          >
            {speed.toLocaleString("pt-BR")}×
          </button>
        </>
      )}
      <p className="sr-only" aria-live="polite">
        {playing ? "Lendo a matéria." : paused ? "Leitura pausada." : ""}
        {missingVoice && status !== "idle" ? " Este aparelho não tem uma voz em português." : ""}
      </p>
    </div>
  );
}
