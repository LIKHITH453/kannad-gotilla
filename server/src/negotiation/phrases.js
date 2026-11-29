// Driver-facing Kannada and rider-facing Hindi are separate catalogs.
// Driver strings must never contain the rider's limit, strategy or excuses.

import { kannadaAmount } from './numbers.js';

export const DRIVER_PHRASES = {
  opening: {
    kn: 'ನಮಸ್ಕಾರ ಅಣ್ಣ, ಆಪ್ ಮೂಲಕ ಮಾತನಾಡ್ತಿದ್ದೀನಿ. {destination} ಗೆ ಹೋಗಬೇಕು. ಮೀಟರ್ ಹಾಕುತ್ತೀರಾ?',
    en: 'Hello, I am speaking through an app. I need to go to {destination}. Will you use the meter?',
  },
  ask_fare: { kn: 'ಬಾಡಿಗೆ ಎಷ್ಟು ಅಣ್ಣ?', en: 'How much is the fare?' },
  readback: { kn: 'ಸರಿ ಅಣ್ಣ, {amount} ರೂಪಾಯಿ ಅಂತೀರಾ?', en: 'Okay, you are saying {amount} rupees?' },
  counter: { kn: '{amount} ಕೊಡಿ ಅಣ್ಣ, ಸರಿನಾ?', en: 'How about {amount}?' },
  ask_meter: { kn: 'ಮೀಟರ್ ಹಾಕಿ ಹೋಗೋಣ ಅಣ್ಣ.', en: 'Let us go by the meter.' },
  meter_plus: { kn: 'ಮೀಟರ್ ಜೊತೆ {extra} ಹೆಚ್ಚು ಅಂತೀರಾ? ಒಟ್ಟು ಎಷ್ಟು ಅಣ್ಣ?', en: 'Meter plus {extra}? What is the total?' },
  ask_which: { kn: '{a} ಅಥವಾ {b}? ದಯವಿಟ್ಟು ಸ್ಪಷ್ಟವಾಗಿ ಹೇಳಿ ಅಣ್ಣ.', en: 'Was that {a} or {b}? Please say clearly.' },
  ask_repeat: { kn: 'ಕ್ಷಮಿಸಿ ಅಣ್ಣ, ಸ್ವಲ್ಪ ದೊಡ್ಡದಾಗಿ ಹೇಳಿ.', en: 'Sorry, please say that again a little louder.' },
  confirm: { kn: 'ಸರಿ ಅಣ್ಣ, {amount} ರೂಪಾಯಿ ಫಿಕ್ಸ್. ಧನ್ಯವಾದ.', en: 'Okay, {amount} rupees fixed. Thank you.' },
  confirm_meter: { kn: 'ಸರಿ ಅಣ್ಣ, ಮೀಟರ್ ಪ್ರಕಾರ ಕೊಡ್ತೀನಿ. ಧನ್ಯವಾದ.', en: 'Okay, I will pay by the meter. Thank you.' },
  refuse: { kn: 'ಬೇಡ ಅಣ್ಣ, ಧನ್ಯವಾದ.', en: 'No thank you.' },
  fallback: { kn: '{amount} ರೂಪಾಯಿ ಕೊಡ್ತೀನಿ ಅಣ್ಣ. ಸರಿನಾ?', en: 'I will give {amount} rupees. Okay?' },
  slow: { kn: 'ಒಂದು ನಿಮಿಷ ಅಣ್ಣ, ನೆಟ್ವರ್ಕ್ ನಿಧಾನ.', en: 'One moment, the network is slow.' },
};

