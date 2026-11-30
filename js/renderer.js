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
      this.viewW = window.innerWidth;
      this.viewH = window.innerHeight;
      this.canvas.width = Math.floor(this.viewW * this.dpr);
      this.canvas.height = Math.floor(this.viewH * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    render(game) {
      const ctx = this.ctx;
      const map = game.map;
      if (!map) return;

      const theme = map.theme;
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

      // 1. Roads, Notebook/Sketch paper texture, parks, sidewalks
      this._drawWorldGround(ctx, map, geom, theme, viewBounds);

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

      // 9. 2.5D Extruded Buildings (supports Notebook pen-hatching & Ink MURUS sketch!)
      this._drawBuildings25D(ctx, geom.buildings, cam, theme, viewBounds);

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

      // 13. Notebook spiral edge accent OR Storm Rain
      if (theme.sketchMode === 'notebook') {
        this._drawNotebookMarginOverlay(ctx);
      } else if (theme.rain) {
        this._drawRain(ctx, game.elapsed);
      }

      // 14. Pure visual offscreen chevron arrows (zero text!)
      if (game.state === 'PLAYING' && game.player && !map.infinite) {
        this._drawOffscreenArrows(ctx, game, zoom);
      }
    }

    _inBounds(x, y, pad, b) {
      return x >= b.minX - pad && x <= b.maxX + pad && y >= b.minY - pad && y <= b.maxY + pad;
    }

    _drawWorldGround(ctx, map, geom, theme, viewBounds) {
      const isNotebook = theme.sketchMode === 'notebook';
      const isInk = theme.sketchMode === 'ink';
      const x0 = map.infinite ? viewBounds.minX : 0;
      const y0 = map.infinite ? viewBounds.minY : 0;
      const rw = map.infinite ? viewBounds.maxX - viewBounds.minX : map.width;
      const rh = map.infinite ? viewBounds.maxY - viewBounds.minY : map.height;

      // Base surface
      ctx.fillStyle = theme.road;
      ctx.fillRect(x0, y0, rw, rh);

      // NOTEBOOK PAPER: ruled blue lines + light graph grid + red vertical page margin lines!
      if (isNotebook) {
        const spacing = 36;
        const startX = Math.floor(viewBounds.minX / spacing) * spacing;
        const startY = Math.floor(viewBounds.minY / spacing) * spacing;

        ctx.save();
        // Horizontal ruled lines (stronger)
        ctx.strokeStyle = 'rgba(84, 146, 224, 0.34)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let y = startY; y <= viewBounds.maxY; y += spacing) {
          ctx.moveTo(viewBounds.minX, y);
          ctx.lineTo(viewBounds.maxX, y);
        }
        ctx.stroke();

        // Subtle vertical graph lines (kareli defter hissi)
        ctx.strokeStyle = 'rgba(84, 146, 224, 0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = startX; x <= viewBounds.maxX; x += spacing) {
          ctx.moveTo(x, viewBounds.minY);
          ctx.lineTo(x, viewBounds.maxY);
        }
        ctx.stroke();

        // Red notebook vertical margin line every 1080px
        const pageW = 1080;
        const mStart = Math.floor(viewBounds.minX / pageW) * pageW + 140;
        ctx.strokeStyle = theme.marginLine;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let mx = mStart; mx <= viewBounds.maxX; mx += pageW) {
          ctx.moveTo(mx, viewBounds.minY);
          ctx.lineTo(mx, viewBounds.maxY);
        }
        ctx.stroke();
        ctx.restore();
      } else if (isInk) {
        // Subtle graphite paper wash grain lines for MURUS Ink theme
        const step = 120;
        const startY = Math.floor(viewBounds.minY / step) * step;
        ctx.save();
        ctx.strokeStyle = 'rgba(20, 22, 26, 0.05)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let y = startY; y <= viewBounds.maxY; y += step) {
          ctx.moveTo(viewBounds.minX, y);
          ctx.lineTo(viewBounds.maxX, y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Bounded world outer frame
      if (!map.infinite) {
        ctx.strokeStyle = isNotebook ? theme.inkColor : theme.curb;
        ctx.lineWidth = isNotebook ? 6 : 14;
        ctx.strokeRect(7, 7, map.width - 14, map.height - 14);
      }

      // Dashed Road Center Lines
      ctx.save();
      ctx.strokeStyle = theme.roadLine;
      ctx.lineWidth = isNotebook ? 2.5 : 3;
      ctx.setLineDash(isNotebook ? [18, 16] : [22, 22]);

      const lineMinY = map.infinite ? viewBounds.minY : 16;
      const lineMaxY = map.infinite ? viewBounds.maxY : map.height - 16;
      const lineMinX = map.infinite ? viewBounds.minX : 16;
      const lineMaxX = map.infinite ? viewBounds.maxX : map.width - 16;

      for (let i = 0; i < geom.vRoads.length; i++) {
        const vx = geom.vRoads[i];
        if (vx < viewBounds.minX - 40 || vx > viewBounds.maxX + 40) continue;
        ctx.beginPath();
        ctx.moveTo(vx, lineMinY);
        ctx.lineTo(vx, lineMaxY);
        ctx.stroke();
      }
      for (let i = 0; i < geom.hRoads.length; i++) {
        const hy = geom.hRoads[i];
        if (hy < viewBounds.minY - 40 || hy > viewBounds.maxY + 40) continue;
        ctx.beginPath();
        ctx.moveTo(lineMinX, hy);
        ctx.lineTo(lineMaxX, hy);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();

      // Parks & Plazas
      for (let i = 0; i < geom.parks.length; i++) {
        const p = geom.parks[i];
        if (p.x + p.w < viewBounds.minX || p.x > viewBounds.maxX || p.y + p.h < viewBounds.minY || p.y > viewBounds.maxY) {
          continue;
        }
        if (isNotebook) {
          ctx.fillStyle = p.kind === 'park' ? 'rgba(134, 212, 146, 0.25)' : 'rgba(110, 140, 195, 0.1)';
          ctx.fillRect(p.x, p.y, p.w, p.h);
          this._sketchRect(ctx, p.x, p.y, p.w, p.h, p.kind === 'park' ? '#3a7d44' : theme.inkColor, 1.8);
          if (p.kind === 'plaza') {
            ctx.strokeStyle = 'rgba(29, 53, 102, 0.35)';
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

      // Sidewalks under building blocks
      for (let i = 0; i < geom.sidewalks.length; i++) {
        const s = geom.sidewalks[i];
        if (s.x + s.w < viewBounds.minX || s.x > viewBounds.maxX || s.y + s.h < viewBounds.minY || s.y > viewBounds.maxY) {
          continue;
        }
        if (isNotebook) {
          ctx.fillStyle = 'rgba(225, 215, 190, 0.42)';
          ctx.fillRect(s.x, s.y, s.w, s.h);
          this._sketchRect(ctx, s.x, s.y, s.w, s.h, 'rgba(29, 53, 102, 0.55)', 1.6);
        } else {
          ctx.fillStyle = theme.sidewalk;
          ctx.fillRect(s.x, s.y, s.w, s.h);
          ctx.strokeStyle = theme.curb;
          ctx.lineWidth = isInk ? 2.5 : 3;
          ctx.strokeRect(s.x + 1.5, s.y + 1.5, s.w - 3, s.h - 3);
        }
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

        // Rooftop Architectural Details
        if (b.roofStyle === 'helipad' && b.w > 90 && b.h > 90) {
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
