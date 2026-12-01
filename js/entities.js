(function () {
  const TK = (window.TurboKacis = window.TurboKacis || {});

  // =========================================================
  // PLAYER VEHICLE (Cars, Motorcycle, Speedboat — always auto-drives, single joystick!)
  // =========================================================
  class PlayerCar {
    constructor(x, y, angle) {
      const cfg = TK.PLAYER_CONFIG;
      this.x = x;
      this.y = y;
      this.angle = angle || 0;
      this.speed = cfg.baseSpeed * 0.72;
      this.vx = Math.cos(this.angle) * this.speed;
      this.vy = Math.sin(this.angle) * this.speed;

      this.vehicleType = 'sport';
      this.lastLandType = 'sport';
      this.colorIndex = 0;
      this.color = TK.VEHICLE_COLORS[0];
      this.spec = TK.PLAYER_VEHICLES.sport;
      this.isBoat = false;
      this.isMoto = false;
      this.mass = 1.0;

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
      this.garageCooldown = 0;
      this.harborCooldown = 0;
      this.swapFlashTimer = 0;
      this.boarding = null;

      this.inCover = false;
      this.drifting = false;
      this.slipAmount = 0;
      this.steerVisual = 0;
      this.leanAngle = 0;
      this.skidAccum = 0;
      this.wakeAccum = 0;
      this.smokeAccum = 0;

      this.applyVehicle('sport', 0);
    }

    applyVehicle(typeId, colorIndex) {
      const spec = TK.PLAYER_VEHICLES[typeId] || TK.PLAYER_VEHICLES.sport;
      this.vehicleType = spec.id;
      this.spec = spec;
      this.isBoat = Boolean(spec.isBoat);
      this.isMoto = Boolean(spec.isMoto);
      if (!this.isBoat) {
        this.lastLandType = spec.id;
      }
      this.radius = spec.radius;
      this.length = spec.length;
      this.width = spec.width;
      this.mass = spec.mass || 1.0;

      if (typeof colorIndex === 'number') {
        const pal = TK.VEHICLE_COLORS;
        this.colorIndex = ((colorIndex % pal.length) + pal.length) % pal.length;
        this.color = pal[this.colorIndex];
      }
    }

    swapAtGarage(game) {
      const landPool = TK.LAND_VEHICLE_TYPES || ['sport', 'supercar', 'muscle', 'suv', 'moto'];
      const others = landPool.filter((t) => t !== this.vehicleType);
      // Generous chance to get the nimble Motorcycle when swapping from a car!
      let nextType;
      if (this.vehicleType !== 'moto' && Math.random() < 0.36) {
        nextType = 'moto';
      } else {
        nextType = others[Math.floor(Math.random() * others.length)] || 'sport';
      }

      const pal = TK.VEHICLE_COLORS;
      let nextColor = Math.floor(Math.random() * pal.length);
      if (nextColor === this.colorIndex) nextColor = (nextColor + 1 + Math.floor(Math.random() * (pal.length - 1))) % pal.length;

      this.applyVehicle(nextType, nextColor);
      this.heal(22);
      this.garageCooldown = 3.2;
      this.swapFlashTimer = 0.85;
      this.nitroTimer = Math.max(this.nitroTimer, 0.7);

      // Fresh paint mist & sparkle burst in the brand new vehicle color!
      for (let i = 0; i < 20; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = TK.rand(55, 190);
        game.spawnParticle({
          x: this.x + TK.rand(-12, 12),
          y: this.y + TK.rand(-12, 12),
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: TK.rand(4, 9),
          color: i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? this.color.main : this.color.stripe,
          life: TK.rand(0.28, 0.55),
          grow: i % 2 === 0
        });
      }
      game.sound.playGarageSwap();
      game.addShake(3.5);

      // Confuse pursuing police cars — new paint & vehicle makes them lose track, veer off, then re-lock!
      if (game.policeCars) {
        for (let i = 0; i < game.policeCars.length; i++) {
          const p = game.policeCars[i];
          if (p.alive && !p.isBoat && typeof p.triggerConfused === 'function') {
            p.triggerConfused(this.x, this.y);
          }
        }
      }
    }

    transformAtHarbor(harbor, toBoat, game) {
      if (this.boarding) return;
      const targetX = toBoat ? harbor.waterX : harbor.landX;
      const targetY = toBoat ? harbor.waterY : harbor.landY;
      const startX = toBoat ? harbor.landX : harbor.waterX;
      const startY = toBoat ? harbor.landY : harbor.waterY;

      const launchAngle = toBoat
        ? (harbor.waterDir === 'e' ? 0 : harbor.waterDir === 'w' ? Math.PI : harbor.waterDir === 's' ? Math.PI / 2 : -Math.PI / 2)
        : (harbor.waterDir === 'e' ? Math.PI : harbor.waterDir === 'w' ? 0 : harbor.waterDir === 's' ? -Math.PI / 2 : Math.PI / 2);

      // Run along the central wooden pier arm right beside the main launch slip!
      const horiz = harbor.waterDir === 'e' || harbor.waterDir === 'w';
      const pierOffset = -44;
      const pierStartX = startX + (horiz ? 0 : pierOffset);
      const pierStartY = startY + (horiz ? pierOffset : 0);
      const pierEndX = targetX + (horiz ? 0 : pierOffset);
      const pierEndY = targetY + (horiz ? pierOffset : 0);

      this.boarding = {
        harbor,
        toBoat,
        t: 0,
        duration: 0.92,
        parkedX: startX,
        parkedY: startY,
        parkedAngle: this.angle,
        parkedType: this.vehicleType,
        parkedColor: this.color,
        targetX,
        targetY,
        targetAngle: launchAngle,
        pierStartX,
        pierStartY,
        pierEndX,
        pierEndY,
        runnerX: startX,
        runnerY: startY,
        runnerAngle: Math.atan2(targetY - startY, targetX - startX),
        runnerPhase: 0,
        stepPuffTimer: 0
      };

      this.vx = 0;
      this.vy = 0;
      this.speed = 0;
      this.drifting = false;
      this.invulnTimer = Math.max(this.invulnTimer, 1.35);
      this.harborCooldown = 2.0;

      // Brake tire smoke puff when screeching to a halt on the quay
      if (toBoat) {
        for (let i = 0; i < 8; i++) {
          game.spawnParticle({
            x: startX + TK.rand(-10, 10),
            y: startY + TK.rand(-10, 10),
            vx: TK.rand(-35, 35),
            vy: TK.rand(-35, 35),
            size: TK.rand(5, 9),
            color: 'rgba(210, 214, 220, 0.55)',
            life: TK.rand(0.25, 0.45),
            grow: true
          });
        }
      }
    }

    _finishHarborBoarding(game) {
      const b = this.boarding;
      if (!b) return;
      const toBoat = b.toBoat;
      this.boarding = null;

      if (toBoat) {
        this.applyVehicle('boat', this.colorIndex);
        if (b.harbor) b.harbor.boatTaken = true;
        // Leave the player's abandoned getaway car physically parked on the harbor quay!
        if (game.harborParkedCars && b.harbor) {
          const hKey = `${Math.round(b.harbor.cx)},${Math.round(b.harbor.cy)}`;
          game.harborParkedCars = game.harborParkedCars.filter((pc) => pc.harborKey !== hKey);
          game.harborParkedCars.push({
            harborKey: hKey,
            x: b.parkedX,
            y: b.parkedY,
            angle: b.parkedAngle,
            color: (b.parkedColor && b.parkedColor.main) || '#a6342e'
          });
        }
      } else {
        this.applyVehicle(this.lastLandType || 'sport', this.colorIndex);
        if (b.harbor) b.harbor.boatTaken = false;
        // Remove the parked car at this harbor as the player gets back in and drives off
        if (game.harborParkedCars && b.harbor) {
          const hKey = `${Math.round(b.harbor.cx)},${Math.round(b.harbor.cy)}`;
          game.harborParkedCars = game.harborParkedCars.filter((pc) => pc.harborKey !== hKey);
        }
      }

      this.x = b.targetX;
      this.y = b.targetY;
      this.angle = b.targetAngle;
      const launchSpd = Math.max(280, TK.PLAYER_CONFIG.baseSpeed * this.spec.speedMult);
      this.speed = launchSpd;
      this.vx = Math.cos(b.targetAngle) * launchSpd;
      this.vy = Math.sin(b.targetAngle) * launchSpd;
      this.harborCooldown = 1.45;
      this.swapFlashTimer = 0.6;

      // Big turquoise & white water splash burst on boat launch!
      for (let i = 0; i < 24; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = TK.rand(65, 220);
        game.spawnParticle({
          x: this.x + TK.rand(-10, 10),
          y: this.y + TK.rand(-10, 10),
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: TK.rand(4.5, 10),
          color: i % 2 === 0 ? '#ffffff' : '#38bdf8',
          life: TK.rand(0.32, 0.62),
          grow: true
        });
      }

      game.sound.playHarborSplash(toBoat);
      game.addShake(4.5);
      if (toBoat && game.onPlayerEnteredSea) game.onPlayerEnteredSea();
      if (!toBoat && game.onPlayerEnteredLand) game.onPlayerEnteredLand();
    }

    update(dt, joystick, map, game) {
      const cfg = TK.PLAYER_CONFIG;
      const spec = this.spec || TK.PLAYER_VEHICLES.sport;

      if (this.nitroTimer > 0) this.nitroTimer = Math.max(0, this.nitroTimer - dt);
      if (this.jammerTimer > 0) this.jammerTimer = Math.max(0, this.jammerTimer - dt);
      if (this.empSlowTimer > 0) this.empSlowTimer = Math.max(0, this.empSlowTimer - dt);
      if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      if (this.wallDamageCooldown > 0) this.wallDamageCooldown = Math.max(0, this.wallDamageCooldown - dt);
      if (this.garageCooldown > 0) this.garageCooldown = Math.max(0, this.garageCooldown - dt);
      if (this.harborCooldown > 0) this.harborCooldown = Math.max(0, this.harborCooldown - dt);
      if (this.swapFlashTimer > 0) this.swapFlashTimer = Math.max(0, this.swapFlashTimer - dt);

      // ---- ACTIVE HARBOR GET-OUT & SPRINT-TO-BOAT SEQUENCE! ----
      if (this.boarding) {
        const b = this.boarding;
        b.t += dt;
        b.runnerPhase += dt * 19;
        const p = TK.clamp(b.t / b.duration, 0, 1);
        // 3-leg smooth sprint: exit vehicle -> sprint along wooden pier -> leap into boat/car!
        let rx, ry;
        if (p < 0.2) {
          const u = p / 0.2;
          rx = TK.lerp(b.parkedX, b.pierStartX, u);
          ry = TK.lerp(b.parkedY, b.pierStartY, u);
        } else if (p < 0.82) {
          const u = (p - 0.2) / 0.62;
          rx = TK.lerp(b.pierStartX, b.pierEndX, u);
          ry = TK.lerp(b.pierStartY, b.pierEndY, u);
        } else {
          const u = (p - 0.82) / 0.18;
          rx = TK.lerp(b.pierEndX, b.targetX, u);
          ry = TK.lerp(b.pierEndY, b.targetY, u);
        }
        b.runnerAngle = Math.atan2(ry - b.runnerY, rx - b.runnerX);
        b.runnerX = rx;
        b.runnerY = ry;
        this.x = rx;
        this.y = ry;
        this.vx = 0;
        this.vy = 0;
        this.speed = 0;

        b.stepPuffTimer -= dt;
        if (b.stepPuffTimer <= 0 && p > 0.1 && p < 0.86) {
          b.stepPuffTimer = 0.09;
          game.spawnParticle({
            x: rx + TK.rand(-3, 3),
            y: ry + TK.rand(-3, 3),
            vx: TK.rand(-15, 15),
            vy: TK.rand(-15, 15),
            size: TK.rand(2.5, 4.5),
            color: 'rgba(215, 205, 188, 0.45)',
            life: 0.24,
            grow: true
          });
        }

        if (b.t >= b.duration) {
          this._finishHarborBoarding(game);
        }
        return;
      }

      // Pure single-joystick direction control inverted cleanly from 3/4 Isometric Camera!
      let turnInput = 0;
      if (joystick.active) {
        const iso = TK.ISO;
        const ry = joystick.dy / iso.TILT_Y;
        const wdx = joystick.dx * iso.COS + ry * iso.SIN;
        const wdy = -joystick.dx * iso.SIN + ry * iso.COS;
        const worldJoyAngle = Math.atan2(wdy, wdx);
        const diff = TK.angleDiff(this.angle, worldJoyAngle);
        const turnRate = cfg.turnRate * spec.turnMult * (this.nitroTimer > 0 ? 1.08 : 1.0);
        const maxStep = turnRate * dt;
        const step = TK.clamp(diff, -maxStep, maxStep);
        this.angle = TK.normalizeAngle(this.angle + step);
        turnInput = TK.clamp(diff / 0.8, -1, 1);
      }
      this.steerVisual = TK.lerp(this.steerVisual, turnInput, Math.min(1, dt * 14));
      this.leanAngle = TK.lerp(this.leanAngle, turnInput, Math.min(1, dt * 10));

      // Always auto-accelerate forward (scaled by vehicle type!)
      let targetSpeed = cfg.baseSpeed * spec.speedMult;
      if (this.nitroTimer > 0) targetSpeed = cfg.nitroSpeed * Math.max(1, spec.speedMult * 0.96);
      else if (this.empSlowTimer > 0) targetSpeed = cfg.slowSpeed;

      const curSpeed = Math.hypot(this.vx, this.vy);
      const headingX = Math.cos(this.angle);
      const headingY = Math.sin(this.angle);
      const velAngle = curSpeed > 5 ? Math.atan2(this.vy, this.vx) : this.angle;
      const slip = Math.abs(TK.angleDiff(this.angle, velAngle));
      this.slipAmount = slip;
      this.drifting = !this.isBoat && slip > 0.22 && curSpeed > 175;

      if (this.drifting && this.nitroTimer <= 0) {
        targetSpeed *= 0.92;
      }

      this.speed = TK.lerp(Math.max(this.speed, cfg.minSpeed * 0.75), targetSpeed, Math.min(1, dt * 3.6));

      const desiredVx = headingX * this.speed;
      const desiredVy = headingY * this.speed;
      const onIce = !this.isBoat && map.isPointOnIce && map.isPointOnIce(this.x, this.y);
      const baseGrip = onIce ? cfg.iceGrip : this.empSlowTimer > 0 ? 7.2 : cfg.driftGrip * spec.gripMult;
      const blend = Math.min(1, baseGrip * dt);
      this.vx = TK.lerp(this.vx, desiredVx, blend);
      this.vy = TK.lerp(this.vy, desiredVy, blend);

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      // World border clamping ONLY for bounded level maps (InfiniteWorld has NO borders!)
      if (!map.infinite) {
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
      }

      // ---- DRIVE-THROUGH GARAGE VEHICLE & COLOR SWAP (including Motorcycle!) ----
      if (!this.isBoat && this.garageCooldown <= 0 && map.getGarageAt) {
        const gar = map.getGarageAt(this.x, this.y);
        if (gar) {
          this.swapAtGarage(game);
        }
      }

      // ---- HARBOR (LİMAN) LAND <-> SPEEDBOAT TRANSFORMATION! ----
      if (this.harborCooldown <= 0 && map.getHarborAt) {
        const hb = map.getHarborAt(this.x, this.y, -4);
        if (hb) {
          this.transformAtHarbor(hb, !this.isBoat, game);
        }
      }

      // Building, seawall/shoreline & circular obstacle collisions
      const obs = map.queryObstaclesNear(this.x, this.y, this.radius + 28, this.isBoat, true);
      for (let i = 0; i < obs.rects.length; i++) {
        const hit = TK.circleRectResolve(this.x, this.y, this.radius, obs.rects[i]);
        if (hit) {
          this.x += hit.nx * hit.overlap;
          this.y += hit.ny * hit.overlap;
          this._slideAlongNormal(hit.nx, hit.ny, joystick, game, true);
        }
      }
      for (let i = 0; i < obs.circles.length; i++) {
        const c = obs.circles[i];
        const hit = TK.circleCircleResolve(this.x, this.y, this.radius, c.x, c.y, c.r);
        if (hit) {
          this.x += hit.nx * hit.overlap;
          this.y += hit.ny * hit.overlap;
          this._slideAlongNormal(hit.nx, hit.ny, joystick, game, true);
        }
      }

      // Check overpass / garage / bridge cover (breaks helicopter spotlight lock)
      this.inCover = map.isPointInCover(this.x, this.y, this.isBoat);

      // Speedboat V-Wake Foam & Spray OR Land Drift Skid Marks & Tire Smoke!
      if (this.isBoat) {
        this.wakeAccum += dt;
        if (this.wakeAccum >= 0.032) {
          this.wakeAccum = 0;
          const sternX = this.x - headingX * 20;
          const sternY = this.y - headingY * 20;
          const sideX = -headingY * 9;
          const sideY = headingX * 9;
          game.spawnParticle({
            x: sternX + sideX,
            y: sternY + sideY,
            vx: -headingX * 25 + sideX * 3.5,
            vy: -headingY * 25 + sideY * 3.5,
            size: TK.rand(4.5, 8),
            color: 'rgba(230, 248, 255, 0.72)',
            life: TK.rand(0.32, 0.56),
            grow: true
          });
          game.spawnParticle({
            x: sternX - sideX,
            y: sternY - sideY,
            vx: -headingX * 25 - sideX * 3.5,
            vy: -headingY * 25 - sideY * 3.5,
            size: TK.rand(4.5, 8),
            color: 'rgba(230, 248, 255, 0.72)',
            life: TK.rand(0.32, 0.56),
            grow: true
          });
        }
      } else if (this.drifting || (this.slipAmount > 0.14 && curSpeed > 210)) {
        this.skidAccum += dt;
        const rate = this.drifting ? 0.022 : 0.048;
        if (this.skidAccum >= rate) {
          this.skidAccum = 0;
          const backX = this.x - headingX * (this.isMoto ? 13 : 16);
          const backY = this.y - headingY * (this.isMoto ? 13 : 16);
          const smokeCol = (map.theme && map.theme.smokeColor) || '#9e7378';
          const puffSize = this.drifting ? TK.rand(7.5, 12.5) : TK.rand(5, 8);
          if (this.isMoto) {
            if (this.drifting) game.addSkidMark(backX, backY, this.angle);
            game.spawnParticle({
              x: backX + TK.rand(-3, 3),
              y: backY + TK.rand(-3, 3),
              vx: -headingX * 18 + TK.rand(-16, 16),
              vy: -headingY * 18 + TK.rand(-16, 16),
              size: puffSize * 0.8,
              color: smokeCol,
              life: TK.rand(0.55, 0.92),
              grow: true,
              celSmoke: true
            });
          } else {
            const sideX = -headingY * 7.5;
            const sideY = headingX * 7.5;
            if (this.drifting) {
              game.addSkidMark(backX + sideX, backY + sideY, this.angle);
              game.addSkidMark(backX - sideX, backY - sideY, this.angle);
            }
            // Stylized Painterly Cel-Shaded Billowing Drift Plume Ribbon (Images 1, 3, 5!)
            for (const sgn of [-1, 1]) {
              game.spawnParticle({
                x: backX + sideX * sgn + TK.rand(-3, 3),
                y: backY + sideY * sgn + TK.rand(-3, 3),
                vx: -headingX * 22 + TK.rand(-18, 18),
                vy: -headingY * 22 + TK.rand(-18, 18),
                size: puffSize,
                color: smokeCol,
                life: TK.rand(0.62, 1.05),
                grow: true,
                celSmoke: true
              });
            }
          }
        }
      }

      // Nitro flames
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

      // Low-health engine smoke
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
        const impactSpeed = -vn;
        this.vx -= nx * vn * 1.15;
        this.vy -= ny * vn * 1.15;

        const fx = Math.cos(this.angle);
        const fy = Math.sin(this.angle);
        const headDot = fx * nx + fy * ny;
        if (headDot < -0.25) {
          const t1x = -ny;
          const t1y = nx;
          const t2x = ny;
          const t2y = -nx;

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

        if (impactSpeed > 125 && this.wallDamageCooldown <= 0) {
          this.wallDamageCooldown = 0.55;
          game.spawnSparks(this.x - nx * this.radius, this.y - ny * this.radius, 6);
          if (isBuilding && impactSpeed > 185 && this.nitroTimer <= 0) {
            const dmg = Math.min(7, Math.round((impactSpeed - 165) * 0.045));
            if (dmg > 0) this.takeDamage(dmg, game);
          } else {
            game.sound.playCrash(0.3);
          }
        }

        this.speed = Math.max(TK.PLAYER_CONFIG.minSpeed, Math.hypot(this.vx, this.vy));
      }
    }

    takeDamage(amount, game) {
      if (this.invulnTimer > 0 || amount <= 0) return false;
      this.health = Math.max(0, this.health - amount);
      this.invulnTimer = 0.35;
      game.triggerDamageFlash();
      game.addShake(Math.min(14, 4 + amount * 0.5));
      game.sound.playCrash(Math.min(1, 0.4 + amount * 0.04));
      if (this.health <= 0) {
        game.onPlayerDestroyed();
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
      this.isBoat = Boolean(spec.isBoat);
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
      this.wakeAccum = 0;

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

      // 3D Rollover / Barrel-Roll Flip State (Takla Atma!)
      this.z = 0;
      this.vz = 0;
      this.flipping = false;
      this.flipTimer = 0;
      this.flipDuration = 0;
      this.rollAngle = 0;
      this.rollSpeed = 0;
      this.flipDir = 1;
      this.flipCooldown = TK.rand(2.0, 4.5);
      this.turnStress = 0;
      this.bounceCount = 0;

      // Confusion state after player swaps vehicle/paint in the garage
      this.confusedTimer = 0;
      this.confusedAngle = 0;
      this.confusedSwitchTimer = 0;
    }

    triggerConfused(px, py) {
      if (!this.alive || this.flipping) return;
      const toP = Math.atan2(py - this.y, px - this.x);
      const turnSign = Math.random() < 0.5 ? 1 : -1;
      this.confusedTimer = TK.rand(2.8, 3.8);
      this.confusedAngle = TK.normalizeAngle(toP + turnSign * TK.rand(1.35, 2.35));
      this.confusedSwitchTimer = TK.rand(1.1, 1.6);
      this.boosted = false;
    }

    triggerFlip(game, dir, intensity) {
      if (this.flipping || !this.alive) return;
      const power = TK.clamp(intensity || 1.0, 0.8, 1.5);
      this.flipping = true;
      this.flipDir = dir || (Math.random() > 0.5 ? 1 : -1);
      this.flipDuration = 1.25 + power * 0.28;
      this.flipTimer = this.flipDuration;
      this.vz = 155 * power;
      this.z = 2;
      this.rollAngle = 0;
      this.rollSpeed = this.flipDir * (9.2 + power * 2.5);
      this.bounceCount = 0;
      this.flipCooldown = TK.rand(5.0, 8.5);
      this.turnStress = 0;

      // Kick car slightly sideways along the skid for realistic barrel-roll inertia
      const perpX = -Math.sin(this.angle) * this.flipDir;
      const perpY = Math.cos(this.angle) * this.flipDir;
      this.vx = this.vx * 0.9 + perpX * 68 * power;
      this.vy = this.vy * 0.9 + perpY * 68 * power;

      game.sound.playFlip();
      game.spawnSparks(this.x, this.y, 12);
      game.spawnSmoke(this.x, this.y, 'rgba(210, 218, 230, 0.55)', 10);
      game.addShake(4.5);
    }

    update(dt, player, map, game, heliAlert) {
      if (!this.alive) return;

      this.sirenPhase += dt * 9.5;
      if (this.stunTimer > 0) this.stunTimer = Math.max(0, this.stunTimer - dt);
      if (this.hitCooldown > 0) this.hitCooldown = Math.max(0, this.hitCooldown - dt);
      if (this.flipCooldown > 0) this.flipCooldown = Math.max(0, this.flipCooldown - dt);
      if (this.confusedTimer > 0) this.confusedTimer = Math.max(0, this.confusedTimer - dt);

      const nearbyObs = map.queryObstaclesNear(this.x, this.y, 130, this.isBoat, false);

      // ---- ACTIVE 3D BARREL-ROLL / TAKLA PHYSICS ----
      if (this.flipping) {
        this.flipTimer -= dt;
        this.vz -= 430 * dt; // 3D gravity
        this.z += this.vz * dt;
        this.rollAngle += this.rollSpeed * dt;
        this.angle = TK.normalizeAngle(this.angle + this.flipDir * 1.45 * dt);

        // Air drag & skid deceleration
        this.vx *= Math.pow(0.42, dt);
        this.vy *= Math.pow(0.42, dt);
        this.x += this.vx * dt;
        this.y += this.vy * dt;

        // Ground bounce during tumble -> sparks & metallic crunch!
        if (this.z <= 0) {
          this.z = 0;
          if (Math.abs(this.vz) > 48 && this.bounceCount < 2) {
            this.vz = Math.abs(this.vz) * 0.48;
            this.rollSpeed *= 0.72;
            this.bounceCount++;
            game.spawnSparks(this.x, this.y, 14);
            game.spawnSmoke(this.x, this.y, 'rgba(120, 125, 138, 0.5)', 9);
            game.sound.playCrash(0.55);
            game.addShake(4);
            // Rollover slam deals crash damage!
            this.damage(this.type === 'swat' ? 24 : 22, game);
            if (!this.alive) return;
          } else {
            this.vz = 0;
            this.rollSpeed *= 0.82;
          }
        }

        // Still collide cleanly with buildings while tumbling
        if (!map.infinite) {
          const pad = this.radius + 8;
          this.x = TK.clamp(this.x, pad, map.width - pad);
          this.y = TK.clamp(this.y, pad, map.height - pad);
        }
        for (let i = 0; i < nearbyObs.rects.length; i++) {
          const hit = TK.circleRectResolve(this.x, this.y, this.radius, nearbyObs.rects[i]);
          if (hit) {
            this.x += hit.nx * hit.overlap;
            this.y += hit.ny * hit.overlap;
            this.vx *= -0.4;
            this.vy *= -0.4;
          }
        }
        for (let i = 0; i < nearbyObs.circles.length; i++) {
          const c = nearbyObs.circles[i];
          const hit = TK.circleCircleResolve(this.x, this.y, this.radius, c.x, c.y, c.r);
          if (hit) {
            this.x += hit.nx * hit.overlap;
            this.y += hit.ny * hit.overlap;
            this.vx *= -0.4;
            this.vy *= -0.4;
          }
        }

        // Smoke trail while tumbling
        if (Math.random() < 0.45) {
          game.spawnSmoke(this.x, this.y, 'rgba(140, 145, 155, 0.48)', 8);
        }

        // Finish rollover -> either explodes if wrecked, or recovers stunned!
        if (this.flipTimer <= 0 && this.z <= 0.5) {
          this.flipping = false;
          this.z = 0;
          this.vz = 0;
          this.rollAngle = 0;
          this.stunTimer = Math.max(this.stunTimer, 1.15);
          this.damage(12, game);
        }
        return;
      }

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
        this.reverseTimer -= dt;
        this.angle = TK.normalizeAngle(this.angle + this.reverseDir * spec.turnRate * 0.95 * dt);
        const revSpeed = -125;
        this.vx = TK.lerp(this.vx, Math.cos(this.angle) * revSpeed, Math.min(1, dt * 6));
        this.vy = TK.lerp(this.vy, Math.sin(this.angle) * revSpeed, Math.min(1, dt * 6));
      } else if (this.confusedTimer > 0) {
        // Confused by the player's newly painted/swapped vehicle: veer off down a wrong heading, then snap back!
        this.confusedSwitchTimer -= dt;
        if (this.confusedSwitchTimer <= 0) {
          this.confusedSwitchTimer = TK.rand(0.9, 1.4);
          this.confusedAngle = TK.normalizeAngle(this.confusedAngle + (Math.random() < 0.5 ? 1 : -1) * TK.rand(0.55, 1.05));
        }
        const avoidAngle = this._computeAvoidanceAngle(this.confusedAngle, nearbyObs, map);
        const diff = TK.angleDiff(this.angle, avoidAngle);
        const maxTurn = spec.turnRate * 0.9 * dt;
        this.angle = TK.normalizeAngle(this.angle + TK.clamp(diff, -maxTurn, maxTurn));
        const searchSpeed = spec.speed * 0.78;
        this.speed = TK.lerp(this.speed, searchSpeed, Math.min(1, dt * 3.0));
        this.vx = TK.lerp(this.vx, Math.cos(this.angle) * this.speed, Math.min(1, 4.5 * dt));
        this.vy = TK.lerp(this.vy, Math.sin(this.angle) * this.speed, Math.min(1, 4.5 * dt));
      } else {
        const distToPlayer = TK.dist(this.x, this.y, player.x, player.y);
        const leadTime = TK.clamp(distToPlayer / 450, 0, 1) * spec.leadFactor;
        const targetX = player.x + player.vx * leadTime;
        const targetY = player.y + player.vy * leadTime;
        const desiredAngle = Math.atan2(targetY - this.y, targetX - this.x);

        const avoidAngle = this._computeAvoidanceAngle(desiredAngle, nearbyObs, map);
        const diff = TK.angleDiff(this.angle, avoidAngle);
        const maxTurn = spec.turnRate * dt;
        const appliedTurn = TK.clamp(diff, -maxTurn, maxTurn);
        this.angle = TK.normalizeAngle(this.angle + appliedTurn);

        let targetSpeed = this.boosted ? spec.boostSpeed : spec.speed;
        if (distToPlayer > 750) targetSpeed *= 1.15;
        if (Math.abs(diff) > 0.9) targetSpeed *= 0.78;

        this.speed = TK.lerp(this.speed, targetSpeed, Math.min(1, dt * 3.2));
        this.vx = TK.lerp(this.vx, Math.cos(this.angle) * this.speed, Math.min(1, 5.0 * dt));
        this.vy = TK.lerp(this.vy, Math.sin(this.angle) * this.speed, Math.min(1, 5.0 * dt));

        // ---- SHARP CORNER / HARD TURN ROLLOVER CHECK (Takla Atma!) ----
        const curSpd = Math.hypot(this.vx, this.vy);
        const velAngle = curSpd > 20 ? Math.atan2(this.vy, this.vx) : this.angle;
        const lateralSlip = Math.abs(TK.angleDiff(this.angle, velAngle));
        const turningHard = Math.abs(diff) > 0.68 && curSpd > 175 && lateralSlip > 0.2;
        if (turningHard && this.flipCooldown <= 0) {
          // Accumulate centrifugal body-roll stress on tight high-speed corners!
          const topHeavy = this.type === 'swat' ? 1.25 : 1.0;
          this.turnStress += dt * topHeavy * (1.2 + lateralSlip * 2.2);
          if (this.turnStress > 0.42 && Math.random() < dt * 2.4) {
            this.triggerFlip(game, diff >= 0 ? -1 : 1, TK.clamp(curSpd / 245, 0.85, 1.3));
            return;
          }
        } else {
          this.turnStress = Math.max(0, this.turnStress - dt * 1.4);
        }
      }

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      if (!map.infinite) {
        const pad = this.radius + 8;
        this.x = TK.clamp(this.x, pad, map.width - pad);
        this.y = TK.clamp(this.y, pad, map.height - pad);
      }

      for (let i = 0; i < nearbyObs.rects.length; i++) {
        const hit = TK.circleRectResolve(this.x, this.y, this.radius, nearbyObs.rects[i]);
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

      for (let i = 0; i < nearbyObs.circles.length; i++) {
        const c = nearbyObs.circles[i];
        const hit = TK.circleCircleResolve(this.x, this.y, this.radius, c.x, c.y, c.r);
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

      if (this.isBoat && Math.hypot(this.vx, this.vy) > 90) {
        this.wakeAccum += dt;
        if (this.wakeAccum >= 0.055) {
          this.wakeAccum = 0;
          const hx = Math.cos(this.angle);
          const hy = Math.sin(this.angle);
          game.spawnParticle({
            x: this.x - hx * 20 + TK.rand(-4, 4),
            y: this.y - hy * 20 + TK.rand(-4, 4),
            vx: -hx * 22 + TK.rand(-18, 18),
            vy: -hy * 22 + TK.rand(-18, 18),
            size: TK.rand(4, 7),
            color: 'rgba(225, 246, 255, 0.65)',
            life: TK.rand(0.26, 0.45),
            grow: true
          });
        }
      }

      if (this.health < this.maxHealth * 0.45 && Math.random() < 0.22) {
        game.spawnSmoke(this.x, this.y, 'rgba(65, 70, 80, 0.5)', 6);
      }
    }

    _rayBlocked(angle, range, obs, map) {
      const steps = 3;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const buildings = obs.rects;
      const circles = obs.circles;
      for (let s = 1; s <= steps; s++) {
        const d = (range * s) / steps;
        const px = this.x + cos * d;
        const py = this.y + sin * d;
        if (!map.infinite && (px < 24 || px > map.width - 24 || py < 24 || py > map.height - 24)) {
          return true;
        }
        for (let i = 0; i < buildings.length; i++) {
          const b = buildings[i];
          if (px >= b.x - 14 && px <= b.x + b.w + 14 && py >= b.y - 14 && py <= b.y + b.h + 14) {
            return true;
          }
        }
        for (let i = 0; i < circles.length; i++) {
          const c = circles[i];
          const rr = c.r + 14;
          if (TK.distSq(px, py, c.x, c.y) <= rr * rr) {
            return true;
          }
        }
      }
      return false;
    }

    _computeAvoidanceAngle(desiredAngle, obs, map) {
      const centerBlocked = this._rayBlocked(this.angle, 86, obs, map);
      const desiredBlocked = this._rayBlocked(desiredAngle, 78, obs, map);
      if (!centerBlocked && !desiredBlocked) return desiredAngle;

      const offsets = [0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 2.0, -2.0];
      let bestAngle = desiredAngle;
      let bestScore = Infinity;

      for (let i = 0; i < offsets.length; i++) {
        const testAngle = TK.normalizeAngle(this.angle + offsets[i]);
        if (!this._rayBlocked(testAngle, 74, obs, map)) {
          const score = Math.abs(TK.angleDiff(testAngle, desiredAngle));
          if (score < bestScore) {
            bestScore = score;
            bestAngle = testAngle;
          }
        }
      }
      return bestAngle;
    }

    damage(amount, game) {
      if (!this.alive || amount <= 0) return;
      this.health -= amount;
      if (this.health <= 0) {
        this.alive = false;
        game.spawnExplosion(this.x, this.y, this.type === 'swat' ? 1.3 : 1.0);
        game.sound.playExplosion();
        game.addShake(this.type === 'swat' ? 12 : 8);
      }
    }
  }

  // =========================================================
  // POLICE HELICOPTER (Flies over buildings, sweeps searchlight, drops hazards)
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

      const orbitDist = 155 + this.index * 45;
      const desiredX = player.x + Math.cos(this.orbitPhase) * orbitDist + player.vx * 0.25;
      const desiredY = player.y + Math.sin(this.orbitPhase) * orbitDist + player.vy * 0.25;

      const dx = desiredX - this.x;
      const dy = desiredY - this.y;
      const d = Math.hypot(dx, dy);
      const maxSpeed = cfg.cruiseSpeed * (0.94 + this.aggression * 0.16);

      if (d > 4) {
        const pull = Math.min(maxSpeed, d * 2.1);
        this.vx = TK.lerp(this.vx, (dx / d) * pull, Math.min(1, dt * 2.6));
        this.vy = TK.lerp(this.vy, (dy / d) * pull, Math.min(1, dt * 2.6));
      }

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      const aimAngle = Math.atan2(this.lightY - this.y, this.lightX - this.x);
      this.angle = TK.normalizeAngle(this.angle + TK.angleDiff(this.angle, aimAngle) * Math.min(1, dt * 4.5));

      let lightTargetX = player.x + player.vx * 0.14;
      let lightTargetY = player.y + player.vy * 0.14;

      if (hidden) {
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

      const distToLight = TK.dist(player.x, player.y, this.lightX, this.lightY);
      if (!hidden && distToLight <= this.lightRadius + player.radius * 0.4) {
        this.isSpotting = true;
        this.lockProgress = Math.min(1, this.lockProgress + cfg.lockRate * this.aggression * dt);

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
      let hx = player.x + player.vx * 0.42;
      let hy = player.y + player.vy * 0.42;
      if (!map.infinite) {
        hx = TK.clamp(hx, 70, map.width - 70);
        hy = TK.clamp(hy, 70, map.height - 70);
      }

      const nearby = map.queryBuildingsNear(hx, hy, 50);
      for (let i = 0; i < nearby.length; i++) {
        const hit = TK.circleRectResolve(hx, hy, 34, nearby[i]);
        if (hit) {
          hx += hit.nx * hit.overlap;
          hy += hit.ny * hit.overlap;
        }
      }

      game.spawnAerialHazard(hx, hy, this.hazardType);
      game.sound.playEmpDrop();
    }
  }

  // =========================================================
  // AERIAL HAZARD (Spikes / EMP dropped by Police Helicopters)
  // =========================================================
  class AerialHazard {
    constructor(x, y, kind) {
      const cfg = TK.HELI_CONFIG;
      this.x = x;
      this.y = y;
      this.kind = kind || 'spikes';
      this.radius = kind === 'emp' ? cfg.hazardRadius * 1.18 : cfg.hazardRadius * 0.85;
      this.telegraph = cfg.telegraphTime;
      this.maxTelegraph = cfg.telegraphTime;
      this.activeTimer = kind === 'emp' ? 0.35 : cfg.hazardDuration;
      this.state = 'telegraph';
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
              game.spawnSparks(this.x, this.y, 12);
              this.alive = false;
            } else {
              player.empSlowTimer = 1.6;
              player.takeDamage(TK.HELI_CONFIG.hazardDamage, game);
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
        player.takeDamage(TK.HELI_CONFIG.hazardDamage + 2, game);
      }
    }
  }

  // =========================================================
  // POWER-UP PICKUP (Repair, Nitro, Jammer — pure icons, zero text)
  // =========================================================
  class PowerUp {
    constructor(x, y, kind) {
      this.x = x;
      this.y = y;
      this.kind = kind;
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
        game.spawnSparks(this.x, this.y, 12);
        if (this.kind === 'repair') {
          player.heal(35);
        } else if (this.kind === 'nitro') {
          player.nitroTimer = 4.2;
          player.empSlowTimer = 0;
        } else if (this.kind === 'jammer') {
          player.jammerTimer = 5.2;
          game.stunNearbyPolice(player.x, player.y, 440, 3.6);
        }
      }
    }
  }

  TK.PlayerCar = PlayerCar;
  TK.PoliceCar = PoliceCar;
  TK.PoliceHelicopter = PoliceHelicopter;
  TK.AerialHazard = AerialHazard;
  TK.PowerUp = PowerUp;
})();
