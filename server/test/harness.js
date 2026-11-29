// Declarative scenario harness for the negotiation policy.
// A scenario is data: session setup, ordered steps, and expectations.

import assert from 'node:assert/strict';
import { createState, reduce } from '../src/negotiation/reduce.js';

function toEvent(step) {
  if (step.driver !== undefined) return { type: 'driver_said', text: step.driver };
  if (step.rider !== undefined) return { type: 'rider_said', text: step.rider };
  if (step.action !== undefined) return { type: 'action', action: step.action, amount: step.amount };
  if (step.opening) return { type: 'opening' };
  throw new Error('Scenario step needs driver, rider, action or opening.');
}

function check(label, expected, result) {
  const { state, say, options } = result;
  if (expected.phase !== undefined) assert.equal(state.phase, expected.phase, `${label}: phase`);
  if (expected.driverOffer !== undefined) {
    assert.equal(state.driverOffer?.amount ?? null, expected.driverOffer, `${label}: driverOffer`);
  }
  if (expected.riderOffer !== undefined) {
    assert.equal(state.riderOffer ?? null, expected.riderOffer, `${label}: riderOffer`);
  }
  if (expected.agreedFare !== undefined) assert.equal(state.agreedFare, expected.agreedFare, `${label}: agreedFare`);
  if (expected.agreedKind !== undefined) assert.equal(state.agreedKind, expected.agreedKind, `${label}: agreedKind`);
  if (expected.rider !== undefined) assert.equal(say.rider?.id ?? null, expected.rider, `${label}: rider message`);
  if (expected.driver !== undefined) assert.equal(say.driver?.id ?? null, expected.driver, `${label}: driver phrase`);
  if (expected.driverAmount !== undefined) {
    assert.equal(say.driver?.slots?.amount ?? null, expected.driverAmount, `${label}: driver amount`);
  }
  if (expected.withinLimit !== undefined) {
    assert.equal(result.ui?.price?.withinLimit, expected.withinLimit, `${label}: withinLimit`);
  }
  if (expected.options !== undefined) {
    assert.deepEqual(options.map((o) => o.id), expected.options, `${label}: options`);
  }
  if (expected.optionAmounts !== undefined) {
    assert.deepEqual(options.map((o) => o.amount ?? null), expected.optionAmounts, `${label}: option amounts`);
  }
  if (expected.noDriverLimit !== false) {
    const slots = say.driver?.slots || {};
    assert.equal('limit' in slots || 'maxFare' in slots, false, `${label}: limit leaked`);
  }
}

export function runScenario(definition) {
  const session = { destination: 'Office', usualFare: 120, maxFare: 160, ...definition.session };
  let state = createState(session);
  const results = [];

  for (const step of definition.steps) {
    const event = toEvent(step);
    const result = reduce(state, event);
    state = result.state;
    if (step.expect) check(step.label || event.type, step.expect, result);
    results.push(result);
  }
  return { state, results };
}
