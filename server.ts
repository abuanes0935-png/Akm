import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

interface ChatHistoryMessage {
  role: 'user' | 'assistant';
  text: string;
}

interface AiChatRequestBody {
  message?: unknown;
  history?: unknown;
  language?: unknown;
  shopContext?: unknown;
}

interface AiTtsRequestBody {
  text?: unknown;
  language?: unknown;
  voice?: unknown;
}

const ALLOWED_MALE_VOICES = new Set(['Charon', 'Puck', 'Fenrir']);
const DEFAULT_TTS_VOICE = 'Charon';
const TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const;
const TTS_SAMPLE_RATE = 24_000;
const TTS_CACHE_MAX_ENTRIES = 60;
const TTS_CACHE_MAX_BYTES = 12 * 1024 * 1024;

const ttsModelCooldownUntil = new Map<string, number>();
const ttsPcmCache = new Map<string, Buffer>();
let ttsPcmCacheBytes = 0;

function getCachedTtsPcm(key: string): Buffer | null {
  const hit = ttsPcmCache.get(key);
  if (!hit) return null;
  // Refresh LRU recency
  ttsPcmCache.delete(key);
  ttsPcmCache.set(key, hit);
  return hit;
}

function setCachedTtsPcm(key: string, pcm: Buffer): void {
  if (pcm.length === 0 || pcm.length > TTS_CACHE_MAX_BYTES / 2) return;
  const existing = ttsPcmCache.get(key);
  if (existing) {
    ttsPcmCacheBytes -= existing.length;
    ttsPcmCache.delete(key);
  }
  while (
    ttsPcmCache.size >= TTS_CACHE_MAX_ENTRIES ||
    ttsPcmCacheBytes + pcm.length > TTS_CACHE_MAX_BYTES
  ) {
    const oldestKey = ttsPcmCache.keys().next().value;
    if (!oldestKey) break;
    const oldest = ttsPcmCache.get(oldestKey);
    if (oldest) ttsPcmCacheBytes -= oldest.length;
    ttsPcmCache.delete(oldestKey);
  }
  ttsPcmCache.set(key, pcm);
  ttsPcmCacheBytes += pcm.length;
}

function wrapPcmAsWav(pcm: Buffer, sampleRate = TTS_SAMPLE_RATE, channels = 1): Buffer {
  const bitsPerSample = 16;
  const blockAlign = (channels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

function isRateLimitError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    message.includes('429') ||
    message.includes('RESOURCE_EXHAUSTED') ||
    lower.includes('rate limit') ||
    lower.includes('quota')
  );
}

function isInvalidArgError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    message.includes('400') ||
    message.includes('INVALID_ARGUMENT') ||
    lower.includes('invalid argument') ||
    lower.includes('unsupported language') ||
    lower.includes('language')
  );
}

function isApiKeyInvalidError(message: string): boolean {
  return message.includes('API_KEY_INVALID') || message.toLowerCase().includes('api key not valid');
}

function isServiceUnavailableError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    message.includes('503') ||
    message.includes('UNAVAILABLE') ||
    lower.includes('overloaded') ||
    lower.includes('temporarily unavailable')
  );
}

function extractPcmFromWav(wav: Buffer): Buffer | null {
  if (
    wav.length < 44 ||
    wav.subarray(0, 4).toString('ascii') !== 'RIFF' ||
    wav.subarray(8, 12).toString('ascii') !== 'WAVE'
  ) {
    return null;
  }
  let offset = 12;
  while (offset + 8 <= wav.length) {
    const chunkId = wav.subarray(offset, offset + 4).toString('ascii');
    const chunkSize = wav.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = Math.min(wav.length, dataStart + chunkSize);
    if (chunkId === 'data' && dataEnd > dataStart) {
      return wav.subarray(dataStart, dataEnd);
    }
    offset = dataStart + chunkSize + (chunkSize % 2);
  }
  return null;
}

function extractRetryHint(message: string): string | undefined {
  const match = message.match(/retry in\s+([0-9hms.\s]+?)(?:\.|,| or |$)/i);
  return match?.[1]?.trim() || undefined;
}

let lastTtsRetryHint: string | undefined;

function markTtsModelCooldown(model: string, errMessage: string): void {
  const isDaily = errMessage.toLowerCase().includes('per day');
  const durationMs = isDaily ? 30 * 60_000 : 2 * 60_000;
  ttsModelCooldownUntil.set(model, Date.now() + durationMs);
  const hint = extractRetryHint(errMessage);
  if (hint) lastTtsRetryHint = hint;
}

function getAvailableTtsModels(): string[] {
  const now = Date.now();
  const available = TTS_MODELS.filter((m) => (ttsModelCooldownUntil.get(m) ?? 0) <= now);
  if (available.length > 0) lastTtsRetryHint = undefined;
  return available;
}

