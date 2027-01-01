import { Capacitor, registerPlugin } from '@capacitor/core';

export interface TtsVoice {
  id: string;
  name: string;
  lang: string;
  isLocal: boolean;
}

export interface TtsPrefs {
  rate: number;
  voiceId: string;
  autoNextChapter: boolean;
}

export const TTS_RATES = [0.75, 1, 1.25, 1.5, 2] as const;
const TTS_PREFS_KEY = 'biblia365_tts_prefs';

interface BibleTtsEventPayload {
  type: 'start' | 'done' | 'error' | 'stop';
  utteranceId: string;
  message?: string;
}

interface BibleTtsNativePlugin {
  isAvailable(): Promise<{ available: boolean }>;
  getVoices(): Promise<{ voices: TtsVoice[] }>;
  speak(options: {
    text: string;
    rate?: number;
    voiceId?: string;
    utteranceId?: string;
  }): Promise<{ ok: boolean; utteranceId: string }>;
  stop(): Promise<{ ok: boolean }>;
  openTtsSettings(): Promise<{ ok: boolean }>;
  addListener(
    eventName: 'ttsEvent',
    listenerFunc: (event: BibleTtsEventPayload) => void
  ): Promise<{ remove: () => void }>;
}

const BibleTtsNative = registerPlugin<BibleTtsNativePlugin>('BibleTts');

export function isNativeTts(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function loadTtsPrefs(): TtsPrefs {
  try {
    const raw = localStorage.getItem(TTS_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TtsPrefs>;
      return {
        rate:
          typeof parsed.rate === 'number' && parsed.rate >= 0.5 && parsed.rate <= 2.5
            ? parsed.rate
            : 1,
        voiceId: typeof parsed.voiceId === 'string' ? parsed.voiceId : '',
        autoNextChapter: parsed.autoNextChapter !== false,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { rate: 1, voiceId: '', autoNextChapter: true };
}

export function saveTtsPrefs(prefs: TtsPrefs): void {
  try {
    localStorage.setItem(TTS_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export async function getTtsVoices(): Promise<TtsVoice[]> {
  if (isNativeTts()) {
    try {
      const res = await BibleTtsNative.getVoices();
      return Array.isArray(res.voices) ? res.voices : [];
    } catch {
      return [];
    }
  }
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [];
  }
  const synth = window.speechSynthesis;
  let rawVoices = synth.getVoices();
  if (rawVoices.length === 0) {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 600);
      synth.onvoiceschanged = () => {
        clearTimeout(timer);
        resolve();
      };
    });
    rawVoices = synth.getVoices();
  }
  const esVoices = rawVoices.filter((v) => v.lang.toLowerCase().startsWith('es'));
  const list = esVoices.length > 0 ? esVoices : rawVoices;
  return list.map((v) => ({
    id: v.voiceURI,
    name: `${v.name} (${v.lang})`,
    lang: v.lang,
    isLocal: v.localService,
  }));
}

let activeNativeListener: { remove: () => void } | null = null;
let currentUtteranceCounter = 0;

export function speakText(
  text: string,
  options: {
    rate: number;
    voiceId?: string;
    onDone?: () => void;
    onError?: (msg: string) => void;
  }
): () => void {
  const utteranceId = `u_${++currentUtteranceCounter}_${Date.now()}`;
  let cancelled = false;

  if (isNativeTts()) {
    const setupAndSpeak = async () => {
      if (activeNativeListener) {
        activeNativeListener.remove();
        activeNativeListener = null;
      }
      const handle = await BibleTtsNative.addListener('ttsEvent', (ev) => {
        if (cancelled || ev.utteranceId !== utteranceId) return;
        if (ev.type === 'done') {
          handle.remove();
          if (activeNativeListener === handle) activeNativeListener = null;
          options.onDone?.();
        } else if (ev.type === 'error') {
          handle.remove();
          if (activeNativeListener === handle) activeNativeListener = null;
          options.onError?.(ev.message || 'Error al reproducir voz.');
        }
      });
      activeNativeListener = handle;
      try {
        await BibleTtsNative.speak({
          text,
          rate: options.rate,
          voiceId: options.voiceId || undefined,
          utteranceId,
        });
      } catch (err: unknown) {
        if (!cancelled) {
          handle.remove();
          if (activeNativeListener === handle) activeNativeListener = null;
          options.onError?.(
            err instanceof Error ? err.message : 'No se pudo iniciar TTS.'
          );
        }
      }
    };
    void setupAndSpeak();

    return () => {
      cancelled = true;
      if (activeNativeListener) {
        activeNativeListener.remove();
        activeNativeListener = null;
      }
      void BibleTtsNative.stop();
    };
  }

  // Web / PWA fallback using window.speechSynthesis
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options.onError?.('Tu navegador no admite lectura en voz alta.');
    return () => {};
  }

  const synth = window.speechSynthesis;
  try {
    synth.cancel();
    const utt = new SpeechSynthesisUtterance(text);
    utt.lang = 'es-ES';
    utt.rate = options.rate;
    if (options.voiceId) {
      const matched = synth.getVoices().find((v) => v.voiceURI === options.voiceId);
      if (matched) utt.voice = matched;
    }
    utt.onend = () => {
      if (!cancelled) options.onDone?.();
    };
    utt.onerror = () => {
      if (!cancelled) options.onError?.('Error al leer en voz alta.');
    };
    synth.speak(utt);
  } catch {
    options.onError?.('No se pudo iniciar la lectura en voz alta.');
  }

  return () => {
    cancelled = true;
    try {
      synth.cancel();
    } catch {
      // ignore
    }
  };
}

export async function stopTts(): Promise<void> {
  if (activeNativeListener) {
    activeNativeListener.remove();
    activeNativeListener = null;
  }
  if (isNativeTts()) {
    try {
      await BibleTtsNative.stop();
    } catch {
      // ignore
    }
    return;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export async function openDeviceTtsSettings(): Promise<void> {
  if (isNativeTts()) {
    try {
      await BibleTtsNative.openTtsSettings();
    } catch {
      // ignore
    }
  }
}
