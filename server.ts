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
const RATE_MAX_REQUESTS = 45;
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

function sanitizeTextForSpeech(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^[ \t]*[#•▪*-]+[ \t]*/gm, '')
    .replace(/—/g, ', ')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ', ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (cleaned.length <= 1200) return cleaned;
  const slice = cleaned.slice(0, 1200);
  const lastBreak = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('።'), slice.lastIndexOf(' '));
  return (lastBreak > 400 ? slice.slice(0, lastBreak + 1) : slice).trim();
}

function parseHistory(raw: unknown): ChatHistoryMessage[] {
  if (!Array.isArray(raw)) return [];
  const parsed: ChatHistoryMessage[] = [];
  for (const item of raw.slice(-10)) {
    if (!item || typeof item !== 'object') continue;
    const record = item as { role?: unknown; text?: unknown };
    const role = record.role === 'assistant' ? 'assistant' : record.role === 'user' ? 'user' : null;
    const text = clampString(record.text, 1500);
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
    return serialized.slice(0, 48_000);
  } catch {
    return '{}';
  }
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/ai/chat', rateLimitMiddleware, async (req: Request, res: Response) => {
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const body = (req.body ?? {}) as AiChatRequestBody;
    const message = clampString(body.message, 2000);
    if (!message) {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }

    const language = body.language === 'am' ? 'am' : 'en';
    const history = parseHistory(body.history);
    const contextJson = serializeShopContext(body.shopContext);

    const systemInstruction = [
      'You are the built-in AI Shop Assistant for "ab mobil.com", a mobile phone and electronics retail management application in Ethiopia (currency: ETB).',
      'Always base numerical and stock answers strictly on the provided LIVE SHOP SNAPSHOT JSON.',
      'Understand English, Amharic script (አማርኛ), and Amharic transliteration (e.g., "yaleqe eqa" = out of stock/low stock items, "beyeslkochu name" = by each phone name, "snt endeqere" = how many remain, "flashi" = flash drive/memory, "battrey" = battery).',
      'When asked about stock, remaining units, phones, accessories (charger, powerbank, screen, flash, battery), or finished/low-stock items:',
      '- ALWAYS call out each item explicitly BY ITS FULL PRODUCT NAME from allInventoryItems / smartphonesByName / outOfStockItems / lowStockItems and state its EXACT remaining quantity (e.g., "0 remaining / አልቋል" or "3 remaining / 3 ቀርቷል").',
      '- List finished (stock = 0) and low-stock items separately and clearly by name so the shop owner immediately knows what to restock.',
      '- Never lump items together without naming them and giving exact remaining counts unless there are none in the catalog.',
      'If a category or item is not yet registered in the shop snapshot, clearly tell the user that no products in that category are registered yet.',
      'Keep answers clear, structured with short "-" bullet lines, and easy to scan.',
      language === 'am'
        ? 'Default response language: Amharic (አማርኛ), unless the user explicitly asks in English.'
        : 'Default response language: English, unless the user writes in Amharic or Amharic transliteration (in which case reply in clear Amharic).',
    ].join('\n');

    const transcriptBlock =
      history.length > 0
        ? history
            .map((turn) => `${turn.role === 'user' ? 'User' : 'Assistant'}: ${turn.text}`)
            .join('\n')
        : 'None';

    const promptInput = [
      `LIVE SHOP SNAPSHOT (JSON):\n${contextJson}`,
      `RECENT CONVERSATION:\n${transcriptBlock}`,
      `CURRENT USER QUESTION:\n${message}`,
    ].join('\n\n');

    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    try {
      const interaction = await Promise.race([
        ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: promptInput,
          system_instruction: systemInstruction,
          store: false,
        }),
        new Promise<never>((_resolve, reject) => {
          timeoutHandle = setTimeout(() => {
            reject(new Error('AI_UPSTREAM_TIMEOUT: Assistant took too long to respond.'));
          }, 15_000);
        }),
      ]);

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
      const statusCode = errMessage.includes('AI_UPSTREAM_TIMEOUT')
        ? 504
        : errMessage.includes('429') || errMessage.includes('RESOURCE_EXHAUSTED')
        ? 429
        : errMessage.includes('403') || errMessage.includes('PERMISSION_DENIED')
        ? 403
        : 500;
      res.status(statusCode).json({ error: errMessage });
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }
  });

  app.post('/api/ai/tts', rateLimitMiddleware, async (req: Request, res: Response) => {
    if (!audioAi) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const body = (req.body ?? {}) as AiTtsRequestBody;
    const spokenText = sanitizeTextForSpeech(body.text);
    if (!spokenText) {
      res.status(400).json({ error: 'Text is required for speech generation.' });
      return;
    }

    const hasEthiopic = /[\u1200-\u137F]/.test(spokenText);
    const isAmharic = hasEthiopic || body.language === 'am';

    const runTts = async (speechLanguage?: string) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const speechEntry: { voice: string; language?: string } = { voice: 'Kore' };
        if (speechLanguage) {
          speechEntry.language = speechLanguage;
        }
        return await Promise.race([
          audioAi.interactions.create({
            model: 'gemini-3.8-flash-lite-tts',
            input: [
              {
                type: 'text',
                text: spokenText,
                annotations: [
                  {
                    type: 'speech_metadata',
                    style: 'Clear, friendly, helpful retail shop assistant',
                  },
                ],
              },
            ],
            response_format: { type: 'audio' },
            generation_config: {
              speech_config: [speechEntry],
            },
            store: false,
          }),
          new Promise<never>((_resolve, reject) => {
            timer = setTimeout(() => {
              reject(new Error('TTS_UPSTREAM_TIMEOUT: Voice generation took too long.'));
            }, 22_000);
          }),
        ]);
      } finally {
        if (timer) clearTimeout(timer);
      }
    };

    try {
      let interaction;
      try {
        interaction = await runTts(isAmharic ? 'am-ET' : 'en-US');
      } catch (firstErr) {
        const msg = firstErr instanceof Error ? firstErr.message : '';
        if (
          isAmharic &&
          !msg.includes('TTS_UPSTREAM_TIMEOUT') &&
          (msg.includes('400') || msg.toLowerCase().includes('language') || msg.includes('INVALID_ARGUMENT'))
        ) {
          // Retry letting Gemini auto-detect language if am-ET locale tag is rejected
          interaction = await runTts(undefined);
        } else {
          throw firstErr;
        }
      }

      // Unary default is a complete WAV file (24kHz, mono, 16-bit, RIFF header included).
      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: 'Voice service returned no audio.' });
        return;
      }

      const wavBuffer = Buffer.from(audio.data, 'base64');
      res.setHeader('Content-Type', audio.mime_type || 'audio/wav');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(wavBuffer);
    } catch (error) {
      const errMessage =
        error instanceof Error ? error.message : 'Failed to generate assistant speech.';
      const statusCode = errMessage.includes('TTS_UPSTREAM_TIMEOUT')
        ? 504
        : errMessage.includes('429') || errMessage.includes('RESOURCE_EXHAUSTED')
        ? 429
        : errMessage.includes('403') || errMessage.includes('PERMISSION_DENIED')
        ? 403
        : 500;
      res.status(statusCode).json({ error: errMessage });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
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
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.use('/api', (_req: Request, res: Response) => {
        res.status(404).json({ error: 'API route not found.' });
      });
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Server started on port ${port}.`);
  });
}

void startServer();
