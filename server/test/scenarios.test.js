import test from 'node:test';
import assert from 'node:assert/strict';
import { runScenario } from './harness.js';

test('scenario: the brief happy path ends at 150', () => {
  const { state } = runScenario({
    session: { destination: 'Office', usualFare: 120, maxFare: 160 },
    steps: [
      { opening: true, expect: { phase: 'driver_turn', driver: 'opening' } },
      {
        driver: '250 kodi anna',
        expect: {
          phase: 'rider_decision',
          driverOffer: 250,
          rider: 'driver_offer_above',
          withinLimit: false,
          options: ['counter', 'meter', 'walk'],
          optionAmounts: [140, null, null],
        },
      },
      {
        action: 'counter',
        amount: 140,
        expect: { phase: 'driver_turn', driver: 'counter', driverAmount: 140 },
      },
      {
        driver: 'traffic jaasti, one-fifty kodi',
        expect: {
          phase: 'rider_decision',
          driverOffer: 150,
          rider: 'driver_offer',
          withinLimit: true,
          options: ['accept', 'counter', 'meter', 'walk'],
        },
      },
      {
        rider: 'haan theek hai',
        expect: { phase: 'agreed', agreedFare: 150, driver: 'confirm', driverAmount: 150 },
      },
    ],
  });
  assert.equal(state.agreedFare, 150);
  assert.equal(state.agreedVia, 'driver_offer');
});

test('scenario: walk away is always available and final', () => {
  const { state } = runScenario({
    steps: [
      { opening: true },
      { driver: '250 kodi' },
      { action: 'walk_away', expect: { phase: 'walked_away', rider: 'walked' } },
      { driver: '150 kodi', expect: { phase: 'walked_away', agreedFare: null } },
      { rider: 'yes', expect: { phase: 'walked_away', agreedFare: null } },
    ],
  });
  assert.equal(state.agreedFare, null);
});

test('scenario: ambiguity is questioned before any offer', () => {
  const { state } = runScenario({
    steps: [
      { opening: true },
      { driver: '50 kodi', expect: { phase: 'clarify', driver: 'ask_which', driverOffer: null } },
      { driver: '150 kodi', expect: { phase: 'rider_decision', driverOffer: 150 } },
    ],
  });
  assert.equal(state.phase, 'rider_decision');
});

test('scenario: meter plus thirty asks for the total', () => {
  const { state } = runScenario({
    steps: [
      { opening: true },
      { driver: 'meter plus thirty', expect: { phase: 'clarify', driver: 'meter_plus' } },
    ],
  });
  assert.equal(state.agreedFare, null);
  assert.equal(state.meterExtra, 30);
});

test('scenario: two unclear turns show price buttons', () => {
  const { state, results } = runScenario({
    steps: [
      { opening: true },
      { driver: 'hmm' },
      { driver: 'hmm hmm', expect: { phase: 'fallback', rider: 'fallback' } },
    ],
  });
  const last = results[results.length - 1];
  assert.equal(state.fallback, true);
  assert.deepEqual(last.options.map((o) => o.amount), [120, 140, 160]);
});

test('scenario: driver accepts the rider offer', () => {
  const { state } = runScenario({
    steps: [
      { opening: true },
      { driver: '250 kodi' },
      { action: 'counter', amount: 140 },
      { driver: 'haudu', expect: { phase: 'agreed', agreedFare: 140, rider: 'agreed' } },
    ],
  });
  assert.equal(state.agreedVia, 'rider_offer');
  assert.equal(state.driverAccepted, true);
});
