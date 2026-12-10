(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  const TUTORIAL_STEPS = {
    MOVE: 'move',
    APPROACH_SPLITTER: 'approach_splitter',
    INTERACT_E: 'interact_e',
    OBSERVE_RIPPLES: 'observe_ripples',
    STABILIZE: 'stabilize',
    COMPLETE: 'complete',
  };

  /**
   * Contextual step-by-step interactive tutorial for Level 1: Foundry Initiation.
   * Advances naturally from player actions without overwhelming text.
   */
  class TutorialController {
    constructor() {
      this.active = false;
      this.finished = false;
      this.step = TUTORIAL_STEPS.MOVE;
      this.stepIndex = 0;
      this.totalSteps = 5;
      this._spawnX = 168;
      this._observedRippleShift = false;
      this._completeToastTimer = 0;
    }

    /**
     * Enables or disables tutorial based on level configuration.
     * @param {{ tutorialEnabled?: boolean, spawn?: { x: number, y: number } } | null} level
     */
    loadFromLevel(level) {
      this.active = Boolean(level && level.tutorialEnabled);
      this._spawnX = level && level.spawn ? level.spawn.x : 168;
      this.reset();
    }

    reset() {
      this.finished = false;
      this.step = TUTORIAL_STEPS.MOVE;
      this.stepIndex = 0;
      this._observedRippleShift = false;
      this._completeToastTimer = 0;
    }

    /**
     * Advances tutorial state cleanly from live simulation state.
     * @param {number} dt
     * @param {object} player
     * @param {object} puzzleState
     */
    update(dt, player, puzzleState) {
      if (!this.active) return;

      if (this.finished) {
        if (this._completeToastTimer > 0) {
          this._completeToastTimer = Math.max(0, this._completeToastTimer - dt);
        }
        return;
      }

      if (!puzzleState || puzzleState.failed) return;

      const splitters = puzzleState.splitters || [];
      const channels = puzzleState.channels || [];
      const splitter = splitters[0] || null;
      const channel = channels[0] || null;
      const nearSplitter = Boolean(puzzleState.nearbySplitter);

      // Step 1: Basic movement
      if (this.step === TUTORIAL_STEPS.MOVE) {
        const movedDist = player ? Math.abs(player.x - this._spawnX) : 0;
        if (nearSplitter) {
          this.step = TUTORIAL_STEPS.INTERACT_E;
          this.stepIndex = 2;
        } else if (movedDist >= 42) {
          this.step = TUTORIAL_STEPS.APPROACH_SPLITTER;
          this.stepIndex = 1;
        }
      }

      // Step 2: Approach the wave-splitter
      if (this.step === TUTORIAL_STEPS.APPROACH_SPLITTER) {
        if (nearSplitter) {
          this.step = TUTORIAL_STEPS.INTERACT_E;
          this.stepIndex = 2;
        }
      }

      // Step 3: Interact using E
      if (this.step === TUTORIAL_STEPS.INTERACT_E) {
        if (splitter && splitter.currentIndex > 0) {
          this._observedRippleShift = true;
          this.step = TUTORIAL_STEPS.OBSERVE_RIPPLES;
          this.stepIndex = 3;
        }
      }

      // Step 4: Observe how splitter movement changes ripples & align to cancel
      if (this.step === TUTORIAL_STEPS.OBSERVE_RIPPLES) {
        if (channel && channel.waveStabilized) {
          this.step = TUTORIAL_STEPS.STABILIZE;
          this.stepIndex = 4;
        }
      }

      // Step 5: Destructive interference stabilizes the channel -> finish tutorial
      if (this.step === TUTORIAL_STEPS.STABILIZE) {
        if (channel && channel.isStabilized()) {
          this.step = TUTORIAL_STEPS.COMPLETE;
          this.stepIndex = 5;
          this.finished = true;
          this._completeToastTimer = 3.2;
        } else if (channel && !channel.waveStabilized) {
          // If player detuned away before finishing stabilization, guide back
          this.step = TUTORIAL_STEPS.OBSERVE_RIPPLES;
          this.stepIndex = 3;
        }
      }
    }

    /**
     * Returns read-only contextual prompt and highlight descriptors for UI & Renderer.
     * @param {object} [puzzleState]
     */
    getState(puzzleState) {
      if (!this.active) {
        return {
          visible: false,
          finished: false,
          stepNumber: 0,
          totalSteps: this.totalSteps,
          title: '',
          text: '',
          highlightSplitterId: null,
          highlightChannelId: null,
          guidePoint: null,
        };
      }

      if (this.finished) {
        return {
          visible: this._completeToastTimer > 0,
          finished: true,
          stepNumber: this.totalSteps,
          totalSteps: this.totalSteps,
          title: 'TUTORIAL COMPLETE',
          text: 'Opposing waves cancelled — channel stabilized into a safe bridge!',
          highlightSplitterId: null,
          highlightChannelId: null,
          guidePoint: null,
        };
      }

      const splitter = puzzleState && puzzleState.splitters && puzzleState.splitters[0];
      const channel = puzzleState && puzzleState.channels && puzzleState.channels[0];
      const nearSplitter = Boolean(puzzleState && puzzleState.nearbySplitter);

      let title = `STEP ${this.stepIndex + 1}/${this.totalSteps}`;
      let text = '';
      let highlightSplitterId = null;
      let highlightChannelId = null;
      let guidePoint = null;

      switch (this.step) {
        case TUTORIAL_STEPS.MOVE:
          text = 'Move right toward the Wave Splitter using [A][D] or [◀][▶].';
          guidePoint = { x: 256, y: 420 };
          break;
        case TUTORIAL_STEPS.APPROACH_SPLITTER:
          text = 'Walk up to the highlighted Wave Splitter beside the lava channel.';
          highlightSplitterId = splitter ? splitter.id : null;
          break;
        case TUTORIAL_STEPS.INTERACT_E:
          text = nearSplitter
            ? 'Press [E] to shift the Wave Splitter along its track.'
            : 'Stand beside the highlighted Wave Splitter and press [E].';
          highlightSplitterId = splitter ? splitter.id : null;
          break;
        case TUTORIAL_STEPS.OBSERVE_RIPPLES:
          text = nearSplitter
            ? 'Ripples shifted! Press [E] again to align into LOCK and cancel the waves.'
            : 'Watch the opposing ripples — return to the splitter and press [E] for LOCK.';
          highlightSplitterId = splitter ? splitter.id : null;
          highlightChannelId = channel ? channel.id : null;
          break;
        case TUTORIAL_STEPS.STABILIZE:
          text = 'Opposing waves cancelled — channel stabilizing into solid crust...';
          highlightChannelId = channel ? channel.id : null;
          break;
      }

      return {
        visible: true,
        finished: false,
        stepNumber: this.stepIndex + 1,
        totalSteps: this.totalSteps,
        title,
        text,
        highlightSplitterId,
        highlightChannelId,
        guidePoint,
      };
    }
  }

  Crucible.TUTORIAL_STEPS = TUTORIAL_STEPS;
  Crucible.TutorialController = TutorialController;
})(window);
