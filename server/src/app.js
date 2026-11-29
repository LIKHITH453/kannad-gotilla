import './env.js';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSession, getSession, publicSession, sessionCount } from './negotiation/store.js';
import { applyEvent } from './negotiation/service.js';
import { attachAudio, AUDIO_DIR, audioFile, registeredPhrase } from './audio.js';
import { transcribeSarvam, streamSarvam } from './providers/sarvam.js';
import { nextDemoLine } from './demo.js';
import { recordTurn, metricsSnapshot } from './metrics.js';

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024 } });
const CLIENT_DIST = fileURLToPath(new URL('../../client/dist/', import.meta.url));

fs.mkdirSync(AUDIO_DIR, { recursive: true });

app.disable('x-powered-by');
app.set('trust proxy', process.env.TRUST_PROXY === '1' ? 1 : false);

// Security headers. The CSP permits only self-hosted JS, Google Fonts and the
// data: URLs the client uses for the favicon and the silent audio primer.
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'DENY');
  res.set('Referrer-Policy', 'no-referrer');
  res.set('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()');
  res.set('Cross-Origin-Opener-Policy', 'same-origin');
  res.set('Content-Security-Policy', [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data:",
    "media-src 'self' data:",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; '));
  if (req.secure) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});

// CORS is only needed when the client is served from another origin. With the
// Vite proxy in development and the built client in production, it is same-origin.
const corsOrigin = process.env.CLIENT_ORIGIN;
if (corsOrigin) app.use(cors({ origin: corsOrigin }));
app.use(express.json({ limit: '1mb' }));

const buckets = new Map();
app.use('/api', (req, res, next) => {
  const ip = req.ip || 'local';
  const now = Date.now();
  const bucket = buckets.get(ip) || { count: 0, reset: now + 60_000 };
  if (now > bucket.reset) {
    bucket.count = 0;
    bucket.reset = now + 60_000;
  }
  bucket.count += 1;
  buckets.set(ip, bucket);
  if (bucket.count > 180) return res.status(429).json({ error: 'rate_limited' });
  return next();
});

function badRequest(message, code = 'bad_request') {
  const error = new Error(message);
  error.status = 400;
  error.code = code;
  return error;
}

function parseSessionInput(body = {}, { demo = false } = {}) {
  const usualFare = body.usualFare === undefined && demo ? 120 : Number(body.usualFare);
  const maxFare = body.maxFare === undefined && demo ? 160 : Number(body.maxFare);
  if (!Number.isFinite(usualFare) || !Number.isFinite(maxFare)) throw badRequest('Fares must be numbers.');
  if (usualFare < 10 || maxFare < usualFare || maxFare > 10_000) {
    throw badRequest('Check the fare values: maximum must be at least the usual fare.');
  }
  return {
    destination: String(body.destination || (demo ? 'Office' : '')).slice(0, 120),
    usualFare,
    maxFare,
    riderLanguage: body.riderLanguage || 'hi',
    demo,
  };
}

function requireSession(id) {
  const session = getSession(id);
  if (!session) {
    const error = new Error('Session not found or expired.');
    error.status = 404;
    error.code = 'session_not_found';
    throw error;
  }
  return session;
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'kannad-gotilla-api',
    mode: process.env.SARVAM_API_KEY ? 'live' : 'demo',
    speech: Boolean(process.env.SARVAM_API_KEY),
    sessions: sessionCount(),
    uptimeSec: Math.round(process.uptime()),
    environment: process.env.NODE_ENV || 'development',
  });
});

app.get('/api/metrics', (_req, res) => {
  res.json(metricsSnapshot());
});

function logTurn(kind, session, turn, extra = {}) {
  recordTurn({
    kind,
    phase: session.state.phase,
    sttMs: Number.isFinite(extra.sttMs) ? extra.sttMs : null,
    ttsMs: Number.isFinite(turn?.ttsMs) ? turn.ttsMs : null,
    totalMs: Number.isFinite(extra.totalMs) ? extra.totalMs : null,
  });
}

app.post('/api/session', async (req, res, next) => {
  try {
    const started = performance.now();
    const session = createSession(parseSessionInput(req.body));
    const turn = applyEvent(session, { type: 'opening' });
    await attachAudio(turn);
    logTurn('session', session, turn, { totalMs: Math.round(performance.now() - started) });
    res.status(201).json({ session: publicSession(session), turn });
  } catch (error) {
    next(error);
  }
});