export const RIDER_MESSAGES = {
  opening: {
    hi: 'कन्नड़ में बात शुरू की गई। अब ड्राइवर का जवाब सुनिए।',
    en: 'Opening sent to the driver.',
  },
  driver_offer: {
    hi: 'उन्होंने ₹{amount} कहा। सामान्य किराया ₹{usual} है। डील करें या नया ऑफर दें?',
    en: 'They asked ₹{amount}. Usual fare is ₹{usual}.',
  },
  driver_offer_above: {
    hi: 'उन्होंने ₹{amount} कहा — यह आपकी लिमिट ₹{limit} से ऊपर है। नया ऑफर दें या चलें जाएँ।',
    en: 'They asked ₹{amount}, above your limit.',
  },
  within_limit: { hi: '₹{amount} आपकी लिमिट में है। डील करें?', en: '₹{amount} is within your limit.' },
  counter_sent: { hi: '₹{amount} का ऑफर भेज दिया।', en: 'Sent an offer of ₹{amount}.' },
  driver_accepts: { hi: 'ड्राइवर ₹{amount} पर राज़ी हो गया।', en: 'Driver agreed at ₹{amount}.' },
  agreed: { hi: '₹{amount} तय हो गया।', en: 'Agreed at ₹{amount}.' },
  agreed_meter: { hi: 'मीटर से चलने पर बात बनी। मीटर जो दिखाए, वही दें।', en: 'Agreed to go by the meter.' },
  driver_refused: { hi: 'ड्राइवर ने मना किया। नया ऑफर दें या चलें जाएँ।', en: 'Driver refused. Counter or walk away.' },
  ambiguous: { hi: 'उन्होंने {a} या {b} कहा? मैं दोबारा पूछ रहा हूँ।', en: 'Was it {a} or {b}? Asking again.' },
  meter_plus: { hi: 'मीटर + ₹{extra}। कुल कितना, पूछ रहा हूँ।', en: 'Meter plus ₹{extra}. Asking for the total.' },
  ask_repeat: { hi: 'आवाज़ साफ़ नहीं आई। दोबारा पूछ रहा हूँ।', en: 'Did not catch that. Asking again.' },
  fallback: {
    hi: 'आवाज़ साफ़ नहीं आ रही। कन्नड़ में बड़ा टेक्स्ट दिखा दिया है — प्राइस बटन दबाएँ।',
    en: 'Audio is unclear. Large Kannada text shown; use the price buttons.',
  },
  walked: { hi: 'आपने चलना छोड़ दिया। कोई सौदा नहीं।', en: 'You walked away. No deal.' },
  declined: { hi: 'आपने यह रकम नहीं ली। नया ऑफर दें या चलें जाएँ।', en: 'You declined. Counter or walk away.' },
  nothing: { hi: 'अभी कोई रकम सामने नहीं है।', en: 'No amount on the table yet.' },
  already: { hi: 'सौदा पहले ही तय हो चुका है।', en: 'This ride is already settled.' },
  counter_above: { hi: 'यह आपकी लिमिट ₹{limit} से ऊपर है। कम बोलिए।', en: 'That is above your limit.' },
  meter_requested: { hi: 'मीटर से चलने को कह दिया।', en: 'Asked for the meter.' },
  repeating: { hi: 'आखिरी बात दोबारा सुनाई जा रही है।', en: 'Repeating the last line.' },
  asking_fare: { hi: 'ड्राइवर से किराया पूछ रहे हैं।', en: 'Asking the driver for the fare.' },
  slow: { hi: 'नेटवर्क धीमा है। एक पल रुकिए।', en: 'Network is slow.' },
  dont_know: { hi: 'समझ नहीं आया। रकम बोलिए या बटन दबाइए।', en: 'Did not understand. Say an amount or tap a button.' },
};

export const OPTION_LABELS = {
  accept: 'डील करें ₹{amount}',
  counter: '₹{amount} बोलें',
  meter: 'मीटर कहें',
  walk: 'चलें जाएँ',
  price: '₹{amount}',
  repeat: 'दोबारा',
};

export function interpolate(template, slots = {}) {
  return String(template || '').replace(/\{(\w+)\}/g, (_, key) => (slots[key] ?? `{${key}}`));
}

export function renderDriverPhrase(id, slots = {}) {
  const def = DRIVER_PHRASES[id];
  if (!def) throw new Error(`Unknown driver phrase: ${id}`);
  const spoken = { ...slots };
  for (const key of ['amount', 'extra', 'a', 'b']) {
    const value = Number(spoken[key]);
    if (Number.isFinite(value)) spoken[key] = kannadaAmount(value);
  }
  return {
    id,
    textKn: interpolate(def.kn, slots),
    speechKn: interpolate(def.kn, spoken),
    textEn: interpolate(def.en, slots),
    audioUrl: null,
  };
}

export function renderRiderMessage(id, slots = {}) {
  const def = RIDER_MESSAGES[id];
  if (!def) throw new Error(`Unknown rider message: ${id}`);
  return { id, textHi: interpolate(def.hi, slots), textEn: interpolate(def.en, slots), audioUrl: null };
}
