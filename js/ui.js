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
        levelSelectBtn: doc.getElementById('btn-level-selection'),
        pauseBtn: doc.getElementById('btn-pause'),
        resetBtn: doc.getElementById('btn-reset'),
        pauseOverlay: doc.getElementById('pause-overlay'),
        pauseMenuMain: doc.getElementById('pause-menu-main'),
        pauseResumeBtn: doc.getElementById('btn-pause-resume'),
        pauseRestartBtn: doc.getElementById('btn-pause-restart'),
        pauseLevelsBtn: doc.getElementById('btn-pause-levels'),
        levelSelectScreen: doc.getElementById('level-select-screen'),
        levelSelectGrid: doc.getElementById('level-select-grid'),
        levelSelectProgress: doc.getElementById('level-select-progress'),
        levelSelectBackBtn: doc.getElementById('btn-level-select-back'),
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
      this._levelCards = [];
      this._cache = {};
      this._actionBindings = [];
      this._onLevelSelectorClick = (event) =>
        this._handleLevelSelectionClick(event, this.elements.levelSelector, '.level-pill');
      this._onLevelGridClick = (event) =>
        this._handleLevelSelectionClick(event, this.elements.levelSelectGrid, '.level-card-action');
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
      this._clearActionBindings();
      this._onSelectLevel = handlers.onSelectLevel || null;
      this._bindAction(this.elements.pauseBtn, handlers.onTogglePause);
      this._bindAction(this.elements.resetBtn, handlers.onReset);
      this._bindAction(this.elements.levelSelectBtn, handlers.onShowLevelSelection);
      this._bindAction(this.elements.pauseResumeBtn, handlers.onTogglePause);
      this._bindAction(this.elements.pauseRestartBtn, handlers.onReset);
      this._bindAction(this.elements.pauseLevelsBtn, handlers.onShowLevelSelection);
      this._bindAction(this.elements.levelSelectBackBtn, handlers.onCloseLevelSelection);
      this._bindAction(this.elements.failureRestartBtn, handlers.onReset);
      this._bindAction(this.elements.completeRestartBtn, handlers.onReset);
      this._bindAction(this.elements.returnLevelsBtn, handlers.onShowLevelSelection);
      this._bindAction(this.elements.nextLevelBtn, handlers.onNextLevel);
      if (this._onSelectLevel) {
        this._bindAction(this.elements.levelSelector, this._onLevelSelectorClick);
        this._bindAction(this.elements.levelSelectGrid, this._onLevelGridClick);
      }
    }

    dispose() {
      this._clearActionBindings();
      this._onSelectLevel = null;
    }

    _bindAction(element, handler) {
      if (!element || typeof handler !== 'function') return;
      element.addEventListener('click', handler);
      this._actionBindings.push({ element, handler });
    }

    _clearActionBindings() {
      for (const binding of this._actionBindings) {
        binding.element.removeEventListener('click', binding.handler);
      }
      this._actionBindings.length = 0;
    }

    _handleLevelSelectionClick(event, container, selector) {
      const target = event.target;
      const button = target && typeof target.closest === 'function' ? target.closest(selector) : null;
      if (!container || !button || !container.contains(button) || button.disabled) return;
      const index = Number(button.dataset.levelIndex);
      if (Number.isInteger(index) && this._onSelectLevel) this._onSelectLevel(index);
    }

    update(data) {
      this._setText('levelNum', this.elements.levelNum, data.levelNumber);
      this._setText('levelName', this.elements.levelName, data.levelName);

      this._syncLevelSelector(
        data.levelsSummary,
        data.levelIndex || 0,
        data.progressionState
      );
      this._syncLevelSelection(
        data.levelsSummary,
        data.levelIndex || 0,
        data.progressionState
      );
      const showLevelSelection = Boolean(data.levelSelectionActive);
      if (this.elements.levelSelectScreen && this._cache.showLevelSelection !== showLevelSelection) {
        this._cache.showLevelSelection = showLevelSelection;
        this.elements.levelSelectScreen.classList.toggle('hidden', !showLevelSelection);
      }
      if (this.elements.pauseMenuMain) {
        if (this._cache.pauseMenuHidden !== showLevelSelection) {
          this._cache.pauseMenuHidden = showLevelSelection;
          this.elements.pauseMenuMain.classList.toggle('hidden', showLevelSelection);
        }
      }
      if (this.elements.levelSelectBackBtn) {
        this._setText(
          'levelSelectBackLabel',
          this.elements.levelSelectBackBtn,
          data.failed ? 'Back to Failure Screen' : 'Back to Pause Menu'
        );
      }
      if (this.elements.levelSelector) {
        const showLegacySelection = Boolean(data.levelSelectionActive && !data.paused);
        if (this._cache.showLegacySelection !== showLegacySelection) {
          this._cache.showLegacySelection = showLegacySelection;
          this.elements.levelSelector.classList.toggle('selection-active', showLegacySelection);
          this.elements.levelSelector.setAttribute(
            'aria-label',
            showLegacySelection
              ? 'Select an unlocked chamber to replay'
              : 'Chamber progression selector'
          );
        }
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
        const windowSig = `${adjustmentWindow.open}|${adjustmentWindow.warning}`;
        if (this._cache.adjustmentWindowSig !== windowSig) {
          this._cache.adjustmentWindowSig = windowSig;
          this.elements.adjustmentWindow.classList.toggle(
            'window-open',
            adjustmentWindow.open && !adjustmentWindow.warning
          );
          this.elements.adjustmentWindow.classList.toggle(
            'window-closing',
            adjustmentWindow.open && adjustmentWindow.warning
          );
          this.elements.adjustmentWindow.classList.toggle('window-closed', !adjustmentWindow.open);
        }
        const windowTitle = adjustmentWindow.open
          ? 'Shift window open: gear adjustments use one shift.'
          : `Shift window closed: gear adjustments use ${adjustmentWindow.closedAdjustmentCost} shifts.`;
        if (this._cache.adjustmentWindowTitle !== windowTitle) {
          this._cache.adjustmentWindowTitle = windowTitle;
          this.elements.adjustmentWindow.title = windowTitle;
        }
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
        if (previousState && data.paused && this.elements.pauseResumeBtn) {
          this.elements.pauseResumeBtn.focus();
        } else if (previousState === 'PAUSED' && this.elements.pauseBtn) {
          this.elements.pauseBtn.focus();
        }
      }
        if (this.elements.pauseOverlay) {
          const pauseOverlayHidden = !data.paused || data.failed || showLevelSelection;
          if (this._cache.pauseOverlayHidden !== pauseOverlayHidden) {
            this._cache.pauseOverlayHidden = pauseOverlayHidden;
            this.elements.pauseOverlay.classList.toggle('hidden', pauseOverlayHidden);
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
        if (this._cache.finalVictory !== isFinalVictory) {
          this._cache.finalVictory = isFinalVictory;
          this.elements.completeBanner.classList.toggle('final-victory', isFinalVictory);
        }
      }
      const showNextLevel = Boolean(data.hasNextLevel && !data.isFinalVictory);
      if (this.elements.nextLevelBtn && this._cache.hasNextLevel !== showNextLevel) {
        this._cache.hasNextLevel = showNextLevel;
        this.elements.nextLevelBtn.classList.toggle('hidden', !showNextLevel);
      }
      if (this.elements.returnLevelsBtn) {
        const returnLevelsHidden = !isFinalVictory;
        if (this._cache.returnLevelsHidden !== returnLevelsHidden) {
          this._cache.returnLevelsHidden = returnLevelsHidden;
          this.elements.returnLevelsBtn.classList.toggle('hidden', returnLevelsHidden);
        }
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
          btn.dataset.levelIndex = String(lvl.index);
          container.appendChild(btn);
          return btn;
        });
      }

      const highestUnlocked = progressionState ? progressionState.highestUnlockedIndex : 0;
      const completedIds = (progressionState && progressionState.completedIds) || [];
      const stateSig = `${activeIndex}|${highestUnlocked}|${completedIds.join(',')}`;
      if (this._cache.levelSelectorSig === stateSig) return;
      this._cache.levelSelectorSig = stateSig;
      const completedSet = new Set(completedIds);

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
      const activeCard = this._levelCards.find((card) =>
        card.active && !card.action.disabled
      );
      const firstUnlocked = this._levelCards.find((card) => !card.action.disabled);
      const card = activeCard || firstUnlocked;
      if (card) card.action.focus();
    }

    focusPauseLevelButton() {
      if (this.elements.pauseLevelsBtn) this.elements.pauseLevelsBtn.focus();
    }

    focusFailureRestartButton() {
      if (this.elements.failureRestartBtn) this.elements.failureRestartBtn.focus();
    }

    _syncLevelSelection(levelsSummary, activeIndex, progressionState) {
      const container = this.elements.levelSelectGrid;
      if (!container || !Array.isArray(levelsSummary)) return;

      if (this._levelCards.length !== levelsSummary.length) {
        container.innerHTML = '';
        this._levelCards = levelsSummary.map((level) => {
          const card = this.doc.createElement('article');
          card.className = 'level-card';

          const top = this.doc.createElement('div');
          top.className = 'level-card-top';
          const number = this.doc.createElement('span');
          number.className = 'level-card-number';
          const status = this.doc.createElement('span');
          status.className = 'level-card-status';
          const current = this.doc.createElement('span');
          current.className = 'level-card-current hidden';
          current.textContent = 'CURRENT';
          top.append(number, status, current);

          const title = this.doc.createElement('h3');
          title.className = 'level-card-title';
          const description = this.doc.createElement('p');
          description.className = 'level-card-description';

          const difficulty = this.doc.createElement('div');
          difficulty.className = 'level-card-difficulty';
          const difficultyLabel = this.doc.createElement('span');
          difficultyLabel.textContent = 'DIFFICULTY';
          const difficultyValue = this.doc.createElement('strong');
          difficulty.append(difficultyLabel, difficultyValue);

          const footer = this.doc.createElement('div');
          footer.className = 'level-card-footer';
          const completion = this.doc.createElement('span');
          completion.className = 'level-card-completion';
          const completionMark = this.doc.createElement('span');
          completionMark.className = 'level-card-completion-mark';
          const completionText = this.doc.createElement('span');
          completion.append(completionMark, completionText);

          const button = this.doc.createElement('button');
          button.type = 'button';
          button.className = 'level-card-action';
          button.dataset.levelIndex = String(level.index);
          footer.append(completion, button);
          card.append(top, title, description, difficulty, footer);
          container.appendChild(card);
          return {
            card,
            number,
            status,
            current,
            title,
            description,
            difficulty: difficultyValue,
            completion,
            completionMark,
            completionText,
            action: button,
            active: false,
          };
        });
      }

      const highestUnlocked = progressionState ? progressionState.highestUnlockedIndex : 0;
      const completedIds = (progressionState && progressionState.completedIds) || [];
      const stateSig = `${activeIndex}|${highestUnlocked}|${completedIds.join(',')}`;
      if (this._cache.levelSelectionSig === stateSig) return;
      this._cache.levelSelectionSig = stateSig;
      const completedSet = new Set(completedIds);
      let unlockedCount = 0;
      let completedCount = 0;
      for (let i = 0; i < levelsSummary.length; i++) {
        const level = levelsSummary[i];
        const item = this._levelCards[i];
        const unlocked = i === 0 || i <= highestUnlocked;
        const completed = unlocked && completedSet.has(String(level.id));
        const active = i === activeIndex;
        if (unlocked) unlockedCount += 1;
        if (completed) completedCount += 1;

        item.active = active;
        item.number.textContent = level.id;
        item.status.textContent = unlocked ? (completed ? 'CLEARED' : 'UNLOCKED') : 'LOCKED';
        item.current.classList.toggle('hidden', !active);
        item.title.textContent = level.name;
        item.description.textContent = level.description || '';
        item.difficulty.textContent = level.difficulty || 'Unrated';
        item.card.classList.toggle('is-locked', !unlocked);
        item.card.classList.toggle('is-completed', completed);
        item.card.classList.toggle('is-current', active);
        item.completion.classList.toggle('is-completed', completed);
        item.completionMark.textContent = completed ? '✓' : unlocked ? '○' : '×';
        item.completionText.textContent = completed
          ? 'CHAMBER CLEARED'
          : unlocked
            ? 'NOT YET CLEARED'
            : 'PREVIOUS CHAMBER REQUIRED';
        item.action.disabled = !unlocked;
        item.action.textContent = !unlocked
          ? 'Locked'
          : completed
            ? 'Replay Chamber'
            : active
              ? 'Restart Chamber'
              : 'Enter Chamber';
        item.action.setAttribute(
          'aria-label',
          unlocked
            ? `${item.action.textContent}: Level ${level.id}, ${level.name}`
            : `Level ${level.id}, ${level.name} is locked`
        );
        if (active) {
          item.action.setAttribute('aria-current', 'true');
        } else {
          item.action.removeAttribute('aria-current');
        }
      }
      if (this.elements.levelSelectProgress) {
        this._setText(
          'levelSelectProgress',
          this.elements.levelSelectProgress,
          `${unlockedCount} / ${levelsSummary.length} UNLOCKED · ${completedCount} CLEARED`
        );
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
