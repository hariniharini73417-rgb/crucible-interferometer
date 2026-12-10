(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  const DEFAULT_LEVELS = [
    {
      id: '01',
      name: 'Calibration Bay',
      bounds: { x: 64, y: 84, width: 832, height: 404 },
      spawn: { x: 140, y: 268 },
      walls: [
        // Interior mechanical wall pillars
        { x: 320, y: 124, width: 36, height: 92, kind: 'machinery' },
        { x: 604, y: 124, width: 36, height: 92, kind: 'machinery' },
        // Interior sunken molten lava channel segments (guarded by iron curbs)
        { x: 64, y: 344, width: 120, height: 52, kind: 'lava-trench' },
        { x: 296, y: 344, width: 368, height: 52, kind: 'lava-trench' },
        { x: 776, y: 344, width: 120, height: 52, kind: 'lava-trench' },
      ],
      nodes: [
        { id: 'emitter-a', type: 'emitter', x: 136, y: 152, label: 'EMITTER' },
        { id: 'splitter-a', type: 'splitter', x: 480, y: 244, label: 'SPLITTER' },
        { id: 'detector-a', type: 'detector', x: 824, y: 152, label: 'DETECTOR' },
      ],
      environment: {
        bridges: [
          { x: 184, y: 340, width: 112, height: 60 },
          { x: 664, y: 340, width: 112, height: 60 },
        ],
        grates: [
          { x: 96, y: 224, width: 96, height: 64 },
          { x: 416, y: 192, width: 128, height: 96 },
          { x: 768, y: 224, width: 96, height: 64 },
          { x: 384, y: 424, width: 192, height: 32 },
        ],
        furnaces: [
          { x: 156, y: -6 },
          { x: 672, y: -6 },
        ],
        sconces: [
          { x: 72, y: 86 },
          { x: 480, y: 86 },
          { x: 888, y: 86 },
          { x: 72, y: 486 },
          { x: 888, y: 486 },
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
        bounds: { ...level.bounds },
        spawn: { ...level.spawn },
        walls: (level.walls || []).map((w) => ({ ...w })),
        nodes: (level.nodes || []).map((n) => ({ ...n })),
        environment: {
          bridges: (env.bridges || []).map((b) => ({ ...b })),
          grates: (env.grates || []).map((g) => ({ ...g })),
          furnaces: (env.furnaces || []).map((f) => ({ ...f })),
          sconces: (env.sconces || []).map((s) => ({ ...s })),
        },
      };
    }
  }

  Crucible.LevelManager = LevelManager;
})(window);
