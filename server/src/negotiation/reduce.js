// Pure negotiation reducer. No I/O, no providers, no timers.
// Invariants are enforced on every transition.

import { parseDriverUtterance, parseRiderUtterance } from './numbers.js';
import { DRIVER_PHRASES } from './phrases.js';

export const TERMINAL = new Set(['agreed', 'walked_away', 'no_deal']);

export function createState(input = {}) {
  return {
    destination: String(input.destination || '').slice(0, 120),
    usualFare: Number(input.usualFare) || 0,
    maxFare: Number(input.maxFare) || 0,
    riderLanguage: input.riderLanguage || 'hi',
    phase: 'rider_turn',
    driverOffer: null,
    riderOffer: null,
    lastOfferBy: null,
    agreedFare: null,
    agreedKind: null,
    agreedVia: null,
    riderConfirmed: false,
    driverAccepted: false,
    pendingQuestion: null,
    suggestedCounter: null,
    meterExtra: null,
    clarify: null,
    attempts: 0,
    fallback: false,
    driverRefused: false,
  };
}

function ui(state) {
  const price =
    state.driverOffer?.kind === 'total'
      ? { amount: state.driverOffer.amount, kind: 'total', withinLimit: state.driverOffer.amount <= state.maxFare }
      : state.driverOffer?.kind === 'meter_plus'
        ? { kind: 'meter_plus', extra: state.driverOffer.extra }
        : state.agreedKind === 'meter'
          ? { kind: 'meter' }
          : null;
  return {
    phase: state.phase,
    price,
    fallback: state.fallback,
    agreedFare: state.agreedFare,
    agreedKind: state.agreedKind,
    needsRider: ['rider_turn', 'rider_decision', 'clarify', 'fallback'].includes(state.phase),
  };
}

function out(state, say = {}, options = []) {
  return { state, say, options, ui: ui(state) };
}

function suggestCounter(state) {
  const base = state.usualFare > 0 ? state.usualFare + 20 : Math.round((state.driverOffer?.amount || 0) * 0.8);
  const cap = state.maxFare > 0 ? state.maxFare : base;
  return Math.max(10, Math.min(cap, base));
}

function decisionOptions(state) {
  const options = [];
  if (state.driverOffer?.kind === 'total' && state.driverOffer.amount <= state.maxFare) {
    options.push({ id: 'accept', label: 'accept', amount: state.driverOffer.amount });
  }
  if (state.suggestedCounter) options.push({ id: 'counter', label: 'counter', amount: state.suggestedCounter });
  options.push({ id: 'meter', label: 'meter' });
  options.push({ id: 'walk', label: 'walk' });
  return options;
}

function fallbackOptions(state) {
  const base = state.usualFare || 100;
  const cap = state.maxFare || base + 40;
  const amounts = [...new Set([base, base + 20, base + 40, cap])].filter((a) => a >= 10 && a <= cap);
  return amounts.map((amount) => ({ id: 'counter', label: 'price', amount }));
}

function agree(state, via, amount) {
  const next = {
    ...state,
    phase: 'agreed',
    agreedKind: 'total',
    agreedFare: amount,
    agreedVia: via,
    pendingQuestion: null,
    riderConfirmed: via === 'driver_offer' ? true : state.riderConfirmed,
    driverAccepted: via === 'rider_offer' ? true : state.driverAccepted,
  };
  return out(next, {
    driver: { id: 'confirm', slots: { amount } },
    rider: { id: 'agreed', slots: { amount } },
  });
}

function walkAway(state) {
  const next = {
    ...state,
    phase: 'walked_away',
    agreedFare: null,
    agreedKind: null,
    agreedVia: null,
    pendingQuestion: null,
  };
  return out(next, { driver: { id: 'refuse' }, rider: { id: 'walked' } });
}

function onUnclear(state) {
  const attempts = state.attempts + 1;
  if (attempts >= 2) {
    const next = { ...state, phase: 'fallback', fallback: true, attempts };
    return out(
      next,
      { driver: { id: 'ask_fare' }, rider: { id: 'fallback' } },
      fallbackOptions(next),
    );
  }
  const next = { ...state, phase: 'clarify', attempts };
  return out(next, { driver: { id: 'ask_repeat' }, rider: { id: 'ask_repeat' } });
}

function onOpening(state) {
  if (TERMINAL.has(state.phase)) return out(state, { rider: { id: 'already' } });
  const next = { ...state, phase: 'driver_turn' };
  return out(next, {
    driver: { id: 'opening', slots: { destination: state.destination } },
    rider: { id: 'opening' },
  });
}

