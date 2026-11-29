import { useCallback, useEffect, useRef, useState } from 'react';

// Push-to-talk recorder with a small WebAudio VAD.
// The noise floor adapts to the room, so a steady auto/traffic rumble does not
// keep the recording alive. Speech starts the clock; ~900ms of quiet ends it.

const DEFAULTS = {
  maxMs: 12_000,
  minMs: 400,
  silenceMs: 900,
  startGraceMs: 120,
};

function pickMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported?.(type)) || '';
}

export default function useVadRecorder(options = {}) {
  const {
    onRecorded,
    onError,
    maxMs = DEFAULTS.maxMs,
    minMs = DEFAULTS.minMs,
    silenceMs = DEFAULTS.silenceMs,
    startGraceMs = DEFAULTS.startGraceMs,
  } = options;

  const onRecordedRef = useRef(onRecorded);
  const onErrorRef = useRef(onError);
  useEffect(() => { onRecordedRef.current = onRecorded; }, [onRecorded]);
  useEffect(() => { onErrorRef.current = onError; }, [onError]);

  const supported = typeof window !== 'undefined'
    && Boolean(navigator.mediaDevices?.getUserMedia)
    && typeof MediaRecorder !== 'undefined';

  const [recording, setRecording] = useState(false);
  const [starting, setStarting] = useState(false);
  const [level, setLevel] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  const streamRef = useRef(null);
  const ctxRef = useRef(null);
  const analyserRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const rafRef = useRef(0);
  const tickRef = useRef(0);
  const startedAtRef = useRef(0);
  const lastVoiceAtRef = useRef(0);
  const heardVoiceRef = useRef(false);
  const noiseFloorRef = useRef(0.006);
  const lastLevelPaintRef = useRef(0);
  const cancelledRef = useRef(false);
  const stoppingRef = useRef(false);
  const startingRef = useRef(false);
  const activeRef = useRef(false);
  const stopReasonRef = useRef(null);

  const cleanupMedia = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    clearInterval(tickRef.current);
    rafRef.current = 0;
    tickRef.current = 0;

    const stream = streamRef.current;
    if (stream) stream.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    const ctx = ctxRef.current;
    if (ctx && ctx.state !== 'closed') {
      try { void ctx.close(); } catch { /* ignore */ }
    }
    ctxRef.current = null;
    analyserRef.current = null;
    recorderRef.current = null;
    activeRef.current = false;

    setRecording(false);
    setLevel(0);
    setElapsed(0);
  }, []);

  const handleStop = useCallback(() => {
    const recorder = recorderRef.current;
    const mimeType = recorder?.mimeType || 'audio/webm';
    const blob = new Blob(chunksRef.current, { type: mimeType });
    const duration = performance.now() - startedAtRef.current;
    const reason = stopReasonRef.current;
    const heardVoice = heardVoiceRef.current;
    const wasCancelled = cancelledRef.current;

    chunksRef.current = [];
    stoppingRef.current = false;
    cleanupMedia();

    if (wasCancelled) return;
    if (!blob.size) {
      onErrorRef.current?.({ code: 'no_speech' });
      return;
    }
    if (duration < minMs) {
      onErrorRef.current?.({ code: 'too_short', duration });
      return;
    }
    if (!heardVoice && reason === 'max') {
      onErrorRef.current?.({ code: 'no_speech' });
      return;
    }

    onRecordedRef.current?.(blob, mimeType, { duration, reason });
  }, [cleanupMedia, minMs]);

  const finish = useCallback((reason) => {
    if (!activeRef.current || stoppingRef.current) return;
    stoppingRef.current = true;
    stopReasonRef.current = reason;
    cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;

    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        handleStop();
      }
    } else {
      handleStop();
    }
  }, [handleStop]);

  const start = useCallback(async () => {
    if (!supported || activeRef.current || startingRef.current) return;

    startingRef.current = true;
    cancelledRef.current = false;
    stoppingRef.current = false;
    stopReasonRef.current = null;
    heardVoiceRef.current = false;
    noiseFloorRef.current = 0.006;
    chunksRef.current = [];
    setStarting(true);
    setElapsed(0);
    setLevel(0);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });

      if (cancelledRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      let ctx = null;
      let analyser = null;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        try {
          ctx = new AudioCtx();
          if (ctx.state === 'suspended') await ctx.resume();
          const source = ctx.createMediaStreamSource(stream);
          analyser = ctx.createAnalyser();
          analyser.fftSize = 1024;
          analyser.smoothingTimeConstant = 0.45;
          source.connect(analyser);
        } catch {
          try { void ctx?.close(); } catch { /* ignore */ }
          ctx = null;
          analyser = null;
        }
      }

      const mimeType = pickMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      streamRef.current = stream;
      ctxRef.current = ctx;
      analyserRef.current = analyser;
      recorderRef.current = recorder;
      activeRef.current = true;
      startedAtRef.current = performance.now();
      lastVoiceAtRef.current = startedAtRef.current;
      lastLevelPaintRef.current = 0;

      recorder.ondataavailable = (event) => {
        if (event.data?.size) chunksRef.current.push(event.data);
      };
      recorder.onstop = handleStop;
      recorder.start(100);

      setRecording(true);
      setStarting(false);

      tickRef.current = window.setInterval(() => {
        const ms = performance.now() - startedAtRef.current;
        setElapsed(ms);
        if (ms >= maxMs) finish('max');
      }, 100);

      const loop = () => {
        if (!activeRef.current) return;
        const now = performance.now();
        const ms = now - startedAtRef.current;

        let rms = 0;
        if (analyserRef.current) {
          const data = new Float32Array(analyserRef.current.fftSize);
          analyserRef.current.getFloatTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i += 1) sum += data[i] * data[i];
          rms = Math.sqrt(sum / data.length);
        }

        // Fast fall toward quiet, slow rise on sustained noise.
        const floor = noiseFloorRef.current;
        noiseFloorRef.current = rms < floor
          ? floor * 0.85 + rms * 0.15
          : floor * 0.995 + rms * 0.005;

        const threshold = Math.max(0.012, noiseFloorRef.current * 2.2);
        if (rms > threshold) {
          lastVoiceAtRef.current = now;
          if (ms > startGraceMs) heardVoiceRef.current = true;
        }

        if (now - lastLevelPaintRef.current > 55) {
          lastLevelPaintRef.current = now;
          setLevel(Math.min(1, rms / Math.max(0.08, threshold * 3)));
        }

        if (
          ms >= minMs
          && heardVoiceRef.current
          && now - lastVoiceAtRef.current >= silenceMs
        ) {
          finish('silence');
          return;
        }

        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch (error) {
      cleanupMedia();
      const code = error?.name === 'NotAllowedError' || error?.name === 'SecurityError'
        ? 'mic_denied'
        : 'mic_unavailable';
      onErrorRef.current?.({ code, error });
    } finally {
      startingRef.current = false;
      setStarting(false);
    }
  }, [supported, maxMs, minMs, silenceMs, startGraceMs, finish, handleStop, cleanupMedia]);

  const stop = useCallback(() => {
    if (activeRef.current) finish('manual');
  }, [finish]);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    if (activeRef.current) {
      finish('cancel');
      return;
    }
    cleanupMedia();
  }, [finish, cleanupMedia]);

  const toggle = useCallback(() => {
    if (activeRef.current) stop();
    else void start();
  }, [start, stop]);

  useEffect(() => () => {
    cancelledRef.current = true;
    if (activeRef.current) {
      try { recorderRef.current?.stop(); } catch { /* ignore */ }
    }
    cleanupMedia();
  }, [cleanupMedia]);

  return {
    supported,
    recording,
    starting,
    level,
    elapsed,
    start,
    stop,
    cancel,
    toggle,
  };
}
