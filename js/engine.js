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
     *   particles: object,
     *   audio?: object,
     *   renderer: object,
     *   ui: object
     * }} systems
     */
    constructor(systems) {
      this.controls = systems.controls;
      this.levelManager = systems.levelManager;
      this.progression = systems.progression || null;
      this.player = systems.player;
      this.collision = systems.collision;
      this.puzzle = systems.puzzle;
      this.tutorial = systems.tutorial || null;
      this.particles = systems.particles;
      this.audio = systems.audio || null;
      this.renderer = systems.renderer;
      this.ui = systems.ui;

      this.running = false;
      this.paused = false;
      this.failed = false;
      this.completed = false;
      this.elapsedTime = 0;
      this.completionTime = null;
      this.victorySequence = null;
      this.levelTransition = null;
      this.completionDismissed = false;
      this.levelSelectionActive = false;

      this._rafId = null;
      this._lastTimestamp = 0;
      this._lastPuzzleState = null;
      this._puzzleStateBuffer = {};
      this._lastTutorialState = null;
      this._collisionResult = { hazardChannel: null, onChannelSurface: false };
      this._pointerSnapshot = {};
      this._lastRenderedPointerVersion = -1;
      this._levelsSummary = this.levelManager.getLevelsSummary();
      this._progressionState = this.progression ? this.progression.getState() : null;
      this._initialized = false;
      this._disposed = false;
      this._runtimeListenersAttached = false;
      this._fpsTimer = 0;
      this._fpsFrames = 0;
      this.currentFps = 0;

      this._resizeObserver = null;
      this._dprMediaQuery = null;

      this._loop = this._tick.bind(this);
      this._onResize = this._handleResize.bind(this);
      this._onVisibilityChange = this._handleVisibilityChange.bind(this);
      this._onDprChange = this._handleDprChange.bind(this);
    }

    init() {
      if (this._initialized || this._disposed) return;
      this._initialized = true;
      this._attachRuntimeListeners();
      this.renderer.resize();
      this.ui.bindActions({
        onTogglePause: () => this.togglePause(),
        onReset: () => this.reset(),
        onNextLevel: () => this.nextLevel(),
        onSelectLevel: (index) => this.selectLevel(index),
        onShowLevelSelection: () => this.showLevelSelection(),
        onCloseLevelSelection: () => this.closeLevelSelection(),
      });

      if (this.progression) {
        this.progression.setTotalLevels(this.levelManager.getLevelCount());
        this._refreshProgressionState();
        this.levelManager.loadLevel(this.progression.getCurrentLevelIndex());
      }

      this._loadActiveLevel();
      this._syncUI();
      this._renderFrame();
    }

    start() {
      if (this.running || this._disposed) return;
      if (!this._initialized) {
        this.init();
      } else {
        this._attachRuntimeListeners();
        this.renderer.resize();
        this._renderFrame();
      }
      this.running = true;
      this._lastTimestamp = performance.now();
      this._rafId = global.requestAnimationFrame(this._loop);
    }

    stop() {
      this.running = false;
      if (this._rafId !== null) {
        global.cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
      this._detachRuntimeListeners();
    }

    _attachRuntimeListeners() {
      if (this._runtimeListenersAttached || this._disposed) return;
      this._runtimeListenersAttached = true;
      this.controls.attach();
      global.addEventListener('resize', this._onResize);
      global.document.addEventListener('visibilitychange', this._onVisibilityChange);

      if (typeof global.ResizeObserver === 'function' && this.renderer.stageEl) {
        this._resizeObserver = new global.ResizeObserver(this._onResize);
        this._resizeObserver.observe(this.renderer.stageEl);
      }

      this._bindDprListener();
    }

    _detachRuntimeListeners() {
      if (!this._runtimeListenersAttached) return;
      this._runtimeListenersAttached = false;
      this.controls.detach();
      this.controls.reset();
      global.removeEventListener('resize', this._onResize);
      global.document.removeEventListener('visibilitychange', this._onVisibilityChange);
      if (this._resizeObserver) {
        this._resizeObserver.disconnect();
        this._resizeObserver = null;
      }
      this._removeDprListener();
    }

    dispose() {
      if (this._disposed) return Promise.resolve();
      this._disposed = true;
      this.stop();
      if (this.ui && typeof this.ui.dispose === 'function') this.ui.dispose();
      if (this.audio && typeof this.audio.dispose === 'function') return this.audio.dispose();
      return Promise.resolve();
    }

    togglePause() {
      if (this.failed) return;
      this.paused = !this.paused;
      if (!this.paused) {
        this.levelSelectionActive = false;
      }
      this.controls.reset();
      this._syncUI();
      if (this.paused) {
        this._renderFrame();
      }
    }

    reset() {
      this.paused = false;
      this.failed = false;
      this.completed = false;
      this.elapsedTime = 0;
      this.completionTime = null;
      this.victorySequence = null;
      this.levelTransition = null;
      this.completionDismissed = false;
      this.levelSelectionActive = false;
      this.controls.reset();
      this.levelManager.resetCurrentLevel();
      if (this.particles) {
        this.particles.reset();
      }
      this._loadActiveLevel();
      this._syncUI();
      this._renderFrame();
    }

    selectLevel(index) {
      if (this.progression && !this.progression.isLevelUnlocked(index)) {
        return;
      }
      const target = this.levelManager.loadLevel(index);
      if (!target) return;
      if (this.progression) {
        this.progression.setCurrentLevelIndex(index);
        this._refreshProgressionState();
      }
      this.paused = false;
      this.failed = false;
      this.completed = false;
      this.elapsedTime = 0;
      this.completionTime = null;
      this.victorySequence = null;
      this.levelTransition = this._createLevelTransition(target);
      this.completionDismissed = false;
      this.levelSelectionActive = false;
      this.controls.reset();
      if (this.particles) {
        this.particles.reset();
      }
      this._loadActiveLevel();
      this._syncUI();
      this._renderFrame();
    }

    nextLevel() {
      const nextIndex = this.levelManager.currentIndex + 1;
      if (this.progression && !this.progression.isLevelUnlocked(nextIndex)) {
        return;
      }
      const next = this.levelManager.nextLevel();
      if (!next) return;
      if (this.progression) {
        this.progression.setCurrentLevelIndex(this.levelManager.currentIndex);
        this._refreshProgressionState();
      }
      this.paused = false;
      this.failed = false;
      this.completed = false;
      this.elapsedTime = 0;
      this.completionTime = null;
      this.victorySequence = null;
      this.levelTransition = this._createLevelTransition(next);
      this.completionDismissed = false;
      this.levelSelectionActive = false;
      this.controls.reset();
      if (this.particles) {
        this.particles.reset();
      }
      this._loadActiveLevel();
      this._syncUI();
      this._renderFrame();
    }

    showLevelSelection() {
      if (this.victorySequence) {
        this.completionDismissed = true;
      }
      this.paused = true;
      this.levelSelectionActive = true;
      this.controls.reset();
      this._syncUI();
      this.ui.focusLevelSelection();
    }

    closeLevelSelection() {
      if (!this.paused || !this.levelSelectionActive) return;
      this.levelSelectionActive = false;
      this._syncUI();
      if (this.failed) {
        this.ui.focusFailureRestartButton();
      } else {
        this.ui.focusPauseLevelButton();
      }
    }

    _loadActiveLevel() {
      const level = this.levelManager.getCurrentLevel();
      if (level && level.spawn) {
        this.player.reset(level.spawn.x, level.spawn.y);
      }
      this.puzzle.loadFromLevel(level);
      if (this.tutorial) {
        this.tutorial.loadFromLevel(level);
      }
      this.collision.resolvePlayerWorld(
        this.player,
        level,
        this.puzzle.getChannels(),
        this.puzzle.getMovingObstructions()
      );
      this.player.updateAnimation(0);
      this._lastPuzzleState = this.puzzle.getState(this._puzzleStateBuffer);
      this._lastTutorialState = this.tutorial
        ? this.tutorial.getState(this._lastPuzzleState)
        : null;
    }

    _createLevelTransition(level) {
      return {
        elapsed: 0,
        duration: 0.72,
        levelId: level.id,
        levelName: level.name,
      };
    }

    _updateLevelTransition(dt) {
      if (!this.levelTransition) return;
      this.levelTransition.elapsed += dt;
      if (this.levelTransition.elapsed >= this.levelTransition.duration) {
        this.levelTransition = null;
      }
    }

    _bindDprListener() {
      if (typeof global.matchMedia !== 'function') return;
      this._removeDprListener();
      const query = `(resolution: ${global.devicePixelRatio || 1}dppx)`;
      this._dprMediaQuery = global.matchMedia(query);
      if (this._dprMediaQuery && this._dprMediaQuery.addEventListener) {
        this._dprMediaQuery.addEventListener('change', this._onDprChange);
      } else if (this._dprMediaQuery && this._dprMediaQuery.addListener) {
        this._dprMediaQuery.addListener(this._onDprChange);
      }
    }

    _removeDprListener() {
      if (!this._dprMediaQuery) return;
      if (this._dprMediaQuery.removeEventListener) {
        this._dprMediaQuery.removeEventListener('change', this._onDprChange);
      } else if (this._dprMediaQuery.removeListener) {
        this._dprMediaQuery.removeListener(this._onDprChange);
      }
      this._dprMediaQuery = null;
    }

    _handleDprChange() {
      this._handleResize();
      this._bindDprListener();
    }

    _handleResize() {
      this.renderer.resize();
      this._renderFrame();
    }

    _handleVisibilityChange() {
      if (!global.document.hidden) {
        this._lastTimestamp = performance.now();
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

      if (!this.paused && !this.failed) {
        if (this.victorySequence) {
          this._updateVictorySequence(dt);
        } else {
          this.elapsedTime += dt;
          this._update(dt);
        }
        this._renderFrame();
        this._syncUI();
      } else if (
        (this.controls.pointerVersion || 0) !== this._lastRenderedPointerVersion
      ) {
        this._renderFrame();
      }

      this._rafId = global.requestAnimationFrame(this._loop);
    }

    /**
     * Simulation-only update step: input -> player -> collisions -> puzzle -> particles.
     * Kept strictly separate from rendering.
     * @param {number} dt
     */
    _update(dt) {
      this._updateLevelTransition(dt);
      const level = this.levelManager.getCurrentLevel();
      const moveX = this.controls.getHorizontalAxis();
      const jumpPressed = this.controls.consumeAction('jump');
      const jumpHeld = this.controls.isJumpHeld();
      const dropPressed = this.controls.consumeAction('drop');
      const interactPressed = this.controls.consumeAction('interact');
      const channels = this.puzzle.getChannels();

      this.player.update(dt, {
        moveX,
        jumpPressed,
        jumpHeld,
        dropPressed,
        interactPressed,
      });

      const colResult = this.collision.resolvePlayerWorld(
        this.player,
        level,
        channels,
        this.puzzle.getMovingObstructions(),
        this._collisionResult
      );
      if (this.audio) {
        this.audio.updateMovement(this.player.vx, this.player.grounded, dt);
      }
      if (this.player.grounded && !colResult.onChannelSurface && !colResult.hazardChannel) {
        this.player.markSafePosition();
      }

      if (colResult.hazardChannel && this.player.triggerHazard()) {
        this.puzzle.notifyHazardContact(colResult.hazardChannel);
        if (this.particles) {
          this.particles.spawnMoltenSparks(
            colResult.hazardChannel.x + colResult.hazardChannel.width / 2,
            colResult.hazardChannel.y
          );
        }
      }

      this.player.updateAnimation(dt);
      this.puzzle.update(dt, this.player, interactPressed);

      const pState = this.puzzle.getState(this._puzzleStateBuffer);
      this._lastPuzzleState = pState;
      if (pState.failed) {
        this.failed = true;
      }
      if (!this.failed && pState.status === 'STABILIZED' && !this.completed) {
        this.completed = true;
        this.completionTime = this.elapsedTime;
        const activeLvl = this.levelManager.getCurrentLevel();
        if (this.progression && activeLvl) {
          this.progression.completeLevel(this.levelManager.currentIndex, activeLvl.id);
          this._refreshProgressionState();
        }
        this._emitSoundEvent('level:completed', {
          levelId: activeLvl ? activeLvl.id : null,
          levelIndex: this.levelManager.currentIndex,
        });
        if (activeLvl && activeLvl.id === '05') {
          this._beginVictorySequence();
        }
      }
      if (this.tutorial) {
        this.tutorial.update(dt, this.player, pState);
        this._lastTutorialState = this.tutorial.getState(pState);
      }

      const soundEvents = this.puzzle.drainSoundEvents();
      if (this.particles && soundEvents.length > 0) {
        for (const ev of soundEvents) {
          if (ev.type === 'splitter:interact' || ev.type === 'splitter:move_start') {
            const splitter = this.puzzle
              .getSplitters()
              .find((s) => s.id === ev.id);
            if (splitter) {
              this.particles.spawnSplitterSpark(splitter.x, splitter.y);
            }
          } else if (ev.type === 'channel:stabilized') {
            this.particles.spawnDestructiveInterference(ev.x, ev.y);
          } else if (ev.type === 'ripple:ring_shift') {
            const paths = pState.gearNetwork ? pState.gearNetwork.ripplePaths : [];
            for (const triggeredPath of ev.paths || []) {
              const path = paths.find((candidate) => candidate.id === triggeredPath.id);
              if (path) {
                this.particles.spawnRippleParticles(path);
              }
            }
          } else if (ev.type === 'puzzle:stabilized') {
            this.particles.spawnCompletionEffect(
              this.renderer.logicalWidth / 2,
              this.renderer.logicalHeight / 2
            );
          }
        }
      }

      if (this.particles) {
        this.particles.update(dt, this.puzzle.getChannels());
      }
    }

    _emitSoundEvent(type, payload = {}) {
      if (typeof global.CustomEvent === 'function' && global.dispatchEvent) {
        global.dispatchEvent(
          new global.CustomEvent('crucible:sound', { detail: { type, ...payload } })
        );
      }
    }

    _beginVictorySequence() {
      this.victorySequence = {
        active: true,
        elapsed: 0,
        balanceProgress: 0,
        illuminationProgress: 0,
        secondBurstFired: false,
        thirdBurstFired: false,
      };
      if (this.particles) {
        this.particles.spawnVictoryBurst(480, 142);
        this.particles.spawnVictoryBurst(208, 286);
        this.particles.spawnVictoryBurst(752, 286);
        this.particles.spawnVictoryBurst(480, 408);
      }
    }

    _updateVictorySequence(dt) {
      const sequence = this.victorySequence;
      const previousTime = sequence.elapsed;
      sequence.elapsed += dt;
      sequence.balanceProgress = Math.min(1, sequence.elapsed / 2.4);
      sequence.illuminationProgress = Math.min(1, sequence.elapsed / 1.8);

      if (!sequence.secondBurstFired && previousTime < 0.9 && sequence.elapsed >= 0.9) {
        sequence.secondBurstFired = true;
        if (this.particles) {
          this.particles.spawnVictoryBurst(338, 206);
          this.particles.spawnVictoryBurst(622, 206);
        }
      }
      if (!sequence.thirdBurstFired && previousTime < 2.1 && sequence.elapsed >= 2.1) {
        sequence.thirdBurstFired = true;
        if (this.particles) {
          this.particles.spawnVictoryBurst(144, 352);
          this.particles.spawnVictoryBurst(816, 352);
        }
      }

      if (this.particles) {
        this.particles.update(dt, this.puzzle.getChannels());
      }
    }

    /**
     * Pure read-only render pass across all 6 rendering layers.
     */
    _renderFrame() {
      const puzzleState =
        this._lastPuzzleState || this.puzzle.getState(this._puzzleStateBuffer);
      this.renderer.render({
        level: this.levelManager.getCurrentLevel(),
        player: this.player,
        puzzleState,
        tutorialState: this._lastTutorialState,
        particles: this.particles ? this.particles.getState() : null,
        pointer: this.controls.getPointer(this._pointerSnapshot),
        elapsedTime:
          this.elapsedTime + (this.victorySequence ? this.victorySequence.elapsed : 0),
        victorySequence: this.victorySequence,
        levelTransition: this.levelTransition,
        paused: this.paused,
      });
      this._lastRenderedPointerVersion = this.controls.pointerVersion || 0;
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
      const puzzleState =
        this._lastPuzzleState || this.puzzle.getState(this._puzzleStateBuffer);

      let timerSeconds = puzzleState.minCoolingSeconds;
      if (level && typeof level.timeLimit === 'number') {
        timerSeconds = Math.max(0, level.timeLimit - this.elapsedTime);
      }
      if (puzzleState.status === 'STABILIZED') {
        timerSeconds = null;
      }

      let nearbyPromptTarget = null;
      if (puzzleState.nearbySplitter) {
        const sp = puzzleState.nearbySplitter;
        const slot = sp.getCurrentSlot();
        nearbyPromptTarget = `${sp.label} [${sp.currentIndex + 1}/${sp.positions.length} ${slot.label}]`;
      } else if (puzzleState.nearbyNode) {
        nearbyPromptTarget = puzzleState.nearbyNode.label;
      } else if (puzzleState.nearbyChannel) {
        nearbyPromptTarget = puzzleState.nearbyChannel.isWalkable()
          ? `${puzzleState.nearbyChannel.label} (REHEAT)`
          : `${puzzleState.nearbyChannel.label} (COOL)`;
      }

      const nextIndex = this.levelManager.currentIndex + 1;
      const nextLevelMeta = this._levelsSummary[nextIndex] || null;

      this.ui.update({
        levelIndex: this.levelManager.currentIndex,
        levelNumber: level ? level.id : '--',
        levelName: level ? level.name : 'Unknown Chamber',
        levelHint: level ? level.hint : null,
        levelsSummary: this._levelsSummary,
        progressionState: this._progressionState,
        nextLevelLabel: nextLevelMeta ? `${nextLevelMeta.id} // ${nextLevelMeta.name}` : null,
        hasNextLevel: this.levelManager.hasNextLevel(),
        alignedCount: puzzleState.alignedCount,
        totalDetectors: puzzleState.totalDetectors,
        puzzleStatus: puzzleState.status,
        failed: this.failed,
        failureReason: puzzleState.failureReason,
        coolingStatus: puzzleState.coolingStatus,
        heatLevel: puzzleState.heatLevel,
        maxCoolingProgress: puzzleState.maxCoolingProgress,
        adjustmentsRemaining: puzzleState.adjustmentsRemaining,
        maxAdjustments: puzzleState.maxAdjustments,
        syncHoldTimer: puzzleState.syncHoldTimer,
        syncBeatActive: puzzleState.syncBeatActive,
        adjustmentWindow:
          puzzleState.hazards && puzzleState.hazards.adjustmentWindow
            ? puzzleState.hazards.adjustmentWindow
            : null,
        timerSeconds,
        elapsedTime: this.elapsedTime,
        completionTime: this.completionTime,
        isFinalVictory: Boolean(this.victorySequence),
        showCompletionOverlay: !this.completionDismissed,
        levelSelectionActive: this.levelSelectionActive,
        nearbyNodeLabel: nearbyPromptTarget,
        tutorialState: this._lastTutorialState,
        paused: this.paused,
        fps: this.currentFps,
        playerX: Math.round(this.player.x),
        playerY: Math.round(this.player.y),
      });
    }

    _refreshProgressionState() {
      this._progressionState = this.progression ? this.progression.getState() : null;
    }
  }

  Crucible.GameEngine = GameEngine;
})(window);
