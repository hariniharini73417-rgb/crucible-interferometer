(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  /**
   * Coordinates optical puzzle nodes, molten-slag channel interference stabilization,
   * movable wave-splitters, coupled gear rings, and chamber cooling telemetry.
   */
  class PuzzleMechanics {
    /**
     * @param {Crucible.ChannelManager} [channelManager]
     * @param {Crucible.SplitterManager} [splitterManager]
     * @param {Crucible.GearNetwork} [gearNetwork]
     */
    constructor(channelManager, splitterManager, gearNetwork) {
      this.channelManager = channelManager || new Crucible.ChannelManager();
      this.splitterManager = splitterManager || new Crucible.SplitterManager();
      this.gearNetwork = gearNetwork || new Crucible.GearNetwork();
      this.nodes = [];
      this.status = 'STANDBY';
      this.alignedCount = 0;
      this.totalDetectors = 0;
      this.nearbyNode = null;
      this.nearbyChannel = null;
      this.nearbySplitter = null;

      this.coolingConfig = {
        baselineHeat: 0.22,
        warningThreshold: 0.56,
        criticalThreshold: 0.82,
      };
      this.heatLevel = 0.22;
      this.coolingStatus = 'NOMINAL';
      this._thermalPhase = 0;
      this._hazardSpike = 0;
      this._stabilizationEvents = [];
    }

    /**
     * Initializes nodes, channels, splitters, coupled gear network, and cooling state.
     * @param {object | null} level
     */
    loadFromLevel(level) {
      const sourceNodes = level && Array.isArray(level.nodes) ? level.nodes : [];
      this.nodes = sourceNodes.map((node) => ({
        ...node,
        interactPulse: 0,
      }));
      this.nearbyNode = null;
      this.nearbyChannel = null;
      this.nearbySplitter = null;
      this._stabilizationEvents = [];

      this.channelManager.loadFromLevel(level);
      this.splitterManager.loadFromLevel(level);
      this.gearNetwork.loadFromLevel(level);
      this._syncSplitterInfluences();
      this._evaluateTargets();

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
     * Updates coupled gears/rings, splitters, channels, E-key interactions, and thermal state.
     * @param {number} dt
     * @param {{ x: number, y: number, height?: number }} player
     * @param {boolean} [interactPressed]
     */
    update(dt, player, interactPressed) {
      this.gearNetwork.update(dt);
      this.splitterManager.update(dt);
      this._syncSplitterInfluences();
      this.channelManager.update(dt);

      for (const ch of this.channelManager.getChannels()) {
        if (ch.justStabilized) {
          this._stabilizationEvents.push({
            type: 'channel:stabilized',
            id: ch.id,
            x: ch.x + ch.width / 2,
            y: ch.y,
          });
          if (typeof global.CustomEvent === 'function' && global.dispatchEvent) {
            global.dispatchEvent(
              new global.CustomEvent('crucible:sound', {
                detail: { type: 'channel:stabilized', id: ch.id },
              })
            );
          }
        }
      }

      this._evaluateTargets();

      for (const node of this.nodes) {
        if (node.interactPulse > 0) {
          node.interactPulse = Math.max(0, node.interactPulse - dt);
        }
      }

      this.nearbyNode = null;
      this.nearbyChannel = null;
      this.nearbySplitter = null;

      if (player) {
        this.nearbySplitter = this.splitterManager.findNearbySplitter(player, 46);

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
          if (this.nearbySplitter) {
            this._actuateSplitter(this.nearbySplitter);
          } else if (this.nearbyNode) {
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

    _actuateSplitter(splitter) {
      // Transfer rotation through coupled rings and update all affected splitters
      const updates = this.gearNetwork.actuateFromSplitter(splitter.id);
      if (updates.length > 0) {
        for (const upd of updates) {
          const targetSp = this.splitterManager.getSplitterById(upd.splitterId);
          if (targetSp) {
            targetSp.setPositionIndex(upd.targetIndex);
            targetSp.interactPulse = upd.splitterId === splitter.id ? 0.45 : 0.32;
          }
        }
      } else {
        splitter.cyclePosition();
      }
      this._syncSplitterInfluences();
    }

    notifyHazardContact() {
      this._hazardSpike = 0.72;
      this.heatLevel = Math.max(this.heatLevel, 0.94);
      this.coolingStatus = 'CRITICAL';
    }

    reset() {
      this.nearbyNode = null;
      this.nearbyChannel = null;
      this.nearbySplitter = null;
      this._stabilizationEvents = [];
      this.gearNetwork.reset();
      this.splitterManager.reset();
      this.channelManager.reset();
      this._syncSplitterInfluences();
      this._evaluateTargets();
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

    getSplitters() {
      return this.splitterManager.getSplitters();
    }

    drainSoundEvents() {
      const events = this.splitterManager.drainEvents();
      const gearEvents = this.gearNetwork.drainEvents();
      if (gearEvents.length > 0) {
        events.push(...gearEvents);
      }
      if (this._stabilizationEvents.length > 0) {
        events.push(...this._stabilizationEvents);
        this._stabilizationEvents.length = 0;
      }
      return events;
    }

    getState() {
      const channels = this.channelManager.getChannels();
      const splitters = this.splitterManager.getSplitters();
      const gearState = this.gearNetwork.getState();
      const cooledCount = channels.filter((ch) => ch.isWalkable()).length;
      return {
        status: this.status,
        alignedCount: this.alignedCount,
        totalDetectors: this.totalDetectors,
        nearbyNode: this.nearbyNode,
        nearbyChannel: this.nearbyChannel,
        nearbySplitter: this.nearbySplitter,
        channels,
        splitters,
        gearNetwork: gearState,
        cooledCount,
        heatLevel: this.heatLevel,
        coolingStatus: this.coolingStatus,
        nodes: this.nodes,
      };
    }

    _evaluateTargets() {
      const channels = this.channelManager.getChannels();
      const targetChannels = channels.filter((ch) => ch.isTarget);

      if (targetChannels.length > 0) {
        this.totalDetectors = targetChannels.length;
        this.alignedCount = targetChannels.filter((ch) => ch.waveStabilized).length;
      } else {
        this.totalDetectors = this.nodes.filter((node) => node.type === 'detector').length;
        this.alignedCount = 0;
      }

      if (this.totalDetectors > 0 && this.alignedCount >= this.totalDetectors) {
        this.status = 'STABILIZED';
      } else if (this.alignedCount > 0) {
        this.status = 'TUNING';
      } else {
        this.status = 'STANDBY';
      }
    }

    _syncSplitterInfluences() {
      for (const splitter of this.splitterManager.getSplitters()) {
        const influence = splitter.getWaveInfluence();
        if (!influence.channelId) continue;
        const channel = this.channelManager.getChannelById(influence.channelId);
        if (channel) {
          channel.applyWaveInfluence(influence);
        }
      }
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
