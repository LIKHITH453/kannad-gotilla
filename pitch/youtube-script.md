# Kannad Gotilla — YouTube Screenplay

**Format:** screen-recorded product demo + voiceover
**Length:** ~3:30 main cut · ~45 s Shorts cut
**Tone:** conversational, matter-of-fact, a little wry. Not a sales ad.
**Audience:** Indian tech / build-in-public / language-AI viewers, hackathon judges, investors.
**Record:** 1080p60 (or 4K30), browser in responsive mode 390×844, system audio on, VO recorded separately.

---

## Main cut — 3:30

### 0:00 — Hook

**VISUAL:** The landing page at `localhost:4000`. Slow push-in. Cut to the ₹250 card.
**ON-SCREEN:** No Kannada? Still make the deal.
**VO:**
> In Bengaluru, the auto fare is a conversation you can't have.
>
> You don't speak Kannada. The driver doesn't speak Hindi. So you overpay — or you walk.
>
> This is Kannad Gotilla. It speaks Kannada to the driver, keeps your side private, and never settles a fare without your yes.

**ACTION:** Hold on the landing for a beat; let the tagline land.

---

### 0:18 — The problem

**VISUAL:** Split screen: `“₹250?”` on the left, `“ಎಷ್ಟು?”` on the right. A broken line between them. B-roll: a Bengaluru street, an auto at the kerb, a newcomer with a bag.
**ON-SCREEN:** The workaround is overpaying.
**VO:**
> Bengaluru runs on autos. But the fare is still negotiated at the kerb — in Kannada.
>
> If you're new here, your options are: type numbers on your phone, call a friend, or quietly pay more.
>
> Ride-hailing apps set the fare. They don't help you negotiate one.

---

### 0:50 — The idea

**VISUAL:** The two-channel diagram: Rider → consent state machine → Driver. The lock on the rider side. Cut to the app's ₹250 screen with the hidden-limit chip.
**ON-SCREEN:** Kannada to the driver. Private Hindi to you.
**VO:**
> Kannad Gotilla is a two-channel voice agent.
>
> You speak Hindi or Hinglish. The driver hears native Kannada. Every amount is read back. If it's fifty or one-fifty, it asks instead of guessing.
>
> And your limit stays hidden. It never appears on the driver's side. The app cannot agree to a fare without your explicit yes.

---

### 1:20 — The scripted demo

**VISUAL:** Start a ride. Show destination `Office`, usual fare `₹120`, limit `₹160`. Click **See the demo**.
**VO:**
> Let me show you. I start with a destination, a usual fare of one-twenty, and a private limit of one-sixty.
>
> The driver asks two-fifty. The app flags it above my limit, and offers a counter: one-forty.

**ACTION:** Click **₹140 बोलें**.
**VO:**
> The driver comes down to one-fifty. That's inside my limit — but the app still waits for me.

**ACTION:** Click **डील करें ₹150**. The confirmation sheet appears.
**VO:**
> I confirm. Only now does it settle.
>
> The driver hears: “ಸರಿ ಅಣ್ಣ, 150 ರೂಪಾಯಿ ಫಿಕ್ಸ್. ಧನ್ಯವಾದ.” — okay brother, one-fifty fixed, thank you.

**ACTION:** Confirm. Show the agreed screen, ₹150.
**ON-SCREEN (caption):** “Okay, ₹150 fixed. Thank you.”
**VO:**
> No auto-accept. No hidden limit. Just a deal I actually agreed to.

---

### 2:00 — The real voice test

**VISUAL:** Switch the mic channel to **ड्राइवर**. Press the big mic button. Speak as the driver.
**VO:**
> Now the real test. I'll speak as the driver.
>
> “Four hundred rupees.”

**ACTION:** Wait for the turn. Show the transcript line, the ₹400 card, and the Kannada readback.
**ON-SCREEN:** “ಸುನಾ” — heard: “400 rupees.”
**VO:**
> It heard me. It read the amount back in Kannada: “ಸರಿ ಅಣ್ಣ, 400 ರೂಪಾಯಿ ಅಂತೀರಾ?” — okay, you're saying four hundred?
>
> It didn't accept anything. The limit is still mine.

**VISUAL:** Quick cut: press the mic while the app is speaking; the audio stops and the mic opens.
**VO:**
> Press the mic while it's speaking and it stops — it never listens and talks at the same time.

---

### 2:20 — Under the hood

**VISUAL:** Fast b-roll: code editor, terminal running tests, `npm run eval:stt`, `/api/metrics`. Keep it short; don't show secrets or `.env`.
**ON-SCREEN:** 51 tests · 100% amount accuracy · ~230 ms STT · ~0.4 s first audio.
**VO:**
> Under the hood: React and Node.
>
> Sarvam's Saaras v4 turns speech into text in about a quarter of a second. Bulbul v4 Flash speaks native Kannada, streamed to the browser so the voice starts in about 0.4 seconds. A small voice-activity detector ends the turn on silence.
>
> The negotiation itself is a pure state machine with invariants — not a prompt. That's why it can't invent a fare, leak the limit, or agree on its own.
>
> No microphone audio is stored. Only the generated phrases are cached.

**VISUAL:** Show the test output and the metrics endpoint.
**VO:**
> Fifty-one tests. One hundred percent amount accuracy on nine real-audio cases: Kannada, Hindi, English, and code-mixed.

---

### 2:50 — Why it matters

**VISUAL:** Back to the agreed screen. Cut to the repo and the live deck.
**ON-SCREEN:** Next: 1,000 real negotiations.
**VO:**
> This is a working prototype, not a company yet.
>
> The next step is a ninety-day pilot: one hundred riders, twenty drivers, one thousand real negotiations at actual auto stands.
>
> If it works there — with real accents, traffic, and haggling — the same playbook goes to Mumbai, Hyderabad and Pune.

