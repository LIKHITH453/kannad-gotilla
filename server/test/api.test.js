import test, { after } from 'node:test';
import assert from 'node:assert/strict';

// Force demo mode for the API test: no provider calls, no keys needed.
process.env.SARVAM_API_KEY = '';
const { app } = await import('../src/app.js');

const server = app.listen(0);
await new Promise((resolve) => server.once('listening', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

after(() => server.close());

async function post(path, body) {
  const response = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
}

test('health reports demo mode without a key', async () => {
  const response = await fetch(`${base}/api/health`);
  const data = await response.json();
  assert.equal(data.ok, true);
  assert.equal(data.mode, 'demo');
  assert.equal(data.speech, false);
});

test('prompt_fare asks the driver for the fare', async () => {
  const start = await post('/api/session', { destination: 'Office', usualFare: 120, maxFare: 160 });
  const result = await post('/api/action', { sessionId: start.data.session.id, action: 'prompt_fare' });
  assert.equal(result.status, 200);
  assert.equal(result.data.session.phase, 'driver_turn');
  assert.equal(result.data.turn.driver.id, 'ask_fare');
});

test('metrics exposes per-stage latency without transcripts', async () => {
  const start = await post('/api/session', { destination: 'Office', usualFare: 120, maxFare: 160 });
  await post('/api/turn/text', { sessionId: start.data.session.id, speaker: 'driver', text: '150 kodi' });
  const response = await fetch(`${base}/api/metrics`);
  const data = await response.json();
  assert.ok(data.turns >= 2);
  assert.ok(data.total.n >= 2);
  assert.equal('transcript' in (data.recent[0] || {}), false);
});

test('demo api reaches an agreed 150', async () => {
  const start = await post('/api/demo/start', {});
  assert.equal(start.status, 201);
  const id = start.data.session.id;
  assert.match(start.data.turn.driver.textKn, /ಮೀಟರ್/);

  const first = await post('/api/demo/next', { sessionId: id });
  assert.equal(first.data.session.phase, 'rider_decision');
  assert.equal(first.data.turn.ui.price.amount, 250);
  assert.ok(first.data.turn.options.find((o) => o.id === 'counter'));

  const counter = await post('/api/action', { sessionId: id, action: 'counter', amount: 140 });
  assert.equal(counter.data.session.phase, 'driver_turn');
  assert.match(counter.data.turn.driver.textKn, /140/);

  const second = await post('/api/demo/next', { sessionId: id });
  assert.equal(second.data.session.phase, 'rider_decision');
  assert.equal(second.data.turn.ui.price.amount, 150);

  const accept = await post('/api/action', { sessionId: id, action: 'accept' });
  assert.equal(accept.data.session.phase, 'agreed');
  assert.equal(accept.data.session.agreedFare, 150);

  const done = await post('/api/demo/next', { sessionId: id });
  assert.equal(done.data.done, true);
  assert.equal(done.data.turn, null);
});

test('accept without a driver offer does nothing', async () => {
  const start = await post('/api/session', { destination: 'Office', usualFare: 120, maxFare: 160 });
  const result = await post('/api/action', { sessionId: start.data.session.id, action: 'accept' });
  assert.equal(result.data.session.phase, 'driver_turn');
  assert.equal(result.data.session.agreedFare, null);
});

test('walk away stays final through later driver turns', async () => {
  const start = await post('/api/session', { destination: 'Office', usualFare: 120, maxFare: 160 });
  const id = start.data.session.id;
  await post('/api/action', { sessionId: id, action: 'walk_away' });
  const later = await post('/api/turn/text', { sessionId: id, speaker: 'driver', text: '150 kodi' });
  assert.equal(later.data.session.phase, 'walked_away');
  assert.equal(later.data.session.agreedFare, null);
});

test('the limit never appears on the driver channel', async () => {
  const start = await post('/api/session', { destination: 'Office', usualFare: 120, maxFare: 157 });
  const id = start.data.session.id;
  const turns = [start.data.turn];
  turns.push((await post('/api/turn/text', { sessionId: id, speaker: 'driver', text: '250 kodi' })).data.turn);
  turns.push((await post('/api/action', { sessionId: id, action: 'counter', amount: 140 })).data.turn);
  turns.push((await post('/api/turn/text', { sessionId: id, speaker: 'driver', text: '150 kodi' })).data.turn);
  turns.push((await post('/api/action', { sessionId: id, action: 'accept' })).data.turn);

  for (const turn of turns) {
    if (!turn?.driver) continue;
    assert.equal(turn.driver.textKn.includes('157'), false);
    assert.equal(turn.driver.textEn.includes('157'), false);
  }
});

test('ambiguous 50 asks before offering', async () => {
  const start = await post('/api/session', { destination: 'Office', usualFare: 120, maxFare: 160 });
  const result = await post('/api/turn/text', { sessionId: start.data.session.id, speaker: 'driver', text: '50 kodi' });
  assert.equal(result.data.session.phase, 'clarify');
  assert.equal(result.data.session.driverOffer, null);
  assert.match(result.data.turn.driver.textKn, /50/);
});

test('demo mode has no generated audio but keeps the text', async () => {
  const start = await post('/api/session', { destination: 'Office', usualFare: 120, maxFare: 160 });
  assert.equal(start.data.turn.driver.audioUrl, null);
  assert.match(start.data.turn.driver.textKn, /ಮೀಟರ್/);
});

test('tts route rejects unknown phrases and bad keys', async () => {
  const unknown = await fetch(`${base}/api/tts/${'a'.repeat(24)}.mp3`);
  assert.equal(unknown.status, 404);
  const bad = await fetch(`${base}/api/tts/not-a-key`);
  assert.equal(bad.status, 400);
});

test('audio without a file is a JSON 400', async () => {
  const start = await post('/api/session', { destination: 'Office', usualFare: 120, maxFare: 160 });
  const response = await fetch(`${base}/api/turn/audio`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId: start.data.session.id, speaker: 'driver' }),
  });
  assert.equal(response.status, 400);
  assert.equal(response.headers.get('content-type').includes('application/json'), true);
});

test('malformed JSON returns JSON, not an HTML stack', async () => {
  const response = await fetch(`${base}/api/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"usualFare":}',
  });
  assert.equal(response.status, 400);
  const data = await response.json();
  assert.equal(data.error, 'bad_request');
  assert.equal(data.message, 'Invalid JSON body.');
});
