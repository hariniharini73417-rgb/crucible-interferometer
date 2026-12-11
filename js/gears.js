(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  const TWO_PI = Math.PI * 2;

  /**
   * Rotating mechanical spur gear driven by a coupled puzzle ring or neighbor gear.
   * Pure logic/state — independent of rendering.
   */
  class MechanicalGear {
    /**
     * @param {{
     *   id: string,
     *   x: number,
     *   y: number,
     *   radius: number,
     *   teeth: number,
     *   material?: 'iron'|'brass'|'copper',
     *   driverId?: string | null,
     *   ratioFromDriver?: number,
     *   initialAngle?: number
     * }} config
     */
    constructor(config) {
      this.id = config.id;
      this.x = config.x;
      this.y = config.y;
      this.radius = config.radius || 20;
      this.teeth = config.teeth || 12;
      this.material = config.material || 'iron';
      this.driverId = config.driverId || null;
      this.ratioFromDriver =
        typeof config.ratioFromDriver === 'number' ? config.ratioFromDriver : null;
      this._initialAngle = config.initialAngle || 0;
      this.reset();
    }

    reset() {
      this.angle = this._initialAngle;
      this.targetAngle = this._initialAngle;
      this.angularVelocity = 0;
      this.direction = 0;
      this.activePulse = 0;
    }

    /**
     * Sets target angle from driver gear/ring transfer.
     * @param {number} targetAngle
     * @param {number} [pulse]
     */
    setTargetAngle(targetAngle, pulse = 0) {
      if (Math.abs(targetAngle - this.targetAngle) > 1e-4) {
        this.direction = targetAngle > this.targetAngle ? 1 : -1;
        this.targetAngle = targetAngle;
      }
      if (pulse > 0) {
        this.activePulse = Math.max(this.activePulse, pulse);
      }
    }

    update(dt) {
      if (dt <= 0) return;

      if (this.activePulse > 0) {
        this.activePulse = Math.max(0, this.activePulse - dt);
      }

      const diff = this.targetAngle - this.angle;
      if (Math.abs(diff) > 0.002) {
        const prev = this.angle;
        this.angle += diff * (1 - Math.exp(-10 * dt));
        this.angularVelocity = (this.angle - prev) / dt;
        this.direction = diff > 0 ? 1 : -1;
      } else {
        this.angle = this.targetAngle;
        this.angularVelocity = 0;
        this.direction = 0;
      }
    }
  }

  /**
   * Mechanical puzzle ring coupled to a WaveSplitter and neighboring rings via gears.
   */
  class PuzzleRing {
    /**
     * @param {{
     *   id: string,
     *   x: number,
     *   y: number,
     *   radius?: number,
     *   teeth?: number,
     *   detents?: number,
     *   initialStep?: number,
     *   targetStep?: number,
     *   splitterId?: string | null,
     *   label?: string
     * }} config
     */
    constructor(config) {
      this.id = config.id;
      this.x = config.x;
      this.y = config.y;
      this.radius = config.radius || 32;
      this.teeth = config.teeth || 24;
      this.detents = config.detents || 3;
      this._initialStep = config.initialStep || 0;
      const requestedTargetStep = typeof config.targetStep === 'number' ? config.targetStep : 0;
      this.targetStep = ((requestedTargetStep % this.detents) + this.detents) % this.detents;
      this.splitterId = config.splitterId || null;
      this.label = config.label || 'PUZZLE RING';
      this.stepAngle = TWO_PI / this.detents;

      this.reset();
    }

    reset() {
      this.stepIndex = ((this._initialStep % this.detents) + this.detents) % this.detents;
      // Continuous cumulative angle so rotations spin smoothly without wrapping jumps
      this.cumulativeStep = this._initialStep;
      this.angle = this.cumulativeStep * this.stepAngle;
      this.targetAngle = this.angle;
      this.direction = 0;
      this.isRotating = false;
      this.syncPulse = 0;
      this.synchronized = this.stepIndex === this.targetStep;
    }

    /**
     * Applies a discrete mechanical rotation step (+1 CW, -1 CCW).
     * @param {number} stepDelta
     */
    rotateBySteps(stepDelta) {
      if (!stepDelta) return;
      this.cumulativeStep += stepDelta;
      this.stepIndex = ((this.stepIndex + stepDelta) % this.detents + this.detents) % this.detents;
      this.targetAngle = this.cumulativeStep * this.stepAngle;
      this.direction = stepDelta > 0 ? 1 : -1;
      this.isRotating = true;
      this.syncPulse = 0.5;
      this.synchronized = this.stepIndex === this.targetStep;
    }

    getAdjustmentSteps() {
      const clockwise = ((this.targetStep - this.stepIndex) % this.detents + this.detents) % this.detents;
      const counterclockwise = clockwise - this.detents;
      return Math.abs(clockwise) <= Math.abs(counterclockwise) ? clockwise : counterclockwise;
    }

    update(dt) {
      if (dt <= 0) return;

      if (this.syncPulse > 0) {
        this.syncPulse = Math.max(0, this.syncPulse - dt);
      }

      const diff = this.targetAngle - this.angle;
      if (Math.abs(diff) > 0.002) {
        this.angle += diff * (1 - Math.exp(-9.5 * dt));
        this.direction = diff > 0 ? 1 : -1;
        this.isRotating = true;
      } else {
        this.angle = this.targetAngle;
        this.direction = 0;
        this.isRotating = false;
      }

      this.synchronized = this.stepIndex === this.targetStep;
    }
  }

  /**
   * Coordinates interconnected PuzzleRings, meshed MechanicalGears,
   * gear-ratio rotation transfers, and coupled WaveSplitter state updates.
   */
  class GearNetwork {
    constructor() {
      this.rings = [];
      this.gears = [];
      this.couplings = [];
      this.ripplePaths = [];
      this._ringMap = new Map();
      this._gearMap = new Map();
      this._lastTouchedRingIds = new Set();
      this._events = [];
    }

    /**
     * @param {{
     *   rings?: Array<object>,
     *   gears?: Array<object>,
     *   couplings?: Array<{ sourceSplitterId: string, requires?: Array<{ splitterId: string, positionIndex: number }>, effects: Array<{ ringId: string, stepDelta: number }> }>,
     *   ripplePaths?: Array<{ id: string, fromChannelId: string, fromRingId: string, triggerDir: number, toRingId: string, stepDelta: number, label?: string, waypoints?: Array<{ x: number, y: number }> }>
     * } | null} level
     */
    loadFromLevel(level) {
      this._events = [];
      const ringDefs = level && Array.isArray(level.rings) ? level.rings : [];
      const gearDefs = level && Array.isArray(level.gears) ? level.gears : [];
      const couplingDefs = level && Array.isArray(level.couplings) ? level.couplings : [];
      const rippleDefs = level && Array.isArray(level.ripplePaths) ? level.ripplePaths : [];

      this.rings = ringDefs.map((def) => new PuzzleRing(def));
      this.gears = gearDefs.map((def) => new MechanicalGear(def));
      this.couplings = couplingDefs.map((c) => ({
        sourceSplitterId: c.sourceSplitterId,
        requires: (c.requires || []).map((r) => ({ ...r })),
        effects: (c.effects || []).map((e) => ({ ...e })),
      }));
      this.ripplePaths = rippleDefs.map((rp) => ({
        ...rp,
        waypoints: (rp.waypoints || []).map((pt) => ({ ...pt })),
        active: false,
        pulseTimer: 0,
      }));

      this._ringMap.clear();
      for (const r of this.rings) this._ringMap.set(r.id, r);

      this._gearMap.clear();
      for (const g of this.gears) this._gearMap.set(g.id, g);

      this._lastTouchedRingIds.clear();
      this._propagateGearAngles(0);
    }

    reset() {
      this._events = [];
      this._lastTouchedRingIds.clear();
      for (const r of this.rings) r.reset();
      for (const g of this.gears) g.reset();
      for (const rp of this.ripplePaths) {
        rp.active = false;
        rp.pulseTimer = 0;
      }
      this._propagateGearAngles(0);
    }

    /**
     * Triggers coupled ring & gear rotation when a WaveSplitter is actuated.
     * Returns a list of `{ splitterId, targetIndex }` updates to apply to splitters.
     *
     * @param {string} splitterId
     * @returns {Array<{ splitterId: string, targetIndex: number }>}
     */
    actuateFromSplitter(splitterId, splitters = []) {
      const coupling = this.couplings.find((c) => c.sourceSplitterId === splitterId);
      const splitterUpdates = [];
      this._lastTouchedRingIds.clear();

      if (!this.canActuateFromSplitter(splitterId, splitters)) {
        this._emitEvent('splitter:blocked', { sourceSplitterId: splitterId });
        return splitterUpdates;
      }

      if (!coupling) {
        // Fallback: rotate only the ring directly bound to this splitter
        const directRing = this.rings.find((r) => r.splitterId === splitterId);
        if (directRing) {
          const wasAligned = directRing.synchronized;
          directRing.rotateBySteps(1);
          this._lastTouchedRingIds.add(directRing.id);
          if (directRing.splitterId) {
            splitterUpdates.push({
              splitterId: directRing.splitterId,
              targetIndex: directRing.stepIndex,
            });
          }
          if (!wasAligned && directRing.synchronized) {
            this._emitEvent('ring:aligned', { id: directRing.id });
          }
        }
        this._propagateGearAngles(0.5);
        return splitterUpdates;
      }

      const affectedRingIds = [];
      for (const eff of coupling.effects) {
        const ring = this._ringMap.get(eff.ringId);
        if (!ring) continue;

        const wasAligned = ring.synchronized;
        ring.rotateBySteps(eff.stepDelta);
        if (eff.stepDelta !== 0) {
          this._lastTouchedRingIds.add(ring.id);
        }
        affectedRingIds.push({ ringId: ring.id, stepDelta: eff.stepDelta });

        if (ring.splitterId) {
          splitterUpdates.push({
            splitterId: ring.splitterId,
            targetIndex: ring.stepIndex,
          });
        }
        if (!wasAligned && ring.synchronized) {
          this._emitEvent('ring:aligned', { id: ring.id });
        }
      }

      this._propagateGearAngles(0.5);
      this._emitEvent('gear:transfer', {
        sourceSplitterId: splitterId,
        affectedRings: affectedRingIds,
        allSynchronized: this.areAllSynchronized(),
      });

      if (this.areAllSynchronized()) {
        this._emitEvent('network:synchronized', { ringCount: this.rings.length });
      }

      return splitterUpdates;
    }

    /**
     * Checks splitter-position prerequisites before allowing a coupling to actuate.
     * @param {string} splitterId
     * @param {Array<{ id: string, currentIndex: number }>} splitters
     * @returns {boolean}
     */
    canActuateFromSplitter(splitterId, splitters = []) {
      const coupling = this.couplings.find((c) => c.sourceSplitterId === splitterId);
      if (!coupling || !coupling.requires || coupling.requires.length === 0) return true;

      return coupling.requires.every((requirement) => {
        const splitter = splitters.find((candidate) => candidate.id === requirement.splitterId);
        return Boolean(splitter && splitter.currentIndex === requirement.positionIndex);
      });
    }

    /**
     * Updates active illumination state for every ripple conduit from channel wave directions.
     * @param {Record<string, number>} channelRippleDirMap
     */
    syncRipplePathStates(channelRippleDirMap) {
      for (const rp of this.ripplePaths) {
        const dir = channelRippleDirMap ? channelRippleDirMap[rp.fromChannelId] : 0;
        rp.active = dir === rp.triggerDir;
      }
    }

    /**
     * Evaluates outgoing ripple paths from recently shifted rings and transfers
     * secondary ripple torque to neighboring rings in a single synchronous pass.
     * @param {Record<string, number>} channelRippleDirMap
     * @returns {Array<{ splitterId: string, targetIndex: number }>}
     */
    triggerRipplePaths(channelRippleDirMap) {
      if (this.ripplePaths.length === 0) return [];

      const ringDeltas = new Map();
      const triggered = [];

      for (const rp of this.ripplePaths) {
        const dir = channelRippleDirMap ? channelRippleDirMap[rp.fromChannelId] : 0;
        rp.active = dir === rp.triggerDir;
        if (!rp.active) continue;
        if (!this._lastTouchedRingIds.has(rp.fromRingId)) continue;

        rp.pulseTimer = 0.85;
        triggered.push({ id: rp.id, toRingId: rp.toRingId, stepDelta: rp.stepDelta });
        ringDeltas.set(rp.toRingId, (ringDeltas.get(rp.toRingId) || 0) + rp.stepDelta);
      }

      const splitterUpdates = [];
      for (const [ringId, delta] of ringDeltas.entries()) {
        if (!delta) continue;
        const ring = this._ringMap.get(ringId);
        if (!ring) continue;

        const wasAligned = ring.synchronized;
        ring.rotateBySteps(delta);
        if (ring.splitterId) {
          splitterUpdates.push({
            splitterId: ring.splitterId,
            targetIndex: ring.stepIndex,
          });
        }
        if (!wasAligned && ring.synchronized) {
          this._emitEvent('ring:aligned', { id: ring.id });
        }
      }

      if (triggered.length > 0) {
        this._propagateGearAngles(0.5);
        this._emitEvent('ripple:ring_shift', {
          paths: triggered,
          allSynchronized: this.areAllSynchronized(),
        });
        if (this.areAllSynchronized()) {
          this._emitEvent('network:synchronized', { ringCount: this.rings.length });
        }
      }

      return splitterUpdates;
    }

    /**
     * Updates smooth angular interpolation for all rings and meshed gears.
     * @param {number} dt
     */
    update(dt) {
      for (const r of this.rings) {
        r.update(dt);
      }
      for (const g of this.gears) {
        g.update(dt);
      }
      for (const rp of this.ripplePaths) {
        if (rp.pulseTimer > 0) {
          rp.pulseTimer = Math.max(0, rp.pulseTimer - dt);
        }
      }
    }

    areAllSynchronized() {
      if (this.rings.length === 0) return false;
      for (const r of this.rings) {
        if (!r.synchronized) return false;
      }
      return true;
    }

    getSynchronizedCount() {
      let count = 0;
      for (const r of this.rings) {
        if (r.synchronized) count += 1;
      }
      return count;
    }

    /**
     * @param {object} [output] Optional reusable state object, mutated in place.
     * @returns {object}
     */
    getState(output = null) {
      const state = output || {};
      state.rings = this.rings;
      state.gears = this.gears;
      state.couplings = this.couplings;
      state.ripplePaths = this.ripplePaths;
      state.synchronizedCount = this.getSynchronizedCount();
      state.totalRings = this.rings.length;
      state.allSynchronized = this.areAllSynchronized();
      return state;
    }

    drainEvents() {
      if (this._events.length === 0) return [];
      const copy = this._events.slice();
      this._events.length = 0;
      return copy;
    }

    /**
     * Transfers cumulative rotation using explicit or tooth-count gear ratios.
     */
    _propagateGearAngles(pulse) {
      // Iterate up to gears.length passes so chained gears resolve cleanly in any order
      for (let pass = 0; pass < this.gears.length; pass++) {
        for (const gear of this.gears) {
          if (!gear.driverId) continue;
          const driver =
            this._ringMap.get(gear.driverId) || this._gearMap.get(gear.driverId);
          if (!driver) continue;

          const toothRatio =
            gear.ratioFromDriver !== null
              ? gear.ratioFromDriver
              : driver.teeth && gear.teeth
                ? -(driver.teeth / gear.teeth)
                : -1;
          const baseOffset = gear._initialAngle || 0;
          const driverBase =
            typeof driver.stepAngle === 'number'
              ? (driver._initialStep || 0) * driver.stepAngle
              : driver._initialAngle || 0;
          const driverDelta = driver.targetAngle - driverBase;
          gear.setTargetAngle(baseOffset + driverDelta * toothRatio, pulse);
        }
      }
    }

    _emitEvent(type, payload) {
      const record = { type, ...payload };
      this._events.push(record);
      if (typeof global.CustomEvent === 'function' && global.dispatchEvent) {
        global.dispatchEvent(new global.CustomEvent('crucible:sound', { detail: record }));
      }
    }
  }

  Crucible.MechanicalGear = MechanicalGear;
  Crucible.PuzzleRing = PuzzleRing;
  Crucible.GearNetwork = GearNetwork;
})(window);
