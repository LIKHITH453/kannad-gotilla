import { createHash } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { speakSarvam, ttsProfile } from './providers/sarvam.js';

export const AUDIO_DIR = fileURLToPath(new URL('../.cache/audio/', import.meta.url));
const inflight = new Map();

// Phrases the server itself generated for a turn. /api/tts only synthesises
// text found here, so the endpoint cannot be used to burn TTS credits on
// arbitrary input. Entries expire; the audio file itself stays cached.
const phrases = new Map();
const PHRASE_TTL_MS = 10 * 60 * 1000;
const MAX_PHRASES = 500;

export function audioKey(text, lang) {
  const { model, speaker, sampleRate } = ttsProfile(lang);
  return createHash('sha1')
    .update(`v2\n${lang}\n${model}\n${speaker}\n${sampleRate}\n${text}`)
    .digest('hex')
    .slice(0, 24);
}

export function audioFile(hash) {
  return path.join(AUDIO_DIR, `${hash}.mp3`);
}

export function registerPhrase(text, lang) {
  const hash = audioKey(text, lang);
  phrases.set(hash, { text, lang, at: Date.now() });
  if (phrases.size > MAX_PHRASES) {
    const cutoff = Date.now() - PHRASE_TTL_MS;
    for (const [key, entry] of phrases) {
      if (entry.at < cutoff) phrases.delete(key);
    }
    while (phrases.size > MAX_PHRASES) phrases.delete(phrases.keys().next().value);
  }
  return hash;
}

export function registeredPhrase(hash) {
  const entry = phrases.get(hash);
  if (!entry) return null;
  if (Date.now() - entry.at > PHRASE_TTL_MS) {
    phrases.delete(hash);
    return null;
  }
  return entry;
}

export async function audioUrlFor(text, lang) {
  if (!text || !process.env.SARVAM_API_KEY) return null;
  const hash = audioKey(text, lang);
  const file = path.join(AUDIO_DIR, `${hash}.mp3`);
  if (fs.existsSync(file)) return `/api/audio/${hash}.mp3`;
  if (inflight.has(hash)) return inflight.get(hash);

  const job = (async () => {
    await fsp.mkdir(AUDIO_DIR, { recursive: true });
    const buffer = await speakSarvam(text, lang);
    await fsp.writeFile(file, buffer);
    return `/api/audio/${hash}.mp3`;
  })()
    .catch((error) => {
      console.error('[tts]', error.message);
      return null;
    })
    .finally(() => inflight.delete(hash));

  inflight.set(hash, job);
  return job;
}

// Both channels are registered immediately and streamed on first play; the
// proxy caches each phrase. No TTS is awaited before the turn responds.
export async function attachAudio(turn) {
  const started = performance.now();

  if (process.env.SARVAM_API_KEY) {
    if (turn.driver) {
      const text = turn.driver.speechKn || turn.driver.textKn;
      const hash = registerPhrase(text, 'kn-IN');
      const cached = fs.existsSync(audioFile(hash));
      turn.driver.audioUrl = cached ? `/api/audio/${hash}.mp3` : `/api/tts/${hash}.mp3`;
      turn.driver.audioPending = !cached;
    }
    if (turn.rider) {
      const hash = registerPhrase(turn.rider.textHi, 'hi-IN');
      const cached = fs.existsSync(audioFile(hash));
      turn.rider.audioUrl = cached ? `/api/audio/${hash}.mp3` : `/api/tts/${hash}.mp3`;
      turn.rider.audioPending = !cached;
    }
  }

  turn.ttsMs = Math.round(performance.now() - started);
  turn.driverTtsMs = 0;
  return turn;
}

const WARM = [
  { lang: 'kn-IN', text: 'ಬಾಡಿಗೆ ಎಷ್ಟು ಅಣ್ಣ?' },
  { lang: 'kn-IN', text: 'ಸರಿ ಅಣ್ಣ, ಇನ್ನೂರು ಐವತ್ತು ರೂಪಾಯಿ ಅಂತೀರಾ?' },
  { lang: 'kn-IN', text: 'ಸರಿ ಅಣ್ಣ, ನೂರು ಐವತ್ತು ರೂಪಾಯಿ ಅಂತೀರಾ?' },
  { lang: 'kn-IN', text: 'ಸರಿ ಅಣ್ಣ, ನೂರು ನಲವತ್ತು ರೂಪಾಯಿ ಅಂತೀರಾ?' },
  { lang: 'kn-IN', text: 'ನೂರು ನಲವತ್ತು ಕೊಡಿ ಅಣ್ಣ, ಸರಿನಾ?' },
  { lang: 'kn-IN', text: 'ನೂರು ಐವತ್ತು ಕೊಡಿ ಅಣ್ಣ, ಸರಿನಾ?' },
  { lang: 'kn-IN', text: 'ಸರಿ ಅಣ್ಣ, ನೂರು ಐವತ್ತು ರೂಪಾಯಿ ಫಿಕ್ಸ್. ಧನ್ಯವಾದ.' },
  { lang: 'kn-IN', text: 'ಕ್ಷಮಿಸಿ ಅಣ್ಣ, ಸ್ವಲ್ಪ ದೊಡ್ಡದಾಗಿ ಹೇಳಿ.' },
  { lang: 'kn-IN', text: 'ಐವತ್ತು ಅಥವಾ ನೂರು ಐವತ್ತು? ದಯವಿಟ್ಟು ಸ್ಪಷ್ಟವಾಗಿ ಹೇಳಿ ಅಣ್ಣ.' },
  { lang: 'kn-IN', text: 'ಬೇಡ ಅಣ್ಣ, ಧನ್ಯವಾದ.' },
  { lang: 'kn-IN', text: 'ಸರಿ ಅಣ್ಣ, ಮೀಟರ್ ಪ್ರಕಾರ ಕೊಡ್ತೀನಿ. ಧನ್ಯವಾದ.' },
  { lang: 'kn-IN', text: 'ಮೀಟರ್ ಹಾಕಿ ಹೋಗೋಣ ಅಣ್ಣ.' },
  { lang: 'hi-IN', text: 'उन्होंने ₹250 कहा — यह आपकी लिमिट ₹160 से ऊपर है। नया ऑफर दें या चलें जाएँ।' },
  { lang: 'hi-IN', text: 'उन्होंने ₹150 कहा। सामान्य किराया ₹120 है। डील करें या नया ऑफर दें?' },
  { lang: 'hi-IN', text: '₹150 तय हो गया।' },
  { lang: 'hi-IN', text: '₹140 का ऑफर भेज दिया।' },
  { lang: 'hi-IN', text: '₹140 तय हो गया।' },
  { lang: 'hi-IN', text: '₹250 तय हो गया।' },
  { lang: 'hi-IN', text: 'उन्होंने 50 या 150 कहा? मैं दोबारा पूछ रहा हूँ।' },
  { lang: 'hi-IN', text: 'आवाज़ साफ़ नहीं आई। दोबारा पूछ रहा हूँ।' },
];

export async function warmAudioCache() {
  if (!process.env.SARVAM_API_KEY) return;
  let cursor = 0;
  const worker = async () => {
    while (cursor < WARM.length) {
      const item = WARM[cursor];
      cursor += 1;
      await audioUrlFor(item.text, item.lang);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
}