app.get('/api/session/:id', (req, res, next) => {
  try {
    res.json({ session: publicSession(requireSession(req.params.id)) });
  } catch (error) {
    next(error);
  }
});

app.post('/api/turn/text', async (req, res, next) => {
  try {
    const { sessionId, speaker, text } = req.body || {};
    if (!['rider', 'driver'].includes(speaker) || !String(text || '').trim()) {
      throw badRequest('speaker and text are required.');
    }
    const session = requireSession(sessionId);
    const started = performance.now();
    const turn = applyEvent(session, {
      type: speaker === 'driver' ? 'driver_said' : 'rider_said',
      text: String(text).trim(),
    });
    await attachAudio(turn);
    turn.latency = { total: Math.round(performance.now() - started), tts: turn.ttsMs };
    logTurn('text', session, turn, { totalMs: turn.latency.total });
    res.json({ session: publicSession(session), turn, transcript: String(text).trim() });
  } catch (error) {
    next(error);
  }
});

app.post('/api/turn/audio', upload.single('audio'), async (req, res, next) => {
  try {
    const { sessionId, speaker } = req.body || {};
    if (!req.file || !['rider', 'driver'].includes(speaker)) {
      throw badRequest('audio and speaker are required.');
    }
    const session = requireSession(sessionId);
    const started = performance.now();

    let stt;
    try {
      stt = await transcribeSarvam(req.file.buffer, req.file.mimetype, speaker === 'driver'
        ? {
          languageCode: 'unknown',
          mode: 'translate',
          keyterms: [session.destination].filter(Boolean),
        }
        : { languageCode: 'hi-IN', mode: 'transcribe' });
    } catch (error) {
      console.error('[stt]', error.message);
      return res.status(502).json({
        error: 'stt_failed',
        message: 'Could not hear that clearly. Try again, or type it.',
        session: publicSession(session),
      });
    }

    const sttMs = Math.round(performance.now() - started);
    if (!stt.transcript.trim()) {
      return res.status(422).json({
        error: 'no_speech',
        message: 'No speech detected. Try again.',
        session: publicSession(session),
      });
    }

    const turn = applyEvent(session, {
      type: speaker === 'driver' ? 'driver_said' : 'rider_said',
      text: stt.transcript,
      transcript: stt.transcript,
    });
    await attachAudio(turn);
    turn.latency = { total: Math.round(performance.now() - started), stt: sttMs, tts: turn.ttsMs };
    logTurn('audio', session, turn, { sttMs, totalMs: turn.latency.total });
    res.json({
      session: publicSession(session),
      turn,
      transcript: stt.transcript,
      detectedLanguage: stt.language,
    });
  } catch (error) {
    next(error);
  }
});

app.post('/api/action', async (req, res, next) => {
  try {
    const { sessionId, action, amount } = req.body || {};
    if (!action) throw badRequest('action is required.');
    const session = requireSession(sessionId);
    const started = performance.now();
    const turn = applyEvent(session, { type: 'action', action, amount });
    await attachAudio(turn);
    turn.latency = { total: Math.round(performance.now() - started), tts: turn.ttsMs };
    logTurn('action', session, turn, { totalMs: turn.latency.total });
    res.json({ session: publicSession(session), turn });
  } catch (error) {
    next(error);
  }
});

app.post('/api/demo/start', async (req, res, next) => {
  try {
    const started = performance.now();
    const session = createSession(parseSessionInput(req.body, { demo: true }));
    const turn = applyEvent(session, { type: 'opening' });
    await attachAudio(turn);
    logTurn('demo', session, turn, { totalMs: Math.round(performance.now() - started) });
    res.status(201).json({ session: publicSession(session), turn });
  } catch (error) {
    next(error);
  }
});

app.post('/api/demo/next', async (req, res, next) => {
  try {
    const session = requireSession(req.body?.sessionId);
    const line = nextDemoLine(session);
    if (!line) {
      return res.json({ session: publicSession(session), turn: null, done: true });
    }
    const turn = applyEvent(session, { type: 'driver_said', text: line.text });
    session.demoStep = line.step;
    await attachAudio(turn);
    logTurn('demo', session, turn, { totalMs: turn.ttsMs });
    res.json({ session: publicSession(session), turn, done: false });
  } catch (error) {
    next(error);
  }
});