function onDriverTotal(state, parsed) {
  if (parsed.ambiguous) {
    const [a, b] = parsed.ambiguous;
    const next = {
      ...state,
      phase: 'clarify',
      clarify: { reason: 'ambiguous', candidates: [a, b] },
      attempts: state.attempts + 1,
      pendingQuestion: null,
    };
    return out(next, {
      driver: { id: 'ask_which', slots: { a, b } },
      rider: { id: 'ambiguous', slots: { a, b } },
    });
  }
  const amount = parsed.amount;
  const next = {
    ...state,
    driverOffer: { kind: 'total', amount },
    lastOfferBy: 'driver',
    phase: 'rider_decision',
    riderConfirmed: false,
    driverAccepted: false,
    driverRefused: false,
    attempts: 0,
    fallback: false,
    clarify: null,
    pendingQuestion: 'accept_offer',
    suggestedCounter: suggestCounter(state),
  };
  const within = amount <= state.maxFare;
  return out(
    next,
    {
      driver: { id: 'readback', slots: { amount } },
      rider: {
        id: within ? 'driver_offer' : 'driver_offer_above',
        slots: { amount, usual: state.usualFare, limit: state.maxFare },
      },
    },
    decisionOptions(next),
  );
}

function onDriverMeterPlus(state, parsed) {
  const next = {
    ...state,
    phase: 'clarify',
    meterExtra: parsed.extra,
    driverOffer: { kind: 'meter_plus', extra: parsed.extra },
    lastOfferBy: 'driver',
    clarify: { reason: 'meter_plus' },
    attempts: 0,
    pendingQuestion: null,
  };
  return out(next, {
    driver: { id: 'meter_plus', slots: { extra: parsed.extra } },
    rider: { id: 'meter_plus', slots: { extra: parsed.extra } },
  });
}

function onDriverMeterOnly(state) {
  const next = {
    ...state,
    phase: 'agreed',
    agreedKind: 'meter',
    agreedFare: null,
    agreedVia: 'rider_offer',
    driverAccepted: true,
    pendingQuestion: null,
  };
  return out(next, { driver: { id: 'confirm_meter' }, rider: { id: 'agreed_meter' } });
}

function onDriverAffirm(state) {
  if (state.lastOfferBy === 'rider' && state.riderOffer != null) {
    return agree(state, 'rider_offer', state.riderOffer);
  }
  const next = { ...state, phase: 'clarify', clarify: { reason: 'yes_to_what' } };
  return out(next, { driver: { id: 'ask_fare' }, rider: { id: 'nothing' } });
}

function onDriverRefuse(state) {
  const next = {
    ...state,
    phase: 'rider_turn',
    driverRefused: true,
    pendingQuestion: null,
    lastOfferBy: null,
  };
  const options = [];
  if (state.suggestedCounter) options.push({ id: 'counter', label: 'counter', amount: state.suggestedCounter });
  options.push({ id: 'walk', label: 'walk' });
  return out(next, { rider: { id: 'driver_refused' } }, options);
}

function onDriver(state, event) {
  if (TERMINAL.has(state.phase)) return out(state, { rider: { id: 'already' } });
  const parsed = parseDriverUtterance(event.text, state);
  switch (parsed.type) {
    case 'total': return onDriverTotal(state, parsed);
    case 'meter_plus': return onDriverMeterPlus(state, parsed);
    case 'meter_only': return onDriverMeterOnly(state);
    case 'affirm': return onDriverAffirm(state);
    case 'refuse': return onDriverRefuse(state);
    case 'traffic': return out({ ...state, phase: 'clarify' }, { driver: { id: 'ask_fare' }, rider: { id: 'ask_repeat' } });
    default: return onUnclear(state);
  }
}

function onRiderCounter(state, parsed) {
  if (parsed.ambiguous) {
    const [a, b] = parsed.ambiguous;
    const next = { ...state, phase: 'clarify', clarify: { reason: 'ambiguous', candidates: [a, b] } };
    return out(next, { rider: { id: 'ambiguous', slots: { a, b } } });
  }
  const amount = Number(parsed.amount);
  if (!Number.isFinite(amount) || amount < 10) {
    return out(state, { rider: { id: 'dont_know' } });
  }
  if (amount > state.maxFare) {
    return out(state, { rider: { id: 'counter_above', slots: { limit: state.maxFare } } });
  }
  const next = {
    ...state,
    riderOffer: amount,
    lastOfferBy: 'rider',
    phase: 'driver_turn',
    riderConfirmed: false,
    driverAccepted: false,
    pendingQuestion: null,
    fallback: false,
    attempts: 0,
  };
  return out(next, {
    driver: { id: 'counter', slots: { amount } },
    rider: { id: 'counter_sent', slots: { amount } },
  });
}

