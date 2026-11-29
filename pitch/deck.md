# Pitch Deck: Kannad Gotilla

**Purpose:** competition / pre-seed investor pitch
**Audience:** mobility investors, hackathon judges, incubator selection panels
**Duration:** 8–10 minutes (12 core slides + appendix)
**Ask:** a 90-day Bengaluru pilot with a fleet or auto-union partner, plus ₹15 lakh

> Assumptions: this is a prototype with no revenue yet. Market numbers are estimates for sizing and are labelled as such; the pilot is the evidence plan. Adjust the ask for your context.

---

## Slide 1: Title

**Headline:** Kannad Gotilla — No Kannada? Still make the deal.

**Body:**
- A voice-first companion for agreeing an auto fare in Bengaluru.
- Kannada to the driver. Private Hindi to the rider.
- Your limit stays hidden; only your yes settles the fare.

**Visual:** the English landing screen on a phone, warm green and cream.

**Speaker notes:** Hi, I'm Likhith. In Bengaluru, millions of us step into an auto and the fare is negotiated in a language we don't speak. This is a working prototype that fixes that — without handing the negotiation to an app that can overpay or leak your limit.

---

## Slide 2: Problem

**Headline:** In Bengaluru, the fare is argued in a language the rider doesn't speak.

**Body:**
- Bengaluru’s workforce is largely from outside Karnataka; many don't speak Kannada. *(est.)*
- Street-hail autos still negotiate verbally, in Kannada, at the kerb.
- The workaround is typing numbers, calling a friend, or quietly overpaying.

**Visual:** two speech bubbles — “₹250?” and “ಎಷ್ಟು?” — with a broken line between them.

**Speaker notes:** Ride-hailing apps set the fare; street-hail autos still negotiate. If you don't share a language, you either overpay, walk away, or hand your phone to a stranger. Drivers lose time repeating themselves. The pain is small per ride and enormous in aggregate.

---

## Slide 3: Solution

**Headline:** A two-channel voice agent that negotiates in Kannada and keeps your limit private.

**Body:**
- The rider speaks Hindi or Hinglish; the driver hears native Kannada.
- Every amount is read back; “50 or 150?” is questioned, never guessed.
- The app never accepts without an explicit yes, and never reveals the limit.

**Visual:** a three-panel diagram — Rider → consent state machine → Driver — with a lock on the rider channel.

**Speaker notes:** This is not a translator. It is a consent-safe negotiation. The Kannada is a fixed, auditable catalog, so the app cannot invent an excuse or leak the limit. The state machine is the safety property; the voice is the interface.

---

## Slide 4: Product

**Headline:** From ₹250 to ₹150 in three taps — with a voice the driver understands.

**Body:**
- Driver asks ₹250; the app flags it above the limit and offers a ₹140 counter.
- Driver settles at ₹150; the rider confirms on a separate sheet.
- The driver hears “ಸರಿ ಅಣ್ಣ, 150 ರೂಪಾಯಿ ಫಿಕ್ಸ್” while the rider sees a private Hindi confirmation.

**Visual:** three phone screenshots — landing, ₹250 decision, agreed ₹150.

**Speaker notes:** Walk the demo. The rider never sees the driver's language, and the driver never sees the rider's limit. Turn response is 3.8 ms on a cached phrase; first audio is about 0.4 s; speech-to-text p50 is 230 ms.

---

## Slide 5: Why now

**Headline:** Indic voice just became fast, native, and cheap enough for a ₹5 transaction.

**Body:**
- Saaras v4 understands code-mixed Kannada, Hindi and English at ~230 ms.
- Bulbul v4 Flash speaks native Kannada and streams audio from ~0.4 s.
- Unit cost: ~₹3.3 for a cold ride, ~₹1.5 once the voice cache is warm.

**Visual:** three metric cards — 230 ms STT, 0.4 s first audio, ₹2 per 1,000 TTS characters.

**Speaker notes:** Three years ago this needed a call centre. Today it is two API calls and a browser. The cost curve is what makes a ₹5 convenience fee viable; the cache is what makes the margin.

---

## Slide 6: Market

**Headline:** A ₹9,000 crore convenience-fee market hides inside India's auto trips.

**Body:**
- TAM: ~5 crore auto trips a day in India × ₹5 ≈ ₹9,000 crore a year. *(est.)*
- SAM: ~1 crore trips a day in language-diverse metros ≈ ₹1,800 crore a year. *(est.)*
- SOM: 1.5 lakh trips a day by year three ≈ ₹27 crore a year. *(est.)*

**Visual:** three horizontal bars labelled TAM / SAM / SOM, with the ride counts and rupee values.

**Speaker notes:** These are sizing estimates, not measured revenue. India has roughly 8.5 million autos doing several trips a day; the language-diverse metros are where the problem is sharpest. We only need a fraction of a percent of trips to build a real business.

