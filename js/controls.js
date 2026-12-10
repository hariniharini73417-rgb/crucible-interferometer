(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  const ACTION_KEYS = {
    KeyP: 'pause',
    Escape: 'pause',
    KeyR: 'reset',
    KeyE: 'interact',
    Space: 'interact',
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
     * @param {{ logicalWidth?: number, logicalHeight?: number }} [options]
     */
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.logicalWidth = options.logicalWidth || 960;
      this.logicalHeight = options.logicalHeight || 540;

      this.keysDown = new Set();
      this.pendingActions = new Set();
      this.pointer = {
        x: this.logicalWidth / 2,
        y: this.logicalHeight / 2,
        down: false,
      };

      this._attached = false;
      this._onKeyDown = this._handleKeyDown.bind(this);
      this._onKeyUp = this._handleKeyUp.bind(this);
      this._onBlur = this._handleBlur.bind(this);
      this._onPointerMove = this._handlePointerMove.bind(this);
      this._onPointerDown = this._handlePointerDown.bind(this);
      this._onPointerUp = this._handlePointerUp.bind(this);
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
        global.removeEventListener('pointerup', this._onPointerUp);
      }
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
     * @returns {{ x: number, y: number, down: boolean }}
     */
    getPointer() {
      return { ...this.pointer };
    }

    reset() {
      this.keysDown.clear();
      this.pendingActions.clear();
      this.pointer.down = false;
    }

    _handleKeyDown(event) {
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
      this.pointer.down = false;
    }

    _handlePointerMove(event) {
      if (!this.canvas) return;
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      this.pointer.x = ((event.clientX - rect.left) / rect.width) * this.logicalWidth;
      this.pointer.y = ((event.clientY - rect.top) / rect.height) * this.logicalHeight;
    }

    _handlePointerDown(event) {
      this._handlePointerMove(event);
      this.pointer.down = true;
    }

    _handlePointerUp() {
      this.pointer.down = false;
    }
  }

  Crucible.Controls = Controls;
})(window);
