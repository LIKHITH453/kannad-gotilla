import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, reduce, TERMINAL } from '../src/negotiation/reduce.js';
import { renderDriverPhrase } from '../src/negotiation/phrases.js';

function run(events, opts = {}) {
  let state = createState({ destination: 'Office', usualFare: 120, maxFare: 160, ...opts });
  let last = null;
  const trail = [];
  for (const event of events) {
    last = reduce(state, event);
    state = last.state;
    trail.push(last);
  }
  return { state, last, trail };
}

const d = (text) => ({ type: 'driver_said', text });
const r = (text) => ({ type: 'rider_said', text });
const a = (action, amount) => ({ type: 'action', action, amount });

test('happy path: 250 -> counter 140 -> 150 traffic -> rider yes -> agreed 150', () => {
  const { state, trail } = run([
    { type: 'opening' },
    d('250 kodi anna'),
    a('counter', 140),
    d('traffic jaasti, one-fifty kodi'),
    r('yes'),
  ]);

  assert.equal(trail[1].state.phase, 'rider_decision');
  assert.equal(trail[1].state.driverOffer.amount, 250);
  assert.equal(trail[1].say.rider.id, 'driver_offer_above');
  assert.equal(trail[1].options.find((o) => o.id === 'accept'), undefined);

  assert.equal(trail[2].state.phase, 'driver_turn');
  assert.equal(trail[2].say.driver.id, 'counter');
  assert.equal(trail[2].say.driver.slots.amount, 140);

  assert.equal(trail[3].state.phase, 'rider_decision');
  assert.equal(trail[3].state.driverOffer.amount, 150);
  assert.equal(trail[3].say.rider.id, 'driver_offer');
  assert.ok(trail[3].options.find((o) => o.id === 'accept'));

  assert.equal(state.phase, 'agreed');
  assert.equal(state.agreedFare, 150);
  assert.equal(state.agreedVia, 'driver_offer');
  assert.equal(state.riderConfirmed, true);
});

test('driver can accept the rider counter', () => {
  const { state } = run([{ type: 'opening' }, d('250 kodi'), a('counter', 140), d('haudu')]);
  assert.equal(state.phase, 'agreed');
  assert.equal(state.agreedFare, 140);
  assert.equal(state.agreedVia, 'rider_offer');
  assert.equal(state.driverAccepted, true);
});

test('rider cannot accept their own counter', () => {
  const { state } = run([{ type: 'opening' }, d('250 kodi'), a('counter', 140), a('accept')]);
  assert.equal(state.phase, 'driver_turn');
  assert.equal(state.agreedFare, null);
});

test('reject is not consent', () => {
  const { state } = run([{ type: 'opening' }, d('150 kodi'), a('reject'), a('accept')]);
  assert.equal(state.phase, 'rider_turn');
  assert.equal(state.agreedFare, null);
});

test('walk away is terminal even if the driver speaks again', () => {
  const { state } = run([{ type: 'opening' }, d('250 kodi'), a('walk_away'), d('150 kodi'), r('yes')]);
  assert.equal(state.phase, 'walked_away');
  assert.equal(state.agreedFare, null);
  assert.ok(TERMINAL.has(state.phase));
});

test('above-limit offer cannot be accepted', () => {
  const { state, last } = run([{ type: 'opening' }, d('170 kodi'), a('accept')]);
  assert.equal(last.ui.price.withinLimit, false);
  assert.equal(last.options.find((o) => o.id === 'accept'), undefined);
  assert.equal(state.agreedFare, null);
});

test('offer at the limit can be accepted', () => {
  const { state } = run([{ type: 'opening' }, d('160 kodi'), a('accept')]);
  assert.equal(state.phase, 'agreed');
  assert.equal(state.agreedFare, 160);
});

test('50 vs 150 asks, never guesses', () => {
  const { state, last } = run([{ type: 'opening' }, d('50 kodi')]);
  assert.equal(state.phase, 'clarify');
  assert.equal(state.driverOffer, null);
  assert.equal(last.say.driver.id, 'ask_which');
  assert.deepEqual(last.say.driver.slots, { a: 50, b: 150 });
  assert.equal(last.options.length, 0);

  const next = reduce(state, d('150 kodi'));
  assert.equal(next.state.phase, 'rider_decision');
  assert.equal(next.state.driverOffer.amount, 150);
});

