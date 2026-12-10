(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  class GameEngine {
    /**
     * @param {{
     *   controls: object,
     *   levelManager: object,
     *   player: object,
     *   collision: object,
     *   puzzle: object,
     *   renderer: object,
     *   ui: object
     * }} systems
     */
    constructor(systems) {
      this.controls = systems.controls;
      this.levelManager = systems.levelManager;
      this.player = systems.player;
      this.collision = systems.collision;
      this.puzzle = systems.puzzle;
      this.renderer = systems.renderer;
      this.ui = systems.ui;

      this.running = false;
      this.paused = false;
      this.elapsedTime = 0;

      this._rafId = null;
      this._lastTimestamp = 0;
      this._fpsTimer = 0;
      this._fpsFrames = 0;
      this.currentFps = 0;

      this._loop = this._tick.bind(this);
      this._onResize = this._handleResize.bind(this);
    }

    init() {
      this.controls.attach();
      global.addEventListener('resize', this._onResize);

      this.renderer.resize();
      this.ui.bindActions({
        onTogglePause: () => this.togglePause(),
        onReset: () => this.reset(),
      });

      this._loadActiveLevel();
      this._syncUI();
      this._renderFrame();
    }

    start() {
      if (this.running) return;
      this.running = true;
      this._lastTimestamp = performance.now();
      this._rafId = global.requestAnimationFrame(this._loop);
    }

    stop() {
      if (!this.running) return;
      this.running = false;
      if (this._rafId !== null) {
        global.cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
      this.controls.detach();
      global.removeEventListener('resize', this._onResize);
    }

    togglePause() {
      this.paused = !this.paused;
      this._syncUI();
    }

    reset() {
      this.paused = false;
      this.elapsedTime = 0;
      this.controls.reset();
      this.levelManager.resetCurrentLevel();
      this._loadActiveLevel();
      this._syncUI();
    }

    _loadActiveLevel() {
      const level = this.levelManager.getCurrentLevel();
      if (level && level.spawn) {
        this.player.reset(level.spawn.x, level.spawn.y);
      }
      this.puzzle.loadFromLevel(level);
    }

    _handleResize() {
      this.renderer.resize();
      if (this.paused) {
        this._renderFrame();
      }
    }

    _tick(timestamp) {
      if (!this.running) return;

      const rawDt = (timestamp - this._lastTimestamp) / 1000;
      this._lastTimestamp = timestamp;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      this._updateFps(rawDt);

      if (this.controls.consumeAction('pause')) {
        this.togglePause();
      }
      if (this.controls.consumeAction('reset')) {
        this.reset();
      }

      if (!this.paused) {
        this.elapsedTime += dt;
        this._update(dt);
      }

      this._renderFrame();
      this._syncUI();

      this._rafId = global.requestAnimationFrame(this._loop);
    }

    _update(dt) {
      const level = this.levelManager.getCurrentLevel();
      const movement = this.controls.getMovementVector();
      const pointer = this.controls.getPointer();

      this.player.update(dt, movement, pointer);
      this.collision.resolvePlayerWorld(this.player, level);
      this.puzzle.update(dt, this.player, this.controls);
    }

    _renderFrame() {
      this.renderer.render({
        level: this.levelManager.getCurrentLevel(),
        player: this.player,
        puzzleState: this.puzzle.getState(),
        elapsedTime: this.elapsedTime,
      });
    }

    _updateFps(rawDt) {
      if (rawDt <= 0 || rawDt > 1) return;
      this._fpsTimer += rawDt;
      this._fpsFrames += 1;

      if (this._fpsTimer >= 0.25) {
        this.currentFps = Math.round(this._fpsFrames / this._fpsTimer);
        this._fpsTimer = 0;
        this._fpsFrames = 0;
      }
    }

    _syncUI() {
      const level = this.levelManager.getCurrentLevel();
      this.ui.update({
        levelLabel: level ? `${level.id} // ${level.name}` : 'N/A',
        paused: this.paused,
        fps: this.currentFps,
        playerX: Math.round(this.player.x),
        playerY: Math.round(this.player.y),
      });
    }
  }

  Crucible.GameEngine = GameEngine;
})(window);
