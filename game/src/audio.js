// Turbo Tiki Kart — tiny WebAudio synth: engine hum, pickups, boost, fanfare.
// No audio files, everything is oscillators + noise, created on first input.
'use strict';

const Sound = (() => {
  let ctx = null, engineOsc = null, engineGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineGain = ctx.createGain(); engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 700;
      engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      return true;
    } catch (e) { return false; }
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }

  return {
    unlock: ensure,
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    get muted() { return muted; },
    engine(speed01, racing) {
      if (!ctx || !engineGain) return;
      const target = (!muted && racing) ? 0.028 + speed01 * 0.05 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(55 + speed01 * 165, ctx.currentTime, 0.06);
    },
    beep(final) { tone(final ? 880 : 440, final ? 0.45 : 0.18, 'square', 0.14); },
    coin() { tone(1320, 0.09, 'square', 0.08); tone(1760, 0.14, 'square', 0.08, null, 0.07); },
    item() { tone(660, 0.1, 'triangle', 0.14, 990); tone(990, 0.16, 'triangle', 0.14, 1320, 0.09); },
    boost() { tone(220, 0.5, 'sawtooth', 0.1, 880); },
    slip() { tone(900, 0.35, 'sine', 0.14, 180); },
    shield() { tone(520, 0.25, 'sine', 0.12, 1040); },
    bump() { tone(120, 0.12, 'square', 0.1, 70); },
    lap() { tone(784, 0.14, 'square', 0.12); tone(1047, 0.22, 'square', 0.12, null, 0.13); },
    fanfare() {
      [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
        tone(f, 0.24, 'square', 0.13, null, i * 0.15));
    }
  };
})();
