// Number + intent parsing for Hindi / Kannada / English street speech.
// Deterministic on purpose: the negotiator must never guess.

const DIGIT_MAP = {
  '೦': '0', '೧': '1', '೨': '2', '೩': '3', '೪': '4', '೫': '5', '೬': '6', '೭': '7', '೮': '8', '೯': '9',
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
};

const UNITS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, panch: 5, paanch: 5, chhe: 6, che: 6, saat: 7, aath: 8, nau: 9,
  ondu: 1, eradu: 2, mooru: 3, muru: 3, naalku: 4, nalku: 4, aidu: 5, aaru: 6, elu: 7, entu: 8, ombattu: 9,
  'ಒಂದು': 1, 'ಎರಡು': 2, 'ಮೂರು': 3, 'ನಾಲ್ಕು': 4, 'ಐದು': 5, 'ಆರು': 6, 'ಏಳು': 7, 'ಎಂಟು': 8, 'ಒಂಬತ್ತು': 9,
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'पांच': 5, 'छह': 6, 'सात': 7, 'आठ': 8, 'नौ': 9,
};

const TENS = {
  ten: 10, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  das: 10, bees: 20, bis: 20, pachees: 25, pachchis: 25, tees: 30, chalees: 40, pachas: 50, pachaas: 50,
  sattar: 70, assi: 80, nabbe: 90,
  hattu: 10, ippattu: 20, muvattu: 30, muvvattu: 30, nalavattu: 40, aivattu: 50, aravattu: 60,
  embattu: 70, enbattu: 70, tombattu: 90,
  'ಹತ್ತು': 10, 'ಇಪ್ಪತ್ತು': 20, 'ಮೂವತ್ತು': 30, 'ನಲವತ್ತು': 40, 'ಐವತ್ತು': 50, 'ಅರವತ್ತು': 60, 'ಎಪ್ಪತ್ತು': 70, 'ಎಂಬತ್ತು': 80, 'ತೊಂಬತ್ತು': 90,
  'दस': 10, 'बीस': 20, 'तीस': 30, 'चालीस': 40, 'पचास': 50, 'साठ': 60, 'सत्तर': 70, 'अस्सी': 80, 'नब्बे': 90,
};

const HUNDREDS = new Set(['hundred', 'sau', 'nooru', 'ನೂರು', 'सौ']);
const HALF = { dedh: 150, dhai: 250, sava: 125, 'डेढ़': 150, 'ढाई': 250, 'सवा': 125 };

const COMPOUNDS = {
  nooraivattu: 150, nooraippattu: 120, nooramuvattu: 130, nooranalavattu: 140,
  nooraaravattu: 160, noorembattu: 170, noorenbattu: 170, nooratombattu: 190, noorombattu: 190,
  'ನೂರೈವತ್ತು': 150, 'ನೂರಿಪ್ಪತ್ತು': 120, 'ನೂರಮೂವತ್ತು': 130, 'ನೂರನಲವತ್ತು': 140,
  'ನೂರರವತ್ತು': 160, 'ನೂರೆಪ್ಪತ್ತು': 170, 'ನೂರತೊಂಬತ್ತು': 190,
};

const AFFIRM = new Set([
  'yes', 'yeah', 'yep', 'ok', 'okay', 'okey', 'sari', 'sare', 'haudu', 'houdu', 'haud', 'howdu',
  'theek', 'thik', 'chalega', 'done', 'deal', 'fine', 'correct', 'right', 'ಹೌದು', 'ಸರಿ', 'ಓಕೆ',
  'ठीक', 'हाँ', 'हां', 'हो', 'ओके',
]);

const REFUSE = new Set([
  'no', 'nope', 'nahi', 'nahin', 'na', 'beda', 'bedaa', 'illa', 'illaa', 'not', "won't", 'wont',
  'बेडा', 'इल्ला', 'नहीं', 'ಬೇಡ', 'ಇಲ್ಲ',
]);

const WALK = new Set(['walk', 'leave', 'chhod', 'chhodo', 'band', 'jaane', 'jao', 'bye', 'cancel', 'रहने', 'छोड़ो']);
const TIME_WORDS = new Set(['minute', 'minutes', 'min', 'mins', 'hour', 'hours', 'hrs', 'km', 'kilometer', 'kilometers', 'baje', 'ghante', 'second', 'seconds', 'ನಿಮಿಷ', 'मिनट', 'घंटा', 'किमी']);

