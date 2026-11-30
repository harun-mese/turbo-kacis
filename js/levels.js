(function () {
  const TK = (window.TurboKacis = window.TurboKacis || {});

  // Deterministic pseudo-random generator for consistent city layouts per level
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

  TK.LEVELS = [
    {
      id: 1,
      name: 'ŞEHİR MERKEZİ',
      subtitle: 'İlk takip başlıyor! Polis arabalarından ve gözcü helikopterden kaç.',
      theme: 'downtown',
      seed: 101,
      gridCols: 5,
      gridRows: 5,
      roadW: 185,
      blockSize: 235,
      wantedStars: 2,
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
      name: 'SANAYİ LİMANI',
      subtitle: 'Konteyner blokları arasında hızlı önleme araçları ve tuzakçı helikopter!',
      theme: 'industrial',
      seed: 202,
      gridCols: 5,
      gridRows: 5,
      roadW: 180,
      blockSize: 245,
      wantedStars: 3,
      maxPoliceCars: 5,
      initialPolice: ['patrol', 'patrol', 'interceptor'],
      policePool: ['patrol', 'patrol', 'interceptor'],
      spawnInterval: 5.8,
      heliCount: 1,
      heliAggression: 0.92,
      heliHazardType: 'spikes',
      checkpoints: [
        { gx: 4, gy: 1 },
        { gx: 3, gy: 3 },
        { gx: 1, gy: 4 },
        { gx: 4, gy: 5 }
      ],
      playerStart: { gx: 1, gy: 2, angle: 0 },
      escapeRoad: { gx: 0, gy: 4.5, w: 120, h: 170 },
      blockMap: [
        'C B C B T',
        'B P B C B',
        'C B R B C',
        'B C B P B',
        'T B C B C'
      ],
      overpasses: [
        { orient: 'h', col: 2, row: 1 },
        { orient: 'v', col: 4, row: 2 },
        { orient: 'h', col: 3, row: 4 },
        { orient: 'v', col: 1, row: 3 }
      ],
      parTime: 65
    },
    {
      id: 3,
      name: 'NEON GECE BULVARI',
      subtitle: 'Karanlık sokaklarda çift helikopter projektörü ve hızlı önleme ekibi!',
      theme: 'neon_night',
      seed: 303,
      gridCols: 6,
      gridRows: 5,
      roadW: 180,
      blockSize: 235,
      wantedStars: 3,
      maxPoliceCars: 6,
      initialPolice: ['patrol', 'interceptor', 'interceptor'],
      policePool: ['patrol', 'interceptor', 'interceptor'],
      spawnInterval: 5.2,
      heliCount: 2,
      heliAggression: 0.95,
      heliHazardType: 'emp',
      checkpoints: [
        { gx: 2, gy: 1 },
        { gx: 5, gy: 1 },
        { gx: 5, gy: 4 },
        { gx: 2, gy: 4 }
      ],
      playerStart: { gx: 1, gy: 3, angle: 0 },
      escapeRoad: { gx: 6, gy: 2.5, w: 120, h: 170 },
      blockMap: [
        'T B P T B T',
        'B C B C P B',
        'P B T R B T',
        'B T C B C B',
        'T B P B T B'
      ],
      overpasses: [
        { orient: 'h', col: 2, row: 2 },
        { orient: 'h', col: 4, row: 2 },
        { orient: 'v', col: 3, row: 3 },
        { orient: 'h', col: 5, row: 4 }
      ],
      parTime: 72
    },
    {
      id: 4,
      name: 'KANYON OTOBANI',
      subtitle: 'Gün batımında zırhlı SWAT kamyonetleri barikat kuruyor!',
      theme: 'canyon',
      seed: 404,
      gridCols: 6,
      gridRows: 5,
      roadW: 185,
      blockSize: 240,
      wantedStars: 4,
      maxPoliceCars: 6,
      initialPolice: ['interceptor', 'patrol', 'swat'],
      policePool: ['patrol', 'interceptor', 'swat'],
      spawnInterval: 5.0,
      heliCount: 2,
      heliAggression: 1.05,
      heliHazardType: 'emp',
      checkpoints: [
        { gx: 1, gy: 1 },
        { gx: 4, gy: 1 },
        { gx: 5, gy: 3 },
        { gx: 3, gy: 4 },
        { gx: 1, gy: 4 }
      ],
      playerStart: { gx: 3, gy: 2, angle: -Math.PI / 2 },
      escapeRoad: { gx: 3.5, gy: 0, w: 170, h: 120 },
      blockMap: [
        'B P B C P B',
        'C B R B C T',
        'P C B P B C',
        'B T C B R B',
        'C P B C B P'
      ],
      overpasses: [
        { orient: 'h', col: 1, row: 2 },
        { orient: 'h', col: 4, row: 2 },
        { orient: 'v', col: 2, row: 3 },
        { orient: 'v', col: 5, row: 2 }
      ],
      parTime: 80
    },
    {
      id: 5,
      name: 'FİNANS KULELERİ',
      subtitle: 'Gökdelen kanyonu! Üst geçitleri kullanarak 2 agresif helikopteri atlat.',
      theme: 'metro',
      seed: 505,
      gridCols: 6,
      gridRows: 6,
      roadW: 175,
      blockSize: 240,
      wantedStars: 4,
      maxPoliceCars: 7,
      initialPolice: ['interceptor', 'interceptor', 'swat', 'patrol'],
      policePool: ['patrol', 'interceptor', 'interceptor', 'swat'],
      spawnInterval: 4.6,
      heliCount: 2,
      heliAggression: 1.15,
      heliHazardType: 'emp',
      checkpoints: [
        { gx: 5, gy: 1 },
        { gx: 5, gy: 5 },
        { gx: 3, gy: 3 },
        { gx: 1, gy: 5 },
        { gx: 1, gy: 2 }
      ],
      playerStart: { gx: 1, gy: 1, angle: 0 },
      escapeRoad: { gx: 6, gy: 3.5, w: 120, h: 170 },
      blockMap: [
        'T T B P T T',
        'T C T B C T',
        'B T R T B P',
        'P B T R T B',
        'T C B T C T',
        'T B P B T T'
      ],
      overpasses: [
        { orient: 'h', col: 2, row: 1 },
        { orient: 'v', col: 4, row: 2 },
        { orient: 'h', col: 2, row: 4 },
        { orient: 'h', col: 5, row: 4 },
        { orient: 'v', col: 3, row: 5 }
      ],
      parTime: 88
    },
    {
      id: 6,
      name: 'KIRMIZI ALARM',
      subtitle: 'Fırtınalı büyük final! 3 polis helikopteri ve tüm elit ekipler peşinde.',
      theme: 'red_alert',
      seed: 606,
      gridCols: 6,
      gridRows: 6,
      roadW: 178,
      blockSize: 240,
      wantedStars: 5,
      maxPoliceCars: 8,
      initialPolice: ['interceptor', 'interceptor', 'swat', 'patrol'],
      policePool: ['interceptor', 'interceptor', 'swat', 'patrol'],
      spawnInterval: 4.1,
      heliCount: 3,
      heliAggression: 1.25,
      heliHazardType: 'emp',
      checkpoints: [
        { gx: 5, gy: 1 },
        { gx: 3, gy: 2 },
        { gx: 5, gy: 4 },
        { gx: 2, gy: 5 },
        { gx: 1, gy: 3 },
        { gx: 4, gy: 5 }
      ],
      playerStart: { gx: 1, gy: 1, angle: 0 },
      escapeRoad: { gx: 3.5, gy: 6, w: 170, h: 120 },
      blockMap: [
        'T B T P T B',
        'B C R B C T',
        'T B T C B P',
        'P C B T R B',
        'T B C B T C',
        'B T P T B T'
      ],
      overpasses: [
        { orient: 'h', col: 2, row: 1 },
        { orient: 'h', col: 4, row: 2 },
        { orient: 'v', col: 2, row: 3 },
        { orient: 'h', col: 3, row: 4 },
        { orient: 'v', col: 5, row: 4 },
        { orient: 'h', col: 1, row: 5 }
      ],
      parTime: 98
    }
  ];

  /**
   * Builds full world geometry for a given level config.
   */
  TK.buildLevelMap = function (levelCfg) {
    const rng = mulberry32(levelCfg.seed);
    const theme = TK.THEMES[levelCfg.theme] || TK.THEMES.downtown;
    const cols = levelCfg.gridCols;
    const rows = levelCfg.gridRows;
    const roadW = levelCfg.roadW;
    const blockSize = levelCfg.blockSize;
    const step = roadW + blockSize;

    const width = cols * step + roadW;
    const height = rows * step + roadW;

    const buildings = [];
    const parks = [];
    const sidewalks = [];
    const overpasses = [];
    const props = [];
    const intersections = [];

    // Road center helper: gx in [0..cols], gy in [0..rows]
    function roadCenterX(gx) {
      return roadW * 0.5 + gx * step;
    }
    function roadCenterY(gy) {
      return roadW * 0.5 + gy * step;
    }

    // Collect intersections
    for (let gy = 0; gy <= rows; gy++) {
      for (let gx = 0; gx <= cols; gx++) {
        intersections.push({
          gx,
          gy,
          x: roadCenterX(gx),
          y: roadCenterY(gy)
        });
      }
    }

    // Parse block blueprint
    const mapRows = levelCfg.blockMap.map((r) => r.trim().split(/\s+/));

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const bx = roadW + c * step;
        const by = roadW + r * step;
        const cell = (mapRows[r] && mapRows[r][c]) || 'B';

        if (cell === 'R') {
          // Open intersection plaza / roundabout with a small central monument
          parks.push({ x: bx, y: by, w: blockSize, h: blockSize, kind: 'plaza' });
          const mon = 68;
          buildings.push({
            x: bx + (blockSize - mon) / 2,
            y: by + (blockSize - mon) / 2,
            w: mon,
            h: mon,
            height: 22,
            roofColor: theme.curb,
            sideColor: theme.buildingSide,
            neon: theme.neonTrim ? theme.neonTrim[Math.floor(rng() * theme.neonTrim.length)] : null,
            roofStyle: 'monument'
          });
          continue;
        }

        if (cell === 'P') {
          // Open driveable park with decorative trees around corners (small hitboxes)
          parks.push({ x: bx, y: by, w: blockSize, h: blockSize, kind: 'park' });
          const pad = 28;
          const treeSpots = [
            { x: bx + pad, y: by + pad },
            { x: bx + blockSize - pad, y: by + pad },
            { x: bx + pad, y: by + blockSize - pad },
            { x: bx + blockSize - pad, y: by + blockSize - pad }
          ];
          treeSpots.forEach((ts) => {
            props.push({
              x: ts.x,
              y: ts.y,
              kind: 'tree',
              radius: 14,
              solid: false,
              alive: true,
              vx: 0,
              vy: 0,
              rot: rng() * Math.PI * 2,
              vrot: 0
            });
          });
          continue;
        }

        // Sidewalk pad around buildings
        sidewalks.push({ x: bx, y: by, w: blockSize, h: blockSize });

        const margin = 16;
        const innerX = bx + margin;
        const innerY = by + margin;
        const innerW = blockSize - margin * 2;
        const innerH = blockSize - margin * 2;

        if (cell === 'C') {
          // Split twin buildings with a driveable center shortcut alley or cargo lane
          const splitHoriz = (r + c) % 2 === 0;
          const gap = 58;
          if (splitHoriz) {
            const subH = (innerH - gap) / 2;
            for (let i = 0; i < 2; i++) {
              buildings.push({
                x: innerX,
                y: innerY + i * (subH + gap),
                w: innerW,
                h: subH,
                height: 26 + rng() * 18,
                roofColor: theme.buildingRoofs[Math.floor(rng() * theme.buildingRoofs.length)],
                sideColor: theme.buildingSide,
                neon: theme.neonTrim ? theme.neonTrim[Math.floor(rng() * theme.neonTrim.length)] : null,
                roofStyle: rng() > 0.5 ? 'vents' : 'skylight'
              });
            }
          } else {
            const subW = (innerW - gap) / 2;
            for (let i = 0; i < 2; i++) {
              buildings.push({
                x: innerX + i * (subW + gap),
                y: innerY,
                w: subW,
                h: innerH,
                height: 26 + rng() * 18,
                roofColor: theme.buildingRoofs[Math.floor(rng() * theme.buildingRoofs.length)],
                sideColor: theme.buildingSide,
                neon: theme.neonTrim ? theme.neonTrim[Math.floor(rng() * theme.neonTrim.length)] : null,
                roofStyle: rng() > 0.5 ? 'vents' : 'skylight'
              });
            }
          }
        } else {
          // Single block building ('B' or tall skyscraper 'T')
          const isTall = cell === 'T';
          buildings.push({
            x: innerX,
            y: innerY,
            w: innerW,
            h: innerH,
            height: isTall ? 52 + rng() * 24 : 30 + rng() * 18,
            roofColor: theme.buildingRoofs[Math.floor(rng() * theme.buildingRoofs.length)],
            sideColor: theme.buildingSide,
            neon: theme.neonTrim ? theme.neonTrim[Math.floor(rng() * theme.neonTrim.length)] : null,
            roofStyle: isTall ? 'helipad' : rng() > 0.5 ? 'vents' : 'skylight'
          });
        }

        // Add destructible street props along sidewalks (cones, crates, hydrants)
        const propCount = 2;
        for (let p = 0; p < propCount; p++) {
          const side = Math.floor(rng() * 4);
          let px = bx + 10;
          let py = by + 10;
          if (side === 0) {
            px = bx + 28 + rng() * (blockSize - 56);
            py = by + 7;
          } else if (side === 1) {
            px = bx + 28 + rng() * (blockSize - 56);
            py = by + blockSize - 7;
          } else if (side === 2) {
            px = bx + 7;
            py = by + 28 + rng() * (blockSize - 56);
          } else {
            px = bx + blockSize - 7;
            py = by + 28 + rng() * (blockSize - 56);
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
    }

    // Build Covered Overpasses / Tunnels (player drives safely underneath to hide from helicopters!)
    (levelCfg.overpasses || []).forEach((ov) => {
      if (ov.orient === 'h') {
        const cx = roadW + (ov.col - 1) * step + blockSize * 0.5;
        const ry = roadCenterY(ov.row);
        overpasses.push({
          x: cx - 125,
          y: ry - roadW * 0.54,
          w: 250,
          h: roadW * 1.08,
          orient: 'h'
        });
      } else {
        const rx = roadCenterX(ov.col);
        const cy = roadW + (ov.row - 1) * step + blockSize * 0.5;
        overpasses.push({
          x: rx - roadW * 0.54,
          y: cy - 125,
          w: roadW * 1.08,
          h: 250,
          orient: 'v'
        });
      }
    });

    // Checkpoints
    const checkpoints = levelCfg.checkpoints.map((cp, idx) => ({
      id: idx + 1,
      x: roadCenterX(cp.gx),
      y: roadCenterY(cp.gy),
      radius: 42,
      collected: false,
      pulse: idx * 1.2
    }));

    // Player spawn
    const playerStart = {
      x: roadCenterX(levelCfg.playerStart.gx),
      y: roadCenterY(levelCfg.playerStart.gy),
      angle: levelCfg.playerStart.angle
    };

    // Escape Extraction Zone
    const er = levelCfg.escapeRoad;
    const escX =
      er.gx === 0
        ? 14
        : er.gx === cols
        ? width - er.w - 14
        : roadW + (er.gx - 1) * step + blockSize * 0.5 - er.w * 0.5;
    const escY =
      er.gy === 0
        ? 14
        : er.gy === rows
        ? height - er.h - 14
        : roadW + (er.gy - 1) * step + blockSize * 0.5 - er.h * 0.5;

    const escapeZone = {
      x: TK.clamp(escX, 14, width - er.w - 14),
      y: TK.clamp(escY, 14, height - er.h - 14),
      w: er.w,
      h: er.h
    };

    // Road spawn points for power-ups (filtered away from playerStart & checkpoints)
    const powerupSpots = intersections
      .filter((pt) => {
        if (TK.dist(pt.x, pt.y, playerStart.x, playerStart.y) < 350) return false;
        for (const cp of checkpoints) {
          if (TK.dist(pt.x, pt.y, cp.x, cp.y) < 120) return false;
        }
        return pt.gx > 0 && pt.gx < cols && pt.gy > 0 && pt.gy < rows;
      })
      .map((pt) => ({ x: pt.x, y: pt.y }));

    return {
      config: levelCfg,
      theme,
      width,
      height,
      cols,
      rows,
      roadW,
      blockSize,
      step,
      buildings,
      parks,
      sidewalks,
      overpasses,
      props,
      intersections,
      checkpoints,
      playerStart,
      escapeZone,
      powerupSpots
    };
  };
})();
