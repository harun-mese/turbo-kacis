(function () {
  const TK = (window.TurboKacis = window.TurboKacis || {});

  TK.STORAGE_KEY = 'turbo_kacis_save_v1';

  TK.PLAYER_CONFIG = {
    baseSpeed: 295,
    nitroSpeed: 435,
    slowSpeed: 165,
    minSpeed: 150,
    accel: 340,
    turnRate: 4.7,
    driftGrip: 5.4,
    radius: 16,
    length: 40,
    width: 22,
    maxHealth: 100
  };

  TK.POLICE_TYPES = {
    patrol: {
      id: 'patrol',
      name: 'Devriye',
      speed: 256,
      boostSpeed: 282,
      turnRate: 3.7,
      health: 58,
      radius: 16,
      length: 40,
      width: 22,
      mass: 1.05,
      damage: 9,
      score: 200,
      leadFactor: 0.15,
      bodyColor: '#182235',
      accentColor: '#f1f5ff',
      stripeColor: '#3b82f6'
    },
    interceptor: {
      id: 'interceptor',
      name: 'Önleme',
      speed: 292,
      boostSpeed: 316,
      turnRate: 4.15,
      health: 50,
      radius: 15,
      length: 42,
      width: 21,
      mass: 0.95,
      damage: 11,
      score: 300,
      leadFactor: 0.42,
      bodyColor: '#0f172a',
      accentColor: '#e2e8f0',
      stripeColor: '#00e5ff'
    },
    swat: {
      id: 'swat',
      name: 'SWAT Zırhlı',
      speed: 222,
      boostSpeed: 245,
      turnRate: 2.65,
      health: 130,
      radius: 20,
      length: 50,
      width: 27,
      mass: 2.15,
      damage: 16,
      score: 450,
      leadFactor: 0.25,
      bodyColor: '#1e2430',
      accentColor: '#334155',
      stripeColor: '#f59e0b'
    }
  };

  TK.HELI_CONFIG = {
    cruiseSpeed: 255,
    spotlightRadius: 112,
    spotlightTrackSpeed: 235,
    lockRate: 0.48,        // reaches 1.0 in ~2.08s
    unlockRate: 0.65,
    coverUnlockRate: 1.8,
    dropCooldown: 3.2,
    telegraphTime: 1.15,
    hazardDuration: 7.5,
    hazardRadius: 56,
    hazardDamage: 14
  };

  TK.THEMES = {
    downtown: {
      ground: '#2b3240',
      road: '#363d4d',
      roadLine: 'rgba(255, 224, 130, 0.55)',
      sidewalk: '#525c70',
      curb: '#69748b',
      park: '#2d6a4f',
      parkAccent: '#40916c',
      buildingSide: '#243044',
      buildingRoofs: ['#3d5a80', '#4a6fa5', '#526580', '#63536d', '#3e6259'],
      overpass: '#475569',
      overpassEdge: '#94a3b8',
      nightAlpha: 0,
      neonTrim: null,
      rain: false
    },
    industrial: {
      ground: '#2d2a28',
      road: '#3b3734',
      roadLine: 'rgba(255, 196, 80, 0.5)',
      sidewalk: '#5c534c',
      curb: '#776c63',
      park: '#4a5440',
      parkAccent: '#606d52',
      buildingSide: '#2b221e',
      buildingRoofs: ['#7f4f24', '#6c584c', '#495057', '#8c5332', '#525b66'],
      overpass: '#524b44',
      overpassEdge: '#d97706',
      nightAlpha: 0.08,
      neonTrim: null,
      rain: false
    },
    neon_night: {
      ground: '#0e1320',
      road: '#1a2133',
      roadLine: 'rgba(0, 229, 255, 0.42)',
      sidewalk: '#252f47',
      curb: '#3b4a6b',
      park: '#143832',
      parkAccent: '#1f544b',
      buildingSide: '#10182b',
      buildingRoofs: ['#1c2742', '#232046', '#182c44', '#2c1e42', '#1d3247'],
      overpass: '#273452',
      overpassEdge: '#00e5ff',
      nightAlpha: 0.42,
      neonTrim: ['#00e5ff', '#ff2a85', '#ffbe0b', '#7c4dff'],
      rain: false
    },
    canyon: {
      ground: '#6e432c',
      road: '#3d3735',
      roadLine: 'rgba(255, 200, 90, 0.65)',
      sidewalk: '#9c6644',
      curb: '#b07d56',
      park: '#8c5a32',
      parkAccent: '#a97142',
      buildingSide: '#592e1b',
      buildingRoofs: ['#b5653d', '#9e4e2e', '#c97b4b', '#7d442b', '#8f5a38'],
      overpass: '#5c4d44',
      overpassEdge: '#fbbf24',
      nightAlpha: 0.05,
      neonTrim: null,
      rain: false
    },
    metro: {
      ground: '#18202c',
      road: '#262f3f',
      roadLine: 'rgba(220, 236, 255, 0.48)',
      sidewalk: '#3c495e',
      curb: '#5c6f8c',
      park: '#225444',
      parkAccent: '#2f725c',
      buildingSide: '#162235',
      buildingRoofs: ['#2a4365', '#334e68', '#3e5c76', '#243b53', '#3b526b'],
      overpass: '#334155',
      overpassEdge: '#38bdf8',
      nightAlpha: 0.16,
      neonTrim: ['#38bdf8', '#facc15'],
      rain: false
    },
    red_alert: {
      ground: '#120d16',
      road: '#1f1926',
      roadLine: 'rgba(255, 65, 100, 0.5)',
      sidewalk: '#2f2538',
      curb: '#4d3b5c',
      park: '#1b2b2a',
      parkAccent: '#253c3a',
      buildingSide: '#160f1f',
      buildingRoofs: ['#2b1e36', '#331d2d', '#24233c', '#3b1f2f', '#261a30'],
      overpass: '#32263d',
      overpassEdge: '#ff3358',
      nightAlpha: 0.48,
      neonTrim: ['#ff3358', '#2979ff', '#ffbe0b'],
      rain: true
    }
  };

  // Math & Geometry Utilities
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

  /**
   * Resolves circle vs AABB rectangle collision.
   * Returns null if no overlap, or { nx, ny, overlap } push-out vector.
   */
  TK.circleRectResolve = function (cx, cy, cr, rect) {
    const closestX = TK.clamp(cx, rect.x, rect.x + rect.w);
    const closestY = TK.clamp(cy, rect.y, rect.y + rect.h);
    const dx = cx - closestX;
    const dy = cy - closestY;
    const dSq = dx * dx + dy * dy;

    if (dSq >= cr * cr) return null;

    if (dSq > 0.0001) {
      const d = Math.sqrt(dSq);
      return {
        nx: dx / d,
        ny: dy / d,
        overlap: cr - d
      };
    }

    // Center is inside the rectangle — push out via shortest axis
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

  TK.formatTime = function (seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return (mins < 10 ? '0' : '') + mins + ':' + (secs < 10 ? '0' : '') + secs;
  };
})();
