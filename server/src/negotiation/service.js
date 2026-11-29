import { reduce } from './reduce.js';
import { renderDriverPhrase, renderRiderMessage, OPTION_LABELS, interpolate } from './phrases.js';
import { pushHistory } from './store.js';

export function buildTurn(result) {
  const say = result.say || {};
  const driver = say.driver ? renderDriverPhrase(say.driver.id, say.driver.slots) : null;
  const rider = say.rider ? renderRiderMessage(say.rider.id, say.rider.slots) : null;
  const options = (result.options || []).map((option) => ({
    id: option.id,
    amount: option.amount ?? null,
    label: interpolate(OPTION_LABELS[option.label] || '{amount}', { amount: option.amount ?? '' }),
  }));
  return { driver, rider, options, ui: result.ui };
}

export function applyEvent(session, event) {
  const result = reduce(session.state, event);
  session.state = result.state;
  pushHistory(session, {
    at: new Date().toISOString(),
    type: event.type,
    text: event.text || null,
    action: event.action || null,
    amount: event.amount ?? null,
    phase: result.state.phase,
  });
  return buildTurn(result);
}
