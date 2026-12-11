(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  /**
   * Reusable mechanical wave-splitter object positioned beside a molten channel.
   * Pure simulation/state module — completely independent of rendering.
   */
  class WaveSplitter {
    /**
     * @param {{
     *   id: string,
     *   label?: string,
     *   channelId?: string | null,
     *   positions: Array<{ x: number, y: number, label?: string, phaseOffset?: number, rippleDir?: number }>,
     *   initialIndex?: number,
     *   moveSpeed?: number
     * }} config
     * @param {(eventName: string, payload: object) => void} [emitEvent]
     */
    constructor(config, emitEvent) {
      this.id = config.id;
      this.label = config.label || 'WAVE SPLITTER';
      this.channelId = config.channelId || null;
      this.positions = Array.isArray(config.positions)
        ? config.positions.map((pos) => ({
            x: pos.x,
            y: pos.y,
            label: pos.label || '',
            phaseOffset: typeof pos.phaseOffset === 'number' ? pos.phaseOffset : 0,
            rippleDir: typeof pos.rippleDir === 'number' ? pos.rippleDir : 1,
            amplitude: typeof pos.amplitude === 'number' ? pos.amplitude : 1.0,
          }))
        : [{ x: 0, y: 0, label: '0', phaseOffset: 0, rippleDir: 1 }];

      this._initialIndex = Math.max(
        0,
        Math.min(config.initialIndex || 0, this.positions.length - 1)
      );
      this.moveSpeed = config.moveSpeed || 11;
      this._emitEvent = typeof emitEvent === 'function' ? emitEvent : null;

      this.reset();
    }

    reset() {
      this.currentIndex = this._initialIndex;
      const slot = this.positions[this.currentIndex];
      this.x = slot.x;
      this.y = slot.y;
      this.targetX = slot.x;
      this.targetY = slot.y;
      this.phaseOffset = slot.phaseOffset;
      this.rippleDir = slot.rippleDir;
      this.amplitude = slot.amplitude;
      this.isMoving = false;
      this.interactPulse = 0;
      this.gearAngle = 0;
    }

    /**
     * Advances to the next predefined detent position and emits sound-ready events.
     * @returns {{ fromIndex: number, toIndex: number, slot: object }}
     */
    cyclePosition() {
      const fromIndex = this.currentIndex;
      const toIndex = (this.currentIndex + 1) % this.positions.length;
      this.setPositionIndex(toIndex);
      this.interactPulse = 0.45;

      this._emit('splitter:interact', {
        id: this.id,
        label: this.label,
        fromIndex,
        toIndex,
        slot: this.getCurrentSlot(),
      });

      return { fromIndex, toIndex, slot: this.getCurrentSlot() };
    }

    /**
     * Moves smoothly to a specific predefined position index.
     * @param {number} index
     */
    setPositionIndex(index) {
      if (index < 0 || index >= this.positions.length) return;
      const prevIndex = this.currentIndex;
      this.currentIndex = index;

      const slot = this.positions[this.currentIndex];
      this.targetX = slot.x;
      this.targetY = slot.y;
      this.rippleDir = slot.rippleDir;

      if (prevIndex !== index) {
        this.isMoving = true;
        this._emit('splitter:move_start', {
          id: this.id,
          fromIndex: prevIndex,
          toIndex: index,
          label: slot.label,
          phaseOffset: slot.phaseOffset,
          rippleDir: slot.rippleDir,
        });
      }
    }

    /**
     * Smoothly interpolates splitter position, wave phase, and interaction feedback.
     * @param {number} dt
     */
    update(dt) {
      if (dt <= 0) return;

      if (this.interactPulse > 0) {
        this.interactPulse = Math.max(0, this.interactPulse - dt);
      }

      const slot = this.positions[this.currentIndex];
      const dx = this.targetX - this.x;
      const dy = this.targetY - this.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 0.35) {
        const blend = 1 - Math.exp(-this.moveSpeed * dt);
        this.x += dx * blend;
        this.y += dy * blend;
        this.gearAngle += dt * 9.5;
        this.isMoving = true;
      } else {
        this.x = this.targetX;
        this.y = this.targetY;
        this.gearAngle += dt * 0.7;

        if (this.isMoving) {
          this.isMoving = false;
          this._emit('splitter:locked', {
            id: this.id,
            index: this.currentIndex,
            label: slot.label,
            phaseOffset: slot.phaseOffset,
            rippleDir: slot.rippleDir,
          });
        }
      }

      // Smoothly interpolate wave phase shift and amplitude toward the active slot
      const phaseDiff = slot.phaseOffset - this.phaseOffset;
      if (Math.abs(phaseDiff) > 0.002) {
        this.phaseOffset += phaseDiff * (1 - Math.exp(-10 * dt));
      } else {
        this.phaseOffset = slot.phaseOffset;
      }

      const ampDiff = slot.amplitude - this.amplitude;
      if (Math.abs(ampDiff) > 0.002) {
        this.amplitude += ampDiff * (1 - Math.exp(-10 * dt));
      } else {
        this.amplitude = slot.amplitude;
      }
    }

    getCurrentSlot() {
      return this.positions[this.currentIndex];
    }

    /**
     * Returns wave modulation parameters to apply to the linked molten channel.
     * @param {object} [output] Optional reusable result object, mutated in place.
     * @returns {{ channelId: string | null, rippleDir: number, phaseOffset: number, amplitude: number, moving: boolean }}
     */
    getWaveInfluence(output = null) {
      const influence = output || {};
      influence.channelId = this.channelId;
      influence.rippleDir = this.rippleDir;
      influence.phaseOffset = this.phaseOffset;
      influence.amplitude = this.amplitude;
      influence.moving = this.isMoving;
      return influence;
    }

    _emit(type, payload) {
      if (this._emitEvent) {
        this._emitEvent(type, payload);
      }
    }
  }

  /**
   * Manages WaveSplitter instances and dispatches sound-ready interaction events.
   */
  class SplitterManager {
    constructor() {
      this.splitters = [];
      this._listeners = new Map();
      this._recentEvents = [];
    }

    /**
     * Subscribes a listener to splitter sound/feedback events.
     * @param {string} eventType
     * @param {(payload: object) => void} handler
     * @returns {() => void} Unsubscribe callback
     */
    on(eventType, handler) {
      if (!this._listeners.has(eventType)) {
        this._listeners.set(eventType, new Set());
      }
      this._listeners.get(eventType).add(handler);
      return () => {
        const set = this._listeners.get(eventType);
        if (set) set.delete(handler);
      };
    }

    /**
     * @param {{ splitters?: Array<object> } | null} level
     */
    loadFromLevel(level) {
      const defs = level && Array.isArray(level.splitters) ? level.splitters : [];
      this._recentEvents = [];
      this.splitters = defs.map(
        (def) => new WaveSplitter(def, (type, payload) => this._dispatch(type, payload))
      );
    }

    reset() {
      this._recentEvents = [];
      for (const s of this.splitters) {
        s.reset();
      }
    }

    update(dt) {
      for (const s of this.splitters) {
        s.update(dt);
      }
    }

    /**
     * Finds the nearest splitter within interaction reach of the player.
     * @param {{ x: number, y: number, height?: number }} player
     * @param {number} [reach=48]
     * @returns {WaveSplitter | null}
     */
    findNearbySplitter(player, reach = 48) {
      if (!player) return null;
      const py = player.y - (player.height ? player.height * 0.45 : 16);
      let best = null;
      let bestDistSq = reach * reach;

      for (const s of this.splitters) {
        const dx = player.x - s.x;
        const dy = py - (s.y - 16);
        const distSq = dx * dx + dy * dy;
        if (distSq <= bestDistSq) {
          bestDistSq = distSq;
          best = s;
        }
      }

      return best;
    }

    getSplitters() {
      return this.splitters;
    }

    /**
     * @param {string} id
     * @returns {WaveSplitter | null}
     */
    getSplitterById(id) {
      for (const s of this.splitters) {
        if (s.id === id) return s;
      }
      return null;
    }

    drainEvents() {
      if (this._recentEvents.length === 0) return [];
      const copy = this._recentEvents.slice();
      this._recentEvents.length = 0;
      return copy;
    }

    _dispatch(type, payload) {
      const eventRecord = { type, ...payload };
      this._recentEvents.push(eventRecord);

      const specific = this._listeners.get(type);
      if (specific) {
        for (const fn of specific) fn(eventRecord);
      }
      const wildcard = this._listeners.get('*');
      if (wildcard) {
        for (const fn of wildcard) fn(eventRecord);
      }

      if (typeof global.CustomEvent === 'function' && global.dispatchEvent) {
        global.dispatchEvent(new global.CustomEvent('crucible:sound', { detail: eventRecord }));
      }
    }
  }

  Crucible.WaveSplitter = WaveSplitter;
  Crucible.SplitterManager = SplitterManager;
})(window);
