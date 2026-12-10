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
      };

      this._cache = {};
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
     * @param {{
     *   levelNumber: string,
     *   levelName: string,
     *   alignedCount: number,
     *   totalDetectors: number,
     *   puzzleStatus: string,
     *   coolingStatus: string,
     *   heatLevel: number,
     *   timerSeconds: number | null,
     *   nearbyNodeLabel: string | null,
     *   paused: boolean,
     *   fps: number,
     *   playerX: number,
     *   playerY: number
     * }} data
     */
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

      if (this.elements.targetsBar && this._cache.targetPct !== pct) {
        this._cache.targetPct = pct;
        this.elements.targetsBar.style.width = `${pct}%`;
        this.elements.targetsBar.classList.toggle('complete', total > 0 && aligned >= total);
      }
      if (this.elements.puzzleStatus && this._cache.puzzleComplete !== (total > 0 && aligned >= total)) {
        const isComplete = total > 0 && aligned >= total;
        this._cache.puzzleComplete = isComplete;
        this.elements.puzzleStatus.classList.toggle('status-aligned', isComplete);
        this.elements.puzzleStatus.classList.toggle('status-standby', !isComplete);
      }

      // Cooling hazard status
      const heatPct = Math.round((data.heatLevel || 0) * 100);
      const coolingStatus = data.coolingStatus || 'NOMINAL';
      this._setText('coolingStatus', this.elements.coolingStatus, coolingStatus);
      this._setText('heatPct', this.elements.heatPct, `${heatPct}%`);

      if (this.elements.coolingBar && this._cache.heatPctBar !== heatPct) {
        this._cache.heatPctBar = heatPct;
        this.elements.coolingBar.style.width = `${heatPct}%`;
      }
      if (this.elements.coolingPanel && this._cache.coolingClass !== coolingStatus) {
        this._cache.coolingClass = coolingStatus;
        this.elements.coolingPanel.classList.toggle('cooling-nominal', coolingStatus === 'NOMINAL');
        this.elements.coolingPanel.classList.toggle('cooling-elevated', coolingStatus === 'ELEVATED');
        this.elements.coolingPanel.classList.toggle('cooling-critical', coolingStatus === 'CRITICAL');
      }

      // Conditional timer (only shown when level has a timer)
      const hasTimer = typeof data.timerSeconds === 'number';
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

      // Pause / running state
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

      this._setText('fps', this.elements.fps, String(data.fps || 0));

      // Contextual interaction instruction
      const promptText = data.nearbyNodeLabel
        ? `NEAR ${data.nearbyNodeLabel} — Press [E] to inspect`
        : 'Inspect optical nodes using [E]';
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
