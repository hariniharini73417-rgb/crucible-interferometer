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
    // LEVEL 2: CALIBRATION BAY (Coupled Multi-Ring Foundry Stage)
    // =========================================================================
    {
      id: '02',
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
