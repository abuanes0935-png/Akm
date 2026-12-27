import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Loader2,
  MessageCircle,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useShopStore } from '../../context/ShopStoreContext';
import { translations } from '../../i18n/translations';
import { isSameDay } from '../../utils/formatters';

function formatBirrShort(amount: number, isAm: boolean): string {
  const isWhole = Math.abs(amount - Math.round(amount)) < 0.005;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  }).format(isWhole ? Math.round(amount) : amount);
  return isAm ? `${formatted} ብር` : `${formatted} birr`;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface QuickChip {
  label: string;
  query: string;
}

interface SpeechRecognitionEventLike {
  results: {
    [index: number]: {
      [index: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const SOUND_PREF_KEY = 'ab_ai_sound';
const TTS_PERSISTENT_CACHE = 'ab-ai-tts-v1';
const MAX_AUDIO_CACHE = 30;
const DEFAULT_TTS_SAMPLE_RATE = 24000;
const FADE_IN_SAMPLES = 48;
const UNDERRUN_FADE_SAMPLES = 16;
const INITIAL_JITTER_BUFFER_SEC = 0.08;
const CHAT_IDLE_TIMEOUT_MS = 22_000;
const TTS_IDLE_TIMEOUT_MS = 18_000;
const TTS_UNARY_TIMEOUT_MS = 18_000;
const AUDIO_RESUME_TIMEOUT_MS = 600;
const CACHE_READ_TIMEOUT_MS = 600;
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function isMobileBrowser(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  return (
    /android|iphone|ipad|ipod|mobile|iemobile|opera mini/i.test(ua) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1)
  );
}

function setAudioSessionPlayback(): void {
  if (typeof window === 'undefined') return;
  try {
    const nav = window.navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession && nav.audioSession.type !== 'playback') {
      nav.audioSession.type = 'playback';
    }
  } catch {
    // Ignore unsupported AudioSession API
  }
}

function blobToDataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    } catch {
      resolve(null);
    }
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, ms);
    promise
      .then((value) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(value);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(null);
        }
      });
  });
}

function hasSpeakableText(text: string): boolean {
  return /[\p{L}\p{N}]/u.test(text);
}

function buildTtsCacheKey(language: string, text: string): string {
  const normalized = `${language}|${text.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 750)}`;
  let hash = 5381;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = ((hash << 5) + hash) ^ normalized.charCodeAt(i);
  }
  return `v1-${language}-${(hash >>> 0).toString(36)}-${normalized.length}`;
}

async function readPersistentTtsBlob(cacheKey: string): Promise<Blob | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await window.caches.open(TTS_PERSISTENT_CACHE);
    const match = await cache.match(`https://ab-ai-tts.local/${cacheKey}`);
    if (!match) return null;
    const blob = await match.blob();
    return blob.size > 44 ? blob : null;
  } catch {
    return null;
  }
}

async function writePersistentTtsBlob(cacheKey: string, blob: Blob): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window) || blob.size <= 44) return;
  try {
    const cache = await window.caches.open(TTS_PERSISTENT_CACHE);
    const keys = await cache.keys();
    if (keys.length >= MAX_AUDIO_CACHE) {
      await cache.delete(keys[0]);
    }
    await cache.put(
      `https://ab-ai-tts.local/${cacheKey}`,
      new Response(blob, { headers: { 'Content-Type': blob.type || 'audio/wav' } })
    );
  } catch {
    // Ignore storage quota or opaque-origin errors
  }
}

function pickBrowserVoice(isAmharic: boolean): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;
  const prefix = isAmharic ? 'am' : 'en';
  const matches = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
  if (matches.length === 0) return null;
  const male = matches.find((v) =>
    /male|man|daniel|david|alex|google uk english male|amehar|et-x-(ame|amd|amf)/i.test(v.name)
  );
  return male ?? matches[0];
}

type AudioContextCtor = typeof AudioContext;

function readSoundPreference(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(SOUND_PREF_KEY) !== 'false';
  } catch {
    return true;
  }
}

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function writeAscii(view: DataView, offset: number, value: string): void {
  for (let i = 0; i < value.length; i += 1) {
    view.setUint8(offset + i, value.charCodeAt(i));
  }
}

