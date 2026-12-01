(function () {
  const TK = (window.TurboKacis = window.TurboKacis || {});

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.initialized = false;
      this.sirenOsc = null;
      this.sirenGain = null;
      this.heliGain = null;
      this.heliOsc = null;
      this.engineOsc = null;
      this.engineGain = null;
      this.lockBeepTimer = 0;
      this.sirenPhase = 0;
      this.heliPhase = 0;
    }

    unlock() {
      if (this.initialized) {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      try {
        this.ctx = new AudioCtx();
        this.initialized = true;
        this._setupContinuousLoops();
      } catch (e) {
        this.initialized = false;
      }
    }

    _setupContinuousLoops() {
      if (!this.ctx) return;

      // Engine hum
      const engFilter = this.ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 260;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;

      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 65;

      this.engineOsc.connect(engFilter);
      engFilter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();

      // Police siren
      const sirenFilter = this.ctx.createBiquadFilter();
      sirenFilter.type = 'bandpass';
      sirenFilter.frequency.value = 850;
      sirenFilter.Q.value = 2.0;

      this.sirenGain = this.ctx.createGain();
      this.sirenGain.gain.value = 0;

      this.sirenOsc = this.ctx.createOscillator();
      this.sirenOsc.type = 'triangle';
      this.sirenOsc.frequency.value = 640;

      this.sirenOsc.connect(sirenFilter);
      sirenFilter.connect(this.sirenGain);
      this.sirenGain.connect(this.ctx.destination);
      this.sirenOsc.start();

      // Helicopter low rotor thump
      const heliFilter = this.ctx.createBiquadFilter();
      heliFilter.type = 'lowpass';
      heliFilter.frequency.value = 140;

      this.heliGain = this.ctx.createGain();
      this.heliGain.gain.value = 0;

      this.heliOsc = this.ctx.createOscillator();
      this.heliOsc.type = 'sawtooth';
      this.heliOsc.frequency.value = 46;

      this.heliOsc.connect(heliFilter);
      heliFilter.connect(this.heliGain);
      this.heliGain.connect(this.ctx.destination);
      this.heliOsc.start();
    }

    toggle() {
      this.enabled = !this.enabled;
      if (!this.enabled) {
        this.silenceLoops();
      }
      return this.enabled;
    }

    silenceLoops() {
      if (!this.ctx || !this.initialized) return;
      const now = this.ctx.currentTime;
      if (this.engineGain) this.engineGain.gain.setTargetAtTime(0, now, 0.05);
      if (this.sirenGain) this.sirenGain.gain.setTargetAtTime(0, now, 0.05);
      if (this.heliGain) this.heliGain.gain.setTargetAtTime(0, now, 0.05);
    }

    updateLoops(dt, state) {
      if (!this.enabled || !this.initialized || !this.ctx || this.ctx.state !== 'running') {
        return;
      }
      const now = this.ctx.currentTime;

      // Engine sound scales with speed
      const speedRatio = TK.clamp(state.speed / 360, 0.3, 1.4);
      this.engineOsc.frequency.setTargetAtTime(52 + speedRatio * 62 + (state.nitro ? 24 : 0), now, 0.06);
      this.engineGain.gain.setTargetAtTime(0.032, now, 0.08);

      // Siren proximity
      this.sirenPhase += dt * 4.4;
      const sirenProx = TK.clamp(1 - state.nearestPoliceDist / 680, 0, 1);
      const sirenFreq = 610 + Math.sin(this.sirenPhase) * 195;
      this.sirenOsc.frequency.setTargetAtTime(sirenFreq, now, 0.04);
      this.sirenGain.gain.setTargetAtTime(sirenProx * 0.042, now, 0.08);

      // Helicopter rotor whump
      this.heliPhase += dt * 16;
      const heliProx = TK.clamp(1 - state.nearestHeliDist / 650, 0, 1);
      const thump = 0.5 + 0.5 * Math.sin(this.heliPhase);
      this.heliGain.gain.setTargetAtTime(heliProx * thump * 0.07, now, 0.03);

      // Helicopter spotlight lock-on warning ping
      if (state.heliLock > 0.08) {
        this.lockBeepTimer -= dt;
        const interval = TK.lerp(0.42, 0.11, state.heliLock);
        if (this.lockBeepTimer <= 0) {
          this.lockBeepTimer = interval;
          this._playTone(880 + state.heliLock * 520, 'square', 0.055, 0.045);
        }
      } else {
        this.lockBeepTimer = 0;
      }
    }

    _playTone(freq, type, duration, volume, endFreq) {
      if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    _playNoise(duration, volume, filterFreq) {
      if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const sampleCount = Math.floor(this.ctx.sampleRate * duration);
      const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(filterFreq || 900, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now);
    }

    playCrash(intensity) {
      const v = TK.clamp(intensity || 0.7, 0.25, 1);
      this._playNoise(0.16, 0.14 * v, 650);
      this._playTone(135, 'triangle', 0.14, 0.12 * v, 42);
    }

    playFlip() {
      this._playNoise(0.24, 0.14, 1200);
      this._playTone(210, 'sawtooth', 0.22, 0.08, 65);
    }

    playExplosion() {
      this._playNoise(0.45, 0.22, 480);
      this._playTone(110, 'sawtooth', 0.4, 0.15, 28);
    }

    playCheckpoint() {
      this._playTone(587, 'triangle', 0.11, 0.12);
      setTimeout(() => this._playTone(880, 'triangle', 0.16, 0.12), 85);
      setTimeout(() => this._playTone(1174, 'sine', 0.22, 0.11), 170);
    }

    playEscapeOpen() {
      const notes = [523, 659, 784, 1046];
      notes.forEach((n, idx) => {
        setTimeout(() => this._playTone(n, 'square', 0.14, 0.075), idx * 90);
      });
    }

    playPowerup(kind) {
      if (kind === 'nitro') {
        this._playTone(260, 'sawtooth', 0.28, 0.09, 780);
      } else if (kind === 'jammer') {
        this._playTone(960, 'sine', 0.3, 0.1, 220);
      } else {
        this._playTone(440, 'triangle', 0.12, 0.1, 660);
        setTimeout(() => this._playTone(660, 'triangle', 0.16, 0.1, 880), 90);
      }
    }

    playEmpDrop() {
      this._playTone(720, 'sawtooth', 0.22, 0.09, 180);
      this._playNoise(0.22, 0.1, 1400);
    }

    playPropSmash() {
      this._playNoise(0.08, 0.055, 1600);
    }

    playWin() {
      this.silenceLoops();
      const melody = [523, 659, 784, 1046, 1318];
      melody.forEach((f, i) => {
        setTimeout(() => this._playTone(f, 'triangle', 0.22, 0.12), i * 100);
      });
    }

    playLose() {
      this.silenceLoops();
      const melody = [392, 349, 311, 220];
      melody.forEach((f, i) => {
        setTimeout(() => this._playTone(f, 'sawtooth', 0.24, 0.09, f * 0.88), i * 130);
      });
    }
  }

  TK.SoundEngine = SoundEngine;
})();
