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
        levelSelector: doc.getElementById('hud-level-selector'),
        targets: doc.getElementById('hud-targets'),
        targetsBar: doc.getElementById('hud-targets-bar'),
        puzzleStatus: doc.getElementById('hud-puzzle-status'),
        coolingPanel: doc.getElementById('hud-cooling-panel'),
        coolingStatus: doc.getElementById('hud-cooling-status'),
        heatPct: doc.getElementById('hud-heat-pct'),
        coolingBar: doc.getElementById('hud-cooling-bar'),
        timerPanel: doc.getElementById('hud-timer-panel'),
        timer: doc.getElementById('hud-timer'),
        holdPanel: doc.getElementById('hud-hold-panel'),
        holdTimer: doc.getElementById('hud-hold-timer'),
        adjustmentsPanel: doc.getElementById('hud-adjustments-panel'),
        adjustments: doc.getElementById('hud-adjustments'),
        syncBeat: doc.getElementById('hud-sync-beat'),
        adjustmentWindow: doc.getElementById('hud-adjustment-window'),
        state: doc.getElementById('hud-state'),
        fps: doc.getElementById('hud-fps'),
        interactPrompt: doc.getElementById('hud-interact-prompt'),
        coords: doc.getElementById('hud-coords'),
        pauseBtn: doc.getElementById('btn-pause'),
        resetBtn: doc.getElementById('btn-reset'),
        pauseOverlay: doc.getElementById('pause-overlay'),
        pauseMenuMain: doc.getElementById('pause-menu-main'),
        pauseMenuLevels: doc.getElementById('pause-menu-levels'),
        pauseResumeBtn: doc.getElementById('btn-pause-resume'),
        pauseRestartBtn: doc.getElementById('btn-pause-restart'),
        pauseLevelsBtn: doc.getElementById('btn-pause-levels'),
        pauseLevelsBackBtn: doc.getElementById('btn-pause-levels-back'),
        pauseLevelList: doc.getElementById('pause-level-list'),
        failureOverlay: doc.getElementById('failure-overlay'),
        failureReason: doc.getElementById('failure-reason'),
        failureRestartBtn: doc.getElementById('btn-failure-restart'),
        completeBanner: doc.getElementById('complete-banner'),
        completeEyebrow: doc.getElementById('complete-eyebrow'),
        completeTitle: doc.getElementById('complete-title'),
        completeDesc: doc.getElementById('complete-desc'),
        completeTime: doc.getElementById('complete-time'),
        completeUnlock: doc.getElementById('complete-unlock'),
        nextLevelBtn: doc.getElementById('btn-next-level'),
        completeRestartBtn: doc.getElementById('btn-complete-restart'),
        returnLevelsBtn: doc.getElementById('btn-return-levels'),
        tutorialBanner: doc.getElementById('tutorial-banner'),
        tutorialStep: doc.getElementById('tutorial-step'),
        tutorialText: doc.getElementById('tutorial-text'),
      };

      this._onSelectLevel = null;
      this._levelButtons = [];
      this._pauseLevelButtons = [];
      this._cache = {};
    }

    /**
     * @param {{
     *   onTogglePause?: () => void,
     *   onReset?: () => void,
     *   onNextLevel?: () => void,
     *   onSelectLevel?: (index: number) => void,
     *   onShowLevelSelection?: () => void,
     *   onCloseLevelSelection?: () => void
     * }} handlers
     */
    bindActions(handlers = {}) {
      if (this.elements.pauseBtn && handlers.onTogglePause) {
        this.elements.pauseBtn.addEventListener('click', handlers.onTogglePause);
      }
      if (this.elements.resetBtn && handlers.onReset) {
        this.elements.resetBtn.addEventListener('click', handlers.onReset);
      }
      if (this.elements.pauseResumeBtn && handlers.onTogglePause) {
        this.elements.pauseResumeBtn.addEventListener('click', handlers.onTogglePause);
      }
      if (this.elements.pauseRestartBtn && handlers.onReset) {
        this.elements.pauseRestartBtn.addEventListener('click', handlers.onReset);
      }
      if (this.elements.pauseLevelsBtn && handlers.onShowLevelSelection) {
        this.elements.pauseLevelsBtn.addEventListener('click', handlers.onShowLevelSelection);
      }
      if (this.elements.pauseLevelsBackBtn && handlers.onCloseLevelSelection) {
        this.elements.pauseLevelsBackBtn.addEventListener('click', handlers.onCloseLevelSelection);
      }
      if (this.elements.failureRestartBtn && handlers.onReset) {
        this.elements.failureRestartBtn.addEventListener('click', handlers.onReset);
      }
      if (this.elements.completeRestartBtn && handlers.onReset) {
        this.elements.completeRestartBtn.addEventListener('click', handlers.onReset);
      }
      if (this.elements.returnLevelsBtn && handlers.onShowLevelSelection) {
        this.elements.returnLevelsBtn.addEventListener('click', handlers.onShowLevelSelection);
      }
      if (this.elements.nextLevelBtn && handlers.onNextLevel) {
        this.elements.nextLevelBtn.addEventListener('click', handlers.onNextLevel);
      }
      if (handlers.onSelectLevel) {
        this._onSelectLevel = handlers.onSelectLevel;
      }
    }

    update(data) {
      this._setText('levelNum', this.elements.levelNum, data.levelNumber);
      this._setText('levelName', this.elements.levelName, data.levelName);

      this._syncLevelSelector(
        data.levelsSummary,
        data.levelIndex || 0,
        data.progressionState
      );
      this._syncPauseLevelSelector(
        data.levelsSummary,
        data.levelIndex || 0,
        data.progressionState
      );
      if (this.elements.pauseMenuMain && this.elements.pauseMenuLevels) {
        this.elements.pauseMenuMain.classList.toggle(
          'hidden',
          Boolean(data.levelSelectionActive)
        );
        this.elements.pauseMenuLevels.classList.toggle(
          'hidden',
          !data.levelSelectionActive
        );
      }
      if (this.elements.levelSelector) {
        const showLegacySelection = Boolean(data.levelSelectionActive && !data.paused);
        this.elements.levelSelector.classList.toggle(
          'selection-active',
          showLegacySelection
        );
        this.elements.levelSelector.setAttribute(
          'aria-label',
          showLegacySelection
            ? 'Select an unlocked chamber to replay'
            : 'Chamber progression selector'
        );
      }

      // Puzzle target progress
      const aligned = data.alignedCount || 0;
      const total = data.totalDetectors || 0;
      const pct = total > 0 ? Math.min(100, Math.round((aligned / total) * 100)) : 0;
      const targetText = `${aligned} / ${total}`;
      this._setText('targets', this.elements.targets, targetText);
      this._setText('puzzleStatus', this.elements.puzzleStatus, data.puzzleStatus || 'STANDBY');

      const isComplete = !data.failed && data.puzzleStatus === 'STABILIZED';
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

      // Cooling hazard status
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

      // Conditional cooling countdown timer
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

      // Sync hold adjustment window panel
      const hasHold = typeof data.syncHoldTimer === 'number' && !data.failed && !isComplete;
      if (this.elements.holdPanel && this._cache.hasHold !== hasHold) {
        this._cache.hasHold = hasHold;
        this.elements.holdPanel.classList.toggle('hidden', !hasHold);
      }
      if (hasHold) {
        this._setText('holdTimer', this.elements.holdTimer, `${data.syncHoldTimer.toFixed(1)}s`);
        const holdLow = data.syncHoldTimer <= 4.0;
        if (this.elements.holdPanel && this._cache.holdLow !== holdLow) {
          this._cache.holdLow = holdLow;
          this.elements.holdPanel.classList.toggle('hold-low', holdLow);
        }
      }

      // Gear adjustments & sync beat panel
      const hasAdj = typeof data.maxAdjustments === 'number';
      if (this.elements.adjustmentsPanel && this._cache.hasAdj !== hasAdj) {
        this._cache.hasAdj = hasAdj;
        this.elements.adjustmentsPanel.classList.toggle('hidden', !hasAdj);
      }
      if (hasAdj) {
        const rem = data.adjustmentsRemaining || 0;
        this._setText('adjustments', this.elements.adjustments, `${rem} / ${data.maxAdjustments}`);
        const adjLow = rem <= 2;
        if (this.elements.adjustmentsPanel && this._cache.adjLow !== adjLow) {
          this._cache.adjLow = adjLow;
          this.elements.adjustmentsPanel.classList.toggle('adj-low', adjLow);
        }
        const beatActive = Boolean(data.syncBeatActive) && !isComplete && !data.failed;
        if (this.elements.syncBeat && this._cache.beatActive !== beatActive) {
          this._cache.beatActive = beatActive;
          this.elements.syncBeat.textContent = beatActive ? 'SYNC' : 'BEAT';
          this.elements.syncBeat.classList.toggle('beat-active', beatActive);
          this.elements.syncBeat.classList.toggle('beat-idle', !beatActive);
        }
      }

      const adjustmentWindow = data.adjustmentWindow;
      const hasAdjustmentWindow = Boolean(adjustmentWindow);
      if (
        this.elements.adjustmentWindow &&
        this._cache.hasAdjustmentWindow !== hasAdjustmentWindow
      ) {
        this._cache.hasAdjustmentWindow = hasAdjustmentWindow;
        this.elements.adjustmentWindow.classList.toggle('hidden', !hasAdjustmentWindow);
      }
      if (hasAdjustmentWindow && this.elements.adjustmentWindow) {
        const state = adjustmentWindow.open
          ? adjustmentWindow.warning
            ? 'CLOSING'
            : 'OPEN'
          : 'WAIT';
        const countdown = Math.max(0, Math.ceil(adjustmentWindow.secondsRemaining));
        this._setText('adjustmentWindow', this.elements.adjustmentWindow, `${state} ${countdown}s`);
        this.elements.adjustmentWindow.classList.toggle('window-open', adjustmentWindow.open && !adjustmentWindow.warning);
        this.elements.adjustmentWindow.classList.toggle('window-closing', adjustmentWindow.open && adjustmentWindow.warning);
        this.elements.adjustmentWindow.classList.toggle('window-closed', !adjustmentWindow.open);
        this.elements.adjustmentWindow.title = adjustmentWindow.open
          ? 'Shift window open: gear adjustments use one shift.'
          : `Shift window closed: gear adjustments use ${adjustmentWindow.closedAdjustmentCost} shifts.`;
      }

      // Pause / running / failed state
      const stateLabel = data.failed ? 'FAILED' : data.paused ? 'PAUSED' : 'RUNNING';
      if (this._cache.stateLabel !== stateLabel) {
        const previousState = this._cache.stateLabel;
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
        if (previousState && data.paused && this.elements.pauseResumeBtn) {
          this.elements.pauseResumeBtn.focus();
        } else if (previousState === 'PAUSED' && this.elements.pauseBtn) {
          this.elements.pauseBtn.focus();
        }
      }

      // Failure screen
      const isFailed = Boolean(data.failed);
      if (this.elements.failureOverlay && this._cache.isFailed !== isFailed) {
        this._cache.isFailed = isFailed;
        this.elements.failureOverlay.classList.toggle('hidden', !isFailed);
      }
      if (isFailed && data.failureReason) {
        this._setText('failureReason', this.elements.failureReason, data.failureReason);
      }

      // Level completion screen
      const showComplete =
        isComplete && data.showCompletionOverlay !== false && !data.paused;
      const isFinalVictory = isComplete && Boolean(data.isFinalVictory);
      if (this.elements.completeBanner && this._cache.showComplete !== showComplete) {
        this._cache.showComplete = showComplete;
        this.elements.completeBanner.classList.toggle('hidden', !showComplete);
      }
      if (this.elements.completeBanner) {
        this.elements.completeBanner.classList.toggle('final-victory', isFinalVictory);
      }
      const showNextLevel = Boolean(data.hasNextLevel && !data.isFinalVictory);
      if (this.elements.nextLevelBtn && this._cache.hasNextLevel !== showNextLevel) {
        this._cache.hasNextLevel = showNextLevel;
        this.elements.nextLevelBtn.classList.toggle('hidden', !showNextLevel);
      }
      if (this.elements.returnLevelsBtn) {
        this.elements.returnLevelsBtn.classList.toggle('hidden', !isFinalVictory);
      }
      if (this.elements.completeRestartBtn) {
        this._setText(
          'completeRestartLabel',
          this.elements.completeRestartBtn,
          isFinalVictory ? 'Replay Final Chamber' : 'Replay (R)'
        );
      }
      if (showComplete) {
        this._setText(
          'completeEyebrow',
          this.elements.completeEyebrow,
          isFinalVictory ? 'FINAL CHAMBER // VICTORY' : 'CHAMBER STABILIZED'
        );
        this._setText(
          'completeTitle',
          this.elements.completeTitle,
          isFinalVictory ? 'THE CRUCIBLE IS STABLE' : `${data.levelNumber} — ${data.levelName}`
        );
        const completionTime =
          typeof data.completionTime === 'number' ? data.completionTime : data.elapsedTime || 0;
        this._setText(
          'completeTime',
          this.elements.completeTime,
          `${isFinalVictory ? 'TOTAL COMPLETION TIME' : 'TIME'} ${formatTimer(completionTime)}`
        );
        if (isFinalVictory) {
          this._setText(
            'completeUnlock',
            this.elements.completeUnlock,
            'ALL FIVE CHAMBERS CLEARED'
          );
          this._setText(
            'completeDesc',
            this.elements.completeDesc,
            'Six slag feeds fall silent. The foundry holds its balance — you did it.'
          );
        } else if (data.hasNextLevel && data.nextLevelLabel) {
          this._setText('completeUnlock', this.elements.completeUnlock, `UNLOCKED: ${data.nextLevelLabel}`);
          this._setText(
            'completeDesc',
            this.elements.completeDesc,
            'Destructive interference locked — proceed to the next chamber.'
          );
        } else {
          this._setText('completeUnlock', this.elements.completeUnlock, 'ALL 5 CHAMBERS CLEARED');
          this._setText(
            'completeDesc',
            this.elements.completeDesc,
            'Crucible Interferometer fully stabilized across every stage!'
          );
        }
      }

      // Tutorial contextual banner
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

    _syncLevelSelector(levelsSummary, activeIndex, progressionState) {
      const container = this.elements.levelSelector;
      if (!container || !Array.isArray(levelsSummary)) return;

      if (this._levelButtons.length !== levelsSummary.length) {
        container.innerHTML = '';
        this._levelButtons = levelsSummary.map((lvl) => {
          const btn = this.doc.createElement('button');
          btn.type = 'button';
          btn.className = 'level-pill';
          btn.textContent = lvl.id;
          btn.title = `${lvl.id} — ${lvl.name}`;
          btn.addEventListener('click', () => {
            if (this._onSelectLevel) {
              this._onSelectLevel(lvl.index);
            }
          });
          container.appendChild(btn);
          return btn;
        });
      }

      const highestUnlocked = progressionState ? progressionState.highestUnlockedIndex : 0;
      const completedSet = new Set((progressionState && progressionState.completedIds) || []);
      const stateSig = `${activeIndex}|${highestUnlocked}|${Array.from(completedSet).join(',')}`;
      if (this._cache.levelSelectorSig === stateSig) return;
      this._cache.levelSelectorSig = stateSig;

      for (let i = 0; i < levelsSummary.length; i++) {
        const lvl = levelsSummary[i];
        const btn = this._levelButtons[i];
        const unlocked = i === 0 || i <= highestUnlocked;
        const completed = completedSet.has(String(lvl.id));
        const active = i === activeIndex;

        btn.disabled = !unlocked;
        btn.classList.toggle('active', active);
        btn.classList.toggle('completed', completed);
        btn.title = unlocked ? `${lvl.id} — ${lvl.name}` : `${lvl.id} — Locked`;
      }
    }

    focusLevelSelection() {
      if (!this.elements.levelSelector) return;
      this.elements.levelSelector.classList.add('selection-active');
      const firstUnlocked = this._levelButtons.find((button) => !button.disabled);
      if (firstUnlocked) {
        firstUnlocked.focus();
      }
    }

    focusPauseLevelSelection() {
      const activeButton = this._pauseLevelButtons.find((button) =>
        button.classList.contains('active') && !button.disabled
      );
      const firstUnlocked = this._pauseLevelButtons.find((button) => !button.disabled);
      const button = activeButton || firstUnlocked;
      if (button) button.focus();
    }

    focusPauseLevelButton() {
      if (this.elements.pauseLevelsBtn) this.elements.pauseLevelsBtn.focus();
    }

    _syncPauseLevelSelector(levelsSummary, activeIndex, progressionState) {
      const container = this.elements.pauseLevelList;
      if (!container || !Array.isArray(levelsSummary)) return;

      if (this._pauseLevelButtons.length !== levelsSummary.length) {
        container.innerHTML = '';
        this._pauseLevelButtons = levelsSummary.map((level) => {
          const button = this.doc.createElement('button');
          button.type = 'button';
          button.className = 'pause-level-button';
          button.addEventListener('click', () => {
            if (this._onSelectLevel) this._onSelectLevel(level.index);
          });
          container.appendChild(button);
          return button;
        });
      }

      const highestUnlocked = progressionState
        ? progressionState.highestUnlockedIndex
        : levelsSummary.length - 1;
      const completedSet = new Set((progressionState && progressionState.completedIds) || []);
      for (let i = 0; i < levelsSummary.length; i++) {
        const level = levelsSummary[i];
        const button = this._pauseLevelButtons[i];
        const unlocked = i <= highestUnlocked;
        const completed = completedSet.has(String(level.id));
        const active = i === activeIndex;
        button.disabled = !unlocked;
        button.textContent = `${level.id}  ${level.name}${completed ? '  // CLEARED' : ''}`;
        button.title = unlocked ? `${level.id} — ${level.name}` : `${level.id} — Locked`;
        button.setAttribute('aria-label', button.title);
        button.classList.toggle('active', active);
        button.classList.toggle('completed', completed);
        if (active) {
          button.setAttribute('aria-current', 'true');
        } else {
          button.removeAttribute('aria-current');
        }
      }
    }

    _setText(key, el, value) {
      if (!el || this._cache[key] === value) return;
      this._cache[key] = value;
      el.textContent = value;
    }
  }

  Crucible.UI = UI;
})(window);
