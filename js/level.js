(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  const DEFAULT_LEVELS = [
    {
      id: '01',
      name: 'Calibration Bay',
      timeLimit: null, // Untimed calibration chamber; set seconds (e.g. 120) for timed chambers
      cooling: {
        baselineHeat: 0.28,
        warningThreshold: 0.55,
        criticalThreshold: 0.82,
      },
      bounds: { x: 64, y: 84, width: 832, height: 404 },
      spawn: { x: 144, y: 456 },
      platforms: [
        // Solid lower metal deck floor
        { x: 64, y: 456, width: 832, height: 32, oneWay: false, kind: 'deck' },
        // Mid-tier jumpable metal catwalk platforms
        { x: 96, y: 372, width: 176, height: 16, oneWay: true, kind: 'catwalk' },
        { x: 688, y: 372, width: 176, height: 16, oneWay: true, kind: 'catwalk' },
        // Central crucible platform
        { x: 344, y: 304, width: 272, height: 18, oneWay: true, kind: 'crucible-deck' },
        // Upper foundry balconies
        { x: 112, y: 228, width: 168, height: 16, oneWay: true, kind: 'catwalk' },
        { x: 680, y: 228, width: 168, height: 16, oneWay: true, kind: 'catwalk' },
      ],
      walls: [
        // Solid machinery blocks on lower deck (walk around or jump over)
        { x: 296, y: 416, width: 44, height: 40, kind: 'machinery' },
        { x: 620, y: 416, width: 44, height: 40, kind: 'machinery' },
      ],
      nodes: [
        { id: 'emitter-a', type: 'emitter', x: 152, y: 350, label: 'EMITTER' },
        { id: 'splitter-a', type: 'splitter', x: 480, y: 282, label: 'SPLITTER' },
        { id: 'detector-a', type: 'detector', x: 808, y: 350, label: 'DETECTOR' },
      ],
      environment: {
        lavaCascades: [{ x: 452, y: 120, width: 56, height: 336 }],
        grates: [
          { x: 112, y: 460, width: 128, height: 24 },
          { x: 384, y: 460, width: 192, height: 24 },
          { x: 720, y: 460, width: 128, height: 24 },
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
