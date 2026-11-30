(function () {
  const TK = (window.TurboKacis = window.TurboKacis || {});

  class Game {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.minimapCanvas = document.getElementById('minimapCanvas');
      this.renderer = new TK.GameRenderer(this.canvas, this.minimapCanvas);
      this.sound = new TK.SoundEngine();

      this.joystick = new TK.JoystickController({
        canvas: this.canvas,
        baseEl: document.getElementById('joystickBase'),
        knobEl: document.getElementById('joystickKnob'),
        hintEl: document.getElementById('joystickHint'),
        onFirstInput: () => this.sound.unlock()
      });

      this.ui = {
        hud: document.getElementById('hud'),
        sirenOverlay: document.getElementById('sirenOverlay'),
        damageFlash: document.getElementById('damageFlash'),
        levelTag: document.getElementById('hudLevelTag'),
        levelName: document.getElementById('hudLevelName'),
        healthBar: document.getElementById('hudHealthBar'),
        healthVal: document.getElementById('hudHealthVal'),
        boostBar: document.getElementById('hudBoostBar'),
        speedVal: document.getElementById('hudSpeedVal'),
        objCard: document.getElementById('hudObjectiveCard'),
        objIcon: document.getElementById('hudObjIcon'),
        objTitle: document.getElementById('hudObjTitle'),
        objProgress: document.getElementById('hudObjProgress'),
        wanted: document.getElementById('hudWanted'),
        score: document.getElementById('hudScore'),
        time: document.getElementById('hudTime'),
        eventBanner: document.getElementById('eventBanner'),
        pillCover: document.getElementById('pillCover'),
        pillHeliLock: document.getElementById('pillHeliLock'),
        pillJammer: document.getElementById('pillJammer'),
        pillNitro: document.getElementById('pillNitro'),
        btnSound: document.getElementById('btnSound'),
        btnPause: document.getElementById('btnPause'),

        menuOverlay: document.getElementById('menuOverlay'),
        levelOverlay: document.getElementById('levelOverlay'),
        pauseOverlay: document.getElementById('pauseOverlay'),
        winOverlay: document.getElementById('winOverlay'),
        loseOverlay: document.getElementById('loseOverlay'),
        levelGrid: document.getElementById('levelGrid'),
        menuBestScore: document.getElementById('menuBestScore'),

        winTitle: document.getElementById('winTitle'),
        winStars: document.getElementById('winStars'),
        winScore: document.getElementById('winScore'),
        winTime: document.getElementById('winTime'),
        winWrecks: document.getElementById('winWrecks'),
        winHealth: document.getElementById('winHealth'),
        btnNextLevel: document.getElementById('btnNextLevel'),

        loseTitle: document.getElementById('loseTitle'),
        loseReason: document.getElementById('loseReason'),
        loseScore: document.getElementById('loseScore'),
        loseTime: document.getElementById('loseTime'),
        loseObj: document.getElementById('loseObj'),
        loseWrecks: document.getElementById('loseWrecks')
      };

      this.save = this._loadSave();
      this.state = 'MENU'; // MENU, LEVEL_SELECT, PLAYING, PAUSED, LEVEL_COMPLETE, GAME_OVER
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
      this.floatingTexts = [];

      this.score = 0;
      this.elapsed = 0;
      this.wreckCount = 0;
      this.collectedCount = 0;
      this.escapeUnlocked = false;
      this.spawnTimer = 0;
      this.powerupTimer = 3.5;
      this.bannerTimer = 0;
      this.damageFlashTimer = 0;
      this.scoreTickAccum = 0;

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
      this._refreshMenuStats();

      window.addEventListener('resize', () => this.renderer.resize());
      window.addEventListener('keydown', (e) => {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          if (this.state === 'PLAYING') this.pauseGame();
          else if (this.state === 'PAUSED') this.resumeGame();
        } else if (e.code === 'KeyR' && this.state === 'GAME_OVER') {
          this.startLevel(this.currentLevelIdx);
        }
      });

      requestAnimationFrame((ts) => this._loop(ts));
    }

    _loadSave() {
      try {
        const raw = localStorage.getItem(TK.STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          return {
            unlockedLevel: Math.max(1, parsed.unlockedLevel || 1),
            bestScore: parsed.bestScore || 0,
            stars: parsed.stars || {}
          };
        }
      } catch (e) {}
      return { unlockedLevel: 1, bestScore: 0, stars: {} };
    }

    _persistSave() {
      try {
        localStorage.setItem(TK.STORAGE_KEY, JSON.stringify(this.save));
      } catch (e) {}
    }

    _refreshMenuStats() {
      this.ui.menuBestScore.textContent = this.save.bestScore.toLocaleString('tr-TR');
    }

    _bindUI() {
      document.getElementById('btnPlay').addEventListener('click', () => {
        this.sound.unlock();
        const nextIdx = TK.clamp(this.save.unlockedLevel - 1, 0, TK.LEVELS.length - 1);
        this.startLevel(nextIdx);
      });

      document.getElementById('btnLevels').addEventListener('click', () => {
        this.sound.unlock();
        this.openLevelSelect();
      });

      document.getElementById('btnBackMenu').addEventListener('click', () => {
        this.showMenu();
      });

      this.ui.btnSound.addEventListener('click', () => {
        this.sound.unlock();
        const on = this.sound.toggle();
        this.ui.btnSound.textContent = on ? '🔊' : '🔇';
      });

      this.ui.btnPause.addEventListener('click', () => {
        if (this.state === 'PLAYING') this.pauseGame();
      });

      document.getElementById('btnResume').addEventListener('click', () => this.resumeGame());
      document.getElementById('btnRestartPause').addEventListener('click', () => {
        this.startLevel(this.currentLevelIdx);
      });
      document.getElementById('btnMenuPause').addEventListener('click', () => this.showMenu());

      this.ui.btnNextLevel.addEventListener('click', () => {
        if (this.currentLevelIdx + 1 < TK.LEVELS.length) {
          this.startLevel(this.currentLevelIdx + 1);
        } else {
          this.openLevelSelect();
        }
      });

      document.getElementById('btnReplayWin').addEventListener('click', () => {
        this.startLevel(this.currentLevelIdx);
      });
      document.getElementById('btnLevelsWin').addEventListener('click', () => this.openLevelSelect());

      document.getElementById('btnRetry').addEventListener('click', () => {
        this.startLevel(this.currentLevelIdx);
      });
      document.getElementById('btnLevelsLose').addEventListener('click', () => this.openLevelSelect());
      document.getElementById('btnMenuLose').addEventListener('click', () => this.showMenu());
    }

    _initMenuBackdrop() {
      // Load Level 1 map behind the menu for an instant live arcade city background
      this.map = TK.buildLevelMap(TK.LEVELS[0]);
      this.player = null;
      this.policeCars = [];
      this.helicopters = [
        new TK.PoliceHelicopter(this.map.width * 0.45, this.map.height * 0.45, 0, 0.8, 'spikes')
      ];
      this.hazards = [];
      this.powerUps = [];
      this.camera.x = this.map.width * 0.45;
      this.camera.y = this.map.height * 0.45;
      this.camera.zoom = 0.85;
    }

    _hideAllOverlays() {
      this.ui.menuOverlay.classList.add('hidden');
      this.ui.levelOverlay.classList.add('hidden');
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
      this._refreshMenuStats();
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

      TK.LEVELS.forEach((lvl, idx) => {
        const unlocked = lvl.id <= this.save.unlockedLevel;
        const stars = this.save.stars[lvl.id] || 0;
        const starStr = '★'.repeat(stars) + '☆'.repeat(3 - stars);

        const btn = document.createElement('button');
        btn.className = 'level-tile' + (unlocked ? '' : ' locked');
        btn.disabled = !unlocked;
        btn.innerHTML = `
          <div class="tile-top">
            <span class="tile-num">${unlocked ? 'SEVİYE ' + lvl.id : '🔒 KİLİTLİ'}</span>
            <span class="tile-stars">${unlocked ? starStr : '☆☆☆'}</span>
          </div>
          <div class="tile-name">${lvl.name}</div>
          <div class="tile-desc">${lvl.subtitle}</div>
          <div class="tile-meta">
            <span class="tile-chip">🚓 ${lvl.maxPoliceCars} Polis</span>
            <span class="tile-chip">🚁 ${lvl.heliCount} Helikopter</span>
            <span class="tile-chip">★ ${lvl.checkpoints.length} Nokta</span>
          </div>
        `;
        if (unlocked) {
          btn.addEventListener('click', () => {
            this.sound.unlock();
            this.startLevel(idx);
          });
        }
        grid.appendChild(btn);
      });
    }

    startLevel(levelIdx) {
      this.currentLevelIdx = TK.clamp(levelIdx, 0, TK.LEVELS.length - 1);
      const cfg = TK.LEVELS[this.currentLevelIdx];

      this.map = TK.buildLevelMap(cfg);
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
      this.floatingTexts = [];

      this.score = 0;
      this.elapsed = 0;
      this.wreckCount = 0;
      this.collectedCount = 0;
      this.escapeUnlocked = false;
      this.spawnTimer = cfg.spawnInterval * 0.7;
      this.powerupTimer = 2.0;
      this.scoreTickAccum = 0;

      // Spawn initial police cars on nearby intersections at safe chase distance
      cfg.initialPolice.forEach((typeId) => {
        this._spawnPoliceCar(typeId, 460, 760);
      });

      // Spawn level police helicopters immediately from perimeter so they sweep right in!
      for (let i = 0; i < cfg.heliCount; i++) {
        const edgeAngle = (Math.PI * 2 * i) / cfg.heliCount + 0.6;
        const hx = TK.clamp(this.player.x + Math.cos(edgeAngle) * 620, 60, this.map.width - 60);
        const hy = TK.clamp(this.player.y + Math.sin(edgeAngle) * 620, 60, this.map.height - 60);
        this.helicopters.push(
          new TK.PoliceHelicopter(hx, hy, i, cfg.heliAggression, cfg.heliHazardType)
        );
      }

      // Spawn 2 initial power-ups on the map
      this._spawnPowerUp('nitro');
      this._spawnPowerUp('repair');

      // Snap camera to player
      this.camera.x = this.player.x;
      this.camera.y = this.player.y;
      this.camera.zoom = this._computeTargetZoom();
      this.camera.shake = 0;

      this.joystick.reset();
      this._hideAllOverlays();
      this.ui.hud.classList.remove('hidden');
      this.ui.objCard.classList.remove('escape-ready');

      this.ui.levelTag.textContent = 'SEVİYE ' + cfg.id;
      this.ui.levelName.textContent = cfg.name;
      this.ui.wanted.textContent = '★'.repeat(cfg.wantedStars) + '☆'.repeat(5 - cfg.wantedStars);

      this.state = 'PLAYING';
      this.showBanner(`SEVİYE ${cfg.id}: ${cfg.name}`, 'default', 2.4);
      this._updateHUD();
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

    showBanner(text, variant, duration) {
      const el = this.ui.eventBanner;
      el.textContent = text;
      el.className = 'event-banner';
      if (variant === 'danger') el.classList.add('danger');
      if (variant === 'success') el.classList.add('success');
      el.classList.remove('hidden');
      this.bannerTimer = duration || 2.2;
    }

    addScore(points) {
      this.score += Math.round(points);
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
      if (this.skidMarks.length > 260) {
        this.skidMarks.shift();
      }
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
        grow: !!opts.grow
      });
      if (this.particles.length > 260) {
        this.particles.shift();
      }
    }

    spawnSmoke(x, y, color, size) {
      this.spawnParticle({
        x: x + TK.rand(-4, 4),
        y: y + TK.rand(-4, 4),
        vx: TK.rand(-18, 18),
        vy: TK.rand(-18, 18),
        size: size || 6,
        color: color || 'rgba(190, 200, 215, 0.4)',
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

    spawnFloatingText(x, y, text, color) {
      this.floatingTexts.push({
        x,
        y,
        text,
        color: color || '#ffffff',
        life: 1.15,
        maxLife: 1.15
      });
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
      const candidates = this.map.intersections.filter((pt) => {
        const d = TK.dist(pt.x, pt.y, this.player.x, this.player.y);
        return d >= minDist && d <= maxDist;
      });
      const pool = candidates.length > 0 ? candidates : this.map.intersections;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      const angle = Math.atan2(this.player.y - pick.y, this.player.x - pick.x);
      this.policeCars.push(new TK.PoliceCar(pick.x, pick.y, angle, typeId));
    }

    _spawnPowerUp(forcedKind) {
      if (!this.map || this.powerUps.length >= 3) return;
      const spots = this.map.powerupSpots;
      if (!spots || spots.length === 0) return;

      // Pick a spot away from existing power-ups
      for (let attempt = 0; attempt < 8; attempt++) {
        const pt = spots[Math.floor(Math.random() * spots.length)];
        let tooClose = false;
        for (const existing of this.powerUps) {
          if (TK.dist(pt.x, pt.y, existing.x, existing.y) < 180) {
            tooClose = true;
            break;
          }
        }
        if (this.player && TK.dist(pt.x, pt.y, this.player.x, this.player.y) < 220) {
          tooClose = true;
        }
        if (!tooClose) {
          const kinds =
            this.player && this.player.health < 55
              ? ['repair', 'repair', 'nitro', 'jammer']
              : ['nitro', 'jammer', 'repair'];
          const kind = forcedKind || kinds[Math.floor(Math.random() * kinds.length)];
          this.powerUps.push(new TK.PowerUp(pt.x, pt.y, kind));
          return;
        }
      }
    }

    _computeTargetZoom() {
      const minDim = Math.min(window.innerWidth, window.innerHeight);
      const base = TK.clamp(minDim / 740, 0.72, 1.08);
      if (!this.player) return base;
      const spdFactor = this.player.nitroTimer > 0 ? 0.91 : 1.0;
      return base * spdFactor;
    }

    onPlayerDestroyed(reason) {
      if (this.state !== 'PLAYING') return;
      this.state = 'GAME_OVER';
      this.joystick.reset();
      this.spawnExplosion(this.player.x, this.player.y, 1.45);
      this.sound.playLose();

      if (this.score > this.save.bestScore) {
        this.save.bestScore = this.score;
        this._persistSave();
      }

      const totalCp = this.map.checkpoints.length;
      this.ui.loseReason.textContent = reason || 'Polis ekipleri etrafını sardı!';
      this.ui.loseScore.textContent = this.score.toLocaleString('tr-TR');
      this.ui.loseTime.textContent = TK.formatTime(this.elapsed);
      this.ui.loseObj.textContent = `${this.collectedCount} / ${totalCp}`;
      this.ui.loseWrecks.textContent = String(this.wreckCount);

      this.ui.sirenOverlay.classList.remove('active');
      setTimeout(() => {
        if (this.state === 'GAME_OVER') {
          this.ui.loseOverlay.classList.remove('hidden');
        }
      }, 550);
    }

    onLevelComplete() {
      if (this.state !== 'PLAYING') return;
      this.state = 'LEVEL_COMPLETE';
      this.joystick.reset();
      this.sound.playWin();

      const cfg = this.map.config;
      // Completion bonus
      const healthBonus = Math.round(this.player.health * 6);
      const timeBonus = Math.max(0, Math.round((cfg.parTime - this.elapsed) * 15));
      this.addScore(500 + healthBonus + timeBonus);

      // Calculate 1-3 stars
      let stars = 1;
      if (this.player.health >= 45 || this.elapsed <= cfg.parTime * 1.15) stars = 2;
      if (this.player.health >= 65 && this.elapsed <= cfg.parTime) stars = 3;

      // Save progress
      if (cfg.id + 1 > this.save.unlockedLevel && cfg.id < TK.LEVELS.length) {
        this.save.unlockedLevel = cfg.id + 1;
      }
      this.save.stars[cfg.id] = Math.max(this.save.stars[cfg.id] || 0, stars);
      if (this.score > this.save.bestScore) {
        this.save.bestScore = this.score;
      }
      this._persistSave();

      this.ui.winTitle.textContent = `SEVİYE ${cfg.id} TAMAMLANDI!`;
      this.ui.winStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
      this.ui.winScore.textContent = this.score.toLocaleString('tr-TR');
      this.ui.winTime.textContent = TK.formatTime(this.elapsed);
      this.ui.winWrecks.textContent = String(this.wreckCount);
      this.ui.winHealth.textContent = Math.round(this.player.health) + '%';

      if (this.currentLevelIdx + 1 >= TK.LEVELS.length) {
        this.ui.btnNextLevel.textContent = '🏆 TÜM BÖLÜMLER BİTTİ — SEVİYELER';
      } else {
        this.ui.btnNextLevel.textContent = `SEVİYE ${cfg.id + 1}'E GEÇ ▶`;
      }

      this.ui.sirenOverlay.classList.remove('active');
      this.ui.winOverlay.classList.remove('hidden');
    }

    _loop(now) {
      const rawDt = (now - this.lastFrame) / 1000;
      this.lastFrame = now;
      const dt = Math.min(rawDt, 0.05);

      if (this.state === 'PLAYING') {
        this._updatePlaying(dt);
      } else if (this.state === 'MENU' || this.state === 'LEVEL_SELECT') {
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
      const cx = this.map.width * 0.5 + Math.cos(this.elapsed * 0.22) * 320;
      const cy = this.map.height * 0.5 + Math.sin(this.elapsed * 0.17) * 260;
      this.camera.x = TK.lerp(this.camera.x, cx, dt * 1.5);
      this.camera.y = TK.lerp(this.camera.y, cy, dt * 1.5);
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
    }

    _updateAmbientEffects(dt) {
      this.elapsed += dt;
      this._updateParticlesAndText(dt);
      this._updateCameraShake(dt);
    }

    _updatePlaying(dt) {
      const cfg = this.map.config;
      this.elapsed += dt;

      // Survival score trickle
      this.scoreTickAccum += dt;
      if (this.scoreTickAccum >= 1.0) {
        this.scoreTickAccum -= 1.0;
        this.addScore(15);
      }

      // Banner fade
      if (this.bannerTimer > 0) {
        this.bannerTimer -= dt;
        if (this.bannerTimer <= 0) {
          this.ui.eventBanner.classList.add('hidden');
        }
      }

      // Damage flash clear
      if (this.damageFlashTimer > 0) {
        this.damageFlashTimer -= dt;
        if (this.damageFlashTimer <= 0) {
          this.ui.damageFlash.classList.remove('flash');
        }
      }

      // 1. Update Player
      this.player.update(dt, this.joystick, this.map, this);
      if (this.state !== 'PLAYING') return;

      // 2. Update Police Helicopters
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

      // 3. Update Police Cars & Spawn Reinforcements
      let nearestPoliceDist = Infinity;
      for (let i = 0; i < this.policeCars.length; i++) {
        const p = this.policeCars[i];
        p.update(dt, this.player, this.map, this, anyHeliSpotting);
        if (p.alive) {
          const pd = TK.dist(this.player.x, this.player.y, p.x, p.y);
          if (pd < nearestPoliceDist) nearestPoliceDist = pd;
        }
      }

      // Resolve Vehicle-to-Vehicle Collisions
      this._resolveVehicleCollisions();

      // Remove destroyed police cars
      this.policeCars = this.policeCars.filter((p) => p.alive);

      // Backup police wave spawning
      const targetMax = this.escapeUnlocked ? cfg.maxPoliceCars + 1 : cfg.maxPoliceCars;
      if (this.policeCars.length < targetMax) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          this.spawnTimer = cfg.spawnInterval;
          const pool = cfg.policePool;
          const nextType = pool[Math.floor(Math.random() * pool.length)];
          this._spawnPoliceCar(nextType, 620, 1050);
        }
      }

      // 4. Update Aerial Hazards (Spikes / EMP)
      for (let i = 0; i < this.hazards.length; i++) {
        this.hazards[i].update(dt, this.player, this);
      }
      this.hazards = this.hazards.filter((h) => h.alive);

      // 5. Update Destructible Props
      this._updateProps(dt);

      // 6. Update Power-Ups
      for (let i = 0; i < this.powerUps.length; i++) {
        this.powerUps[i].update(dt, this.player, this);
      }
      this.powerUps = this.powerUps.filter((p) => p.alive);

      this.powerupTimer -= dt;
      if (this.powerupTimer <= 0) {
        this.powerupTimer = 7.5;
        this._spawnPowerUp();
      }

      // 7. Checkpoints & Escape Zone Check
      this._checkObjectives();

      // 8. Particles, Skids, Floating Texts
      this._updateParticlesAndText(dt);

      // 9. Smooth Look-ahead Camera
      const lookX = this.player.x + this.player.vx * 0.28;
      const lookY = this.player.y + this.player.vy * 0.28;
      this.camera.x = TK.lerp(this.camera.x, lookX, Math.min(1, dt * 6.5));
      this.camera.y = TK.lerp(this.camera.y, lookY, Math.min(1, dt * 6.5));
      this.camera.zoom = TK.lerp(this.camera.zoom, this._computeTargetZoom(), Math.min(1, dt * 3.5));
      this._updateCameraShake(dt);

      // 10. Audio & HUD Updates
      this.sound.updateLoops(dt, {
        speed: Math.hypot(this.player.vx, this.player.vy),
        nitro: this.player.nitroTimer > 0,
        nearestPoliceDist,
        nearestHeliDist,
        heliLock: maxHeliLock
      });

      const inDanger = nearestPoliceDist < 220 || anyHeliSpotting;
      this.ui.sirenOverlay.classList.toggle('active', inDanger);
      this.ui.pillCover.classList.toggle('hidden', !this.player.inCover);
      this.ui.pillHeliLock.classList.toggle('hidden', !anyHeliSpotting);
      this.ui.pillJammer.classList.toggle('hidden', this.player.jammerTimer <= 0);
      this.ui.pillNitro.classList.toggle('hidden', this.player.nitroTimer <= 0);

      this._updateHUD();
    }

    _resolveVehicleCollisions() {
      const player = this.player;
      const cars = this.policeCars;

      // Player vs Police Cars
      for (let i = 0; i < cars.length; i++) {
        const p = cars[i];
        if (!p.alive) continue;

        const dx = player.x - p.x;
        const dy = player.y - p.y;
        const minDist = player.radius + p.radius;
        const dSq = dx * dx + dy * dy;

        if (dSq < minDist * minDist && dSq > 0.001) {
          const d = Math.sqrt(dSq);
          const nx = dx / d;
          const ny = dy / d;
          const overlap = minDist - d;

          // Separate cars by mass ratio
          const totalMass = 1.0 + p.mass;
          player.x += nx * overlap * (p.mass / totalMass);
          player.y += ny * overlap * (p.mass / totalMass);
          p.x -= nx * overlap * (1.0 / totalMass);
          p.y -= ny * overlap * (1.0 / totalMass);

          const rvx = player.vx - p.vx;
          const rvy = player.vy - p.vy;
          const closing = -(rvx * nx + rvy * ny);

          if (closing > 0) {
            const impulse = Math.max(90, closing * 0.72);
            player.vx += nx * impulse * (p.mass / totalMass);
            player.vy += ny * impulse * (p.mass / totalMass);
            p.vx -= nx * impulse * (1.5 / totalMass);
            p.vy -= ny * impulse * (1.5 / totalMass);

            const hitX = (player.x + p.x) * 0.5;
            const hitY = (player.y + p.y) * 0.5;
            this.spawnSparks(hitX, hitY, 10);

            if (player.nitroTimer > 0) {
              // Nitro ram destroys/heavily damages police cars without hurting player!
              p.damage(p.type === 'swat' ? 55 : 95, this, true);
              this.addShake(8);
              this.sound.playCrash(0.9);
            } else if (p.hitCooldown <= 0) {
              p.hitCooldown = 0.55;
              // Mutual collision: player takes damage, police car also takes impact damage
              const dmg = Math.round(p.spec.damage * TK.clamp(closing / 180, 0.75, 1.35));
              player.takeDamage(dmg, this, p.spec.name + ' aracıyla çarpıştın!');
              p.damage(closing * 0.12, this, false);
            }
          }
        }
      }

      // Police Car vs Police Car (baiting police into crashing each other!)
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
                a.damage(dmg, this, false);
                b.damage(dmg, this, false);
                this.spawnSparks((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, 8);
              }
            }
          }
        }
      }
    }

    _updateProps(dt) {
      const props = this.map.props;
      const p = this.player;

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

        // Check player smash
        if (TK.dist(p.x, p.y, pr.x, pr.y) < p.radius + pr.radius) {
          pr.alive = false;
          pr.vx = p.vx * 1.45 + TK.rand(-60, 60);
          pr.vy = p.vy * 1.45 + TK.rand(-60, 60);
          pr.vrot = TK.rand(-14, 14);
          this.sound.playPropSmash();
          this.addScore(15);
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
            this.addScore(300);
            this.sound.playCheckpoint();
            this.spawnSparks(cp.x, cp.y, 16);
            this.spawnFloatingText(cp.x, cp.y - 20, '★ KONTROL +300', '#ffbe0b');

            if (this.collectedCount >= this.map.checkpoints.length) {
              this.escapeUnlocked = true;
              this.sound.playEscapeOpen();
              this.ui.objCard.classList.add('escape-ready');
              this.showBanner('KAÇIŞ KAPISI AÇILDI! YEŞİL ÇIKIŞA ULAŞ!', 'success', 3.2);
              // Spawn 1 extra interceptor for exciting final dash
              this._spawnPoliceCar('interceptor', 550, 950);
            }
          }
        }
      } else {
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

    _updateParticlesAndText(dt) {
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

      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.y -= 36 * dt;
        ft.life -= dt;
        if (ft.life <= 0) this.floatingTexts.splice(i, 1);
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

      const hp = Math.ceil(p.health);
      this.ui.healthBar.style.width = hp + '%';
      this.ui.healthVal.textContent = hp;
      this.ui.healthBar.classList.toggle('warn', hp <= 55 && hp > 28);
      this.ui.healthBar.classList.toggle('crit', hp <= 28);

      const boostPct = TK.clamp((p.nitroTimer / 4.2) * 100, 0, 100);
      this.ui.boostBar.style.width = boostPct + '%';
      const kmh = Math.round(Math.hypot(p.vx, p.vy) * 0.48);
      this.ui.speedVal.textContent = kmh + ' KM';

      if (this.escapeUnlocked) {
        this.ui.objIcon.textContent = '➔';
        this.ui.objTitle.textContent = 'KAÇIŞ KAPISI AÇIK!';
        this.ui.objProgress.textContent = 'ÇIKIŞA GİT';
      } else {
        this.ui.objIcon.textContent = '★';
        this.ui.objTitle.textContent = 'KONTROL NOKTALARI';
        this.ui.objProgress.textContent = `${this.collectedCount} / ${this.map.checkpoints.length}`;
      }

      this.ui.score.textContent = this.score.toLocaleString('tr-TR');
      this.ui.time.textContent = TK.formatTime(this.elapsed);
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.turboKacisGame = new Game();
  });
})();
