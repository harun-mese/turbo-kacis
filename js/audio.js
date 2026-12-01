(function () {
  const TK = (window.TurboKacis = window.TurboKacis || {});

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.initialized = false;
      this.settings = Object.assign({}, TK.AUDIO_DEFAULTS || {
        engine: true,
        drift: true,
        siren: true,
        heli: true
      });

      // Continuous synth nodes
      this.engineOsc = null;
      this.engineSubOsc = null;
      this.engineFilter = null;
      this.engineGain = null;

      this.driftNoise = null;
      this.driftFilter = null;
      this.driftGain = null;
      this.driftSquealOsc = null;
      this.driftSquealGain = null;

      this.sirenOsc = null;
      this.sirenFilter = null;
      this.sirenGain = null;

      this.heliNoise = null;
      this.heliOsc = null;
      this.heliGain = null;

      this.lockBeepTimer = 0;
      this.sirenPhase = 0;
      this.heliPhase = 0;
      this.driftPhase = 0;
    }

    setSettings(settings) {
      if (!settings) return;
      this.settings = {
        engine: settings.engine !== false,
        drift: settings.drift !== false,
        siren: settings.siren !== false,
        heli: settings.heli !== false
      };
      this._applyChannelMutes();
    }

    setChannel(key, value) {
      if (!(key in this.settings)) return;
      this.settings[key] = Boolean(value);
      this._applyChannelMutes();
    }

    _applyChannelMutes() {
      if (!this.ctx || !this.initialized) return;
      const now = this.ctx.currentTime;
      if ((!this.enabled || !this.settings.engine) && this.engineGain) {
        this.engineGain.gain.setTargetAtTime(0, now, 0.04);
      }
      if ((!this.enabled || !this.settings.drift) && this.driftGain) {
        this.driftGain.gain.setTargetAtTime(0, now, 0.04);
        if (this.driftSquealGain) this.driftSquealGain.gain.setTargetAtTime(0, now, 0.04);
      }
      if ((!this.enabled || !this.settings.siren) && this.sirenGain) {
        this.sirenGain.gain.setTargetAtTime(0, now, 0.04);
      }
      if ((!this.enabled || !this.settings.heli) && this.heliGain) {
        this.heliGain.gain.setTargetAtTime(0, now, 0.04);
      }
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

    _createNoiseBuffer(seconds, brownian) {
      const len = Math.floor(this.ctx.sampleRate * seconds);
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        if (brownian) {
          last = (last + 0.08 * white) / 1.08;
          data[i] = last * 3.2;
        } else {
          data[i] = white;
        }
      }
      return buffer;
    }

    _setupContinuousLoops() {
      if (!this.ctx) return;

      // 1. Dynamic Engine Synth (Dual Oscillator: Saw + Sub-Harmonic Triangle -> Resonant Lowpass)
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 320;
      this.engineFilter.Q.value = 2.2;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;

      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 68;

      this.engineSubOsc = this.ctx.createOscillator();
      this.engineSubOsc.type = 'triangle';
      this.engineSubOsc.frequency.value = 34;

      const subMix = this.ctx.createGain();
      subMix.gain.value = 0.7;

      this.engineOsc.connect(this.engineFilter);
      this.engineSubOsc.connect(subMix);
      subMix.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
      this.engineSubOsc.start();

      // 2. Realistic Tire Drift Screech / Water Wake Spray (Resonant Bandpass Noise + Tire Squeal Harmonic)
      const whiteBuf = this._createNoiseBuffer(2.0, false);
      this.driftNoise = this.ctx.createBufferSource();
      this.driftNoise.buffer = whiteBuf;
      this.driftNoise.loop = true;

      this.driftFilter = this.ctx.createBiquadFilter();
      this.driftFilter.type = 'bandpass';
      this.driftFilter.frequency.value = 1450;
      this.driftFilter.Q.value = 4.6;

      this.driftGain = this.ctx.createGain();
      this.driftGain.gain.value = 0;

      this.driftNoise.connect(this.driftFilter);
      this.driftFilter.connect(this.driftGain);
      this.driftGain.connect(this.ctx.destination);
      this.driftNoise.start();

      // Subtle high tire-rubber resonance tone
      this.driftSquealOsc = this.ctx.createOscillator();
      this.driftSquealOsc.type = 'triangle';
      this.driftSquealOsc.frequency.value = 1320;
      this.driftSquealGain = this.ctx.createGain();
      this.driftSquealGain.gain.value = 0;
      this.driftSquealOsc.connect(this.driftSquealGain);
      this.driftSquealGain.connect(this.ctx.destination);
      this.driftSquealOsc.start();

      // 3. Police Siren (Wail + Urgent Yelp Sweeping Oscillator)
      this.sirenFilter = this.ctx.createBiquadFilter();
      this.sirenFilter.type = 'bandpass';
      this.sirenFilter.frequency.value = 920;
      this.sirenFilter.Q.value = 2.4;

      this.sirenGain = this.ctx.createGain();
      this.sirenGain.gain.value = 0;

      this.sirenOsc = this.ctx.createOscillator();
      this.sirenOsc.type = 'triangle';
      this.sirenOsc.frequency.value = 680;

      this.sirenOsc.connect(this.sirenFilter);
      this.sirenFilter.connect(this.sirenGain);
      this.sirenGain.connect(this.ctx.destination);
      this.sirenOsc.start();

      // 4. Realistic Helicopter Rotor Chop (Rhythmic Lowpass Brown Noise + Sub Rotor Pulse)
      const brownBuf = this._createNoiseBuffer(2.0, true);
      this.heliNoise = this.ctx.createBufferSource();
      this.heliNoise.buffer = brownBuf;
      this.heliNoise.loop = true;

      const heliNoiseFilter = this.ctx.createBiquadFilter();
      heliNoiseFilter.type = 'lowpass';
      heliNoiseFilter.frequency.value = 230;

      const heliOscFilter = this.ctx.createBiquadFilter();
      heliOscFilter.type = 'lowpass';
      heliOscFilter.frequency.value = 125;

      this.heliOsc = this.ctx.createOscillator();
      this.heliOsc.type = 'sawtooth';
      this.heliOsc.frequency.value = 42;

      const heliOscMix = this.ctx.createGain();
      heliOscMix.gain.value = 0.45;

      this.heliGain = this.ctx.createGain();
      this.heliGain.gain.value = 0;

      this.heliNoise.connect(heliNoiseFilter);
      heliNoiseFilter.connect(this.heliGain);
      this.heliOsc.connect(heliOscFilter);
      heliOscFilter.connect(heliOscMix);
      heliOscMix.connect(this.heliGain);
      this.heliGain.connect(this.ctx.destination);

      this.heliNoise.start();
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
      if (this.engineGain) this.engineGain.gain.setTargetAtTime(0, now, 0.045);
      if (this.driftGain) this.driftGain.gain.setTargetAtTime(0, now, 0.045);
      if (this.driftSquealGain) this.driftSquealGain.gain.setTargetAtTime(0, now, 0.045);
      if (this.sirenGain) this.sirenGain.gain.setTargetAtTime(0, now, 0.045);
      if (this.heliGain) this.heliGain.gain.setTargetAtTime(0, now, 0.045);
    }

    updateLoops(dt, state) {
      if (!this.enabled || !this.initialized || !this.ctx || this.ctx.state !== 'running') {
        return;
      }
      const now = this.ctx.currentTime;
      const s = this.settings;

      // 1. Araba / Motosiklet / Hız Teknesi Motor Sesi
      if (s.engine && this.engineGain) {
        const speedRatio = TK.clamp((state.speed || 0) / 340, 0.25, 1.55);
        const pitchMult = state.enginePitch || 1.0;
        const isMoto = state.engineType === 'moto';
        const isBoat = state.engineType === 'boat';
        const baseFreq = (48 + speedRatio * 68 + (state.nitro ? 28 : 0)) * pitchMult;
        const cutoff = isMoto
          ? 520 + speedRatio * 420
          : isBoat
          ? 240 + speedRatio * 190
          : 260 + speedRatio * 240;

        this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.05);
        this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);
        this.engineFilter.frequency.setTargetAtTime(cutoff + (state.nitro ? 220 : 0), now, 0.06);
        this.engineGain.gain.setTargetAtTime(isMoto ? 0.036 : isBoat ? 0.048 : 0.042, now, 0.07);
      } else if (this.engineGain) {
        this.engineGain.gain.setTargetAtTime(0, now, 0.04);
      }

      // 2. Drift Lastik Sesi (veya Tekne Su Sıçrama / Dalga Sesi)
      if (s.drift && this.driftGain) {
        this.driftPhase += dt * 18;
        const slip = state.slipAmount || 0;
        const spd = state.speed || 0;
        const isBoat = Boolean(state.isBoat);

        if (isBoat) {
          // Speedboat carving waves -> crisp water spray hiss!
          const wakeLevel = TK.clamp((spd / 320) * (0.28 + slip * 1.4), 0, 1);
          this.driftFilter.frequency.setTargetAtTime(540 + wakeLevel * 380, now, 0.06);
          this.driftFilter.Q.setTargetAtTime(1.1, now, 0.06);
          this.driftGain.gain.setTargetAtTime(wakeLevel * 0.065, now, 0.06);
          this.driftSquealGain.gain.setTargetAtTime(0, now, 0.04);
        } else {
          const driftAmt = state.drifting
            ? TK.clamp((slip - 0.16) * 2.2, 0.25, 1) * TK.clamp(spd / 240, 0.35, 1)
            : 0;
          if (driftAmt > 0.04) {
            const wobble = Math.sin(this.driftPhase) * 85;
            const screechFreq = 1280 + driftAmt * 420 + wobble;
            this.driftFilter.frequency.setTargetAtTime(screechFreq, now, 0.04);
            this.driftFilter.Q.setTargetAtTime(5.2, now, 0.04);
            this.driftGain.gain.setTargetAtTime(driftAmt * 0.085, now, 0.045);

            this.driftSquealOsc.frequency.setTargetAtTime(screechFreq * 0.92, now, 0.04);
            this.driftSquealGain.gain.setTargetAtTime(driftAmt * 0.014, now, 0.045);
          } else {
            this.driftGain.gain.setTargetAtTime(0, now, 0.05);
            this.driftSquealGain.gain.setTargetAtTime(0, now, 0.05);
          }
        }
      } else if (this.driftGain) {
        this.driftGain.gain.setTargetAtTime(0, now, 0.04);
        if (this.driftSquealGain) this.driftSquealGain.gain.setTargetAtTime(0, now, 0.04);
      }

      // 3. Polis Sireni (Mesafeye Duyarlı Wail / Yelp)
      if (s.siren && this.sirenGain) {
        const sirenProx = TK.clamp(1 - (state.nearestPoliceDist || 9999) / 760, 0, 1);
        const urgent = (state.nearestPoliceDist || 9999) < 260;
        this.sirenPhase += dt * (urgent ? 8.6 : 4.2);
        const sirenFreq = urgent
          ? 720 + Math.sin(this.sirenPhase) * 240
          : 600 + Math.sin(this.sirenPhase) * 210;
        this.sirenOsc.frequency.setTargetAtTime(sirenFreq, now, 0.035);
        this.sirenFilter.frequency.setTargetAtTime(sirenFreq * 1.15, now, 0.05);
        this.sirenGain.gain.setTargetAtTime(sirenProx * 0.052, now, 0.07);
      } else if (this.sirenGain) {
        this.sirenGain.gain.setTargetAtTime(0, now, 0.04);
      }

      // 4. Helikopter Rotor Sesi (Gerçekçi Ritmik Pervane Vuruşu)
      if (s.heli && this.heliGain) {
        this.heliPhase += dt * 18.5;
        const heliProx = TK.clamp(1 - (state.nearestHeliDist || 9999) / 720, 0, 1);
        const chop = Math.pow(0.5 + 0.5 * Math.sin(this.heliPhase), 2.1);
        this.heliGain.gain.setTargetAtTime(heliProx * (0.025 + chop * 0.11), now, 0.025);

        // Helicopter spotlight lock-on radar ping
        if (state.heliLock > 0.08) {
          this.lockBeepTimer -= dt;
          const interval = TK.lerp(0.42, 0.11, state.heliLock);
          if (this.lockBeepTimer <= 0) {
            this.lockBeepTimer = interval;
            this._playTone(880 + state.heliLock * 520, 'square', 0.055, 0.042);
          }
        } else {
          this.lockBeepTimer = 0;
        }
      } else if (this.heliGain) {
        this.heliGain.gain.setTargetAtTime(0, now, 0.04);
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

    playToggleClick(isOn) {
      this._playTone(isOn ? 620 : 340, 'triangle', 0.075, 0.08, isOn ? 880 : 220);
    }

    playGarageSwap() {
      // Spray-paint hiss + hydraulic wrench + upbeat turbo rev!
      this._playNoise(0.24, 0.11, 2200);
      this._playTone(320, 'triangle', 0.12, 0.1, 640);
      setTimeout(() => this._playTone(540, 'sawtooth', 0.18, 0.075, 920), 90);
      setTimeout(() => this._playTone(880, 'triangle', 0.16, 0.09), 180);
    }

    playHarborSplash(toBoat) {
      // Big water splash + marine horn / road launch rev!
      this._playNoise(0.36, 0.16, 1300);
      if (toBoat) {
        this._playTone(195, 'sawtooth', 0.28, 0.09, 285);
        setTimeout(() => this._playTone(290, 'triangle', 0.22, 0.08), 110);
      } else {
        this._playTone(240, 'sawtooth', 0.22, 0.09, 540);
      }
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
