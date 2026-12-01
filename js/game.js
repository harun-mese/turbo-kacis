(function () {
  const TK = (window.TurboKacis = window.TurboKacis || {});

  class Game {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.renderer = new TK.GameRenderer(this.canvas);
      this.sound = new TK.SoundEngine();

      this.joystick = new TK.JoystickController({
        canvas: this.canvas,
        baseEl: document.getElementById('joystickBase'),
        knobEl: document.getElementById('joystickKnob'),
        hintEl: null,
        onFirstInput: () => this.sound.unlock()
      });

      this.ui = {
        hud: document.getElementById('hud'),
        sirenOverlay: document.getElementById('sirenOverlay'),
        damageFlash: document.getElementById('damageFlash'),
        time: document.getElementById('hudTime'),
        healthBar: document.getElementById('hudHealthBar'),
        dots: document.getElementById('hudDots'),
        btnSound: document.getElementById('btnSound'),
        btnPause: document.getElementById('btnPause'),
        btnFullscreenHud: document.getElementById('btnFullscreenHud'),
        btnFullscreenMenu: document.getElementById('btnFullscreenMenu'),
        metaThemeColor: document.getElementById('metaThemeColor'),

        menuOverlay: document.getElementById('menuOverlay'),
        levelOverlay: document.getElementById('levelOverlay'),
        themeOverlay: document.getElementById('themeOverlay'),
        settingsOverlay: document.getElementById('settingsOverlay'),
        pauseOverlay: document.getElementById('pauseOverlay'),
        winOverlay: document.getElementById('winOverlay'),
        loseOverlay: document.getElementById('loseOverlay'),

        levelGrid: document.getElementById('levelGrid'),
        themeGrid: document.getElementById('themeGrid'),
        settingsList: document.getElementById('settingsList'),

        winTitle: document.getElementById('winTitle'),
        winTime: document.getElementById('winTime'),
        winStars: document.getElementById('winStars'),
        btnNextLevel: document.getElementById('btnNextLevel'),

        loseTime: document.getElementById('loseTime'),
        loseBest: document.getElementById('loseBest')
      };

      this.save = this._loadSave();
      this.sound.setSettings(this.save.audioSettings);
      this.state = 'MENU'; // MENU, LEVEL_SELECT, THEME_SELECT, SETTINGS, PLAYING, PAUSED, LEVEL_COMPLETE, GAME_OVER
      this.returnOverlayAfterTheme = 'MENU';
      this.returnOverlayAfterSettings = 'MENU';
      this.mode = 'level'; // 'level' | 'endless'
      this.currentLevelIdx = 0;

      // World state
      this.map = null;
      this.player = null;
      this.policeCars = [];
      this.helicopters = [];
      this.hazards = [];
      this.powerUps = [];
      this.skidMarks = [];
      this.scorches = [];
      this.particles = [];
      this.pedestrians = [];
      this.trafficCars = [];
      this.harborParkedCars = [];
      this.train = null;

      this.elapsed = 0;
      this.collectedCount = 0;
      this.escapeUnlocked = false;
      this.spawnTimer = 0;
      this.powerupTimer = 3.0;
      this.damageFlashTimer = 0;

      this.camera = {
        x: 600,
        y: 600,
        zoom: 1,
        shake: 0,
        shakeX: 0,
        shakeY: 0
      };

      this.lastFrame = performance.now();

      this._bindUI();
      this._initMenuBackdrop();

      const onResize = () => {
        this.renderer.resize();
        if (window.scrollY !== 0) window.scrollTo(0, 0);
      };
      window.addEventListener('resize', onResize);
      window.addEventListener('orientationchange', () => {
        setTimeout(onResize, 120);
        setTimeout(onResize, 350);
      });
      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', onResize);
      }
      const onFsChange = () => {
        this._syncFullscreenIcons();
        setTimeout(onResize, 60);
      };
      document.addEventListener('fullscreenchange', onFsChange);
      document.addEventListener('webkitfullscreenchange', onFsChange);

      // Prevent accidental iOS Safari pinch-zoom gestures on game canvas
      document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });

      window.addEventListener('keydown', (e) => {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          if (this.state === 'PLAYING') this.pauseGame();
          else if (this.state === 'PAUSED') this.resumeGame();
        } else if (e.code === 'KeyR' && this.state === 'GAME_OVER') {
          this.restartCurrent();
        } else if (e.code === 'KeyF') {
          this.toggleFullscreen();
        }
      });

      this._syncFullscreenIcons();
      requestAnimationFrame((ts) => this._loop(ts));
    }

    _loadSave() {
      const defAudio = Object.assign({}, TK.AUDIO_DEFAULTS || { engine: true, drift: true, siren: true, heli: true });
      try {
        const raw = localStorage.getItem(TK.STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          return {
            selectedTheme: parsed.selectedTheme || 'auto',
            bestEndlessTime: parsed.bestEndlessTime || 0,
            stars: parsed.stars || {},
            audioSettings: Object.assign(defAudio, parsed.audioSettings || {})
          };
        }
      } catch (e) {}
      return {
        selectedTheme: 'auto',
        bestEndlessTime: 0,
        stars: {},
        audioSettings: defAudio
      };
    }

    _persistSave() {
      try {
        localStorage.setItem(TK.STORAGE_KEY, JSON.stringify(this.save));
      } catch (e) {}
    }

    _resolveThemeId(levelCfg) {
      if (this.save.selectedTheme && this.save.selectedTheme !== 'auto' && TK.THEMES[this.save.selectedTheme]) {
        return this.save.selectedTheme;
      }
      if (levelCfg && levelCfg.defaultTheme && TK.THEMES[levelCfg.defaultTheme]) {
        return levelCfg.defaultTheme;
      }
      return 'ink';
    }

    _applyBodyTheme(theme) {
      if (typeof document !== 'undefined' && document.body && document.body.classList) {
        document.body.classList.toggle('theme-light', !!(theme && theme.isLight));
      }
      if (this.ui && this.ui.metaThemeColor && theme && theme.ground) {
        this.ui.metaThemeColor.setAttribute('content', theme.ground);
      }
    }

    _isFullscreen() {
      return !!(
        document.fullscreenElement ||
        document.webkitFullscreenElement ||
        document.mozFullScreenElement ||
        document.msFullscreenElement
      );
    }

    enterFullscreen() {
      if (this._isFullscreen()) return;
      const el = document.documentElement;
      if (!el) return;
      try {
        if (el.requestFullscreen) {
          const p = el.requestFullscreen({ navigationUI: 'hide' });
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } else if (el.webkitRequestFullscreen) {
          el.webkitRequestFullscreen();
        } else if (el.msRequestFullscreen) {
          el.msRequestFullscreen();
        }
      } catch (e) {}
    }

    exitFullscreen() {
      if (!this._isFullscreen()) return;
      try {
        if (document.exitFullscreen) {
          const p = document.exitFullscreen();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } else if (document.webkitExitFullscreen) {
          document.webkitExitFullscreen();
        } else if (document.msExitFullscreen) {
          document.msExitFullscreen();
        }
      } catch (e) {}
    }

    toggleFullscreen() {
      if (this._isFullscreen()) this.exitFullscreen();
      else this.enterFullscreen();
    }

    _syncFullscreenIcons() {
      const active = this._isFullscreen();
      const canFs = !!(
        document.documentElement &&
        (document.documentElement.requestFullscreen ||
          document.documentElement.webkitRequestFullscreen ||
          document.documentElement.msRequestFullscreen)
      );
      const glyph = active ? '✕' : '⛶';
      [this.ui.btnFullscreenHud, this.ui.btnFullscreenMenu].forEach((btn) => {
        if (!btn) return;
        btn.textContent = glyph;
        btn.classList.toggle('hidden', !canFs);
      });
    }

    _bindUI() {
      const onClick = (id, fn) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('click', fn);
      };

      onClick('btnPlay', () => {
        this.sound.unlock();
        this.enterFullscreen();
        this.startLevel(this.currentLevelIdx);
      });

      onClick('btnEndless', () => {
        this.sound.unlock();
        this.enterFullscreen();
        this.startEndless();
      });

      onClick('btnFullscreenHud', () => this.toggleFullscreen());
      onClick('btnFullscreenMenu', () => this.toggleFullscreen());

      onClick('btnLevels', () => {
        this.sound.unlock();
        this.openLevelSelect();
      });

      onClick('btnThemes', () => {
        this.sound.unlock();
        this.openThemeSelect('MENU');
      });

      onClick('btnSettings', () => {
        this.sound.unlock();
        this.openSettings('MENU');
      });

      onClick('btnBackMenuLevels', () => this.showMenu());
      onClick('btnBackMenuThemes', () => {
        if (this.returnOverlayAfterTheme === 'PAUSED') {
          this.state = 'PAUSED';
          this._hideAllOverlays();
          this.ui.pauseOverlay.classList.remove('hidden');
        } else {
          this.showMenu();
        }
      });

      onClick('btnBackMenuSettings', () => {
        if (this.returnOverlayAfterSettings === 'PAUSED') {
          this.state = 'PAUSED';
          this._hideAllOverlays();
          this.ui.pauseOverlay.classList.remove('hidden');
        } else {
          this.showMenu();
        }
      });

      onClick('btnSound', () => {
        this.sound.unlock();
        const on = this.sound.toggle();
        this.ui.btnSound.textContent = on ? '🔊' : '🔇';
      });

      onClick('btnPause', () => {
        if (this.state === 'PLAYING') this.pauseGame();
      });

      onClick('btnResume', () => this.resumeGame());
      onClick('btnRestartPause', () => this.restartCurrent());
      onClick('btnThemesPause', () => this.openThemeSelect('PAUSED'));
      onClick('btnSettingsPause', () => this.openSettings('PAUSED'));
      onClick('btnMenuPause', () => this.showMenu());

      onClick('btnNextLevel', () => {
        const next = (this.currentLevelIdx + 1) % TK.LEVELS.length;
        this.startLevel(next, true);
      });
      onClick('btnReplayWin', () => this.restartCurrent());
      onClick('btnMenuWin', () => this.showMenu());

      onClick('btnRetry', () => this.restartCurrent());
      onClick('btnLevelsLose', () => this.openLevelSelect());
      onClick('btnMenuLose', () => this.showMenu());
    }

    _initMenuBackdrop() {
      const themeId =
        this.save.selectedTheme && this.save.selectedTheme !== 'auto' && TK.THEMES[this.save.selectedTheme]
          ? this.save.selectedTheme
          : 'real_dusk';
      this.map = new TK.InfiniteWorld(themeId, 777);
      this._applyBodyTheme(this.map.theme);
      this.player = null;
      this.policeCars = [];
      this.helicopters = [new TK.PoliceHelicopter(260, 260, 0, 0.8, 'spikes')];
      this.hazards = [];
      this.powerUps = [];
      this.pedestrians = [];
      this.trafficCars = [];
      this.harborParkedCars = [];
      this.train = null;
      this.camera.x = 260;
      this.camera.y = 260;
      this.camera.zoom = 0.85;
      this._seedPedestrians(14);
      this._seedTrafficCars(10);
      this._initTrain();
    }

    _hideAllOverlays() {
      this.ui.menuOverlay.classList.add('hidden');
      this.ui.levelOverlay.classList.add('hidden');
      this.ui.themeOverlay.classList.add('hidden');
      if (this.ui.settingsOverlay) this.ui.settingsOverlay.classList.add('hidden');
      this.ui.pauseOverlay.classList.add('hidden');
      this.ui.winOverlay.classList.add('hidden');
      this.ui.loseOverlay.classList.add('hidden');
    }

    showMenu() {
      this.state = 'MENU';
      this.sound.silenceLoops();
      this.joystick.reset();
      this._hideAllOverlays();
      this.ui.hud.classList.add('hidden');
      this.ui.sirenOverlay.classList.remove('active');
      this.ui.menuOverlay.classList.remove('hidden');
      this._initMenuBackdrop();
    }

    openLevelSelect() {
      this.state = 'LEVEL_SELECT';
      this.sound.silenceLoops();
      this.joystick.reset();
      this._hideAllOverlays();
      this.ui.hud.classList.add('hidden');
      this.ui.sirenOverlay.classList.remove('active');
      this.ui.levelOverlay.classList.remove('hidden');

      const grid = this.ui.levelGrid;
      grid.innerHTML = '';

      // Endless Infinite Map card first
      const endlessBtn = document.createElement('button');
      endlessBtn.className = 'map-tile endless-tile';
      const bestStr = this.save.bestEndlessTime > 0 ? TK.formatTime(this.save.bestEndlessTime) : '∞';
      endlessBtn.innerHTML = `
        <div class="tile-swatch" style="background:linear-gradient(135deg,#2d6a4f 0%,#363d4d 55%,#ffbe0b 100%)"></div>
        <div class="tile-top">
          <span class="tile-num">∞</span>
          <span class="tile-stars">${bestStr}</span>
        </div>
        <div class="tile-name">SINIRSIZ</div>
      `;
      endlessBtn.addEventListener('click', () => {
        this.sound.unlock();
        this.enterFullscreen();
        this.startEndless();
      });
      grid.appendChild(endlessBtn);

      // All 6 radically different worlds (each opens in its own true visual theme!)
      TK.LEVELS.forEach((lvl, idx) => {
        const stars = this.save.stars[lvl.id] || 0;
        const starStr = '★'.repeat(stars) + '☆'.repeat(3 - stars);
        const swClass = lvl.swatchClass ? 'tile-swatch ' + lvl.swatchClass : 'tile-swatch';
        const swStyle = lvl.swatchClass ? '' : `style="background:${lvl.swatchCss}"`;

        const btn = document.createElement('button');
        btn.className = 'map-tile';
        btn.innerHTML = `
          <div class="${swClass}" ${swStyle}></div>
          <div class="tile-top">
            <span class="tile-num">0${lvl.id}</span>
            <span class="tile-stars">${starStr}</span>
          </div>
          <div class="tile-name">${lvl.name}</div>
        `;
        btn.addEventListener('click', () => {
          this.sound.unlock();
          this.enterFullscreen();
          this.startLevel(idx, true);
        });
        grid.appendChild(btn);
      });
    }

    openThemeSelect(returnTo) {
      this.returnOverlayAfterTheme = returnTo || 'MENU';
      this.state = 'THEME_SELECT';
      this.sound.silenceLoops();
      this.joystick.reset();
      this._hideAllOverlays();
      if (returnTo !== 'PAUSED') {
        this.ui.hud.classList.add('hidden');
      }
      this.ui.themeOverlay.classList.remove('hidden');
      this._renderThemeGrid();
    }

    _renderThemeGrid() {
      const grid = this.ui.themeGrid;
      grid.innerHTML = '';

      // 6 visual themes (DEFTER first!) + Auto option
      TK.THEME_ORDER.forEach((tid) => {
        const th = TK.THEMES[tid];
        const btn = document.createElement('button');
        btn.className = 'theme-tile' + (this.save.selectedTheme === tid ? ' selected' : '');
        const swatchClass = th.swatchClass ? 'tile-swatch ' + th.swatchClass : 'tile-swatch';
        const swatchStyle = th.swatchClass ? '' : `style="background:${th.swatchCss}"`;
        btn.innerHTML = `
          <div class="${swatchClass}" ${swatchStyle}></div>
          <div class="tile-name">${th.name}</div>
        `;
        btn.addEventListener('click', () => {
          this.selectTheme(tid);
        });
        grid.appendChild(btn);
      });

      const autoBtn = document.createElement('button');
      autoBtn.className = 'theme-tile' + (this.save.selectedTheme === 'auto' ? ' selected' : '');
      autoBtn.innerHTML = `
        <div class="tile-swatch" style="background:linear-gradient(90deg,#faf6eb 0%,#363d4d 35%,#1a2133 70%,#b5653d 100%)"></div>
        <div class="tile-name">OTO</div>
      `;
      autoBtn.addEventListener('click', () => {
        this.selectTheme('auto');
      });
      grid.appendChild(autoBtn);
    }

    selectTheme(themeId) {
      this.save.selectedTheme = themeId;
      this._persistSave();

      if (this.map) {
        const resolved = this._resolveThemeId(this.map.config);
        const themeObj = TK.THEMES[resolved] || TK.THEMES.ink;
        this.map.setTheme(themeObj);
        this._applyBodyTheme(themeObj);
      }
      this._renderThemeGrid();
    }

    openSettings(returnTo) {
      this.returnOverlayAfterSettings = returnTo || 'MENU';
      this.state = 'SETTINGS';
      this.sound.silenceLoops();
      this.joystick.reset();
      this._hideAllOverlays();
      if (returnTo !== 'PAUSED') {
        this.ui.hud.classList.add('hidden');
      }
      if (this.ui.settingsOverlay) this.ui.settingsOverlay.classList.remove('hidden');
      this._renderSettingsList();
    }

    _renderSettingsList() {
      const list = this.ui.settingsList;
      if (!list) return;
      list.innerHTML = '';
      const channels = [
        { key: 'engine', icon: '🏎️', label: 'ARABA SESİ' },
        { key: 'drift', icon: '💨', label: 'DRİFT SESİ' },
        { key: 'siren', icon: '🚨', label: 'POLİS SİRENİ' },
        { key: 'heli', icon: '🚁', label: 'HELİKOPTER SESİ' }
      ];

      channels.forEach((ch) => {
        const isOn = this.save.audioSettings[ch.key] !== false;
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'setting-row' + (isOn ? ' is-on' : '');
        row.innerHTML = `
          <span class="setting-label"><span class="setting-icon">${ch.icon}</span>${ch.label}</span>
          <span class="setting-pill">${isOn ? 'AÇIK' : 'KAPALI'}</span>
        `;
        row.addEventListener('click', () => {
          this.sound.unlock();
          this.toggleAudioChannel(ch.key);
        });
        list.appendChild(row);
      });
    }

    toggleAudioChannel(key) {
      const next = !(this.save.audioSettings[key] !== false);
      this.save.audioSettings[key] = next;
      this._persistSave();
      this.sound.setChannel(key, next);
      this.sound.playToggleClick(next);
      this._renderSettingsList();
    }

    restartCurrent() {
      if (this.mode === 'endless') this.startEndless();
      else this.startLevel(this.currentLevelIdx);
    }

    startEndless() {
      this.mode = 'endless';
      const themeId =
        this.save.selectedTheme && this.save.selectedTheme !== 'auto' && TK.THEMES[this.save.selectedTheme]
          ? this.save.selectedTheme
          : 'real_day';
      this.map = new TK.InfiniteWorld(themeId);
      this._beginRun();
    }

    startLevel(levelIdx, useNativeTheme) {
      this.mode = 'level';
      this.currentLevelIdx = TK.clamp(levelIdx, 0, TK.LEVELS.length - 1);
      const cfg = TK.LEVELS[this.currentLevelIdx];
      // Each map always shows its own distinct world unless player explicitly overrides mid-run!
      if (useNativeTheme) {
        this.save.selectedTheme = 'auto';
        this._persistSave();
      }
      const themeId = useNativeTheme ? cfg.defaultTheme : this._resolveThemeId(cfg);
      this.map = TK.buildLevelMap(cfg, themeId);
      this._beginRun();
    }

    _beginRun() {
      const cfg = this.map.config;
      this._applyBodyTheme(this.map.theme);

      this.player = new TK.PlayerCar(
        this.map.playerStart.x,
        this.map.playerStart.y,
        this.map.playerStart.angle
      );

      this.policeCars = [];
      this.helicopters = [];
      this.hazards = [];
      this.powerUps = [];
      this.skidMarks = [];
      this.scorches = [];
      this.particles = [];
      this.pedestrians = [];
      this.trafficCars = [];
      this.harborParkedCars = [];
      this.train = null;

      this.elapsed = 0;
      this.collectedCount = 0;
      this.escapeUnlocked = false;
      this.spawnTimer = cfg.spawnInterval * 0.7;
      this.powerupTimer = 2.0;

      cfg.initialPolice.forEach((typeId) => {
        this._spawnPoliceCar(typeId, 460, 780);
      });

      for (let i = 0; i < cfg.heliCount; i++) {
        this._spawnHelicopter(i, cfg.heliAggression, cfg.heliHazardType);
      }

      this._spawnPowerUp('nitro');
      this._spawnPowerUp('repair');

      this.camera.x = this.player.x;
      this.camera.y = this.player.y;
      this.camera.zoom = this._computeTargetZoom();
      this.camera.shake = 0;
      this._seedPedestrians(26);
      this._seedTrafficCars(14);
      this._initTrain();

      this.joystick.reset();
      this._hideAllOverlays();
      this.ui.hud.classList.remove('hidden');
      this.ui.sirenOverlay.classList.remove('active');

      this.state = 'PLAYING';
      this._rebuildDots();
      this._updateHUD();
    }

    _spawnHelicopter(index, aggression, hazardType) {
      const edgeAngle = (Math.PI * 2 * index) / 3 + 0.6;
      let hx = this.player.x + Math.cos(edgeAngle) * 620;
      let hy = this.player.y + Math.sin(edgeAngle) * 620;
      if (!this.map.infinite) {
        hx = TK.clamp(hx, 60, this.map.width - 60);
        hy = TK.clamp(hy, 60, this.map.height - 60);
      }
      this.helicopters.push(new TK.PoliceHelicopter(hx, hy, index, aggression, hazardType));
    }

    _rebuildDots() {
      const wrap = this.ui.dots;
      wrap.innerHTML = '';
      if (!this.map || !this.map.checkpoints || this.map.checkpoints.length === 0) return;

      if (this.escapeUnlocked) {
        const dot = document.createElement('span');
        dot.className = 'hud-dot escape';
        wrap.appendChild(dot);
        return;
      }

      for (let i = 0; i < this.map.checkpoints.length; i++) {
        const dot = document.createElement('span');
        dot.className = 'hud-dot' + (this.map.checkpoints[i].collected ? ' done' : '');
        wrap.appendChild(dot);
      }
    }

    pauseGame() {
      if (this.state !== 'PLAYING') return;
      this.state = 'PAUSED';
      this.sound.silenceLoops();
      this.joystick.reset();
      this.ui.pauseOverlay.classList.remove('hidden');
    }

    resumeGame() {
      if (this.state !== 'PAUSED') return;
      this.state = 'PLAYING';
      this.ui.pauseOverlay.classList.add('hidden');
      this.lastFrame = performance.now();
    }

    addShake(amount) {
      this.camera.shake = Math.min(18, Math.max(this.camera.shake, amount));
    }

    triggerDamageFlash() {
      this.damageFlashTimer = 0.16;
      this.ui.damageFlash.classList.add('flash');
    }

    addSkidMark(x, y, angle) {
      this.skidMarks.push({ x, y, angle, alpha: 1.0 });
      if (this.skidMarks.length > 260) this.skidMarks.shift();
    }

    spawnParticle(opts) {
      this.particles.push({
        x: opts.x,
        y: opts.y,
        vx: opts.vx || 0,
        vy: opts.vy || 0,
        size: opts.size || 5,
        color: opts.color || '#ffffff',
        life: opts.life || 0.4,
        maxLife: opts.life || 0.4,
        grow: !!opts.grow,
        celSmoke: !!opts.celSmoke
      });
      if (this.particles.length > 380) this.particles.shift();
    }

    spawnSmoke(x, y, color, size) {
      this.spawnParticle({
        x: x + TK.rand(-4, 4),
        y: y + TK.rand(-4, 4),
        vx: TK.rand(-18, 18),
        vy: TK.rand(-18, 18),
        size: size || 6,
        color: color || 'rgba(180, 190, 205, 0.4)',
        life: TK.rand(0.32, 0.55),
        grow: true
      });
    }

    spawnSparks(x, y, count) {
      for (let i = 0; i < (count || 8); i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = TK.rand(70, 220);
        this.spawnParticle({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: TK.rand(2.2, 4.2),
          color: Math.random() > 0.35 ? '#ffbe0b' : '#ffffff',
          life: TK.rand(0.18, 0.35)
        });
      }
    }

    spawnExplosion(x, y, scale) {
      const s = scale || 1;
      this.scorches.push({ x, y, r: 30 * s, alpha: 0.9 });
      if (this.scorches.length > 24) this.scorches.shift();

      for (let i = 0; i < 24; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = TK.rand(45, 210) * s;
        const colors = ['#ff3d00', '#ff9100', '#ffea00', '#424242'];
        this.spawnParticle({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: TK.rand(5, 12) * s,
          color: colors[i % colors.length],
          life: TK.rand(0.32, 0.65),
          grow: i % 4 === 3
        });
      }
    }

    spawnAerialHazard(x, y, kind) {
      this.hazards.push(new TK.AerialHazard(x, y, kind));
    }

    stunNearbyPolice(x, y, radius, duration) {
      for (let i = 0; i < this.policeCars.length; i++) {
        const p = this.policeCars[i];
        if (TK.dist(x, y, p.x, p.y) <= radius) {
          p.stunTimer = Math.max(p.stunTimer, duration);
        }
      }
    }

    _spawnPoliceCar(typeId, minDist, maxDist) {
      if (!this.map || !this.player) return;
      const pick = this.map.getSpawnPointNear(this.player.x, this.player.y, minDist, maxDist);
      if (!pick) return;
      const angle = Math.atan2(this.player.y - pick.y, this.player.x - pick.x);
      this.policeCars.push(new TK.PoliceCar(pick.x, pick.y, angle, typeId));
    }

    _spawnPoliceBoat(minDist, maxDist) {
      if (!this.map || !this.player || !this.map.getWaterSpawnPointNear) return;
      const pick = this.map.getWaterSpawnPointNear(this.player.x, this.player.y, minDist, maxDist);
      if (!pick) return;
      const angle = Math.atan2(this.player.y - pick.y, this.player.x - pick.x);
      this.policeCars.push(new TK.PoliceCar(pick.x, pick.y, angle, 'boat'));
    }

    onPlayerEnteredSea() {
      // Immediately dispatch Police Coast-Guard Speedboats so the ocean chase begins right away!
      let boatCount = 0;
      for (let i = 0; i < this.policeCars.length; i++) {
        if (this.policeCars[i].alive && this.policeCars[i].isBoat) boatCount++;
      }
      const desired = Math.min(3, Math.max(2, this.map.config.maxPoliceCars - 1));
      while (boatCount < desired) {
        this._spawnPoliceBoat(420, 820);
        boatCount++;
      }
    }

    onPlayerEnteredLand() {
      // Ensure road police immediately pick up the pursuit on shore!
      let carCount = 0;
      for (let i = 0; i < this.policeCars.length; i++) {
        const p = this.policeCars[i];
        if (p.alive && !p.isBoat) carCount++;
      }
      while (carCount < 2) {
        const pool = this.map.config.policePool || ['patrol'];
        this._spawnPoliceCar(pool[Math.floor(Math.random() * pool.length)], 460, 860);
        carCount++;
      }
    }

    _spawnPowerUp(forcedKind) {
      if (!this.map || !this.player || this.powerUps.length >= 3) return;
      const spot = this.map.getPowerUpSpot(this.player.x, this.player.y, this.powerUps, this.player.isBoat);
      if (!spot) return;

      const kinds =
        this.player.health < 55
          ? ['repair', 'repair', 'nitro', 'jammer']
          : ['nitro', 'jammer', 'repair'];
      const kind = forcedKind || kinds[Math.floor(Math.random() * kinds.length)];
      this.powerUps.push(new TK.PowerUp(spot.x, spot.y, kind));
    }

    _computeTargetZoom() {
      const minDim = Math.min(window.innerWidth, window.innerHeight);
      const base = TK.clamp(minDim / 740, 0.72, 1.08);
      if (!this.player) return base;
      return base * (this.player.nitroTimer > 0 ? 0.91 : 1.0);
    }

    onPlayerDestroyed() {
      if (this.state !== 'PLAYING') return;
      this.state = 'GAME_OVER';
      this.joystick.reset();
      this.spawnExplosion(this.player.x, this.player.y, 1.45);
      this.sound.playLose();

      this.ui.loseTime.textContent = TK.formatTime(this.elapsed);

      if (this.mode === 'endless') {
        if (this.elapsed > this.save.bestEndlessTime) {
          this.save.bestEndlessTime = Math.floor(this.elapsed);
          this._persistSave();
        }
        this.ui.loseBest.textContent = '★ ' + TK.formatTime(this.save.bestEndlessTime);
        this.ui.loseBest.classList.remove('hidden');
      } else {
        this.ui.loseBest.classList.add('hidden');
      }

      this.ui.sirenOverlay.classList.remove('active');
      setTimeout(() => {
        if (this.state === 'GAME_OVER') {
          this.ui.loseOverlay.classList.remove('hidden');
        }
      }, 500);
    }

    onLevelComplete() {
      if (this.state !== 'PLAYING') return;
      this.state = 'LEVEL_COMPLETE';
      this.joystick.reset();
      this.sound.playWin();

      const cfg = this.map.config;
      let stars = 1;
      if (this.player.health >= 45 || this.elapsed <= cfg.parTime * 1.15) stars = 2;
      if (this.player.health >= 65 && this.elapsed <= cfg.parTime) stars = 3;

      this.save.stars[cfg.id] = Math.max(this.save.stars[cfg.id] || 0, stars);
      this._persistSave();

      this.ui.winTitle.textContent = cfg.name;
      this.ui.winTime.textContent = TK.formatTime(this.elapsed);
      this.ui.winStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
      this.ui.btnNextLevel.textContent =
        this.currentLevelIdx + 1 < TK.LEVELS.length ? 'SONRAKİ' : 'BAŞTAN';

      this.ui.sirenOverlay.classList.remove('active');
      this.ui.winOverlay.classList.remove('hidden');
    }

    _loop(now) {
      const rawDt = (now - this.lastFrame) / 1000;
      this.lastFrame = now;
      const dt = Math.min(rawDt, 0.05);

      if (this.state === 'PLAYING') {
        this._updatePlaying(dt);
      } else if (
        this.state === 'MENU' ||
        this.state === 'LEVEL_SELECT' ||
        (this.state === 'THEME_SELECT' && this.returnOverlayAfterTheme !== 'PAUSED') ||
        (this.state === 'SETTINGS' && this.returnOverlayAfterSettings !== 'PAUSED')
      ) {
        this._updateMenuBackdrop(dt);
      } else if (this.state === 'GAME_OVER' || this.state === 'LEVEL_COMPLETE') {
        this._updateAmbientEffects(dt);
      }

      this.renderer.render(this);
      requestAnimationFrame((ts) => this._loop(ts));
    }

    _updateMenuBackdrop(dt) {
      this.elapsed += dt;
      if (!this.map) return;
      // Smooth continuous aerial cruise across the infinite city behind the menu!
      this.camera.x += 55 * dt;
      this.camera.y += 28 * dt;
      this.camera.zoom = 0.85;
      this.camera.shakeX = 0;
      this.camera.shakeY = 0;

      if (this.helicopters[0]) {
        const h = this.helicopters[0];
        h.rotorAngle += dt * 22;
        h.tailRotorAngle += dt * 34;
        h.sirenPhase += dt * 10;
        h.x = this.camera.x + Math.cos(this.elapsed * 0.6) * 140;
        h.y = this.camera.y + Math.sin(this.elapsed * 0.6) * 110;
        h.lightX = this.camera.x + Math.sin(this.elapsed * 0.9) * 150;
        h.lightY = this.camera.y + Math.cos(this.elapsed * 0.8) * 120;
        h.angle = Math.atan2(h.lightY - h.y, h.lightX - h.x);
      }
      this._updatePedestrians(dt);
      this._updateTrafficCars(dt);
      this._updateTrain(dt);
    }

    _updateAmbientEffects(dt) {
      this.elapsed += dt;
      this._updateParticles(dt);
      this._updateCameraShake(dt);
    }

    _updateEndlessEscalation() {
      const t = this.elapsed;
      const cfg = this.map.config;

      // Escalate police count & types as survival time climbs!
      cfg.maxPoliceCars = Math.min(10, 4 + Math.floor(t / 24));
      cfg.spawnInterval = Math.max(2.6, 5.5 - t * 0.02);

      if (t > 45) {
        cfg.policePool = ['patrol', 'interceptor', 'interceptor', 'swat'];
      } else if (t > 18) {
        cfg.policePool = ['patrol', 'interceptor'];
      }

      // Add extra police helicopters over time (up to 4!)
      const desiredHelis = t >= 135 ? 4 : t >= 85 ? 3 : t >= 42 ? 2 : 1;
      const hazardType = t >= 55 ? 'emp' : 'spikes';
      const aggression = TK.clamp(0.85 + t * 0.004, 0.85, 1.35);

      for (let i = 0; i < this.helicopters.length; i++) {
        this.helicopters[i].aggression = aggression;
        this.helicopters[i].hazardType = hazardType;
      }

      while (this.helicopters.length < desiredHelis) {
        this._spawnHelicopter(this.helicopters.length, aggression, hazardType);
      }
    }

    _updatePlaying(dt) {
      const cfg = this.map.config;
      this.elapsed += dt;

      if (this.mode === 'endless') {
        this._updateEndlessEscalation();
      }

      if (this.damageFlashTimer > 0) {
        this.damageFlashTimer -= dt;
        if (this.damageFlashTimer <= 0) {
          this.ui.damageFlash.classList.remove('flash');
        }
      }

      // 1. Player
      this.player.update(dt, this.joystick, this.map, this);
      if (this.state !== 'PLAYING') return;

      // 2. Helicopters
      let maxHeliLock = 0;
      let anyHeliSpotting = false;
      let nearestHeliDist = Infinity;

      for (let i = 0; i < this.helicopters.length; i++) {
        const h = this.helicopters[i];
        h.update(dt, this.player, this.map, this);
        if (h.lockProgress > maxHeliLock) maxHeliLock = h.lockProgress;
        if (h.isSpotting) anyHeliSpotting = true;
        const hd = TK.dist(this.player.x, this.player.y, h.x, h.y);
        if (hd < nearestHeliDist) nearestHeliDist = hd;
      }

      // 3. Police Cars & Coast-Guard Patrol Boats!
      let nearestPoliceDist = Infinity;
      let matchingModePolice = 0;
      for (let i = 0; i < this.policeCars.length; i++) {
        const p = this.policeCars[i];
        p.update(dt, this.player, this.map, this, anyHeliSpotting);
        if (p.alive) {
          const pd = TK.dist(this.player.x, this.player.y, p.x, p.y);
          if (pd < nearestPoliceDist) nearestPoliceDist = pd;
          if (Boolean(p.isBoat) === Boolean(this.player.isBoat)) {
            matchingModePolice++;
          } else if (pd > 950) {
            // Recycle units stranded in the opposite domain (land vs ocean) so active pursuit stays intense!
            p.alive = false;
          }
          // In Infinite Mode, recycle units left very far behind so pursuit stays intense ahead
          if (this.map.infinite && pd > 1550) {
            p.alive = false;
          }
        }
      }

      this._resolveVehicleCollisions();
      this.policeCars = this.policeCars.filter((p) => p.alive);

      const targetMax = this.escapeUnlocked ? cfg.maxPoliceCars + 1 : cfg.maxPoliceCars;
      if (matchingModePolice < targetMax && this.policeCars.length < targetMax + 2) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          this.spawnTimer = cfg.spawnInterval;
          if (this.player.isBoat) {
            this._spawnPoliceBoat(480, 920);
          } else {
            const pool = cfg.policePool;
            const nextType = pool[Math.floor(Math.random() * pool.length)];
            this._spawnPoliceCar(nextType, 620, 1050);
          }
        }
      }

      // 4. Aerial Hazards
      for (let i = 0; i < this.hazards.length; i++) {
        this.hazards[i].update(dt, this.player, this);
      }
      this.hazards = this.hazards.filter((h) => h.alive);

      // 5. Props, Roadside Pedestrians, Civilian Traffic & Passing Train!
      this._updateProps(dt);
      this._updatePedestrians(dt);
      this._updateTrafficCars(dt);
      this._updateTrain(dt);

      // 6. Power-Ups (also recycle distant ones in Infinite Mode)
      for (let i = 0; i < this.powerUps.length; i++) {
        const pu = this.powerUps[i];
        pu.update(dt, this.player, this);
        if (this.map.infinite && pu.alive && TK.dist(this.player.x, this.player.y, pu.x, pu.y) > 1500) {
          pu.alive = false;
        }
      }
      this.powerUps = this.powerUps.filter((p) => p.alive);

      this.powerupTimer -= dt;
      if (this.powerupTimer <= 0) {
        this.powerupTimer = 7.0;
        this._spawnPowerUp();
      }

      // 7. Level Objectives
      if (this.map.checkpoints && this.map.checkpoints.length > 0) {
        this._checkObjectives();
      }

      // 8. Particles & Skids
      this._updateParticles(dt);

      // 9. Camera
      const lookX = this.player.x + this.player.vx * 0.28;
      const lookY = this.player.y + this.player.vy * 0.28;
      this.camera.x = TK.lerp(this.camera.x, lookX, Math.min(1, dt * 6.5));
      this.camera.y = TK.lerp(this.camera.y, lookY, Math.min(1, dt * 6.5));
      this.camera.zoom = TK.lerp(this.camera.zoom, this._computeTargetZoom(), Math.min(1, dt * 3.5));
      this._updateCameraShake(dt);

      // 10. Audio & Minimal HUD (Full 4-channel procedural audio!)
      const pSpec = this.player.spec || TK.PLAYER_VEHICLES.sport;
      this.sound.updateLoops(dt, {
        speed: Math.hypot(this.player.vx, this.player.vy),
        nitro: this.player.nitroTimer > 0,
        drifting: this.player.drifting,
        slipAmount: this.player.slipAmount,
        isBoat: this.player.isBoat,
        enginePitch: pSpec.enginePitch,
        engineType: pSpec.engineType,
        nearestPoliceDist,
        nearestHeliDist,
        heliLock: maxHeliLock
      });

      const inDanger = nearestPoliceDist < 220 || anyHeliSpotting;
      this.ui.sirenOverlay.classList.toggle('active', inDanger);
      this._updateHUD();
    }

    _resolveVehicleCollisions() {
      const player = this.player;
      const cars = this.policeCars;

      for (let i = 0; i < cars.length; i++) {
        const p = cars[i];
        if (!p.alive) continue;
        if (Boolean(p.isBoat) !== Boolean(player.isBoat)) continue;

        const dx = player.x - p.x;
        const dy = player.y - p.y;
        const minDist = player.radius + p.radius;
        const dSq = dx * dx + dy * dy;

        if (dSq < minDist * minDist && dSq > 0.001) {
          const d = Math.sqrt(dSq);
          const nx = dx / d;
          const ny = dy / d;
          const overlap = minDist - d;

          const pMass = player.mass || 1.0;
          const totalMass = pMass + p.mass;
          player.x += nx * overlap * (p.mass / totalMass);
          player.y += ny * overlap * (p.mass / totalMass);
          p.x -= nx * overlap * (pMass / totalMass);
          p.y -= ny * overlap * (pMass / totalMass);

          const rvx = player.vx - p.vx;
          const rvy = player.vy - p.vy;
          const closing = -(rvx * nx + rvy * ny);

          if (closing > 0) {
            const impulse = Math.max(90, closing * 0.72);
            player.vx += nx * impulse * (p.mass / totalMass);
            player.vy += ny * impulse * (p.mass / totalMass);
            p.vx -= nx * impulse * ((1.5 * pMass) / totalMass);
            p.vy -= ny * impulse * ((1.5 * pMass) / totalMass);

            this.spawnSparks((player.x + p.x) * 0.5, (player.y + p.y) * 0.5, 10);

            if (player.nitroTimer > 0) {
              p.damage(p.type === 'swat' ? 45 : 75, this);
              if (p.alive && !p.flipping) {
                p.triggerFlip(this, Math.random() > 0.5 ? 1 : -1, 1.35);
              }
              this.addShake(8);
              this.sound.playCrash(0.9);
            } else if (p.hitCooldown <= 0 && (!p.flipping || p.z < 20)) {
              p.hitCooldown = 0.55;
              const dmg = Math.round(p.spec.damage * TK.clamp(closing / 180, 0.75, 1.35));
              player.takeDamage(dmg, this);
              p.damage(closing * 0.12 * pMass, this);
              // Heavy SUV/Muscle cars can also send patrol cars tumbling on hard side-slams!
              if (pMass >= 1.3 && closing > 195 && p.alive && !p.flipping && Math.random() < 0.45) {
                p.triggerFlip(this, Math.random() > 0.5 ? 1 : -1, 1.15);
              }
            }
          }
        }
      }

      for (let i = 0; i < cars.length; i++) {
        const a = cars[i];
        if (!a.alive) continue;
        for (let j = i + 1; j < cars.length; j++) {
          const b = cars[j];
          if (!b.alive) continue;

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minDist = a.radius + b.radius;
          const dSq = dx * dx + dy * dy;

          if (dSq < minDist * minDist && dSq > 0.001) {
            const d = Math.sqrt(dSq);
            const nx = dx / d;
            const ny = dy / d;
            const overlap = (minDist - d) * 0.5;

            a.x -= nx * overlap;
            a.y -= ny * overlap;
            b.x += nx * overlap;
            b.y += ny * overlap;

            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const closing = -(rvx * nx + rvy * ny);

            if (closing > 35) {
              const imp = closing * 0.65;
              a.vx -= nx * imp;
              a.vy -= ny * imp;
              b.vx += nx * imp;
              b.vy += ny * imp;

              if (closing > 145) {
                const dmg = (closing - 105) * 0.28;
                a.damage(dmg, this);
                b.damage(dmg, this);
                this.spawnSparks((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, 8);
                // Hard police-on-police T-bone can also send a cruiser flipping!
                if (closing > 185 && Math.random() < 0.55) {
                  if (a.alive && !a.flipping) a.triggerFlip(this, 1, 1.15);
                  else if (b.alive && !b.flipping) b.triggerFlip(this, -1, 1.15);
                }
              }
            }
          }
        }
      }
    }

    // ---- PASSING FREIGHT / COMMUTER TRAIN ON DOUBLE-TRACK RAILROAD ----
    _initTrain() {
      if (!this.map || this.map.biome === 'winter' || this.map.biome === 'islands') {
        this.train = null;
        return;
      }
      const railBaseX = this.map.roadW + 24; // 214 (double tracks at 198 and 230)
      // Pin 8 inspired vibrant illustrated freight/commuter railcar palette (cobalt, burnt-orange, ochre, slate, cream)
      const carColors = ['#d95f2b', '#c78c32', '#3a6b8c', '#d4d0c5', '#c85328', '#48627a'];
      this.train = {
        railBaseX,
        trackIdx: 0, // 0 -> west track (southbound), 1 -> east track (northbound)
        x: railBaseX - 16,
        y: (this.camera.y || 0) - 780,
        dir: 1, // +1 south, -1 north
        speed: 330,
        carCount: 7,
        carLen: 88,
        carSpacing: 98,
        carWidth: 28,
        locoColor: '#2d6ea3',
        carColors,
        cooldown: 0,
        active: true
      };
    }

    _updateTrain(dt) {
      const tr = this.train;
      if (!tr || !this.map) return;

      if (!tr.active) {
        tr.cooldown -= dt;
        if (tr.cooldown <= 0) {
          tr.trackIdx = 1 - tr.trackIdx;
          tr.dir = tr.trackIdx === 0 ? 1 : -1;
          tr.x = tr.railBaseX + (tr.trackIdx === 0 ? -16 : 16);
          tr.y = this.camera.y - tr.dir * 1650;
          tr.active = true;
        }
        return;
      }

      tr.y += tr.dir * tr.speed * dt;
      const tailY = tr.y - tr.dir * (tr.carCount - 1) * tr.carSpacing;

      // Deactivate once entire train has passed well beyond camera, then schedule next pass
      if ((tr.dir > 0 && tailY > this.camera.y + 1850) || (tr.dir < 0 && tailY < this.camera.y - 1850)) {
        tr.active = false;
        tr.cooldown = TK.rand(6.5, 11.0);
        return;
      }

      // Check collisions between train cars and player / police vehicles!
      const halfW = tr.carWidth * 0.5;
      const halfL = tr.carLen * 0.5;
      const testVehicle = (v, isPlayer) => {
        if (!v || (v.alive === false) || v.isBoat || v.boarding) return;
        if (Math.abs(v.x - tr.x) > halfW + v.radius + 10) return;
        for (let i = 0; i < tr.carCount; i++) {
          const cy = tr.y - tr.dir * i * tr.carSpacing;
          const rect = { x: tr.x - halfW, y: cy - halfL, w: tr.carWidth, h: tr.carLen };
          const hit = TK.circleRectResolve(v.x, v.y, v.radius, rect);
          if (hit) {
            const pushSign = v.x >= tr.x ? 1 : -1;
            v.x += hit.nx * hit.overlap + pushSign * 8;
            v.y += hit.ny * hit.overlap;
            v.vx = pushSign * 260;
            v.vy = tr.dir * 140;
            this.spawnSparks(v.x, v.y, 12);
            this.sound.playCrash(0.7);
            this.addShake(6);
            if (isPlayer) {
              v.takeDamage(14, this);
            } else if (typeof v.triggerFlip === 'function' && !v.flipping) {
              v.triggerFlip(this, pushSign, 1.35);
            }
            break;
          }
        }
      };

      if (this.player) testVehicle(this.player, true);
      for (let i = 0; i < this.policeCars.length; i++) {
        testVehicle(this.policeCars[i], false);
      }
    }

    // ---- CIVILIAN TRAFFIC CARS CRUISING ALONG ARTERIAL ROADS ----
    _seedTrafficCars(count) {
      if (!this.map) return;
      for (let i = 0; i < count; i++) {
        this._spawnTrafficCarNear(this.camera.x, this.camera.y, 260);
      }
    }

    _spawnTrafficCarNear(cx, cy, minDist) {
      if (!this.map) return false;
      const cs = this.map.chunkSize || 560;
      const rw = this.map.roadW || 190;
      const maxLandCol = this.map.hasOcean ? this.map.coastCol - 1 : 999999;
      const pal = ['#b6bcc4', '#434952', '#dcd8ce', '#324a63', '#385443', '#6e3236', '#9e8f78', '#c89b32', '#555c66'];
      const pcx = Math.floor(cx / cs);
      const pcy = Math.floor(cy / cs);

      for (let attempt = 0; attempt < 14; attempt++) {
        const horiz = Math.random() < 0.5;
        let x, y, angle, laneDir;
        if (horiz) {
          // Even row arterial horizontal road (guaranteed open!)
          const ry = (pcy + Math.floor(TK.rand(-2, 3))) & ~1;
          const roadCenterY = ry * cs + rw * 0.5;
          laneDir = Math.random() < 0.5 ? 1 : -1;
          // Right-hand driving lane offset
          y = roadCenterY + (laneDir > 0 ? 38 : -38);
          const maxX = this.map.hasOcean ? this.map.coastX - 90 : cx + 1100;
          x = Math.min(maxX, cx + TK.rand(-1050, 1050));
          angle = laneDir > 0 ? 0 : Math.PI;
        } else {
          // Even column arterial vertical road (guaranteed open!)
          let rx = (pcx + Math.floor(TK.rand(-2, 3))) & ~1;
          if (rx > maxLandCol) rx = maxLandCol & ~1;
          const roadCenterX = rx * cs + rw * 0.5;
          laneDir = Math.random() < 0.5 ? 1 : -1;
          x = roadCenterX + (laneDir > 0 ? -38 : 38);
          y = cy + TK.rand(-1050, 1050);
          angle = laneDir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        }

        const dCam = Math.hypot(x - cx, y - cy);
        if (dCam < minDist || dCam > 1350) continue;
        if (this.player && Math.hypot(x - this.player.x, y - this.player.y) < 220) continue;

        let tooClose = false;
        for (let i = 0; i < this.trafficCars.length; i++) {
          if (Math.hypot(x - this.trafficCars[i].x, y - this.trafficCars[i].y) < 150) { tooClose = true; break; }
        }
        if (tooClose) continue;

        const busPal = ['#d96b2b', '#3891a6', '#e0b83e', '#6f9c6e', '#e5e7eb'];
        const rollKind = Math.random();
        const isBus = rollKind < 0.24;
        const isVan = !isBus && rollKind < 0.44;
        const color = isBus
          ? busPal[Math.floor(Math.random() * busPal.length)]
          : pal[Math.floor(Math.random() * pal.length)];
        this.trafficCars.push({
          x,
          y,
          vx: Math.cos(angle) * 130,
          vy: Math.sin(angle) * 130,
          angle,
          cruiseSpeed: isBus ? TK.rand(105, 138) : TK.rand(120, 168),
          speed: 125,
          radius: isBus ? 21 : isVan ? 17 : 15,
          length: isBus ? 62 : isVan ? 44 : 38,
          width: isBus ? 22 : isVan ? 21 : 19,
          color,
          isBus,
          isVan,
          stunTimer: 0,
          hitCooldown: 0
        });
        return true;
      }
      return false;
    }

    _updateTrafficCars(dt) {
      if (!this.map) return;
      const cx = this.camera.x;
      const cy = this.camera.y;
      const maxTraffic = 14;

      for (let i = this.trafficCars.length - 1; i >= 0; i--) {
        const c = this.trafficCars[i];
        if (Math.hypot(c.x - cx, c.y - cy) > 1550) {
          this.trafficCars.splice(i, 1);
          continue;
        }
        if (this.map.hasOcean && c.x > this.map.coastX - 65) {
          this.trafficCars.splice(i, 1);
          continue;
        }

        if (c.hitCooldown > 0) c.hitCooldown = Math.max(0, c.hitCooldown - dt);
        if (c.stunTimer > 0) {
          c.stunTimer = Math.max(0, c.stunTimer - dt);
          c.vx *= Math.pow(0.18, dt);
          c.vy *= Math.pow(0.18, dt);
          c.x += c.vx * dt;
          c.y += c.vy * dt;
          continue;
        }

        // Gently brake if another vehicle or the train is right ahead in our lane
        const fx = Math.cos(c.angle);
        const fy = Math.sin(c.angle);
        let targetSpd = c.cruiseSpeed;

        const checkAhead = (ox, oy, distLim) => {
          const dx = ox - c.x;
          const dy = oy - c.y;
          const fwd = dx * fx + dy * fy;
          const lat = Math.abs(-dx * fy + dy * fx);
          if (fwd > 12 && fwd < distLim && lat < 26) targetSpd = 0;
        };
        if (this.player && !this.player.isBoat) checkAhead(this.player.x, this.player.y, 110);
        for (let j = 0; j < this.trafficCars.length; j++) {
          if (i !== j) checkAhead(this.trafficCars[j].x, this.trafficCars[j].y, 105);
        }
        if (this.train && this.train.active && Math.abs(c.x - this.train.x) < 120) {
          const tr = this.train;
          const minY = Math.min(tr.y, tr.y - tr.dir * (tr.carCount - 1) * tr.carSpacing) - 90;
          const maxY = Math.max(tr.y, tr.y - tr.dir * (tr.carCount - 1) * tr.carSpacing) + 90;
          if (c.y >= minY && c.y <= maxY) checkAhead(tr.x, c.y, 120);
        }

        c.speed = TK.lerp(c.speed, targetSpd, Math.min(1, dt * 4.5));
        c.vx = fx * c.speed;
        c.vy = fy * c.speed;
        c.x += c.vx * dt;
        c.y += c.vy * dt;

        // Player <-> Civilian car elastic collision
        if (this.player && !this.player.isBoat && !this.player.boarding && c.hitCooldown <= 0) {
          const hit = TK.circleCircleResolve(this.player.x, this.player.y, this.player.radius, c.x, c.y, c.radius);
          if (hit) {
            this.player.x += hit.nx * hit.overlap * 0.55;
            this.player.y += hit.ny * hit.overlap * 0.55;
            c.x -= hit.nx * hit.overlap * 0.65;
            c.y -= hit.ny * hit.overlap * 0.65;
            c.vx = -hit.nx * 190 + this.player.vx * 0.45;
            c.vy = -hit.ny * 190 + this.player.vy * 0.45;
            c.stunTimer = 0.75;
            c.hitCooldown = 0.45;
            this.player.vx *= 0.78;
            this.player.vy *= 0.78;
            this.spawnSparks((this.player.x + c.x) * 0.5, (this.player.y + c.y) * 0.5, 8);
            this.sound.playCrash(0.45);
            this.addShake(3.2);
            this.player.takeDamage(5, this);
          }
        }

        // Police <-> Civilian car bump
        for (let pIdx = 0; pIdx < this.policeCars.length; pIdx++) {
          const p = this.policeCars[pIdx];
          if (!p.alive || p.isBoat) continue;
          const hit = TK.circleCircleResolve(p.x, p.y, p.radius, c.x, c.y, c.radius);
          if (hit) {
            p.x += hit.nx * hit.overlap * 0.5;
            p.y += hit.ny * hit.overlap * 0.5;
            c.x -= hit.nx * hit.overlap * 0.6;
            c.y -= hit.ny * hit.overlap * 0.6;
            c.vx = -hit.nx * 160;
            c.vy = -hit.ny * 160;
            c.stunTimer = 0.65;
          }
        }
      }

      if (this.trafficCars.length < maxTraffic) {
        this._spawnTrafficCarNear(cx, cy, 620);
      }
    }

    _seedPedestrians(count) {
      if (!this.map) return;
      const cx = this.camera.x;
      const cy = this.camera.y;
      for (let i = 0; i < count; i++) {
        this._spawnPedestrianNear(cx, cy, 0);
      }
    }

    _spawnPedestrianNear(cx, cy, minDist) {
      if (!this.map) return false;
      const geom = this.map.getVisibleGeometry({
        minX: cx - 1050,
        maxX: cx + 1050,
        minY: cy - 1050,
        maxY: cy + 1050
      });
      const coats = ['#2c3542', '#4a5568', '#8c7a66', '#5e493b', '#3a4f41', '#6b3e3e', '#cfc9be', '#334155', '#7c6f64', '#4d5d6e'];
      const pants = ['#1e242c', '#2b303a', '#3a3f47', '#4a453e'];
      const hairs = ['#1c1917', '#3f2c1f', '#6b4f35', '#9a8b7a', '#292524'];
      const skins = ['#e2bca0', '#d4a684', '#c18d68', '#edd0b8'];

      const sidewalks = (geom.sidewalks || []).filter((s) => {
        if (s.w < 64 || s.h < 64) return false;
        const scx = s.x + s.w * 0.5;
        const scy = s.y + s.h * 0.5;
        const d = Math.hypot(scx - cx, scy - cy);
        return d < 1150;
      });

      const pickStyle = () => ({
        coat: coats[Math.floor(Math.random() * coats.length)],
        pants: pants[Math.floor(Math.random() * pants.length)],
        hair: hairs[Math.floor(Math.random() * hairs.length)],
        skin: skins[Math.floor(Math.random() * skins.length)],
        speed: 26 + Math.random() * 18,
        phase: Math.random() * Math.PI * 2,
        panicTimer: 0
      });

      // Primary: walk continuously around the outer perimeter of city sidewalks (right beside roads!)
      if (sidewalks.length > 0) {
        for (let attempt = 0; attempt < 10; attempt++) {
          const s = sidewalks[Math.floor(Math.random() * sidewalks.length)];
          const inset = 7 + Math.random() * 5;
          const x0 = s.x + inset;
          const y0 = s.y + inset;
          const x1 = s.x + s.w - inset;
          const y1 = s.y + s.h - inset;
          if (x1 - x0 < 36 || y1 - y0 < 36) continue;
          const side = Math.floor(Math.random() * 4);
          const dir = Math.random() < 0.5 ? 1 : -1;
          const frac = 0.1 + Math.random() * 0.8;
          let px, py, angle;
          if (side === 0) { px = x0 + (x1 - x0) * frac; py = y0; angle = dir > 0 ? 0 : Math.PI; }
          else if (side === 1) { px = x1; py = y0 + (y1 - y0) * frac; angle = dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5; }
          else if (side === 2) { px = x0 + (x1 - x0) * frac; py = y1; angle = dir > 0 ? Math.PI : 0; }
          else { px = x0; py = y0 + (y1 - y0) * frac; angle = dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5; }

          if (minDist > 0 && Math.hypot(px - cx, py - cy) < minDist) continue;
          const style = pickStyle();
          this.pedestrians.push({
            kind: 'sidewalk',
            x: px,
            y: py,
            angle,
            box: { x0, y0, x1, y1 },
            side,
            dir,
            ...style
          });
          return true;
        }
      }

      // Fallback for rural/desert/snow roads: walk along outer roadside shoulder of a roadRect
      const roads = geom.roadRects || [];
      if (roads.length > 0) {
        for (let attempt = 0; attempt < 10; attempt++) {
          const r = roads[Math.floor(Math.random() * roads.length)];
          const horiz = r.orient === 'h';
          const sideSign = Math.random() < 0.5 ? -1 : 1;
          const segLen = 220;
          let x1, y1, x2, y2;
          if (horiz) {
            const base = TK.clamp(cx + TK.rand(-700, 700), r.x + 60, r.x + r.w - 60);
            const ry = sideSign < 0 ? r.y - 12 : r.y + r.h + 12;
            x1 = Math.max(r.x + 40, base - segLen * 0.5);
            x2 = Math.min(r.x + r.w - 40, base + segLen * 0.5);
            y1 = ry;
            y2 = ry;
          } else {
            const base = TK.clamp(cy + TK.rand(-700, 700), r.y + 60, r.y + r.h - 60);
            const rx = sideSign < 0 ? r.x - 12 : r.x + r.w + 12;
            x1 = rx;
            x2 = rx;
            y1 = Math.max(r.y + 40, base - segLen * 0.5);
            y2 = Math.min(r.y + r.h - 40, base + segLen * 0.5);
          }
          const frac = Math.random();
          const px = x1 + (x2 - x1) * frac;
          const py = y1 + (y2 - y1) * frac;
          if (minDist > 0 && Math.hypot(px - cx, py - cy) < minDist) continue;
          // Ensure not inside water or a building
          let blocked = false;
          const waters = geom.waters || [];
          for (let w = 0; w < waters.length; w++) {
            const wa = waters[w];
            if (px >= wa.x - 8 && px <= wa.x + wa.w + 8 && py >= wa.y - 8 && py <= wa.y + wa.h + 8) { blocked = true; break; }
          }
          if (blocked) continue;
          const style = pickStyle();
          this.pedestrians.push({
            kind: 'segment',
            x: px,
            y: py,
            x1, y1, x2, y2,
            t: frac,
            dir: Math.random() < 0.5 ? 1 : -1,
            angle: horiz ? 0 : Math.PI * 0.5,
            ...style
          });
          return true;
        }
      }
      return false;
    }

    _updatePedestrians(dt) {
      if (!this.map) return;
      const cx = this.camera.x;
      const cy = this.camera.y;
      const maxCount = 34;

      // Update active pedestrians
      for (let i = this.pedestrians.length - 1; i >= 0; i--) {
        const ped = this.pedestrians[i];
        if (Math.hypot(ped.x - cx, ped.y - cy) > 1350) {
          this.pedestrians.splice(i, 1);
          continue;
        }

        // Brief hurry-up if a car passes very close
        if (ped.panicTimer > 0) ped.panicTimer = Math.max(0, ped.panicTimer - dt);
        if (this.player && !this.player.isBoat && Math.hypot(ped.x - this.player.x, ped.y - this.player.y) < 75) {
          ped.panicTimer = 0.9;
        }
        const spd = ped.speed * (ped.panicTimer > 0 ? 1.85 : 1.0);
        ped.phase += dt * (spd * 0.24);

        if (ped.kind === 'sidewalk') {
          const b = ped.box;
          const step = spd * dt;
          if (ped.side === 0) {
            ped.x += step * ped.dir;
            ped.angle = ped.dir > 0 ? 0 : Math.PI;
            if (ped.x >= b.x1) { ped.x = b.x1; ped.side = 1; }
            else if (ped.x <= b.x0) { ped.x = b.x0; ped.side = 3; }
          } else if (ped.side === 1) {
            ped.y += step * ped.dir;
            ped.angle = ped.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
            if (ped.y >= b.y1) { ped.y = b.y1; ped.side = 2; }
            else if (ped.y <= b.y0) { ped.y = b.y0; ped.side = 0; }
          } else if (ped.side === 2) {
            ped.x -= step * ped.dir;
            ped.angle = ped.dir > 0 ? Math.PI : 0;
            if (ped.x <= b.x0) { ped.x = b.x0; ped.side = 3; }
            else if (ped.x >= b.x1) { ped.x = b.x1; ped.side = 1; }
          } else {
            ped.y -= step * ped.dir;
            ped.angle = ped.dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
            if (ped.y <= b.y0) { ped.y = b.y0; ped.side = 0; }
            else if (ped.y >= b.y1) { ped.y = b.y1; ped.side = 2; }
          }
        } else {
          const len = Math.max(10, Math.hypot(ped.x2 - ped.x1, ped.y2 - ped.y1));
          ped.t += (spd * dt / len) * ped.dir;
          if (ped.t >= 1) { ped.t = 1; ped.dir = -1; }
          else if (ped.t <= 0) { ped.t = 0; ped.dir = 1; }
          const nx = ped.x1 + (ped.x2 - ped.x1) * ped.t;
          const ny = ped.y1 + (ped.y2 - ped.y1) * ped.t;
          ped.angle = Math.atan2(ny - ped.y, nx - ped.x);
          ped.x = nx;
          ped.y = ny;
        }
      }

      // Gently top up pedestrians offscreen ahead as camera moves
      if (this.pedestrians.length < maxCount) {
        for (let k = 0; k < 2 && this.pedestrians.length < maxCount; k++) {
          this._spawnPedestrianNear(cx, cy, 560);
        }
      }
    }

    _updateProps(dt) {
      const p = this.player;
      const props = this.map.getPropsNear(p.x, p.y, 460);

      for (let i = 0; i < props.length; i++) {
        const pr = props[i];
        if (!pr.alive) {
          pr.x += pr.vx * dt;
          pr.y += pr.vy * dt;
          pr.vx *= 0.91;
          pr.vy *= 0.91;
          pr.rot += pr.vrot * dt;
          pr.vrot *= 0.92;
          continue;
        }
        if (pr.kind === 'tree') continue;

        if (TK.dist(p.x, p.y, pr.x, pr.y) < p.radius + pr.radius) {
          pr.alive = false;
          pr.vx = p.vx * 1.45 + TK.rand(-60, 60);
          pr.vy = p.vy * 1.45 + TK.rand(-60, 60);
          pr.vrot = TK.rand(-14, 14);
          this.sound.playPropSmash();
          if (pr.kind === 'hydrant') {
            for (let k = 0; k < 10; k++) {
              this.spawnParticle({
                x: pr.x,
                y: pr.y,
                vx: TK.rand(-80, 80),
                vy: TK.rand(-80, 80),
                size: TK.rand(3, 6),
                color: '#38bdf8',
                life: 0.45
              });
            }
          }
        }
      }
    }

    _checkObjectives() {
      const p = this.player;

      if (!this.escapeUnlocked) {
        for (let i = 0; i < this.map.checkpoints.length; i++) {
          const cp = this.map.checkpoints[i];
          if (cp.collected) continue;
          if (TK.dist(p.x, p.y, cp.x, cp.y) <= cp.radius + p.radius + 6) {
            cp.collected = true;
            this.collectedCount++;
            this.sound.playCheckpoint();
            this.spawnSparks(cp.x, cp.y, 16);

            if (this.collectedCount >= this.map.checkpoints.length) {
              this.escapeUnlocked = true;
              this.sound.playEscapeOpen();
              this._spawnPoliceCar('interceptor', 550, 950);
            }
            this._rebuildDots();
          }
        }
      } else if (this.map.escapeZone) {
        const ez = this.map.escapeZone;
        if (
          p.x >= ez.x - 8 &&
          p.x <= ez.x + ez.w + 8 &&
          p.y >= ez.y - 8 &&
          p.y <= ez.y + ez.h + 8
        ) {
          this.onLevelComplete();
        }
      }
    }

    _updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.94;
        pt.vy *= 0.94;
        pt.life -= dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }

      for (let i = this.skidMarks.length - 1; i >= 0; i--) {
        this.skidMarks[i].alpha -= dt * 0.14;
        if (this.skidMarks[i].alpha <= 0) this.skidMarks.splice(i, 1);
      }
    }

    _updateCameraShake(dt) {
      if (this.camera.shake > 0.1) {
        this.camera.shakeX = (Math.random() * 2 - 1) * this.camera.shake;
        this.camera.shakeY = (Math.random() * 2 - 1) * this.camera.shake;
        this.camera.shake = Math.max(0, this.camera.shake - dt * 28);
      } else {
        this.camera.shake = 0;
        this.camera.shakeX = 0;
        this.camera.shakeY = 0;
      }
    }

    _updateHUD() {
      const p = this.player;
      if (!p) return;

      this.ui.time.textContent = TK.formatTime(this.elapsed);
      const hp = Math.ceil(p.health);
      this.ui.healthBar.style.width = hp + '%';
      this.ui.healthBar.classList.toggle('warn', hp <= 55 && hp > 28);
      this.ui.healthBar.classList.toggle('crit', hp <= 28);
    }
  }

  function bootGame() {
    if (!window.turboKacisGame) {
      window.turboKacisGame = new Game();
    }
    // Register offline Service Worker for full offline PWA gameplay!
    if (
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      typeof location !== 'undefined' &&
      (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')
    ) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', bootGame);
  } else {
    bootGame();
  }
})();
