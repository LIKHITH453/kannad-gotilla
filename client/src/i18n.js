// Landing / setup copy. The ride screen stays in Hindi (Rohan's language);
// the driver always hears Kannada. English is the default for evaluators.

export const LANDING = {
  en: {
    tagline: 'Kannada not sorted? · Talk anyway',
    eyebrow: 'BENGALURU AUTO ASSISTANT',
    hero1: 'No Kannada?',
    hero2: 'Still make the deal.',
    intro: 'The app speaks Kannada to the driver and keeps your side private, in Hindi. No fare is settled without your explicit yes.',
    trustLimit: 'Your limit stays hidden',
    trustVoice: 'Kannada voice out loud',
    trustYes: 'Only your yes settles',
    trustApp: 'The driver is told it is an app',
    destination: 'Where are you going?',
    destinationPlaceholder: 'e.g. Majestic to Indiranagar',
    usualFare: 'Usual fare',
    limit: 'Your limit',
    fieldNote: 'Only you see the limit — never the driver.',
    start: 'Start ride',
    demo: 'See the demo',
    footer: 'Prototype · no automatic deals · check every fare',
    privacy: 'No audio is stored. The mic runs only while you hold it.',
    mode: { live: 'Live', demo: 'Demo', offline: 'Offline', checking: 'Checking…' },
    noKey: 'Sarvam key not set — voice is off. The demo still runs on scripted lines with text and price buttons. Add SARVAM_API_KEY to hear Kannada.',
    errors: {
      destination: 'Enter where you are going.',
      usual: 'Usual fare must be ₹10 or more.',
      limit: 'Your limit cannot be less than the usual fare.',
      max: 'Limit cannot exceed ₹10,000.',
    },
    switchTo: 'हिंदी',
  },
  hi: {
    tagline: 'ಕನ್ನಡ ಗೊತ್ತಿಲ್ಲ? · बात हो जाएगी',
    eyebrow: 'BENGALURU AUTO ASSISTANT',
    hero1: 'कन्नड़ नहीं आती?',
    hero2: 'फिर भी बात होगी।',
    intro: 'ऐप ड्राइवर से कन्नड़ में बोलेगा और आपकी बात हिंदी में रखेगा। कोई भी किराया आपकी साफ़ “हाँ” के बिना तय नहीं होगा।',
    trustLimit: 'लिमिट ड्राइवर को नहीं दिखेगी',
    trustVoice: 'कन्नड़ में आवाज़',
    trustYes: 'आपकी हाँ ज़रूरी',
    trustApp: 'ड्राइवर को पता रहेगा — यह ऐप है',
    destination: 'कहाँ जाना है?',
    destinationPlaceholder: 'जैसे: मजेस्टिक से इंदिरानगर',
    usualFare: 'सामान्य किराया',
    limit: 'आपकी लिमिट',
    fieldNote: 'लिमिट सिर्फ़ आपको दिखेगी — ड्राइवर को कभी नहीं।',
    start: 'राइड शुरू करें',
    demo: 'डेमो राइड देखें',
    footer: 'प्रोटोटाइप · कोई अपने-आप डील नहीं · हर रकम खुद जाँचें',
    privacy: 'कोई ऑडियो सेव नहीं होता। माइक सिर्फ़ दबाने पर चलता है।',
    mode: { live: 'लाइव', demo: 'डेमो', offline: 'ऑफ़लाइन', checking: 'जाँच…' },
    noKey: 'Sarvam key सेट नहीं है — आवाज़ बंद है। डेमो टेक्स्ट और कीमत के बटन से चलेगा। कन्नड़ सुनने के लिए SARVAM_API_KEY जोड़ें।',
    errors: {
      destination: 'कहाँ जाना है, यह लिखिए।',
      usual: 'सामान्य किराया ₹10 या ज़्यादा होना चाहिए।',
      limit: 'आपकी लिमिट सामान्य किराए से कम नहीं हो सकती।',
      max: 'लिमिट ₹10,000 से ज़्यादा नहीं हो सकती।',
    },
    switchTo: 'English',
  },
};

export function loadLang() {
  try {
    const saved = window.localStorage.getItem('kg.lang');
    if (saved === 'en' || saved === 'hi') return saved;
  } catch { /* ignore */ }
  return 'en';
}

export function saveLang(lang) {
  try { window.localStorage.setItem('kg.lang', lang); } catch { /* ignore */ }
}
