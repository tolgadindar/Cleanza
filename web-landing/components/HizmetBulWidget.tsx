"use client";

import { useEffect, useRef, useState } from "react";
import { askCleanzaRehber } from "@/lib/firebase-client";
import { APP_LINKS } from "@/lib/site";

const MAX_LENGTH = 1200;
const PLACEHOLDER_EXAMPLE = "Hafta sonu ev temizliği lazım";

type SpeechRecognitionResultLike = { 0: { transcript: string }; isFinal: boolean };
type SpeechRecognitionEventLike = { resultIndex: number; results: ArrayLike<SpeechRecognitionResultLike> };
type SpeechRecognitionErrorEventLike = { error: string; message?: string };
type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
};

const VOICE_ERROR_MESSAGES: Record<string, string> = {
  "not-allowed": "Mikrofon izni reddedildi. Tarayıcının adres çubuğundaki kilit/mikrofon simgesinden izin verip tekrar dene.",
  "service-not-allowed": "Mikrofon izni reddedildi. Tarayıcının adres çubuğundaki kilit/mikrofon simgesinden izin verip tekrar dene.",
  "audio-capture": "Mikrofon bulunamadı. Cihazında bir mikrofon olduğundan emin ol.",
  "no-speech": "Ses algılanamadı. Mikrofona biraz daha yakından ve net konuşarak tekrar dene.",
  network: "Ses tanıma servisine ulaşılamadı (ağ sorunu). İnternet bağlantını kontrol edip tekrar dene.",
  aborted: "Ses kaydı durduruldu.",
};

function voiceErrorMessage(code: string): string {
  return VOICE_ERROR_MESSAGES[code] ?? `Sesle yazma şu an çalışmıyor (${code}). Yazarak devam edebilirsin.`;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export default function HizmetBulWidget() {
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [reply, setReply] = useState<string | null>(null);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [listening, setListening] = useState(false);
  // Starts false to match the static-exported server HTML (no `window` at
  // build time); flips after mount once we know the browser actually has
  // the API. Deliberate two-pass render for SSR-safe feature detection —
  // not the "move setState into render" case the lint rule targets.
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const baseTextRef = useRef("");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydration-safe feature detection, see comment above
    setVoiceSupported(getSpeechRecognitionCtor() !== null);
    return () => recognitionRef.current?.stop();
  }, []);

  function toggleVoiceInput() {
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;
    setVoiceError(null);
    const recognition = new Ctor();
    recognition.lang = "tr-TR";
    recognition.continuous = true;
    recognition.interimResults = true;
    baseTextRef.current = message ? `${message} ` : "";
    recognition.onresult = (event) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i += 1) {
        transcript += event.results[i][0].transcript;
      }
      setMessage(`${baseTextRef.current}${transcript}`.slice(0, MAX_LENGTH));
    };
    recognition.onerror = (event) => {
      console.error("HizmetBulWidget speech recognition error:", event.error, event.message);
      setVoiceError(voiceErrorMessage(event.error));
      setListening(false);
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  }

  const trimmed = message.trim();
  const disabled = trimmed.length === 0 || status === "loading";

  async function handleSubmit() {
    if (disabled) return;
    setStatus("loading");
    setReply(null);
    try {
      const result = await askCleanzaRehber(trimmed, conversationId);
      setConversationId(result.conversationId);
      setReply(result.reply);
      setStatus("done");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="backdrop-card rounded-3xl p-6 sm:p-8">
      <label htmlFor="hizmet-bul-input" className="block text-lg font-bold text-white">
        Neye ihtiyacınız var?
      </label>
      <p className="mt-1 text-sm text-[var(--accent)]">
        Örneğin <span className="text-white/70">&quot;{PLACEHOLDER_EXAMPLE}&quot;</span>
      </p>
      <textarea
        id="hizmet-bul-input"
        value={message}
        maxLength={MAX_LENGTH}
        onChange={(event) => setMessage(event.target.value)}
        placeholder={PLACEHOLDER_EXAMPLE}
        rows={3}
        className="mt-4 w-full resize-none rounded-2xl border border-white/15 bg-white/5 p-4 text-white placeholder:text-white/40 focus:border-[var(--accent)] focus:outline-none"
      />
      <div className="mt-2 flex items-center justify-between text-xs text-white/50">
        <span>Cleanza Rehber yapay zeka ile anında yanıt alın.</span>
        <span>
          {message.length} / {MAX_LENGTH}
        </span>
      </div>
      {voiceError && <p className="mt-2 text-xs text-red-300">{voiceError}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={disabled}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-bold text-[#2f3e2e] shadow-lg shadow-black/15 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {status === "loading" ? "Yanıt hazırlanıyor…" : "✨ Hizmet Bul"}
        </button>
        {voiceSupported && (
          <button
            type="button"
            onClick={toggleVoiceInput}
            aria-pressed={listening}
            title={listening ? "Dinlemeyi durdur" : "Sesle anlat"}
            className={
              "inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border transition " +
              (listening
                ? "animate-pulse border-[var(--accent)] bg-[var(--accent)]/20 text-[var(--accent)]"
                : "border-white/15 bg-white/5 text-white/80 hover:bg-white/10")
            }
          >
            🎤
          </button>
        )}
        {listening && <span className="text-xs text-[var(--accent)]">Dinleniyor…</span>}
      </div>

      {status === "error" && (
        <p className="mt-4 text-sm text-red-300">
          Şu anda yanıt alınamadı. Lütfen tekrar deneyin ya da 0850 303 12 35&apos;ten bize ulaşın.
        </p>
      )}

      {status === "done" && reply && (
        <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-4">
          <p className="whitespace-pre-line text-sm text-white/85">{reply}</p>
          <a
            href={APP_LINKS.guestJobStart}
            className="mt-3 inline-block font-semibold text-[var(--accent)] hover:underline"
          >
            Kayıt olmadan talep oluştur →
          </a>
        </div>
      )}
    </div>
  );
}
