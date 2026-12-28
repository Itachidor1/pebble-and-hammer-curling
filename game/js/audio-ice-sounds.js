// audio-ice-sounds.js — every sound is synthesised, no audio files.
// The low rumble of granite on pebble, the crack of a take-out, brush hiss
// while sweeping, and a small rink-organ sting when an end is scored.

export class IceAudio {
  constructor() {
    this.ctx = null;
    this.rumbleGain = null;
    this.brushGain = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    try {
      this.ctx = new AudioContext();
      const noise = this.noiseBuffer();
      const mkLoop = (filterType, freq, q) => {
        const src = this.ctx.createBufferSource();
        src.buffer = noise; src.loop = true;
        const filter = this.ctx.createBiquadFilter();
        filter.type = filterType; filter.frequency.value = freq; filter.Q.value = q;
        const gain = this.ctx.createGain(); gain.gain.value = 0;
        src.connect(filter).connect(gain).connect(this.ctx.destination);
        src.start();
        return gain;
      };
      this.rumbleGain = mkLoop('lowpass', 220, 0.6);   // stone rumble
      this.brushGain = mkLoop('bandpass', 2600, 0.8);  // brush hiss
    } catch { this.ctx = null; }
  }

  noiseBuffer() {
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;   // pinkish, like ice noise
      data[i] = (last * 3.2 + white * 0.25) * 0.7;
    }
    return buf;
  }

  // Called every frame with the live stone's speed and sweep intensity.
  updateSlide(speed, sweepIntensity) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.rumbleGain.gain.setTargetAtTime(Math.min(0.34, speed * 0.045), t, 0.08);
    this.brushGain.gain.setTargetAtTime(sweepIntensity * 0.16, t, 0.05);
  }

  stoneClack(power) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1900 + Math.random() * 500, t);
    osc.frequency.exponentialRampToValueAtTime(700, t + 0.07);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(Math.min(0.5, 0.12 + power * 0.07), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t); osc.stop(t + 0.18);
  }

  releaseWhoosh() { this.blip(320, 90, 0.22, 'sine', 0.08); }
  buttonChime() { this.blip(880, 1320, 0.18, 'sine', 0.1); }

  endSting(scoredForPlayer) {
    if (!this.ctx || this.muted) return;
    const notes = scoredForPlayer ? [523, 659, 784] : [392, 330, 262];
    notes.forEach((f, i) => setTimeout(() => this.blip(f, f, 0.34, 'triangle', 0.12), i * 130));
  }

  blip(from, to, seconds, type, volume) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + seconds);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t); osc.stop(t + seconds + 0.02);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) this.updateSlide(0, 0);
    return this.muted;
  }
}
