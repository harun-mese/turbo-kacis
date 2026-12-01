(function () {
  const TK = (window.TurboKacis = window.TurboKacis || {});

  /**
   * Single Virtual Joystick Controller
   * - Always visible at bottom-center when idle.
   * - Supports direct dragging on the joystick OR pressing/dragging anywhere on the canvas.
   * - Also reflects optional WASD / Arrow keys visually on the stick.
   */
  class JoystickController {
    constructor(opts) {
      this.canvas = opts.canvas;
      this.baseEl = opts.baseEl;
      this.knobEl = opts.knobEl;
      this.hintEl = opts.hintEl;
      this.onFirstInput = opts.onFirstInput || null;

      this.maxRadius = 42;
      this.deadzone = 0.12;

      this.pointerId = null;
      this.originX = 0;
      this.originY = 0;
      this.floating = false;
      this.usedOnce = false;

      // Current normalized joystick output
      this.active = false;
      this.dx = 0;
      this.dy = 0;
      this.angle = 0;
      this.magnitude = 0;

      // Keyboard fallback state
      this.keys = new Set();

      this._bindEvents();
    }

    _bindEvents() {
      const handlePointerDown = (e) => {
        if (this.pointerId !== null) return;
        // Ignore clicks on buttons or modal overlays
        if (
          e.target &&
          typeof e.target.closest === 'function' &&
          (e.target.closest('button') || e.target.closest('.overlay:not(.hidden)'))
        ) {
          return;
        }
        // Only engage during active gameplay (when HUD is visible)
        const hud = document.getElementById('hud');
        if (!hud || hud.classList.contains('hidden')) return;

        e.preventDefault();
        this.pointerId = e.pointerId;

        const baseRect = this.baseEl.getBoundingClientRect();
        const baseCx = baseRect.left + baseRect.width / 2;
        const baseCy = baseRect.top + baseRect.height / 2;
        const distFromBase = Math.hypot(e.clientX - baseCx, e.clientY - baseCy);

        if (distFromBase <= baseRect.width * 0.75) {
          // Started directly on the anchored joystick
          this.floating = false;
          this.originX = baseCx;
          this.originY = baseCy;
        } else {
          // Started anywhere else on screen -> float joystick under finger/cursor
          this.floating = true;
          const pad = 74;
          this.originX = TK.clamp(e.clientX, pad, window.innerWidth - pad);
          this.originY = TK.clamp(e.clientY, pad, window.innerHeight - pad);
          this.baseEl.classList.add('floating');
          this.baseEl.style.left = this.originX + 'px';
          this.baseEl.style.top = this.originY + 'px';
        }

        this.baseEl.classList.add('active');
        this._markUsed();
        this._updateFromPointer(e.clientX, e.clientY);
      };

      const handlePointerMove = (e) => {
        if (e.pointerId !== this.pointerId) return;
        e.preventDefault();
        this._updateFromPointer(e.clientX, e.clientY);
      };

      const handlePointerUp = (e) => {
        if (e.pointerId !== this.pointerId) return;
        this.releasePointer();
      };

      window.addEventListener('pointerdown', handlePointerDown, { passive: false });
      window.addEventListener('pointermove', handlePointerMove, { passive: false });
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerUp);

      // Optional keyboard support (updates the same joystick vector)
      const dirKeys = new Set([
        'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
        'KeyW', 'KeyA', 'KeyS', 'KeyD'
      ]);

      window.addEventListener('keydown', (e) => {
        if (dirKeys.has(e.code)) {
          this.keys.add(e.code);
          this._markUsed();
          this._updateFromKeyboard();
        }
      });

      window.addEventListener('keyup', (e) => {
        if (dirKeys.has(e.code)) {
          this.keys.delete(e.code);
          this._updateFromKeyboard();
        }
      });

      window.addEventListener('blur', () => {
        this.reset();
      });
    }

    _markUsed() {
      if (!this.usedOnce) {
        this.usedOnce = true;
        if (this.hintEl) this.hintEl.classList.add('faded');
      }
      if (this.onFirstInput) this.onFirstInput();
    }

    _updateFromPointer(clientX, clientY) {
      const rx = clientX - this.originX;
      const ry = clientY - this.originY;
      const dist = Math.hypot(rx, ry);
      const clamped = Math.min(dist, this.maxRadius);
      const norm = clamped / this.maxRadius;

      const angle = Math.atan2(ry, rx);
      const kx = Math.cos(angle) * clamped;
      const ky = Math.sin(angle) * clamped;
      this.knobEl.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0)`;

      if (norm >= this.deadzone) {
        this.active = true;
        this.angle = angle;
        this.magnitude = norm;
        this.dx = Math.cos(angle) * norm;
        this.dy = Math.sin(angle) * norm;
      } else {
        this.active = false;
        this.dx = 0;
        this.dy = 0;
        this.magnitude = 0;
      }
    }

    _updateFromKeyboard() {
      if (this.pointerId !== null) return; // Pointer takes priority while held

      let kx = 0;
      let ky = 0;
      if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) kx -= 1;
      if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) kx += 1;
      if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) ky -= 1;
      if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) ky += 1;

      if (kx !== 0 || ky !== 0) {
        const angle = Math.atan2(ky, kx);
        this.active = true;
        this.angle = angle;
        this.magnitude = 1;
        this.dx = Math.cos(angle);
        this.dy = Math.sin(angle);
        const px = this.dx * this.maxRadius * 0.88;
        const py = this.dy * this.maxRadius * 0.88;
        this.baseEl.classList.add('active');
        this.knobEl.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
      } else {
        this.active = false;
        this.dx = 0;
        this.dy = 0;
        this.magnitude = 0;
        this.baseEl.classList.remove('active');
        this.knobEl.style.transform = 'translate3d(0, 0, 0)';
      }
    }

    releasePointer() {
      this.pointerId = null;
      if (this.floating) {
        this.floating = false;
        this.baseEl.classList.remove('floating');
        this.baseEl.style.left = '';
        this.baseEl.style.top = '';
      }
      this.baseEl.classList.remove('active');
      this.knobEl.style.transform = 'translate3d(0, 0, 0)';
      this.active = false;
      this.dx = 0;
      this.dy = 0;
      this.magnitude = 0;
      // Check if keyboard is still held
      if (this.keys.size > 0) {
        this._updateFromKeyboard();
      }
    }

    reset() {
      this.keys.clear();
      this.releasePointer();
    }
  }

  TK.JoystickController = JoystickController;
})();