test('meter plus thirty is understood as an addition', () => {
  const { state, last } = run([{ type: 'opening' }, d('meter plus thirty')]);
  assert.equal(state.phase, 'clarify');
  assert.equal(state.meterExtra, 30);
  assert.equal(state.agreedFare, null);
  assert.equal(last.say.driver.id, 'meter_plus');
});

test('meter plus a known reading resolves to a total', () => {
  const { state } = run([{ type: 'opening' }, d('meter 120 plus 30')]);
  assert.equal(state.phase, 'rider_decision');
  assert.equal(state.driverOffer.amount, 150);
});

test('meter-only agreement carries no price', () => {
  const { state } = run([{ type: 'opening' }, d('meter haaktiini')]);
  assert.equal(state.phase, 'agreed');
  assert.equal(state.agreedKind, 'meter');
  assert.equal(state.agreedFare, null);
  assert.equal(state.driverAccepted, true);
});

test('two unclear driver turns fall back to price buttons', () => {
  const { state, last } = run([{ type: 'opening' }, d('mmmm'), d('hmm hmm')]);
  assert.equal(state.phase, 'fallback');
  assert.equal(state.fallback, true);
  assert.ok(last.options.length >= 2);
  assert.ok(last.options.every((o) => o.id === 'counter'));
  assert.equal(state.agreedFare, null);
});

test('rider voice yes confirms a driver offer', () => {
  const { state } = run([{ type: 'opening' }, d('150 kodi'), r('haan theek hai')]);
  assert.equal(state.phase, 'agreed');
  assert.equal(state.agreedFare, 150);
});

test('rider counter above the limit is blocked', () => {
  const { state, last } = run([{ type: 'opening' }, d('250 kodi'), a('counter', 300)]);
  assert.equal(state.riderOffer, null);
  assert.equal(state.agreedFare, null);
  assert.equal(last.say.rider.id, 'counter_above');
});

test('refusal with a number is a new offer', () => {
  const { state } = run([{ type: 'opening' }, d('beda, 250 kodi')]);
  assert.equal(state.phase, 'rider_decision');
  assert.equal(state.driverOffer.amount, 250);
});

test('opening carries the destination to the driver only', () => {
  const { last } = run([{ type: 'opening' }], { destination: 'Indiranagar' });
  assert.equal(last.say.driver.id, 'opening');
  assert.equal(last.say.driver.slots.destination, 'Indiranagar');
  assert.equal(last.say.rider.id, 'opening');
});

test('the limit never reaches the driver channel', () => {
  const events = [
    { type: 'opening' },
    d('250 kodi'),
    a('counter', 140),
    d('170 kodi'),
    a('counter', 150),
    d('160 kodi'),
    r('yes'),
  ];
  let state = createState({ destination: 'Office', usualFare: 120, maxFare: 160 });
  for (const event of events) {
    const result = reduce(state, event);
    state = result.state;
    if (result.say.driver) {
      const slots = result.say.driver.slots || {};
      assert.equal('limit' in slots, false);
      assert.equal('maxFare' in slots, false);
      const rendered = renderDriverPhrase(result.say.driver.id, slots);
      assert.equal(rendered.textKn.includes('{limit}'), false);
      assert.equal(rendered.textKn.includes('{maxFare}'), false);
    }
  }
});

test('prompt_fare asks the driver for the fare', () => {
  const { state, last } = run([{ type: 'opening' }, a('prompt_fare')]);
  assert.equal(state.phase, 'driver_turn');
  assert.equal(last.say.driver.id, 'ask_fare');
  assert.equal(last.say.rider.id, 'asking_fare');
});

test('agreedFare never exists outside the agreed phase', () => {
  const events = [
    { type: 'opening' },
    d('250 kodi'),
    a('counter', 140),
    a('reject'),
    d('150 kodi'),
    r('nahi'),
    a('walk_away'),
  ];
  let state = createState({ destination: 'Office', usualFare: 120, maxFare: 160 });
  for (const event of events) {
    state = reduce(state, event).state;
    if (state.phase !== 'agreed') assert.equal(state.agreedFare, null);
  }
});
