(function () {
  const TK = (window.TurboKacis = window.TurboKacis || {});

  // =========================================================
  // PLAYER CAR (Always auto-drives, steered by single joystick)
  // =========================================================
  class PlayerCar {
    constructor(x, y, angle) {
      const cfg = TK.PLAYER_CONFIG;
      this.x = x;
      this.y = y;
      this.angle = angle || 0;
      this.speed = cfg.baseSpeed * 0.7;
      this.vx = Math.cos(this.angle) * this.speed;
      this.vy = Math.sin(this.angle) * this.speed;
      this.radius = cfg.radius;
      this.length = cfg.length;
      this.width = cfg.width;

      this.health = cfg.maxHealth;
      this.maxHealth = cfg.maxHealth;

      this.nitroTimer = 0;
      this.jammerTimer = 0;
      this.empSlowTimer = 0;
      this.invulnTimer = 0;
      this.wallDamageCooldown = 0;

      this.inCover = false;
      this.drifting = false;
      this.slipAmount = 0;
      this.steerVisual = 0;
      this.skidAccum = 0;
      this.smokeAccum = 0;
    }

    update(dt, joystick, map, game) {
      const cfg = TK.PLAYER_CONFIG;

      // Update timers
      if (this.nitroTimer > 0) this.nitroTimer = Math.max(0, this.nitroTimer - dt);
      if (this.jammerTimer > 0) this.jammerTimer = Math.max(0, this.jammerTimer - dt);
      if (this.empSlowTimer > 0) this.empSlowTimer = Math.max(0, this.empSlowTimer - dt);
      if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      if (this.wallDamageCooldown > 0) this.wallDamageCooldown = Math.max(0, this.wallDamageCooldown - dt);

      // Steering purely from single joystick
      let turnInput = 0;
      if (joystick.active) {
        const diff = TK.angleDiff(this.angle, joystick.angle);
        const turnRate = cfg.turnRate * (this.nitroTimer > 0 ? 1.08 : 1.0);
        const maxStep = turnRate * dt;
        const step = TK.clamp(diff, -maxStep, maxStep);
        this.angle = TK.normalizeAngle(this.angle + step);
        turnInput = TK.clamp(diff / 0.8, -1, 1);
      }
      this.steerVisual = TK.lerp(this.steerVisual, turnInput, Math.min(1, dt * 14));

      // Always auto-accelerate forward!
      let targetSpeed = cfg.baseSpeed;
      if (this.nitroTimer > 0) {
        targetSpeed = cfg.nitroSpeed;
      } else if (this.empSlowTimer > 0) {
        targetSpeed = cfg.slowSpeed;
      }

      // Slight cornering scrub when drifting hard
      const curSpeed = Math.hypot(this.vx, this.vy);
      const headingX = Math.cos(this.angle);
      const headingY = Math.sin(this.angle);
      const velAngle = curSpeed > 5 ? Math.atan2(this.vy, this.vx) : this.angle;
      const slip = Math.abs(TK.angleDiff(this.angle, velAngle));
      this.slipAmount = slip;
      this.drifting = slip > 0.24 && curSpeed > 180;

      if (this.drifting && this.nitroTimer <= 0) {
        targetSpeed *= 0.92;
      }

      this.speed = TK.lerp(Math.max(this.speed, cfg.minSpeed * 0.75), targetSpeed, Math.min(1, dt * 3.6));

      // Blend velocity toward forward direction (arcade drift grip)
      const desiredVx = headingX * this.speed;
      const desiredVy = headingY * this.speed;
      const grip = this.empSlowTimer > 0 ? 7.2 : cfg.driftGrip;
      const blend = Math.min(1, grip * dt);
      this.vx = TK.lerp(this.vx, desiredVx, blend);
      this.vy = TK.lerp(this.vy, desiredVy, blend);

      // Integrate position
      this.x += this.vx * dt;
      this.y += this.vy * dt;

      // Resolve world borders (smooth bounce/slide so car never gets stuck)
      const pad = this.radius + 10;
      if (this.x < pad) {
        this.x = pad;
        this._slideAlongNormal(1, 0, joystick, game, false);
      } else if (this.x > map.width - pad) {
        this.x = map.width - pad;
        this._slideAlongNormal(-1, 0, joystick, game, false);
      }
      if (this.y < pad) {
        this.y = pad;
        this._slideAlongNormal(0, 1, joystick, game, false);
      } else if (this.y > map.height - pad) {
        this.y = map.height - pad;
        this._slideAlongNormal(0, -1, joystick, game, false);
      }

      // Resolve building collisions
      for (let i = 0; i < map.buildings.length; i++) {
        const b = map.buildings[i];
        const hit = TK.circleRectResolve(this.x, this.y, this.radius, b);
        if (hit) {
          this.x += hit.nx * hit.overlap;
          this.y += hit.ny * hit.overlap;
          this._slideAlongNormal(hit.nx, hit.ny, joystick, game, true);
        }
      }

      // Check if under any overpass (hides player from police helicopters!)
      this.inCover = false;
      for (let i = 0; i < map.overpasses.length; i++) {
        if (TK.pointInRect(this.x, this.y, map.overpasses[i])) {
          this.inCover = true;
          break;
        }
      }

      // Emit drift skid marks & smoke
      if (this.drifting) {
        this.skidAccum += dt;
        if (this.skidAccum >= 0.025) {
          this.skidAccum = 0;
          const backX = this.x - headingX * 14;
          const backY = this.y - headingY * 14;
          const sideX = -headingY * 8;
          const sideY = headingX * 8;
          game.addSkidMark(backX + sideX, backY + sideY, this.angle);
          game.addSkidMark(backX - sideX, backY - sideY, this.angle);
          game.spawnSmoke(backX + sideX, backY + sideY, 'rgba(210, 220, 235, 0.35)', 5);
        }
      }

      // Nitro exhaust flames
      if (this.nitroTimer > 0) {
        const tailX = this.x - headingX * 20;
        const tailY = this.y - headingY * 20;
        game.spawnParticle({
          x: tailX + TK.rand(-4, 4),
          y: tailY + TK.rand(-4, 4),
          vx: -headingX * TK.rand(80, 150) + TK.rand(-25, 25),
          vy: -headingY * TK.rand(80, 150) + TK.rand(-25, 25),
          size: TK.rand(4, 8),
          color: Math.random() > 0.4 ? '#00e5ff' : '#ffbe0b',
          life: TK.rand(0.14, 0.28)
        });
      }

      // Damage smoke when low health
      if (this.health < 45) {
        this.smokeAccum += dt;
        const rate = this.health < 25 ? 0.055 : 0.11;
        if (this.smokeAccum >= rate) {
          this.smokeAccum = 0;
          const hoodX = this.x + headingX * 12;
          const hoodY = this.y + headingY * 12;
          game.spawnSmoke(
            hoodX,
            hoodY,
            this.health < 25 ? 'rgba(55, 55, 65, 0.65)' : 'rgba(130, 138, 150, 0.45)',
            this.health < 25 ? 9 : 6
          );
          if (this.health < 25 && Math.random() < 0.35) {
            game.spawnParticle({
              x: hoodX + TK.rand(-4, 4),
              y: hoodY + TK.rand(-4, 4),
              vx: TK.rand(-25, 25),
              vy: TK.rand(-25, 25),
              size: TK.rand(3, 6),
              color: '#ff6d00',
              life: 0.22
            });
          }
        }
      }
    }

    _slideAlongNormal(nx, ny, joystick, game, isBuilding) {
      const vn = this.vx * nx + this.vy * ny;
      if (vn < 0) {
        // Remove inward velocity and bounce lightly
        const impactSpeed = -vn;
        this.vx -= nx * vn * 1.15;
        this.vy -= ny * vn * 1.15;

        // Smoothly deflect heading along wall tangent so auto-drive never gets stuck head-on
        const fx = Math.cos(this.angle);
        const fy = Math.sin(this.angle);
        const headDot = fx * nx + fy * ny;
        if (headDot < -0.25) {
          // Two tangent candidates along wall
          const t1x = -ny;
          const t1y = nx;
          const t2x = ny;
          const t2y = -nx;

          // Prefer tangent aligned with joystick if active, else aligned with current heading
          const prefX = joystick.active ? joystick.dx : fx;
          const prefY = joystick.active ? joystick.dy : fy;
          const dot1 = prefX * t1x + prefY * t1y;
          const dot2 = prefX * t2x + prefY * t2y;
          const tx = dot1 >= dot2 ? t1x : t2x;
          const ty = dot1 >= dot2 ? t1y : t2y;

          const tangentAngle = Math.atan2(ty + ny * 0.22, tx + nx * 0.22);
          const diff = TK.angleDiff(this.angle, tangentAngle);
          this.angle = TK.normalizeAngle(this.angle + diff * 0.55);
        }

        // Minor scrape sparks + gentle wall damage only on hard slams
        if (impactSpeed > 125 && this.wallDamageCooldown <= 0) {
          this.wallDamageCooldown = 0.55;
          game.spawnSparks(this.x - nx * this.radius, this.y - ny * this.radius, 6);
          if (isBuilding && impactSpeed > 185 && this.nitroTimer <= 0) {
            const dmg = Math.min(7, Math.round((impactSpeed - 165) * 0.045));
            if (dmg > 0) {
              this.takeDamage(dmg, game, 'Duvara sert çarptın!');
            }
          } else {
            game.sound.playCrash(0.3);
          }
        }

        this.speed = Math.max(TK.PLAYER_CONFIG.minSpeed, Math.hypot(this.vx, this.vy));
      }
    }

    takeDamage(amount, game, reason) {
      if (this.invulnTimer > 0 || amount <= 0) return false;
      this.health = Math.max(0, this.health - amount);
      this.invulnTimer = 0.35;
      game.triggerDamageFlash();
      game.addShake(Math.min(14, 4 + amount * 0.5));
      game.sound.playCrash(Math.min(1, 0.4 + amount * 0.04));
      if (this.health <= 0) {
        game.onPlayerDestroyed(reason || 'Polis ekipleri aracını hurdaya çevirdi!');
      }
      return true;
    }

    heal(amount) {
      this.health = Math.min(this.maxHealth, this.health + amount);
    }
  }

  // =========================================================
  // POLICE CAR (Patrol, Interceptor, SWAT)
  // =========================================================
  class PoliceCar {
    constructor(x, y, angle, typeId) {
      const spec = TK.POLICE_TYPES[typeId] || TK.POLICE_TYPES.patrol;
      this.type = spec.id;
      this.spec = spec;
      this.x = x;
      this.y = y;
      this.angle = angle || 0;
      this.speed = spec.speed * 0.7;
      this.vx = Math.cos(this.angle) * this.speed;
      this.vy = Math.sin(this.angle) * this.speed;
      this.radius = spec.radius;
      this.length = spec.length;
      this.width = spec.width;
      this.mass = spec.mass;

      this.health = spec.health;
      this.maxHealth = spec.health;
      this.alive = true;

      this.sirenPhase = Math.random() * Math.PI * 2;
      this.stunTimer = 0;
      this.reverseTimer = 0;
      this.reverseDir = 1;
      this.stuckCheckTimer = 0;
      this.lastCheckX = x;
      this.lastCheckY = y;
      this.hitCooldown = 0;
      this.boosted = false;
    }

    update(dt, player, map, game, heliAlert) {
      if (!this.alive) return;

      this.sirenPhase += dt * 9.5;
      if (this.stunTimer > 0) this.stunTimer = Math.max(0, this.stunTimer - dt);
      if (this.hitCooldown > 0) this.hitCooldown = Math.max(0, this.hitCooldown - dt);

      // Stuck detector
      this.stuckCheckTimer += dt;
      if (this.stuckCheckTimer >= 0.65) {
        const moved = TK.dist(this.x, this.y, this.lastCheckX, this.lastCheckY);
        this.lastCheckX = this.x;
        this.lastCheckY = this.y;
        this.stuckCheckTimer = 0;
        if (moved < 24 && this.stunTimer <= 0 && this.reverseTimer <= 0) {
          this.reverseTimer = 0.55;
          this.reverseDir = Math.random() > 0.5 ? 1 : -1;
        }
      }

      const spec = this.spec;
      this.boosted = heliAlert && this.stunTimer <= 0;

      if (this.stunTimer > 0) {
        // Stunned by EMP Jammer
        this.speed = TK.lerp(this.speed, 35, Math.min(1, dt * 4));
        this.vx = TK.lerp(this.vx, Math.cos(this.angle) * this.speed, dt * 3);
        this.vy = TK.lerp(this.vy, Math.sin(this.angle) * this.speed, dt * 3);
        if (Math.random() < 0.22) {
          game.spawnParticle({
            x: this.x + TK.rand(-12, 12),
            y: this.y + TK.rand(-12, 12),
            vx: TK.rand(-40, 40),
            vy: TK.rand(-40, 40),
            size: 3,
            color: '#e040fb',
            life: 0.22
          });
        }
      } else if (this.reverseTimer > 0) {
        // Unstick maneuver
        this.reverseTimer -= dt;
        this.angle = TK.normalizeAngle(this.angle + this.reverseDir * spec.turnRate * 0.95 * dt);
        const revSpeed = -125;
        this.vx = TK.lerp(this.vx, Math.cos(this.angle) * revSpeed, Math.min(1, dt * 6));
        this.vy = TK.lerp(this.vy, Math.sin(this.angle) * revSpeed, Math.min(1, dt * 6));
      } else {
        // Pursuit steering with predictive lead + obstacle feelers
        const distToPlayer = TK.dist(this.x, this.y, player.x, player.y);
        const leadTime = TK.clamp(distToPlayer / 450, 0, 1) * spec.leadFactor;
        const targetX = player.x + player.vx * leadTime;
        const targetY = player.y + player.vy * leadTime;
        let desiredAngle = Math.atan2(targetY - this.y, targetX - this.x);

        // Multi-ray obstacle avoidance feelers
        const avoidAngle = this._computeAvoidanceAngle(desiredAngle, map);
        const diff = TK.angleDiff(this.angle, avoidAngle);
        const maxTurn = spec.turnRate * dt;
        this.angle = TK.normalizeAngle(this.angle + TK.clamp(diff, -maxTurn, maxTurn));

        // Rubber-band slightly if very far so chase stays lively
        let targetSpeed = this.boosted ? spec.boostSpeed : spec.speed;
        if (distToPlayer > 750) targetSpeed *= 1.15;
        if (Math.abs(diff) > 0.9) targetSpeed *= 0.78;

        this.speed = TK.lerp(this.speed, targetSpeed, Math.min(1, dt * 3.2));
        const grip = 5.0;
        this.vx = TK.lerp(this.vx, Math.cos(this.angle) * this.speed, Math.min(1, grip * dt));
        this.vy = TK.lerp(this.vy, Math.sin(this.angle) * this.speed, Math.min(1, grip * dt));
      }

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      // World clamp
      const pad = this.radius + 8;
      this.x = TK.clamp(this.x, pad, map.width - pad);
      this.y = TK.clamp(this.y, pad, map.height - pad);

      // Building collisions
      for (let i = 0; i < map.buildings.length; i++) {
        const hit = TK.circleRectResolve(this.x, this.y, this.radius, map.buildings[i]);
        if (hit) {
          this.x += hit.nx * hit.overlap;
          this.y += hit.ny * hit.overlap;
          const vn = this.vx * hit.nx + this.vy * hit.ny;
          if (vn < 0) {
            const impact = -vn;
            this.vx -= hit.nx * vn * 1.25;
            this.vy -= hit.ny * vn * 1.25;
            if (impact > 185) {
              this.damage((impact - 150) * 0.14, game);
              game.spawnSparks(this.x - hit.nx * this.radius, this.y - hit.ny * this.radius, 5);
            }
          }
        }
      }

      // Damaged police smoke
      if (this.health < this.maxHealth * 0.45 && Math.random() < 0.22) {
        game.spawnSmoke(this.x, this.y, 'rgba(65, 70, 80, 0.5)', 6);
      }
    }

    _rayBlocked(angle, range, map) {
      const steps = 3;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      for (let s = 1; s <= steps; s++) {
        const d = (range * s) / steps;
        const px = this.x + cos * d;
        const py = this.y + sin * d;
        if (px < 24 || px > map.width - 24 || py < 24 || py > map.height - 24) {
          return true;
        }
        for (let i = 0; i < map.buildings.length; i++) {
          const b = map.buildings[i];
          if (px >= b.x - 14 && px <= b.x + b.w + 14 && py >= b.y - 14 && py <= b.y + b.h + 14) {
            return true;
          }
        }
      }
      return false;
    }

    _computeAvoidanceAngle(desiredAngle, map) {
      const centerBlocked = this._rayBlocked(this.angle, 86, map);
      const desiredBlocked = this._rayBlocked(desiredAngle, 78, map);
      if (!centerBlocked && !desiredBlocked) return desiredAngle;

      // Test candidate offsets left & right, pick clear one closest to desiredAngle
      const offsets = [0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 2.0, -2.0];
      let bestAngle = desiredAngle;
      let bestScore = Infinity;

      for (let i = 0; i < offsets.length; i++) {
        const testAngle = TK.normalizeAngle(this.angle + offsets[i]);
        if (!this._rayBlocked(testAngle, 74, map)) {
          const score = Math.abs(TK.angleDiff(testAngle, desiredAngle));
          if (score < bestScore) {
            bestScore = score;
            bestAngle = testAngle;
          }
        }
      }
      return bestAngle;
    }

    damage(amount, game, byPlayer) {
      if (!this.alive || amount <= 0) return;
      this.health -= amount;
      if (this.health <= 0) {
        this.alive = false;
        game.spawnExplosion(this.x, this.y, this.type === 'swat' ? 1.3 : 1.0);
        game.sound.playExplosion();
        game.addShake(this.type === 'swat' ? 12 : 8);
        game.wreckCount++;
        const pts = this.spec.score;
        game.addScore(pts);
        game.spawnFloatingText(
          this.x,
          this.y - 18,
          (byPlayer ? 'TURBO İMHA +' : 'POLİS İMHA +') + pts,
          '#ffbe0b'
        );
      }
    }
  }

  // =========================================================
  // POLICE HELICOPTER (Flies over buildings, sweeps searchlight, drops traps/EMP)
  // =========================================================
  class PoliceHelicopter {
    constructor(x, y, index, aggression, hazardType) {
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.angle = 0;
      this.rotorAngle = Math.random() * Math.PI * 2;
      this.tailRotorAngle = 0;
      this.sirenPhase = index * 1.9;

      this.index = index;
      this.orbitPhase = index * ((Math.PI * 2) / 3);
      this.aggression = aggression || 1.0;
      this.hazardType = hazardType || 'spikes';

      // Spotlight target on the ground
      this.lightX = x;
      this.lightY = y;
      this.lightRadius = TK.HELI_CONFIG.spotlightRadius;
      this.isSpotting = false;
      this.lockProgress = 0;
      this.dropCooldown = 2.0 + index * 1.4;
      this.wanderAngle = Math.random() * Math.PI * 2;
    }

    update(dt, player, map, game) {
      const cfg = TK.HELI_CONFIG;
      this.rotorAngle += dt * 24;
      this.tailRotorAngle += dt * 36;
      this.sirenPhase += dt * 11;
      this.orbitPhase += dt * (0.65 + this.index * 0.12);
      if (this.dropCooldown > 0) this.dropCooldown = Math.max(0, this.dropCooldown - dt);

      const jammed = player.jammerTimer > 0;
      const hidden = player.inCover || jammed;

      // Orbit position around player (flies smoothly above buildings)
      const orbitDist = 155 + this.index * 45;
      const desiredX = player.x + Math.cos(this.orbitPhase) * orbitDist + player.vx * 0.25;
      const desiredY = player.y + Math.sin(this.orbitPhase) * orbitDist + player.vy * 0.25;

      const dx = desiredX - this.x;
      const dy = desiredY - this.y;
      const d = Math.hypot(dx, dy);
      const maxSpeed = cfg.cruiseSpeed * (0.92 + this.aggression * 0.15);

      if (d > 4) {
        const pull = Math.min(maxSpeed, d * 2.1);
        const tvx = (dx / d) * pull;
        const tvy = (dy / d) * pull;
        this.vx = TK.lerp(this.vx, tvx, Math.min(1, dt * 2.6));
        this.vy = TK.lerp(this.vy, tvy, Math.min(1, dt * 2.6));
      }

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      // Point nose toward velocity / spotlight target
      const aimAngle = Math.atan2(this.lightY - this.y, this.lightX - this.x);
      this.angle = TK.normalizeAngle(this.angle + TK.angleDiff(this.angle, aimAngle) * Math.min(1, dt * 4.5));

      // Update searchlight ground position
      let lightTargetX = player.x + player.vx * 0.14;
      let lightTargetY = player.y + player.vy * 0.14;

      if (hidden) {
        // Player is under overpass or jamming radar -> spotlight sweeps blindly
        this.wanderAngle += dt * 1.9;
        lightTargetX = this.x + Math.cos(this.wanderAngle) * 180;
        lightTargetY = this.y + Math.sin(this.wanderAngle) * 180;
      }

      const ldx = lightTargetX - this.lightX;
      const ldy = lightTargetY - this.lightY;
      const ld = Math.hypot(ldx, ldy);
      const trackSpeed = cfg.spotlightTrackSpeed * (0.85 + this.aggression * 0.2);

      if (ld > 1) {
        const step = Math.min(ld, trackSpeed * dt);
        this.lightX += (ldx / ld) * step;
        this.lightY += (ldy / ld) * step;
      }

      // Check spotlight lock-on
      const distToLight = TK.dist(player.x, player.y, this.lightX, this.lightY);
      if (!hidden && distToLight <= this.lightRadius + player.radius * 0.4) {
        this.isSpotting = true;
        this.lockProgress = Math.min(1, this.lockProgress + cfg.lockRate * this.aggression * dt);

        // Fire aerial hazard when locked on!
        if (this.lockProgress >= 1 && this.dropCooldown <= 0) {
          this.lockProgress = 0;
          this.dropCooldown = cfg.dropCooldown / Math.max(0.8, this.aggression * 0.9);
          this._deployHazard(player, map, game);
        }
      } else {
        this.isSpotting = false;
        const decay = hidden ? cfg.coverUnlockRate : cfg.unlockRate;
        this.lockProgress = Math.max(0, this.lockProgress - decay * dt);
      }
    }

    _deployHazard(player, map, game) {
      // Predict slightly ahead of player so dodging with single joystick is fun & fair
      let hx = TK.clamp(player.x + player.vx * 0.42, 70, map.width - 70);
      let hy = TK.clamp(player.y + player.vy * 0.42, 70, map.height - 70);

      // Push out if predicted spot fell inside a building
      for (let i = 0; i < map.buildings.length; i++) {
        const hit = TK.circleRectResolve(hx, hy, 34, map.buildings[i]);
        if (hit) {
          hx += hit.nx * hit.overlap;
          hy += hit.ny * hit.overlap;
        }
      }

      game.spawnAerialHazard(hx, hy, this.hazardType);
      game.sound.playEmpDrop();
      game.spawnFloatingText(
        hx,
        hy - 26,
        this.hazardType === 'emp' ? '🚁 EMP SALDIRISI!' : '🚁 DİKENLİ TUZAK!',
        '#ff5252'
      );
    }
  }

  // =========================================================
  // AERIAL HAZARD (Helicopter Spike Trap / EMP Blast)
  // =========================================================
  class AerialHazard {
    constructor(x, y, kind) {
      const cfg = TK.HELI_CONFIG;
      this.x = x;
      this.y = y;
      this.kind = kind || 'spikes'; // 'spikes' or 'emp'
      this.radius = kind === 'emp' ? cfg.hazardRadius * 1.18 : cfg.hazardRadius * 0.85;
      this.telegraph = cfg.telegraphTime;
      this.maxTelegraph = cfg.telegraphTime;
      this.activeTimer = kind === 'emp' ? 0.35 : cfg.hazardDuration;
      this.state = 'telegraph'; // 'telegraph' -> 'active' -> 'done'
      this.detonated = false;
      this.alive = true;
    }

    update(dt, player, game) {
      if (!this.alive) return;

      if (this.state === 'telegraph') {
        this.telegraph -= dt;
        if (this.telegraph <= 0) {
          this.state = 'active';
          if (this.kind === 'emp') {
            this._detonateEmp(player, game);
          } else {
            game.spawnSparks(this.x, this.y, 10);
          }
        }
      } else if (this.state === 'active') {
        this.activeTimer -= dt;
        if (this.kind === 'spikes') {
          const d = TK.dist(player.x, player.y, this.x, this.y);
          if (d < this.radius + player.radius * 0.5) {
            if (player.nitroTimer > 0) {
              // Nitro smashes right over spikes!
              game.spawnSparks(this.x, this.y, 12);
              game.spawnFloatingText(this.x, this.y - 16, 'TUZAK PARÇALANDI!', '#00e5ff');
              this.alive = false;
            } else {
              player.empSlowTimer = 1.6;
              player.takeDamage(TK.HELI_CONFIG.hazardDamage, game, 'Helikopter tuzağına yakalandın!');
              game.spawnSparks(this.x, this.y, 14);
              this.alive = false;
            }
          }
        }
        if (this.activeTimer <= 0) {
          this.alive = false;
        }
      }
    }

    _detonateEmp(player, game) {
      this.detonated = true;
      game.addShake(9);
      game.sound.playExplosion();
      for (let i = 0; i < 18; i++) {
        const a = (Math.PI * 2 * i) / 18;
        game.spawnParticle({
          x: this.x,
          y: this.y,
          vx: Math.cos(a) * TK.rand(120, 210),
          vy: Math.sin(a) * TK.rand(120, 210),
          size: TK.rand(4, 7),
          color: i % 2 === 0 ? '#00e5ff' : '#ff3358',
          life: 0.36
        });
      }

      const d = TK.dist(player.x, player.y, this.x, this.y);
      if (d < this.radius + player.radius * 0.5 && !player.inCover) {
        player.empSlowTimer = 1.8;
        player.takeDamage(TK.HELI_CONFIG.hazardDamage + 2, game, 'Helikopter EMP darbesiyle durduruldun!');
      }
    }
  }

  // =========================================================
  // POWER-UP PICKUP (Repair, Nitro, Jammer)
  // =========================================================
  class PowerUp {
    constructor(x, y, kind) {
      this.x = x;
      this.y = y;
      this.kind = kind; // 'repair', 'nitro', 'jammer'
      this.radius = 22;
      this.bob = Math.random() * Math.PI * 2;
      this.alive = true;
    }

    update(dt, player, game) {
      if (!this.alive) return;
      this.bob += dt * 4.5;
      if (TK.dist(this.x, this.y, player.x, player.y) <= this.radius + player.radius + 6) {
        this.alive = false;
        game.sound.playPowerup(this.kind);
        if (this.kind === 'repair') {
          player.heal(35);
          game.spawnFloatingText(this.x, this.y - 16, '+35 ZIRH TAMİR', '#00e676');
        } else if (this.kind === 'nitro') {
          player.nitroTimer = 4.2;
          player.empSlowTimer = 0;
          game.spawnFloatingText(this.x, this.y - 16, '🔥 TURBO AKTİF!', '#00e5ff');
        } else if (this.kind === 'jammer') {
          player.jammerTimer = 5.2;
          game.stunNearbyPolice(player.x, player.y, 440, 3.6);
          game.spawnFloatingText(this.x, this.y - 16, '⚡ SİNYAL BOZUCU!', '#e040fb');
        }
        game.addScore(100);
      }
    }
  }

  TK.PlayerCar = PlayerCar;
  TK.PoliceCar = PoliceCar;
  TK.PoliceHelicopter = PoliceHelicopter;
  TK.AerialHazard = AerialHazard;
  TK.PowerUp = PowerUp;
})();
