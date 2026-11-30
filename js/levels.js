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

  function makeBuilding(x, y, w, h, height, roofStyle, rng, theme) {
    return {
      x,
      y,
      w,
      h,
      height,
      roofStyle: roofStyle || 'vents',
      colorIndex: Math.floor(rng() * 5),
      neonIndex: Math.floor(rng() * 4),
      seed: Math.floor(rng() * 9999),
      roofColor: theme.buildingRoofs[Math.floor(rng() * theme.buildingRoofs.length)],
      sideColor: theme.buildingSide,
      neon: theme.neonTrim ? theme.neonTrim[Math.floor(rng() * theme.neonTrim.length)] : null
    };
  }

  function applyThemeToBuilding(b, theme) {
    b.roofColor = theme.buildingRoofs[b.colorIndex % theme.buildingRoofs.length];
    b.sideColor = theme.buildingSide;
    b.neon = theme.neonTrim ? theme.neonTrim[b.neonIndex % theme.neonTrim.length] : null;
  }

  // =========================================================
  // 6 DISTINCT MAP LAYOUTS (Different road styles & shapes!)
  // =========================================================
  TK.LEVELS = [
    {
      id: 1,
      name: 'ŞEHİR',
      layout: 'grid',
      defaultTheme: 'downtown',
      seed: 101,
      gridCols: 5,
      gridRows: 5,
      roadW: 185,
      blockSize: 235,
      maxPoliceCars: 4,
      initialPolice: ['patrol', 'patrol'],
      policePool: ['patrol'],
      spawnInterval: 6.5,
      heliCount: 1,
      heliAggression: 0.78,
      heliHazardType: 'spikes',
      checkpoints: [
        { gx: 4, gy: 1 },
        { gx: 1, gy: 4 },
        { gx: 4, gy: 4 }
      ],
      playerStart: { gx: 1, gy: 1, angle: 0 },
      escapeRoad: { gx: 5, gy: 2.5, w: 120, h: 170 },
      blockMap: [
        'B P B T B',
        'C B R B C',
        'B T B P B',
        'P B C B T',
        'B C B B B'
      ],
      overpasses: [
        { orient: 'h', col: 2, row: 2 },
        { orient: 'v', col: 3, row: 3 },
        { orient: 'h', col: 1, row: 4 }
      ],
      parTime: 55
    },
    {
      id: 2,
      name: 'LİMAN',
      layout: 'harbor',
      defaultTheme: 'ink',
      seed: 202,
      width: 2480,
      height: 2060,
      maxPoliceCars: 5,
      initialPolice: ['patrol', 'patrol', 'interceptor'],
      policePool: ['patrol', 'patrol', 'interceptor'],
      spawnInterval: 5.6,
      heliCount: 1,
      heliAggression: 0.92,
      heliHazardType: 'spikes',
      parTime: 65
    },
    {
      id: 3,
      name: 'OTOYOL',
      layout: 'highway',
      defaultTheme: 'neon_night',
      seed: 303,
      width: 2560,
      height: 2560,
      maxPoliceCars: 6,
      initialPolice: ['patrol', 'interceptor', 'interceptor'],
      policePool: ['patrol', 'interceptor', 'interceptor'],
      spawnInterval: 5.1,
      heliCount: 2,
      heliAggression: 0.95,
      heliHazardType: 'emp',
      parTime: 72
    },
    {
      id: 4,
      name: 'KANYON',
      layout: 'canyon',
      defaultTheme: 'canyon',
      seed: 404,
      width: 2680,
      height: 2320,
      maxPoliceCars: 6,
      initialPolice: ['interceptor', 'patrol', 'swat'],
      policePool: ['patrol', 'interceptor', 'swat'],
      spawnInterval: 4.9,
      heliCount: 2,
      heliAggression: 1.05,
      heliHazardType: 'emp',
      parTime: 78
    },
    {
      id: 5,
      name: 'LABİRENT',
      layout: 'maze',
      defaultTheme: 'notebook',
      seed: 505,
      width: 2520,
      height: 2520,
      maxPoliceCars: 7,
      initialPolice: ['interceptor', 'interceptor', 'swat', 'patrol'],
      policePool: ['patrol', 'interceptor', 'interceptor', 'swat'],
      spawnInterval: 4.5,
      heliCount: 2,
      heliAggression: 1.15,
      heliHazardType: 'emp',
      parTime: 86
    },
    {
      id: 6,
      name: 'ARENA',
      layout: 'arena',
      defaultTheme: 'red_alert',
      seed: 606,
      width: 2640,
      height: 2640,
      maxPoliceCars: 8,
      initialPolice: ['interceptor', 'interceptor', 'swat', 'patrol'],
      policePool: ['interceptor', 'interceptor', 'swat', 'patrol'],
      spawnInterval: 4.0,
      heliCount: 3,
      heliAggression: 1.25,
      heliHazardType: 'emp',
      parTime: 96
    }
  ];

  // =========================================================
  // BOUNDED LEVEL MAP WRAPPER (Unified interface with InfiniteWorld)
  // =========================================================
  function wrapBoundedMap(data) {
    data.infinite = false;

    data.setTheme = function (theme) {
      this.theme = theme;
      for (let i = 0; i < this.buildings.length; i++) {
        applyThemeToBuilding(this.buildings[i], theme);
      }
    };

    data.getVisibleGeometry = function () {
      return {
        buildings: this.buildings,
        parks: this.parks,
        sidewalks: this.sidewalks,
        overpasses: this.overpasses,
        props: this.props,
        vRoads: this.vRoads,
        hRoads: this.hRoads
      };
    };

    data.queryBuildingsNear = function (x, y, radius) {
      const res = [];
      const r = radius || 120;
      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        if (x + r >= b.x && x - r <= b.x + b.w && y + r >= b.y && y - r <= b.y + b.h) {
          res.push(b);
        }
      }
      return res;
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
      for (let attempt = 0; attempt < 10; attempt++) {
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

  function addSidewalkProps(bx, by, bw, bh, rng, props, count) {
    for (let p = 0; p < (count || 2); p++) {
      const side = Math.floor(rng() * 4);
      let px = bx + 8;
      let py = by + 8;
      if (side === 0) {
        px = bx + 24 + rng() * Math.max(10, bw - 48);
        py = by + 7;
      } else if (side === 1) {
        px = bx + 24 + rng() * Math.max(10, bw - 48);
        py = by + bh - 7;
      } else if (side === 2) {
        px = bx + 7;
        py = by + 24 + rng() * Math.max(10, bh - 48);
      } else {
        px = bx + bw - 7;
        py = by + 24 + rng() * Math.max(10, bh - 48);
      }
      const kinds = ['cone', 'crate', 'hydrant'];
      const kind = kinds[Math.floor(rng() * kinds.length)];
      props.push({
        x: px,
        y: py,
        kind,
        radius: kind === 'crate' ? 11 : 8,
        alive: true,
        vx: 0,
        vy: 0,
        rot: rng() * Math.PI * 2,
        vrot: 0
      });
    }
  }

  // ---- Layout 1: Classic Downtown Grid ----
  function buildGridMap(cfg, theme, rng) {
    const cols = cfg.gridCols;
    const rows = cfg.gridRows;
    const roadW = cfg.roadW;
    const blockSize = cfg.blockSize;
    const step = roadW + blockSize;
    const width = cols * step + roadW;
    const height = rows * step + roadW;

    const buildings = [];
    const parks = [];
    const sidewalks = [];
    const overpasses = [];
    const props = [];
    const intersections = [];
    const vRoads = [];
    const hRoads = [];

    const roadX = (gx) => roadW * 0.5 + gx * step;
    const roadY = (gy) => roadW * 0.5 + gy * step;

    for (let gx = 0; gx <= cols; gx++) vRoads.push(roadX(gx));
    for (let gy = 0; gy <= rows; gy++) hRoads.push(roadY(gy));
    for (let gy = 0; gy <= rows; gy++) {
      for (let gx = 0; gx <= cols; gx++) {
        intersections.push({ gx, gy, x: roadX(gx), y: roadY(gy) });
      }
    }

    const mapRows = cfg.blockMap.map((r) => r.trim().split(/\s+/));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const bx = roadW + c * step;
        const by = roadW + r * step;
        const cell = (mapRows[r] && mapRows[r][c]) || 'B';

        if (cell === 'R') {
          parks.push({ x: bx, y: by, w: blockSize, h: blockSize, kind: 'plaza' });
          const mon = 68;
          buildings.push(
            makeBuilding(bx + (blockSize - mon) / 2, by + (blockSize - mon) / 2, mon, mon, 24, 'monument', rng, theme)
          );
          continue;
        }
        if (cell === 'P') {
          parks.push({ x: bx, y: by, w: blockSize, h: blockSize, kind: 'park' });
          const pad = 30;
          [
            [bx + pad, by + pad],
            [bx + blockSize - pad, by + pad],
            [bx + pad, by + blockSize - pad],
            [bx + blockSize - pad, by + blockSize - pad]
          ].forEach(([tx, ty]) => {
            props.push({ x: tx, y: ty, kind: 'tree', radius: 14, alive: true, vx: 0, vy: 0, rot: rng() * 6, vrot: 0 });
          });
          continue;
        }

        sidewalks.push({ x: bx, y: by, w: blockSize, h: blockSize });
        const m = 16;
        const ix = bx + m;
        const iy = by + m;
        const iw = blockSize - m * 2;
        const ih = blockSize - m * 2;

        if (cell === 'C') {
          const splitH = (r + c) % 2 === 0;
          const gap = 58;
          if (splitH) {
            const sh = (ih - gap) / 2;
            buildings.push(makeBuilding(ix, iy, iw, sh, 28 + rng() * 16, 'vents', rng, theme));
            buildings.push(makeBuilding(ix, iy + sh + gap, iw, sh, 28 + rng() * 16, 'skylight', rng, theme));
          } else {
            const sw = (iw - gap) / 2;
            buildings.push(makeBuilding(ix, iy, sw, ih, 28 + rng() * 16, 'vents', rng, theme));
            buildings.push(makeBuilding(ix + sw + gap, iy, sw, ih, 28 + rng() * 16, 'skylight', rng, theme));
          }
        } else {
          const tall = cell === 'T';
          buildings.push(
            makeBuilding(ix, iy, iw, ih, tall ? 56 + rng() * 20 : 32 + rng() * 16, tall ? 'helipad' : 'vents', rng, theme)
          );
        }
        addSidewalkProps(bx, by, blockSize, blockSize, rng, props, 2);
      }
    }

    (cfg.overpasses || []).forEach((ov) => {
      if (ov.orient === 'h') {
        const cx = roadW + (ov.col - 1) * step + blockSize * 0.5;
        const ry = roadY(ov.row);
        overpasses.push({ x: cx - 125, y: ry - roadW * 0.54, w: 250, h: roadW * 1.08, orient: 'h' });
      } else {
        const rx = roadX(ov.col);
        const cy = roadW + (ov.row - 1) * step + blockSize * 0.5;
        overpasses.push({ x: rx - roadW * 0.54, y: cy - 125, w: roadW * 1.08, h: 250, orient: 'v' });
      }
    });

    const checkpoints = cfg.checkpoints.map((cp, idx) => ({
      id: idx + 1,
      x: roadX(cp.gx),
      y: roadY(cp.gy),
      radius: 42,
      collected: false,
      pulse: idx * 1.2
    }));

    const playerStart = { x: roadX(cfg.playerStart.gx), y: roadY(cfg.playerStart.gy), angle: cfg.playerStart.angle };
    const er = cfg.escapeRoad;
    const escapeZone = {
      x: TK.clamp(er.gx === cols ? width - er.w - 14 : roadW + (er.gx - 1) * step + blockSize * 0.5 - er.w / 2, 14, width - er.w - 14),
      y: TK.clamp(roadW + (er.gy - 1) * step + blockSize * 0.5 - er.h / 2, 14, height - er.h - 14),
      w: er.w,
      h: er.h
    };

    return wrapBoundedMap({
      config: cfg,
      theme,
      width,
      height,
      buildings,
      parks,
      sidewalks,
      overpasses,
      props,
      intersections,
      vRoads,
      hRoads,
      checkpoints,
      playerStart,
      escapeZone,
      powerupSpots: intersections
    });
  }

  // ---- Layout 2: Harbor Docks (Long Horizontal Container Corridors) ----
  function buildHarborMap(cfg, theme, rng) {
    const width = cfg.width;
    const height = cfg.height;
    const buildings = [];
    const parks = [];
    const sidewalks = [];
    const overpasses = [];
    const props = [];

    const hRoads = [120, 560, 1030, 1500, height - 120];
    const vRoads = [120, 720, 1340, 1960, width - 120];

    // Long cargo container warehouse rows
    const rowTops = [220, 660, 1130, 1600];
    const rowH = 240;
    const colSpecs = [
      { x: 225, w: 390 },
      { x: 825, w: 410 },
      { x: 1445, w: 410 },
      { x: 2065, w: 200 }
    ];

    rowTops.forEach((ry, ri) => {
      colSpecs.forEach((col, ci) => {
        if ((ri === 1 && ci === 1) || (ri === 2 && ci === 2)) {
          // Open crane loading yard (driveable)
          parks.push({ x: col.x, y: ry, w: col.w, h: rowH, kind: 'plaza' });
          return;
        }
        sidewalks.push({ x: col.x, y: ry, w: col.w, h: rowH });
        // Stacked parallel shipping container stacks with narrow pass-through gap
        const subH = 82;
        buildings.push(makeBuilding(col.x + 14, ry + 14, col.w - 28, subH, 26 + rng() * 14, 'vents', rng, theme));
        buildings.push(makeBuilding(col.x + 14, ry + rowH - subH - 14, col.w - 28, subH, 26 + rng() * 14, 'skylight', rng, theme));
        addSidewalkProps(col.x, ry, col.w, rowH, rng, props, 2);
      });
    });

    // Overhead port gantry bridges (helicopter cover!)
    overpasses.push({ x: 320, y: 465, w: 230, h: 190, orient: 'h' });
    overpasses.push({ x: 1520, y: 465, w: 230, h: 190, orient: 'h' });
    overpasses.push({ x: 920, y: 1405, w: 230, h: 190, orient: 'h' });
    overpasses.push({ x: 1245, y: 740, w: 190, h: 220, orient: 'v' });

    const intersections = [];
    vRoads.forEach((x) => hRoads.forEach((y) => intersections.push({ x, y })));

    const checkpoints = [
      { id: 1, x: 1960, y: 560, radius: 42, collected: false, pulse: 0 },
      { id: 2, x: 1340, y: 1030, radius: 42, collected: false, pulse: 1 },
      { id: 3, x: 720, y: 1500, radius: 42, collected: false, pulse: 2 },
      { id: 4, x: 1960, y: 1500, radius: 42, collected: false, pulse: 3 }
    ];

    const playerStart = { x: 240, y: 560, angle: 0 };
    const escapeZone = { x: 18, y: 1415, w: 120, h: 170 };

    return wrapBoundedMap({
      config: cfg,
      theme,
      width,
      height,
      buildings,
      parks,
      sidewalks,
      overpasses,
      props,
      intersections,
      vRoads,
      hRoads,
      checkpoints,
      playerStart,
      escapeZone,
      powerupSpots: intersections
    });
  }

  // ---- Layout 3: Highway Ring & Central Interchange ----
  function buildHighwayMap(cfg, theme, rng) {
    const width = cfg.width;
    const height = cfg.height;
    const cx = width / 2;
    const cy = height / 2;
    const buildings = [];
    const parks = [];
    const sidewalks = [];
    const overpasses = [];
    const props = [];

    const vRoads = [150, 740, cx, width - 740, width - 150];
    const hRoads = [150, 740, cy, height - 740, height - 150];

    // Huge central circular-feeling drift interchange plaza
    parks.push({ x: cx - 220, y: cy - 220, w: 440, h: 440, kind: 'plaza' });
    buildings.push(makeBuilding(cx - 56, cy - 56, 112, 112, 48, 'helipad', rng, theme));

    // Four symmetric skyscraper quadrants around the expressway cross
    const quadCoords = [
      [270, 270],
      [width - 610, 270],
      [270, height - 610],
      [width - 610, height - 610]
    ];
    quadCoords.forEach(([qx, qy]) => {
      sidewalks.push({ x: qx, y: qy, w: 340, h: 340 });
      buildings.push(makeBuilding(qx + 18, qy + 18, 130, 145, 58, 'helipad', rng, theme));
      buildings.push(makeBuilding(qx + 190, qy + 18, 132, 132, 42, 'skylight', rng, theme));
      buildings.push(makeBuilding(qx + 18, qy + 205, 304, 116, 36, 'vents', rng, theme));
      addSidewalkProps(qx, qy, 340, 340, rng, props, 3);
    });

    // Mid-band buildings flanking central highway
    const midBlocks = [
      { x: 860, y: 270, w: 280, h: 340 },
      { x: width - 1140, y: 270, w: 280, h: 340 },
      { x: 860, y: height - 610, w: 280, h: 340 },
      { x: width - 1140, y: height - 610, w: 280, h: 340 },
      { x: 270, y: 860, w: 340, h: 280 },
      { x: width - 610, y: 860, w: 340, h: 280 },
      { x: 270, y: height - 1140, w: 340, h: 280 },
      { x: width - 610, y: height - 1140, w: 340, h: 280 }
    ];
    midBlocks.forEach((mb, idx) => {
      if (idx % 3 === 1) {
        parks.push({ x: mb.x, y: mb.y, w: mb.w, h: mb.h, kind: 'park' });
        props.push({ x: mb.x + 40, y: mb.y + 40, kind: 'tree', radius: 14, alive: true, vx: 0, vy: 0, rot: 0, vrot: 0 });
        props.push({ x: mb.x + mb.w - 40, y: mb.y + mb.h - 40, kind: 'tree', radius: 14, alive: true, vx: 0, vy: 0, rot: 1, vrot: 0 });
      } else {
        sidewalks.push({ x: mb.x, y: mb.y, w: mb.w, h: mb.h });
        buildings.push(makeBuilding(mb.x + 18, mb.y + 18, mb.w - 36, mb.h - 36, 44 + rng() * 22, 'skylight', rng, theme));
        addSidewalkProps(mb.x, mb.y, mb.w, mb.h, rng, props, 2);
      }
    });

    // 4 Giant Highway Overpasses on the four cardinal approaches
    overpasses.push({ x: cx - 105, y: 615, w: 210, h: 250, orient: 'v' });
    overpasses.push({ x: cx - 105, y: height - 865, w: 210, h: 250, orient: 'v' });
    overpasses.push({ x: 615, y: cy - 105, w: 250, h: 210, orient: 'h' });
    overpasses.push({ x: width - 865, y: cy - 105, w: 250, h: 210, orient: 'h' });

    const intersections = [];
    vRoads.forEach((x) => hRoads.forEach((y) => {
      if (TK.dist(x, y, cx, cy) > 120) intersections.push({ x, y });
    }));

    const checkpoints = [
      { id: 1, x: 740, y: 150, radius: 44, collected: false, pulse: 0 },
      { id: 2, x: width - 150, y: 740, radius: 44, collected: false, pulse: 1 },
      { id: 3, x: width - 740, y: height - 150, radius: 44, collected: false, pulse: 2 },
      { id: 4, x: 150, y: height - 740, radius: 44, collected: false, pulse: 3 }
    ];

    const playerStart = { x: 150, y: cy, angle: 0 };
    const escapeZone = { x: width - 138, y: cy - 85, w: 120, h: 170 };

    return wrapBoundedMap({
      config: cfg,
      theme,
      width,
      height,
      buildings,
      parks,
      sidewalks,
      overpasses,
      props,
      intersections,
      vRoads,
      hRoads,
      checkpoints,
      playerStart,
      escapeZone,
      powerupSpots: intersections
    });
  }

  // ---- Layout 4: Desert Canyon (Wide open drift flats + giant mesa rocks) ----
  function buildCanyonMap(cfg, theme, rng) {
    const width = cfg.width;
    const height = cfg.height;
    const buildings = [];
    const parks = [];
    const sidewalks = [];
    const overpasses = [];
    const props = [];

    const vRoads = [160, 900, 1780, width - 160];
    const hRoads = [160, 780, 1540, height - 160];

    // Large organic-placed desert mesa blocks with wide sweeping gaps
    const mesas = [
      { x: 310, y: 290, w: 420, h: 280, hgt: 52 },
      { x: 1080, y: 270, w: 500, h: 240, hgt: 62 },
      { x: 1960, y: 310, w: 410, h: 310, hgt: 48 },
      { x: 340, y: 950, w: 360, h: 420, hgt: 55 },
      { x: 1120, y: 940, w: 440, h: 380, hgt: 68 },
      { x: 1980, y: 960, w: 390, h: 400, hgt: 50 },
      { x: 310, y: 1710, w: 450, h: 290, hgt: 46 },
      { x: 1090, y: 1720, w: 510, h: 280, hgt: 58 },
      { x: 1970, y: 1700, w: 400, h: 310, hgt: 44 }
    ];

    mesas.forEach((m, i) => {
      if (i === 4) {
        // Center desert oasis / open rally bowl with twin rock pillars
        parks.push({ x: m.x - 40, y: m.y - 30, w: m.w + 80, h: m.h + 60, kind: 'park' });
        buildings.push(makeBuilding(m.x + 20, m.y + 40, 140, 140, 56, 'monument', rng, theme));
        buildings.push(makeBuilding(m.x + 270, m.y + 200, 140, 140, 56, 'monument', rng, theme));
        return;
      }
      sidewalks.push({ x: m.x - 16, y: m.y - 16, w: m.w + 32, h: m.h + 32 });
      buildings.push(makeBuilding(m.x, m.y, m.w, m.h, m.hgt, 'vents', rng, theme));
      addSidewalkProps(m.x - 16, m.y - 16, m.w + 32, m.h + 32, rng, props, 2);
    });

    // Canyon rock arches / highway bridges
    overpasses.push({ x: 800, y: 400, w: 200, h: 260, orient: 'v' });
    overpasses.push({ x: 1680, y: 1080, w: 200, h: 260, orient: 'v' });
    overpasses.push({ x: 420, y: 685, w: 260, h: 190, orient: 'h' });
    overpasses.push({ x: 1210, y: 1445, w: 260, h: 190, orient: 'h' });

    const intersections = [];
    vRoads.forEach((x) => hRoads.forEach((y) => intersections.push({ x, y })));

    const checkpoints = [
      { id: 1, x: 900, y: 160, radius: 44, collected: false, pulse: 0 },
      { id: 2, x: 2520, y: 780, radius: 44, collected: false, pulse: 1 },
      { id: 3, x: 1780, y: 1540, radius: 44, collected: false, pulse: 2 },
      { id: 4, x: 900, y: height - 160, radius: 44, collected: false, pulse: 3 },
      { id: 5, x: 160, y: 1540, radius: 44, collected: false, pulse: 4 }
    ];

    const playerStart = { x: 160, y: 780, angle: 0 };
    const escapeZone = { x: 1695, y: 18, w: 170, h: 120 };

    return wrapBoundedMap({
      config: cfg,
      theme,
      width,
      height,
      buildings,
      parks,
      sidewalks,
      overpasses,
      props,
      intersections,
      vRoads,
      hRoads,
      checkpoints,
      playerStart,
      escapeZone,
      powerupSpots: intersections
    });
  }

  // ---- Layout 5: Asymmetric Old-Town Maze ----
  function buildMazeMap(cfg, theme, rng) {
    const width = cfg.width;
    const height = cfg.height;
    const buildings = [];
    const parks = [];
    const sidewalks = [];
    const overpasses = [];
    const props = [];

    const vRoads = [140, 620, 1140, 1660, 2140, width - 140];
    const hRoads = [140, 620, 1140, 1660, 2140, height - 140];

    // Staggered brick-pattern L-blocks & split alleys
    for (let r = 0; r < hRoads.length - 1; r++) {
      for (let c = 0; c < vRoads.length - 1; c++) {
        const x1 = vRoads[c] + 95;
        const x2 = vRoads[c + 1] - 95;
        const y1 = hRoads[r] + 95;
        const y2 = hRoads[r + 1] - 95;
        const bw = x2 - x1;
        const bh = y2 - y1;
        if (bw < 120 || bh < 120) continue;

        if ((r === 2 && c === 2) || (r === 0 && c === 3) || (r === 3 && c === 1)) {
          parks.push({ x: x1, y: y1, w: bw, h: bh, kind: 'park' });
          props.push({ x: x1 + 36, y: y1 + 36, kind: 'tree', radius: 14, alive: true, vx: 0, vy: 0, rot: 0, vrot: 0 });
          props.push({ x: x2 - 36, y: y2 - 36, kind: 'tree', radius: 14, alive: true, vx: 0, vy: 0, rot: 2, vrot: 0 });
          continue;
        }

        sidewalks.push({ x: x1, y: y1, w: bw, h: bh });
        const pad = 14;
        const pattern = (r * 3 + c * 5) % 4;

        if (pattern === 0) {
          // L-shape split
          buildings.push(makeBuilding(x1 + pad, y1 + pad, bw - pad * 2, bh * 0.42, 42, 'vents', rng, theme));
          buildings.push(makeBuilding(x1 + pad, y1 + bh * 0.62, bw * 0.44, bh * 0.34, 34, 'skylight', rng, theme));
        } else if (pattern === 1) {
          // Vertical split alley
          const sw = (bw - pad * 2 - 64) / 2;
          buildings.push(makeBuilding(x1 + pad, y1 + pad, sw, bh - pad * 2, 38, 'vents', rng, theme));
          buildings.push(makeBuilding(x1 + pad + sw + 64, y1 + pad, sw, bh - pad * 2, 48, 'helipad', rng, theme));
        } else if (pattern === 2) {
          // Diagonal opposite pair
          buildings.push(makeBuilding(x1 + pad, y1 + pad, bw * 0.42, bh * 0.42, 36, 'skylight', rng, theme));
          buildings.push(makeBuilding(x2 - bw * 0.42 - pad, y2 - bh * 0.42 - pad, bw * 0.42, bh * 0.42, 52, 'vents', rng, theme));
        } else {
          buildings.push(makeBuilding(x1 + pad, y1 + pad, bw - pad * 2, bh - pad * 2, 54, 'helipad', rng, theme));
        }
        addSidewalkProps(x1, y1, bw, bh, rng, props, 1);
      }
    }

    overpasses.push({ x: 750, y: 525, w: 240, h: 190, orient: 'h' });
    overpasses.push({ x: 1760, y: 1045, w: 240, h: 190, orient: 'h' });
    overpasses.push({ x: 1045, y: 1280, w: 190, h: 240, orient: 'v' });
    overpasses.push({ x: 525, y: 1780, w: 190, h: 240, orient: 'v' });
    overpasses.push({ x: 1280, y: 2045, w: 240, h: 190, orient: 'h' });

    const intersections = [];
    vRoads.forEach((x) => hRoads.forEach((y) => intersections.push({ x, y })));

    const checkpoints = [
      { id: 1, x: 2140, y: 620, radius: 42, collected: false, pulse: 0 },
      { id: 2, x: 1660, y: 1660, radius: 42, collected: false, pulse: 1 },
      { id: 3, x: 1140, y: 1140, radius: 42, collected: false, pulse: 2 },
      { id: 4, x: 620, y: 2140, radius: 42, collected: false, pulse: 3 },
      { id: 5, x: 620, y: 620, radius: 42, collected: false, pulse: 4 }
    ];

    const playerStart = { x: 140, y: 140, angle: 0 };
    const escapeZone = { x: width - 138, y: 1575, w: 120, h: 170 };

    return wrapBoundedMap({
      config: cfg,
      theme,
      width,
      height,
      buildings,
      parks,
      sidewalks,
      overpasses,
      props,
      intersections,
      vRoads,
      hRoads,
      checkpoints,
      playerStart,
      escapeZone,
      powerupSpots: intersections
    });
  }

  // ---- Layout 6: Metro Arena (Huge Open Central Stadium + Skyscraper Ring) ----
  function buildArenaMap(cfg, theme, rng) {
    const width = cfg.width;
    const height = cfg.height;
    const cx = width / 2;
    const cy = height / 2;
    const buildings = [];
    const parks = [];
    const sidewalks = [];
    const overpasses = [];
    const props = [];

    const vRoads = [150, 740, cx, width - 740, width - 150];
    const hRoads = [150, 740, cy, height - 740, height - 150];

    // Massive open central Arena courtyard for intense 3-helicopter dogfights!
    parks.push({ x: 845, y: 845, w: width - 1690, h: height - 1690, kind: 'plaza' });
    // Four symmetrical arena corner pillars
    const pOff = 230;
    [
      [cx - pOff, cy - pOff],
      [cx + pOff, cy - pOff],
      [cx - pOff, cy + pOff],
      [cx + pOff, cy + pOff]
    ].forEach(([px, py]) => {
      buildings.push(makeBuilding(px - 46, py - 46, 92, 92, 60, 'monument', rng, theme));
    });

    // Outer perimeter skyscraper ring
    const outerSlots = [
      { x: 265, y: 265, w: 360, h: 360 },
      { x: 855, y: 265, w: 310, h: 360 },
      { x: width - 1165, y: 265, w: 310, h: 360 },
      { x: width - 625, y: 265, w: 360, h: 360 },

      { x: 265, y: 855, w: 360, h: 310 },
      { x: width - 625, y: 855, w: 360, h: 310 },
      { x: 265, y: height - 1165, w: 360, h: 310 },
      { x: width - 625, y: height - 1165, w: 360, h: 310 },

      { x: 265, y: height - 625, w: 360, h: 360 },
      { x: 855, y: height - 625, w: 310, h: 360 },
      { x: width - 1165, y: height - 625, w: 310, h: 360 },
      { x: width - 625, y: height - 625, w: 360, h: 360 }
    ];

    outerSlots.forEach((s, idx) => {
      sidewalks.push({ x: s.x, y: s.y, w: s.w, h: s.h });
      if (idx % 2 === 0) {
        buildings.push(makeBuilding(s.x + 18, s.y + 18, s.w - 36, s.h - 36, 62 + rng() * 20, 'helipad', rng, theme));
      } else {
        const half = (s.w - 36 - 58) / 2;
        buildings.push(makeBuilding(s.x + 18, s.y + 18, half, s.h - 36, 48, 'skylight', rng, theme));
        buildings.push(makeBuilding(s.x + 18 + half + 58, s.y + 18, half, s.h - 36, 52, 'vents', rng, theme));
      }
      addSidewalkProps(s.x, s.y, s.w, s.h, rng, props, 2);
    });

    // 6 Tactical Overpasses around the Arena ring
    overpasses.push({ x: 340, y: 645, w: 240, h: 190, orient: 'h' });
    overpasses.push({ x: width - 580, y: 645, w: 240, h: 190, orient: 'h' });
    overpasses.push({ x: 340, y: height - 835, w: 240, h: 190, orient: 'h' });
    overpasses.push({ x: width - 580, y: height - 835, w: 240, h: 190, orient: 'h' });
    overpasses.push({ x: cx - 105, y: 340, w: 210, h: 240, orient: 'v' });
    overpasses.push({ x: cx - 105, y: height - 580, w: 210, h: 240, orient: 'v' });

    const intersections = [];
    vRoads.forEach((x) => hRoads.forEach((y) => intersections.push({ x, y })));

    const checkpoints = [
      { id: 1, x: cx, y: cy, radius: 46, collected: false, pulse: 0 },
      { id: 2, x: width - 740, y: 150, radius: 44, collected: false, pulse: 1 },
      { id: 3, x: width - 150, y: cy, radius: 44, collected: false, pulse: 2 },
      { id: 4, x: width - 740, y: height - 150, radius: 44, collected: false, pulse: 3 },
      { id: 5, x: 740, y: height - 150, radius: 44, collected: false, pulse: 4 },
      { id: 6, x: 150, y: 740, radius: 44, collected: false, pulse: 5 }
    ];

    const playerStart = { x: 150, y: 150, angle: 0 };
    const escapeZone = { x: cx - 85, y: height - 138, w: 170, h: 120 };

    return wrapBoundedMap({
      config: cfg,
      theme,
      width,
      height,
      buildings,
      parks,
      sidewalks,
      overpasses,
      props,
      intersections,
      vRoads,
      hRoads,
      checkpoints,
      playerStart,
      escapeZone,
      powerupSpots: intersections
    });
  }

  TK.buildLevelMap = function (levelCfg, overrideThemeId) {
    const rng = mulberry32(levelCfg.seed);
    const themeId = overrideThemeId || levelCfg.defaultTheme || 'downtown';
    const theme = TK.THEMES[themeId] || TK.THEMES.downtown;

    switch (levelCfg.layout) {
      case 'harbor':
        return buildHarborMap(levelCfg, theme, rng);
      case 'highway':
        return buildHighwayMap(levelCfg, theme, rng);
      case 'canyon':
        return buildCanyonMap(levelCfg, theme, rng);
      case 'maze':
        return buildMazeMap(levelCfg, theme, rng);
      case 'arena':
        return buildArenaMap(levelCfg, theme, rng);
      default:
        return buildGridMap(levelCfg, theme, rng);
    }
  };

  // =========================================================
  // INFINITE PROCEDURAL WORLD (SINIRSIZ HARİTA!)
  // =========================================================
  class InfiniteWorld {
    constructor(themeId, seed) {
      this.infinite = true;
      this.seed = seed || Math.floor(Math.random() * 100000);
      this.theme = TK.THEMES[themeId] || TK.THEMES.notebook;
      this.chunkSize = 520;
      this.roadW = 190;
      this.blockSize = this.chunkSize - this.roadW; // 330px block + 190px wide avenue!
      this.chunks = new Map();

      // Virtual bounds only for legacy references
      this.width = 0;
      this.height = 0;
      this.checkpoints = [];
      this.escapeZone = null;

      // Start cleanly in the middle of the intersection at chunk (0, 0)
      this.playerStart = {
        x: this.roadW * 0.5,
        y: this.roadW * 0.5,
        angle: 0
      };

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

      const buildings = [];
      const parks = [];
      const sidewalks = [];
      const overpasses = [];
      const props = [];

      // Keep starting intersection (0,0) extra open & welcoming
      const isOrigin = cx === 0 && cy === 0;
      const roll = isOrigin ? 0.92 : rng();

      if (roll < 0.14) {
        // Open park with trees
        parks.push({ x: bx, y: by, w: bs, h: bs, kind: 'park' });
        const pad = 34;
        [
          [bx + pad, by + pad],
          [bx + bs - pad, by + pad],
          [bx + pad, by + bs - pad],
          [bx + bs - pad, by + bs - pad]
        ].forEach(([tx, ty]) => {
          props.push({ x: tx, y: ty, kind: 'tree', radius: 14, alive: true, vx: 0, vy: 0, rot: rng() * 6, vrot: 0 });
        });
      } else if (roll < 0.25) {
        // Roundabout plaza
        parks.push({ x: bx, y: by, w: bs, h: bs, kind: 'plaza' });
        const mon = 74;
        buildings.push(
          makeBuilding(bx + (bs - mon) / 2, by + (bs - mon) / 2, mon, mon, 28, 'monument', rng, this.theme)
        );
      } else if (roll < 0.48) {
        // Split twin buildings with shortcut alley
        sidewalks.push({ x: bx, y: by, w: bs, h: bs });
        const m = 16;
        const iw = bs - m * 2;
        const ih = bs - m * 2;
        const gap = 66;
        if ((cx + cy) % 2 === 0) {
          const sh = (ih - gap) / 2;
          buildings.push(makeBuilding(bx + m, by + m, iw, sh, 30 + rng() * 18, 'vents', rng, this.theme));
          buildings.push(makeBuilding(bx + m, by + m + sh + gap, iw, sh, 32 + rng() * 18, 'skylight', rng, this.theme));
        } else {
          const sw = (iw - gap) / 2;
          buildings.push(makeBuilding(bx + m, by + m, sw, ih, 30 + rng() * 18, 'vents', rng, this.theme));
          buildings.push(makeBuilding(bx + m + sw + gap, by + m, sw, ih, 32 + rng() * 18, 'skylight', rng, this.theme));
        }
        addSidewalkProps(bx, by, bs, bs, rng, props, 2);
      } else if (roll < 0.65) {
        // L-shaped courtyard block
        sidewalks.push({ x: bx, y: by, w: bs, h: bs });
        const m = 16;
        const iw = bs - m * 2;
        buildings.push(makeBuilding(bx + m, by + m, iw, 118, 42 + rng() * 16, 'skylight', rng, this.theme));
        buildings.push(makeBuilding(bx + m, by + m + 178, 126, 120, 32 + rng() * 16, 'vents', rng, this.theme));
        addSidewalkProps(bx, by, bs, bs, rng, props, 2);
      } else if (roll < 0.88) {
        // Single city skyscraper / block
        sidewalks.push({ x: bx, y: by, w: bs, h: bs });
        const m = 18;
        const tall = rng() > 0.45;
        buildings.push(
          makeBuilding(
            bx + m,
            by + m,
            bs - m * 2,
            bs - m * 2,
            tall ? 54 + rng() * 24 : 32 + rng() * 16,
            tall ? 'helipad' : 'vents',
            rng,
            this.theme
          )
        );
        addSidewalkProps(bx, by, bs, bs, rng, props, 2);
      } else {
        // Wide open drift lot!
        parks.push({ x: bx, y: by, w: bs, h: bs, kind: 'plaza' });
      }

      // Periodically place a Highway Overpass over the chunk's road for helicopter cover!
      if (!isOrigin && ((cx * 7 + cy * 13) & 3) === 0) {
        if ((cx + cy) % 2 === 0) {
          overpasses.push({
            x: bx + bs * 0.5 - 125,
            y: oy - 8,
            w: 250,
            h: this.roadW + 16,
            orient: 'h'
          });
        } else {
          overpasses.push({
            x: ox - 8,
            y: by + bs * 0.5 - 125,
            w: this.roadW + 16,
            h: 250,
            orient: 'v'
          });
        }
      }

      ch = {
        cx,
        cy,
        ox,
        oy,
        roadCenterX: ox + this.roadW * 0.5,
        roadCenterY: oy + this.roadW * 0.5,
        buildings,
        parks,
        sidewalks,
        overpasses,
        props
      };
      this.chunks.set(key, ch);

      // Keep cache bounded so memory stays tiny even after driving for hours
      if (this.chunks.size > 140) {
        const firstKey = this.chunks.keys().next().value;
        this.chunks.delete(firstKey);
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
      const r = this._chunkRange(
        viewBounds.minX - 180,
        viewBounds.maxX + 180,
        viewBounds.minY - 180,
        viewBounds.maxY + 180
      );
      const buildings = [];
      const parks = [];
      const sidewalks = [];
      const overpasses = [];
      const props = [];
      const vRoads = [];
      const hRoads = [];

      for (let cx = r.cMinX; cx <= r.cMaxX; cx++) {
        vRoads.push(cx * this.chunkSize + this.roadW * 0.5);
      }
      for (let cy = r.cMinY; cy <= r.cMaxY; cy++) {
        hRoads.push(cy * this.chunkSize + this.roadW * 0.5);
      }

      for (let cy = r.cMinY; cy <= r.cMaxY; cy++) {
        for (let cx = r.cMinX; cx <= r.cMaxX; cx++) {
          const ch = this._getChunk(cx, cy);
          for (let i = 0; i < ch.buildings.length; i++) buildings.push(ch.buildings[i]);
          for (let i = 0; i < ch.parks.length; i++) parks.push(ch.parks[i]);
          for (let i = 0; i < ch.sidewalks.length; i++) sidewalks.push(ch.sidewalks[i]);
          for (let i = 0; i < ch.overpasses.length; i++) overpasses.push(ch.overpasses[i]);
          for (let i = 0; i < ch.props.length; i++) props.push(ch.props[i]);
        }
      }

      return { buildings, parks, sidewalks, overpasses, props, vRoads, hRoads };
    }

    queryBuildingsNear(x, y, radius) {
      const rad = radius || 130;
      const r = this._chunkRange(x - rad, x + rad, y - rad, y + rad);
      const res = [];
      for (let cy = r.cMinY; cy <= r.cMaxY; cy++) {
        for (let cx = r.cMinX; cx <= r.cMaxX; cx++) {
          const ch = this._getChunk(cx, cy);
          for (let i = 0; i < ch.buildings.length; i++) {
            const b = ch.buildings[i];
            if (x + rad >= b.x && x - rad <= b.x + b.w && y + rad >= b.y && y - rad <= b.y + b.h) {
              res.push(b);
            }
          }
        }
      }
      return res;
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
          if (d >= minDist && d <= maxDist) {
            candidates.push({ x: ix, y: iy });
          }
        }
      }
      if (candidates.length > 0) {
        return candidates[Math.floor(Math.random() * candidates.length)];
      }
      return {
        x: (pcx + 1) * this.chunkSize + this.roadW * 0.5,
        y: (pcy + 1) * this.chunkSize + this.roadW * 0.5
      };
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