function normalize(input) {
  return String(input || '')
    .toLowerCase()
    .replace(/[೦-೯०-९]/g, (c) => DIGIT_MAP[c] || c)
    .replace(/[₹]/g, ' rs ')
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/[^\p{L}\p{M}\p{N}\s+]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(input) {
  return normalize(input).split(' ').filter(Boolean);
}

function isHundred(token) {
  return HUNDREDS.has(token);
}

// Returns [{ value, index }] for every number phrase found, in order.
export function extractAmounts(input) {
  const tokens = tokenize(input);
  const out = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (/^\d+$/.test(t)) {
      out.push({ value: Number(t), index: i });
      continue;
    }
    if (/^\d$/.test(t) && /^\d$/.test(tokens[i + 1] || '') && /^\d$/.test(tokens[i + 2] || '')) {
      out.push({ value: Number(t + tokens[i + 1] + tokens[i + 2]), index: i });
      i += 2;
      continue;
    }
    if (COMPOUNDS[t] != null) {
      out.push({ value: COMPOUNDS[t], index: i });
      continue;
    }
    if (HALF[t] != null && isHundred(tokens[i + 1] || '')) {
      out.push({ value: HALF[t], index: i });
      i += 1;
      continue;
    }
    const unit = UNITS[t];
    const tens = TENS[t];
    if (unit != null) {
      if (isHundred(tokens[i + 1] || '')) {
        let value = unit * 100;
        let j = i + 2;
        if (tokens[j] === 'and') j += 1;
        if (TENS[tokens[j]] != null) {
          value += TENS[tokens[j]];
          j += 1;
          if (UNITS[tokens[j]] != null && UNITS[tokens[j]] < 10) {
            value += UNITS[tokens[j]];
            j += 1;
          }
        } else if (UNITS[tokens[j]] != null && UNITS[tokens[j]] < 10) {
          value += UNITS[tokens[j]];
          j += 1;
        }
        out.push({ value, index: i });
        i = j - 1;
        continue;
      }
      if (TENS[tokens[i + 1]] != null) {
        out.push({ value: unit * 100 + TENS[tokens[i + 1]], index: i });
        i += 1;
        continue;
      }
      out.push({ value: unit, index: i });
      continue;
    }
    if (tens != null) {
      const next = UNITS[tokens[i + 1]];
      if (next != null && next < 10) {
        out.push({ value: tens + next, index: i });
        i += 1;
        continue;
      }
      out.push({ value: tens, index: i });
      continue;
    }
    if (isHundred(t)) {
      if (TENS[tokens[i + 1]] != null) {
        let value = 100 + TENS[tokens[i + 1]];
        let j = i + 2;
        if (UNITS[tokens[j]] != null && UNITS[tokens[j]] < 10) {
          value += UNITS[tokens[j]];
          j += 1;
        }
        out.push({ value, index: i });
        i = j - 1;
        continue;
      }
      out.push({ value: 100, index: i });
    }
  }
  return out;
}

function hasMeterPlus(tokens) {
  const meter = tokens.indexOf('meter');
  if (meter < 0) return false;
  const plus = tokens.findIndex((t, i) => i > meter && ['plus', '+', 'jothe', 'mele', 'extra', 'hange', 'hechchu', 'heccu', 'जोड़', 'ಜೊತೆ'].includes(t));
  return plus > meter;
}

function plausibility(candidate, ctx = {}) {
  const value = candidate.value;
  if (value < 40 || value > 10000) return false;
  const next = candidate.tokens?.[candidate.index + 1];
  if (next && TIME_WORDS.has(next)) return false;
  return true;
}

function pickCandidate(candidates, tokens, ctx) {
  const usable = candidates.filter((c) => plausibility({ ...c, tokens }, ctx));
  if (!usable.length) return null;
  const totalIdx = tokens.findIndex((t) => ['total', 'ottu', 'combined', 'final', 'full'].includes(t));
  if (totalIdx >= 0) {
    const after = usable.filter((c) => c.index > totalIdx);
    if (after.length) return after[0];
  }
  const distinct = [...new Set(usable.map((c) => c.value))];
  if (distinct.length > 1) {
    return { ambiguous: distinct.slice(0, 2) };
  }
  return usable[0];
}

export function parseDriverUtterance(input, ctx = {}) {
  const tokens = tokenize(input);
  if (hasMeterPlus(tokens)) {
    const plus = tokens.findIndex((t) => ['plus', '+', 'jothe', 'mele', 'extra', 'hange', 'hechchu', 'heccu', 'जोड़', 'ಜೊತೆ'].includes(t));
    const extra = extractAmounts(tokens.slice(plus + 1).join(' ')).find((c) => c.value >= 5);
    if (extra) {
      const base = extractAmounts(tokens.slice(tokens.indexOf('meter') + 1, plus).join(' ')).find((c) => c.value >= 40);
      if (base) {
        return { type: 'total', amount: base.value + extra.value, meterBase: base.value, extra: extra.value, confidence: 0.9 };
      }
      return { type: 'meter_plus', extra: extra.value, confidence: 0.9 };
    }
  }
  const candidates = extractAmounts(input);
  const picked = pickCandidate(candidates, tokens, ctx);
  if (picked?.ambiguous) {
    return { type: 'total', amount: null, ambiguous: picked.ambiguous, confidence: 0 };
  }
  if (picked) {
    const ambiguous = picked.value === 50 && Number(ctx.usualFare || 0) >= 100 ? [50, 150] : null;
    return { type: 'total', amount: picked.value, ambiguous, confidence: ambiguous ? 0 : 0.9 };
  }
  if (tokens.some((t) => AFFIRM.has(t))) return { type: 'affirm', confidence: 0.9 };
  if (tokens.some((t) => REFUSE.has(t))) return { type: 'refuse', confidence: 0.9 };
  if (tokens.includes('meter')) return { type: 'meter_only', confidence: 0.8 };
  if (tokens.some((t) => ['traffic', 'distance', 'jaasti', 'jasti', 'duura', 'doora'].includes(t))) {
    return { type: 'traffic', confidence: 0.7 };
  }
  return { type: 'unknown', confidence: 0 };
}

