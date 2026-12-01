(function () {
  const TK = (window.TurboKacis = window.TurboKacis || {});

  TK.STORAGE_KEY = 'turbo_kacis_save_v4';

  TK.AUDIO_DEFAULTS = {
    engine: true,
    drift: true,
    siren: true,
    heli: true
  };

  TK.VEHICLE_COLORS = [
    { id: 'flame', main: '#ff3d00', dark: '#b82a00', roof: '#ff6e40', stripe: '#ffbe0b' },
    { id: 'cobalt', main: '#2563eb', dark: '#1d4ed8', roof: '#60a5fa', stripe: '#f8fafc' },
    { id: 'emerald', main: '#10b981', dark: '#047857', roof: '#34d399', stripe: '#fef08a' },
    { id: 'gold', main: '#f59e0b', dark: '#b45309', roof: '#fcd34d', stripe: '#111827' },
    { id: 'violet', main: '#9333ea', dark: '#6b21a8', roof: '#c084fc', stripe: '#38bdf8' },
    { id: 'pearl', main: '#f1f5f9', dark: '#94a3b8', roof: '#ffffff', stripe: '#ef4444' },
    { id: 'stealth', main: '#1f2937', dark: '#090d16', roof: '#374151', stripe: '#ff3358' },
    { id: 'coral', main: '#ec4899', dark: '#9d174d', roof: '#f472b6', stripe: '#fef9c3' }
  ];

  TK.PLAYER_VEHICLES = {
    sport: {
      id: 'sport',
      name: 'SPOR',
      isBoat: false,
      isMoto: false,
      speedMult: 1.0,
      turnMult: 1.0,
      gripMult: 1.0,
      mass: 1.0,
      radius: 16,
      length: 41,
      width: 23,
      enginePitch: 1.0,
      engineType: 'car'
    },
    supercar: {
      id: 'supercar',
      name: 'SÜPER',
      isBoat: false,
      isMoto: false,
      speedMult: 1.1,
      turnMult: 1.08,
      gripMult: 1.08,
      mass: 0.96,
      radius: 16,
      length: 44,
      width: 24,
      enginePitch: 1.24,
      engineType: 'car'
    },
    muscle: {
      id: 'muscle',
      name: 'MUSCLE',
      isBoat: false,
      isMoto: false,
      speedMult: 1.04,
      turnMult: 0.96,
      gripMult: 0.84,
      mass: 1.32,
      radius: 17,
      length: 44,
      width: 25,
      enginePitch: 0.78,
      engineType: 'muscle'
    },
    suv: {
      id: 'suv',
      name: 'JİP 4x4',
      isBoat: false,
      isMoto: false,
      speedMult: 0.97,
      turnMult: 0.94,
      gripMult: 1.06,
      mass: 1.55,
      radius: 18,
      length: 45,
      width: 26,
      enginePitch: 0.72,
      engineType: 'muscle'
    },
    moto: {
      id: 'moto',
      name: 'MOTOR',
      isBoat: false,
      isMoto: true,
      speedMult: 1.14,
      turnMult: 1.28,
      gripMult: 1.18,
      mass: 0.76,
      radius: 12,
      length: 34,
      width: 14,
      enginePitch: 1.82,
      engineType: 'moto'
    },
    boat: {
      id: 'boat',
      name: 'TEKNE',
      isBoat: true,
      isMoto: false,
      speedMult: 1.14,
      turnMult: 1.02,
      gripMult: 0.62,
      mass: 1.15,
      radius: 16,
      length: 48,
      width: 22,
      enginePitch: 0.88,
      engineType: 'boat'
    }
  };

  TK.LAND_VEHICLE_TYPES = ['sport', 'supercar', 'muscle', 'suv', 'moto'];

  TK.PLAYER_CONFIG = {
    baseSpeed: 298,
    nitroSpeed: 438,
    slowSpeed: 168,
    minSpeed: 152,
    accel: 340,
    turnRate: 4.75,
    driftGrip: 5.4,
    iceGrip: 1.85,
    radius: 16,
    length: 40,
    width: 22,
    maxHealth: 100
  };

  TK.POLICE_TYPES = {
    patrol: {
      id: 'patrol',
      isBoat: false,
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
      isBoat: false,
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
      isBoat: false,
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
    },
    boat: {
      id: 'boat',
      isBoat: true,
      speed: 296,
      boostSpeed: 334,
      turnRate: 3.25,
      health: 68,
      radius: 17,
      length: 48,
      width: 22,
      mass: 1.15,
      damage: 13,
      leadFactor: 0.36,
      bodyColor: '#0f2744',
      accentColor: '#f8fafc',
      stripeColor: '#ff3358'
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
      ground: '#ffffff',
      terrainGrass: 'rgba(130, 212, 146, 0.2)',
      terrainSand: 'rgba(244, 206, 140, 0.22)',
      terrainConcrete: '#ffffff',
      terrainSnow: '#ffffff',
      terrainOcean: 'rgba(72, 178, 245, 0.24)',
      water: 'rgba(72, 178, 245, 0.25)',
      waterWave: 'rgba(29, 108, 198, 0.48)',
      ice: 'rgba(130, 218, 255, 0.26)',
      beach: 'rgba(250, 222, 152, 0.35)',
      road: 'transparent',
      roadBorder: '#1b3161',
      roadLine: 'rgba(36, 72, 150, 0.48)',
      sidewalk: 'rgba(240, 245, 252, 0.85)',
      curb: '#1b3161',
      park: 'rgba(130, 212, 146, 0.2)',
      parkAccent: '#2f7d44',
      buildingSide: '#dce4f2',
      buildingRoofs: ['#fff5a8', '#ffd6e0', '#d0f4de', '#d0e8ff', '#ffffff'],
      inkColor: '#1b3161',
      gridLine: 'rgba(125, 172, 232, 0.36)',
      gridMajor: 'rgba(92, 146, 218, 0.56)',
      overpass: '#edf3fc',
      overpassEdge: '#1b3161',
      nightAlpha: 0,
      neonTrim: null,
      rain: false,
      snow: false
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
      terrainConcrete: '#bdbfba',
      terrainSnow: '#e5e7e6',
      terrainOcean: '#8d959c',
      water: '#929aa1',
      waterWave: 'rgba(255, 255, 255, 0.45)',
      ice: '#dfe5e8',
      beach: '#d4d1c8',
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
      rain: false,
      snow: false
    },
    tropical: {
      id: 'tropical',
      name: 'TROPİK',
      isLight: false,
      sketchMode: null,
      swatchCss: 'linear-gradient(135deg, #0ea5c6 0%, #f3d28c 50%, #2e8b57 100%)',
      ground: '#0f8db0',
      terrainGrass: '#388e52',
      terrainSand: '#f2d38c',
      terrainConcrete: '#596370',
      terrainSnow: '#e5f1fa',
      terrainOcean: '#0f8db0',
      water: '#0f8db0',
      waterWave: 'rgba(215, 248, 255, 0.45)',
      ice: '#b5e8fc',
      beach: '#f3d48c',
      road: '#343b47',
      roadBorder: '#9aa4b2',
      roadLine: 'rgba(255, 232, 130, 0.75)',
      sidewalk: '#d9c79e',
      curb: '#b8a67d',
      park: '#2f8a4c',
      parkAccent: '#52b788',
      buildingSide: '#8c6d53',
      buildingRoofs: ['#f4a261', '#e76f51', '#e9c46a', '#2a9d8f', '#f1f5f9'],
      overpass: '#64748b',
      overpassEdge: '#f8fafc',
      nightAlpha: 0,
      neonTrim: null,
      rain: false,
      snow: false
    },
    downtown: {
      id: 'downtown',
      name: 'GÜNDÜZ',
      isLight: false,
      sketchMode: null,
      swatchCss: 'linear-gradient(135deg, #2d6a4f 0%, #363d4d 50%, #4a6fa5 100%)',
      ground: '#3b6b45',
      terrainGrass: '#386e44',
      terrainSand: '#c89b66',
      terrainConcrete: '#545c6b',
      terrainSnow: '#e6f1fa',
      terrainOcean: '#1e6b99',
      water: '#1e6b99',
      waterWave: 'rgba(180, 232, 255, 0.38)',
      ice: '#a8dcf5',
      beach: '#e6c88a',
      road: '#2d333f',
      roadBorder: '#7c879c',
      roadLine: 'rgba(255, 224, 130, 0.68)',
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
      rain: false,
      snow: false
    },
    canyon: {
      id: 'canyon',
      name: 'ÇÖL',
      isLight: false,
      sketchMode: null,
      swatchCss: 'linear-gradient(135deg, #e09f5a 0%, #b5542e 55%, #2298a8 100%)',
      ground: '#dfa05c',
      terrainGrass: '#8a9144',
      terrainSand: '#e0a05c',
      terrainConcrete: '#a8784e',
      terrainSnow: '#e6f1fa',
      terrainOcean: '#1e8a9c',
      water: '#1e90a3',
      waterWave: 'rgba(210, 252, 255, 0.45)',
      ice: '#b5e8f7',
      beach: '#f0be7a',
      road: '#8a5836',
      roadBorder: '#6b3e22',
      roadLine: 'rgba(255, 224, 150, 0.72)',
      sidewalk: '#b57b4c',
      curb: '#8c5830',
      park: '#778f42',
      parkAccent: '#a2bd5b',
      buildingSide: '#6e2e19',
      buildingRoofs: ['#b8502b', '#a34121', '#cc673d', '#8c391d', '#b55c35'],
      overpass: '#6e4c36',
      overpassEdge: '#fbbf24',
      nightAlpha: 0,
      neonTrim: null,
      rain: false,
      snow: false
    },
    winter: {
      id: 'winter',
      name: 'KARLI',
      isLight: true,
      sketchMode: null,
      swatchCss: 'linear-gradient(135deg, #edf6ff 0%, #8ed3f4 55%, #1d5944 100%)',
      ground: '#e8f3fc',
      terrainGrass: '#dcebf7',
      terrainSand: '#e3edf5',
      terrainConcrete: '#d4e2f0',
      terrainSnow: '#e8f3fc',
      terrainOcean: '#4697c4',
      water: '#5cb4de',
      waterWave: 'rgba(255, 255, 255, 0.6)',
      ice: '#a7ddf7',
      beach: '#d5e6f5',
      road: '#4b596b',
      roadBorder: '#a8bfd6',
      roadLine: 'rgba(255, 255, 255, 0.78)',
      sidewalk: '#c7d8e8',
      curb: '#95adc4',
      park: '#d5e7f5',
      parkAccent: '#9cc2de',
      buildingSide: '#5c4033',
      buildingRoofs: ['#f5faff', '#e6f2fc', '#edf5fc', '#dcebfa', '#f0f7ff'],
      overpass: '#7a5743',
      overpassEdge: '#ffffff',
      nightAlpha: 0,
      neonTrim: null,
      rain: false,
      snow: true
    },
    neon_night: {
      id: 'neon_night',
      name: 'GECE NEON',
      isLight: false,
      sketchMode: null,
      swatchCss: 'linear-gradient(135deg, #0a0f22 0%, #241442 55%, #00e5ff 100%)',
      ground: '#0a0f1f',
      terrainGrass: '#0c2424',
      terrainSand: '#211626',
      terrainConcrete: '#0f1629',
      terrainSnow: '#131d33',
      terrainOcean: '#061833',
      water: '#071d3d',
      waterWave: 'rgba(0, 229, 255, 0.42)',
      ice: '#0e3654',
      beach: '#1f1b33',
      road: '#161e36',
      roadBorder: '#00e5ff',
      roadLine: 'rgba(255, 42, 133, 0.65)',
      sidewalk: '#1c2642',
      curb: '#3b4e78',
      park: '#0e302c',
      parkAccent: '#00e676',
      buildingSide: '#0a1124',
      buildingRoofs: ['#18223d', '#241a45', '#132a42', '#2d1842', '#172e45'],
      overpass: '#1e2b4d',
      overpassEdge: '#00e5ff',
      nightAlpha: 0.34,
      neonTrim: ['#00e5ff', '#ff2a85', '#ffbe0b', '#7c4dff'],
      rain: true,
      snow: false
    }
  };

  TK.THEME_ORDER = ['notebook', 'ink', 'tropical', 'downtown', 'canyon', 'winter', 'neon_night'];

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
