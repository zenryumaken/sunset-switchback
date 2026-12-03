// Synthesised sound, no audio files: a two-oscillator engine hum whose pitch
// follows speed, filtered-noise skid, and short blips for the countdown,
// checkpoints, boost and the finish fanfare. Everything is guarded so the
// game plays silently when audio is unavailable or muted.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let skidFilter = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      return null;
    }
    return ctx;
  }

  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  function blip(freq, seconds, type, volume, when = 0) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    try {
      const t = c.currentTime + when;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      osc.connect(gain).connect(c.destination);
      osc.start(t);
      osc.stop(t + seconds + 0.02);
    } catch {
      // Audio is decoration; never let it break the game.
    }
  }

  function noiseBurst(seconds, volume, filterFreq) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    try {
      const len = Math.max(1, Math.floor(c.sampleRate * seconds));
      const buffer = c.createBuffer(1, len, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const source = c.createBufferSource();
      source.buffer = buffer;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq;
      const gain = c.createGain();
      gain.gain.value = volume;
      source.connect(filter).connect(gain).connect(c.destination);
      source.start();
    } catch {
      // Ignore.
    }
  }

  return {
    unlock,
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (muted) this.setEngine(0, false);
      return muted;
    },

    /** Start the engine loop (called when a race starts). */
    startEngine() {
      if (muted) return;
      const c = ensure();
      if (!c || engineOsc) return;
      try {
        engineOsc = c.createOscillator();
        engineOsc2 = c.createOscillator();
        engineGain = c.createGain();
        engineOsc.type = 'sawtooth';
        engineOsc2.type = 'square';
        engineOsc.frequency.value = 70;
        engineOsc2.frequency.value = 35;
        engineGain.gain.value = 0.0;
        const filter = c.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 900;
        engineOsc.connect(filter);
        engineOsc2.connect(filter);
        filter.connect(engineGain).connect(c.destination);
        engineOsc.start();
        engineOsc2.start();
      } catch {
        engineOsc = null;
      }
    },

    /** Engine pitch follows speed (0..1); call every frame while racing. */
    setEngine(speedNorm, racing) {
      if (!engineOsc || !ctx) return;
      try {
        const t = ctx.currentTime;
        const target = muted || !racing ? 0 : 0.045 + speedNorm * 0.05;
        engineGain.gain.setTargetAtTime(target, t, 0.08);
        engineOsc.frequency.setTargetAtTime(65 + speedNorm * 190, t, 0.06);
        engineOsc2.frequency.setTargetAtTime(32 + speedNorm * 95, t, 0.06);
      } catch {
        // Ignore.
      }
    },

    /** Looping skid noise while drifting or sliding off-track. */
    setSkid(on) {
      if (!ctx) return;
      try {
        if (on && !skidSource) {
          const len = Math.floor(ctx.sampleRate * 0.5);
          const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
          const data = buffer.getChannelData(0);
          for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
          skidSource = ctx.createBufferSource();
          skidSource.buffer = buffer;
          skidSource.loop = true;
          skidFilter = ctx.createBiquadFilter();
          skidFilter.type = 'bandpass';
          skidFilter.frequency.value = 1400;
          skidGain = ctx.createGain();
          skidGain.gain.value = 0;
          skidSource.connect(skidFilter).connect(skidGain).connect(ctx.destination);
          skidSource.start();
        }
        if (skidGain) skidGain.gain.setTargetAtTime(on && !muted ? 0.05 : 0, ctx.currentTime, 0.05);
      } catch {
        // Ignore.
      }
    },

    countBeep(final) {
      blip(final ? 880 : 440, final ? 0.5 : 0.18, 'sine', 0.16);
    },
    checkpoint() {
      blip(660, 0.12, 'triangle', 0.12);
      blip(990, 0.18, 'triangle', 0.1, 0.07);
    },
    boost() {
      noiseBurst(0.35, 0.14, 2600);
      blip(220, 0.3, 'sawtooth', 0.06);
    },
    bump() {
      noiseBurst(0.12, 0.12, 500);
      blip(140, 0.12, 'square', 0.08);
    },
    finish() {
      [523, 659, 784, 1047].forEach((f, i) => blip(f, 0.35, 'triangle', 0.14, i * 0.12));
    },
  };
}
