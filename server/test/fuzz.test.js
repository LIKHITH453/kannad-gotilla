import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, reduce, TERMINAL, assertInvariants } from '../src/negotiation/reduce.js';

const DRIVER_LINES = [
  '250 kodi anna',
  '150 kodi',
  'dedh sau',
  'nooraivattu',
  'one-fifty',
  'meter plus 30',
  'meter 120 plus 30',
  'meter haaktiini',
  'haudu',
  'sari',
  'beda',
  'illa',
  'traffic jaasti, one-fifty kodi',
  '50',
  'fifty',
  '170 kodi',
  '160 kodi',
  'two hundred fifty',
  '10 minutes, 150 kodi',
  'mmmm',
  'hmm',
];

const RIDER_LINES = [
  'yes',
  'haan theek hai',
  'deal',
  'nahi',
  'offer 140',
  '140',
  'dedh sau',
  'meter chahiye',
  'walk away',
  'chhod do',
  'repeat',
  'office jaana hai',
  'hmm',
];

function mulberry32(seed) {
  return function rand() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('fuzz: 3000 random conversations never break an invariant', () => {
  const rand = mulberry32(20261128);
  for (let run = 0; run < 3000; run += 1) {
    const usualFare = [80, 100, 120, 150][Math.floor(rand() * 4)];
    const maxFare = usualFare + [20, 40, 60][Math.floor(rand() * 3)];
    let state = createState({ destination: 'Office', usualFare, maxFare });

    for (let step = 0; step < 12; step += 1) {
      const roll = rand();
      let event;
      if (roll < 0.45) {
        event = { type: 'driver_said', text: DRIVER_LINES[Math.floor(rand() * DRIVER_LINES.length)] };
      } else if (roll < 0.8) {
        event = { type: 'rider_said', text: RIDER_LINES[Math.floor(rand() * RIDER_LINES.length)] };
      } else {
        const action = ['accept', 'counter', 'reject', 'walk_away', 'repeat'][Math.floor(rand() * 5)];
        event = { type: 'action', action, amount: [120, 140, 150, 160, 300][Math.floor(rand() * 5)] };
      }

      const wasTerminal = TERMINAL.has(state.phase);
      const beforeAgreed = state.agreedFare;
      const result = reduce(state, event);
      assertInvariants(result.state, result.say);
      state = result.state;

      assert.ok(state.agreedFare == null || state.agreedFare <= maxFare, 'agreed above limit');
      if (wasTerminal) {
        assert.ok(TERMINAL.has(state.phase), 'terminal state escaped');
        assert.equal(state.agreedFare, beforeAgreed, 'terminal state changed its fare');
      }
      if (state.phase === 'agreed' && state.agreedKind === 'total') {
        assert.ok(state.agreedFare != null, 'agreed without a fare');
        if (state.agreedVia === 'driver_offer') assert.equal(state.riderConfirmed, true);
        if (state.agreedVia === 'rider_offer') assert.equal(state.driverAccepted, true);
      }
    }
  }
});

test('fuzz: driver channel never receives limit or strategy', () => {
  const rand = mulberry32(7);
  for (let run = 0; run < 1000; run += 1) {
    let state = createState({ destination: 'Office', usualFare: 120, maxFare: 160 });
    for (let step = 0; step < 10; step += 1) {
      const event = rand() < 0.6
        ? { type: 'driver_said', text: DRIVER_LINES[Math.floor(rand() * DRIVER_LINES.length)] }
        : { type: 'rider_said', text: RIDER_LINES[Math.floor(rand() * RIDER_LINES.length)] };
      const result = reduce(state, event);
      state = result.state;
      if (result.say.driver) {
        const slots = result.say.driver.slots || {};
        assert.deepEqual(Object.keys(slots).filter((k) => k === 'limit' || k === 'maxFare'), []);
      }
    }
  }
});
