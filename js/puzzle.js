(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  /**
   * Coordinates optical puzzle nodes, molten-slag channel interference stabilization,
   * movable wave-splitters, coupled gear rings, cooling slag hazards, and timing windows.
   */
  class PuzzleMechanics {
    constructor(channelManager, splitterManager, gearNetwork) {
      this.channelManager = channelManager || new Crucible.ChannelManager();
      this.splitterManager = splitterManager || new Crucible.SplitterManager();
      this.gearNetwork = gearNetwork || new Crucible.GearNetwork();
      this.nodes = [];
      this.status = 'STANDBY';
      this.failed = false;
      this.failureReason = null;
      this.alignedCount = 0;
      this.totalDetectors = 0;
      this.conditions = {
        channelsSatisfied: false,
        ringsSatisfied: true,
        allSatisfied: false,
      };
      this.nearbyNode = null;
      this.nearbyChannel = null;
      this.nearbySplitter = null;

      this.coolingConfig = {
        baselineHeat: 0.22,
        warningThreshold: 0.56,
        criticalThreshold: 0.82,
        channelCoolingRate: 0.02,
        warningProgress: 0.6,
        criticalProgress: 0.85,
        penaltyAmount: 0.1,
      };
      this.timingConfig = null;
      this.adjustmentsRemaining = null;
      this.maxAdjustments = null;
      this.syncHoldTimer = null;
      this.syncBeatTime = 0;
      this.syncBeatPhase = 0;
      this.syncBeatActive = false;
      this.hazardConfig = {};
      this.hazardTime = 0;
      this.hazardState = {
        adjustmentWindow: null,
        rippleDirectionShifts: [],
        unstableChannels: [],
        movingObstructions: [],
      };

      this.heatLevel = 0.22;
      this.coolingStatus = 'NOMINAL';
      this.maxCoolingProgress = 0;
      this.minCoolingSeconds = null;
      this._thermalPhase = 0;
      this._hazardSpike = 0;
      this._puzzleEvents = [];
    }

    loadFromLevel(level) {
      const sourceNodes = level && Array.isArray(level.nodes) ? level.nodes : [];
      this.nodes = sourceNodes.map((node) => ({
        ...node,
        interactPulse: 0,
      }));
      this.nearbyNode = null;
      this.nearbyChannel = null;
      this.nearbySplitter = null;
      this.failed = false;
      this.failureReason = null;
      this._puzzleEvents = [];

      const cfg = (level && level.cooling) || {};
      this.coolingConfig = {
        baselineHeat: typeof cfg.baselineHeat === 'number' ? cfg.baselineHeat : 0.22,
        warningThreshold: typeof cfg.warningThreshold === 'number' ? cfg.warningThreshold : 0.56,
        criticalThreshold: typeof cfg.criticalThreshold === 'number' ? cfg.criticalThreshold : 0.82,
        channelCoolingRate: typeof cfg.channelCoolingRate === 'number' ? cfg.channelCoolingRate : 0.02,
        warningProgress: typeof cfg.warningProgress === 'number' ? cfg.warningProgress : 0.6,
        criticalProgress: typeof cfg.criticalProgress === 'number' ? cfg.criticalProgress : 0.85,
        penaltyAmount: typeof cfg.penaltyAmount === 'number' ? cfg.penaltyAmount : 0.1,
      };

      this.timingConfig = level && level.timing ? { ...level.timing } : null;
      this.maxAdjustments =
        this.timingConfig && typeof this.timingConfig.maxAdjustments === 'number'
          ? this.timingConfig.maxAdjustments
          : null;
      this.adjustmentsRemaining = this.maxAdjustments;
      this.syncHoldTimer = null;
      this.syncBeatTime = 0;
      this.syncBeatPhase = 0;
      this.syncBeatActive = false;
      const hazardCfg = (level && level.hazards) || {};
      this.hazardConfig = {
        adjustmentWindow: hazardCfg.adjustmentWindow
          ? { ...hazardCfg.adjustmentWindow }
          : null,
        rippleDirectionShifts: (hazardCfg.rippleDirectionShifts || []).map((rule) => ({
          ...rule,
        })),
        unstableChannels: (hazardCfg.unstableChannels || []).map((rule) => ({ ...rule })),
        movingObstructions: (hazardCfg.movingObstructions || []).map((obstruction) => ({
          ...obstruction,
        })),
      };
      this.hazardTime = 0;
      this.hazardState = {
        adjustmentWindow: null,
        rippleDirectionShifts: [],
        unstableChannels: [],
        movingObstructions: [],
      };

      this.channelManager.loadFromLevel(level);
      this.splitterManager.loadFromLevel(level);
      this.gearNetwork.loadFromLevel(level);
      this._updateScheduledHazards(false);
      this._syncSplitterInfluences();
      this._evaluateTargets();

      this.heatLevel = this.coolingConfig.baselineHeat;
      this.maxCoolingProgress = 0;
      this.minCoolingSeconds = this.channelManager.getMinTimeRemaining();
      this.coolingStatus = this._resolveCoolingStatus();
      this._thermalPhase = 0;
      this._hazardSpike = 0;
    }

    update(dt, player, interactPressed) {
      if (this.failed) return;

      // Update synchronized ripple beat timing cycle
      if (
        this.timingConfig &&
        this.timingConfig.syncBeatPeriod > 0 &&
        this.status !== 'STABILIZED'
      ) {
        this.syncBeatTime += dt;
        const period = this.timingConfig.syncBeatPeriod;
        const duty = this.timingConfig.syncBeatDuty || 0.5;
        this.syncBeatPhase = (this.syncBeatTime % period) / period;
        this.syncBeatActive = this.syncBeatPhase < duty;
      } else {
        this.syncBeatActive = false;
      }

      this.gearNetwork.update(dt);
      this.splitterManager.update(dt);
      this.hazardTime += dt;
      this._updateScheduledHazards();
      this._syncSplitterInfluences();
      this.channelManager.update(dt);

      for (const ch of this.channelManager.getChannels()) {
        if (ch.justStabilized) {
          this._emitEvent('channel:stabilized', {
            id: ch.id,
            x: ch.x + ch.width / 2,
            y: ch.y,
          });
        }
        if (ch.justEnteredWarning) {
          this._emitEvent('hazard:warning', { id: ch.id, progress: ch.coolingProgress });
        }
        if (ch.justEnteredCritical) {
          this._emitEvent('hazard:critical', { id: ch.id, progress: ch.coolingProgress });
        }
      }
      this._failOnSeizedChannel();

      if (!this.failed) {
        this._evaluateTargets();
        this._updateSyncHoldWindow(dt);
      }

      for (const node of this.nodes) {
        if (node.interactPulse > 0) {
          node.interactPulse = Math.max(0, node.interactPulse - dt);
        }
      }

      this.nearbyNode = null;
      this.nearbyChannel = null;
      this.nearbySplitter = null;

      if (player && !this.failed) {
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

    _updateSyncHoldWindow(dt) {
      if (!this.timingConfig || !(this.timingConfig.syncHoldDuration > 0)) {
        this.syncHoldTimer = null;
        return;
      }

      if (this.alignedCount > 0 && this.alignedCount < this.totalDetectors) {
        if (this.syncHoldTimer === null) {
          this.syncHoldTimer = this.timingConfig.syncHoldDuration;
        } else {
          this.syncHoldTimer -= dt;
        }

        if (this.syncHoldTimer <= 0) {
          // Hold window expired: slip synchronized rings back 1 step so both must align together
          this.syncHoldTimer = null;
          for (const ring of this.gearNetwork.rings) {
            if (ring.synchronized) {
              ring.rotateBySteps(-1);
              if (ring.splitterId) {
                const sp = this.splitterManager.getSplitterById(ring.splitterId);
                if (sp) {
                  sp.setPositionIndex(ring.stepIndex);
                  sp.interactPulse = 0.45;
                }
              }
            }
          }
          this.gearNetwork._propagateGearAngles(0.5);
          this._syncSplitterInfluences();
          this.channelManager.update(0.001);
          this._evaluateTargets();
          this._emitEvent('hazard:hold_expired', { reason: 'sync_hold_expired' });
        }
      } else {
        this.syncHoldTimer = null;
      }
    }

    _actuateSplitter(splitter) {
      const prevSynced = new Set(
        this.gearNetwork.rings.filter((r) => r.synchronized).map((r) => r.id)
      );

      const splitters = this.splitterManager.getSplitters();
      if (!this.gearNetwork.canActuateFromSplitter(splitter.id, splitters)) {
        this._emitEvent('splitter:blocked', { id: splitter.id, reason: 'prerequisite_not_met' });
        return;
      }

      if (this.adjustmentsRemaining !== null) {
        const window = this.hazardState.adjustmentWindow;
        const cost = window && !window.open ? window.closedAdjustmentCost : 1;
        this.adjustmentsRemaining = Math.max(0, this.adjustmentsRemaining - cost);
        if (window && !window.open) {
          this._emitEvent('timing:adjustment_outside_window', { cost });
        }
      }

      const updates = this.gearNetwork.actuateFromSplitter(splitter.id, splitters);
      let sourceWasUpdated = false;
      if (updates.length > 0) {
        for (const upd of updates) {
          const targetSp = this.splitterManager.getSplitterById(upd.splitterId);
          if (targetSp) {
            targetSp.setPositionIndex(upd.targetIndex);
            targetSp.interactPulse = upd.splitterId === splitter.id ? 0.45 : 0.32;
            if (upd.splitterId === splitter.id) {
              sourceWasUpdated = true;
            }
          }
        }
      }
      if (!sourceWasUpdated) {
        splitter.cyclePosition();
      }
      this._syncSplitterInfluences();

      // Ripple paths transfer secondary torque to neighboring rings when fed by active waves
      const rippleUpdates = this.gearNetwork.triggerRipplePaths(this._getChannelRippleDirMap());
      if (rippleUpdates.length > 0) {
        for (const upd of rippleUpdates) {
          const targetSp = this.splitterManager.getSplitterById(upd.splitterId);
          if (targetSp) {
            targetSp.setPositionIndex(upd.targetIndex);
            targetSp.interactPulse = 0.38;
          }
        }
        this._syncSplitterInfluences();
      }

      // Synchronized ripple beat bonus: grants cooling relief & extends hold window
      if (this.timingConfig && this.syncBeatActive) {
        const relief = this.timingConfig.syncBeatCoolingRelief || 0.1;
        for (const ch of this.channelManager.getChannels()) {
          ch.applyCoolingRelief(relief);
        }
        if (this.syncHoldTimer !== null && this.timingConfig.syncHoldDuration > 0) {
          this.syncHoldTimer = Math.min(
            this.timingConfig.syncHoldDuration,
            this.syncHoldTimer + 2.5
          );
        }
        this._emitEvent('timing:resonant_shift', { relief });
      }

      // Penalize detuning an already-synchronized ring/channel
      let detuned = false;
      for (const r of this.gearNetwork.rings) {
        if (prevSynced.has(r.id) && !r.synchronized) {
          detuned = true;
          if (r.splitterId) {
            const sp = this.splitterManager.getSplitterById(r.splitterId);
            if (sp && sp.channelId) {
              this.channelManager.applyPenalty(this.coolingConfig.penaltyAmount, sp.channelId);
            }
          }
        }
      }

      if (detuned) {
        this._hazardSpike = Math.max(this._hazardSpike, 0.32);
        this._emitEvent('hazard:penalty', {
          reason: 'detuned_ring',
          amount: this.coolingConfig.penaltyAmount,
        });
      }

      this.channelManager.update(0.001);
      if (this._failOnSeizedChannel()) return;
      this._evaluateTargets();

      if (this.adjustmentsRemaining === 0 && this.status !== 'STABILIZED') {
        this.failed = true;
        this.status = 'FAILED';
        this.failureReason = 'Gear adjustment limit exhausted before stabilizing all target channels.';
        this._emitEvent('puzzle:failed', { reason: this.failureReason });
      }
    }

    notifyHazardContact(channel) {
      this._hazardSpike = 0.72;
      const penalized = this.channelManager.applyPenalty(
        this.coolingConfig.penaltyAmount,
        channel ? channel.id : null
      );
      if (penalized.length > 0) {
        this._emitEvent('hazard:penalty', {
          reason: 'molten_contact',
          amount: this.coolingConfig.penaltyAmount,
        });
      }
      this.heatLevel = Math.max(this.heatLevel, 0.94);
      this.coolingStatus = 'CRITICAL';
      this._failOnSeizedChannel();
    }

    _failOnSeizedChannel() {
      const channel = this.channelManager.getChannels().find((ch) => ch.seized);
      if (!channel) return false;
      if (!this.failed) {
        this.failed = true;
        this.status = 'FAILED';
        this.failureReason = `${channel.label} solidified from critical cooling.`;
        this._emitEvent('puzzle:failed', { id: channel.id, reason: this.failureReason });
      }
      return true;
    }

    reset() {
      this.nearbyNode = null;
      this.nearbyChannel = null;
      this.nearbySplitter = null;
      this.failed = false;
      this.failureReason = null;
      this._puzzleEvents = [];
      this.adjustmentsRemaining = this.maxAdjustments;
      this.syncHoldTimer = null;
      this.syncBeatTime = 0;
      this.syncBeatPhase = 0;
      this.syncBeatActive = false;
      this.hazardTime = 0;

      this.gearNetwork.reset();
      this.splitterManager.reset();
      this.channelManager.reset();
      this.hazardState = {
        adjustmentWindow: null,
        rippleDirectionShifts: [],
        unstableChannels: [],
        movingObstructions: [],
      };
      this._updateScheduledHazards(false);
      this._syncSplitterInfluences();
      this._evaluateTargets();
      this.heatLevel = this.coolingConfig.baselineHeat;
      this.maxCoolingProgress = 0;
      this.minCoolingSeconds = this.channelManager.getMinTimeRemaining();
      this.coolingStatus = this._resolveCoolingStatus();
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
      if (this._puzzleEvents.length > 0) {
        events.push(...this._puzzleEvents);
        this._puzzleEvents.length = 0;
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
        failed: this.failed,
        failureReason: this.failureReason,
        alignedCount: this.alignedCount,
        totalDetectors: this.totalDetectors,
        conditions: { ...this.conditions },
        nearbyNode: this.nearbyNode,
        nearbyChannel: this.nearbyChannel,
        nearbySplitter: this.nearbySplitter,
        channels,
        splitters,
        gearNetwork: gearState,
        cooledCount,
        heatLevel: this.heatLevel,
        coolingStatus: this.coolingStatus,
        maxCoolingProgress: this.maxCoolingProgress,
        minCoolingSeconds: this.minCoolingSeconds,
        timingConfig: this.timingConfig,
        adjustmentsRemaining: this.adjustmentsRemaining,
        maxAdjustments: this.maxAdjustments,
        syncHoldTimer: this.syncHoldTimer,
        syncBeatPhase: this.syncBeatPhase,
        syncBeatActive: this.syncBeatActive,
        hazards: {
          adjustmentWindow: this.hazardState.adjustmentWindow
            ? { ...this.hazardState.adjustmentWindow }
            : null,
          rippleDirectionShifts: this.hazardState.rippleDirectionShifts.map((state) => ({
            ...state,
          })),
          unstableChannels: this.hazardState.unstableChannels.map((state) => ({ ...state })),
          movingObstructions: this.hazardState.movingObstructions.map((obstruction) => ({
            ...obstruction,
          })),
        },
        nodes: this.nodes,
      };
    }

    getMovingObstructions() {
      return this.hazardState.movingObstructions;
    }

    _evaluateTargets() {
      const prevStatus = this.status;
      const channels = this.channelManager.getChannels();
      const targetChannels = channels.filter((ch) => ch.isTarget);

      if (targetChannels.length > 0) {
        this.totalDetectors = targetChannels.length;
        this.alignedCount = targetChannels.filter((ch) => ch.waveStabilized).length;
      } else {
        this.totalDetectors = this.nodes.filter((node) => node.type === 'detector').length;
        this.alignedCount = 0;
      }

      const hasRingTargets = this.gearNetwork.rings.length > 0;
      const hasChannelTargets = targetChannels.length > 0;
      const channelsSatisfied = hasChannelTargets
        ? this.alignedCount >= this.totalDetectors
        : this.totalDetectors === 0 && hasRingTargets;
      const ringsSatisfied = !hasRingTargets || this.gearNetwork.areAllSynchronized();
      const hasTargets = hasChannelTargets || hasRingTargets;
      this.conditions = {
        channelsSatisfied,
        ringsSatisfied,
        allSatisfied: hasTargets && channelsSatisfied && ringsSatisfied,
      };

      if (this.conditions.allSatisfied) {
        this.status = 'STABILIZED';
        this.syncHoldTimer = null;
        if (prevStatus !== 'STABILIZED') {
          this._emitEvent('puzzle:stabilized', {
            count: this.alignedCount,
            synchronizedRings: this.gearNetwork.getSynchronizedCount(),
            totalRings: this.gearNetwork.rings.length,
          });
        }
      } else if (this.alignedCount > 0 || this.gearNetwork.getSynchronizedCount() > 0) {
        this.status = 'TUNING';
      } else {
        this.status = 'STANDBY';
      }
    }

    _getChannelRippleDirMap() {
      const map = {};
      for (const ch of this.channelManager.getChannels()) {
        map[ch.id] = ch.rippleDir;
      }
      return map;
    }

    _updateScheduledHazards(emitTransitions = true) {
      const previous = this.hazardState;
      const windowConfig = this.hazardConfig.adjustmentWindow;
      let adjustmentWindow = null;
      if (windowConfig && windowConfig.period > 0) {
        const period = windowConfig.period;
        const openDuration = Math.max(0, Math.min(period, windowConfig.openDuration));
        const phase = this.hazardTime % period;
        const open = phase < openDuration;
        adjustmentWindow = {
          open,
          warning:
            open &&
            typeof windowConfig.warningDuration === 'number' &&
            openDuration - phase <= windowConfig.warningDuration,
          secondsRemaining: open ? openDuration - phase : period - phase,
          closedAdjustmentCost: Math.max(1, windowConfig.closedAdjustmentCost || 2),
          period,
          phase,
        };
        if (
          emitTransitions &&
          previous.adjustmentWindow &&
          previous.adjustmentWindow.open !== adjustmentWindow.open
        ) {
          this._emitEvent('hazard:adjustment_window', { open: adjustmentWindow.open });
        }
      }

      const rippleDirectionShifts = this.hazardConfig.rippleDirectionShifts.map((rule) =>
        this._getTimedHazardState(rule)
      );
      const unstableChannels = this.hazardConfig.unstableChannels.map((rule) =>
        this._getTimedHazardState(rule)
      );

      if (emitTransitions) {
        this._emitTimedHazardTransitions(
          'ripple_direction',
          previous.rippleDirectionShifts,
          rippleDirectionShifts
        );
        this._emitTimedHazardTransitions(
          'unstable_channel',
          previous.unstableChannels,
          unstableChannels
        );
      }

      const movingObstructions = this.hazardConfig.movingObstructions.map((obstruction) => {
        const span = Math.max(0, obstruction.max - obstruction.min);
        const speed = Math.max(0.1, obstruction.speed);
        const travelTime = span / speed;
        const cycleTime = Math.max(0.1, travelTime * 2);
        const phase =
          ((this.hazardTime + (obstruction.offset || 0)) % cycleTime + cycleTime) % cycleTime;
        const direction = phase < travelTime ? 1 : -1;
        const coordinate =
          phase < travelTime
            ? obstruction.min + speed * phase
            : obstruction.max - speed * (phase - travelTime);

        return {
          ...obstruction,
          x: obstruction.axis === 'x' ? coordinate : obstruction.x,
          y: obstruction.axis === 'y' ? coordinate : obstruction.y,
          direction,
        };
      });

      this.hazardState = {
        adjustmentWindow,
        rippleDirectionShifts,
        unstableChannels,
        movingObstructions,
      };

      const unstableChannelIds = new Set(
        unstableChannels.filter((state) => state.active).map((state) => state.channelId)
      );
      for (const channel of this.channelManager.getChannels()) {
        channel.setTemporaryUnstable(unstableChannelIds.has(channel.id));
      }
    }

    _getTimedHazardState(rule) {
      const period = rule.period;
      const warningDuration = Math.max(0, rule.warningDuration || 0);
      const duration = Math.max(0, Math.min(period, rule.duration || 0));
      const phase = ((this.hazardTime - (rule.offset || 0)) % period + period) % period;
      const warning = phase < warningDuration;
      const active = phase >= warningDuration && phase < warningDuration + duration;

      return {
        ...rule,
        warning,
        active,
        secondsRemaining: warning
          ? warningDuration - phase
          : active
            ? warningDuration + duration - phase
            : period - phase,
      };
    }

    _emitTimedHazardTransitions(type, previousStates, nextStates) {
      const previousById = new Map((previousStates || []).map((state) => [state.id, state]));
      for (const state of nextStates) {
        const previous = previousById.get(state.id);
        if (state.warning && !(previous && previous.warning)) {
          this._emitEvent('hazard:scheduled_warning', {
            id: state.id,
            hazardType: type,
            label: state.label,
            channelId: state.channelId,
          });
        }
        if (state.active && !(previous && previous.active)) {
          this._emitEvent('hazard:scheduled_active', {
            id: state.id,
            hazardType: type,
            label: state.label,
            channelId: state.channelId,
          });
        }
        if (previous && previous.active && !state.active) {
          this._emitEvent('hazard:scheduled_clear', {
            id: state.id,
            hazardType: type,
            label: state.label,
            channelId: state.channelId,
          });
        }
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
      const shiftedChannels = new Set(
        this.hazardState.rippleDirectionShifts
          .filter((state) => state.active)
          .map((state) => state.channelId)
      );
      for (const channel of this.channelManager.getChannels()) {
        channel.setHazardRippleShift(shiftedChannels.has(channel.id));
      }
      this.gearNetwork.syncRipplePathStates(this._getChannelRippleDirMap());
    }

    _updateThermalState(dt, player) {
      this._thermalPhase += dt;
      this.maxCoolingProgress = this.channelManager.getMaxCoolingProgress();
      this.minCoolingSeconds = this.channelManager.getMinTimeRemaining();

      const avgChannelHeat = this.channelManager.getAverageHeat();
      let targetHeat =
        this.coolingConfig.baselineHeat +
        avgChannelHeat * 0.22 +
        this.maxCoolingProgress * 0.45 +
        Math.sin(this._thermalPhase * 0.9) * 0.02 +
        this._hazardSpike;

      if (player) {
        if (this.nearbyChannel && this.nearbyChannel.isHazardous()) {
          targetHeat += 0.14 * this.nearbyChannel.temperature;
        }
      }

      targetHeat = Math.max(0.08, Math.min(1, targetHeat));
      const lerpFactor = Math.min(1, dt * 3.0);
      this.heatLevel += (targetHeat - this.heatLevel) * lerpFactor;
      this.coolingStatus = this._resolveCoolingStatus();
    }

    _resolveCoolingStatus() {
      if (this.failed) return 'SEIZED';
      if (this.status === 'STABILIZED') return 'STABILIZED';
      if (
        this.maxCoolingProgress >= this.coolingConfig.criticalProgress ||
        this.heatLevel >= this.coolingConfig.criticalThreshold
      ) {
        return 'CRITICAL';
      }
      if (
        this.maxCoolingProgress >= this.coolingConfig.warningProgress ||
        this.heatLevel >= this.coolingConfig.warningThreshold
      ) {
        return 'ELEVATED';
      }
      return 'NOMINAL';
    }

    _emitEvent(type, payload) {
      const record = { type, ...payload };
      this._puzzleEvents.push(record);
      if (typeof global.CustomEvent === 'function' && global.dispatchEvent) {
        global.dispatchEvent(new global.CustomEvent('crucible:sound', { detail: record }));
      }
    }
  }

  Crucible.PuzzleMechanics = PuzzleMechanics;
})(window);
