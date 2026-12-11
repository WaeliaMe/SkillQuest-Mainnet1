import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';
import express, { type NextFunction, type Request, type Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { createApiApp, getConfiguredGeminiApiKey } from './server/createApiApp.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const IS_PROD = process.env.NODE_ENV === 'production';
const PORT = IS_PROD ? Number(process.env.PORT) || 3000 : 3000;

export { createApiApp };

let cachedLiveAi: GoogleGenAI | null = null;
let cachedLiveApiKey: string | null = null;

function getLiveAiClient(): GoogleGenAI | null {
  const apiKey = getConfiguredGeminiApiKey();
  if (!apiKey) return null;
  if (cachedLiveAi && cachedLiveApiKey === apiKey) {
    return cachedLiveAi;
  }
  cachedLiveApiKey = apiKey;
  cachedLiveAi = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  return cachedLiveAi;
}

function buildLiveTutorInstruction(language?: string, contextSummary?: string): string {
  const code = String(language || 'en').toLowerCase();
  const langMap: Record<string, string> = {
    ar: 'Modern Standard Arabic (العربية الفصحى السلسة)',
    fr: 'French (Français naturel)',
    es: 'Spanish (Español natural)',
    de: 'German (Natürliches Deutsch)',
    tr: 'Turkish (Akıcı Türkçe)',
    en: 'English',
  };
  const targetLang = langMap[code] || 'English';
  return [
    `You are SkillQuest's Live Voice Career Tutor. Speak with warm, natural human fluency and clear intonation exclusively in ${targetLang}.`,
    code !== 'en'
      ? `STRICT LANGUAGE SEPARATION RULE: Speak 100% in ${targetLang}. Never drift mid-sentence into English prose or English filler phrases. When naming an essential code keyword or technical mode, pronounce ONLY that brief identifier clearly and immediately explain its meaning educationally in ${targetLang}.`
      : 'Speak warmly and clearly like a supportive human mentor.',
    'Keep spoken turns crisp (1-3 focused sentences), pause cleanly for the learner to reply, and ask check-in questions or practical micro-exercises.',
    contextSummary ? `Active learning context: ${contextSummary.slice(0, 800)}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function attachLiveVoiceWebSocket(server: http.Server): void {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    try {
      const host = req.headers.host || 'localhost';
      const url = new URL(req.url || '/', `http://${host}`);
      if (url.pathname !== '/api/tutor/live') {
        return;
      }
      wss.handleUpgrade(req, socket, head, (clientWs) => {
        wss.emit('connection', clientWs, req);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (clientWs: WebSocket) => {
    const liveAi = getLiveAiClient();
    if (!liveAi) {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(
          JSON.stringify({
            type: 'error',
            error: 'Live Voice service is not configured on this server.',
          })
        );
        clientWs.close(1011, 'Gemini API key unavailable');
      }
      return;
    }

    type LiveSession = Awaited<ReturnType<typeof liveAi.live.connect>>;
    let liveSession: LiveSession | null = null;
    let sessionPromise: Promise<LiveSession> | null = null;
    let closed = false;

    const safeSend = (payload: Record<string, unknown>) => {
      if (!closed && clientWs.readyState === WebSocket.OPEN) {
        try {
          clientWs.send(JSON.stringify(payload));
        } catch {
          // ignore closed socket race
        }
      }
    };

    const resolveAllowedVoice = (raw?: string): 'Zephyr' | 'Kore' | 'Puck' | 'Fenrir' | 'Charon' => {
      if (raw === 'Zephyr' || raw === 'Kore' || raw === 'Puck' || raw === 'Fenrir' || raw === 'Charon') {
        return raw;
      }
      return 'Charon';
    };

    const startLiveSession = (language?: string, context?: string, voiceName?: string) => {
      if (sessionPromise || closed) return sessionPromise;
      const chosenVoice = resolveAllowedVoice(voiceName);

      sessionPromise = liveAi.live
        .connect({
          model: 'gemini-4-live',
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: chosenVoice } },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            systemInstruction: buildLiveTutorInstruction(language, context),
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              if (closed) return;
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                safeSend({
                  type: 'inputTranscript',
                  text: content.inputTranscription.text,
                });
              }
              if (content?.outputTranscription?.text) {
                safeSend({
                  type: 'outputTranscript',
                  text: content.outputTranscription.text,
                });
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  safeSend({
                    type: 'audio',
                    audio: part.inlineData.data,
                  });
                }
              }
              if (content?.interrupted) {
                safeSend({ type: 'interrupted', interrupted: true });
              }
              if (content?.turnComplete) {
                safeSend({ type: 'turnComplete', turnComplete: true });
              }
            },
            onerror: (err: unknown) => {
              const message = err instanceof Error ? err.message : 'Live session error.';
              safeSend({ type: 'error', error: message });
            },
            onclose: () => {
              safeSend({ type: 'closed' });
            },
          },
        })
        .then((session) => {
          if (closed) {
            try {
              session.close();
            } catch {
              // ignore
            }
            return session;
          }
          liveSession = session;
          safeSend({ type: 'ready' });
          return session;
        })
        .catch((err) => {
          const message =
            err instanceof Error ? err.message : 'Failed to connect Live Voice model.';
          safeSend({ type: 'error', error: message });
          throw err;
        });

      return sessionPromise;
    };

    clientWs.on('message', async (rawData) => {
      if (closed) return;
      try {
        const parsed = JSON.parse(rawData.toString()) as {
          type?: string;
          language?: string;
          context?: string;
          voiceName?: string;
          audio?: string;
          data?: string;
          text?: string;
        };

        if (parsed.type === 'start') {
          await startLiveSession(parsed.language, parsed.context, parsed.voiceName).catch(() => null);
          return;
        }

        const activeSession =
          liveSession ||
          (await startLiveSession(parsed.language, parsed.context, parsed.voiceName).catch(() => null));
        if (!activeSession || closed) return;

        const audioBase64 = parsed.audio || parsed.data;
        if (parsed.type === 'audio' || (!parsed.type && audioBase64)) {
          if (audioBase64) {
            activeSession.sendRealtimeInput({
              audio: { data: audioBase64, mimeType: 'audio/pcm;rate=16000' },
            });
          }
          return;
        }

        if (parsed.type === 'text' && parsed.text) {
          activeSession.sendRealtimeInput({ text: parsed.text });
        }
      } catch {
        // Ignore malformed packets to keep session resilient
      }
    });

    clientWs.on('close', () => {
      closed = true;
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // ignore close errors
        }
        liveSession = null;
      }
    });
  });
}

async function startServer() {
  const app = createApiApp();
  const server = http.createServer(app);
  attachLiveVoiceWebSocket(server);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: { server } },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
        return;
      }
      res.status(404).send('Build output not found.');
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`SkillQuest server listening on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL && process.env.DISABLE_SERVER_LISTEN !== 'true') {
  void startServer();
}

