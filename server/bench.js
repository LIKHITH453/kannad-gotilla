import './src/env.js';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const BASE = process.env.BASE || 'http://localhost:4000';
const AUDIO_PATH = process.env.AUDIO || fileURLToPath(new URL('../test-kannada.mp3', import.meta.url));
const RUNS = Number(process.env.RUNS || 5);

const pct = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
};

async function createSession() {
  const response = await fetch(`${BASE}/api/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ destination: 'Office', usualFare: 120, maxFare: 160 }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || data.error);
  return data.session.id;
}

async function timed(fn) {
  const started = performance.now();
  const result = await fn();
  return { ms: Math.round(performance.now() - started), result };
}

async function main() {
  const health = await (await fetch(`${BASE}/api/health`)).json();
  console.log(`target ${BASE} · mode ${health.mode} · speech ${health.speech}`);

  const coldText = await timed(async () => {
    const id = await createSession();
    const response = await fetch(`${BASE}/api/turn/text`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: id, speaker: 'driver', text: '173 kodi' }),
    });
    return response.json();
  });
  console.log(`cold text turn (new phrase)  ${coldText.ms} ms  tts=${coldText.result?.turn?.latency?.tts ?? '-'} ms`);

  const textRuns = [];
  for (let i = 0; i < RUNS; i += 1) {
    const run = await timed(async () => {
      const id = await createSession();
      const response = await fetch(`${BASE}/api/turn/text`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: id, speaker: 'driver', text: '250 kodi anna' }),
      });
      return response.json();
    });
    textRuns.push(run.ms);
  }
  console.log(`warm text turn p50           ${pct(textRuns, 50)} ms  p95 ${pct(textRuns, 95)} ms`);

  const audio = fs.readFileSync(AUDIO_PATH);
  const audioRuns = [];
  const sttRuns = [];
  for (let i = 0; i < RUNS; i += 1) {
    const run = await timed(async () => {
      const id = await createSession();
      const form = new FormData();
      form.append('audio', new Blob([audio], { type: 'audio/mpeg' }), 'turn.mp3');
      form.append('sessionId', id);
      form.append('speaker', 'driver');
      const response = await fetch(`${BASE}/api/turn/audio`, { method: 'POST', body: form });
      return response.json();
    });
    audioRuns.push(run.ms);
    if (run.result?.turn?.latency?.stt) sttRuns.push(run.result.turn.latency.stt);
  }
  console.log(`audio turn p50               ${pct(audioRuns, 50)} ms  p95 ${pct(audioRuns, 95)} ms`);
  if (sttRuns.length) console.log(`  stt p50                    ${pct(sttRuns, 50)} ms`);
  console.log(`budget: p50 <= 2000 ms, p95 <= 4000 ms`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
