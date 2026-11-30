# Kannad Gotilla

[![CI](https://github.com/LIKHITH453/kannad-gotilla/actions/workflows/ci.yml/badge.svg)](https://github.com/LIKHITH453/kannad-gotilla/actions/workflows/ci.yml)

A voice-first companion for agreeing an auto fare in Bengaluru when the rider and driver do not share a language. Rohan speaks Hindi/Hinglish; the driver speaks Kannada. The app speaks Kannada out loud to the driver and keeps Rohan's side private, in Hindi, on the screen or in his earbuds.

The design rule is simple: **the app never accepts a fare without Rohan's explicit yes, and never reveals his limit.**

## What works

- One-tap ride start with destination, usual fare (₹120) and limit (₹160).
- Bilingual landing: **English by default**, one tap switches to हिंदी and the choice is remembered. The ride screen stays in Hindi for Rohan.
- Kannada phrases spoken to the driver from a fixed, auditable catalog, with a spoken **app disclosure** in the opening line.
- Native Kannada voice (`chetan_kn_conversation`) — amounts are spoken as Kannada words, because digits are misread (250 came back as 200).
- Hindi messages for Rohan, as large text and optional audio.
- Fare parsing for digits, English/Hindi/Kannada words, `dedh sau`, `nooraivattu`, `one-fifty`, `meter plus thirty`.
- Ambiguity handling: `50` vs `150` is questioned, never guessed.
- Explicit consent: accept requires a driver offer and Rohan's yes; walk-away is final.
- Two failed turns fall back to large Kannada text plus price buttons.
- Driver silence for 9 s surfaces a one-tap “ask the fare” prompt; “repeat” replays the Kannada line.
- Per-stage latency metrics at `GET /api/metrics`.
- Scripted demo mode with a traffic-noise toggle, no API keys required.
- No audio is stored. Only synthesised phrases are cached by text hash.

## Pitch deck

- **Live deck:** https://likhith453.github.io/kannad-gotilla/
- [PDF](pitch/Kannad-Gotilla-Deck.pdf)
- [Deck source with speaker notes](pitch/deck.md)
- [Self-contained HTML](pitch/index.html) — download and open locally for fullscreen presenting.
- [YouTube screenplay](pitch/youtube-script.md) — a 3:30 demo script + a 0:45 Shorts cut, shot list and metadata.

The deck is written for a competition / pre-seed audience (8–10 minutes): problem, solution, product, why now, market, business model, proof, GTM, competition, team, and a ₹15 lakh pilot ask. The live deck uses ←/→ to navigate, `N` for speaker notes, `F` for fullscreen. Regenerate after edits:

```bash
node pitch/build.mjs
chromium --headless --no-pdf-header-footer \
  --print-to-pdf=pitch/Kannad-Gotilla-Deck.pdf \
  "file://$(pwd)/pitch/index.html"
```

## Quick start

### One command (Docker)

```bash
docker compose up --build
# → http://localhost:3000
```

That is the whole setup — no `.env`, no keys, no config. The container builds the client, serves the app and the API from one process, and boots in **demo mode**: the landing screen, the scripted negotiation, every price button and the consent sheet all work. The landing shows a "Sarvam key not set — voice is off" notice so nothing looks broken.

To turn on real Kannada speech, pass a key:

```bash
SARVAM_API_KEY=sk_... docker compose up --build
# or put SARVAM_API_KEY=sk_... in .env next to docker-compose.yml
```

`docker-compose.yml` maps `3000:3000` and has a healthcheck on `/api/health`, so opening the port shows the app itself, not a default page.

### Local development

```bash
cp .env.example .env   # optional — only needed for live speech
npm install
npm run dev
```

Open http://localhost:5173. The API runs on http://localhost:4000.

For a single production server locally:

```bash
npm run build
npm start
# → http://localhost:4000
```

`npm run prod` does both.

### Demo mode (no keys)

Leave `SARVAM_API_KEY` empty. `GET /api/health` reports `mode: "demo"`. The full scripted negotiation still works with text and buttons; no generated voice, and no network calls are made. The client reads `.env` from the repo root even though `npm run dev` launches the server from the `server/` workspace.

### Live mode (Sarvam)

Set `SARVAM_API_KEY` in `.env`. The server then uses:

- `POST https://api.sarvam.ai/speech-to-text` with `saaras:v4` (`mode: translate` for the driver, `transcribe` for the rider).
- `POST https://api.sarvam.ai/text-to-speech` with `bulbul:v4-flash` (mp3, 22 kHz).
- `POST https://api.sarvam.ai/text-to-speech/stream` for cold phrases. The app proxies it at `/api/tts/:key.mp3`, forwards chunks to the browser as they arrive, and writes the finished file to the cache. A cold turn now responds in ~4 ms; audio starts ~0.4 s later.
- Per-language voices: `chetan_kn_conversation` (Kannada), `shubh_hi_customer` (Hindi), `shubh_en_ads` (English). Override with `SARVAM_TTS_SPEAKER_KN` / `_HI` / `_EN`.
- `POST https://api.sarvam.ai/translate` only as a fallback; the main loop avoids the English round-trip.

Kannada amounts are expanded to words before synthesis (`kannadaAmount` in `numbers.js`): `250` → “ಇನ್ನೂರು ಐವತ್ತು”. The screen still shows digits.

Phrase audio is cached in `server/.cache/audio/` and warmed on boot; the cache key includes model, speaker and sample rate, so a voice change can never replay old audio.

## How the negotiation works

`server/src/negotiation/reduce.js` is a pure reducer: `reduce(state, event) -> { state, say, options, ui }`. It has no I/O, no providers and no timers. `server/src/negotiation/service.js` renders the two channels:

- `driver`: Kannada text + audio, from `DRIVER_PHRASES`.
- `rider`: Hindi text + audio, from `RIDER_MESSAGES`.

The driver channel is a fixed catalog. It cannot contain the limit, a strategy note, or an invented excuse. That is enforced by an invariant on every transition.

### Consent invariants (tested)

1. `agreedFare` exists only in the `agreed` phase.
2. A driver-offer agreement requires `riderConfirmed`.
3. A rider-offer agreement requires `driverAccepted`.
4. `agreedFare <= maxFare`.
5. Terminal phases (`agreed`, `walked_away`, `no_deal`) never change.
6. Driver effects never carry `limit` or `maxFare`.
7. `50` vs `150` never reaches an offer without clarification.

## API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | mode, speech availability, session count |
| `GET` | `/api/metrics` | per-stage p50/p95, turn kinds, recent timings (no transcripts) |
| `POST` | `/api/session` | create session + send the opening Kannada line |
| `POST` | `/api/demo/start` | create a scripted demo session |
| `POST` | `/api/demo/next` | advance the scripted driver |
| `POST` | `/api/turn/text` | typed rider/driver utterance |
| `POST` | `/api/turn/audio` | multipart `audio`, `sessionId`, `speaker` |
| `POST` | `/api/action` | `accept`, `counter`, `reject`, `walk_away`, `repeat`, `prompt_fare` |
| `GET` | `/api/audio/:key.mp3` | cached phrase audio |
| `GET` | `/api/tts/:key.mp3` | stream + cache a registered phrase |

Every turn returns `{ session, turn }` where `turn` has `driver`, `rider`, `options` and `ui` (phase, price, fallback). Audio turns also include `latency` with STT/TTS breakdowns.

## Tests

```bash
cd server
npm test
```

51 tests: parser cases from the brief, consent scenarios, a 3000-run fuzz with invariants, HTTP API contracts (including `prompt_fare`, `/api/metrics` and the TTS route), and a declarative scenario harness in `server/test/harness.js`.

### Real-audio STT eval

```bash
cd server
npm run eval:stt
```

Synthesises nine Kannada/Hindi/English/code-mixed fare utterances with the production voice, runs them through the production Saaras settings, parses the amount, and scores it against the expected fare. Requires `SARVAM_API_KEY`; costs a few calls.

Current result: **100% amount accuracy (9/9), STT p50 ~256 ms**. This is what caught the digit bug (Kannada TTS read `250` as “200”); amounts are now spoken as words.

## Latency

Measured against the live Sarvam stack (2-second Kannada clip, warm cache):

```bash
cd server
BASE=http://localhost:4000 npm run bench
```

| Path | p50 | p95 |
|---|---|---|
| Turn response (cached phrase) | ~3 ms | ~4 ms |
| Turn response (cold phrase) | ~4 ms | — |
| First audio, cold phrase (stream TTFB) | ~0.4 s | — |
| Audio turn response (STT + stream URLs) | ~0.23 s | ~0.44 s |
| Cached phrase replay | ~3 ms | — |

The stream proxy means a cold turn no longer waits for synthesis: the JSON response is immediate and the browser starts playing as chunks arrive.

Live per-stage numbers (total/STT/TTS) are available at `GET /api/metrics`.

The old pipeline was 4.0–6.0 s per turn because it ran STT → translate → negotiate → translate → TTS serially, spoke a long internal instruction to the driver, and returned a 1.3 MB WAV. The new path uses one STT call (`mode: translate`), a fixed phrase catalog, parallel rider/driver TTS, and mp3 URLs instead of base64.

## Voice-agent review

Checked against the `build-voice-agents` checklist:

| Area | Status |
|---|---|
| Local loop (mic → VAD → STT → TTS → speaker) | Done |
| Streaming every stage | TTS done: HTTP stream + cache proxy, browser plays as chunks arrive. STT remains batch REST; client VAD. |
| Turn detection and interruption | Adaptive-noise VAD, 900 ms silence, 12 s cap; pressing the mic barges in and stops playback. |
| Tools validate and confirm | Pure reducer invariants; accept needs an explicit sheet; walk-away is final. |
| Filler / slow path | 9 s silence prompt; “network slow” message; text + price-button fallback. |
| Failure handling | 15 s STT timeout, JSON 422/502, retry, session never lost. |
| Disclosure | Opening line says “I am speaking through an app”; the setup screen says so too. |
| Readback | Amounts are read back; 50/150 is questioned; Kannada amounts are spoken as words. |
| Metrics | `GET /api/metrics` p50/p95 for total/STT/TTS; `[turn]` JSON log; no transcripts. |
| Real audio | `npm run eval:stt` — 9 cases, 100% amount accuracy. |

### Cost (Sarvam list prices, pay-as-you-go)

- STT ₹0.49/min; Bulbul v4 Flash TTS ₹2.00 per 1,000 characters; Mayura translation ₹2.00 per 1,000 characters (not used in the main loop).
- A 3-minute ride with ~900 TTS characters ≈ **₹1.47 STT + ₹1.80 TTS ≈ ₹3.3**. Once the phrase cache is warm, repeated phrases cost nothing to synthesise, so later rides are ~₹1.5.
- Pay-as-you-go limits are 60 STT req/min and 60 TTS req/min. Boot warming uses ~20 TTS requests; keep a demo to one server instance per key.

### Recommended next steps (not implemented)

1. Move to realtime STT (`Saaras v4` WebSocket) for partial transcripts and server-side VAD.
2. Use the TTS WebSocket only if you start sending LLM tokens as they are generated; the HTTP stream already covers fixed phrases.
3. Tune the 900 ms silence threshold on real street recordings and add per-driver noise calibration.
4. Add auth, HTTPS, a privacy/consent notice and a retention policy before field testing.
5. If this becomes a phone call instead of a shared phone, use LiveKit or Pipecat for transport.

## Earbuds and two audio outputs

Browsers cannot reliably route two simultaneous outputs to speaker and earbuds. The client tries `HTMLMediaElement.setSinkId()` when the browser supports it and an output device is selected. Otherwise:

- driver audio plays on the phone speaker;
- Rohan's message is shown as large Hindi text, with vibration on supported devices.

This is the honest fallback, and it is the default on iOS Safari.

## Production

`npm run build && npm start` serves the built client and the API from one Express process on `PORT` (default 4000). Hashed assets are cached immutably, `index.html` is `no-store`, and non-API routes fall back to the SPA; unknown `/api/*` paths still return JSON 404s.

### Configuration

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `4000` locally, `3000` in the image | HTTP port |
| `SARVAM_API_KEY` | empty | Enables live speech; empty runs demo mode |
| `SARVAM_TTS_SPEAKER_KN` | `chetan_kn_conversation` | Kannada voice |
| `SARVAM_TTS_SPEAKER_HI` | `shubh_hi_customer` | Hindi voice |
| `CLIENT_ORIGIN` | empty | Set only if the client is served from another origin; same-origin needs no CORS |
| `TRUST_PROXY` | off | Set `1` behind a reverse proxy so rate limits see the real IP |
| `TURN_LOG` | on | `0` disables the per-turn timing log |
| `NODE_ENV` | — | Set `production` in deployment |

Video, camera and geolocation are denied in `Permissions-Policy`; only the microphone is allowed on the same origin.

### Docker

```bash
docker compose up --build          # demo mode, no key
docker compose down                # stop

# plain docker, if you prefer
docker build -t kannad-gotilla .
docker run --rm -p 3000:3000 kannad-gotilla
docker run --rm -p 3000:3000 -e SARVAM_API_KEY=... kannad-gotilla
```

The image builds the client, installs production dependencies only, runs as the `node` user on `PORT` (default **3000**), and has an HTTP healthcheck on `/api/health`. `.env` is excluded from the build context, so the image carries no keys. The TTS cache lives in `server/.cache/audio`; mount a volume if you want it to survive redeploys.

### Security and privacy

- API keys stay server-side; `.env` is gitignored and excluded from the image. The client bundle contains no key.
- CSP (`script-src 'self'`), `nosniff`, frame deny, no-referrer, COOP, permissions policy, and HSTS when TLS terminates at the app.
- **No microphone audio is stored.** Only synthesised phrase mp3s are cached, keyed by text hash. Turn logs contain timings only, never transcripts.
- Sessions are in memory with a 15-minute TTL; metrics are in memory. Run one instance, or add a shared store before scaling.
- Limits: 180 requests/min per IP, 12 MB audio, 1 MB JSON; the TTS proxy only synthesises phrases the server registered for a real turn.
- `getUserMedia` requires HTTPS or `localhost`. **Terminate TLS in front of the app** in production.
- There are no user accounts. A demo can be public; for private use, put the app behind an auth proxy (Cloudflare Access, an ALB with Cognito, etc.).

### Submission checklist

- [ ] `npm test` — 51 passing
- [ ] `npm run eval:stt` — amount accuracy 100% with a live key
- [ ] `docker compose up --build` with no `.env` — app loads on :3000 in demo mode
- [ ] `npm run build && npm start` — app loads on :4000
- [ ] `GET /api/health` reports `mode: "live"` with the key set
- [ ] Demo ride reaches ₹250, counter ₹140, accept ₹150
- [ ] Real voice test with a Kannada speaker; check the readback
- [ ] Landing toggles English ⇄ हिंदी and remembers the choice
- [ ] Privacy line and app disclosure reviewed
- [ ] live key: cold turn, Kannada stream, `/api/metrics`
- [ ] **Do not ship `.env` or `server/.cache`** — use `.env.example` and let the cache rebuild
- [ ] HTTPS and an auth proxy for any non-demo deployment

### Intentionally left out

- **Realtime STT WebSocket.** Batch Saaras v4 is ~230 ms per turn and simpler; no partial transcripts.
- **Persistence and horizontal scaling.** Sessions, metrics and the phrase registry are in memory.
- **Accounts and billing.** Use an auth proxy; the app has no login.
- **Telephony.** This is a shared-phone web prototype, not a call-centre agent.

## Known limitations

- The fare parser is deterministic and covers the brief's phrases, not every dialect. The readback (“₹150, right?”) is the safety net.
- TTS is streamed; STT is still batch REST. Realtime `Saaras v4` WebSocket partials are not used.
- The driver's Kannada is a fixed catalog, not free generation. That is deliberate: it prevents invented excuses and limit leaks.
- `meter plus thirty` is represented, but a meter-only agreement has no final price until the meter runs.
- Sessions are in memory with a 15-minute TTL. Restarting the server drops them.
- This is a prototype, not a fare oracle. It cannot make a driver lower a fare.
- Before field testing: add authentication, HTTPS, persistent session storage, a privacy notice and consent capture.

## Project structure

```text
kannad-gotilla/
  Dockerfile                  production image (build + runtime)
  client/                     React mobile UI (voice-first)
    src/App.jsx               setup + ride screens, audio routing, demo
    src/i18n.js               English / Hindi landing copy
    src/useVadRecorder.js     push-to-talk + adaptive-silence VAD
  server/
    src/negotiation/          numbers.js, phrases.js, reduce.js, service.js, store.js
    src/providers/sarvam.js   STT, TTS, translation
    src/audio.js              phrase cache + two-channel audio
    src/env.js                loads the repo-root .env
    src/metrics.js            per-stage p50/p95, no transcripts
    src/demo.js               scripted driver
    src/app.js                Express routes
    src/index.js              boot + cache warm
    test/                     parser, reducer, fuzz, scenarios, API, harness
    bench.js                  latency measurement
    eval-stt.js               real-audio amount accuracy
```
