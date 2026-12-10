(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  class UI {
    constructor(doc = global.document) {
      this.doc = doc;
      this.elements = {
        level: doc.getElementById('hud-level'),
        state: doc.getElementById('hud-state'),
        fps: doc.getElementById('hud-fps'),
        coords: doc.getElementById('hud-coords'),
        pauseBtn: doc.getElementById('btn-pause'),
        resetBtn: doc.getElementById('btn-reset'),
        pauseOverlay: doc.getElementById('pause-overlay'),
      };

      this._cache = {
        levelLabel: null,
        paused: null,
        fps: null,
        coords: null,
      };
    }

    /**
     * @param {{ onTogglePause?: () => void, onReset?: () => void }} handlers
     */
    bindActions(handlers = {}) {
      if (this.elements.pauseBtn && handlers.onTogglePause) {
        this.elements.pauseBtn.addEventListener('click', handlers.onTogglePause);
      }
      if (this.elements.resetBtn && handlers.onReset) {
        this.elements.resetBtn.addEventListener('click', handlers.onReset);
      }
    }

    /**
     * @param {{ levelLabel: string, paused: boolean, fps: number, playerX: number, playerY: number }} data
     */
    update(data) {
      if (this.elements.level && data.levelLabel !== this._cache.levelLabel) {
        this._cache.levelLabel = data.levelLabel;
        this.elements.level.textContent = data.levelLabel;
      }

      if (data.paused !== this._cache.paused) {
        this._cache.paused = data.paused;
        if (this.elements.state) {
          this.elements.state.textContent = data.paused ? 'PAUSED' : 'RUNNING';
          this.elements.state.classList.toggle('status-paused', data.paused);
          this.elements.state.classList.toggle('status-running', !data.paused);
        }
        if (this.elements.pauseBtn) {
          this.elements.pauseBtn.textContent = data.paused ? 'Resume' : 'Pause';
        }
        if (this.elements.pauseOverlay) {
          this.elements.pauseOverlay.classList.toggle('hidden', !data.paused);
        }
      }

      if (this.elements.fps && data.fps !== this._cache.fps) {
        this._cache.fps = data.fps;
        this.elements.fps.textContent = String(data.fps);
      }

      const coordText = `POS (${data.playerX}, ${data.playerY})`;
      if (this.elements.coords && coordText !== this._cache.coords) {
        this._cache.coords = coordText;
        this.elements.coords.textContent = coordText;
      }
    }
  }

  Crucible.UI = UI;
})(window);