app.get('/api/audio/:key', (req, res) => {
  const { key } = req.params;
  if (!/^[a-f0-9]{24}\.mp3$/.test(key)) return res.status(400).json({ error: 'bad_key' });
  const file = path.join(AUDIO_DIR, key);
  if (!fs.existsSync(file)) return res.status(404).json({ error: 'not_found' });
  res.set('Cache-Control', 'public, max-age=86400');
  res.type('audio/mpeg');
  return res.sendFile(file);
});

// Streams a phrase synthesised earlier by the server, caching it as it goes.
// Only phrases registered for a real turn can be synthesised.
const inflightTts = new Map();

app.get('/api/tts/:key', async (req, res) => {
  const { key } = req.params;
  if (!/^[a-f0-9]{24}\.mp3$/.test(key)) return res.status(400).json({ error: 'bad_key' });
  const hash = key.slice(0, 24);
  const file = audioFile(hash);
  const sendFile = () => {
    res.set('Cache-Control', 'public, max-age=86400');
    res.type('audio/mpeg');
    return res.sendFile(file);
  };
  if (fs.existsSync(file)) return sendFile();

  const phrase = registeredPhrase(hash);
  if (!phrase) return res.status(404).json({ error: 'unknown_phrase' });

  if (inflightTts.has(hash)) {
    try { await inflightTts.get(hash); } catch { /* fall through */ }
    if (fs.existsSync(file)) return sendFile();
    return res.status(502).json({ error: 'tts_failed' });
  }

  const job = (async () => {
    const started = performance.now();
    const upstream = await streamSarvam(phrase.text, phrase.lang);
    await fsp.mkdir(AUDIO_DIR, { recursive: true });
    const tmp = `${file}.part-${process.pid}-${Date.now()}`;
    const handle = await fsp.open(tmp, 'w');

    res.status(200).type('audio/mpeg');
    res.set('Cache-Control', 'no-store');
    res.flushHeaders?.();

    const reader = upstream.body.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const buffer = Buffer.from(value);
        try { await handle.write(buffer); } catch { /* keep streaming */ }
        if (!res.writableEnded && !res.destroyed) res.write(buffer);
      }
      await handle.close();
      await fsp.rename(tmp, file);
      if (!res.writableEnded && !res.destroyed) res.end();
      const ms = Math.round(performance.now() - started);
      recordTurn({ kind: 'tts_stream', phase: 'stream', sttMs: null, ttsMs: ms, totalMs: ms });
    } catch (error) {
      await handle.close().catch(() => {});
      await fsp.unlink(tmp).catch(() => {});
      throw error;
    }
  })();

  inflightTts.set(hash, job);
  try {
    await job;
  } catch (error) {
    console.error('[tts-stream]', error.message);
    if (!res.headersSent) res.status(502).json({ error: 'tts_failed' });
    else if (!res.writableEnded) res.destroy();
  } finally {
    inflightTts.delete(hash);
  }
});

// Production: serve the built client from the same origin. Vite owns the
// client during `npm run dev`; `npm run build && npm start` serves this.
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST, {
    index: false,
    maxAge: '1h',
    setHeaders(res, filePath) {
      if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.setHeader('Cache-Control', 'no-store');
    return res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
}

app.use((_req, res) => res.status(404).json({ error: 'not_found' }));

app.use((error, _req, res, _next) => {
  const tooLarge = error.code === 'LIMIT_FILE_SIZE' || error.type === 'entity.too.large';
  const status = error.status || (tooLarge ? 413 : 500);
  if (status >= 500) console.error('[error]', error);
  const message = status >= 500
    ? 'Something went wrong on the server.'
    : tooLarge
      ? 'That request is too large.'
      : error.type === 'entity.parse.failed'
        ? 'Invalid JSON body.'
        : error.message;
  res.status(status).json({
    error: error.code || (status >= 500 ? 'server_error' : 'bad_request'),
    message,
  });
});

export { app };
export default app;