---

### 3:15 — Close

**VISUAL:** Landing page. End card with the repo and deck URLs.
**ON-SCREEN:** github.com/LIKHITH453/kannad-gotilla · likhith453.github.io/kannad-gotilla
**VO:**
> The code, the tests and the pitch deck are open. Links below.
>
> If you're in Bengaluru — or building for Indian languages — try the demo and tell me what breaks.
>
> No Kannada? Still make the deal.

**ACTION:** Let the Kannada confirmation play under the end card. Fade.

---

## Shorts / Reel cut — 0:45

**0:00**
**VISUAL:** ₹250 card.
**VO:** “In Bengaluru, the auto fare is a conversation you can't have.”

**0:04**
**VISUAL:** Split bubbles.
**VO:** “You don't speak Kannada. The driver doesn't speak Hindi. So you overpay — or you walk.”

**0:08**
**VISUAL:** App landing.
**VO:** “So I built this.”

**0:12**
**VISUAL:** Demo start → ₹250.
**VO:** “It speaks Kannada to the driver. It flags two-fifty above my limit and offers one-forty.”

**0:18**
**VISUAL:** Counter 140 → driver 150 → accept sheet.
**VO:** “The driver says one-fifty. It still waits for my yes.”

**0:24**
**VISUAL:** Agreed ₹150; Kannada line.
**VO:** “I confirm. Deal. The driver hears it in Kannada.”

**0:29**
**VISUAL:** Real voice test: “four hundred.”
**VO:** “Now I speak as the driver: four hundred.”

**0:34**
**VISUAL:** Transcript, ₹400, Kannada readback.
**VO:** “It hears me, reads it back in Kannada, and doesn't accept anything.”

**0:39**
**VISUAL:** Limit chip / lock.
**VO:** “Your limit never reaches the driver. No audio is stored.”

**0:43**
**VISUAL:** Repo + deck.
**VO:** “Prototype. Pilot next. Code below. No Kannada? Still make the deal.”

---

## Shot list

| Time | Visual | Action | Audio |
|---|---|---|---|
| 0:00 | Landing, push-in | Hold | VO |
| 0:18 | Currency bubbles + street b-roll | Cut | VO + low bed |
| 0:50 | Two-channel diagram → ₹250 | Hover the lock | VO |
| 1:20 | Demo start | Click demo | VO + app audio |
| 1:35 | ₹250 → counter 140 | Click | VO |
| 1:50 | ₹150 → accept sheet | Click | VO |
| 1:58 | Agreed ₹150 | Confirm | Kannada line |
| 2:00 | Real voice: “four hundred” | Press mic, speak | App audio |
| 2:10 | Transcript + ₹400 + readback | Wait | App audio |
| 2:20 | Terminal, tests, metrics | Cut | VO |
| 2:50 | Agreed → repo/deck | Cut | VO |
| 3:15 | End card | Hold | Kannada line under |

---

## YouTube metadata

**Title options**
1. I built an app that negotiates your auto fare in Kannada
2. No Kannada? This app negotiates your Bengaluru auto fare
3. Voice AI for Bengaluru autos — Kannada to the driver, Hindi to you

**Description**
```
In Bengaluru, the auto fare is negotiated in Kannada. If you don't speak it, you overpay or walk.

Kannad Gotilla is a voice-first companion that speaks Kannada to the driver, keeps your side private, and never settles a fare without your explicit yes.

Chapters
0:00 The problem
0:18 The idea
0:50 The two-channel demo
1:20 The scripted negotiation
2:00 The real voice test
2:20 Under the hood
2:50 Pilot + close

Code: https://github.com/LIKHITH453/kannad-gotilla
Pitch deck: https://likhith453.github.io/kannad-gotilla/

Built with Sarvam Saaras v4 (STT) and Bulbul v4 Flash (streaming TTS), React and Node.
Prototype — pilot next.
```

**Tags:** Bengaluru auto, Kannada, Hindi, voice AI, Sarvam AI, speech to text, text to speech, Indian languages, build in public, indie hacker, language tech, auto rickshaw.

**Thumbnail:** The ₹250 card, big. Left: “No Kannada?” Right: “₹250 → ₹150”. Bottom strip: “it negotiates in Kannada”. Keep it readable at phone size; no small text.

**Pinned comment:**
> Try the demo: https://likhith453.github.io/kannad-gotilla/ — and tell me the one phrase your auto driver says that I should add.

---

## Production notes

- **Record the mobile UI** in Chrome responsive mode at 390×844, 2× scale. Hide bookmarks and extensions.
- **Capture system audio** for the Kannada voice. Use headphones for monitoring; play the app through speakers so the recording captures it. Record VO separately and sync.
- **Do the real-voice take twice:** once with “four hundred” in English, once with “chaar sau” in Hindi. Keep the better transcript.
- **Show the transcript line.** It is the proof that STT worked; don't cut it.
- **Caption every Kannada line** in English on screen. YouTube auto-captions will not do it.
- **Never show** `.env`, API keys, terminal history, notifications, or real personal data. Use `Office` as the destination.
- **B-roll:** film autos and streets yourself or use licensed stock. Do not film drivers or passengers without consent.
- **Music:** one low, warm bed; duck under the VO and under the Kannada audio. No drops or whooshes on every cut.
- **Pace:** let the ₹250 beat breathe. The silence after “you overpay — or you walk” is the hook.
- **If the mic fails on camera:** open “Type instead”, type `four hundred`, and keep rolling. The point is the pipeline, not a perfect take.
- **End card:** repo + deck + “No Kannada? Still make the deal.” Hold for 4 seconds.