function parseRequestBody<T extends object>(raw: unknown): T {
  if (raw && typeof raw === 'object') return raw as T;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('{')) {
      try {
        const parsed: unknown = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object') return parsed as T;
      } catch {
        // Ignore invalid text/plain JSON
      }
    }
  }
  return {} as T;
}

const geminiApiKey = process.env.GEMINI_API_KEY?.trim();

const ai = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

// Audio TTS and transcription require v1beta (SDK 3.0+ defaults to v1).
const audioAi = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 25;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function pruneRateBuckets(now: number): void {
  if (rateBuckets.size <= 500) return;
  for (const [key, value] of rateBuckets.entries()) {
    if (now > value.resetAt) {
      rateBuckets.delete(key);
    }
  }
  if (rateBuckets.size > 1000) {
    rateBuckets.clear();
  }
}

function normalizeHost(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return '';
  return trimmed.replace(/:443$/, '').replace(/:80$/, '');
}

function getAllowedRequestHosts(req: Request): Set<string> {
  const hosts = new Set<string>();
  const forwarded = req.headers['x-forwarded-host'];
  if (typeof forwarded === 'string') {
    for (const part of forwarded.split(',')) {
      const normalized = normalizeHost(part);
      if (normalized) hosts.add(normalized);
    }
  }
  if (typeof req.headers.host === 'string') {
    const normalized = normalizeHost(req.headers.host);
    if (normalized) hosts.add(normalized);
  }
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    try {
      const normalized = normalizeHost(new URL(appUrl).host);
      if (normalized) {
        hosts.add(normalized);
        if (normalized.startsWith('ais-dev-')) {
          hosts.add(normalized.replace(/^ais-dev-/, 'ais-pre-'));
        } else if (normalized.startsWith('ais-pre-')) {
          hosts.add(normalized.replace(/^ais-pre-/, 'ais-dev-'));
        }
      }
    } catch {
      // Ignore malformed APP_URL
    }
  }
  return hosts;
}

function sameOriginMiddleware(req: Request, res: Response, next: NextFunction): void {
  const secFetchSite =
    typeof req.headers['sec-fetch-site'] === 'string'
      ? req.headers['sec-fetch-site'].trim().toLowerCase()
      : '';
  if (secFetchSite === 'same-origin') {
    next();
    return;
  }

  const originHeader = req.headers.origin;
  if (typeof originHeader === 'string' && originHeader.trim() !== '') {
    try {
      const originHost = normalizeHost(new URL(originHeader).host);
      const allowedHosts = getAllowedRequestHosts(req);
      if (allowedHosts.size > 0 && allowedHosts.has(originHost)) {
        next();
        return;
      }
      console.warn(
        `[origin-check] blocked path=${req.path} origin=${originHost} host=${String(req.headers.host || '')} xfwd=${String(req.headers['x-forwarded-host'] || '')} sfs=${secFetchSite}`
      );
      res.status(403).json({ error: 'FORBIDDEN_ORIGIN' });
      return;
    } catch {
      console.warn(
        `[origin-check] invalid origin path=${req.path} host=${String(req.headers.host || '')} sfs=${secFetchSite}`
      );
      res.status(403).json({ error: 'FORBIDDEN_ORIGIN' });
      return;
    }
  }

  if (secFetchSite === 'cross-site') {
    console.warn(
      `[origin-check] blocked cross-site no-origin path=${req.path} host=${String(req.headers.host || '')} xfwd=${String(req.headers['x-forwarded-host'] || '')}`
    );
    res.status(403).json({ error: 'FORBIDDEN_ORIGIN' });
    return;
  }
  next();
}

function rateLimitMiddleware(req: Request, res: Response, next: NextFunction): void {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  pruneRateBuckets(now);
  const entry = rateBuckets.get(clientIp);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(clientIp, { count: 1, resetAt: now + RATE_WINDOW_MS });
    next();
    return;
  }
  if (entry.count >= RATE_MAX_REQUESTS) {
    res.status(429).json({
      error: 'Too many assistant requests. Please wait a minute and try again.',
    });
    return;
  }
  entry.count += 1;
  next();
}

function clampString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

