// Scripted driver for demo mode. Runs through the same reducer as real speech.

const LINES = [
  { text: '250 kodi anna', step: 1 },
  { text: 'traffic jaasti, one-fifty kodi', step: 2 },
];

export function nextDemoLine(session) {
  if (!session.demo) return null;
  const line = LINES[session.demoStep];
  if (!line) return null;
  if (session.state.phase !== 'driver_turn') return null;
  return line;
}
