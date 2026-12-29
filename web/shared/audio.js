// 8-bit 复古像素拟音合成器（默认静音防社死，设置页可开/调音量）
class PixelAudio {
  constructor() {
    this.enabled = false;
    this.volume = 0.45;
    this.ctx = null;
  }

  configure(enabled, volume) {
    this.enabled = Boolean(enabled);
    this.volume = typeof volume === 'number' ? Math.max(0, Math.min(1, volume)) : 0.45;
  }

  _ensureCtx() {
    if (!this.enabled || this.volume <= 0.01) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _tone(freq, dur, type = 'square', gainScale = 0.16, slideTo = null) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    gain.gain.setValueAtTime(this.volume * gainScale, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  crunch() {
    this._tone(420, 0.05, 'square', 0.12, 220);
    setTimeout(() => this._tone(520, 0.05, 'square', 0.10, 280), 65);
  }

  pet() {
    this._tone(580, 0.07, 'triangle', 0.16, 780);
    setTimeout(() => this._tone(780, 0.09, 'triangle', 0.14, 960), 75);
  }

  bite() {
    this._tone(880, 0.08, 'sawtooth', 0.22, 320);
    setTimeout(() => this._tone(620, 0.12, 'sawtooth', 0.20, 180), 80);
  }

  sweep() {
    this._tone(240, 0.09, 'triangle', 0.12, 160);
    setTimeout(() => this._tone(310, 0.08, 'triangle', 0.10, 190), 85);
  }

  knock() {
    this._tone(180, 0.05, 'sine', 0.20, 90);
    setTimeout(() => this._tone(170, 0.05, 'sine', 0.18, 85), 90);
  }

  scan() {
    this._tone(440, 0.25, 'sine', 0.14, 1120);
  }

  coin() {
    this._tone(987, 0.06, 'square', 0.10);
    setTimeout(() => this._tone(1318, 0.12, 'square', 0.10), 65);
  }

  splash() {
    this._tone(360, 0.07, 'triangle', 0.12, 540);
    setTimeout(() => this._tone(540, 0.08, 'triangle', 0.10, 420), 65);
  }
}

window.pixelAudio = new PixelAudio();
