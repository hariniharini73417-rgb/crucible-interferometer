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
   * Reusable interactive molten-slag channel object.
   * Supports animated flowing magma, surface ripples, cooling slag crust
   * state transitions, walkable solidified bridging, and hazard detection.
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
      this.crustDuration = typeof config.crustDuration === 'number' ? config.crustDuration : 9.0;
      this.linkedNodeId = config.linkedNodeId || null;
      this.label = config.label || 'SLAG CHANNEL';

      this._initialState = config.initialState || CHANNEL_STATES.MOLTEN;
      this.flowOffset = 0;
      this.ripplePhase = 0;
      this.rippleDir = this.flowDir;
      this.wavePhaseOffset = 0;
      this.waveAmplitude = 1;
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
      this.crustTimer = this.state === CHANNEL_STATES.CRUST ? this.crustDuration : 0;
      this.temperature = 1 - this.crustProgress * 0.78;
      this.flowOffset = 0;
      this.ripplePhase = 0;
      this.rippleDir = this.flowDir;
      this.wavePhaseOffset = 0;
      this.waveAmplitude = 1;
      this._initSurfaceEffects();
    }

    /**
     * Applies ripple direction and phase modulation from an adjacent wave-splitter.
     * @param {{ rippleDir?: number, phaseOffset?: number, moving?: boolean }} influence
     */
    applyWaveInfluence(influence) {
      if (!influence) return;
      if (typeof influence.rippleDir === 'number') {
        this.rippleDir = influence.rippleDir;
      }
      if (typeof influence.phaseOffset === 'number') {
        this.wavePhaseOffset = influence.phaseOffset;
      }
      this.waveAmplitude = influence.moving ? 1.45 : this.rippleDir === 0 ? 1.25 : 1.0;
    }

    /**
     * Initiates cooling solidification into a walkable slag crust.
     */
    cool() {
      if (this.state === CHANNEL_STATES.CRUST || this.state === CHANNEL_STATES.COOLING) {
        // Refresh crust stability if already cooled
        if (this.state === CHANNEL_STATES.CRUST) {
          this.crustTimer = this.crustDuration;
        }
        return;
      }
      this.state = CHANNEL_STATES.COOLING;
    }

    /**
     * Rapidly reheats the slag crust back into flowing molten material.
     */
    heat() {
      if (this.state === CHANNEL_STATES.MOLTEN) return;
      this.state = CHANNEL_STATES.REHEATING;
      this.crustTimer = 0;
    }

    /**
     * Toggles between molten flow and cooling slag crust.
     */
    toggle() {
      if (this.state === CHANNEL_STATES.MOLTEN || this.state === CHANNEL_STATES.REHEATING) {
        this.cool();
      } else {
        this.heat();
      }
    }

    /**
     * True when the cooled slag crust is solid enough to walk on safely.
     * @returns {boolean}
     */
    isWalkable() {
      return this.crustProgress >= 0.75;
    }

    /**
     * True when the molten surface poses a thermal contact hazard.
     * @returns {boolean}
     */
    isHazardous() {
      return this.crustProgress < 0.75;
    }

    /**
     * Collision rectangle for walking across solidified slag crust.
     * @returns {{ x: number, y: number, width: number, height: number }}
     */
    getSurfaceBox() {
      return {
        x: this.x,
        y: this.y,
        width: this.width,
        height: this.height,
      };
    }

    /**
     * Recessed hazard hitbox inside the molten channel trough.
     * @returns {{ x: number, y: number, width: number, height: number }}
     */
    getHazardBox() {
      return {
        x: this.x + 6,
        y: this.y + 4,
        width: Math.max(8, this.width - 12),
        height: Math.max(8, this.height - 4),
      };
    }

    /**
     * Advances flow animation, surface ripples, bubbles, and crust state transitions.
     * @param {number} dt
     */
    update(dt) {
      if (dt <= 0) return;

      // Flow slows down as slag cools into crust
      const flowFactor = 1 - this.crustProgress * 0.92;
      this.flowOffset = (this.flowOffset + this.flowSpeed * this.flowDir * flowFactor * dt) % 128;
      const dirSign = this.rippleDir === 0 ? 1 : this.rippleDir;
      this.ripplePhase += dt * (2.6 + flowFactor * 2.2) * dirSign;

      // Update thermal/crust state machine
      if (this.state === CHANNEL_STATES.COOLING) {
        this.crustProgress = Math.min(1, this.crustProgress + dt * 1.15);
        if (this.crustProgress >= 1) {
          this.state = CHANNEL_STATES.CRUST;
          this.crustTimer = this.crustDuration;
        }
      } else if (this.state === CHANNEL_STATES.CRUST) {
        if (this.crustDuration > 0) {
          this.crustTimer -= dt;
          if (this.crustTimer <= 2.4) {
            this.state = CHANNEL_STATES.REHEATING;
          }
        }
      } else if (this.state === CHANNEL_STATES.REHEATING) {
        this.crustProgress = Math.max(0, this.crustProgress - dt * 0.42);
        if (this.crustProgress <= 0) {
          this.state = CHANNEL_STATES.MOLTEN;
        }
      }

      this.temperature = Math.max(0.18, Math.min(1, 1 - this.crustProgress * 0.8));

      // Animate surface ripples & rising molten bubbles
      for (const r of this.ripples) {
        r.t += dt * r.speed * (0.4 + flowFactor * 0.8);
        r.x += this.flowSpeed * 0.55 * this.rippleDir * flowFactor * dt;
        if (r.t >= 1) {
          r.t = 0;
          r.x = 10 + ((r.x + 37) % Math.max(20, this.width - 20));
        }
        if (r.x < 8) r.x = this.width - 10;
        if (r.x > this.width - 8) r.x = 10;
      }

      for (const b of this.bubbles) {
        b.phase += dt * b.rate;
        if (b.phase >= Math.PI * 2) {
          b.phase -= Math.PI * 2;
        }
      }
    }

    _initSurfaceEffects() {
      const rippleCount = Math.max(3, Math.floor(this.width / 26));
      this.ripples = [];
      for (let i = 0; i < rippleCount; i++) {
        this.ripples.push({
          x: 12 + ((i + 0.5) / rippleCount) * (this.width - 24),
          t: (i / rippleCount) % 1,
          speed: 0.45 + (i % 3) * 0.14,
          maxRadius: 8 + (i % 2) * 4,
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

    /**
     * @param {{ channels?: Array<object> } | null} level
     */
    loadFromLevel(level) {
      const defs = level && Array.isArray(level.channels) ? level.channels : [];
      this.channels = defs.map((def) => new MoltenChannel(def));
    }

    reset() {
      for (const ch of this.channels) {
        ch.reset();
      }
    }

    /**
     * @param {number} dt
     */
    update(dt) {
      for (const ch of this.channels) {
        ch.update(dt);
      }
    }

    /**
     * Finds the nearest channel within reach of the player.
     * @param {{ x: number, y: number, height?: number }} player
     * @param {number} [reach=58]
     * @returns {MoltenChannel | null}
     */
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

    /**
     * Triggers cooling/toggling on channels linked to an optical node id.
     * @param {string} nodeId
     * @returns {boolean}
     */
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

    /**
     * @param {string} id
     * @returns {MoltenChannel | null}
     */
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
