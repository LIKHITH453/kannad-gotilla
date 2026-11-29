// Sarvam AI: translation, speech-to-text (Saaras) and text-to-speech (Bulbul).
// Keys stay on the server. No audio is persisted; only synthesised phrases are cached.

const BASE = 'https://api.sarvam.ai';

// Native speakers for bulbul:v4-flash. The driver must hear real Kannada, not
// an English/Hindi ad voice reading Kannada text.
const DEFAULT_SPEAKERS = {
  kn: 'chetan_kn_conversation',
  hi: 'shubh_hi_customer',
  en: 'shubh_en_ads',
};

export function ttsProfile(lang = 'en-IN') {
  const code = languageCode(lang).slice(0, 2).toLowerCase();
  return {
    model: process.env.SARVAM_TTS_MODEL || 'bulbul:v4-flash',
    speaker: process.env[`SARVAM_TTS_SPEAKER_${code.toUpperCase()}`]
      || DEFAULT_SPEAKERS[code]
      || process.env.SARVAM_TTS_SPEAKER
      || DEFAULT_SPEAKERS.en,
    sampleRate: Number(process.env.SARVAM_TTS_SAMPLE_RATE || 22050),
  };
}

function key() {
  const value = process.env.SARVAM_API_KEY;
  if (!value) throw new Error('SARVAM_API_KEY is missing.');
  return value;
}

function languageCode(lang, fallback = 'en-IN') {
  if (!lang) return fallback;
  if (lang.includes('-')) return lang;
  return `${lang}-IN`;
}

async function readError(response) {
  try {
    const data = await response.json();
    return data?.error?.message || data?.detail?.message || data?.message || `HTTP ${response.status}`;
  } catch {
    return `HTTP ${response.status}`;
  }
}

export async function translateWithSarvam(text, target, source = null) {
  const response = await fetch(`${BASE}/translate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-subscription-key': key() },
    body: JSON.stringify({
      input: text,
      source_language_code: source ? languageCode(source) : 'auto',
      target_language_code: languageCode(target),
      model: process.env.SARVAM_TRANSLATE_MODEL || 'mayura:v1',
      mode: 'modern-colloquial',
    }),
    signal: AbortSignal.timeout(8000),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error?.message || 'Sarvam translation failed');
  return data.translated_text;
}

export async function transcribeSarvam(buffer, mimetype = 'audio/webm', options = {}) {
  const {
    languageCode: lang = 'unknown',
    mode = 'translate',
    keyterms = [],
  } = options;

  const ext = mimetype.includes('webm') ? 'webm'
    : mimetype.includes('mp4') || mimetype.includes('m4a') ? 'm4a'
      : mimetype.includes('wav') ? 'wav'
        : mimetype.includes('ogg') ? 'ogg'
          : 'webm';

  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mimetype || 'audio/webm' }), `turn.${ext}`);
  form.append('model', process.env.SARVAM_STT_MODEL || 'saaras:v4');
  form.append('mode', mode);
  form.append('language_code', lang);
  if (keyterms.length) form.append('keyterms', JSON.stringify(keyterms.slice(0, 50)));

  const response = await fetch(`${BASE}/speech-to-text`, {
    method: 'POST',
    headers: { 'api-subscription-key': key() },
    body: form,
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(await readError(response));
  const data = await response.json();
  return {
    transcript: data.transcript || '',
    language: data.language_code || null,
    confidence: data.language_probability ?? null,
  };
}

export async function speakSarvam(text, lang = 'kn-IN') {
  const profile = ttsProfile(lang);
  const response = await fetch(`${BASE}/text-to-speech`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-subscription-key': key() },
    body: JSON.stringify({
      text,
      language_code: languageCode(lang),
      model: profile.model,
      speaker: profile.speaker,
      output_audio_codec: 'mp3',
      speech_sample_rate: profile.sampleRate,
      enable_preprocessing: true,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(await readError(response));
  const data = await response.json();
  if (!data.audios?.[0]) throw new Error('Sarvam TTS returned no audio.');
  return Buffer.from(data.audios[0], 'base64');
}

// HTTP streaming: returns a fetch Response whose body is audio/mpeg, so the
// first bytes can reach the browser before synthesis finishes.
export async function streamSarvam(text, lang = 'kn-IN') {
  const profile = ttsProfile(lang);
  const response = await fetch(`${BASE}/text-to-speech/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-subscription-key': key() },
    body: JSON.stringify({
      text,
      language_code: languageCode(lang),
      model: profile.model,
      speaker: profile.speaker,
      output_audio_codec: 'mp3',
      speech_sample_rate: profile.sampleRate,
      enable_preprocessing: true,
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(await readError(response));
  if (!response.body) throw new Error('Sarvam TTS stream returned no body.');
  return response;
}
