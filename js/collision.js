(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  /**
   * Checks overlap between two axis-aligned rectangles.
   * @param {{ x: number, y: number, width: number, height: number }} a
   * @param {{ x: number, y: number, width: number, height: number }} b
   * @returns {boolean}
   */
  function rectIntersectsRect(a, b) {
    return (
      a.x < b.x + b.width &&
      a.x + a.width > b.x &&
      a.y < b.y + b.height &&
      a.y + a.height > b.y
    );
  }

  /**
   * Checks overlap between a circle and an axis-aligned rectangle.
   * @param {{ x: number, y: number, radius: number }} circle
   * @param {{ x: number, y: number, width: number, height: number }} rect
   * @returns {boolean}
   */
  function circleIntersectsRect(circle, rect) {
    const closestX = Math.max(rect.x, Math.min(circle.x, rect.x + rect.width));
    const closestY = Math.max(rect.y, Math.min(circle.y, rect.y + rect.height));
    const dx = circle.x - closestX;
    const dy = circle.y - closestY;
    return dx * dx + dy * dy < circle.radius * circle.radius;
  }

  /**
   * Pushes a circle entity out of an axis-aligned rectangle along the shallowest axis.
   * @param {{ x: number, y: number, radius: number }} circle
   * @param {{ x: number, y: number, width: number, height: number }} rect
   * @returns {boolean} True if collision occurred and position was adjusted.
   */
  function resolveCircleRect(circle, rect) {
    const closestX = Math.max(rect.x, Math.min(circle.x, rect.x + rect.width));
    const closestY = Math.max(rect.y, Math.min(circle.y, rect.y + rect.height));
    const dx = circle.x - closestX;
    const dy = circle.y - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq >= circle.radius * circle.radius) {
      return false;
    }

    if (distSq > 1e-6) {
      const dist = Math.sqrt(distSq);
      const overlap = circle.radius - dist;
      circle.x += (dx / dist) * overlap;
      circle.y += (dy / dist) * overlap;
      return true;
    }

    // Center is inside the rectangle: push out toward the nearest edge.
    const leftPen = circle.x - rect.x;
    const rightPen = rect.x + rect.width - circle.x;
    const topPen = circle.y - rect.y;
    const bottomPen = rect.y + rect.height - circle.y;
    const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);

    if (minPen === leftPen) {
      circle.x = rect.x - circle.radius;
    } else if (minPen === rightPen) {
      circle.x = rect.x + rect.width + circle.radius;
    } else if (minPen === topPen) {
      circle.y = rect.y - circle.radius;
    } else {
      circle.y = rect.y + rect.height + circle.radius;
    }

    return true;
  }

  /**
   * Keeps a circle entity inside rectangular chamber bounds.
   * @param {{ x: number, y: number, radius: number }} circle
   * @param {{ x: number, y: number, width: number, height: number }} bounds
   * @returns {boolean} True if position was clamped.
   */
  function clampCircleToBounds(circle, bounds) {
    const minX = bounds.x + circle.radius;
    const maxX = bounds.x + bounds.width - circle.radius;
    const minY = bounds.y + circle.radius;
    const maxY = bounds.y + bounds.height - circle.radius;

    const clampedX = Math.max(minX, Math.min(circle.x, maxX));
    const clampedY = Math.max(minY, Math.min(circle.y, maxY));
    const changed = clampedX !== circle.x || clampedY !== circle.y;

    circle.x = clampedX;
    circle.y = clampedY;
    return changed;
  }

  /**
   * Resolves player collisions against active chamber bounds and static walls.
   * @param {{ x: number, y: number, radius: number }} player
   * @param {{ bounds: object, walls?: Array<object> } | null} level
   */
  function resolvePlayerWorld(player, level) {
    if (!player || !level) return;

    if (Array.isArray(level.walls)) {
      for (const wall of level.walls) {
        resolveCircleRect(player, wall);
      }
    }

    if (level.bounds) {
      clampCircleToBounds(player, level.bounds);
    }
  }

  Crucible.Collision = {
    rectIntersectsRect,
    circleIntersectsRect,
    resolveCircleRect,
    clampCircleToBounds,
    resolvePlayerWorld,
  };
})(window);
