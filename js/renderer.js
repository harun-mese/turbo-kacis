(function () {
  const TK = (window.TurboKacis = window.TurboKacis || {});

  const ISO = TK.ISO || {
    ANGLE: -0.44,
    COS: Math.cos(-0.44),
    SIN: Math.sin(-0.44),
    TILT_Y: 0.72,
    SHADOW_WX: 0.95,
    SHADOW_WY: 1.55
  };
  const TILT_Y = ISO.TILT_Y; // True 3/4 Isometric Americana pitch

  class GameRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.viewW = window.innerWidth;
      this.viewH = window.innerHeight;
      this.tiltY = TILT_Y;
      this.rainDrops = [];
      for (let i = 0; i < 90; i++) {
        this.rainDrops.push({
          x: Math.random(),
          y: Math.random(),
          len: 14 + Math.random() * 14,
          speed: 0.75 + Math.random() * 0.55
        });
      }
      // Ambient flocks of tiny silhouette birds flying independently in WORLD SPACE (never following the player!)
      this.birds = [];
      const flockCenters = [
        { x: 750, y: 850, vx: 68, vy: -34 },
        { x: 2400, y: 1650, vx: -58, vy: -42 },
        { x: 3600, y: 3100, vx: 74, vy: 28 },
        { x: 1450, y: 3750, vx: -46, vy: 56 }
      ];
      for (let f = 0; f < flockCenters.length; f++) {
        const fc = flockCenters[f];
        const count = 4;
        for (let k = 0; k < count; k++) {
          this.birds.push({
            x0: fc.x + (k - 1.5) * 46 + (Math.random() - 0.5) * 28,
            y0: fc.y + Math.abs(k - 1.5) * 28 + (Math.random() - 0.5) * 24,
            vx: fc.vx + (Math.random() - 0.5) * 10,
            vy: fc.vy + (Math.random() - 0.5) * 10,
            alt: 108 + Math.random() * 34,
            phase: Math.random() * Math.PI * 2,
            scale: 0.72 + Math.random() * 0.36
          });
        }
      }
      this._lightCanvas = null;
      this._lightCtx = null;
      this._buildNoiseTexture();
      this.resize();
    }

    // Subtle fine-grain material texture (asphalt / soil / concrete) for minimal-realistic surfaces
    _buildNoiseTexture() {
      this._noisePattern = null;
      try {
        const c = document.createElement('canvas');
        c.width = 160;
        c.height = 160;
        const g = c.getContext('2d');
        if (!g || typeof g.fillRect !== 'function') return;
        let seed = 1337;
        const rnd = () => {
          seed = (seed * 16807) % 2147483647;
          return seed / 2147483647;
        };
        for (let i = 0; i < 2200; i++) {
          const light = rnd() > 0.5;
          g.fillStyle = light ? `rgba(255,255,255,${0.025 + rnd() * 0.045})` : `rgba(0,0,0,${0.03 + rnd() * 0.06})`;
          const s = rnd() > 0.85 ? 2 : 1;
          g.fillRect(Math.floor(rnd() * 160), Math.floor(rnd() * 160), s, s);
        }
        // a few soft larger blotches for natural variation
        for (let i = 0; i < 26; i++) {
          g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.028)';
          g.beginPath();
          g.arc(rnd() * 160, rnd() * 160, 6 + rnd() * 18, 0, Math.PI * 2);
          g.fill();
        }
        this._noiseCanvas = c;
      } catch (e) {
        this._noiseCanvas = null;
      }
    }

    _getNoisePattern(ctx) {
      if (!this._noiseCanvas) return null;
      if (!this._noisePattern) {
        try {
          this._noisePattern = ctx.createPattern(this._noiseCanvas, 'repeat') || null;
        } catch (e) {
          this._noisePattern = null;
        }
      }
      return this._noisePattern;
    }

    _proj(wx, wy, wz, cam) {
      const dx = wx - cam.x;
      const dy = wy - cam.y;
      const rx = dx * ISO.COS - dy * ISO.SIN;
      const ry = dx * ISO.SIN + dy * ISO.COS;
      return { x: rx, y: ry * TILT_Y - (wz || 0), depth: ry };
    }

    resize() {
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vv = window.visualViewport;
      this.viewW = Math.ceil(vv ? vv.width : window.innerWidth);
      this.viewH = Math.ceil(vv ? vv.height : window.innerHeight);
      this.canvas.width = Math.floor(this.viewW * this.dpr);
      this.canvas.height = Math.floor(this.viewH * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    render(game) {
      const ctx = this.ctx;
      const map = game.map;
      if (!map) return;

      const theme = map.theme;

      // Dedicated atmospheric MURUS-style cinematic backdrop for Menu / Map / Theme / Settings screens
      if (
        game.state === 'MENU' ||
        game.state === 'LEVEL_SELECT' ||
        (game.state === 'THEME_SELECT' && game.returnOverlayAfterTheme !== 'PAUSED') ||
        (game.state === 'SETTINGS' && game.returnOverlayAfterSettings !== 'PAUSED')
      ) {
        this._drawMenuScene(ctx, theme, game.elapsed);
        return;
      }

      const cam = game.camera;
      const zoom = cam.zoom;

      // Clear background
      ctx.fillStyle = theme.ground;
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      // Rotated isometric bounding box covering all 4 screen corners with generous margin!
      const halfW = (this.viewW / 2) / zoom;
      const halfH = (this.viewH / 2) / (zoom * TILT_Y);
      const halfDiag = Math.hypot(halfW, halfH) + 360;
      const viewBounds = {
        minX: cam.x - halfDiag,
        maxX: cam.x + halfDiag,
        minY: cam.y - halfDiag,
        maxY: cam.y + halfDiag
      };

      const geom = map.getVisibleGeometry(viewBounds);

      // =====================================================
      // PASS 1: 3/4 ISOMETRIC GROUND PLANE (scale + ISO.ANGLE rotate!)
      // =====================================================
      ctx.save();
      ctx.translate(this.viewW / 2 + cam.shakeX, this.viewH / 2 + cam.shakeY);
      ctx.scale(zoom, zoom * TILT_Y);
      ctx.rotate(ISO.ANGLE);
      ctx.translate(-cam.x, -cam.y);

      // 1. Roads, Terrains, Ocean, Parking Lots, Railroads, Dirt/Scrub, Fences, Harbors & Garages
      this._drawWorldGround(ctx, map, geom, theme, viewBounds, game.elapsed);

      // 2. Signature Hard-Edged Circular Streetlight Pools + Pole Shadows (Images 1, 3, 5!)
      this._drawStreetlightPools(ctx, geom.streetlights || [], theme, viewBounds);

      // 3. Skid marks & explosion scorches
      this._drawSkidsAndScorches(ctx, game, theme, viewBounds);

      // 4. Objectives (Checkpoints & Escape Zone on ground plane)
      if (map.checkpoints && map.checkpoints.length > 0) {
        this._drawObjectives(ctx, game, map, theme);
      }

      // 5. Aerial Hazards on ground plane
      this._drawAerialHazards(ctx, game.hazards, game.elapsed, theme);

      // 6. Helicopter Ground Shadows & Spotlight Ellipses (cast on ground plane)
      for (let i = 0; i < game.helicopters.length; i++) {
        this._drawHeliGroundSpot(ctx, game.helicopters[i], game.player, theme, game.elapsed);
      }

      // 7. Twin Crisp Translucent Player Headlight Cones (Image 3!)
      if (game.player && theme.sketchMode !== 'notebook') {
        this._drawPlayerHeadlightGround(ctx, game.player, theme);
      }

      ctx.restore();

      // =====================================================
      // PASS 2: DEPTH-SORTED 3/4 ISOMETRIC 3D WORLD SPACE
      // =====================================================
      ctx.save();
      ctx.translate(this.viewW / 2 + cam.shakeX, this.viewH / 2 + cam.shakeY);
      ctx.scale(zoom, zoom);

      const drawList = [];

      // Visible 2-Wall Isometric 3D Buildings
      for (let i = 0; i < geom.buildings.length; i++) {
        const b = geom.buildings[i];
        if (b.x + b.w < viewBounds.minX || b.x > viewBounds.maxX || b.y + b.h < viewBounds.minY || b.y > viewBounds.maxY) {
          continue;
        }
        const d = this._proj(b.x + b.w * 0.5, b.y + b.h * 0.5, 0, cam).depth;
        drawList.push({ sortY: d, kind: 'building', ref: b });
      }

      // Visible 3D Circular Landmarks & Sea Buoys
      const circles = geom.circles || [];
      for (let i = 0; i < circles.length; i++) {
        const c = circles[i];
        if (!this._inBounds(c.x, c.y, c.r + 60, viewBounds)) continue;
        drawList.push({ sortY: this._proj(c.x, c.y, 0, cam).depth + c.r * 0.35, kind: 'circle', ref: c });
      }
      const seaCircles = geom.seaCircles || [];
      for (let i = 0; i < seaCircles.length; i++) {
        const c = seaCircles[i];
        if (!this._inBounds(c.x, c.y, c.r + 60, viewBounds)) continue;
        drawList.push({ sortY: this._proj(c.x, c.y, 0, cam).depth + c.r * 0.35, kind: 'circle', ref: c });
      }

      // Classic Parked Retro Sedans in Parking Lots (Images 1, 3, 5!)
      const parkedCars = geom.parkedCars || [];
      for (let i = 0; i < parkedCars.length; i++) {
        const pc = parkedCars[i];
        if (!this._inBounds(pc.x, pc.y, 50, viewBounds)) continue;
        drawList.push({ sortY: this._proj(pc.x, pc.y, 0, cam).depth + 8, kind: 'parked', ref: pc });
      }

      // Tall 3D Streetlamp Posts
      const streetlights = geom.streetlights || [];
      for (let i = 0; i < streetlights.length; i++) {
        const sl = streetlights[i];
        if (!this._inBounds(sl.x, sl.y, 80, viewBounds)) continue;
        drawList.push({ sortY: this._proj(sl.x, sl.y, 0, cam).depth + 4, kind: 'streetlamp', ref: sl });
      }

      // Wooden Utility Poles + Transformers + Overhead Sagging Wires (Images 1 & 4!)
      const utilityPoles = geom.utilityPoles || [];
      for (let i = 0; i < utilityPoles.length; i++) {
        const up = utilityPoles[i];
        if (!this._inBounds(up.x, up.y, 560, viewBounds)) continue;
        drawList.push({ sortY: this._proj(up.x, up.y, 0, cam).depth + 6, kind: 'pole', ref: up });
      }

      // Giant Lattice Steel High-Voltage Power Pylons & Desert Windmills (Image 2!)
      const pylons = geom.pylons || [];
      for (let i = 0; i < pylons.length; i++) {
        const py = pylons[i];
        if (!this._inBounds(py.x, py.y, 180, viewBounds)) continue;
        drawList.push({ sortY: this._proj(py.x, py.y, 0, cam).depth + 12, kind: 'pylon', ref: py });
      }

      // Street Props
      for (let i = 0; i < geom.props.length; i++) {
        const pr = geom.props[i];
        if (!this._inBounds(pr.x, pr.y, 40, viewBounds)) continue;
        drawList.push({ sortY: this._proj(pr.x, pr.y, 0, cam).depth, kind: 'prop', ref: pr });
      }

      // Roadside Pedestrians walking along sidewalks
      const pedestrians = game.pedestrians || [];
      for (let i = 0; i < pedestrians.length; i++) {
        const ped = pedestrians[i];
        if (!this._inBounds(ped.x, ped.y, 40, viewBounds)) continue;
        drawList.push({ sortY: this._proj(ped.x, ped.y, 0, cam).depth + 3, kind: 'ped', ref: ped });
      }

      // Power-ups
      for (let i = 0; i < game.powerUps.length; i++) {
        const pu = game.powerUps[i];
        if (pu.alive && this._inBounds(pu.x, pu.y, 50, viewBounds)) {
          drawList.push({ sortY: this._proj(pu.x, pu.y, 0, cam).depth, kind: 'powerup', ref: pu });
        }
      }

      // Police Cars & Coast-Guard Patrol Boats
      for (let i = 0; i < game.policeCars.length; i++) {
        const p = game.policeCars[i];
        if (this._inBounds(p.x, p.y, 120, viewBounds)) {
          drawList.push({ sortY: this._proj(p.x, p.y, 0, cam).depth + 12 + (p.flipping ? 18 : 0), kind: 'police', ref: p });
        }
      }

      // Civilian Traffic Cars cruising along arterial roads
      const trafficCars = game.trafficCars || [];
      for (let i = 0; i < trafficCars.length; i++) {
        const tc = trafficCars[i];
        if (this._inBounds(tc.x, tc.y, 90, viewBounds)) {
          drawList.push({ sortY: this._proj(tc.x, tc.y, 0, cam).depth + 11, kind: 'traffic', ref: tc });
        }
      }

      // Abandoned getaway cars left parked at coastal harbors!
      const harborCars = game.harborParkedCars || [];
      for (let i = 0; i < harborCars.length; i++) {
        const hc = harborCars[i];
        if (this._inBounds(hc.x, hc.y, 90, viewBounds)) {
          drawList.push({ sortY: this._proj(hc.x, hc.y, 0, cam).depth + 10, kind: 'parked', ref: hc });
        }
      }

      // Passing 3D Freight / Commuter Train along double-track railroad
      if (game.train && game.train.active) {
        const tr = game.train;
        for (let i = 0; i < tr.carCount; i++) {
          const cy = tr.y - tr.dir * i * tr.carSpacing;
          if (!this._inBounds(tr.x, cy, 120, viewBounds)) continue;
          drawList.push({
            sortY: this._proj(tr.x, cy, 0, cam).depth + 14,
            kind: 'trainCar',
            ref: { tr, idx: i, x: tr.x, y: cy }
          });
        }
      }

      // Player Vehicle (Cars, Motorcycle, Speedboat)
      if (game.player) {
        drawList.push({ sortY: this._proj(game.player.x, game.player.y, 0, cam).depth + 12, kind: 'player', ref: game.player });
      }

      // Sort back-to-front in isometric camera depth!
      drawList.sort((a, b) => a.sortY - b.sortY);

      for (let i = 0; i < drawList.length; i++) {
        const item = drawList[i];
        if (item.kind === 'building') {
          this._draw3DBuilding(ctx, item.ref, cam, game.player, theme, game.elapsed);
        } else if (item.kind === 'circle') {
          this._draw3DCircularObstacle(ctx, item.ref, cam, theme, game.elapsed);
        } else if (item.kind === 'parked') {
          this._draw3DParkedCar(ctx, item.ref, cam, theme);
        } else if (item.kind === 'streetlamp') {
          this._draw3DStreetlamp(ctx, item.ref, cam, theme);
        } else if (item.kind === 'pole') {
          this._draw3DUtilityPole(ctx, item.ref, cam, theme);
        } else if (item.kind === 'pylon') {
          this._draw3DPylon(ctx, item.ref, cam, theme, game.elapsed);
        } else if (item.kind === 'prop') {
          this._draw3DProp(ctx, item.ref, cam, theme);
        } else if (item.kind === 'ped') {
          this._draw3DPedestrian(ctx, item.ref, cam, theme);
        } else if (item.kind === 'powerup') {
          this._draw3DPowerUp(ctx, item.ref, cam, game.elapsed, theme);
        } else if (item.kind === 'police') {
          this._draw3DPoliceCar(ctx, item.ref, cam, theme);
        } else if (item.kind === 'traffic') {
          this._draw3DTrafficCar(ctx, item.ref, cam, theme);
        } else if (item.kind === 'trainCar') {
          this._draw3DTrainCar(ctx, item.ref, cam, theme);
        } else if (item.kind === 'player') {
          this._draw3DPlayerCar(ctx, item.ref, game.joystick, cam, theme, game.elapsed);
        }
      }

      // 7. Particles (Cel-Shaded Billowing Drift Smoke Ribbons w/ Shadows + Sparks + Wake!)
      this._draw3DParticles(ctx, game.particles, cam, theme);

      // 8. Elevated 3/4 Isometric Overpasses & Drive-Through Garages
      this._draw3DOverpasses(ctx, geom.overpasses, game.player, cam, theme, viewBounds);
      this._draw3DGarages(ctx, geom.garages || [], game.player, cam, theme, viewBounds, game.elapsed);

      // 9. High-Altitude 3D Police Helicopters + Volumetric Searchlight Cones!
      for (let i = 0; i < game.helicopters.length; i++) {
        this._draw3DHelicopter(ctx, game.helicopters[i], cam, theme, game.elapsed);
      }

      // 10. World-Space Ambient Gliding Birds (independent flight trajectories, never tracking player!)
      if (theme.sketchMode !== 'notebook') {
        this._drawAmbientBirds(ctx, game.elapsed, cam, viewBounds, theme);
      }

      ctx.restore();

      // 11. Real Offscreen Darkness Mask + Bright Punch-Through Lighting (Everything dark, lit areas bright!)
      if (theme.nightAlpha > 0 && theme.sketchMode !== 'notebook') {
        this._drawDynamicLightingMask(ctx, game, geom, cam, viewBounds, zoom, theme);
      }

      // 12. Subtle Atmospheric Dusk / Sunset Mist Vignette (Images 1, 2, 4, 5!)
      if (theme.atmosphereTint && theme.sketchMode !== 'notebook') {
        const vig = ctx.createRadialGradient(
          this.viewW * 0.5, this.viewH * 0.48, Math.min(this.viewW, this.viewH) * 0.28,
          this.viewW * 0.5, this.viewH * 0.5, Math.max(this.viewW, this.viewH) * 0.72
        );
        vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
        vig.addColorStop(1, theme.atmosphereTint);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, this.viewW, this.viewH);
      }

      // 13. Screen-Space Weather (Rain / Snow)
      if (theme.rain) {
        this._drawRain(ctx, game.elapsed);
      } else if (theme.snow) {
        this._drawSnow(ctx, game.elapsed);
      }

      // 14. Off-screen Directional Chevron Arrow (pure visual, zero text)
      if (game.state === 'PLAYING' && game.player && map.checkpoints && map.checkpoints.length > 0) {
        this._drawOffscreenArrows(ctx, game, zoom);
      }
    }

    _inBounds(x, y, pad, b) {
      return x >= b.minX - pad && x <= b.maxX + pad && y >= b.minY - pad && y <= b.maxY + pad;
    }

    // =========================================================
    // PASS 1: GROUND PLANE DRAWING (Under scale(zoom, zoom * TILT_Y))
    // =========================================================
    _drawWorldGround(ctx, map, geom, theme, viewBounds, t) {
      const isNotebook = theme.sketchMode === 'notebook';
      const isInk = theme.sketchMode === 'ink';
      const x0 = map.infinite ? viewBounds.minX : 0;
      const y0 = map.infinite ? viewBounds.minY : 0;
      const rw = map.infinite ? viewBounds.maxX - viewBounds.minX : map.width;
      const rh = map.infinite ? viewBounds.maxY - viewBounds.minY : map.height;

      // 1. Base Terrain OR Pure Crisp White Kareli Defter
      if (isNotebook) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x0, y0, rw, rh);

        const cell = 32;
        const startX = Math.floor(viewBounds.minX / cell) * cell;
        const startY = Math.floor(viewBounds.minY / cell) * cell;

        ctx.save();
        ctx.strokeStyle = theme.gridLine || 'rgba(125, 172, 232, 0.36)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = startX; x <= viewBounds.maxX; x += cell) {
          ctx.moveTo(x, viewBounds.minY);
          ctx.lineTo(x, viewBounds.maxY);
        }
        for (let y = startY; y <= viewBounds.maxY; y += cell) {
          ctx.moveTo(viewBounds.minX, y);
          ctx.lineTo(viewBounds.maxX, y);
        }
        ctx.stroke();

        const major = cell * 5;
        const mStartX = Math.floor(viewBounds.minX / major) * major;
        const mStartY = Math.floor(viewBounds.minY / major) * major;
        ctx.strokeStyle = theme.gridMajor || 'rgba(92, 146, 218, 0.56)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        for (let x = mStartX; x <= viewBounds.maxX; x += major) {
          ctx.moveTo(x, viewBounds.minY);
          ctx.lineTo(x, viewBounds.maxY);
        }
        for (let y = mStartY; y <= viewBounds.maxY; y += major) {
          ctx.moveTo(viewBounds.minX, y);
          ctx.lineTo(viewBounds.maxX, y);
        }
        ctx.stroke();
        ctx.restore();
      } else {
        let baseCol = theme.ground;
        if (geom.terrain === 'ocean' && theme.terrainOcean) baseCol = theme.terrainOcean;
        else if (geom.terrain === 'grass' && theme.terrainGrass) baseCol = theme.terrainGrass;
        else if (geom.terrain === 'sand' && theme.terrainSand) baseCol = theme.terrainSand;
        else if (geom.terrain === 'snow' && theme.terrainSnow) baseCol = theme.terrainSnow;
        else if (geom.terrain === 'concrete' && theme.terrainConcrete) baseCol = theme.terrainConcrete;
        ctx.fillStyle = baseCol;
        ctx.fillRect(x0, y0, rw, rh);

        ctx.save();
        if (theme.realistic) {
          // Minimal-realistic: plain natural material + fine grain, no stylized patterns
          const np = this._getNoisePattern(ctx);
          if (np) {
            ctx.fillStyle = np;
            ctx.fillRect(viewBounds.minX, viewBounds.minY, viewBounds.maxX - viewBounds.minX, viewBounds.maxY - viewBounds.minY);
          }
          if (geom.terrain === 'ocean') {
            // very soft sun glints drifting on open water
            ctx.fillStyle = theme.waterWave || 'rgba(235,245,248,0.12)';
            const shift = ((t || 0) * 9) % 140;
            const sy0 = Math.floor(viewBounds.minY / 70) * 70;
            const sx0 = Math.floor(viewBounds.minX / 140) * 140 - 140;
            for (let wy = sy0; wy <= viewBounds.maxY; wy += 70) {
              const off = ((wy / 70) & 1) * 70;
              for (let wx = sx0 + shift + off; wx <= viewBounds.maxX + 140; wx += 140) {
                ctx.fillRect(wx, wy, 34, 2);
              }
            }
          }
        } else if (geom.terrain === 'ocean') {
          ctx.strokeStyle = theme.waterWave || 'rgba(215, 248, 255, 0.45)';
          ctx.lineWidth = 2.2;
          const shift = ((t || 0) * 20) % 72;
          const sy0 = Math.floor(viewBounds.minY / 54) * 54;
          const sx0 = Math.floor(viewBounds.minX / 72) * 72 - 72;
          for (let wy = sy0; wy <= viewBounds.maxY + 54; wy += 54) {
            for (let wx = sx0 + shift; wx <= viewBounds.maxX + 72; wx += 72) {
              ctx.beginPath();
              ctx.moveTo(wx, wy);
              ctx.quadraticCurveTo(wx + 14, wy - 7, wx + 28, wy);
              ctx.stroke();
            }
          }
        } else if (geom.terrain === 'grass') {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
          const stripeW = 88;
          const sx0 = Math.floor(viewBounds.minX / (stripeW * 2)) * (stripeW * 2);
          for (let sx = sx0; sx <= viewBounds.maxX; sx += stripeW * 2) {
            ctx.fillRect(sx, viewBounds.minY, stripeW, viewBounds.maxY - viewBounds.minY);
          }
        } else if (geom.terrain === 'sand') {
          ctx.strokeStyle = 'rgba(255, 240, 200, 0.22)';
          ctx.lineWidth = 3;
          const step = 88;
          const sy0 = Math.floor(viewBounds.minY / step) * step;
          ctx.beginPath();
          for (let y = sy0; y <= viewBounds.maxY; y += step) {
            ctx.moveTo(viewBounds.minX, y);
            ctx.quadraticCurveTo((viewBounds.minX + viewBounds.maxX) * 0.5, y + 26, viewBounds.maxX, y);
          }
          ctx.stroke();
        } else if (geom.terrain === 'snow') {
          ctx.fillStyle = 'rgba(170, 208, 240, 0.16)';
          const step = 180;
          const sx0 = Math.floor(viewBounds.minX / step) * step;
          const sy0 = Math.floor(viewBounds.minY / step) * step;
          for (let y = sy0; y <= viewBounds.maxY; y += step) {
            for (let x = sx0; x <= viewBounds.maxX; x += step) {
              ctx.beginPath();
              ctx.ellipse(x + 40, y + 40, 58, 24, -0.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        } else if (geom.terrain === 'concrete') {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
          ctx.lineWidth = 1;
          const step = 128;
          const sx0 = Math.floor(viewBounds.minX / step) * step;
          const sy0 = Math.floor(viewBounds.minY / step) * step;
          ctx.beginPath();
          for (let x = sx0; x <= viewBounds.maxX; x += step) {
            ctx.moveTo(x, viewBounds.minY);
            ctx.lineTo(x, viewBounds.maxY);
          }
          for (let y = sy0; y <= viewBounds.maxY; y += step) {
            ctx.moveTo(viewBounds.minX, y);
            ctx.lineTo(viewBounds.maxX, y);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      // 1b. Tropical Islands with Sandy Beaches
      const landMasses = geom.landMasses || [];
      for (let i = 0; i < landMasses.length; i++) {
        const lm = landMasses[i];
        const b = lm.beach || 26;
        ctx.save();
        ctx.fillStyle = isNotebook ? 'rgba(72, 178, 245, 0.14)' : theme.realistic ? 'rgba(110, 160, 158, 0.40)' : 'rgba(130, 232, 245, 0.34)';
        this._roundRect(ctx, lm.x - 16, lm.y - 16, lm.w + 32, lm.h + 32, 46);
        ctx.fill();

        ctx.fillStyle = theme.beach || '#f3d48c';
        this._roundRect(ctx, lm.x, lm.y, lm.w, lm.h, 34);
        ctx.fill();
        if (isNotebook) {
          ctx.strokeStyle = theme.inkColor;
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        ctx.fillStyle = theme.terrainGrass || '#388e52';
        this._roundRect(ctx, lm.x + b, lm.y + b, lm.w - b * 2, lm.h - b * 2, 22);
        ctx.fill();
        ctx.restore();
      }

      // 1c. Drivable Slippery Frozen Ice Lakes
      const iceZones = geom.iceZones || [];
      for (let i = 0; i < iceZones.length; i++) {
        const iz = iceZones[i];
        ctx.save();
        ctx.fillStyle = theme.ice || '#a7ddf7';
        this._roundRect(ctx, iz.x, iz.y, iz.w, iz.h, 42);
        ctx.fill();
        ctx.strokeStyle = isNotebook ? '#1d6ec7' : '#ffffff';
        ctx.lineWidth = 4;
        ctx.stroke();

        ctx.clip();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.beginPath();
        ctx.moveTo(iz.x + 40, iz.y);
        ctx.lineTo(iz.x + 140, iz.y);
        ctx.lineTo(iz.x - 80, iz.y + iz.h);
        ctx.lineTo(iz.x - 180, iz.y + iz.h);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(iz.x + iz.w * 0.6, iz.y);
        ctx.lineTo(iz.x + iz.w * 0.72, iz.y);
        ctx.lineTo(iz.x + iz.w * 0.3, iz.y + iz.h);
        ctx.lineTo(iz.x + iz.w * 0.18, iz.y + iz.h);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // 2. Water Ponds / Lakes & Seamless Infinite Ocean
      const waters = geom.waters || [];
      for (let i = 0; i < waters.length; i++) {
        const w = waters[i];
        if (w.x + w.w < viewBounds.minX || w.x > viewBounds.maxX || w.y + w.h < viewBounds.minY || w.y > viewBounds.maxY) {
          continue;
        }
        ctx.save();
        ctx.fillStyle = theme.water || '#1e6b99';
        ctx.fillRect(w.x, w.y, w.w + (w.isOcean ? 1 : 0), w.h + (w.isOcean ? 1 : 0));
        if (!w.isOcean) {
          ctx.strokeStyle = isNotebook ? '#1b5e9e' : theme.curb;
          ctx.lineWidth = isNotebook ? 3 : 6;
          ctx.strokeRect(w.x, w.y, w.w, w.h);
        }

        ctx.beginPath();
        ctx.rect(w.x + (w.isOcean ? 0 : 6), w.y + (w.isOcean ? 0 : 6), w.w - (w.isOcean ? 0 : 12), w.h - (w.isOcean ? 0 : 12));
        ctx.clip();
        ctx.strokeStyle = theme.waterWave || 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = 2;
        const shift = ((t || 0) * 18) % 64;
        for (let wy = w.y + 24; wy < w.y + w.h - 8; wy += 48) {
          for (let wx = w.x - 32 + shift; wx < w.x + w.w + 32; wx += 68) {
            ctx.beginPath();
            ctx.moveTo(wx, wy);
            ctx.quadraticCurveTo(wx + 12, wy - 6, wx + 24, wy);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // 2b. Golden Sandy Beach Coastline Strip for Infinite World (x = coastX)
      if (typeof geom.coastX === 'number' && geom.coastX >= viewBounds.minX - 60 && geom.coastX <= viewBounds.maxX + 60) {
        ctx.save();
        // Surf foam on water edge
        ctx.fillStyle = isNotebook ? 'rgba(72, 178, 245, 0.2)' : 'rgba(180, 242, 255, 0.45)';
        ctx.fillRect(geom.coastX, viewBounds.minY, 16, viewBounds.maxY - viewBounds.minY);
        // Golden sandy beach promenade
        ctx.fillStyle = theme.beach || '#e8cf94';
        ctx.fillRect(geom.coastX - 36, viewBounds.minY, 36, viewBounds.maxY - viewBounds.minY);
        ctx.strokeStyle = isNotebook ? theme.inkColor : '#94a3b8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(geom.coastX - 36, viewBounds.minY);
        ctx.lineTo(geom.coastX - 36, viewBounds.maxY);
        ctx.stroke();
        ctx.restore();
      }

      // 3. Paved Road Strips (Skipped opaque fill on pure white kareli defter!)
      const roadRects = geom.roadRects || [];
      if (roadRects.length > 0) {
        if (!isNotebook) {
          ctx.fillStyle = theme.roadBorder || theme.curb;
          for (let i = 0; i < roadRects.length; i++) {
            const r = roadRects[i];
            if (r.x + r.w < viewBounds.minX || r.x > viewBounds.maxX || r.y + r.h < viewBounds.minY || r.y > viewBounds.maxY) {
              continue;
            }
            ctx.fillRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
          }

          ctx.fillStyle = theme.road;
          for (let i = 0; i < roadRects.length; i++) {
            const r = roadRects[i];
            if (r.x + r.w < viewBounds.minX || r.x > viewBounds.maxX || r.y + r.h < viewBounds.minY || r.y > viewBounds.maxY) {
              continue;
            }
            ctx.fillRect(r.x, r.y, r.w, r.h);
          }
        }

        if (theme.realistic && !isNotebook) {
          this._drawRealisticRoadMarkings(ctx, roadRects, theme, viewBounds);
        } else {
          ctx.save();
          ctx.strokeStyle = theme.roadLine;
          ctx.lineWidth = isNotebook ? 2.2 : 3;
          ctx.setLineDash([20, 20]);
          for (let i = 0; i < roadRects.length; i++) {
            const r = roadRects[i];
            if (r.x + r.w < viewBounds.minX || r.x > viewBounds.maxX || r.y + r.h < viewBounds.minY || r.y > viewBounds.maxY) {
              continue;
            }
            ctx.beginPath();
            if (r.orient === 'h') {
              const my = r.cy || r.y + r.h / 2;
              ctx.moveTo(r.x + 12, my);
              ctx.lineTo(r.x + r.w - 12, my);
            } else {
              const mx = r.cx || r.x + r.w / 2;
              ctx.moveTo(mx, r.y + 12);
              ctx.lineTo(mx, r.y + r.h - 12);
            }
            ctx.stroke();
          }
          ctx.setLineDash([]);
          ctx.restore();
        }
      }

      // 4. Water Bridges
      const bridges = geom.bridges || [];
      for (let i = 0; i < bridges.length; i++) {
        const br = bridges[i];
        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.fillRect(br.x + 10, br.y + 12, br.w, br.h);

        ctx.fillStyle = isNotebook ? '#eef3fb' : theme.road;
        ctx.fillRect(br.x, br.y, br.w, br.h);

        ctx.strokeStyle = isNotebook ? '#1b3161' : '#e2e8f0';
        ctx.lineWidth = 6;
        ctx.beginPath();
        if (br.orient === 'h') {
          ctx.moveTo(br.x, br.y + 3);
          ctx.lineTo(br.x + br.w, br.y + 3);
          ctx.moveTo(br.x, br.y + br.h - 3);
          ctx.lineTo(br.x + br.w, br.y + br.h - 3);
        } else {
          ctx.moveTo(br.x + 3, br.y);
          ctx.lineTo(br.x + 3, br.y + br.h);
          ctx.moveTo(br.x + br.w - 3, br.y);
          ctx.lineTo(br.x + br.w - 3, br.y + br.h);
        }
        ctx.stroke();

        ctx.strokeStyle = theme.roadLine;
        ctx.lineWidth = 3;
        ctx.setLineDash([18, 16]);
        ctx.beginPath();
        if (br.orient === 'h') {
          ctx.moveTo(br.x + 12, br.y + br.h / 2);
          ctx.lineTo(br.x + br.w - 12, br.y + br.h / 2);
        } else {
          ctx.moveTo(br.x + br.w / 2, br.y + 12);
          ctx.lineTo(br.x + br.w / 2, br.y + br.h - 12);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // 5. Red/White Racing Kerbs & Checkered Start/Finish Grids
      const kerbs = geom.kerbs || [];
      for (let i = 0; i < kerbs.length; i++) {
        const kb = kerbs[i];
        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 10;
        ctx.strokeRect(kb.x + 5, kb.y + 5, kb.w - 10, kb.h - 10);
        ctx.strokeStyle = '#e53935';
        ctx.setLineDash([22, 22]);
        ctx.strokeRect(kb.x + 5, kb.y + 5, kb.w - 10, kb.h - 10);
        ctx.setLineDash([]);
        ctx.restore();
      }

      const finishLines = geom.finishLines || [];
      for (let i = 0; i < finishLines.length; i++) {
        const fl = finishLines[i];
        ctx.save();
        const sq = 18;
        const cols = Math.ceil(fl.w / sq);
        const rows = Math.ceil(fl.h / sq);
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#111317';
            ctx.fillRect(fl.x + c * sq, fl.y + r * sq, Math.min(sq, fl.w - c * sq), Math.min(sq, fl.h - r * sq));
          }
        }
        ctx.restore();
      }

      // 6. Parks & Plazas
      for (let i = 0; i < geom.parks.length; i++) {
        const p = geom.parks[i];
        if (p.x + p.w < viewBounds.minX || p.x > viewBounds.maxX || p.y + p.h < viewBounds.minY || p.y > viewBounds.maxY) {
          continue;
        }
        if (isNotebook) {
          ctx.fillStyle = p.kind === 'park' ? theme.park : 'rgba(120, 155, 215, 0.1)';
          ctx.fillRect(p.x, p.y, p.w, p.h);
          this._sketchRect(ctx, p.x, p.y, p.w, p.h, p.kind === 'park' ? '#2f7d44' : theme.inkColor, 1.8);
          if (p.kind === 'plaza') {
            ctx.strokeStyle = 'rgba(27, 49, 97, 0.32)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(p.x + p.w / 2, p.y + p.h / 2, Math.min(p.w, p.h) * 0.34, 0, Math.PI * 2);
            ctx.stroke();
          }
        } else {
          ctx.fillStyle = theme.sidewalk;
          ctx.fillRect(p.x, p.y, p.w, p.h);
          if (p.kind === 'court') {
            // Outdoor Terracotta Basketball Court (Pins 5 & 10!)
            const cx = p.x + p.w * 0.5;
            const cy = p.y + p.h * 0.5;
            const cw = p.w - 44;
            const ch = p.h - 44;
            const rx0 = cx - cw * 0.5;
            const ry0 = cy - ch * 0.5;
            ctx.fillStyle = '#a85945';
            ctx.fillRect(rx0, ry0, cw, ch);
            ctx.strokeStyle = 'rgba(246, 244, 238, 0.78)';
            ctx.lineWidth = 2.0;
            ctx.strokeRect(rx0 + 8, ry0 + 8, cw - 16, ch - 16);
            // Half-court line + center circle
            ctx.beginPath();
            ctx.moveTo(rx0 + 8, cy); ctx.lineTo(rx0 + cw - 8, cy);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(cx, cy, Math.min(cw, ch) * 0.13, 0, Math.PI * 2);
            ctx.stroke();
            // North & South 3-point arcs + free-throw keys
            const keyW = Math.min(54, cw * 0.28);
            const keyH = Math.min(44, ch * 0.20);
            ctx.strokeRect(cx - keyW * 0.5, ry0 + 8, keyW, keyH);
            ctx.strokeRect(cx - keyW * 0.5, ry0 + ch - 8 - keyH, keyW, keyH);
            ctx.beginPath();
            ctx.arc(cx, ry0 + 18, Math.min(cw * 0.32, 62), 0.12 * Math.PI, 0.88 * Math.PI);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(cx, ry0 + ch - 18, Math.min(cw * 0.32, 62), 1.12 * Math.PI, 1.88 * Math.PI);
            ctx.stroke();
          } else if (p.kind === 'park') {
            ctx.fillStyle = theme.park;
            ctx.fillRect(p.x + 12, p.y + 12, p.w - 24, p.h - 24);
            if (theme.realistic) {
              // gravel footpath crossing the lawn instead of a cartoon border
              ctx.fillStyle = 'rgba(190, 182, 164, 0.55)';
              ctx.fillRect(p.x + 12, p.y + p.h * 0.5 - 7, p.w - 24, 14);
              ctx.fillRect(p.x + p.w * 0.5 - 7, p.y + 12, 14, p.h - 24);
            } else {
              ctx.strokeStyle = theme.parkAccent;
              ctx.lineWidth = 3;
              ctx.strokeRect(p.x + 22, p.y + 22, p.w - 44, p.h - 44);
            }
          } else {
            ctx.fillStyle = isInk ? '#b9bcba' : theme.curb;
            ctx.fillRect(p.x + 10, p.y + 10, p.w - 20, p.h - 20);
            if (theme.realistic) {
              // concrete paving joints
              ctx.strokeStyle = 'rgba(0, 0, 0, 0.06)';
              ctx.lineWidth = 1;
              ctx.beginPath();
              for (let gx = p.x + 40; gx < p.x + p.w - 10; gx += 40) { ctx.moveTo(gx, p.y + 10); ctx.lineTo(gx, p.y + p.h - 10); }
              for (let gy = p.y + 40; gy < p.y + p.h - 10; gy += 40) { ctx.moveTo(p.x + 10, gy); ctx.lineTo(p.x + p.w - 10, gy); }
              ctx.stroke();
            } else {
              ctx.strokeStyle = isInk ? 'rgba(24, 26, 30, 0.35)' : 'rgba(255, 255, 255, 0.16)';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(p.x + p.w / 2, p.y + p.h / 2, Math.min(p.w, p.h) * 0.34, 0, Math.PI * 2);
              ctx.stroke();
            }
          }
        }
      }

      // 7. Raised Sidewalk Curbs (Clean Rounded Architectural Corners — Pins 9 & 10!)
      for (let i = 0; i < geom.sidewalks.length; i++) {
        const s = geom.sidewalks[i];
        if (s.x + s.w < viewBounds.minX || s.x > viewBounds.maxX || s.y + s.h < viewBounds.minY || s.y > viewBounds.maxY) {
          continue;
        }
        const rad = Math.min(14, s.w * 0.25, s.h * 0.25);
        if (isNotebook) {
          ctx.fillStyle = theme.sidewalk;
          ctx.fillRect(s.x, s.y, s.w, s.h);
          this._sketchRect(ctx, s.x, s.y, s.w, s.h, 'rgba(27, 49, 97, 0.5)', 1.5);
        } else {
          ctx.fillStyle = theme.realistic ? 'rgba(0, 0, 0, 0.14)' : 'rgba(0, 0, 0, 0.25)';
          this._roundRect(ctx, s.x + 3, s.y + 4, s.w, s.h, rad);
          ctx.fill();
          ctx.fillStyle = theme.sidewalk;
          this._roundRect(ctx, s.x, s.y, s.w, s.h, rad);
          ctx.fill();
          ctx.strokeStyle = theme.curb;
          ctx.lineWidth = theme.realistic ? 3.5 : 3;
          this._roundRect(ctx, s.x + 2, s.y + 2, s.w - 4, s.h - 4, Math.max(2, rad - 2));
          ctx.stroke();
        }
      }

      // 7b. Organic Ground Dirt Patches & Scrub
      const dirtPatches = geom.dirtPatches || [];
      if (!isNotebook && dirtPatches.length > 0) {
        ctx.save();
        for (let i = 0; i < dirtPatches.length; i++) {
          const dp = dirtPatches[i];
          if (!this._inBounds(dp.x, dp.y, dp.rx + 20, viewBounds)) continue;
          ctx.save();
          ctx.translate(dp.x, dp.y);
          ctx.rotate(dp.rot || 0);
          if (theme.realistic) {
            if (dp.kind === 'scrub') {
              // small natural shrub with soft shadow
              ctx.fillStyle = theme.shadowColor;
              ctx.beginPath();
              ctx.ellipse(6, 8, dp.rx * 0.36, dp.ry * 0.36, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = theme.desert ? '#7d7550' : theme.snow ? '#6d7a70' : '#4f5c3e';
              ctx.beginPath();
              ctx.ellipse(0, 0, dp.rx * 0.34, dp.ry * 0.34, 0, 0, Math.PI * 2);
              ctx.fill();
            } else {
              ctx.fillStyle = theme.snow ? 'rgba(180, 192, 200, 0.12)' : 'rgba(120, 104, 80, 0.10)';
              ctx.beginPath();
              ctx.ellipse(0, 0, dp.rx, dp.ry, 0, 0, Math.PI * 2);
              ctx.fill();
            }
          } else if (dp.kind === 'scrub') {
            ctx.fillStyle = theme.shadowColor || 'rgba(20, 16, 36, 0.42)';
            ctx.beginPath();
            ctx.ellipse(10, 14, dp.rx * 0.45, dp.ry * 0.45, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = theme.id === 'canyon' ? '#634039' : '#353142';
            ctx.beginPath();
            ctx.ellipse(0, 0, dp.rx * 0.42, dp.ry * 0.42, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = theme.id === 'canyon' ? '#3d2428' : '#252130';
            ctx.lineWidth = 1.6;
            for (let b = -2; b <= 2; b++) {
              ctx.beginPath();
              ctx.moveTo(b * 4, 0);
              ctx.lineTo(b * 6, -9);
              ctx.stroke();
            }
          } else {
            ctx.fillStyle = theme.id === 'canyon' ? 'rgba(235, 168, 122, 0.22)' : 'rgba(255, 232, 210, 0.055)';
            ctx.beginPath();
            ctx.ellipse(0, 0, dp.rx, dp.ry, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
        ctx.restore();
      }

      // 7c. Retro Diner / Motel Parking Lots with Painted White Stall Lines (Image 3!)
      const parkingLots = geom.parkingLots || [];
      for (let i = 0; i < parkingLots.length; i++) {
        const pl = parkingLots[i];
        if (pl.x + pl.w < viewBounds.minX || pl.x > viewBounds.maxX || pl.y + pl.h < viewBounds.minY || pl.y > viewBounds.maxY) continue;
        ctx.save();
        if (!isNotebook) {
          ctx.fillStyle = theme.road;
          ctx.fillRect(pl.x, pl.y, pl.w, pl.h);
          if (theme.realistic) {
            const np = this._getNoisePattern(ctx);
            if (np) {
              ctx.fillStyle = np;
              ctx.fillRect(pl.x, pl.y, pl.w, pl.h);
            }
          }
          ctx.strokeStyle = theme.curb;
          ctx.lineWidth = 3;
          ctx.strokeRect(pl.x, pl.y, pl.w, pl.h);
        } else {
          ctx.strokeStyle = 'rgba(27, 49, 97, 0.45)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(pl.x, pl.y, pl.w, pl.h);
        }
        // Crisp worn white parking stall divider stripes along lower edge!
        ctx.strokeStyle = isNotebook ? 'rgba(27, 49, 97, 0.38)' : 'rgba(245, 242, 230, 0.52)';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([12, 8]);
        for (let sx = pl.x + 28; sx < pl.x + pl.w - 40; sx += 74) {
          ctx.beginPath();
          ctx.moveTo(sx, pl.y + pl.h - 14);
          ctx.lineTo(sx, pl.y + pl.h - 86);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.restore();
      }

      // 7d. Double-Track Wooden-Tie Railroads (Images 1 & 5!)
      const railroads = geom.railroads || [];
      for (let i = 0; i < railroads.length; i++) {
        const rr = railroads[i];
        const minX = Math.min(rr.x1, rr.x2) - 40;
        const maxX = Math.max(rr.x1, rr.x2) + 40;
        const minY = Math.min(rr.y1, rr.y2) - 40;
        const maxY = Math.max(rr.y1, rr.y2) + 40;
        if (maxX < viewBounds.minX || minX > viewBounds.maxX || maxY < viewBounds.minY || minY > viewBounds.maxY) continue;
        this._drawRailroadTrack(ctx, rr, theme, viewBounds);
      }

      // 7e. Wooden Ranch Fences & Chain-Link Perimeter Fences (Images 1, 2, 5!)
      const fences = geom.fences || [];
      for (let i = 0; i < fences.length; i++) {
        const f = fences[i];
        const fMinX = Math.min(f.x1, f.x2) - 20;
        const fMaxX = Math.max(f.x1, f.x2) + 20;
        const fMinY = Math.min(f.y1, f.y2) - 20;
        const fMaxY = Math.max(f.y1, f.y2) + 20;
        if (fMaxX < viewBounds.minX || fMinX > viewBounds.maxX || fMaxY < viewBounds.minY || fMinY > viewBounds.maxY) continue;
        ctx.save();
        // Long cast fence shadow
        ctx.strokeStyle = theme.shadowColor || 'rgba(20, 16, 36, 0.45)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(f.x1 + 14, f.y1 + 22);
        ctx.lineTo(f.x2 + 14, f.y2 + 22);
        ctx.stroke();
        // Fence rail + wooden posts
        ctx.strokeStyle = isNotebook ? theme.inkColor : f.kind === 'wood' ? '#523426' : '#64748b';
        ctx.lineWidth = f.kind === 'wood' ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(f.x1, f.y1);
        ctx.lineTo(f.x2, f.y2);
        ctx.stroke();
        const fLen = Math.hypot(f.x2 - f.x1, f.y2 - f.y1);
        const posts = Math.max(2, Math.floor(fLen / 28));
        ctx.fillStyle = isNotebook ? theme.inkColor : f.kind === 'wood' ? '#3a2218' : '#94a3b8';
        for (let p = 0; p <= posts; p++) {
          const u = p / posts;
          const px = f.x1 + (f.x2 - f.x1) * u;
          const py = f.y1 + (f.y2 - f.y1) * u;
          ctx.fillRect(px - 2.2, py - 2.2, 4.4, 4.4);
        }
        ctx.restore();
      }

      // 7f. Coastal Wooden Harbors (Liman / Marina Boat Launch Docks!)
      const harbors = geom.harbors || [];
      for (let i = 0; i < harbors.length; i++) {
        const hb = harbors[i];
        if (hb.x + hb.w < viewBounds.minX || hb.x > viewBounds.maxX || hb.y + hb.h < viewBounds.minY || hb.y > viewBounds.maxY) {
          continue;
        }
        this._drawHarborDock(ctx, hb, theme, t);
      }

      // 7c. Drive-Through Garage Floor Bays (Glowing Checkered Service Bay!)
      const garages = geom.garages || [];
      for (let i = 0; i < garages.length; i++) {
        const gar = garages[i];
        if (gar.x + gar.w < viewBounds.minX || gar.x > viewBounds.maxX || gar.y + gar.h < viewBounds.minY || gar.y > viewBounds.maxY) {
          continue;
        }
        this._drawGarageFloor(ctx, gar, theme, t);
      }

      // 8. Bounded World Frame
      if (!map.infinite) {
        ctx.strokeStyle = isNotebook ? theme.inkColor : theme.curb;
        ctx.lineWidth = isNotebook ? 5 : 14;
        ctx.strokeRect(7, 7, map.width - 14, map.height - 14);
      }
    }

    _drawRailroadTrack(ctx, rr, theme, viewBounds) {
      const isNotebook = theme.sketchMode === 'notebook';
      const isVert = Math.abs(rr.x2 - rr.x1) < Math.abs(rr.y2 - rr.y1);
      const tracks = rr.double ? [-16, 16] : [0];

      ctx.save();
      // Gravel ballast bed
      if (!isNotebook) {
        ctx.fillStyle = theme.id === 'canyon' ? 'rgba(62, 38, 42, 0.34)' : 'rgba(18, 16, 28, 0.32)';
        const bw = rr.double ? 68 : 36;
        if (isVert) {
          const y0 = Math.max(Math.min(rr.y1, rr.y2), viewBounds.minY);
          const y1 = Math.min(Math.max(rr.y1, rr.y2), viewBounds.maxY);
          ctx.fillRect(rr.x1 - bw * 0.5, y0, bw, y1 - y0);
        } else {
          const x0 = Math.max(Math.min(rr.x1, rr.x2), viewBounds.minX);
          const x1 = Math.min(Math.max(rr.x1, rr.x2), viewBounds.maxX);
          ctx.fillRect(x0, rr.y1 - bw * 0.5, x1 - x0, bw);
        }
      }

      for (let ti = 0; ti < tracks.length; ti++) {
        const off = tracks[ti];
        const tieCol = isNotebook ? 'rgba(27, 49, 97, 0.55)' : theme.id === 'canyon' ? '#4a2b2d' : '#3a2d36';
        const railCol = isNotebook ? theme.inkColor : '#949aa8';

        ctx.strokeStyle = tieCol;
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        if (isVert) {
          const tx = rr.x1 + off;
          const y0 = Math.max(Math.min(rr.y1, rr.y2), Math.floor(viewBounds.minY / 16) * 16);
          const y1 = Math.min(Math.max(rr.y1, rr.y2), viewBounds.maxY);
          for (let y = y0; y <= y1; y += 16) {
            ctx.moveTo(tx - 12, y);
            ctx.lineTo(tx + 12, y);
          }
          ctx.stroke();
          // Twin metallic steel rails
          ctx.strokeStyle = railCol;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(tx - 6.5, y0); ctx.lineTo(tx - 6.5, y1);
          ctx.moveTo(tx + 6.5, y0); ctx.lineTo(tx + 6.5, y1);
          ctx.stroke();
        } else {
          const ty = rr.y1 + off;
          const x0 = Math.max(Math.min(rr.x1, rr.x2), Math.floor(viewBounds.minX / 16) * 16);
          const x1 = Math.min(Math.max(rr.x1, rr.x2), viewBounds.maxX);
          for (let x = x0; x <= x1; x += 16) {
            ctx.moveTo(x, ty - 12);
            ctx.lineTo(x, ty + 12);
          }
          ctx.stroke();
          ctx.strokeStyle = railCol;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(x0, ty - 6.5); ctx.lineTo(x1, ty - 6.5);
          ctx.moveTo(x0, ty + 6.5); ctx.lineTo(x1, ty + 6.5);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Signature Hard-Edged Circular Streetlight Pools (Images 1, 3 & 5!)
    _drawStreetlightPools(ctx, streetlights, theme, viewBounds) {
      if (!streetlights || streetlights.length === 0) return;
      const isNotebook = theme.sketchMode === 'notebook';
      const poolCol = theme.lightPool || 'rgba(246, 232, 176, 0.78)';
      const shadowCol = theme.shadowColor || 'rgba(18, 14, 32, 0.56)';

      ctx.save();
      for (let i = 0; i < streetlights.length; i++) {
        const sl = streetlights[i];
        const r = sl.r || 98;
        if (!this._inBounds(sl.x, sl.y, r + 40, viewBounds)) continue;

        if (theme.realistic) {
          // Real darkness-mask lighting handles bright pools at dusk/night; here only cast the clean pole shadow!
          ctx.strokeStyle = shadowCol;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(sl.x, sl.y);
          ctx.lineTo(sl.x + (sl.height || 74) * ISO.SHADOW_WX * 0.9, sl.y + (sl.height || 74) * ISO.SHADOW_WY * 0.9);
          ctx.stroke();
          continue;
        }

        // Crisp hard-edged circular pool of warm golden/cream streetlamp light!
        ctx.fillStyle = poolCol;
        ctx.beginPath();
        ctx.arc(sl.x, sl.y, r, 0, Math.PI * 2);
        ctx.fill();

        if (!isNotebook) {
          // Subtle brighter warm center bulb reflection on pavement
          ctx.fillStyle = 'rgba(255, 250, 224, 0.25)';
          ctx.beginPath();
          ctx.arc(sl.x, sl.y, r * 0.45, 0, Math.PI * 2);
          ctx.fill();

          // Sharp dark lamp-pole cast shadow slicing across the bright light pool (EXACT Image 3 detail!)
          ctx.strokeStyle = shadowCol;
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.moveTo(sl.x, sl.y);
          ctx.lineTo(sl.x + (sl.height || 74) * ISO.SHADOW_WX * 0.9, sl.y + (sl.height || 74) * ISO.SHADOW_WY * 0.9);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    _drawRealisticRoadMarkings(ctx, roadRects, theme, vb) {
      // Classic clean minimal road markings: subtle asphalt grain + crisp dashed centerline + clean cleared intersections!
      const padVb = 220;
      const vis = [];
      for (let i = 0; i < roadRects.length; i++) {
        const r = roadRects[i];
        if (r.x + r.w < vb.minX - padVb || r.x > vb.maxX + padVb || r.y + r.h < vb.minY - padVb || r.y > vb.maxY + padVb) continue;
        vis.push(r);
      }
      const hs = vis.filter((r) => r.orient === 'h' && !r.isHub && !r.isAlley);
      const vs = vis.filter((r) => r.orient !== 'h' && !r.isHub && !r.isAlley);
      const np = this._getNoisePattern(ctx);

      ctx.save();
      // Subtle asphalt grain
      if (np) {
        ctx.fillStyle = np;
        for (let i = 0; i < vis.length; i++) ctx.fillRect(vis[i].x, vis[i].y, vis[i].w, vis[i].h);
      }

      // Classic crisp dashed centerline aligned to world grid so chunk joins stay seamless
      ctx.strokeStyle = theme.roadLine || 'rgba(238, 238, 232, 0.72)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([20, 20]);
      for (let i = 0; i < vis.length; i++) {
        const r = vis[i];
        if (r.isHub) continue;
        ctx.beginPath();
        if (r.orient === 'h') {
          const my = r.cy || r.y + r.h * 0.5;
          const sx = Math.floor(r.x / 40) * 40;
          ctx.moveTo(sx + 12, my);
          ctx.lineTo(r.x + r.w - 12, my);
        } else {
          const mx = r.cx || r.x + r.w * 0.5;
          const sy = Math.floor(r.y / 40) * 40;
          ctx.moveTo(mx, sy + 12);
          ctx.lineTo(mx, r.y + r.h - 12);
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Cleanly clear intersection hubs so dashed centerlines never overlap inside intersections
      for (let a = 0; a < hs.length; a++) {
        const h = hs[a];
        for (let b = 0; b < vs.length; b++) {
          const v = vs[b];
          const ix0 = Math.max(h.x, v.x);
          const ix1 = Math.min(h.x + h.w, v.x + v.w);
          const iy0 = Math.max(h.y, v.y);
          const iy1 = Math.min(h.y + h.h, v.y + v.h);
          if (ix1 - ix0 < 40 || iy1 - iy0 < 40) continue;
          ctx.fillStyle = theme.road;
          ctx.fillRect(ix0, iy0, ix1 - ix0, iy1 - iy0);
          if (np) {
            ctx.fillStyle = np;
            ctx.fillRect(ix0, iy0, ix1 - ix0, iy1 - iy0);
          }
        }
      }
      ctx.restore();
    }

    _drawHarborDock(ctx, hb, theme, t) {
      const isNotebook = theme.sketchMode === 'notebook';
      const horiz = hb.waterDir === 'e' || hb.waterDir === 'w';
      const time = t || 0;
      const woodMain = isNotebook ? '#e8d8c2' : '#856243';
      const woodDark = isNotebook ? '#cbd5e1' : '#583e27';
      const woodLine = isNotebook ? theme.inkColor : '#382517';

      ctx.save();
      // 1. Deep shaded marina basin water + gentle harbor ripples
      const quayW = 92;
      const basinX = hb.waterDir === 'e' ? hb.x + quayW - 4 : hb.x;
      const basinW = horiz ? hb.w - quayW + 4 : hb.w;
      const basinY = hb.waterDir === 's' ? hb.y + quayW - 4 : hb.y;
      const basinH = horiz ? hb.h : hb.h - quayW + 4;

      ctx.fillStyle = isNotebook ? 'rgba(14, 165, 233, 0.20)' : 'rgba(11, 28, 40, 0.78)';
      ctx.fillRect(basinX, basinY, basinW, basinH);

      ctx.strokeStyle = isNotebook ? 'rgba(3, 105, 161, 0.24)' : 'rgba(165, 215, 232, 0.16)';
      ctx.lineWidth = 1.3;
      for (let w = 0; w < 6; w++) {
        const waveShift = Math.sin(time * 2.1 + w * 1.4) * 6;
        ctx.beginPath();
        const wy = hb.y + 24 + w * 38;
        ctx.moveTo(basinX + 18 + waveShift, wy);
        ctx.lineTo(basinX + basinW - 18 + waveShift, wy);
        ctx.stroke();
      }

      // 2. Wide Realistic Concrete Harbor Quay Apron (92px deep on land side!)
      const quayX = hb.waterDir === 'e' ? hb.x : hb.waterDir === 'w' ? hb.x + hb.w - quayW : hb.x;
      const quayY = hb.waterDir === 's' ? hb.y : hb.waterDir === 'n' ? hb.y + hb.h - quayW : hb.y;
      const qW = horiz ? quayW : hb.w;
      const qH = horiz ? hb.h : quayW;
      ctx.fillStyle = isNotebook ? '#f1f5f9' : '#7a7b79';
      ctx.fillRect(quayX, quayY, qW, qH);
      // Concrete slab expansion joints
      ctx.strokeStyle = isNotebook ? 'rgba(27,49,97,0.16)' : 'rgba(30, 32, 36, 0.26)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(quayX, quayY, qW, qH);
      ctx.beginPath();
      for (let sy = quayY + 40; sy < quayY + qH; sy += 40) {
        ctx.moveTo(quayX, sy); ctx.lineTo(quayX + qW, sy);
      }
      ctx.moveTo(quayX + qW * 0.5, quayY); ctx.lineTo(quayX + qW * 0.5, quayY + qH);
      ctx.stroke();

      // Painted parking bay markings on concrete quay where cars park!
      ctx.strokeStyle = isNotebook ? 'rgba(27,49,97,0.35)' : 'rgba(235, 234, 226, 0.45)';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(hb.landX - 24, hb.landY - 16, 48, 32);

      // Yellow-black harbor quay edge safety curbing
      ctx.fillStyle = isNotebook ? '#1b3161' : '#d4a13b';
      if (hb.waterDir === 'e') ctx.fillRect(quayX + qW - 5, quayY + 2, 5, qH - 4);
      else if (hb.waterDir === 'w') ctx.fillRect(quayX, quayY + 2, 5, qH - 4);
      else if (hb.waterDir === 's') ctx.fillRect(quayX + 2, quayY + qH - 5, qW - 4, 5);
      else ctx.fillRect(quayX + 2, quayY, qW - 4, 5);

      // Harbor Master Office / Boathouse on North Quay Corner + Cargo Crates on South Quay Corner
      const bhX = quayX + 10;
      const bhY = quayY + 10;
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.fillRect(bhX + 5, bhY + 6, 56, 38);
      ctx.fillStyle = isNotebook ? '#ffffff' : '#5e6b78';
      ctx.fillRect(bhX, bhY, 56, 38);
      ctx.strokeStyle = isNotebook ? theme.inkColor : '#2d3744';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(bhX, bhY, 56, 38);
      ctx.fillStyle = isNotebook ? '#dbeafe' : 'rgba(255, 224, 150, 0.72)';
      ctx.fillRect(bhX + 8, bhY + 32, 16, 4);
      ctx.fillRect(bhX + 32, bhY + 32, 16, 4);
      ctx.fillStyle = isNotebook ? theme.inkColor : '#e8eef5';
      ctx.font = '800 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('LİMAN', bhX + 28, bhY + 17);

      // Cargo crates & coiled rope on South Quay Corner
      const crX = quayX + 12;
      const crY = quayY + qH - 36;
      ctx.fillStyle = isNotebook ? '#e2e8f0' : '#7b5a3c';
      ctx.fillRect(crX, crY, 20, 20);
      ctx.fillStyle = isNotebook ? '#cbd5e1' : '#355c7d';
      ctx.fillRect(crX + 24, crY + 4, 24, 16);
      ctx.strokeStyle = woodLine;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(crX, crY, 20, 20);
      ctx.strokeRect(crX + 24, crY + 4, 24, 16);

      // 3. Four Long Weathered Timber Marina Finger Piers creating 3 Full Boat Slips!
      const pierW = 18;
      const pierLen = basinW - 6;
      const pierStartX = hb.waterDir === 'e' ? quayX + qW - 4 : hb.x + 6;
      const drawPierArm = (px, py, pw, ph, beaconCol) => {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
        ctx.fillRect(px + 5, py + 6, pw, ph);
        ctx.fillStyle = woodMain;
        ctx.fillRect(px, py, pw, ph);
        ctx.fillStyle = woodDark;
        ctx.fillRect(px, py, pw, 2.5);
        ctx.fillRect(px, py + ph - 2.5, pw, 2.5);
        ctx.strokeStyle = woodLine;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(px, py, pw, ph);
        ctx.strokeStyle = isNotebook ? 'rgba(27,49,97,0.28)' : 'rgba(35, 22, 12, 0.45)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        for (let x = px + 9; x < px + pw; x += 9) { ctx.moveTo(x, py + 2); ctx.lineTo(x, py + ph - 2); }
        ctx.stroke();

        // Timber pilings, iron bollards & black tire fenders
        for (let k = 0; k < 5; k++) {
          const bx = px + pw * ((k + 0.45) / 5);
          const by = py + ph * 0.5;
          ctx.fillStyle = '#2d2620';
          ctx.beginPath(); ctx.arc(bx, by, 3.8, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#94a3b8';
          ctx.beginPath(); ctx.arc(bx - 0.8, by - 0.8, 1.5, 0, Math.PI * 2); ctx.fill();
          if (k === 1 || k === 3) {
            ctx.fillStyle = '#181a1f';
            ctx.fillRect(bx - 5, py + ph - 1.5, 10, 4);
            ctx.fillRect(bx - 5, py - 2.5, 10, 4);
          }
        }
        // Maritime navigation beacon light on outer pier tip!
        if (beaconCol) {
          const blink = 0.55 + 0.45 * Math.sin(time * 4.5 + py * 0.05);
          const tipX = hb.waterDir === 'e' ? px + pw - 5 : px + 5;
          ctx.fillStyle = beaconCol;
          ctx.globalAlpha = blink;
          ctx.beginPath(); ctx.arc(tipX, py + ph * 0.5, 4.2, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1;
        }
      };

      // 4 horizontal pier fingers: Top outer, Center-North (runner's pier!), Center-South, Bottom outer
      const pYs = [hb.y + 4, hb.cy - 54, hb.cy + 36, hb.y + hb.h - pierW - 4];
      drawPierArm(pierStartX, pYs[0], pierLen, pierW, '#ef4444');
      drawPierArm(pierStartX, pYs[1], pierLen, pierW, '#fde68a');
      drawPierArm(pierStartX, pYs[2], pierLen, pierW, '#fde68a');
      drawPierArm(pierStartX, pYs[3], pierLen, pierW, '#22c55e');

      // Helper to draw realistic moored boats waiting in the marina slips!
      const drawMooredBoat = (bx, by, ang, len, wid, hullCol, deckCol, isYacht, pierTopY, pierBotY) => {
        const bob = Math.sin(time * 2.5 + bx * 0.02 + by * 0.03) * 2.0;
        const my = by + bob;
        // Taut mooring ropes to adjacent piers
        ctx.strokeStyle = isNotebook ? theme.inkColor : 'rgba(218, 202, 168, 0.7)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(bx - len * 0.25, my - wid * 0.4); ctx.lineTo(bx - len * 0.35, pierTopY);
        ctx.moveTo(bx + len * 0.25, my + wid * 0.4); ctx.lineTo(bx + len * 0.32, pierBotY);
        ctx.stroke();

        ctx.save();
        ctx.translate(bx, my);
        ctx.rotate(ang);
        const hl = len * 0.5;
        const hw = wid * 0.5;
        // Water shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
        ctx.beginPath();
        ctx.moveTo(hl + 2, 3); ctx.quadraticCurveTo(hl * 0.35, hw + 4, -hl, hw + 2);
        ctx.lineTo(-hl, -hw + 2); ctx.quadraticCurveTo(hl * 0.35, -hw + 1, hl + 2, 3);
        ctx.closePath();
        ctx.fill();
        // Hull
        ctx.fillStyle = isNotebook ? '#ffffff' : hullCol;
        ctx.beginPath();
        ctx.moveTo(hl, 0); ctx.quadraticCurveTo(hl * 0.38, hw, -hl, hw * 0.85);
        ctx.lineTo(-hl, -hw * 0.85); ctx.quadraticCurveTo(hl * 0.38, -hw, hl, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = isNotebook ? theme.inkColor : '#243040';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        // Deck & cabin / cockpit
        ctx.fillStyle = isNotebook ? '#1b3161' : deckCol;
        ctx.beginPath();
        ctx.moveTo(hl * 0.72, 0); ctx.quadraticCurveTo(hl * 0.28, hw * 0.62, -hl * 0.65, hw * 0.62);
        ctx.lineTo(-hl * 0.65, -hw * 0.62); ctx.quadraticCurveTo(hl * 0.28, -hw * 0.62, hl * 0.72, 0);
        ctx.closePath();
        ctx.fill();
        if (isYacht) {
          // Cabin cruiser white saloon roof + tinted front glass
          ctx.fillStyle = isNotebook ? '#e2e8f0' : '#f1f5f9';
          ctx.fillRect(-hl * 0.45, -hw * 0.52, hl * 0.75, hw * 1.04);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(hl * 0.22, -hw * 0.46, 5, hw * 0.92);
        } else {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(-hl * 0.5, -hw * 0.48, hl * 0.62, hw * 0.96);
          ctx.fillStyle = '#93c5fd';
          ctx.beginPath();
          ctx.moveTo(hl * 0.22, -hw * 0.52); ctx.lineTo(hl * 0.38, 0); ctx.lineTo(hl * 0.22, hw * 0.52);
          ctx.lineTo(hl * 0.08, hw * 0.42); ctx.lineTo(hl * 0.2, 0); ctx.lineTo(hl * 0.08, -hw * 0.42);
          ctx.closePath();
          ctx.fill();
        }
        // Outboard engine
        ctx.fillStyle = '#181c24';
        ctx.fillRect(-hl - 4, -3.5, 5, 7);
        ctx.restore();
      };

      const boatAngle = hb.waterDir === 'e' ? 0 : hb.waterDir === 'w' ? Math.PI : hb.waterDir === 's' ? Math.PI * 0.5 : -Math.PI * 0.5;
      const slipMidX = pierStartX + pierLen * 0.52;

      // North Slip: Waiting White Cabin Cruiser Yacht (always moored in harbor!)
      drawMooredBoat(slipMidX + 8, (pYs[0] + pierW + pYs[1]) * 0.5, boatAngle, 64, 24, '#edeff2', '#3b5875', true, pYs[0] + pierW - 4, pYs[1] + 4);

      // Center Main Launch Slip: Player's Speedboat (waiting whenever not currently out at sea!)
      if (!hb.boatTaken) {
        drawMooredBoat(slipMidX + 18, hb.cy, boatAngle, 54, 22, '#e6e8ec', '#254361', false, pYs[1] + pierW - 4, pYs[2] + 4);
      }

      // South Slip: Waiting Red-Stripe Sport Boat + Compact Harbor Utility Boat!
      drawMooredBoat(slipMidX - 18, (pYs[2] + pierW + pYs[3]) * 0.5, boatAngle, 48, 20, '#e5e2da', '#9c362e', false, pYs[2] + pierW - 4, pYs[3] + 4);
      drawMooredBoat(slipMidX + 46, (pYs[2] + pierW + pYs[3]) * 0.5 + 2, boatAngle, 38, 17, '#d8dde3', '#2e647a', false, pYs[2] + pierW - 4, pYs[3] + 4);

      // 4. Red/white lifebuoy ring on the runner's main pier + illuminated LİMAN pier badge
      const lx = pierStartX + pierLen * 0.68;
      const ly = pYs[1] + pierW * 0.5;
      ctx.strokeStyle = '#d6453a';
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(lx, ly, 6, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#f8fafc';
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.save();
      ctx.translate(pierStartX + pierLen * 0.36, pYs[2] + pierW * 0.5);
      ctx.fillStyle = isNotebook ? '#ffffff' : '#1b2029';
      this._roundRect(ctx, -28, -8.5, 56, 17, 3.5);
      ctx.fill();
      ctx.strokeStyle = isNotebook ? theme.inkColor : '#6ea8c9';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = isNotebook ? theme.inkColor : '#e6f4fb';
      ctx.font = '800 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('LİMAN', 0, 0.5);
      ctx.restore();

      ctx.restore();
    }

    _drawGarageFloor(ctx, gar, theme, t) {
      const isNotebook = theme.sketchMode === 'notebook';
      const pulse = 0.5 + 0.5 * Math.sin((t || 0) * 6);
      ctx.save();
      if (theme.realistic) {
        // Clean concrete service bay + painted white bay outline
        ctx.fillStyle = 'rgba(150, 150, 144, 0.55)';
        ctx.fillRect(gar.x + 6, gar.y + 6, gar.w - 12, gar.h - 12);
        ctx.strokeStyle = 'rgba(236, 236, 230, 0.7)';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(gar.x + 10, gar.y + 10, gar.w - 20, gar.h - 20);
        ctx.restore();
        return;
      }
      // Subtle amber/emerald glowing bay pad on asphalt
      ctx.fillStyle = isNotebook
        ? `rgba(16, 185, 129, ${0.14 + pulse * 0.08})`
        : `rgba(255, 190, 11, ${0.14 + pulse * 0.1})`;
      ctx.fillRect(gar.x + 6, gar.y + 6, gar.w - 12, gar.h - 12);

      // High-visibility workshop entrance chevrons!
      ctx.strokeStyle = isNotebook ? '#059669' : `rgba(255, 200, 35, ${0.55 + pulse * 0.4})`;
      ctx.lineWidth = 3.5;
      ctx.strokeRect(gar.x + 8, gar.y + 8, gar.w - 16, gar.h - 16);
      ctx.restore();
    }

    _drawSkidsAndScorches(ctx, game, theme, viewBounds) {
      const isNotebook = theme.sketchMode === 'notebook';
      for (let i = 0; i < game.scorches.length; i++) {
        const sc = game.scorches[i];
        if (!this._inBounds(sc.x, sc.y, 45, viewBounds)) continue;
        ctx.save();
        ctx.globalAlpha = sc.alpha;
        const grad = ctx.createRadialGradient(sc.x, sc.y, 4, sc.x, sc.y, sc.r);
        grad.addColorStop(0, isNotebook ? 'rgba(35, 42, 62, 0.45)' : 'rgba(10, 10, 12, 0.85)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sc.x, sc.y, sc.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (let i = 0; i < game.skidMarks.length; i++) {
        const sk = game.skidMarks[i];
        if (!this._inBounds(sk.x, sk.y, 20, viewBounds)) continue;
        ctx.save();
        ctx.translate(sk.x, sk.y);
        ctx.rotate(sk.angle);
        ctx.fillStyle = isNotebook
          ? `rgba(45, 58, 86, ${sk.alpha * 0.42})`
          : `rgba(12, 14, 18, ${sk.alpha * 0.45})`;
        ctx.fillRect(-5, -2.2, 10, 4.4);
        ctx.restore();
      }
    }

    _drawObjectives(ctx, game, map, theme) {
      const t = game.elapsed;
      const isNotebook = theme.sketchMode === 'notebook';

      for (let i = 0; i < map.checkpoints.length; i++) {
        const cp = map.checkpoints[i];
        if (cp.collected) continue;

        const pulse = 0.5 + 0.5 * Math.sin(t * 4.5 + cp.pulse);
        ctx.save();
        ctx.translate(cp.x, cp.y);

        ctx.strokeStyle = isNotebook
          ? `rgba(218, 120, 0, ${0.45 + pulse * 0.45})`
          : `rgba(255, 190, 11, ${0.32 + pulse * 0.55})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, cp.radius + pulse * 12, 0, Math.PI * 2);
        ctx.stroke();

        const grad = ctx.createRadialGradient(0, 0, 6, 0, 0, cp.radius);
        grad.addColorStop(0, 'rgba(255, 205, 45, 0.58)');
        grad.addColorStop(1, 'rgba(255, 174, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, cp.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.rotate(t * 2.1);
        ctx.fillStyle = '#ffbe0b';
        ctx.strokeStyle = isNotebook ? theme.inkColor : '#ffffff';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, -15);
        ctx.lineTo(15, 0);
        ctx.lineTo(0, 15);
        ctx.lineTo(-15, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      if (game.escapeUnlocked && map.escapeZone) {
        const ez = map.escapeZone;
        const cx = ez.x + ez.w / 2;
        const cy = ez.y + ez.h / 2;
        const pulse = 0.5 + 0.5 * Math.sin(t * 6);

        ctx.save();
        ctx.fillStyle = `rgba(0, 210, 105, ${0.22 + pulse * 0.16})`;
        ctx.strokeStyle = isNotebook ? '#0e7c42' : '#00e676';
        ctx.lineWidth = 4;
        ctx.fillRect(ez.x, ez.y, ez.w, ez.h);
        ctx.strokeRect(ez.x, ez.y, ez.w, ez.h);

        ctx.strokeStyle = isNotebook ? '#0e7c42' : `rgba(210, 255, 230, ${0.55 + pulse * 0.4})`;
        ctx.lineWidth = 4;
        for (let k = -1; k <= 1; k++) {
          const offset = ((t * 45) % 28) - 14;
          ctx.beginPath();
          ctx.moveTo(cx - 24, cy + k * 26 + offset);
          ctx.lineTo(cx, cy + k * 26 - 12 + offset);
          ctx.lineTo(cx + 24, cy + k * 26 + offset);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    _drawAerialHazards(ctx, hazards, t, theme) {
      const isNotebook = theme.sketchMode === 'notebook';
      for (let i = 0; i < hazards.length; i++) {
        const h = hazards[i];
        if (!h.alive) continue;

        ctx.save();
        ctx.translate(h.x, h.y);

        if (h.state === 'telegraph') {
          const prog = 1 - h.telegraph / h.maxTelegraph;
          const flash = 0.5 + 0.5 * Math.sin(t * 26);

          ctx.fillStyle = `rgba(255, 23, 68, ${0.14 + prog * 0.22})`;
          ctx.beginPath();
          ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = flash > 0.5 ? '#ff3358' : '#ff9100';
          ctx.lineWidth = 3;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.strokeStyle = isNotebook ? theme.inkColor : '#ffffff';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(0, 0, h.radius * (1 - prog * 0.88), 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-10, 0);
          ctx.lineTo(10, 0);
          ctx.moveTo(0, -10);
          ctx.lineTo(0, 10);
          ctx.stroke();
        } else if (h.kind === 'spikes') {
          const pulse = 0.5 + 0.5 * Math.sin(t * 10);
          ctx.fillStyle = 'rgba(255, 51, 88, 0.18)';
          ctx.beginPath();
          ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = `rgba(255, 65, 90, ${0.55 + pulse * 0.4})`;
          ctx.lineWidth = 2.5;
          ctx.stroke();

          ctx.fillStyle = isNotebook ? theme.inkColor : '#cbd5e1';
          ctx.fillRect(-26, -7, 52, 14);
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(-24, -4, 48, 8);
          ctx.fillStyle = '#ff3358';
          for (let s = -20; s <= 20; s += 8) {
            ctx.beginPath();
            ctx.moveTo(s, -9);
            ctx.lineTo(s + 3, 0);
            ctx.lineTo(s - 3, 0);
            ctx.closePath();
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(s, 9);
            ctx.lineTo(s + 3, 0);
            ctx.lineTo(s - 3, 0);
            ctx.closePath();
            ctx.fill();
          }
        } else if (h.kind === 'emp') {
          const alpha = TK.clamp(h.activeTimer / 0.35, 0, 1);
          ctx.strokeStyle = `rgba(0, 200, 255, ${alpha})`;
          ctx.lineWidth = 8 * alpha;
          ctx.beginPath();
          ctx.arc(0, 0, h.radius * (1.25 - alpha * 0.35), 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = `rgba(0, 200, 255, ${alpha * 0.3})`;
          ctx.beginPath();
          ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    _drawHeliGroundSpot(ctx, h, player, theme, t) {
      const isNotebook = theme.sketchMode === 'notebook';
      const spotting = h.isSpotting;
      const spotColor = spotting
        ? '255, 56, 86'
        : isNotebook
        ? '255, 224, 30'
        : '255, 244, 185';

      // Helicopter Ground Shadow
      ctx.save();
      ctx.translate(h.x + 28, h.y + 34);
      ctx.rotate(h.angle);
      ctx.fillStyle = isNotebook ? 'rgba(27, 49, 97, 0.14)' : 'rgba(0, 0, 0, 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 28, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-44, -2.5, 26, 5);
      ctx.restore();

      // Ground Searchlight Ellipse
      ctx.save();
      const spotGrad = ctx.createRadialGradient(h.lightX, h.lightY, 10, h.lightX, h.lightY, h.lightRadius);
      spotGrad.addColorStop(0, `rgba(${spotColor}, ${spotting ? 0.44 : isNotebook ? 0.36 : 0.32})`);
      spotGrad.addColorStop(0.75, `rgba(${spotColor}, ${spotting ? 0.22 : 0.16})`);
      spotGrad.addColorStop(1, `rgba(${spotColor}, 0)`);
      ctx.fillStyle = spotGrad;
      ctx.beginPath();
      ctx.arc(h.lightX, h.lightY, h.lightRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = spotting
        ? 'rgba(255, 40, 75, 0.85)'
        : isNotebook
        ? 'rgba(210, 160, 0, 0.65)'
        : 'rgba(255, 244, 185, 0.48)';
      ctx.lineWidth = spotting ? 3 : 2;
      ctx.beginPath();
      ctx.arc(h.lightX, h.lightY, h.lightRadius, 0, Math.PI * 2);
      ctx.stroke();

      if (h.lockProgress > 0.02) {
        ctx.strokeStyle = '#ff1744';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(h.lightX, h.lightY, h.lightRadius + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * h.lockProgress);
        ctx.stroke();
        if (player && spotting) {
          ctx.strokeStyle = 'rgba(255, 23, 68, 0.88)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(player.x, player.y, 28 + Math.sin(t * 20) * 3, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    _drawPlayerHeadlightGround(ctx, p, theme) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      // Twin crisp angled headlight cones (Image 3 signature look!)
      const beamAlpha = theme.nightAlpha > 0.1 ? 0.42 : 0.22;
      const drawBeam = (ly, spreadY) => {
        const grad = ctx.createLinearGradient(16, ly, 168, ly);
        grad.addColorStop(0, `rgba(255, 246, 206, ${beamAlpha})`);
        grad.addColorStop(0.75, `rgba(255, 238, 185, ${beamAlpha * 0.45})`);
        grad.addColorStop(1, 'rgba(255, 238, 185, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(16, ly - 3);
        ctx.lineTo(168, ly + spreadY - 26);
        ctx.lineTo(168, ly + spreadY + 26);
        ctx.lineTo(16, ly + 3);
        ctx.closePath();
        ctx.fill();
      };
      if (p.isMoto) {
        drawBeam(0, 0);
      } else {
        drawBeam(-7, -14);
        drawBeam(7, 14);
      }
      ctx.restore();
    }

    // =========================================================
    // PASS 2: TRUE 2-WALL 3/4 ISOMETRIC ARCHITECTURAL BUILDINGS & DINERS!
    // =========================================================
    _draw3DBuilding(ctx, b, cam, player, theme, t) {
      if (b.invisibleWall) return;
      const isNotebook = theme.sketchMode === 'notebook';
      const isInk = theme.sketchMode === 'ink';
      const arch = b.arch || 'apartment';

      // Dead-end closed-street concrete roadblock barrier with crisp red/white stripes!
      if (b.kind === 'barrier') {
        const bh = 18;
        const nw = this._proj(b.x, b.y, 0, cam);
        const ne = this._proj(b.x + b.w, b.y, 0, cam);
        const se = this._proj(b.x + b.w, b.y + b.h, 0, cam);
        const sw = this._proj(b.x, b.y + b.h, 0, cam);
        const nwT = { x: nw.x, y: nw.y - bh };
        const neT = { x: ne.x, y: ne.y - bh };
        const seT = { x: se.x, y: se.y - bh };
        const swT = { x: sw.x, y: sw.y - bh };
        ctx.save();
        ctx.fillStyle = isNotebook ? '#e2e8f0' : '#8b8e94';
        ctx.beginPath();
        ctx.moveTo(nw.x, nw.y); ctx.lineTo(sw.x, sw.y); ctx.lineTo(swT.x, swT.y); ctx.lineTo(nwT.x, nwT.y);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = isNotebook ? '#cbd5e1' : '#656870';
        ctx.beginPath();
        ctx.moveTo(sw.x, sw.y); ctx.lineTo(se.x, se.y); ctx.lineTo(seT.x, seT.y); ctx.lineTo(swT.x, swT.y);
        ctx.closePath();
        ctx.fill();
        ctx.save();
        ctx.transform((neT.x - nwT.x) / b.w, (neT.y - nwT.y) / b.w, (swT.x - nwT.x) / b.h, (swT.y - nwT.y) / b.h, nwT.x, nwT.y);
        ctx.fillStyle = isNotebook ? '#ffffff' : '#d6d4ce';
        ctx.fillRect(0, 0, b.w, b.h);
        ctx.fillStyle = isNotebook ? '#1b3161' : '#b83a32';
        const horiz = b.w >= b.h;
        const span = horiz ? b.w : b.h;
        for (let s = 0; s < span; s += 26) {
          if (horiz) ctx.fillRect(s, 0, 13, b.h);
          else ctx.fillRect(0, s, b.w, 13);
        }
        ctx.strokeStyle = isNotebook ? theme.inkColor : 'rgba(20, 22, 28, 0.35)';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(0, 0, b.w, b.h);
        ctx.restore();
        ctx.restore();
        return;
      }

      const hScale = arch === 'container' ? 0.88 : arch === 'chalet' ? 1.15 : arch === 'diner' || arch === 'gas' ? 1.05 : 1.48;
      const h3d = Math.round(b.height * hScale);

      // Project all 4 footprint corners (z = 0) & 4 rooftop corners (z = h3d) into 3/4 Isometric Space!
      const nw = this._proj(b.x, b.y, 0, cam);
      const ne = this._proj(b.x + b.w, b.y, 0, cam);
      const se = this._proj(b.x + b.w, b.y + b.h, 0, cam);
      const sw = this._proj(b.x, b.y + b.h, 0, cam);

      const nwT = { x: nw.x, y: nw.y - h3d };
      const neT = { x: ne.x, y: ne.y - h3d };
      const seT = { x: se.x, y: se.y - h3d };
      const swT = { x: sw.x, y: sw.y - h3d };

      // Smart occlusion fade when player drives directly behind a tall building's roof!
      let alpha = 1;
      if (player) {
        const pPt = this._proj(player.x, player.y, 0, cam);
        const bCenter = this._proj(b.x + b.w * 0.5, b.y + b.h * 0.5, 0, cam);
        const minX = Math.min(nw.x, ne.x, se.x, sw.x) - 18;
        const maxX = Math.max(nw.x, ne.x, se.x, sw.x) + 18;
        const minY = Math.min(nwT.y, neT.y, seT.y, swT.y) - 18;
        const maxY = Math.max(nw.y, ne.y, se.y, sw.y) + 10;
        if (pPt.depth < bCenter.depth && pPt.x >= minX && pPt.x <= maxX && pPt.y >= minY && pPt.y <= maxY) {
          alpha = 0.42;
        }
      }

      ctx.save();
      ctx.globalAlpha = alpha;

      // 1. LONG DRAMATIC LOW-SUN DIRECTIONAL CAST SHADOW (Images 1, 3 & 5!)
      const shDx = h3d * ISO.SHADOW_WX;
      const shDy = h3d * ISO.SHADOW_WY;
      const neS = this._proj(b.x + b.w + shDx, b.y + shDy, 0, cam);
      const seS = this._proj(b.x + b.w + shDx, b.y + b.h + shDy, 0, cam);
      const swS = this._proj(b.x + shDx, b.y + b.h + shDy, 0, cam);

      ctx.fillStyle = theme.shadowColor || (isNotebook ? 'rgba(27, 49, 97, 0.14)' : 'rgba(14, 12, 28, 0.52)');
      ctx.beginPath();
      ctx.moveTo(ne.x, ne.y);
      ctx.lineTo(neS.x, neS.y);
      ctx.lineTo(seS.x, seS.y);
      ctx.lineTo(swS.x, swS.y);
      ctx.lineTo(sw.x, sw.y);
      ctx.lineTo(se.x, se.y);
      ctx.closePath();
      ctx.fill();

      // Helper to render any facade archetype cleanly into [0..wallLen] x [-h3d..0]!
      const drawWallFacade = (wallLen, isShaded) => {
        if (arch === 'diner' || arch === 'gas') {
          this._drawDinerFacade(ctx, b, 0, 0, 0, -h3d, wallLen, h3d, theme, isNotebook, isShaded);
        } else if (arch === 'container') {
          this._drawContainerFacade(ctx, b, 0, 0, 0, -h3d, wallLen, h3d);
        } else if (arch === 'mesa') {
          this._drawMesaFacade(ctx, b, 0, 0, 0, -h3d, wallLen, h3d, isNotebook);
        } else if (arch === 'chalet') {
          this._drawChaletFacade(ctx, b, 0, 0, 0, -h3d, wallLen, h3d, isNotebook);
        } else if (arch === 'grandstand') {
          this._drawGrandstandFacade(ctx, b, 0, 0, 0, -h3d, wallLen, h3d);
        } else if (arch === 'resort') {
          this._drawResortFacade(ctx, b, 0, 0, 0, -h3d, wallLen, h3d, isNotebook);
        } else if (arch === 'glass') {
          this._drawGlassSkyscraperFacade(ctx, b, 0, 0, 0, -h3d, wallLen, h3d, theme, isNotebook, isInk);
        } else if (arch === 'brick') {
          this._drawBrickFacade(ctx, b, 0, 0, 0, -h3d, wallLen, h3d, theme, isNotebook, isInk);
        } else {
          this._drawApartmentFacade(ctx, b, 0, 0, 0, -h3d, wallLen, h3d, theme, isNotebook, isInk);
        }

        // Pin 9 Modern Architectural Balcony Warm Orange Accents
        if (!isNotebook && b.roofStyle === 'modern' && h3d >= 34 && wallLen >= 46) {
          ctx.fillStyle = 'rgba(218, 122, 54, 0.85)';
          for (let fy = -26; fy > -h3d + 12; fy -= 16) {
            ctx.fillRect(wallLen * 0.16, fy, 10, 9);
            if (wallLen >= 74) ctx.fillRect(wallLen * 0.72, fy, 10, 9);
          }
        }

        // Pins 5, 6, 9, 10 Street-Level Retail Shopfront Awnings + Warm Lit Ground Glass
        if (!isNotebook && b.hasAwning && h3d >= 26 && wallLen >= 44 && arch !== 'diner' && arch !== 'gas' && arch !== 'container') {
          ctx.fillStyle = 'rgba(255, 224, 150, 0.52)';
          ctx.fillRect(6, -11, wallLen - 12, 9);
          ctx.fillStyle = b.awningColor || '#b83b32';
          ctx.fillRect(4, -15, wallLen - 8, 5.5);
          ctx.fillStyle = 'rgba(255, 250, 240, 0.45)';
          for (let ax = 8; ax < wallLen - 10; ax += 10) {
            ctx.fillRect(ax, -15, 4, 5.5);
          }
        }

        // Ground contact AO & roof cornice overhang shadow
        const aoGrad = ctx.createLinearGradient(0, 0, 0, -h3d);
        aoGrad.addColorStop(0, 'rgba(0, 0, 0, 0.28)');
        aoGrad.addColorStop(0.16, 'rgba(0, 0, 0, 0)');
        aoGrad.addColorStop(0.88, 'rgba(0, 0, 0, 0)');
        aoGrad.addColorStop(1, 'rgba(0, 0, 0, 0.3)');
        ctx.fillStyle = aoGrad;
        ctx.fillRect(0, -h3d, wallLen, h3d);

        // Directional twilight shading contrast: West wall catches warm light, South wall falls into rich indigo shade!
        if (isShaded) {
          ctx.fillStyle = isNotebook ? 'rgba(27, 49, 97, 0.14)' : theme.realistic ? 'rgba(18, 20, 24, 0.30)' : 'rgba(14, 11, 28, 0.38)';
          ctx.fillRect(0, -h3d, wallLen, h3d);
        } else if (!isNotebook && theme.wallSun) {
          ctx.fillStyle = theme.realistic ? 'rgba(255, 244, 228, 0.06)' : 'rgba(255, 232, 200, 0.08)';
          ctx.fillRect(0, -h3d, wallLen, h3d);
        }
      };

      // 2. WEST SUNLIT WALL (nw -> sw -> swT -> nwT) via Exact Affine Matrix!
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(nw.x, nw.y);
      ctx.lineTo(sw.x, sw.y);
      ctx.lineTo(swT.x, swT.y);
      ctx.lineTo(nwT.x, nwT.y);
      ctx.closePath();
      ctx.clip();
      ctx.transform((sw.x - nw.x) / b.h, (sw.y - nw.y) / b.h, 0, 1, nw.x, nw.y);
      drawWallFacade(b.h, false);
      ctx.restore();

      // 3. SOUTH SHADED WALL (sw -> se -> seT -> swT) via Exact Affine Matrix!
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(sw.x, sw.y);
      ctx.lineTo(se.x, se.y);
      ctx.lineTo(seT.x, seT.y);
      ctx.lineTo(swT.x, swT.y);
      ctx.closePath();
      ctx.clip();
      ctx.transform((se.x - sw.x) / b.w, (se.y - sw.y) / b.w, 0, 1, sw.x, sw.y);
      drawWallFacade(b.w, true);
      ctx.restore();

      // Crisp Architectural Wall Outlines & Highlighted Front Vertical Corner Edge!
      ctx.strokeStyle = isNotebook || isInk ? theme.inkColor : theme.realistic ? 'rgba(10, 10, 12, 0.18)' : 'rgba(12, 10, 22, 0.55)';
      ctx.lineWidth = isNotebook || isInk ? 1.8 : theme.realistic ? 1 : 1.3;
      ctx.beginPath();
      ctx.moveTo(nw.x, nw.y); ctx.lineTo(sw.x, sw.y); ctx.lineTo(se.x, se.y);
      ctx.lineTo(seT.x, seT.y); ctx.lineTo(swT.x, swT.y); ctx.lineTo(nwT.x, nwT.y);
      ctx.closePath();
      ctx.stroke();
      ctx.strokeStyle = isNotebook ? theme.inkColor : 'rgba(255, 240, 220, 0.22)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(sw.x, sw.y);
      ctx.lineTo(swT.x, swT.y);
      ctx.stroke();

      // 4. TRUE ISOMETRIC ANGLED 3D ROOFTOP via Exact Parallelogram Affine Matrix!
      ctx.save();
      ctx.transform(
        (neT.x - nwT.x) / b.w,
        (neT.y - nwT.y) / b.w,
        (swT.x - nwT.x) / b.h,
        (swT.y - nwT.y) / b.h,
        nwT.x,
        nwT.y
      );
      this._drawRealisticRoof(ctx, b, 0, 0, b.w, b.h, h3d, theme, isNotebook, isInk, t);
      ctx.restore();

      // 5. Elevated 3D Illuminated Retro Diner Rooftop Billboard Sign (EXACT Image 3 detail!)
      if ((arch === 'diner' || arch === 'gas') && !isNotebook) {
        const sBase = this._proj(b.x + b.w * 0.72, b.y + b.h * 0.25, h3d, cam);
        const sEnd = this._proj(b.x + b.w * 0.72, b.y + b.h * 0.85, h3d, cam);
        const signH = arch === 'diner' ? 32 : 24;
        ctx.save();
        // Steel sign struts
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(sBase.x, sBase.y); ctx.lineTo(sBase.x, sBase.y - signH);
        ctx.moveTo(sEnd.x, sEnd.y); ctx.lineTo(sEnd.x, sEnd.y - signH);
        ctx.stroke();
        // Bright glowing white-cream retro neon billboard face!
        ctx.fillStyle = '#fff9df';
        ctx.beginPath();
        ctx.moveTo(sBase.x, sBase.y - 6);
        ctx.lineTo(sEnd.x, sEnd.y - 6);
        ctx.lineTo(sEnd.x, sEnd.y - signH - 6);
        ctx.lineTo(sBase.x, sBase.y - signH - 6);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = arch === 'diner' ? '#ef4444' : '#f59e0b';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }

    // Retro Americana Chrome Diner & Roadside Gas Station Facade (Images 1, 3, 5!)
    _drawDinerFacade(ctx, b, bx, baseY, rx, topY, bw, h3d, theme, isNotebook, isShaded) {
      // Dark ribbed lower enamel wainscoting + bright cream/chrome upper band
      ctx.fillStyle = isNotebook ? '#f2f6fc' : b.arch === 'diner' ? '#232833' : '#b89f8d';
      ctx.fillRect(0, topY, bw, h3d);

      // Stepped bright cream-chrome roof fascia trim (Images 1 & 3!)
      ctx.fillStyle = isNotebook ? '#cfe0f5' : theme.parapetColor || '#e8dec5';
      ctx.fillRect(0, topY, bw, 9);
      ctx.fillStyle = b.arch === 'diner' ? '#b91c1c' : '#d97706';
      ctx.fillRect(0, topY + 9, bw, 4);

      // Warm Glowing Horizontal Diner Booth Windows!
      const winH = Math.min(18, h3d * 0.44);
      const winY = baseY - winH - 7;
      const paneStep = 24;
      const cols = Math.max(2, Math.floor((bw - 20) / paneStep));
      const pW = (bw - 20) / cols;
      for (let c = 0; c < cols; c++) {
        const wx = 10 + c * pW;
        ctx.fillStyle = '#111622';
        ctx.fillRect(wx, winY, pW - 4, winH);
        ctx.fillStyle = isNotebook ? '#9ac4eb' : isShaded ? '#f5cf7a' : '#fff3c4';
        ctx.fillRect(wx + 2, winY + 2, pW - 8, winH - 4);
        // Retro red booth seat silhouette inside glowing diner window!
        if (b.arch === 'diner' && !isNotebook) {
          ctx.fillStyle = '#8c1d24';
          ctx.fillRect(wx + 3, winY + winH - 7, pW - 10, 5);
        }
      }
      // Chrome lower sill & entrance doorway
      ctx.fillStyle = isNotebook ? '#1b3161' : '#cbd5e1';
      ctx.fillRect(4, baseY - 6, bw - 8, 2.5);
    }

    _drawGlassSkyscraperFacade(ctx, b, bx, baseY, rx, topY, bw, h3d, theme, isNotebook, isInk) {
      const minX = Math.min(bx, rx) - 4;
      const maxW = bw + Math.abs(rx - bx) + 8;

      // Reflective Steel-Blue Curtain Wall Base Gradient
      const wallGrad = ctx.createLinearGradient(minX, topY, minX + bw, baseY);
      if (isNotebook) {
        wallGrad.addColorStop(0, '#eaf1fc');
        wallGrad.addColorStop(1, '#cfdcf2');
      } else if (isInk) {
        wallGrad.addColorStop(0, '#3c4047');
        wallGrad.addColorStop(1, '#1e2126');
      } else if (theme.nightAlpha > 0.2) {
        wallGrad.addColorStop(0, '#13203d');
        wallGrad.addColorStop(0.5, '#1d3257');
        wallGrad.addColorStop(1, '#0c1428');
      } else {
        wallGrad.addColorStop(0, '#3a5d85');
        wallGrad.addColorStop(0.45, '#527ba8');
        wallGrad.addColorStop(1, '#263e5c');
      }
      ctx.fillStyle = wallGrad;
      ctx.fillRect(minX, topY, maxW, h3d);

      // Horizontal floor spandrel slabs & illuminated office windows
      const floorH = 15;
      const floors = Math.max(2, Math.floor((h3d - 22) / floorH));
      const paneW = 14;
      const cols = Math.max(2, Math.floor((bw - 12) / paneW));
      const colW = (bw - 12) / cols;

      for (let fl = 0; fl < floors; fl++) {
        const z = 20 + fl * floorH;
        const frac = z / h3d;
        const fx = TK.lerp(bx, rx, frac);
        const fy = baseY - z;

        // Aluminum spandrel band between floors
        ctx.fillStyle = isNotebook ? 'rgba(27, 49, 97, 0.22)' : 'rgba(10, 18, 32, 0.58)';
        ctx.fillRect(fx, fy, bw, 4);

        // Glass window panes with subtle interior office lights
        for (let c = 0; c < cols; c++) {
          const h = ((fl * 19 + c * 11 + (b.seed || 7)) & 15);
          const wx = fx + 6 + c * colW;
          if (isNotebook) {
            ctx.fillStyle = h > 6 ? 'rgba(92, 152, 224, 0.34)' : 'rgba(255, 255, 255, 0.75)';
          } else if (theme.neonTrim) {
            ctx.fillStyle =
              h === 0
                ? theme.neonTrim[0]
                : h === 4
                ? theme.neonTrim[1]
                : h > 10
                ? 'rgba(255, 236, 175, 0.72)'
                : h > 6
                ? 'rgba(110, 188, 255, 0.34)'
                : 'rgba(12, 22, 42, 0.6)';
          } else if (isInk) {
            ctx.fillStyle = h > 8 ? 'rgba(236, 238, 240, 0.72)' : 'rgba(20, 22, 26, 0.5)';
          } else {
            ctx.fillStyle =
              h > 11
                ? 'rgba(255, 240, 180, 0.65)'
                : h > 5
                ? 'rgba(170, 218, 255, 0.44)'
                : 'rgba(24, 46, 74, 0.45)';
          }
          ctx.fillRect(wx + 1, fy - floorH + 5, colW - 2.5, floorH - 6);
        }
      }

      // Diagonal Sky-Sheen Specular Reflection Across Entire Glass Curtain Wall!
      ctx.save();
      ctx.fillStyle = isNotebook ? 'rgba(255, 255, 255, 0.35)' : 'rgba(215, 242, 255, 0.14)';
      ctx.beginPath();
      ctx.moveTo(rx + bw * 0.12, topY);
      ctx.lineTo(rx + bw * 0.36, topY);
      ctx.lineTo(bx + bw * 0.08, baseY);
      ctx.lineTo(bx - bw * 0.12, baseY);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(rx + bw * 0.54, topY);
      ctx.lineTo(rx + bw * 0.64, topY);
      ctx.lineTo(bx + bw * 0.34, baseY);
      ctx.lineTo(bx + bw * 0.24, baseY);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Double-height Glazed Ground-Floor Lobby + Entrance Canopy
      ctx.fillStyle = isNotebook ? 'rgba(27, 49, 97, 0.16)' : 'rgba(8, 14, 26, 0.72)';
      ctx.fillRect(bx, baseY - 18, bw, 18);
      ctx.fillStyle = theme.nightAlpha > 0.2 ? 'rgba(255, 232, 165, 0.75)' : 'rgba(195, 232, 255, 0.5)';
      ctx.fillRect(bx + 10, baseY - 15, bw - 20, 12);
      // Steel Entrance Canopy Overhang
      const doorX = bx + bw * 0.5 - 18;
      ctx.fillStyle = isNotebook ? '#1b3161' : '#94a3b8';
      ctx.fillRect(doorX - 4, baseY - 17, 44, 3.5);
      ctx.fillStyle = 'rgba(255, 242, 190, 0.85)';
      ctx.fillRect(doorX, baseY - 13, 36, 13);
    }

    _drawApartmentFacade(ctx, b, bx, baseY, rx, topY, bw, h3d, theme, isNotebook, isInk) {
      const minX = Math.min(bx, rx) - 4;
      const maxW = bw + Math.abs(rx - bx) + 8;

      // Realistic Concrete / Plaster Residential Wall Gradient
      const plasterPal = ['#c9c2b8', '#b8c0cc', '#d4c7b4', '#b4bcc4', '#cbbdb0'];
      const baseTone = isNotebook
        ? '#f5f8fd'
        : isInk
        ? '#6a6e75'
        : theme.nightAlpha > 0.2
        ? '#26304a'
        : plasterPal[b.colorIndex % plasterPal.length];
      const darkTone = isNotebook
        ? '#dfe8f7'
        : isInk
        ? '#45484f'
        : theme.nightAlpha > 0.2
        ? '#181f33'
        : '#7d7872';

      const wg = ctx.createLinearGradient(0, topY, 0, baseY);
      wg.addColorStop(0, baseTone);
      wg.addColorStop(1, darkTone);
      ctx.fillStyle = wg;
      ctx.fillRect(minX, topY, maxW, h3d);

      // Horizontal Floor Ledges + Recessed Framed Windows + 3D Balconies with Railings!
      const floorH = 19;
      const floors = Math.max(2, Math.floor((h3d - 22) / floorH));
      const bayW = 28;
      const cols = Math.max(2, Math.floor((bw - 18) / bayW));
      const stepX = (bw - 18) / cols;

      for (let fl = 0; fl < floors; fl++) {
        const z = 22 + fl * floorH;
        const frac = z / h3d;
        const fx = TK.lerp(bx, rx, frac);
        const fy = baseY - z;

        // Subtle concrete floor belt course
        ctx.fillStyle = isNotebook ? 'rgba(27, 49, 97, 0.14)' : 'rgba(255, 255, 255, 0.18)';
        ctx.fillRect(fx, fy - 1, bw, 2);

        for (let c = 0; c < cols; c++) {
          const wx = fx + 9 + c * stepX + (stepX - 16) * 0.5;
          const wy = fy - floorH + 5;
          const isBalcony = (c + (b.seed || 0)) % 3 === 1 && stepX >= 22;
          const lit = ((fl * 7 + c * 13 + (b.seed || 3)) & 5) === 0;

          // Recessed window dark frame
          ctx.fillStyle = isNotebook ? '#1b3161' : '#1b2230';
          ctx.fillRect(wx, wy, 15, 11);

          // Window glass with subtle interior glow or sky reflection
          ctx.fillStyle = isNotebook
            ? 'rgba(130, 184, 240, 0.45)'
            : lit
            ? '#ffe082'
            : theme.nightAlpha > 0.2
            ? '#243659'
            : '#6f91b3';
          ctx.fillRect(wx + 1.5, wy + 1.5, 12, 8);

          // Diagonal glass reflection glint
          ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
          ctx.fillRect(wx + 2, wy + 2, 4, 3);

          // Crisp concrete windowsill
          ctx.fillStyle = isNotebook ? '#b8c8e0' : '#e2e8f0';
          ctx.fillRect(wx - 1.5, wy + 11, 18, 2);

          // Protruding 3D Concrete Balcony + Metal Railing Bars!
          if (isBalcony) {
            // Balcony underside shadow
            ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
            ctx.fillRect(wx - 4, wy + 12, 23, 3.5);
            // Concrete slab
            ctx.fillStyle = isNotebook ? '#ffffff' : '#d8dee8';
            ctx.fillRect(wx - 4, wy + 9.5, 23, 3);
            // Metal handrail & vertical balusters
            ctx.strokeStyle = isNotebook ? '#1b3161' : '#1e293b';
            ctx.lineWidth = 1.2;
            ctx.strokeRect(wx - 3.5, wy + 4.5, 22, 5.5);
          }
        }
      }

      // Ground-Floor Storefront + Striped Shop Awning!
      ctx.fillStyle = isNotebook ? '#e4ecf8' : '#2b3240';
      ctx.fillRect(bx, baseY - 18, bw, 18);
      // Shop display glass windows
      const shopCols = Math.max(2, Math.floor((bw - 20) / 36));
      const shopStep = (bw - 20) / shopCols;
      const awningCols = ['#c62828', '#1565c0', '#2e7d32', '#b45309'];
      const awningCol = awningCols[(b.colorIndex + (b.seed || 0)) % awningCols.length];

      for (let s = 0; s < shopCols; s++) {
        const sx = bx + 10 + s * shopStep;
        ctx.fillStyle = theme.nightAlpha > 0.2 ? 'rgba(255, 225, 145, 0.78)' : 'rgba(185, 224, 250, 0.55)';
        ctx.fillRect(sx + 3, baseY - 12, shopStep - 8, 10);
        // Striped shop canopy awning!
        ctx.fillStyle = awningCol;
        ctx.fillRect(sx + 1, baseY - 16, shopStep - 4, 4.5);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
        for (let st = 4; st < shopStep - 7; st += 7) {
          ctx.fillRect(sx + st, baseY - 16, 3, 4.5);
        }
      }
    }

    _drawBrickFacade(ctx, b, bx, baseY, rx, topY, bw, h3d, theme, isNotebook, isInk) {
      const minX = Math.min(bx, rx) - 4;
      const maxW = bw + Math.abs(rx - bx) + 8;

      // Warm Brownstone / Brick Masonry Facade
      const brickPal = ['#8c4a3a', '#7c4d3e', '#945a44', '#6e473c', '#82584a'];
      const brickCol = isNotebook
        ? '#f4ece4'
        : isInk
        ? '#52565d'
        : theme.nightAlpha > 0.2
        ? '#3b242c'
        : brickPal[b.colorIndex % brickPal.length];
      ctx.fillStyle = brickCol;
      ctx.fillRect(minX, topY, maxW, h3d);

      // Subtle Horizontal Brick Courses
      ctx.strokeStyle = isNotebook ? 'rgba(130, 74, 58, 0.16)' : 'rgba(0, 0, 0, 0.14)';
      ctx.lineWidth = 1;
      for (let y = topY + 6; y < baseY - 16; y += 6) {
        ctx.beginPath();
        ctx.moveTo(minX, y);
        ctx.lineTo(minX + maxW, y);
        ctx.stroke();
      }

      // Stepped Stone Roofline Cornice Molding
      ctx.fillStyle = isNotebook ? '#d9d0c7' : '#d6cfc4';
      ctx.fillRect(rx - 2, topY, bw + 4, 5);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.fillRect(rx, topY + 5, bw, 3);

      // Tall Classic Framed Windows with Stone Lintels & Sills
      const floorH = 20;
      const floors = Math.max(2, Math.floor((h3d - 24) / floorH));
      const cols = Math.max(2, Math.floor((bw - 18) / 24));
      const stepX = (bw - 18) / cols;

      for (let fl = 0; fl < floors; fl++) {
        const z = 22 + fl * floorH;
        const frac = z / h3d;
        const fx = TK.lerp(bx, rx, frac);
        const fy = baseY - z;

        for (let c = 0; c < cols; c++) {
          const wx = fx + 9 + c * stepX + (stepX - 12) * 0.5;
          const wy = fy - floorH + 5;
          const lit = ((fl * 11 + c * 5 + (b.seed || 1)) & 3) === 0;

          // Stone lintel header
          ctx.fillStyle = isNotebook ? '#c4b8ac' : '#e2d9cc';
          ctx.fillRect(wx - 1.5, wy - 2, 15, 2.5);
          // Frame + pane
          ctx.fillStyle = '#1d1f26';
          ctx.fillRect(wx, wy, 12, 12);
          ctx.fillStyle = isNotebook ? '#9ac4eb' : lit ? '#ffd573' : '#4a627a';
          ctx.fillRect(wx + 1.5, wy + 1.5, 9, 9);
          // Cross mullions
          ctx.fillStyle = '#1d1f26';
          ctx.fillRect(wx + 5.5, wy + 1, 1, 10);
          ctx.fillRect(wx + 1, wy + 5.5, 10, 1);
          // Stone sill
          ctx.fillStyle = isNotebook ? '#c4b8ac' : '#e2d9cc';
          ctx.fillRect(wx - 1.5, wy + 12, 15, 2);
        }
      }

      // Ground-Floor Stone Plinth + Framed Entryway
      ctx.fillStyle = isNotebook ? '#d8d2cb' : '#6c6862';
      ctx.fillRect(bx, baseY - 17, bw, 17);
      ctx.fillStyle = '#1f1b18';
      ctx.fillRect(bx + bw * 0.5 - 10, baseY - 14, 20, 14);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(bx + bw * 0.5 - 7, baseY - 12, 14, 5);
    }

    _drawResortFacade(ctx, b, bx, baseY, rx, topY, bw, h3d, isNotebook) {
      const minX = Math.min(bx, rx) - 4;
      const maxW = bw + Math.abs(rx - bx) + 8;

      // Sunlit Mediterranean Cream Stucco Wall
      const wg = ctx.createLinearGradient(0, topY, 0, baseY);
      wg.addColorStop(0, isNotebook ? '#ffffff' : '#faf2e6');
      wg.addColorStop(1, isNotebook ? '#e3ebf7' : '#d9c7ad');
      ctx.fillStyle = wg;
      ctx.fillRect(minX, topY, maxW, h3d);

      // Continuous Shaded Ocean-View Terraces with Crisp White Railings
      const floorH = 19;
      const floors = Math.max(2, Math.floor((h3d - 18) / floorH));
      for (let fl = 0; fl < floors; fl++) {
        const z = 18 + fl * floorH;
        const frac = z / h3d;
        const fx = TK.lerp(bx, rx, frac);
        const fy = baseY - z;

        // Deep shaded balcony recess
        ctx.fillStyle = isNotebook ? 'rgba(27, 49, 97, 0.24)' : '#3d4c5c';
        ctx.fillRect(fx + 10, fy - floorH + 4, bw - 20, 10);
        // Glass sliding terrace doors
        ctx.fillStyle = 'rgba(130, 215, 245, 0.45)';
        for (let dx = 16; dx < bw - 24; dx += 28) {
          ctx.fillRect(fx + dx, fy - floorH + 5, 16, 9);
        }
        // White concrete terrace ledge + railing
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(fx + 6, fy - 5, bw - 12, 4);
        ctx.strokeStyle = isNotebook ? '#1b3161' : '#94a3b8';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(fx + 8, fy - 9, bw - 16, 5);
      }

      // Terracotta Trim Band at Top + Warm Arched Lobby Entrance
      ctx.fillStyle = '#d96b43';
      ctx.fillRect(rx, topY, bw, 5);
      ctx.fillStyle = '#2d3748';
      ctx.fillRect(bx + bw * 0.5 - 16, baseY - 14, 32, 14);
      ctx.fillStyle = '#ffe082';
      ctx.fillRect(bx + bw * 0.5 - 12, baseY - 11, 24, 11);
    }

    _drawChaletFacade(ctx, b, bx, baseY, rx, topY, bw, h3d, isNotebook) {
      const minX = Math.min(bx, rx) - 4;
      const maxW = bw + Math.abs(rx - bx) + 8;

      // Layered Cedar Log-Cabin Timber Planks
      const wg = ctx.createLinearGradient(0, topY, 0, baseY);
      wg.addColorStop(0, isNotebook ? '#f2e8dc' : '#7c5136');
      wg.addColorStop(1, isNotebook ? '#dfd2c3' : '#523320');
      ctx.fillStyle = wg;
      ctx.fillRect(minX, topY, maxW, h3d);

      ctx.strokeStyle = 'rgba(30, 16, 8, 0.38)';
      ctx.lineWidth = 1.4;
      for (let y = topY + 6; y < baseY; y += 7) {
        ctx.beginPath();
        ctx.moveTo(minX, y);
        ctx.lineTo(minX + maxW, y);
        ctx.stroke();
      }

      // Stone foundation plinth at snow line + masonry courses
      ctx.fillStyle = '#6c7480';
      ctx.fillRect(bx, baseY - 12, bw, 12);
      ctx.strokeStyle = 'rgba(25, 32, 42, 0.35)';
      ctx.lineWidth = 1;
      for (let sx = bx + 14; sx < bx + bw - 8; sx += 18) {
        ctx.beginPath();
        ctx.moveTo(sx, baseY - 12);
        ctx.lineTo(sx, baseY);
        ctx.stroke();
      }

      // Corner notched log ends along left & right chalet walls
      ctx.fillStyle = isNotebook ? '#cbbba8' : '#3d2415';
      for (let y = topY + 6; y < baseY - 14; y += 7) {
        ctx.fillRect(bx, y, 5, 4);
        ctx.fillRect(bx + bw - 5, y, 5, 4);
      }

      // Multi-pane Cabin Windows with Wooden Shutters & Cozy Fireplace Glow + Central Timber Door!
      const winCols = Math.max(2, Math.floor((bw - 24) / 48));
      const gap = bw / (winCols + 1);
      const midIdx = winCols >= 3 ? Math.ceil(winCols / 2) : -1;
      for (let w = 1; w <= winCols; w++) {
        const wx = TK.lerp(bx, rx, 0.45) + w * gap - 11;
        if (w === midIdx && h3d >= 36) {
          // Timber Chalet Front Porch Entrance Door + Mini Snow Awning!
          const dx = wx - 1;
          const dy = baseY - 26;
          ctx.fillStyle = '#3b2112';
          ctx.fillRect(dx - 3, dy - 3, 28, 29);
          ctx.fillStyle = '#6b3e22';
          ctx.fillRect(dx, dy, 22, 26);
          ctx.fillStyle = '#ffd166';
          ctx.fillRect(dx + 5, dy + 4, 12, 9);
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(dx - 6, dy - 5, 34, 4);
          continue;
        }
        const wy = baseY - h3d * 0.58;
        // Painted Alpine Green Shutters
        ctx.fillStyle = '#235942';
        ctx.fillRect(wx - 6, wy, 5, 16);
        ctx.fillRect(wx + 23, wy, 5, 16);
        // Warm glowing window pane
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(wx, wy, 22, 16);
        ctx.strokeStyle = '#3b2314';
        ctx.lineWidth = 2;
        ctx.strokeRect(wx, wy, 22, 16);
        // Cross wooden muntins
        ctx.beginPath();
        ctx.moveTo(wx + 11, wy);
        ctx.lineTo(wx + 11, wy + 16);
        ctx.moveTo(wx, wy + 8);
        ctx.lineTo(wx + 22, wy + 8);
        ctx.stroke();
        // Snow-dusted window flowerbox sill
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(wx - 2, wy + 16, 26, 3);
      }
    }

    _drawGrandstandFacade(ctx, b, bx, baseY, rx, topY, bw, h3d) {
      const minX = Math.min(bx, rx) - 4;
      const maxW = bw + Math.abs(rx - bx) + 8;
      ctx.fillStyle = '#334155';
      ctx.fillRect(minX, topY, maxW, h3d);
      // Concrete stadium pillars & racing sponsor stripe
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(minX, topY + 3, maxW, 6);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(minX, topY + 9, maxW, 3);
      ctx.fillStyle = '#1e293b';
      for (let sx = bx + 16; sx < bx + bw - 20; sx += 36) {
        ctx.fillRect(sx, baseY - 22, 22, 22);
      }
    }

    _drawContainerFacade(ctx, b, bx, baseY, rx, topY, bw, h3d) {
      const minX = Math.min(bx, rx) - 4;
      const maxW = bw + Math.abs(rx - bx) + 8;
      ctx.fillStyle = b.roofColor;
      ctx.fillRect(minX, topY, maxW, h3d);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
      ctx.fillRect(minX, topY, maxW, h3d);
      // Alternating shadow/highlight corrugated vertical steel ribs
      for (let xOff = 8; xOff < bw - 6; xOff += 12) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.fillRect(bx + xOff, topY + 2, 4, h3d - 4);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.fillRect(bx + xOff + 4, topY + 2, 2.5, h3d - 4);
      }
      // Corner steel casting plates
      ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.fillRect(bx, baseY - 7, 9, 7);
      ctx.fillRect(bx + bw - 9, baseY - 7, 9, 7);
    }

    _drawMesaFacade(ctx, b, bx, baseY, rx, topY, bw, h3d, isNotebook) {
      const minX = Math.min(bx, rx) - 4;
      const maxW = bw + Math.abs(rx - bx) + 8;
      const mg = ctx.createLinearGradient(0, topY, 0, baseY);
      mg.addColorStop(0, isNotebook ? '#f2dfcc' : '#a84b28');
      mg.addColorStop(0.5, isNotebook ? '#e6ccb2' : '#85381d');
      mg.addColorStop(1, isNotebook ? '#d4b89c' : '#5e2412');
      ctx.fillStyle = mg;
      ctx.fillRect(minX, topY, maxW, h3d);

      // Layered geological sedimentary strata bands + vertical erosion crevices
      const bands = [0.18, 0.36, 0.58, 0.78];
      bands.forEach((f, idx) => {
        const y = topY + h3d * f;
        ctx.fillStyle = idx % 2 === 0 ? 'rgba(255, 210, 155, 0.22)' : 'rgba(45, 14, 6, 0.24)';
        ctx.fillRect(minX, y, maxW, 6);
      });
      ctx.strokeStyle = 'rgba(38, 12, 5, 0.32)';
      ctx.lineWidth = 2;
      for (let cx = bx + 28; cx < bx + bw - 20; cx += 44) {
        ctx.beginPath();
        ctx.moveTo(cx, topY + 4);
        ctx.lineTo(cx + 4, topY + h3d * 0.45);
        ctx.lineTo(cx - 3, baseY - 4);
        ctx.stroke();
      }
    }

    _drawRealisticRoof(ctx, b, rx, ry, bw, bh, h3d, theme, isNotebook, isInk, t) {
      const arch = b.arch || 'apartment';

      // Pins 1, 2, 8, 10 European Pitched Terracotta / Slate Hip Roofs!
      if (!isNotebook && b.roofStyle === 'gabled' && arch !== 'diner' && arch !== 'gas' && arch !== 'chalet' && bw >= 42 && bh >= 42) {
        const isTerracotta = (b.seed % 2) === 0;
        const litSlope = isTerracotta ? '#a8553d' : '#4f6d78';
        const shadeSlope = isTerracotta ? '#7e3b29' : '#374d56';
        const ridge = isTerracotta ? '#c9785d' : '#6c8d99';
        const horizRidge = bw >= bh;
        ctx.fillStyle = litSlope;
        ctx.fillRect(rx + 2, ry + 2, bw - 4, bh - 4);
        ctx.fillStyle = shadeSlope;
        if (horizRidge) {
          ctx.fillRect(rx + 2, ry + bh * 0.5, bw - 4, bh * 0.5 - 2);
          ctx.strokeStyle = ridge;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(rx + 8, ry + bh * 0.5); ctx.lineTo(rx + bw - 8, ry + bh * 0.5);
          ctx.stroke();
        } else {
          ctx.fillRect(rx + bw * 0.5, ry + 2, bw * 0.5 - 2, bh - 4);
          ctx.strokeStyle = ridge;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(rx + bw * 0.5, ry + 8); ctx.lineTo(rx + bw * 0.5, ry + bh - 8);
          ctx.stroke();
        }
        // Subtle crisp architectural ink border
        ctx.strokeStyle = 'rgba(18, 20, 26, 0.35)';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(rx + 2, ry + 2, bw - 4, bh - 4);
        return;
      }

      // Special 3D Pitched Snow-Covered Alpine Ski Chalet Roof + Stone Chimney!
      if (arch === 'chalet') {
        const peakY = ry + bh * 0.5 - 24;
        ctx.fillStyle = '#d4e8fa';
        ctx.fillRect(rx - 5, ry + bh * 0.5, bw + 10, bh * 0.5 + 3);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(rx - 5, ry - 2, bw + 10, bh * 0.5 + 2);
        // Pitched snow overhang gable slopes
        ctx.fillStyle = '#d9eafb';
        ctx.beginPath();
        ctx.moveTo(rx - 5, ry + bh + 3);
        ctx.lineTo(rx + bw + 5, ry + bh + 3);
        ctx.lineTo(rx + bw + 5, peakY);
        ctx.lineTo(rx - 5, peakY);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(rx - 5, ry - 2);
        ctx.lineTo(rx + bw + 5, ry - 2);
        ctx.lineTo(rx + bw + 5, peakY);
        ctx.lineTo(rx - 5, peakY);
        ctx.closePath();
        ctx.fill();
        // Timber ridge beam & eave border
        ctx.strokeStyle = '#5c3a24';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(rx - 5, peakY);
        ctx.lineTo(rx + bw + 5, peakY);
        ctx.stroke();
        ctx.strokeStyle = '#9bb6cf';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(rx - 5, ry - 2, bw + 10, bh + 5);

        // 3D Stone Chimney Stack + Gentle Drifting Fireplace Smoke!
        const chX = rx + bw * 0.74;
        const chY = peakY - 4;
        ctx.fillStyle = '#475569';
        ctx.fillRect(chX + 3, chY - 16, 16, 18);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(chX, chY - 18, 16, 20);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(chX - 2, chY - 21, 20, 4);
        for (let s = 0; s < 4; s++) {
          const drift = ((t || 0) * 18 + s * 11) % 44;
          ctx.fillStyle = `rgba(218, 232, 248, ${(1 - drift / 44) * 0.72})`;
          ctx.beginPath();
          ctx.arc(chX + 8 + Math.sin(drift * 0.16 + s) * 7, chY - 24 - drift, 5.5 + drift * 0.19, 0, Math.PI * 2);
          ctx.fill();
        }
        // Subtle snow-drift eave lip overhanging the upper timber edge
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.fillRect(rx - 5, ry + bh, bw + 10, 4);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
        ctx.fillRect(rx - 3, ry + bh + 4, bw + 6, 3);
        return;
      }

      // Standard Raised Parapet Concrete/Tar Roof Surface (Warm Travertine Tile Deck for Resorts!)
      const roofGrad = ctx.createLinearGradient(rx, ry, rx + bw, ry + bh);
      if (isNotebook) {
        roofGrad.addColorStop(0, '#ffffff');
        roofGrad.addColorStop(1, '#eef4fc');
      } else if (arch === 'resort') {
        roofGrad.addColorStop(0, '#efe3cf');
        roofGrad.addColorStop(1, '#d8c3a3');
      } else if (arch === 'container' || arch === 'mesa') {
        roofGrad.addColorStop(0, b.roofColor);
        roofGrad.addColorStop(1, b.roofColor);
      } else {
        roofGrad.addColorStop(0, b.roofColor);
        roofGrad.addColorStop(1, isInk ? '#3d4046' : theme.roofShade || 'rgba(28, 36, 52, 0.92)');
      }
      ctx.fillStyle = roofGrad;
      ctx.fillRect(rx, ry, bw, bh);

      // Recessed Inner Roof Membrane + Raised 3D Concrete Parapet Wall!
      const pThick = arch === 'container' || arch === 'mesa' ? 0 : 7;
      if (pThick > 0 && bw > 40 && bh > 32) {
        // Parapet sunlit outer coping
        ctx.strokeStyle = isNotebook
          ? theme.inkColor
          : b.neon || (arch === 'resort' ? '#fff7eb' : 'rgba(226, 236, 250, 0.36)');
        ctx.lineWidth = b.neon ? 2.6 : isNotebook ? 2.2 : 2;
        ctx.strokeRect(rx + 1, ry + 1, bw - 2, bh - 2);

        // Recessed roof surface
        ctx.fillStyle = isNotebook
          ? 'rgba(230, 238, 250, 0.45)'
          : arch === 'resort'
          ? 'rgba(255, 248, 235, 0.28)'
          : 'rgba(12, 18, 28, 0.26)';
        ctx.fillRect(rx + pThick, ry + pThick, bw - pThick * 2, bh - pThick * 2);

        // Subtle roof tar-membrane expansion seams or travertine tile lines
        ctx.strokeStyle = isNotebook
          ? 'rgba(42, 74, 138, 0.08)'
          : arch === 'resort'
          ? 'rgba(148, 118, 82, 0.18)'
          : 'rgba(255, 255, 255, 0.045)';
        ctx.lineWidth = 1;
        const seamStep = arch === 'resort' ? 20 : 28;
        for (let sy = ry + pThick + seamStep; sy < ry + bh - pThick; sy += seamStep) {
          ctx.beginPath();
          ctx.moveTo(rx + pThick, sy);
          ctx.lineTo(rx + bw - pThick, sy);
          ctx.stroke();
        }
        if (arch === 'resort') {
          for (let sx = rx + pThick + seamStep; sx < rx + bw - pThick; sx += seamStep) {
            ctx.beginPath();
            ctx.moveTo(sx, ry + pThick);
            ctx.lineTo(sx, ry + bh - pThick);
            ctx.stroke();
          }
        }

        // Inner parapet shadow cast along north & west interior edges
        ctx.fillStyle = arch === 'resort' ? 'rgba(92, 68, 42, 0.18)' : 'rgba(0, 0, 0, 0.26)';
        ctx.fillRect(rx + pThick, ry + pThick, bw - pThick * 2, 4);
        ctx.fillRect(rx + pThick, ry + pThick, 4, bh - pThick * 2);

        if (isNotebook) {
          this._drawHatchFill(ctx, rx + pThick, ry + pThick, bw - pThick * 2, bh - pThick * 2, 'rgba(42, 74, 138, 0.1)', 14);
        }
      } else {
        ctx.strokeStyle = isNotebook || isInk ? theme.inkColor : 'rgba(0, 0, 0, 0.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(rx + 1, ry + 1, bw - 2, bh - 2);
      }

      // ---- SPECIALIZED REALISTIC ROOFTOP ARCHITECTURE ----
      if (arch === 'diner' || arch === 'gas') {
        // Authentic Stepped Retro Diner / Gas Station Roof (Images 1, 3 & 5: crisp cream parapet + chrome exhaust vents!)
        ctx.strokeStyle = isNotebook ? theme.inkColor : theme.parapetColor || '#e8dec5';
        ctx.lineWidth = 4;
        ctx.strokeRect(rx + 2, ry + 2, bw - 4, bh - 4);
        // Subtle stepped raised center mechanical curb
        const inset = Math.min(20, bw * 0.14, bh * 0.16);
        ctx.fillStyle = isNotebook ? 'rgba(200, 218, 244, 0.35)' : 'rgba(255, 248, 232, 0.08)';
        ctx.fillRect(rx + inset, ry + inset, bw - inset * 2, bh - inset * 2);
        // Twin stainless kitchen exhaust hoods & small AC condenser
        ctx.fillStyle = isNotebook ? '#cad8ef' : '#94a3b8';
        ctx.fillRect(rx + 18, ry + 16, 22, 16);
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(rx + 29, ry + 24, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = isNotebook ? '#dce6f5' : '#cbd5e1';
        ctx.fillRect(rx + 18, ry + bh - 30, 14, 14);
        ctx.fillRect(rx + 38, ry + bh - 28, 12, 12);
        return;
      }

      if (arch === 'grandstand') {
        // Terraced Colorful Spectator Rows + Translucent Cantilevered Stadium Roof Canopy
        const seatCols = ['#ef4444', '#3b82f6', '#facc15', '#22c55e', '#f97316'];
        for (let row = 0; row < 5; row++) {
          const sy = ry + 10 + row * ((bh - 20) / 5);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
          ctx.fillRect(rx + 8, sy, bw - 16, 10);
          for (let sx = rx + 16; sx < rx + bw - 16; sx += 16) {
            ctx.fillStyle = seatCols[(row * 7 + Math.floor(sx)) % seatCols.length];
            ctx.beginPath();
            ctx.arc(sx, sy + 5, 3.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        // White steel canopy beam trusses along rear roof
        ctx.fillStyle = 'rgba(241, 245, 249, 0.35)';
        ctx.fillRect(rx + 6, ry + 4, bw - 12, bh * 0.28);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        for (let tx = rx + 24; tx < rx + bw - 16; tx += 44) {
          ctx.beginPath();
          ctx.moveTo(tx, ry + 4);
          ctx.lineTo(tx, ry + bh * 0.32);
          ctx.stroke();
        }
        return;
      }

      if (arch === 'container') {
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.lineWidth = 2;
        for (let lx = rx + 10; lx < rx + bw - 6; lx += 12) {
          ctx.beginPath();
          ctx.moveTo(lx, ry + 3);
          ctx.lineTo(lx, ry + bh - 3);
          ctx.stroke();
        }
        return;
      }

      if (arch === 'mesa') {
        const mp = 18;
        ctx.fillStyle = isNotebook ? 'rgba(218, 165, 105, 0.24)' : 'rgba(255, 215, 165, 0.16)';
        ctx.fillRect(rx + mp, ry + mp * TILT_Y, bw - mp * 2, bh - mp * 2 * TILT_Y);
        ctx.strokeStyle = 'rgba(60, 20, 8, 0.32)';
        ctx.lineWidth = 2;
        ctx.strokeRect(rx + mp, ry + mp * TILT_Y, bw - mp * 2, bh - mp * 2 * TILT_Y);
        return;
      }

      if (arch === 'resort' && bw > 110 && bh > 80) {
        // Luxury Rooftop Turquoise Infinity Pool + Travertine Sun Terrace + Striped Umbrellas & Loungers!
        const pw = bw * 0.44;
        const ph = bh * 0.4;
        const px = rx + (bw - pw) * 0.5;
        const py = ry + (bh - ph) * 0.5;
        // Teak wood deck trim around pool
        ctx.fillStyle = '#c49664';
        ctx.fillRect(px - 10, py - 8, pw + 20, ph + 16);
        // Sparkling turquoise pool gradient
        const poolG = ctx.createLinearGradient(px, py, px + pw, py + ph);
        poolG.addColorStop(0, '#0284c7');
        poolG.addColorStop(0.5, '#0ea5e9');
        poolG.addColorStop(1, '#38bdf8');
        ctx.fillStyle = poolG;
        ctx.fillRect(px, py, pw, ph);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.strokeRect(px, py, pw, ph);
        // Animated caustic pool shimmer ripples
        const shim = Math.sin((t || 0) * 3.5) * 4;
        ctx.fillStyle = 'rgba(224, 248, 255, 0.48)';
        ctx.fillRect(px + 8 + shim, py + 6, pw * 0.34, 3);
        ctx.fillRect(px + pw * 0.42 - shim, py + ph * 0.56, pw * 0.3, 2.5);
        // White resort sun loungers along right deck
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px + pw + 14, py + 2, 12, 6);
        ctx.fillRect(px + pw + 14, py + 12, 12, 6);
        // Colorful Resort Beach Umbrellas on corners!
        const drawUmbrella = (ux, uy, col1) => {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
          ctx.beginPath();
          ctx.arc(ux + 3, uy + 3, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ux, uy, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = col1;
          for (let seg = 0; seg < 4; seg++) {
            ctx.beginPath();
            ctx.moveTo(ux, uy);
            ctx.arc(ux, uy, 10, seg * Math.PI * 0.5, seg * Math.PI * 0.5 + Math.PI * 0.25);
            ctx.closePath();
            ctx.fill();
          }
          ctx.fillStyle = '#475569';
          ctx.beginPath();
          ctx.arc(ux, uy, 1.8, 0, Math.PI * 2);
          ctx.fill();
        };
        drawUmbrella(rx + 22, ry + 22, '#ef4444');
        drawUmbrella(rx + bw - 22, ry + bh - 22, '#f59e0b');
        return;
      }

      // ---- REALISTIC URBAN ROOFTOP DETAILS (Stepped Glass Crowns, Water Towers, Penthouse, HVAC Ducts, Solar Panels) ----
      const rcx = rx + bw * 0.5;
      const rcy = ry + bh * 0.5;

      if (arch === 'glass' && bw > 96 && bh > 72 && h3d >= 80) {
        // Stepped Architectural Skyscraper Upper Mechanical Crown Tier!
        const cw = bw * 0.58;
        const ch = bh * 0.54;
        const cx = rx + (bw - cw) * 0.5;
        const cy = ry + (bh - ch) * 0.46;
        const tierH = 16;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.fillRect(cx + 8, cy + 6, cw, ch);
        // Front glazed fascia of upper stepped tier
        ctx.fillStyle = isNotebook ? '#c8d8f0' : '#263c5e';
        ctx.fillRect(cx, cy + ch - tierH, cw, tierH);
        ctx.fillStyle = isNotebook ? 'rgba(92,152,224,0.4)' : 'rgba(148, 210, 255, 0.42)';
        for (let gx = cx + 6; gx < cx + cw - 8; gx += 12) {
          ctx.fillRect(gx, cy + ch - tierH + 4, 7, tierH - 7);
        }
        // Stepped crown roof cap
        ctx.fillStyle = isNotebook ? '#ffffff' : '#3b4a62';
        ctx.fillRect(cx, cy - tierH, cw, ch);
        ctx.strokeStyle = isNotebook ? theme.inkColor : b.neon || 'rgba(203, 224, 255, 0.42)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(cx, cy - tierH, cw, ch);
        // Rooftop HVAC chiller on crown
        ctx.fillStyle = isNotebook ? '#dce6f5' : '#94a3b8';
        ctx.fillRect(cx + 10, cy - tierH + 8, 22, 12);
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(cx + 16, cy - tierH + 14, 3.5, 0, Math.PI * 2);
        ctx.arc(cx + 26, cy - tierH + 14, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (bw > 84 && bh > 64) {
        // Raised 3D Stairwell / Elevator Mechanical Penthouse Box!
        const phW = Math.min(48, bw * 0.32);
        const phH = Math.min(30, bh * 0.28);
        const phX = rx + 14;
        const phY = ry + 14;
        // Cast shadow on roof
        ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.fillRect(phX + 5, phY + 5, phW, phH);
        // Front vertical wall of penthouse + steel access door
        ctx.fillStyle = isNotebook ? '#cad7ec' : '#334155';
        ctx.fillRect(phX, phY + phH - 10, phW, 10);
        ctx.fillStyle = isNotebook ? '#1b3161' : '#1e293b';
        ctx.fillRect(phX + 7, phY + phH - 8, 7, 8);
        // Raised roof cap of penthouse
        ctx.fillStyle = isNotebook ? '#ffffff' : '#64748b';
        ctx.fillRect(phX, phY - 10, phW, phH);
        ctx.strokeStyle = isNotebook ? theme.inkColor : 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(phX, phY - 10, phW, phH);

        // HVAC Chiller Unit with Dual Circular Dark Exhaust Fan Grilles + Sheet-Metal Duct!
        const hvX = rx + bw - 48;
        const hvY = ry + bh - 34;
        // Galvanized metal duct pipe connecting HVAC to penthouse
        ctx.strokeStyle = isNotebook ? '#94add4' : '#94a3b8';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(hvX + 4, hvY + 2);
        ctx.lineTo(phX + phW * 0.5, hvY + 2);
        ctx.lineTo(phX + phW * 0.5, phY + phH);
        ctx.stroke();

        ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
        ctx.fillRect(hvX + 3, hvY + 3, 32, 18);
        ctx.fillStyle = isNotebook ? '#dce6f5' : '#94a3b8';
        ctx.fillRect(hvX, hvY - 5, 32, 18);
        ctx.strokeStyle = isNotebook ? theme.inkColor : '#475569';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(hvX, hvY - 5, 32, 18);
        // Twin dark circular fan intakes
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(hvX + 9, hvY + 4, 5, 0, Math.PI * 2);
        ctx.arc(hvX + 23, hvY + 4, 5, 0, Math.PI * 2);
        ctx.fill();

        // Classic Wooden Barrel Water Tower on Brick Buildings OR Solar Panels / Mullioned Skylight!
        if (arch === 'brick' && bw > 95 && bh > 75) {
          const wtX = rx + bw - 30;
          const wtY = ry + 32;
          // Shadow
          ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
          ctx.beginPath();
          ctx.ellipse(wtX + 7, wtY + 6, 13, 9, 0, 0, Math.PI * 2);
          ctx.fill();
          // Steel support stilts
          ctx.strokeStyle = isNotebook ? theme.inkColor : '#334155';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(wtX - 8, wtY + 4);
          ctx.lineTo(wtX - 6, wtY - 8);
          ctx.moveTo(wtX + 8, wtY + 4);
          ctx.lineTo(wtX + 6, wtY - 8);
          ctx.stroke();
          // Cedar barrel tank + iron hoops
          ctx.fillStyle = isNotebook ? '#e8d8c4' : '#8d5b3e';
          ctx.fillRect(wtX - 11, wtY - 22, 22, 15);
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(wtX - 11, wtY - 17);
          ctx.lineTo(wtX + 11, wtY - 17);
          ctx.moveTo(wtX - 11, wtY - 12);
          ctx.lineTo(wtX + 11, wtY - 12);
          ctx.stroke();
          // Conical metal water-tower roof cap
          ctx.fillStyle = isNotebook ? '#cfdcf0' : '#475569';
          ctx.beginPath();
          ctx.moveTo(wtX - 13, wtY - 22);
          ctx.lineTo(wtX, wtY - 33);
          ctx.lineTo(wtX + 13, wtY - 22);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if ((b.seed || 0) % 2 === 0 && bw > 120) {
          const spX = rx + bw * 0.45;
          const spY = ry + 14;
          const spW = Math.min(54, bw * 0.42);
          const spH = 22;
          ctx.fillStyle = '#1d4ed8';
          ctx.fillRect(spX, spY, spW, spH);
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 1;
          ctx.strokeRect(spX, spY, spW, spH);
          for (let sx = spX + 10; sx < spX + spW - 4; sx += 11) {
            ctx.beginPath();
            ctx.moveTo(sx, spY);
            ctx.lineTo(sx, spY + spH);
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.moveTo(spX, spY + spH * 0.5);
          ctx.lineTo(spX + spW, spY + spH * 0.5);
          ctx.stroke();
        } else if (b.roofStyle === 'skylight') {
          const skX = rx + bw * 0.34;
          const skY = ry + bh * 0.38;
          const skW = bw * 0.36;
          const skH = bh * 0.32;
          ctx.fillStyle = isNotebook ? 'rgba(92, 165, 240, 0.32)' : 'rgba(125, 211, 252, 0.36)';
          ctx.fillRect(skX, skY, skW, skH);
          ctx.strokeStyle = isNotebook ? theme.inkColor : '#e2e8f0';
          ctx.lineWidth = 1.4;
          ctx.strokeRect(skX, skY, skW, skH);
          // Glass skylight cross-mullion grid
          ctx.beginPath();
          ctx.moveTo(skX + skW * 0.5, skY);
          ctx.lineTo(skX + skW * 0.5, skY + skH);
          ctx.moveTo(skX, skY + skH * 0.5);
          ctx.lineTo(skX + skW, skY + skH * 0.5);
          ctx.stroke();
        }
      }

      // Tall Skyscraper Radio / Cell Antenna Mast + Blinking Red Aviation Beacon!
      if (arch === 'glass' && h3d >= 80) {
        const ax = rx + bw - 16;
        const ay = ry + 14;
        ctx.strokeStyle = isNotebook ? theme.inkColor : '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax, ay - 34);
        ctx.stroke();
        const blink = Math.sin((t || 0) * 4.5 + (b.seed || 0)) > 0;
        ctx.fillStyle = blink ? '#ff1744' : '#7f1d1d';
        ctx.beginPath();
        ctx.arc(ax, ay - 35, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // ---- 3D CYLINDERS, CONICAL PINES, PALM TRUNKS, CACTI, FOUNTAINS, BOULDERS, TIRES, SEA BUOYS ----
    _draw3DCircularObstacle(ctx, c, cam, theme, t) {
      const isNotebook = theme.sketchMode === 'notebook';
      const isInk = theme.sketchMode === 'ink';
      const pt = this._proj(c.x, c.y, 0, cam);
      const sx = pt.x;
      const sy = pt.y;
      const r = c.r;
      const ry = r * TILT_Y;

      ctx.save();
      ctx.translate(sx, sy);

      // Long Dramatic Directional Ground Shadow (projected along low-sun ISO vector!)
      const shPt = this._proj(c.x + 28 * ISO.SHADOW_WX, c.y + 28 * ISO.SHADOW_WY, 0, cam);
      ctx.fillStyle = theme.shadowColor || (isNotebook ? 'rgba(27, 49, 97, 0.14)' : 'rgba(14, 12, 28, 0.42)');
      ctx.beginPath();
      ctx.ellipse((shPt.x - sx) * 0.7, (shPt.y - sy) * 0.7, r * 1.15, ry * 0.95, 0.25, 0, Math.PI * 2);
      ctx.fill();

      if (c.kind === 'buoy') {
        // Floating 3D Red/White Striped Navigational Sea Buoy + Blinking Beacon & Ripples!
        const bob = Math.sin((t || 0) * 3.8 + c.x * 0.02) * 3;
        const rip = ((t || 0) * 1.1 + c.x * 0.01) % 1;
        ctx.strokeStyle = `rgba(224, 248, 255, ${(1 - rip) * 0.65})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * (0.9 + rip * 0.75), ry * (0.9 + rip * 0.75), 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.translate(0, bob);
        // Floating conical buoy body
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.85, ry * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(-r * 0.72, -2);
        ctx.lineTo(r * 0.72, -2);
        ctx.lineTo(r * 0.45, -18);
        ctx.lineTo(-r * 0.45, -18);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.moveTo(-r * 0.45, -18);
        ctx.lineTo(r * 0.45, -18);
        ctx.lineTo(0, -34);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = isNotebook ? theme.inkColor : '#1e293b';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // Blinking navigation light on top
        const lit = Math.sin((t || 0) * 6 + c.y) > 0;
        ctx.fillStyle = lit ? '#fef08a' : '#78350f';
        ctx.beginPath();
        ctx.arc(0, -35, 3.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (c.kind === 'silo') {
        // Realistic Shaded Metallic Cylindrical Oil Storage Tank!
        const h = 62;
        const barrelGrad = ctx.createLinearGradient(-r, 0, r, 0);
        if (isNotebook) {
          barrelGrad.addColorStop(0, '#c6d5eb');
          barrelGrad.addColorStop(0.35, '#ffffff');
          barrelGrad.addColorStop(0.75, '#dce5f2');
          barrelGrad.addColorStop(1, '#aebed8');
        } else {
          barrelGrad.addColorStop(0, '#475569');
          barrelGrad.addColorStop(0.3, '#e2e8f0');
          barrelGrad.addColorStop(0.65, '#94a3b8');
          barrelGrad.addColorStop(1, '#334155');
        }
        ctx.fillStyle = barrelGrad;
        ctx.fillRect(-r, -h, r * 2, h);
        ctx.beginPath();
        ctx.ellipse(0, 0, r, ry, 0, 0, Math.PI);
        ctx.fill();

        // Welded horizontal steel tank seam bands
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
        ctx.lineWidth = 1.5;
        for (const z of [20, 40]) {
          ctx.beginPath();
          ctx.ellipse(0, -z, r, ry, 0, 0, Math.PI);
          ctx.stroke();
        }

        // Top metallic dome lid + safety hatch
        ctx.fillStyle = isNotebook ? '#ffffff' : isInk ? '#7a7f87' : '#cbd5e1';
        ctx.beginPath();
        ctx.ellipse(0, -h, r, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isNotebook ? theme.inkColor : '#334155';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // Industrial safety handrail ring & access hatch on top
        ctx.strokeStyle = isNotebook ? 'rgba(27,49,97,0.4)' : 'rgba(51, 65, 85, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, -h, r * 0.78, ry * 0.78, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#475569';
        ctx.fillRect(-8, -h - 6, 16, 10);

        ctx.strokeStyle = isNotebook ? theme.inkColor : '#334155';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r, -h);
        ctx.lineTo(-r, 0);
        ctx.moveTo(r, -h);
        ctx.lineTo(r, 0);
        ctx.stroke();
      } else if (c.kind === 'fountain') {
        // Realistic 3D Tiered Stone Plaza Fountain + Animated Ripples & Multi-Jet Spray!
        const h = 16;
        const rimGrad = ctx.createLinearGradient(-r, 0, r, 0);
        rimGrad.addColorStop(0, isNotebook ? '#b8cae6' : isInk ? '#52565c' : '#64748b');
        rimGrad.addColorStop(0.35, isNotebook ? '#eef4fc' : isInk ? '#9ca0a6' : '#cbd5e1');
        rimGrad.addColorStop(1, isNotebook ? '#a8bddb' : isInk ? '#44484e' : '#475569');
        ctx.fillStyle = rimGrad;
        ctx.beginPath();
        ctx.ellipse(0, 0, r, ry, 0, 0, Math.PI);
        ctx.fill();
        ctx.fillRect(-r, -h, r * 2, h);

        // Coping stone ledge
        ctx.fillStyle = isNotebook ? '#f4f8ff' : isInk ? '#a8acb2' : '#e2e8f0';
        ctx.beginPath();
        ctx.ellipse(0, -h, r, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isNotebook ? theme.inkColor : '#475569';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Deep shimmering basin water
        const basinG = ctx.createRadialGradient(-r * 0.2, -h - ry * 0.2, 4, 0, -h, r * 0.84);
        basinG.addColorStop(0, isNotebook ? 'rgba(96, 198, 250, 0.5)' : '#38bdf8');
        basinG.addColorStop(1, isNotebook ? 'rgba(56, 158, 230, 0.35)' : '#0369a1');
        ctx.fillStyle = basinG;
        ctx.beginPath();
        ctx.ellipse(0, -h, r * 0.82, ry * 0.82, 0, 0, Math.PI * 2);
        ctx.fill();

        // Animated concentric water ripples
        const rip = ((t || 0) * 1.4) % 1;
        ctx.strokeStyle = `rgba(224, 248, 255, ${(1 - rip) * 0.65})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, -h, r * (0.28 + rip * 0.48), ry * (0.28 + rip * 0.48), 0, 0, Math.PI * 2);
        ctx.stroke();

        // Tiered central carved stone pedestal
        ctx.fillStyle = isNotebook ? '#d2dff2' : '#94a3b8';
        ctx.fillRect(-r * 0.16, -h - 10, r * 0.32, 10);
        ctx.fillStyle = isNotebook ? '#ffffff' : '#cbd5e1';
        ctx.beginPath();
        ctx.ellipse(0, -h - 10, r * 0.28, ry * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isNotebook ? theme.inkColor : '#475569';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Animated Multi-Arc Sparkling Water Spray!
        const jetH = 22 + Math.sin((t || 0) * 8) * 4;
        ctx.strokeStyle = 'rgba(235, 250, 255, 0.92)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(0, -h - 10);
        ctx.lineTo(0, -h - jetH);
        ctx.stroke();
        ctx.lineWidth = 1.8;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(0, -h - jetH);
          ctx.quadraticCurveTo(side * r * 0.36, -h - jetH - 6, side * r * 0.5, -h + 2);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(0, -h - jetH, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (c.kind === 'tires') {
        // 3D Stacked Racing Tire Barrier!
        const h = 24;
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.ellipse(0, 0, r, ry, 0, 0, Math.PI);
        ctx.fill();
        ctx.fillRect(-r, -h, r * 2, h);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.ellipse(0, -h * 0.45, r, ry, 0, 0, Math.PI);
        ctx.stroke();

        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.ellipse(0, -h, r, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.setLineDash([12, 12]);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (c.kind === 'palm') {
        // Tall 3D Curved Palm Trunk + Crown Fronds!
        const trunkH = 56;
        ctx.strokeStyle = '#7c5539';
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(6, -trunkH * 0.5, 2, -trunkH);
        ctx.stroke();

        ctx.translate(2, -trunkH);
        for (let f = 0; f < 6; f++) {
          ctx.save();
          ctx.rotate((f * Math.PI) / 3 + 0.25);
          ctx.fillStyle = isNotebook ? '#68c47a' : f % 2 === 0 ? '#2b9348' : '#55a630';
          ctx.beginPath();
          ctx.ellipse(r * 0.65, 0, r * 0.72, r * 0.24, 0, 0, Math.PI * 2);
          ctx.fill();
          if (isNotebook) {
            ctx.strokeStyle = theme.inkColor;
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }
          ctx.restore();
        }
      } else if (c.kind === 'cactus') {
        // Tall 3D Standing Saguaro Cactus with Arms!
        const ch = 44;
        ctx.strokeStyle = isNotebook ? '#52b768' : '#2b7a3d';
        ctx.lineCap = 'round';
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -ch);
        ctx.stroke();
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(0, -ch * 0.45);
        ctx.lineTo(-14, -ch * 0.48);
        ctx.lineTo(-14, -ch * 0.8);
        ctx.moveTo(0, -ch * 0.58);
        ctx.lineTo(13, -ch * 0.6);
        ctx.lineTo(13, -ch * 0.9);
        ctx.stroke();
      } else if (c.kind === 'oak' || c.kind === 'autumn') {
        // Pins 1, 2, 9, 10 Lush Spherical Oak & Golden-Autumn Trees!
        const isAut = c.kind === 'autumn';
        ctx.fillStyle = '#5c3f2b';
        ctx.fillRect(-3.5, -16, 7, 16);
        const cDark = isNotebook ? '#68c47a' : isAut ? '#9a5a24' : '#355e36';
        const cMid = isNotebook ? '#8ad698' : isAut ? '#c87e2c' : '#4e8042';
        const cLit = isNotebook ? '#b8ebc2' : isAut ? '#e3a842' : '#74a353';
        ctx.fillStyle = cDark;
        ctx.beginPath(); ctx.arc(2, -24, r * 0.78, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = cMid;
        ctx.beginPath(); ctx.arc(-2, -28, r * 0.72, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = cLit;
        ctx.beginPath(); ctx.arc(-5, -32, r * 0.46, 0, Math.PI * 2); ctx.fill();
        if (isNotebook) {
          ctx.strokeStyle = theme.inkColor;
          ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.arc(-1, -27, r * 0.75, 0, Math.PI * 2); ctx.stroke();
        }
      } else if (c.kind === 'umbrella') {
        // Pin 9 & 10 Plaza Café Umbrella Table!
        ctx.fillStyle = '#334155';
        ctx.fillRect(-1.8, -16, 3.6, 16);
        ctx.fillStyle = isNotebook ? '#fde047' : '#e6a62e';
        ctx.beginPath();
        ctx.ellipse(0, -18, 15, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isNotebook ? theme.inkColor : 'rgba(255, 250, 235, 0.65)';
        ctx.lineWidth = 1.3;
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 4;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * -14, -18 + Math.sin(a) * -10);
          ctx.lineTo(Math.cos(a) * 14, -18 + Math.sin(a) * 10);
          ctx.stroke();
        }
      } else if (c.kind === 'snowpine' || c.kind === 'pine') {
        // True 3D Stacked Conical Alpine Pine Tree!
        const isSnow = c.kind === 'snowpine';
        // Trunk
        ctx.fillStyle = '#5c3d28';
        ctx.fillRect(-5, -14, 10, 14);
        const tiers = [
          { z: 12, rad: r * 1.0, col: isNotebook ? '#6cc27c' : isInk ? '#343936' : '#143d2e' },
          { z: 28, rad: r * 0.82, col: isNotebook ? '#8ad698' : isInk ? '#484e4a' : '#1e5742' },
          { z: 44, rad: r * 0.6, col: isNotebook ? '#ade6b8' : isInk ? '#626863' : '#2d7a5b' },
          { z: 58, rad: r * 0.36, col: isSnow ? '#ffffff' : isNotebook ? '#d4f5da' : '#40916c' }
        ];
        tiers.forEach((tr, ti) => {
          ctx.fillStyle = tr.col;
          ctx.beginPath();
          const pts = 7;
          for (let k = 0; k < pts * 2; k++) {
            const a = ti * 0.4 + (k * Math.PI) / pts;
            const rr = k % 2 === 0 ? tr.rad : tr.rad * 0.62;
            const px = Math.cos(a) * rr;
            const py = -tr.z + Math.sin(a) * rr * TILT_Y;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          if (isNotebook || isInk) {
            ctx.strokeStyle = theme.inkColor;
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
        });
      } else if (c.kind === 'rock') {
        // Faceted 3D Mountain Granite Boulder (Snow-Capped in Winter) / Red Sandstone Crag in Desert!
        const h = r * 0.78;
        const isSnowBiome = Boolean(theme.snow || theme.id === 'snow' || theme.id === 'winter');
        const darkFace = isNotebook ? '#c4d2e6' : isInk ? '#3d4147' : isSnowBiome ? '#475569' : '#63331a';
        const midFace = isNotebook ? '#dfe8f5' : isInk ? '#5c6168' : isSnowBiome ? '#64748b' : '#96512c';
        const litTop = isNotebook ? '#ffffff' : isInk ? '#7e848c' : isSnowBiome ? '#f1f5f9' : '#c87c4b';

        // Jagged faceted rock silhouette
        ctx.fillStyle = darkFace;
        ctx.beginPath();
        ctx.moveTo(-r * 0.98, 2);
        ctx.lineTo(-r * 0.76, -h * 0.72);
        ctx.lineTo(-r * 0.14, -h * 1.04);
        ctx.lineTo(r * 0.62, -h * 0.82);
        ctx.lineTo(r * 0.96, 0);
        ctx.lineTo(r * 0.45, ry * 0.56);
        ctx.lineTo(-r * 0.48, ry * 0.52);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = isNotebook ? theme.inkColor : 'rgba(15, 23, 42, 0.48)';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // Mid-lit left/center geological rock plane
        ctx.fillStyle = midFace;
        ctx.beginPath();
        ctx.moveTo(-r * 0.92, 0);
        ctx.lineTo(-r * 0.72, -h * 0.68);
        ctx.lineTo(-r * 0.14, -h * 0.98);
        ctx.lineTo(r * 0.24, -h * 0.25);
        ctx.lineTo(-r * 0.4, ry * 0.36);
        ctx.closePath();
        ctx.fill();

        // Sunlit top ridge facet (or fresh white snow cap on winter mountains!)
        ctx.fillStyle = litTop;
        ctx.beginPath();
        ctx.moveTo(-r * 0.68, -h * 0.66);
        ctx.lineTo(-r * 0.14, -h * 1.0);
        ctx.lineTo(r * 0.56, -h * 0.78);
        ctx.lineTo(r * 0.18, -h * 0.36);
        ctx.lineTo(-r * 0.32, -h * 0.4);
        ctx.closePath();
        ctx.fill();
      } else {
        // 3D Lush Park Tree (Trunk + Raised Canopy)
        ctx.fillStyle = '#5c3d28';
        ctx.fillRect(-4, -22, 8, 22);
        ctx.fillStyle = isNotebook ? '#78cc88' : isInk ? '#454a46' : '#2d6a4f';
        ctx.beginPath();
        ctx.ellipse(0, -28, r, ry * 1.05, 0, 0, Math.PI * 2);
        ctx.fill();
        if (isNotebook || isInk) {
          ctx.strokeStyle = theme.inkColor;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.fillStyle = isNotebook ? '#b8ebc2' : isInk ? '#6c736d' : '#52b788';
        ctx.beginPath();
        ctx.ellipse(-r * 0.2, -34, r * 0.56, ry * 0.58, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    // ---- 3D STACKED PLAYER VEHICLES (Sport, Supercar, Muscle, SUV, Leaning Motorcycle, Offshore Speedboat!) ----
    _draw3DPlayerCar(ctx, p, joystick, cam, theme, t) {
      // ---- ACTIVE HARBOR GET-OUT & SPRINT-TO-BOAT SEQUENCE! ----
      if (p.boarding) {
        const b = p.boarding;
        // 1. Draw the parked getaway car left on the concrete quay
        if (b.toBoat) {
          this._draw3DParkedCar(
            ctx,
            { x: b.parkedX, y: b.parkedY, angle: b.parkedAngle, color: (b.parkedColor && b.parkedColor.main) || '#a6342e' },
            cam,
            theme
          );
        } else {
          // Returning from sea -> show the parked car waiting on the quay
          this._draw3DParkedCar(
            ctx,
            { x: b.targetX, y: b.targetY, angle: b.targetAngle, color: (p.color && p.color.main) || '#a6342e' },
            cam,
            theme
          );
        }

        // 2. Draw the driver sprinting along the wooden pier toward the boat (or car)!
        const isNotebook = theme.sketchMode === 'notebook';
        const frac = TK.clamp(b.t / b.duration, 0, 1);
        const leapZ = frac > 0.82 ? Math.sin(((frac - 0.82) / 0.18) * Math.PI) * 14 : 0;
        const base = this._proj(b.runnerX, b.runnerY, leapZ, cam);
        const sh = this._proj(b.runnerX + (12 + leapZ * 0.5) * ISO.SHADOW_WX, b.runnerY + (12 + leapZ * 0.5) * ISO.SHADOW_WY, 0, cam);
        const stride = Math.sin(b.runnerPhase || 0);
        const bob = Math.abs(stride) * 2.2;
        const rx = base.x;
        const ry = base.y;

        ctx.save();
        // Ground shadow
        ctx.strokeStyle = isNotebook ? 'rgba(27,49,97,0.18)' : (theme.shadowColor || 'rgba(10,12,18,0.4)');
        ctx.lineWidth = 4.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(rx, ry + leapZ);
        ctx.lineTo(sh.x, sh.y);
        ctx.stroke();

        // Fast sprinting legs
        const legSwing = stride * 5.2;
        ctx.strokeStyle = isNotebook ? theme.inkColor : '#1f2630';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(rx - 1.5, ry - 7 - bob);
        ctx.lineTo(rx - 1.5 - legSwing, ry - 0.5);
        ctx.moveTo(rx + 1.5, ry - 7 - bob);
        ctx.lineTo(rx + 1.5 + legSwing, ry - 0.5);
        ctx.stroke();

        // Driver jacket torso
        ctx.fillStyle = isNotebook ? '#ffffff' : '#c84b31';
        ctx.beginPath();
        ctx.roundRect(rx - 3.8, ry - 15 - bob, 7.6, 8.4, 2.4);
        ctx.fill();
        if (isNotebook) {
          ctx.strokeStyle = theme.inkColor;
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }

        // Fast pumping arms
        ctx.strokeStyle = isNotebook ? theme.inkColor : '#e5c1a1';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(rx - 3.8, ry - 13.5 - bob);
        ctx.lineTo(rx - 4.4 + legSwing * 0.7, ry - 7.8 - bob);
        ctx.moveTo(rx + 3.8, ry - 13.5 - bob);
        ctx.lineTo(rx + 4.4 - legSwing * 0.7, ry - 7.8 - bob);
        ctx.stroke();

        // Head + hair
        ctx.fillStyle = isNotebook ? '#ffffff' : '#e5c1a1';
        ctx.beginPath();
        ctx.arc(rx, ry - 18.2 - bob, 2.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = isNotebook ? theme.inkColor : '#1f1b18';
        ctx.beginPath();
        ctx.arc(rx, ry - 18.9 - bob, 2.7, Math.PI * 1.05, Math.PI * 1.95);
        ctx.fill();
        ctx.restore();
        return;
      }

      const isNotebook = theme.sketchMode === 'notebook';
      const isInk = theme.sketchMode === 'ink';
      const pt = this._proj(p.x, p.y, 0, cam);
      const sx = pt.x;
      const sy = pt.y;
      const vType = p.vehicleType || 'sport';
      const col = p.color || TK.VEHICLE_COLORS[0];

      ctx.save();
      ctx.translate(sx, sy);

      // Steering guide arc on tilted ground plane (aligned with screen joystick!)
      if (joystick && joystick.active) {
        ctx.save();
        ctx.scale(1, TILT_Y);
        const guideAngle = Math.atan2(joystick.dy / TILT_Y, joystick.dx);
        ctx.rotate(guideAngle);
        ctx.strokeStyle = isNotebook ? 'rgba(218, 80, 20, 0.72)' : 'rgba(255, 190, 11, 0.68)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, 35, -0.45, 0.45);
        ctx.stroke();
        ctx.fillStyle = isNotebook ? '#d84315' : '#ffbe0b';
        ctx.beginPath();
        ctx.moveTo(42, 0);
        ctx.lineTo(35, -5);
        ctx.lineTo(35, 5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Garage / Harbor Transformation Ring Pulse OR Active Power-Up Halo!
      if (p.swapFlashTimer > 0) {
        const prog = 1 - p.swapFlashTimer / 0.85;
        ctx.save();
        ctx.scale(1, TILT_Y);
        ctx.strokeStyle = p.isBoat ? '#38bdf8' : col.main;
        ctx.globalAlpha = 1 - prog;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(0, 0, 24 + prog * 34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (p.jammerTimer > 0 || p.nitroTimer > 0) {
        ctx.save();
        ctx.scale(1, TILT_Y);
        ctx.strokeStyle =
          p.jammerTimer > 0
            ? `rgba(213, 0, 249, ${0.55 + 0.35 * Math.sin(t * 14)})`
            : `rgba(0, 200, 255, ${0.55 + 0.35 * Math.sin(t * 18)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 30, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const flashWhite = p.invulnTimer > 0.2;
      const bodyDark = flashWhite ? '#e2e8f0' : p.empSlowTimer > 0 ? '#5b21b6' : col.dark;
      const bodyMain = flashWhite ? '#ffffff' : p.empSlowTimer > 0 ? '#7c3aed' : col.main;
      const roofCol = flashWhite ? '#ffffff' : col.roof;
      const stripeCol = col.stripe || '#ffbe0b';
      const isoAngle = ISO.ANGLE + p.angle;

      // Helper: draw one horizontal 3D vehicle slice at elevation z in isometric space!
      const slice = (z, fn) => {
        ctx.save();
        ctx.translate(0, -z);
        ctx.scale(1, TILT_Y);
        ctx.rotate(isoAngle);
        fn();
        ctx.restore();
      };

      // ====================================================
      // 1. 3D OFFSHORE RACING SPEEDBOAT (HIZ TEKNESİ!)
      // ====================================================
      if (vType === 'boat') {
        const bob = Math.sin((t || 0) * 7.5) * 1.8;
        const bankY = (p.leanAngle || 0) * 2.5;

        // Animated foaming water halo around hull
        ctx.save();
        ctx.scale(1, TILT_Y);
        ctx.rotate(isoAngle);
        ctx.fillStyle = 'rgba(224, 248, 255, 0.38)';
        ctx.beginPath();
        ctx.moveTo(28, 0);
        ctx.quadraticCurveTo(10, -15, -24, -12);
        ctx.lineTo(-24, 12);
        ctx.quadraticCurveTo(10, 15, 28, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        const drawHullShape = (scaleX, scaleY) => {
          ctx.beginPath();
          ctx.moveTo(26 * scaleX, 0);
          ctx.quadraticCurveTo(12 * scaleX, -11 * scaleY, -12 * scaleX, -11.5 * scaleY);
          ctx.lineTo(-23 * scaleX, -9.5 * scaleY);
          ctx.lineTo(-23 * scaleX, 9.5 * scaleY);
          ctx.lineTo(-12 * scaleX, 11.5 * scaleY);
          ctx.quadraticCurveTo(12 * scaleX, 11 * scaleY, 26 * scaleX, 0);
          ctx.closePath();
        };

        // z = 2..5: White fiberglass deep-V lower hull chine
        slice(2 + bob, () => {
          ctx.fillStyle = '#cbd5e1';
          drawHullShape(1.0, 1.0);
          ctx.fill();
        });
        slice(6 + bob, () => {
          ctx.fillStyle = '#f8fafc';
          drawHullShape(0.98, 0.98);
          ctx.fill();
          if (isNotebook || isInk) {
            ctx.strokeStyle = theme.inkColor;
            ctx.lineWidth = 1.6;
            ctx.stroke();
          }
          // Twin metallic outboard engines on transom!
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(-27, -7, 6, 5);
          ctx.fillRect(-27, 2, 6, 5);
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(-26, -6, 3, 3);
          ctx.fillRect(-26, 3, 3, 3);
        });
        // z = 10: Painted Speedboat Upper Deck + Racing Bow Stripe!
        slice(10 + bob, () => {
          ctx.translate(0, bankY * 0.4);
          ctx.fillStyle = bodyMain;
          drawHullShape(0.92, 0.9);
          ctx.fill();
          ctx.fillStyle = stripeCol;
          ctx.beginPath();
          ctx.moveTo(22, 0);
          ctx.lineTo(-16, -2.5);
          ctx.lineTo(-16, 2.5);
          ctx.closePath();
          ctx.fill();
          // Recessed cockpit bench
          ctx.fillStyle = '#1e293b';
          this._roundRect(ctx, -14, -6.5, 16, 13, 3);
          ctx.fill();
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(-12, -5, 5, 10);
        });
        // z = 14: Wrap-around Tinted Marine Windshield + Bow Navigation Light!
        slice(14 + bob, () => {
          ctx.translate(0, bankY * 0.7);
          ctx.strokeStyle = 'rgba(125, 226, 255, 0.92)';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(-2, -7.5);
          ctx.quadraticCurveTo(8, 0, -2, 7.5);
          ctx.stroke();
          // Pilot helmet inside cockpit
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(-6, 0, 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(-4, -2.5, 2.5, 5);
        });

        ctx.restore();
        return;
      }

      // ====================================================
      // 2. 3D LEANING STREET SUPERBIKE (MOTOSİKLET!)
      // ====================================================
      if (vType === 'moto') {
        const lean = (p.leanAngle || 0) * 5.2;

        // Compact narrow motorcycle drop shadow
        ctx.save();
        ctx.translate(8, 5);
        ctx.scale(1, TILT_Y);
        ctx.rotate(isoAngle);
        ctx.fillStyle = isNotebook ? 'rgba(27, 49, 97, 0.18)' : 'rgba(0, 0, 0, 0.42)';
        this._roundRect(ctx, -17, -6, 34, 12, 5);
        ctx.fill();
        ctx.restore();

        // z = 2: Chunky Black Front & Rear Motorcycle Tires + Twin Chrome Exhausts
        slice(2, () => {
          ctx.fillStyle = '#090c12';
          this._roundRect(ctx, -17, -3.6, 11, 7.2, 3);
          ctx.fill();
          ctx.save();
          ctx.translate(12, 0);
          ctx.rotate(p.steerVisual * 0.42);
          this._roundRect(ctx, -5, -3.2, 10, 6.4, 3);
          ctx.fill();
          ctx.restore();
          // Twin metallic exhaust mufflers
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(-15, -5.5, 9, 2);
          ctx.fillRect(-15, 3.5, 9, 2);
        });

        // z = 7..11: Sculpted Sportbike Fairing & Fuel Tank (leaning into turns!)
        slice(7, () => {
          ctx.translate(0, lean * 0.45);
          ctx.fillStyle = bodyDark;
          this._roundRect(ctx, -13, -5.5, 26, 11, 5);
          ctx.fill();
        });
        slice(11, () => {
          ctx.translate(0, lean * 0.72);
          ctx.fillStyle = bodyMain;
          this._roundRect(ctx, -12, -5.2, 25, 10.4, 5);
          ctx.fill();
          if (isNotebook || isInk) {
            ctx.strokeStyle = theme.inkColor;
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
          // Bright front headlight & tail brake LED
          ctx.fillStyle = '#fffde7';
          ctx.fillRect(11.5, -2.5, 2.5, 5);
          ctx.fillStyle = '#ff1744';
          ctx.fillRect(-13, -2.5, 2, 5);
          // Handlebars + Windscreen
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(6, -8.5);
          ctx.lineTo(6, 8.5);
          ctx.stroke();
          ctx.fillStyle = 'rgba(135, 225, 255, 0.78)';
          ctx.fillRect(7, -3.5, 4.5, 7);
        });

        // z = 16..20: Biker Rider Jacket & Aerodynamic Racing Helmet leaning dynamically!
        slice(16, () => {
          ctx.translate(0, lean);
          // Rider leather jacket torso & arms gripping bars
          ctx.fillStyle = '#1e293b';
          this._roundRect(ctx, -8, -5.5, 13, 11, 4);
          ctx.fill();
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(0, -4.5);
          ctx.lineTo(6, -7.5);
          ctx.moveTo(0, 4.5);
          ctx.lineTo(6, 7.5);
          ctx.stroke();
          // Racing stripe on back
          ctx.fillStyle = stripeCol;
          ctx.fillRect(-6, -1.8, 8, 3.6);
        });
        slice(21, () => {
          ctx.translate(0, lean * 1.15);
          // Glossy Racing Helmet + Tinted Visor
          ctx.fillStyle = roofCol;
          ctx.beginPath();
          ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(2.5, 0, 3.2, -Math.PI * 0.45, Math.PI * 0.45);
          ctx.fill();
        });

        ctx.restore();
        return;
      }

      // ====================================================
      // 3. 3D STACKED CARS (Sport, Supercar, Muscle, Armored SUV 4x4!)
      // ====================================================
      const isSuper = vType === 'supercar';
      const isMuscle = vType === 'muscle';
      const isSuv = vType === 'suv';
      const hl = p.length * 0.5;
      const hw = p.width * 0.5;

      // 3D Ground Drop Shadow (long low-sun offset)
      ctx.save();
      ctx.translate(10, 6);
      ctx.scale(1, TILT_Y);
      ctx.rotate(isoAngle);
      ctx.fillStyle = theme.shadowColor || (isNotebook ? 'rgba(27, 49, 97, 0.18)' : 'rgba(12, 10, 26, 0.52)');
      this._roundRect(ctx, -hl - 1, -hw - 1, p.length + 2, p.width + 2, isSuv ? 4 : 6);
      ctx.fill();
      ctx.restore();

      // z = 2: Tires & Dark Undercarriage
      slice(2, () => {
        ctx.fillStyle = '#0c0f14';
        ctx.fillRect(-hl + 5, -hw - 2, 10, 4.5);
        ctx.fillRect(-hl + 5, hw - 2.5, 10, 4.5);
        for (const wy of [-hw, hw]) {
          ctx.save();
          ctx.translate(hl - 10, wy);
          ctx.rotate(p.steerVisual * 0.38);
          ctx.fillRect(-4.5, -2.2, 9, 4.5);
          ctx.restore();
        }
        this._roundRect(ctx, -hl + 1, -hw + 1, p.length - 2, p.width - 2, 5);
        ctx.fill();
      });

      // z = 5..9: 3D Extruded Lower Chassis & Bumpers
      const bodyLayers = isSuv ? [5, 9, 13] : [5, 8];
      bodyLayers.forEach((z, idx) => {
        slice(z, () => {
          ctx.fillStyle = idx === 0 ? bodyDark : bodyMain;
          this._roundRect(ctx, -hl, -hw, p.length, p.width, isSuv ? 4 : 6);
          ctx.fill();
          if (idx === bodyLayers.length - 1 && (isNotebook || isInk)) {
            ctx.strokeStyle = theme.inkColor;
            ctx.lineWidth = 1.8;
            ctx.stroke();
          }
          // SUV Front Steel Bullbar & Rear Spare Wheel
          if (isSuv && idx >= 1) {
            ctx.fillStyle = '#475569';
            ctx.fillRect(hl - 1, -hw + 2, 3.5, p.width - 4);
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(-hl - 4, -5.5, 4.5, 11);
          }
          // Headlights & Taillights
          ctx.fillStyle = '#fffde7';
          ctx.fillRect(hl - 3, -hw + 2.5, 3, 4.5);
          ctx.fillRect(hl - 3, hw - 7, 3, 4.5);
          ctx.fillStyle = '#ff1744';
          ctx.fillRect(-hl, -hw + 2.5, 2.5, 4.5);
          ctx.fillRect(-hl, hw - 7, 2.5, 4.5);
        });
      });

      // z = 11 (or 15 for SUV): Hood, Engine Deck, Racing Stripes & Aero Details!
      slice(isSuv ? 16 : 11, () => {
        ctx.fillStyle = bodyMain;
        this._roundRect(ctx, -hl + 1, -hw + 0.8, p.length - 2, p.width - 1.6, isSuv ? 3 : 5);
        ctx.fill();

        if (isMuscle) {
          // Twin Classic Muscle Stripes + Protruding Chrome Supercharger Hood Blower!
          ctx.fillStyle = stripeCol;
          ctx.fillRect(-hl + 3, -4.5, p.length - 6, 3);
          ctx.fillRect(-hl + 3, 1.5, p.length - 6, 3);
          ctx.fillStyle = '#cbd5e1';
          ctx.fillRect(6, -3.5, 9, 7);
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(13.5, -2.5, 2, 5);
        } else if (isSuper) {
          // Wedge Exotic Side Vents + Glass Rear Engine Louvres + Wide GT Wing!
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(-15, -5.5, 11, 11);
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 1.2;
          for (let lx = -13; lx <= -6; lx += 3.5) {
            ctx.beginPath();
            ctx.moveTo(lx, -5);
            ctx.lineTo(lx, 5);
            ctx.stroke();
          }
          ctx.fillStyle = stripeCol;
          ctx.fillRect(4, -2, 16, 4);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(-hl - 1, -hw - 1, 5, p.width + 2);
        } else if (!isSuv) {
          // Classic Sport Coupe Center Stripe + Rear Spoiler Wing
          ctx.fillStyle = stripeCol;
          ctx.fillRect(-hl + 2, -2.5, p.length - 4, 5);
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(-hl - 0.5, -hw, 4, p.width);
        }
      });

      // Raised 3D Cabin Greenhouse & Windshields
      const cabZ = isSuv ? 20 : isSuper ? 13.5 : 14;
      slice(cabZ, () => {
        ctx.fillStyle = '#0f172a';
        const cx0 = isSuv ? -hl + 5 : isSuper ? -6 : -11;
        const cw = isSuv ? p.length - 13 : isSuper ? 18 : 21;
        this._roundRect(ctx, cx0, -hw + 2.5, cw, p.width - 5, 4);
        ctx.fill();
        ctx.fillStyle = 'rgba(130, 225, 255, 0.68)';
        ctx.fillRect(cx0 + cw - 6.5, -hw + 4, 4.5, p.width - 8);
      });

      // Sculpted 3D Roof Top (+ SUV Roof Cargo Rack!)
      const topZ = isSuv ? 23 : isSuper ? 16 : 17;
      slice(topZ, () => {
        ctx.fillStyle = roofCol;
        const rx0 = isSuv ? -hl + 6 : isSuper ? -4 : -9;
        const rw = isSuv ? p.length - 18 : isSuper ? 10 : 13;
        this._roundRect(ctx, rx0, -hw + 4, rw, p.width - 8, 3);
        ctx.fill();

        if (isSuv) {
          // Metal Off-Road Roof Cargo Rack + Front Light Bar!
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 1.6;
          ctx.strokeRect(rx0 + 2, -hw + 5.5, rw - 6, p.width - 11);
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(rx0 + rw - 2, -hw + 6, 2.5, p.width - 12);
        } else {
          ctx.fillStyle = stripeCol;
          ctx.fillRect(rx0 + 0.5, -2.2, rw - 1, 4.4);
        }
      });

      ctx.restore();
    }

    // ---- 3D STACKED POLICE CAR & COAST-GUARD BOAT (WITH FULL 3D BARREL-ROLL / TAKLA ANIMATION!) ----
    _draw3DPoliceCar(ctx, p, cam, theme) {
      const spec = p.spec;
      const redOn = Math.sin(p.sirenPhase) > 0;
      const isNotebook = theme.sketchMode === 'notebook';
      const isInk = theme.sketchMode === 'ink';
      const pt = this._proj(p.x, p.y, 0, cam);
      const sx = pt.x;
      const sy = pt.y;
      const isoAngle = ISO.ANGLE + p.angle;

      const hl = p.length / 2;
      const hw = p.width / 2;
      const isSwat = p.type === 'swat';

      ctx.save();
      ctx.translate(sx, sy);

      // 1. Ground Shadow (stays on ground & shrinks as airborne flipping car rises!)
      const zLift = p.flipping ? Math.max(0, p.z) : 0;
      const shadowScale = TK.clamp(1 - zLift * 0.006, 0.55, 1);
      ctx.save();
      ctx.translate(10 + zLift * 0.35, 6 + zLift * 0.18);
      ctx.scale(shadowScale, shadowScale * TILT_Y);
      ctx.rotate(isoAngle);
      ctx.fillStyle = theme.shadowColor || (isNotebook ? 'rgba(27, 49, 97, 0.18)' : 'rgba(12, 10, 26, 0.48)');
      this._roundRect(ctx, -hl, -hw, p.length, p.width, 5);
      ctx.fill();
      ctx.restore();

      const bodyMain =
        p.stunTimer > 0
          ? '#6d28d9'
          : isNotebook
          ? '#204286'
          : isInk
          ? '#1e2024'
          : spec.bodyColor;
      const bodyDark = p.stunTimer > 0 ? '#4c1d95' : '#0b101b';
      const roofLight = isSwat ? (isNotebook ? '#395a9c' : spec.accentColor) : isNotebook ? '#ffffff' : spec.accentColor;

      // ---- AIRBORNE 3D BARREL-ROLL / TAKLA RENDERING ----
      if (p.flipping) {
        ctx.save();
        ctx.translate(0, -zLift - 10);
        ctx.scale(1, TILT_Y);
        ctx.rotate(isoAngle);

        const cosR = Math.cos(p.rollAngle);
        const sinR = Math.sin(p.rollAngle);
        const bodyThick = isSwat ? 16 : 11;

        // Project 3D roll width foreshortening (flips between Roof -> Side -> Undercarriage!)
        const projW = Math.max(8, Math.abs(cosR) * p.width + Math.abs(sinR) * bodyThick);
        const phw = projW * 0.5;

        if (cosR < -0.15) {
          // UPSIDE DOWN! Show dark metallic undercarriage, axles, exhaust & 4 spinning wheels!
          ctx.fillStyle = '#111622';
          this._roundRect(ctx, -hl, -phw, p.length, projW, 5);
          ctx.fill();
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 2;
          ctx.stroke();

          // Axles & Exhaust Pipe
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(-hl + 9, -phw - 1);
          ctx.lineTo(-hl + 9, phw + 1);
          ctx.moveTo(hl - 9, -phw - 1);
          ctx.lineTo(hl - 9, phw + 1);
          ctx.moveTo(-hl + 4, 2);
          ctx.lineTo(hl - 10, 2);
          ctx.stroke();

          // 4 Exposed Spinning Wheels!
          ctx.fillStyle = '#05070a';
          ctx.fillRect(-hl + 4, -phw - 3, 10, 5);
          ctx.fillRect(-hl + 4, phw - 2, 10, 5);
          ctx.fillRect(hl - 14, -phw - 3, 10, 5);
          ctx.fillRect(hl - 14, phw - 2, 10, 5);
        } else if (Math.abs(cosR) <= 0.35) {
          // ON ITS SIDE! Show Side Profile (door, side windows, wheels & roof lightbar sticking sideways!)
          ctx.fillStyle = bodyMain;
          this._roundRect(ctx, -hl, -phw, p.length, projW, 4);
          ctx.fill();
          ctx.fillStyle = roofLight;
          ctx.fillRect(-hl * 0.45, -phw + 1, p.length * 0.48, projW - 2);
          // Flashing roof beacon protruding sideways
          ctx.fillStyle = redOn ? '#ff1744' : '#2979ff';
          ctx.fillRect(-3, sinR > 0 ? -phw - 4 : phw, 6, 4);
        } else {
          // UPRIGHT / TILTED MID-ROLL
          ctx.fillStyle = bodyMain;
          this._roundRect(ctx, -hl, -phw, p.length, projW, 5);
          ctx.fill();
          ctx.fillStyle = roofLight;
          ctx.fillRect(-hl * 0.42, -phw + 1.5, p.length * 0.46, projW - 3);
          ctx.fillStyle = redOn ? '#ff1744' : '#2979ff';
          ctx.fillRect(-3, -phw + 2, 6, projW - 4);
        }

        ctx.restore();
        ctx.restore();
        return;
      }

      // ---- 3D POLICE COAST-GUARD INTERCEPTOR PATROL BOAT! ----
      if (p.isBoat) {
        const bob = Math.sin(p.sirenPhase * 0.7) * 1.6;
        const sliceBoat = (z, fn) => {
          ctx.save();
          ctx.translate(0, -z);
          ctx.scale(1, TILT_Y);
          ctx.rotate(isoAngle);
          fn();
          ctx.restore();
        };
        const drawPatrolHull = (sxScale, syScale) => {
          ctx.beginPath();
          ctx.moveTo(26 * sxScale, 0);
          ctx.quadraticCurveTo(12 * sxScale, -11 * syScale, -12 * sxScale, -11.5 * syScale);
          ctx.lineTo(-23 * sxScale, -10 * syScale);
          ctx.lineTo(-23 * sxScale, 10 * syScale);
          ctx.lineTo(-12 * sxScale, 11.5 * syScale);
          ctx.quadraticCurveTo(12 * sxScale, 11 * syScale, 26 * sxScale, 0);
          ctx.closePath();
        };

        // White hull chine + Navy Blue Coast-Guard Deck + Red Stripe
        sliceBoat(3 + bob, () => {
          ctx.fillStyle = '#e2e8f0';
          drawPatrolHull(1, 1);
          ctx.fill();
        });
        sliceBoat(7 + bob, () => {
          ctx.fillStyle = p.stunTimer > 0 ? '#6d28d9' : '#0f2744';
          drawPatrolHull(0.96, 0.96);
          ctx.fill();
          if (isNotebook || isInk) {
            ctx.strokeStyle = theme.inkColor;
            ctx.lineWidth = 1.6;
            ctx.stroke();
          }
          // Twin outboards
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(-26, -7, 5, 5);
          ctx.fillRect(-26, 2, 5, 5);
          // Bold Coast-Guard red/white bow chevrons
          ctx.fillStyle = '#ff3358';
          ctx.fillRect(6, -8.5, 4.5, 17);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(11.5, -7, 3, 14);
        });
        // Raised White Bridge Cabin + Tinted Windshield
        sliceBoat(12 + bob, () => {
          ctx.fillStyle = '#0b1220';
          this._roundRect(ctx, -12, -8, 18, 16, 3);
          ctx.fill();
          ctx.fillStyle = '#f8fafc';
          this._roundRect(ctx, -11, -6.5, 13, 13, 2.5);
          ctx.fill();
        });
        // Flashing Marine Radar Siren Bar!
        sliceBoat(17 + bob, () => {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(-5, -7, 6, 14);
          ctx.fillStyle = redOn ? '#ff1744' : '#550a18';
          ctx.fillRect(-4.5, -6.5, 5, 6);
          ctx.fillStyle = !redOn ? '#2979ff' : '#0b2254';
          ctx.fillRect(-4.5, 0.5, 5, 6);
          if (p.stunTimer <= 0) {
            const sColor = redOn ? 'rgba(255, 23, 68, 0.4)' : 'rgba(41, 121, 255, 0.42)';
            const sGrad = ctx.createRadialGradient(0, redOn ? -6 : 6, 2, 0, redOn ? -6 : 6, 38);
            sGrad.addColorStop(0, sColor);
            sGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = sGrad;
            ctx.beginPath();
            ctx.arc(0, redOn ? -6 : 6, 38, 0, Math.PI * 2);
            ctx.fill();
          }
        });

        ctx.restore();
        if (p.health < p.maxHealth) {
          const pct = TK.clamp(p.health / p.maxHealth, 0, 1);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
          ctx.fillRect(sx - 16, sy - 38, 32, 4);
          ctx.fillStyle = pct > 0.45 ? '#ffbe0b' : '#ff3358';
          ctx.fillRect(sx - 15, sy - 37, 30 * pct, 2);
        }
        return;
      }

      // ---- NORMAL UPRIGHT 3D STACKED POLICE VEHICLE ----
      const slice = (z, fn) => {
        ctx.save();
        ctx.translate(0, -z);
        ctx.scale(1, TILT_Y);
        ctx.rotate(isoAngle);
        fn();
        ctx.restore();
      };

      // z = 2: Tires & Base
      slice(2, () => {
        ctx.fillStyle = '#090b10';
        ctx.fillRect(-hl + 5, -hw - 2, 9, 4);
        ctx.fillRect(-hl + 5, hw - 2, 9, 4);
        ctx.fillRect(hl - 14, -hw - 2, 9, 4);
        ctx.fillRect(hl - 14, hw - 2, 9, 4);
        this._roundRect(ctx, -hl + 1, -hw + 1, p.length - 2, p.width - 2, 5);
        ctx.fill();
      });

      // z = 5..10: 3D Lower & Upper Body
      const bodyHeights = isSwat ? [5, 9, 13, 17] : [5, 9, 12];
      bodyHeights.forEach((z, idx) => {
        slice(z, () => {
          ctx.fillStyle = idx === 0 ? bodyDark : bodyMain;
          this._roundRect(ctx, -hl, -hw, p.length, p.width, isSwat ? 4 : 6);
          ctx.fill();
          if (idx === bodyHeights.length - 1 && (isNotebook || isInk)) {
            ctx.strokeStyle = theme.inkColor;
            ctx.lineWidth = 1.8;
            ctx.stroke();
          }

          if (isSwat && idx >= 1) {
            ctx.fillStyle = roofLight;
            ctx.fillRect(-hl + 4, -hw + 3, p.length - 12, p.width - 6);
            ctx.fillStyle = '#94a3b8';
            ctx.fillRect(hl - 2, -hw + 1, 4, p.width - 2);
            if (idx === bodyHeights.length - 1) {
              ctx.fillStyle = spec.stripeColor;
              ctx.fillRect(-hl + 6, -2.5, p.length - 16, 5);
            }
          } else if (!isSwat && idx >= 1) {
            ctx.fillStyle = roofLight;
            ctx.fillRect(-hl * 0.45, -hw + 1, p.length * 0.48, p.width - 2);
            ctx.fillStyle = isNotebook ? '#1b3161' : spec.stripeColor;
            ctx.fillRect(-hl + 3, -hw + 1, p.length - 6, 2);
            ctx.fillRect(-hl + 3, hw - 3, p.length - 6, 2);
          }
        });
      });

      // Raised Cabin & Windshields
      const cabinZ = isSwat ? 21 : 16;
      slice(cabinZ, () => {
        ctx.fillStyle = '#0b1220';
        this._roundRect(ctx, -hl * 0.56, -hw + 2.5, p.length * 0.72, p.width - 5, 3);
        ctx.fill();
        ctx.fillStyle = roofLight;
        this._roundRect(ctx, -hl * 0.42, -hw + 3.5, p.length * 0.46, p.width - 7, 2.5);
        ctx.fill();
      });

      // Raised 3D Flashing Siren Lightbar!
      const barZ = isSwat ? 25 : 20;
      slice(barZ, () => {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-3.5, -hw + 3, 7, p.width - 6);
        ctx.fillStyle = redOn ? '#ff1744' : '#550a18';
        ctx.fillRect(-3, -hw + 3.5, 6, (p.width - 7) / 2);
        ctx.fillStyle = !redOn ? '#2979ff' : '#0b2254';
        ctx.fillRect(-3, 0, 6, (p.width - 7) / 2);

        if (p.stunTimer <= 0) {
          const sColor = redOn ? 'rgba(255, 23, 68, 0.36)' : 'rgba(41, 121, 255, 0.38)';
          const sGrad = ctx.createRadialGradient(0, redOn ? -6 : 6, 2, 0, redOn ? -6 : 6, 36);
          sGrad.addColorStop(0, sColor);
          sGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = sGrad;
          ctx.beginPath();
          ctx.arc(0, redOn ? -6 : 6, 36, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      ctx.restore();

      // Compact health bar above damaged police cars
      if (p.health < p.maxHealth) {
        const pct = TK.clamp(p.health / p.maxHealth, 0, 1);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.fillRect(sx - 16, sy - 38, 32, 4);
        ctx.fillStyle = pct > 0.45 ? '#ffbe0b' : '#ff3358';
        ctx.fillRect(sx - 15, sy - 37, 30 * pct, 2);
      }

      // Floating '?' confusion indicator when police lose track after player swaps vehicle in garage!
      if (p.confusedTimer > 0) {
        const bob = Math.sin(p.sirenPhase * 0.8) * 3;
        const qy = sy - 50 + bob;
        ctx.save();
        ctx.fillStyle = 'rgba(18, 20, 28, 0.82)';
        ctx.beginPath();
        ctx.arc(sx, qy, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = '#fef3c7';
        ctx.font = '800 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', sx, qy + 0.5);
        ctx.restore();
      }
    }

      // ---- PASSING 3D CIVILIAN TRAFFIC CAR (Sedans & Vans w/ Headlights & Taillights!) ----
      // Placed right before _draw3DParkedCar
    _draw3DTrafficCar(ctx, tc, cam, theme) {
      const isNotebook = theme.sketchMode === 'notebook';
      const pt = this._proj(tc.x, tc.y, 0, cam);
      const isoAngle = ISO.ANGLE + (tc.angle || 0);
      const hl = (tc.length || 38) * 0.5;
      const hw = (tc.width || 19) * 0.5;
      const col = isNotebook ? '#dce5f2' : (tc.color || '#8c929c');

      ctx.save();
      ctx.translate(pt.x, pt.y);

      // Ground shadow
      ctx.save();
      ctx.translate(9, 5);
      ctx.scale(1, TILT_Y);
      ctx.rotate(isoAngle);
      ctx.fillStyle = theme.shadowColor || 'rgba(10, 12, 20, 0.45)';
      this._roundRect(ctx, -hl, -hw, hl * 2, hw * 2, 4);
      ctx.fill();
      ctx.restore();

      const slice = (z, fn) => {
        ctx.save();
        ctx.translate(0, -z);
        ctx.scale(1, TILT_Y);
        ctx.rotate(isoAngle);
        fn();
        ctx.restore();
      };

      // Lower chassis
      slice(4, () => {
        ctx.fillStyle = '#181c24';
        this._roundRect(ctx, -hl, -hw, hl * 2, hw * 2, 4);
        ctx.fill();
      });

      // Main body + glowing headlights & red taillights
      slice(9, () => {
        ctx.fillStyle = col;
        this._roundRect(ctx, -hl + 1, -hw + 0.5, hl * 2 - 2, hw * 2 - 1, 4);
        ctx.fill();
        ctx.strokeStyle = isNotebook ? theme.inkColor : 'rgba(15, 18, 24, 0.45)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
        // Warm headlights
        ctx.fillStyle = '#fff3c4';
        ctx.fillRect(hl - 3, -hw + 2.5, 2.5, 4);
        ctx.fillRect(hl - 3, hw - 6.5, 2.5, 4);
        // Red taillights
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-hl + 0.5, -hw + 2.5, 2.5, 4);
        ctx.fillRect(-hl + 0.5, hw - 6.5, 2.5, 4);
      });

      // Cabin roof (Pin 7 City Bus w/ panoramic windows & rooftop AC units vs Sedan/Van)
      if (tc.isBus) {
        slice(14, () => {
          ctx.fillStyle = col;
          this._roundRect(ctx, -hl + 1, -hw + 0.5, hl * 2 - 2, hw * 2 - 1, 3.5);
          ctx.fill();
          // Panoramic bus windshield & side windows
          ctx.fillStyle = '#1b2736';
          ctx.fillRect(hl - 7, -hw + 2, 5, (hw - 2) * 2);
          ctx.fillRect(-hl + 5, -hw + 1, hl * 2 - 14, 2.4);
          ctx.fillRect(-hl + 5, hw - 3.4, hl * 2 - 14, 2.4);
        });
        slice(19, () => {
          ctx.fillStyle = isNotebook ? '#ffffff' : '#e2e5ea';
          this._roundRect(ctx, -hl + 2, -hw + 2, hl * 2 - 4, (hw - 2) * 2, 3);
          ctx.fill();
          // Twin rooftop bus AC pods
          ctx.fillStyle = '#9aa3af';
          ctx.fillRect(-14, -5, 11, 10);
          ctx.fillRect(4, -5, 11, 10);
        });
      } else {
        slice(tc.isVan ? 15 : 14, () => {
          ctx.fillStyle = isNotebook ? '#ffffff' : '#1e2838';
          const cabX = tc.isVan ? -hl + 4 : -hl * 0.52;
          const cabW = tc.isVan ? hl * 1.45 : hl * 1.02;
          this._roundRect(ctx, cabX, -hw + 2.4, cabW, (hw - 2.4) * 2, 3);
          ctx.fill();
          ctx.fillStyle = col;
          this._roundRect(ctx, cabX + 2.5, -hw + 3.6, cabW - 6, (hw - 3.6) * 2, 2);
          ctx.fill();
        });
      }

      ctx.restore();
    }

    // ---- PASSING 3D FREIGHT / COMMUTER TRAIN CAR & LOCOMOTIVE ----
    _draw3DTrainCar(ctx, item, cam, theme) {
      const { tr, idx, x, y } = item;
      const isNotebook = theme.sketchMode === 'notebook';
      const isLoco = idx === 0;
      const w = tr.carWidth;
      const h = tr.carLen;
      const liftZ = isLoco ? 34 : 30;
      const x0 = x - w * 0.5;
      const y0 = y - h * 0.5;

      const nw = this._proj(x0, y0, 0, cam);
      const ne = this._proj(x0 + w, y0, 0, cam);
      const se = this._proj(x0 + w, y0 + h, 0, cam);
      const sw = this._proj(x0, y0 + h, 0, cam);
      const nwT = { x: nw.x, y: nw.y - liftZ };
      const neT = { x: ne.x, y: ne.y - liftZ };
      const seT = { x: se.x, y: se.y - liftZ };
      const swT = { x: sw.x, y: sw.y - liftZ };

      ctx.save();
      // Cast shadow on ballast
      const shX = liftZ * ISO.SHADOW_WX * 0.65;
      const shY = liftZ * ISO.SHADOW_WY * 0.65;
      const s1 = this._proj(x0 + shX, y0 + shY, 0, cam);
      const s2 = this._proj(x0 + w + shX, y0 + shY, 0, cam);
      const s3 = this._proj(x0 + w + shX, y0 + h + shY, 0, cam);
      const s4 = this._proj(x0 + shX, y0 + h + shY, 0, cam);
      ctx.fillStyle = theme.shadowColor || 'rgba(8, 10, 18, 0.52)';
      ctx.beginPath();
      ctx.moveTo(s1.x, s1.y); ctx.lineTo(s2.x, s2.y); ctx.lineTo(s3.x, s3.y); ctx.lineTo(s4.x, s4.y);
      ctx.closePath();
      ctx.fill();

      const bodyCol = isNotebook
        ? '#e2e8f0'
        : isLoco
        ? (tr.locoColor || '#2d6ea3')
        : tr.carColors[(idx - 1) % tr.carColors.length];
      const shadeCol = isNotebook ? '#cbd5e1' : '#1b212a';

      // West wall (lit)
      ctx.fillStyle = bodyCol;
      ctx.beginPath();
      ctx.moveTo(nw.x, nw.y); ctx.lineTo(sw.x, sw.y); ctx.lineTo(swT.x, swT.y); ctx.lineTo(nwT.x, nwT.y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = isNotebook ? theme.inkColor : 'rgba(12, 14, 20, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Warm illuminated passenger / cab windows along side wall!
      const winCol = isNotebook ? 'rgba(27, 49, 97, 0.25)' : 'rgba(255, 224, 142, 0.85)';
      const winCount = isLoco ? 2 : 4;
      for (let k = 0; k < winCount; k++) {
        const u0 = (k + 0.2) / winCount;
        const u1 = (k + 0.78) / winCount;
        const wx0 = nwT.x + (swT.x - nwT.x) * u0;
        const wy0 = nwT.y + (swT.y - nwT.y) * u0 + 8;
        const wx1 = nwT.x + (swT.x - nwT.x) * u1;
        const wy1 = nwT.y + (swT.y - nwT.y) * u1 + 8;
        ctx.fillStyle = winCol;
        ctx.beginPath();
        ctx.moveTo(wx0, wy0); ctx.lineTo(wx1, wy1); ctx.lineTo(wx1, wy1 + 9); ctx.lineTo(wx0, wy0 + 9);
        ctx.closePath();
        ctx.fill();
      }

      // South wall (shaded)
      ctx.fillStyle = shadeCol;
      ctx.beginPath();
      ctx.moveTo(sw.x, sw.y); ctx.lineTo(se.x, se.y); ctx.lineTo(seT.x, seT.y); ctx.lineTo(swT.x, swT.y);
      ctx.closePath();
      ctx.fill();

      // Glowing yellow locomotive nose headlamp!
      if (isLoco) {
        const noseY = tr.dir > 0 ? y0 + h : y0;
        const headPt = this._proj(x, noseY, 16, cam);
        ctx.fillStyle = '#fff5c0';
        ctx.beginPath();
        ctx.arc(headPt.x, headPt.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Roof deck with subtle corrugated ribs & locomotive exhaust stacks
      ctx.save();
      ctx.transform((neT.x - nwT.x) / w, (neT.y - nwT.y) / w, (swT.x - nwT.x) / h, (swT.y - nwT.y) / h, nwT.x, nwT.y);
      ctx.fillStyle = isNotebook ? '#ffffff' : isLoco ? '#384352' : '#4a5059';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = isNotebook ? theme.inkColor : 'rgba(20, 24, 32, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(1, 1, w - 2, h - 2);
      if (isLoco) {
        // Bold safety stripe & exhaust vents
        ctx.fillStyle = '#d48b35';
        ctx.fillRect(2, tr.dir > 0 ? h - 14 : 4, w - 4, 10);
        ctx.fillStyle = '#181c24';
        ctx.fillRect(w * 0.5 - 4, h * 0.38, 8, 12);
      } else {
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.16)';
        ctx.lineWidth = 1.2;
        for (let ry = 12; ry < h - 8; ry += 14) {
          ctx.beginPath(); ctx.moveTo(4, ry); ctx.lineTo(w - 4, ry); ctx.stroke();
        }
      }
      ctx.restore();
      ctx.restore();
    }

    // ---- CLASSIC 3D PARKED RETRO SEDANS IN PARKING LOTS (Images 1, 3, 5!) ----
    _draw3DParkedCar(ctx, pc, cam, theme) {
      const isNotebook = theme.sketchMode === 'notebook';
      const pt = this._proj(pc.x, pc.y, 0, cam);
      const isoAngle = ISO.ANGLE + (pc.angle || 0);
      const col = isNotebook ? '#dce5f2' : pc.color || '#2c6b4f';

      ctx.save();
      ctx.translate(pt.x, pt.y);

      // Long dramatic cast shadow
      ctx.save();
      ctx.translate(9, 5);
      ctx.scale(1, TILT_Y);
      ctx.rotate(isoAngle);
      ctx.fillStyle = theme.shadowColor || 'rgba(12, 10, 26, 0.5)';
      this._roundRect(ctx, -20, -10.5, 40, 21, 4);
      ctx.fill();
      ctx.restore();

      const slice = (z, fn) => {
        ctx.save();
        ctx.translate(0, -z);
        ctx.scale(1, TILT_Y);
        ctx.rotate(isoAngle);
        fn();
        ctx.restore();
      };

      // Chrome bumpers & dark body base
      slice(4, () => {
        ctx.fillStyle = '#0f172a';
        this._roundRect(ctx, -20, -10.5, 40, 21, 4);
        ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(19, -9.5, 2, 19);
        ctx.fillRect(-21, -9.5, 2, 19);
      });
      // Main painted retro boxy sedan chassis
      slice(8, () => {
        ctx.fillStyle = col;
        this._roundRect(ctx, -19.5, -10, 39, 20, 4);
        ctx.fill();
        if (isNotebook) {
          ctx.strokeStyle = theme.inkColor;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
      });
      // Cabin windshield & roof
      slice(12, () => {
        ctx.fillStyle = '#0f172a';
        this._roundRect(ctx, -9, -8.5, 19, 17, 3);
        ctx.fill();
        ctx.fillStyle = 'rgba(155, 215, 245, 0.45)';
        ctx.fillRect(5, -7, 3.5, 14);
      });
      slice(15, () => {
        ctx.fillStyle = col;
        this._roundRect(ctx, -7.5, -7, 13, 14, 2.5);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.fillRect(-6, -5.5, 10, 11);
      });

      ctx.restore();
    }

    // ---- TALL 3D SLENDER STREETLAMP POLE + GLOWING LUMINAIRE (Image 3!) ----
    _draw3DStreetlamp(ctx, sl, cam, theme) {
      const isNotebook = theme.sketchMode === 'notebook';
      const base = this._proj(sl.x, sl.y, 0, cam);
      const h = sl.height || 74;
      const top = { x: base.x, y: base.y - h };

      ctx.save();
      // Slender tapered metal/concrete pole
      ctx.strokeStyle = isNotebook ? theme.inkColor : '#c7c1b4';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(top.x, top.y);
      ctx.stroke();

      // Angled luminaire arm & glowing bulb head
      ctx.strokeStyle = isNotebook ? theme.inkColor : '#94a3b8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(top.x - 10, top.y - 3);
      ctx.stroke();

      if (!isNotebook && !theme.daylight) {
        const g = ctx.createRadialGradient(top.x - 11, top.y - 3, 2, top.x - 11, top.y - 3, 18);
        g.addColorStop(0, 'rgba(255, 250, 214, 0.95)');
        g.addColorStop(0.4, 'rgba(248, 224, 152, 0.45)');
        g.addColorStop(1, 'rgba(248, 224, 152, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(top.x - 11, top.y - 3, 18, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = isNotebook ? '#f59e0b' : '#fffbeb';
      ctx.beginPath();
      ctx.arc(top.x - 11, top.y - 3, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // ---- WOODEN UTILITY POLE + TRANSFORMER DRUMS + SAGGING POWER WIRES (Images 1 & 4!) ----
    _draw3DUtilityPole(ctx, up, cam, theme) {
      const isNotebook = theme.sketchMode === 'notebook';
      const h = 94;
      const base = this._proj(up.x, up.y, 0, cam);
      const top = { x: base.x, y: base.y - h };
      const shEnd = this._proj(up.x + h * ISO.SHADOW_WX, up.y + h * ISO.SHADOW_WY, 0, cam);

      ctx.save();
      // Long dramatic diagonal ground shadow of pole & crossarm!
      ctx.strokeStyle = theme.shadowColor || 'rgba(18, 14, 34, 0.48)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(shEnd.x, shEnd.y);
      ctx.stroke();

      // Sweeping catenary overhead power wires connecting to previous pole (clearly visible!)
      if (up.prev) {
        const pTop = this._proj(up.prev.x, up.prev.y, h, cam);
        const pSh = this._proj(up.prev.x + h * ISO.SHADOW_WX, up.prev.y + h * ISO.SHADOW_WY, 0, cam);
        // Subtle wire shadow on the ground
        ctx.strokeStyle = isNotebook ? 'rgba(27, 49, 97, 0.08)' : 'rgba(12, 14, 20, 0.14)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(shEnd.x, shEnd.y);
        ctx.quadraticCurveTo((shEnd.x + pSh.x) * 0.5, (shEnd.y + pSh.y) * 0.5 + 10, pSh.x, pSh.y);
        ctx.stroke();

        // Crisp 3-cable overhead catenary power lines
        ctx.strokeStyle = isNotebook ? 'rgba(27, 49, 97, 0.45)' : 'rgba(20, 22, 30, 0.78)';
        ctx.lineWidth = 1.5;
        const spanDist = Math.hypot(top.x - pTop.x, top.y - pTop.y);
        const sag = Math.min(34, Math.max(16, spanDist * 0.075));
        for (const off of [-11, 0, 11]) {
          const mx = (top.x + pTop.x) * 0.5 + off;
          const my = (top.y + pTop.y) * 0.5 + sag;
          ctx.beginPath();
          ctx.moveTo(top.x + off, top.y + 3);
          ctx.quadraticCurveTo(mx, my, pTop.x + off, pTop.y + 3);
          ctx.stroke();
        }
      }

      // Tall wooden pole trunk
      ctx.strokeStyle = isNotebook ? theme.inkColor : '#4a3228';
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(top.x, top.y);
      ctx.stroke();

      // Wooden crossarm + 3 ceramic white insulators
      ctx.strokeStyle = isNotebook ? theme.inkColor : '#634334';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(top.x - 14, top.y + 5);
      ctx.lineTo(top.x + 14, top.y + 5);
      ctx.stroke();
      ctx.fillStyle = '#f1f5f9';
      for (const ix of [-11, 0, 11]) {
        ctx.beginPath();
        ctx.arc(top.x + ix, top.y + 2, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Twin Dark Cylindrical Transformer Drums strapped below crossarm (EXACT Image 4 detail!)
      if (up.hasTransformer) {
        ctx.fillStyle = isNotebook ? '#64748b' : '#242230';
        ctx.fillRect(top.x - 11, top.y + 11, 8, 14);
        ctx.fillRect(top.x + 3, top.y + 11, 8, 14);
        ctx.fillStyle = isNotebook ? '#cbd5e1' : '#64596e';
        ctx.fillRect(top.x - 11, top.y + 11, 8, 3);
        ctx.fillRect(top.x + 3, top.y + 11, 8, 3);
      }
      ctx.restore();
    }

    // ---- LATTICE STEEL HIGH-VOLTAGE POWER PYLON & RANCH WINDMILL (Image 2!) ----
    _draw3DPylon(ctx, py, cam, theme, t) {
      const isNotebook = theme.sketchMode === 'notebook';
      const base = this._proj(py.x, py.y, 0, cam);
      const h = py.kind === 'windmill' ? 92 : 132;
      const shEnd = this._proj(py.x + h * ISO.SHADOW_WX * 1.15, py.y + h * ISO.SHADOW_WY * 1.15, 0, cam);

      ctx.save();
      // Dramatic Lacy Lattice Shadow stretched across ground (Image 2!)
      ctx.strokeStyle = theme.shadowColor || 'rgba(32, 24, 52, 0.5)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(base.x - 10, base.y); ctx.lineTo(shEnd.x, shEnd.y);
      ctx.moveTo(base.x + 10, base.y); ctx.lineTo(shEnd.x, shEnd.y);
      ctx.stroke();

      const steelCol = isNotebook ? theme.inkColor : '#261e2e';
      ctx.strokeStyle = steelCol;
      ctx.lineWidth = 2;

      if (py.kind === 'windmill') {
        // 4-legged wooden/steel ranch windmill derrick + spinning wheel (Image 2!)
        ctx.beginPath();
        ctx.moveTo(base.x - 12, base.y); ctx.lineTo(base.x - 2, base.y - h);
        ctx.moveTo(base.x + 12, base.y); ctx.lineTo(base.x + 2, base.y - h);
        for (let z = 20; z < h; z += 22) {
          const w = 12 * (1 - z / h) + 2;
          ctx.moveTo(base.x - w, base.y - z); ctx.lineTo(base.x + w, base.y - z);
        }
        ctx.stroke();

        // Spinning multi-blade ranch windmill turbine wheel
        ctx.save();
        ctx.translate(base.x, base.y - h);
        ctx.rotate((t || 0) * 1.8 + py.x);
        ctx.lineWidth = 1.8;
        for (let b = 0; b < 10; b++) {
          ctx.rotate((Math.PI * 2) / 10);
          ctx.beginPath();
          ctx.moveTo(0, 0); ctx.lineTo(18, 0);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else {
        // Towering Steel Lattice X-Braced High-Voltage Transmission Pylon (Image 2!)
        ctx.beginPath();
        ctx.moveTo(base.x - 22, base.y); ctx.lineTo(base.x - 5, base.y - h);
        ctx.moveTo(base.x + 22, base.y); ctx.lineTo(base.x + 5, base.y - h);
        // X-Bracing tiers
        const tiers = 5;
        for (let k = 0; k < tiers; k++) {
          const z0 = (h * k) / tiers;
          const z1 = (h * (k + 1)) / tiers;
          const w0 = TK.lerp(22, 5, k / tiers);
          const w1 = TK.lerp(22, 5, (k + 1) / tiers);
          ctx.moveTo(base.x - w0, base.y - z0); ctx.lineTo(base.x + w1, base.y - z1);
          ctx.moveTo(base.x + w0, base.y - z0); ctx.lineTo(base.x - w1, base.y - z1);
          ctx.moveTo(base.x - w1, base.y - z1); ctx.lineTo(base.x + w1, base.y - z1);
        }
        // Double High-Voltage Crossarms with Insulator Tips!
        for (const armZ of [h * 0.68, h * 0.88]) {
          const span = armZ > h * 0.8 ? 28 : 34;
          ctx.moveTo(base.x - span, base.y - armZ);
          ctx.lineTo(base.x + span, base.y - armZ);
          ctx.moveTo(base.x - span, base.y - armZ);
          ctx.lineTo(base.x - span, base.y - armZ + 7);
          ctx.moveTo(base.x + span, base.y - armZ);
          ctx.lineTo(base.x + span, base.y - armZ + 7);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    _draw3DProp(ctx, pr, cam, theme) {
      const isNotebook = theme.sketchMode === 'notebook';
      const isInk = theme.sketchMode === 'ink';
      const pt = this._proj(pr.x, pr.y, 0, cam);
      const sx = pt.x;
      const sy = pt.y;

      ctx.save();
      ctx.translate(sx, sy);
      if (!pr.alive) ctx.globalAlpha = 0.55;

      if (pr.kind === 'cone') {
        // 3D Standing Orange Traffic Cone!
        ctx.fillStyle = isInk ? '#2a2d32' : '#ff6d00';
        ctx.beginPath();
        ctx.moveTo(-6, 0);
        ctx.lineTo(6, 0);
        ctx.lineTo(0, -14);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-3, -7, 6, 3);
      } else if (pr.kind === 'crate') {
        // 3D Wooden Crate Box!
        const s = 14;
        ctx.fillStyle = isNotebook ? '#e3c896' : isInk ? '#464a50' : '#7a4b2b';
        ctx.fillRect(-s / 2, -s * 0.6, s, s * 0.6);
        ctx.fillStyle = isNotebook ? '#f2dfb8' : isInk ? '#62666d' : '#a66d46';
        ctx.fillRect(-s / 2, -s * 1.2, s, s * 0.65);
        ctx.strokeStyle = isNotebook ? theme.inkColor : '#452814';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-s / 2, -s * 1.2, s, s * 1.25);
      } else if (pr.kind === 'hydrant') {
        ctx.fillStyle = '#d32f2f';
        ctx.fillRect(-4.5, -14, 9, 14);
        ctx.beginPath();
        ctx.arc(0, -14, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _draw3DPowerUp(ctx, p, cam, t, theme) {
      const isNotebook = theme.sketchMode === 'notebook';
      const pt = this._proj(p.x, p.y, 0, cam);
      const sx = pt.x;
      const sy = pt.y;
      const floatZ = 18 + Math.sin(p.bob) * 5;
      const colors = {
        repair: { bg: '#00c853', glow: 'rgba(0, 230, 118, 0.32)', icon: '+' },
        nitro: { bg: '#00b0ff', glow: 'rgba(0, 229, 255, 0.36)', icon: '⚡' },
        jammer: { bg: '#d500f9', glow: 'rgba(224, 64, 251, 0.36)', icon: '◈' }
      }[p.kind];

      ctx.save();
      ctx.translate(sx, sy);

      // Ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 14, 14 * TILT_Y, 0, 0, Math.PI * 2);
      ctx.fill();

      // Floating 3D Power-Up Orb
      ctx.translate(0, -floatZ);
      ctx.fillStyle = colors.glow;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 4 + Math.sin(t * 6) * 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isNotebook ? '#ffffff' : '#0f172a';
      ctx.strokeStyle = colors.bg;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = colors.bg;
      ctx.font = '900 17px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(colors.icon, 0, 1);
      ctx.restore();
    }

    _draw3DParticles(ctx, particles, cam, theme) {
      const shadowCol = (theme && theme.shadowColor) || 'rgba(18, 14, 34, 0.45)';
      // Pass A: Dark Ground Shadows underneath Cel-Shaded Drift Smoke Ribbons (Images 1 & 5!)
      ctx.save();
      ctx.fillStyle = shadowCol;
      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        if (!pt.celSmoke) continue;
        const alpha = TK.clamp(pt.life / pt.maxLife, 0, 1);
        const rad = pt.size * (1 + (1 - alpha) * 0.95);
        const sh = this._proj(pt.x + 14 * ISO.SHADOW_WX, pt.y + 14 * ISO.SHADOW_WY, 0, cam);
        ctx.globalAlpha = Math.min(theme && theme.realistic ? 0.28 : 0.65, alpha * 0.9);
        ctx.beginPath();
        ctx.ellipse(sh.x, sh.y, rad * 1.05, rad * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Pass B: Painterly Chunky Cel-Shaded Smoke Puffs, Sparks, Wake & Explosions!
      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        const alpha = TK.clamp(pt.life / pt.maxLife, 0, 1);
        const lift = pt.celSmoke ? 5 + (1 - alpha) * 14 : (1 - alpha) * 18;
        const proj = this._proj(pt.x, pt.y, lift, cam);
        const rad = pt.size * (pt.grow ? 1 + (1 - alpha) * 0.95 : alpha * 0.7 + 0.3);
        const real = theme && theme.realistic;
        ctx.save();
        ctx.globalAlpha = pt.celSmoke ? Math.min(real ? 0.5 : 0.92, alpha * (real ? 0.75 : 1.4)) : alpha;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, rad, 0, Math.PI * 2);
        ctx.fill();
        if (pt.celSmoke && !real) {
          // Subtle sunlit upper-left cel-highlight rim on billowing smoke!
          ctx.fillStyle = 'rgba(255, 240, 224, 0.18)';
          ctx.beginPath();
          ctx.arc(proj.x - rad * 0.24, proj.y - rad * 0.24, rad * 0.56, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // ---- TRUE 3/4 ISOMETRIC CONCRETE HIGHWAY VIADUCT OVERPASSES ----
    _draw3DOverpasses(ctx, overpasses, player, cam, theme, viewBounds) {
      const isNotebook = theme.sketchMode === 'notebook';
      const liftZ = 42;
      const deckThick = 14;

      for (let i = 0; i < overpasses.length; i++) {
        const ov = overpasses[i];
        if (ov.x + ov.w < viewBounds.minX || ov.x > viewBounds.maxX || ov.y + ov.h < viewBounds.minY || ov.y > viewBounds.maxY) {
          continue;
        }
        const playerUnder = player && TK.pointInRect(player.x, player.y, ov);
        const nw = this._proj(ov.x, ov.y, 0, cam);
        const ne = this._proj(ov.x + ov.w, ov.y, 0, cam);
        const se = this._proj(ov.x + ov.w, ov.y + ov.h, 0, cam);
        const sw = this._proj(ov.x, ov.y + ov.h, 0, cam);

        const nwT = { x: nw.x, y: nw.y - liftZ };
        const neT = { x: ne.x, y: ne.y - liftZ };
        const seT = { x: se.x, y: se.y - liftZ };
        const swT = { x: sw.x, y: sw.y - liftZ };

        ctx.save();
        // Ground shadow beneath elevated viaduct
        const shX = liftZ * ISO.SHADOW_WX * 0.55;
        const shY = liftZ * ISO.SHADOW_WY * 0.55;
        const s1 = this._proj(ov.x + shX, ov.y + shY, 0, cam);
        const s2 = this._proj(ov.x + ov.w + shX, ov.y + shY, 0, cam);
        const s3 = this._proj(ov.x + ov.w + shX, ov.y + ov.h + shY, 0, cam);
        const s4 = this._proj(ov.x + shX, ov.y + ov.h + shY, 0, cam);
        ctx.fillStyle = theme.shadowColor || 'rgba(12, 10, 24, 0.44)';
        ctx.beginPath();
        ctx.moveTo(s1.x, s1.y); ctx.lineTo(s2.x, s2.y); ctx.lineTo(s3.x, s3.y); ctx.lineTo(s4.x, s4.y);
        ctx.closePath();
        ctx.fill();

        ctx.globalAlpha = playerUnder ? 0.38 : 0.96;

        // Cylindrical concrete piers at visible corners
        for (const p of [nw, sw, se]) {
          ctx.fillStyle = isNotebook ? '#b8cae6' : '#475569';
          ctx.fillRect(p.x - 6, p.y - liftZ + deckThick - 2, 12, liftZ - deckThick + 4);
        }

        // West sunlit girder fascia (nw -> sw) & South shaded girder fascia (sw -> se)
        ctx.fillStyle = isNotebook ? '#d8e3f4' : '#7b879c';
        ctx.beginPath();
        ctx.moveTo(nwT.x, nwT.y); ctx.lineTo(swT.x, swT.y);
        ctx.lineTo(swT.x, swT.y + deckThick); ctx.lineTo(nwT.x, nwT.y + deckThick);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = isNotebook ? '#b4c6e3' : '#3b4457';
        ctx.beginPath();
        ctx.moveTo(swT.x, swT.y); ctx.lineTo(seT.x, seT.y);
        ctx.lineTo(seT.x, seT.y + deckThick); ctx.lineTo(swT.x, swT.y + deckThick);
        ctx.closePath();
        ctx.fill();

        // Isometric Upper Roadway Deck via Exact Parallelogram Affine Matrix!
        ctx.save();
        ctx.transform((neT.x - nwT.x) / ov.w, (neT.y - nwT.y) / ov.w, (swT.x - nwT.x) / ov.h, (swT.y - nwT.y) / ov.h, nwT.x, nwT.y);
        ctx.fillStyle = isNotebook ? '#f1f5fc' : theme.overpass;
        ctx.fillRect(0, 0, ov.w, ov.h);
        if (isNotebook) this._drawHatchFill(ctx, 0, 0, ov.w, ov.h, 'rgba(27, 49, 97, 0.1)', 14);
        // Jersey barriers & highway lane markings
        ctx.fillStyle = isNotebook ? '#d2ddef' : '#cbd5e1';
        if (ov.orient === 'h') {
          ctx.fillRect(0, 0, ov.w, 8); ctx.fillRect(0, ov.h - 8, ov.w, 8);
        } else {
          ctx.fillRect(0, 0, 8, ov.h); ctx.fillRect(ov.w - 8, 0, 8, ov.h);
        }
        ctx.strokeStyle = isNotebook ? 'rgba(27, 49, 97, 0.45)' : 'rgba(255, 224, 130, 0.65)';
        ctx.lineWidth = 3;
        ctx.setLineDash([18, 14]);
        ctx.beginPath();
        if (ov.orient === 'h') { ctx.moveTo(10, ov.h * 0.5); ctx.lineTo(ov.w - 10, ov.h * 0.5); }
        else { ctx.moveTo(ov.w * 0.5, 10); ctx.lineTo(ov.w * 0.5, ov.h - 10); }
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = playerUnder ? '#00e676' : isNotebook ? theme.inkColor : theme.overpassEdge;
        ctx.lineWidth = playerUnder ? 4 : 2.2;
        ctx.strokeRect(1, 1, ov.w - 2, ov.h - 2);
        ctx.restore();
        ctx.restore();
      }
    }

    // ---- TRUE 3/4 ISOMETRIC 3D ARCHITECTURAL DRIVE-THROUGH GARAGE BUILDING (GARAJ!) ----
    _draw3DGarages(ctx, garages, player, cam, theme, viewBounds, t) {
      const isNotebook = theme.sketchMode === 'notebook';
      const liftZ = 58;

      for (let i = 0; i < garages.length; i++) {
        const g = garages[i];
        if (g.x + g.w < viewBounds.minX || g.x > viewBounds.maxX || g.y + g.h < viewBounds.minY || g.y > viewBounds.maxY) {
          continue;
        }
        const playerUnder = player && TK.pointInRect(player.x, player.y, g);
        const nw = this._proj(g.x, g.y, 0, cam);
        const ne = this._proj(g.x + g.w, g.y, 0, cam);
        const se = this._proj(g.x + g.w, g.y + g.h, 0, cam);
        const sw = this._proj(g.x, g.y + g.h, 0, cam);

        const nwT = { x: nw.x, y: nw.y - liftZ };
        const neT = { x: ne.x, y: ne.y - liftZ };
        const seT = { x: se.x, y: se.y - liftZ };
        const swT = { x: sw.x, y: sw.y - liftZ };

        ctx.save();
        // Long cast building shadow
        const shX = liftZ * ISO.SHADOW_WX * 0.72;
        const shY = liftZ * ISO.SHADOW_WY * 0.72;
        const s1 = this._proj(g.x + shX, g.y + shY, 0, cam);
        const s2 = this._proj(g.x + g.w + shX, g.y + shY, 0, cam);
        const s3 = this._proj(g.x + g.w + shX, g.y + g.h + shY, 0, cam);
        const s4 = this._proj(g.x + shX, g.y + g.h + shY, 0, cam);
        ctx.fillStyle = theme.shadowColor || 'rgba(12, 10, 24, 0.45)';
        ctx.beginPath();
        ctx.moveTo(s1.x, s1.y); ctx.lineTo(s2.x, s2.y); ctx.lineTo(s3.x, s3.y); ctx.lineTo(s4.x, s4.y);
        ctx.closePath();
        ctx.fill();

        ctx.globalAlpha = playerUnder ? 0.36 : 0.99;

        const wallLit = isNotebook ? '#f1f5f9' : '#96928c';
        const wallShade = isNotebook ? '#cbd5e1' : '#65625e';
        const trimCol = isNotebook ? '#1b3161' : '#c56a2a';
        const bayDark = isNotebook ? 'rgba(27, 49, 97, 0.22)' : 'rgba(16, 18, 24, 0.86)';
        const isHoriz = g.orient === 'h';

        // Helper to draw a solid architectural building wall with clerestory windows
        const drawSolidWall = (b0, b1, t0, t1, fillCol) => {
          ctx.fillStyle = fillCol;
          ctx.beginPath();
          ctx.moveTo(b0.x, b0.y); ctx.lineTo(b1.x, b1.y);
          ctx.lineTo(t1.x, t1.y); ctx.lineTo(t0.x, t0.y);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = isNotebook ? theme.inkColor : 'rgba(24, 26, 32, 0.32)';
          ctx.lineWidth = 1.2;
          ctx.stroke();

          // Horizontal service accent band
          ctx.strokeStyle = trimCol;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(t0.x, t0.y + 13);
          ctx.lineTo(t1.x, t1.y + 13);
          ctx.stroke();

          // Industrial clerestory workshop windows along upper wall
          const winCount = 4;
          for (let w = 0; w < winCount; w++) {
            const u0 = (w + 0.16) / winCount;
            const u1 = (w + 0.84) / winCount;
            const wx0 = t0.x + (t1.x - t0.x) * u0;
            const wy0 = t0.y + (t1.y - t0.y) * u0 + 18;
            const wx1 = t0.x + (t1.x - t0.x) * u1;
            const wy1 = t0.y + (t1.y - t0.y) * u1 + 18;
            ctx.fillStyle = isNotebook ? 'rgba(27, 49, 97, 0.18)' : (theme.nightAlpha > 0.25 ? 'rgba(242, 204, 128, 0.72)' : 'rgba(54, 72, 90, 0.72)');
            ctx.beginPath();
            ctx.moveTo(wx0, wy0); ctx.lineTo(wx1, wy1);
            ctx.lineTo(wx1, wy1 + 11); ctx.lineTo(wx0, wy0 + 11);
            ctx.closePath();
            ctx.fill();
          }
        };

        // Helper to draw an open drive-through garage bay facade (masonry piers + rolled-up shutter + dark portal!)
        const drawPortalWall = (b0, b1, t0, t1, fillCol) => {
          // Full wall base
          ctx.fillStyle = fillCol;
          ctx.beginPath();
          ctx.moveTo(b0.x, b0.y); ctx.lineTo(b1.x, b1.y);
          ctx.lineTo(t1.x, t1.y); ctx.lineTo(t0.x, t0.y);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = isNotebook ? theme.inkColor : 'rgba(24, 26, 32, 0.32)';
          ctx.lineWidth = 1.2;
          ctx.stroke();

          // Wide drive-through portal cutout (u from 0.14 to 0.86, height 68% of wall)
          const u0 = 0.14;
          const u1 = 0.86;
          const openH = liftZ * 0.68;
          const pb0 = { x: b0.x + (b1.x - b0.x) * u0, y: b0.y + (b1.y - b0.y) * u0 };
          const pb1 = { x: b0.x + (b1.x - b0.x) * u1, y: b0.y + (b1.y - b0.y) * u1 };
          const pt0 = { x: pb0.x, y: pb0.y - openH };
          const pt1 = { x: pb1.x, y: pb1.y - openH };

          ctx.fillStyle = bayDark;
          ctx.beginPath();
          ctx.moveTo(pb0.x, pb0.y); ctx.lineTo(pb1.x, pb1.y);
          ctx.lineTo(pt1.x, pt1.y); ctx.lineTo(pt0.x, pt0.y);
          ctx.closePath();
          ctx.fill();

          // Rolled-up ribbed steel garage shutter door tucked at top of opening
          const shutH = 10;
          ctx.fillStyle = isNotebook ? '#94a3b8' : '#7b8088';
          ctx.beginPath();
          ctx.moveTo(pt0.x, pt0.y); ctx.lineTo(pt1.x, pt1.y);
          ctx.lineTo(pt1.x, pt1.y + shutH); ctx.lineTo(pt0.x, pt0.y + shutH);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(20, 22, 28, 0.35)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(pt0.x, pt0.y + 4); ctx.lineTo(pt1.x, pt1.y + 4);
          ctx.moveTo(pt0.x, pt0.y + 8); ctx.lineTo(pt1.x, pt1.y + 8);
          ctx.stroke();

          // Accent stripe across lintel above garage door
          ctx.strokeStyle = trimCol;
          ctx.lineWidth = 3.0;
          ctx.beginPath();
          ctx.moveTo(t0.x, t0.y + 12);
          ctx.lineTo(t1.x, t1.y + 12);
          ctx.stroke();
        };

        // West wall (nw -> sw) and South wall (sw -> se):
        // If horizontal drive-through (E-W), West is open portal & South is solid brick/concrete side wall!
        // If vertical drive-through (N-S), South is open portal & West is solid side wall!
        if (isHoriz) {
          drawPortalWall(nw, sw, nwT, swT, wallLit);
          drawSolidWall(sw, se, swT, seT, wallShade);
        } else {
          drawSolidWall(nw, sw, nwT, swT, wallLit);
          drawPortalWall(sw, se, swT, seT, wallShade);
        }

        // Architectural Flat Roof with Parapet Rim, Skylight, HVAC Vent & Crisp GARAJ Sign!
        ctx.save();
        ctx.transform((neT.x - nwT.x) / g.w, (neT.y - nwT.y) / g.w, (swT.x - nwT.x) / g.h, (swT.y - nwT.y) / g.h, nwT.x, nwT.y);
        const rGrad = ctx.createLinearGradient(0, 0, g.w, g.h);
        if (isNotebook) {
          rGrad.addColorStop(0, '#ffffff');
          rGrad.addColorStop(1, '#eef3f9');
        } else {
          rGrad.addColorStop(0, '#8d8c89');
          rGrad.addColorStop(1, '#6f6f6d');
        }
        ctx.fillStyle = rGrad;
        ctx.fillRect(0, 0, g.w, g.h);

        // Raised concrete parapet border around roof perimeter
        ctx.strokeStyle = isNotebook ? theme.inkColor : '#b0aeaa';
        ctx.lineWidth = 5;
        ctx.strokeRect(3, 3, g.w - 6, g.h - 6);
        ctx.strokeStyle = isNotebook ? 'rgba(27,49,97,0.2)' : 'rgba(20, 22, 28, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(7, 7, g.w - 14, g.h - 14);

        // Rooftop Skylight + Small HVAC Unit (makes it unmistakably a real building!)
        ctx.fillStyle = isNotebook ? '#dbeafe' : '#4a5c6d';
        ctx.fillRect(18, 18, 42, 26);
        ctx.strokeStyle = isNotebook ? theme.inkColor : 'rgba(220, 232, 245, 0.35)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(18, 18, 42, 26);

        ctx.fillStyle = isNotebook ? '#e2e8f0' : '#5b5e63';
        ctx.fillRect(g.w - 44, g.h - 38, 24, 18);
        ctx.fillStyle = '#2c2f36';
        ctx.beginPath();
        ctx.arc(g.w - 32, g.h - 29, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();

        // ---- STANDING 3D ILLUMINATED 'GARAJ' SIGNBOARD (Rooftop Marquee + Roadside Entry Sign!) ----
        // 1. Rooftop illuminated marquee signboard mounted on steel posts above the entrance wall
        const signBaseX = isHoriz ? (nwT.x + swT.x) * 0.5 : (swT.x + seT.x) * 0.5;
        const signBaseY = isHoriz ? (nwT.y + swT.y) * 0.5 : (swT.y + seT.y) * 0.5;
        const signW = 74;
        const signH = 22;
        const signTopY = signBaseY - 26;
        // Steel mounting legs
        ctx.strokeStyle = isNotebook ? theme.inkColor : '#3a3e46';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(signBaseX - 22, signBaseY + 2); ctx.lineTo(signBaseX - 22, signTopY + signH);
        ctx.moveTo(signBaseX + 22, signBaseY + 2); ctx.lineTo(signBaseX + 22, signTopY + signH);
        ctx.stroke();
        // Illuminated signboard box
        ctx.fillStyle = isNotebook ? '#ffffff' : '#1b1f28';
        this._roundRect(ctx, signBaseX - signW * 0.5, signTopY, signW, signH, 4);
        ctx.fill();
        ctx.strokeStyle = isNotebook ? theme.inkColor : '#e88b3a';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        // Warm inner glow strip + bold GARAJ text
        if (!isNotebook) {
          ctx.fillStyle = 'rgba(255, 200, 120, 0.16)';
          this._roundRect(ctx, signBaseX - signW * 0.5 + 2, signTopY + 2, signW - 4, signH - 4, 3);
          ctx.fill();
        }
        ctx.fillStyle = isNotebook ? theme.inkColor : '#fff3d6';
        ctx.font = '900 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('GARAJ', signBaseX, signTopY + signH * 0.5 + 0.5);

        // 2. Roadside Pylon Signboard right next to the driveway entrance
        const poleBase = this._proj(g.x - 14, g.y - 16, 0, cam);
        const poleTopY = poleBase.y - 46;
        ctx.strokeStyle = isNotebook ? theme.inkColor : '#4c515c';
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.moveTo(poleBase.x, poleBase.y);
        ctx.lineTo(poleBase.x, poleTopY);
        ctx.stroke();
        const pw = 54;
        const ph = 18;
        ctx.fillStyle = isNotebook ? '#ffffff' : '#222630';
        this._roundRect(ctx, poleBase.x - pw * 0.5, poleTopY - ph * 0.5, pw, ph, 3.5);
        ctx.fill();
        ctx.strokeStyle = isNotebook ? theme.inkColor : '#f0943e';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = isNotebook ? theme.inkColor : '#ffe9bc';
        ctx.font = '800 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('GARAJ', poleBase.x, poleTopY + 0.5);

        ctx.restore();
      }
    }

    _ensureLightCanvas() {
      const lw = Math.max(1, Math.floor(this.viewW * 0.75));
      const lh = Math.max(1, Math.floor(this.viewH * 0.75));
      if (!this._lightCanvas) {
        if (typeof document === 'undefined' || !document.createElement) return null;
        this._lightCanvas = document.createElement('canvas');
        this._lightCtx = this._lightCanvas.getContext('2d');
      }
      if (this._lightCanvas.width !== lw || this._lightCanvas.height !== lh) {
        this._lightCanvas.width = lw;
        this._lightCanvas.height = lh;
      }
      return this._lightCtx;
    }

    // Real Offscreen Darkness Mask: everything outside light sources is dark; lights punch through to full brightness!
    _drawDynamicLightingMask(ctx, game, geom, cam, viewBounds, zoom, theme) {
      const lctx = this._ensureLightCanvas();
      if (!lctx) return;
      const lw = this._lightCanvas.width;
      const lh = this._lightCanvas.height;
      const sxScale = lw / Math.max(1, this.viewW);
      const syScale = lh / Math.max(1, this.viewH);
      const cx0 = this.viewW * 0.5 + (cam.shakeX || 0);
      const cy0 = this.viewH * 0.5 + (cam.shakeY || 0);

      const toLight = (wx, wy, wz) => {
        const pt = this._proj(wx, wy, wz || 0, cam);
        return {
          x: (cx0 + pt.x * zoom) * sxScale,
          y: (cy0 + pt.y * zoom) * syScale
        };
      };

      const punchRadial = (wx, wy, wz, rad, squashY, strength) => {
        const p = toLight(wx, wy, wz);
        const r = rad * zoom * sxScale;
        if (p.x + r < 0 || p.x - r > lw || p.y + r < 0 || p.y - r > lh) return;
        const st = strength === undefined ? 1.0 : strength;
        lctx.save();
        lctx.translate(p.x, p.y);
        if (squashY && squashY !== 1) lctx.scale(1, squashY);
        const g = lctx.createRadialGradient(0, 0, r * 0.08, 0, 0, r);
        g.addColorStop(0, `rgba(0,0,0,${st})`);
        g.addColorStop(0.42, `rgba(0,0,0,${(st * 0.88).toFixed(3)})`);
        g.addColorStop(0.74, `rgba(0,0,0,${(st * 0.36).toFixed(3)})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        lctx.fillStyle = g;
        lctx.beginPath();
        lctx.arc(0, 0, r, 0, Math.PI * 2);
        lctx.fill();
        lctx.restore();
      };

      const punchHeadlightCone = (x, y, angle, len, spread, strength) => {
        const p0 = toLight(x + Math.cos(angle) * 14, y + Math.sin(angle) * 14, 6);
        const pMid = toLight(x + Math.cos(angle) * len, y + Math.sin(angle) * len, 0);
        const perpA = angle + Math.PI * 0.5;
        const pL = toLight(x + Math.cos(angle) * len + Math.cos(perpA) * spread, y + Math.sin(angle) * len + Math.sin(perpA) * spread, 0);
        const pR = toLight(x + Math.cos(angle) * len - Math.cos(perpA) * spread, y + Math.sin(angle) * len - Math.sin(perpA) * spread, 0);
        const st = strength === undefined ? 0.98 : strength;
        const grad = lctx.createLinearGradient(p0.x, p0.y, pMid.x, pMid.y);
        grad.addColorStop(0, `rgba(0,0,0,${st})`);
        grad.addColorStop(0.65, `rgba(0,0,0,${(st * 0.72).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        lctx.fillStyle = grad;
        lctx.beginPath();
        lctx.moveTo(p0.x, p0.y);
        lctx.lineTo(pL.x, pL.y);
        lctx.lineTo(pR.x, pR.y);
        lctx.closePath();
        lctx.fill();
      };

      // 1. Fill offscreen darkness mask (deep dark outside lights!)
      lctx.globalCompositeOperation = 'source-over';
      lctx.clearRect(0, 0, lw, lh);
      const darkAlpha = Math.min(0.93, Math.max(0.55, theme.nightAlpha));
      lctx.fillStyle = theme.id === 'real_night' ? `rgba(2, 4, 9, ${darkAlpha})` : `rgba(5, 7, 14, ${darkAlpha})`;
      lctx.fillRect(0, 0, lw, lh);

      // 2. Punch bright clear holes through darkness for every light source!
      lctx.globalCompositeOperation = 'destination-out';

      // Streetlamps -> bright crisp illuminated pools
      const streetlights = geom.streetlights || [];
      for (let i = 0; i < streetlights.length; i++) {
        const sl = streetlights[i];
        if (!this._inBounds(sl.x, sl.y, (sl.r || 100) + 120, viewBounds)) continue;
        punchRadial(sl.x, sl.y, 0, (sl.r || 98) * 1.48, TILT_Y, 1.0);
      }

      // Garage bay & illuminated GARAJ signboards -> bright warm light pool!
      const garages = geom.garages || [];
      for (let i = 0; i < garages.length; i++) {
        const g = garages[i];
        punchRadial(g.x + g.w * 0.5, g.y + g.h * 0.5, 10, 175, TILT_Y, 0.98);
        punchRadial(g.x - 14, g.y - 16, 20, 88, TILT_Y, 0.95);
      }

      // Coastal Harbors (LİMAN) -> wide warm dockside & marina pier lighting illuminating quay + all moored boats!
      const harbors = geom.harbors || [];
      for (let i = 0; i < harbors.length; i++) {
        const hb = harbors[i];
        if (!this._inBounds(hb.cx, hb.cy, 320, viewBounds)) continue;
        punchRadial(hb.landX, hb.landY, 8, 170, TILT_Y, 0.96);
        punchRadial(hb.cx + 85, hb.cy, 8, 220, TILT_Y, 0.96);
      }

      // Abandoned getaway cars parked on harbor quays -> soft idling headlights
      const harborCars = game.harborParkedCars || [];
      for (let i = 0; i < harborCars.length; i++) {
        const hc = harborCars[i];
        if (!this._inBounds(hc.x, hc.y, 200, viewBounds)) continue;
        punchHeadlightCone(hc.x, hc.y, hc.angle, 155, 52, 0.78);
      }

      // Player vehicle -> bright twin headlight cone + close visibility halo
      if (game.player) {
        const p = game.player;
        if (p.boarding) {
          const b = p.boarding;
          punchRadial(b.runnerX, b.runnerY, 6, 74, TILT_Y, 0.96);
          if (b.toBoat) {
            punchHeadlightCone(b.parkedX, b.parkedY, b.parkedAngle, 240, 86, 0.95);
          }
        } else {
          punchRadial(p.x, p.y, 6, 86, TILT_Y, 0.95);
          punchHeadlightCone(p.x, p.y, p.angle, 275, 96, 1.0);
          punchRadial(p.x + Math.cos(p.angle) * 145, p.y + Math.sin(p.angle) * 145, 0, 108, TILT_Y, 0.72);
        }
      }

      // Police cars -> headlight cones + flashing siren illumination
      for (let i = 0; i < game.policeCars.length; i++) {
        const p = game.policeCars[i];
        if (!this._inBounds(p.x, p.y, 260, viewBounds)) continue;
        punchRadial(p.x, p.y, 8, 96, TILT_Y, 0.92);
        if (!p.flipping) {
          punchHeadlightCone(p.x, p.y, p.angle, 195, 68, 0.88);
        }
      }

      // Police helicopters -> dramatic bright ground searchlight spotlight!
      for (let i = 0; i < game.helicopters.length; i++) {
        const h = game.helicopters[i];
        punchRadial(h.lightX, h.lightY, 0, (h.lightRadius || 90) * 1.45, TILT_Y, 1.0);
      }

      // Civilian traffic cars -> crisp headlight cones illuminating the dark avenues!
      const trafficCars = game.trafficCars || [];
      for (let i = 0; i < trafficCars.length; i++) {
        const tc = trafficCars[i];
        if (!this._inBounds(tc.x, tc.y, 220, viewBounds)) continue;
        punchRadial(tc.x, tc.y, 6, 48, TILT_Y, 0.72);
        punchHeadlightCone(tc.x, tc.y, tc.angle, 175, 56, 0.85);
      }

      // Passing Train -> powerful locomotive headlamp cone sweeping down the tracks + warm lit railcar glow!
      if (game.train && game.train.active) {
        const tr = game.train;
        const noseY = tr.y + tr.dir * (tr.carLen * 0.5);
        const heading = tr.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        if (this._inBounds(tr.x, noseY, 450, viewBounds)) {
          punchHeadlightCone(tr.x, noseY, heading, 340, 96, 1.0);
        }
        for (let i = 0; i < tr.carCount; i++) {
          const cy = tr.y - tr.dir * i * tr.carSpacing;
          if (!this._inBounds(tr.x, cy, 140, viewBounds)) continue;
          punchRadial(tr.x, cy, 12, 82, TILT_Y, 0.76);
        }
      }

      // 3. Composite darkness mask over the rendered world
      ctx.save();
      ctx.drawImage(this._lightCanvas, 0, 0, this.viewW, this.viewH);

      // 4. Subtle warm luminous bloom inside streetlight pools, headlights & red/blue police sirens
      ctx.globalCompositeOperation = 'lighter';
      const toScreen = (wx, wy, wz) => {
        const pt = this._proj(wx, wy, wz || 0, cam);
        return { x: cx0 + pt.x * zoom, y: cy0 + pt.y * zoom };
      };

      for (let i = 0; i < streetlights.length; i++) {
        const sl = streetlights[i];
        if (!this._inBounds(sl.x, sl.y, (sl.r || 100) + 80, viewBounds)) continue;
        const p = toScreen(sl.x, sl.y, 0);
        const r = (sl.r || 98) * 1.1 * zoom;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(1, TILT_Y);
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, r);
        g.addColorStop(0, 'rgba(255, 226, 165, 0.18)');
        g.addColorStop(0.55, 'rgba(255, 206, 125, 0.08)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (let i = 0; i < game.policeCars.length; i++) {
        const p = game.policeCars[i];
        if (p.stunTimer > 0 || !this._inBounds(p.x, p.y, 160, viewBounds)) continue;
        const redOn = Math.sin(p.sirenPhase) > 0;
        const sp = toScreen(p.x, p.y, 16 + (p.flipping ? p.z : 0));
        const r = 74 * zoom;
        const g = ctx.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, r);
        g.addColorStop(0, redOn ? 'rgba(255, 32, 72, 0.34)' : 'rgba(48, 132, 255, 0.36)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _draw3DNightLights(ctx, game, cam) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (let i = 0; i < game.policeCars.length; i++) {
        const p = game.policeCars[i];
        if (p.stunTimer > 0) continue;
        const redOn = Math.sin(p.sirenPhase) > 0;
        const pt = this._proj(p.x, p.y, 18 + (p.flipping ? p.z : 0), cam);
        const g = ctx.createRadialGradient(pt.x, pt.y, 4, pt.x, pt.y, 70);
        g.addColorStop(0, redOn ? 'rgba(255, 23, 68, 0.42)' : 'rgba(41, 121, 255, 0.45)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 70, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // ---- HIGH-ALTITUDE 3D POLICE HELICOPTER + VOLUMETRIC SEARCHLIGHT CONE ----
    _draw3DHelicopter(ctx, h, cam, theme, t) {
      const isNotebook = theme.sketchMode === 'notebook';
      const isInk = theme.sketchMode === 'ink';
      const altZ = 132; // Flies high above the 3D skyline!

      const hPt = this._proj(h.x, h.y, altZ, cam);
      const lPt = this._proj(h.lightX, h.lightY, 0, cam);
      const hx = hPt.x;
      const hy = hPt.y;
      const lx = lPt.x;
      const ly = lPt.y;

      const spotting = h.isSpotting;
      const spotColor = spotting
        ? '255, 56, 86'
        : isNotebook
        ? '255, 224, 30'
        : '255, 244, 185';
      const beamAlpha = spotting ? 0.34 : isNotebook ? 0.28 : 0.22;

      // 1. 3D Volumetric Searchlight Cone from airborne chopper nose down to ground spotlight!
      ctx.save();
      const angleToLight = Math.atan2(ly - hy, lx - hx);
      const perpX = -Math.sin(angleToLight) * h.lightRadius * 0.65;
      const perpY = Math.cos(angleToLight) * h.lightRadius * 0.48;

      const beamGrad = ctx.createLinearGradient(hx, hy, lx, ly);
      beamGrad.addColorStop(0, `rgba(${spotColor}, 0.14)`);
      beamGrad.addColorStop(1, `rgba(${spotColor}, ${beamAlpha})`);
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(hx, hy + 6);
      ctx.lineTo(lx + perpX, ly + perpY);
      ctx.lineTo(lx - perpX, ly - perpY);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 2. Sculpted 3D Helicopter Body & Spinning Tilted Rotor!
      ctx.save();
      ctx.translate(hx, hy);

      const slice = (z, fn) => {
        ctx.save();
        ctx.translate(0, -z);
        ctx.scale(1, TILT_Y);
        ctx.rotate(ISO.ANGLE + h.angle);
        fn();
        ctx.restore();
      };

      // z = -10: Landing Skids below fuselage
      slice(-10, () => {
        ctx.strokeStyle = isNotebook ? theme.inkColor : '#94a3b8';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-14, -16);
        ctx.lineTo(18, -16);
        ctx.moveTo(-14, 16);
        ctx.lineTo(18, 16);
        ctx.stroke();
      });

      // z = 0..6: 3D Fuselage + Tail Boom + Cockpit Glass
      for (const z of [0, 4, 8]) {
        slice(z, () => {
          ctx.fillStyle = z === 0 ? '#070b14' : isNotebook ? '#1c3770' : isInk ? '#181a1e' : '#0f172a';
          ctx.fillRect(-52, -3.5, 36, 7);
          ctx.beginPath();
          ctx.ellipse(2, 0, 26, 13, 0, 0, Math.PI * 2);
          ctx.fill();

          if (z === 8) {
            if (isNotebook || isInk) {
              ctx.strokeStyle = theme.inkColor;
              ctx.lineWidth = 2;
              ctx.stroke();
            }
            // Police Stripes
            ctx.fillStyle = '#f8fafc';
            ctx.fillRect(-10, -10, 14, 20);
            ctx.fillStyle = isInk ? '#e53935' : '#2979ff';
            ctx.fillRect(-6, -10, 5, 20);
            // Tail Stabilizer & Spinning Tail Rotor
            ctx.fillStyle = '#e2e8f0';
            ctx.fillRect(-46, -11, 6, 22);
            ctx.save();
            ctx.translate(-51, 0);
            ctx.fillStyle = isNotebook ? theme.inkColor : 'rgba(200, 230, 255, 0.8)';
            const trLen = 6 + Math.abs(Math.sin(h.tailRotorAngle)) * 7;
            ctx.fillRect(-2, -trLen, 4, trLen * 2);
            ctx.restore();
            // Cockpit Canopy
            ctx.fillStyle = isNotebook ? '#7dd3fc' : '#38bdf8';
            ctx.beginPath();
            ctx.ellipse(15, 0, 10, 8.5, 0, -Math.PI * 0.55, Math.PI * 0.55);
            ctx.fill();
            // Strobe
            const redFlash = Math.sin(h.sirenPhase) > 0;
            ctx.fillStyle = redFlash ? '#ff1744' : '#2979ff';
            ctx.beginPath();
            ctx.arc(-18, 0, 4, 0, Math.PI * 2);
            ctx.fill();
          }
        });
      }

      // z = 14: Raised Spinning Main Rotor Disc & 4 Blades
      slice(14, () => {
        ctx.fillStyle = isNotebook ? 'rgba(27, 49, 97, 0.08)' : 'rgba(200, 225, 255, 0.14)';
        ctx.strokeStyle = isNotebook ? 'rgba(27, 49, 97, 0.42)' : 'rgba(200, 225, 255, 0.36)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 52, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.rotate(h.rotorAngle);
        ctx.strokeStyle = isNotebook ? 'rgba(27, 49, 97, 0.85)' : 'rgba(15, 23, 42, 0.9)';
        ctx.lineWidth = 4;
        for (let b = 0; b < 4; b++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(50, 0);
          ctx.stroke();
        }
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.restore();
    }

    _sketchRect(ctx, x, y, w, h, color, lw) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = lw || 2;
      ctx.strokeRect(x, y, w, h);
      ctx.globalAlpha *= 0.45;
      ctx.strokeRect(x + 1.4, y - 0.9, w - 1.2, h + 1.4);
      ctx.restore();
    }

    _drawHatchFill(ctx, x, y, w, h, color, spacing) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      const step = spacing || 10;
      ctx.beginPath();
      for (let d = -h; d < w + h; d += step) {
        ctx.moveTo(x + d, y);
        ctx.lineTo(x + d - h, y + h);
      }
      ctx.stroke();
      ctx.restore();
    }

    // ---- MINIMAL-REALISTIC 3D WALKING PEDESTRIAN ALONG SIDEWALKS ----
    _draw3DPedestrian(ctx, ped, cam, theme) {
      const isNotebook = theme.sketchMode === 'notebook';
      const base = this._proj(ped.x, ped.y, 0, cam);
      const stride = Math.sin(ped.phase || 0);
      const bob = Math.abs(stride) * 1.1;
      const sx = base.x;
      const sy = base.y;

      ctx.save();
      // Soft angled ground shadow matching sun direction
      const sh = this._proj(ped.x + 12 * ISO.SHADOW_WX, ped.y + 12 * ISO.SHADOW_WY, 0, cam);
      ctx.strokeStyle = isNotebook ? 'rgba(27, 49, 97, 0.14)' : (theme.shadowColor || 'rgba(14, 16, 22, 0.32)');
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sh.x, sh.y);
      ctx.stroke();

      // Walking legs
      const legSwing = stride * 2.6;
      ctx.strokeStyle = isNotebook ? theme.inkColor : (ped.pants || '#242933');
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(sx - 1.4, sy - 6.5 - bob);
      ctx.lineTo(sx - 1.4 - legSwing * 0.55, sy - 0.5);
      ctx.moveTo(sx + 1.4, sy - 6.5 - bob);
      ctx.lineTo(sx + 1.4 + legSwing * 0.55, sy - 0.5);
      ctx.stroke();

      // Torso / Coat
      ctx.fillStyle = isNotebook ? '#ffffff' : (ped.coat || '#3a4654');
      ctx.beginPath();
      ctx.roundRect(sx - 3.3, sy - 13.8 - bob, 6.6, 7.6, 2.2);
      ctx.fill();
      if (isNotebook) {
        ctx.strokeStyle = theme.inkColor;
        ctx.lineWidth = 1.0;
        ctx.stroke();
      }

      // Subtle swinging arms
      ctx.strokeStyle = isNotebook ? theme.inkColor : (ped.coat || '#3a4654');
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx - 3.4, sy - 12.6 - bob);
      ctx.lineTo(sx - 3.8 + legSwing * 0.45, sy - 7.4 - bob);
      ctx.moveTo(sx + 3.4, sy - 12.6 - bob);
      ctx.lineTo(sx + 3.8 - legSwing * 0.45, sy - 7.4 - bob);
      ctx.stroke();

      // Head + Hair cap
      ctx.fillStyle = isNotebook ? '#ffffff' : (ped.skin || '#dfb89a');
      ctx.beginPath();
      ctx.arc(sx, sy - 16.4 - bob, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isNotebook ? theme.inkColor : (ped.hair || '#26211e');
      ctx.beginPath();
      ctx.arc(sx, sy - 17.0 - bob, 2.35, Math.PI * 1.05, Math.PI * 1.95);
      ctx.fill();
      if (isNotebook) {
        ctx.strokeStyle = theme.inkColor;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(sx, sy - 16.4 - bob, 2.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // World-Space Ambient Gliding Dark Silhouette Birds (independent flight, never tracking player!)
    _drawAmbientBirds(ctx, t, cam, viewBounds, theme) {
      const tile = 4600;
      const time = t || 0;
      ctx.save();
      for (let i = 0; i < this.birds.length; i++) {
        const b = this.birds[i];
        const rawX = b.x0 + time * b.vx;
        const rawY = b.y0 + time * b.vy;
        // Wrap smoothly into the nearest large world tile without ever tracking camera motion
        const wx = rawX + Math.round((cam.x - rawX) / tile) * tile;
        const wy = rawY + Math.round((cam.y - rawY) / tile) * tile;
        if (!this._inBounds(wx, wy, 140, viewBounds)) continue;

        const z = b.alt || 115;
        const pos = this._proj(wx, wy, z, cam);
        const sh = this._proj(wx + z * ISO.SHADOW_WX * 0.45, wy + z * ISO.SHADOW_WY * 0.45, 0, cam);
        const flap = Math.sin(time * 9.5 + b.phase) * 3.8 * b.scale;
        const span = 6.2 * b.scale;

        // Soft bird shadow skimming ground below in world space
        ctx.strokeStyle = 'rgba(12, 14, 22, 0.22)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sh.x - span, sh.y - flap * 0.55);
        ctx.lineTo(sh.x, sh.y);
        ctx.lineTo(sh.x + span, sh.y - flap * 0.55);
        ctx.stroke();

        // Crisp dark V-wing silhouette
        ctx.strokeStyle = theme.nightAlpha > 0.35 ? '#0e1018' : '#1b1d24';
        ctx.lineWidth = 1.85;
        ctx.beginPath();
        ctx.moveTo(pos.x - span, pos.y - flap);
        ctx.quadraticCurveTo(pos.x - span * 0.4, pos.y - 2.2, pos.x, pos.y);
        ctx.quadraticCurveTo(pos.x + span * 0.4, pos.y - 2.2, pos.x + span, pos.y - flap);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawRain(ctx, t) {
      ctx.save();
      ctx.strokeStyle = 'rgba(160, 210, 255, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < this.rainDrops.length; i++) {
        const r = this.rainDrops[i];
        const rx = ((r.x * this.viewW - t * 260 * r.speed) % this.viewW + this.viewW) % this.viewW;
        const ry = ((r.y * this.viewH + t * 760 * r.speed) % this.viewH + this.viewH) % this.viewH;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 5, ry + r.len);
      }
      ctx.stroke();
      ctx.restore();
    }

    _drawSnow(ctx, t) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      for (let i = 0; i < this.rainDrops.length; i++) {
        const r = this.rainDrops[i];
        const sx = ((r.x * this.viewW + Math.sin(t * 1.6 + i) * 32) % this.viewW + this.viewW) % this.viewW;
        const sy = ((r.y * this.viewH + t * 95 * r.speed) % this.viewH + this.viewH) % this.viewH;
        ctx.beginPath();
        ctx.arc(sx, sy, 2 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawOffscreenArrows(ctx, game, zoom) {
      const cam = game.camera;
      const map = game.map;
      let target = null;

      if (game.escapeUnlocked && map.escapeZone) {
        target = {
          x: map.escapeZone.x + map.escapeZone.w / 2,
          y: map.escapeZone.y + map.escapeZone.h / 2,
          color: '#00e676'
        };
      } else {
        let best = null;
        let bestD = Infinity;
        for (const cp of map.checkpoints) {
          if (cp.collected) continue;
          const d = TK.dist(game.player.x, game.player.y, cp.x, cp.y);
          if (d < bestD) {
            bestD = d;
            best = cp;
          }
        }
        if (best) target = { x: best.x, y: best.y, color: '#ffbe0b' };
      }

      if (!target) return;

      const tPt = this._proj(target.x, target.y, 0, cam);
      const sx = tPt.x * zoom + this.viewW / 2;
      const sy = tPt.y * zoom + this.viewH / 2;
      if (sx >= 28 && sx <= this.viewW - 28 && sy >= 28 && sy <= this.viewH - 28) {
        return;
      }

      const angle = Math.atan2(sy - this.viewH / 2, sx - this.viewW / 2);
      const cx = TK.clamp(sx, 36, this.viewW - 36);
      const cy = TK.clamp(sy, 72, this.viewH - 42);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.fillStyle = target.color;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(-9, -9);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-9, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // =========================================================
    // CINEMATIC MURUS-INSPIRED START SCREEN SCENE
    // =========================================================
    _drawMenuScene(ctx, theme, t) {
      const W = this.viewW;
      const H = this.viewH;
      const isNotebook = theme.sketchMode === 'notebook';
      const isInk = theme.sketchMode === 'ink';

      const pal = isNotebook
        ? {
            skyTop: '#ffffff', skyMid: '#ffffff', skyBot: '#f7faff',
            haze: 'rgba(255, 255, 255, 0.78)', cloudA: 'rgba(150, 180, 224, 0.22)', cloudB: 'rgba(98, 134, 194, 0.14)',
            farRidge: '#cbd8ec', farCity: '#9fb6d8', midRidge: '#7c98c2',
            groundTop: '#dce6f5', groundBot: '#c6d6ec', road: '#364d78', roadEdge: '#1b3161', roadDash: '#ffffff',
            fg: '#1b3161', burst: 'rgba(27, 49, 97, 0.78)', beam: '255, 215, 25', heli: '#1a2f5c', fleck: 'rgba(27, 49, 97, 0.35)'
          }
        : isInk
        ? {
            skyTop: '#dadbd8', skyMid: '#cdcfcd', skyBot: '#bec0be',
            haze: 'rgba(210, 212, 210, 0.78)', cloudA: 'rgba(156, 159, 164, 0.42)', cloudB: 'rgba(116, 120, 126, 0.34)',
            farRidge: '#989b9f', farCity: '#82868b', midRidge: '#5d6066',
            groundTop: '#4c4f55', groundBot: '#313439', road: '#26282d', roadEdge: 'rgba(255,255,255,0.22)', roadDash: 'rgba(244,244,240,0.7)',
            fg: '#1b1d21', burst: 'rgba(255, 255, 255, 0.92)', beam: '255, 252, 235', heli: '#1b1d21', fleck: 'rgba(38, 40, 44, 0.45)'
          }
        : theme.id === 'neon_night'
        ? {
            skyTop: '#080d1e', skyMid: '#151233', skyBot: '#24184a',
            haze: 'rgba(36, 24, 74, 0.7)', cloudA: 'rgba(72, 45, 138, 0.35)', cloudB: 'rgba(0, 215, 255, 0.14)',
            farRidge: '#1d244a', farCity: '#151c3d', midRidge: '#101633',
            groundTop: '#0e1429', groundBot: '#080b18', road: '#131b35', roadEdge: 'rgba(0,229,255,0.4)', roadDash: 'rgba(0,229,255,0.8)',
            fg: '#060812', burst: 'rgba(0, 229, 255, 0.85)', beam: '0, 229, 255', heli: '#090d1a', fleck: 'rgba(0, 229, 255, 0.55)'
          }
        : theme.id === 'canyon'
        ? {
            skyTop: '#f0b889', skyMid: '#de8759', skyBot: '#b65b3d',
            haze: 'rgba(222, 135, 89, 0.55)', cloudA: 'rgba(255, 224, 180, 0.32)', cloudB: 'rgba(176, 82, 46, 0.25)',
            farRidge: '#96472d', farCity: '#7d3924', midRidge: '#642b1a',
            groundTop: '#562618', groundBot: '#38160d', road: '#2d2624', roadEdge: 'rgba(255,200,120,0.35)', roadDash: 'rgba(255,215,110,0.85)',
            fg: '#240f09', burst: 'rgba(255, 242, 214, 0.9)', beam: '255, 234, 160', heli: '#24110b', fleck: 'rgba(255, 226, 182, 0.45)'
          }
        : theme.id === 'winter'
        ? {
            skyTop: '#dceeff', skyMid: '#eaf5ff', skyBot: '#f5faff',
            haze: 'rgba(240, 248, 255, 0.8)', cloudA: 'rgba(175, 206, 232, 0.35)', cloudB: 'rgba(140, 182, 218, 0.25)',
            farRidge: '#9cbcd6', farCity: '#7da1bf', midRidge: '#5c81a1',
            groundTop: '#c4dced', groundBot: '#9abbd6', road: '#3a495c', roadEdge: '#ffffff', roadDash: '#ffffff',
            fg: '#1e3547', burst: 'rgba(255, 255, 255, 0.92)', beam: '255, 250, 210', heli: '#1d3242', fleck: 'rgba(255, 255, 255, 0.8)'
          }
        : theme.realistic
        ? {
            skyTop: '#59636e', skyMid: '#a3a39d', skyBot: '#d6c6a8',
            haze: 'rgba(214, 200, 176, 0.55)', cloudA: 'rgba(120, 124, 128, 0.28)', cloudB: 'rgba(80, 84, 90, 0.22)',
            farRidge: '#6d6f70', farCity: '#55585b', midRidge: '#45484b',
            groundTop: '#3e4144', groundBot: '#2a2c2f', road: '#2b2d30', roadEdge: 'rgba(235,235,230,0.35)', roadDash: 'rgba(222,186,92,0.85)',
            fg: '#1b1c1e', burst: 'rgba(245, 243, 236, 0.9)', beam: '255, 240, 210', heli: '#1d1f22', fleck: 'rgba(240, 236, 226, 0.4)'
          }
        : theme.id === 'dusk_noir' || theme.id === 'midnight_diner'
        ? {
            skyTop: '#5c2d3e', skyMid: '#a84f4c', skyBot: '#d97a5b',
            haze: 'rgba(217, 122, 91, 0.5)', cloudA: 'rgba(130, 62, 78, 0.35)', cloudB: 'rgba(72, 38, 66, 0.28)',
            farRidge: '#4f2c42', farCity: '#3b2136', midRidge: '#2e1c30',
            groundTop: '#3e2738', groundBot: '#211829', road: '#1f1c2b', roadEdge: 'rgba(246, 224, 168, 0.32)', roadDash: 'rgba(246, 224, 168, 0.85)',
            fg: '#140f1c', burst: 'rgba(255, 244, 214, 0.92)', beam: '255, 236, 172', heli: '#16111f', fleck: 'rgba(255, 224, 175, 0.45)'
          }
        : {
            skyTop: '#7f9fc2', skyMid: '#aac2da', skyBot: '#d3dfeb',
            haze: 'rgba(211, 223, 235, 0.65)', cloudA: 'rgba(255, 255, 255, 0.45)', cloudB: 'rgba(128, 152, 182, 0.25)',
            farRidge: '#6a809c', farCity: '#4f6480', midRidge: '#3b4d63',
            groundTop: '#313d4f', groundBot: '#212936', road: '#1f2530', roadEdge: 'rgba(255,255,255,0.22)', roadDash: 'rgba(255,222,115,0.85)',
            fg: '#151b24', burst: 'rgba(255, 255, 255, 0.92)', beam: '255, 246, 200', heli: '#17202e', fleck: 'rgba(255, 255, 255, 0.52)'
          };

      const skyGrad = ctx.createLinearGradient(0, 0, 0, H * 0.62);
      skyGrad.addColorStop(0, pal.skyTop);
      skyGrad.addColorStop(0.55, pal.skyMid);
      skyGrad.addColorStop(1, pal.skyBot);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, H);

      if (isNotebook) {
        ctx.save();
        ctx.strokeStyle = 'rgba(125, 172, 232, 0.36)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let y = 0; y < H; y += 32) {
          ctx.moveTo(0, y);
          ctx.lineTo(W, y);
        }
        for (let x = 0; x < W; x += 32) {
          ctx.moveTo(x, 0);
          ctx.lineTo(x, H);
        }
        ctx.stroke();
        ctx.restore();
      }

      const cx = W * 0.5;
      const horizonY = H * 0.54;
      const sway = Math.sin(t * 0.4) * 10;

      // Smoke plume
      ctx.save();
      ctx.fillStyle = pal.cloudA;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.bezierCurveTo(W * 0.04, H * 0.3, W * 0.14, H * 0.25, W * 0.23, H * 0.36);
      ctx.bezierCurveTo(W * 0.28, H * 0.18, W * 0.38, H * 0.1, cx + sway * 0.4, H * 0.11);
      ctx.bezierCurveTo(W * 0.61, H * 0.08, W * 0.72, H * 0.17, W * 0.76, H * 0.35);
      ctx.bezierCurveTo(W * 0.85, H * 0.24, W * 0.95, H * 0.28, W, H * 0.4);
      ctx.lineTo(W, horizonY + 40);
      ctx.lineTo(0, horizonY + 40);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = pal.cloudB;
      ctx.beginPath();
      ctx.moveTo(cx - W * 0.26, horizonY);
      ctx.bezierCurveTo(cx - W * 0.24, H * 0.24, cx - W * 0.12, H * 0.14, cx + sway * 0.5, H * 0.15);
      ctx.bezierCurveTo(cx + W * 0.14, H * 0.13, cx + W * 0.24, H * 0.25, cx + W * 0.26, horizonY);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      const h1x = W * 0.22 + Math.sin(t * 0.52) * W * 0.05;
      const h1y = H * 0.25 + Math.cos(t * 0.85) * 10;
      const h1tx = cx - W * 0.06 + Math.sin(t * 0.78) * W * 0.16;
      const h1ty = horizonY + H * 0.14;

      const h2x = W * 0.79 + Math.cos(t * 0.46) * W * 0.05;
      const h2y = H * 0.28 + Math.sin(t * 0.75) * 9;
      const h2tx = cx + W * 0.08 + Math.cos(t * 0.68) * W * 0.15;
      const h2ty = horizonY + H * 0.12;

      const drawMenuBeam = (hx, hy, tx, ty) => {
        ctx.save();
        const bg = ctx.createLinearGradient(hx, hy, tx, ty);
        bg.addColorStop(0, `rgba(${pal.beam}, 0.34)`);
        bg.addColorStop(0.65, `rgba(${pal.beam}, 0.12)`);
        bg.addColorStop(1, `rgba(${pal.beam}, 0)`);
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(hx, hy + 4);
        ctx.lineTo(tx - 78, ty);
        ctx.lineTo(tx + 78, ty);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };
      drawMenuBeam(h1x, h1y, h1tx, h1ty);
      drawMenuBeam(h2x, h2y, h2tx, h2ty);

      // Skyline & ridges
      ctx.save();
      ctx.fillStyle = pal.farRidge;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(W * 0.12, horizonY - 46);
      ctx.lineTo(W * 0.24, horizonY - 18);
      ctx.lineTo(W * 0.35, horizonY - 58);
      ctx.lineTo(W * 0.46, horizonY - 26);
      ctx.lineTo(W * 0.56, horizonY - 44);
      ctx.lineTo(W * 0.69, horizonY - 22);
      ctx.lineTo(W * 0.82, horizonY - 56);
      ctx.lineTo(W * 0.94, horizonY - 28);
      ctx.lineTo(W, horizonY - 38);
      ctx.lineTo(W, H);
      ctx.lineTo(0, H);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = pal.farCity;
      const towers = [
        [0.14, 0.032, 62], [0.18, 0.024, 92], [0.22, 0.036, 54],
        [0.27, 0.028, 84], [0.32, 0.022, 108], [0.36, 0.03, 66],
        [0.42, 0.026, 76], [0.56, 0.024, 82], [0.61, 0.032, 64],
        [0.66, 0.026, 104], [0.71, 0.034, 72], [0.76, 0.025, 90], [0.81, 0.032, 58]
      ];
      towers.forEach(([xf, wf, hgt]) => {
        const tx = W * xf;
        const tw = W * wf;
        ctx.fillRect(tx, horizonY - hgt, tw, hgt + 30);
        if (hgt > 88) ctx.fillRect(tx + tw * 0.45, horizonY - hgt - 16, 2, 16);
      });

      const mistGrad = ctx.createLinearGradient(0, horizonY - 70, 0, horizonY + 25);
      mistGrad.addColorStop(0, 'rgba(0,0,0,0)');
      mistGrad.addColorStop(0.75, pal.haze);
      mistGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mistGrad;
      ctx.fillRect(0, horizonY - 70, W, 95);

      ctx.fillStyle = pal.midRidge;
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 12);
      ctx.lineTo(W * 0.16, horizonY - 26);
      ctx.lineTo(W * 0.26, horizonY - 6);
      ctx.lineTo(W * 0.36, horizonY + 14);
      ctx.lineTo(W * 0.5, horizonY + 16);
      ctx.lineTo(W * 0.64, horizonY + 8);
      ctx.lineTo(W * 0.77, horizonY - 18);
      ctx.lineTo(W * 0.9, horizonY - 8);
      ctx.lineTo(W, horizonY + 10);
      ctx.lineTo(W, H);
      ctx.lineTo(0, H);
      ctx.closePath();
      ctx.fill();

      const sirenRed = Math.sin(t * 7.5) > 0;
      const sx = W * (sirenRed ? 0.42 : 0.58);
      const sg = ctx.createRadialGradient(sx, horizonY + 10, 4, sx, horizonY + 10, 150);
      sg.addColorStop(0, sirenRed ? 'rgba(255, 35, 72, 0.32)' : 'rgba(41, 121, 255, 0.32)');
      sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, horizonY - 140, W, 280);

      const gGrad = ctx.createLinearGradient(0, horizonY + 20, 0, H);
      gGrad.addColorStop(0, pal.groundTop);
      gGrad.addColorStop(1, pal.groundBot);
      ctx.fillStyle = gGrad;
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 34);
      ctx.bezierCurveTo(W * 0.22, horizonY + 4, W * 0.36, horizonY + 28, W * 0.5, horizonY + 24);
      ctx.bezierCurveTo(W * 0.68, horizonY + 18, W * 0.82, horizonY + 6, W, horizonY + 32);
      ctx.lineTo(W, H);
      ctx.lineTo(0, H);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Perspective Highway
      ctx.save();
      const roadPts = [];
      const steps = 26;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const p = u * u;
        const ry = TK.lerp(horizonY + 20, H + 12, p);
        const rx = cx + Math.sin(u * Math.PI * 1.65 + 0.35) * W * 0.13 * (0.2 + p * 0.8) - p * W * 0.12;
        const halfW = TK.lerp(3.5, Math.max(46, W * 0.048), p);
        roadPts.push({ x: rx, y: ry, hw: halfW });
      }
      ctx.fillStyle = pal.road;
      ctx.beginPath();
      ctx.moveTo(roadPts[0].x - roadPts[0].hw, roadPts[0].y);
      for (let i = 1; i < roadPts.length; i++) ctx.lineTo(roadPts[i].x - roadPts[i].hw, roadPts[i].y);
      for (let i = roadPts.length - 1; i >= 0; i--) ctx.lineTo(roadPts[i].x + roadPts[i].hw, roadPts[i].y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.roadEdge;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.strokeStyle = pal.roadDash;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([12, 16]);
      ctx.lineDashOffset = -t * 54;
      ctx.beginPath();
      ctx.moveTo(roadPts[1].x, roadPts[1].y);
      for (let i = 2; i < roadPts.length; i++) ctx.lineTo(roadPts[i].x, roadPts[i].y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Sky Helicopters
      const drawSkyHeli = (hx, hy, dir, scale) => {
        ctx.save();
        ctx.translate(hx, hy);
        ctx.scale(dir * scale, scale);
        ctx.fillStyle = pal.heli;
        ctx.strokeStyle = pal.heli;
        ctx.beginPath();
        ctx.ellipse(0, 0, 18, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-35, -2.2, 20, 3.6);
        ctx.fillRect(-37, -8.5, 3.8, 9.5);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-11, 10);
        ctx.lineTo(13, 10);
        ctx.moveTo(-4, 6);
        ctx.lineTo(-4, 10);
        ctx.moveTo(6, 6);
        ctx.lineTo(6, 10);
        ctx.stroke();
        const rSpan = 24 + Math.abs(Math.sin(t * 28)) * 11;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-rSpan, -10.5);
        ctx.lineTo(rSpan, -10.5);
        ctx.moveTo(0, -10.5);
        ctx.lineTo(0, -6);
        ctx.stroke();
        ctx.fillStyle = Math.sin(t * 12) > 0 ? '#ff1744' : '#2979ff';
        ctx.beginPath();
        ctx.arc(-7, 5.5, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      drawSkyHeli(h1x, h1y, 1, 0.96);
      drawSkyHeli(h2x, h2y, -1, 0.76);

      // Hand-Brushed Chalk Arch
      ctx.save();
      const titleY = Math.max(88, H * 0.19);
      const frameW = W < 600 ? W * 0.78 : Math.min(W * 0.46, 520);
      const frameH = Math.min(H * 0.19, 145);
      ctx.strokeStyle = pal.burst;
      ctx.lineCap = 'round';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(cx - frameW * 0.5, titleY + frameH);
      ctx.quadraticCurveTo(cx - frameW * 0.49, titleY + frameH * 0.4, cx - frameW * 0.48, titleY + 12);
      ctx.moveTo(cx + frameW * 0.48, titleY + 10);
      ctx.quadraticCurveTo(cx + frameW * 0.49, titleY + frameH * 0.4, cx + frameW * 0.5, titleY + frameH);
      ctx.stroke();

      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(cx - frameW * 0.49, titleY + 34);
      ctx.quadraticCurveTo(cx - frameW * 0.18, titleY + 29, cx + frameW * 0.49, titleY + 33);
      ctx.stroke();
      ctx.restore();

      // Foreground Dark Framing Silhouettes
      ctx.save();
      ctx.fillStyle = pal.fg;
      ctx.beginPath();
      ctx.moveTo(0, H * 0.34);
      ctx.lineTo(W * 0.045, H * 0.37);
      ctx.lineTo(W * 0.072, H * 0.45);
      ctx.lineTo(W * 0.092, H * 0.58);
      ctx.lineTo(W * 0.118, H * 0.76);
      ctx.lineTo(W * 0.132, H);
      ctx.lineTo(0, H);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(W, H * 0.36);
      ctx.lineTo(W * 0.945, H * 0.42);
      ctx.lineTo(W * 0.895, H * 0.54);
      ctx.lineTo(W * 0.845, H * 0.68);
      ctx.lineTo(W * 0.795, H * 0.84);
      ctx.lineTo(W * 0.755, H);
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();

      if (isNotebook) {
        this._drawHatchFill(ctx, 0, H * 0.34, W * 0.14, H * 0.66, 'rgba(255, 255, 255, 0.22)', 10);
        this._drawHatchFill(ctx, W * 0.75, H * 0.36, W * 0.25, H * 0.64, 'rgba(255, 255, 255, 0.22)', 10);
      }
      ctx.restore();

      // Floating flecks
      ctx.save();
      ctx.fillStyle = pal.fleck;
      for (let i = 0; i < 16; i++) {
        const fx = ((i * 97 + t * (7 + (i % 4) * 3)) % (W + 40)) - 20;
        const fy = ((i * 59 - t * (10 + (i % 4) * 4)) % (H * 0.6) + H * 0.6) % (H * 0.6);
        ctx.fillRect(fx, fy, 2.5 + (i % 3), 5 + (i % 4));
      }
      ctx.restore();

      if (theme.rain) this._drawRain(ctx, t);
      else if (theme.snow) this._drawSnow(ctx, t);
    }

    _roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }
  }

  TK.GameRenderer = GameRenderer;
})();