function onRiderYes(state) {
  if (state.phase === 'rider_decision' && state.driverOffer?.kind === 'total') {
    if (state.driverOffer.amount > state.maxFare) {
      return out(state, { rider: { id: 'counter_above', slots: { limit: state.maxFare } } });
    }
    return agree(state, 'driver_offer', state.driverOffer.amount);
  }
  if (state.phase === 'fallback') {
    return out(state, { rider: { id: 'nothing' } }, fallbackOptions(state));
  }
  return out(state, { rider: { id: 'nothing' } });
}

function onRiderNo(state) {
  if (state.phase === 'rider_decision') {
    const next = { ...state, phase: 'rider_turn', pendingQuestion: null };
    return out(next, { rider: { id: 'declined' } }, [{ id: 'walk', label: 'walk' }]);
  }
  return out(state, { rider: { id: 'nothing' } });
}

function onRiderMeter(state) {
  const next = { ...state, phase: 'driver_turn', pendingQuestion: null };
  return out(next, { driver: { id: 'ask_meter' }, rider: { id: 'meter_requested' } });
}

function onRider(state, event) {
  if (TERMINAL.has(state.phase)) return out(state, { rider: { id: 'already' } });
  const parsed = parseRiderUtterance(event.text, state);
  switch (parsed.type) {
    case 'walk': return walkAway(state);
    case 'counter': return onRiderCounter(state, parsed);
    case 'yes': return onRiderYes(state);
    case 'no': return onRiderNo(state);
    case 'ask_meter': return onRiderMeter(state);
    case 'repeat': return out(state, { driver: { id: 'ask_repeat' }, rider: { id: 'repeating' } });
    case 'opening': return onOpening(state);
    default: return onUnclear(state);
  }
}

function onAction(state, event) {
  if (TERMINAL.has(state.phase)) return out(state, { rider: { id: 'already' } });
  switch (event.action) {
    case 'accept': {
      if (state.phase !== 'rider_decision' || state.driverOffer?.kind !== 'total' || state.lastOfferBy !== 'driver') {
        return out(state, { rider: { id: 'nothing' } });
      }
      if (state.driverOffer.amount > state.maxFare) {
        return out(state, { rider: { id: 'counter_above', slots: { limit: state.maxFare } } });
      }
      return agree(state, 'driver_offer', state.driverOffer.amount);
    }
    case 'counter': return onRiderCounter(state, { amount: Number(event.amount), ambiguous: null });
    case 'reject': {
      const next = { ...state, phase: 'rider_turn', pendingQuestion: null };
      return out(next, { rider: { id: 'declined' } }, [{ id: 'walk', label: 'walk' }]);
    }
    case 'walk_away': return walkAway(state);
    case 'prompt_fare': {
      if (!['driver_turn', 'clarify'].includes(state.phase)) {
        return out(state, { rider: { id: 'nothing' } });
      }
      return out(state, { driver: { id: 'ask_fare' }, rider: { id: 'asking_fare' } });
    }
    case 'repeat': return out(state, { driver: { id: 'ask_repeat' }, rider: { id: 'repeating' } });
    default: return out(state, { rider: { id: 'dont_know' } });
  }
}

export function reduce(state, event) {
  let result;
  switch (event.type) {
    case 'driver_said': result = onDriver(state, event); break;
    case 'rider_said': result = onRider(state, event); break;
    case 'action': result = onAction(state, event); break;
    case 'opening': result = onOpening(state); break;
    default: result = out(state, { rider: { id: 'dont_know' } });
  }
  assertInvariants(result.state, result.say);
  return result;
}

export function assertInvariants(state, say = {}) {
  if (state.phase === 'agreed') {
    if (state.agreedKind === 'total') {
      if (state.agreedFare == null) throw new Error('invariant: agreed total without amount');
      if (state.agreedFare > state.maxFare) throw new Error('invariant: agreed above limit');
      if (state.agreedVia === 'driver_offer' && !state.riderConfirmed) throw new Error('invariant: accepted without rider yes');
      if (state.agreedVia === 'rider_offer' && !state.driverAccepted) throw new Error('invariant: agreed without driver yes');
    }
    if (state.agreedKind === 'meter') {
      if (state.agreedFare != null) throw new Error('invariant: meter agreement carried a price');
      if (!state.driverAccepted) throw new Error('invariant: meter without driver yes');
    }
  } else if (state.agreedFare != null) {
    throw new Error('invariant: agreedFare outside agreed phase');
  }
  if (TERMINAL.has(state.phase) && state.pendingQuestion) {
    throw new Error('invariant: terminal phase with pending question');
  }
  if (say.driver) {
    const slots = say.driver.slots || {};
    if ('limit' in slots || 'maxFare' in slots) throw new Error('invariant: limit leaked to driver');
    const def = DRIVER_PHRASES[say.driver.id];
    if (!def) throw new Error(`invariant: unknown driver phrase ${say.driver.id}`);
    if (/\{limit\}|\{maxFare\}/.test(def.kn)) throw new Error('invariant: limit placeholder in driver phrase');
  }
}
