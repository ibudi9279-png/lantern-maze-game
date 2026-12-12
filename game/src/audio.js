// Synthesised sound for Lantern Maze: no audio files, just a few WebAudio
// oscillators shaped into footsteps, a key chime, a shade sting and the
// little fanfare when the gate opens. Sound starts on the first input, as
// browsers require, and M or the Sound button silences it.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastStep = 0;
  }

  /** Create the context lazily inside a user gesture. */
  wake() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  /** One enveloped tone; the building block for every effect below. */
  tone(freq, seconds, { type = 'sine', gain = 0.12, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  /** Soft stone tap, throttled so running does not buzz. */
  step(dashing) {
    const now = performance.now();
    if (now - this.lastStep < (dashing ? 170 : 240)) return;
    this.lastStep = now;
    this.tone(dashing ? 190 : 150, 0.07, { type: 'triangle', gain: 0.045, slideTo: 90 });
  }

  bump() { this.tone(95, 0.12, { type: 'triangle', gain: 0.09, slideTo: 60 }); }
  chalk() { this.tone(1250, 0.06, { type: 'square', gain: 0.025, slideTo: 900 }); }

  key() {
    this.tone(1318, 0.16, { gain: 0.11 });
    this.tone(1760, 0.24, { gain: 0.11, delay: 0.09 });
    this.tone(2637, 0.3, { gain: 0.06, delay: 0.18 });
  }

  flask() {
    this.tone(420, 0.18, { type: 'triangle', gain: 0.1, slideTo: 760 });
    this.tone(840, 0.14, { gain: 0.05, delay: 0.1 });
  }

  gateLocked() {
    this.tone(220, 0.16, { type: 'square', gain: 0.05 });
    this.tone(185, 0.22, { type: 'square', gain: 0.05, delay: 0.13 });
  }

  shadeHit() {
    this.tone(660, 0.35, { type: 'sawtooth', gain: 0.07, slideTo: 140 });
    this.tone(98, 0.4, { type: 'triangle', gain: 0.13, slideTo: 55 });
  }

  win() {
    [523, 659, 784, 1046, 1318].forEach((f, i) =>
      this.tone(f, 0.34, { type: 'triangle', gain: 0.12, delay: i * 0.11 }));
  }

  lose() {
    [392, 330, 262, 196].forEach((f, i) =>
      this.tone(f, 0.36, { type: 'triangle', gain: 0.1, delay: i * 0.16 }));
  }
}