function encodePcmToWavBlob(
  chunks: Uint8Array[],
  sampleRate = DEFAULT_TTS_SAMPLE_RATE,
  channels = 1
): Blob {
  const dataLength = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);
  const bitsPerSample = 16;
  const blockAlign = (channels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataLength, true);

  const bytes = new Uint8Array(buffer, 44);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export const AiAssistantDrawer: React.FC = () => {
  const {
    language,
    isAuthenticated,
    persistenceMode,
    settings,
    branches,
    categories,
    activeBranchId,
    products,
    imeiUnits,
    sales,
    customers,
    expenses,
    warranties,
    getProductStock,
  } = useShopStore();
  const isAm = language === 'am';
  const t = translations[language];

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => readSoundPreference());
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [loadingAudioMsgId, setLoadingAudioMsgId] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceErrorNeedsReload, setVoiceErrorNeedsReload] = useState(false);
  const [hasPendingAudio, setHasPendingAudio] = useState(false);
  const [isListening, setIsListening] = useState(false);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUnlockedRef = useRef<boolean>(false);
  const primeTokenRef = useRef<number>(0);
  const pendingAudioRef = useRef<{
    msgId: string;
    url: string;
    blob?: Blob;
    text?: string;
  } | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef<number>(0);
  const playbackTokenRef = useRef<number>(0);
  const audioAbortRef = useRef<AbortController | null>(null);
  const chatAbortRef = useRef<AbortController | null>(null);
  const audioUrlCacheRef = useRef<Map<string, string>>(new Map());
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  const openRef = useRef(open);
  const speakingMsgIdRef = useRef<string | null>(speakingMsgId);
  const loadingAudioMsgIdRef = useRef<string | null>(loadingAudioMsgId);
  const speechSynthTimerRef = useRef<number | null>(null);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
    try {
      window.localStorage.setItem(SOUND_PREF_KEY, String(soundEnabled));
    } catch {
      // Ignore storage quota/privacy mode errors
    }
  }, [soundEnabled]);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    speakingMsgIdRef.current = speakingMsgId;
  }, [speakingMsgId]);

  useEffect(() => {
    loadingAudioMsgIdRef.current = loadingAudioMsgId;
  }, [loadingAudioMsgId]);

  const primeAudioElement = useCallback((): HTMLAudioElement | null => {
    if (typeof window === 'undefined') return null;
    setAudioSessionPlayback();
    try {
      if (!audioRef.current) {
        const el = document.createElement('audio');
        el.setAttribute('playsinline', '');
        el.setAttribute('webkit-playsinline', '');
        el.preload = 'auto';
        audioRef.current = el;
      }
      const audio = audioRef.current;
      if (!audioUnlockedRef.current && audio.paused && !speakingMsgIdRef.current) {
        const myPrimeToken = ++primeTokenRef.current;
        audio.muted = true;
        audio.src = SILENT_WAV_DATA_URI;
        const p = audio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            audioUnlockedRef.current = true;
            if (primeTokenRef.current !== myPrimeToken) return;
            if (audio.src === SILENT_WAV_DATA_URI) {
              audio.pause();
              audio.currentTime = 0;
            }
            audio.muted = false;
          }).catch(() => {
            if (primeTokenRef.current === myPrimeToken) {
              audio.muted = false;
            }
          });
        } else {
          audio.muted = false;
        }
      }
      return audio;
    } catch {
      return null;
    }
  }, []);

  const ensureAudioContext = useCallback((): AudioContext | null => {
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;
    try {
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        const ctx = new Ctor();
        const gain = ctx.createGain();
        gain.gain.value = 1;
        gain.connect(ctx.destination);
        audioCtxRef.current = ctx;
        gainNodeRef.current = gain;
      }
      if ((audioCtxRef.current.state as string) !== 'running') {
        void audioCtxRef.current.resume().catch(() => {});
        try {
          const silent = audioCtxRef.current.createBuffer(1, 1, 22050);
          const src = audioCtxRef.current.createBufferSource();
          src.buffer = silent;
          src.connect(audioCtxRef.current.destination);
          src.start(0);
        } catch {
          // Ignore silent unlock failure
        }
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  }, []);

  const cacheAudioUrl = useCallback(
    (cacheKey: string, blob: Blob, persist = true): string => {
      const cache = audioUrlCacheRef.current;
      const existing = cache.get(cacheKey);
      if (existing) {
        URL.revokeObjectURL(existing);
        cache.delete(cacheKey);
      }
      if (cache.size >= MAX_AUDIO_CACHE) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey) {
          const oldestUrl = cache.get(oldestKey);
          if (oldestUrl) URL.revokeObjectURL(oldestUrl);
          cache.delete(oldestKey);
        }
      }
      const url = URL.createObjectURL(blob);
      cache.set(cacheKey, url);
      if (persist) {
        void writePersistentTtsBlob(cacheKey, blob);
      }
      return url;
    },
    []
  );

  const stopSpeaking = useCallback(() => {
    playbackTokenRef.current += 1;
    if (audioAbortRef.current) {
      audioAbortRef.current.abort();
      audioAbortRef.current = null;
    }
    if (gainNodeRef.current && audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      try {
        const now = audioCtxRef.current.currentTime;
        gainNodeRef.current.gain.cancelScheduledValues(now);
        gainNodeRef.current.gain.setValueAtTime(gainNodeRef.current.gain.value, now);
        gainNodeRef.current.gain.linearRampToValueAtTime(0, now + 0.008);
      } catch {
        // Ignore gain ramp errors when audio context is inactive
      }
    }
    for (const source of activeSourcesRef.current) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        // Ignore already-stopped source
      }
      try {
        source.disconnect();
      } catch {
        // Ignore already-disconnected source
      }
    }
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (speechSynthTimerRef.current !== null) {
      window.clearTimeout(speechSynthTimerRef.current);
      speechSynthTimerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore speechSynthesis cancel errors
      }
    }
    pendingAudioRef.current = null;
    setHasPendingAudio(false);
    speakingMsgIdRef.current = null;
    loadingAudioMsgIdRef.current = null;
    setSpeakingMsgId(null);
    setLoadingAudioMsgId(null);
  }, []);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore already-stopped recognition
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const warmVoices = () => {
      try {
        window.speechSynthesis.getVoices();
      } catch {
        // Ignore unavailable voices
      }
    };
    warmVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', warmVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', warmVoices);
    };
  }, []);

  const clearAudioCache = useCallback(() => {
    stopSpeaking();
    for (const url of audioUrlCacheRef.current.values()) {
      URL.revokeObjectURL(url);
    }
    audioUrlCacheRef.current.clear();
  }, [stopSpeaking]);

  const stopChatStream = useCallback(() => {
    if (chatAbortRef.current) {
      chatAbortRef.current.abort();
      chatAbortRef.current = null;
    }
    setStreamingMsgId(null);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    return () => {
      stopChatStream();
      stopListening();
      clearAudioCache();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
        gainNodeRef.current = null;
      }
    };
  }, [clearAudioCache, stopChatStream, stopListening]);

  const playBlobViaAudioContext = useCallback(
    async (msgId: string, blob: Blob, token: number): Promise<boolean> => {
      const ctx = ensureAudioContext();
      if (!ctx) return false;
      try {
        if ((ctx.state as string) !== 'running') {
          await withTimeout(ctx.resume(), AUDIO_RESUME_TIMEOUT_MS);
        }
        if (playbackTokenRef.current !== token || !openRef.current) return false;
        if ((ctx.state as string) !== 'running') return false;
        const arrayBuffer = await blob.arrayBuffer();
        const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
        if (playbackTokenRef.current !== token || !openRef.current) return false;
        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(gainNodeRef.current ?? ctx.destination);
        activeSourcesRef.current.add(source);
        source.onended = () => {
          activeSourcesRef.current.delete(source);
          try {
            source.disconnect();
          } catch {
            // Ignore already-disconnected node
          }
          if (playbackTokenRef.current === token && activeSourcesRef.current.size === 0) {
            speakingMsgIdRef.current = null;
            setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
          }
        };
        if (gainNodeRef.current) {
          gainNodeRef.current.gain.setValueAtTime(1, ctx.currentTime);
        }
        loadingAudioMsgIdRef.current = null;
        speakingMsgIdRef.current = msgId;
        setLoadingAudioMsgId(null);
        setSpeakingMsgId(msgId);
        source.start(0);
        return true;
      } catch {
        return false;
      }
    },
    [ensureAudioContext]
  );

  const playAudioUrl = useCallback(
    async (
      msgId: string,
      url: string,
      token: number,
      blob?: Blob,
      fallbackText?: string,
      retriedDataUrl = false
    ) => {
      if (playbackTokenRef.current !== token || !openRef.current) return;
      setAudioSessionPlayback();
      if (!audioRef.current) {
        const el = document.createElement('audio');
        el.setAttribute('playsinline', '');
        el.setAttribute('webkit-playsinline', '');
        el.preload = 'auto';
        audioRef.current = el;
      }
      primeTokenRef.current += 1;
      const audio = audioRef.current;
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audio.muted = false;
      audio.volume = 1;
      audio.src = url;
      try {
        audio.load();
      } catch {
        // Ignore load() errors on restricted WebViews
      }

      const handlePlaybackFailure = async () => {
        if (playbackTokenRef.current !== token || !openRef.current) return;
        if (blob && !retriedDataUrl && url.startsWith('blob:')) {
          const dataUrl = await blobToDataUrl(blob);
          if (dataUrl && playbackTokenRef.current === token && openRef.current) {
            await playAudioUrl(msgId, dataUrl, token, blob, fallbackText, true);
            return;
          }
        }
        if (blob && (await playBlobViaAudioContext(msgId, blob, token))) {
          return;
        }
        if (fallbackText && typeof window !== 'undefined' && 'speechSynthesis' in window) {
          const voice = pickBrowserVoice(/[\u1200-\u137F]/.test(fallbackText) || isAm);
          if (voice && playbackTokenRef.current === token && openRef.current) {
            try {
              window.speechSynthesis.cancel();
              const u = new SpeechSynthesisUtterance(
                fallbackText.replace(/[*`#•]/g, ' ').replace(/\s{2,}/g, ' ').trim()
              );
              u.voice = voice;
              u.lang = voice.lang;
              u.onend = () => {
                if (playbackTokenRef.current === token) {
                  speakingMsgIdRef.current = null;
                  setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
                }
              };
              u.onerror = u.onend;
              loadingAudioMsgIdRef.current = null;
              speakingMsgIdRef.current = msgId;
              setLoadingAudioMsgId(null);
              setSpeakingMsgId(msgId);
              window.speechSynthesis.speak(u);
              return;
            } catch {
              // Fall through to error banner
            }
          }
        }
        if (playbackTokenRef.current !== token) return;
        speakingMsgIdRef.current = null;
        setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
        setVoiceErrorNeedsReload(false);
        pendingAudioRef.current = { msgId, url, blob, text: fallbackText };
        setHasPendingAudio(true);
        setVoiceError(
          isAm
            ? 'ድምጹን ለማጫወት ከጎን ያለውን "አጫውት" ቁልፍ ይጫኑ።'
            : 'Tap "Play" to start assistant audio.'
        );
      };

      audio.onended = () => {
        if (playbackTokenRef.current !== token) return;
        speakingMsgIdRef.current = null;
        setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
      };
      audio.onerror = () => {
        void handlePlaybackFailure();
      };
      loadingAudioMsgIdRef.current = null;
      speakingMsgIdRef.current = msgId;
      setLoadingAudioMsgId(null);
      setSpeakingMsgId(msgId);

      // Start play() synchronously with zero preceding await so mobile user-gesture activation holds.
      try {
        const playPromise = audio.play();
        const playResult =
          playPromise && typeof playPromise.then === 'function'
            ? await Promise.race([
                playPromise.then(() => 'ok' as const),
                new Promise<'timeout'>((resolve) => window.setTimeout(() => resolve('timeout'), 8000)),
              ])
            : 'ok';
        if (playbackTokenRef.current !== token) return;
        if (playResult === 'ok') {
          audioUnlockedRef.current = true;
          pendingAudioRef.current = null;
          setHasPendingAudio(false);
          return;
        }
        audio.pause();
        if (blob && (await playBlobViaAudioContext(msgId, blob, token))) {
          pendingAudioRef.current = null;
          setHasPendingAudio(false);
          return;
        }
        speakingMsgIdRef.current = null;
        setSpeakingMsgId(null);
        pendingAudioRef.current = { msgId, url, blob, text: fallbackText };
        setHasPendingAudio(true);
        setVoiceError(
          isAm
            ? 'ድምጹ ዝግጁ ነው። ለመስማት "አጫውት" ቁልፍን ይጫኑ።'
            : 'Audio is ready. Tap "Play" to listen.'
        );
      } catch (err) {
        if (playbackTokenRef.current !== token) return;
        const name = err instanceof Error ? err.name : '';
        if (name === 'AbortError') return;
        if (name === 'NotAllowedError') {
          if (blob && (await playBlobViaAudioContext(msgId, blob, token))) {
            pendingAudioRef.current = null;
            setHasPendingAudio(false);
            return;
          }
          speakingMsgIdRef.current = null;
          setSpeakingMsgId(null);
          pendingAudioRef.current = { msgId, url, blob, text: fallbackText };
          setHasPendingAudio(true);
          setVoiceError(
            isAm
              ? 'ድምጹ ዝግጁ ነው። ለመስማት "አጫውት" ቁልፍን ይጫኑ።'
              : 'Audio is ready. Tap "Play" to listen.'
          );
          return;
        }
        await handlePlaybackFailure();
      }
    },
    [isAm, playBlobViaAudioContext]
  );

  const speakWithBrowserVoice = useCallback(
    (msgId: string, text: string, token: number, notice?: string): boolean => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
      if (playbackTokenRef.current !== token || !openRef.current) return false;
      const voice = pickBrowserVoice(/[\u1200-\u137F]/.test(text) || isAm);
      if (!voice) return false;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(
          text.replace(/[*`#•]/g, ' ').replace(/\s{2,}/g, ' ').trim()
        );
        utterance.voice = voice;
        utterance.lang = voice.lang;
        utterance.rate = 0.98;
        utterance.pitch = 0.92;
        const clearSynthState = () => {
          if (speechSynthTimerRef.current !== null) {
            window.clearTimeout(speechSynthTimerRef.current);
            speechSynthTimerRef.current = null;
          }
          if (playbackTokenRef.current !== token) return;
          speakingMsgIdRef.current = null;
          setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
        };
        utterance.onend = clearSynthState;
        utterance.onerror = clearSynthState;
        loadingAudioMsgIdRef.current = null;
        speakingMsgIdRef.current = msgId;
        setLoadingAudioMsgId(null);
        setSpeakingMsgId(msgId);
        if (notice) setVoiceError(notice);
        if (speechSynthTimerRef.current !== null) {
          window.clearTimeout(speechSynthTimerRef.current);
        }
        const safetyMs = Math.min(45_000, Math.max(8_000, text.length * 160));
        speechSynthTimerRef.current = window.setTimeout(clearSynthState, safetyMs);
        window.speechSynthesis.speak(utterance);
        return true;
      } catch {
        return false;
      }
    },
    [isAm]
  );

  const handleTtsUnavailable = useCallback(
    (
      msgId: string,
      text: string,
      token: number,
      reason: 'quota' | 'offline' | 'bad_request' | 'auth' | 'session' | 'no_backend' | 'unavailable',
      retryAfter?: string
    ) => {
      if (playbackTokenRef.current !== token) return;
      setVoiceErrorNeedsReload(reason === 'session');
      const tag = retryAfter ? ` (${retryAfter})` : '';
      const fallbackNotice =
        reason === 'quota'
          ? isAm
            ? 'የዛሬው የAI ድምጽ ገደብ ስለሞላ በመሣሪያዎ ድምጽ እየተነበበ ነው።'
            : 'Daily AI voice limit reached. Playing with your device voice.'
          : reason === 'offline'
          ? isAm
            ? 'ከመስመር ውጭ ስለሆኑ በመሣሪያዎ ድምጽ እየተነበበ ነው።'
            : 'Offline — playing with your device voice.'
          : reason === 'no_backend'
          ? isAm
            ? 'ይህ አድራሻ የAI ድምጽ ሰርቨር (backend) ስለሌለው በመሣሪያዎ ድምጽ እየተነበበ ነው።'
            : 'Playing with your device voice (AI voice server not found on this host).'
          : reason === 'session'
          ? isAm
            ? `የመግቢያ ክፍለ ጊዜዎ ታድሷል${tag}። ለጊዜው በመሣሪያዎ ድምጽ እየተነበበ ነው — ዋናውን ድምጽ ለመመለስ "አድስ" ይጫኑ።`
            : `Session refreshed${tag}. Playing with your device voice for now — tap Reload to restore AI voice.`
          : undefined;

      if (reason !== 'auth' && speakWithBrowserVoice(msgId, text, token, fallbackNotice)) {
        return;
      }

      if (reason === 'no_backend') {
        const hostLabel = typeof window !== 'undefined' ? window.location.host : '';
        const meta = [hostLabel, retryAfter].filter(Boolean).join(', ');
        const suffix = meta ? ` [${meta}]` : '';
        setVoiceError(
          isAm
            ? `የAI ድምጽ ሰርቨር በዚህ አድራሻ${suffix} አይሰራም (404)። ጽሑፍ መልሶች ግን ከሱቅዎ መረጃ ይሰራሉ፤ ሙሉ AI ድምጽ ለመስማት የ backend ሰርቨር ያለበትን አድራሻ ይጠቀሙ።`
            : `AI voice server is not active on this link${suffix} (404). Text replies still work from your live shop data; open the full-server link for AI voice.`
        );
      } else if (reason === 'session') {
        setVoiceError(
          isAm
            ? `የመግቢያ ክፍለ ጊዜዎ ታድሷል${tag}፤ ድምጹ እንዲሰራ እባክዎ ከጎን ያለውን "አድስ" ቁልፍ ይጫኑ።`
            : `Your session was refreshed${tag}. Tap Reload once to restore voice.`
        );
      } else if (reason === 'quota') {
        const retryNote = retryAfter ? ` (${retryAfter})` : '';
        setVoiceError(
          isAm
            ? `የዛሬው ነጻ የድምጽ ገደብ ተሞልቷል${retryNote}። መልሱን በጽሁፍ ማንበብ ይችላሉ፤ ነገ ይታደሳል ወይም በ Settings > Secrets የክፍያ ቁልፍ ማገናኘት ይችላሉ።`
            : `Daily free voice limit reached${retryNote}. Read the text reply, retry later, or select a paid key in Settings > Secrets.`
        );
      } else if (reason === 'offline') {
        setVoiceError(
          isAm
            ? 'አዲስ ድምጽ ለማመንጨት የኢንተርኔት ግንኙነት ያስፈልጋል።'
            : 'Internet connection is required to play new voice replies.'
        );
      } else if (reason === 'auth') {
        setVoiceError(
          isAm
            ? 'የድምጽ አገልግሎቱ ቁልፍ ማረጋገጫ ያስፈልገዋል። በ Settings > Secrets ያረጋግጡ።'
            : 'Voice service requires a valid API key. Please check Settings > Secrets.'
        );
      } else if (reason === 'bad_request') {
        setVoiceError(
          isAm ? 'ይህን መልእክት በድምጽ ማንበብ አልተቻለም።' : 'Could not read this message aloud.'
        );
      } else {
        setVoiceError(
          isAm ? 'የድምጽ አገልግሎት ጊዜያዊ ችግር አጋጥሞታል። እባክዎ ትንሽ ቆይተው ይሞክሩ።' : 'Voice service is temporarily unavailable. Please try again shortly.'
        );
      }
    },
    [isAm, speakWithBrowserVoice]
  );

  const playUnaryTts = useCallback(
    async (
      msgId: string,
      cacheKey: string,
      text: string,
      token: number
    ) => {
      if (playbackTokenRef.current !== token || !openRef.current) return;
      const controller = new AbortController();
      audioAbortRef.current = controller;
      let didTimeout = false;
      const timer = window.setTimeout(() => {
        didTimeout = true;
        controller.abort();
      }, TTS_UNARY_TIMEOUT_MS);

      try {
        const res = await fetch('/api/ai/tts', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, language }),
          signal: controller.signal,
        });

        if (controller.signal.aborted || playbackTokenRef.current !== token) {
          if (didTimeout && playbackTokenRef.current === token) {
            handleTtsUnavailable(msgId, text, token, 'unavailable');
          }
          return;
        }

        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (res.redirected && res.url.includes('__cookie_check')) {
          handleTtsUnavailable(msgId, text, token, 'session', 'cookie-redirect');
          return;
        }
        if (res.status === 404) {
          let healthTag = 'health:?';
          try {
            const hRes = await withTimeout(
              fetch('/api/health', { method: 'GET', credentials: 'include' }),
              3000
            );
            healthTag = hRes ? `health:${hRes.status}` : 'health:timeout';
          } catch {
            healthTag = 'health:err';
          }
          handleTtsUnavailable(msgId, text, token, 'no_backend', healthTag);
          return;
        }
        if (contentType.includes('text/html')) {
          handleTtsUnavailable(msgId, text, token, 'session', `html-${res.status}`);
          return;
        }

        if (!res.ok) {
          const errPayload = contentType.includes('application/json')
            ? ((await res.json().catch(() => ({}))) as {
                error?: string;
                retryAfter?: string;
              })
            : {};
          if (res.status === 400 && errPayload.error === 'EMPTY_SPEECH_TEXT') return;
          if (res.status === 429) {
            handleTtsUnavailable(msgId, text, token, 'quota', errPayload.retryAfter);
          } else if (res.status === 403 && errPayload.error === 'FORBIDDEN_ORIGIN') {
            handleTtsUnavailable(msgId, text, token, 'session', '403-origin');
          } else if (res.status === 401 || res.status === 403) {
            handleTtsUnavailable(msgId, text, token, 'auth');
          } else if (res.status === 400) {
            handleTtsUnavailable(msgId, text, token, 'bad_request');
          } else {
            handleTtsUnavailable(msgId, text, token, 'unavailable');
          }
          return;
        }

        const rawBlob = await res.blob();
        if (controller.signal.aborted || playbackTokenRef.current !== token) return;
        if (rawBlob.size <= 44) {
          handleTtsUnavailable(msgId, text, token, 'unavailable');
          return;
        }

        const audioBlob = rawBlob.type
          ? rawBlob
          : new Blob([rawBlob], { type: 'audio/wav' });
        const url = cacheAudioUrl(cacheKey, audioBlob);
        await playAudioUrl(msgId, url, token, audioBlob, text);
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError' && !didTimeout) return;
        if (playbackTokenRef.current !== token) return;
        handleTtsUnavailable(msgId, text, token, 'unavailable');
      } finally {
        window.clearTimeout(timer);
        if (audioAbortRef.current === controller) {
          audioAbortRef.current = null;
        }
      }
    },
    [cacheAudioUrl, handleTtsUnavailable, language, playAudioUrl]
  );

  const speakText = useCallback(
    async (msgId: string, text: string) => {
      const trimmed = text.trim();
      if (!trimmed || !hasSpeakableText(trimmed)) return;

      if (speakingMsgIdRef.current === msgId || loadingAudioMsgIdRef.current === msgId) {
        stopSpeaking();
        return;
      }

      stopSpeaking();
      setVoiceError(null);
      setVoiceErrorNeedsReload(false);
      const token = playbackTokenRef.current;
      const cacheKey = buildTtsCacheKey(language, trimmed);

      const cachedUrl = audioUrlCacheRef.current.get(cacheKey);
      if (cachedUrl) {
        await playAudioUrl(msgId, cachedUrl, token, undefined, trimmed);
        return;
      }

      // Unlock BOTH <audio> and Web Audio synchronously while still inside the user gesture.
      primeAudioElement();
      const useMobileAudio = isMobileBrowser();
      const ctx = ensureAudioContext();

      const persistedBlob = await withTimeout(
        readPersistentTtsBlob(cacheKey),
        CACHE_READ_TIMEOUT_MS
      );
      if (playbackTokenRef.current !== token || !openRef.current) return;
      if (persistedBlob) {
        const url = cacheAudioUrl(cacheKey, persistedBlob, false);
        await playAudioUrl(msgId, url, token, persistedBlob, trimmed);
        return;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        handleTtsUnavailable(msgId, trimmed, token, 'offline');
        return;
      }

      const controller = new AbortController();
      audioAbortRef.current = controller;
      loadingAudioMsgIdRef.current = msgId;
      setLoadingAudioMsgId(msgId);

      let didTimeout = false;
      let ttsTimer: number | null = null;
      const armTtsTimeout = (ms = TTS_IDLE_TIMEOUT_MS) => {
        if (ttsTimer !== null) window.clearTimeout(ttsTimer);
        ttsTimer = window.setTimeout(() => {
          didTimeout = true;
          controller.abort();
        }, ms);
      };

      let startedAudio = false;
      try {
        if (useMobileAudio || !ctx) {
          await playUnaryTts(msgId, cacheKey, trimmed, token);
          return;
        }
        armTtsTimeout();

        const res = await fetch('/api/ai/tts/stream', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: trimmed, language }),
          signal: controller.signal,
        });

        if (controller.signal.aborted || playbackTokenRef.current !== token) {
          if (didTimeout && playbackTokenRef.current === token) {
            await playUnaryTts(msgId, cacheKey, trimmed, token);
          }
          return;
        }

        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (res.redirected && res.url.includes('__cookie_check')) {
          handleTtsUnavailable(msgId, trimmed, token, 'session', 'cookie-redirect');
          return;
        }
        if (res.status === 404) {
          if (ttsTimer !== null) {
            window.clearTimeout(ttsTimer);
            ttsTimer = null;
          }
          await playUnaryTts(msgId, cacheKey, trimmed, token);
          return;
        }
        if (contentType.includes('text/html')) {
          handleTtsUnavailable(msgId, trimmed, token, 'session', `html-${res.status}`);
          return;
        }

        if (!res.ok || !res.body) {
          const errPayload =
            contentType.includes('application/json')
              ? ((await res.json().catch(() => ({}))) as {
                  error?: string;
                  retryAfter?: string;
                })
              : {};
          if (res.status === 400 && errPayload.error === 'EMPTY_SPEECH_TEXT') {
            return;
          }
          if (res.status === 429) {
            handleTtsUnavailable(msgId, trimmed, token, 'quota', errPayload.retryAfter);
            return;
          }
          if (res.status === 403 && errPayload.error === 'FORBIDDEN_ORIGIN') {
            handleTtsUnavailable(msgId, trimmed, token, 'session', '403-origin');
            return;
          }
          if (res.status === 401 || res.status === 403) {
            handleTtsUnavailable(msgId, trimmed, token, 'auth');
            return;
          }
          if (res.status === 400) {
            handleTtsUnavailable(msgId, trimmed, token, 'bad_request');
            return;
          }
          if (
            !res.body ||
            res.status === 404 ||
            res.status === 405 ||
            res.status === 500 ||
            res.status === 501 ||
            res.status === 502 ||
            res.status === 503 ||
            res.status === 504
          ) {
            if (ttsTimer !== null) {
              window.clearTimeout(ttsTimer);
              ttsTimer = null;
            }
            await playUnaryTts(msgId, cacheKey, trimmed, token);
            return;
          }
          handleTtsUnavailable(msgId, trimmed, token, 'unavailable');
          return;
        }

        const headerRate = Number(res.headers.get('X-Audio-Sample-Rate'));
        const sampleRate =
          Number.isFinite(headerRate) && headerRate >= 8000 && headerRate <= 96000
            ? headerRate
            : DEFAULT_TTS_SAMPLE_RATE;

        const reader = res.body.getReader();
        const pcmChunks: Uint8Array[] = [];
        let pendingByte: number | null = null;
        let started = false;
        let streamDone = false;
        let blockedByAutoplay = false;

        try {
          while (true) {
            armTtsTimeout(10_000);
            const { done, value } = await reader.read();
            if (done) break;
            if (!value || value.byteLength === 0) continue;
            if (controller.signal.aborted || playbackTokenRef.current !== token || !openRef.current) {
              await reader.cancel().catch(() => {});
              return;
            }

            let combined: Uint8Array;
            if (pendingByte !== null) {
              combined = new Uint8Array(value.byteLength + 1);
              combined[0] = pendingByte;
              combined.set(value, 1);
              pendingByte = null;
            } else {
              combined = value;
            }

            const alignedLength = combined.byteLength - (combined.byteLength % 2);
            if (combined.byteLength % 2 === 1) {
              pendingByte = combined[combined.byteLength - 1];
            }
            if (alignedLength < 2) continue;

            const alignedBytes = combined.slice(0, alignedLength);
            pcmChunks.push(alignedBytes);

            if (blockedByAutoplay) continue;

            const frameCount = alignedLength / 2;
            const dataView = new DataView(
              alignedBytes.buffer,
              alignedBytes.byteOffset,
              alignedBytes.byteLength
            );
            const audioBuffer = ctx.createBuffer(1, frameCount, sampleRate);
            const channelData = audioBuffer.getChannelData(0);
            for (let i = 0; i < frameCount; i += 1) {
              channelData[i] = dataView.getInt16(i * 2, true) / 32768;
            }

            if (!started) {
              if ((ctx.state as string) !== 'running') {
                await withTimeout(ctx.resume(), AUDIO_RESUME_TIMEOUT_MS);
              }
              if (controller.signal.aborted || playbackTokenRef.current !== token || !openRef.current) {
                await reader.cancel().catch(() => {});
                return;
              }
              if ((ctx.state as string) !== 'running') {
                blockedByAutoplay = true;
                continue;
              }

              const fadeLen = Math.min(FADE_IN_SAMPLES, frameCount);
              for (let i = 0; i < fadeLen; i += 1) {
                channelData[i] *= i / fadeLen;
              }

              if (gainNodeRef.current) {
                const now = ctx.currentTime;
                gainNodeRef.current.gain.cancelScheduledValues(now);
                gainNodeRef.current.gain.setValueAtTime(1, now);
              }

              started = true;
              startedAudio = true;
              nextStartTimeRef.current = ctx.currentTime + INITIAL_JITTER_BUFFER_SEC;
              loadingAudioMsgIdRef.current = null;
              speakingMsgIdRef.current = msgId;
              setLoadingAudioMsgId(null);
              setSpeakingMsgId(msgId);
            } else if (nextStartTimeRef.current < ctx.currentTime + 0.005) {
              const fadeLen = Math.min(UNDERRUN_FADE_SAMPLES, frameCount);
              for (let i = 0; i < fadeLen; i += 1) {
                channelData[i] *= i / fadeLen;
              }
            }

            const source = ctx.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(gainNodeRef.current ?? ctx.destination);

            const startAt = Math.max(ctx.currentTime + 0.02, nextStartTimeRef.current);
            nextStartTimeRef.current = startAt + audioBuffer.duration;
            activeSourcesRef.current.add(source);

            source.onended = () => {
              activeSourcesRef.current.delete(source);
              try {
                source.disconnect();
              } catch {
                // Ignore already-disconnected node
              }
              if (
                playbackTokenRef.current === token &&
                streamDone &&
                activeSourcesRef.current.size === 0
              ) {
                speakingMsgIdRef.current = null;
                setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
              }
            };

            source.start(startAt);
          }
        } finally {
          reader.releaseLock();
        }

        streamDone = true;
        if (controller.signal.aborted || playbackTokenRef.current !== token) return;

        if (pcmChunks.length === 0) {
          if (ttsTimer !== null) {
            window.clearTimeout(ttsTimer);
            ttsTimer = null;
          }
          await playUnaryTts(msgId, cacheKey, trimmed, token);
          return;
        }

        const wavBlob = encodePcmToWavBlob(pcmChunks, sampleRate, 1);
        const wavUrl = cacheAudioUrl(cacheKey, wavBlob);

        if (blockedByAutoplay) {
          await playAudioUrl(msgId, wavUrl, token, wavBlob, trimmed);
          return;
        }

        if (started && activeSourcesRef.current.size === 0) {
          speakingMsgIdRef.current = null;
          setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError' && !didTimeout) return;
        if (playbackTokenRef.current !== token) return;
        if (!startedAudio) {
          if (ttsTimer !== null) {
            window.clearTimeout(ttsTimer);
            ttsTimer = null;
          }
          await playUnaryTts(msgId, cacheKey, trimmed, token);
          return;
        }
        speakingMsgIdRef.current = null;
        setSpeakingMsgId(null);
        handleTtsUnavailable(msgId, trimmed, token, 'unavailable');
      } finally {
        if (ttsTimer !== null) {
          window.clearTimeout(ttsTimer);
        }
        if (audioAbortRef.current === controller) {
          audioAbortRef.current = null;
        }
        if (playbackTokenRef.current === token) {
          loadingAudioMsgIdRef.current = null;
          setLoadingAudioMsgId((prev) => (prev === msgId ? null : prev));
        }
      }
    },
    [
      cacheAudioUrl,
      ensureAudioContext,
      handleTtsUnavailable,
      language,
      playAudioUrl,
      playUnaryTts,
      primeAudioElement,
      stopSpeaking,
    ]
  );

  const handlePlayPendingAudio = () => {
    const pending = pendingAudioRef.current;
    if (!pending) return;
    pendingAudioRef.current = null;
    setHasPendingAudio(false);
    setVoiceError(null);
    setVoiceErrorNeedsReload(false);
    ensureAudioContext();
    playbackTokenRef.current += 1;
    const token = playbackTokenRef.current;
    void playAudioUrl(pending.msgId, pending.url, token, pending.blob, pending.text);
  };

  const toggleSound = () => {
    setVoiceError(null);
    setVoiceErrorNeedsReload(false);
    if (soundEnabledRef.current) {
      stopSpeaking();
      setSoundEnabled(false);
    } else {
      primeAudioElement();
      ensureAudioContext();
      setSoundEnabled(true);
    }
  };

  const handleCloseDrawer = () => {
    stopChatStream();
    stopListening();
    stopSpeaking();
    setOpen(false);
  };

  const handleClearChat = () => {
    stopChatStream();
    clearAudioCache();
    setVoiceError(null);
    setMessages([]);
  };

  const shopName = settings.shopName?.trim() || 'ab mobil.com';

  const shopContext = useMemo(() => {
    const todayDate = new Date().toISOString().slice(0, 10);
    const today = new Date();
    const matchesBranch = (branchId: string) =>
      activeBranchId === 'all' || branchId === activeBranchId;

    const categoryById = new Map(categories.map((c) => [c.id, c]));

    const scopedSales = sales.filter((s) => matchesBranch(s.branchId));
    const todaysSales = scopedSales.filter((s) => isSameDay(s.date, today));
    const todaysSalesTotal = todaysSales.reduce((sum, s) => sum + s.total, 0);
    const todaysProfit = todaysSales.reduce((sum, sale) => {
      const gross = sale.items.reduce(
        (acc, item) => acc + (item.unitPrice - item.costPrice) * item.quantity,
        0
      );
      return sum + (gross - sale.discount);
    }, 0);

    const allSalesTotal = scopedSales.reduce((sum, s) => sum + s.total, 0);

    const scopedProducts = products.filter((p) => matchesBranch(p.branchId));
    const allInventoryItems = scopedProducts.slice(0, 200).map((p) => {
      const stock = getProductStock(p.id);
      const cat = categoryById.get(p.categoryId);
      const status =
        stock <= 0 ? 'out_of_stock' : stock <= p.lowStockThreshold ? 'low_stock' : 'in_stock';
      return {
        name: p.name,
        model: p.model !== '-' ? p.model : undefined,
        category: cat ? `${cat.nameEn} (${cat.nameAm})` : isAm ? 'ምድብ የለውም' : 'Uncategorized',
        trackingType: p.trackingType,
        stock,
        lowStockThreshold: p.lowStockThreshold,
        sellingPriceEtb: p.sellingPrice,
        status,
      };
    });

    const outOfStockItems = allInventoryItems.filter((item) => item.stock <= 0);
    const lowStockItems = allInventoryItems.filter(
      (item) => item.stock > 0 && item.stock <= item.lowStockThreshold
    );

    const inStockPhones = imeiUnits.filter(
      (u) => matchesBranch(u.branchId) && u.status === 'in_stock'
    ).length;

    const scopedCustomers = customers.filter((c) => matchesBranch(c.branchId));
    const totalCustomerDebt = scopedCustomers.reduce((sum, c) => sum + c.outstandingDebt, 0);
    const topDebtors = scopedCustomers
      .filter((c) => c.outstandingDebt > 0)
      .sort((a, b) => b.outstandingDebt - a.outstandingDebt)
      .slice(0, 8)
      .map((c) => ({ name: c.name, debtEtb: c.outstandingDebt }));

    const totalExpenses = expenses
      .filter((e) => matchesBranch(e.branchId))
      .reduce((sum, e) => sum + e.amount, 0);

    const openWarranties = warranties.filter(
      (w) => matchesBranch(w.branchId) && w.status !== 'resolved'
    ).length;

    const activeBranchName =
      activeBranchId === 'all'
        ? isAm
          ? 'ሁሉም ቅርንጫፎች'
          : 'All Branches'
        : branches.find((b) => b.id === activeBranchId)?.name ?? activeBranchId;

    return {
      shopName,
      phone: settings.phone || '',
      activeBranch: activeBranchName,
      currency: 'ETB',
      todayDate,
      todaysSalesCount: todaysSales.length,
      todaysSalesTotalEtb: todaysSalesTotal,
      todaysProfitEtb: todaysProfit,
      totalSalesCount: scopedSales.length,
      totalSalesEtb: allSalesTotal,
      totalProducts: scopedProducts.length,
      inStockPhonesImeiCount: inStockPhones,
      outOfStockItems,
      lowStockItems,
      allInventoryItems,
      totalCustomerDebtEtb: totalCustomerDebt,
      topDebtors,
      totalExpensesEtb: totalExpenses,
      openWarrantyClaims: openWarranties,
    };
  }, [
    activeBranchId,
    branches,
    categories,
    customers,
    expenses,
    getProductStock,
    imeiUnits,
    isAm,
    products,
    sales,
    settings.phone,
    shopName,
    warranties,
  ]);

  const chatShopContext = useMemo(() => {
    const prioritizedItems = [
      ...shopContext.outOfStockItems,
      ...shopContext.lowStockItems,
      ...shopContext.allInventoryItems.filter((i) => i.status === 'in_stock'),
    ]
      .slice(0, 60)
      .map((i) => ({
        name: i.name,
        type: i.trackingType === 'imei' ? 'phone' : 'accessory',
        stock: i.stock,
        price: i.sellingPriceEtb,
      }));

    return {
      shop: shopContext.shopName,
      branch: shopContext.activeBranch,
      today: shopContext.todayDate,
      todaySales: {
        count: shopContext.todaysSalesCount,
        total: shopContext.todaysSalesTotalEtb,
        profit: shopContext.todaysProfitEtb,
      },
      allSalesTotal: shopContext.totalSalesEtb,
      totalProducts: shopContext.totalProducts,
      inStockPhones: shopContext.inStockPhonesImeiCount,
      outOfStock: shopContext.outOfStockItems.slice(0, 15).map((i) => i.name),
      lowStock: shopContext.lowStockItems.slice(0, 15).map((i) => ({ name: i.name, stock: i.stock })),
      items: prioritizedItems,
      totalDebt: shopContext.totalCustomerDebtEtb,
      topDebtors: shopContext.topDebtors.slice(0, 5).map((d) => ({ name: d.name, debt: d.debtEtb })),
      totalExpenses: shopContext.totalExpensesEtb,
      openWarranties: shopContext.openWarrantyClaims,
    };
  }, [shopContext]);

  const buildPublicMobileShopReply = (rawText: string): string => {
    const q = rawText.trim().toLowerCase();

    if (
      q.includes('ስለ') ||
      q.includes('ሱቅ') ||
      q.includes('ሾፕ') ||
      q.includes('አገልግሎት') ||
      q.includes('about') ||
      q.includes('shop') ||
      q.includes('store') ||
      q.includes('service')
    ) {
      return isAm
        ? `${shopName} የስማርትፎን እና የሞባይል ተጨማሪ ዕቃዎች መሸጫና ማስተዳደሪያ ሱቅ ነው።\n\nዋና አገልግሎቶቻችን፦\n- አዲስና ያገለገሉ ስማርትፎኖች በ15-አሃዝ IMEI ክትትል\n- ኦሪጂናል ቻርጀር፣ ፓወርባንክ፣ ስክሪን መከላከያ፣ ፍላሽ እና ባትሪ\n- ፈጣን ሽያጭ፣ ደረሰኝ እና የደንበኛ ብድር ክትትል\n- የዋስትና እና የጥገና አገልግሎት`
        : `${shopName} is a mobile phone and electronics shop and management platform.\n\nWhat we offer:\n- New and pre-owned smartphones with 15-digit IMEI tracking\n- Chargers, powerbanks, screen protectors, flash drives, and batteries\n- Fast POS checkout, receipts, and customer credit tracking\n- Warranty verification and service tracking`;
    }

    if (
      q.includes('ምርት') ||
      q.includes('ስልክ') ||
      q.includes('ቻርጀር') ||
      q.includes('ፓወርባንክ') ||
      q.includes('ስክሪን') ||
      q.includes('ባትሪ') ||
      q.includes('ፍላሽ') ||
      q.includes('ዕቃ') ||
      q.includes('product') ||
      q.includes('phone') ||
      q.includes('charger') ||
      q.includes('accessory') ||
      q.includes('accessories')
    ) {
      return isAm
        ? `በ${shopName} የሚገኙ ዋና ምርቶች፦\n- ስማርትፎኖች (Samsung፣ Apple፣ Xiaomi፣ Tecno እና ሌሎች)\n- ፈጣን ቻርጀሮች፣ ገመዶች እና ፓወርባንኮች\n- ስክሪኖች እና የመስታወት መከላከያዎች\n- ፍላሽ ድራይቮች፣ ሚሞሪ ካርዶች፣ ባትሪዎች እና ኢርባድስ\n\nቀሪ ብዛትና ዋጋ ለማየት በGoogle ይግቡ።`
        : `Main products at ${shopName}:\n- Smartphones (Samsung, Apple, Xiaomi, Tecno, and more)\n- Fast chargers, cables, and powerbanks\n- Screens and tempered glass protectors\n- Flash drives, memory cards, batteries, and earbuds\n\nSign in with Google to view live stock and prices.`;
    }

    if (
      q.includes('ዋስትና') ||
      q.includes('imei') ||
      q.includes('ጥገና') ||
      q.includes('warranty') ||
      q.includes('repair')
    ) {
      return isAm
        ? `እያንዳንዱ ስማርትፎን በ15-አሃዝ IMEI ቁጥሩ ተመዝግቦ ይሸጣል፤ የተደጋገመ ቁጥር አይፈቀድም። የዋስትና ጊዜ ወይም የጥገና ጥያቄ ለማየት ገብተው "ዋስትና" ክፍልን ይክፈቱ።`
        : `Every smartphone is tracked by its 15-digit IMEI, and duplicates are blocked automatically. Sign in to check warranty expiry or open a claim under Warranty.`;
    }

    if (
      q.includes('መግቢያ') ||
      q.includes('ሰራተኛ') ||
      q.includes('ግብዣ') ||
      q.includes('ምዝገባ') ||
      q.includes('login') ||
      q.includes('sign in') ||
      q.includes('staff') ||
      q.includes('invite') ||
      q.includes('register')
    ) {
      return isAm
        ? `የሱቅ ባለቤት ከሆኑ "በ Google ይግቡ" የሚለውን ይጫኑ። ሰራተኛ ከሆኑ ባለቤቱ የላከልዎትን የግብዣ ሊንክ ከፍተው በተጋበዙበት Google ኢሜይል ይግቡ። ለሙከራ "ጊዜያዊ ሙከራ" መጠቀም ይችላሉ።`
        : `Shop owners can click "Sign in with Google" to save store data permanently. Staff members should open their invite link and sign in with the invited Google email. You can also try the local demo preview below.`;
    }

    if (
      q.includes('ስልክ ቁጥር') ||
      q.includes('አድራሻ') ||
      q.includes('ቅርንጫፍ') ||
      q.includes('contact') ||
      q.includes('address') ||
      q.includes('location') ||
      q.includes('branch')
    ) {
      return isAm
        ? `ለተጨማሪ መረጃ የ${shopName}ን ዋና ቅርንጫፍ ወይም የሱቁን ባለቤት ያነጋግሩ። ስልክ ቁጥርና አድራሻ ከገቡ በኋላ በ"ቅንብሮች" ገጽ ማስተካከል ይቻላል።`
        : `For more details, please contact the ${shopName} main branch or shop owner directly. Phone numbers and branch locations can be updated under Settings after signing in.`;
    }

    return isAm
      ? `ሰላም! እንኳን ወደ ${shopName} በደህና መጡ። ስለ ሱቁ አገልግሎት፣ ምርቶች፣ ዋስትና ወይም አገባብ መጠየቅ ይችላሉ። ከታች ያሉትን ፈጣን ቁልፎች ይምረጡ።`
      : `Hello! Welcome to ${shopName}. Ask me about our services, products, warranty, or signing in, or tap one of the quick buttons below.`;
  };

  const buildLocalLiveReply = (rawText: string): string => {
    const q = rawText.trim().toLowerCase();

    if (/^(ሰላም|ሀይ|ሄሎ|hi|hello|hey|selam)[!?.]*$/i.test(q)) {
      return isAm
        ? 'ሰላም! ዛሬ በምን ልርዳዎት? ስለ ሽያጭ፣ ቀሪ ክምችት ወይም የደንበኛ ዕዳ መጠየቅ ይችላሉ።'
        : 'Hello! How can I help you today? You can ask about sales, stock, or customer credit.';
    }

    if (
      q.includes('ስለ') ||
      q.includes('ሱቅ') ||
      q.includes('ሾፕ') ||
      q.includes('about') ||
      q.includes('shop') ||
      q.includes('contact') ||
      q.includes('አድራሻ') ||
      q.includes('ቅርንጫፍ') ||
      q.includes('branch')
    ) {
      const branchNames = branches.map((b) => (b.city ? `${b.name} (${b.city})` : b.name));
      const phonePart =
        settings.phone && persistenceMode !== 'demo'
          ? isAm
            ? ` ስልክ ቁጥራችን ${settings.phone} ነው።`
            : ` You can reach us at ${settings.phone}.`
          : '';
      if (isAm) {
        const branchSentence =
          branchNames.length > 0
            ? `አሁን ${branchNames.join(' እና ')} ${branchNames.length === 1 ? 'ቅርንጫፍ አለን' : 'ቅርንጫፎች አሉን'}።`
            : 'ገና ቅርንጫፍ አልተመዘገበም።';
        return `${shopName} የስማርትፎንና የሞባይል ተጨማሪ ዕቃዎች ሱቅ ነው። ${branchSentence} በጠቅላላው ${shopContext.totalProducts} ምርቶች የተመዘገቡ ሲሆን ${shopContext.inStockPhonesImeiCount} ስልኮች በክምችት ውስጥ ይገኛሉ፤ ${shopContext.openWarrantyClaims} ክፍት የዋስትና ጥያቄዎችም አሉ።${phonePart}`;
      }
      const branchSentence =
        branchNames.length > 0
          ? `We currently operate ${branchNames.join(' and ')}.`
          : 'No branches are configured yet.';
      return `${shopName} is a mobile phone and electronics shop. ${branchSentence} There are ${shopContext.totalProducts} registered products, ${shopContext.inStockPhonesImeiCount} smartphones in stock, and ${shopContext.openWarrantyClaims} open warranty claims.${phonePart}`;
    }

    if (
      q.includes('ያለቀ') ||
      q.includes('ያለቁ') ||
      q.includes('ክምችት') ||
      q.includes('ስንት') ||
      q.includes('ቀር') ||
      q.includes('እቃ') ||
      q.includes('ዕቃ') ||
      q.includes('ስልክ') ||
      q.includes('ቻርጀር') ||
      q.includes('ፓወርባንክ') ||
      q.includes('ስክሪን') ||
      q.includes('ፍላሽ') ||
      q.includes('ባትሪ') ||
      q.includes('yaleqe') ||
      q.includes('eqa') ||
      q.includes('stock') ||
      q.includes('charger') ||
      q.includes('powerbank') ||
      q.includes('screen') ||
      q.includes('flash') ||
      q.includes('battery') ||
      q.includes('phone')
    ) {
      if (shopContext.allInventoryItems.length === 0) {
        return isAm
          ? 'በዚህ ቅርንጫፍ ገና ምንም ምርት አልተመዘገበም። በ"ምርቶች" ገጽ ስልኮችንና ተጨማሪ ዕቃዎችን ይጨምሩ።'
          : 'No products are registered yet in this branch. Add smartphones and accessories on the Products page.';
      }
      const out = shopContext.outOfStockItems;
      const low = shopContext.lowStockItems;
      if (isAm) {
        const sentences: string[] = [];
        if (out.length === 0) {
          sentences.push('አሁን ሙሉ በሙሉ ያለቀ ዕቃ የለም።');
        } else {
          const names = out.slice(0, 5).map((i) => i.name).join('፣ ');
          const extra = out.length > 5 ? ` እና ሌሎች ${out.length - 5}` : '';
          sentences.push(`ሙሉ በሙሉ ያለቁት ${names}${extra} ናቸው።`);
        }
        if (low.length === 0) {
          sentences.push('አነስተኛ ክምችት ላይ የደረሰ ምርትም የለም።');
        } else {
          const items = low.slice(0, 5).map((i) => `${i.name} (${i.stock} ፍሬ)`).join('፣ ');
          const extra = low.length > 5 ? ` እና ሌሎች ${low.length - 5}` : '';
          sentences.push(`ሊያልቁ የተቃረቡት ደግሞ ${items}${extra} ስለሆኑ ማስገባት ያስፈልግዎታል።`);
        }
        return sentences.join(' ');
      }
      const sentences: string[] = [];
      if (out.length === 0) {
        sentences.push('Nothing is currently out of stock.');
      } else {
        const names = out.slice(0, 5).map((i) => i.name).join(', ');
        const extra = out.length > 5 ? ` and ${out.length - 5} more` : '';
        sentences.push(`Out of stock: ${names}${extra}.`);
      }
      if (low.length > 0) {
        const items = low.slice(0, 5).map((i) => `${i.name} (${i.stock} left)`).join(', ');
        const extra = low.length > 5 ? ` and ${low.length - 5} more` : '';
        sentences.push(`Running low: ${items}${extra}.`);
      } else {
        sentences.push('No items are running low right now.');
      }
      return sentences.join(' ');
    }

    if (
      q.includes('ሽያጭ') ||
      q.includes('ትርፍ') ||
      q.includes('ዛሬ') ||
      q.includes('ገቢ') ||
      q.includes('ወጪ') ||
      q.includes('sale') ||
      q.includes('profit') ||
      q.includes('today') ||
      q.includes('revenue') ||
      q.includes('expense')
    ) {
      if (isAm) {
        if (shopContext.todaysSalesCount === 0) {
          return `ዛሬ በ${shopContext.activeBranch} ገና ሽያጭ አልተመዘገበም። እስካሁን የተመዘገበው ጠቅላላ ሽያጭ ${formatBirrShort(shopContext.totalSalesEtb, true)} ሲሆን ወጪው ${formatBirrShort(shopContext.totalExpensesEtb, true)} ነው።`;
        }
        return `ዛሬ በ${shopContext.activeBranch} ${shopContext.todaysSalesCount} ሽያጭ ተካሂዷል። ጠቅላላ ገቢው ${formatBirrShort(shopContext.todaysSalesTotalEtb, true)} ሲሆን ${formatBirrShort(shopContext.todaysProfitEtb, true)} ትርፍ ተገኝቷል።`;
      }
      if (shopContext.todaysSalesCount === 0) {
        return `No sales have been recorded today in ${shopContext.activeBranch}. All-time sales stand at ${formatBirrShort(shopContext.totalSalesEtb, false)} with ${formatBirrShort(shopContext.totalExpensesEtb, false)} in expenses.`;
      }
      return `Today in ${shopContext.activeBranch}, there ${shopContext.todaysSalesCount === 1 ? 'was 1 sale' : `were ${shopContext.todaysSalesCount} sales`} totaling ${formatBirrShort(shopContext.todaysSalesTotalEtb, false)}, with ${formatBirrShort(shopContext.todaysProfitEtb, false)} in profit.`;
    }

    if (
      q.includes('ብድር') ||
      q.includes('ዕዳ') ||
      q.includes('እዳ') ||
      q.includes('ደንበኛ') ||
      q.includes('credit') ||
      q.includes('debt') ||
      q.includes('owe') ||
      q.includes('customer')
    ) {
      if (shopContext.totalCustomerDebtEtb <= 0 || shopContext.topDebtors.length === 0) {
        return isAm
          ? 'አሁን ያልተከፈለ የደንበኞች ዕዳ የለም።'
          : 'There are currently no unpaid customer balances.';
      }
      if (isAm) {
        const top = shopContext.topDebtors
          .slice(0, 4)
          .map((d) => `${d.name} ${formatBirrShort(d.debtEtb, true)}`)
          .join('፣ ');
        return `ጠቅላላ ያልተከፈለ የደንበኞች ዕዳ ${formatBirrShort(shopContext.totalCustomerDebtEtb, true)} ነው። ከፍተኛ ቀሪ ያለባቸው ${top} ናቸው።`;
      }
      const top = shopContext.topDebtors
        .slice(0, 4)
        .map((d) => `${d.name} (${formatBirrShort(d.debtEtb, false)})`)
        .join(', ');
      return `Total unpaid customer credit is ${formatBirrShort(shopContext.totalCustomerDebtEtb, false)}. Top balances are ${top}.`;
    }

    return buildPublicMobileShopReply(rawText);
  };

  const quickChips: QuickChip[] = isAuthenticated
    ? isAm
      ? [
          { label: 'የዛሬ ሽያጭ', query: 'የዛሬ ሽያጭና ትርፍ' },
          { label: 'ያለቀና ቀሪ ዕቃ', query: 'ያለቁና አነስተኛ ክምችት ያላቸው ዕቃዎች' },
          { label: 'የደንበኛ ዕዳ', query: 'ያልተከፈለ የደንበኞች ዕዳ' },
          { label: 'ስለ ሱቁ', query: 'ስለ ሱቁ አጭር መረጃ ስጠኝ' },
        ]
      : [
          { label: "Today's Sales", query: "Today's sales and profit" },
          { label: 'Stock & Low Items', query: 'Out-of-stock and low-stock items' },
          { label: 'Customer Credit', query: 'Total customer credit owed' },
          { label: 'About Shop', query: 'Tell me about this mobile shop' },
        ]
    : isAm
    ? [
        { label: 'ስለ ሱቁ', query: 'ስለ ሱቁ አጭር መረጃ ስጠኝ' },
        { label: 'ምርቶች', query: 'ምን ዓይነት ስልክና ተጨማሪ ዕቃዎች አሉ?' },
        { label: 'ዋስትና', query: 'ስለ IMEI እና ዋስትና ንገረኝ' },
        { label: 'አገባብ', query: 'እንዴት መግባት እችላለሁ?' },
      ]
    : [
        { label: 'About Shop', query: 'Tell me about this mobile shop' },
        { label: 'Products', query: 'What phones and accessories do you sell?' },
        { label: 'IMEI & Warranty', query: 'How does IMEI tracking and warranty work?' },
        { label: 'Sign In / Staff', query: 'How do owners and staff sign in?' },
      ];

  const isInstantShortcut = (text: string): boolean => {
    const normalized = text.trim().toLowerCase().replace(/[!?.]+$/g, '');
    return new Set([
      'ሰላም',
      'ሀይ',
      'ሄሎ',
      'hi',
      'hello',
      'hey',
      'selam',
      'ስለ ሱቁ',
      'ስለ ሱቁ አጭር መረጃ ስጠኝ',
      'ስለ ሞባይል ሱቁ መረጃ ስጠኝ',
      'tell me about this mobile shop',
      'የዛሬ ሽያጭ',
      'የዛሬ ሽያጭና ትርፍ',
      "today's sales",
      "today's sales and profit",
      'ያለቀ ዕቃ',
      'ያለቀና ቀሪ ዕቃ',
      'ያለቁና አነስተኛ ክምችት ያላቸው ዕቃዎች',
      'out-of-stock and low-stock items',
      'የደንበኛ ዕዳ',
      'ያልተከፈለ የደንበኞች ዕዳ',
      'total customer credit owed',
    ]).has(normalized);
  };

  const scrollToBottom = () => {
    window.setTimeout(() => {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  const deliverAssistantReply = (replyText: string) => {
    const replyId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setMessages((prev) => [...prev, { id: replyId, role: 'assistant', text: replyText }]);
    scrollToBottom();
    if (soundEnabledRef.current && openRef.current) {
      void speakText(replyId, replyText);
    }
  };

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isLoading) return;

    stopChatStream();
    stopListening();
    stopSpeaking();
    setVoiceError(null);
    setVoiceErrorNeedsReload(false);
    if (soundEnabledRef.current) {
      primeAudioElement();
      ensureAudioContext();
    }

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const nextHistory = [...messages, userMsg].slice(-5).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    scrollToBottom();

    // Before login, answer immediately with public mobile shop info without sending private data
    if (!isAuthenticated) {
      deliverAssistantReply(buildPublicMobileShopReply(trimmed));
      return;
    }

    // Instant 0ms live-data answers for greetings and the 4 standard summary shortcuts
    if (isInstantShortcut(trimmed)) {
      deliverAssistantReply(buildLocalLiveReply(trimmed));
      return;
    }

    // When offline, answer from cached local shop records with a brief note
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const offlineNote = isAm ? '\n(ከመስመር ውጭ መረጃ)' : '\n(Offline data)';
      deliverAssistantReply(`${buildLocalLiveReply(trimmed)}${offlineNote}`);
      return;
    }

    const replyId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const controller = new AbortController();
    chatAbortRef.current = controller;
    setIsLoading(true);

    const requestBody = JSON.stringify({
      message: trimmed,
      history: nextHistory.slice(0, -1),
      language,
      shopContext: chatShopContext,
    });

    const formatChatError = (code?: string, status?: number) => {
      if (code === 'AI_NOT_CONFIGURED' || status === 503) {
        return isAm
          ? 'የረዳቱ ሰርቨር ቁልፍ (AI configuration) በዚህ የታተመ አፕ ላይ ገና አልተዘጋጀም።'
          : 'The assistant AI key is not configured on this published server yet.';
      }
      if (code === 'AI_QUOTA_EXCEEDED' || status === 429) {
        return isAm
          ? 'የረዳቱ ጊዜያዊ የጥያቄ ገደብ ተሞልቷል። እባክዎ ትንሽ ቆይተው ይሞክሩ።'
          : 'The assistant is temporarily rate-limited. Please try again in a moment.';
      }
      if (code === 'REQUEST_TIMEOUT' || status === 504) {
        return isAm
          ? 'ረዳቱ ምላሽ ለመስጠት ጊዜ ወሰደ። እባክዎ እንደገና ይሞክሩ።'
          : 'The assistant took too long to respond. Please try again.';
      }
      if (code === 'FORBIDDEN_ORIGIN' || status === 403) {
        return isAm
          ? 'የመግቢያ ክፍለ ጊዜዎ ታድሷል፤ እባክዎ ገጹን አንዴ ያድሱት።'
          : 'Your session was refreshed. Please reload the page once.';
      }
      if (typeof status === 'number' && status >= 400) {
        return `${t.ai.errorFallback} (HTTP ${status})`;
      }
      return t.ai.errorFallback;
    };

    const upsertReply = (text: string) => {
      setMessages((prev) => {
        const exists = prev.some((m) => m.id === replyId);
        if (exists) {
          return prev.map((m) => (m.id === replyId ? { ...m, text } : m));
        }
        return [...prev, { id: replyId, role: 'assistant', text }];
      });
      listEndRef.current?.scrollIntoView({ behavior: 'auto' });
    };

    let didTimeout = false;
    let chatTimer: number | null = null;
    const armChatTimeout = (ms = CHAT_IDLE_TIMEOUT_MS) => {
      if (chatTimer !== null) window.clearTimeout(chatTimer);
      chatTimer = window.setTimeout(() => {
        didTimeout = true;
        controller.abort();
      }, ms);
    };
    armChatTimeout();

    let accumulated = '';
    let streamError: string | null = null;
    let triedUnary = false;

    const tryUnaryFallback = async () => {
      if (triedUnary) {
        const localReply = buildLocalLiveReply(trimmed);
        if (localReply !== buildPublicMobileShopReply(trimmed)) {
          deliverAssistantReply(
            `${localReply}\n${isAm ? '(ከአካባቢያዊ የሱቅ መረጃ)' : '(From local shop records)'}`
          );
        } else {
          upsertReply(formatChatError());
        }
        return;
      }
      triedUnary = true;
      armChatTimeout(CHAT_IDLE_TIMEOUT_MS);
      const fallbackRes = await fetch('/api/ai/chat', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: requestBody,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      const fallbackCt = (fallbackRes.headers.get('content-type') || '').toLowerCase();
      if (fallbackRes.redirected && fallbackRes.url.includes('__cookie_check')) {
        setVoiceErrorNeedsReload(true);
        setVoiceError(
          isAm
            ? 'የመግቢያ ክፍለ ጊዜዎ ታድሷል፤ እባክዎ ገጹን አንዴ ያድሱት።'
            : 'Your session was refreshed. Reload the page once to reconnect.'
        );
        upsertReply(formatChatError());
        return;
      }
      if (fallbackRes.status === 404) {
        const localReply = buildLocalLiveReply(trimmed);
        if (localReply !== buildPublicMobileShopReply(trimmed)) {
          deliverAssistantReply(
            `${localReply}\n${isAm ? '(ከአካባቢያዊ የሱቅ መረጃ)' : '(From local shop records)'}`
          );
        } else {
          const hostLabel = typeof window !== 'undefined' ? window.location.host : '';
          const hostSuffix = hostLabel ? ` [${hostLabel}]` : '';
          upsertReply(
            isAm
              ? `ይህ አድራሻ${hostSuffix} የAI ሰርቨርን (/api/ai/chat) አላስነሳም (404)።`
              : `The AI assistant server (/api/ai/chat) is not running on this host${hostSuffix} (404).`
          );
        }
        return;
      }
      if (fallbackCt.includes('text/html')) {
        setVoiceErrorNeedsReload(true);
        setVoiceError(
          isAm
            ? 'የመግቢያ ክፍለ ጊዜዎ ታድሷል፤ እባክዎ ገጹን አንዴ ያድሱት።'
            : 'Your session was refreshed. Reload the page once to reconnect.'
        );
        upsertReply(formatChatError());
        return;
      }
      if (!fallbackCt.includes('application/json')) {
        upsertReply(formatChatError());
        return;
      }
      const data = (await fallbackRes.json().catch(() => ({}))) as {
        reply?: string;
        error?: string;
      };
      if (fallbackRes.ok && data.reply) {
        deliverAssistantReply(data.reply);
      } else if (fallbackRes.status === 503 || data.error === 'AI_NOT_CONFIGURED') {
        upsertReply(formatChatError('AI_NOT_CONFIGURED', fallbackRes.status));
      } else if (fallbackRes.status === 429) {
        upsertReply(formatChatError('AI_QUOTA_EXCEEDED', fallbackRes.status));
      } else if (fallbackRes.status === 403 && data.error === 'FORBIDDEN_ORIGIN') {
        setVoiceErrorNeedsReload(true);
        setVoiceError(
          isAm
            ? 'የመግቢያ ክፍለ ጊዜዎ ታድሷል፤ እባክዎ ገጹን አንዴ ያድሱት።'
            : 'Your session was refreshed. Reload the page once to reconnect.'
        );
        upsertReply(formatChatError('FORBIDDEN_ORIGIN', fallbackRes.status));
      } else {
        const localReply = buildLocalLiveReply(trimmed);
        if (localReply !== buildPublicMobileShopReply(trimmed)) {
          deliverAssistantReply(
            `${localReply}\n${isAm ? '(ከአካባቢያዊ የሱቅ መረጃ)' : '(From local shop records)'}`
          );
        } else {
          upsertReply(formatChatError(data.error, fallbackRes.status));
        }
      }
    };

    try {
      const response = await fetch('/api/ai/chat/stream', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: requestBody,
        signal: controller.signal,
      });

      if (controller.signal.aborted) {
        if (didTimeout) {
          upsertReply(
            isAm
              ? 'ረዳቱ ምላሽ ለመስጠት ጊዜ ወሰደ። እባክዎ እንደገና ይሞክሩ።'
              : 'The assistant took too long to respond. Please try again.'
          );
        }
        return;
      }

      const contentType = (response.headers.get('content-type') || '').toLowerCase();

      if (!response.ok || !response.body) {
        if (response.status === 503) {
          upsertReply(formatChatError('AI_NOT_CONFIGURED', response.status));
          return;
        }
        if (response.status === 429) {
          upsertReply(formatChatError('AI_QUOTA_EXCEEDED', response.status));
          return;
        }
        if (response.status === 403) {
          setVoiceErrorNeedsReload(true);
          setVoiceError(
            isAm
              ? 'የመግቢያ ክፍለ ጊዜዎ ታድሷል፤ እባክዎ ገጹን አንዴ ያድሱት።'
              : 'Your session was refreshed. Reload the page once to reconnect.'
          );
          upsertReply(formatChatError('FORBIDDEN_ORIGIN', response.status));
          return;
        }
        await tryUnaryFallback();
        return;
      }

      if (contentType.includes('application/json')) {
        const data = (await response.json().catch(() => ({}))) as {
          reply?: string;
          error?: string;
        };
        if (data.reply) {
          deliverAssistantReply(data.reply);
        } else {
          upsertReply(formatChatError(data.error));
        }
        return;
      }

      if (!contentType.includes('text/event-stream')) {
        await tryUnaryFallback();
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let streamFinished = false;

      const processFrame = (frame: string) => {
        const lines = frame.split(/\r?\n/);
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const rawJson = line.slice(5).trim();
          if (!rawJson) continue;
          try {
            const payload = JSON.parse(rawJson) as {
              delta?: string;
              done?: boolean;
              error?: string;
            };
            if (payload.error) {
              streamError = payload.error;
              streamFinished = true;
            } else if (payload.done) {
              streamFinished = true;
            } else if (payload.delta) {
              if (!accumulated) {
                setStreamingMsgId(replyId);
              }
              accumulated += payload.delta;
              upsertReply(accumulated);
            }
          } catch {
            // Ignore malformed partial SSE frame
          }
        }
      };

      try {
        while (!streamFinished) {
          armChatTimeout(CHAT_IDLE_TIMEOUT_MS);
          const { done, value } = await reader.read();
          if (done) break;
          if (controller.signal.aborted) {
            await reader.cancel().catch(() => {});
            break;
          }
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            processFrame(frame);
            if (streamFinished) break;
          }
          if (streamFinished) {
            await reader.cancel().catch(() => {});
            break;
          }
        }
        const trailing = (buffer + decoder.decode()).trim();
        if (trailing && !streamFinished) {
          processFrame(trailing);
        }
      } finally {
        reader.releaseLock();
      }

      if (controller.signal.aborted && !didTimeout) return;

      const finalText = accumulated.trim();
      setStreamingMsgId(null);

      if (finalText) {
        upsertReply(finalText);
        if (soundEnabledRef.current && openRef.current) {
          void speakText(replyId, finalText);
        }
      } else if (didTimeout) {
        upsertReply(
          isAm
            ? 'ረዳቱ ምላሽ ለመስጠት ጊዜ ወሰደ። እባክዎ እንደገና ይሞክሩ።'
            : 'The assistant took too long to respond. Please try again.'
        );
      } else if (streamError === 'AI_QUOTA_EXCEEDED') {
        upsertReply(formatChatError('AI_QUOTA_EXCEEDED'));
      } else {
        await tryUnaryFallback();
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError' && !didTimeout) return;
      setStreamingMsgId(null);
      const partial = accumulated.trim();
      if (partial) {
        upsertReply(partial);
      } else if (didTimeout) {
        upsertReply(
          isAm
            ? 'ረዳቱ ምላሽ ለመስጠት ጊዜ ወሰደ። እባክዎ እንደገና ይሞክሩ።'
            : 'The assistant took too long to respond. Please try again.'
        );
      } else {
        try {
          await tryUnaryFallback();
        } catch {
          const localReply = buildLocalLiveReply(trimmed);
          if (localReply !== buildPublicMobileShopReply(trimmed)) {
            deliverAssistantReply(
              `${localReply}\n${isAm ? '(ከአካባቢያዊ የሱቅ መረጃ)' : '(From local shop records)'}`
            );
          } else {
            upsertReply(formatChatError());
          }
        }
      }
    } finally {
      if (chatTimer !== null) {
        window.clearTimeout(chatTimer);
      }
      if (chatAbortRef.current === controller) {
        chatAbortRef.current = null;
      }
      setStreamingMsgId((prev) => (prev === replyId ? null : prev));
      setIsLoading(false);
    }
  };

  const toggleListening = () => {
    setVoiceError(null);
    if (isListening) {
      stopListening();
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceError(
        isAm
          ? 'የድምጽ መጻፊያ በዚህ ብራውዘር አይደገፍም። ጥያቄዎን በጽሁፍ ይላኩ ወይም Chrome ይጠቀሙ።'
          : 'Voice input is not supported in this browser. Type your message or use Chrome.'
      );
      return;
    }
    stopSpeaking();
    if (soundEnabledRef.current) {
      primeAudioElement();
      ensureAudioContext();
    }
    try {
      const recognition = new Ctor();
      recognition.lang = isAm ? 'am-ET' : 'en-US';
      recognition.interimResults = false;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;
      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim() ?? '';
        if (transcript) {
          setInput(transcript);
          void sendMessage(transcript);
        }
      };
      recognition.onerror = (event) => {
        const code = event.error ?? '';
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setVoiceError(
            isAm
              ? 'የማይክሮፎን ፍቃድ አልተሰጠም። በብራውዘሩ ቅንብር ማይክሮፎን ይፍቀዱ።'
              : 'Microphone permission denied. Allow microphone access in your browser.'
          );
        } else if (code === 'no-speech') {
          setVoiceError(
            isAm ? 'ድምጽ አልተሰማም። እንደገና ይናገሩ።' : 'No speech detected. Please try again.'
          );
        } else if (code === 'language-not-supported') {
          setVoiceError(
            isAm
              ? 'የአማርኛ ድምጽ መጻፊያ በዚህ ስልክ ብራውዘር አይደገፍም። እባክዎ ጥያቄዎን በጽሁፍ ይላኩ።'
              : 'Voice language is not supported on this browser. Please type your question.'
          );
        } else if (code === 'audio-capture') {
          setVoiceError(
            isAm
              ? 'ማይክሮፎን አልተገኘም ወይም በሌላ አፕ እየተጠቀመ ነው።'
              : 'Microphone is unavailable or in use by another app.'
          );
        } else if (code === 'network') {
          setVoiceError(
            isAm
              ? 'የድምጽ መጻፊያ ኢንተርኔት ግንኙነት አልተገኘም። እባክዎ በጽሁፍ ይላኩ።'
              : 'Network error during voice input. Please type your message.'
          );
        }
        setIsListening(false);
      };
      recognition.onend = () => {
        setIsListening(false);
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
        }
        window.setTimeout(() => setAudioSessionPlayback(), 150);
      };
      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceError(
        isAm ? 'ማይክሮፎኑን ማስጀመር አልተቻለም።' : 'Could not start microphone.'
      );
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <>
      <audio ref={audioRef} playsInline preload="auto" className="sr-only" aria-hidden="true" />
      {!open && (
        <button
          type="button"
          onClick={() => {
            if (soundEnabledRef.current) {
              primeAudioElement();
              ensureAudioContext();
            }
            setOpen(true);
          }}
          className={`fixed z-40 inline-flex min-h-[46px] touch-manipulation items-center gap-2 rounded-full border border-slate-700 bg-[#0F172A] px-4 py-2.5 text-xs font-semibold text-white shadow-lg transition-colors hover:bg-blue-700 sm:min-h-[44px] ${
            isAuthenticated
              ? 'right-3 bottom-[calc(1rem+env(safe-area-inset-bottom))] lg:right-5 lg:bottom-5'
              : 'right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))]'
          }`}
        >
          <MessageCircle className="h-4 w-4 text-blue-300" />
          <span>{t.ai.buttonLabel}</span>
        </button>
      )}

      {open && (
        <aside
          aria-label={t.ai.title}
          className={`fixed z-50 flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl ${
            isAuthenticated
              ? 'inset-x-2.5 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] max-h-[calc(100dvh-1.5rem)] h-[min(520px,74dvh)] sm:inset-x-auto sm:right-4 sm:w-[360px] lg:bottom-5 lg:h-[520px] lg:max-h-[calc(100dvh-2rem)]'
              : 'inset-x-2.5 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] max-h-[calc(100dvh-1.5rem)] h-[min(520px,78dvh)] sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-[360px]'
          }`}
        >
          {/* Header */}
          <div className="flex items-center justify-between bg-[#0F172A] px-4 py-3.5 text-white">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600">
                <Bot className="h-4 w-4 text-white" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate font-display text-sm font-semibold text-white">
                  {t.ai.title}
                </h2>
                <p className="truncate text-[11px] text-slate-300">{shopName}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={toggleSound}
                aria-pressed={soundEnabled}
                title={
                  soundEnabled
                    ? isAm
                      ? 'ድምጽ ዝጋ'
                      : 'Mute voice replies'
                    : isAm
                    ? 'ድምጽ ክፈት'
                    : 'Enable voice replies'
                }
                aria-label={
                  soundEnabled
                    ? isAm
                      ? 'የረዳቱን ድምጽ ዝጋ'
                      : 'Mute assistant voice'
                    : isAm
                    ? 'የረዳቱን ድምጽ ክፈት'
                    : 'Unmute assistant voice'
                }
                className={`inline-flex h-10 w-10 touch-manipulation items-center justify-center rounded-lg transition-colors sm:h-8 sm:w-8 ${
                  soundEnabled
                    ? 'bg-blue-600/25 text-blue-300 hover:bg-blue-600/40 hover:text-white'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {soundEnabled ? (
                  <Volume2 className="h-4 w-4" />
                ) : (
                  <VolumeX className="h-4 w-4" />
                )}
              </button>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearChat}
                  title={t.ai.clear}
                  aria-label={t.ai.clear}
                  className="inline-flex h-10 w-10 touch-manipulation items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white sm:h-8 sm:w-8"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={handleCloseDrawer}
                aria-label={isAm ? 'ረዳቱን ዝጋ' : 'Close assistant'}
                className="inline-flex h-10 w-10 touch-manipulation items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white sm:h-8 sm:w-8"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-3.5">
            <div className="flex justify-start">
              <div className="max-w-[88%] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-800">
                <p className="whitespace-pre-line">{t.ai.welcome}</p>
                <div className="mt-2 flex items-center">
                  <button
                    type="button"
                    onClick={() => void speakText(`welcome-${language}`, t.ai.welcome)}
                    className="inline-flex min-h-[34px] touch-manipulation items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-blue-700 sm:min-h-[26px] sm:gap-1 sm:px-1.5 sm:py-0.5"
                  >
                    {loadingAudioMsgId === `welcome-${language}` ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" />
                        <span>{isAm ? 'ድምጽ በመጀመር ላይ...' : 'Starting...'}</span>
                      </>
                    ) : speakingMsgId === `welcome-${language}` ? (
                      <>
                        <Square className="h-2.5 w-2.5 fill-current text-blue-600" />
                        <span className="text-blue-700">{isAm ? 'አቁም' : 'Stop'}</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3 w-3" />
                        <span>{isAm ? 'አድምጥ' : 'Listen'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {messages.map((msg) => {
              const isMsgStreaming = streamingMsgId === msg.id;
              const isMsgLoading = loadingAudioMsgId === msg.id;
              const isMsgSpeaking = speakingMsgId === msg.id;
              return (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'whitespace-pre-line bg-blue-600 text-white'
                        : 'border border-slate-200 bg-white text-slate-800'
                    }`}
                  >
                    <p className="whitespace-pre-line">
                      {msg.text}
                      {isMsgStreaming && (
                        <span className="ml-0.5 inline-block h-3 w-1.5 animate-pulse bg-blue-500 align-middle" />
                      )}
                    </p>
                    {msg.role === 'assistant' && !isMsgStreaming && (
                      <div className="mt-2 flex items-center">
                        <button
                          type="button"
                          onClick={() => void speakText(msg.id, msg.text)}
                          className="inline-flex min-h-[34px] touch-manipulation items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-blue-700 sm:min-h-[26px] sm:gap-1 sm:px-1.5 sm:py-0.5"
                        >
                          {isMsgLoading ? (
                            <>
                              <Loader2 className="h-3 w-3 animate-spin" />
                              <span>{isAm ? 'ድምጽ በመጀመር ላይ...' : 'Starting...'}</span>
                            </>
                          ) : isMsgSpeaking ? (
                            <>
                              <Square className="h-2.5 w-2.5 fill-current text-blue-600" />
                              <span className="text-blue-700">{isAm ? 'አቁም' : 'Stop'}</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3 w-3" />
                              <span>{isAm ? 'አድምጥ' : 'Listen'}</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {isLoading && !streamingMsgId && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-600">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                  <span>{t.ai.thinking}</span>
                  <button
                    type="button"
                    onClick={stopChatStream}
                    className="rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  >
                    {isAm ? 'አቁም' : 'Stop'}
                  </button>
                </div>
              </div>
            )}

            <div ref={listEndRef} />
          </div>

          {voiceError && (
            <div className="flex items-center justify-between gap-2 border-t border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-900">
              <span className="leading-snug">{voiceError}</span>
              <div className="flex shrink-0 items-center gap-1">
                {hasPendingAudio && (
                  <button
                    type="button"
                    onClick={handlePlayPendingAudio}
                    className="inline-flex min-h-[32px] touch-manipulation items-center gap-1 rounded bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 sm:min-h-0 sm:px-2 sm:py-0.5 sm:text-[10px]"
                  >
                    <Volume2 className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                    <span>{isAm ? 'አጫውት' : 'Play'}</span>
                  </button>
                )}
                {voiceErrorNeedsReload && (
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="min-h-[32px] touch-manipulation rounded bg-amber-200/80 px-3 py-1 text-xs font-semibold text-amber-950 hover:bg-amber-300 sm:min-h-0 sm:px-2 sm:py-0.5 sm:text-[10px]"
                  >
                    {isAm ? 'አድስ' : 'Reload'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    pendingAudioRef.current = null;
                    setHasPendingAudio(false);
                    setVoiceError(null);
                    setVoiceErrorNeedsReload(false);
                  }}
                  aria-label={isAm ? 'ዝጋ' : 'Dismiss'}
                  className="inline-flex h-8 w-8 touch-manipulation items-center justify-center rounded text-amber-700 hover:bg-amber-100 sm:h-auto sm:w-auto sm:p-0.5"
                >
                  <X className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                </button>
              </div>
            </div>
          )}

          {/* Quick Reply Chips */}
          <div className="flex flex-wrap gap-1.5 border-t border-slate-200 bg-white px-3 py-2.5">
            {quickChips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                disabled={isLoading}
                onClick={() => void sendMessage(chip.query)}
                className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-800 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50"
              >
                {chip.label}
              </button>
            ))}
          </div>

          {/* Composer */}
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-1.5 border-t border-slate-200 bg-white p-2.5"
          >
            <button
              type="button"
              disabled={isLoading}
              onClick={toggleListening}
              aria-pressed={isListening}
              title={
                isListening
                  ? isAm
                    ? 'ማዳመጥ አቁም'
                    : 'Stop listening'
                  : isAm
                  ? 'በድምጽ ይጠይቁ'
                  : 'Ask by voice'
              }
              aria-label={
                isListening
                  ? isAm
                    ? 'ማዳመጥ አቁም'
                    : 'Stop voice input'
                  : isAm
                  ? 'በድምጽ ይጠይቁ'
                  : 'Start voice input'
              }
              className={`inline-flex h-[44px] w-[44px] shrink-0 touch-manipulation items-center justify-center rounded-lg border transition-colors disabled:opacity-50 sm:h-[42px] sm:w-[42px] ${
                isListening
                  ? 'animate-pulse border-red-300 bg-red-600 text-white'
                  : 'border-slate-300 bg-slate-50 text-slate-700 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700'
              }`}
            >
              {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isListening
                  ? isAm
                    ? 'እያዳመጥኩ ነው... ይናገሩ'
                    : 'Listening... speak now'
                  : t.ai.placeholder
              }
              disabled={isLoading}
              className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none sm:min-h-[42px] sm:text-xs"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              aria-label={t.ai.send}
              className="inline-flex min-h-[44px] shrink-0 touch-manipulation items-center gap-1 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 sm:min-h-[42px] sm:px-3"
            >
              <Send className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="hidden sm:inline">{t.ai.send}</span>
            </button>
          </form>
        </aside>
      )}
    </>
  );
};
