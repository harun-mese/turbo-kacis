(function () {
  const TK = (window.TurboKacis = window.TurboKacis || {});

  class GameRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.viewW = window.innerWidth;
      this.viewH = window.innerHeight;
      this.rainDrops = [];
      for (let i = 0; i < 90; i++) {
        this.rainDrops.push({
          x: Math.random(),
          y: Math.random(),
          len: 14 + Math.random() * 14,
          speed: 0.75 + Math.random() * 0.55
        });
      }
      this.resize();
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

      // Dedicated atmospheric MURUS-style cinematic backdrop for Menu / Map / Theme screens
      if (
        game.state === 'MENU' ||
        game.state === 'LEVEL_SELECT' ||
        (game.state === 'THEME_SELECT' && game.returnOverlayAfterTheme !== 'PAUSED')
      ) {
        this._drawMenuScene(ctx, theme, game.elapsed);
        return;
      }

      const cam = game.camera;
      const zoom = cam.zoom;

      // Clear background
      ctx.fillStyle = theme.ground;
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      ctx.save();
      ctx.translate(this.viewW / 2 + cam.shakeX, this.viewH / 2 + cam.shakeY);
      ctx.scale(zoom, zoom);
      ctx.translate(-cam.x, -cam.y);

      const halfW = (this.viewW / 2) / zoom + 180;
      const halfH = (this.viewH / 2) / zoom + 180;
      const viewBounds = {
        minX: cam.x - halfW,
        maxX: cam.x + halfW,
        minY: cam.y - halfH,
        maxY: cam.y + halfH
      };

      const geom = map.getVisibleGeometry(viewBounds);

      // 1. Roads, Terrains, Water, Bridges, Kerbs & Pure White Kareli Defter Grid
      this._drawWorldGround(ctx, map, geom, theme, viewBounds, game.elapsed);

      // 2. Skid marks & scorches
      this._drawSkidsAndScorches(ctx, game, theme, viewBounds);

      // 3. Objectives (Checkpoints & Escape Zone — pure visuals, no text!)
      if (!map.infinite) {
        this._drawObjectives(ctx, game, map, theme);
      }

      // 4. Aerial Hazards
      this._drawAerialHazards(ctx, game.hazards, game.elapsed, theme);

      // 5. Power-Ups
      this._drawPowerUps(ctx, game.powerUps, game.elapsed, theme);

      // 6. Street Props
      this._drawProps(ctx, geom.props, theme, viewBounds);

      // 7. Ground Vehicles
      for (let i = 0; i < game.policeCars.length; i++) {
        const p = game.policeCars[i];
        if (this._inBounds(p.x, p.y, 90, viewBounds)) {
          this._drawPoliceCar(ctx, p, theme);
        }
      }

      if (game.player) {
        this._drawPlayerCar(ctx, game.player, game.joystick, theme, game.elapsed);
      }

      // 8. Ground Particles
      this._drawParticles(ctx, game.particles);

      // 9. 2.5D Extruded Buildings, Shipping Containers, Mesas & Circular Obstacles (Silos, Pines, Boulders, Fountains, Tires)
      this._drawBuildings25D(ctx, geom.buildings, cam, theme, viewBounds);
      this._drawCircularObstacles(ctx, geom.circles || [], theme, viewBounds, game.elapsed);

      // 10. Covered Overpasses (above cars, below helicopters)
      this._drawOverpasses(ctx, geom.overpasses, game.player, theme, viewBounds);

      // 11. Night Atmosphere & Glows
      if (theme.nightAlpha > 0) {
        ctx.fillStyle = `rgba(4, 8, 22, ${theme.nightAlpha})`;
        ctx.fillRect(viewBounds.minX, viewBounds.minY, halfW * 2, halfH * 2);
        this._drawNightLights(ctx, game);
      }

      // 12. Police Helicopters (top layer)
      for (let i = 0; i < game.helicopters.length; i++) {
        this._drawHelicopter(ctx, game.helicopters[i], game.player, theme, game.elapsed);
      }

      ctx.restore();

      // 13. Weather Overlays (Rain / Falling Snow)
      if (theme.rain) {
        this._drawRain(ctx, game.elapsed);
      } else if (theme.snow) {
        this._drawSnow(ctx, game.elapsed);
      }

      // 14. Pure visual offscreen chevron arrows (zero text!)
      if (game.state === 'PLAYING' && game.player && !map.infinite) {
        this._drawOffscreenArrows(ctx, game, zoom);
      }
    }

    _inBounds(x, y, pad, b) {
      return x >= b.minX - pad && x <= b.maxX + pad && y >= b.minY - pad && y <= b.maxY + pad;
    }

    _drawWorldGround(ctx, map, geom, theme, viewBounds, t) {
      const isNotebook = theme.sketchMode === 'notebook';
      const isInk = theme.sketchMode === 'ink';
      const x0 = map.infinite ? viewBounds.minX : 0;
      const y0 = map.infinite ? viewBounds.minY : 0;
      const rw = map.infinite ? viewBounds.maxX - viewBounds.minX : map.width;
      const rh = map.infinite ? viewBounds.maxY - viewBounds.minY : map.height;

      // 1. Base Map Terrain (Grass / Sand / Concrete — OR Pure Crisp White Graph Paper in DEFTER!)
      if (isNotebook) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x0, y0, rw, rh);

        // Crisp symmetric Kareli Matematik Defteri squares (32px + major 160px!)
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

        // Subtle major 5x5 squares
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

        // Distinctive Terrain Textures (Ocean Waves / Striped Stadium Grass / Desert Dunes / Snow Sparkles)
        ctx.save();
        if (geom.terrain === 'ocean') {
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
          // Two-tone manicured stadium grass mowing stripes!
          ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
          const stripeW = 88;
          const sx0 = Math.floor(viewBounds.minX / (stripeW * 2)) * (stripeW * 2);
          for (let sx = sx0; sx <= viewBounds.maxX; sx += stripeW * 2) {
            ctx.fillRect(sx, viewBounds.minY, stripeW, viewBounds.maxY - viewBounds.minY);
          }
        } else if (geom.terrain === 'sand') {
          // Sweeping golden desert wind dunes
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
          // Crisp snowdrift soft blue contours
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

      // 1b. Tropical Island Landmasses with Golden Sandy Beaches!
      const landMasses = geom.landMasses || [];
      for (let i = 0; i < landMasses.length; i++) {
        const lm = landMasses[i];
        const b = lm.beach || 26;
        ctx.save();
        // Shallow turquoise foam halo around beach
        ctx.fillStyle = isNotebook ? 'rgba(72, 178, 245, 0.14)' : 'rgba(130, 232, 245, 0.34)';
        this._roundRect(ctx, lm.x - 16, lm.y - 16, lm.w + 32, lm.h + 32, 46);
        ctx.fill();

        // Golden sandy beach perimeter
        ctx.fillStyle = theme.beach || '#f3d48c';
        this._roundRect(ctx, lm.x, lm.y, lm.w, lm.h, 34);
        ctx.fill();
        if (isNotebook) {
          ctx.strokeStyle = theme.inkColor;
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // Lush green island interior
        ctx.fillStyle = theme.terrainGrass || '#388e52';
        this._roundRect(ctx, lm.x + b, lm.y + b, lm.w - b * 2, lm.h - b * 2, 22);
        ctx.fill();
        ctx.restore();
      }

      // 1c. Drivable Slippery Frozen Ice Lakes!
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

        // Glossy diagonal ice reflections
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

      // 2. Water Channels, Harbors, Lakes & Animated Ripples!
      const waters = geom.waters || [];
      for (let i = 0; i < waters.length; i++) {
        const w = waters[i];
        if (w.x + w.w < viewBounds.minX || w.x > viewBounds.maxX || w.y + w.h < viewBounds.minY || w.y > viewBounds.maxY) {
          continue;
        }
        ctx.save();
        ctx.fillStyle = theme.water || '#1e6b99';
        ctx.fillRect(w.x, w.y, w.w, w.h);

        // Seawall / shoreline edge
        ctx.strokeStyle = isNotebook ? '#1b5e9e' : theme.curb;
        ctx.lineWidth = isNotebook ? 3 : 6;
        ctx.strokeRect(w.x, w.y, w.w, w.h);

        // Animated water ripple arcs
        ctx.beginPath();
        ctx.rect(w.x + 6, w.y + 6, w.w - 12, w.h - 12);
        ctx.clip();
        ctx.strokeStyle = theme.waterWave || 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = 2;
        const shift = ((t || 0) * 18) % 64;
        for (let wy = w.y + 24; wy < w.y + w.h - 12; wy += 42) {
          for (let wx = w.x - 32 + shift; wx < w.x + w.w + 32; wx += 64) {
            ctx.beginPath();
            ctx.moveTo(wx, wy);
            ctx.quadraticCurveTo(wx + 12, wy - 6, wx + 24, wy);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // 3. Paved Road Strips (Distinct Asphalt Ribbons on regular themes; clean ink lane dashes on Pure White Kareli Defter!)
      const roadRects = geom.roadRects || [];
      if (roadRects.length > 0) {
        if (!isNotebook) {
          // First pass: road curb borders
          ctx.fillStyle = theme.roadBorder || theme.curb;
          for (let i = 0; i < roadRects.length; i++) {
            const r = roadRects[i];
            if (r.x + r.w < viewBounds.minX || r.x > viewBounds.maxX || r.y + r.h < viewBounds.minY || r.y > viewBounds.maxY) {
              continue;
            }
            ctx.fillRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
          }

          // Second pass: clean asphalt interior
          ctx.fillStyle = theme.road;
          for (let i = 0; i < roadRects.length; i++) {
            const r = roadRects[i];
            if (r.x + r.w < viewBounds.minX || r.x > viewBounds.maxX || r.y + r.h < viewBounds.minY || r.y > viewBounds.maxY) {
              continue;
            }
            ctx.fillRect(r.x, r.y, r.w, r.h);
          }
        }

        // Dashed center lane markings inside every road strip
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

      // 4. Water Bridges (Drawn cleanly OVER water channels!)
      const bridges = geom.bridges || [];
      for (let i = 0; i < bridges.length; i++) {
        const br = bridges[i];
        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.fillRect(br.x + 8, br.y + 8, br.w, br.h);

        ctx.fillStyle = isNotebook ? '#eef3fb' : theme.road;
        ctx.fillRect(br.x, br.y, br.w, br.h);

        // Steel bridge guardrails on the two water-facing edges
        ctx.strokeStyle = isNotebook ? '#1b3161' : '#cbd5e1';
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

        // Center bridge dash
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

      // 5. Red-and-White Racing Kerbs & Checkered Start/Finish Grids (for YARIŞ PİSTİ!)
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
          if (p.kind === 'park') {
            ctx.fillStyle = theme.park;
            ctx.fillRect(p.x + 12, p.y + 12, p.w - 24, p.h - 24);
            ctx.strokeStyle = theme.parkAccent;
            ctx.lineWidth = 3;
            ctx.strokeRect(p.x + 22, p.y + 22, p.w - 44, p.h - 44);
          } else {
            ctx.fillStyle = isInk ? '#b9bcba' : theme.curb;
            ctx.fillRect(p.x + 10, p.y + 10, p.w - 20, p.h - 20);
            ctx.strokeStyle = isInk ? 'rgba(24, 26, 30, 0.35)' : 'rgba(255, 255, 255, 0.15)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(p.x + p.w / 2, p.y + p.h / 2, Math.min(p.w, p.h) * 0.34, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }

      // 7. Sidewalks under building blocks
      for (let i = 0; i < geom.sidewalks.length; i++) {
        const s = geom.sidewalks[i];
        if (s.x + s.w < viewBounds.minX || s.x > viewBounds.maxX || s.y + s.h < viewBounds.minY || s.y > viewBounds.maxY) {
          continue;
        }
        if (isNotebook) {
          ctx.fillStyle = theme.sidewalk;
          ctx.fillRect(s.x, s.y, s.w, s.h);
          this._sketchRect(ctx, s.x, s.y, s.w, s.h, 'rgba(27, 49, 97, 0.5)', 1.5);
        } else {
          ctx.fillStyle = theme.sidewalk;
          ctx.fillRect(s.x, s.y, s.w, s.h);
          ctx.strokeStyle = theme.curb;
          ctx.lineWidth = isInk ? 2.5 : 3;
          ctx.strokeRect(s.x + 1.5, s.y + 1.5, s.w - 3, s.h - 3);
        }
      }

      // 8. Bounded world outer border
      if (!map.infinite) {
        ctx.strokeStyle = isNotebook ? theme.inkColor : theme.curb;
        ctx.lineWidth = isNotebook ? 5 : 14;
        ctx.strokeRect(7, 7, map.width - 14, map.height - 14);
      }
    }

    _sketchRect(ctx, x, y, w, h, color, lw) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = lw || 2;
      ctx.strokeRect(x, y, w, h);
      // Slight double-pen hand-drawn offset stroke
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
          : `rgba(255, 190, 11, ${0.28 + pulse * 0.55})`;
        ctx.lineWidth = isNotebook ? 3.5 : 4;
        ctx.beginPath();
        ctx.arc(0, 0, cp.radius + pulse * 12, 0, Math.PI * 2);
        ctx.stroke();

        const grad = ctx.createRadialGradient(0, 0, 6, 0, 0, cp.radius);
        grad.addColorStop(0, 'rgba(255, 205, 45, 0.55)');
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

      // Escape Zone (Pure visual animated chevrons, zero text)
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

          // Shrinking lock circle + crosshair (pure icon, zero text)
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

    _drawPowerUps(ctx, powerUps, t, theme) {
      const isNotebook = theme.sketchMode === 'notebook';
      for (let i = 0; i < powerUps.length; i++) {
        const p = powerUps[i];
        if (!p.alive) continue;

        const bob = Math.sin(p.bob) * 3;
        const colors = {
          repair: { bg: '#00c853', glow: 'rgba(0, 230, 118, 0.32)', icon: '+' },
          nitro: { bg: '#00b0ff', glow: 'rgba(0, 229, 255, 0.36)', icon: '⚡' },
          jammer: { bg: '#d500f9', glow: 'rgba(224, 64, 251, 0.36)', icon: '◈' }
        }[p.kind];

        ctx.save();
        ctx.translate(p.x, p.y + bob);

        ctx.fillStyle = colors.glow;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius + 5 + Math.sin(t * 6) * 2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = isNotebook ? '#fffdf5' : '#0f172a';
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
    }

    _drawProps(ctx, props, theme, viewBounds) {
      const isNotebook = theme.sketchMode === 'notebook';
      const isInk = theme.sketchMode === 'ink';

      for (let i = 0; i < props.length; i++) {
        const pr = props[i];
        if (!this._inBounds(pr.x, pr.y, 40, viewBounds)) continue;

        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(pr.rot);
        if (!pr.alive) ctx.globalAlpha = 0.52;

        if (pr.kind === 'cone') {
          ctx.fillStyle = isInk ? '#2a2d32' : '#ff6d00';
          ctx.beginPath();
          ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
          ctx.fill();
          if (isNotebook) {
            ctx.strokeStyle = theme.inkColor;
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
          ctx.fill();
        } else if (pr.kind === 'crate') {
          ctx.fillStyle = isNotebook ? '#f0d8a8' : isInk ? '#5c6066' : '#9c6644';
          ctx.strokeStyle = isNotebook ? theme.inkColor : isInk ? '#181a1e' : '#583101';
          ctx.lineWidth = 1.8;
          ctx.fillRect(-9, -9, 18, 18);
          ctx.strokeRect(-9, -9, 18, 18);
          ctx.beginPath();
          ctx.moveTo(-8, -8);
          ctx.lineTo(8, 8);
          ctx.stroke();
        } else if (pr.kind === 'hydrant') {
          ctx.fillStyle = '#e53935';
          ctx.beginPath();
          ctx.arc(0, 0, 6, 0, Math.PI * 2);
          ctx.fill();
          if (isNotebook) {
            ctx.strokeStyle = theme.inkColor;
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
        } else if (pr.kind === 'tree') {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
          ctx.beginPath();
          ctx.arc(4, 5, 16, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = isNotebook ? '#98d8a0' : isInk ? '#505552' : '#2d6a4f';
          ctx.beginPath();
          ctx.arc(0, 0, 16, 0, Math.PI * 2);
          ctx.fill();
          if (isNotebook || isInk) {
            ctx.strokeStyle = theme.inkColor;
            ctx.lineWidth = 2;
            ctx.stroke();
          }
          ctx.fillStyle = isNotebook ? '#c8eed0' : isInk ? '#7a807c' : '#52b788';
          ctx.beginPath();
          ctx.arc(-4, -4, 8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    _drawPlayerCar(ctx, p, joystick, theme, t) {
      const isNotebook = theme.sketchMode === 'notebook';
      const isInk = theme.sketchMode === 'ink';

      ctx.save();
      ctx.translate(p.x, p.y);

      // Subtle directional steering arc
      if (joystick && joystick.active) {
        ctx.save();
        ctx.rotate(joystick.angle);
        ctx.strokeStyle = isNotebook ? 'rgba(218, 80, 20, 0.72)' : 'rgba(255, 190, 11, 0.65)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 34, -0.45, 0.45);
        ctx.stroke();
        ctx.fillStyle = isNotebook ? '#d84315' : '#ffbe0b';
        ctx.beginPath();
        ctx.moveTo(41, 0);
        ctx.lineTo(34, -5);
        ctx.lineTo(34, 5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      if (p.jammerTimer > 0) {
        ctx.strokeStyle = `rgba(213, 0, 249, ${0.5 + 0.35 * Math.sin(t * 14)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 30 + Math.sin(t * 10) * 3, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.nitroTimer > 0) {
        ctx.strokeStyle = `rgba(0, 200, 255, ${0.55 + 0.35 * Math.sin(t * 18)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 28, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.rotate(p.angle);

      // Headlights (subtle in daylight/paper, vivid at night)
      if (!isNotebook) {
        const beamAlpha = theme.nightAlpha > 0.2 ? 0.28 : 0.1;
        const grad = ctx.createLinearGradient(18, 0, 145, 0);
        grad.addColorStop(0, `rgba(255, 248, 210, ${beamAlpha})`);
        grad.addColorStop(1, 'rgba(255, 248, 210, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(18, -8);
        ctx.lineTo(145, -38);
        ctx.lineTo(145, 38);
        ctx.lineTo(18, 8);
        ctx.closePath();
        ctx.fill();
      }

      // Shadow
      ctx.fillStyle = isNotebook ? 'rgba(29, 53, 102, 0.16)' : 'rgba(0, 0, 0, 0.4)';
      this._roundRect(ctx, -18, -8, 40, 22, 6);
      ctx.fill();

      // Wheels
      ctx.fillStyle = isNotebook ? theme.inkColor : '#0c0f14';
      ctx.fillRect(-15, -13, 9, 4);
      ctx.fillRect(-15, 9, 9, 4);
      for (const wy of [-11, 11]) {
        ctx.save();
        ctx.translate(11, wy);
        ctx.rotate(p.steerVisual * 0.38);
        ctx.fillRect(-4.5, -2, 9, 4);
        ctx.restore();
      }

      // Car Body
      const flashWhite = p.invulnTimer > 0.2;
      const bodyCol = flashWhite
        ? '#ffffff'
        : p.empSlowTimer > 0
        ? '#7c3aed'
        : isInk
        ? '#e53935'
        : '#ff3d00';
      ctx.fillStyle = bodyCol;
      this._roundRect(ctx, -20, -11, 40, 22, 6);
      ctx.fill();

      if (isNotebook || isInk) {
        ctx.strokeStyle = theme.inkColor;
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }

      // Racing stripe
      ctx.fillStyle = isInk ? '#ffffff' : '#ffbe0b';
      ctx.fillRect(-18, -2.5, 36, 5);

      // Cabin
      ctx.fillStyle = isNotebook ? '#1d3566' : '#0f172a';
      this._roundRect(ctx, -10, -8.5, 19, 17, 4);
      ctx.fill();

      ctx.fillStyle = flashWhite ? '#fff' : isInk ? '#f44336' : '#ff6e40';
      this._roundRect(ctx, -8, -6.5, 11, 13, 3);
      ctx.fill();

      ctx.fillStyle = 'rgba(140, 230, 255, 0.65)';
      ctx.fillRect(4, -7, 4, 14);

      // Rear Spoiler
      ctx.fillStyle = isNotebook ? theme.inkColor : '#1e293b';
      ctx.fillRect(-20, -10.5, 3.5, 21);

      ctx.fillStyle = '#fffde7';
      ctx.fillRect(17, -9, 3, 4.5);
      ctx.fillRect(17, 4.5, 3, 4.5);

      ctx.restore();
    }

    _drawPoliceCar(ctx, p, theme) {
      const spec = p.spec;
      const redOn = Math.sin(p.sirenPhase) > 0;
      const isNotebook = theme.sketchMode === 'notebook';
      const isInk = theme.sketchMode === 'ink';

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);

      const hl = p.length / 2;
      const hw = p.width / 2;

      // Shadow
      ctx.fillStyle = isNotebook ? 'rgba(29, 53, 102, 0.16)' : 'rgba(0, 0, 0, 0.4)';
      this._roundRect(ctx, -hl + 2, -hw + 2, p.length, p.width, 5);
      ctx.fill();

      // Wheels
      ctx.fillStyle = isNotebook ? theme.inkColor : '#090b10';
      ctx.fillRect(-hl + 5, -hw - 2, 9, 3.5);
      ctx.fillRect(-hl + 5, hw - 1.5, 9, 3.5);
      ctx.fillRect(hl - 14, -hw - 2, 9, 3.5);
      ctx.fillRect(hl - 14, hw - 1.5, 9, 3.5);

      // Chassis
      ctx.fillStyle =
        p.stunTimer > 0
          ? '#6d28d9'
          : isNotebook
          ? '#204286'
          : isInk
          ? '#1e2024'
          : spec.bodyColor;
      this._roundRect(ctx, -hl, -hw, p.length, p.width, p.type === 'swat' ? 4 : 6);
      ctx.fill();

      if (isNotebook || isInk) {
        ctx.strokeStyle = theme.inkColor;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      if (p.type === 'swat') {
        ctx.fillStyle = isNotebook ? '#395a9c' : isInk ? '#383b42' : spec.accentColor;
        ctx.fillRect(-hl + 4, -hw + 3, p.length - 12, p.width - 6);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(hl - 2, -hw + 1, 4, p.width - 2);
        ctx.fillStyle = spec.stripeColor;
        ctx.fillRect(-hl + 6, -2.5, p.length - 16, 5);
      } else {
        ctx.fillStyle = isNotebook ? '#faf7ec' : spec.accentColor;
        ctx.fillRect(-hl * 0.45, -hw + 1, p.length * 0.48, p.width - 2);
        ctx.fillStyle = isNotebook ? '#1d3566' : spec.stripeColor;
        ctx.fillRect(-hl + 3, -hw + 1, p.length - 6, 2);
        ctx.fillRect(-hl + 3, hw - 3, p.length - 6, 2);
      }

      // Windshields
      ctx.fillStyle = isNotebook ? '#1a2f5c' : '#0b1220';
      ctx.fillRect(hl * 0.12, -hw + 3, 6, p.width - 6);
      if (p.type !== 'swat') {
        ctx.fillRect(-hl * 0.56, -hw + 3.5, 4.5, p.width - 7);
      }

      // Flashing Roof Lightbar
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-3, -hw + 3, 6, p.width - 6);
      ctx.fillStyle = redOn ? '#ff1744' : '#550a18';
      ctx.fillRect(-2.5, -hw + 3.5, 5, (p.width - 7) / 2);
      ctx.fillStyle = !redOn ? '#2979ff' : '#0b2254';
      ctx.fillRect(-2.5, 0, 5, (p.width - 7) / 2);

      // Siren glow / highlighter splash
      if (p.stunTimer <= 0) {
        const sColor = redOn ? 'rgba(255, 23, 68, 0.34)' : 'rgba(41, 121, 255, 0.36)';
        const sGrad = ctx.createRadialGradient(0, redOn ? -6 : 6, 2, 0, redOn ? -6 : 6, 36);
        sGrad.addColorStop(0, sColor);
        sGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = sGrad;
        ctx.beginPath();
        ctx.arc(0, redOn ? -6 : 6, 36, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      // Tiny damage bar only if damaged
      if (p.health < p.maxHealth) {
        const pct = TK.clamp(p.health / p.maxHealth, 0, 1);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.fillRect(p.x - 16, p.y - p.radius - 11, 32, 4);
        ctx.fillStyle = pct > 0.45 ? '#ffbe0b' : '#ff3358';
        ctx.fillRect(p.x - 15, p.y - p.radius - 10, 30 * pct, 2);
      }
    }

    _drawBuildings25D(ctx, buildings, cam, theme, viewBounds) {
      const parallaxFactor = 0.00048;
      const isNotebook = theme.sketchMode === 'notebook';
      const isInk = theme.sketchMode === 'ink';

      for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i];
        if (b.x + b.w < viewBounds.minX || b.x > viewBounds.maxX || b.y + b.h < viewBounds.minY || b.y > viewBounds.maxY) {
          continue;
        }

        const cx = b.x + b.w * 0.5;
        const cy = b.y + b.h * 0.5;
        const ox = TK.clamp((cx - cam.x) * b.height * parallaxFactor, -26, 26);
        const oy = TK.clamp((cy - cam.y) * b.height * parallaxFactor, -26, 26);
        const rx = b.x + ox;
        const ry = b.y + oy;

        // Ground shadow
        ctx.fillStyle = isNotebook ? 'rgba(29, 53, 102, 0.14)' : 'rgba(0, 0, 0, 0.28)';
        ctx.fillRect(b.x + 8, b.y + 10, b.w, b.h);

        // Extruded 2.5D Walls
        ctx.fillStyle = b.sideColor;
        const drawWallY = () => {
          ctx.beginPath();
          if (oy > 0) {
            ctx.moveTo(b.x, b.y);
            ctx.lineTo(b.x + b.w, b.y);
            ctx.lineTo(rx + b.w, ry);
            ctx.lineTo(rx, ry);
          } else {
            ctx.moveTo(b.x, b.y + b.h);
            ctx.lineTo(b.x + b.w, b.y + b.h);
            ctx.lineTo(rx + b.w, ry + b.h);
            ctx.lineTo(rx, ry + b.h);
          }
          ctx.closePath();
          ctx.fill();
          if (isNotebook || isInk) {
            ctx.strokeStyle = theme.inkColor;
            ctx.lineWidth = 1.6;
            ctx.stroke();
          }
        };
        drawWallY();

        ctx.fillStyle = isNotebook ? '#cbc4b0' : 'rgba(0, 0, 0, 0.24)';
        const drawWallX = () => {
          ctx.beginPath();
          if (ox > 0) {
            ctx.moveTo(b.x, b.y);
            ctx.lineTo(b.x, b.y + b.h);
            ctx.lineTo(rx, ry + b.h);
            ctx.lineTo(rx, ry);
          } else {
            ctx.moveTo(b.x + b.w, b.y);
            ctx.lineTo(b.x + b.w, b.y + b.h);
            ctx.lineTo(rx + b.w, ry + b.h);
            ctx.lineTo(rx + b.w, ry);
          }
          ctx.closePath();
          ctx.fill();
          if (isNotebook || isInk) {
            ctx.strokeStyle = theme.inkColor;
            ctx.lineWidth = 1.6;
            ctx.stroke();
          }
        };
        drawWallX();

        // Rooftop
        ctx.fillStyle = b.roofColor;
        ctx.fillRect(rx, ry, b.w, b.h);

        if (isNotebook) {
          // Hand-drawn pencil hatching & double ballpoint ink outline!
          this._drawHatchFill(ctx, rx + 5, ry + 5, b.w - 10, b.h - 10, 'rgba(42, 74, 138, 0.14)', 14);
          this._sketchRect(ctx, rx, ry, b.w, b.h, theme.inkColor, 2.2);
        } else if (isInk) {
          this._drawHatchFill(ctx, rx + 4, ry + 4, b.w - 8, b.h - 8, 'rgba(20, 22, 26, 0.2)', 12);
          this._sketchRect(ctx, rx, ry, b.w, b.h, '#14161a', 2.4);
          // Crisp MURUS chalk highlight edge
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(rx + 3, ry + b.h - 3);
          ctx.lineTo(rx + 3, ry + 3);
          ctx.lineTo(rx + b.w - 3, ry + 3);
          ctx.stroke();
        } else {
          ctx.strokeStyle = b.neon || 'rgba(255, 255, 255, 0.16)';
          ctx.lineWidth = b.neon ? 2.5 : 2;
          ctx.strokeRect(rx + 2, ry + 2, b.w - 4, b.h - 4);
        }

        // Rooftop Architectural Details (Post-its, Grandstands, Ski Chalets, Containers, Mesas, Helipads)
        if (b.roofStyle === 'postit') {
          // Folded sticky-note bottom-right corner crease!
          const fold = 20;
          ctx.fillStyle = 'rgba(0, 0, 0, 0.1)';
          ctx.beginPath();
          ctx.moveTo(rx + b.w - fold, ry + b.h);
          ctx.lineTo(rx + b.w, ry + b.h - fold);
          ctx.lineTo(rx + b.w - fold, ry + b.h - fold);
          ctx.closePath();
          ctx.fill();
          // Subtle blue-ink ruled doodle lines on sticky note
          ctx.strokeStyle = 'rgba(27, 49, 97, 0.2)';
          ctx.lineWidth = 1.4;
          for (let ly = ry + 26; ly < ry + b.h - 22; ly += 22) {
            ctx.beginPath();
            ctx.moveTo(rx + 18, ly);
            ctx.lineTo(rx + b.w - 22, ly);
            ctx.stroke();
          }
        } else if (b.roofStyle === 'grandstand') {
          // Terraced F1 Stadium Grandstand Bleachers with Colorful Seats!
          const seatCols = ['#ef4444', '#3b82f6', '#facc15', '#22c55e', '#f97316'];
          for (let row = 0; row < 5; row++) {
            const sy = ry + 14 + row * ((b.h - 28) / 5);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
            ctx.fillRect(rx + 10, sy, b.w - 20, 12);
            for (let sx = rx + 18; sx < rx + b.w - 18; sx += 18) {
              ctx.fillStyle = seatCols[(row * 7 + Math.floor(sx)) % seatCols.length];
              ctx.beginPath();
              ctx.arc(sx, sy + 6, 3.8, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        } else if (b.roofStyle === 'chalet') {
          // Snowy Pitched Alpine Ski Chalet Roof with Timber Ridge!
          ctx.fillStyle = 'rgba(160, 200, 235, 0.25)';
          ctx.fillRect(rx, ry + b.h * 0.5, b.w, b.h * 0.5);
          ctx.strokeStyle = '#6e4c36';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(rx + 6, ry + b.h * 0.5);
          ctx.lineTo(rx + b.w - 6, ry + b.h * 0.5);
          ctx.stroke();
        } else if (b.roofStyle === 'container' || b.roofStyle === 'ship') {
          // Corrugated steel shipping container ribs!
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
          ctx.lineWidth = 2;
          for (let rxLine = rx + 12; rxLine < rx + b.w - 8; rxLine += 14) {
            ctx.beginPath();
            ctx.moveTo(rxLine, ry + 4);
            ctx.lineTo(rxLine, ry + b.h - 4);
            ctx.stroke();
          }
          if (b.roofStyle === 'ship') {
            // Ship bridge tower cabin on cargo ship
            ctx.fillStyle = '#f8fafc';
            ctx.fillRect(rx + b.w - 72, ry + 18, 48, b.h - 36);
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 2;
            ctx.strokeRect(rx + b.w - 72, ry + 18, 48, b.h - 36);
          }
        } else if (b.roofStyle === 'mesa') {
          // Multi-tiered stepped desert canyon plateau!
          const mPad = 24;
          ctx.fillStyle = isNotebook ? 'rgba(218, 165, 105, 0.24)' : 'rgba(255, 225, 185, 0.14)';
          ctx.fillRect(rx + mPad, ry + mPad, b.w - mPad * 2, b.h - mPad * 2);
          ctx.strokeStyle = isNotebook ? theme.inkColor : 'rgba(0, 0, 0, 0.28)';
          ctx.lineWidth = 2;
          ctx.strokeRect(rx + mPad, ry + mPad, b.w - mPad * 2, b.h - mPad * 2);
        } else if (b.roofStyle === 'helipad' && b.w > 90 && b.h > 90) {
          const rcx = rx + b.w / 2;
          const rcy = ry + b.h / 2;
          ctx.strokeStyle = isNotebook ? 'rgba(29, 53, 102, 0.45)' : 'rgba(255, 255, 255, 0.3)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(rcx, rcy, 22, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = isNotebook ? 'rgba(29, 53, 102, 0.5)' : 'rgba(255, 255, 255, 0.34)';
          ctx.font = '900 20px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('H', rcx, rcy + 1);
        } else if (b.roofStyle === 'vents' && b.w > 70 && b.h > 70) {
          ctx.fillStyle = isNotebook ? 'rgba(29, 53, 102, 0.12)' : 'rgba(0, 0, 0, 0.24)';
          ctx.fillRect(rx + 14, ry + 14, 24, 18);
          ctx.fillRect(rx + b.w - 38, ry + b.h - 32, 22, 18);
          if (isNotebook) {
            ctx.strokeStyle = 'rgba(29, 53, 102, 0.45)';
            ctx.lineWidth = 1.4;
            ctx.strokeRect(rx + 14, ry + 14, 24, 18);
            ctx.strokeRect(rx + b.w - 38, ry + b.h - 32, 22, 18);
          }
        } else if (b.roofStyle === 'skylight' && b.w > 70 && b.h > 70) {
          ctx.fillStyle = isNotebook ? 'rgba(84, 158, 232, 0.22)' : 'rgba(130, 210, 255, 0.2)';
          ctx.fillRect(rx + b.w * 0.22, ry + b.h * 0.24, b.w * 0.56, b.h * 0.52);
          if (isNotebook) {
            ctx.strokeStyle = 'rgba(29, 53, 102, 0.45)';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(rx + b.w * 0.22, ry + b.h * 0.24, b.w * 0.56, b.h * 0.52);
          }
        }
      }
    }

    _drawCircularObstacles(ctx, circles, theme, viewBounds, t) {
      const isNotebook = theme.sketchMode === 'notebook';
      const isInk = theme.sketchMode === 'ink';

      for (let i = 0; i < circles.length; i++) {
        const c = circles[i];
        if (!this._inBounds(c.x, c.y, c.r + 30, viewBounds)) continue;

        ctx.save();
        ctx.translate(c.x, c.y);

        // Ground shadow
        ctx.fillStyle = isNotebook ? 'rgba(27, 49, 97, 0.14)' : 'rgba(0, 0, 0, 0.3)';
        ctx.beginPath();
        ctx.arc(6, 8, c.r, 0, Math.PI * 2);
        ctx.fill();

        if (c.kind === 'silo') {
          // Industrial Cylindrical Oil Silo Tank
          ctx.fillStyle = isNotebook ? '#f1f5fb' : isInk ? '#6b7078' : '#cbd5e1';
          ctx.beginPath();
          ctx.arc(0, 0, c.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = isNotebook ? theme.inkColor : '#334155';
          ctx.lineWidth = 3;
          ctx.stroke();

          ctx.strokeStyle = isNotebook ? 'rgba(27, 49, 97, 0.35)' : 'rgba(15, 23, 42, 0.35)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, c.r * 0.65, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-c.r * 0.65, 0);
          ctx.lineTo(c.r * 0.65, 0);
          ctx.stroke();
        } else if (c.kind === 'fountain') {
          // Circular Plaza Fountain with Rippling Turquoise Basin
          ctx.fillStyle = isNotebook ? '#eef3fa' : isInk ? '#9ca0a6' : '#cbd5e1';
          ctx.beginPath();
          ctx.arc(0, 0, c.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = isNotebook ? theme.inkColor : '#475569';
          ctx.lineWidth = 2.5;
          ctx.stroke();

          ctx.fillStyle = isNotebook ? 'rgba(56, 189, 248, 0.35)' : '#0284c7';
          ctx.beginPath();
          ctx.arc(0, 0, c.r * 0.78, 0, Math.PI * 2);
          ctx.fill();

          const pulse = 0.5 + 0.5 * Math.sin((t || 0) * 5);
          ctx.strokeStyle = 'rgba(224, 242, 254, 0.75)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, c.r * (0.28 + pulse * 0.25), 0, Math.PI * 2);
          ctx.stroke();
        } else if (c.kind === 'tires') {
          // Red & White Racing Tire Barrier Stack
          ctx.fillStyle = '#1e293b';
          ctx.beginPath();
          ctx.arc(0, 0, c.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 6;
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.setLineDash([12, 12]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = isNotebook ? '#ffffff' : '#0f172a';
          ctx.beginPath();
          ctx.arc(0, 0, c.r * 0.42, 0, Math.PI * 2);
          ctx.fill();
        } else if (c.kind === 'rock') {
          // Layered Canyon / Alpine Boulder
          ctx.fillStyle = isNotebook ? '#e9e2d2' : isInk ? '#5c6066' : '#a1623b';
          ctx.beginPath();
          ctx.arc(0, 0, c.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = isNotebook ? theme.inkColor : '#4a2915';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.fillStyle = isNotebook ? '#f7f3e8' : isInk ? '#7a7e85' : '#c9885b';
          ctx.beginPath();
          ctx.arc(-c.r * 0.16, -c.r * 0.16, c.r * 0.58, 0, Math.PI * 2);
          ctx.fill();
        } else if (c.kind === 'palm') {
          // Tropical 6-Frond Palm Tree!
          ctx.fillStyle = '#5c4033';
          ctx.beginPath();
          ctx.arc(0, 0, c.r * 0.26, 0, Math.PI * 2);
          ctx.fill();
          for (let f = 0; f < 6; f++) {
            ctx.save();
            ctx.rotate((f * Math.PI) / 3 + 0.2);
            ctx.fillStyle = isNotebook ? '#68c47a' : f % 2 === 0 ? '#2f9e44' : '#40c057';
            ctx.beginPath();
            ctx.ellipse(c.r * 0.52, 0, c.r * 0.55, c.r * 0.22, 0, 0, Math.PI * 2);
            ctx.fill();
            if (isNotebook) {
              ctx.strokeStyle = theme.inkColor;
              ctx.lineWidth = 1.4;
              ctx.stroke();
            }
            ctx.restore();
          }
        } else if (c.kind === 'cactus') {
          // Desert Saguaro Cactus!
          ctx.fillStyle = isNotebook ? '#78cc84' : '#2f8543';
          ctx.beginPath();
          ctx.arc(0, 0, c.r * 0.72, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(-c.r * 0.6, -c.r * 0.15, c.r * 0.36, 0, Math.PI * 2);
          ctx.arc(c.r * 0.6, c.r * 0.2, c.r * 0.34, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = isNotebook ? theme.inkColor : '#1b5429';
          ctx.lineWidth = 2;
          ctx.stroke();
        } else if (c.kind === 'snowpine' || c.kind === 'pine') {
          // Multi-layered Star Conifer Pine Tree (Snow-Dusted on Winter Map!)
          const isSnowPine = c.kind === 'snowpine';
          const drawStar = (rad, col, rot) => {
            ctx.fillStyle = col;
            ctx.beginPath();
            const pts = 8;
            for (let k = 0; k < pts * 2; k++) {
              const a = rot + (k * Math.PI) / pts;
              const rr = k % 2 === 0 ? rad : rad * 0.62;
              if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
              else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
            }
            ctx.closePath();
            ctx.fill();
          };
          drawStar(c.r, isNotebook ? '#7ec88b' : isInk ? '#3d423e' : '#164234', 0);
          if (isNotebook || isInk) {
            ctx.strokeStyle = theme.inkColor;
            ctx.lineWidth = 2;
            ctx.stroke();
          }
          drawStar(c.r * 0.7, isNotebook ? '#b6e6be' : isInk ? '#5d635e' : '#24664e', 0.35);
          drawStar(c.r * 0.42, isSnowPine ? '#f0f8ff' : isNotebook ? '#ddf5e1' : isInk ? '#828883' : '#52b788', 0.7);
        } else {
          // Lush Round Park Tree
          ctx.fillStyle = isNotebook ? '#8cd498' : isInk ? '#4a4f4b' : '#2d6a4f';
          ctx.beginPath();
          ctx.arc(0, 0, c.r, 0, Math.PI * 2);
          ctx.fill();
          if (isNotebook || isInk) {
            ctx.strokeStyle = theme.inkColor;
            ctx.lineWidth = 2;
            ctx.stroke();
          }
          ctx.fillStyle = isNotebook ? '#c4edc9' : isInk ? '#6d736e' : '#52b788';
          ctx.beginPath();
          ctx.arc(-c.r * 0.2, -c.r * 0.2, c.r * 0.52, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }
    }

    _drawOverpasses(ctx, overpasses, player, theme, viewBounds) {
      const isNotebook = theme.sketchMode === 'notebook';
      for (let i = 0; i < overpasses.length; i++) {
        const ov = overpasses[i];
        if (ov.x + ov.w < viewBounds.minX || ov.x > viewBounds.maxX || ov.y + ov.h < viewBounds.minY || ov.y > viewBounds.maxY) {
          continue;
        }
        const playerUnder = player && TK.pointInRect(player.x, player.y, ov);

        ctx.save();
        ctx.fillStyle = isNotebook ? 'rgba(29, 53, 102, 0.16)' : 'rgba(0, 0, 0, 0.36)';
        ctx.fillRect(ov.x + 10, ov.y + 12, ov.w, ov.h);

        ctx.globalAlpha = playerUnder ? 0.48 : 0.94;
        ctx.fillStyle = theme.overpass;
        ctx.fillRect(ov.x, ov.y, ov.w, ov.h);

        if (isNotebook) {
          this._drawHatchFill(ctx, ov.x, ov.y, ov.w, ov.h, 'rgba(29, 53, 102, 0.16)', 12);
        }

        ctx.strokeStyle = playerUnder ? '#00e676' : theme.overpassEdge;
        ctx.lineWidth = 4;
        ctx.strokeRect(ov.x + 2, ov.y + 2, ov.w - 4, ov.h - 4);

        // Structural bridge ribs (pure visual, zero text)
        ctx.strokeStyle = isNotebook ? 'rgba(29, 53, 102, 0.28)' : 'rgba(255, 255, 255, 0.18)';
        ctx.lineWidth = 2;
        if (ov.orient === 'h') {
          for (let sx = ov.x + 24; sx < ov.x + ov.w - 16; sx += 30) {
            ctx.beginPath();
            ctx.moveTo(sx, ov.y + 8);
            ctx.lineTo(sx, ov.y + ov.h - 8);
            ctx.stroke();
          }
        } else {
          for (let sy = ov.y + 24; sy < ov.y + ov.h - 16; sy += 30) {
            ctx.beginPath();
            ctx.moveTo(ov.x + 8, sy);
            ctx.lineTo(ov.x + ov.w - 8, sy);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    _drawNightLights(ctx, game) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      if (game.player) {
        const p = game.player;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        const g = ctx.createLinearGradient(16, 0, 175, 0);
        g.addColorStop(0, 'rgba(255, 245, 195, 0.42)');
        g.addColorStop(1, 'rgba(255, 245, 195, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(16, -9);
        ctx.lineTo(175, -52);
        ctx.lineTo(175, 52);
        ctx.lineTo(16, 9);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      for (let i = 0; i < game.policeCars.length; i++) {
        const p = game.policeCars[i];
        if (p.stunTimer > 0) continue;
        const redOn = Math.sin(p.sirenPhase) > 0;
        const g = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, 65);
        g.addColorStop(0, redOn ? 'rgba(255, 23, 68, 0.42)' : 'rgba(41, 121, 255, 0.45)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 65, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawHelicopter(ctx, h, player, theme, t) {
      const isNotebook = theme.sketchMode === 'notebook';
      const isInk = theme.sketchMode === 'ink';
      const spotting = h.isSpotting;

      // 1. Searchlight Cone (Yellow highlighter in Notebook mode!)
      ctx.save();
      const spotColor = spotting
        ? '255, 56, 86'
        : isNotebook
        ? '255, 224, 30'
        : '255, 244, 185';
      const beamAlpha = spotting ? 0.34 : isNotebook ? 0.28 : 0.22;

      const angleToLight = Math.atan2(h.lightY - h.y, h.lightX - h.x);
      const perpX = -Math.sin(angleToLight) * h.lightRadius * 0.72;
      const perpY = Math.cos(angleToLight) * h.lightRadius * 0.72;

      const beamGrad = ctx.createLinearGradient(h.x, h.y, h.lightX, h.lightY);
      beamGrad.addColorStop(0, `rgba(${spotColor}, 0.08)`);
      beamGrad.addColorStop(1, `rgba(${spotColor}, ${beamAlpha})`);
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(h.x, h.y);
      ctx.lineTo(h.lightX + perpX, h.lightY + perpY);
      ctx.lineTo(h.lightX - perpX, h.lightY - perpY);
      ctx.closePath();
      ctx.fill();

      const spotGrad = ctx.createRadialGradient(h.lightX, h.lightY, 10, h.lightX, h.lightY, h.lightRadius);
      spotGrad.addColorStop(0, `rgba(${spotColor}, ${spotting ? 0.44 : isNotebook ? 0.36 : 0.3})`);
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
        : 'rgba(255, 244, 185, 0.45)';
      ctx.lineWidth = spotting ? 3 : 2;
      ctx.beginPath();
      ctx.arc(h.lightX, h.lightY, h.lightRadius, 0, Math.PI * 2);
      ctx.stroke();

      if (h.lockProgress > 0.02) {
        ctx.strokeStyle = '#ff1744';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(
          h.lightX,
          h.lightY,
          h.lightRadius + 6,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * h.lockProgress
        );
        ctx.stroke();

        if (player && spotting) {
          ctx.strokeStyle = 'rgba(255, 23, 68, 0.88)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(player.x, player.y, 26 + Math.sin(t * 20) * 3, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();

      // 2. Ground Shadow
      ctx.save();
      ctx.translate(h.x + 56, h.y + 68);
      ctx.rotate(h.angle);
      ctx.fillStyle = isNotebook ? 'rgba(29, 53, 102, 0.14)' : 'rgba(0, 0, 0, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 28, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-44, -2.5, 26, 5);
      ctx.restore();

      // 3. Helicopter Body & Rotors
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(h.angle);

      ctx.strokeStyle = isNotebook ? theme.inkColor : '#94a3b8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-14, -16);
      ctx.lineTo(18, -16);
      ctx.moveTo(-14, 16);
      ctx.lineTo(18, 16);
      ctx.stroke();

      ctx.fillStyle = isNotebook ? '#223d78' : isInk ? '#23262b' : '#1e293b';
      ctx.fillRect(-52, -3.5, 36, 7);
      ctx.fillStyle = isNotebook ? '#faf7ec' : '#e2e8f0';
      ctx.fillRect(-46, -11, 6, 22);

      // Tail Rotor
      ctx.save();
      ctx.translate(-51, 0);
      ctx.fillStyle = isNotebook ? theme.inkColor : 'rgba(200, 230, 255, 0.78)';
      const trLen = 6 + Math.abs(Math.sin(h.tailRotorAngle)) * 7;
      ctx.fillRect(-2, -trLen, 4, trLen * 2);
      ctx.restore();

      // Fuselage
      ctx.fillStyle = isNotebook ? '#1c3770' : isInk ? '#181a1e' : '#0f172a';
      ctx.beginPath();
      ctx.ellipse(2, 0, 26, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      if (isNotebook || isInk) {
        ctx.strokeStyle = theme.inkColor;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-10, -10, 14, 20);
      ctx.fillStyle = isInk ? '#e53935' : '#2979ff';
      ctx.fillRect(-6, -10, 5, 20);

      ctx.fillStyle = isNotebook ? '#7dd3fc' : '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(15, 0, 10, 8.5, 0, -Math.PI * 0.55, Math.PI * 0.55);
      ctx.fill();

      const redFlash = Math.sin(h.sirenPhase) > 0;
      ctx.fillStyle = redFlash ? '#ff1744' : '#2979ff';
      ctx.beginPath();
      ctx.arc(-18, 0, 4, 0, Math.PI * 2);
      ctx.fill();

      // Rotor Blur Disc
      ctx.fillStyle = isNotebook ? 'rgba(29, 53, 102, 0.08)' : 'rgba(200, 225, 255, 0.14)';
      ctx.strokeStyle = isNotebook ? 'rgba(29, 53, 102, 0.42)' : 'rgba(200, 225, 255, 0.35)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 50, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.rotate(h.rotorAngle);
      ctx.strokeStyle = isNotebook ? 'rgba(29, 53, 102, 0.85)' : 'rgba(15, 23, 42, 0.88)';
      ctx.lineWidth = 4;
      for (let b = 0; b < 4; b++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(48, 0);
        ctx.stroke();
      }

      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _drawParticles(ctx, particles) {
      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        const alpha = TK.clamp(pt.life / pt.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (pt.grow ? 1 + (1 - alpha) * 1.1 : alpha * 0.7 + 0.3), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawNotebookMarginOverlay(ctx) {
      // Subtle punched binder holes along the left edge of the viewport!
      ctx.save();
      const holeX = 16;
      const gap = 82;
      for (let y = 48; y < this.viewH - 30; y += gap) {
        ctx.fillStyle = 'rgba(24, 34, 56, 0.14)';
        ctx.strokeStyle = 'rgba(29, 53, 102, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(holeX, y, 7, 0, Math.PI * 2);
        ctx.fill();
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
        if (best) {
          target = { x: best.x, y: best.y, color: '#ffbe0b' };
        }
      }

      if (!target) return;

      const sx = (target.x - cam.x) * zoom + this.viewW / 2;
      const sy = (target.y - cam.y) * zoom + this.viewH / 2;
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

    _drawMenuScene(ctx, theme, t) {
      const W = this.viewW;
      const H = this.viewH;
      const isNotebook = theme.sketchMode === 'notebook';
      const isInk = theme.sketchMode === 'ink';

      // Theme-specific cinematic palettes
      const pal = isNotebook
        ? {
            skyTop: '#ffffff',
            skyMid: '#ffffff',
            skyBot: '#f7faff',
            haze: 'rgba(255, 255, 255, 0.78)',
            cloudA: 'rgba(150, 180, 224, 0.22)',
            cloudB: 'rgba(98, 134, 194, 0.14)',
            farRidge: '#cbd8ec',
            farCity: '#9fb6d8',
            midRidge: '#7c98c2',
            groundTop: '#dce6f5',
            groundBot: '#c6d6ec',
            road: '#364d78',
            roadEdge: '#1b3161',
            roadDash: '#ffffff',
            fg: '#1b3161',
            fgStroke: '#102045',
            burst: 'rgba(27, 49, 97, 0.78)',
            beam: '255, 215, 25',
            heli: '#1a2f5c',
            fleck: 'rgba(27, 49, 97, 0.35)'
          }
        : isInk
        ? {
            skyTop: '#dadbd8',
            skyMid: '#cdcfcd',
            skyBot: '#bec0be',
            haze: 'rgba(210, 212, 210, 0.78)',
            cloudA: 'rgba(156, 159, 164, 0.42)',
            cloudB: 'rgba(116, 120, 126, 0.34)',
            farRidge: '#989b9f',
            farCity: '#82868b',
            midRidge: '#5d6066',
            groundTop: '#4c4f55',
            groundBot: '#313439',
            road: '#26282d',
            roadEdge: 'rgba(255, 255, 255, 0.22)',
            roadDash: 'rgba(244, 244, 240, 0.7)',
            fg: '#1b1d21',
            fgStroke: '#101215',
            burst: 'rgba(255, 255, 255, 0.92)',
            beam: '255, 252, 235',
            heli: '#1b1d21',
            fleck: 'rgba(38, 40, 44, 0.45)'
          }
        : theme.id === 'neon_night'
        ? {
            skyTop: '#080d1e',
            skyMid: '#151233',
            skyBot: '#24184a',
            haze: 'rgba(36, 24, 74, 0.7)',
            cloudA: 'rgba(72, 45, 138, 0.35)',
            cloudB: 'rgba(0, 215, 255, 0.14)',
            farRidge: '#1d244a',
            farCity: '#151c3d',
            midRidge: '#101633',
            groundTop: '#0e1429',
            groundBot: '#080b18',
            road: '#131b35',
            roadEdge: 'rgba(0, 229, 255, 0.4)',
            roadDash: 'rgba(0, 229, 255, 0.8)',
            fg: '#060812',
            fgStroke: '#00e5ff',
            burst: 'rgba(0, 229, 255, 0.85)',
            beam: '0, 229, 255',
            heli: '#090d1a',
            fleck: 'rgba(0, 229, 255, 0.55)'
          }
        : theme.id === 'canyon'
        ? {
            skyTop: '#f0b889',
            skyMid: '#de8759',
            skyBot: '#b65b3d',
            haze: 'rgba(222, 135, 89, 0.55)',
            cloudA: 'rgba(255, 224, 180, 0.32)',
            cloudB: 'rgba(176, 82, 46, 0.25)',
            farRidge: '#96472d',
            farCity: '#7d3924',
            midRidge: '#642b1a',
            groundTop: '#562618',
            groundBot: '#38160d',
            road: '#2d2624',
            roadEdge: 'rgba(255, 200, 120, 0.35)',
            roadDash: 'rgba(255, 215, 110, 0.85)',
            fg: '#240f09',
            fgStroke: '#140804',
            burst: 'rgba(255, 242, 214, 0.9)',
            beam: '255, 234, 160',
            heli: '#24110b',
            fleck: 'rgba(255, 226, 182, 0.45)'
          }
        : theme.id === 'red_alert'
        ? {
            skyTop: '#120a18',
            skyMid: '#241124',
            skyBot: '#36162a',
            haze: 'rgba(54, 22, 42, 0.65)',
            cloudA: 'rgba(108, 28, 56, 0.38)',
            cloudB: 'rgba(255, 51, 88, 0.16)',
            farRidge: '#2c152e',
            farCity: '#211024',
            midRidge: '#180c1c',
            groundTop: '#140a18',
            groundBot: '#0b050e',
            road: '#1f1526',
            roadEdge: 'rgba(255, 65, 100, 0.38)',
            roadDash: 'rgba(255, 75, 110, 0.8)',
            fg: '#08040c',
            fgStroke: '#ff3358',
            burst: 'rgba(255, 72, 108, 0.9)',
            beam: '255, 85, 112',
            heli: '#0b0610',
            fleck: 'rgba(255, 90, 115, 0.5)'
          }
        : {
            skyTop: '#7f9fc2',
            skyMid: '#aac2da',
            skyBot: '#d3dfeb',
            haze: 'rgba(211, 223, 235, 0.65)',
            cloudA: 'rgba(255, 255, 255, 0.45)',
            cloudB: 'rgba(128, 152, 182, 0.25)',
            farRidge: '#6a809c',
            farCity: '#4f6480',
            midRidge: '#3b4d63',
            groundTop: '#313d4f',
            groundBot: '#212936',
            road: '#1f2530',
            roadEdge: 'rgba(255, 255, 255, 0.22)',
            roadDash: 'rgba(255, 222, 115, 0.85)',
            fg: '#151b24',
            fgStroke: '#0d1118',
            burst: 'rgba(255, 255, 255, 0.92)',
            beam: '255, 246, 200',
            heli: '#17202e',
            fleck: 'rgba(255, 255, 255, 0.52)'
          };

      // 1. Layered Sky Wash
      const skyGrad = ctx.createLinearGradient(0, 0, 0, H * 0.62);
      skyGrad.addColorStop(0, pal.skyTop);
      skyGrad.addColorStop(0.55, pal.skyMid);
      skyGrad.addColorStop(1, pal.skyBot);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, H);

      // Pure White Kareli Matematik Defteri Grid on Start Screen too!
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

      // 2. Painterly Organic Rising Smoke / Cloud Plume Behind Title (NO separate geometric circles!)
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

      // Secondary inner atmospheric smoke plume directly behind title
      ctx.fillStyle = pal.cloudB;
      ctx.beginPath();
      ctx.moveTo(cx - W * 0.26, horizonY);
      ctx.bezierCurveTo(cx - W * 0.24, H * 0.24, cx - W * 0.12, H * 0.14, cx + sway * 0.5, H * 0.15);
      ctx.bezierCurveTo(cx + W * 0.14, H * 0.13, cx + W * 0.24, H * 0.25, cx + W * 0.26, horizonY);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 3. Sweeping Police Helicopter Searchlights Cutting Through Mist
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

      // 4. Distant Jagged Mountain & City Skyline Silhouette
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

      // Detailed stepped skyscrapers rising out of the distant mist
      ctx.fillStyle = pal.farCity;
      const towers = [
        [0.14, 0.032, 62], [0.18, 0.024, 92], [0.22, 0.036, 54],
        [0.27, 0.028, 84], [0.32, 0.022, 108], [0.36, 0.03, 66],
        [0.42, 0.026, 76], [0.56, 0.024, 82], [0.61, 0.032, 64],
        [0.66, 0.026, 104], [0.71, 0.034, 72], [0.76, 0.025, 90],
        [0.81, 0.032, 58]
      ];
      towers.forEach(([xf, wf, hgt]) => {
        const tx = W * xf;
        const tw = W * wf;
        ctx.fillRect(tx, horizonY - hgt, tw, hgt + 30);
        // Roof spire on taller towers
        if (hgt > 88) {
          ctx.fillRect(tx + tw * 0.45, horizonY - hgt - 16, 2, 16);
        }
      });

      // Soft horizon atmospheric mist veil blending skyline into midground
      const mistGrad = ctx.createLinearGradient(0, horizonY - 70, 0, horizonY + 25);
      mistGrad.addColorStop(0, 'rgba(0,0,0,0)');
      mistGrad.addColorStop(0.75, pal.haze);
      mistGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mistGrad;
      ctx.fillRect(0, horizonY - 70, W, 95);
      ctx.restore();

      // 5. Midground Dramatic Ridges & Valley Ground (MURUS-style layered slopes!)
      ctx.save();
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

      // Sketchy contour ridge shading strokes (just like MURUS hand-inked hills!)
      ctx.strokeStyle = isNotebook ? 'rgba(29, 53, 102, 0.32)' : 'rgba(15, 17, 22, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(W * 0.16, horizonY - 26);
      ctx.lineTo(W * 0.22, horizonY + 18);
      ctx.moveTo(W * 0.19, horizonY - 14);
      ctx.lineTo(W * 0.25, horizonY + 12);
      ctx.moveTo(W * 0.77, horizonY - 18);
      ctx.lineTo(W * 0.71, horizonY + 22);
      ctx.moveTo(W * 0.74, horizonY - 8);
      ctx.lineTo(W * 0.68, horizonY + 16);
      ctx.stroke();

      // Subtle atmospheric siren reflection on distant ridge
      const sirenRed = Math.sin(t * 7.5) > 0;
      const sx = W * (sirenRed ? 0.42 : 0.58);
      const sg = ctx.createRadialGradient(sx, horizonY + 10, 4, sx, horizonY + 10, 150);
      sg.addColorStop(0, sirenRed ? 'rgba(255, 35, 72, 0.32)' : 'rgba(41, 121, 255, 0.32)');
      sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, horizonY - 140, W, 280);

      // Foreground valley slope gradient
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

      // 6. Proper Perspective-Tapered Winding Getaway Road (vanishes cleanly into horizon!)
      ctx.save();
      const roadPts = [];
      const steps = 26;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps; // 0 = horizon, 1 = bottom foreground
        const p = u * u; // perspective foreshortening
        const ry = TK.lerp(horizonY + 20, H + 12, p);
        const rx = cx + Math.sin(u * Math.PI * 1.65 + 0.35) * W * 0.13 * (0.2 + p * 0.8) - p * W * 0.12;
        const halfW = TK.lerp(3.5, Math.max(46, W * 0.048), p);
        roadPts.push({ x: rx, y: ry, hw: halfW, u });
      }

      ctx.fillStyle = pal.road;
      ctx.beginPath();
      ctx.moveTo(roadPts[0].x - roadPts[0].hw, roadPts[0].y);
      for (let i = 1; i < roadPts.length; i++) {
        ctx.lineTo(roadPts[i].x - roadPts[i].hw, roadPts[i].y);
      }
      for (let i = roadPts.length - 1; i >= 0; i--) {
        ctx.lineTo(roadPts[i].x + roadPts[i].hw, roadPts[i].y);
      }
      ctx.closePath();
      ctx.fill();

      // Crisp road shoulders
      ctx.strokeStyle = pal.roadEdge;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Animated perspective center lane dashes
      ctx.strokeStyle = pal.roadDash;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([12, 16]);
      ctx.lineDashOffset = -t * 54;
      ctx.beginPath();
      ctx.moveTo(roadPts[1].x, roadPts[1].y);
      for (let i = 2; i < roadPts.length; i++) {
        ctx.lineTo(roadPts[i].x, roadPts[i].y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // 7. Side-view Animated Police Helicopters in the Sky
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

      // 8. Rough Hand-Brushed MURUS Chalk Arch & Energy Sparks Framing Title
      ctx.save();
      const titleY = Math.max(88, H * 0.19);
      const frameW = W < 600 ? W * 0.78 : Math.min(W * 0.46, 520);
      const frameH = Math.min(H * 0.19, 145);
      ctx.strokeStyle = pal.burst;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Left & right brushed vertical posts with subtle organic hand wobble
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(cx - frameW * 0.5, titleY + frameH);
      ctx.quadraticCurveTo(cx - frameW * 0.49, titleY + frameH * 0.4, cx - frameW * 0.48, titleY + 12);
      ctx.moveTo(cx + frameW * 0.48, titleY + 10);
      ctx.quadraticCurveTo(cx + frameW * 0.49, titleY + frameH * 0.4, cx + frameW * 0.5, titleY + frameH);
      ctx.stroke();

      // Broken chalk underline/accent sweeping under the title (leaving letters 100% unobstructed!)
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(cx - frameW * 0.49, titleY + 34);
      ctx.quadraticCurveTo(cx - frameW * 0.18, titleY + 29, cx + frameW * 0.49, titleY + 33);
      ctx.stroke();

      // Subtle radiating sketch scratch lines near corners (like MURUS spark strokes)
      ctx.globalAlpha = 0.52;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx - frameW * 0.53, titleY + 4);
      ctx.lineTo(cx - frameW * 0.43, titleY + 18);
      ctx.moveTo(cx - frameW * 0.46, titleY - 18);
      ctx.lineTo(cx - frameW * 0.42, titleY + 6);
      ctx.moveTo(cx + frameW * 0.53, titleY + 2);
      ctx.lineTo(cx + frameW * 0.43, titleY + 16);
      ctx.moveTo(cx + frameW * 0.46, titleY - 20);
      ctx.lineTo(cx + frameW * 0.42, titleY + 4);
      ctx.stroke();
      ctx.restore();

      // 9. Bold Jagged Left & Right Foreground Framing Silhouettes (MURUS signature framing!)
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

      // 10. Subtle Floating Ash / Sketch Flecks
      ctx.save();
      ctx.fillStyle = pal.fleck;
      for (let i = 0; i < 16; i++) {
        const fx = ((i * 97 + t * (7 + (i % 4) * 3)) % (W + 40)) - 20;
        const fy = ((i * 59 - t * (10 + (i % 4) * 4)) % (H * 0.6) + H * 0.6) % (H * 0.6);
        ctx.fillRect(fx, fy, 2.5 + (i % 3), 5 + (i % 4));
      }
      ctx.restore();

      if (theme.rain) {
        this._drawRain(ctx, t);
      }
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
