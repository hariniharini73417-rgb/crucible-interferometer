(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  const DEFAULT_LEVELS = [
    {
      id: '01',
      name: 'Calibration Bay',
      timeLimit: null, // Untimed calibration chamber; set seconds (e.g. 120) for timed chambers
      cooling: {
        baselineHeat: 0.22,
        warningThreshold: 0.56,
        criticalThreshold: 0.82,
        channelCoolingRate: 0.022, // ~45s to full slag solidification per unstabilized channel
        warningProgress: 0.6,
        criticalProgress: 0.85,
        penaltyAmount: 0.12,
      },
      bounds: { x: 64, y: 84, width: 832, height: 404 },
      spawn: { x: 144, y: 456 },
      platforms: [
        // Lower metal deck floor split around narrow molten-slag channels
        { x: 64, y: 456, width: 180, height: 32, oneWay: false, kind: 'deck' },
        { x: 332, y: 456, width: 296, height: 32, oneWay: false, kind: 'deck' },
        { x: 716, y: 456, width: 180, height: 32, oneWay: false, kind: 'deck' },
        // Mid-tier jumpable metal catwalk platforms
        { x: 96, y: 372, width: 176, height: 16, oneWay: true, kind: 'catwalk' },
        { x: 688, y: 372, width: 176, height: 16, oneWay: true, kind: 'catwalk' },
        // Central crucible platform flanking the dual molten-slag crucible troughs
        { x: 344, y: 304, width: 72, height: 18, oneWay: true, kind: 'crucible-deck' },
        { x: 456, y: 304, width: 48, height: 18, oneWay: true, kind: 'crucible-deck' },
        { x: 544, y: 304, width: 72, height: 18, oneWay: true, kind: 'crucible-deck' },
        // Upper foundry balconies
        { x: 112, y: 228, width: 168, height: 16, oneWay: true, kind: 'catwalk' },
        { x: 680, y: 228, width: 168, height: 16, oneWay: true, kind: 'catwalk' },
      ],
      channels: [
        // Narrow sunken floor molten-slag channels (interferometer targets)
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
        // Narrow elevated crucible molten-slag troughs fed by central cascade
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
          sourceA: { amplitude: 0.9, phase: 0, direction: 1 },
          sourceB: { amplitude: 0.4, phase: 0.6, direction: -1 },
          stabilizationThreshold: 0.2,
          label: 'CRUCIBLE SPILLWAY R',
        },
      ],
      splitters: [
        // Movable mechanical wave-splitters positioned directly beside molten channels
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
        // Left gear train linking West Ring <-> Center Ring
        { id: 'gear-wc-1', x: 252, y: 172, radius: 15, teeth: 12, material: 'iron', driverId: 'ring-west' },
        { id: 'gear-wc-2', x: 294, y: 176, radius: 24, teeth: 18, material: 'brass', driverId: 'gear-wc-1' },
        { id: 'gear-wc-3', x: 346, y: 176, radius: 24, teeth: 18, material: 'copper', driverId: 'gear-wc-2' },
        { id: 'gear-wc-4', x: 394, y: 174, radius: 20, teeth: 15, material: 'iron', driverId: 'gear-wc-3' },
        { id: 'gear-wc-5', x: 430, y: 172, radius: 14, teeth: 12, material: 'brass', driverId: 'gear-wc-4' },
        // Right gear train linking Center Ring <-> East Ring
        { id: 'gear-ce-1', x: 530, y: 172, radius: 14, teeth: 12, material: 'brass', driverId: 'ring-center' },
        { id: 'gear-ce-2', x: 566, y: 174, radius: 20, teeth: 15, material: 'iron', driverId: 'gear-ce-1' },
        { id: 'gear-ce-3', x: 614, y: 176, radius: 24, teeth: 18, material: 'copper', driverId: 'gear-ce-2' },
        { id: 'gear-ce-4', x: 666, y: 176, radius: 24, teeth: 18, material: 'brass', driverId: 'gear-ce-3' },
        { id: 'gear-ce-5', x: 708, y: 172, radius: 15, teeth: 12, material: 'iron', driverId: 'ring-east' },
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
        // Solid machinery blocks on center floor deck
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
    /**
     * @param {Array<object>} [levels]
     */
    constructor(levels = DEFAULT_LEVELS) {
      this.levels = levels.map((level) => this._cloneLevel(level));
      this.currentIndex = 0;
    }

    /**
     * @param {number} index
     * @returns {object | null}
     */
    loadLevel(index) {
      if (index < 0 || index >= this.levels.length) {
        return null;
      }
      this.currentIndex = index;
      return this.getCurrentLevel();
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
