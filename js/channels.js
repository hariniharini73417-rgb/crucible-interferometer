(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  const CHANNEL_STATES = {
    MOLTEN: 'molten',
    COOLING: 'cooling',
    CRUST: 'crust',
    REHEATING: 'reheating',
  };

  /**
   * Reusable interactive molten-slag channel object driven by two wave sources.
   * When opposing waves cancel sufficiently via destructive interference,
   * the channel stabilizes into a solid walkable slag crust.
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
      this.flowDir = config.flowDir === -1 ? -1 : 1;
      this.flowSpeed = config.flowSpeed || 38;
      this.crustDuration = typeof config.crustDuration === 'number' ? config.crustDuration : 6.0;
      this.linkedNodeId = config.linkedNodeId || null;
      this.isTarget = Boolean(config.isTarget);
      this.label = config.label || 'SLAG CHANNEL';
      this.stabilizationThreshold =
        typeof config.stabilizationThreshold === 'number' ? config.stabilizationThreshold : 0.28;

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
      this.temperature = 1 - this.crustProgress * 0.78;
      this.flowOffset = 0;
      this.waveTime = 0;
      this.ripplePhase = 0;
      this.rippleDir = this.flowDir;
      this.wavePhaseOffset = 0;
      this.waveAmplitude = 1;

      this.sourceA = { ...this._baseSourceA };
      this.sourceB = { ...this._baseSourceB };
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
      this.cancellationPoints = [];
      this.waveformSamples = [];

      this._initSurfaceEffects();
      this._recomputeInterference();
    }

    /**
     * Initiates temporary manual cooling quench into a walkable slag crust.
     */
    cool() {
      this.manualCoolTimer = this.crustDuration;
      if (this.state !== CHANNEL_STATES.CRUST) {
        this.state = CHANNEL_STATES.COOLING;
      }
    }

    heat() {
      this.manualCoolTimer = 0;
      if (!this.waveStabilized && this.state !== CHANNEL_STATES.MOLTEN) {
        this.state = CHANNEL_STATES.REHEATING;
      }
    }

    toggle() {
      if (this.waveStabilized) return;
      if (this.state === CHANNEL_STATES.MOLTEN || this.state === CHANNEL_STATES.REHEATING) {
        this.cool();
      } else {
        this.heat();
      }
    }

    /**
     * Applies wave source B parameters (direction, phase, amplitude) from a linked WaveSplitter.
     * @param {{ rippleDir?: number, phaseOffset?: number, amplitude?: number, moving?: boolean }} influence
     */
    applyWaveInfluence(influence) {
      if (!influence) return;
      if (typeof influence.rippleDir === 'number') {
        this.rippleDir = influence.rippleDir;
        this.sourceB.direction = influence.rippleDir === 0 ? this.sourceA.direction : influence.rippleDir;
      }
      if (typeof influence.phaseOffset === 'number') {
        this.wavePhaseOffset = influence.phaseOffset;
        this.sourceB.phase = influence.phaseOffset;
      }
      if (typeof influence.amplitude === 'number') {
        this.sourceB.amplitude = influence.amplitude;
      }
      this.waveAmplitude = influence.moving ? 1.35 : 1.0;
      this._recomputeInterference();
    }

    isWalkable() {
      return this.crustProgress >= 0.75;
    }

    isHazardous() {
      return this.crustProgress < 0.75;
    }

    isStabilized() {
      return this.waveStabilized && this.crustProgress >= 0.75;
    }

    getSurfaceBox() {
      return {
        x: this.x,
        y: this.y,
        width: this.width,
        height: this.height,
      };
    }

    getHazardBox() {
      return {
        x: this.x + 6,
        y: this.y + 4,
        width: Math.max(8, this.width - 12),
        height: Math.max(8, this.height - 4),
      };
    }

    /**
     * Advances wave propagation, interference evaluation, surface ripples, and stabilization.
     * @param {number} dt
     */
    update(dt) {
      if (dt <= 0) return;

      this.justStabilized = false;
      this.waveTime += dt;
      this._recomputeInterference();

      // Stabilization driven by destructive interference OR temporary manual cooling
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

      const flowFactor = 1 - this.crustProgress * 0.9;
      this.flowOffset = (this.flowOffset + this.flowSpeed * this.flowDir * flowFactor * dt) % 128;
      const dirSign = this.rippleDir === 0 ? 1 : this.rippleDir;
      this.ripplePhase += dt * (2.6 + flowFactor * 2.2) * dirSign;

      this.temperature = Math.max(0.16, Math.min(1, 1 - this.crustProgress * 0.82));

      // Animate ripples propagating from the two wave sources
      for (const r of this.ripples) {
        const src = r.source === 'B' ? this.sourceB : this.sourceA;
        const speedFactor = 0.5 + src.amplitude * 0.5;
        r.t += dt * r.speed * speedFactor * (0.35 + flowFactor * 0.75);
        r.x += this.flowSpeed * 0.5 * src.direction * flowFactor * dt;
        if (r.t >= 1) {
          r.t = 0;
          r.x = r.source === 'A' ? (src.direction > 0 ? 10 : this.width - 10) : (src.direction < 0 ? this.width - 10 : 10);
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

    _recomputeInterference() {
      const waveApi = Crucible.InterferometerWave;
      if (!waveApi) return;

      const prevStable = this.waveStabilized;
      this.interference = waveApi.computeInterferenceMetrics(this.sourceA, this.sourceB, {
        stabilizationThreshold: this.stabilizationThreshold,
      });
      this.waveStabilized = this.interference.stabilized;
      if (!prevStable && this.waveStabilized) {
        this.justStabilized = true;
      }

      this.cancellationPoints = waveApi.findCancellationPoints(this.sourceA, this.sourceB);
      this.waveformSamples = waveApi.sampleWaveform(this.sourceA, this.sourceB, this.waveTime, 22);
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
      this.channels = defs.map((def) => new MoltenChannel(def));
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
