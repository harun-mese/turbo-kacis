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
    const b = {
      x,
      y,
      w,
      h,
      height,
      roofStyle: roofStyle || 'vents',
      kind: (extra && extra.kind) || 'building', // 'building' | 'container' | 'mesa' | 'lodge'
      customColor: (extra && extra.color) || null,
      colorIndex: Math.floor(rng() * 5),
      neonIndex: Math.floor(rng() * 4),
      roofColor: (extra && extra.color) || theme.buildingRoofs[Math.floor(rng() * theme.buildingRoofs.length)],
      sideColor: theme.buildingSide,
      neon: theme.neonTrim ? theme.neonTrim[Math.floor(rng() * theme.neonTrim.length)] : null
    };
    return b;
  }

  function applyThemeToBuilding(b, theme) {
    if (!b.customColor) {
      b.roofColor = theme.buildingRoofs[b.colorIndex % theme.buildingRoofs.length];
    }
    b.sideColor = theme.buildingSide;
    b.neon = theme.neonTrim ? theme.neonTrim[b.neonIndex % theme.neonTrim.length] : null;
  }

  // =========================================================
  // 6 COMPLETELY DISTINCT HAND-CRAFTED MAPS
  // Each map has its own terrain, road strips, water/bridges, circles & landmarks!
  // =========================================================
  TK.LEVELS = [
    {
      id: 1,
      name: 'ŞEHİR',
      layout: 'city',
      defaultTheme: 'downtown',
      terrain: 'concrete',
      seed: 101,
      width: 2400,
      height: 2400,
      maxPoliceCars: 4,
      initialPolice: ['patrol', 'patrol'],
      policePool: ['patrol'],
      spawnInterval: 6.4,
      heliCount: 1,
      heliAggression: 0.78,
      heliHazardType: 'spikes',
      parTime: 55
    },
    {
      id: 2,
      name: 'ADALAR',
      layout: 'islands',
      defaultTheme: 'downtown',
      terrain: 'grass',
      seed: 202,
      width: 2640,
      height: 2200,
      maxPoliceCars: 5,
      initialPolice: ['patrol', 'patrol', 'interceptor'],
      policePool: ['patrol', 'patrol', 'interceptor'],
      spawnInterval: 5.7,
      heliCount: 1,
      heliAggression: 0.9,
      heliHazardType: 'spikes',
      parTime: 65
    },
    {
      id: 3,
      name: 'YARIŞ PİSTİ',
      layout: 'raceway',
      defaultTheme: 'neon_night',
      terrain: 'grass',
      seed: 303,
      width: 2600,
      height: 2240,
      maxPoliceCars: 6,
      initialPolice: ['patrol', 'interceptor', 'interceptor'],
      policePool: ['patrol', 'interceptor', 'interceptor'],
      spawnInterval: 5.1,
      heliCount: 2,
      heliAggression: 0.96,
      heliHazardType: 'emp',
      parTime: 68
    },
    {
      id: 4,
      name: 'LİMAN',
      layout: 'harbor',
      defaultTheme: 'ink',
      terrain: 'concrete',
      seed: 404,
      width: 2560,
      height: 2140,
      maxPoliceCars: 6,
      initialPolice: ['patrol', 'interceptor', 'swat'],
      policePool: ['patrol', 'interceptor', 'swat'],
      spawnInterval: 4.9,
      heliCount: 2,
      heliAggression: 1.05,
      heliHazardType: 'emp',
      parTime: 74
    },
    {
      id: 5,
      name: 'ÇÖL KANYONU',
      layout: 'canyon',
      defaultTheme: 'canyon',
      terrain: 'sand',
      seed: 505,
      width: 2700,
      height: 2320,
      maxPoliceCars: 7,
      initialPolice: ['interceptor', 'interceptor', 'swat', 'patrol'],
      policePool: ['patrol', 'interceptor', 'interceptor', 'swat'],
      spawnInterval: 4.6,
      heliCount: 2,
      heliAggression: 1.12,
      heliHazardType: 'emp',
      parTime: 82
    },
    {
      id: 6,
      name: 'ORMAN',
      layout: 'forest',
      defaultTheme: 'red_alert',
      terrain: 'grass',
      seed: 606,
      width: 2640,
      height: 2520,
      maxPoliceCars: 8,
      initialPolice: ['interceptor', 'interceptor', 'swat', 'patrol'],
      policePool: ['interceptor', 'interceptor', 'swat', 'patrol'],
      spawnInterval: 4.1,
      heliCount: 3,
      heliAggression: 1.24,
      heliHazardType: 'emp',
      parTime: 92
    }
  ];

  // Unified map interface wrapper for bounded maps
  function wrapBoundedMap(data) {
    data.infinite = false;
    data.circles = data.circles || [];
    data.waters = data.waters || [];
    data.waterBlockers = data.waterBlockers || [];
    data.roadRects = data.roadRects || [];
    data.bridges = data.bridges || [];
    data.kerbs = data.kerbs || [];
    data.decorZones = data.decorZones || [];

    data.setTheme = function (theme) {
      this.theme = theme;
      for (let i = 0; i < this.buildings.length; i++) {
        applyThemeToBuilding(this.buildings[i], theme);
      }
    };

    data.getVisibleGeometry = function () {
      return {
        terrain: this.terrain || 'concrete',
        roadRects: this.roadRects,
        bridges: this.bridges,
        waters: this.waters,
        kerbs: this.kerbs,
        decorZones: this.decorZones,
        buildings: this.buildings,
        circles: this.circles,
        parks: this.parks,
        sidewalks: this.sidewalks,
        overpasses: this.overpasses,
        props: this.props,
        vRoads: this.vRoads,
        hRoads: this.hRoads
      };
    };

    data.queryObstaclesNear = function (x, y, radius) {
      const r = radius || 130;
      const rects = [];
      const circles = [];

      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        if (x + r >= b.x && x - r <= b.x + b.w && y + r >= b.y && y - r <= b.y + b.h) {
          rects.push(b);
        }
      }
      for (let i = 0; i < this.waterBlockers.length; i++) {
        const wb = this.waterBlockers[i];
        if (x + r >= wb.x && x - r <= wb.x + wb.w && y + r >= wb.y && y - r <= wb.y + wb.h) {
          rects.push(wb);
        }
      }
      for (let i = 0; i < this.circles.length; i++) {
        const c = this.circles[i];
        if (TK.distSq(x, y, c.x, c.y) <= (r + c.r) * (r + c.r)) {
          circles.push(c);
        }
      }
      return { rects, circles };
    };

    // Back-compat alias
    data.queryBuildingsNear = function (x, y, radius) {
      return this.queryObstaclesNear(x, y, radius).rects;
    };

    data.isPointInCover = function (x, y) {
      for (let i = 0; i < this.overpasses.length; i++) {
        if (TK.pointInRect(x, y, this.overpasses[i])) return true;
      }
      return false;
    };

    data.getPropsNear = function () {
      return this.props;
    };

    data.getSpawnPointNear = function (px, py, minDist, maxDist) {
      const candidates = this.intersections.filter((pt) => {
        const d = TK.dist(pt.x, pt.y, px, py);
        return d >= minDist && d <= maxDist;
      });
      const pool = candidates.length > 0 ? candidates : this.intersections;
      return pool[Math.floor(Math.random() * pool.length)];
    };

    data.getPowerUpSpot = function (px, py, existing) {
      const spots = this.powerupSpots || this.intersections;
      for (let attempt = 0; attempt < 12; attempt++) {
        const pt = spots[Math.floor(Math.random() * spots.length)];
        if (TK.dist(pt.x, pt.y, px, py) < 220) continue;
        let ok = true;
        for (const ex of existing) {
          if (TK.dist(pt.x, pt.y, ex.x, ex.y) < 180) {
            ok = false;
            break;
          }
        }
        if (ok) return { x: pt.x, y: pt.y };
      }
      return null;
    };

    return data;
  }

  function addRoadGridRects(roadRects, vRoads, hRoads, roadW, width, height) {
    const hw = roadW / 2;
    for (const vx of vRoads) {
      roadRects.push({ x: vx - hw, y: 0, w: roadW, h: height, orient: 'v', cx: vx });
    }
    for (const hy of hRoads) {
      roadRects.push({ x: 0, y: hy - hw, w: width, h: roadW, orient: 'h', cy: hy });
    }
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

  // =========================================================
  // MAP 1: ŞEHİR — Real Urban Boulevards, Central Roundabout Park & L-Blocks
  // =========================================================
  function buildCityMap(cfg, theme, rng) {
    const W = cfg.width;
    const H = cfg.height;
    const roadW = 186;
    const vRoads = [120, 660, 1200, 1740, W - 120];
    const hRoads = [120, 660, 1200, 1740, H - 120];

    const roadRects = [];
    addRoadGridRects(roadRects, vRoads, hRoads, roadW, W, H);

    const buildings = [];
    const circles = [];
    const parks = [];
    const sidewalks = [];
    const overpasses = [];
    const props = [];

    // Huge Central Roundabout Plaza at (1200, 1200) with circular fountain monument!
    parks.push({ x: 980, y: 980, w: 440, h: 440, kind: 'plaza' });
    circles.push({ x: 1200, y: 1200, r: 72, kind: 'fountain' });

    // Fill the 16 city blocks around the avenues with varied shapes
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const bx = vRoads[c] + roadW / 2;
        const by = hRoads[r] + roadW / 2;
        const bw = vRoads[c + 1] - vRoads[c] - roadW;
        const bh = hRoads[r + 1] - hRoads[r] - roadW;

        // Keep center 4 inner corners trimmed cleanly around the big roundabout plaza
        if ((r === 1 || r === 2) && (c === 1 || c === 2)) {
          const sx = c === 1 ? bx : bx + 110;
          const sy = r === 1 ? by : by + 110;
          const sw = bw - 110;
          const sh = bh - 110;
          sidewalks.push({ x: sx, y: sy, w: sw, h: sh });
          buildings.push(makeBuilding(sx + 16, sy + 16, sw - 32, sh - 32, 56, 'helipad', rng, theme));
          continue;
        }

        // Lush city parks on two opposite blocks
        if ((r === 0 && c === 2) || (r === 3 && c === 1)) {
          parks.push({ x: bx, y: by, w: bw, h: bh, kind: 'park' });
          circles.push({ x: bx + 60, y: by + 60, r: 24, kind: 'tree' });
          circles.push({ x: bx + bw - 60, y: by + 60, r: 24, kind: 'tree' });
          circles.push({ x: bx + 60, y: by + bh - 60, r: 24, kind: 'tree' });
          circles.push({ x: bx + bw - 60, y: by + bh - 60, r: 24, kind: 'tree' });
          continue;
        }

        sidewalks.push({ x: bx, y: by, w: bw, h: bh });
        const pad = 16;
        const pattern = (r + c) % 3;
        if (pattern === 0) {
          // Twin towers with alley shortcut
          const sw = (bw - pad * 2 - 64) / 2;
          buildings.push(makeBuilding(bx + pad, by + pad, sw, bh - pad * 2, 46, 'skylight', rng, theme));
          buildings.push(makeBuilding(bx + pad + sw + 64, by + pad, sw, bh - pad * 2, 34, 'vents', rng, theme));
        } else if (pattern === 1) {
          // L-shaped city block with courtyard
          buildings.push(makeBuilding(bx + pad, by + pad, bw - pad * 2, 126, 42, 'vents', rng, theme));
          buildings.push(makeBuilding(bx + pad, by + bh - 140, 146, 124, 52, 'helipad', rng, theme));
        } else {
          buildings.push(makeBuilding(bx + pad, by + pad, bw - pad * 2, bh - pad * 2, 38 + rng() * 24, 'skylight', rng, theme));
        }
        addPropsAlongBox(bx, by, bw, bh, rng, props, 2);
      }
    }

    // 4 Elevated Highway Overpasses
    overpasses.push({ x: 300, y: 660 - 100, w: 230, h: 200, orient: 'h' });
    overpasses.push({ x: 1860, y: 660 - 100, w: 230, h: 200, orient: 'h' });
    overpasses.push({ x: 660 - 100, y: 1380, w: 200, h: 230, orient: 'v' });
    overpasses.push({ x: 1740 - 100, y: 1380, w: 200, h: 230, orient: 'v' });

    const intersections = [];
    vRoads.forEach((x) => hRoads.forEach((y) => {
      if (TK.dist(x, y, 1200, 1200) > 130) intersections.push({ x, y });
    }));

    const checkpoints = [
      { id: 1, x: 1740, y: 660, radius: 44, collected: false, pulse: 0 },
      { id: 2, x: 660, y: 1740, radius: 44, collected: false, pulse: 1 },
      { id: 3, x: 1740, y: 1740, radius: 44, collected: false, pulse: 2 }
    ];

    return wrapBoundedMap({
      config: cfg,
      theme,
      terrain: cfg.terrain,
      width: W,
      height: H,
      roadRects,
      buildings,
      circles,
      parks,
      sidewalks,
      overpasses,
      props,
      intersections,
      vRoads,
      hRoads,
      checkpoints,
      playerStart: { x: 660, y: 660, angle: 0 },
      escapeZone: { x: W - 140, y: 1115, w: 120, h: 170 }
    });
  }

  // =========================================================
  // MAP 2: ADALAR — 3 Scenic Islands Separated by Water Channels + Bridges!
  // =========================================================
  function buildIslandsMap(cfg, theme, rng) {
    const W = cfg.width;
    const H = cfg.height;

    const waters = [];
    const waterBlockers = [];
    const bridges = [];
    const roadRects = [];
    const buildings = [];
    const circles = [];
    const parks = [];
    const sidewalks = [];
    const overpasses = [];
    const props = [];

    // Vertical river channel cutting between West Island & East Island (x: 1180..1460)
    // Crossed by 2 wide bridges at y: 390..590 and y: 1560..1760!
    waters.push({ x: 1180, y: 0, w: 280, h: H });
    // Horizontal lagoon cutting East Island into North-East & South-East (x: 1460..W, y: 980..1220)
    // Crossed by 2 wide bridges at x: 1740..1940 and x: 2290..2490!
    waters.push({ x: 1460, y: 980, w: W - 1460, h: 240 });

    // Bridges (visual decks spanning water)
    bridges.push({ x: 1160, y: 390, w: 320, h: 200, orient: 'h' });
    bridges.push({ x: 1160, y: 1560, w: 320, h: 200, orient: 'h' });
    bridges.push({ x: 1740, y: 960, w: 200, h: 280, orient: 'v' });
    bridges.push({ x: 2290, y: 960, w: 200, h: 280, orient: 'v' });

    // Solid water-edge blockers ONLY where there is no bridge (so cars slide safely off seawalls!)
    waterBlockers.push({ x: 1180, y: 0, w: 280, h: 390 });
    waterBlockers.push({ x: 1180, y: 590, w: 280, h: 970 });
    waterBlockers.push({ x: 1180, y: 1760, w: 280, h: H - 1760 });
    waterBlockers.push({ x: 1460, y: 980, w: 280, h: 240 });
    waterBlockers.push({ x: 1940, y: 980, w: 350, h: 240 });
    waterBlockers.push({ x: 2490, y: 980, w: W - 2490, h: 240 });

    // Paved Island Roads connecting smoothly onto every bridge
    const vRoads = [210, 960, 1840, 2390];
    const hRoads = [490, 1660];
    // West Island road loop
    roadRects.push({ x: 120, y: 120, w: 180, h: H - 240, orient: 'v', cx: 210 });
    roadRects.push({ x: 870, y: 120, w: 180, h: H - 240, orient: 'v', cx: 960 });
    roadRects.push({ x: 120, y: 400, w: W - 240, h: 180, orient: 'h', cy: 490 });
    roadRects.push({ x: 120, y: 1570, w: W - 240, h: 180, orient: 'h', cy: 1660 });
    // Extra West Island center cross road
    roadRects.push({ x: 120, y: 1010, w: 930, h: 180, orient: 'h', cy: 1100 });
    // East Islands vertical avenues (crossing the horizontal lagoon bridges!)
    roadRects.push({ x: 1750, y: 120, w: 180, h: H - 240, orient: 'v', cx: 1840 });
    roadRects.push({ x: 2300, y: 120, w: 180, h: H - 240, orient: 'v', cx: 2390 });

    // West Island Buildings & Coastal Park
    sidewalks.push({ x: 350, y: 630, w: 460, h: 330 });
    buildings.push(makeBuilding(372, 652, 185, 286, 48, 'skylight', rng, theme));
    buildings.push(makeBuilding(615, 652, 172, 286, 36, 'vents', rng, theme));
    addPropsAlongBox(350, 630, 460, 330, rng, props, 2);

    parks.push({ x: 350, y: 1240, w: 460, h: 280, kind: 'park' });
    circles.push({ x: 440, y: 1320, r: 26, kind: 'tree' });
    circles.push({ x: 720, y: 1320, r: 26, kind: 'tree' });
    circles.push({ x: 580, y: 1430, r: 34, kind: 'fountain' });

    // West Island North & South resorts
    sidewalks.push({ x: 350, y: 130, w: 460, h: 210 });
    buildings.push(makeBuilding(375, 150, 410, 170, 38, 'vents', rng, theme));
    sidewalks.push({ x: 350, y: 1810, w: 460, h: 220 });
    buildings.push(makeBuilding(375, 1830, 410, 180, 44, 'helipad', rng, theme));

    // North-East Island Marina Towers
    sidewalks.push({ x: 1980, y: 630, w: 270, h: 280 });
    buildings.push(makeBuilding(2000, 650, 230, 240, 56, 'helipad', rng, theme));
    parks.push({ x: 1980, y: 130, w: 270, h: 210, kind: 'park' });
    circles.push({ x: 2115, y: 235, r: 30, kind: 'tree' });

    // South-East Island Industrial & Lighthouse Compound
    sidewalks.push({ x: 1980, y: 1290, w: 270, h: 220 });
    buildings.push(makeBuilding(2000, 1310, 230, 180, 42, 'skylight', rng, theme));
    circles.push({ x: 2115, y: 1920, r: 44, kind: 'silo' });
    circles.push({ x: 1620, y: 1920, r: 36, kind: 'silo' });

    // Covered Bridge Arches / Overpasses for helicopter cover!
    overpasses.push({ x: 1215, y: 390, w: 210, h: 200, orient: 'h' });
    overpasses.push({ x: 1215, y: 1560, w: 210, h: 200, orient: 'h' });
    overpasses.push({ x: 470, y: 1005, w: 230, h: 190, orient: 'h' });
    overpasses.push({ x: 1740, y: 1000, w: 200, h: 200, orient: 'v' });

    const intersections = [
      { x: 210, y: 490 }, { x: 960, y: 490 }, { x: 210, y: 1100 }, { x: 960, y: 1100 },
      { x: 210, y: 1660 }, { x: 960, y: 1660 }, { x: 1840, y: 490 }, { x: 2390, y: 490 },
      { x: 1840, y: 1660 }, { x: 2390, y: 1660 }
    ];

    const checkpoints = [
      { id: 1, x: 1840, y: 490, radius: 44, collected: false, pulse: 0 },
      { id: 2, x: 2390, y: 1660, radius: 44, collected: false, pulse: 1 },
      { id: 3, x: 960, y: 1660, radius: 44, collected: false, pulse: 2 },
      { id: 4, x: 210, y: 1100, radius: 44, collected: false, pulse: 3 }
    ];

    return wrapBoundedMap({
      config: cfg,
      theme,
      terrain: cfg.terrain,
      width: W,
      height: H,
      waters,
      waterBlockers,
      bridges,
      roadRects,
      buildings,
      circles,
      parks,
      sidewalks,
      overpasses,
      props,
      intersections,
      vRoads: [],
      hRoads: [],
      checkpoints,
      playerStart: { x: 210, y: 490, angle: 0 },
      escapeZone: { x: 2310, y: 120, w: 160, h: 130 }
    });
  }

  // =========================================================
  // MAP 3: YARIŞ PİSTİ — Grand High-Speed Oval + Inner Figure-8 + Red/White Kerbs!
  // =========================================================
  function buildRacewayMap(cfg, theme, rng) {
    const W = cfg.width;
    const H = cfg.height;
    const cx = W / 2;
    const cy = H / 2;

    const roadRects = [];
    const kerbs = [];
    const buildings = [];
    const circles = [];
    const parks = [];
    const sidewalks = [];
    const overpasses = [];
    const props = [];

    // Wide outer racing circuit (240px wide!)
    const trackW = 240;
    const pad = 120;
    roadRects.push({ x: pad, y: pad, w: W - pad * 2, h: trackW, orient: 'h', cy: pad + trackW / 2 });
    roadRects.push({ x: pad, y: H - pad - trackW, w: W - pad * 2, h: trackW, orient: 'h', cy: H - pad - trackW / 2 });
    roadRects.push({ x: pad, y: pad, w: trackW, h: H - pad * 2, orient: 'v', cx: pad + trackW / 2 });
    roadRects.push({ x: W - pad - trackW, y: pad, w: trackW, h: H - pad * 2, orient: 'v', cx: W - pad - trackW / 2 });

    // Inner Figure-8 Cross Speedway & Pit Lane
    roadRects.push({ x: pad, y: cy - 105, w: W - pad * 2, h: 210, orient: 'h', cy });
    roadRects.push({ x: cx - 105, y: pad, w: 210, h: H - pad * 2, orient: 'v', cx });

    // Red-and-white racing curbs (kerbs) framing the infield corners!
    const infields = [
      { x: pad + trackW, y: pad + trackW, w: cx - 105 - (pad + trackW), h: cy - 105 - (pad + trackW) },
      { x: cx + 105, y: pad + trackW, w: W - pad - trackW - (cx + 105), h: cy - 105 - (pad + trackW) },
      { x: pad + trackW, y: cy + 105, w: cx - 105 - (pad + trackW), h: H - pad - trackW - (cy + 105) },
      { x: cx + 105, y: cy + 105, w: W - pad - trackW - (cx + 105), h: H - pad - trackW - (cy + 105) }
    ];

    infields.forEach((inf, idx) => {
      kerbs.push({ x: inf.x, y: inf.y, w: inf.w, h: inf.h });
      // Grandstands, Pit Garages & Circular Tire Barriers inside the 4 race quadrants!
      if (idx === 0 || idx === 3) {
        // Grandstand + Pit building with open drift chicane around circular tire stacks
        buildings.push(makeBuilding(inf.x + 56, inf.y + 56, inf.w - 112, 165, 36, 'skylight', rng, theme));
        circles.push({ x: inf.x + 120, y: inf.y + inf.h - 110, r: 44, kind: 'tires' });
        circles.push({ x: inf.x + inf.w - 120, y: inf.y + inf.h - 110, r: 44, kind: 'tires' });
      } else {
        // Open infield rally drift arena with circular hairpin apex pylons & control tower
        parks.push({ x: inf.x + 16, y: inf.y + 16, w: inf.w - 32, h: inf.h - 32, kind: 'plaza' });
        buildings.push(makeBuilding(inf.x + inf.w / 2 - 75, inf.y + inf.h / 2 - 75, 150, 150, 62, 'helipad', rng, theme));
        circles.push({ x: inf.x + 90, y: inf.y + 90, r: 32, kind: 'tires' });
        circles.push({ x: inf.x + inf.w - 90, y: inf.y + inf.h - 90, r: 32, kind: 'tires' });
      }
      addPropsAlongBox(inf.x, inf.y, inf.w, inf.h, rng, props, 3);
    });

    // Sponsor Gantry Bridges (helicopter cover across main straights!)
    overpasses.push({ x: cx - 120, y: pad - 10, w: 240, h: trackW + 20, orient: 'h' });
    overpasses.push({ x: cx - 120, y: H - pad - trackW - 10, w: 240, h: trackW + 20, orient: 'h' });
    overpasses.push({ x: 560, y: cy - 115, w: 240, h: 230, orient: 'h' });
    overpasses.push({ x: W - 800, y: cy - 115, w: 240, h: 230, orient: 'h' });

    const intersections = [
      { x: pad + 120, y: pad + 120 }, { x: cx, y: pad + 120 }, { x: W - pad - 120, y: pad + 120 },
      { x: pad + 120, y: cy }, { x: cx, y: cy }, { x: W - pad - 120, y: cy },
      { x: pad + 120, y: H - pad - 120 }, { x: cx, y: H - pad - 120 }, { x: W - pad - 120, y: H - pad - 120 }
    ];

    const checkpoints = [
      { id: 1, x: W - pad - 120, y: pad + 120, radius: 46, collected: false, pulse: 0 },
      { id: 2, x: cx, y: cy, radius: 48, collected: false, pulse: 1 },
      { id: 3, x: W - pad - 120, y: H - pad - 120, radius: 46, collected: false, pulse: 2 },
      { id: 4, x: pad + 120, y: H - pad - 120, radius: 46, collected: false, pulse: 3 }
    ];

    return wrapBoundedMap({
      config: cfg,
      theme,
      terrain: cfg.terrain,
      width: W,
      height: H,
      roadRects,
      kerbs,
      buildings,
      circles,
      parks,
      sidewalks,
      overpasses,
      props,
      intersections,
      vRoads: [],
      hRoads: [],
      checkpoints,
      playerStart: { x: pad + 120, y: pad + 120, angle: 0 },
      escapeZone: { x: W - 140, y: cy - 90, w: 120, h: 180 }
    });
  }

  // =========================================================
  // MAP 4: LİMAN — Waterfront Pier, Colorful Shipping Containers & Circular Oil Silos!
  // =========================================================
  function buildHarborMap(cfg, theme, rng) {
    const W = cfg.width;
    const H = cfg.height;

    const waters = [{ x: 0, y: 0, w: W, h: 250 }]; // North harbor ocean & docks!
    const waterBlockers = [{ x: 0, y: 0, w: W, h: 250 }];
    const roadRects = [];
    const buildings = [];
    const circles = [];
    const parks = [];
    const sidewalks = [];
    const overpasses = [];
    const props = [];

    // Docked Cargo Ship silhouette floating in the harbor water (pure visual landmark!)
    buildings.push(makeBuilding(380, 52, 520, 130, 28, 'ship', rng, theme, { kind: 'container', color: '#b91c1c' }));
    buildings.push(makeBuilding(1480, 58, 560, 126, 28, 'ship', rng, theme, { kind: 'container', color: '#1d4ed8' }));

    // Paved Port Hauling Lanes
    const hRoads = [360, 920, 1480, H - 130];
    const vRoads = [140, 860, 1680, W - 140];
    hRoads.forEach((y) => roadRects.push({ x: 40, y: y - 92, w: W - 80, h: 184, orient: 'h', cy: y }));
    vRoads.forEach((x) => roadRects.push({ x: x - 92, y: 260, w: 184, h: H - 300, orient: 'v', cx: x }));

    // Colorful Corrugated Shipping Container Yards!
    const contColors = ['#dc2626', '#2563eb', '#d97706', '#059669', '#0284c7'];
    const yardSlots = [
      { x: 260, y: 485, w: 480, h: 310 },
      { x: 985, y: 485, w: 570, h: 310 },
      { x: 260, y: 1045, w: 480, h: 310 },
      { x: 985, y: 1045, w: 570, h: 310 },
      { x: 985, y: 1605, w: 570, h: 270 }
    ];

    yardSlots.forEach((ys, yi) => {
      sidewalks.push({ x: ys.x, y: ys.y, w: ys.w, h: ys.h });
      // Two neat rows of long ribbed shipping containers with a drive-through lane between them!
      const cLen = (ys.w - 64) / 2;
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 2; col++) {
          const cx = ys.x + 18 + col * (cLen + 28);
          const cy = ys.y + 18 + row * (ys.h - 108);
          const color = contColors[(yi * 3 + row * 2 + col) % contColors.length];
          buildings.push(makeBuilding(cx, cy, cLen, 72, 22, 'container', rng, theme, { kind: 'container', color }));
        }
      }
      addPropsAlongBox(ys.x, ys.y, ys.w, ys.h, rng, props, 2);
    });

    // East Tank Farm: Giant Circular Industrial Oil Silos (smooth drifting!)
    const tankZone = { x: 1805, y: 485, w: 590, h: 870 };
    parks.push({ x: tankZone.x, y: tankZone.y, w: tankZone.w, h: tankZone.h, kind: 'plaza' });
    [
      [1945, 620, 62], [2210, 620, 62],
      [2075, 860, 72],
      [1945, 1130, 62], [2210, 1130, 62]
    ].forEach(([tx, ty, tr]) => {
      circles.push({ x: tx, y: ty, r: tr, kind: 'silo' });
    });

    // South-West Open Loading Yard + South-East Warehouse
    parks.push({ x: 260, y: 1605, w: 480, h: 270, kind: 'plaza' });
    sidewalks.push({ x: 1805, y: 1605, w: 590, h: 270 });
    buildings.push(makeBuilding(1825, 1625, 550, 230, 42, 'skylight', rng, theme));

    // Giant Overhead Port Gantry Cranes (helicopter cover!)
    overpasses.push({ x: 420, y: 268, w: 230, h: 184, orient: 'h' });
    overpasses.push({ x: 1180, y: 828, w: 240, h: 184, orient: 'h' });
    overpasses.push({ x: 1180, y: 1388, w: 240, h: 184, orient: 'h' });
    overpasses.push({ x: 1588, y: 580, w: 184, h: 230, orient: 'v' });

    const intersections = [];
    vRoads.forEach((x) => hRoads.forEach((y) => intersections.push({ x, y })));

    const checkpoints = [
      { id: 1, x: 1680, y: 360, radius: 44, collected: false, pulse: 0 },
      { id: 2, x: 2420, y: 920, radius: 44, collected: false, pulse: 1 },
      { id: 3, x: 860, y: 1480, radius: 44, collected: false, pulse: 2 },
      { id: 4, x: 1680, y: H - 130, radius: 44, collected: false, pulse: 3 }
    ];

    return wrapBoundedMap({
      config: cfg,
      theme,
      terrain: cfg.terrain,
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
      props,
      intersections,
      vRoads: [],
      hRoads: [],
      checkpoints,
      playerStart: { x: 140, y: 360, angle: 0 },
      escapeZone: { x: 24, y: 1390, w: 120, h: 180 }
    });
  }

  // =========================================================
  // MAP 5: ÇÖL KANYONU — Sandy Desert, Oasis Pond, Giant Circular Boulders & Mesas!
  // =========================================================
  function buildCanyonMap(cfg, theme, rng) {
    const W = cfg.width;
    const H = cfg.height;

    const waters = [];
    const waterBlockers = [];
    const roadRects = [];
    const buildings = [];
    const circles = [];
    const parks = [];
    const sidewalks = [];
    const overpasses = [];
    const props = [];

    // Sweeping Desert Highway Cross + Outer Canyon Ring
    const vRoads = [170, 960, 1740, W - 170];
    const hRoads = [170, 1160, H - 170];
    vRoads.forEach((x) => roadRects.push({ x: x - 90, y: 80, w: 180, h: H - 160, orient: 'v', cx: x }));
    hRoads.forEach((y) => roadRects.push({ x: 80, y: y - 90, w: W - 160, h: 180, orient: 'h', cy: y }));

    // Central Desert Oasis Pond surrounded by palms!
    parks.push({ x: 1120, y: 420, w: 460, h: 520, kind: 'park' });
    waters.push({ x: 1210, y: 520, w: 280, h: 300 });
    waterBlockers.push({ x: 1210, y: 520, w: 280, h: 300 });
    circles.push({ x: 1165, y: 470, r: 24, kind: 'tree' });
    circles.push({ x: 1530, y: 470, r: 24, kind: 'tree' });
    circles.push({ x: 1165, y: 885, r: 24, kind: 'tree' });
    circles.push({ x: 1530, y: 885, r: 24, kind: 'tree' });

    // Giant Canyon Mesas + Circular Sandstone Rock Boulders scattered across open desert flats!
    buildings.push(makeBuilding(350, 380, 410, 260, 62, 'mesa', rng, theme, { kind: 'mesa' }));
    buildings.push(makeBuilding(1940, 360, 420, 280, 68, 'mesa', rng, theme, { kind: 'mesa' }));
    buildings.push(makeBuilding(360, 1440, 400, 320, 58, 'mesa', rng, theme, { kind: 'mesa' }));
    buildings.push(makeBuilding(1930, 1460, 430, 290, 64, 'mesa', rng, theme, { kind: 'mesa' }));

    // Clusters of smooth circular Canyon Boulders for epic open-desert rallying!
    [
      [430, 860, 58], [670, 810, 46], [560, 960, 38],
      [2040, 840, 62], [2280, 910, 48],
      [1180, 1460, 56], [1480, 1520, 64], [1340, 1790, 52],
      [620, 1920, 42], [2180, 1920, 46]
    ].forEach(([bx, by, br]) => {
      circles.push({ x: bx, y: by, r: br, kind: 'rock' });
    });

    // Highway Service Canopies / Rock Arches (helicopter cover!)
    overpasses.push({ x: 460, y: 1065, w: 240, h: 190, orient: 'h' });
    overpasses.push({ x: 1230, y: 1065, w: 240, h: 190, orient: 'h' });
    overpasses.push({ x: 2010, y: 1065, w: 240, h: 190, orient: 'h' });
    overpasses.push({ x: 865, y: 540, w: 190, h: 240, orient: 'v' });

    const intersections = [];
    vRoads.forEach((x) => hRoads.forEach((y) => intersections.push({ x, y })));

    const checkpoints = [
      { id: 1, x: 960, y: 170, radius: 46, collected: false, pulse: 0 },
      { id: 2, x: W - 170, y: 1160, radius: 46, collected: false, pulse: 1 },
      { id: 3, x: 1740, y: H - 170, radius: 46, collected: false, pulse: 2 },
      { id: 4, x: 170, y: H - 170, radius: 46, collected: false, pulse: 3 },
      { id: 5, x: 1350, y: 1160, radius: 46, collected: false, pulse: 4 }
    ];

    return wrapBoundedMap({
      config: cfg,
      theme,
      terrain: cfg.terrain,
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
      props,
      intersections,
      vRoads: [],
      hRoads: [],
      checkpoints,
      playerStart: { x: 170, y: 1160, angle: 0 },
      escapeZone: { x: 1655, y: 24, w: 170, h: 120 }
    });
  }

  // =========================================================
  // MAP 6: ORMAN — Dense Pine Forest Groves, Lake Clearing & Mountain Tunnels!
  // =========================================================
  function buildForestMap(cfg, theme, rng) {
    const W = cfg.width;
    const H = cfg.height;

    const waters = [];
    const waterBlockers = [];
    const roadRects = [];
    const buildings = [];
    const circles = [];
    const parks = [];
    const sidewalks = [];
    const overpasses = [];
    const props = [];

    // Winding Forest Perimeter + Central Mountain Cross Roads
    const vRoads = [170, 920, 1720, W - 170];
    const hRoads = [170, 880, 1640, H - 170];
    vRoads.forEach((x) => roadRects.push({ x: x - 88, y: 82, w: 176, h: H - 164, orient: 'v', cx: x }));
    hRoads.forEach((y) => roadRects.push({ x: 82, y: y - 88, w: W - 164, h: 176, orient: 'h', cy: y }));

    // Central Alpine Lake + Wooden Ranger Lodge Compound
    waters.push({ x: 1140, y: 1080, w: 360, h: 360 });
    waterBlockers.push({ x: 1140, y: 1080, w: 360, h: 360 });

    // Dense Organic Pine Tree Groves & Rock Outcrops filling the 8 outer forest sectors!
    const groves = [
      { x: 340, y: 340, w: 420, h: 380 },
      { x: 1090, y: 340, w: 460, h: 380 },
      { x: 1890, y: 340, w: 420, h: 380 },
      { x: 340, y: 1050, w: 420, h: 420 },
      { x: 1890, y: 1050, w: 420, h: 420 },
      { x: 340, y: 1810, w: 420, h: 380 },
      { x: 1090, y: 1810, w: 460, h: 380 },
      { x: 1890, y: 1810, w: 420, h: 380 }
    ];

    groves.forEach((g, gi) => {
      if (gi === 1 || gi === 6) {
        // Mountain Lodge / Radar Station Cabin inside forest clearing
        sidewalks.push({ x: g.x + 50, y: g.y + 50, w: g.w - 100, h: g.h - 100 });
        buildings.push(makeBuilding(g.x + 76, g.y + 76, g.w - 152, g.h - 152, 44, 'helipad', rng, theme));
        circles.push({ x: g.x + 25, y: g.y + 25, r: 30, kind: 'pine' });
        circles.push({ x: g.x + g.w - 25, y: g.y + g.h - 25, r: 30, kind: 'pine' });
      } else {
        // Cluster of big solid Pine Trees & Alpine Boulders (weave between trees!)
        const pts = [
          [0.2, 0.22, 42, 'pine'],
          [0.78, 0.24, 46, 'pine'],
          [0.5, 0.52, 50, 'rock'],
          [0.24, 0.78, 44, 'pine'],
          [0.76, 0.76, 40, 'pine']
        ];
        pts.forEach(([fx, fy, fr, kind]) => {
          circles.push({ x: g.x + g.w * fx, y: g.y + g.h * fy, r: fr, kind });
        });
      }
    });

    // 6 Covered Mountain Snow-Shed Tunnels (vital cover against 3 helicopters!)
    overpasses.push({ x: 430, y: 790, w: 230, h: 180, orient: 'h' });
    overpasses.push({ x: 1980, y: 790, w: 230, h: 180, orient: 'h' });
    overpasses.push({ x: 430, y: 1550, w: 230, h: 180, orient: 'h' });
    overpasses.push({ x: 1980, y: 1550, w: 230, h: 180, orient: 'h' });
    overpasses.push({ x: 830, y: 1140, w: 180, h: 240, orient: 'v' });
    overpasses.push({ x: 1630, y: 1140, w: 180, h: 240, orient: 'v' });

    const intersections = [];
    vRoads.forEach((x) => hRoads.forEach((y) => intersections.push({ x, y })));

    const checkpoints = [
      { id: 1, x: 1720, y: 170, radius: 44, collected: false, pulse: 0 },
      { id: 2, x: W - 170, y: 880, radius: 44, collected: false, pulse: 1 },
      { id: 3, x: 1720, y: 1640, radius: 44, collected: false, pulse: 2 },
      { id: 4, x: 920, y: H - 170, radius: 44, collected: false, pulse: 3 },
      { id: 5, x: 170, y: 1640, radius: 44, collected: false, pulse: 4 },
      { id: 6, x: 920, y: 880, radius: 44, collected: false, pulse: 5 }
    ];

    return wrapBoundedMap({
      config: cfg,
      theme,
      terrain: cfg.terrain,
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
      props,
      intersections,
      vRoads: [],
      hRoads: [],
      checkpoints,
      playerStart: { x: 170, y: 170, angle: 0 },
      escapeZone: { x: 1635, y: H - 140, w: 170, h: 120 }
    });
  }

  TK.buildLevelMap = function (levelCfg, overrideThemeId) {
    const rng = mulberry32(levelCfg.seed);
    const themeId = overrideThemeId || levelCfg.defaultTheme || 'downtown';
    const theme = TK.THEMES[themeId] || TK.THEMES.downtown;

    switch (levelCfg.layout) {
      case 'islands':
        return buildIslandsMap(levelCfg, theme, rng);
      case 'raceway':
        return buildRacewayMap(levelCfg, theme, rng);
      case 'harbor':
        return buildHarborMap(levelCfg, theme, rng);
      case 'canyon':
        return buildCanyonMap(levelCfg, theme, rng);
      case 'forest':
        return buildForestMap(levelCfg, theme, rng);
      default:
        return buildCityMap(levelCfg, theme, rng);
    }
  };

  // =========================================================
  // INFINITE PROCEDURAL WORLD (SINIRSIZ HARİTA — Varied Biomes & Real Paved Roads!)
  // =========================================================
  class InfiniteWorld {
    constructor(themeId, seed) {
      this.infinite = true;
      this.seed = seed || Math.floor(Math.random() * 100000);
      this.theme = TK.THEMES[themeId] || TK.THEMES.notebook;
      this.terrain = 'concrete';
      this.chunkSize = 540;
      this.roadW = 190;
      this.blockSize = this.chunkSize - this.roadW; // 350px block + 190px wide avenue
      this.chunks = new Map();

      this.width = 0;
      this.height = 0;
      this.checkpoints = [];
      this.escapeZone = null;

      this.playerStart = { x: this.roadW * 0.5, y: this.roadW * 0.5, angle: 0 };

      this.config = {
        id: 'endless',
        name: 'SINIRSIZ',
        maxPoliceCars: 4,
        initialPolice: ['patrol', 'patrol'],
        policePool: ['patrol', 'interceptor'],
        spawnInterval: 5.5,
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
      const bx = ox + this.roadW;
      const by = oy + this.roadW;
      const bs = this.blockSize;

      const roadRects = [
        { x: ox, y: oy, w: this.roadW, h: this.chunkSize, orient: 'v', cx: ox + this.roadW * 0.5 },
        { x: ox, y: oy, w: this.chunkSize, h: this.roadW, orient: 'h', cy: oy + this.roadW * 0.5 }
      ];
      const buildings = [];
      const circles = [];
      const parks = [];
      const sidewalks = [];
      const overpasses = [];
      const props = [];
      const waters = [];
      const waterBlockers = [];

      const isOrigin = cx === 0 && cy === 0;
      const roll = isOrigin ? 0.94 : rng();
      const contColors = ['#dc2626', '#2563eb', '#d97706', '#059669'];

      if (roll < 0.14) {
        // Pine Park + Fountain
        parks.push({ x: bx, y: by, w: bs, h: bs, kind: 'park' });
        circles.push({ x: bx + bs / 2, y: by + bs / 2, r: 42, kind: 'fountain' });
        circles.push({ x: bx + 48, y: by + 48, r: 22, kind: 'pine' });
        circles.push({ x: bx + bs - 48, y: by + bs - 48, r: 22, kind: 'pine' });
      } else if (roll < 0.26) {
        // Oil Silo Tank Farm
        parks.push({ x: bx, y: by, w: bs, h: bs, kind: 'plaza' });
        circles.push({ x: bx + 95, y: by + 95, r: 48, kind: 'silo' });
        circles.push({ x: bx + bs - 95, y: by + bs - 95, r: 48, kind: 'silo' });
      } else if (roll < 0.40) {
        // Colorful Shipping Container Yard
        sidewalks.push({ x: bx, y: by, w: bs, h: bs });
        const c1 = contColors[Math.floor(rng() * contColors.length)];
        const c2 = contColors[Math.floor(rng() * contColors.length)];
        buildings.push(makeBuilding(bx + 20, by + 24, bs - 40, 82, 22, 'container', rng, this.theme, { kind: 'container', color: c1 }));
        buildings.push(makeBuilding(bx + 20, by + bs - 106, bs - 40, 82, 22, 'container', rng, this.theme, { kind: 'container', color: c2 }));
        addPropsAlongBox(bx, by, bs, bs, rng, props, 2);
      } else if (roll < 0.56) {
        // Twin Towers with Alley Shortcut
        sidewalks.push({ x: bx, y: by, w: bs, h: bs });
        const sw = (bs - 32 - 68) / 2;
        buildings.push(makeBuilding(bx + 16, by + 16, sw, bs - 32, 42 + rng() * 18, 'vents', rng, this.theme));
        buildings.push(makeBuilding(bx + 16 + sw + 68, by + 16, sw, bs - 32, 36 + rng() * 18, 'skylight', rng, this.theme));
        addPropsAlongBox(bx, by, bs, bs, rng, props, 2);
      } else if (roll < 0.68) {
        // Pond & Park Oasis
        parks.push({ x: bx, y: by, w: bs, h: bs, kind: 'park' });
        waters.push({ x: bx + 65, y: by + 65, w: bs - 130, h: bs - 130 });
        waterBlockers.push({ x: bx + 65, y: by + 65, w: bs - 130, h: bs - 130 });
      } else if (roll < 0.86) {
        // Single City Skyscraper / Helipad Block
        sidewalks.push({ x: bx, y: by, w: bs, h: bs });
        const tall = rng() > 0.45;
        buildings.push(
          makeBuilding(bx + 18, by + 18, bs - 36, bs - 36, tall ? 56 + rng() * 20 : 34 + rng() * 16, tall ? 'helipad' : 'skylight', rng, this.theme)
        );
        addPropsAlongBox(bx, by, bs, bs, rng, props, 2);
      } else {
        // Open Drift Plaza with Boulders/Trees
        parks.push({ x: bx, y: by, w: bs, h: bs, kind: 'plaza' });
      }

      if (!isOrigin && ((cx * 7 + cy * 13) & 3) === 0) {
        if ((cx + cy) % 2 === 0) {
          overpasses.push({ x: bx + bs * 0.5 - 125, y: oy - 6, w: 250, h: this.roadW + 12, orient: 'h' });
        } else {
          overpasses.push({ x: ox - 6, y: by + bs * 0.5 - 125, w: this.roadW + 12, h: 250, orient: 'v' });
        }
      }

      ch = { cx, cy, roadRects, buildings, circles, parks, sidewalks, overpasses, props, waters, waterBlockers };
      this.chunks.set(key, ch);
      if (this.chunks.size > 140) {
        this.chunks.delete(this.chunks.keys().next().value);
      }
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

    getVisibleGeometry(viewBounds) {
      const r = this._chunkRange(viewBounds.minX - 180, viewBounds.maxX + 180, viewBounds.minY - 180, viewBounds.maxY + 180);
      const roadRects = [];
      const buildings = [];
      const circles = [];
      const parks = [];
      const sidewalks = [];
      const overpasses = [];
      const props = [];
      const waters = [];
      const vRoads = [];
      const hRoads = [];

      for (let cx = r.cMinX; cx <= r.cMaxX; cx++) vRoads.push(cx * this.chunkSize + this.roadW * 0.5);
      for (let cy = r.cMinY; cy <= r.cMaxY; cy++) hRoads.push(cy * this.chunkSize + this.roadW * 0.5);

      for (let cy = r.cMinY; cy <= r.cMaxY; cy++) {
        for (let cx = r.cMinX; cx <= r.cMaxX; cx++) {
          const ch = this._getChunk(cx, cy);
          for (let i = 0; i < ch.roadRects.length; i++) roadRects.push(ch.roadRects[i]);
          for (let i = 0; i < ch.buildings.length; i++) buildings.push(ch.buildings[i]);
          for (let i = 0; i < ch.circles.length; i++) circles.push(ch.circles[i]);
          for (let i = 0; i < ch.parks.length; i++) parks.push(ch.parks[i]);
          for (let i = 0; i < ch.sidewalks.length; i++) sidewalks.push(ch.sidewalks[i]);
          for (let i = 0; i < ch.overpasses.length; i++) overpasses.push(ch.overpasses[i]);
          for (let i = 0; i < ch.props.length; i++) props.push(ch.props[i]);
          for (let i = 0; i < ch.waters.length; i++) waters.push(ch.waters[i]);
        }
      }

      return {
        terrain: this.terrain,
        roadRects,
        bridges: [],
        waters,
        kerbs: [],
        decorZones: [],
        buildings,
        circles,
        parks,
        sidewalks,
        overpasses,
        props,
        vRoads,
        hRoads
      };
    }

    queryObstaclesNear(x, y, radius) {
      const rad = radius || 130;
      const r = this._chunkRange(x - rad, x + rad, y - rad, y + rad);
      const rects = [];
      const circles = [];
      for (let cy = r.cMinY; cy <= r.cMaxY; cy++) {
        for (let cx = r.cMinX; cx <= r.cMaxX; cx++) {
          const ch = this._getChunk(cx, cy);
          for (let i = 0; i < ch.buildings.length; i++) {
            const b = ch.buildings[i];
            if (x + rad >= b.x && x - rad <= b.x + b.w && y + rad >= b.y && y - rad <= b.y + b.h) rects.push(b);
          }
          for (let i = 0; i < ch.waterBlockers.length; i++) {
            const wb = ch.waterBlockers[i];
            if (x + rad >= wb.x && x - rad <= wb.x + wb.w && y + rad >= wb.y && y - rad <= wb.y + wb.h) rects.push(wb);
          }
          for (let i = 0; i < ch.circles.length; i++) {
            const c = ch.circles[i];
            if (TK.distSq(x, y, c.x, c.y) <= (rad + c.r) * (rad + c.r)) circles.push(c);
          }
        }
      }
      return { rects, circles };
    }

    queryBuildingsNear(x, y, radius) {
      return this.queryObstaclesNear(x, y, radius).rects;
    }

    isPointInCover(x, y) {
      const r = this._chunkRange(x - 160, x + 160, y - 160, y + 160);
      for (let cy = r.cMinY; cy <= r.cMaxY; cy++) {
        for (let cx = r.cMinX; cx <= r.cMaxX; cx++) {
          const ch = this._getChunk(cx, cy);
          for (let i = 0; i < ch.overpasses.length; i++) {
            if (TK.pointInRect(x, y, ch.overpasses[i])) return true;
          }
        }
      }
      return false;
    }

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
      const pcx = Math.floor(px / this.chunkSize);
      const pcy = Math.floor(py / this.chunkSize);
      const candidates = [];
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          const ix = (pcx + dx) * this.chunkSize + this.roadW * 0.5;
          const iy = (pcy + dy) * this.chunkSize + this.roadW * 0.5;
          const d = TK.dist(px, py, ix, iy);
          if (d >= minDist && d <= maxDist) candidates.push({ x: ix, y: iy });
        }
      }
      if (candidates.length > 0) return candidates[Math.floor(Math.random() * candidates.length)];
      return { x: (pcx + 1) * this.chunkSize + this.roadW * 0.5, y: (pcy + 1) * this.chunkSize + this.roadW * 0.5 };
    }

    getPowerUpSpot(px, py, existing) {
      const pt = this.getSpawnPointNear(px, py, 320, 920);
      if (!pt) return null;
      for (const ex of existing) {
        if (TK.dist(pt.x, pt.y, ex.x, ex.y) < 220) return null;
      }
      return pt;
    }
  }

  TK.InfiniteWorld = InfiniteWorld;
})();
