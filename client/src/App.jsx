import React, { useEffect, useRef, useState } from 'react';
import useVadRecorder from './useVadRecorder.js';
import { LANDING, loadLang, saveLang } from './i18n.js';

/* ------------------------------------------------------------------ */
/* API helpers                                                         */
/* ------------------------------------------------------------------ */

const API = '/api';

async function apiFetch(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API}${path}`, options);
  } catch (cause) {
    const error = new Error('network');
    error.code = 'network';
    error.cause = cause;
    throw error;
  }

  let data = null;
  try { data = await response.json(); } catch { data = null; }

  if (!response.ok) {
    const error = new Error(data?.message || data?.error || `HTTP ${response.status}`);
    error.status = response.status;
    error.code = data?.error || (response.status === 429 ? 'rate_limited' : 'request_failed');
    error.data = data;
    throw error;
  }
  return data;
}

function postJson(path, body) {
  return apiFetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function errorInfo(error) {
  if (error?.code === 'no_speech' || error?.status === 422) {
    return {
      kind: 'no_speech',
      hi: 'आवाज़ साफ़ नहीं आई। फिर से बोलिए या नीचे टाइप कीजिए।',
      en: 'No speech detected. Try again or type instead.',
    };
  }
  if (error?.code === 'stt_failed' || error?.status === 502) {
    return {
      kind: 'stt_failed',
      hi: 'आवाज़ समझ नहीं आई। फिर से बोलिए या नीचे टाइप कीजिए।',
      en: 'Could not hear that clearly. Try again or type instead.',
    };
  }
  if (error?.status === 404) {
    return {
      kind: 'session',
      hi: 'यह सत्र खत्म हो गया। नई राइड शुरू कीजिए।',
      en: 'This session expired. Start a new ride.',
    };
  }
  if (error?.status === 429) {
    return {
      kind: 'busy',
      hi: 'बहुत जल्दी कोशिश हुई। एक पल रुककर फिर कोशिश करें।',
      en: 'Too many attempts. Wait a moment.',
    };
  }
  return {
    kind: 'network',
    hi: 'नेटवर्क धीमा है। फिर कोशिश करें।',
    en: 'Network is slow. Try again.',
  };
}

/* ------------------------------------------------------------------ */
/* Formatting + privacy helpers                                        */
/* ------------------------------------------------------------------ */

function maskLimit(text, maxFare, revealed) {
  if (!text || revealed || !maxFare) return text;
  const amount = String(maxFare).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return String(text)
    .replace(new RegExp(`(लिमिट|सीमा|limit)\\s*₹?\\s*${amount}`, 'gi'), '$1 ₹•••')
    .replace(new RegExp(`₹\\s*${amount}\\s*(से\\s*ऊपर|से\\s*नीचे|तक)`, 'gi'), '₹••• $1');
}

function formatElapsed(ms) {
  const seconds = Math.min(12, Math.max(0, Math.ceil(ms / 1000)));
  return `0:${String(seconds).padStart(2, '0')}`;
}

function statusFor({ recording, starting, speaking, phase, micDenied }) {
  if (starting) {
    return { key: 'starting', hi: 'माइक खुल रहा है', en: 'Opening microphone', tone: 'neutral' };
  }
  if (recording) {
    return { key: 'listening', hi: 'सुन रहे हैं', en: 'Listening', tone: 'good' };
  }
  if (speaking === 'driver') {
    return { key: 'speaking', hi: 'कन्नड़ में बोल रहे हैं', en: 'Speaking to the driver', tone: 'warm' };
  }
  if (speaking === 'rider') {
    return { key: 'speaking', hi: 'आपका निजी ऑडियो', en: 'Private audio in earbuds', tone: 'warm' };
  }
  if (micDenied) {
    return { key: 'mic-off', hi: 'माइक बंद', en: 'Mic unavailable — type instead', tone: 'bad' };
  }
  if (phase === 'agreed') {
    return { key: 'agreed', hi: 'सौदा तय', en: 'Agreed', tone: 'good' };
  }
  if (phase === 'walked_away') {
    return { key: 'walked', hi: 'राइड छोड़ दी', en: 'Walked away', tone: 'bad' };
  }
  if (phase === 'rider_decision') {
    return { key: 'your-turn', hi: 'आपकी बारी', en: 'Your turn — decide', tone: 'ink' };
  }
  if (phase === 'rider_turn' || phase === 'clarify' || phase === 'fallback') {
    return { key: 'your-turn', hi: 'आपकी बारी', en: 'Your turn', tone: 'ink' };
  }
  if (phase === 'driver_turn') {
    return { key: 'listening', hi: 'ड्राइवर सुन रहे हैं', en: 'Listening for the driver', tone: 'good' };
  }
  return { key: 'idle', hi: 'तैयार', en: 'Ready', tone: 'neutral' };
}

/* ------------------------------------------------------------------ */
/* Icons                                                               */
/* ------------------------------------------------------------------ */

const ICON_PATHS = {
  mic: <><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z" /><path d="M5 11a7 7 0 0 0 14 0" /><path d="M12 18v3" /></>,
  speaker: <><path d="M11 5 6 9H3v6h3l5 4V5Z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M18.5 5.5a9 9 0 0 1 0 13" /></>,
  play: <path d="m8 5 11 7-11 7V5Z" />,
  pause: <><path d="M9 5v14" /><path d="M15 5v14" /></>,
  repeat: <><path d="M17 2l4 4-4 4" /><path d="M3 11V9a4 4 0 0 1 4-4h14" /><path d="M7 22l-4-4 4-4" /><path d="M21 13v2a4 4 0 0 1-4 4H3" /></>,
  stop: <rect x="6" y="6" width="12" height="12" rx="2" />,
  walk: <><path d="M13 5a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" /><path d="m10 22 2-6-2-3 2-5 3 4 3 1" /><path d="m8 13 2-3" /></>,
  keyboard: <><rect x="2" y="6" width="20" height="12" rx="3" /><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" /></>,
  lock: <><rect x="4" y="10" width="16" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
  check: <path d="m5 12 5 5L20 7" />,
  arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
  headphones: <><path d="M4 14v-2a8 8 0 0 1 16 0v2" /><rect x="3" y="14" width="4" height="7" rx="2" /><rect x="17" y="14" width="4" height="7" rx="2" /></>,
  wave: <path d="M3 12h2l2-6 3 12 3-9 2 5h6" />,
  alert: <><path d="M12 9v4" /><path d="M12 17h.01" /><path d="M10.3 3.9 2.4 17a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /></>,
  close: <><path d="m6 6 12 12" /><path d="M18 6 6 18" /></>,
  route: <><path d="M6 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" /><path d="M18 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" /><path d="M9 16h4a4 4 0 0 0 4-4v-1" /></>,
  spark: <><path d="M12 3v4" /><path d="M12 17v4" /><path d="M3 12h4" /><path d="M17 12h4" /><path d="m5.6 5.6 2.8 2.8" /><path d="m15.6 15.6 2.8 2.8" /><path d="m18.4 5.6-2.8 2.8" /><path d="m8.4 15.6-2.8 2.8" /></>,
};

function Icon({ name, size = 20, className = '' }) {
  return (
    <svg
      className={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICON_PATHS[name] || null}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Small shared pieces                                                 */
/* ------------------------------------------------------------------ */

function ModeChip({ health, labels = LANDING.hi.mode }) {
  if (health.state === 'checking') {
    return <span className="mode-chip checking"><span className="dot" /> {labels.checking}</span>;
  }
  if (health.state === 'offline') {
    return <span className="mode-chip offline"><span className="dot" /> {labels.offline}</span>;
  }
  if (health.mode === 'live') {
    return <span className="mode-chip live"><span className="dot" /> {labels.live}</span>;
  }
  return <span className="mode-chip demo"><span className="dot" /> {labels.demo}</span>;
}

function MicPill({ recording, starting, micDenied }) {
  const tone = micDenied ? 'bad' : recording ? 'rec' : 'ok';
  const label = micDenied
    ? 'माइक बंद'
    : starting
      ? 'माइक खुल रहा है'
      : recording
        ? 'माइक सुन रहा है'
        : 'माइक चालू';
  return (
    <span className={`mic-pill ${tone}`}>
      <span className="dot" />
      <Icon name="mic" size={13} />
      {label}
    </span>
  );
}

function SetupScreen({
  health,
  form,
  setForm,
  setupError,
  busy,
  onStart,
  onDemo,
  t,
  onToggleLang,
}) {
  const update = (key) => (event) => setForm((old) => ({ ...old, [key]: event.target.value }));

  return (
    <div className="setup-screen">
      <header className="setup-top">
        <div className="brandmark">ಕ</div>
        <div className="brand-block">
          <div className="brand">Kannad Gotilla</div>
          <div className="tagline">{t.tagline}</div>
        </div>
        <div className="setup-tools">
          <button type="button" className="lang-switch" onClick={onToggleLang} aria-label="Change language">
            {t.switchTo}
          </button>
          <ModeChip health={health} labels={t.mode} />
        </div>
      </header>

      {health.state === 'ok' && !health.speech && (
        <div className="setup-nokey" role="status">
          <Icon name="alert" size={15} />
          <span>{t.noKey}</span>
        </div>
      )}

      <section className="setup-hero">
        <p className="eyebrow">{t.eyebrow}</p>
        <h1>{t.hero1}<br /><em>{t.hero2}</em></h1>
        <p>{t.intro}</p>
        <div className="trust-row">
          <span className="trust-chip"><Icon name="lock" size={13} /> {t.trustLimit}</span>
          <span className="trust-chip"><Icon name="speaker" size={13} /> {t.trustVoice}</span>
          <span className="trust-chip"><Icon name="check" size={13} /> {t.trustYes}</span>
          <span className="trust-chip"><Icon name="alert" size={13} /> {t.trustApp}</span>
        </div>
      </section>

      <form className="setup-card" onSubmit={onStart}>
        <div className="field">
          <label htmlFor="destination">{t.destination}</label>
          <div className="input-wrap">
            <Icon name="route" size={18} className="input-icon" />
            <input
              id="destination"
              value={form.destination}
              onChange={update('destination')}
              placeholder={t.destinationPlaceholder}
              autoComplete="off"
            />
          </div>
        </div>

        <div className="fare-grid">
          <div className="field">
            <label htmlFor="usualFare">{t.usualFare}</label>
            <div className="input-wrap money">
              <span className="rupee">₹</span>
              <input
                id="usualFare"
                type="number"
                inputMode="numeric"
                min="10"
                step="10"
                value={form.usualFare}
                onChange={update('usualFare')}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="maxFare">{t.limit}</label>
            <div className="input-wrap money">
              <span className="rupee">₹</span>
              <input
                id="maxFare"
                type="number"
                inputMode="numeric"
                min="10"
                step="10"
                value={form.maxFare}
                onChange={update('maxFare')}
              />
            </div>
          </div>
        </div>

        <p className="field-note">
          <Icon name="lock" size={12} />
          {t.fieldNote}
        </p>

        {setupError && (
          <div className="setup-error" role="alert">
            <Icon name="alert" size={17} />
            <span>{setupError}</span>
          </div>
        )}

        <div className="setup-actions">
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? <span className="spinner" /> : <Icon name="arrow" size={18} />}
            {t.start}
          </button>
          <button type="button" className="btn secondary" onClick={onDemo} disabled={busy}>
            <Icon name="play" size={16} />
            {t.demo}
          </button>
        </div>
      </form>

      <p className="setup-foot">{t.footer}</p>
      <p className="setup-privacy"><Icon name="lock" size={11} /> {t.privacy}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Ride pieces                                                         */
/* ------------------------------------------------------------------ */

function DemoControls({ session, busy, onNext }) {
  if (!session?.demo || session.phase !== 'driver_turn' || session.demoStep >= 2) return null;
  const nextStep = Math.min(session.demoStep + 1, 2);
  const progress = (session.demoStep / 2) * 100;

  return (
    <div className="demo-controls">
      <div className="demo-progress">
        <div className="demo-bar"><span style={{ width: `${progress}%` }} /></div>
        <div className="demo-step">डेमो स्टेप {session.demoStep}/2 · अगला {nextStep}/2</div>
      </div>
      <button type="button" className="demo-next" onClick={onNext} disabled={busy}>
        <Icon name="play" size={15} />
        ड्राइवर का जवाब
      </button>
    </div>
  );
}

function StatusBlock({ session, vad, speaking, micDenied, busy, onDemoNext }) {
  const status = statusFor({
    recording: vad.recording,
    starting: vad.starting,
    speaking,
    phase: session?.phase,
    micDenied,
  });

  return (
    <section className="status-block" aria-live="polite">
      <div>
        <p className="eyebrow">अभी</p>
        <h1 className={`status-title ${status.tone}`}>{status.hi}</h1>
        <p className="status-en">{status.en}</p>
      </div>
      <div className="status-side">
        <MicPill recording={vad.recording} starting={vad.starting} micDenied={micDenied} />
      </div>
      <DemoControls session={session} busy={busy} onNext={onDemoNext} />
    </section>
  );
}

function PriceCard({ turn, session, revealed, onReveal }) {
  const ui = turn?.ui || {};
  const phase = session?.phase || ui.phase;
  const price = ui.price;
  const agreedFare = ui.agreedFare ?? session?.agreedFare;
  const agreedKind = ui.agreedKind ?? session?.agreedKind;
  const riderId = turn?.rider?.id;

  let amount = '—';
  let title = 'अभी कोई दाम नहीं';
  let sub = 'ड्राइवर का जवाब सुनिए — फिर आप तय करेंगे।';
  let tone = 'neutral';
  let small = false;
  let chip = null;

  if (phase === 'walked_away') {
    amount = '—';
    title = 'राइड छोड़ दी';
    sub = 'कोई सौदा नहीं। जब चाहें नई राइड शुरू करें।';
    tone = 'bad';
  } else if (phase === 'agreed') {
    if (agreedKind === 'meter') {
      amount = 'मीटर';
      small = true;
      title = 'मीटर से तय';
      sub = 'मीटर जो दिखाए, वही दें।';
    } else {
      amount = `₹${agreedFare}`;
      title = 'सौदा तय';
      sub = 'यह रकम आपने खुद हाँ कहकर तय की है।';
    }
    tone = 'good';
  } else if (riderId === 'counter_sent' && session?.riderOffer != null) {
    amount = `₹${session.riderOffer}`;
    title = 'आपका ऑफर';
    sub = 'ड्राइवर का जवाब आ रहा है।';
    tone = 'neutral';
    chip = { label: 'आपने भेजा', tone: 'neutral' };
  } else if (riderId === 'meter_requested') {
    amount = 'मीटर';
    small = true;
    title = 'मीटर कहा';
    sub = 'ड्राइवर का जवाब आ रहा है।';
    tone = 'neutral';
  } else if (riderId === 'driver_refused' && price?.kind === 'total') {
    amount = `₹${price.amount}`;
    title = 'पिछला दाम';
    sub = 'ड्राइवर ने मना किया। नया ऑफर दें या चलें जाएँ।';
    tone = 'bad';
  } else if (price?.kind === 'total') {
    amount = `₹${price.amount}`;
    title = 'ड्राइवर का दाम';
    sub = price.withinLimit
      ? 'यह रकम आपकी लिमिट के अंदर है।'
      : 'यह रकम आपकी लिमिट से ऊपर है।';
    tone = price.withinLimit ? 'good' : 'bad';
    chip = {
      label: price.withinLimit ? 'लिमिट में' : 'लिमिट से ऊपर',
      tone: price.withinLimit ? 'good' : 'bad',
    };
  } else if (price?.kind === 'meter_plus') {
    amount = `मीटर + ₹${price.extra}`;
    small = true;
    title = 'मीटर के ऊपर';
    sub = 'कुल कितना? ऐप पूछ रहा है।';
    tone = 'neutral';
  } else if (price?.kind === 'meter') {
    amount = 'मीटर';
    small = true;
    title = 'मीटर से चलें';
    sub = 'मीटर जो दिखाए, वही दें।';
    tone = 'good';
  } else if (ui.fallback) {
    amount = '?';
    title = 'साफ़ सुनाई नहीं दिया';
    sub = 'नीचे बड़े प्राइस बटन से अपना दाम चुनें।';
    tone = 'neutral';
  } else if (riderId === 'ask_repeat' || riderId === 'ambiguous') {
    amount = 'दोबारा';
    small = true;
    title = 'साफ़ नहीं आया';
    sub = 'ऐप ड्राइवर से दोबारा पूछ रहा है।';
    tone = 'neutral';
  }

  const showLimit = phase !== 'agreed' && phase !== 'walked_away';

  return (
    <section className={`price-card ${tone}`} aria-live="polite">
      <div className="price-top">
        <span className="price-kicker">{title}</span>
        {chip && <span className={`price-status ${chip.tone}`}>{chip.label}</span>}
      </div>
      <div key={`${amount}-${phase}`} className={`price-amount ${small ? 'small' : ''}`}>
        {amount}
      </div>
      <p className="price-sub">{sub}</p>

      {showLimit && (
        <div className="limit-row">
          <span className="limit-note">
            <Icon name="lock" size={12} /> लिमिट नंबर छिपा है
          </span>
          <button
            type="button"
            className={`limit-chip ${revealed ? 'revealed' : ''}`}
            onPointerDown={(event) => {
              event.preventDefault();
              event.currentTarget.setPointerCapture?.(event.pointerId);
              onReveal(true);
            }}
            onPointerUp={() => onReveal(false)}
            onPointerCancel={() => onReveal(false)}
            onPointerLeave={() => onReveal(false)}
            onKeyDown={(event) => {
              if (event.key === ' ' || event.key === 'Enter') {
                event.preventDefault();
                onReveal(true);
              }
            }}
            onKeyUp={(event) => {
              if (event.key === ' ' || event.key === 'Enter') onReveal(false);
            }}
            onBlur={() => onReveal(false)}
            onContextMenu={(event) => event.preventDefault()}
            aria-label="दबाकर अपनी लिमिट देखें"
          >
            {revealed
              ? <>लिमिट ₹{session?.maxFare}</>
              : <><Icon name="lock" size={14} /> लिमिट देखें</>}
          </button>
        </div>
      )}
    </section>
  );
}

function DriverPanel({ turn, speaking, recording, busy, audioBlocked, onPlay, onRepeat }) {
  const driver = turn?.driver;
  const playing = speaking === 'driver';
  const canPlay = Boolean(driver?.audioUrl) && !recording && !busy;

  return (
    <section className="panel driver-panel">
      <div className="panel-head">
        <div>
          <p className="panel-kicker" lang="kn">ಡ್ರೈವರ್‌ಗೆ</p>
          <p className="panel-title">ड्राइवर के लिए · कन्नड़</p>
        </div>
        <button
          type="button"
          className={`audio-btn ${playing ? 'playing' : ''}`}
          onClick={onPlay}
          disabled={!canPlay}
          aria-label={playing ? 'ड्राइवर की आवाज़ रोकें' : 'ड्राइवर को कन्नड़ में सुनाएँ'}
        >
          {playing ? <Icon name="pause" size={22} /> : <Icon name="play" size={22} />}
        </button>
      </div>

      {driver ? (
        <>
          <p className="driver-text" lang="kn">{driver.textKn}</p>
          <p className="driver-en" lang="en">{driver.textEn}</p>
          {!driver.audioUrl && (
            <p className="panel-note">आवाज़ उपलब्ध नहीं — ड्राइवर को बड़ा कन्नड़ टेक्स्ट दिखाएँ।</p>
          )}
          {audioBlocked === 'driver' && (
            <p className="panel-note warn">आवाज़ शुरू नहीं हुई। सुनाएँ बटन दबाएँ।</p>
          )}
          <div className="panel-actions">
            <button type="button" className="text-btn" onClick={onRepeat} disabled={busy}>
              <Icon name="repeat" size={15} /> दोबारा कहें
            </button>
          </div>
        </>
      ) : (
        <p className="panel-placeholder">ಡ್ರೈವರ್ ಏನು ಹೇಳ್ತಾರೆ?<br /><span>ड्राइवर की बात यहाँ कन्नड़ में दिखेगी।</span></p>
      )}
    </section>
  );
}

function RiderPanel({
  turn,
  session,
  speaking,
  recording,
  busy,
  revealed,
  outputDeviceId,
  outputs,
  sinkSupported,
  audioBlocked,
  onOutputChange,
  onPlay,
}) {
  const rider = turn?.rider;
  const playing = speaking === 'rider';
  const privateReady = Boolean(outputDeviceId) && sinkSupported;
  const canPlay = Boolean(rider?.audioUrl) && privateReady && !recording && !busy;

  return (
    <section className="panel rider-panel">
      <div className="panel-head">
        <div>
          <p className="panel-kicker">आपके लिए</p>
          <p className="panel-title">निजी हिंदी संदेश</p>
        </div>
        <span className="private-badge"><Icon name="lock" size={11} /> निजी</span>
      </div>

      {rider ? (
        <>
          <p className="rider-text">
            {maskLimit(rider.textHi, session?.maxFare, revealed)}
          </p>
          <p className="rider-en" lang="en">
            {maskLimit(rider.textEn, session?.maxFare, revealed)}
          </p>
        </>
      ) : (
        <p className="panel-placeholder">ड्राइवर कुछ कहेगा, तो यहाँ हिंदी में दिखेगा।</p>
      )}

      <div className="earbuds-row">
        <label className="earbuds-select">
          <Icon name="headphones" size={16} />
          <span className="sr-only">निजी ऑडियो आउटपुट</span>
          <select
            value={outputDeviceId}
            onChange={(event) => onOutputChange(event.target.value)}
            disabled={!sinkSupported}
          >
            <option value="">फ़ोन स्पीकर (निजी ऑडियो बंद)</option>
            {outputs.map((device, index) => (
              <option key={device.deviceId || index} value={device.deviceId}>
                {device.label || `ईयरबड ${index + 1}`}
              </option>
            ))}
          </select>
        </label>

        {privateReady && rider?.audioUrl && (
          <button
            type="button"
            className={`rider-audio-btn ${playing ? 'playing' : ''}`}
            onClick={onPlay}
            disabled={!canPlay}
          >
            <Icon name={playing ? 'pause' : 'headphones'} size={15} />
            {playing ? 'रोकें' : 'ईयरबड में सुनें'}
          </button>
        )}
      </div>

      {!sinkSupported && (
        <p className="privacy-note">
          इस ब्राउज़र में ईयरबड रूटिंग नहीं है। निजी संदेश सिर्फ़ टेक्स्ट और कंपन में मिलेगा।
        </p>
      )}
      {sinkSupported && !outputDeviceId && (
        <p className="privacy-note">
          निजी ऑडियो बंद है — फ़ोन स्पीकर पर नहीं बजेगा। नई बात पर फ़ोन कंपन होगा।
        </p>
      )}
      {privateReady && rider?.audioPending && !rider?.audioUrl && (
        <p className="privacy-note">निजी ऑडियो तैयार हो रहा है…</p>
      )}
      {audioBlocked === 'rider' && (
        <p className="privacy-note warn">ईयरबड में ऑडियो नहीं भेजा जा सका। टेक्स्ट पढ़ें।</p>
      )}
    </section>
  );
}

function FallbackPanel({ turn, session, revealed, busy, onCounter }) {
  if (!turn?.ui?.fallback) return null;
  const options = (turn.options || []).filter((option) => option.amount != null);
  const kannada = turn.driver?.textKn || 'ಬಾಡಿಗೆ ಎಷ್ಟು ಅಣ್ಣ?';

  return (
    <section className="fallback-panel">
      <div className="panel-head">
        <div>
          <p className="panel-kicker">साफ़ सुनाई नहीं दिया</p>
          <p className="panel-title">प्राइस बटन से अपना दाम चुनें</p>
        </div>
        <span className="fallback-badge">ಕನ್ನಡ</span>
      </div>

      <p className="fallback-kn" lang="kn">{kannada}</p>
      <p className="fallback-hint">
        ड्राइवर के लिए कन्नड़ बड़ा है। नीचे से दाम चुनें — ऐप कन्नड़ में बोलेगा।
      </p>

      <div className="price-grid">
        {options.map((option, index) => {
          const masked = !revealed && Number(option.amount) === Number(session?.maxFare);
          return (
            <button
              key={`${option.id}-${option.amount}-${index}`}
              type="button"
              className="price-btn"
              onClick={() => onCounter(option.amount)}
              disabled={busy}
            >
              <span className={masked ? 'masked' : ''}>{masked ? '₹•••' : `₹${option.amount}`}</span>
              <small>{masked ? 'आपकी लिमिट तक' : 'ड्राइवर को बोलें'}</small>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function OptionsGrid({ turn, session, revealed, busy, onOption }) {
  const options = turn?.options || [];
  if (!options.length || turn?.ui?.fallback) return null;
  if (session?.phase === 'agreed' || session?.phase === 'walked_away') return null;

  return (
    <section className="options-panel" aria-label="अगला कदम">
      <p className="options-title">अब क्या करें?</p>
      <div className="options-grid">
        {options.map((option) => {
          const disabled = busy
            || (option.id === 'accept' && (
              option.amount == null
              || (session?.maxFare != null && option.amount > session.maxFare)
            ));
          return (
            <button
              key={`${option.id}-${option.amount ?? 'x'}`}
              type="button"
              className={`option-btn ${option.id}`}
              onClick={() => onOption(option)}
              disabled={disabled}
            >
              {option.id === 'accept' && <Icon name="check" size={20} />}
              {option.id === 'counter' && <Icon name="arrow" size={17} />}
              {option.id === 'meter' && <Icon name="spark" size={17} />}
              {option.id === 'walk' && <Icon name="walk" size={17} />}
              <span>{option.label}</span>
            </button>
          );
        })}
      </div>
      {revealed && session?.maxFare != null && (
        <p className="options-limit-note">आपकी लिमिट ₹{session.maxFare} है।</p>
      )}
    </section>
  );
}

function TypePanel({
  open,
  speaker,
  setSpeaker,
  value,
  setValue,
  busy,
  onClose,
  onSubmit,
  panelRef,
}) {
  if (!open) return null;

  return (
    <section className="panel type-panel" ref={panelRef}>
      <div className="panel-head">
        <div>
          <p className="panel-kicker">माइक काम न करे तो</p>
          <p className="panel-title">टाइप करके बोलें</p>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="टाइप पैनल बंद करें">
          <Icon name="close" size={18} />
        </button>
      </div>

      <div className="segmented" role="group" aria-label="कौन बोल रहा है">
        <button
          type="button"
          className={speaker === 'driver' ? 'active' : ''}
          onClick={() => setSpeaker('driver')}
        >
          ड्राइवर
        </button>
        <button
          type="button"
          className={speaker === 'rider' ? 'active' : ''}
          onClick={() => setSpeaker('rider')}
        >
          मैं
        </button>
      </div>

      <form className="type-form" onSubmit={onSubmit}>
        <input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={speaker === 'driver' ? 'जैसे: 250 kodi anna' : 'जैसे: 140 रुपये बोलो'}
          enterKeyHint="send"
          autoComplete="off"
        />
        <button type="submit" disabled={busy || !value.trim()}>
          भेजें
        </button>
      </form>
      <p className="type-hint">ड्राइवर की कन्नड़ या अपनी हिंदी — जैसी सुनी हो, वैसे लिखें।</p>
    </section>
  );
}

function TerminalPanel({ session, onNewRide }) {
  if (session?.phase !== 'agreed' && session?.phase !== 'walked_away') return null;
  const agreed = session.phase === 'agreed';
  const meter = session.agreedKind === 'meter';

  return (
    <section className={`terminal-panel ${agreed ? 'agreed' : 'walked'}`}>
      <div className="seal">
        <Icon name={agreed ? 'check' : 'walk'} size={30} />
      </div>
      <h2 className="terminal-title">
        {agreed
          ? (meter ? 'मीटर से तय' : `₹${session.agreedFare} तय`)
          : 'राइड छोड़ दी'}
      </h2>
      <p className="terminal-sub">
        {agreed
          ? 'यह फ़ैसला आपने खुद लिया। ड्राइवर को वही रकम दें जो तय हुई है।'
          : 'कोई सौदा नहीं हुआ। आप सुरक्षित हैं — नई राइड शुरू कर सकते हैं।'}
      </p>
      <button type="button" className="btn primary terminal-new" onClick={onNewRide}>
        नई राइड शुरू करें
      </button>
    </section>
  );
}

function ErrorBanner({ error, onRetry, onType, onNewRide }) {
  if (!error) return null;
  const network = error.kind === 'network' || error.kind === 'busy';
  const session = error.kind === 'session';

  return (
    <div className={`error-banner ${network ? 'network' : ''}`} role="alert">
      <div className="error-copy">
        <p className="error-hi">{error.hi}</p>
        <p className="error-en">{error.en}</p>
      </div>
      <div className="error-actions">
        {session ? (
          <button type="button" className="error-retry" onClick={onNewRide}>नई राइड</button>
        ) : (
          <>
            {error.retry && (
              <button type="button" className="error-retry" onClick={onRetry}>फिर कोशिश करें</button>
            )}
            <button type="button" className="error-type" onClick={onType}>टाइप करें</button>
          </>
        )}
      </div>
    </div>
  );
}

function AcceptSheet({ amount, onCancel, onConfirm, confirmRef }) {
  if (amount == null) return null;

  return (
    <div className="accept-backdrop" onPointerDown={onCancel}>
      <div
        className="accept-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="accept-title"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="sheet-grip" />
        <p className="eyebrow">आपकी पुष्टि</p>
        <h2 id="accept-title" className="sheet-title">₹{amount} पर डील करें?</h2>
        <p className="sheet-sub">
          यह रकम आपकी लिमिट के अंदर है। “हाँ” दबाने के बाद ही डील होगी — ऐप खुद से कुछ तय नहीं करेगा।
        </p>
        <div className="sheet-actions">
          <button type="button" className="btn ghost" onClick={onCancel}>नहीं</button>
          <button type="button" className="btn confirm" onClick={onConfirm} ref={confirmRef}>
            हाँ, ₹{amount} पर डील
          </button>
        </div>
      </div>
    </div>
  );
}

function BottomDock({
  session,
  vad,
  busy,
  speaking,
  canRecord,
  canStop,
  level,
  micSpeaker,
  onMicSpeaker,
  onPttDown,
  onPttUp,
  onPttCancel,
  onPttKeyDown,
  onPttKeyUp,
  onRepeat,
  onStop,
  onWalk,
  onType,
  textOpen,
  onNewRide,
  wrongChannel,
}) {
  const terminal = session?.phase === 'agreed' || session?.phase === 'walked_away';
  if (terminal) {
    return (
      <div className="dock terminal-dock">
        <span className="terminal-dock-label">
          {session.phase === 'agreed' ? 'सौदा तय' : 'राइड छोड़ दी'}
        </span>
        <button type="button" className="btn primary terminal-dock-btn" onClick={onNewRide}>
          नई राइड
        </button>
      </div>
    );
  }

  const pttLabel = !vad.supported
    ? 'माइक नहीं'
    : vad.recording
      ? 'सुन रहे हैं'
      : vad.starting
        ? 'माइक खुल रहा है'
        : busy
          ? 'रुकिए…'
          : speaking
            ? 'दबाकर बोलें'
            : micSpeaker === 'driver'
              ? 'ड्राइवर के लिए'
              : 'अपनी बात';

  return (
    <div className={`dock ${vad.recording ? 'recording' : ''}`}>
      <div className="dock-actions">
        <button type="button" className="dock-action" onClick={onRepeat} disabled={busy}>
          <Icon name="repeat" size={19} />
          <span>दोहराएँ</span>
        </button>
        <button
          type="button"
          className={`dock-action stop ${vad.recording || vad.starting ? 'active' : ''}`}
          onClick={onStop}
          disabled={!canStop || busy}
        >
          <Icon name="stop" size={19} />
          <span>रोकें</span>
        </button>
        <button type="button" className="dock-action danger" onClick={onWalk} disabled={busy}>
          <Icon name="walk" size={19} />
          <span>चलें</span>
        </button>
        <button
          type="button"
          className={`dock-action ${textOpen ? 'active' : ''}`}
          onClick={onType}
          disabled={vad.recording || vad.starting}
        >
          <Icon name="keyboard" size={19} />
          <span>{textOpen ? 'बंद' : 'टाइप'}</span>
        </button>
      </div>

      <div className="mic-speaker-block">
        <span className="mic-speaker-label">कौन बोल रहा है?</span>
        <div className="mic-speaker" role="group" aria-label="कौन बोल रहा है">
          <button
            type="button"
            className={micSpeaker === 'driver' ? 'active' : ''}
            onClick={() => onMicSpeaker('driver')}
            disabled={vad.recording || vad.starting}
          >
            ड्राइवर
          </button>
          <button
            type="button"
            className={micSpeaker === 'rider' ? 'active' : ''}
            onClick={() => onMicSpeaker('rider')}
            disabled={vad.recording || vad.starting}
          >
            मैं
          </button>
        </div>
        {wrongChannel && (
          <span className="mic-channel-hint">
            ड्राइवर का दाम था? ऊपर “ड्राइवर” चुनकर दोबारा बोलिए।
          </span>
        )}
      </div>

      <div className="ptt-wrap" style={{ '--level': level }}>
        <div className={`ptt-ring ${vad.recording ? 'live' : ''}`} aria-hidden="true" />
        <div className={`ptt-halo ${vad.recording ? 'live' : ''}`} aria-hidden="true" />
        <button
          type="button"
          className={`ptt ${vad.recording ? 'recording' : ''}`}
          disabled={!canRecord}
          aria-pressed={vad.recording}
          aria-label={vad.recording ? 'रिकॉर्डिंग रोकें और भेजें' : 'दबाकर या टैप करके बोलें'}
          onPointerDown={onPttDown}
          onPointerUp={onPttUp}
          onPointerCancel={onPttCancel}
          onKeyDown={onPttKeyDown}
          onKeyUp={onPttKeyUp}
          onContextMenu={(event) => event.preventDefault()}
        >
          <Icon name="mic" size={27} />
          <span className="ptt-label">{pttLabel}</span>
        </button>
      </div>

      <p className="ptt-hint">
        {!vad.supported
          ? 'इस ब्राउज़र में माइक नहीं — टाइप से बात करें'
          : vad.recording
            ? `${formatElapsed(vad.elapsed)} / 0:12 · रोकने के लिए टैप करें`
            : speaking
              ? 'दबाने पर ऐप की आवाज़ रुकेगी और माइक खुलेगा'
              : micSpeaker === 'driver'
                ? 'ड्राइवर की आवाज़ रिकॉर्ड होगी · 12 सेकंड तक'
                : 'आपकी आवाज़ रिकॉर्ड होगी · 12 सेकंड तक'}
      </p>
    </div>
  );
}

function RideScreen({
  health,
  session,
  turn,
  vad,
  busy,
  error,
  notice,
  speaking,
  audioBlocked,
  micDenied,
  micSpeaker,
  setMicSpeaker,
  limitRevealed,
  setLimitRevealed,
  textOpen,
  setTextOpen,
  textSpeaker,
  setTextSpeaker,
  textValue,
  setTextValue,
  textPanelRef,
  lastTranscript,
  outputDeviceId,
  outputs,
  sinkSupported,
  traffic,
  canRecord,
  canStop,
  onDemoNext,
  onPlayDriver,
  onPlayRider,
  onRepeat,
  onWalk,
  onOption,
  onCounter,
  onOutputChange,
  onTextSubmit,
  onRetry,
  onNewRide,
  ptt,
  nudge,
  onAskFare,
}) {
  const scrollRef = useRef(null);

  // A new turn should start at the status + price, not wherever the previous
  // scroll position left off (which often hides the decision buttons).
  useEffect(() => {
    if (!turn) return;
    const el = scrollRef.current;
    if (!el) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    el.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  }, [turn]);

  return (
    <div className="ride-screen">
      <header className="ride-top">
        <div className="ride-brand-row">
          <div className="brandmark small">ಕ</div>
          <div className="brand-block">
            <div className="brand">Kannad Gotilla</div>
            <div className="tagline">ಕನ್ನಡ ಗೊತ್ತಿಲ್ಲ? · बात हो जाएगी</div>
          </div>
          <ModeChip health={health} />
        </div>
        <div className="route-row">
          <div className="route">
            <span className="route-dot" />
            <div>
              <span className="route-label">आपकी राइड</span>
              <strong>{session?.destination || 'मंज़िल'}</strong>
            </div>
          </div>
          <div className="route-tools">
            <button
              type="button"
              className={`traffic-chip ${traffic.on ? 'on' : ''}`}
              onClick={traffic.toggle}
              disabled={!traffic.supported}
              aria-pressed={traffic.on}
              aria-label="ट्रैफ़िक की आवाज़ चालू या बंद करें"
              title={traffic.supported ? 'ट्रैफ़िक की आवाज़' : 'इस ब्राउज़र में आवाज़ नहीं'}
            >
              <Icon name="wave" size={15} />
              <span>ट्रैफ़िक</span>
            </button>
            <MicPill recording={vad.recording} starting={vad.starting} micDenied={micDenied} />
          </div>
        </div>
      </header>

      <main className="ride-scroll" ref={scrollRef}>
        <StatusBlock
          session={session}
          vad={vad}
          speaking={speaking}
          micDenied={micDenied}
          busy={busy}
          onDemoNext={onDemoNext}
        />

        {lastTranscript && (
          <p className="heard-line" aria-live="polite">
            <Icon name="mic" size={12} /> सुना: «{lastTranscript}»
          </p>
        )}

        <PriceCard
          turn={turn}
          session={session}
          revealed={limitRevealed}
          onReveal={setLimitRevealed}
        />

        {/* Decisions sit directly under the price so they never fall below the
            fold on a 390x844 phone. The driver's line follows. */}
        <FallbackPanel
          turn={turn}
          session={session}
          revealed={limitRevealed}
          busy={busy}
          onCounter={onCounter}
        />

        <OptionsGrid
          turn={turn}
          session={session}
          revealed={limitRevealed}
          busy={busy}
          onOption={onOption}
        />

        <DriverPanel
          turn={turn}
          speaking={speaking}
          recording={vad.recording}
          busy={busy}
          audioBlocked={audioBlocked}
          onPlay={onPlayDriver}
          onRepeat={onRepeat}
        />

        <RiderPanel
          turn={turn}
          session={session}
          speaking={speaking}
          recording={vad.recording}
          busy={busy}
          revealed={limitRevealed}
          outputDeviceId={outputDeviceId}
          outputs={outputs}
          sinkSupported={sinkSupported}
          audioBlocked={audioBlocked}
          onOutputChange={onOutputChange}
          onPlay={onPlayRider}
        />

        <TypePanel
          open={textOpen}
          speaker={textSpeaker}
          setSpeaker={setTextSpeaker}
          value={textValue}
          setValue={setTextValue}
          busy={busy}
          onClose={() => setTextOpen(false)}
          onSubmit={onTextSubmit}
          panelRef={textPanelRef}
        />

        <TerminalPanel session={session} onNewRide={onNewRide} />
      </main>

      <div className="bottom-stack">
        {nudge && (
          <div className="nudge-banner" role="status">
            <span>ड्राइवर चुप है — किराया पूछें?</span>
            <button type="button" onClick={onAskFare}>किराया पूछें</button>
          </div>
        )}
        <ErrorBanner
          error={error}
          onRetry={onRetry}
          onType={() => setTextOpen(true)}
          onNewRide={onNewRide}
        />
        {notice && (
          <div className={`toast ${notice.tone || ''}`} role="status">
            {notice.hi}
          </div>
        )}
        <BottomDock
          session={session}
          vad={vad}
          busy={busy}
          speaking={speaking}
          canRecord={canRecord}
          canStop={canStop}
          level={vad.level}
          micSpeaker={micSpeaker}
          onMicSpeaker={setMicSpeaker}
          onPttDown={ptt.down}
          onPttUp={ptt.up}
          onPttCancel={ptt.cancel}
          onPttKeyDown={ptt.keyDown}
          onPttKeyUp={ptt.keyUp}
          onRepeat={onRepeat}
          onStop={() => vad.cancel()}
          onWalk={onWalk}
          onType={() => setTextOpen((open) => !open)}
          textOpen={textOpen}
          onNewRide={onNewRide}
          wrongChannel={turn?.rider?.id === 'counter_above'}
        />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* App                                                                 */
/* ------------------------------------------------------------------ */

function useBrownNoise(ducked) {
  const supported = typeof window !== 'undefined'
    && Boolean(window.AudioContext || window.webkitAudioContext);
  const [on, setOn] = useState(false);
  const ctxRef = useRef(null);
  const gainRef = useRef(null);
  const sourceRef = useRef(null);
  const duckedRef = useRef(ducked);
  duckedRef.current = ducked;

  useEffect(() => {
    if (!on || !supported) return undefined;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = ctxRef.current && ctxRef.current.state !== 'closed'
      ? ctxRef.current
      : new AudioCtx();
    ctxRef.current = ctx;
    try { void ctx.resume(); } catch { /* ignore */ }

    const seconds = 2;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.value = duckedRef.current ? 0.012 : 0.05;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    sourceRef.current = source;
    gainRef.current = gain;

    return () => {
      try { source.stop(); } catch { /* ignore */ }
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
      sourceRef.current = null;
      gainRef.current = null;
    };
  }, [on, supported]);

  useEffect(() => {
    const ctx = ctxRef.current;
    const gain = gainRef.current;
    if (!ctx || !gain) return;
    try {
      gain.gain.setTargetAtTime(ducked ? 0.012 : 0.05, ctx.currentTime, 0.08);
    } catch { /* ignore */ }
  }, [ducked]);

  useEffect(() => () => {
    try { void ctxRef.current?.close(); } catch { /* ignore */ }
  }, []);

  return {
    supported,
    on,
    toggle: () => {
      if (!supported) return;
      setOn((value) => !value);
    },
  };
}

export default function App() {
  const [health, setHealth] = useState({ state: 'checking', mode: null, speech: false });
  const [session, setSession] = useState(null);
  const [turn, setTurn] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [speaking, setSpeaking] = useState(null);
  const [audioBlocked, setAudioBlocked] = useState(null);
  const [limitRevealed, setLimitRevealed] = useState(false);
  const [acceptAsk, setAcceptAsk] = useState(null);
  const [textOpen, setTextOpen] = useState(false);
  const [textSpeaker, setTextSpeaker] = useState('driver');
  const [lastTranscript, setLastTranscript] = useState(null);
  const [nudge, setNudge] = useState(false);
  const [textValue, setTextValue] = useState('');
  const [micSpeaker, setMicSpeaker] = useState('driver');
  const [outputDeviceId, setOutputDeviceId] = useState('');
  const [outputs, setOutputs] = useState([]);
  const [sinkSupported] = useState(() => (
    typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype
  ));
  const [demoDone, setDemoDone] = useState(false);
  const [micDenied, setMicDenied] = useState(false);
  const [setupError, setSetupError] = useState(null);
  const [lang, setLang] = useState(loadLang);
  const [form, setForm] = useState({
    destination: '',
    usualFare: '120',
    maxFare: '160',
  });

  const t = LANDING[lang];
  const toggleLang = () => setLang((old) => (old === 'en' ? 'hi' : 'en'));
  useEffect(() => { saveLang(lang); }, [lang]);
  useEffect(() => {
    document.documentElement.lang = session ? 'hi' : lang;
  }, [lang, session]);

  const driverAudioRef = useRef(null);
  const riderAudioRef = useRef(null);
  const objectUrlsRef = useRef(new Set());
  const queuedRiderRef = useRef(null);
  const playedTurnRef = useRef(null);
  const playTokenRef = useRef(0);
  const speakingRef = useRef(null);
  const busyRef = useRef(false);
  const sessionRef = useRef(null);
  const micSpeakerRef = useRef('driver');
  const outputDeviceIdRef = useRef('');
  const startRecordingRef = useRef(null);
  const demoInFlightRef = useRef(false);
  const demoTimerRef = useRef(null);
  const pressStartRef = useRef(0);
  const textPanelRef = useRef(null);
  const acceptConfirmRef = useRef(null);

  useEffect(() => { speakingRef.current = speaking; }, [speaking]);
  useEffect(() => { busyRef.current = busy; }, [busy]);
  useEffect(() => { sessionRef.current = session; }, [session]);
  useEffect(() => { micSpeakerRef.current = micSpeaker; }, [micSpeaker]);
  useEffect(() => { outputDeviceIdRef.current = outputDeviceId; }, [outputDeviceId]);

  const traffic = useBrownNoise(Boolean(speaking));

  /* ----------------------------- health ----------------------------- */

  useEffect(() => {
    let alive = true;
    let timer = 0;

    async function check() {
      try {
        const data = await apiFetch('/health');
        if (!alive) return;
        setHealth({ state: 'ok', mode: data.mode, speech: Boolean(data.speech) });
      } catch {
        if (!alive) return;
        setHealth((old) => ({ ...old, state: 'offline' }));
      }
    }

    check();
    timer = window.setInterval(check, 30_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  /* ------------------------- microphone state ----------------------- */

  useEffect(() => {
    let alive = true;
    let statusRef = null;

    async function checkPermission() {
      try {
        if (!navigator.permissions?.query) return;
        const status = await navigator.permissions.query({ name: 'microphone' });
        if (!alive) return;
        statusRef = status;
        const update = () => setMicDenied(status.state === 'denied');
        update();
        status.onchange = update;
      } catch { /* permission API not available */ }
    }

    checkPermission();
    return () => {
      alive = false;
      if (statusRef) statusRef.onchange = null;
    };
  }, []);

  /* --------------------------- audio out ---------------------------- */

  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return undefined;
    let alive = true;

    async function refresh() {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        if (!alive) return;
        const next = devices.filter((device) => device.kind === 'audiooutput');
        setOutputs(next);
        if (outputDeviceIdRef.current && !next.some((device) => device.deviceId === outputDeviceIdRef.current)) {
          setOutputDeviceId('');
        }
      } catch { /* ignore */ }
    }

    refresh();
    const media = navigator.mediaDevices;
    media.addEventListener?.('devicechange', refresh);
    return () => {
      alive = false;
      media.removeEventListener?.('devicechange', refresh);
    };
  }, []);

  /* --------------------------- audio core --------------------------- */

  function releaseSrc(src) {
    if (src && objectUrlsRef.current.has(src)) {
      try { URL.revokeObjectURL(src); } catch { /* ignore */ }
      objectUrlsRef.current.delete(src);
    }
  }

  function stopChannel(channel) {
    const el = channel === 'driver' ? driverAudioRef.current : riderAudioRef.current;
    if (!el) return;
    try { el.pause(); } catch { /* ignore */ }
    try { el.currentTime = 0; } catch { /* ignore */ }
    releaseSrc(el.src);
    el.removeAttribute('src');
    delete el.dataset.src;
    try { el.load(); } catch { /* ignore */ }
  }

  function stopAllAudio() {
    playTokenRef.current += 1;
    queuedRiderRef.current = null;
    stopChannel('driver');
    stopChannel('rider');
    setSpeaking(null);
    setAudioBlocked(null);
  }

  // iOS Safari (and strict desktop policies) only allow programmatic playback
  // after the element has been played inside a user gesture. Prime both
  // elements with a 50 ms silent clip when the ride starts or the demo opens.
  const silentPrimedRef = useRef(false);
  function primeAudioElements() {
    const elements = [driverAudioRef.current, riderAudioRef.current].filter(Boolean);
    if (!elements.length || silentPrimedRef.current) return;
    silentPrimedRef.current = true;
    const silent = 'data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA';
    for (const el of [driverAudioRef.current, riderAudioRef.current]) {
      if (!el || el.dataset.primed === '1') continue;
      try {
        el.dataset.primed = '1';
        el.muted = true;
        el.src = silent;
        const play = el.play();
        const done = () => {
          if (!String(el.src || '').startsWith('data:audio/wav')) {
            delete el.dataset.primed;
            el.muted = false;
            return;
          }
          try { el.pause(); el.currentTime = 0; } catch { /* ignore */ }
          try { el.removeAttribute('src'); el.load(); } catch { /* ignore */ }
          el.muted = false;
          delete el.dataset.primed;
        };
        if (play?.then) play.then(done).catch(() => { delete el.dataset.primed; el.muted = false; });
        else done();
      } catch {
        delete el.dataset.primed;
        el.muted = false;
      }
    }
  }

  async function applySink(el, deviceId) {
    if (typeof el.setSinkId !== 'function') return false;
    try {
      await el.setSinkId(deviceId || '');
      return true;
    } catch {
      return false;
    }
  }

  async function playChannel(channel, url) {
    if (!url) return;
    const el = channel === 'driver' ? driverAudioRef.current : riderAudioRef.current;
    if (!el) return;

    const token = playTokenRef.current + 1;
    playTokenRef.current = token;

    const other = channel === 'driver' ? riderAudioRef.current : driverAudioRef.current;
    if (other) {
      try { other.pause(); } catch { /* ignore */ }
      try { other.currentTime = 0; } catch { /* ignore */ }
    }

    if (channel === 'rider') {
      if (!outputDeviceIdRef.current) return;
      if (!sinkSupported) {
        setAudioBlocked('rider');
        return;
      }
      const routed = await applySink(el, outputDeviceIdRef.current);
      if (!routed) {
        if (token === playTokenRef.current) setAudioBlocked('rider');
        return;
      }
    }

    if (token !== playTokenRef.current) return;

    if (el.dataset.src !== url) {
      releaseSrc(el.src);
      el.src = url;
      el.dataset.src = url;
      try { el.load(); } catch { /* ignore */ }
    }

    try { el.currentTime = 0; } catch { /* ignore */ }
    setSpeaking(channel);
    setAudioBlocked(null);

    try {
      await el.play();
    } catch {
      if (token === playTokenRef.current) {
        setSpeaking(null);
        setAudioBlocked(channel);
      }
    }
  }

  function handleDriverEnded() {
    setSpeaking(null);
    const queued = queuedRiderRef.current;
    queuedRiderRef.current = null;
    if (queued && outputDeviceIdRef.current && sinkSupported) {
      void playChannel('rider', queued);
    }
  }

  function handleRiderEnded() {
    setSpeaking(null);
  }

  function handleAudioError(channel) {
    const el = channel === 'driver' ? driverAudioRef.current : riderAudioRef.current;
    if (!el?.dataset.src) return;
    setSpeaking(null);
    setAudioBlocked(channel);
  }

  function toggleChannel(channel) {
    const el = channel === 'driver' ? driverAudioRef.current : riderAudioRef.current;
    if (!el) return;
    if (speakingRef.current === channel) {
      try { el.pause(); } catch { /* ignore */ }
      setSpeaking(null);
      return;
    }
    const url = channel === 'driver' ? turn?.driver?.audioUrl : turn?.rider?.audioUrl;
    if (url) void playChannel(channel, url);
  }

  /* ------------------------- turn application ----------------------- */

  function applyTurn(data) {
    stopAllAudio();
    if (data?.session) setSession(data.session);
    if (data?.turn) setTurn(data.turn);
    setError(null);
    setAudioBlocked(null);
  }

  function handleApiError(apiError, { retry } = {}) {
    const info = errorInfo(apiError);
    setError({ ...info, retry });
    if (apiError?.data?.session) setSession(apiError.data.session);
    if (info.kind === 'no_speech' || info.kind === 'stt_failed') {
      setTextOpen(true);
      setTextSpeaker(micSpeakerRef.current);
    }
  }

  /* ----------------------------- actions ---------------------------- */

  async function startSession(event) {
    event?.preventDefault();
    if (busyRef.current) return;

    const destination = form.destination.trim();
    const usualFare = Number(form.usualFare);
    const maxFare = Number(form.maxFare);

    if (!destination) {
      setSetupError(t.errors.destination);
      return;
    }
    if (!Number.isFinite(usualFare) || usualFare < 10) {
      setSetupError(t.errors.usual);
      return;
    }
    if (!Number.isFinite(maxFare) || maxFare < usualFare) {
      setSetupError(t.errors.limit);
      return;
    }
    if (maxFare > 10_000) {
      setSetupError(t.errors.max);
      return;
    }

    setSetupError(null);
    setBusy(true);
    primeAudioElements();
    try {
      const data = await postJson('/session', {
        destination,
        usualFare,
        maxFare,
        riderLanguage: 'hi',
      });
      playedTurnRef.current = null;
      setSession(data.session);
      setTurn(data.turn);
      setDemoDone(false);
      setLastTranscript(null);
      setError(null);
      setNotice(null);
      setTextOpen(false);
      setTextValue('');
      setLimitRevealed(false);
      setMicSpeaker('driver');
      setTextSpeaker('driver');
    } catch (apiError) {
      const info = errorInfo(apiError);
      setSetupError(lang === 'en' ? info.en : info.hi);
    } finally {
      setBusy(false);
    }
  }

  async function startDemo() {
    if (busyRef.current) return;
    setSetupError(null);
    setBusy(true);
    primeAudioElements();
    try {
      const data = await postJson('/demo/start', {});
      playedTurnRef.current = null;
      setSession(data.session);
      setTurn(data.turn);
      setDemoDone(false);
      setLastTranscript(null);
      setError(null);
      setTextOpen(false);
      setTextValue('');
      setLimitRevealed(false);
      setMicSpeaker('driver');
      setTextSpeaker('driver');
      setNotice({ hi: 'डेमो शुरू — ड्राइवर का जवाब सुनिए।', tone: 'info' });
    } catch (apiError) {
      const info = errorInfo(apiError);
      setSetupError(lang === 'en' ? info.en : info.hi);
    } finally {
      setBusy(false);
    }
  }

  async function demoNext({ auto = false } = {}) {
    const current = sessionRef.current;
    if (!current || demoInFlightRef.current) return;
    if (current.phase !== 'driver_turn' || current.demoStep >= 2) return;

    if (vad.recording || vad.starting) vad.cancel();
    demoInFlightRef.current = true;
    setBusy(true);
    stopAllAudio();
    try {
      const data = await postJson('/demo/next', { sessionId: current.id });
      if (data.done) {
        setDemoDone(true);
        setNotice({ hi: 'डेमो पूरा। अब आप खुद राइड शुरू कर सकते हैं।', tone: 'info' });
        if (data.session) setSession(data.session);
      } else {
        applyTurn(data);
      }
    } catch (apiError) {
      handleApiError(apiError, { retry: () => demoNext({ auto: false }) });
    } finally {
      demoInFlightRef.current = false;
      setBusy(false);
    }
  }

  async function sendText(event, overrideText) {
    event?.preventDefault();
    const text = (overrideText ?? textValue).trim();
    const current = sessionRef.current;
    if (!current || !text || busyRef.current) return;

    const speaker = textSpeaker;
    if (vad.recording || vad.starting) vad.cancel();
    setBusy(true);
    stopAllAudio();
    setError(null);
    try {
      const data = await postJson('/turn/text', {
        sessionId: current.id,
        speaker,
        text,
      });
      applyTurn(data);
      setLastTranscript(data.transcript || text);
      setTextValue('');
    } catch (apiError) {
      handleApiError(apiError, { retry: () => sendText(null, text) });
    } finally {
      setBusy(false);
    }
  }

  async function sendRiderText(text) {
    const current = sessionRef.current;
    if (!current || !text || busyRef.current) return;

    if (vad.recording || vad.starting) vad.cancel();
    setBusy(true);
    stopAllAudio();
    setError(null);
    try {
      const data = await postJson('/turn/text', {
        sessionId: current.id,
        speaker: 'rider',
        text,
      });
      applyTurn(data);
    } catch (apiError) {
      handleApiError(apiError, { retry: () => sendRiderText(text) });
    } finally {
      setBusy(false);
    }
  }

  async function doAction(action, amount) {
    const current = sessionRef.current;
    if (!current || busyRef.current) return;

    if (vad.recording || vad.starting) vad.cancel();
    setBusy(true);
    stopAllAudio();
    setError(null);
    try {
      const data = await postJson('/action', {
        sessionId: current.id,
        action,
        amount,
      });
      applyTurn(data);
      if (action === 'accept') {
        const fare = data.session?.agreedFare ?? amount;
        setNotice({ hi: `₹${fare} पर सौदा तय।`, tone: 'good' });
      } else if (action === 'walk_away') {
        setNotice({ hi: 'राइड छोड़ दी।', tone: 'info' });
      } else if (action === 'repeat') {
        setNotice({ hi: 'दोबारा कहा जा रहा है।', tone: 'info' });
      }
    } catch (apiError) {
      handleApiError(apiError, { retry: () => doAction(action, amount) });
    } finally {
      setBusy(false);
    }
  }

  function handleOption(option) {
    if (!option) return;
    if (option.id === 'accept') {
      if (option.amount == null) return;
      if (session?.maxFare != null && option.amount > session.maxFare) {
        setError({
          kind: 'blocked',
          hi: 'यह रकम आपकी लिमिट से ऊपर है। डील नहीं की जा सकती।',
          en: 'Above your limit. This fare cannot be accepted.',
        });
        return;
      }
      setAcceptAsk(option.amount);
      return;
    }
    if (option.id === 'counter') { void doAction('counter', option.amount); return; }
    if (option.id === 'meter') { void sendRiderText('meter'); return; }
    if (option.id === 'walk') { void doAction('walk_away'); return; }
    if (option.id === 'repeat') { void doAction('repeat'); }
  }

  function handleCounter(amount) {
    if (amount == null) return;
    if (session?.maxFare != null && amount > session.maxFare) {
      setError({
        kind: 'blocked',
        hi: 'यह रकम आपकी लिमिट से ऊपर है। कम रकम चुनें।',
        en: 'Above your limit. Pick a lower amount.',
      });
      return;
    }
    void doAction('counter', amount);
  }

  function confirmAccept() {
    const amount = acceptAsk;
    setAcceptAsk(null);
    if (amount != null) void doAction('accept', amount);
  }

  function handleRepeat() {
    if (vad.recording || vad.starting) vad.cancel();
    setNudge(false);
    if (speaking === 'driver') {
      stopChannel('driver');
      setSpeaking(null);
      return;
    }
    // "Repeat" should replay the Kannada line the driver just heard, not ask
    // the driver to repeat. Fall back to the server only if there is no audio.
    if (turn?.driver?.audioUrl) {
      void playChannel('driver', turn.driver.audioUrl);
      return;
    }
    void doAction('repeat');
  }

  function handleWalk() {
    if (vad.recording || vad.starting) vad.cancel();
    void doAction('walk_away');
  }

  function handleOutputChange(deviceId) {
    if (speaking === 'rider') stopChannel('rider');
    setOutputDeviceId(deviceId);
    setNotice({
      hi: deviceId
        ? 'निजी ऑडियो अब ईयरबड में जाएगा।'
        : 'निजी ऑडियो बंद — सिर्फ़ टेक्स्ट और कंपन।',
      tone: 'info',
    });
  }

  function handleNewRide() {
    vad.cancel();
    stopAllAudio();
    playedTurnRef.current = null;
    setSession(null);
    setTurn(null);
    setBusy(false);
    setError(null);
    setNotice(null);
    setDemoDone(false);
    setLastTranscript(null);
    setAcceptAsk(null);
    setTextOpen(false);
    setTextValue('');
    setLimitRevealed(false);
    setMicSpeaker('driver');
    setTextSpeaker('driver');
    setOutputDeviceId('');
    setSetupError(null);
  }

  /* --------------------------- recording ---------------------------- */

  async function handleRecorded(blob, mimeType) {
    const current = sessionRef.current;
    if (!current) return;

    setBusy(true);
    setError(null);
    stopAllAudio();
    try {
      const body = new FormData();
      const extension = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
      body.append('audio', blob, `turn.${extension}`);
      body.append('sessionId', current.id);
      body.append('speaker', micSpeakerRef.current);

      const data = await apiFetch('/turn/audio', { method: 'POST', body });
      applyTurn(data);
      setMicDenied(false);
      setLastTranscript(data.transcript || null);
      const riderId = data.turn?.rider?.id;
      if (riderId === 'counter_above') {
        setNotice({ hi: 'ड्राइवर का दाम था? ऊपर “ड्राइवर” चुनकर दोबारा बोलिए।', tone: 'warn' });
      }
    } catch (apiError) {
      handleApiError(apiError, { retry: () => startRecordingRef.current?.() });
    } finally {
      setBusy(false);
    }
  }

  function handleMicError(info) {
    if (!info) return;
    if (info.code === 'too_short') {
      setNotice({ hi: 'थोड़ा और बोलिए — कम से कम 0.4 सेकंड।', tone: 'warn' });
      return;
    }
    if (info.code === 'mic_denied') {
      setMicDenied(true);
      setError({
        kind: 'mic',
        hi: 'माइक की अनुमति नहीं मिली। ब्राउज़र में माइक चालू करें या टाइप करें।',
        en: 'Microphone permission denied. Allow the mic or type instead.',
        retry: () => startRecordingRef.current?.(),
      });
      setTextOpen(true);
      setTextSpeaker(micSpeakerRef.current);
      return;
    }
    if (info.code === 'mic_unavailable') {
      setError({
        kind: 'mic',
        hi: 'इस ब्राउज़र में माइक नहीं मिला। टाइप करके बात करें।',
        en: 'Microphone unavailable. Type instead.',
      });
      setTextOpen(true);
      setTextSpeaker(micSpeakerRef.current);
      return;
    }
    if (info.code === 'no_speech') {
      setError({
        kind: 'no_speech',
        hi: 'कोई आवाज़ नहीं आई। फिर से बोलिए या टाइप कीजिए।',
        en: 'No speech detected. Try again or type instead.',
        retry: () => startRecordingRef.current?.(),
      });
      setTextOpen(true);
      setTextSpeaker(micSpeakerRef.current);
    }
  }

  const vad = useVadRecorder({
    onRecorded: handleRecorded,
    onError: handleMicError,
  });

  const terminal = session?.phase === 'agreed' || session?.phase === 'walked_away';
  const canRecord = Boolean(session)
    && vad.supported
    && !busy
    && !terminal
    && !vad.starting
    && acceptAsk == null;
  const canStop = vad.recording || vad.starting;

  function startRecording() {
    const current = sessionRef.current;
    if (!current) return;
    if (busyRef.current) return;
    if (current.phase === 'agreed' || current.phase === 'walked_away') return;
    if (vad.recording || vad.starting) return;
    // Barge-in: if the app is still speaking, stop it and take the turn
    // instead of silently ignoring the press.
    if (speakingRef.current) {
      stopAllAudio();
      speakingRef.current = null;
    }
    setError(null);
    setNotice(null);
    setNudge(false);
    void vad.start();
  }
  startRecordingRef.current = startRecording;

  /* ------------------------------ ptt ------------------------------- */

  function handlePttDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (vad.recording) {
      vad.stop();
      return;
    }
    if (!canRecord) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pressStartRef.current = performance.now();
    startRecording();
  }

  function handlePttUp(event) {
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (!vad.recording) return;
    if (performance.now() - pressStartRef.current > 420) vad.stop();
  }

  function handlePttCancel() {
    if (vad.recording || vad.starting) vad.cancel();
  }

  function handlePttKeyDown(event) {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    if (event.repeat) return;
    if (vad.recording) {
      vad.stop();
      return;
    }
    if (!canRecord) return;
    pressStartRef.current = performance.now();
    startRecording();
  }

  function handlePttKeyUp(event) {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    if (!vad.recording) return;
    if (performance.now() - pressStartRef.current > 420) vad.stop();
  }

  /* ----------------------------- effects ---------------------------- */

  useEffect(() => {
    if (!session) return;
    if (session.phase === 'driver_turn') setMicSpeaker('driver');
    else if (['rider_turn', 'rider_decision', 'clarify', 'fallback'].includes(session.phase)) {
      setMicSpeaker('rider');
    }
  }, [session?.phase, session?.id]);

  useEffect(() => {
    if (!turn) return;
    if (playedTurnRef.current === turn) return;
    playedTurnRef.current = turn;

    const driverUrl = turn.driver?.audioUrl;
    const riderUrl = turn.rider?.audioUrl;
    const privateReady = Boolean(outputDeviceIdRef.current) && sinkSupported;
    const riderWillPlay = privateReady && Boolean(riderUrl);

    if (turn.rider?.textHi && !riderWillPlay) {
      try { navigator.vibrate?.([30, 40, 30]); } catch { /* ignore */ }
    }

    if (driverUrl) {
      queuedRiderRef.current = privateReady && riderUrl ? riderUrl : null;
      void playChannel('driver', driverUrl);
    } else if (privateReady && riderUrl) {
      void playChannel('rider', riderUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn]);

  useEffect(() => {
    if (vad.recording) setMicDenied(false);
  }, [vad.recording]);

  // Silence handling: if the driver has not said anything for a while, surface
  // a one-tap prompt instead of leaving Rohan staring at a frozen screen.
  useEffect(() => {
    setNudge(false);
    if (!session || session.phase !== 'driver_turn') return undefined;
    if (busy || speaking || vad.recording || vad.starting || textOpen || acceptAsk != null) return undefined;
    const timer = window.setTimeout(() => setNudge(true), 9000);
    return () => clearTimeout(timer);
  }, [
    session?.id,
    session?.phase,
    turn,
    busy,
    speaking,
    vad.recording,
    vad.starting,
    textOpen,
    acceptAsk,
  ]);

  useEffect(() => {
    if (!textOpen) return undefined;
    const timer = window.setTimeout(() => {
      textPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 80);
    return () => clearTimeout(timer);
  }, [textOpen]);

  useEffect(() => {
    if (acceptAsk == null) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') setAcceptAsk(null); };
    document.addEventListener('keydown', onKey);
    const timer = window.setTimeout(() => acceptConfirmRef.current?.focus(), 60);
    return () => {
      document.removeEventListener('keydown', onKey);
      clearTimeout(timer);
    };
  }, [acceptAsk]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(null), 3800);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    clearTimeout(demoTimerRef.current);
    if (!session?.demo || !turn || demoDone) return undefined;
    if (session.phase !== 'driver_turn' || session.demoStep >= 2) return undefined;
    if (busy || vad.recording || textOpen || acceptAsk != null) return undefined;

    // Advance even when the browser blocks audio, so the scripted demo never
    // appears frozen. If audio is playing, give it room but still cap the wait.
    const delay = speaking ? 15000 : 1200;
    demoTimerRef.current = window.setTimeout(() => {
      void demoNext({ auto: true });
    }, delay);
    return () => clearTimeout(demoTimerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    session?.demo,
    session?.phase,
    session?.demoStep,
    session?.id,
    turn,
    demoDone,
    busy,
    speaking,
    vad.recording,
    textOpen,
    acceptAsk,
  ]);

  /* ------------------------------ render ---------------------------- */

  const ptt = {
    driverAudioRef,
    riderAudioRef,
    onDriverEnded: handleDriverEnded,
    onRiderEnded: handleRiderEnded,
    down: handlePttDown,
    up: handlePttUp,
    cancel: handlePttCancel,
    keyDown: handlePttKeyDown,
    keyUp: handlePttKeyUp,
  };

  return (
    <div className="app">
      {!session ? (
        <SetupScreen
          health={health}
          form={form}
          setForm={setForm}
          setupError={setupError}
          busy={busy}
          onStart={startSession}
          onDemo={startDemo}
          t={t}
          onToggleLang={toggleLang}
        />
      ) : (
        <RideScreen
          health={health}
          session={session}
          turn={turn}
          vad={vad}
          busy={busy}
          error={error}
          notice={notice}
          speaking={speaking}
          audioBlocked={audioBlocked}
          micDenied={micDenied}
          micSpeaker={micSpeaker}
          setMicSpeaker={setMicSpeaker}
          limitRevealed={limitRevealed}
          setLimitRevealed={setLimitRevealed}
          textOpen={textOpen}
          setTextOpen={setTextOpen}
          textSpeaker={textSpeaker}
          setTextSpeaker={setTextSpeaker}
          textValue={textValue}
          setTextValue={setTextValue}
          textPanelRef={textPanelRef}
          lastTranscript={lastTranscript}
          outputDeviceId={outputDeviceId}
          outputs={outputs}
          sinkSupported={sinkSupported}
          traffic={traffic}
          canRecord={canRecord}
          canStop={canStop}
          onDemoNext={() => demoNext()}
          onPlayDriver={() => toggleChannel('driver')}
          onPlayRider={() => toggleChannel('rider')}
          onRepeat={handleRepeat}
          onWalk={handleWalk}
          onOption={handleOption}
          onCounter={handleCounter}
          onOutputChange={handleOutputChange}
          onTextSubmit={sendText}
          onRetry={() => error?.retry?.()}
          onNewRide={handleNewRide}
          ptt={ptt}
          nudge={nudge}
          onAskFare={() => doAction('prompt_fare')}
        />
      )}

      <AcceptSheet
        amount={acceptAsk}
        onCancel={() => setAcceptAsk(null)}
        onConfirm={confirmAccept}
        confirmRef={acceptConfirmRef}
      />

      <audio ref={driverAudioRef} onEnded={handleDriverEnded} onError={() => handleAudioError('driver')} playsInline preload="auto" className="audio-el" />
      <audio ref={riderAudioRef} onEnded={handleRiderEnded} onError={() => handleAudioError('rider')} playsInline preload="auto" className="audio-el" />
    </div>
  );
}


