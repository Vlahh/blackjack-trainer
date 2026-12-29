(function (root) {
  'use strict';

  let ctx = null;
  let enabled = true;

  function ensureContext() {
    if (!enabled) return null;
    const AudioCtx = root.AudioContext || root.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
    return ctx;
  }

  function playTone(freq, duration, type, gainPeak, startDelay) {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime + (startDelay || 0);
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak || 0.08, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playCard() {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime;
    const bufferSize = Math.floor(audio.sampleRate * 0.045);
    const buffer = audio.createBuffer(1, bufferSize, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const noise = audio.createBufferSource();
    noise.buffer = buffer;
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 1.2;
    const gain = audio.createGain();
    gain.gain.value = 0.09;
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(audio.destination);
    noise.start(now);
  }

  function playChip() {
    playTone(1550, 0.045, 'triangle', 0.055, 0);
    playTone(2320, 0.035, 'sine', 0.035, 0.015);
  }

  function playCorrect() {
    playTone(587.33, 0.09, 'sine', 0.055, 0);
    playTone(880, 0.12, 'sine', 0.055, 0.06);
  }

  function playMistake() {
    playTone(230, 0.15, 'sawtooth', 0.05, 0);
    playTone(185, 0.22, 'sawtooth', 0.055, 0.1);
  }

  function playHint() {
    playTone(523.25, 0.08, 'triangle', 0.05, 0);
    playTone(659.25, 0.11, 'triangle', 0.05, 0.05);
  }

  function playWin() {
    playTone(523.25, 0.1, 'triangle', 0.06, 0);
    playTone(659.25, 0.1, 'triangle', 0.06, 0.07);
    playTone(783.99, 0.18, 'triangle', 0.07, 0.14);
  }

  root.BlackjackAudio = {
    setEnabled: function (val) {
      enabled = !!val;
    },
    isEnabled: function () {
      return enabled;
    },
    playCard,
    playChip,
    playCorrect,
    playMistake,
    playHint,
    playWin,
  };
})(typeof window !== 'undefined' ? window : globalThis);