// Kannada number words for speech synthesis. Digits are read unreliably by
// Bulbul (250 came back as 200 in STT), so the spoken channel spells amounts.
const KN_ONES = ['ಸೊನ್ನೆ', 'ಒಂದು', 'ಎರಡು', 'ಮೂರು', 'ನಾಲ್ಕು', 'ಐದು', 'ಆರು', 'ಏಳು', 'ಎಂಟು', 'ಒಂಬತ್ತು'];
const KN_TEENS = ['ಹತ್ತು', 'ಹನ್ನೊಂದು', 'ಹನ್ನೆರಡು', 'ಹದಿಮೂರು', 'ಹದಿನಾಲ್ಕು', 'ಹದಿನೈದು', 'ಹದಿನಾರು', 'ಹದಿನೇಳು', 'ಹದಿನೆಂಟು', 'ಹತ್ತೊಂಬತ್ತು'];
const KN_TENS = { 20: 'ಇಪ್ಪತ್ತು', 30: 'ಮೂವತ್ತು', 40: 'ನಲವತ್ತು', 50: 'ಐವತ್ತು', 60: 'ಅರವತ್ತು', 70: 'ಎಪ್ಪತ್ತು', 80: 'ಎಂಬತ್ತು', 90: 'ತೊಂಬತ್ತು' };
const KN_HUNDREDS = { 100: 'ನೂರು', 200: 'ಇನ್ನೂರು', 300: 'ಮುನ್ನೂರು', 400: 'ನಾನೂರು', 500: 'ಐನೂರು', 600: 'ಆರುನೂರು', 700: 'ಏಳುನೂರು', 800: 'ಎಂಟುನೂರು', 900: 'ಒಂಬೈನೂರು' };

export function kannadaAmount(input) {
  const n = Math.round(Number(input));
  if (!Number.isFinite(n) || n < 0) return String(input ?? '');
  if (n < 10) return KN_ONES[n];
  if (n < 20) return KN_TEENS[n - 10];
  if (n < 100) {
    const tens = Math.floor(n / 10) * 10;
    const unit = n % 10;
    return unit ? `${KN_TENS[tens]} ${KN_ONES[unit]}` : KN_TENS[tens];
  }
  if (n < 1000) {
    const hundred = Math.floor(n / 100) * 100;
    const rest = n % 100;
    return rest ? `${KN_HUNDREDS[hundred]} ${kannadaAmount(rest)}` : KN_HUNDREDS[hundred];
  }
  if (n < 100000) {
    const thousand = Math.floor(n / 1000);
    const rest = n % 1000;
    const head = thousand === 1 ? 'ಸಾವಿರ' : `${kannadaAmount(thousand)} ಸಾವಿರ`;
    return rest ? `${head} ${kannadaAmount(rest)}` : head;
  }
  return String(n);
}

export function parseRiderUtterance(input, ctx = {}) {
  const tokens = tokenize(input);
  const norm = tokens.join(' ');
  if (/(walk\s*away|leave\s*it|chhod|chhodo|band\s*karo|jaane\s*do|cancel|bye)/.test(norm)) {
    return { type: 'walk' };
  }
  const candidates = extractAmounts(input);
  const picked = pickCandidate(candidates, tokens, ctx);
  if (picked?.ambiguous) return { type: 'counter', amount: null, ambiguous: picked.ambiguous };
  if (picked) {
    const ambiguous = picked.value === 50 && Number(ctx.usualFare || 0) >= 100 ? [50, 150] : null;
    return { type: 'counter', amount: picked.value, ambiguous };
  }
  if (tokens.some((t) => AFFIRM.has(t))) return { type: 'yes' };
  if (tokens.some((t) => REFUSE.has(t))) return { type: 'no' };
  if (tokens.some((t) => ['office', 'jaana', 'jana', 'chalo', 'start', 'destination'].includes(t))) {
    return { type: 'opening' };
  }
  if (tokens.includes('meter')) return { type: 'ask_meter' };
  if (tokens.some((t) => ['repeat', 'again', 'phir', 'punar'].includes(t))) return { type: 'repeat' };
  return { type: 'unknown' };
}
