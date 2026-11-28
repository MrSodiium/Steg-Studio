import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizeIp(rawIp: string | undefined | null): string {
  if (!rawIp) return '';
  let ip = rawIp.trim();
  if (ip.startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  // Remove optional port on IPv4
  if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(ip)) {
    ip = ip.split(':')[0];
  }
  return ip;
}

function isPrivateOrLoopbackIp(ip: string): boolean {
  if (!ip) return true;
  if (ip === '::1' || ip === '127.0.0.1' || ip === '0.0.0.0') return true;
  if (ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('169.254.')) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return true;
  if (ip.toLowerCase().startsWith('fc') || ip.toLowerCase().startsWith('fd') || ip.toLowerCase().startsWith('fe80:')) {
    return true;
  }
  return false;
}

function extractClientIp(req: Request): string {
  const cfIp = req.header('cf-connecting-ip');
  if (cfIp) {
    const clean = normalizeIp(cfIp);
    if (clean && !isPrivateOrLoopbackIp(clean)) return clean;
  }

  const forwarded = req.header('x-forwarded-for');
  if (forwarded) {
    const candidates = forwarded.split(',').map((part) => normalizeIp(part));
    const publicIp = candidates.find((ip) => ip && !isPrivateOrLoopbackIp(ip));
    if (publicIp) return publicIp;
    if (candidates[0]) return candidates[0];
  }

  const realIp = normalizeIp(req.header('x-real-ip'));
  if (realIp) return realIp;

  return normalizeIp(req.socket.remoteAddress || req.ip);
}

interface GeoPayload {
  ip: string;
  countryCode: string;
  countryName: string;
  region: string;
  city: string;
  isPrivateIp: boolean;
  source: 'ipwho' | 'ipapi' | 'header' | 'unresolved';
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 3500): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function resolveGeoForRequest(req: Request): Promise<GeoPayload> {
  const clientIp = extractClientIp(req);
  const privateIp = isPrivateOrLoopbackIp(clientIp);

  const headerCountry = (
    req.header('cf-ipcountry') ||
    req.header('x-appengine-country') ||
    req.header('x-vercel-ip-country') ||
    req.header('cloudfront-viewer-country') ||
    ''
  )
    .trim()
    .toUpperCase();

  // Only query geo providers server-side for a real public visitor IP, or let client resolve if loopback
  if (!privateIp && clientIp) {
    const ipwho = await fetchJsonWithTimeout(`https://ipwho.is/${encodeURIComponent(clientIp)}`);
    if (ipwho && ipwho.success !== false && typeof ipwho.country_code === 'string') {
      return {
        ip: typeof ipwho.ip === 'string' ? ipwho.ip : clientIp,
        countryCode: ipwho.country_code.toUpperCase(),
        countryName: typeof ipwho.country === 'string' ? ipwho.country : '',
        region: typeof ipwho.region === 'string' ? ipwho.region : '',
        city: typeof ipwho.city === 'string' ? ipwho.city : '',
        isPrivateIp: false,
        source: 'ipwho',
      };
    }

    const ipapi = await fetchJsonWithTimeout(`https://ipapi.co/${encodeURIComponent(clientIp)}/json/`);
    if (ipapi && typeof ipapi.country_code === 'string') {
      return {
        ip: typeof ipapi.ip === 'string' ? ipapi.ip : clientIp,
        countryCode: ipapi.country_code.toUpperCase(),
        countryName: typeof ipapi.country_name === 'string' ? ipapi.country_name : '',
        region: typeof ipapi.region === 'string' ? ipapi.region : '',
        city: typeof ipapi.city === 'string' ? ipapi.city : '',
        isPrivateIp: false,
        source: 'ipapi',
      };
    }
  }

  if (headerCountry && headerCountry !== 'XX' && headerCountry !== 'T1') {
    return {
      ip: clientIp || '0.0.0.0',
      countryCode: headerCountry,
      countryName: '',
      region: '',
      city: '',
      isPrivateIp: privateIp,
      source: 'header',
    };
  }

  return {
    ip: clientIp || '127.0.0.1',
    countryCode: '',
    countryName: '',
    region: '',
    city: '',
    isPrivateIp: privateIp,
    source: 'unresolved',
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '1mb' }));

  // IP Address & Country Detection Endpoint
  app.get('/api/geo', async (req: Request, res: Response) => {
    try {
      const geo = await resolveGeoForRequest(req);
      res.json(geo);
    } catch {
      res.status(500).json({ error: 'Unable to determine visitor IP location.' });
    }
  });

  // Full-App Translation Endpoint powered by Gemini
  app.post('/api/translate', async (req: Request, res: Response) => {
    const body = req.body as {
      targetLanguageCode?: unknown;
      targetLanguageName?: unknown;
      texts?: unknown;
    };

    const targetCode =
      typeof body?.targetLanguageCode === 'string' ? body.targetLanguageCode.trim() : '';
    const targetName =
      typeof body?.targetLanguageName === 'string' ? body.targetLanguageName.trim() : '';
    const rawTexts = Array.isArray(body?.texts) ? body.texts : null;

    if (!targetCode || !targetName || !rawTexts) {
      res.status(400).json({
        error: 'Missing targetLanguageCode, targetLanguageName, or texts array.',
      });
      return;
    }

    const texts = rawTexts
      .filter((t): t is string => typeof t === 'string')
      .slice(0, 80);

    if (texts.length === 0) {
      res.json({ translations: [] });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Translation API key is not configured. Add GEMINI_API_KEY in Settings > Secrets to enable dynamic translation.',
      });
      return;
    }

    const prompt = [
      `Translate every string in the JSON array below into ${targetName} (BCP-47 code: ${targetCode}).`,
      'Rules:',
      '1. Return ONLY a JSON object matching the schema with a "translations" array of the EXACT same length and order as the input array.',
      '2. Preserve numbers, units (dB, KB, MB, ms, kHz, bpp, px), cryptographic identifiers (AES-256-GCM, PBKDF2, SHA-256, LSB, DCT, DWT, PNG, WAV, JSON, PDF, QR), keyboard shortcuts (Ctrl+K, Alt+1), and punctuation style.',
      '3. Keep UI labels concise and natural in the target language.',
      '4. Do not skip, merge, or split array items.',
      '',
      JSON.stringify(texts),
    ].join('\n');

    const maxAttempts = 2;
    let lastErrorMessage = 'Translation request failed.';
    let lastStatus = 500;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                translations: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Translated strings matching input order and count.',
                },
              },
              required: ['translations'],
            },
          },
        });

        const rawJson = (response.text ?? '').trim();
        const parsed = JSON.parse(rawJson) as { translations?: unknown };
        if (!Array.isArray(parsed.translations)) {
          throw new Error('Malformed translation response structure.');
        }

        const translatedList: unknown[] = parsed.translations;
        const aligned = texts.map((orig, idx) => {
          const candidate = translatedList[idx];
          return typeof candidate === 'string' && candidate.trim().length > 0 ? candidate : orig;
        });

        res.json({ translations: aligned });
        return;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        lastErrorMessage = msg;
        if (msg.includes('403') || msg.includes('PERMISSION_DENIED')) {
          lastStatus = 403;
          break;
        }
        if (msg.includes('400') || msg.includes('API_KEY_INVALID')) {
          lastStatus = 400;
          break;
        }
        if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
          lastStatus = 429;
        }
        if (attempt < maxAttempts - 1) {
          await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
        }
      }
    }

    res.status(lastStatus).json({ error: lastErrorMessage });
  });

  if (IS_PRODUCTION) {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Steg Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Steg Studio server:', err);
  process.exit(1);
});
