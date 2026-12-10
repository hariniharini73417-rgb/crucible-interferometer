(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  function formatTimer(seconds) {
    const total = Math.max(0, Math.ceil(seconds));
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  class UI {
    constructor(doc = global.document) {
      this.doc = doc;
      this.elements = {
        levelNum: doc.getElementById('hud-level-num'),
        levelName: doc.getElementById('hud-level-name'),
        targets: doc.getElementById('hud-targets'),
        targetsBar: doc.getElementById('hud-targets-bar'),
        puzzleStatus: doc.getElementById('hud-puzzle-status'),
        coolingPanel: doc.getElementById('hud-cooling-panel'),
        coolingStatus: doc.getElementById('hud-cooling-status'),
        heatPct: doc.getElementById('hud-heat-pct'),
        coolingBar: doc.getElementById('hud-cooling-bar'),
        timerPanel: doc.getElementById('hud-timer-panel'),
        timer: doc.getElementById('hud-timer'),
        state: doc.getElementById('hud-state'),
        fps: doc.getElementById('hud-fps'),
        interactPrompt: doc.getElementById('hud-interact-prompt'),
        coords: doc.getElementById('hud-coords'),
        pauseBtn: doc.getElementById('btn-pause'),
        resetBtn: doc.getElementById('btn-reset'),
        pauseOverlay: doc.getElementById('pause-overlay'),
        failureOverlay: doc.getElementById('failure-overlay'),
        failureReason: doc.getElementById('failure-reason'),
        failureRestartBtn: doc.getElementById('btn-failure-restart'),
        completeBanner: doc.getElementById('complete-banner'),
        completeDesc: doc.getElementById('complete-desc'),
        nextLevelBtn: doc.getElementById('btn-next-level'),
        completeRestartBtn: doc.getElementById('btn-complete-restart'),
        tutorialBanner: doc.getElementById('tutorial-banner'),
        tutorialStep: doc.getElementById('tutorial-step'),
        tutorialText: doc.getElementById('tutorial-text'),
      };

      this._cache = {};
    }

    /**
     * @param {{ onTogglePause?: () => void, onReset?: () => void, onNextLevel?: () => void }} handlers
     */
    bindActions(handlers = {}) {
      if (this.elements.pauseBtn && handlers.onTogglePause) {
        this.elements.pauseBtn.addEventListener('click', handlers.onTogglePause);
      }
      if (this.elements.resetBtn && handlers.onReset) {
        this.elements.resetBtn.addEventListener('click', handlers.onReset);
      }
      if (this.elements.failureRestartBtn && handlers.onReset) {
        this.elements.failureRestartBtn.addEventListener('click', handlers.onReset);
      }
      if (this.elements.completeRestartBtn && handlers.onReset) {
        this.elements.completeRestartBtn.addEventListener('click', handlers.onReset);
      }
      if (this.elements.nextLevelBtn && handlers.onNextLevel) {
        this.elements.nextLevelBtn.addEventListener('click', handlers.onNextLevel);
      }
    }

    update(data) {
      this._setText('levelNum', this.elements.levelNum, data.levelNumber);
      this._setText('levelName', this.elements.levelName, data.levelName);

      // Puzzle target progress
      const aligned = data.alignedCount || 0;
      const total = data.totalDetectors || 0;
      const pct = total > 0 ? Math.min(100, Math.round((aligned / total) * 100)) : 0;
      const targetText = `${aligned} / ${total}`;
      this._setText('targets', this.elements.targets, targetText);
      this._setText('puzzleStatus', this.elements.puzzleStatus, data.puzzleStatus || 'STANDBY');

      const isComplete = !data.failed && total > 0 && aligned >= total;
      if (this.elements.targetsBar && this._cache.targetPct !== pct) {
        this._cache.targetPct = pct;
        this.elements.targetsBar.style.width = `${pct}%`;
        this.elements.targetsBar.classList.toggle('complete', isComplete);
      }
      if (this.elements.puzzleStatus && this._cache.puzzleComplete !== isComplete) {
        this._cache.puzzleComplete = isComplete;
        this.elements.puzzleStatus.classList.toggle('status-aligned', isComplete);
        this.elements.puzzleStatus.classList.toggle('status-standby', !isComplete);
      }

      // Cooling hazard status (reflects cooling progression & hazard state)
      const coolingProgPct = Math.round((data.maxCoolingProgress || 0) * 100);
      const displayPct =
        data.coolingStatus === 'STABILIZED'
          ? 0
          : Math.max(coolingProgPct, Math.round((data.heatLevel || 0) * 100));
      const coolingStatus = data.coolingStatus || 'NOMINAL';
      this._setText('coolingStatus', this.elements.coolingStatus, coolingStatus);
      this._setText('heatPct', this.elements.heatPct, `${displayPct}%`);

      if (this.elements.coolingBar && this._cache.heatPctBar !== displayPct) {
        this._cache.heatPctBar = displayPct;
        this.elements.coolingBar.style.width = `${displayPct}%`;
      }
      if (this.elements.coolingPanel && this._cache.coolingClass !== coolingStatus) {
        this._cache.coolingClass = coolingStatus;
        this.elements.coolingPanel.classList.toggle('cooling-nominal', coolingStatus === 'NOMINAL');
        this.elements.coolingPanel.classList.toggle('cooling-elevated', coolingStatus === 'ELEVATED');
        this.elements.coolingPanel.classList.toggle('cooling-critical', coolingStatus === 'CRITICAL');
        this.elements.coolingPanel.classList.toggle('cooling-seized', coolingStatus === 'SEIZED');
        this.elements.coolingPanel.classList.toggle('cooling-stabilized', coolingStatus === 'STABILIZED');
      }

      // Conditional timer (cooling countdown when active, or level timeLimit)
      const hasTimer = typeof data.timerSeconds === 'number' && !data.failed;
      if (this.elements.timerPanel && this._cache.hasTimer !== hasTimer) {
        this._cache.hasTimer = hasTimer;
        this.elements.timerPanel.classList.toggle('hidden', !hasTimer);
      }
      if (hasTimer) {
        this._setText('timer', this.elements.timer, formatTimer(data.timerSeconds));
        const isLow = data.timerSeconds <= 15;
        if (this.elements.timerPanel && this._cache.timerLow !== isLow) {
          this._cache.timerLow = isLow;
          this.elements.timerPanel.classList.toggle('timer-low', isLow);
        }
      }

      // Pause / running / failed state
      const stateLabel = data.failed ? 'FAILED' : data.paused ? 'PAUSED' : 'RUNNING';
      if (this._cache.stateLabel !== stateLabel) {
        this._cache.stateLabel = stateLabel;
        if (this.elements.state) {
          this.elements.state.textContent = stateLabel;
          this.elements.state.classList.toggle('status-paused', data.paused || data.failed);
          this.elements.state.classList.toggle('status-running', !data.paused && !data.failed);
        }
        if (this.elements.pauseBtn) {
          this.elements.pauseBtn.textContent = data.paused ? 'Resume' : 'Pause';
        }
        if (this.elements.pauseOverlay) {
          this.elements.pauseOverlay.classList.toggle('hidden', !data.paused || data.failed);
        }
      }

      // Failure overlay
      const isFailed = Boolean(data.failed);
      if (this.elements.failureOverlay && this._cache.isFailed !== isFailed) {
        this._cache.isFailed = isFailed;
        this.elements.failureOverlay.classList.toggle('hidden', !isFailed);
      }
      if (isFailed && data.failureReason) {
        this._setText('failureReason', this.elements.failureReason, data.failureReason);
      }

      // Completion banner (with Next Chamber button when available)
      const showComplete = isComplete && !data.paused;
      if (this.elements.completeBanner && this._cache.showComplete !== showComplete) {
        this._cache.showComplete = showComplete;
        this.elements.completeBanner.classList.toggle('hidden', !showComplete);
      }
      if (this.elements.nextLevelBtn && this._cache.hasNextLevel !== Boolean(data.hasNextLevel)) {
        this._cache.hasNextLevel = Boolean(data.hasNextLevel);
        this.elements.nextLevelBtn.classList.toggle('hidden', !data.hasNextLevel);
      }
      if (showComplete && this.elements.completeDesc) {
        const msg = data.hasNextLevel
          ? 'Destructive interference locked — ready for the next chamber.'
          : 'All chambers stabilized! Replay or press [R] to restart.';
        this._setText('completeDesc', this.elements.completeDesc, msg);
      }

      // Tutorial contextual banner (hidden when paused, failed, or inactive)
      const tut = data.tutorialState;
      const showTutorial = Boolean(tut && tut.visible && !data.paused && !data.failed);
      if (this.elements.tutorialBanner && this._cache.showTutorial !== showTutorial) {
        this._cache.showTutorial = showTutorial;
        this.elements.tutorialBanner.classList.toggle('hidden', !showTutorial);
      }
      if (showTutorial && tut) {
        this._setText('tutorialStep', this.elements.tutorialStep, tut.title);
        this._setText('tutorialText', this.elements.tutorialText, tut.text);
        if (this.elements.tutorialBanner && this._cache.tutDone !== Boolean(tut.finished)) {
          this._cache.tutDone = Boolean(tut.finished);
          this.elements.tutorialBanner.classList.toggle('complete', Boolean(tut.finished));
        }
      }

      this._setText('fps', this.elements.fps, String(data.fps || 0));

      // Contextual interaction instruction or level starter hint
      const promptText = data.nearbyNodeLabel
        ? `NEAR ${data.nearbyNodeLabel} — Press [E]`
        : data.levelHint || 'Inspect optical nodes using [E]';
      this._setText('interactPrompt', this.elements.interactPrompt, promptText);
      const promptActive = Boolean(data.nearbyNodeLabel);
      if (this.elements.interactPrompt && this._cache.promptActive !== promptActive) {
        this._cache.promptActive = promptActive;
        this.elements.interactPrompt.classList.toggle('active', promptActive);
      }

      this._setText('coords', this.elements.coords, `POS (${data.playerX}, ${data.playerY})`);
    }

    _setText(key, el, value) {
      if (!el || this._cache[key] === value) return;
      this._cache[key] = value;
      el.textContent = value;
    }
  }

  Crucible.UI = UI;
})(window);