const AMHARIC_SPEECH_REPLACEMENTS: Array<[RegExp, string]> = [
  [/ab\s*mobil\.com/gi, 'ኤቢ ሞባይል'],
  [/\bab\s*mobil\b/gi, 'ኤቢ ሞባይል'],
  [/\b(?:Walk[- ]?in(?:\s+Customer)?|Customer\s+Walk)\b/gi, 'ቀጥታ ገዢ ደንበኛ'],
  [/\bETB\s*(\d[\d,]*)(?:\.00)?(?=\b|\s|$|[.,!?፣።])/gi, '$1 ብር'],
  [/(\d[\d,]*)\.00(?=\s*(?:ብር|ETB))/gi, '$1'],
  [/\bETB\b/gi, 'ብር'],
  [/\bUSD\b/gi, 'ዶላር'],
  [/\bPOS\b/gi, 'የሽያጭ መስኮት'],
  [/\bIMEI\b/gi, 'አይ ኤም ኢ አይ'],
  [/\bSKU\b/gi, 'መለያ ቁጥር'],
  [/\bGoogle\b/gi, 'ጉግል'],
  [/\bTelebirr\b/gi, 'ቴሌብር'],
  [/\bCBE\b/gi, 'ሲቢኢ'],
  [/\bSamsung\b/gi, 'ሳምሰንግ'],
  [/\bGalaxy\b/gi, 'ጋላክሲ'],
  [/\biPhone\b/gi, 'አይፎን'],
  [/\bApple\b/gi, 'አፕል'],
  [/\bAirPods\b/gi, 'ኤርፖድስ'],
  [/\bXiaomi\b/gi, 'ሻዎሚ'],
  [/\bRedmi\b/gi, 'ሬድሚ'],
  [/\bPoco\b/gi, 'ፖኮ'],
  [/\bTecno\b/gi, 'ቴክኖ'],
  [/\bSpark\b/gi, 'ስፓርክ'],
  [/\bCamon\b/gi, 'ካሞን'],
  [/\bInfinix\b/gi, 'ኢንፊኒክስ'],
  [/\bHuawei\b/gi, 'ሁዋዌ'],
  [/\bNokia\b/gi, 'ኖኪያ'],
  [/\bOppo\b/gi, 'ኦፖ'],
  [/\bVivo\b/gi, 'ቪቮ'],
  [/\bItel\b/gi, 'አይቴል'],
  [/\bUltra\b/gi, 'አልትራ'],
  [/\bPro\b/gi, 'ፕሮ'],
  [/\bMax\b/gi, 'ማክስ'],
  [/\bPlus\b/gi, 'ፕላስ'],
  [/\bLite\b/gi, 'ላይት'],
  [/\bMini\b/gi, 'ሚኒ'],
  [/\bPower\s*banks?\b/gi, 'ፓወርባንክ'],
  [/\bChargers?\b/gi, 'ቻርጀር'],
  [/\bAdapters?\b/gi, 'አዳፕተር'],
  [/\bBatter(?:y|ies)\b/gi, 'ባትሪ'],
  [/\bScreens?\b/gi, 'ስክሪን'],
  [/\bGlass\b/gi, 'መስታወት'],
  [/\b(?:Cases?|Covers?)\b/gi, 'ከቨር'],
  [/\bCables?\b/gi, 'ኬብል'],
  [/\bEarbuds?\b/gi, 'ኢርባድስ'],
  [/\bHeadsets?\b/gi, 'ሄድሴት'],
  [/\bFlash(?:\s+drives?)?\b/gi, 'ፍላሽ'],
  [/\bMemory\b/gi, 'ሚሞሪ'],
  [/\bCards?\b/gi, 'ካርድ'],
  [/\bType-?C\b/gi, 'ታይፕ ሲ'],
  [/\bUSB\b/gi, 'ዩኤስቢ'],
  [/(\d+)\s*GB\b/gi, '$1 ጂቢ'],
  [/(\d+)\s*TB\b/gi, '$1 ቲቢ'],
  [/(\d+)\s*MB\b/gi, '$1 ሜጋባይት'],
  [/\bGB\b/gi, 'ጂቢ'],
  [/\b5G\b/gi, 'ፋይቭ ጂ'],
  [/\b4G\b/gi, 'ፎር ጂ'],
  [/\bSIM\b/gi, 'ሲም'],
  [/\bWi-?Fi\b/gi, 'ዋይፋይ'],
  [/\bBluetooth\b/gi, 'ብሉቱዝ'],
];

