(function () {
  const TK = (window.TurboKacis = window.TurboKacis || {});

  TK.STORAGE_KEY = 'turbo_kacis_save_v3';

  TK.PLAYER_CONFIG = {
    baseSpeed: 298,
    nitroSpeed: 438,
    slowSpeed: 168,
    minSpeed: 152,
    accel: 340,
    turnRate: 4.75,
    driftGrip: 5.4,
    radius: 16,
    length: 40,
    width: 22,
    maxHealth: 100
  };

  TK.POLICE_TYPES = {
    patrol: {
      id: 'patrol',
      speed: 256,
      boostSpeed: 282,
      turnRate: 3.7,
      health: 58,
      radius: 16,
      length: 40,
      width: 22,
      mass: 1.05,
      damage: 9,
      leadFactor: 0.15,
      bodyColor: '#182235',
      accentColor: '#f1f5ff',
      stripeColor: '#3b82f6'
    },
    interceptor: {
      id: 'interceptor',
      speed: 292,
      boostSpeed: 318,
      turnRate: 4.15,
      health: 50,
      radius: 15,
      length: 42,
      width: 21,
      mass: 0.95,
      damage: 11,
      leadFactor: 0.42,
      bodyColor: '#0f172a',
      accentColor: '#e2e8f0',
      stripeColor: '#00e5ff'
    },
    swat: {
      id: 'swat',
      speed: 222,
      boostSpeed: 245,
      turnRate: 2.65,
      health: 130,
      radius: 20,
      length: 50,
      width: 27,
      mass: 2.15,
      damage: 16,
      leadFactor: 0.25,
      bodyColor: '#1e2430',
      accentColor: '#334155',
      stripeColor: '#f59e0b'
    }
  };

  TK.HELI_CONFIG = {
    cruiseSpeed: 258,
    spotlightRadius: 112,
    spotlightTrackSpeed: 235,
    lockRate: 0.48,
    unlockRate: 0.65,
    coverUnlockRate: 1.8,
    dropCooldown: 3.2,
    telegraphTime: 1.15,
    hazardDuration: 7.5,
    hazardRadius: 56,
    hazardDamage: 14
  };

  TK.THEMES = {
    notebook: {
      id: 'notebook',
      name: 'DEFTER',
      isLight: true,
      sketchMode: 'notebook',
      swatchClass: 'notebook-swatch',
      swatchCss: '#ffffff',
      // Pure crisp white squared math-notebook paper!
      ground: '#ffffff',
      terrainGrass: 'rgba(130, 212, 146, 0.22)',
      terrainSand: 'rgba(244, 206, 140, 0.25)',
      terrainConcrete: 'rgba(140, 165, 205, 0.12)',
      water: 'rgba(84, 178, 245, 0.24)',
      waterWave: 'rgba(34, 118, 205, 0.48)',
      road: 'rgba(225, 232, 244, 0.68)',
      roadBorder: '#243b6b',
      roadLine: 'rgba(36, 72, 150, 0.52)',
      sidewalk: 'rgba(240, 244, 250, 0.85)',
      curb: '#243b6b',
      park: 'rgba(130, 212, 146, 0.24)',
      parkAccent: '#2f7d44',
      buildingSide: '#dce4f2',
      buildingRoofs: ['#ffffff', '#f4f8ff', '#eef4fc', '#fff9ee', '#f3f7fa'],
      inkColor: '#1b3161',
      gridLine: 'rgba(125, 172, 232, 0.36)',
      gridMajor: 'rgba(92, 146, 218, 0.56)',
      overpass: '#edf2fa',
      overpassEdge: '#1b3161',
      nightAlpha: 0,
      neonTrim: null,
      rain: false
    },
    ink: {
      id: 'ink',
      name: 'MÜREKKEP',
      isLight: true,
      sketchMode: 'ink',
      swatchClass: 'ink-swatch',
      swatchCss: '#d5d6d4',
      ground: '#cfd1ce',
      terrainGrass: '#b8bdb7',
      terrainSand: '#c6c4be',
      terrainConcrete: '#bdbFBA',
      water: '#98a0a6',
      waterWave: 'rgba(255, 255, 255, 0.42)',
      road: '#42454b',
      roadBorder: '#1b1d21',
      roadLine: 'rgba(246, 246, 242, 0.72)',
      sidewalk: '#aeb1ae',
      curb: '#222428',
      park: '#aeb5ad',
      parkAccent: '#3d423e',
      buildingSide: '#25282d',
      buildingRoofs: ['#52565c', '#63676e', '#43474d', '#70747a', '#4a4e54'],
      inkColor: '#181a1e',
      overpass: '#32353b',
      overpassEdge: '#f2f2ef',
      nightAlpha: 0,
      neonTrim: null,
      rain: false
    },
    downtown: {
      id: 'downtown',
      name: 'GÜNDÜZ',
      isLight: false,
      sketchMode: null,
      swatchCss: 'linear-gradient(135deg, #2d6a4f 0%, #363d4d 50%, #4a6fa5 100%)',
      ground: '#3c5a45',
      terrainGrass: '#386641',
      terrainSand: '#c89b66',
      terrainConcrete: '#545c6b',
      water: '#1e6b99',
      waterWave: 'rgba(180, 232, 255, 0.35)',
      road: '#2f3542',
      roadBorder: '#748096',
      roadLine: 'rgba(255, 224, 130, 0.65)',
      sidewalk: '#6c7587',
      curb: '#8c96a8',
      park: '#2d6a4f',
      parkAccent: '#52b788',
      buildingSide: '#202b3d',
      buildingRoofs: ['#3d5a80', '#4a6fa5', '#5a6b82', '#6e5773', '#3e6b60'],
      overpass: '#475569',
      overpassEdge: '#cbd5e1',
      nightAlpha: 0,
      neonTrim: null,
      rain: false
    },
    neon_night: {
      id: 'neon_night',
      name: 'GECE NEON',
      isLight: false,
      sketchMode: null,
      swatchCss: 'linear-gradient(135deg, #10182b 0%, #1c2742 60%, #00e5ff 100%)',
      ground: '#0d1322',
      terrainGrass: '#0f2926',
      terrainSand: '#261c24',
      terrainConcrete: '#171f33',
      water: '#081f3d',
      waterWave: 'rgba(0, 229, 255, 0.32)',
      road: '#1a2236',
      roadBorder: '#2e3f66',
      roadLine: 'rgba(0, 229, 255, 0.5)',
      sidewalk: '#25314d',
      curb: '#3b4e78',
      park: '#10352f',
      parkAccent: '#1f6e60',
      buildingSide: '#0d1528',
      buildingRoofs: ['#1c2742', '#262048', '#182f48', '#2f1e47', '#1c344a'],
      overpass: '#273452',
      overpassEdge: '#00e5ff',
      nightAlpha: 0.36,
      neonTrim: ['#00e5ff', '#ff2a85', '#ffbe0b', '#7c4dff'],
      rain: false
    },
    canyon: {
      id: 'canyon',
      name: 'ÇÖL',
      isLight: false,
      sketchMode: null,
      swatchCss: 'linear-gradient(135deg, #b5653d 0%, #d48c58 55%, #fbbf24 100%)',
      ground: '#c2814e',
      terrainGrass: '#7c7e47',
      terrainSand: '#cf8e57',
      terrainConcrete: '#91684c',
      water: '#228799',
      waterWave: 'rgba(205, 248, 255, 0.4)',
      road: '#3b3533',
      roadBorder: '#a36e48',
      roadLine: 'rgba(255, 206, 92, 0.72)',
      sidewalk: '#9c6644',
      curb: '#b8825a',
      park: '#7d8a4b',
      parkAccent: '#a3b360',
      buildingSide: '#5e2f1b',
      buildingRoofs: ['#b5653d', '#9e4e2e', '#c97b4b', '#82462b', '#965c38'],
      overpass: '#5c4d44',
      overpassEdge: '#fbbf24',
      nightAlpha: 0.03,
      neonTrim: null,
      rain: false
    },
    red_alert: {
      id: 'red_alert',
      name: 'FIRTINA',
      isLight: false,
      sketchMode: null,
      swatchCss: 'linear-gradient(135deg, #160f1f 0%, #3b1f2f 65%, #ff3358 100%)',
      ground: '#120d18',
      terrainGrass: '#172624',
      terrainSand: '#261820',
      terrainConcrete: '#1d1626',
      water: '#0c162b',
      waterWave: 'rgba(255, 75, 110, 0.25)',
      road: '#211a2b',
      roadBorder: '#4c385e',
      roadLine: 'rgba(255, 65, 100, 0.56)',
      sidewalk: '#2f253a',
      curb: '#523d66',
      park: '#182b29',
      parkAccent: '#274743',
      buildingSide: '#150e1f',
      buildingRoofs: ['#2b1e36', '#361d2f', '#24233c', '#3d1f31', '#281b33'],
      overpass: '#32263d',
      overpassEdge: '#ff3358',
      nightAlpha: 0.4,
      neonTrim: ['#ff3358', '#2979ff', '#ffbe0b'],
      rain: true
    }
  };

  TK.THEME_ORDER = ['notebook', 'ink', 'downtown', 'neon_night', 'canyon', 'red_alert'];

  TK.clamp = function (val, min, max) {
    return val < min ? min : val > max ? max : val;
  };

  TK.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };

  TK.rand = function (min, max) {
    return min + Math.random() * (max - min);
  };

  TK.randInt = function (min, max) {
    return Math.floor(min + Math.random() * (max - min + 1));
  };

  TK.distSq = function (x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    return dx * dx + dy * dy;
  };

  TK.dist = function (x1, y1, x2, y2) {
    return Math.hypot(x2 - x1, y2 - y1);
  };

  TK.normalizeAngle = function (a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  };

  TK.angleDiff = function (from, to) {
    return TK.normalizeAngle(to - from);
  };

  TK.pointInRect = function (x, y, r) {
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  };

  TK.circleRectResolve = function (cx, cy, cr, rect) {
    const closestX = TK.clamp(cx, rect.x, rect.x + rect.w);
    const closestY = TK.clamp(cy, rect.y, rect.y + rect.h);
    const dx = cx - closestX;
    const dy = cy - closestY;
    const dSq = dx * dx + dy * dy;

    if (dSq >= cr * cr) return null;

    if (dSq > 0.0001) {
      const d = Math.sqrt(dSq);
      return { nx: dx / d, ny: dy / d, overlap: cr - d };
    }

    const left = cx - rect.x;
    const right = rect.x + rect.w - cx;
    const top = cy - rect.y;
    const bottom = rect.y + rect.h - cy;
    const minSide = Math.min(left, right, top, bottom);

    if (minSide === left) return { nx: -1, ny: 0, overlap: left + cr };
    if (minSide === right) return { nx: 1, ny: 0, overlap: right + cr };
    if (minSide === top) return { nx: 0, ny: -1, overlap: top + cr };
    return { nx: 0, ny: 1, overlap: bottom + cr };
  };

  TK.circleCircleResolve = function (x1, y1, r1, x2, y2, r2) {
    const dx = x1 - x2;
    const dy = y1 - y2;
    const minDist = r1 + r2;
    const dSq = dx * dx + dy * dy;
    if (dSq >= minDist * minDist) return null;
    if (dSq < 0.0001) return { nx: 1, ny: 0, overlap: minDist };
    const d = Math.sqrt(dSq);
    return { nx: dx / d, ny: dy / d, overlap: minDist - d };
  };

  TK.formatTime = function (seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return (mins < 10 ? '0' : '') + mins + ':' + (secs < 10 ? '0' : '') + secs;
  };
})();
