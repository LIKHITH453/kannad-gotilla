import { randomUUID } from 'node:crypto';
import { createState } from './reduce.js';

const sessions = new Map();
const TTL_MS = 15 * 60 * 1000;
const MAX_HISTORY = 200;

export function createSession(input = {}) {
  const now = Date.now();
  const session = {
    id: randomUUID(),
    destination: String(input.destination || '').slice(0, 120),
    usualFare: Number(input.usualFare) || 0,
    maxFare: Number(input.maxFare) || 0,
    riderLanguage: input.riderLanguage || 'hi',
    demo: Boolean(input.demo),
    demoStep: 0,
    state: createState(input),
    history: [],
    createdAt: now,
    updatedAt: now,
  };
  sessions.set(session.id, session);
  return session;
}

export function getSession(id) {
  const session = sessions.get(id);
  if (!session) return null;
  if (Date.now() - session.updatedAt > TTL_MS) {
    sessions.delete(id);
    return null;
  }
  return session;
}

export function pushHistory(session, entry) {
  session.history.push(entry);
  if (session.history.length > MAX_HISTORY) session.history.shift();
  session.updatedAt = Date.now();
}

export function publicSession(session) {
  const s = session.state;
  return {
    id: session.id,
    destination: session.destination,
    usualFare: session.usualFare,
    maxFare: session.maxFare,
    riderLanguage: session.riderLanguage,
    demo: session.demo,
    demoStep: session.demoStep,
    phase: s.phase,
    agreedFare: s.agreedFare,
    agreedKind: s.agreedKind,
    driverOffer: s.driverOffer,
    riderOffer: s.riderOffer,
    fallback: s.fallback,
    createdAt: new Date(session.createdAt).toISOString(),
  };
}

export function cleanup() {
  const now = Date.now();
  for (const [id, session] of sessions) {
    if (now - session.updatedAt > TTL_MS) sessions.delete(id);
  }
}

setInterval(cleanup, 60_000).unref();

export function sessionCount() {
  return sessions.size;
}
