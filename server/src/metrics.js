// In-memory, per-stage voice-turn metrics for the running server.
// No transcripts, audio or personal data are stored here.

const MAX_TURNS = 500;
const turns = [];

export function recordTurn(entry) {
  turns.push({ at: new Date().toISOString(), ...entry });
  if (turns.length > MAX_TURNS) turns.shift();
  if (process.env.TURN_LOG !== '0') {
    const line = {
      kind: entry.kind,
      phase: entry.phase,
      sttMs: entry.sttMs,
      ttsMs: entry.ttsMs,
      totalMs: entry.totalMs,
    };
    console.log('[turn]', JSON.stringify(line));
  }
}

function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
}

function summarize(values) {
  return {
    n: values.length,
    p50: percentile(values, 50),
    p95: percentile(values, 95),
    max: values.length ? Math.max(...values) : null,
  };
}

function numbers(key) {
  return turns.map((turn) => turn[key]).filter((value) => Number.isFinite(value));
}

export function metricsSnapshot() {
  const kinds = {};
  for (const turn of turns) {
    const kind = turn.kind || 'unknown';
    kinds[kind] = (kinds[kind] || 0) + 1;
  }
  return {
    turns: turns.length,
    total: summarize(numbers('totalMs')),
    stt: summarize(numbers('sttMs')),
    tts: summarize(numbers('ttsMs')),
    kinds,
    recent: turns.slice(-10).map(({ at, kind, phase, sttMs, ttsMs, totalMs }) => ({
      at, kind, phase, sttMs, ttsMs, totalMs,
    })),
  };
}

export function resetMetrics() {
  turns.length = 0;
}
