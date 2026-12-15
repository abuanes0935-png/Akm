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

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const interaction = await Promise.race([
        ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: promptInput,
          system_instruction: systemInstruction,
          store: false,
        }),
        new Promise<never>((_resolve, reject) => {
          setTimeout(() => {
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
