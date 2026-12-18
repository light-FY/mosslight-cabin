/**
 * A small, fully procedural forest soundscape.
 *
 * Everything is synthesised in the browser: a soft band-limited breeze, a
 * leaf rustle layer and an occasional five-note wind chime. No recordings or
 * network requests are involved. The master chain starts with a steep-enough
 * high-pass at 180 Hz so the noise beds do not turn into a low-frequency hum.
 *
 * Note: this has been level-checked by construction, not auditioned on phone,
 * laptop speakers and headphones like a finished musical mix. If you plan to
 * use it in production, give it a proper listening pass.
 */
export class ForestAudio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.master = null;
    this.compressor = null;
    this.windGain = null;
    this.leafGain = null;
    this.chimeTimer = null;
    this.suspendTimer = null;
    this.sources = [];
  }

  _makeNoiseBuffer(ctx) {
    const length = Math.floor(ctx.sampleRate * 7);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel += 1) {
      const data = buffer.getChannelData(channel);
      let last = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        // Gently rounded noise is more like wind through needles than raw static.
        last = last * 0.26 + white * 0.74;
        data[i] = last;
      }
    }
    return buffer;
  }

  _connectLfo(ctx, targetParam, frequency, depth) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    const gain = ctx.createGain();
    gain.gain.value = depth;
    osc.connect(gain);
    gain.connect(targetParam);
    osc.start();
    this.sources.push(osc);
  }

  async _ensure() {
    if (this.ctx) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      throw new Error('Web Audio is not supported in this browser.');
    }
    const ctx = new AudioContextClass();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);

    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 180;
    highpass.Q.value = 0.55;

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -22;
    this.compressor.knee.value = 22;
    this.compressor.ratio.value = 2.2;
    this.compressor.attack.value = 0.025;
    this.compressor.release.value = 0.45;
    this.compressor.connect(highpass);
    highpass.connect(this.master);

    const noise = this._makeNoiseBuffer(ctx);

    // Breeze through needles: rounded noise, low-passed and breathing slowly.
    const breeze = ctx.createBufferSource();
    breeze.buffer = noise;
    breeze.loop = true;
    const breezeFilter = ctx.createBiquadFilter();
    breezeFilter.type = 'bandpass';
    breezeFilter.frequency.value = 540;
    breezeFilter.Q.value = 0.42;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.105;
    breeze.connect(breezeFilter);
    breezeFilter.connect(this.windGain);
    this.windGain.connect(this.compressor);
    this._connectLfo(ctx, this.windGain.gain, 0.075, 0.036);
    breeze.start();
    this.sources.push(breeze);

    // Leaves answering a little higher up in the canopy.
    const leaves = ctx.createBufferSource();
    leaves.buffer = noise;
    leaves.loop = true;
    leaves.playbackRate.value = 1.13;
    const leafHigh = ctx.createBiquadFilter();
    leafHigh.type = 'highpass';
    leafHigh.frequency.value = 1900;
    leafHigh.Q.value = 0.4;
    const leafBand = ctx.createBiquadFilter();
    leafBand.type = 'bandpass';
    leafBand.frequency.value = 3700;
    leafBand.Q.value = 0.8;
    this.leafGain = ctx.createGain();
    this.leafGain.gain.value = 0.032;
    leaves.connect(leafHigh);
    leafHigh.connect(leafBand);
    leafBand.connect(this.leafGain);
    this.leafGain.connect(this.compressor);
    this._connectLfo(ctx, this.leafGain.gain, 0.11, 0.012);
    leaves.start();
    this.sources.push(leaves);
  }

  async enable() {
    await this._ensure();
    if (this.suspendTimer) {
      clearTimeout(this.suspendTimer);
      this.suspendTimer = null;
    }
    await this.ctx.resume();
    this.enabled = true;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(0.86, now, 0.7);
    this._scheduleChime();
  }

  async disable() {
    this.enabled = false;
    if (this.chimeTimer) {
      clearTimeout(this.chimeTimer);
      this.chimeTimer = null;
    }
    if (this.ctx && this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(0, now, 0.16);
      this.suspendTimer = setTimeout(() => {
        if (!this.enabled && this.ctx) this.ctx.suspend().catch(() => {});
      }, 850);
    }
  }

  async toggle() {
    if (this.enabled) {
      await this.disable();
      return false;
    }
    await this.enable();
    return true;
  }

  _scheduleChime() {
    if (this.chimeTimer) clearTimeout(this.chimeTimer);
    if (!this.enabled) return;
    this.chimeTimer = setTimeout(() => {
      if (this.enabled) this._playChime();
      this._scheduleChime();
    }, 7200 + Math.random() * 6500);
  }

  _playChime() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const now = ctx.currentTime + 0.05;
    const first = Math.floor(Math.random() * 3);
    const pattern = [notes[first], notes[first + 2 + Math.floor(Math.random() * 2)]];
    pattern.forEach((freq, index) => {
      const start = now + index * (0.22 + Math.random() * 0.3);
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const harmonic = ctx.createOscillator();
      harmonic.type = 'sine';
      harmonic.frequency.value = freq * 2.01;
      const gain = ctx.createGain();
      const harmonicGain = ctx.createGain();
      harmonicGain.gain.value = 0.12;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.046 - index * 0.007, start + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 3.7 - index * 0.4);
      osc.connect(gain);
      harmonic.connect(harmonicGain);
      harmonicGain.connect(gain);
      gain.connect(this.compressor);
      osc.start(start);
      harmonic.start(start);
      osc.stop(start + 4.1);
      harmonic.stop(start + 4.1);
    });
  }

  dispose() {
    if (this.chimeTimer) clearTimeout(this.chimeTimer);
    if (this.suspendTimer) clearTimeout(this.suspendTimer);
    this.sources.forEach((source) => {
      try {
        source.stop();
      } catch {
        // already stopped
      }
    });
    if (this.ctx) this.ctx.close().catch(() => {});
  }
}

