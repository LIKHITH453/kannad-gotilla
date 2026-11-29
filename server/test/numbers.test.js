import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDriverUtterance, parseRiderUtterance, extractAmounts, kannadaAmount } from '../src/negotiation/numbers.js';

const ctx = { usualFare: 120, maxFare: 160 };

test('kannada amount words for speech', () => {
  for (const [value, expected] of [
    [5, 'ಐದು'],
    [50, 'ಐವತ್ತು'],
    [120, 'ನೂರು ಇಪ್ಪತ್ತು'],
    [125, 'ನೂರು ಇಪ್ಪತ್ತು ಐದು'],
    [150, 'ನೂರು ಐವತ್ತು'],
    [160, 'ನೂರು ಅರವತ್ತು'],
    [250, 'ಇನ್ನೂರು ಐವತ್ತು'],
    [400, 'ನಾನೂರು'],
    [1000, 'ಸಾವಿರ'],
  ]) {
    assert.equal(kannadaAmount(value), expected, String(value));
  }
});

test('digits and currency forms', () => {
  for (const [text, amount] of [
    ['250', 250],
    ['₹250', 250],
    ['rs 250', 250],
    ['250 rupees', 250],
    ['250 kodi anna', 250],
    ['1,500', 1500],
    ['೧೫೦', 150],
    ['१५०', 150],
  ]) {
    assert.equal(parseDriverUtterance(text, ctx).amount, amount, text);
  }
});

test('english word numbers', () => {
  for (const [text, amount] of [
    ['two hundred fifty', 250],
    ['two hundred and fifty', 250],
    ['one hundred and fifty', 150],
    ['two fifty', 250],
    ['one-fifty', 150],
    ['one fifty', 150],
    ['fifty five', 55],
    ['three hundred', 300],
  ]) {
    assert.equal(parseDriverUtterance(text, ctx).amount, amount, text);
  }
});

test('hindi and kannada word numbers', () => {
  for (const [text, amount] of [
    ['dedh sau', 150],
    ['do sau', 200],
    ['dhai sau', 250],
    ['ek sau pachas', 150],
    ['nooraivattu', 150],
    ['nooru ippattu', 120],
    ['nooru aivattu', 150],
    ['eradu nooru', 200],
    ['sava sau', 125],
  ]) {
    assert.equal(parseDriverUtterance(text, ctx).amount, amount, text);
  }
});

test('meter plus is an addition, not a total', () => {
  const a = parseDriverUtterance('meter plus 30', ctx);
  assert.equal(a.type, 'meter_plus');
  assert.equal(a.extra, 30);

  const b = parseDriverUtterance('meter plus thirty', ctx);
  assert.equal(b.type, 'meter_plus');
  assert.equal(b.extra, 30);

  const c = parseDriverUtterance('meter 120 plus 30', ctx);
  assert.equal(c.type, 'total');
  assert.equal(c.amount, 150);
  assert.equal(c.meterBase, 120);
  assert.equal(c.extra, 30);
});

test('numbers in the wrong context are ignored', () => {
  assert.equal(parseDriverUtterance('10 minutes aagutte, 150 kodi', ctx).amount, 150);
  assert.equal(parseDriverUtterance('office 5 km', ctx).type, 'unknown');
  assert.equal(parseDriverUtterance('30', ctx).type, 'unknown');
});

test('multiple amounts need a total marker or they are ambiguous', () => {
  const clear = parseDriverUtterance('meter 120, total 150 kodi', ctx);
  assert.equal(clear.type, 'total');
  assert.equal(clear.amount, 150);

  const unclear = parseDriverUtterance('120 or 150 kodi', ctx);
  assert.equal(unclear.type, 'total');
  assert.deepEqual(unclear.ambiguous, [120, 150]);
});

test('50 vs 150 is flagged, never guessed', () => {
  const a = parseDriverUtterance('50', ctx);
  assert.equal(a.type, 'total');
  assert.equal(a.amount, 50);
  assert.deepEqual(a.ambiguous, [50, 150]);

  const b = parseDriverUtterance('fifty kodi', ctx);
  assert.deepEqual(b.ambiguous, [50, 150]);

  const c = parseDriverUtterance('150', ctx);
  assert.equal(c.amount, 150);
  assert.equal(c.ambiguous, null);
});

test('driver yes / no / meter intents', () => {
  assert.equal(parseDriverUtterance('haudu', ctx).type, 'affirm');
  assert.equal(parseDriverUtterance('sari anna', ctx).type, 'affirm');
  assert.equal(parseDriverUtterance('ಹೌದು', ctx).type, 'affirm');
  assert.equal(parseDriverUtterance('beda', ctx).type, 'refuse');
  assert.equal(parseDriverUtterance('illa', ctx).type, 'refuse');
  assert.equal(parseDriverUtterance('meter haaktiini', ctx).type, 'meter_only');
  assert.equal(parseDriverUtterance('traffic jaasti', ctx).type, 'traffic');
});

test('a refusal with a new number is a counter', () => {
  const r = parseDriverUtterance('beda, 250 kodi', ctx);
  assert.equal(r.type, 'total');
  assert.equal(r.amount, 250);
});

test('rider intents', () => {
  assert.equal(parseRiderUtterance('offer 140', ctx).type, 'counter');
  assert.equal(parseRiderUtterance('offer 140', ctx).amount, 140);
  assert.equal(parseRiderUtterance('dedh sau', ctx).amount, 150);
  assert.equal(parseRiderUtterance('yes deal', ctx).type, 'yes');
  assert.equal(parseRiderUtterance('theek hai', ctx).type, 'yes');
  assert.equal(parseRiderUtterance('nahi', ctx).type, 'no');
  assert.equal(parseRiderUtterance('meter chahiye', ctx).type, 'ask_meter');
  assert.equal(parseRiderUtterance('walk away', ctx).type, 'walk');
  assert.equal(parseRiderUtterance('office jaana hai, meter se chaloge?', ctx).type, 'opening');
});

test('extractAmounts returns positions for every number', () => {
  const found = extractAmounts('meter 120 total 150');
  assert.deepEqual(found.map((f) => f.value), [120, 150]);
});
