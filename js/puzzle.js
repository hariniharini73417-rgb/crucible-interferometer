(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  /**
   * Scaffold for Crucible Interferometer optical/wave puzzle mechanics.
   * Handles basic E-key proximity inspection feedback while preserving
   * advanced interferometry gameplay for future milestones.
   */
  class PuzzleMechanics {
    constructor() {
      this.nodes = [];
      this.status = 'STANDBY';
      this.alignedCount = 0;
      this.totalDetectors = 0;
    }

    /**
     * Initializes placeholder optical node state from a level definition.
     * @param {{ nodes?: Array<object> } | null} level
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
    }

    /**
     * Updates node interaction pulse timers and responds to player E-key interactions.
     * @param {number} dt
     * @param {{ x: number, y: number, height?: number }} player
     * @param {boolean} [interactPressed]
     */
    update(dt, player, interactPressed) {
      for (const node of this.nodes) {
        if (node.interactPulse > 0) {
          node.interactPulse = Math.max(0, node.interactPulse - dt);
        }
      }

      if (!interactPressed || !player) return;

      const playerCenterY = player.y - (player.height ? player.height * 0.5 : 18);
      const reachSq = 56 * 56;

      for (const node of this.nodes) {
        const dx = node.x - player.x;
        const dy = node.y - playerCenterY;
        if (dx * dx + dy * dy <= reachSq) {
          node.interactPulse = 0.45;
        }
      }
    }

    reset() {
      this.alignedCount = 0;
      this.status = 'STANDBY';
      for (const node of this.nodes) {
        node.interactPulse = 0;
      }
    }

    getState() {
      return {
        status: this.status,
        alignedCount: this.alignedCount,
        totalDetectors: this.totalDetectors,
        nodes: this.nodes,
      };
    }
  }

  Crucible.PuzzleMechanics = PuzzleMechanics;
})(window);
