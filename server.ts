import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import fs from 'fs';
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

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 30;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimitMiddleware(req: Request, res: Response, next: NextFunction): void {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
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
    return serialized.slice(0, 12_000);
  } catch {
    return '{}';
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/ai/chat', rateLimitMiddleware, async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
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
      'Always base numerical answers strictly on the provided live shop snapshot JSON when answering about sales, profit, inventory, IMEI devices, customer debts, expenses, or branches.',
      'If information is not in the snapshot, say so clearly instead of inventing figures.',
      'Respond in concise, practical, plain text (use short bullet points with "-" if listing items, no overly long essays).',
      language === 'am'
        ? 'Default response language: Amharic (አማርኛ), unless the user explicitly writes in English.'
        : 'Default response language: English, unless the user writes in Amharic (or transliterated Amharic), in which case match their preferred language clearly.',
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

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: promptInput,
        system_instruction: systemInstruction,
        store: false,
      });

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
      const statusCode =
        errMessage.includes('429') || errMessage.includes('RESOURCE_EXHAUSTED')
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
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server started on port ${port}.`);
  });
}

void startServer();
