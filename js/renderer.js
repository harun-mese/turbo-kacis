(function () {
  const TK = (window.TurboKacis = window.TurboKacis || {});

  class GameRenderer {
    constructor(canvas, minimapCanvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.minimapCanvas = minimapCanvas;
      this.mctx = minimapCanvas ? minimapCanvas.getContext('2d') : null;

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
      // Apply camera transform
      ctx.translate(this.viewW / 2 + cam.shakeX, this.viewH / 2 + cam.shakeY);
      ctx.scale(zoom, zoom);
      ctx.translate(-cam.x, -cam.y);

      const halfW = (this.viewW / 2) / zoom + 160;
      const halfH = (this.viewH / 2) / zoom + 160;
      const viewBounds = {
        minX: cam.x - halfW,
        maxX: cam.x + halfW,
        minY: cam.y - halfH,
        maxY: cam.y + halfH
      };

      // 1. Roads, crosswalks, parks, sidewalks
      this._drawRoadNetwork(ctx, map, theme, viewBounds);

      // 2. Skid marks & scorch craters
      this._drawSkidsAndScorches(ctx, game, viewBounds);

      // 3. Checkpoints & Escape Zone
      this._drawObjectives(ctx, game, map);

      // 4. Aerial Hazards (telegraphs, spikes, EMP bursts)
      this._drawAerialHazards(ctx, game.hazards, game.elapsed);

      // 5. Power-ups
      this._drawPowerUps(ctx, game.powerUps, game.elapsed);

      // 6. Street Props
      this._drawProps(ctx, map.props, viewBounds);

      // 7. Ground Vehicles (Police Cars + Player Car)
      for (let i = 0; i < game.policeCars.length; i++) {
        const p = game.policeCars[i];
        if (this._inBounds(p.x, p.y, 80, viewBounds)) {
          this._drawPoliceCar(ctx, p, theme);
        }
      }

      if (game.player) {
        this._drawPlayerCar(ctx, game.player, game.joystick, theme, game.elapsed);
      }

      // 8. Ground-level Particles
      this._drawParticles(ctx, game.particles);

      // 9. 2.5D Extruded Buildings (parallax rooftops)
      this._drawBuildings25D(ctx, map.buildings, cam, theme, viewBounds);

      // 10. Covered Overpasses / Tunnels (above ground vehicles, below helicopters)
      this._drawOverpasses(ctx, map.overpasses, game.player, theme, viewBounds);

      // 11. Night / Storm Atmosphere Tint
      if (theme.nightAlpha > 0) {
        ctx.fillStyle = `rgba(4, 8, 22, ${theme.nightAlpha})`;
        ctx.fillRect(viewBounds.minX, viewBounds.minY, halfW * 2, halfH * 2);

        // Re-punch bright vehicle light glows & sirens on top of night layer
        this._drawNightLights(ctx, game);
      }

      // 12. Police Helicopters (shadows, searchlight beams, rotors, bodies)
      for (let i = 0; i < game.helicopters.length; i++) {
        this._drawHelicopter(ctx, game.helicopters[i], game.player, game.elapsed);
      }

      // 13. Floating Score & Alert Texts
      this._drawFloatingTexts(ctx, game.floatingTexts);

      ctx.restore();

      // 14. Screen-space Rain (Level 6 Red Alert)
      if (theme.rain) {
        this._drawRain(ctx, game.elapsed);
      }

      // 15. Off-screen Objective & Threat Arrows
      if (game.state === 'PLAYING' && game.player) {
        this._drawOffscreenIndicators(ctx, game, zoom);
      }

      // 16. Mini-map Radar
      if (this.mctx && game.state !== 'MENU') {
        this._drawMinimap(game);
      }
    }

    _inBounds(x, y, pad, b) {
      return x >= b.minX - pad && x <= b.maxX + pad && y >= b.minY - pad && y <= b.maxY + pad;
    }

    _drawRoadNetwork(ctx, map, theme, viewBounds) {
      // Base asphalt across entire city
      ctx.fillStyle = theme.road;
      ctx.fillRect(0, 0, map.width, map.height);

      // Outer border curb
      ctx.strokeStyle = theme.curb;
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, map.width - 14, map.height - 14);

      // Road lane dashed center lines
      ctx.save();
      ctx.strokeStyle = theme.roadLine;
      ctx.lineWidth = 3;
      ctx.setLineDash([22, 22]);

      for (let gx = 0; gx <= map.cols; gx++) {
        const x = map.roadW * 0.5 + gx * map.step;
        if (x < viewBounds.minX || x > viewBounds.maxX) continue;
        ctx.beginPath();
        ctx.moveTo(x, 16);
        ctx.lineTo(x, map.height - 16);
        ctx.stroke();
      }
      for (let gy = 0; gy <= map.rows; gy++) {
        const y = map.roadW * 0.5 + gy * map.step;
        if (y < viewBounds.minY || y > viewBounds.maxY) continue;
        ctx.beginPath();
        ctx.moveTo(16, y);
        ctx.lineTo(map.width - 16, y);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Intersection crosswalk accents
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      for (let i = 0; i < map.intersections.length; i++) {
        const pt = map.intersections[i];
        if (!this._inBounds(pt.x, pt.y, 120, viewBounds)) continue;
        const hw = map.roadW * 0.42;
        for (let s = -2; s <= 2; s++) {
          ctx.fillRect(pt.x + s * 16 - 4, pt.y - hw - 12, 8, 12);
          ctx.fillRect(pt.x + s * 16 - 4, pt.y + hw, 8, 12);
          ctx.fillRect(pt.x - hw - 12, pt.y + s * 16 - 4, 12, 8);
          ctx.fillRect(pt.x + hw, pt.y + s * 16 - 4, 12, 8);
        }
      }
      ctx.restore();

      // Parks & Plazas
      for (let i = 0; i < map.parks.length; i++) {
        const p = map.parks[i];
        if (p.x + p.w < viewBounds.minX || p.x > viewBounds.maxX || p.y + p.h < viewBounds.minY || p.y > viewBounds.maxY) {
          continue;
        }
        ctx.fillStyle = theme.sidewalk;
        ctx.fillRect(p.x, p.y, p.w, p.h);
        if (p.kind === 'park') {
          ctx.fillStyle = theme.park;
          ctx.fillRect(p.x + 12, p.y + 12, p.w - 24, p.h - 24);
          ctx.strokeStyle = theme.parkAccent;
          ctx.lineWidth = 3;
          ctx.strokeRect(p.x + 22, p.y + 22, p.w - 44, p.h - 44);
          // Central path cross
          ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
          ctx.fillRect(p.x + p.w * 0.5 - 14, p.y + 12, 28, p.h - 24);
          ctx.fillRect(p.x + 12, p.y + p.h * 0.5 - 14, p.w - 24, 28);
        } else {
          // Plaza tiles
          ctx.fillStyle = theme.curb;
          ctx.fillRect(p.x + 10, p.y + 10, p.w - 20, p.h - 20);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(p.x + p.w / 2, p.y + p.h / 2, p.w * 0.34, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Sidewalks under building blocks
      for (let i = 0; i < map.sidewalks.length; i++) {
        const s = map.sidewalks[i];
        if (s.x + s.w < viewBounds.minX || s.x > viewBounds.maxX || s.y + s.h < viewBounds.minY || s.y > viewBounds.maxY) {
          continue;
        }
        ctx.fillStyle = theme.sidewalk;
        ctx.fillRect(s.x, s.y, s.w, s.h);
        ctx.strokeStyle = theme.curb;
        ctx.lineWidth = 3;
        ctx.strokeRect(s.x + 1.5, s.y + 1.5, s.w - 3, s.h - 3);
      }
    }

    _drawSkidsAndScorches(ctx, game, viewBounds) {
      // Explosion scorch marks
      for (let i = 0; i < game.scorches.length; i++) {
        const sc = game.scorches[i];
        if (!this._inBounds(sc.x, sc.y, 45, viewBounds)) continue;
        ctx.save();
        ctx.globalAlpha = sc.alpha;
        const grad = ctx.createRadialGradient(sc.x, sc.y, 4, sc.x, sc.y, sc.r);
        grad.addColorStop(0, 'rgba(10, 10, 12, 0.85)');
        grad.addColorStop(0.65, 'rgba(30, 20, 15, 0.45)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sc.x, sc.y, sc.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Tire skid marks
      for (let i = 0; i < game.skidMarks.length; i++) {
        const sk = game.skidMarks[i];
        if (!this._inBounds(sk.x, sk.y, 20, viewBounds)) continue;
        ctx.save();
        ctx.translate(sk.x, sk.y);
        ctx.rotate(sk.angle);
        ctx.fillStyle = `rgba(12, 14, 18, ${sk.alpha * 0.45})`;
        ctx.fillRect(-5, -2.2, 10, 4.4);
        ctx.restore();
      }
    }

    _drawObjectives(ctx, game, map) {
      const t = game.elapsed;

      // Checkpoints
      for (let i = 0; i < map.checkpoints.length; i++) {
        const cp = map.checkpoints[i];
        if (cp.collected) continue;

        const pulse = 0.5 + 0.5 * Math.sin(t * 4.5 + cp.pulse);
        ctx.save();
        ctx.translate(cp.x, cp.y);

        // Expanding outer ring
        ctx.strokeStyle = `rgba(255, 190, 11, ${0.25 + pulse * 0.55})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, cp.radius + pulse * 12, 0, Math.PI * 2);
        ctx.stroke();

        // Glow disc
        const grad = ctx.createRadialGradient(0, 0, 6, 0, 0, cp.radius);
        grad.addColorStop(0, 'rgba(255, 224, 102, 0.62)');
        grad.addColorStop(0.7, 'rgba(255, 174, 0, 0.24)');
        grad.addColorStop(1, 'rgba(255, 174, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, cp.radius, 0, Math.PI * 2);
        ctx.fill();

        // Rotating inner diamond
        ctx.save();
        ctx.rotate(t * 2.1);
        ctx.fillStyle = '#ffbe0b';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -15);
        ctx.lineTo(15, 0);
        ctx.lineTo(0, 15);
        ctx.lineTo(-15, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // Label
        ctx.font = '800 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff8d6';
        ctx.fillText('KONTROL ' + cp.id, 0, -cp.radius - 10);

        ctx.restore();
      }

      // Escape Zone (Visible once all checkpoints collected!)
      if (game.escapeUnlocked) {
        const ez = map.escapeZone;
        const cx = ez.x + ez.w / 2;
        const cy = ez.y + ez.h / 2;
        const pulse = 0.5 + 0.5 * Math.sin(t * 6);

        ctx.save();
        ctx.fillStyle = `rgba(0, 230, 118, ${0.2 + pulse * 0.16})`;
        ctx.strokeStyle = '#00e676';
        ctx.lineWidth = 4;
        ctx.fillRect(ez.x, ez.y, ez.w, ez.h);
        ctx.strokeRect(ez.x, ez.y, ez.w, ez.h);

        // Animated chevron stripes inside escape zone
        ctx.strokeStyle = `rgba(200, 255, 225, ${0.5 + pulse * 0.45})`;
        ctx.lineWidth = 4;
        for (let k = -1; k <= 1; k++) {
          const offset = ((t * 45) % 28) - 14;
          ctx.beginPath();
          ctx.moveTo(cx - 24, cy + k * 26 + offset);
          ctx.lineTo(cx, cy + k * 26 - 12 + offset);
          ctx.lineTo(cx + 24, cy + k * 26 + offset);
          ctx.stroke();
        }

        ctx.font = '900 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#b9f6ca';
        ctx.fillText('KAÇIŞ ÇIKIŞI', cx, ez.y - 10);
        ctx.restore();
      }
    }

    _drawAerialHazards(ctx, hazards, t) {
      for (let i = 0; i < hazards.length; i++) {
        const h = hazards[i];
        if (!h.alive) continue;

        ctx.save();
        ctx.translate(h.x, h.y);

        if (h.state === 'telegraph') {
          const prog = 1 - h.telegraph / h.maxTelegraph;
          const flash = 0.5 + 0.5 * Math.sin(t * 26);

          // Danger fill
          ctx.fillStyle = `rgba(255, 23, 68, ${0.14 + prog * 0.22})`;
          ctx.beginPath();
          ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
          ctx.fill();

          // Outer dashed ring
          ctx.strokeStyle = flash > 0.5 ? '#ff3358' : '#ffbe0b';
          ctx.lineWidth = 3;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          // Shrinking impact ring
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, h.radius * (1 - prog * 0.88), 0, Math.PI * 2);
          ctx.stroke();

          ctx.font = '900 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#ffe5e9';
          ctx.fillText(h.kind === 'emp' ? '⚡ EMP!' : '⚠ TUZAK!', 0, 4);
        } else if (h.kind === 'spikes') {
          // Active metallic spike strip zone
          const pulse = 0.5 + 0.5 * Math.sin(t * 10);
          ctx.fillStyle = 'rgba(255, 51, 88, 0.18)';
          ctx.beginPath();
          ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = `rgba(255, 82, 82, ${0.55 + pulse * 0.4})`;
          ctx.lineWidth = 2.5;
          ctx.stroke();

          // Metallic spike bars
          ctx.fillStyle = '#cbd5e1';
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
          // Expanding EMP detonation ring
          const alpha = TK.clamp(h.activeTimer / 0.35, 0, 1);
          ctx.strokeStyle = `rgba(0, 229, 255, ${alpha})`;
          ctx.lineWidth = 8 * alpha;
          ctx.beginPath();
          ctx.arc(0, 0, h.radius * (1.25 - alpha * 0.35), 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = `rgba(0, 229, 255, ${alpha * 0.32})`;
          ctx.beginPath();
          ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }
    }

    _drawPowerUps(ctx, powerUps, t) {
      for (let i = 0; i < powerUps.length; i++) {
        const p = powerUps[i];
        if (!p.alive) continue;

        const bob = Math.sin(p.bob) * 3;
        const colors = {
          repair: { bg: '#00e676', glow: 'rgba(0, 230, 118, 0.38)', icon: '+' },
          nitro: { bg: '#00e5ff', glow: 'rgba(0, 229, 255, 0.42)', icon: '⚡' },
          jammer: { bg: '#e040fb', glow: 'rgba(224, 64, 251, 0.42)', icon: '◈' }
        }[p.kind];

        ctx.save();
        ctx.translate(p.x, p.y + bob);

        // Glow aura
        ctx.fillStyle = colors.glow;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius + 5 + Math.sin(t * 6) * 2, 0, Math.PI * 2);
        ctx.fill();

        // Badge circle
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = colors.bg;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Icon
        ctx.fillStyle = colors.bg;
        ctx.font = '900 17px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(colors.icon, 0, 1);

        ctx.restore();
      }
    }

    _drawProps(ctx, props, viewBounds) {
      for (let i = 0; i < props.length; i++) {
        const pr = props[i];
        if (!this._inBounds(pr.x, pr.y, 40, viewBounds)) continue;

        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(pr.rot);
        if (!pr.alive) ctx.globalAlpha = 0.55;

        if (pr.kind === 'cone') {
          ctx.fillStyle = '#ff6d00';
          ctx.beginPath();
          ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(0, 0, 3, 0, Math.PI * 2);
          ctx.fill();
        } else if (pr.kind === 'crate') {
          ctx.fillStyle = '#9c6644';
          ctx.strokeStyle = '#583101';
          ctx.lineWidth = 2;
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
          ctx.fillStyle = '#ffcdd2';
          ctx.fillRect(-7, -2, 14, 4);
        } else if (pr.kind === 'tree') {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
          ctx.beginPath();
          ctx.arc(4, 5, 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#2d6a4f';
          ctx.beginPath();
          ctx.arc(0, 0, 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#52b788';
          ctx.beginPath();
          ctx.arc(-4, -4, 9, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }
    }

    _drawPlayerCar(ctx, p, joystick, theme, t) {
      ctx.save();
      ctx.translate(p.x, p.y);

      // Subtle directional steering guide arc when joystick is active
      if (joystick && joystick.active) {
        ctx.save();
        ctx.rotate(joystick.angle);
        ctx.strokeStyle = 'rgba(255, 190, 11, 0.55)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 34, -0.45, 0.45);
        ctx.stroke();
        // Little target chevron
        ctx.fillStyle = '#ffbe0b';
        ctx.beginPath();
        ctx.moveTo(41, 0);
        ctx.lineTo(34, -5);
        ctx.lineTo(34, 5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Active Jammer or Nitro aura ring
      if (p.jammerTimer > 0) {
        ctx.strokeStyle = `rgba(224, 64, 251, ${0.45 + 0.35 * Math.sin(t * 14)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 30 + Math.sin(t * 10) * 3, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.nitroTimer > 0) {
        ctx.strokeStyle = `rgba(0, 229, 255, ${0.5 + 0.35 * Math.sin(t * 18)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 28, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.rotate(p.angle);

      // Headlight beams on road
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

      // Drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      this._roundRect(ctx, -20, -10, 42, 24, 6);
      ctx.fill();

      // Wheels (front wheels steer visually)
      ctx.fillStyle = '#0c0f14';
      // Rear wheels
      ctx.fillRect(-15, -13, 9, 4);
      ctx.fillRect(-15, 9, 9, 4);
      // Front wheels
      for (const wy of [-11, 11]) {
        ctx.save();
        ctx.translate(11, wy);
        ctx.rotate(p.steerVisual * 0.38);
        ctx.fillRect(-4.5, -2, 9, 4);
        ctx.restore();
      }

      // Sports Car Body (Vibrant retro crimson-orange with yellow racing stripe!)
      const flashWhite = p.invulnTimer > 0.2;
      ctx.fillStyle = flashWhite ? '#ffffff' : p.empSlowTimer > 0 ? '#7c3aed' : '#ff3d00';
      this._roundRect(ctx, -20, -11, 40, 22, 6);
      ctx.fill();

      // Hood & Trunk Racing Stripes
      ctx.fillStyle = '#ffbe0b';
      ctx.fillRect(-18, -2.5, 36, 5);

      // Cabin / Windshields
      ctx.fillStyle = '#0f172a';
      this._roundRect(ctx, -10, -8.5, 19, 17, 4);
      ctx.fill();

      // Roof highlight
      ctx.fillStyle = flashWhite ? '#fff' : '#ff6e40';
      this._roundRect(ctx, -8, -6.5, 11, 13, 3);
      ctx.fill();

      // Windshield reflection
      ctx.fillStyle = 'rgba(120, 225, 255, 0.55)';
      ctx.fillRect(4, -7, 4, 14);

      // Rear Spoiler
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-20, -10.5, 3.5, 21);

      // Headlights & Taillights
      ctx.fillStyle = '#fffde7';
      ctx.fillRect(17, -9, 3, 4.5);
      ctx.fillRect(17, 4.5, 3, 4.5);

      ctx.fillStyle = '#ff1744';
      ctx.fillRect(-20, -8.5, 2.5, 4);
      ctx.fillRect(-20, 4.5, 2.5, 4);

      ctx.restore();
    }

    _drawPoliceCar(ctx, p, theme) {
      const spec = p.spec;
      const redOn = Math.sin(p.sirenPhase) > 0;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);

      const hl = p.length / 2;
      const hw = p.width / 2;

      // Shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      this._roundRect(ctx, -hl + 2, -hw + 2, p.length, p.width, 5);
      ctx.fill();

      // Wheels
      ctx.fillStyle = '#090b10';
      ctx.fillRect(-hl + 5, -hw - 2, 9, 3.5);
      ctx.fillRect(-hl + 5, hw - 1.5, 9, 3.5);
      ctx.fillRect(hl - 14, -hw - 2, 9, 3.5);
      ctx.fillRect(hl - 14, hw - 1.5, 9, 3.5);

      // Chassis
      ctx.fillStyle = p.stunTimer > 0 ? '#4c1d95' : spec.bodyColor;
      this._roundRect(ctx, -hl, -hw, p.length, p.width, p.type === 'swat' ? 4 : 6);
      ctx.fill();

      // Police door/roof contrast section
      if (p.type === 'swat') {
        ctx.fillStyle = spec.accentColor;
        ctx.fillRect(-hl + 4, -hw + 3, p.length - 12, p.width - 6);
        // Heavy front bullbar
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(hl - 2, -hw + 1, 4, p.width - 2);
        // Tactical yellow stripe
        ctx.fillStyle = spec.stripeColor;
        ctx.fillRect(-hl + 6, -2.5, p.length - 16, 5);
      } else {
        // White center cabin + doors (classic cruiser look)
        ctx.fillStyle = spec.accentColor;
        ctx.fillRect(-hl * 0.45, -hw + 1, p.length * 0.48, p.width - 2);
        // Accent stripe
        ctx.fillStyle = spec.stripeColor;
        ctx.fillRect(-hl + 3, -hw + 1, p.length - 6, 2);
        ctx.fillRect(-hl + 3, hw - 3, p.length - 6, 2);
      }

      // Front & rear windshields
      ctx.fillStyle = '#0b1220';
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

      // Siren glow halo
      if (p.stunTimer <= 0) {
        const sColor = redOn ? 'rgba(255, 23, 68, 0.35)' : 'rgba(41, 121, 255, 0.38)';
        const sGrad = ctx.createRadialGradient(0, redOn ? -6 : 6, 2, 0, redOn ? -6 : 6, 36);
        sGrad.addColorStop(0, sColor);
        sGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = sGrad;
        ctx.beginPath();
        ctx.arc(0, redOn ? -6 : 6, 36, 0, Math.PI * 2);
        ctx.fill();
      }

      // Headlights
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(hl - 2.5, -hw + 2.5, 2.5, 4);
      ctx.fillRect(hl - 2.5, hw - 6.5, 2.5, 4);

      ctx.restore();

      // Health bar if damaged
      if (p.health < p.maxHealth) {
        const pct = TK.clamp(p.health / p.maxHealth, 0, 1);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
        ctx.fillRect(p.x - 18, p.y - p.radius - 12, 36, 5);
        ctx.fillStyle = pct > 0.45 ? '#ffbe0b' : '#ff3358';
        ctx.fillRect(p.x - 17, p.y - p.radius - 11, 34 * pct, 3);
      }
    }

    _drawBuildings25D(ctx, buildings, cam, theme, viewBounds) {
      const parallaxFactor = 0.00048;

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
        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.fillRect(b.x + 8, b.y + 10, b.w, b.h);

        // Extruded 2.5D Walls (connecting base to shifted rooftop)
        ctx.fillStyle = b.sideColor;
        // Draw connecting quad strips
        if (oy > 0) {
          // Top face visible
          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(b.x + b.w, b.y);
          ctx.lineTo(rx + b.w, ry);
          ctx.lineTo(rx, ry);
          ctx.closePath();
          ctx.fill();
        } else {
          // Bottom face visible
          ctx.beginPath();
          ctx.moveTo(b.x, b.y + b.h);
          ctx.lineTo(b.x + b.w, b.y + b.h);
          ctx.lineTo(rx + b.w, ry + b.h);
          ctx.lineTo(rx, ry + b.h);
          ctx.closePath();
          ctx.fill();
        }

        ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
        if (ox > 0) {
          // Left wall
          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(b.x, b.y + b.h);
          ctx.lineTo(rx, ry + b.h);
          ctx.lineTo(rx, ry);
          ctx.closePath();
          ctx.fill();
        } else {
          // Right wall
          ctx.beginPath();
          ctx.moveTo(b.x + b.w, b.y);
          ctx.lineTo(b.x + b.w, b.y + b.h);
          ctx.lineTo(rx + b.w, ry + b.h);
          ctx.lineTo(rx + b.w, ry);
          ctx.closePath();
          ctx.fill();
        }

        // Rooftop surface
        ctx.fillStyle = b.roofColor;
        ctx.fillRect(rx, ry, b.w, b.h);

        // Parapet border
        ctx.strokeStyle = b.neon || 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = b.neon ? 2.5 : 2;
        ctx.strokeRect(rx + 2, ry + 2, b.w - 4, b.h - 4);

        // Rooftop details
        if (b.roofStyle === 'helipad' && b.w > 90 && b.h > 90) {
          const rcx = rx + b.w / 2;
          const rcy = ry + b.h / 2;
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(rcx, rcy, 24, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
          ctx.font = '900 22px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('H', rcx, rcy + 1);
        } else if (b.roofStyle === 'vents' && b.w > 70 && b.h > 70) {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
          ctx.fillRect(rx + 14, ry + 14, 24, 18);
          ctx.fillRect(rx + b.w - 38, ry + b.h - 32, 22, 18);
        } else if (b.roofStyle === 'skylight' && b.w > 70 && b.h > 70) {
          ctx.fillStyle = 'rgba(130, 210, 255, 0.22)';
          ctx.fillRect(rx + b.w * 0.22, ry + b.h * 0.24, b.w * 0.56, b.h * 0.52);
        }
      }
    }

    _drawOverpasses(ctx, overpasses, player, theme, viewBounds) {
      for (let i = 0; i < overpasses.length; i++) {
        const ov = overpasses[i];
        if (ov.x + ov.w < viewBounds.minX || ov.x > viewBounds.maxX || ov.y + ov.h < viewBounds.minY || ov.y > viewBounds.maxY) {
          continue;
        }
        const playerUnder = player && TK.pointInRect(player.x, player.y, ov);

        ctx.save();
        // Shadow cast on road below
        ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
        ctx.fillRect(ov.x + 10, ov.y + 12, ov.w, ov.h);

        // Semi-transparent if player is underneath so player never loses sight of car!
        ctx.globalAlpha = playerUnder ? 0.52 : 0.94;
        ctx.fillStyle = theme.overpass;
        ctx.fillRect(ov.x, ov.y, ov.w, ov.h);

        // Deck edge rails
        ctx.strokeStyle = playerUnder ? '#00e676' : theme.overpassEdge;
        ctx.lineWidth = 4;
        ctx.strokeRect(ov.x + 2, ov.y + 2, ov.w - 4, ov.h - 4);

        // Structural roof stripes
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = 2;
        if (ov.orient === 'h') {
          for (let sx = ov.x + 24; sx < ov.x + ov.w - 16; sx += 32) {
            ctx.beginPath();
            ctx.moveTo(sx, ov.y + 8);
            ctx.lineTo(sx, ov.y + ov.h - 8);
            ctx.stroke();
          }
        } else {
          for (let sy = ov.y + 24; sy < ov.y + ov.h - 16; sy += 32) {
            ctx.beginPath();
            ctx.moveTo(ov.x + 8, sy);
            ctx.lineTo(ov.x + ov.w - 8, sy);
            ctx.stroke();
          }
        }

        // Subtle label
        ctx.fillStyle = playerUnder ? '#b9f6ca' : 'rgba(225, 238, 255, 0.72)';
        ctx.font = '800 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('ÜST GEÇİT', ov.x + ov.w / 2, ov.y + ov.h / 2);

        ctx.restore();
      }
    }

    _drawNightLights(ctx, game) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Player headlight cone glow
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

      // Police siren glows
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

    _drawHelicopter(ctx, h, player, t) {
      // 1. Searchlight cone projected from helicopter nose down to (lightX, lightY)
      ctx.save();
      const spotting = h.isSpotting;
      const beamAlpha = spotting ? 0.34 : 0.22;
      const spotColor = spotting ? '255, 72, 96' : '255, 244, 185';

      // Volumetric beam triangle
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

      // Ground Searchlight Circle
      const spotGrad = ctx.createRadialGradient(h.lightX, h.lightY, 10, h.lightX, h.lightY, h.lightRadius);
      spotGrad.addColorStop(0, `rgba(${spotColor}, ${spotting ? 0.45 : 0.32})`);
      spotGrad.addColorStop(0.75, `rgba(${spotColor}, ${spotting ? 0.22 : 0.14})`);
      spotGrad.addColorStop(1, `rgba(${spotColor}, 0)`);
      ctx.fillStyle = spotGrad;
      ctx.beginPath();
      ctx.arc(h.lightX, h.lightY, h.lightRadius, 0, Math.PI * 2);
      ctx.fill();

      // Spotlight Rim & Lock-on Progress Ring
      ctx.strokeStyle = spotting ? 'rgba(255, 51, 88, 0.8)' : 'rgba(255, 244, 185, 0.45)';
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

        // Crosshair lock lines when spotting
        if (player && spotting) {
          ctx.strokeStyle = 'rgba(255, 23, 68, 0.85)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(player.x, player.y, 26 + Math.sin(t * 20) * 3, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();

      // 2. Offset Ground Shadow (shows high altitude above buildings!)
      ctx.save();
      ctx.translate(h.x + 56, h.y + 68);
      ctx.rotate(h.angle);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 28, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-44, -2.5, 26, 5);
      ctx.beginPath();
      ctx.arc(0, 0, 42, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.1)';
      ctx.fill();
      ctx.restore();

      // 3. Helicopter Fuselage & Spinning Rotors
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(h.angle);

      // Landing Skids
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-14, -16);
      ctx.lineTo(18, -16);
      ctx.moveTo(-14, 16);
      ctx.lineTo(18, 16);
      ctx.stroke();

      // Tail Boom & Stabilizer
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-52, -3.5, 36, 7);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-46, -11, 6, 22);

      // Spinning Tail Rotor
      ctx.save();
      ctx.translate(-51, 0);
      ctx.fillStyle = 'rgba(200, 230, 255, 0.75)';
      const trLen = 6 + Math.abs(Math.sin(h.tailRotorAngle)) * 7;
      ctx.fillRect(-2, -trLen, 4, trLen * 2);
      ctx.restore();

      // Main Fuselage Body
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(2, 0, 26, 13, 0, 0, Math.PI * 2);
      ctx.fill();

      // Police White/Blue Livery Stripes
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-10, -10, 14, 20);
      ctx.fillStyle = '#2979ff';
      ctx.fillRect(-6, -10, 5, 20);

      // Front Cockpit Glass
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(15, 0, 10, 8.5, 0, -Math.PI * 0.55, Math.PI * 0.55);
      ctx.fill();

      // Flashing Police Belly Strobe
      const redFlash = Math.sin(h.sirenPhase) > 0;
      ctx.fillStyle = redFlash ? '#ff1744' : '#2979ff';
      ctx.beginPath();
      ctx.arc(-18, 0, 4, 0, Math.PI * 2);
      ctx.fill();

      // Main Rotor Blur Disc
      ctx.fillStyle = 'rgba(200, 225, 255, 0.14)';
      ctx.strokeStyle = 'rgba(200, 225, 255, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 50, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 4 Spinning Main Rotor Blades
      ctx.rotate(h.rotorAngle);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.lineWidth = 4;
      for (let b = 0; b < 4; b++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(48, 0);
        ctx.stroke();
      }

      // Rotor Hub Cap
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

    _drawFloatingTexts(ctx, texts) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '900 14px sans-serif';
      for (let i = 0; i < texts.length; i++) {
        const ft = texts[i];
        const alpha = TK.clamp(ft.life / ft.maxLife, 0, 1);
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(8, 12, 22, 0.85)';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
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

    _drawOffscreenIndicators(ctx, game, zoom) {
      const cam = game.camera;
      const map = game.map;

      const targets = [];

      if (game.escapeUnlocked) {
        targets.push({
          x: map.escapeZone.x + map.escapeZone.w / 2,
          y: map.escapeZone.y + map.escapeZone.h / 2,
          color: '#00e676',
          label: 'KAÇIŞ'
        });
      } else {
        // Point to nearest uncollected checkpoint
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
          targets.push({
            x: best.x,
            y: best.y,
            color: '#ffbe0b',
            label: '★'
          });
        }
      }

      // Also indicate off-screen helicopters
      for (const h of game.helicopters) {
        targets.push({
          x: h.x,
          y: h.y,
          color: '#ff3358',
          label: '🚁',
          small: true
        });
      }

      const padX = 56;
      const padY = 82;

      for (const tg of targets) {
        const sx = (tg.x - cam.x) * zoom + this.viewW / 2;
        const sy = (tg.y - cam.y) * zoom + this.viewH / 2;

        if (sx >= 30 && sx <= this.viewW - 30 && sy >= 30 && sy <= this.viewH - 30) {
          continue; // Already on screen
        }

        const angle = Math.atan2(sy - this.viewH / 2, sx - this.viewW / 2);
        const clampedX = TK.clamp(sx, padX, this.viewW - padX);
        const clampedY = TK.clamp(sy, padY, this.viewH - padY);

        ctx.save();
        ctx.translate(clampedX, clampedY);

        // Arrow badge
        ctx.save();
        ctx.rotate(angle);
        ctx.fillStyle = tg.color;
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(-8, -9);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-8, 9);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        if (!tg.small) {
          const meters = Math.round(TK.dist(game.player.x, game.player.y, tg.x, tg.y) / 14);
          ctx.font = '800 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#ffffff';
          ctx.fillText(tg.label + ' ' + meters + 'm', 0, 22);
        }

        ctx.restore();
      }
    }

    _drawMinimap(game) {
      const mctx = this.mctx;
      const map = game.map;
      if (!map || !game.player) return;

      const w = this.minimapCanvas.width;
      const h = this.minimapCanvas.height;
      const sx = w / map.width;
      const sy = h / map.height;

      mctx.clearRect(0, 0, w, h);
      mctx.fillStyle = '#0d1424';
      mctx.fillRect(0, 0, w, h);

      // Buildings
      mctx.fillStyle = '#25334d';
      for (let i = 0; i < map.buildings.length; i++) {
        const b = map.buildings[i];
        mctx.fillRect(b.x * sx, b.y * sy, Math.max(2, b.w * sx), Math.max(2, b.h * sy));
      }

      // Overpasses
      mctx.fillStyle = 'rgba(0, 229, 255, 0.35)';
      for (let i = 0; i < map.overpasses.length; i++) {
        const ov = map.overpasses[i];
        mctx.fillRect(ov.x * sx, ov.y * sy, ov.w * sx, ov.h * sy);
      }

      // Checkpoints
      for (let i = 0; i < map.checkpoints.length; i++) {
        const cp = map.checkpoints[i];
        if (cp.collected) continue;
        mctx.fillStyle = '#ffbe0b';
        mctx.beginPath();
        mctx.arc(cp.x * sx, cp.y * sy, 4, 0, Math.PI * 2);
        mctx.fill();
      }

      // Escape Zone
      if (game.escapeUnlocked) {
        const ez = map.escapeZone;
        mctx.fillStyle = Math.sin(game.elapsed * 10) > 0 ? '#00e676' : '#b9f6ca';
        mctx.fillRect(ez.x * sx, ez.y * sy, Math.max(6, ez.w * sx), Math.max(6, ez.h * sy));
      }

      // Police Cars
      const blink = Math.sin(game.elapsed * 12) > 0;
      for (let i = 0; i < game.policeCars.length; i++) {
        const p = game.policeCars[i];
        mctx.fillStyle = blink ? '#ff3358' : '#2979ff';
        mctx.beginPath();
        mctx.arc(p.x * sx, p.y * sy, 3, 0, Math.PI * 2);
        mctx.fill();
      }

      // Helicopters
      for (let i = 0; i < game.helicopters.length; i++) {
        const hl = game.helicopters[i];
        mctx.strokeStyle = '#ff5252';
        mctx.lineWidth = 1.8;
        const hx = hl.x * sx;
        const hy = hl.y * sy;
        mctx.beginPath();
        mctx.moveTo(hx - 4, hy);
        mctx.lineTo(hx + 4, hy);
        mctx.moveTo(hx, hy - 4);
        mctx.lineTo(hx, hy + 4);
        mctx.stroke();
      }

      // Player triangle
      const px = game.player.x * sx;
      const py = game.player.y * sy;
      mctx.save();
      mctx.translate(px, py);
      mctx.rotate(game.player.angle);
      mctx.fillStyle = '#00e5ff';
      mctx.beginPath();
      mctx.moveTo(6, 0);
      mctx.lineTo(-4, -4);
      mctx.lineTo(-4, 4);
      mctx.closePath();
      mctx.fill();
      mctx.restore();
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
