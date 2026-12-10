(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  const DEFAULT_LEVELS = [
    {
      id: '01',
      name: 'Calibration Bay',
      bounds: { x: 40, y: 40, width: 880, height: 460 },
      spawn: { x: 140, y: 270 },
      walls: [
        { x: 340, y: 120, width: 32, height: 110 },
        { x: 340, y: 310, width: 32, height: 110 },
        { x: 610, y: 215, width: 32, height: 110 },
      ],
      nodes: [
        { id: 'emitter-a', type: 'emitter', x: 110, y: 120, label: 'EMITTER' },
        { id: 'splitter-a', type: 'splitter', x: 480, y: 270, label: 'SPLITTER' },
        { id: 'detector-a', type: 'detector', x: 830, y: 120, label: 'DETECTOR' },
      ],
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
      return {
        id: level.id,
        name: level.name,
        bounds: { ...level.bounds },
        spawn: { ...level.spawn },
        walls: (level.walls || []).map((w) => ({ ...w })),
        nodes: (level.nodes || []).map((n) => ({ ...n })),
      };
    }
  }

  Crucible.LevelManager = LevelManager;
})(window);
