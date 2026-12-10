(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  const DEFAULT_LEVELS = [
    // =========================================================================
    // LEVEL 1: FOUNDRY INITIATION (Guided Starter Stage)
    // =========================================================================
    {
      id: '01',
      name: 'Foundry Initiation',
      calmMode: true,
      tutorialEnabled: true,
      hint: 'Move to the Wave Splitter and press [E] until opposing ripples cancel (LOCK)',
      timeLimit: null,
      cooling: {
        baselineHeat: 0.16,
        warningThreshold: 0.62,
        criticalThreshold: 0.86,
        channelCoolingRate: 0.0085, // Slow ~118s cooling for beginner-friendly pacing
        warningProgress: 0.62,
        criticalProgress: 0.86,
        penaltyAmount: 0.06,
      },
      bounds: { x: 64, y: 84, width: 832, height: 404 },
      spawn: { x: 168, y: 456 },
      platforms: [
        // Simple open metal floor split by one central molten-slag channel
        { x: 64, y: 456, width: 336, height: 32, oneWay: false, kind: 'deck' },
        { x: 560, y: 456, width: 336, height: 32, oneWay: false, kind: 'deck' },
        // Gentle optional side catwalks for spatial readability
        { x: 112, y: 368, width: 176, height: 16, oneWay: true, kind: 'catwalk' },
        { x: 672, y: 368, width: 176, height: 16, oneWay: true, kind: 'catwalk' },
      ],
      channels: [
        // Single molten-slag channel with two simple opposing ripple sources
        {
          id: 'slag-init',
          x: 400,
          y: 458,
          width: 160,
          height: 28,
          flowDir: 1,
          flowSpeed: 30,
          initialState: 'molten',
          crustDuration: 8,
          linkedNodeId: 'emitter-init',
          isTarget: true,
          coolingHazard: true,
          coolingRateMultiplier: 1.0,
          sourceA: { amplitude: 1.0, phase: 0, direction: 1 },
          sourceB: { amplitude: 0.5, phase: 0, direction: 1 },
          label: 'INITIATION CHANNEL',
        },
      ],
      splitters: [
        // Single movable wave-splitter directly beside the channel
        {
          id: 'wave-splitter-init',
          label: 'INITIATION SPLITTER',
          channelId: 'slag-init',
          initialIndex: 0,
          positions: [
            { x: 308, y: 456, label: 'OUT', phaseOffset: 0, rippleDir: 1, amplitude: 0.5 },
            { x: 342, y: 456, label: 'HALF', phaseOffset: Math.PI / 2, rippleDir: -1, amplitude: 0.85 },
            { x: 376, y: 456, label: 'LOCK', phaseOffset: Math.PI, rippleDir: -1, amplitude: 1.0 },
          ],
        },
      ],
      rings: [
        // Single calm calibration ring driven by the initiation splitter
        {
          id: 'ring-init',
          label: 'INITIATION RING',
          x: 480,
          y: 168,
          radius: 32,
          teeth: 24,
          detents: 3,
          initialStep: 0,
          targetStep: 2,
          splitterId: 'wave-splitter-init',
        },
      ],
      gears: [
        { id: 'gear-init-l', x: 432, y: 174, radius: 15, teeth: 12, material: 'brass', driverId: 'ring-init' },
        { id: 'gear-init-r', x: 528, y: 174, radius: 15, teeth: 12, material: 'iron', driverId: 'ring-init' },
      ],
      couplings: [
        {
          sourceSplitterId: 'wave-splitter-init',
          effects: [{ ringId: 'ring-init', stepDelta: 1 }],
        },
      ],
      walls: [],
      nodes: [
        { id: 'emitter-init', type: 'emitter', x: 184, y: 346, label: 'EMITTER' },
        { id: 'detector-init', type: 'detector', x: 776, y: 346, label: 'DETECTOR' },
      ],
      environment: {
        lavaCascades: [],
        grates: [
          { x: 120, y: 460, width: 128, height: 24 },
          { x: 712, y: 460, width: 128, height: 24 },
        ],
        furnaces: [
          { x: 156, y: -6 },
          { x: 672, y: -6 },
        ],
        sconces: [
          { x: 72, y: 128 },
          { x: 888, y: 128 },
          { x: 72, y: 396 },
          { x: 888, y: 396 },
        ],
      },
    },

    // =========================================================================
    // LEVEL 2: SPLIT-LANE SYNCHRONIZATION (Dual-Lane Coupled Gear Stage)
    // =========================================================================
    {
      id: '02',
      name: 'Split-Lane Synchronization',
      calmMode: false,
      hint: 'Use the Center Coupler or Lane Splitters [E] to align both coupled rings & stabilize both lanes',
      timeLimit: null,
      cooling: {
        baselineHeat: 0.22,
        warningThreshold: 0.55,
        criticalThreshold: 0.8,
        channelCoolingRate: 0.026, // ~38.5s faster cooling progression
        warningProgress: 0.55,
        criticalProgress: 0.8,
        penaltyAmount: 0.09,
      },
      timing: {
        syncHoldDuration: 12.0,
        maxAdjustments: 8,
        syncBeatPeriod: 2.4,
        syncBeatDuty: 0.52,
        syncBeatCoolingRelief: 0.12,
      },
      bounds: { x: 64, y: 84, width: 832, height: 404 },
      spawn: { x: 112, y: 456 },
      platforms: [
        // Lower West Lane deck
        { x: 64, y: 456, width: 176, height: 32, oneWay: false, kind: 'deck' },
        { x: 368, y: 456, width: 528, height: 32, oneWay: false, kind: 'deck' },
        // Center gear-coupler bridge step
        { x: 404, y: 398, width: 152, height: 16, oneWay: true, kind: 'crucible-deck' },
        // Elevated East Lane split deck
        { x: 520, y: 344, width: 64, height: 18, oneWay: true, kind: 'catwalk' },
        { x: 712, y: 344, width: 148, height: 18, oneWay: true, kind: 'catwalk' },
        // Optional West balcony
        { x: 96, y: 344, width: 144, height: 16, oneWay: true, kind: 'catwalk' },
      ],
      channels: [
        // Lane 1: Slow, long-wavelength molten ripples on lower west deck
        {
          id: 'slag-lane-west',
          x: 240,
          y: 458,
          width: 128,
          height: 28,
          flowDir: 1,
          flowSpeed: 32,
          wavenumber: Math.PI * 2.0,
          angularFreq: 3.0,
          initialState: 'molten',
          crustDuration: 7,
          linkedNodeId: 'emitter-lane-w',
          isTarget: true,
          coolingHazard: true,
          coolingRateMultiplier: 0.95,
          sourceA: { amplitude: 1.0, phase: 0, direction: 1 },
          sourceB: { amplitude: 0.85, phase: Math.PI / 2, direction: -1 },
          label: 'WEST LANE',
        },
        // Lane 2: Fast, dense high-frequency ripples on elevated east deck
        {
          id: 'slag-lane-east',
          x: 584,
          y: 344,
          width: 128,
          height: 22,
          flowDir: -1,
          flowSpeed: 54,
          wavenumber: Math.PI * 4.5,
          angularFreq: 6.4,
          initialState: 'molten',
          crustDuration: 7,
          linkedNodeId: 'detector-lane-e',
          isTarget: true,
          coolingHazard: true,
          coolingRateMultiplier: 1.05,
          sourceA: { amplitude: 1.0, phase: 0, direction: -1 },
          sourceB: { amplitude: 0.55, phase: 0, direction: -1 },
          label: 'EAST LANE',
        },
      ],
      splitters: [
        // West Lane splitter (coupled +1 West, +1 East)
        {
          id: 'wave-splitter-west',
          label: 'WEST SPLITTER',
          channelId: 'slag-lane-west',
          initialIndex: 1,
          positions: [
            { x: 182, y: 456, label: 'OUT', phaseOffset: 0, rippleDir: 1, amplitude: 0.55 },
            { x: 204, y: 456, label: 'HALF', phaseOffset: Math.PI / 2, rippleDir: -1, amplitude: 0.85 },
            { x: 226, y: 456, label: 'LOCK', phaseOffset: Math.PI, rippleDir: -1, amplitude: 1.0 },
          ],
        },
        // Central Gear Coupler splitter (coupled -1 West, +1 East)
        {
          id: 'wave-splitter-coupler',
          label: 'GEAR COUPLER',
          channelId: null,
          initialIndex: 0,
          positions: [
            { x: 452, y: 398, label: 'C-1', phaseOffset: 0, rippleDir: -1, amplitude: 1.0 },
            { x: 480, y: 398, label: 'C-2', phaseOffset: Math.PI / 2, rippleDir: 0, amplitude: 1.0 },
            { x: 508, y: 398, label: 'C-3', phaseOffset: Math.PI, rippleDir: 1, amplitude: 1.0 },
          ],
        },
        // East Lane splitter (direct +1 East)
        {
          id: 'wave-splitter-east',
          label: 'EAST SPLITTER',
          channelId: 'slag-lane-east',
          initialIndex: 0,
          positions: [
            { x: 766, y: 344, label: 'OUT', phaseOffset: 0, rippleDir: -1, amplitude: 0.55 },
            { x: 744, y: 344, label: 'HALF', phaseOffset: Math.PI / 2, rippleDir: 1, amplitude: 0.85 },
            { x: 722, y: 344, label: 'LOCK', phaseOffset: Math.PI, rippleDir: 1, amplitude: 1.0 },
          ],
        },
      ],
      rings: [
        {
          id: 'ring-lane-west',
          label: 'WEST LANE RING',
          x: 340,
          y: 168,
          radius: 32,
          teeth: 24,
          detents: 3,
          initialStep: 1,
          targetStep: 2,
          splitterId: 'wave-splitter-west',
        },
        {
          id: 'ring-lane-east',
          label: 'EAST LANE RING',
          x: 620,
          y: 168,
          radius: 32,
          teeth: 24,
          detents: 3,
          initialStep: 0,
          targetStep: 2,
          splitterId: 'wave-splitter-east',
        },
      ],
      gears: [
        { id: 'gear-sl-1', x: 388, y: 174, radius: 15, teeth: 12, material: 'iron', driverId: 'ring-lane-west' },
        { id: 'gear-sl-2', x: 432, y: 178, radius: 22, teeth: 18, material: 'brass', driverId: 'gear-sl-1' },
        { id: 'gear-sl-3', x: 480, y: 178, radius: 24, teeth: 18, material: 'copper', driverId: 'gear-sl-2' },
        { id: 'gear-sl-4', x: 528, y: 178, radius: 22, teeth: 18, material: 'brass', driverId: 'gear-sl-3' },
        { id: 'gear-sl-5', x: 572, y: 174, radius: 15, teeth: 12, material: 'iron', driverId: 'gear-sl-4' },
      ],
      couplings: [
        {
          sourceSplitterId: 'wave-splitter-west',
          effects: [
            { ringId: 'ring-lane-west', stepDelta: 1 },
            { ringId: 'ring-lane-east', stepDelta: 1 },
          ],
        },
        {
          sourceSplitterId: 'wave-splitter-coupler',
          effects: [
            { ringId: 'ring-lane-west', stepDelta: -1 },
            { ringId: 'ring-lane-east', stepDelta: 1 },
          ],
        },
        {
          sourceSplitterId: 'wave-splitter-east',
          effects: [{ ringId: 'ring-lane-east', stepDelta: 1 }],
        },
      ],
      walls: [
        { x: 460, y: 416, width: 40, height: 40, kind: 'machinery' },
      ],
      nodes: [
        { id: 'emitter-lane-w', type: 'emitter', x: 152, y: 322, label: 'WEST NODE' },
        { id: 'detector-lane-e', type: 'detector', x: 822, y: 322, label: 'EAST NODE' },
      ],
      environment: {
        lavaCascades: [{ x: 452, y: 120, width: 56, height: 278 }],
        grates: [
          { x: 100, y: 460, width: 104, height: 24 },
          { x: 540, y: 460, width: 160, height: 24 },
          { x: 756, y: 460, width: 104, height: 24 },
        ],
        furnaces: [
          { x: 156, y: -6 },
          { x: 672, y: -6 },
        ],
        sconces: [
          { x: 72, y: 128 },
          { x: 480, y: 108 },
          { x: 888, y: 128 },
          { x: 72, y: 396 },
          { x: 888, y: 396 },
        ],
      },
    },

    // =========================================================================
    // LEVEL 3: CALIBRATION BAY (Coupled Three-Ring Foundry Stage)
    // =========================================================================
    {
      id: '03',
      name: 'Calibration Bay',
      calmMode: false,
      hint: 'Coupled gears shift neighboring rings — synchronize all 3 channels before slag freezes',
      timeLimit: null,
      cooling: {
        baselineHeat: 0.22,
        warningThreshold: 0.56,
        criticalThreshold: 0.82,
        channelCoolingRate: 0.02, // ~50s to full slag seizure
        warningProgress: 0.6,
        criticalProgress: 0.85,
        penaltyAmount: 0.1,
      },
      bounds: { x: 64, y: 84, width: 832, height: 404 },
      spawn: { x: 144, y: 456 },
      platforms: [
        { x: 64, y: 456, width: 180, height: 32, oneWay: false, kind: 'deck' },
        { x: 332, y: 456, width: 296, height: 32, oneWay: false, kind: 'deck' },
        { x: 716, y: 456, width: 180, height: 32, oneWay: false, kind: 'deck' },
        { x: 96, y: 372, width: 176, height: 16, oneWay: true, kind: 'catwalk' },
        { x: 688, y: 372, width: 176, height: 16, oneWay: true, kind: 'catwalk' },
        { x: 344, y: 304, width: 72, height: 18, oneWay: true, kind: 'crucible-deck' },
        { x: 456, y: 304, width: 48, height: 18, oneWay: true, kind: 'crucible-deck' },
        { x: 544, y: 304, width: 72, height: 18, oneWay: true, kind: 'crucible-deck' },
        { x: 112, y: 228, width: 168, height: 16, oneWay: true, kind: 'catwalk' },
        { x: 680, y: 228, width: 168, height: 16, oneWay: true, kind: 'catwalk' },
      ],
      channels: [
        {
          id: 'slag-west',
          x: 244,
          y: 458,
          width: 88,
          height: 28,
          flowDir: 1,
          flowSpeed: 42,
          initialState: 'molten',
          crustDuration: 6,
          linkedNodeId: 'emitter-a',
          isTarget: true,
          coolingHazard: true,
          coolingRateMultiplier: 1.0,
          sourceA: { amplitude: 1.0, phase: 0, direction: 1 },
          sourceB: { amplitude: 0.55, phase: 0, direction: 1 },
          label: 'WEST SLAG CHANNEL',
        },
        {
          id: 'slag-east',
          x: 628,
          y: 458,
          width: 88,
          height: 28,
          flowDir: -1,
          flowSpeed: 42,
          initialState: 'molten',
          crustDuration: 6,
          linkedNodeId: 'detector-a',
          isTarget: true,
          coolingHazard: true,
          coolingRateMultiplier: 1.0,
          sourceA: { amplitude: 1.0, phase: 0, direction: -1 },
          sourceB: { amplitude: 0.55, phase: 0, direction: -1 },
          label: 'EAST SLAG CHANNEL',
        },
        {
          id: 'slag-crucible-l',
          x: 416,
          y: 305,
          width: 40,
          height: 18,
          flowDir: -1,
          flowSpeed: 34,
          initialState: 'molten',
          crustDuration: 6,
          linkedNodeId: 'splitter-a',
          isTarget: true,
          coolingHazard: true,
          coolingRateMultiplier: 0.9,
          sourceA: { amplitude: 1.0, phase: 0, direction: -1 },
          sourceB: { amplitude: 0.85, phase: Math.PI / 2, direction: 1 },
          label: 'CRUCIBLE TROUGH L',
        },
        {
          id: 'slag-crucible-r',
          x: 504,
          y: 305,
          width: 40,
          height: 18,
          flowDir: 1,
          flowSpeed: 34,
          initialState: 'molten',
          crustDuration: 6,
          linkedNodeId: null,
          isTarget: false,
          coolingHazard: false,
          sourceA: { amplitude: 0.9, phase: 0, direction: 1 },
          sourceB: { amplitude: 0.4, phase: 0.6, direction: -1 },
          stabilizationThreshold: 0.2,
          label: 'CRUCIBLE SPILLWAY R',
        },
      ],
      splitters: [
        {
          id: 'wave-splitter-west',
          label: 'WEST SPLITTER',
          channelId: 'slag-west',
          initialIndex: 0,
          positions: [
            { x: 190, y: 456, label: 'OUT', phaseOffset: 0, rippleDir: 1, amplitude: 0.55 },
            { x: 212, y: 456, label: 'NODE', phaseOffset: Math.PI / 2, rippleDir: -1, amplitude: 0.9 },
            { x: 234, y: 456, label: 'LOCK', phaseOffset: Math.PI, rippleDir: -1, amplitude: 1.0 },
          ],
        },
        {
          id: 'wave-splitter-center',
          label: 'CRUCIBLE SPLITTER',
          channelId: 'slag-crucible-l',
          initialIndex: 1,
          positions: [
            { x: 362, y: 304, label: 'WEST', phaseOffset: 0, rippleDir: -1, amplitude: 0.6 },
            { x: 382, y: 304, label: 'NODE', phaseOffset: Math.PI / 2, rippleDir: 1, amplitude: 0.85 },
            { x: 402, y: 304, label: 'IN', phaseOffset: Math.PI, rippleDir: 1, amplitude: 1.0 },
          ],
        },
        {
          id: 'wave-splitter-east',
          label: 'EAST SPLITTER',
          channelId: 'slag-east',
          initialIndex: 2,
          positions: [
            { x: 726, y: 456, label: 'LOCK', phaseOffset: Math.PI, rippleDir: 1, amplitude: 1.0 },
            { x: 748, y: 456, label: 'NODE', phaseOffset: Math.PI / 2, rippleDir: 1, amplitude: 0.85 },
            { x: 770, y: 456, label: 'OUT', phaseOffset: 0, rippleDir: -1, amplitude: 0.55 },
          ],
        },
      ],
      rings: [
        {
          id: 'ring-west',
          label: 'WEST RING',
          x: 204,
          y: 164,
          radius: 30,
          teeth: 24,
          detents: 3,
          initialStep: 0,
          targetStep: 2,
          splitterId: 'wave-splitter-west',
        },
        {
          id: 'ring-center',
          label: 'CRUCIBLE RING',
          x: 480,
          y: 168,
          radius: 34,
          teeth: 24,
          detents: 3,
          initialStep: 1,
          targetStep: 2,
          splitterId: 'wave-splitter-center',
        },
        {
          id: 'ring-east',
          label: 'EAST RING',
          x: 756,
          y: 164,
          radius: 30,
          teeth: 24,
          detents: 3,
          initialStep: 2,
          targetStep: 0,
          splitterId: 'wave-splitter-east',
        },
      ],
      gears: [
        { id: 'gear-wc-1', x: 252, y: 172, radius: 15, teeth: 12, material: 'iron', driverId: 'ring-west' },
        { id: 'gear-wc-2', x: 294, y: 176, radius: 24, teeth: 18, material: 'brass', driverId: 'gear-wc-1' },
        { id: 'gear-wc-3', x: 346, y: 176, radius: 24, teeth: 18, material: 'copper', driverId: 'gear-wc-2' },
        { id: 'gear-wc-4', x: 394, y: 174, radius: 20, teeth: 15, material: 'iron', driverId: 'gear-wc-3' },
        { id: 'gear-wc-5', x: 430, y: 172, radius: 14, teeth: 12, material: 'brass', driverId: 'gear-wc-4' },
        { id: 'gear-ce-1', x: 530, y: 172, radius: 14, teeth: 12, material: 'brass', driverId: 'ring-center' },
        { id: 'gear-ce-2', x: 566, y: 174, radius: 20, teeth: 15, material: 'iron', driverId: 'gear-ce-1' },
        { id: 'gear-ce-3', x: 614, y: 176, radius: 24, teeth: 18, material: 'copper', driverId: 'gear-ce-2' },
        { id: 'gear-ce-4', x: 666, y: 176, radius: 24, teeth: 18, material: 'brass', driverId: 'gear-ce-3' },
        { id: 'gear-ce-5', x: 708, y: 172, radius: 15, teeth: 12, material: 'iron', driverId: 'gear-ce-4' },
      ],
      couplings: [
        {
          sourceSplitterId: 'wave-splitter-west',
          effects: [
            { ringId: 'ring-west', stepDelta: 1 },
            { ringId: 'ring-center', stepDelta: -1 },
          ],
        },
        {
          sourceSplitterId: 'wave-splitter-center',
          effects: [
            { ringId: 'ring-west', stepDelta: -1 },
            { ringId: 'ring-center', stepDelta: 1 },
            { ringId: 'ring-east', stepDelta: -1 },
          ],
        },
        {
          sourceSplitterId: 'wave-splitter-east',
          effects: [
            { ringId: 'ring-center', stepDelta: -1 },
            { ringId: 'ring-east', stepDelta: 1 },
          ],
        },
      ],
      walls: [
        { x: 364, y: 416, width: 40, height: 40, kind: 'machinery' },
        { x: 556, y: 416, width: 40, height: 40, kind: 'machinery' },
      ],
      nodes: [
        { id: 'emitter-a', type: 'emitter', x: 152, y: 350, label: 'EMITTER' },
        { id: 'splitter-a', type: 'splitter', x: 480, y: 282, label: 'SPLITTER' },
        { id: 'detector-a', type: 'detector', x: 808, y: 350, label: 'DETECTOR' },
      ],
      environment: {
        lavaCascades: [{ x: 452, y: 120, width: 56, height: 336 }],
        grates: [
          { x: 100, y: 460, width: 104, height: 24 },
          { x: 420, y: 460, width: 120, height: 24 },
          { x: 756, y: 460, width: 104, height: 24 },
        ],
        furnaces: [
          { x: 156, y: -6 },
          { x: 672, y: -6 },
        ],
        sconces: [
          { x: 72, y: 128 },
          { x: 480, y: 108 },
          { x: 888, y: 128 },
          { x: 72, y: 396 },
          { x: 888, y: 396 },
        ],
      },
    },
  ];

  class LevelManager {
    constructor(levels = DEFAULT_LEVELS) {
      this.levels = levels.map((level) => this._cloneLevel(level));
      this.currentIndex = 0;
    }

    loadLevel(index) {
      if (index < 0 || index >= this.levels.length) {
        return null;
      }
      this.currentIndex = index;
      return this.getCurrentLevel();
    }

    nextLevel() {
      if (this.currentIndex + 1 >= this.levels.length) {
        return null;
      }
      this.currentIndex += 1;
      return this.getCurrentLevel();
    }

    hasNextLevel() {
      return this.currentIndex + 1 < this.levels.length;
    }

    getCurrentLevel() {
      return this.levels[this.currentIndex] || null;
    }

    resetCurrentLevel() {
      return this.getCurrentLevel();
    }

    getLevelCount() {
      return this.levels.length;
    }

    _cloneLevel(level) {
      const env = level.environment || {};
      return {
        id: level.id,
        name: level.name,
        calmMode: Boolean(level.calmMode),
        tutorialEnabled: Boolean(level.tutorialEnabled),
        hint: level.hint || null,
        timeLimit: typeof level.timeLimit === 'number' ? level.timeLimit : null,
        cooling: level.cooling ? { ...level.cooling } : null,
        timing: level.timing ? { ...level.timing } : null,
        bounds: { ...level.bounds },
        spawn: { ...level.spawn },
        platforms: (level.platforms || []).map((p) => ({ ...p })),
        channels: (level.channels || []).map((c) => ({
          ...c,
          sourceA: c.sourceA ? { ...c.sourceA } : undefined,
          sourceB: c.sourceB ? { ...c.sourceB } : undefined,
        })),
        splitters: (level.splitters || []).map((s) => ({
          ...s,
          positions: (s.positions || []).map((pos) => ({ ...pos })),
        })),
        rings: (level.rings || []).map((r) => ({ ...r })),
        gears: (level.gears || []).map((g) => ({ ...g })),
        couplings: (level.couplings || []).map((c) => ({
          ...c,
          effects: (c.effects || []).map((e) => ({ ...e })),
        })),
        walls: (level.walls || []).map((w) => ({ ...w })),
        nodes: (level.nodes || []).map((n) => ({ ...n })),
        environment: {
          lavaCascades: (env.lavaCascades || []).map((c) => ({ ...c })),
          grates: (env.grates || []).map((g) => ({ ...g })),
          furnaces: (env.furnaces || []).map((f) => ({ ...f })),
          sconces: (env.sconces || []).map((s) => ({ ...s })),
        },
      };
    }
  }

  Crucible.LevelManager = LevelManager;
})(window);
