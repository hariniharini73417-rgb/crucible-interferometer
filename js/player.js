(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  class Player {
    /**
     * @param {{ x?: number, y?: number, radius?: number, speed?: number }} [options]
     */
    constructor(options = {}) {
      this.x = options.x || 0;
      this.y = options.y || 0;
      this.vx = 0;
      this.vy = 0;
      this.radius = options.radius || 14;
      this.speed = options.speed || 220;
      this.facing = 0;
    }

    /**
     * Resets the player to a chamber spawn coordinate.
     * @param {number} x
     * @param {number} y
     */
    reset(x, y) {
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.facing = 0;
    }

    /**
     * Updates basic 2D movement and facing orientation.
     * @param {number} dt
     * @param {{ x: number, y: number }} movement
     * @param {{ x: number, y: number }} [pointer]
     */
    update(dt, movement, pointer) {
      this.vx = movement.x * this.speed;
      this.vy = movement.y * this.speed;

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      if (pointer) {
        const dx = pointer.x - this.x;
        const dy = pointer.y - this.y;
        if (dx * dx + dy * dy > 1) {
          this.facing = Math.atan2(dy, dx);
        }
      } else if (movement.x !== 0 || movement.y !== 0) {
        this.facing = Math.atan2(movement.y, movement.x);
      }
    }
  }

  Crucible.Player = Player;
})(window);
