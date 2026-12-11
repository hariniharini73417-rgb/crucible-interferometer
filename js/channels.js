(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  const CHANNEL_STATES = {
    MOLTEN: 'molten',
    COOLING: 'cooling',
    CRUST: 'crust',
    REHEATING: 'reheating',
    SEIZED: 'seized',
  };

  /**
   * Reusable interactive molten-slag channel object driven by two wave sources.
   * Supports:
   *  - Harmonic wave stabilization into a safe walkable slag bridge
   *  - Configurable ambient cooling progression timer on designated channels
   *    that gradually solidifies unstabilized lava into a seized slag hazard.
   */
  class MoltenChannel {
    /**
     * @param {{
     *   id: string,
     *   x: number,
     *   y: number,
     *   width: number,
     *   height: number,
     *   flowDir?: number,
     *   flowSpeed?: number,
     *   initialState?: string,
     *   crustDuration?: number,
     *   linkedNodeId?: string | null,
     *   isTarget?: boolean,
     *   coolingHazard?: boolean,
     *   coolingRateMultiplier?: number,
     *   sourceA?: { amplitude?: number, phase?: number, direction?: number },
     *   sourceB?: { amplitude?: number, phase?: number, direction?: number },
     *   stabilizationThreshold?: number,
     *   label?: string
     * }} config
     */
    constructor(config) {
      this.id = config.id;
      this.x = config.x;
      this.y = config.y;
      this.width = config.width;
      this.height = config.height;
      this._surfaceBox = {};
      this._hazardBox = {};
      this.flowDir = config.flowDir === -1 ? -1 : 1;
      this.flowSpeed = config.flowSpeed || 38;
      this.crustDuration = typeof config.crustDuration === 'number' ? config.crustDuration : 6.0;
      this.linkedNodeId = config.linkedNodeId || null;
      this.isTarget = Boolean(config.isTarget);
      this.coolingHazard = Boolean(config.coolingHazard);
      this.coolingRateMultiplier =
        typeof config.coolingRateMultiplier === 'number' ? config.coolingRateMultiplier : 1.0;
      this.label = config.label || 'SLAG CHANNEL';
      this.stabilizationThreshold =
        typeof config.stabilizationThreshold === 'number' ? config.stabilizationThreshold : 0.28;
      this._interferenceOptions = {
        stabilizationThreshold: this.stabilizationThreshold,
      };
      this.wavenumber =
        typeof config.wavenumber === 'number'
          ? config.wavenumber
          : Crucible.InterferometerWave
            ? Crucible.InterferometerWave.DEFAULT_WAVENUMBER
            : Math.PI * 3;
      this.angularFreq =
        typeof config.angularFreq === 'number'
          ? config.angularFreq
          : Crucible.InterferometerWave
            ? Crucible.InterferometerWave.DEFAULT_ANGULAR_FREQ
            : 4.2;

      this._baseSourceA = {
        amplitude: config.sourceA && typeof config.sourceA.amplitude === 'number' ? config.sourceA.amplitude : 1.0,
        phase: config.sourceA && typeof config.sourceA.phase === 'number' ? config.sourceA.phase : 0,
        direction: config.sourceA && typeof config.sourceA.direction === 'number' ? config.sourceA.direction : this.flowDir,
      };
      this._baseSourceB = {
        amplitude: config.sourceB && typeof config.sourceB.amplitude === 'number' ? config.sourceB.amplitude : 0.45,
        phase: config.sourceB && typeof config.sourceB.phase === 'number' ? config.sourceB.phase : 0,
        direction: config.sourceB && typeof config.sourceB.direction === 'number' ? config.sourceB.direction : this.flowDir,
      };

      this._initialState = config.initialState || CHANNEL_STATES.MOLTEN;
      this.ripples = [];
      this.bubbles = [];

      this.reset();
    }

    reset() {
      this.state = this._initialState;
      this.crustProgress =
        this.state === CHANNEL_STATES.CRUST
          ? 1
          : this.state === CHANNEL_STATES.COOLING
            ? 0.45
            : 0;
      this.manualCoolTimer = 0;
      this.coolingProgress = 0; // 0..1 premature cooling hazard progress
      this.coolingRate = 0.022 * this.coolingRateMultiplier;
      this.warningProgress = 0.6;
      this.criticalProgress = 0.85;
      this.seized = false;
      this.warningState = 'safe'; // 'safe' | 'warning' | 'critical' | 'seized'
      this.penaltyFlashTimer = 0;
      this.reliefFlashTimer = 0;

      this.temperature = 1 - this.crustProgress * 0.78;
      this.flowOffset = 0;
      this.waveTime = 0;
      this.ripplePhase = 0;
      this.rippleDir = this.flowDir;
      this.wavePhaseOffset = 0;
      this.waveAmplitude = 1;

      this.sourceA = { ...this._baseSourceA };
      this.sourceB = { ...this._baseSourceB };
      this._splitterRippleDirection = this.sourceB.direction;
      this.hazardRippleShift = false;
      this.hazardUnstable = false;
      this.interference = {
        opposing: this.sourceA.direction * this.sourceB.direction < 0,
        phaseDelta: 0,
        resultingAmplitude: this.sourceA.amplitude + this.sourceB.amplitude,
        maxAmplitude: this.sourceA.amplitude + this.sourceB.amplitude,
        cancellationRatio: 0,
        stabilized: false,
      };
      this.waveStabilized = false;
      this.justStabilized = false;
      this.justEnteredWarning = false;
      this.justEnteredCritical = false;
      this.justSeized = false;
      this.cancellationPoints = [];
      this.waveformSamples = [];

      this._initSurfaceEffects();
      this._recomputeInterference();
    }

    /**
     * Configures per-level cooling speed and warning thresholds.
     * @param {{ channelCoolingRate?: number, warningProgress?: number, criticalProgress?: number }} [cfg]
     */
    configureCooling(cfg = {}) {
      if (typeof cfg.channelCoolingRate === 'number') {
        this.coolingRate = Math.max(0, cfg.channelCoolingRate) * this.coolingRateMultiplier;
      }
      if (typeof cfg.warningProgress === 'number') {
        this.warningProgress = cfg.warningProgress;
      }
      if (typeof cfg.criticalProgress === 'number') {
        this.criticalProgress = cfg.criticalProgress;
      }
    }

    /**
     * Applies a cooling surge penalty for incorrect actions or hazard contact.
     * @param {number} amount
     */
    applyCoolingPenalty(amount) {
      if (!this.coolingHazard || this.waveStabilized || this.seized) return false;
      this.coolingProgress = Math.min(1, this.coolingProgress + Math.max(0, amount));
      this.penaltyFlashTimer = 0.7;
      this._updateWarningState();
      return true;
    }

    /**
     * Applies thermal cooling relief when shifting during a synchronized ripple beat.
     * @param {number} amount
     */
    applyCoolingRelief(amount) {
      if (!this.coolingHazard || this.seized) return false;
      this.coolingProgress = Math.max(0, this.coolingProgress - Math.max(0, amount));
      this.reliefFlashTimer = 0.75;
      this._updateWarningState();
      return true;
    }

    /**
     * Returns remaining seconds until slag seizure (null if not cooling).
     * @returns {number | null}
     */
    getCoolingTimeRemaining() {
      if (!this.coolingHazard || this.waveStabilized || this.coolingRate <= 0) return null;
      return Math.max(0, (1 - this.coolingProgress) / this.coolingRate);
    }

    cool() {
      if (this.seized) return;
      this.manualCoolTimer = this.crustDuration;
      if (this.state !== CHANNEL_STATES.CRUST) {
        this.state = CHANNEL_STATES.COOLING;
      }
    }

    heat() {
      if (this.seized) return;
      this.manualCoolTimer = 0;
      if (!this.waveStabilized && this.state !== CHANNEL_STATES.MOLTEN) {
        this.state = CHANNEL_STATES.REHEATING;
      }
    }

    toggle() {
      if (this.waveStabilized || this.seized) return;
      if (this.state === CHANNEL_STATES.MOLTEN || this.state === CHANNEL_STATES.REHEATING) {
        this.cool();
      } else {
        this.heat();
      }
    }

    applyWaveInfluence(influence) {
      if (!influence) return;
      let waveChanged = false;
      if (typeof influence.rippleDir === 'number') {
        const rippleDirection =
          influence.rippleDir === 0 ? this.sourceA.direction : influence.rippleDir;
        if (this._splitterRippleDirection !== rippleDirection) {
          this._splitterRippleDirection = rippleDirection;
          waveChanged = true;
        }
      }
      if (typeof influence.phaseOffset === 'number') {
        if (this.wavePhaseOffset !== influence.phaseOffset) {
          this.wavePhaseOffset = influence.phaseOffset;
          this.sourceB.phase = influence.phaseOffset;
          waveChanged = true;
        }
      }
      if (typeof influence.amplitude === 'number') {
        if (this.sourceB.amplitude !== influence.amplitude) {
          this.sourceB.amplitude = influence.amplitude;
          waveChanged = true;
        }
      }
      this.waveAmplitude = influence.moving ? 1.35 : 1.0;
      if (waveChanged) {
        this._applyRippleDirection();
        this._recomputeInterference();
      }
    }

    setHazardRippleShift(active) {
      const shifted = Boolean(active);
      if (this.hazardRippleShift === shifted) return;
      this.hazardRippleShift = shifted;
      this._applyRippleDirection();
      this._recomputeInterference();
    }

    setTemporaryUnstable(active) {
      const unstable = Boolean(active);
      if (this.hazardUnstable === unstable) return;
      this.hazardUnstable = unstable;
      this._recomputeInterference();
    }

    _applyRippleDirection() {
      this.rippleDir = this.hazardRippleShift
        ? -this._splitterRippleDirection
        : this._splitterRippleDirection;
      this.sourceB.direction = this.rippleDir;
    }

    isWalkable() {
      return !this.seized && this.crustProgress >= 0.75;
    }

    isHazardous() {
      return this.seized || this.crustProgress < 0.75;
    }

    isStabilized() {
      return !this.seized && this.waveStabilized && this.crustProgress >= 0.75;
    }

    /**
     * Effective visual crust coverage combining harmonic stabilization/manual cool
     * or premature hazardous slag solidification.
     * @returns {number}
     */
    getVisualCrustProgress() {
      if (this.seized) return 1;
      return Math.max(this.crustProgress, this.coolingProgress * 0.92);
    }

    getSurfaceBox() {
      this._surfaceBox.x = this.x;
      this._surfaceBox.y = this.y;
      this._surfaceBox.width = this.width;
      this._surfaceBox.height = this.height;
      return this._surfaceBox;
    }

    getHazardBox() {
      this._hazardBox.x = this.x + 6;
      this._hazardBox.y = this.y + 4;
      this._hazardBox.width = Math.max(8, this.width - 12);
      this._hazardBox.height = Math.max(8, this.height - 4);
      return this._hazardBox;
    }

    update(dt) {
      if (dt <= 0) return;

      this.justStabilized = false;
      this.justEnteredWarning = false;
      this.justEnteredCritical = false;
      this.justSeized = false;

      if (this.penaltyFlashTimer > 0) {
        this.penaltyFlashTimer = Math.max(0, this.penaltyFlashTimer - dt);
      }
      if (this.reliefFlashTimer > 0) {
        this.reliefFlashTimer = Math.max(0, this.reliefFlashTimer - dt);
      }

      this.waveTime += dt;
      this._recomputeInterference();

      // Designated cooling hazard timer advances when unstabilized and pauses when stabilized
      if (this.coolingHazard && !this.seized) {
        if (this.waveStabilized) {
          // Stabilized channels gently recover ambient thermal stability
          this.coolingProgress = Math.max(0, this.coolingProgress - dt * 0.25);
          this.warningState = 'safe';
        } else if (this.manualCoolTimer <= 0 && this.coolingRate > 0) {
          this.coolingProgress = Math.min(1, this.coolingProgress + this.coolingRate * dt);
          this._updateWarningState();
        }
      }

      if (this.seized) {
        this.state = CHANNEL_STATES.SEIZED;
        this.crustProgress = 1;
        this.temperature = 0.1;
        return;
      }

      if (this.manualCoolTimer > 0) {
        this.manualCoolTimer = Math.max(0, this.manualCoolTimer - dt);
      }
      const shouldCool = this.waveStabilized || this.manualCoolTimer > 0;

      if (shouldCool) {
        if (this.crustProgress < 1) {
          this.state = CHANNEL_STATES.COOLING;
          this.crustProgress = Math.min(1, this.crustProgress + dt * 1.45);
          if (this.crustProgress >= 1) {
            this.state = CHANNEL_STATES.CRUST;
          }
        } else {
          this.state = CHANNEL_STATES.CRUST;
        }
      } else {
        if (this.crustProgress > 0) {
          this.state = CHANNEL_STATES.REHEATING;
          this.crustProgress = Math.max(0, this.crustProgress - dt * 0.52);
          if (this.crustProgress <= 0) {
            this.state = CHANNEL_STATES.MOLTEN;
          }
        } else {
          this.state = CHANNEL_STATES.MOLTEN;
        }
      }

      const visualCrust = this.getVisualCrustProgress();
      const flowFactor = 1 - visualCrust * 0.9;
      this.flowOffset = (this.flowOffset + this.flowSpeed * this.flowDir * flowFactor * dt) % 128;
      const dirSign = this.rippleDir === 0 ? 1 : this.rippleDir;
      this.ripplePhase += dt * (2.6 + flowFactor * 2.2) * dirSign;

      this.temperature = Math.max(0.14, Math.min(1, 1 - visualCrust * 0.84));

      for (const r of this.ripples) {
        const src = r.source === 'B' ? this.sourceB : this.sourceA;
        const speedFactor = 0.5 + src.amplitude * 0.5;
        r.t += dt * r.speed * speedFactor * (0.35 + flowFactor * 0.75);
        r.x += this.flowSpeed * 0.5 * src.direction * flowFactor * dt;
        if (r.t >= 1) {
          r.t = 0;
          r.x =
            r.source === 'A'
              ? src.direction > 0
                ? 10
                : this.width - 10
              : src.direction < 0
                ? this.width - 10
                : 10;
        }
        if (r.x < 6) r.x = this.width - 8;
        if (r.x > this.width - 6) r.x = 8;
      }

      for (const b of this.bubbles) {
        b.phase += dt * b.rate;
        if (b.phase >= Math.PI * 2) {
          b.phase -= Math.PI * 2;
        }
      }
    }

    _updateWarningState() {
      const prev = this.warningState;
      if (this.coolingProgress >= 1) {
        this.seized = true;
        this.state = CHANNEL_STATES.SEIZED;
        this.warningState = 'seized';
        if (prev !== 'seized') this.justSeized = true;
      } else if (this.coolingProgress >= this.criticalProgress) {
        this.warningState = 'critical';
        if (prev !== 'critical') this.justEnteredCritical = true;
      } else if (this.coolingProgress >= this.warningProgress) {
        this.warningState = 'warning';
        if (prev === 'safe') this.justEnteredWarning = true;
      } else {
        this.warningState = 'safe';
      }
    }

    _recomputeInterference() {
      const waveApi = Crucible.InterferometerWave;
      if (!waveApi) return;

      const prevStable = this.waveStabilized;
      this.interference = waveApi.computeInterferenceMetrics(
        this.sourceA,
        this.sourceB,
        this._interferenceOptions,
        this.interference
      );
      this.waveStabilized = this.interference.stabilized && !this.hazardUnstable;
      if (!prevStable && this.waveStabilized) {
        this.justStabilized = true;
      }

      this.cancellationPoints = waveApi.findCancellationPoints(
        this.sourceA,
        this.sourceB,
        this.wavenumber,
        this.cancellationPoints
      );
      this.waveformSamples = waveApi.sampleWaveform(
        this.sourceA,
        this.sourceB,
        this.waveTime,
        24,
        this.wavenumber,
        this.angularFreq,
        this.waveformSamples
      );
    }

    _initSurfaceEffects() {
      const rippleCount = Math.max(4, Math.floor(this.width / 20));
      this.ripples = [];
      for (let i = 0; i < rippleCount; i++) {
        const source = i % 2 === 0 ? 'A' : 'B';
        this.ripples.push({
          source,
          x: 10 + ((i + 0.5) / rippleCount) * (this.width - 20),
          t: (i / rippleCount) % 1,
          speed: 0.48 + (i % 3) * 0.14,
          maxRadius: 7 + (i % 2) * 3,
        });
      }

      const bubbleCount = Math.max(3, Math.floor(this.width / 24));
      this.bubbles = [];
      for (let i = 0; i < bubbleCount; i++) {
        this.bubbles.push({
          x: 10 + ((i * 29) % Math.max(16, this.width - 20)),
          yOffset: 4 + ((i * 7) % Math.max(8, this.height - 10)),
          phase: i * 1.3,
          rate: 2.2 + (i % 3) * 0.7,
        });
      }
    }
  }

  /**
   * Manages the active level's reusable MoltenChannel instances.
   */
  class ChannelManager {
    constructor() {
      this.channels = [];
    }

    loadFromLevel(level) {
      const defs = level && Array.isArray(level.channels) ? level.channels : [];
      const coolingCfg = (level && level.cooling) || {};
      this.channels = defs.map((def) => {
        const ch = new MoltenChannel(def);
        ch.configureCooling(coolingCfg);
        return ch;
      });
    }

    reset() {
      for (const ch of this.channels) {
        ch.reset();
      }
    }

    update(dt) {
      for (const ch of this.channels) {
        ch.update(dt);
      }
    }

    /**
     * Applies a cooling surge penalty to all unstabilized designated cooling channels,
     * or a specific channel when channelId is provided.
     * @param {number} amount
     * @param {string | null} [channelId]
     * @returns {Array<MoltenChannel>}
     */
    applyPenalty(amount, channelId = null) {
      const penalized = [];
      for (const ch of this.channels) {
        if (channelId && ch.id !== channelId) continue;
        if (ch.applyCoolingPenalty(amount)) {
          penalized.push(ch);
        }
      }
      return penalized;
    }

    findNearbyChannel(player, reach = 58) {
      if (!player) return null;
      const py = player.y - (player.height ? player.height * 0.4 : 16);
      let best = null;
      let bestDistSq = reach * reach;

      for (const ch of this.channels) {
        const cx = Math.max(ch.x, Math.min(player.x, ch.x + ch.width));
        const cy = Math.max(ch.y, Math.min(py, ch.y + ch.height));
        const dx = player.x - cx;
        const dy = py - cy;
        const distSq = dx * dx + dy * dy;
        if (distSq <= bestDistSq) {
          bestDistSq = distSq;
          best = ch;
        }
      }

      return best;
    }

    interactByNodeId(nodeId) {
      let triggered = false;
      for (const ch of this.channels) {
        if (ch.linkedNodeId === nodeId) {
          ch.toggle();
          triggered = true;
        }
      }
      return triggered;
    }

    getChannels() {
      return this.channels;
    }

    getChannelById(id) {
      for (const ch of this.channels) {
        if (ch.id === id) return ch;
      }
      return null;
    }

    getMaxCoolingProgress() {
      let maxProg = 0;
      for (const ch of this.channels) {
        if (!ch.coolingHazard || ch.waveStabilized) continue;
        if (ch.coolingProgress > maxProg) maxProg = ch.coolingProgress;
      }
      return maxProg;
    }

    getMinTimeRemaining() {
      let minSec = null;
      for (const ch of this.channels) {
        const rem = ch.getCoolingTimeRemaining();
        if (rem !== null && (minSec === null || rem < minSec)) {
          minSec = rem;
        }
      }
      return minSec;
    }

    getAverageHeat() {
      if (this.channels.length === 0) return 0;
      let sum = 0;
      for (const ch of this.channels) {
        sum += ch.temperature;
      }
      return sum / this.channels.length;
    }
  }

  Crucible.CHANNEL_STATES = CHANNEL_STATES;
  Crucible.MoltenChannel = MoltenChannel;
  Crucible.ChannelManager = ChannelManager;
})(window);
