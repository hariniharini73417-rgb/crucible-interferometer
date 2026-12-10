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
        // Narrow sunken floor molten-slag channels
        {
          id: 'slag-west',
          x: 244,
          y: 458,
          width: 88,
          height: 28,
          flowDir: 1,
          flowSpeed: 42,
          initialState: 'molten',
          crustDuration: 10,
          linkedNodeId: 'emitter-a',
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
          crustDuration: 10,
          linkedNodeId: 'detector-a',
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
          initialState: 'crust',
          crustDuration: 10,
          linkedNodeId: 'splitter-a',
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
          crustDuration: 10,
          linkedNodeId: 'splitter-a',
          label: 'CRUCIBLE TROUGH R',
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
        channels: (level.channels || []).map((c) => ({ ...c })),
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
