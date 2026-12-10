(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  /**
   * Manages optical puzzle node states, proximity inspection,
   * and chamber thermal/cooling hazard telemetry.
   */
  class PuzzleMechanics {
    constructor() {
      this.nodes = [];
      this.status = 'STANDBY';
      this.alignedCount = 0;
      this.totalDetectors = 0;
      this.nearbyNode = null;

      this.coolingConfig = {
        baselineHeat: 0.28,
        warningThreshold: 0.55,
        criticalThreshold: 0.82,
      };
      this.heatLevel = 0.28;
      this.coolingStatus = 'NOMINAL';
      this._thermalPhase = 0;
    }

    /**
     * Initializes optical node and cooling state from a level definition.
     * @param {{ nodes?: Array<object>, cooling?: object } | null} level
     */
    loadFromLevel(level) {
      const sourceNodes = level && Array.isArray(level.nodes) ? level.nodes : [];
      this.nodes = sourceNodes.map((node) => ({
        ...node,
        interactPulse: 0,
      }));
      this.totalDetectors = this.nodes.filter((node) => node.type === 'detector').length;
      this.alignedCount = 0;
      this.status = 'STANDBY';
      this.nearbyNode = null;

      const cfg = (level && level.cooling) || {};
      this.coolingConfig = {
        baselineHeat: typeof cfg.baselineHeat === 'number' ? cfg.baselineHeat : 0.28,
        warningThreshold: typeof cfg.warningThreshold === 'number' ? cfg.warningThreshold : 0.55,
        criticalThreshold: typeof cfg.criticalThreshold === 'number' ? cfg.criticalThreshold : 0.82,
      };
      this.heatLevel = this.coolingConfig.baselineHeat;
      this.coolingStatus = this._resolveCoolingStatus(this.heatLevel);
      this._thermalPhase = 0;
    }

    /**
     * Updates node interaction pulses, proximity detection, and dynamic thermal status.
     * @param {number} dt
     * @param {{ x: number, y: number, height?: number }} player
     * @param {boolean} [interactPressed]
     */
    update(dt, player, interactPressed) {
      for (const node of this.nodes) {
        if (node.interactPulse > 0) {
          node.interactPulse = Math.max(0, node.interactPulse - dt);
        }
      }

      this.nearbyNode = null;
      if (player) {
        const playerCenterY = player.y - (player.height ? player.height * 0.5 : 18);
        const reachSq = 56 * 56;
        let closestDistSq = reachSq;

        for (const node of this.nodes) {
          const dx = node.x - player.x;
          const dy = node.y - playerCenterY;
          const distSq = dx * dx + dy * dy;
          if (distSq <= closestDistSq) {
            closestDistSq = distSq;
            this.nearbyNode = node;
          }
        }

        if (interactPressed && this.nearbyNode) {
          this.nearbyNode.interactPulse = 0.45;
        }
      }

      this._updateThermalState(dt, player);
    }

    reset() {
      this.alignedCount = 0;
      this.status = 'STANDBY';
      this.nearbyNode = null;
      this.heatLevel = this.coolingConfig.baselineHeat;
      this.coolingStatus = this._resolveCoolingStatus(this.heatLevel);
      this._thermalPhase = 0;
      for (const node of this.nodes) {
        node.interactPulse = 0;
      }
    }

    getState() {
      return {
        status: this.status,
        alignedCount: this.alignedCount,
        totalDetectors: this.totalDetectors,
        nearbyNode: this.nearbyNode,
        heatLevel: this.heatLevel,
        coolingStatus: this.coolingStatus,
        nodes: this.nodes,
      };
    }

    _updateThermalState(dt, player) {
      this._thermalPhase += dt;
      let targetHeat =
        this.coolingConfig.baselineHeat + Math.sin(this._thermalPhase * 0.9) * 0.04;

      if (player) {
        // Proximity to central lava cascade or lower lava grates gently elevates heat reading
        const nearCascade = Math.abs(player.x - 480) < 70;
        const lowDeck = player.y >= 440;
        if (nearCascade) targetHeat += 0.28;
        if (lowDeck) targetHeat += 0.08;
      }

      targetHeat = Math.max(0.05, Math.min(1, targetHeat));
      const lerpFactor = Math.min(1, dt * 2.5);
      this.heatLevel += (targetHeat - this.heatLevel) * lerpFactor;
      this.coolingStatus = this._resolveCoolingStatus(this.heatLevel);
    }

    _resolveCoolingStatus(heat) {
      if (heat >= this.coolingConfig.criticalThreshold) return 'CRITICAL';
      if (heat >= this.coolingConfig.warningThreshold) return 'ELEVATED';
      return 'NOMINAL';
    }
  }

  Crucible.PuzzleMechanics = PuzzleMechanics;
})(window);