function sanitizeTextForSpeech(raw: unknown, isAmharic: boolean): string {
  if (typeof raw !== 'string') return '';
  let text = raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200D\uFEFF]/g, ' ')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^[ \t]*[#•▪*-]+[ \t]*/gm, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/["“”‘’[\]{}<>~^\\]/g, ' ')
    .replace(/\r\n/g, '\n');

  if (isAmharic) {
    for (const [pattern, replacement] of AMHARIC_SPEECH_REPLACEMENTS) {
      text = text.replace(pattern, replacement);
    }
    text = text
      .replace(/\s*[—–|·]\s*/g, '፣ ')
      .replace(/፦\s*/g, '፣ ')
      .replace(/(?<!\d):(?!\d)\s*/g, '፣ ')
      .replace(/([።!?])\s*\n+/g, '$1 ')
      .replace(/([፣፤,;])\s*\n+/g, '$1 ')
      .replace(/\n{2,}/g, '። ')
      .replace(/\n/g, '፣ ')
      .replace(/\s*\/\s*/g, ' ወይም ')
      .replace(/[()]/g, ' ')
      .replace(/[፣,]{2,}/g, '፣')
      .replace(/[።.]{2,}/g, '።')
      .replace(/፣\s*([።!?])/g, '$1')
      .replace(/([።!?])\s*፣/g, '$1');
  } else {
    text = text
      .replace(/ab\s*mobil\.com/gi, 'A B Mobile')
      .replace(/\bab\s*mobil\b/gi, 'A B Mobile')
      .replace(/\bETB\s*(\d[\d,]*)\.00\b/gi, '$1 birr')
      .replace(/\bETB\s*(\d[\d,]*)/gi, '$1 birr')
      .replace(/\bETB\b/gi, 'birr')
      .replace(/\s*[—–|·]\s*/g, ', ')
      .replace(/([.!?])\s*\n+/g, '$1 ')
      .replace(/\n{2,}/g, '. ')
      .replace(/\n/g, ', ')
      .replace(/[()]/g, ' ')
      .replace(/,{2,}/g, ',')
      .replace(/\.{2,}/g, '.');
  }

  const cleaned = text.replace(/\s{2,}/g, ' ').trim();
  if (cleaned.length <= 750) return cleaned;
  const slice = cleaned.slice(0, 750);
  const lastBreak = Math.max(slice.lastIndexOf('።'), slice.lastIndexOf('. '), slice.lastIndexOf(' '));
  return (lastBreak > 300 ? slice.slice(0, lastBreak + 1) : slice).trim();
}

function buildSpeechStyle(isAmharic: boolean): string {
  return isAmharic
    ? ''
    : 'Natural, warm, calm adult male shop assistant voice speaking clearly at a steady conversational pace.';
}

function parseHistory(raw: unknown): ChatHistoryMessage[] {
  if (!Array.isArray(raw)) return [];
  const parsed: ChatHistoryMessage[] = [];
  for (const item of raw.slice(-4)) {
    if (!item || typeof item !== 'object') continue;
    const record = item as { role?: unknown; text?: unknown };
    const role = record.role === 'assistant' ? 'assistant' : record.role === 'user' ? 'user' : null;
    const text = clampString(record.text, 800);
    if (role && text) {
      parsed.push({ role, text });
    }
  }
  return parsed;
}

function serializeShopContext(raw: unknown): string {
  if (!raw || typeof raw !== 'object') return '{}';
  try {
    const serialized = JSON.stringify(raw);
    return serialized.slice(0, 24_000);
  } catch {
    return '{}';
  }
}

