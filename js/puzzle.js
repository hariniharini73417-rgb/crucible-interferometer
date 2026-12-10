(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  /**
   * Coordinates optical puzzle nodes, molten-slag channel interactions,
   * and chamber thermal/cooling hazard telemetry.
   */
  class PuzzleMechanics {
    /**
     * @param {Crucible.ChannelManager} [channelManager]
     */
    constructor(channelManager) {
      this.channelManager = channelManager || new Crucible.ChannelManager();
      this.nodes = [];
      this.status = 'STANDBY';
      this.alignedCount = 0;
      this.totalDetectors = 0;
      this.nearbyNode = null;
      this.nearbyChannel = null;

      this.coolingConfig = {
        baselineHeat: 0.22,
        warningThreshold: 0.56,
        criticalThreshold: 0.82,
      };
      this.heatLevel = 0.22;
      this.coolingStatus = 'NOMINAL';
      this._thermalPhase = 0;
      this._hazardSpike = 0;
    }

    /**
     * Initializes optical nodes, molten-slag channels, and cooling state from a level.
     * @param {object | null} level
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
      this.nearbyChannel = null;

      this.channelManager.loadFromLevel(level);

      const cfg = (level && level.cooling) || {};
      this.coolingConfig = {
        baselineHeat: typeof cfg.baselineHeat === 'number' ? cfg.baselineHeat : 0.22,
        warningThreshold: typeof cfg.warningThreshold === 'number' ? cfg.warningThreshold : 0.56,
        criticalThreshold: typeof cfg.criticalThreshold === 'number' ? cfg.criticalThreshold : 0.82,
      };
      this.heatLevel = this.coolingConfig.baselineHeat;
      this.coolingStatus = this._resolveCoolingStatus(this.heatLevel);
      this._thermalPhase = 0;
      this._hazardSpike = 0;
    }

    /**
     * Updates channels, E-key cooling/node interaction, and thermal hazard status.
     * @param {number} dt
     * @param {{ x: number, y: number, height?: number }} player
     * @param {boolean} [interactPressed]
     */
    update(dt, player, interactPressed) {
      this.channelManager.update(dt);

      for (const node of this.nodes) {
        if (node.interactPulse > 0) {
          node.interactPulse = Math.max(0, node.interactPulse - dt);
        }
      }

      this.nearbyNode = null;
      this.nearbyChannel = null;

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

        this.nearbyChannel = this.channelManager.findNearbyChannel(player, 58);

        if (interactPressed) {
          if (this.nearbyNode) {
            this.nearbyNode.interactPulse = 0.45;
            this.channelManager.interactByNodeId(this.nearbyNode.id);
          } else if (this.nearbyChannel) {
            this.nearbyChannel.toggle();
          }
        }
      }

      if (this._hazardSpike > 0) {
        this._hazardSpike = Math.max(0, this._hazardSpike - dt * 0.65);
      }

      this._updateThermalState(dt, player);
    }

    /**
     * Signals that the player contacted an active molten channel hazard.
     */
    notifyHazardContact() {
      this._hazardSpike = 0.72;
      this.heatLevel = Math.max(this.heatLevel, 0.94);
      this.coolingStatus = 'CRITICAL';
    }

    reset() {
      this.alignedCount = 0;
      this.status = 'STANDBY';
      this.nearbyNode = null;
      this.nearbyChannel = null;
      this.channelManager.reset();
      this.heatLevel = this.coolingConfig.baselineHeat;
      this.coolingStatus = this._resolveCoolingStatus(this.heatLevel);
      this._thermalPhase = 0;
      this._hazardSpike = 0;
      for (const node of this.nodes) {
        node.interactPulse = 0;
      }
    }

    getChannels() {
      return this.channelManager.getChannels();
    }

    getState() {
      const channels = this.channelManager.getChannels();
      const cooledCount = channels.filter((ch) => ch.isWalkable()).length;
      return {
        status: this.status,
        alignedCount: this.alignedCount,
        totalDetectors: this.totalDetectors,
        nearbyNode: this.nearbyNode,
        nearbyChannel: this.nearbyChannel,
        channels,
        cooledCount,
        heatLevel: this.heatLevel,
        coolingStatus: this.coolingStatus,
        nodes: this.nodes,
      };
    }

    _updateThermalState(dt, player) {
      this._thermalPhase += dt;
      const avgChannelHeat = this.channelManager.getAverageHeat();
      let targetHeat =
        this.coolingConfig.baselineHeat +
        avgChannelHeat * 0.24 +
        Math.sin(this._thermalPhase * 0.9) * 0.03 +
        this._hazardSpike;

      if (player) {
        const nearCascade = Math.abs(player.x - 480) < 64;
        if (nearCascade) targetHeat += 0.14;
        if (this.nearbyChannel && this.nearbyChannel.isHazardous()) {
          targetHeat += 0.18 * this.nearbyChannel.temperature;
        }
      }

      targetHeat = Math.max(0.08, Math.min(1, targetHeat));
      const lerpFactor = Math.min(1, dt * 3.0);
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
