(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  const ACTION_KEYS = {
    KeyP: 'pause',
    Escape: 'pause',
    KeyR: 'reset',
    KeyE: 'interact',
    KeyW: 'jump',
    ArrowUp: 'jump',
    Space: 'jump',
    KeyS: 'drop',
    ArrowDown: 'drop',
  };

  const PREVENT_DEFAULT_KEYS = new Set([
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'Space',
  ]);

  class Controls {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {{
     *   logicalWidth?: number,
     *   logicalHeight?: number,
     *   mapClientToLogical?: (clientX: number, clientY: number) => { x: number, y: number, inside: boolean }
     * }} [options]
     */
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.logicalWidth = options.logicalWidth || 960;
      this.logicalHeight = options.logicalHeight || 540;
      this.mapClientToLogical = options.mapClientToLogical || null;

      this.keysDown = new Set();
      this.pendingActions = new Set();
      this.pointer = {
        x: this.logicalWidth / 2,
        y: this.logicalHeight / 2,
        down: false,
        inside: false,
      };
      this.pointerVersion = 0;

      this._attached = false;
      this._onKeyDown = this._handleKeyDown.bind(this);
      this._onKeyUp = this._handleKeyUp.bind(this);
      this._onBlur = this._handleBlur.bind(this);
      this._onPointerMove = this._handlePointerMove.bind(this);
      this._onPointerDown = this._handlePointerDown.bind(this);
      this._onPointerUp = this._handlePointerUp.bind(this);
      this._onPointerLeave = this._handlePointerLeave.bind(this);
    }

    attach() {
      if (this._attached) return;
      this._attached = true;

      global.addEventListener('keydown', this._onKeyDown);
      global.addEventListener('keyup', this._onKeyUp);
      global.addEventListener('blur', this._onBlur);

      if (this.canvas) {
        this.canvas.addEventListener('pointermove', this._onPointerMove);
        this.canvas.addEventListener('pointerdown', this._onPointerDown);
        this.canvas.addEventListener('pointerleave', this._onPointerLeave);
        global.addEventListener('pointerup', this._onPointerUp);
      }
    }

    detach() {
      if (!this._attached) return;
      this._attached = false;

      global.removeEventListener('keydown', this._onKeyDown);
      global.removeEventListener('keyup', this._onKeyUp);
      global.removeEventListener('blur', this._onBlur);

      if (this.canvas) {
        this.canvas.removeEventListener('pointermove', this._onPointerMove);
        this.canvas.removeEventListener('pointerdown', this._onPointerDown);
        this.canvas.removeEventListener('pointerleave', this._onPointerLeave);
        global.removeEventListener('pointerup', this._onPointerUp);
      }
    }

    /**
     * Returns -1, 0, or 1 horizontal input from A/D and ArrowLeft/ArrowRight.
     * @returns {number}
     */
    getHorizontalAxis() {
      let x = 0;
      if (this.isKeyDown('KeyA') || this.isKeyDown('ArrowLeft')) x -= 1;
      if (this.isKeyDown('KeyD') || this.isKeyDown('ArrowRight')) x += 1;
      return x;
    }

    /**
     * Returns true while any jump key (W, ArrowUp, Space) is held.
     * @returns {boolean}
     */
    isJumpHeld() {
      return (
        this.isKeyDown('KeyW') ||
        this.isKeyDown('ArrowUp') ||
        this.isKeyDown('Space')
      );
    }

    /**
     * Returns a normalized 2D movement vector from WASD / Arrow keys.
     * @returns {{ x: number, y: number }}
     */
    getMovementVector() {
      let x = 0;
      let y = 0;

      if (this.isKeyDown('KeyA') || this.isKeyDown('ArrowLeft')) x -= 1;
      if (this.isKeyDown('KeyD') || this.isKeyDown('ArrowRight')) x += 1;
      if (this.isKeyDown('KeyW') || this.isKeyDown('ArrowUp')) y -= 1;
      if (this.isKeyDown('KeyS') || this.isKeyDown('ArrowDown')) y += 1;

      if (x !== 0 && y !== 0) {
        const invLength = 1 / Math.SQRT2;
        x *= invLength;
        y *= invLength;
      }

      return { x, y };
    }

    /**
     * @param {string} code
     * @returns {boolean}
     */
    isKeyDown(code) {
      return this.keysDown.has(code);
    }

    /**
     * Consumes a single-press action triggered since the last frame.
     * @param {string} actionName
     * @returns {boolean}
     */
    consumeAction(actionName) {
      if (!this.pendingActions.has(actionName)) return false;
      this.pendingActions.delete(actionName);
      return true;
    }

    /**
     * @param {{ x: number, y: number, down: boolean, inside: boolean }} [target]
     * @returns {{ x: number, y: number, down: boolean, inside: boolean }}
     */
    getPointer(target = null) {
      if (!target) return { ...this.pointer };
      target.x = this.pointer.x;
      target.y = this.pointer.y;
      target.down = this.pointer.down;
      target.inside = this.pointer.inside;
      return target;
    }

    reset() {
      this.keysDown.clear();
      this.pendingActions.clear();
      if (this.pointer.down) {
        this.pointer.down = false;
        this.pointerVersion += 1;
      }
    }

    _handleKeyDown(event) {
      const target = event.target;
      const isInteractiveTarget =
        target &&
        (target.isContentEditable ||
          ['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName));
      if (isInteractiveTarget) {
        const action = ACTION_KEYS[event.code];
        if (!event.repeat && (action === 'pause' || action === 'reset')) {
          this.pendingActions.add(action);
        }
        return;
      }

      if (PREVENT_DEFAULT_KEYS.has(event.code)) {
        event.preventDefault();
      }

      if (!event.repeat && ACTION_KEYS[event.code]) {
        this.pendingActions.add(ACTION_KEYS[event.code]);
      }

      this.keysDown.add(event.code);
    }

    _handleKeyUp(event) {
      this.keysDown.delete(event.code);
    }

    _handleBlur() {
      this.keysDown.clear();
      if (this.pointer.down || this.pointer.inside) this.pointerVersion += 1;
      this.pointer.down = false;
      this.pointer.inside = false;
    }

    _handlePointerMove(event) {
      if (!this.canvas) return;
      if (this.mapClientToLogical) {
        const mapped = this.mapClientToLogical(event.clientX, event.clientY);
        this._setPointer(mapped.x, mapped.y, mapped.inside);
        return;
      }

      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const rawX = ((event.clientX - rect.left) / rect.width) * this.logicalWidth;
      const rawY = ((event.clientY - rect.top) / rect.height) * this.logicalHeight;
      this._setPointer(
        Math.max(0, Math.min(this.logicalWidth, rawX)),
        Math.max(0, Math.min(this.logicalHeight, rawY)),
        rawX >= 0 && rawX <= this.logicalWidth && rawY >= 0 && rawY <= this.logicalHeight
      );
    }

    _handlePointerDown(event) {
      this._handlePointerMove(event);
      if (!this.pointer.down) {
        this.pointer.down = true;
        this.pointerVersion += 1;
      }
    }

    _handlePointerUp() {
      if (this.pointer.down) {
        this.pointer.down = false;
        this.pointerVersion += 1;
      }
    }

    _handlePointerLeave() {
      if (this.pointer.inside || this.pointer.down) this.pointerVersion += 1;
      this.pointer.inside = false;
      this.pointer.down = false;
    }

    _setPointer(x, y, inside) {
      if (this.pointer.x === x && this.pointer.y === y && this.pointer.inside === inside) return;
      this.pointer.x = x;
      this.pointer.y = y;
      this.pointer.inside = inside;
      this.pointerVersion += 1;
    }
  }

  Crucible.Controls = Controls;
})(window);
