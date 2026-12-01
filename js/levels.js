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
      roofStyle === 'chalet'
        ? 'chalet'
        : roofStyle === 'grandstand'
        ? 'grandstand'
        : roofStyle === 'container' || roofStyle === 'ship'
        ? 'container'
        : roofStyle === 'mesa'
        ? 'mesa'
        : roofStyle === 'postit'
        ? 'apartment'
        : height >= 54
        ? 'glass'
        : r < 0.52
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

  // =========================================================
  // 6 RADICALLY DIFFERENT WORLDS (Unmistakable from Frame 1!)
  // =========================================================
  TK.LEVELS = [
    {
      id: 1,
      name: 'DEFTER',
      layout: 'notebook_city',
      defaultTheme: 'notebook',
      terrain: 'concrete',
      swatchClass: 'notebook-swatch',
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
      defaultTheme: 'tropical',
      terrain: 'ocean',
      swatchCss: 'linear-gradient(135deg, #0f8db0 0%, #f3d48c 52%, #2f8a4c 100%)',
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
      name: 'ÇÖL KANYONU',
      layout: 'canyon',
      defaultTheme: 'canyon',
      terrain: 'sand',
      swatchCss: 'linear-gradient(135deg, #e0a05c 0%, #b8502b 58%, #1e90a3 100%)',
      seed: 303,
      width: 2700,
      height: 2320,
      maxPoliceCars: 6,
      initialPolice: ['patrol', 'interceptor', 'interceptor'],
      policePool: ['patrol', 'interceptor', 'interceptor'],
      spawnInterval: 5.2,
      heliCount: 2,
      heliAggression: 0.96,
      heliHazardType: 'emp',
      parTime: 72
    },
    {
      id: 4,
      name: 'YARIŞ PİSTİ',
      layout: 'raceway',
      defaultTheme: 'downtown',
      terrain: 'grass',
      swatchCss: 'linear-gradient(135deg, #2d7a47 0%, #2d333f 50%, #e53935 100%)',
      seed: 404,
      width: 2600,
      height: 2240,
      maxPoliceCars: 6,
      initialPolice: ['patrol', 'interceptor', 'swat'],
      policePool: ['patrol', 'interceptor', 'swat'],
      spawnInterval: 4.9,
      heliCount: 2,
      heliAggression: 1.04,
      heliHazardType: 'emp',
      parTime: 70
    },
    {
      id: 5,
      name: 'KARLI DAĞ',
      layout: 'winter',
      defaultTheme: 'winter',
      terrain: 'snow',
      swatchCss: 'linear-gradient(135deg, #eaf4ff 0%, #8cd2f5 52%, #1d5c42 100%)',
      seed: 505,
      width: 2640,
      height: 2440,
      maxPoliceCars: 7,
      initialPolice: ['interceptor', 'interceptor', 'swat', 'patrol'],
      policePool: ['patrol', 'interceptor', 'interceptor', 'swat'],
      spawnInterval: 4.5,
      heliCount: 2,
      heliAggression: 1.12,
      heliHazardType: 'emp',
      parTime: 82
    },
    {
      id: 6,
      name: 'NEON ŞEHİR',
      layout: 'neon_city',
      defaultTheme: 'neon_night',
      terrain: 'concrete',
      swatchCss: 'linear-gradient(135deg, #090d1f 0%, #ff2a85 52%, #00e5ff 100%)',
      seed: 606,
      width: 2640,
      height: 2640,
      maxPoliceCars: 8,
      initialPolice: ['interceptor', 'interceptor', 'swat', 'patrol'],
      policePool: ['interceptor', 'interceptor', 'swat', 'patrol'],
      spawnInterval: 4.0,
      heliCount: 3,
      heliAggression: 1.24,
      heliHazardType: 'emp',
      parTime: 92
    }
  ];

  function wrapBoundedMap(data) {
    data.infinite = false;
    data.circles = data.circles || [];
    data.waters = data.waters || [];
    data.waterBlockers = data.waterBlockers || [];
    data.landMasses = data.landMasses || [];
    data.iceZones = data.iceZones || [];
    data.roadRects = data.roadRects || [];
    data.bridges = data.bridges || [];
    data.kerbs = data.kerbs || [];
    data.finishLines = data.finishLines || [];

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
        if (x + r >= b.x && x - r <= b.x + b.w && y + r >= b.y && y - r <= b.y + b.h) rects.push(b);
      }
      for (let i = 0; i < this.waterBlockers.length; i++) {
        const wb = this.waterBlockers[i];
        if (x + r >= wb.x && x - r <= wb.x + wb.w && y + r >= wb.y && y - r <= wb.y + wb.h) rects.push(wb);
      }
      for (let i = 0; i < this.circles.length; i++) {
        const c = this.circles[i];
        if (TK.distSq(x, y, c.x, c.y) <= (r + c.r) * (r + c.r)) circles.push(c);
      }
      return { rects, circles };
    };

    data.queryBuildingsNear = function (x, y, radius) {
      return this.queryObstaclesNear(x, y, radius).rects;
    };

    data.isPointInCover = function (x, y) {
      for (let i = 0; i < this.overpasses.length; i++) {
        if (TK.pointInRect(x, y, this.overpasses[i])) return true;
      }
      return false;
    };

    data.isPointOnIce = function (x, y) {
      for (let i = 0; i < this.iceZones.length; i++) {
        if (TK.pointInRect(x, y, this.iceZones[i])) return true;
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
  // MAP 1: DEFTER — Pure White Kareli Defter + Colorful Post-It Blocks & Sketched Plaza!
  // =========================================================
  function buildNotebookCityMap(cfg, theme, rng) {
    const W = cfg.width;
    const H = cfg.height;
    const roadW = 186;
    const vRoads = [120, 660, 1200, 1740, W - 120];
    const hRoads = [120, 660, 1200, 1740, H - 120];

    const roadRects = [];
    vRoads.forEach((vx) => roadRects.push({ x: vx - roadW / 2, y: 0, w: roadW, h: H, orient: 'v', cx: vx }));
    hRoads.forEach((hy) => roadRects.push({ x: 0, y: hy - roadW / 2, w: W, h: roadW, orient: 'h', cy: hy }));

    const buildings = [];
    const circles = [];
    const parks = [];
    const sidewalks = [];
    const overpasses = [];
    const props = [];

    // Central Sketched Roundabout Plaza with Fountain!
    parks.push({ x: 980, y: 980, w: 440, h: 440, kind: 'plaza' });
    circles.push({ x: 1200, y: 1200, r: 72, kind: 'fountain' });

    const postItColors = ['#fff5a8', '#ffd6e0', '#d0f4de', '#cfe8ff', '#ffe2b8'];

    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const bx = vRoads[c] + roadW / 2;
        const by = hRoads[r] + roadW / 2;
        const bw = vRoads[c + 1] - vRoads[c] - roadW;
        const bh = hRoads[r + 1] - hRoads[r] - roadW;

        if ((r === 1 || r === 2) && (c === 1 || c === 2)) {
          const sx = c === 1 ? bx : bx + 110;
          const sy = r === 1 ? by : by + 110;
          const sw = bw - 110;
          const sh = bh - 110;
          const col = postItColors[(r * 3 + c) % postItColors.length];
          buildings.push(makeBuilding(sx + 16, sy + 16, sw - 32, sh - 32, 48, 'postit', rng, theme, { color: col }));
          continue;
        }

        if ((r === 0 && c === 2) || (r === 3 && c === 1)) {
          parks.push({ x: bx, y: by, w: bw, h: bh, kind: 'park' });
          circles.push({ x: bx + 65, y: by + 65, r: 24, kind: 'tree' });
          circles.push({ x: bx + bw - 65, y: by + 65, r: 24, kind: 'tree' });
          circles.push({ x: bx + 65, y: by + bh - 65, r: 24, kind: 'tree' });
          circles.push({ x: bx + bw - 65, y: by + bh - 65, r: 24, kind: 'tree' });
          continue;
        }

        sidewalks.push({ x: bx, y: by, w: bw, h: bh });
        const col1 = postItColors[(r * 4 + c) % postItColors.length];
        const col2 = postItColors[(r * 4 + c + 2) % postItColors.length];
        if ((r + c) % 2 === 0) {
          const sw = (bw - 32 - 64) / 2;
          buildings.push(makeBuilding(bx + 16, by + 16, sw, bh - 32, 38, 'postit', rng, theme, { color: col1 }));
          buildings.push(makeBuilding(bx + 16 + sw + 64, by + 16, sw, bh - 32, 34, 'postit', rng, theme, { color: col2 }));
        } else {
          buildings.push(makeBuilding(bx + 16, by + 16, bw - 32, bh - 32, 42, 'postit', rng, theme, { color: col1 }));
        }
        addPropsAlongBox(bx, by, bw, bh, rng, props, 2);
      }
    }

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

    // Spawn RIGHT beside central roundabout & pastel post-it towers!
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
      vRoads: [],
      hRoads: [],
      checkpoints,
      playerStart: { x: 1030, y: 1200, angle: -Math.PI / 2 },
      escapeZone: { x: W - 140, y: 1115, w: 120, h: 170 }
    });
  }

  // =========================================================
  // MAP 2: ADALAR — Sparkling Turquoise Ocean, Sandy Beaches, Palm Trees & 4 Ocean Bridges!
  // =========================================================
  function buildIslandsMap(cfg, theme, rng) {
    const W = cfg.width;
    const H = cfg.height;

    // Entire base is sparkling Ocean ('ocean' terrain); islands sit with sandy beaches on top!
    const landMasses = [
      { x: 60, y: 70, w: 1080, h: H - 140, beach: 28 },         // West Tropical Island
      { x: 1480, y: 70, w: 1100, h: 890, beach: 28 },           // North-East Resort Island
      { x: 1480, y: 1240, w: 1100, h: H - 1310, beach: 28 }     // South-East Marina Island
    ];

    const bridges = [
      { x: 1115, y: 390, w: 390, h: 200, orient: 'h' },
      { x: 1115, y: 1560, w: 390, h: 200, orient: 'h' },
      { x: 1740, y: 935, w: 200, h: 330, orient: 'v' },
      { x: 2290, y: 935, w: 200, h: 330, orient: 'v' }
    ];

    // Solid ocean seawall boundaries wherever there's no bridge
    const waterBlockers = [
      { x: 1140, y: 0, w: 340, h: 390 },
      { x: 1140, y: 590, w: 340, h: 970 },
      { x: 1140, y: 1760, w: 340, h: H - 1760 },
      { x: 1480, y: 960, w: 260, h: 280 },
      { x: 1940, y: 960, w: 350, h: 280 },
      { x: 2490, y: 960, w: W - 2490, h: 280 }
    ];

    const roadRects = [
      { x: 130, y: 150, w: 176, h: H - 300, orient: 'v', cx: 218 },
      { x: 865, y: 150, w: 176, h: H - 300, orient: 'v', cx: 953 },
      { x: 130, y: 402, w: 1010, h: 176, orient: 'h', cy: 490 },
      { x: 1480, y: 402, w: 1010, h: 176, orient: 'h', cy: 490 },
      { x: 130, y: 1572, w: 1010, h: 176, orient: 'h', cy: 1660 },
      { x: 1480, y: 1572, w: 1010, h: 176, orient: 'h', cy: 1660 },
      { x: 130, y: 1010, w: 910, h: 176, orient: 'h', cy: 1098 },
      { x: 1752, y: 150, w: 176, h: 810, orient: 'v', cx: 1840 },
      { x: 1752, y: 1240, w: 176, h: H - 1390, orient: 'v', cx: 1840 },
      { x: 2302, y: 150, w: 176, h: 810, orient: 'v', cx: 2390 },
      { x: 2302, y: 1240, w: 176, h: H - 1390, orient: 'v', cx: 2390 }
    ];

    const buildings = [];
    const circles = [];
    const parks = [];
    const sidewalks = [];
    const overpasses = [];
    const props = [];

    // Colorful Tropical Resort Hotels & Palm Trees!
    sidewalks.push({ x: 360, y: 635, w: 450, h: 320 });
    buildings.push(makeBuilding(384, 660, 180, 270, 48, 'skylight', rng, theme, { arch: 'resort', color: '#f2e6d5' }));
    buildings.push(makeBuilding(610, 660, 175, 270, 38, 'vents', rng, theme, { arch: 'resort', color: '#e8d8c3' }));

    // Beachfront Palm Groves & Fountain Pool
    circles.push({ x: 430, y: 1310, r: 28, kind: 'palm' });
    circles.push({ x: 740, y: 1310, r: 28, kind: 'palm' });
    circles.push({ x: 585, y: 1390, r: 44, kind: 'fountain' });
    circles.push({ x: 430, y: 1480, r: 26, kind: 'palm' });
    circles.push({ x: 740, y: 1480, r: 26, kind: 'palm' });
    // Palm trees right along the sandy bridge beach so you see them on Frame 1!
    circles.push({ x: 1085, y: 315, r: 26, kind: 'palm' });
    circles.push({ x: 1085, y: 665, r: 26, kind: 'palm' });
    circles.push({ x: 1545, y: 315, r: 26, kind: 'palm' });
    circles.push({ x: 1545, y: 665, r: 26, kind: 'palm' });

    // North-East & South-East Island Landmarks
    sidewalks.push({ x: 1990, y: 625, w: 260, h: 270 });
    buildings.push(makeBuilding(2012, 646, 216, 228, 56, 'helipad', rng, theme, { arch: 'resort', color: '#efe5d6' }));
    circles.push({ x: 2115, y: 260, r: 30, kind: 'palm' });
    circles.push({ x: 1620, y: 260, r: 28, kind: 'palm' });

    sidewalks.push({ x: 1990, y: 1300, w: 260, h: 220 });
    buildings.push(makeBuilding(2012, 1320, 216, 180, 46, 'skylight', rng, theme, { arch: 'resort', color: '#f4e9d8' }));
    circles.push({ x: 2115, y: 1920, r: 44, kind: 'silo' });
    circles.push({ x: 1620, y: 1920, r: 34, kind: 'palm' });

    // Covered Bridge Canopies (helicopter cover!)
    overpasses.push({ x: 1210, y: 390, w: 200, h: 200, orient: 'h' });
    overpasses.push({ x: 1210, y: 1560, w: 200, h: 200, orient: 'h' });
    overpasses.push({ x: 470, y: 1005, w: 220, h: 185, orient: 'h' });
    overpasses.push({ x: 1740, y: 1000, w: 200, h: 200, orient: 'v' });

    const intersections = [
      { x: 218, y: 490 }, { x: 953, y: 490 }, { x: 218, y: 1098 }, { x: 953, y: 1098 },
      { x: 218, y: 1660 }, { x: 953, y: 1660 }, { x: 1840, y: 490 }, { x: 2390, y: 490 },
      { x: 1840, y: 1660 }, { x: 2390, y: 1660 }
    ];

    const checkpoints = [
      { id: 1, x: 1840, y: 490, radius: 46, collected: false, pulse: 0 },
      { id: 2, x: 2390, y: 1660, radius: 46, collected: false, pulse: 1 },
      { id: 3, x: 953, y: 1660, radius: 46, collected: false, pulse: 2 },
      { id: 4, x: 218, y: 1098, radius: 46, collected: false, pulse: 3 }
    ];

    // Spawn RIGHT at the edge of the West Beach facing East across the turquoise ocean bridge!
    return wrapBoundedMap({
      config: cfg,
      theme,
      terrain: 'ocean',
      width: W,
      height: H,
      landMasses,
      waters: [],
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
      playerStart: { x: 1010, y: 490, angle: 0 },
      escapeZone: { x: 2310, y: 155, w: 160, h: 130 }
    });
  }

  // =========================================================
  // MAP 3: ÇÖL KANYONU — Golden Desert Sand, Dusty Dirt Tracks, Turquoise Oasis, Cacti & Red Mesas!
  // =========================================================
  function buildCanyonMap(cfg, theme, rng) {
    const W = cfg.width;
    const H = cfg.height;

    const waters = [{ x: 1210, y: 580, w: 290, h: 270 }];
    const waterBlockers = [{ x: 1210, y: 580, w: 290, h: 270 }];
    const roadRects = [];
    const buildings = [];
    const circles = [];
    const parks = [];
    const sidewalks = [];
    const overpasses = [];
    const props = [];

    const vRoads = [170, 960, 1740, W - 170];
    const hRoads = [170, 1140, H - 170];
    vRoads.forEach((x) => roadRects.push({ x: x - 86, y: 80, w: 172, h: H - 160, orient: 'v', cx: x }));
    hRoads.forEach((y) => roadRects.push({ x: 80, y: y - 86, w: W - 160, h: 172, orient: 'h', cy: y }));

    // Lush Desert Oasis Grass Rim + Palm Trees right above Player Spawn!
    parks.push({ x: 1120, y: 500, w: 470, h: 430, kind: 'park' });
    circles.push({ x: 1165, y: 545, r: 26, kind: 'palm' });
    circles.push({ x: 1545, y: 545, r: 26, kind: 'palm' });
    circles.push({ x: 1165, y: 885, r: 26, kind: 'palm' });
    circles.push({ x: 1545, y: 885, r: 26, kind: 'palm' });

    // Stepped Red Sandstone Canyon Mesas
    buildings.push(makeBuilding(350, 360, 410, 270, 62, 'mesa', rng, theme, { kind: 'mesa', color: '#b8502b' }));
    buildings.push(makeBuilding(1940, 360, 420, 280, 68, 'mesa', rng, theme, { kind: 'mesa', color: '#a34121' }));
    buildings.push(makeBuilding(360, 1440, 400, 320, 58, 'mesa', rng, theme, { kind: 'mesa', color: '#cc673d' }));
    buildings.push(makeBuilding(1930, 1460, 430, 290, 64, 'mesa', rng, theme, { kind: 'mesa', color: '#b8502b' }));

    // Canyon Boulders + Green Saguaro Cacti visible immediately around Spawn!
    [
      [430, 860, 58, 'rock'], [680, 820, 46, 'rock'], [560, 960, 22, 'cactus'],
      [1150, 1340, 52, 'rock'], [1480, 1380, 58, 'rock'], [1330, 1520, 22, 'cactus'],
      [1240, 1780, 48, 'rock'], [1520, 1790, 24, 'cactus'],
      [2040, 840, 62, 'rock'], [2280, 910, 48, 'rock'], [2160, 1310, 22, 'cactus'],
      [780, 1310, 24, 'cactus'], [790, 960, 22, 'cactus'], [1590, 980, 22, 'cactus']
    ].forEach(([bx, by, br, kind]) => {
      circles.push({ x: bx, y: by, r: br, kind });
    });

    // Highway Shade Canopies
    overpasses.push({ x: 460, y: 1050, w: 240, h: 185, orient: 'h' });
    overpasses.push({ x: 2010, y: 1050, w: 240, h: 185, orient: 'h' });
    overpasses.push({ x: 870, y: 540, w: 185, h: 240, orient: 'v' });
    overpasses.push({ x: 1650, y: 1520, w: 185, h: 240, orient: 'v' });

    const intersections = [];
    vRoads.forEach((x) => hRoads.forEach((y) => intersections.push({ x, y })));

    const checkpoints = [
      { id: 1, x: 960, y: 170, radius: 46, collected: false, pulse: 0 },
      { id: 2, x: W - 170, y: 1140, radius: 46, collected: false, pulse: 1 },
      { id: 3, x: 1740, y: H - 170, radius: 46, collected: false, pulse: 2 },
      { id: 4, x: 170, y: H - 170, radius: 46, collected: false, pulse: 3 },
      { id: 5, x: 170, y: 1140, radius: 46, collected: false, pulse: 4 }
    ];

    // Spawn RIGHT in front of the shimmering Oasis, palms, cacti & canyon rocks!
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
      props,
      intersections,
      vRoads: [],
      hRoads: [],
      checkpoints,
      playerStart: { x: 1180, y: 1140, angle: 0 },
      escapeZone: { x: 1655, y: 24, w: 170, h: 120 }
    });
  }

  // =========================================================
  // MAP 4: YARIŞ PİSTİ — Striped F1 Stadium Grass, Checkered Grid, Red/White Kerbs, Grandstands & Tire Stacks!
  // =========================================================
  function buildRacewayMap(cfg, theme, rng) {
    const W = cfg.width;
    const H = cfg.height;
    const cx = W / 2;
    const cy = H / 2;

    const roadRects = [];
    const kerbs = [];
    const finishLines = [];
    const buildings = [];
    const circles = [];
    const parks = [];
    const sidewalks = [];
    const overpasses = [];
    const props = [];

    const trackW = 240;
    const pad = 120;
    roadRects.push({ x: pad, y: pad, w: W - pad * 2, h: trackW, orient: 'h', cy: pad + trackW / 2 });
    roadRects.push({ x: pad, y: H - pad - trackW, w: W - pad * 2, h: trackW, orient: 'h', cy: H - pad - trackW / 2 });
    roadRects.push({ x: pad, y: pad, w: trackW, h: H - pad * 2, orient: 'v', cx: pad + trackW / 2 });
    roadRects.push({ x: W - pad - trackW, y: pad, w: trackW, h: H - pad * 2, orient: 'v', cx: W - pad - trackW / 2 });
    roadRects.push({ x: pad, y: cy - 105, w: W - pad * 2, h: 210, orient: 'h', cy });
    roadRects.push({ x: cx - 105, y: pad, w: 210, h: H - pad * 2, orient: 'v', cx });

    // Iconic Black & White Checkered Start/Finish Lines!
    finishLines.push({ x: cx - 220, y: pad, w: 36, h: trackW, orient: 'v' });
    finishLines.push({ x: cx - 220, y: H - pad - trackW, w: 36, h: trackW, orient: 'v' });

    const infields = [
      { x: pad + trackW, y: pad + trackW, w: cx - 105 - (pad + trackW), h: cy - 105 - (pad + trackW) },
      { x: cx + 105, y: pad + trackW, w: W - pad - trackW - (cx + 105), h: cy - 105 - (pad + trackW) },
      { x: pad + trackW, y: cy + 105, w: cx - 105 - (pad + trackW), h: H - pad - trackW - (cy + 105) },
      { x: cx + 105, y: cy + 105, w: W - pad - trackW - (cx + 105), h: H - pad - trackW - (cy + 105) }
    ];

    infields.forEach((inf, idx) => {
      kerbs.push({ x: inf.x, y: inf.y, w: inf.w, h: inf.h });
      if (idx === 0 || idx === 3) {
        // Grandstand seating + Tire Barriers
        buildings.push(makeBuilding(inf.x + 56, inf.y + 52, inf.w - 112, 165, 36, 'grandstand', rng, theme, { color: '#334155' }));
        circles.push({ x: inf.x + 120, y: inf.y + inf.h - 105, r: 44, kind: 'tires' });
        circles.push({ x: inf.x + inf.w - 120, y: inf.y + inf.h - 105, r: 44, kind: 'tires' });
      } else {
        parks.push({ x: inf.x + 18, y: inf.y + 18, w: inf.w - 36, h: inf.h - 36, kind: 'plaza' });
        buildings.push(makeBuilding(inf.x + inf.w / 2 - 75, inf.y + inf.h / 2 - 75, 150, 150, 62, 'helipad', rng, theme, { color: '#475569' }));
        circles.push({ x: inf.x + 92, y: inf.y + 92, r: 34, kind: 'tires' });
        circles.push({ x: inf.x + inf.w - 92, y: inf.y + inf.h - 92, r: 34, kind: 'tires' });
      }
      addPropsAlongBox(inf.x, inf.y, inf.w, inf.h, rng, props, 3);
    });

    overpasses.push({ x: cx + 160, y: pad - 10, w: 220, h: trackW + 20, orient: 'h' });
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

    // Spawn RIGHT on the Checkered F1 Start Grid surrounded by red/white kerbs, grandstands & tire stacks!
    return wrapBoundedMap({
      config: cfg,
      theme,
      terrain: 'grass',
      width: W,
      height: H,
      roadRects,
      kerbs,
      finishLines,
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
      playerStart: { x: cx - 290, y: pad + trackW / 2, angle: 0 },
      escapeZone: { x: W - 140, y: cy - 90, w: 120, h: 180 }
    });
  }

  // =========================================================
  // MAP 5: KARLI DAĞ — Snowy Alpine World, DRIVABLE SLIPPERY FROZEN ICE LAKE, Pines & Ski Chalets!
  // =========================================================
  function buildWinterMap(cfg, theme, rng) {
    const W = cfg.width;
    const H = cfg.height;

    const roadRects = [];
    const buildings = [];
    const circles = [];
    const parks = [];
    const sidewalks = [];
    const overpasses = [];
    const props = [];

    const vRoads = [170, 920, 1720, W - 170];
    const hRoads = [170, 860, 1580, H - 170];
    vRoads.forEach((x) => roadRects.push({ x: x - 86, y: 82, w: 172, h: H - 164, orient: 'v', cx: x }));
    hRoads.forEach((y) => roadRects.push({ x: 82, y: y - 86, w: W - 164, h: 172, orient: 'h', cy: y }));

    // HUGE DRIVABLE SLIPPERY FROZEN ICE LAKE right in the heart of the map!!
    const iceZones = [
      { x: 1020, y: 960, w: 600, h: 520 }
    ];

    // Snowy Pine Tree Forests & Wooden Alpine Ski Chalets!
    const groves = [
      { x: 330, y: 330, w: 430, h: 380 },
      { x: 1080, y: 330, w: 480, h: 380 },
      { x: 1880, y: 330, w: 430, h: 380 },
      { x: 330, y: 1030, w: 430, h: 400 },
      { x: 1880, y: 1030, w: 430, h: 400 },
      { x: 330, y: 1750, w: 430, h: 380 },
      { x: 1080, y: 1750, w: 480, h: 380 },
      { x: 1880, y: 1750, w: 430, h: 380 }
    ];

    groves.forEach((g, gi) => {
      if (gi === 1 || gi === 6) {
        // Cozy Snowy-Roof Ski Chalet Lodge!
        buildings.push(makeBuilding(g.x + 80, g.y + 70, g.w - 160, g.h - 140, 44, 'chalet', rng, theme));
        circles.push({ x: g.x + 36, y: g.y + 42, r: 34, kind: 'snowpine' });
        circles.push({ x: g.x + g.w - 36, y: g.y + 42, r: 34, kind: 'snowpine' });
        circles.push({ x: g.x + 36, y: g.y + g.h - 42, r: 34, kind: 'snowpine' });
        circles.push({ x: g.x + g.w - 36, y: g.y + g.h - 42, r: 34, kind: 'snowpine' });
      } else {
        [
          [0.2, 0.22, 42, 'snowpine'],
          [0.78, 0.24, 46, 'snowpine'],
          [0.5, 0.52, 44, 'rock'],
          [0.24, 0.78, 44, 'snowpine'],
          [0.76, 0.76, 40, 'snowpine']
        ].forEach(([fx, fy, fr, kind]) => {
          circles.push({ x: g.x + g.w * fx, y: g.y + g.h * fy, r: fr, kind });
        });
      }
    });

    // Covered Wooden Alpine Snow-Shed Tunnels (helicopter cover!)
    overpasses.push({ x: 430, y: 770, w: 230, h: 180, orient: 'h' });
    overpasses.push({ x: 1980, y: 770, w: 230, h: 180, orient: 'h' });
    overpasses.push({ x: 430, y: 1490, w: 230, h: 180, orient: 'h' });
    overpasses.push({ x: 1980, y: 1490, w: 230, h: 180, orient: 'h' });
    overpasses.push({ x: 830, y: 1120, w: 180, h: 240, orient: 'v' });

    const intersections = [];
    vRoads.forEach((x) => hRoads.forEach((y) => intersections.push({ x, y })));
    // Add center of the Frozen Ice Lake as a thrilling checkpoint!
    const checkpoints = [
      { id: 1, x: 1320, y: 1220, radius: 50, collected: false, pulse: 0 },
      { id: 2, x: 1720, y: 170, radius: 44, collected: false, pulse: 1 },
      { id: 3, x: W - 170, y: 1580, radius: 44, collected: false, pulse: 2 },
      { id: 4, x: 920, y: H - 170, radius: 44, collected: false, pulse: 3 },
      { id: 5, x: 170, y: 860, radius: 44, collected: false, pulse: 4 }
    ];

    // Spawn RIGHT next to the gleaming Frozen Ice Lake & snowy pine forest!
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
      props,
      intersections,
      vRoads: [],
      hRoads: [],
      checkpoints,
      playerStart: { x: 1020, y: 860, angle: 0 },
      escapeZone: { x: 1635, y: H - 140, w: 170, h: 120 }
    });
  }

  // =========================================================
  // MAP 6: NEON ŞEHİR — Midnight Cyber Metropolis, Rain, Glowing Neon Plaza & 3 Helicopters!
  // =========================================================
  function buildNeonCityMap(cfg, theme, rng) {
    const W = cfg.width;
    const H = cfg.height;
    const cx = W / 2;
    const cy = H / 2;

    const roadRects = [];
    const buildings = [];
    const circles = [];
    const parks = [];
    const sidewalks = [];
    const overpasses = [];
    const props = [];

    const vRoads = [150, 740, cx, W - 740, W - 150];
    const hRoads = [150, 740, cy, H - 740, H - 150];
    vRoads.forEach((x) => roadRects.push({ x: x - 92, y: 55, w: 184, h: H - 110, orient: 'v', cx: x }));
    hRoads.forEach((y) => roadRects.push({ x: 55, y: y - 92, w: W - 110, h: 184, orient: 'h', cy: y }));

    // Glowing Central Neon Cyber Plaza with 4 Neon Pillars!
    parks.push({ x: 860, y: 860, w: W - 1720, h: H - 1720, kind: 'plaza' });
    const pOff = 220;
    [
      [cx - pOff, cy - pOff], [cx + pOff, cy - pOff],
      [cx - pOff, cy + pOff], [cx + pOff, cy + pOff]
    ].forEach(([px, py]) => {
      buildings.push(makeBuilding(px - 44, py - 44, 88, 88, 66, 'helipad', rng, theme));
    });

    // Outer Neon Skyscraper Ring + Colorful Containers
    const slots = [
      { x: 265, y: 265, w: 360, h: 360 }, { x: 855, y: 265, w: 310, h: 360 },
      { x: W - 1165, y: 265, w: 310, h: 360 }, { x: W - 625, y: 265, w: 360, h: 360 },
      { x: 265, y: 855, w: 360, h: 310 }, { x: W - 625, y: 855, w: 360, h: 310 },
      { x: 265, y: H - 1165, w: 360, h: 310 }, { x: W - 625, y: H - 1165, w: 360, h: 310 },
      { x: 265, y: H - 625, w: 360, h: 360 }, { x: 855, y: H - 625, w: 310, h: 360 },
      { x: W - 1165, y: H - 625, w: 310, h: 360 }, { x: W - 625, y: H - 625, w: 360, h: 360 }
    ];

    slots.forEach((s, idx) => {
      sidewalks.push({ x: s.x, y: s.y, w: s.w, h: s.h });
      if (idx % 2 === 0) {
        buildings.push(makeBuilding(s.x + 18, s.y + 18, s.w - 36, s.h - 36, 68 + rng() * 20, 'helipad', rng, theme));
      } else {
        const half = (s.w - 36 - 58) / 2;
        buildings.push(makeBuilding(s.x + 18, s.y + 18, half, s.h - 36, 52, 'skylight', rng, theme));
        buildings.push(makeBuilding(s.x + 18 + half + 58, s.y + 18, half, s.h - 36, 58, 'vents', rng, theme));
      }
      addPropsAlongBox(s.x, s.y, s.w, s.h, rng, props, 2);
    });

    overpasses.push({ x: 340, y: 645, w: 240, h: 190, orient: 'h' });
    overpasses.push({ x: W - 580, y: 645, w: 240, h: 190, orient: 'h' });
    overpasses.push({ x: 340, y: H - 835, w: 240, h: 190, orient: 'h' });
    overpasses.push({ x: W - 580, y: H - 835, w: 240, h: 190, orient: 'h' });
    overpasses.push({ x: cx - 105, y: 340, w: 210, h: 240, orient: 'v' });
    overpasses.push({ x: cx - 105, y: H - 580, w: 210, h: 240, orient: 'v' });

    const intersections = [];
    vRoads.forEach((x) => hRoads.forEach((y) => intersections.push({ x, y })));

    const checkpoints = [
      { id: 1, x: W - 740, y: 150, radius: 44, collected: false, pulse: 0 },
      { id: 2, x: W - 150, y: cy, radius: 44, collected: false, pulse: 1 },
      { id: 3, x: W - 740, y: H - 150, radius: 44, collected: false, pulse: 2 },
      { id: 4, x: 740, y: H - 150, radius: 44, collected: false, pulse: 3 },
      { id: 5, x: 150, y: 740, radius: 44, collected: false, pulse: 4 },
      { id: 6, x: cx, y: 740, radius: 44, collected: false, pulse: 5 }
    ];

    // Spawn RIGHT in the glowing Neon Center Plaza surrounded by glowing skyscrapers!
    return wrapBoundedMap({
      config: cfg,
      theme,
      terrain: 'concrete',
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
      vRoads: [],
      hRoads: [],
      checkpoints,
      playerStart: { x: cx, y: cy, angle: 0 },
      escapeZone: { x: cx - 85, y: H - 138, w: 170, h: 120 }
    });
  }

  TK.buildLevelMap = function (levelCfg, overrideThemeId) {
    const rng = mulberry32(levelCfg.seed);
    const themeId = overrideThemeId || levelCfg.defaultTheme || 'downtown';
    const theme = TK.THEMES[themeId] || TK.THEMES.downtown;

    switch (levelCfg.layout) {
      case 'notebook_city':
        return buildNotebookCityMap(levelCfg, theme, rng);
      case 'islands':
        return buildIslandsMap(levelCfg, theme, rng);
      case 'canyon':
        return buildCanyonMap(levelCfg, theme, rng);
      case 'raceway':
        return buildRacewayMap(levelCfg, theme, rng);
      case 'winter':
        return buildWinterMap(levelCfg, theme, rng);
      case 'neon_city':
        return buildNeonCityMap(levelCfg, theme, rng);
      default:
        return buildNotebookCityMap(levelCfg, theme, rng);
    }
  };

  // =========================================================
  // INFINITE PROCEDURAL WORLD (SINIRSIZ HARİTA)
  // =========================================================
  class InfiniteWorld {
    constructor(themeId, seed) {
      this.infinite = true;
      this.seed = seed || Math.floor(Math.random() * 100000);
      this.theme = TK.THEMES[themeId] || TK.THEMES.downtown;
      this.terrain = 'grass';
      this.chunkSize = 540;
      this.roadW = 190;
      this.blockSize = this.chunkSize - this.roadW;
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
      const roll = isOrigin ? 0.08 : rng();
      const contColors = ['#dc2626', '#2563eb', '#d97706', '#059669'];

      if (roll < 0.16) {
        parks.push({ x: bx, y: by, w: bs, h: bs, kind: 'park' });
        circles.push({ x: bx + bs / 2, y: by + bs / 2, r: 44, kind: 'fountain' });
        circles.push({ x: bx + 48, y: by + 48, r: 22, kind: 'pine' });
        circles.push({ x: bx + bs - 48, y: by + bs - 48, r: 22, kind: 'pine' });
      } else if (roll < 0.28) {
        parks.push({ x: bx, y: by, w: bs, h: bs, kind: 'plaza' });
        circles.push({ x: bx + 95, y: by + 95, r: 48, kind: 'silo' });
        circles.push({ x: bx + bs - 95, y: by + bs - 95, r: 48, kind: 'silo' });
      } else if (roll < 0.42) {
        sidewalks.push({ x: bx, y: by, w: bs, h: bs });
        const c1 = contColors[Math.floor(rng() * contColors.length)];
        const c2 = contColors[Math.floor(rng() * contColors.length)];
        buildings.push(makeBuilding(bx + 20, by + 24, bs - 40, 82, 22, 'container', rng, this.theme, { kind: 'container', color: c1 }));
        buildings.push(makeBuilding(bx + 20, by + bs - 106, bs - 40, 82, 22, 'container', rng, this.theme, { kind: 'container', color: c2 }));
        addPropsAlongBox(bx, by, bs, bs, rng, props, 2);
      } else if (roll < 0.58) {
        sidewalks.push({ x: bx, y: by, w: bs, h: bs });
        const sw = (bs - 32 - 68) / 2;
        buildings.push(makeBuilding(bx + 16, by + 16, sw, bs - 32, 42 + rng() * 18, 'vents', rng, this.theme));
        buildings.push(makeBuilding(bx + 16 + sw + 68, by + 16, sw, bs - 32, 36 + rng() * 18, 'skylight', rng, this.theme));
        addPropsAlongBox(bx, by, bs, bs, rng, props, 2);
      } else if (roll < 0.7) {
        parks.push({ x: bx, y: by, w: bs, h: bs, kind: 'park' });
        waters.push({ x: bx + 65, y: by + 65, w: bs - 130, h: bs - 130 });
        waterBlockers.push({ x: bx + 65, y: by + 65, w: bs - 130, h: bs - 130 });
      } else if (roll < 0.88) {
        sidewalks.push({ x: bx, y: by, w: bs, h: bs });
        const tall = rng() > 0.45;
        buildings.push(
          makeBuilding(bx + 18, by + 18, bs - 36, bs - 36, tall ? 56 + rng() * 20 : 34 + rng() * 16, tall ? 'helipad' : 'skylight', rng, this.theme)
        );
        addPropsAlongBox(bx, by, bs, bs, rng, props, 2);
      } else {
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
        landMasses: [],
        iceZones: [],
        roadRects,
        bridges: [],
        waters,
        kerbs: [],
        finishLines: [],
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

    isPointOnIce() {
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
