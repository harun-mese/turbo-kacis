(function () {
  const TK = (window.TurboKacis = window.TurboKacis || {});

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2D(cx, cy, seed) {
    let h = Math.imul(cx, 374761393) ^ Math.imul(cy, 668265263) ^ Math.imul(seed, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
  }

  function makeBuilding(x, y, w, h, height, roofStyle, rng, theme, extra) {
    const r = rng();
    const defaultArch =
      roofStyle === 'diner'
        ? 'diner'
        : roofStyle === 'gas'
        ? 'gas'
        : roofStyle === 'chalet'
        ? 'chalet'
        : roofStyle === 'grandstand'
        ? 'grandstand'
        : roofStyle === 'container' || roofStyle === 'ship'
        ? 'container'
        : roofStyle === 'mesa'
        ? 'mesa'
        : roofStyle === 'postit'
        ? 'apartment'
        : height >= 60
        ? 'glass'
        : r < 0.5
        ? 'apartment'
        : 'brick';

    return {
      x,
      y,
      w,
      h,
      height,
      roofStyle: roofStyle || 'vents',
      arch: (extra && extra.arch) || defaultArch,
      kind: (extra && extra.kind) || 'building',
      customColor: (extra && extra.color) || null,
      colorIndex: Math.floor(rng() * 5),
      neonIndex: Math.floor(rng() * 4),
      seed: Math.floor(rng() * 10000),
      roofColor: (extra && extra.color) || theme.buildingRoofs[Math.floor(rng() * theme.buildingRoofs.length)],
      sideColor: theme.buildingSide,
      neon: theme.neonTrim ? theme.neonTrim[Math.floor(rng() * theme.neonTrim.length)] : null
    };
  }

  function applyThemeToBuilding(b, theme) {
    if (!b.customColor) {
      b.roofColor = theme.buildingRoofs[b.colorIndex % theme.buildingRoofs.length];
    }
    b.sideColor = theme.buildingSide;
    b.neon = theme.neonTrim ? theme.neonTrim[b.neonIndex % theme.neonTrim.length] : null;
  }

  function makeHarbor(cx, cy, waterDir) {
    const w = waterDir === 'e' || waterDir === 'w' ? 164 : 148;
    const h = waterDir === 'e' || waterDir === 'w' ? 148 : 164;
    const off = 90;
    return {
      x: cx - w * 0.5,
      y: cy - h * 0.5,
      w,
      h,
      cx,
      cy,
      waterDir,
      waterX: cx + (waterDir === 'e' ? off : waterDir === 'w' ? -off : 0),
      waterY: cy + (waterDir === 's' ? off : waterDir === 'n' ? -off : 0),
      landX: cx + (waterDir === 'e' ? -off : waterDir === 'w' ? off : 0),
      landY: cy + (waterDir === 's' ? -off : waterDir === 'n' ? off : 0)
    };
  }

  const PARKED_PAL = ['#2c6b4f', '#efe7cf', '#8c2832', '#2d5ca8', '#d9692b', '#4d5466', '#d6b24c'];

  function addRoadsideDinerBlock(bx, by, bw, bh, rng, theme, out) {
    // Authentic Americana Retro Diner / Gas Station + Parking Lot + Parked Cars + Hard-Edged Streetlamp Pool!
    out.parkingLots.push({ x: bx + 8, y: by + 8, w: bw - 16, h: bh - 16, orient: 'h' });
    const isDiner = rng() > 0.35;
    const dw = Math.min(200, bw * 0.52);
    const dh = Math.min(130, bh * 0.42);
    const dx = bx + bw - dw - 24;
    const dy = by + 24;
    out.buildings.push(
      makeBuilding(dx, dy, dw, dh, isDiner ? 44 : 38, isDiner ? 'diner' : 'gas', rng, theme, {
        arch: isDiner ? 'diner' : 'gas'
      })
    );

    // Signature hard-edged circular streetlamp pool illuminating the parking lot!
    out.streetlights.push({ x: bx + Math.min(115, bw * 0.28), y: by + bh * 0.48, r: 108, height: 76 });
    if (bw > 320) {
      out.streetlights.push({ x: bx + bw - 68, y: by + bh - 58, r: 92, height: 70 });
    }

    // Classic vintage parked sedans neatly aligned in parking stalls!
    const stallStartX = bx + 44;
    const stallY = by + bh - 58;
    const count = Math.min(4, Math.max(2, Math.floor((bw - 120) / 76)));
    for (let i = 0; i < count; i++) {
      if (rng() < 0.25) continue;
      out.parkedCars.push({
        x: stallStartX + i * 74,
        y: stallY,
        angle: -Math.PI / 2 + (rng() - 0.5) * 0.14,
        color: PARKED_PAL[Math.floor(rng() * PARKED_PAL.length)],
        r: 15
      });
    }
    if (bh > 260 && rng() > 0.35) {
      out.parkedCars.push({
        x: bx + 54,
        y: by + 64,
        angle: 0,
        color: PARKED_PAL[Math.floor(rng() * PARKED_PAL.length)],
        r: 15
      });
    }
    out.fences.push({ x1: bx + 12, y1: by + 12, x2: bx + bw - 12, y2: by + 12, kind: 'chain' });
  }

  function addPropsAlongBox(bx, by, bw, bh, rng, props, count) {
    for (let i = 0; i < count; i++) {
      const side = Math.floor(rng() * 4);
      let px = bx + 10;
      let py = by + 10;
      if (side === 0) { px = bx + 20 + rng() * Math.max(10, bw - 40); py = by + 6; }
      else if (side === 1) { px = bx + 20 + rng() * Math.max(10, bw - 40); py = by + bh - 6; }
      else if (side === 2) { px = bx + 6; py = by + 20 + rng() * Math.max(10, bh - 40); }
      else { px = bx + bw - 6; py = by + 20 + rng() * Math.max(10, bh - 40); }
      const kinds = ['cone', 'crate', 'hydrant'];
      const kind = kinds[Math.floor(rng() * kinds.length)];
      props.push({ x: px, y: py, kind, radius: kind === 'crate' ? 11 : 8, alive: true, vx: 0, vy: 0, rot: rng() * 6, vrot: 0 });
    }
  }

  function isPointOnRoad(px, py, roadRects, pad) {
    if (!roadRects || !roadRects.length) return false;
    const m = pad || 0;
    for (let i = 0; i < roadRects.length; i++) {
      const r = roadRects[i];
      if (px >= r.x - m && px <= r.x + r.w + m && py >= r.y - m && py <= r.y + r.h + m) {
        return true;
      }
    }
    return false;
  }

  function addPowerPoleLine(x1, y1, x2, y2, spacing, hasTransformers, utilityPoles, roadRects) {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(1, Math.floor(dist / spacing));
    let prev = null;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = x1 + (x2 - x1) * t;
      const py = y1 + (y2 - y1) * t;
      // Never place a utility pole on road asphalt or inside intersections;
      // keep `prev` so overhead power wires still span cleanly across cross-streets!
      if (isPointOnRoad(px, py, roadRects, 8)) continue;
      const pole = {
        x: px,
        y: py,
        prev: prev ? { x: prev.x, y: prev.y } : null,
        hasTransformer: Boolean(hasTransformers && i % 2 === 1)
      };
      utilityPoles.push(pole);
      prev = pole;
    }
  }

  // =========================================================
  // 6 MASSIVE DETAILED OPEN-WORLD MAPS (5600x5600 to 6400x5600!)
  // =========================================================
  TK.LEVELS = [
    {
      id: 1,
      name: 'GÜNBATIMI',
      layout: 'dusk_highway',
      defaultTheme: 'real_dusk',
      terrain: 'concrete',
      swatchCss: 'linear-gradient(135deg, #2e3036 0%, #6b6560 55%, #d9a46a 100%)',
      seed: 101,
      width: 6000,
      height: 5600,
      maxPoliceCars: 6,
      initialPolice: ['patrol', 'patrol', 'interceptor'],
      policePool: ['patrol', 'patrol', 'interceptor'],
      spawnInterval: 5.5,
      heliCount: 1,
      heliAggression: 0.84,
      heliHazardType: 'spikes',
      parTime: 95
    },
    {
      id: 2,
      name: 'ADALAR',
      layout: 'islands',
      defaultTheme: 'real_coast',
      terrain: 'ocean',
      swatchCss: 'linear-gradient(135deg, #2c6e80 0%, #cdbb95 52%, #5b6b48 100%)',
      seed: 202,
      width: 6400,
      height: 5600,
      maxPoliceCars: 6,
      initialPolice: ['patrol', 'patrol', 'interceptor'],
      policePool: ['patrol', 'patrol', 'interceptor'],
      spawnInterval: 5.2,
      heliCount: 2,
      heliAggression: 0.92,
      heliHazardType: 'spikes',
      parTime: 110
    },
    {
      id: 3,
      name: 'KIZIL KANYON',
      layout: 'canyon',
      defaultTheme: 'real_desert',
      terrain: 'sand',
      swatchCss: 'linear-gradient(135deg, #b8956a 0%, #9c6f4d 55%, #4a4c50 100%)',
      seed: 303,
      width: 6000,
      height: 5600,
      maxPoliceCars: 7,
      initialPolice: ['patrol', 'interceptor', 'interceptor'],
      policePool: ['patrol', 'interceptor', 'interceptor'],
      spawnInterval: 4.8,
      heliCount: 2,
      heliAggression: 0.98,
      heliHazardType: 'emp',
      parTime: 115
    },
    {
      id: 4,
      name: 'GECE DİNER',
      layout: 'midnight_city',
      defaultTheme: 'real_night',
      terrain: 'concrete',
      swatchCss: 'linear-gradient(135deg, #15181d 0%, #2a2e35 55%, #e0b46e 100%)',
      seed: 404,
      width: 6000,
      height: 6000,
      maxPoliceCars: 7,
      initialPolice: ['patrol', 'interceptor', 'swat'],
      policePool: ['patrol', 'interceptor', 'swat'],
      spawnInterval: 4.5,
      heliCount: 2,
      heliAggression: 1.06,
      heliHazardType: 'emp',
      parTime: 120
    },
    {
      id: 5,
      name: 'KARLI ORMAN',
      layout: 'winter',
      defaultTheme: 'real_snow',
      terrain: 'snow',
      swatchCss: 'linear-gradient(135deg, #f1f4f6 0%, #b9c4cc 55%, #3f4a46 100%)',
      seed: 505,
      width: 6000,
      height: 5600,
      maxPoliceCars: 8,
      initialPolice: ['interceptor', 'interceptor', 'swat', 'patrol'],
      policePool: ['patrol', 'interceptor', 'interceptor', 'swat'],
      spawnInterval: 4.2,
      heliCount: 2,
      heliAggression: 1.14,
      heliHazardType: 'emp',
      parTime: 125
    },
    {
      id: 6,
      name: 'DEFTER',
      layout: 'notebook_city',
      defaultTheme: 'notebook',
      terrain: 'concrete',
      swatchClass: 'notebook-swatch',
      seed: 606,
      width: 5600,
      height: 5600,
      maxPoliceCars: 6,
      initialPolice: ['patrol', 'patrol', 'interceptor'],
      policePool: ['patrol', 'interceptor', 'swat'],
      spawnInterval: 4.8,
      heliCount: 2,
      heliAggression: 1.0,
      heliHazardType: 'spikes',
      parTime: 105
    }
  ];

  // Fast Spatial Grid Index so massive 6400x6400 maps run at locked 60 FPS!
  function buildSpatialIndex(data, cellSize) {
    const cs = cellSize || 520;
    const grid = new Map();
    const insertRect = (bucket, r) => {
      const x0 = Math.floor(r.x / cs);
      const x1 = Math.floor((r.x + r.w) / cs);
      const y0 = Math.floor(r.y / cs);
      const y1 = Math.floor((r.y + r.h) / cs);
      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          const k = cx + ',' + cy;
          let cell = grid.get(k);
          if (!cell) {
            cell = { buildings: [], waterBlockers: [], landBlockers: [], landMasses: [], circles: [], seaCircles: [], parkedCars: [], props: [] };
            grid.set(k, cell);
          }
          cell[bucket].push(r);
        }
      }
    };
    const insertCircle = (bucket, c, rad) => {
      const r = rad || c.r || 16;
      const x0 = Math.floor((c.x - r) / cs);
      const x1 = Math.floor((c.x + r) / cs);
      const y0 = Math.floor((c.y - r) / cs);
      const y1 = Math.floor((c.y + r) / cs);
      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          const k = cx + ',' + cy;
          let cell = grid.get(k);
          if (!cell) {
            cell = { buildings: [], waterBlockers: [], landBlockers: [], landMasses: [], circles: [], seaCircles: [], parkedCars: [], props: [] };
            grid.set(k, cell);
          }
          cell[bucket].push(c);
        }
      }
    };

    data.buildings.forEach((b) => insertRect('buildings', b));
    data.waterBlockers.forEach((w) => insertRect('waterBlockers', w));
    data.landBlockers.forEach((l) => insertRect('landBlockers', l));
    data.landMasses.forEach((m) => insertRect('landMasses', m));
    data.circles.forEach((c) => insertCircle('circles', c, c.r));
    data.seaCircles.forEach((c) => insertCircle('seaCircles', c, c.r));
    data.parkedCars.forEach((pc) => insertCircle('parkedCars', pc, pc.r || 15));
    data.props.forEach((pr) => insertCircle('props', pr, 16));
    return { cs, grid };
  }

  function wrapBoundedMap(data) {
    data.infinite = false;
    data.circles = data.circles || [];
    data.seaCircles = data.seaCircles || [];
    data.waters = data.waters || [];
    data.waterBlockers = data.waterBlockers || [];
    data.landBlockers = data.landBlockers || [];
    data.landMasses = data.landMasses || [];
    data.iceZones = data.iceZones || [];
    data.roadRects = data.roadRects || [];
    data.bridges = data.bridges || [];
    data.kerbs = data.kerbs || [];
    data.finishLines = data.finishLines || [];
    data.garages = data.garages || [];
    data.harbors = data.harbors || [];
    data.railroads = data.railroads || [];
    data.streetlights = data.streetlights || [];
    data.utilityPoles = data.utilityPoles || [];
    data.pylons = data.pylons || [];
    data.fences = data.fences || [];
    data.parkingLots = data.parkingLots || [];
    data.parkedCars = data.parkedCars || [];
    data.dirtPatches = data.dirtPatches || [];
    data.waterSpawnSpots = data.waterSpawnSpots || [];
    data.hasOcean = Boolean(data.terrain === 'ocean' || data.harbors.length > 0);

    const spatial = buildSpatialIndex(data, 520);
    data._spatial = spatial;

    data.setTheme = function (theme) {
      this.theme = theme;
      for (let i = 0; i < this.buildings.length; i++) {
        applyThemeToBuilding(this.buildings[i], theme);
      }
    };

    data.getVisibleGeometry = function () {
      return {
        terrain: this.terrain || 'concrete',
        landMasses: this.landMasses,
        iceZones: this.iceZones,
        roadRects: this.roadRects,
        bridges: this.bridges,
        waters: this.waters,
        kerbs: this.kerbs,
        finishLines: this.finishLines,
        buildings: this.buildings,
        circles: this.circles,
        seaCircles: this.seaCircles,
        parks: this.parks,
        sidewalks: this.sidewalks,
        overpasses: this.overpasses,
        garages: this.garages,
        harbors: this.harbors,
        railroads: this.railroads,
        streetlights: this.streetlights,
        utilityPoles: this.utilityPoles,
        pylons: this.pylons,
        fences: this.fences,
        parkingLots: this.parkingLots,
        parkedCars: this.parkedCars,
        dirtPatches: this.dirtPatches,
        props: this.props,
        vRoads: this.vRoads,
        hRoads: this.hRoads,
        coastX: this.coastX || null
      };
    };

    data.getGarageAt = function (x, y) {
      for (let i = 0; i < this.garages.length; i++) {
        if (TK.pointInRect(x, y, this.garages[i])) return this.garages[i];
      }
      return null;
    };

    data.getHarborAt = function (x, y, pad) {
      const p = pad || 0;
      for (let i = 0; i < this.harbors.length; i++) {
        const h = this.harbors[i];
        if (x >= h.x - p && x <= h.x + h.w + p && y >= h.y - p && y <= h.y + h.h + p) {
          return h;
        }
      }
      return null;
    };

    data.queryObstaclesNear = function (x, y, radius, isBoat, allowHarborEntry) {
      const r = radius || 130;
      const rects = [];
      const circles = [];
      const seenR = new Set();
      const seenC = new Set();
      const nearHarbor = allowHarborEntry ? this.getHarborAt(x, y, 22) : null;

      const cs = this._spatial.cs;
      const x0 = Math.floor((x - r) / cs);
      const x1 = Math.floor((x + r) / cs);
      const y0 = Math.floor((y - r) / cs);
      const y1 = Math.floor((y + r) / cs);

      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          const cell = this._spatial.grid.get(cx + ',' + cy);
          if (!cell) continue;
          if (isBoat) {
            for (let i = 0; i < cell.landMasses.length; i++) {
              const lm = cell.landMasses[i];
              if (seenR.has(lm)) continue;
              if (nearHarbor && lm.x <= nearHarbor.x + nearHarbor.w && lm.x + lm.w >= nearHarbor.x && lm.y <= nearHarbor.y + nearHarbor.h && lm.y + lm.h >= nearHarbor.y) continue;
              if (x + r >= lm.x && x - r <= lm.x + lm.w && y + r >= lm.y && y - r <= lm.y + lm.h) { seenR.add(lm); rects.push(lm); }
            }
            for (let i = 0; i < cell.landBlockers.length; i++) {
              const lb = cell.landBlockers[i];
              if (seenR.has(lb)) continue;
              if (nearHarbor && lb.x <= nearHarbor.x + nearHarbor.w && lb.x + lb.w >= nearHarbor.x && lb.y <= nearHarbor.y + nearHarbor.h && lb.y + lb.h >= nearHarbor.y) continue;
              if (x + r >= lb.x && x - r <= lb.x + lb.w && y + r >= lb.y && y - r <= lb.y + lb.h) { seenR.add(lb); rects.push(lb); }
            }
            for (let i = 0; i < cell.seaCircles.length; i++) {
              const c = cell.seaCircles[i];
              if (seenC.has(c)) continue;
              if (TK.distSq(x, y, c.x, c.y) <= (r + c.r) * (r + c.r)) { seenC.add(c); circles.push(c); }
            }
          } else {
            for (let i = 0; i < cell.buildings.length; i++) {
              const b = cell.buildings[i];
              if (seenR.has(b)) continue;
              if (x + r >= b.x && x - r <= b.x + b.w && y + r >= b.y && y - r <= b.y + b.h) { seenR.add(b); rects.push(b); }
            }
            for (let i = 0; i < cell.waterBlockers.length; i++) {
              const wb = cell.waterBlockers[i];
              if (seenR.has(wb)) continue;
              if (nearHarbor && wb.x <= nearHarbor.x + nearHarbor.w && wb.x + wb.w >= nearHarbor.x && wb.y <= nearHarbor.y + nearHarbor.h && wb.y + wb.h >= nearHarbor.y) continue;
              if (x + r >= wb.x && x - r <= wb.x + wb.w && y + r >= wb.y && y - r <= wb.y + wb.h) { seenR.add(wb); rects.push(wb); }
            }
            for (let i = 0; i < cell.circles.length; i++) {
              const c = cell.circles[i];
              if (seenC.has(c)) continue;
              if (TK.distSq(x, y, c.x, c.y) <= (r + c.r) * (r + c.r)) { seenC.add(c); circles.push(c); }
            }
            for (let i = 0; i < cell.parkedCars.length; i++) {
              const pc = cell.parkedCars[i];
              if (seenC.has(pc)) continue;
              if (TK.distSq(x, y, pc.x, pc.y) <= (r + pc.r) * (r + pc.r)) { seenC.add(pc); circles.push(pc); }
            }
          }
        }
      }

      if (!allowHarborEntry && this.harbors.length > 0) {
        for (let i = 0; i < this.harbors.length; i++) {
          const h = this.harbors[i];
          if (x + r >= h.x && x - r <= h.x + h.w && y + r >= h.y && y - r <= h.y + h.h) rects.push(h);
        }
      }
      return { rects, circles };
    };

    data.queryBuildingsNear = function (x, y, radius) {
      return this.queryObstaclesNear(x, y, radius, false, false).rects;
    };

    data.isPointInCover = function (x, y, isBoat) {
      for (let i = 0; i < this.overpasses.length; i++) {
        if (TK.pointInRect(x, y, this.overpasses[i])) return true;
      }
      for (let i = 0; i < this.garages.length; i++) {
        if (TK.pointInRect(x, y, this.garages[i])) return true;
      }
      if (isBoat) {
        for (let i = 0; i < this.bridges.length; i++) {
          if (TK.pointInRect(x, y, this.bridges[i])) return true;
        }
      }
      return false;
    };

    data.isPointOnIce = function (x, y) {
      for (let i = 0; i < this.iceZones.length; i++) {
        if (TK.pointInRect(x, y, this.iceZones[i])) return true;
      }
      return false;
    };

    data.getPropsNear = function (x, y, radius) {
      const rad = radius || 440;
      const cs = this._spatial.cs;
      const x0 = Math.floor((x - rad) / cs);
      const x1 = Math.floor((x + rad) / cs);
      const y0 = Math.floor((y - rad) / cs);
      const y1 = Math.floor((y + rad) / cs);
      const out = [];
      const seen = new Set();
      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          const cell = this._spatial.grid.get(cx + ',' + cy);
          if (!cell) continue;
          for (let i = 0; i < cell.props.length; i++) {
            if (!seen.has(cell.props[i])) { seen.add(cell.props[i]); out.push(cell.props[i]); }
          }
        }
      }
      return out;
    };

    data.getSpawnPointNear = function (px, py, minDist, maxDist) {
      const candidates = this.intersections.filter((pt) => {
        const d = TK.dist(pt.x, pt.y, px, py);
        return d >= minDist && d <= maxDist;
      });
      const pool = candidates.length > 0 ? candidates : this.intersections;
      return pool[Math.floor(Math.random() * pool.length)];
    };

    data.getWaterSpawnPointNear = function (px, py, minDist, maxDist) {
      const spots = this.waterSpawnSpots || [];
      if (spots.length === 0) return null;
      const candidates = spots.filter((pt) => {
        const d = TK.dist(pt.x, pt.y, px, py);
        return d >= minDist && d <= maxDist;
      });
      const pool = candidates.length > 0 ? candidates : spots;
      return pool[Math.floor(Math.random() * pool.length)];
    };

    data.getPowerUpSpot = function (px, py, existing, isBoat) {
      const spots = isBoat && this.waterSpawnSpots.length > 0 ? this.waterSpawnSpots : this.powerupSpots || this.intersections;
      for (let attempt = 0; attempt < 16; attempt++) {
        const pt = spots[Math.floor(Math.random() * spots.length)];
        if (TK.dist(pt.x, pt.y, px, py) < 240) continue;
        let ok = true;
        for (const ex of existing) {
          if (TK.dist(pt.x, pt.y, ex.x, ex.y) < 180) { ok = false; break; }
        }
        if (ok) return { x: pt.x, y: pt.y };
      }
      return null;
    };

    return data;
  }

  // =========================================================
  // SHARED MASSIVE OPEN-WORLD METROPOLIS BUILDER (Used by Map 1 Dusk, Map 4 Midnight Diner & Map 6 Notebook!)
  // =========================================================
  function buildMegaCityMap(cfg, theme, rng, variant) {
    const W = cfg.width;
    const H = cfg.height;
    const coastX = variant === 'notebook' ? W - 820 : W - 920;
    const roadW = 190;

    // HUGE 8x8 Multi-District Avenue Grid spanning 5000+ pixels!
    const vCount = variant === 'notebook' ? 8 : 9;
    const hCount = variant === 'midnight' ? 10 : 9;
    const vStep = (coastX - 320) / (vCount - 1);
    const hStep = (H - 320) / (hCount - 1);

    const vRoads = [];
    const hRoads = [];
    for (let i = 0; i < vCount; i++) vRoads.push(Math.round(160 + i * vStep));
    for (let j = 0; j < hCount; j++) hRoads.push(Math.round(160 + j * hStep));

    const roadRects = [];
    vRoads.forEach((vx) => roadRects.push({ x: vx - roadW / 2, y: 0, w: roadW, h: H, orient: 'v', cx: vx }));
    hRoads.forEach((hy) => roadRects.push({ x: 0, y: hy - roadW / 2, w: coastX, h: roadW, orient: 'h', cy: hy }));

    const buildings = [];
    const circles = [];
    const seaCircles = [];
    const parks = [];
    const sidewalks = [];
    const overpasses = [];
    const garages = [];
    const harbors = [];
    const railroads = [];
    const streetlights = [];
    const utilityPoles = [];
    const pylons = [];
    const fences = [];
    const parkingLots = [];
    const parkedCars = [];
    const dirtPatches = [];
    const props = [];

    const ctxOut = { buildings, circles, parks, sidewalks, streetlights, parkingLots, parkedCars, fences, props };

    // Iconic Double-Track Wooden-Tie Railroad slicing right alongside main corridor (Images 1 & 5!)
    const railX = vRoads[3] + roadW * 0.5 + 34;
    railroads.push({ x1: railX, y1: 0, x2: railX, y2: H, double: true });
    // Second cross-town freight rail spur in southern industrial district
    const railY = hRoads[hCount - 3] + roadW * 0.5 + 32;
    railroads.push({ x1: 0, y1: railY, x2: coastX - 20, y2: railY, double: false });

    // Wooden Power Poles + Transformers + Sagging Overhead Wires strictly on sidewalks/roadsides!
    addPowerPoleLine(vRoads[3] + roadW * 0.5 + 14, 120, vRoads[3] + roadW * 0.5 + 14, H - 120, 320, true, utilityPoles, roadRects);
    addPowerPoleLine(vRoads[1] - roadW * 0.5 - 14, 120, vRoads[1] - roadW * 0.5 - 14, H - 120, 340, false, utilityPoles, roadRects);
    addPowerPoleLine(120, hRoads[3] - roadW * 0.5 - 14, coastX - 120, hRoads[3] - roadW * 0.5 - 14, 340, variant === 'dusk', utilityPoles, roadRects);
    addPowerPoleLine(120, hRoads[5] + roadW * 0.5 + 14, coastX - 120, hRoads[5] + roadW * 0.5 + 14, 360, false, utilityPoles, roadRects);

    // Eastern Navigable Ocean Bay + 4 Wooden Harbors (Liman) + Sea Buoys!
    const waters = [{ x: coastX, y: 0, w: W - coastX, h: H, isOcean: true }];
    const waterBlockers = [{ x: coastX, y: 0, w: W - coastX, h: H }];
    const landBlockers = [{ x: 0, y: 0, w: coastX, h: H }];
    const harborRows = [1, 3, 5, hCount - 2];
    harborRows.forEach((rIdx) => {
      if (hRoads[rIdx] !== undefined) harbors.push(makeHarbor(coastX, hRoads[rIdx], 'e'));
    });

    const waterSpawnSpots = [];
    for (let wy = 240; wy < H - 240; wy += 420) {
      waterSpawnSpots.push({ x: coastX + 260, y: wy });
      waterSpawnSpots.push({ x: W - 260, y: wy + 180 });
      if (rng() > 0.38) seaCircles.push({ x: coastX + 340 + rng() * 340, y: wy + 90, r: 22, kind: 'buoy' });
    }

    // Populate EVERY City Block across the massive 8x8 multi-district open world!
    const postItColors = ['#fff5a8', '#ffd6e0', '#d0f4de', '#cfe8ff', '#ffe2b8'];
    for (let r = 0; r < hCount - 1; r++) {
      for (let c = 0; c < vCount - 1; c++) {
        const bx = vRoads[c] + roadW / 2 + (c === 3 ? 64 : 0); // Leave generous track clearance beside railroad!
        const by = hRoads[r] + roadW / 2 + (r === hCount - 3 ? 52 : 0);
        const bw = vRoads[c + 1] - roadW / 2 - bx;
        const bh = hRoads[r + 1] - roadW / 2 - by;
        if (bw < 130 || bh < 130) continue;

        // Organic ground dirt patches & scrub tufts for painterly detail
        if (variant !== 'notebook') {
          for (let d = 0; d < 3; d++) {
            dirtPatches.push({
              x: bx + rng() * bw,
              y: by + rng() * bh,
              rx: 26 + rng() * 44,
              ry: 16 + rng() * 28,
              rot: rng() * Math.PI,
              kind: d === 0 ? 'scrub' : 'dirt'
            });
          }
        }

        // HERO SPAWN BLOCK (r === 3, c === 2 & c === 3): Retro Diner + Illuminated Streetlamp Pool + Parked Cars RIGHT AT SPAWN!
        if ((r === 3 && c === 2) || (r === 2 && c === 3)) {
          addRoadsideDinerBlock(bx, by, bw, bh, rng, theme, ctxOut);
          continue;
        }

        // Central Civic Roundabout Plaza (r === 4, c === 4)
        if (r === 4 && c === 4) {
          parks.push({ x: bx, y: by, w: bw, h: bh, kind: 'plaza' });
          circles.push({ x: bx + bw * 0.5, y: by + bh * 0.5, r: 58, kind: 'fountain' });
          streetlights.push({ x: bx + 42, y: by + 42, r: 95, height: 74 });
          streetlights.push({ x: bx + bw - 42, y: by + bh - 42, r: 95, height: 74 });
          continue;
        }

        const roll = rng();
        // Retro Diner / Gas Station blocks scattered generously across every district!
        if (roll < 0.22 || (variant === 'midnight' && roll < 0.34)) {
          addRoadsideDinerBlock(bx, by, bw, bh, rng, theme, ctxOut);
          continue;
        }

        // Industrial Rail Yard / Oil Silos & Shipping Containers near the railroad!
        if ((c === 3 || r >= hCount - 3) && roll < 0.58) {
          if (rng() > 0.5) {
            parks.push({ x: bx, y: by, w: bw, h: bh, kind: 'plaza' });
            circles.push({ x: bx + bw * 0.3, y: by + bh * 0.34, r: 44, kind: 'silo' });
            circles.push({ x: bx + bw * 0.7, y: by + bh * 0.68, r: 44, kind: 'silo' });
            streetlights.push({ x: bx + bw * 0.5, y: by + bh * 0.5, r: 98, height: 72 });
            fences.push({ x1: bx + 8, y1: by + bh - 10, x2: bx + bw - 8, y2: by + bh - 10, kind: 'chain' });
          } else {
            sidewalks.push({ x: bx, y: by, w: bw, h: bh });
            const cPal = ['#b83b3b', '#2e5c94', '#c2792b', '#2d7a5e'];
            buildings.push(makeBuilding(bx + 22, by + 24, bw - 44, 78, 24, 'container', rng, theme, { kind: 'container', color: cPal[Math.floor(rng() * 4)] }));
            buildings.push(makeBuilding(bx + 22, by + bh - 104, bw - 44, 78, 24, 'container', rng, theme, { kind: 'container', color: cPal[Math.floor(rng() * 4)] }));
            addPropsAlongBox(bx, by, bw, bh, rng, props, 3);
          }
          continue;
        }

        // Urban Park & Conifer Grove
        if (roll < 0.36) {
          parks.push({ x: bx, y: by, w: bw, h: bh, kind: 'park' });
          const tk = variant === 'dusk' || variant === 'midnight' ? 'pine' : 'tree';
          circles.push({ x: bx + 64, y: by + 64, r: 26, kind: tk });
          circles.push({ x: bx + bw - 64, y: by + 64, r: 26, kind: tk });
          circles.push({ x: bx + 64, y: by + bh - 64, r: 26, kind: tk });
          circles.push({ x: bx + bw - 64, y: by + bh - 64, r: 26, kind: tk });
          if (rng() > 0.5) streetlights.push({ x: bx + bw * 0.5, y: by + bh * 0.5, r: 94, height: 70 });
          continue;
        }

        // Coastal Resort Hotels on the rightmost ocean-view column!
        if (c === vCount - 2 && variant !== 'notebook') {
          sidewalks.push({ x: bx, y: by, w: bw, h: bh });
          buildings.push(makeBuilding(bx + 22, by + 22, bw - 44, bh - 44, 52 + rng() * 18, 'skylight', rng, theme, { arch: 'resort', color: '#ede0cf' }));
          streetlights.push({ x: bx + 18, y: by + bh - 18, r: 92, height: 72 });
          continue;
        }

        // Dense Architectural City Blocks (Glass Skyscrapers, Apartments w/ Balconies, Brick Water-Tower Buildings!)
        sidewalks.push({ x: bx, y: by, w: bw, h: bh });
        const customCol = variant === 'notebook' ? postItColors[(r * 5 + c) % postItColors.length] : null;
        if ((r + c) % 2 === 0 && bw > 260) {
          const sw = (bw - 36 - 48) / 2;
          const h1 = 42 + rng() * 28;
          const h2 = 36 + rng() * 32;
          buildings.push(makeBuilding(bx + 18, by + 18, sw, bh - 36, h1, variant === 'notebook' ? 'postit' : 'vents', rng, theme, customCol ? { color: customCol } : null));
          buildings.push(makeBuilding(bx + 18 + sw + 48, by + 18, sw, bh - 36, h2, variant === 'notebook' ? 'postit' : 'skylight', rng, theme, customCol ? { color: postItColors[(r * 5 + c + 2) % postItColors.length] } : null));
        } else {
          const hTall = 52 + rng() * 30;
          buildings.push(makeBuilding(bx + 18, by + 18, bw - 36, bh - 36, hTall, variant === 'notebook' ? 'postit' : 'vents', rng, theme, customCol ? { color: customCol } : null));
        }

        // Corner streetlight pools illuminating city avenues (strictly on sidewalk corner)!
        if ((r + c) % 2 === 0) {
          streetlights.push({ x: bx + 8, y: by + bh - 8, r: 96, height: 76 });
        }
        addPropsAlongBox(bx, by, bw, bh, rng, props, 2);
      }
    }

    // 4 Prominent Drive-Through Garages (including 1 right near Spawn!)
    garages.push({ x: vRoads[2] + 150, y: hRoads[3] - 92, w: 160, h: 184, orient: 'h' });
    garages.push({ x: vRoads[5] - 92, y: hRoads[2] + 140, w: 184, h: 160, orient: 'v' });
    garages.push({ x: vRoads[1] - 92, y: hRoads[6] + 140, w: 184, h: 160, orient: 'v' });
    garages.push({ x: vRoads[5] + 150, y: hRoads[6] - 92, w: 160, h: 184, orient: 'h' });

    // 8 Highway Viaduct Overpasses across the huge city (helicopter cover!)
    [
      { x: vRoads[1] + 140, y: hRoads[1] - 100, w: 240, h: 200, orient: 'h' },
      { x: vRoads[4] + 140, y: hRoads[1] - 100, w: 240, h: 200, orient: 'h' },
      { x: vRoads[0] + 140, y: hRoads[4] - 100, w: 240, h: 200, orient: 'h' },
      { x: vRoads[5] + 140, y: hRoads[4] - 100, w: 240, h: 200, orient: 'h' },
      { x: vRoads[2] - 100, y: hRoads[5] + 130, w: 200, h: 240, orient: 'v' },
      { x: vRoads[6] - 100, y: hRoads[2] + 130, w: 200, h: 240, orient: 'v' },
      { x: vRoads[4] - 100, y: hRoads[6] + 130, w: 200, h: 240, orient: 'v' },
      { x: vRoads[1] + 140, y: hRoads[hCount - 2] - 100, w: 240, h: 200, orient: 'h' }
    ].forEach((ov) => overpasses.push(ov));

    // Distant steel power pylons in outskirts
    pylons.push({ x: vRoads[0] - 48, y: hRoads[2], kind: 'pylon' });
    pylons.push({ x: vRoads[0] - 48, y: hRoads[5], kind: 'pylon' });

    const intersections = [];
    vRoads.forEach((x) => hRoads.forEach((y) => intersections.push({ x, y })));

    const checkpoints = [
      { id: 1, x: vRoads[5], y: hRoads[1], radius: 52, collected: false, pulse: 0 },
      { id: 2, x: vRoads[6], y: hRoads[5], radius: 52, collected: false, pulse: 1 },
      { id: 3, x: vRoads[2], y: hRoads[hCount - 2], radius: 52, collected: false, pulse: 2 },
      { id: 4, x: vRoads[1], y: hRoads[2], radius: 52, collected: false, pulse: 3 },
      { id: 5, x: vRoads[4], y: hRoads[3], radius: 52, collected: false, pulse: 4 }
    ];

    // Spawn RIGHT on the Dusk Highway beside the Retro Diner, Hard-Edged Streetlamp Pool, Railroad & Garage!
    return wrapBoundedMap({
      config: cfg,
      theme,
      terrain: cfg.terrain,
      width: W,
      height: H,
      coastX,
      waters,
      waterBlockers,
      landBlockers,
      roadRects,
      buildings,
      circles,
      seaCircles,
      parks,
      sidewalks,
      overpasses,
      garages,
      harbors,
      railroads,
      streetlights,
      utilityPoles,
      pylons,
      fences,
      parkingLots,
      parkedCars,
      dirtPatches,
      waterSpawnSpots,
      props,
      intersections,
      vRoads: [],
      hRoads: [],
      checkpoints,
      playerStart: { x: vRoads[2] + 40, y: hRoads[3], angle: 0 },
      escapeZone: { x: vRoads[vCount - 1] - 75, y: hRoads[4] - 95, w: 150, h: 190 }
    });
  }

  // =========================================================
  // MAP 2: MASSIVE 6-ISLAND TROPICAL ARCHIPELAGO (6400 x 5600!)
  // =========================================================
  function buildIslandsMap(cfg, theme, rng) {
    const W = cfg.width;
    const H = cfg.height;

    // 6 HUGE Tropical Islands arranged 3x2 across a vast sparkling ocean with 400px channels!
    const landMasses = [
      { x: 220, y: 220, w: 1700, h: 2380, beach: 34 },   // NW Grand Island
      { x: 2340, y: 220, w: 1720, h: 2380, beach: 34 },  // N-Center Resort Island
      { x: 4480, y: 220, w: 1700, h: 2380, beach: 34 },  // NE Marina Island
      { x: 220, y: 3000, w: 1700, h: 2380, beach: 34 },  // SW Lighthouse Island
      { x: 2340, y: 3000, w: 1720, h: 2380, beach: 34 }, // S-Center Lagoon Island
      { x: 4480, y: 3000, w: 1700, h: 2380, beach: 34 }  // SE Harbor Island
    ];

    const bridges = [
      // Horizontal ocean bridges connecting the 3 island columns
      { x: 1890, y: 780, w: 480, h: 200, orient: 'h' },
      { x: 1890, y: 1860, w: 480, h: 200, orient: 'h' },
      { x: 4030, y: 780, w: 480, h: 200, orient: 'h' },
      { x: 4030, y: 1860, w: 480, h: 200, orient: 'h' },
      { x: 1890, y: 3560, w: 480, h: 200, orient: 'h' },
      { x: 1890, y: 4620, w: 480, h: 200, orient: 'h' },
      { x: 4030, y: 3560, w: 480, h: 200, orient: 'h' },
      // Vertical ocean bridges connecting North & South island rows
      { x: 1120, y: 2570, w: 200, h: 460, orient: 'v' },
      { x: 3100, y: 2570, w: 200, h: 460, orient: 'v' },
      { x: 5240, y: 2570, w: 200, h: 460, orient: 'v' }
    ];

    // Seawall boundaries for land vehicles (open at every bridge & harbor!)
    const waterBlockers = [
      { x: 0, y: 0, w: 220, h: H }, { x: W - 220, y: 0, w: 220, h: H },
      { x: 0, y: 0, w: W, h: 220 }, { x: 0, y: H - 220, w: W, h: 220 },
      // West vertical channel (1920..2340) split around bridges at y=780, 1860, 3560, 4620
      { x: 1920, y: 220, w: 420, h: 560 }, { x: 1920, y: 980, w: 420, h: 880 },
      { x: 1920, y: 2060, w: 420, h: 1500 }, { x: 1920, y: 3760, w: 420, h: 860 }, { x: 1920, y: 4820, w: 420, h: 560 },
      // East vertical channel (4060..4480) split around bridges at y=780, 1860, 3560
      { x: 4060, y: 220, w: 420, h: 560 }, { x: 4060, y: 980, w: 420, h: 880 },
      { x: 4060, y: 2060, w: 420, h: 1500 }, { x: 4060, y: 3760, w: 420, h: 1620 },
      // Horizontal center channel (2600..3000) split around vertical bridges at x=1120, 3100, 5240
      { x: 220, y: 2600, w: 900, h: 400 }, { x: 1320, y: 2600, w: 1780, h: 400 },
      { x: 3300, y: 2600, w: 1940, h: 400 }, { x: 5440, y: 2600, w: 740, h: 400 }
    ];

    const roadRects = [];
    const buildings = [];
    const circles = [];
    const seaCircles = [];
    const parks = [];
    const sidewalks = [];
    const overpasses = [];
    const garages = [];
    const harbors = [];
    const streetlights = [];
    const utilityPoles = [];
    const fences = [];
    const parkingLots = [];
    const parkedCars = [];
    const props = [];
    const intersections = [];

    const ctxOut = { buildings, circles, parks, sidewalks, streetlights, parkingLots, parkedCars, fences, props };

    // Build full paved road network, resorts, diners, palms & streetlights on EACH of the 6 huge islands!
    landMasses.forEach((lm, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const vx1 = lm.x + 280;
      const vx2 = lm.x + 900;
      const vx3 = lm.x + lm.w - 280;
      const hy1 = row === 0 ? 880 : 3660;
      const hy2 = row === 0 ? 1960 : 4720;
      const hyMid = (hy1 + hy2) * 0.5;

      [vx1, vx2, vx3].forEach((vx) => {
        roadRects.push({ x: vx - 88, y: lm.y + 80, w: 176, h: lm.h - 160, orient: 'v', cx: vx });
        [hy1, hyMid, hy2].forEach((hy) => intersections.push({ x: vx, y: hy }));
      });
      [hy1, hyMid, hy2].forEach((hy) => {
        roadRects.push({ x: lm.x + 40, y: hy - 88, w: lm.w - 80, h: 176, orient: 'h', cy: hy });
      });

      // Resorts, Diners & Palms inside each island quadrant
      const quads = [
        { x: vx1 + 96, y: hy1 + 96, w: vx2 - vx1 - 192, h: hyMid - hy1 - 192 },
        { x: vx2 + 96, y: hy1 + 96, w: vx3 - vx2 - 192, h: hyMid - hy1 - 192 },
        { x: vx1 + 96, y: hyMid + 96, w: vx2 - vx1 - 192, h: hy2 - hyMid - 192 },
        { x: vx2 + 96, y: hyMid + 96, w: vx3 - vx2 - 192, h: hy2 - hyMid - 192 }
      ];
      quads.forEach((q, qi) => {
        if ((idx + qi) % 3 === 0) {
          addRoadsideDinerBlock(q.x, q.y, q.w, q.h, rng, theme, ctxOut);
        } else if (qi % 2 === 0) {
          sidewalks.push({ x: q.x, y: q.y, w: q.w, h: q.h });
          buildings.push(makeBuilding(q.x + 22, q.y + 22, q.w - 44, q.h - 44, 52 + rng() * 16, 'skylight', rng, theme, { arch: 'resort', color: '#f2e6d5' }));
          streetlights.push({ x: q.x + 12, y: q.y + q.h - 12, r: 92, height: 70 });
        } else {
          circles.push({ x: q.x + q.w * 0.5, y: q.y + q.h * 0.5, r: 44, kind: 'fountain' });
          circles.push({ x: q.x + 56, y: q.y + 56, r: 28, kind: 'palm' });
          circles.push({ x: q.x + q.w - 56, y: q.y + q.h - 56, r: 28, kind: 'palm' });
        }
      });

      // Beachfront Palms along island shores
      circles.push({ x: lm.x + 110, y: hy1 - 160, r: 28, kind: 'palm' });
      circles.push({ x: lm.x + lm.w - 110, y: hy1 - 160, r: 28, kind: 'palm' });
      circles.push({ x: lm.x + 110, y: hy2 + 160, r: 28, kind: 'palm' });
      circles.push({ x: lm.x + lm.w - 110, y: hy2 + 160, r: 28, kind: 'palm' });
    });

    // 6 Road-Connected Wooden Coastal Harbors (Liman) launching straight into the ocean channels!
    harbors.push(makeHarbor(1920, 1420, 'e')); // Right near Spawn on NW Island!
    harbors.push(makeHarbor(2340, 1420, 'w')); // Facing across channel on N-Center Island
    harbors.push(makeHarbor(4060, 1420, 'e')); // East channel
    harbors.push(makeHarbor(1920, 4190, 'e')); // SW Island harbor
    harbors.push(makeHarbor(4480, 4190, 'w')); // SE Island harbor
    harbors.push(makeHarbor(3240, 220, 'n'));  // North outer ocean marina

    // 4 Drive-Through Island Garages
    garages.push({ x: 1640 - 92, y: 1120, w: 184, h: 154, orient: 'v' });
    garages.push({ x: 3240 - 92, y: 1120, w: 184, h: 154, orient: 'v' });
    garages.push({ x: 1120 - 92, y: 3920, w: 184, h: 154, orient: 'v' });
    garages.push({ x: 5380 - 92, y: 3920, w: 184, h: 154, orient: 'v' });

    // Covered Bridge Canopies
    overpasses.push({ x: 2020, y: 780, w: 220, h: 200, orient: 'h' });
    overpasses.push({ x: 4160, y: 780, w: 220, h: 200, orient: 'h' });
    overpasses.push({ x: 2020, y: 3560, w: 220, h: 200, orient: 'h' });
    overpasses.push({ x: 3100, y: 2690, w: 200, h: 220, orient: 'v' });

    // Sea Buoys & Ocean Patrol Spawn Grid
    const waterSpawnSpots = [];
    for (let wy = 400; wy < H - 400; wy += 520) {
      waterSpawnSpots.push({ x: 2130, y: wy });
      waterSpawnSpots.push({ x: 4270, y: wy });
      waterSpawnSpots.push({ x: 110, y: wy });
      waterSpawnSpots.push({ x: W - 110, y: wy });
    }
    for (let wx = 500; wx < W - 500; wx += 620) {
      waterSpawnSpots.push({ x: wx, y: 2800 });
      waterSpawnSpots.push({ x: wx, y: 110 });
      waterSpawnSpots.push({ x: wx, y: H - 110 });
    }
    [
      [2130, 1200], [2130, 1660], [2130, 2800], [2130, 4190],
      [4270, 1200], [4270, 2400], [4270, 4190], [3200, 110]
    ].forEach(([bx, by]) => seaCircles.push({ x: bx, y: by, r: 22, kind: 'buoy' }));

    const checkpoints = [
      { id: 1, x: 3240, y: 880, radius: 52, collected: false, pulse: 0 },
      { id: 2, x: 2130, y: 1420, radius: 56, collected: false, pulse: 1, isSea: true },
      { id: 3, x: 5380, y: 1960, radius: 52, collected: false, pulse: 2 },
      { id: 4, x: 4270, y: 2800, radius: 56, collected: false, pulse: 3, isSea: true },
      { id: 5, x: 1120, y: 4720, radius: 52, collected: false, pulse: 4 }
    ];

    return wrapBoundedMap({
      config: cfg,
      theme,
      terrain: 'ocean',
      width: W,
      height: H,
      landMasses,
      waters: [],
      waterBlockers,
      landBlockers: [],
      bridges,
      roadRects,
      buildings,
      circles,
      seaCircles,
      parks,
      sidewalks,
      overpasses,
      garages,
      harbors,
      streetlights,
      utilityPoles,
      fences,
      parkingLots,
      parkedCars,
      waterSpawnSpots,
      props,
      intersections,
      vRoads: [],
      hRoads: [],
      checkpoints,
      playerStart: { x: 1700, y: 880, angle: 0 },
      escapeZone: { x: 5300, y: 360, w: 160, h: 140 }
    });
  }

  // =========================================================
  // MAP 3: MASSIVE KIZIL KANYON — Image 2 & Image 5 Sunset Desert Highway, Railroad, Power Pylons & Diners! (6000x5600)
  // =========================================================
  function buildCanyonMap(cfg, theme, rng) {
    const W = cfg.width;
    const H = cfg.height;
    const roadW = 190;
    const vRoads = [220, 1140, 2060, 2980, 3900, 4820, W - 220];
    const hRoads = [220, 1100, 1980, 2860, 3740, 4620, H - 220];

    const roadRects = [];
    vRoads.forEach((x) => roadRects.push({ x: x - roadW / 2, y: 120, w: roadW, h: H - 240, orient: 'v', cx: x }));
    hRoads.forEach((y) => roadRects.push({ x: 120, y: y - roadW / 2, w: W - 240, h: roadW, orient: 'h', cy: y }));

    const buildings = [];
    const circles = [];
    const parks = [];
    const sidewalks = [];
    const overpasses = [];
    const garages = [];
    const railroads = [];
    const streetlights = [];
    const utilityPoles = [];
    const pylons = [];
    const fences = [];
    const parkingLots = [];
    const parkedCars = [];
    const dirtPatches = [];
    const props = [];
    const waters = [{ x: 2380, y: 1320, w: 360, h: 320 }];
    const waterBlockers = [{ x: 2380, y: 1320, w: 360, h: 320 }];
    const ctxOut = { buildings, circles, parks, sidewalks, streetlights, parkingLots, parkedCars, fences, props };

    // Iconic Desert Double-Track Railroad (Image 5!)
    const railX = vRoads[2] + roadW * 0.5 + 42;
    railroads.push({ x1: railX, y1: 60, x2: railX, y2: H - 60, double: true });
    addPowerPoleLine(vRoads[2] + roadW * 0.5 + 16, 120, vRoads[2] + roadW * 0.5 + 16, H - 120, 320, true, utilityPoles, roadRects);
    addPowerPoleLine(160, hRoads[2] - roadW * 0.5 - 22, W - 160, hRoads[2] - roadW * 0.5 - 22, 360, false, utilityPoles, roadRects);

    // Desert Oasis around pond
    parks.push({ x: 2290, y: 1240, w: 540, h: 480, kind: 'park' });
    [[2330, 1280], [2790, 1280], [2330, 1680], [2790, 1680]].forEach(([px, py]) => circles.push({ x: px, y: py, r: 28, kind: 'palm' }));

    for (let r = 0; r < hRoads.length - 1; r++) {
      for (let c = 0; c < vRoads.length - 1; c++) {
        if (r === 1 && c === 2) continue; // Oasis
        const bx = vRoads[c] + roadW / 2 + (c === 2 ? 78 : 0);
        const by = hRoads[r] + roadW / 2;
        const bw = vRoads[c + 1] - roadW / 2 - bx;
        const bh = hRoads[r + 1] - roadW / 2 - by;
        if (bw < 180 || bh < 180) continue;

        // Desert dust blotches & wooden ranch fences along highway edges (Image 2 & 5!)
        for (let d = 0; d < 4; d++) {
          dirtPatches.push({ x: bx + rng() * bw, y: by + rng() * bh, rx: 32 + rng() * 52, ry: 18 + rng() * 34, rot: rng() * Math.PI, kind: d < 2 ? 'scrub' : 'dirt' });
        }
        if ((r + c) % 2 === 0) {
          fences.push({ x1: bx + 20, y1: by + 16, x2: bx + bw * 0.65, y2: by + 16, kind: 'wood' });
          fences.push({ x1: bx + bw * 0.25, y1: by + bh - 16, x2: bx + bw - 20, y2: by + bh - 16, kind: 'wood' });
        }

        // Hero Spawn Roadside Diner & Gas Station right beside Railroad (Image 5!)
        if ((r === 2 && c === 1) || (r === 2 && c === 2) || rng() < 0.24) {
          addRoadsideDinerBlock(bx, by, bw, bh, rng, theme, ctxOut);
          continue;
        }

        const roll = rng();
        if (roll < 0.44) {
          // Huge Stratified Red Sandstone Canyon Mesa!
          buildings.push(makeBuilding(bx + 70, by + 70, bw - 140, bh - 140, 62 + rng() * 24, 'mesa', rng, theme, { kind: 'mesa', color: '#a84d38' }));
          circles.push({ x: bx + 36, y: by + bh - 46, r: 24, kind: 'cactus' });
          circles.push({ x: bx + bw - 36, y: by + 46, r: 24, kind: 'cactus' });
        } else {
          // Open Desert Range with Towering Steel Power Pylons, Windmills, Boulders & Saguaro Cacti (Image 2!)
          pylons.push({ x: bx + bw * 0.3, y: by + bh * 0.35, kind: (r + c) % 3 === 0 ? 'windmill' : 'pylon' });
          if (rng() > 0.45) pylons.push({ x: bx + bw * 0.72, y: by + bh * 0.68, kind: 'pylon' });
          circles.push({ x: bx + bw * 0.65, y: by + bh * 0.32, r: 52, kind: 'rock' });
          circles.push({ x: bx + bw * 0.28, y: by + bh * 0.72, r: 44, kind: 'rock' });
          circles.push({ x: bx + bw * 0.5, y: by + bh * 0.54, r: 24, kind: 'cactus' });
          circles.push({ x: bx + bw * 0.82, y: by + bh * 0.24, r: 22, kind: 'cactus' });
        }
      }
    }

    // 4 Desert Pit-Stop Garages + 6 Shade Canopies
    garages.push({ x: vRoads[1] + 280, y: hRoads[2] - 92, w: 160, h: 184, orient: 'h' });
    garages.push({ x: vRoads[4] - 92, y: hRoads[1] + 280, w: 184, h: 160, orient: 'v' });
    garages.push({ x: vRoads[2] - 92, y: hRoads[4] + 280, w: 184, h: 160, orient: 'v' });
    garages.push({ x: vRoads[4] + 280, y: hRoads[4] - 92, w: 160, h: 184, orient: 'h' });

    [
      { x: 560, y: hRoads[2] - 100, w: 250, h: 200, orient: 'h' },
      { x: 3320, y: hRoads[2] - 100, w: 250, h: 200, orient: 'h' },
      { x: 1480, y: hRoads[4] - 100, w: 250, h: 200, orient: 'h' },
      { x: 4220, y: hRoads[4] - 100, w: 250, h: 200, orient: 'h' },
      { x: vRoads[3] - 100, y: 1420, w: 200, h: 250, orient: 'v' },
      { x: vRoads[1] - 100, y: 3180, w: 200, h: 250, orient: 'v' }
    ].forEach((ov) => overpasses.push(ov));

    const intersections = [];
    vRoads.forEach((x) => hRoads.forEach((y) => intersections.push({ x, y })));

    const checkpoints = [
      { id: 1, x: vRoads[3], y: hRoads[1], radius: 52, collected: false, pulse: 0 },
      { id: 2, x: vRoads[5], y: hRoads[2], radius: 52, collected: false, pulse: 1 },
      { id: 3, x: vRoads[4], y: hRoads[5], radius: 52, collected: false, pulse: 2 },
      { id: 4, x: vRoads[1], y: hRoads[4], radius: 52, collected: false, pulse: 3 },
      { id: 5, x: vRoads[0], y: hRoads[2], radius: 52, collected: false, pulse: 4 }
    ];

    return wrapBoundedMap({
      config: cfg,
      theme,
      terrain: 'sand',
      width: W,
      height: H,
      waters,
      waterBlockers,
      roadRects,
      buildings,
      circles,
      parks,
      sidewalks,
      overpasses,
      garages,
      railroads,
      streetlights,
      utilityPoles,
      pylons,
      fences,
      parkingLots,
      parkedCars,
      dirtPatches,
      props,
      intersections,
      vRoads: [],
      hRoads: [],
      checkpoints,
      playerStart: { x: vRoads[1] + 40, y: hRoads[2], angle: 0 },
      escapeZone: { x: vRoads[4] - 85, y: 140, w: 170, h: 140 }
    });
  }

  // =========================================================
  // MAP 5: MASSIVE KARLI ORMAN — Image 4 Misty Conifer Forest, Utility Poles, 2 Frozen Lakes & Ski Chalets! (6000x5600)
  // =========================================================
  function buildWinterMap(cfg, theme, rng) {
    const W = cfg.width;
    const H = cfg.height;
    const roadW = 190;
    const vRoads = [220, 1140, 2060, 2980, 3900, 4820, W - 220];
    const hRoads = [220, 1100, 1980, 2860, 3740, 4620, H - 220];

    const roadRects = [];
    vRoads.forEach((x) => roadRects.push({ x: x - roadW / 2, y: 120, w: roadW, h: H - 240, orient: 'v', cx: x }));
    hRoads.forEach((y) => roadRects.push({ x: 120, y: y - roadW / 2, w: W - 240, h: roadW, orient: 'h', cy: y }));

    const buildings = [];
    const circles = [];
    const parks = [];
    const sidewalks = [];
    const overpasses = [];
    const garages = [];
    const streetlights = [];
    const utilityPoles = [];
    const fences = [];
    const parkingLots = [];
    const parkedCars = [];
    const props = [];
    const ctxOut = { buildings, circles, parks, sidewalks, streetlights, parkingLots, parkedCars, fences, props };

    // 2 HUGE Drivable Slippery Frozen Ice Lakes!
    const iceZones = [
      { x: vRoads[2] + 120, y: hRoads[2] + 120, w: 680, h: 640 },
      { x: vRoads[4] + 120, y: hRoads[3] + 120, w: 680, h: 640 }
    ];

    // Iconic Wooden Utility Poles with Cylindrical Transformers along misty mountain highways (Image 4!)
    addPowerPoleLine(180, hRoads[2] - roadW * 0.5 - 20, W - 180, hRoads[2] - roadW * 0.5 - 20, 320, true, utilityPoles, roadRects);
    addPowerPoleLine(vRoads[2] - roadW * 0.5 - 20, 180, vRoads[2] - roadW * 0.5 - 20, H - 180, 340, true, utilityPoles, roadRects);

    for (let r = 0; r < hRoads.length - 1; r++) {
      for (let c = 0; c < vRoads.length - 1; c++) {
        if ((r === 2 && c === 2) || (r === 3 && c === 4)) continue; // Frozen lakes!
        const bx = vRoads[c] + roadW / 2;
        const by = hRoads[r] + roadW / 2;
        const bw = vRoads[c + 1] - vRoads[c] - roadW;
        const bh = hRoads[r + 1] - hRoads[r] - roadW;

        if ((r === 1 && c === 2) || (r === 2 && c === 1) || rng() < 0.26) {
          // Cozy Snowy Alpine Ski Chalet Lodge + Warm Streetlamp Pool!
          buildings.push(makeBuilding(bx + 110, by + 110, bw - 220, bh - 220, 48, 'chalet', rng, theme));
          streetlights.push({ x: bx + 70, y: by + bh - 70, r: 96, height: 72 });
          circles.push({ x: bx + 54, y: by + 54, r: 38, kind: 'snowpine' });
          circles.push({ x: bx + bw - 54, y: by + 54, r: 38, kind: 'snowpine' });
          circles.push({ x: bx + bw - 54, y: by + bh - 54, r: 38, kind: 'snowpine' });
        } else if (rng() < 0.16) {
          addRoadsideDinerBlock(bx, by, bw, bh, rng, theme, ctxOut);
        } else {
          // Dense Towering Conifer Pine Forest + Snow-Capped Granite Boulders!
          [
            [0.18, 0.2, 44, 'snowpine'], [0.52, 0.22, 42, 'snowpine'], [0.82, 0.24, 46, 'snowpine'],
            [0.32, 0.52, 46, 'rock'], [0.7, 0.54, 44, 'snowpine'],
            [0.2, 0.8, 44, 'snowpine'], [0.54, 0.8, 42, 'snowpine'], [0.82, 0.78, 42, 'snowpine']
          ].forEach(([fx, fy, fr, kind]) => circles.push({ x: bx + bw * fx, y: by + bh * fy, r: fr, kind }));
        }
      }
    }

    garages.push({ x: vRoads[2] + 240, y: hRoads[2] - 92, w: 160, h: 184, orient: 'h' });
    garages.push({ x: vRoads[4] - 92, y: hRoads[1] + 240, w: 184, h: 160, orient: 'v' });
    garages.push({ x: vRoads[1] - 92, y: hRoads[4] + 240, w: 184, h: 160, orient: 'v' });
    garages.push({ x: vRoads[3] + 240, y: hRoads[4] - 92, w: 160, h: 184, orient: 'h' });

    [
      { x: 560, y: hRoads[2] - 95, w: 240, h: 190, orient: 'h' },
      { x: 3320, y: hRoads[2] - 95, w: 240, h: 190, orient: 'h' },
      { x: 1480, y: hRoads[4] - 95, w: 240, h: 190, orient: 'h' },
      { x: vRoads[2] - 95, y: 3180, w: 190, h: 240, orient: 'v' },
      { x: vRoads[4] - 95, y: 1420, w: 190, h: 240, orient: 'v' }
    ].forEach((ov) => overpasses.push(ov));

    const intersections = [];
    vRoads.forEach((x) => hRoads.forEach((y) => intersections.push({ x, y })));

    const checkpoints = [
      { id: 1, x: vRoads[2] + 460, y: hRoads[2] + 440, radius: 56, collected: false, pulse: 0 },
      { id: 2, x: vRoads[4], y: hRoads[1], radius: 52, collected: false, pulse: 1 },
      { id: 3, x: vRoads[4] + 460, y: hRoads[3] + 440, radius: 56, collected: false, pulse: 2 },
      { id: 4, x: vRoads[2], y: hRoads[5], radius: 52, collected: false, pulse: 3 },
      { id: 5, x: vRoads[1], y: hRoads[2], radius: 52, collected: false, pulse: 4 }
    ];

    return wrapBoundedMap({
      config: cfg,
      theme,
      terrain: 'snow',
      width: W,
      height: H,
      iceZones,
      roadRects,
      buildings,
      circles,
      parks,
      sidewalks,
      overpasses,
      garages,
      streetlights,
      utilityPoles,
      fences,
      parkingLots,
      parkedCars,
      props,
      intersections,
      vRoads: [],
      hRoads: [],
      checkpoints,
      playerStart: { x: vRoads[2] + 20, y: hRoads[2], angle: 0 },
      escapeZone: { x: vRoads[3] - 85, y: H - 290, w: 170, h: 140 }
    });
  }

  TK.buildLevelMap = function (levelCfg, overrideThemeId) {
    const rng = mulberry32(levelCfg.seed);
    const themeId = overrideThemeId || levelCfg.defaultTheme || 'dusk_noir';
    const theme = TK.THEMES[themeId] || TK.THEMES.dusk_noir;

    switch (levelCfg.layout) {
      case 'dusk_highway':
        return buildMegaCityMap(levelCfg, theme, rng, 'dusk');
      case 'midnight_city':
        return buildMegaCityMap(levelCfg, theme, rng, 'midnight');
      case 'notebook_city':
        return buildMegaCityMap(levelCfg, theme, rng, 'notebook');
      case 'islands':
        return buildIslandsMap(levelCfg, theme, rng);
      case 'canyon':
        return buildCanyonMap(levelCfg, theme, rng);
      case 'winter':
        return buildWinterMap(levelCfg, theme, rng);
      default:
        return buildMegaCityMap(levelCfg, theme, rng, 'dusk');
    }
  };

  // =========================================================
  // INFINITE PROCEDURAL WORLD (SINIRSIZ — Dusk Noir Metropolis + Railroads + Diners + Garages + Infinite Ocean!)
  // =========================================================
  class InfiniteWorld {
    constructor(themeId, seed) {
      this.infinite = true;
      this.seed = seed || Math.floor(Math.random() * 100000);
      this.theme = TK.THEMES[themeId] || TK.THEMES.dusk_noir;
      this.terrain = 'concrete';
      this.chunkSize = 560;
      this.roadW = 190;
      this.blockSize = this.chunkSize - this.roadW;
      this.coastX = 3 * this.chunkSize; // 3 full city columns East before the Infinite Coastline & Ocean!
      this.hasOcean = true;
      this.chunks = new Map();

      this.width = 0;
      this.height = 0;
      this.checkpoints = [];
      this.escapeZone = null;

      this.playerStart = { x: this.roadW * 0.5, y: this.roadW * 0.5, angle: 0 };

      this.config = {
        id: 'endless',
        name: 'SINIRSIZ',
        maxPoliceCars: 5,
        initialPolice: ['patrol', 'patrol'],
        policePool: ['patrol', 'interceptor'],
        spawnInterval: 5.2,
        heliCount: 1,
        heliAggression: 0.85,
        heliHazardType: 'spikes'
      };
    }

    setTheme(theme) {
      this.theme = theme;
      this.chunks.forEach((ch) => {
        for (let i = 0; i < ch.buildings.length; i++) {
          applyThemeToBuilding(ch.buildings[i], theme);
        }
      });
    }

    _getChunk(cx, cy) {
      const key = cx + ',' + cy;
      let ch = this.chunks.get(key);
      if (ch) return ch;

      const s = hash2D(cx, cy, this.seed);
      const rng = mulberry32(s);
      const ox = cx * this.chunkSize;
      const oy = cy * this.chunkSize;

      const roadRects = [];
      const buildings = [];
      const circles = [];
      const seaCircles = [];
      const parks = [];
      const sidewalks = [];
      const overpasses = [];
      const garages = [];
      const harbors = [];
      const railroads = [];
      const streetlights = [];
      const utilityPoles = [];
      const pylons = [];
      const fences = [];
      const parkingLots = [];
      const parkedCars = [];
      const dirtPatches = [];
      const props = [];
      const waters = [];
      const waterBlockers = [];
      const landBlockers = [];

      // ---- INFINITE OPEN OCEAN CHUNKS (cx >= 3) ----
      if (cx >= 3) {
        waters.push({ x: ox, y: oy, w: this.chunkSize, h: this.chunkSize, isOcean: true });
        const oceanRoll = rng();
        const isHarborApproach = cx === 3 && (cy & 1) === 0;
        if (!isHarborApproach && oceanRoll < 0.34) {
          seaCircles.push({ x: ox + 170 + rng() * 220, y: oy + 170 + rng() * 220, r: 22, kind: 'buoy' });
        } else if (!isHarborApproach && oceanRoll < 0.54) {
          seaCircles.push({ x: ox + 190 + rng() * 180, y: oy + 190 + rng() * 180, r: 44 + rng() * 14, kind: 'rock' });
        }
        ch = { cx, cy, roadRects, buildings, circles, seaCircles, parks, sidewalks, overpasses, garages, harbors, railroads, streetlights, utilityPoles, pylons, fences, parkingLots, parkedCars, dirtPatches, props, waters, waterBlockers, landBlockers };
        this.chunks.set(key, ch);
        if (this.chunks.size > 160) this.chunks.delete(this.chunks.keys().next().value);
        return ch;
      }

      // ---- INFINITE DETAILED DUSK-NOIR CITY CHUNKS (cx <= 2) ----
      const isRailCol = cx === 0;
      const isCoastChunk = cx === 2;
      const bx = ox + this.roadW + (isRailCol ? 54 : 0);
      const by = oy + this.roadW;
      const bs = this.blockSize - (isRailCol ? 54 : 0) - (isCoastChunk ? 40 : 0);

      roadRects.push({ x: ox, y: oy, w: this.roadW, h: this.chunkSize, orient: 'v', cx: ox + this.roadW * 0.5 });
      roadRects.push({
        x: ox,
        y: oy,
        w: isCoastChunk ? this.chunkSize - 24 : this.chunkSize,
        h: this.roadW,
        orient: 'h',
        cy: oy + this.roadW * 0.5
      });

      // Continuous Double-Track Railroad + Utility Poles running N-S strictly on sidewalk beside road!
      if (isRailCol) {
        const rx = ox + this.roadW + 24;
        const px = ox + this.roadW + 10;
        railroads.push({ x1: rx, y1: oy, x2: rx, y2: oy + this.chunkSize, double: true });
        const y1 = oy + this.roadW + 28;
        const y2 = oy + this.chunkSize - 36;
        utilityPoles.push({ x: px, y: y1, prev: { x: px, y: oy - 36 }, hasTransformer: (cy & 1) === 0 });
        utilityPoles.push({ x: px, y: y2, prev: { x: px, y: y1 }, hasTransformer: false });
      }

      // Organic dusk dirt blotches & scrub tufts
      for (let d = 0; d < 2; d++) {
        dirtPatches.push({ x: bx + rng() * bs, y: by + rng() * this.blockSize, rx: 24 + rng() * 38, ry: 14 + rng() * 24, rot: rng() * Math.PI, kind: d === 0 ? 'scrub' : 'dirt' });
      }

      const isOrigin = cx === 0 && cy === 0;
      const ctxOut = { buildings, circles, parks, sidewalks, streetlights, parkingLots, parkedCars, fences, props };
      const roll = isOrigin ? 0.1 : rng();
      const contColors = ['#b83b3b', '#2e5c94', '#c2792b', '#2d7a5e'];

      if (isOrigin || (cx === -1 && cy === 0) || roll < 0.24) {
        // Retro Roadside Diner / Gas Station + Hard-Edged Streetlamp Pool + Parked Vintage Cars!
        addRoadsideDinerBlock(bx, by, bs, this.blockSize, rng, this.theme, ctxOut);
      } else if (roll < 0.36) {
        parks.push({ x: bx, y: by, w: bs, h: this.blockSize, kind: 'park' });
        circles.push({ x: bx + bs / 2, y: by + this.blockSize / 2, r: 42, kind: 'fountain' });
        circles.push({ x: bx + 46, y: by + 46, r: 24, kind: isCoastChunk ? 'palm' : 'pine' });
        circles.push({ x: bx + bs - 46, y: by + this.blockSize - 46, r: 24, kind: isCoastChunk ? 'palm' : 'pine' });
        streetlights.push({ x: bx + 32, y: by + this.blockSize - 32, r: 90, height: 70 });
      } else if (roll < 0.48) {
        parks.push({ x: bx, y: by, w: bs, h: this.blockSize, kind: 'plaza' });
        circles.push({ x: bx + 84, y: by + 92, r: 42, kind: 'silo' });
        circles.push({ x: bx + bs - 84, y: by + this.blockSize - 92, r: 42, kind: 'silo' });
        pylons.push({ x: bx + bs * 0.5, y: by + this.blockSize * 0.5, kind: 'pylon' });
      } else if (roll < 0.62) {
        sidewalks.push({ x: bx, y: by, w: bs, h: this.blockSize });
        buildings.push(makeBuilding(bx + 18, by + 24, bs - 36, 78, 22, 'container', rng, this.theme, { kind: 'container', color: contColors[Math.floor(rng() * 4)] }));
        buildings.push(makeBuilding(bx + 18, by + this.blockSize - 102, bs - 36, 78, 22, 'container', rng, this.theme, { kind: 'container', color: contColors[Math.floor(rng() * 4)] }));
        streetlights.push({ x: bx + 16, y: by + this.blockSize * 0.5, r: 90, height: 70 });
        addPropsAlongBox(bx, by, bs, this.blockSize, rng, props, 2);
      } else {
        sidewalks.push({ x: bx, y: by, w: bs, h: this.blockSize });
        const tall = rng() > 0.45;
        buildings.push(
          makeBuilding(
            bx + 16,
            by + 16,
            bs - 32,
            this.blockSize - 32,
            tall ? 58 + rng() * 24 : 36 + rng() * 18,
            tall ? 'vents' : 'skylight',
            rng,
            this.theme,
            isCoastChunk ? { arch: 'resort', color: '#f0e4d2' } : null
          )
        );
        if ((cx + cy) % 2 === 0) streetlights.push({ x: bx + 8, y: by + this.blockSize - 8, r: 94, height: 74 });
        addPropsAlongBox(bx, by, bs, this.blockSize, rng, props, 2);
      }

      // Coastal Harbors (Liman) & Seawall along East Coastline (x = coastX)!
      if (isCoastChunk) {
        const hasHarbor = (cy & 1) === 0;
        if (hasHarbor) {
          harbors.push(makeHarbor(this.coastX, oy + this.roadW * 0.5, 'e'));
          waterBlockers.push({ x: this.coastX - 4, y: oy, w: 30, h: 20 });
          waterBlockers.push({ x: this.coastX - 4, y: oy + 170, w: 30, h: this.chunkSize - 170 });
          landBlockers.push({ x: this.coastX - 28, y: oy, w: 30, h: 20 });
          landBlockers.push({ x: this.coastX - 28, y: oy + 170, w: 30, h: this.chunkSize - 170 });
        } else {
          waterBlockers.push({ x: this.coastX - 4, y: oy, w: 30, h: this.chunkSize });
          landBlockers.push({ x: this.coastX - 28, y: oy, w: 30, h: this.chunkSize });
        }
      }

      // Drive-Through Garages (guaranteed right ahead in (0, 0), plus procedural across city!)
      const spawnGarage = isOrigin || (!isCoastChunk && ((Math.abs(cx * 11 + cy * 17) % 5) === 2));
      if (spawnGarage) {
        if (isOrigin || (cx + cy) % 2 === 0) {
          garages.push({ x: bx + 65, y: oy + 4, w: 156, h: this.roadW - 8, orient: 'h' });
        } else {
          garages.push({ x: ox + 4, y: by + 85, w: this.roadW - 8, h: 156, orient: 'v' });
        }
      } else if (!isOrigin && ((cx * 7 + cy * 13) & 3) === 0) {
        if ((cx + cy) % 2 === 0 && !isCoastChunk) {
          overpasses.push({ x: bx + bs * 0.5 - 120, y: oy - 6, w: 240, h: this.roadW + 12, orient: 'h' });
        } else {
          overpasses.push({ x: ox - 6, y: by + this.blockSize * 0.5 - 120, w: this.roadW + 12, h: 240, orient: 'v' });
        }
      }

      ch = { cx, cy, roadRects, buildings, circles, seaCircles, parks, sidewalks, overpasses, garages, harbors, railroads, streetlights, utilityPoles, pylons, fences, parkingLots, parkedCars, dirtPatches, props, waters, waterBlockers, landBlockers };
      this.chunks.set(key, ch);
      if (this.chunks.size > 160) this.chunks.delete(this.chunks.keys().next().value);
      return ch;
    }

    _chunkRange(minX, maxX, minY, maxY) {
      return {
        cMinX: Math.floor(minX / this.chunkSize),
        cMaxX: Math.floor(maxX / this.chunkSize),
        cMinY: Math.floor(minY / this.chunkSize),
        cMaxY: Math.floor(maxY / this.chunkSize)
      };
    }

    getGarageAt(x, y) {
      const r = this._chunkRange(x - 160, x + 160, y - 160, y + 160);
      for (let cy = r.cMinY; cy <= r.cMaxY; cy++) {
        for (let cx = r.cMinX; cx <= r.cMaxX; cx++) {
          const ch = this._getChunk(cx, cy);
          for (let i = 0; i < ch.garages.length; i++) {
            if (TK.pointInRect(x, y, ch.garages[i])) return ch.garages[i];
          }
        }
      }
      return null;
    }

    getHarborAt(x, y, pad) {
      const p = pad || 0;
      const r = this._chunkRange(x - 180, x + 180, y - 180, y + 180);
      for (let cy = r.cMinY; cy <= r.cMaxY; cy++) {
        for (let cx = r.cMinX; cx <= r.cMaxX; cx++) {
          const ch = this._getChunk(cx, cy);
          for (let i = 0; i < ch.harbors.length; i++) {
            const h = ch.harbors[i];
            if (x >= h.x - p && x <= h.x + h.w + p && y >= h.y - p && y <= h.y + h.h + p) return h;
          }
        }
      }
      return null;
    }

    getVisibleGeometry(viewBounds) {
      const r = this._chunkRange(viewBounds.minX - 240, viewBounds.maxX + 240, viewBounds.minY - 240, viewBounds.maxY + 240);
      const roadRects = [], buildings = [], circles = [], seaCircles = [], parks = [], sidewalks = [], overpasses = [], garages = [], harbors = [];
      const railroads = [], streetlights = [], utilityPoles = [], pylons = [], fences = [], parkingLots = [], parkedCars = [], dirtPatches = [], props = [], waters = [];
      const vRoads = [], hRoads = [];

      for (let cx = r.cMinX; cx <= Math.min(2, r.cMaxX); cx++) vRoads.push(cx * this.chunkSize + this.roadW * 0.5);
      for (let cy = r.cMinY; cy <= r.cMaxY; cy++) hRoads.push(cy * this.chunkSize + this.roadW * 0.5);

      for (let cy = r.cMinY; cy <= r.cMaxY; cy++) {
        for (let cx = r.cMinX; cx <= r.cMaxX; cx++) {
          const ch = this._getChunk(cx, cy);
          for (let i = 0; i < ch.roadRects.length; i++) roadRects.push(ch.roadRects[i]);
          for (let i = 0; i < ch.buildings.length; i++) buildings.push(ch.buildings[i]);
          for (let i = 0; i < ch.circles.length; i++) circles.push(ch.circles[i]);
          for (let i = 0; i < ch.seaCircles.length; i++) seaCircles.push(ch.seaCircles[i]);
          for (let i = 0; i < ch.parks.length; i++) parks.push(ch.parks[i]);
          for (let i = 0; i < ch.sidewalks.length; i++) sidewalks.push(ch.sidewalks[i]);
          for (let i = 0; i < ch.overpasses.length; i++) overpasses.push(ch.overpasses[i]);
          for (let i = 0; i < ch.garages.length; i++) garages.push(ch.garages[i]);
          for (let i = 0; i < ch.harbors.length; i++) harbors.push(ch.harbors[i]);
          for (let i = 0; i < ch.railroads.length; i++) railroads.push(ch.railroads[i]);
          for (let i = 0; i < ch.streetlights.length; i++) streetlights.push(ch.streetlights[i]);
          for (let i = 0; i < ch.utilityPoles.length; i++) utilityPoles.push(ch.utilityPoles[i]);
          for (let i = 0; i < ch.pylons.length; i++) pylons.push(ch.pylons[i]);
          for (let i = 0; i < ch.fences.length; i++) fences.push(ch.fences[i]);
          for (let i = 0; i < ch.parkingLots.length; i++) parkingLots.push(ch.parkingLots[i]);
          for (let i = 0; i < ch.parkedCars.length; i++) parkedCars.push(ch.parkedCars[i]);
          for (let i = 0; i < ch.dirtPatches.length; i++) dirtPatches.push(ch.dirtPatches[i]);
          for (let i = 0; i < ch.props.length; i++) props.push(ch.props[i]);
          for (let i = 0; i < ch.waters.length; i++) waters.push(ch.waters[i]);
        }
      }

      return {
        terrain: this.terrain, landMasses: [], iceZones: [], roadRects, bridges: [], waters, kerbs: [], finishLines: [],
        buildings, circles, seaCircles, parks, sidewalks, overpasses, garages, harbors,
        railroads, streetlights, utilityPoles, pylons, fences, parkingLots, parkedCars, dirtPatches,
        props, vRoads, hRoads, coastX: this.coastX
      };
    }

    queryObstaclesNear(x, y, radius, isBoat, allowHarborEntry) {
      const rad = radius || 130;
      const r = this._chunkRange(x - rad, x + rad, y - rad, y + rad);
      const rects = [];
      const circles = [];
      for (let cy = r.cMinY; cy <= r.cMaxY; cy++) {
        for (let cx = r.cMinX; cx <= r.cMaxX; cx++) {
          const ch = this._getChunk(cx, cy);
          if (isBoat) {
            for (let i = 0; i < ch.landBlockers.length; i++) {
              const lb = ch.landBlockers[i];
              if (x + rad >= lb.x && x - rad <= lb.x + lb.w && y + rad >= lb.y && y - rad <= lb.y + lb.h) rects.push(lb);
            }
            if (!allowHarborEntry) {
              for (let i = 0; i < ch.harbors.length; i++) {
                const h = ch.harbors[i];
                if (x + rad >= h.x && x - rad <= h.x + h.w && y + rad >= h.y && y - rad <= h.y + h.h) rects.push(h);
              }
            }
            for (let i = 0; i < ch.seaCircles.length; i++) {
              const c = ch.seaCircles[i];
              if (TK.distSq(x, y, c.x, c.y) <= (rad + c.r) * (rad + c.r)) circles.push(c);
            }
          } else {
            for (let i = 0; i < ch.buildings.length; i++) {
              const b = ch.buildings[i];
              if (x + rad >= b.x && x - rad <= b.x + b.w && y + rad >= b.y && y - rad <= b.y + b.h) rects.push(b);
            }
            for (let i = 0; i < ch.waterBlockers.length; i++) {
              const wb = ch.waterBlockers[i];
              if (x + rad >= wb.x && x - rad <= wb.x + wb.w && y + rad >= wb.y && y - rad <= wb.y + wb.h) rects.push(wb);
            }
            if (!allowHarborEntry) {
              for (let i = 0; i < ch.harbors.length; i++) {
                const h = ch.harbors[i];
                if (x + rad >= h.x && x - rad <= h.x + h.w && y + rad >= h.y && y - rad <= h.y + h.h) rects.push(h);
              }
            }
            for (let i = 0; i < ch.circles.length; i++) {
              const c = ch.circles[i];
              if (TK.distSq(x, y, c.x, c.y) <= (rad + c.r) * (rad + c.r)) circles.push(c);
            }
            for (let i = 0; i < ch.parkedCars.length; i++) {
              const pc = ch.parkedCars[i];
              if (TK.distSq(x, y, pc.x, pc.y) <= (rad + pc.r) * (rad + pc.r)) circles.push(pc);
            }
          }
        }
      }
      return { rects, circles };
    }

    queryBuildingsNear(x, y, radius) {
      return this.queryObstaclesNear(x, y, radius, false, false).rects;
    }

    isPointInCover(x, y) {
      const r = this._chunkRange(x - 160, x + 160, y - 160, y + 160);
      for (let cy = r.cMinY; cy <= r.cMaxY; cy++) {
        for (let cx = r.cMinX; cx <= r.cMaxX; cx++) {
          const ch = this._getChunk(cx, cy);
          for (let i = 0; i < ch.overpasses.length; i++) if (TK.pointInRect(x, y, ch.overpasses[i])) return true;
          for (let i = 0; i < ch.garages.length; i++) if (TK.pointInRect(x, y, ch.garages[i])) return true;
        }
      }
      return false;
    }

    isPointOnIce() { return false; }

    getPropsNear(x, y, radius) {
      const rad = radius || 400;
      const r = this._chunkRange(x - rad, x + rad, y - rad, y + rad);
      const res = [];
      for (let cy = r.cMinY; cy <= r.cMaxY; cy++) {
        for (let cx = r.cMinX; cx <= r.cMaxX; cx++) {
          const ch = this._getChunk(cx, cy);
          for (let i = 0; i < ch.props.length; i++) res.push(ch.props[i]);
        }
      }
      return res;
    }

    getSpawnPointNear(px, py, minDist, maxDist) {
      const pcx = Math.min(2, Math.floor(px / this.chunkSize));
      const pcy = Math.floor(py / this.chunkSize);
      const candidates = [];
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          const cx = pcx + dx;
          if (cx > 2) continue;
          const ix = cx * this.chunkSize + this.roadW * 0.5;
          const iy = (pcy + dy) * this.chunkSize + this.roadW * 0.5;
          const d = TK.dist(px, py, ix, iy);
          if (d >= minDist && d <= maxDist) candidates.push({ x: ix, y: iy });
        }
      }
      if (candidates.length > 0) return candidates[Math.floor(Math.random() * candidates.length)];
      return { x: Math.min(2, pcx) * this.chunkSize + this.roadW * 0.5, y: (pcy + 1) * this.chunkSize + this.roadW * 0.5 };
    }

    getWaterSpawnPointNear(px, py, minDist, maxDist) {
      for (let attempt = 0; attempt < 16; attempt++) {
        const a = Math.random() * Math.PI * 2;
        const d = TK.rand(minDist || 460, maxDist || 820);
        const wx = Math.max(this.coastX + 120, px + Math.cos(a) * d);
        const wy = py + Math.sin(a) * d;
        const obs = this.queryObstaclesNear(wx, wy, 48, true, false);
        if (obs.rects.length === 0 && obs.circles.length === 0) return { x: wx, y: wy };
      }
      return { x: Math.max(this.coastX + 260, px + 480), y: py + TK.rand(-320, 320) };
    }

    getPowerUpSpot(px, py, existing, isBoat) {
      const pt = isBoat
        ? this.getWaterSpawnPointNear(px, py, 300, 820)
        : this.getSpawnPointNear(px, py, 320, 920);
      if (!pt) return null;
      for (const ex of existing) {
        if (TK.dist(pt.x, pt.y, ex.x, ex.y) < 220) return null;
      }
      return pt;
    }
  }

  TK.InfiniteWorld = InfiniteWorld;
})();