---

## Slide 7: Business model

**Headline:** ₹5 per settled ride, with ~67% margin once the voice cache is warm.

**Body:**
- Rider: free to try; ₹5 per settled ride. No subscription until voice costs fall.
- B2B: ₹99 per employee per month for relocation, campuses and hotels.
- Cost: ₹1.7–3.5 per ride (STT + cached TTS) plus under ₹0.2 of infrastructure.

**Visual:** a unit-economics waterfall — cold cost ₹3.5 → warm cost ₹1.7 → price ₹5 → margin.

**Speaker notes:** The first ride for a new phrase is the expensive one. After that the phrase is cached, so the margin flips from roughly a third to roughly two thirds. We charge only when a fare is settled, which aligns us with the rider.

---

## Slide 8: Proof

**Headline:** The hard part already works — and it is open source.

**Body:**
- 51 tests, including a 3,000-run fuzz of the consent invariants.
- 100% amount accuracy on nine real-audio cases: Kannada, Hindi, English, code-mixed.
- STT p50 230 ms; first audio 0.4 s; a cold turn responds in 3.8 ms.

**Visual:** four metric cards over a terminal-style test summary.

**Speaker notes:** There is no revenue yet. This is evidence that the risky part is solved: understand the fare, never guess an ambiguous amount, never leak the limit, and speak Kannada the driver understands. The repo is public and the eval is reproducible.

---

## Slide 9: Go-to-market

**Headline:** Start where the language gap is loudest: newcomers, campuses, and PGs.

**Body:**
- Phase 1: 100 riders through campus, WhatsApp and PG communities.
- Phase 2: 20 drivers at two auto stands, with a weekly feedback loop.
- Phase 3: two B2B relocation or campus partners; then a second metro.

**Visual:** a three-step funnel with rider and driver counts.

**Speaker notes:** Drivers are the supply side, but they do not need an app — they just hear Kannada. We start where newcomers cluster and where a stand has a predictable set of drivers. The pilot measures both sides: does the driver accept the app, and does the rider trust it?

---

## Slide 10: Competition and moat

**Headline:** Translation apps translate. Ride-hailing apps set the fare. We negotiate — safely.

**Body:**
- Google Translate and phrasebooks: no turn-taking, no readback, no privacy.
- Ola, Uber and Namma Yatri: fixed or app-set fares; street-hail negotiation is untouched.
- Moat: a consent state machine, a fixed Kannada catalog, a private limit, cached native voice, and negotiation-outcome data.

**Visual:** a 2×2 — “negotiates vs translates” on one axis, “protects the rider's limit vs does not” on the other.

**Speaker notes:** A generic LLM could hallucinate a fare or leak the limit. Our safety does not depend on the model behaving; it depends on a reducer with invariants. That is hard to copy casually and easy to audit.

---

## Slide 11: Team and roadmap

**Headline:** One builder shipped the whole stack; the next 90 days are a field pilot.

**Body:**
- Likhith — product, full-stack and voice; shipped React, Node, Sarvam, Docker and CI solo.
- Seeking a growth/ops cofounder and advisors in urban mobility.
- 90 days: 100 riders, 20 drivers, 1,000 negotiations in Bengaluru.

**Visual:** a portrait/initial card next to a three-phase 90-day timeline.

**Speaker notes:** I am a solo builder, and I want to be honest about that. The prototype is real: the app, the voice pipeline, the tests and the deployment all work. The next milestone is not more code; it is field evidence.

---

## Slide 12: The ask

**Headline:** ₹15 lakh and a fleet partner to run 1,000 real negotiations.

**Body:**
- ₹6L field operations, ₹3L design and security, ₹1L API, ₹5L contingency.
- Pilot KPIs: 70% settled, under 5% overpay, 4.5/5 rider trust, 20 drivers retained.
- Demo and code: github.com/LIKHITH453/kannad-gotilla

**Visual:** a large ask box with the allocation bars and the repo URL.

**Speaker notes:** The pilot answers one question: does this work at a real auto stand, with real accents and real traffic? If the answer is yes, the same playbook goes to Mumbai, Hyderabad and Pune. Thank you.

---

## Appendix: Risks we are testing

| Risk | Mitigation |
|---|---|
| Kannada accents and street noise | Amount readback, 50/150 clarification, two-strike price buttons, real-audio eval |
| Driver willingness | Free for drivers, 20-driver pilot, stand-level incentives |
| Privacy and safety | No audio stored, limit hidden, app disclosure, HTTPS, no outbound calls |
| API cost | Phrase cache, boot warming, streaming TTS, ₹5 settled-ride pricing |
| Regulatory | Web prototype, no recording, no telephony; consent notice before field use |
