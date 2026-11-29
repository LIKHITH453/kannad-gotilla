import './env.js';
import { app } from './app.js';
import { warmAudioCache } from './audio.js';

const PORT = Number(process.env.PORT || 4000);
const mode = process.env.SARVAM_API_KEY ? 'live' : 'demo';

const server = app.listen(PORT, () => {
  console.log(`Kannad Gotilla listening on http://localhost:${PORT}`);
  console.log(`Mode: ${mode}${mode === 'demo' ? ' (no SARVAM_API_KEY; text + buttons only)' : ' (Sarvam speech + streaming TTS)'}`);
  if (process.env.NODE_ENV === 'production' && mode === 'demo') {
    console.warn('[warn] NODE_ENV=production without SARVAM_API_KEY — speech is disabled.');
  }
  console.log(`Trust proxy: ${process.env.TRUST_PROXY === '1' ? 'on' : 'off'} · TTS turns log: ${process.env.TURN_LOG === '0' ? 'off' : 'on'}`);
  warmAudioCache().catch((error) => console.error('[warm]', error.message));
});

function shutdown(signal) {
  console.log(`${signal} received — closing server`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
