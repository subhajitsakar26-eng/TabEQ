/**
 * TabEQ — MAIN World Web Audio Engine
 * Runs inside each tab's isolated JS context to process <audio> and <video>
 * elements with zero cross-tab interference.
 *
 * Audio Graph:
 *   MediaElementAudioSourceNode(s)
 *     -> BiquadFilterNode[0..9] (32Hz..16kHz)
 *     -> GainNode (0.0 .. 2.5+)
 *     -> DynamicsCompressorNode (soft anti-clipping limiter)
 *     -> AnalyserNode (real-time 10-band FFT visualizer)
 *     -> AudioContext.destination
 */
(() => {
  if (window.__TABEQ_ENGINE_LOADED__) return;
  window.__TABEQ_ENGINE_LOADED__ = true;

  const BAND_FREQS = [
    55, 77, 110, 156, 220, 311, 440, 622, 880,
    1200, 1800, 2500, 3500, 5000, 7000, 10000, 14000, 20000
  ];
  const BAND_TYPES = [
    'lowshelf',
    'peaking', 'peaking', 'peaking', 'peaking', 'peaking', 'peaking', 'peaking', 'peaking',
    'peaking', 'peaking', 'peaking', 'peaking', 'peaking', 'peaking', 'peaking', 'peaking',
    'highshelf'
  ];

  const connectedElements = new WeakSet();
  const observedElements = new WeakSet();
  const activeMediaElements = new Set();

  let audioCtx = null;
  let filters = [];
  let gainNode = null;
  let limiterNode = null;
  let analyserNode = null;
  let freqData = null;

  let state = {
    volume: 100,
    muted: false,
    eqEnabled: true,
    gains: new Array(18).fill(0)
  };

  let drmDetected = false;
  let suspendTimer = null;
  let visualizerInterval = null;
  let isVisualizerActive = false;

  function isNeutralState() {
    return (
      !state.muted &&
      state.volume === 100 &&
      (!state.eqEnabled || state.gains.every((g) => Math.abs(g) < 0.01))
    );
  }

  function emitStatus() {
    const hasPlayingMedia = Array.from(activeMediaElements).some(
      (el) => !el.paused && !el.ended && el.readyState > 0
    );
    window.postMessage(
      {
        source: 'TABEQ_MAIN',
        type: 'STATUS',
        payload: {
          drmDetected,
          hasMedia: activeMediaElements.size > 0,
          hasPlayingMedia,
          engineActive: Boolean(audioCtx && audioCtx.state === 'running')
        }
      },
      '*'
    );
  }

  function clampDb(val) {
    return Math.max(-40, Math.min(24, Number(val) || 0));
  }

  function ensureAudioGraph() {
    if (audioCtx) return audioCtx;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    audioCtx = new AudioCtx({ latencyHint: 'playback' });

    // Create 18-band 1/3-octave EQ chain
    filters = BAND_FREQS.map((freq, idx) => {
      const filter = audioCtx.createBiquadFilter();
      filter.type = BAND_TYPES[idx];
      filter.frequency.value = freq;
      if (filter.type === 'peaking') {
        filter.Q.value = 1.8;
      }
      filter.gain.value = state.eqEnabled ? clampDb(state.gains[idx]) : 0;
      return filter;
    });

    for (let i = 0; i < filters.length - 1; i++) {
      filters[i].connect(filters[i + 1]);
    }

    gainNode = audioCtx.createGain();
    gainNode.gain.value = state.muted ? 0 : state.volume / 100;

    // Transparent soft limiter to prevent clipping on hot presets or >100% boost
    limiterNode = audioCtx.createDynamicsCompressor();
    limiterNode.threshold.value = -1.5;
    limiterNode.knee.value = 6;
    limiterNode.ratio.value = 12;
    limiterNode.attack.value = 0.002;
    limiterNode.release.value = 0.08;

    analyserNode = audioCtx.createAnalyser();
    analyserNode.fftSize = 512;
    analyserNode.smoothingTimeConstant = 0.76;
    freqData = new Uint8Array(analyserNode.frequencyBinCount);

    filters[filters.length - 1].connect(gainNode);
    gainNode.connect(limiterNode);
    limiterNode.connect(analyserNode);
    analyserNode.connect(audioCtx.destination);

    return audioCtx;
  }

  function applyAudioParams() {
    if (!audioCtx || !gainNode) return;
    const now = audioCtx.currentTime;
    const peak = state.eqEnabled ? Math.max(0, ...state.gains.map(clampDb)) : 0;
    const targetGain = (state.muted ? 0 : Math.max(0, Math.min(3, state.volume / 100))) * Math.pow(10, -peak * 0.5 / 20);
    gainNode.gain.setTargetAtTime(targetGain, now, 0.02);

    filters.forEach((filter, idx) => {
      const targetDb = state.eqEnabled ? clampDb(state.gains[idx]) : 0;
      filter.gain.setTargetAtTime(targetDb, now, 0.025);
    });
  }

  function checkDrm(el) {
    if (el.mediaKeys) {
      drmDetected = true;
      emitStatus();
      return true;
    }
    return false;
  }

  function attachMediaElement(el) {
    if (!el || !(el instanceof HTMLMediaElement)) return;

    if (!observedElements.has(el)) {
      observedElements.add(el);
      activeMediaElements.add(el);

      el.addEventListener('encrypted', () => {
        drmDetected = true;
        emitStatus();
      }, { passive: true });

      el.addEventListener('play', () => {
        clearTimeout(suspendTimer);
        if (checkDrm(el)) return;
        if (!isNeutralState() || isVisualizerActive) {
          connectElementToGraph(el);
          if (audioCtx && audioCtx.state === 'suspended') {
            audioCtx.resume().catch(() => {});
          }
        }
        emitStatus();
      }, { passive: true });

      el.addEventListener('pause', scheduleSuspendIfIdle, { passive: true });
      el.addEventListener('ended', scheduleSuspendIfIdle, { passive: true });
    }

    if (!isNeutralState() || isVisualizerActive) {
      connectElementToGraph(el);
    }
  }

  function connectElementToGraph(el) {
    if (connectedElements.has(el)) return;
    if (checkDrm(el)) return;

    try {
      const ctx = ensureAudioGraph();
      if (!ctx) return;

      const source = ctx.createMediaElementSource(el);
      source.connect(filters[0]);
      connectedElements.add(el);

      if (ctx.state === 'suspended' && !el.paused) {
        ctx.resume().catch(() => {});
      }
      applyAudioParams();
      emitStatus();
    } catch (err) {
      if (err && err.name === 'SecurityError') {
        drmDetected = true;
        emitStatus();
      }
    }
  }

  function connectAllActiveElements() {
    activeMediaElements.forEach((el) => {
      if (el.isConnected || !el.paused) {
        connectElementToGraph(el);
      }
    });
  }

  function scheduleSuspendIfIdle() {
    clearTimeout(suspendTimer);
    suspendTimer = setTimeout(() => {
      const anyPlaying = Array.from(activeMediaElements).some(
        (el) => !el.paused && !el.ended
      );
      if (!anyPlaying && audioCtx && audioCtx.state === 'running') {
        audioCtx.suspend().catch(() => {});
        emitStatus();
      }
    }, 15000);
  }

  function computeSpectrum() {
    if (!analyserNode || !freqData || !audioCtx || audioCtx.state !== 'running') {
      return null;
    }
    analyserNode.getByteFrequencyData(freqData);
    const sampleRate = audioCtx.sampleRate || 48000;
    const binHz = sampleRate / analyserNode.fftSize;

    return BAND_FREQS.map((freq) => {
      const low = freq * 0.82;
      const high = freq * 1.22;
      const startBin = Math.max(0, Math.floor(low / binHz));
      const endBin = Math.min(freqData.length - 1, Math.ceil(high / binHz));
      let sum = 0;
      let count = 0;
      for (let i = startBin; i <= endBin; i++) {
        sum += freqData[i];
        count++;
      }
      const avg = count > 0 ? sum / count : 0;
      return Math.min(1, avg / 230);
    });
  }

  function startVisualizerStream() {
    if (isVisualizerActive) return;
    isVisualizerActive = true;
    connectAllActiveElements();
    if (audioCtx && audioCtx.state === 'suspended') {
      const anyPlaying = Array.from(activeMediaElements).some((el) => !el.paused && !el.ended);
      if (anyPlaying) audioCtx.resume().catch(() => {});
    }
    visualizerInterval = setInterval(() => {
      const bands = computeSpectrum();
      if (bands) {
        window.postMessage(
          { source: 'TABEQ_MAIN', type: 'SPECTRUM', payload: bands },
          '*'
        );
      }
    }, 45);
  }

  function stopVisualizerStream() {
    isVisualizerActive = false;
    clearInterval(visualizerInterval);
    visualizerInterval = null;
  }

  // Hook HTMLMediaElement.prototype.play to catch detached `new Audio()` elements
  const originalPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) {
    try {
      attachMediaElement(this);
    } catch (_) {
      // Never interfere with native media playback
    }
    return originalPlay.apply(this, args);
  };

  // Scan existing media elements and observe DOM additions
  function scanDocument() {
    const mediaEls = document.querySelectorAll('audio, video');
    mediaEls.forEach(attachMediaElement);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scanDocument, { once: true });
  } else {
    scanDocument();
  }

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (node instanceof HTMLMediaElement) {
          attachMediaElement(node);
        } else if (node instanceof Element) {
          node.querySelectorAll('audio, video').forEach(attachMediaElement);
        }
      }
    }
  });

  const rootTarget = document.documentElement || document;
  if (rootTarget) {
    observer.observe(rootTarget, { childList: true, subtree: true });
  }

  // Listen for commands from ISOLATED world bridge
  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || event.data.source !== 'TABEQ_BRIDGE') {
      return;
    }

    const { type, payload } = event.data;

    if (type === 'APPLY_STATE' && payload) {
      state = {
        volume: typeof payload.volume === 'number' ? payload.volume : 100,
        muted: Boolean(payload.muted),
        eqEnabled: payload.eqEnabled !== false,
        gains: Array.isArray(payload.gains) && payload.gains.length === 18
          ? payload.gains
          : state.gains
      };

      if (!isNeutralState()) {
        connectAllActiveElements();
        if (audioCtx && audioCtx.state === 'suspended') {
          const anyPlaying = Array.from(activeMediaElements).some((el) => !el.paused && !el.ended);
          if (anyPlaying) audioCtx.resume().catch(() => {});
        }
      }
      applyAudioParams();
      emitStatus();
    } else if (type === 'START_VISUALIZER') {
      startVisualizerStream();
    } else if (type === 'STOP_VISUALIZER') {
      stopVisualizerStream();
    } else if (type === 'GET_STATUS') {
      scanDocument();
      emitStatus();
    }
  });

  window.addEventListener('pagehide', () => {
    stopVisualizerStream();
    if (audioCtx && audioCtx.state === 'running') {
      audioCtx.suspend().catch(() => {});
    }
  });
})();
