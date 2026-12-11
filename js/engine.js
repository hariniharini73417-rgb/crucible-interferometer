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
      this._fpsTimer = 0;
      this._fpsFrames = 0;
      this.currentFps = 0;

      this._resizeObserver = null;
      this._dprMediaQuery = null;

      this._loop = this._tick.bind(this);
      this._onResize = this._handleResize.bind(this);
      this._onVisibilityChange = this._handleVisibilityChange.bind(this);
    }

    init() {
      this.controls.attach();
      global.addEventListener('resize', this._onResize);
      global.document.addEventListener('visibilitychange', this._onVisibilityChange);

      if (typeof global.ResizeObserver === 'function' && this.renderer.stageEl) {
        this._resizeObserver = new global.ResizeObserver(this._onResize);
        this._resizeObserver.observe(this.renderer.stageEl);
      }

      this._bindDprListener();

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
        this.levelManager.loadLevel(this.progression.getCurrentLevelIndex());
      }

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
      global.document.removeEventListener('visibilitychange', this._onVisibilityChange);
      if (this._resizeObserver) {
        this._resizeObserver.disconnect();
        this._resizeObserver = null;
      }
      if (this._dprMediaQuery && this._dprMediaQuery.removeEventListener) {
        this._dprMediaQuery.removeEventListener('change', this._onResize);
      }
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
      const query = `(resolution: ${global.devicePixelRatio || 1}dppx)`;
      this._dprMediaQuery = global.matchMedia(query);
      if (this._dprMediaQuery && this._dprMediaQuery.addEventListener) {
        this._dprMediaQuery.addEventListener('change', () => {
          this._handleResize();
        });
      }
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
      }

      this._renderFrame();
      this._syncUI();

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
        this.puzzle.getMovingObstructions()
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

      const pState = this.puzzle.getState();
      if (pState.failed) {
        this.failed = true;
      }
      if (!this.failed && pState.status === 'STABILIZED' && !this.completed) {
        this.completed = true;
        this.completionTime = this.elapsedTime;
        const activeLvl = this.levelManager.getCurrentLevel();
        if (this.progression && activeLvl) {
          this.progression.completeLevel(this.levelManager.currentIndex, activeLvl.id);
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
      const puzzleState = this.puzzle.getState();
      this.renderer.render({
        level: this.levelManager.getCurrentLevel(),
        player: this.player,
        puzzleState,
        tutorialState: this.tutorial ? this.tutorial.getState(puzzleState) : null,
        particles: this.particles ? this.particles.getState() : null,
        pointer: this.controls.getPointer(),
        elapsedTime:
          this.elapsedTime + (this.victorySequence ? this.victorySequence.elapsed : 0),
        victorySequence: this.victorySequence,
        levelTransition: this.levelTransition,
        paused: this.paused,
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
      const puzzleState = this.puzzle.getState();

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
      const nextLevelMeta =
        nextIndex < this.levelManager.getLevelCount()
          ? this.levelManager.getLevelsSummary()[nextIndex]
          : null;

      this.ui.update({
        levelIndex: this.levelManager.currentIndex,
        levelNumber: level ? level.id : '--',
        levelName: level ? level.name : 'Unknown Chamber',
        levelHint: level ? level.hint : null,
        levelsSummary: this.levelManager.getLevelsSummary(),
        progressionState: this.progression ? this.progression.getState() : null,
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
        tutorialState: this.tutorial ? this.tutorial.getState(puzzleState) : null,
        paused: this.paused,
        fps: this.currentFps,
        playerX: Math.round(this.player.x),
        playerY: Math.round(this.player.y),
      });
    }
  }

  Crucible.GameEngine = GameEngine;
})(window);
