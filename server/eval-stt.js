// Real-audio STT evaluation for the one field that must never be wrong:
// the fare. Synthesises each utterance with the production voice, runs it
// through the production Saaras settings, parses it, and scores the amount.
//
//   cd server && npm run eval:stt
//
// Costs a few Sarvam calls; requires SARVAM_API_KEY.

import './src/env.js';
import { speakSarvam, transcribeSarvam } from './src/providers/sarvam.js';
import { parseDriverUtterance } from './src/negotiation/numbers.js';

const CASES = [
  { lang: 'kn-IN', text: 'ನಾನೂರು ರೂಪಾಯಿ ಅಣ್ಣ', amount: 400, label: 'kn · 400 (word)' },
  { lang: 'kn-IN', text: 'ಮುನ್ನೂರು ರೂಪಾಯಿ ಕೊಡಿ', amount: 300, label: 'kn · 300 (word)' },
  { lang: 'kn-IN', text: 'ನೂರೈವತ್ತು ರೂಪಾಯಿ', amount: 150, label: 'kn · 150 (compound)' },
  { lang: 'kn-IN', text: 'ಇನ್ನೂರು ಐವತ್ತು ರೂಪಾಯಿ ಅಣ್ಣ', amount: 250, label: 'kn · 250 (words)' },
  { lang: 'kn-IN', text: 'ನೂರು ಅರವತ್ತು ರೂಪಾಯಿ', amount: 160, label: 'kn · 160 (words)' },
  { lang: 'hi-IN', text: 'चार सौ रुपये लो', amount: 400, label: 'hi · 400 (word)' },
  { lang: 'hi-IN', text: 'डेढ़ सौ रुपये', amount: 150, label: 'hi · 150 (dedh sau)' },
  { lang: 'en-IN', text: 'two hundred fifty rupees', amount: 250, label: 'en · 250 (two fifty)' },
  { lang: 'en-IN', text: 'four hundred kodi anna', amount: 400, label: 'codemix · 400' },
];

const pct = (values, p) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
};

async function main() {
  if (!process.env.SARVAM_API_KEY) {
    console.log('SARVAM_API_KEY missing — skipping live STT eval.');
    return;
  }

  const rows = [];
  for (const testCase of CASES) {
    const ttsStarted = performance.now();
    const audio = await speakSarvam(testCase.text, testCase.lang);
    const ttsMs = Math.round(performance.now() - ttsStarted);

    const sttStarted = performance.now();
    const stt = await transcribeSarvam(audio, 'audio/mpeg', {
      languageCode: 'unknown',
      mode: 'translate',
    });
    const sttMs = Math.round(performance.now() - sttStarted);

    const parsed = parseDriverUtterance(stt.transcript, { usualFare: 120, maxFare: 160 });
    rows.push({
      ...testCase,
      transcript: stt.transcript,
      parsed: parsed.amount ?? null,
      type: parsed.type,
      ambiguous: parsed.ambiguous || null,
      ok: parsed.amount === testCase.amount,
      ttsMs,
      sttMs,
    });
  }

  let passed = 0;
  for (const row of rows) {
    if (row.ok) passed += 1;
    const mark = row.ok ? 'PASS' : 'FAIL';
    console.log(
      `${mark}  ${row.label.padEnd(24)} expected ${String(row.amount).padStart(4)}  got ${String(row.parsed).padStart(4)}  type=${row.type}`
      + `  stt=${row.sttMs}ms  «${row.transcript}»`
      + (row.ambiguous ? `  ambiguous=${row.ambiguous.join('/')}` : ''),
    );
  }

  const accuracy = passed / rows.length;
  const sttTimes = rows.map((row) => row.sttMs);
  console.log(
    `\namount accuracy ${(accuracy * 100).toFixed(0)}% (${passed}/${rows.length})`
    + ` · stt p50 ${pct(sttTimes, 50)}ms · p95 ${pct(sttTimes, 95)}ms`,
  );

  const minimum = Number(process.env.EVAL_MIN_ACCURACY || 0.8);
  if (accuracy < minimum) {
    console.error(`below EVAL_MIN_ACCURACY=${minimum}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error('EVAL FAILED:', error.message);
  process.exit(1);
});