function buildChatPrompt(body: AiChatRequestBody) {
  const message = clampString(body.message, 1500);
  const language: 'am' | 'en' = body.language === 'am' ? 'am' : 'en';
  const history = parseHistory(body.history);
  const contextJson = serializeShopContext(body.shopContext);

  const systemInstruction =
    language === 'am'
      ? [
          'You are the polite, helpful Ethiopian male shop assistant for "ab mobil.com" (a mobile phone and accessories shop in Ethiopia).',
          'Use ONLY the numbers, products, prices, and names from the LIVE SHOP JSON below. Never guess or invent data.',
          'Note: `todaySales.count` is the number of sales/transactions (የሽያጭ ብዛት / ግብይቶች), NOT individual items sold.',
          'Amharic language quality rules (CRITICAL — your reply is read aloud):',
          '- Write fluent, idiomatic, native Ethiopian Amharic using the polite "እርስዎ" register (never informal "አንተ" like "አደርክ" or "አለህ").',
          '- Skip greetings like "እንደምን አደርክ" or "እንኳን ደህና መጡ" unless the user only says hello. Go straight to a clear, warm answer.',
          '- Write 1 to 3 short, natural spoken sentences (no bullets unless listing 4 or more items, no markdown **, no emojis).',
          '- Use Ethiopian punctuation (። ፣ ፤ ፦); never use ASCII ":" inside Amharic.',
          '- Always write "ብር" (never "ETB"), drop trailing ".00", spell "ዕቃ/ዕቃዎች" consistently, and always write "ቀጥታ ገዢ ደንበኛ" instead of "Walk-in Customer".',
          '- Avoid stiff literal English translations (say "ጠቅላላ ሽያጭ", "የተገኘው ትርፍ", "ሙሉ በሙሉ አልቋል", "2 ፍሬ ብቻ ቀርቷል").',
          '- Understand Amharic transliteration (e.g. "yaleqe eqa", "snt qere", "shiyach", "bdr"). Switch to English only if the user clearly writes in English.',
          'Examples of ideal tone:',
          'Q: የዛሬ ሽያጭ ስንት ነው? -> A: ዛሬ በዋና ሱቅ 2 ሽያጭ ተካሂዷል። ጠቅላላ ገቢው 15,000 ብር ሲሆን 3,000 ብር ትርፍ ተገኝቷል።',
          'Q: ያለቀ ዕቃ አለ? -> A: አዎን፣ iPhone 13 Charger ሙሉ በሙሉ አልቋል። በተጨማሪም Samsung A15 ሁለት ፍሬ ብቻ ስለቀረ ማስገባት ያስፈልግዎታል።',
        ].join('\n')
      : [
          'You are the polite, helpful male shop assistant for "ab mobil.com", a mobile phone and accessories retail shop in Ethiopia (currency: birr).',
          'Use ONLY the numbers, products, prices, and names from the LIVE SHOP JSON below. Never invent data.',
          'Note: `todaySales.count` is the number of sales/transactions, not necessarily individual items.',
          'Keep replies crisp, natural, and voice-friendly: 1 to 3 short sentences (use "-" bullets only for 4+ items). No markdown **, no emojis, skip repeating the question.',
          'If the user writes in Amharic or Amharic transliteration, reply in fluent, polite Ethiopian Amharic ("እርስዎ" register, using "ብር").',
        ].join('\n');

  const parts = [`LIVE SHOP JSON:\n${contextJson}`];
  if (history.length > 0) {
    parts.push(
      `RECENT:\n${history
        .map((t) => `${t.role === 'user' ? 'U' : 'A'}: ${t.text}`)
        .join('\n')}`
    );
  }
  parts.push(`Q: ${message}`);

  return {
    message,
    language,
    systemInstruction,
    promptInput: parts.join('\n\n'),
  };
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), payment=(), microphone=(self)');
    if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });
  app.use(express.json({ limit: '512kb' }));
  app.use(express.text({ type: 'text/plain', limit: '512kb' }));
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
      res.status(400).json({ error: 'INVALID_JSON' });
      return;
    }
    next(err);
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  const manifestJson = JSON.stringify({
    id: '/',
    name: 'ab mobil.com',
    short_name: 'ab mobil',
    description:
      'Mobile shop management for smartphone IMEI tracking, accessory inventory, POS sales, customer credit, and multi-branch operations.',
    theme_color: '#0A162E',
    background_color: '#0A162E',
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    orientation: 'portrait-primary',
    lang: 'en',
    start_url: '/',
    scope: '/',
    prefer_related_applications: false,
    icons: [
      { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/pwa-maskable-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  });

  app.get('/manifest.webmanifest', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.send(manifestJson);
  });

  app.post('/api/ai/chat/stream', sameOriginMiddleware, rateLimitMiddleware, async (req: Request, res: Response) => {
    if (!ai) {
      res.status(503).json({ error: 'AI_NOT_CONFIGURED' });
      return;
    }

    const built = buildChatPrompt(parseRequestBody<AiChatRequestBody>(req.body));
    if (!built.message) {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }

    const abortController = new AbortController();
    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
        abortController.abort();
      }
    });

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const writeEvent = (payload: Record<string, unknown>) => {
      if (!clientClosed && !res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    const timer = setTimeout(() => {
      abortController.abort();
    }, 18_000);

    try {
      const stream = await ai.interactions.create(
        {
          model: 'gemini-3.5-flash-lite',
          input: built.promptInput,
          system_instruction: built.systemInstruction,
          generation_config: { thinking_level: 'minimal' },
          stream: true,
          store: false,
        },
        { maxRetries: 0, timeout: 16_000, signal: abortController.signal }
      );

      let emitted = 0;
      for await (const event of stream) {
        if (clientClosed) break;
        if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
          emitted += event.delta.text.length;
          writeEvent({ delta: event.delta.text });
        }
      }

      if (!clientClosed) {
        if (emitted === 0) {
          writeEvent({ error: 'Assistant returned an empty response.' });
        } else {
          writeEvent({ done: true });
        }
      }
    } catch (error) {
      if (!clientClosed) {
        const msg = error instanceof Error ? error.message : 'Failed to generate AI response.';
        console.warn(`[AI chat stream] failed: ${msg.slice(0, 220)}`);
        writeEvent({
          error: isRateLimitError(msg) ? 'AI_QUOTA_EXCEEDED' : 'AI_REQUEST_FAILED',
        });
      }
    } finally {
      clearTimeout(timer);
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  app.post('/api/ai/chat', sameOriginMiddleware, rateLimitMiddleware, async (req: Request, res: Response) => {
    if (!ai) {
      res.status(503).json({ error: 'AI_NOT_CONFIGURED' });
      return;
    }

    const built = buildChatPrompt(parseRequestBody<AiChatRequestBody>(req.body));
    if (!built.message) {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }

    try {
      const interaction = await ai.interactions.create(
        {
          model: 'gemini-3.5-flash-lite',
          input: built.promptInput,
          system_instruction: built.systemInstruction,
          generation_config: { thinking_level: 'minimal' },
          store: false,
        },
        { maxRetries: 0, timeout: 18_000 }
      );

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({
          error: 'Assistant returned an empty response. Please try again.',
        });
        return;
      }

      res.json({ reply });
    } catch (error) {
      const errMessage =
        error instanceof Error ? error.message : 'Failed to generate AI response.';
      const statusCode = isRateLimitError(errMessage)
        ? 429
        : errMessage.includes('403') || errMessage.includes('PERMISSION_DENIED')
        ? 403
        : errMessage.toLowerCase().includes('timeout')
        ? 504
        : 500;
      console.warn(`[AI chat] failed (${statusCode}): ${errMessage.slice(0, 220)}`);
      const safeError = isRateLimitError(errMessage)
        ? 'AI_QUOTA_EXCEEDED'
        : statusCode === 504
        ? 'REQUEST_TIMEOUT'
        : 'AI_REQUEST_FAILED';
      res.status(statusCode).json({ error: safeError });
    }
  });

  const parseTtsInput = (req: Request, res: Response) => {
    const body = parseRequestBody<AiTtsRequestBody>(req.body);
    const rawText = typeof body.text === 'string' ? body.text : '';
    const hasEthiopic = /[\u1200-\u137F]/.test(rawText);
    const isAmharic = hasEthiopic || body.language === 'am';
    let spokenText = sanitizeTextForSpeech(rawText, isAmharic);
    if (!/[\p{L}\p{N}]/u.test(spokenText)) {
      const fallback = rawText
        .replace(/[\u0000-\u001F\u007F\u200B-\u200D\uFEFF*`#]/g, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim()
        .slice(0, 750);
      spokenText = /[\p{L}\p{N}]/u.test(fallback) ? fallback : '';
    }
    if (!spokenText) {
      res.status(400).json({ error: 'EMPTY_SPEECH_TEXT' });
      return null;
    }
    const requestedVoice = typeof body.voice === 'string' ? body.voice.trim() : '';
    const voice = ALLOWED_MALE_VOICES.has(requestedVoice) ? requestedVoice : DEFAULT_TTS_VOICE;
    return {
      spokenText,
      isAmharic,
      voice,
      speechStyle: buildSpeechStyle(isAmharic),
      cacheKey: `${voice}|${isAmharic ? 'am' : 'en'}|${spokenText}`,
    };
  };

  const buildTtsInput = (spokenText: string, speechStyle: string) => {
    if (!speechStyle) return spokenText;
    return [
      {
        type: 'text' as const,
        text: spokenText,
        annotations: [{ type: 'speech_metadata' as const, style: speechStyle }],
      },
    ];
  };

  const simplifyForSafeTts = (text: string): string =>
    text
      .replace(/[^\p{L}\p{N}\s.,!?።፣፤'-]/gu, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim()
      .slice(0, 350);

  const sendTtsFailure = (res: Response, lastErrorMessage: string, sawRateLimit: boolean) => {
    if (sawRateLimit) {
      res.status(429).json({
        error: 'TTS_QUOTA_EXCEEDED',
        ...(lastTtsRetryHint ? { retryAfter: lastTtsRetryHint } : {}),
      });
      return;
    }
    if (isApiKeyInvalidError(lastErrorMessage)) {
      res.status(401).json({ error: 'API_KEY_INVALID' });
      return;
    }
    const statusCode =
      lastErrorMessage.includes('403') || lastErrorMessage.includes('PERMISSION_DENIED')
        ? 403
        : isServiceUnavailableError(lastErrorMessage)
        ? 503
        : lastErrorMessage.toLowerCase().includes('timeout') ||
          lastErrorMessage.toLowerCase().includes('abort')
        ? 504
        : 502;
    console.warn(`[TTS] failed (${statusCode}): ${lastErrorMessage.slice(0, 220)}`);
    const safeError =
      statusCode === 503
        ? 'TTS_UNAVAILABLE'
        : statusCode === 504
        ? 'REQUEST_TIMEOUT'
        : 'TTS_REQUEST_FAILED';
    res.status(statusCode).json({ error: safeError });
  };

  app.post('/api/ai/tts/stream', sameOriginMiddleware, rateLimitMiddleware, async (req: Request, res: Response) => {
    if (!audioAi) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }

    const parsed = parseTtsInput(req, res);
    if (!parsed) return;
    const { spokenText, isAmharic, voice, speechStyle, cacheKey } = parsed;

    const sendPcmHeaders = () => {
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('X-Audio-Sample-Rate', String(TTS_SAMPLE_RATE));
      res.setHeader('X-Audio-Channels', '1');
      res.setHeader('X-Audio-Format', 'pcm_s16le');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Accel-Buffering', 'no');
      res.setHeader('X-Content-Type-Options', 'nosniff');
    };

    const cachedPcm = getCachedTtsPcm(cacheKey);
    if (cachedPcm) {
      sendPcmHeaders();
      res.send(cachedPcm);
      return;
    }

    const models = getAvailableTtsModels();
    if (models.length === 0) {
      sendTtsFailure(res, 'TTS_QUOTA_EXCEEDED', true);
      return;
    }

    const activeAttemptControllers = new Set<AbortController>();
    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
        for (const ctrl of activeAttemptControllers) {
          ctrl.abort();
        }
      }
    });

    let headersSent = false;
    const recordedChunks: Buffer[] = [];
    let lastErrorMessage = 'Failed to stream assistant speech.';
    let sawRateLimit = false;
    const preAudioDeadlineAt = Date.now() + 24_000;

    const pipeModel = async (
      model: string,
      speechLanguage?: string,
      overrideText?: string,
      useStyle = true
    ) => {
      const speechEntry: { voice: string; language?: string } = { voice };
      if (speechLanguage) {
        speechEntry.language = speechLanguage;
      }
      const attemptController = new AbortController();
      activeAttemptControllers.add(attemptController);
      let idleTimer: ReturnType<typeof setTimeout> | null = null;
      const armIdleTimer = (ms: number) => {
        if (idleTimer !== null) clearTimeout(idleTimer);
        idleTimer = setTimeout(() => attemptController.abort(), ms);
      };
      const remainingBudget = Math.max(4_000, preAudioDeadlineAt - Date.now());
      armIdleTimer(Math.min(11_000, remainingBudget));

      try {
        const stream = await audioAi.interactions.create(
          {
            model,
            input: buildTtsInput(overrideText ?? spokenText, useStyle ? speechStyle : ''),
            response_format: { type: 'audio' },
            generation_config: { speech_config: [speechEntry] },
            stream: true,
            store: false,
          },
          { maxRetries: 0, timeout: 11_000, signal: attemptController.signal }
        );

        for await (const event of stream) {
          if (clientClosed) break;
          if (event.event_type === 'step.delta' && event.delta?.type === 'audio' && event.delta.data) {
            armIdleTimer(12_000);
            const pcmChunk = Buffer.from(event.delta.data, 'base64');
            if (pcmChunk.length === 0) continue;
            recordedChunks.push(pcmChunk);
            if (!headersSent) {
              headersSent = true;
              sendPcmHeaders();
              res.flushHeaders();
            }
            res.write(pcmChunk);
          }
        }
      } finally {
        if (idleTimer !== null) clearTimeout(idleTimer);
        activeAttemptControllers.delete(attemptController);
      }
    };

    try {
      for (const model of models) {
        if (clientClosed || headersSent || Date.now() >= preAudioDeadlineAt) break;
        const attempts: Array<{ lang?: string; text?: string; style: boolean }> = [
          { lang: isAmharic ? 'am-ET' : 'en-US', style: !isAmharic },
          { lang: undefined, style: false },
          { lang: undefined, text: simplifyForSafeTts(spokenText), style: false },
        ];
        for (const attempt of attempts) {
          if (clientClosed || headersSent || Date.now() >= preAudioDeadlineAt) break;
          if (attempt.text !== undefined && !/[\p{L}\p{N}]/u.test(attempt.text)) break;
          try {
            await pipeModel(model, attempt.lang, attempt.text, attempt.style);
            if (headersSent) break;
          } catch (err) {
            if (clientClosed || headersSent) throw err;
            const msg = err instanceof Error ? err.message : '';
            lastErrorMessage = msg || lastErrorMessage;
            if (isRateLimitError(msg)) {
              sawRateLimit = true;
              markTtsModelCooldown(model, msg);
              break;
            }
            if (isApiKeyInvalidError(msg)) break;
            if (!isInvalidArgError(msg)) break;
          }
        }
        if (isApiKeyInvalidError(lastErrorMessage)) break;
      }

      if (headersSent && !clientClosed && recordedChunks.length > 0) {
        setCachedTtsPcm(cacheKey, Buffer.concat(recordedChunks));
      }

      if (!res.writableEnded) {
        if (!headersSent) {
          sendTtsFailure(res, lastErrorMessage, sawRateLimit);
        } else {
          res.end();
        }
      }
    } catch (error) {
      if (!res.writableEnded) {
        if (!headersSent) {
          const errMessage =
            error instanceof Error ? error.message : 'Failed to stream assistant speech.';
          sendTtsFailure(res, errMessage, isRateLimitError(errMessage));
        } else {
          res.end();
        }
      }
    }
  });

  app.post('/api/ai/tts', sameOriginMiddleware, rateLimitMiddleware, async (req: Request, res: Response) => {
    if (!audioAi) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const parsed = parseTtsInput(req, res);
    if (!parsed) return;
    const { spokenText, isAmharic, voice, speechStyle, cacheKey } = parsed;

    const cachedPcm = getCachedTtsPcm(cacheKey);
    if (cachedPcm) {
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(wrapPcmAsWav(cachedPcm));
      return;
    }

    const models = getAvailableTtsModels();
    if (models.length === 0) {
      sendTtsFailure(res, 'TTS_QUOTA_EXCEEDED', true);
      return;
    }

    const activeUnaryControllers = new Set<AbortController>();
    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
        for (const ctrl of activeUnaryControllers) {
          ctrl.abort();
        }
      }
    });

    const unaryDeadlineAt = Date.now() + 26_000;

    const runTts = async (
      model: string,
      speechLanguage?: string,
      overrideText?: string,
      useStyle = true
    ) => {
      const speechEntry: { voice: string; language?: string } = { voice };
      if (speechLanguage) {
        speechEntry.language = speechLanguage;
      }
      const attemptController = new AbortController();
      activeUnaryControllers.add(attemptController);
      const attemptTimeout = Math.min(13_000, Math.max(4_000, unaryDeadlineAt - Date.now()));
      const timer = setTimeout(() => attemptController.abort(), attemptTimeout);
      try {
        return await audioAi.interactions.create(
          {
            model,
            input: buildTtsInput(overrideText ?? spokenText, useStyle ? speechStyle : ''),
            response_format: { type: 'audio' },
            generation_config: { speech_config: [speechEntry] },
            store: false,
          },
          { maxRetries: 0, timeout: attemptTimeout, signal: attemptController.signal }
        );
      } finally {
        clearTimeout(timer);
        activeUnaryControllers.delete(attemptController);
      }
    };

    let lastErrorMessage = 'Failed to generate assistant speech.';
    let sawRateLimit = false;

    for (const model of models) {
      if (clientClosed || Date.now() >= unaryDeadlineAt) break;
      const attempts: Array<{ lang?: string; text?: string; style: boolean }> = [
        { lang: isAmharic ? 'am-ET' : 'en-US', style: !isAmharic },
        { lang: undefined, style: false },
        { lang: undefined, text: simplifyForSafeTts(spokenText), style: false },
      ];
      for (const attempt of attempts) {
        if (clientClosed || Date.now() >= unaryDeadlineAt) break;
        if (attempt.text !== undefined && !/[\p{L}\p{N}]/u.test(attempt.text)) break;
        try {
          const interaction = await runTts(model, attempt.lang, attempt.text, attempt.style);
          const audio = interaction.output_audio;
          if (!audio?.data) continue;

          const wavBuffer = Buffer.from(audio.data, 'base64');
          const pcmOnly = extractPcmFromWav(wavBuffer);
          if (pcmOnly) {
            setCachedTtsPcm(cacheKey, pcmOnly);
          }
          res.setHeader('Content-Type', audio.mime_type || 'audio/wav');
          res.setHeader('Cache-Control', 'no-store');
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.send(wavBuffer);
          return;
        } catch (err) {
          const msg = err instanceof Error ? err.message : '';
          lastErrorMessage = msg || lastErrorMessage;
          if (isRateLimitError(msg)) {
            sawRateLimit = true;
            markTtsModelCooldown(model, msg);
            break;
          }
          if (isApiKeyInvalidError(msg)) break;
          if (!isInvalidArgError(msg)) break;
        }
      }
      if (isApiKeyInvalidError(lastErrorMessage)) break;
    }

    if (!res.writableEnded && !clientClosed) {
      sendTtsFailure(res, Date.now() >= unaryDeadlineAt ? 'timeout' : lastErrorMessage, sawRateLimit);
    }
  });

  const distDir = path.resolve(__dirname, 'dist');
  const shouldServeDist =
    process.env.NODE_ENV === 'production' ||
    (fs.existsSync(distDir) && process.env.NODE_ENV !== 'development');

  if (!shouldServeDist) {
    app.get('/sw.js', (_req: Request, res: Response) => {
      res.status(404).end();
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    if (fs.existsSync(distDir)) {
      app.use(
        express.static(distDir, {
          setHeaders: (res, filePath) => {
            if (
              filePath.endsWith('sw.js') ||
              filePath.endsWith('manifest.webmanifest') ||
              filePath.endsWith('registerSW.js') ||
              filePath.endsWith('index.html')
            ) {
              res.setHeader('Cache-Control', 'no-cache, must-revalidate');
            }
            if (filePath.endsWith('.webmanifest')) {
              res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            }
          },
        })
      );
      app.use('/api', (_req: Request, res: Response) => {
        res.status(404).json({ error: 'API route not found.' });
      });
      app.get('*', (_req: Request, res: Response) => {
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(
      `Server started on port ${port} (mode=${process.env.NODE_ENV || 'development'}, aiConfigured=${Boolean(ai)}).`
    );
  });
}

void startServer();
