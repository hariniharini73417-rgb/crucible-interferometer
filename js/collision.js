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
   * @returns {boolean}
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
   * @returns {boolean}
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
   * Resolves 2D platformer AABB collisions for a bottom-center anchored player
   * against solid walls, solid/one-way platforms, walkable/hazardous molten-slag
   * channels, and playable chamber bounds.
   * @param {object} player
   * @param {{ bounds: object, walls?: Array<object>, platforms?: Array<object> } | null} level
   * @param {Array<object>} [channels]
   * @returns {{ hazardChannel: object | null, onChannelSurface: boolean }}
   */
  function resolvePlayerWorld(player, level, channels = [], dynamicWalls = []) {
    const result = {
      hazardChannel: null,
      onChannelSurface: false,
    };
    if (!player || !level) return result;

    const halfW = player.width / 2;
    const targetX = player.x;
    const targetY = player.y;
    const prevY = typeof player.prevY === 'number' ? player.prevY : targetY;

    const solidSolids = [];
    if (Array.isArray(level.walls)) {
      for (const w of level.walls) solidSolids.push(w);
    }
    if (Array.isArray(level.platforms)) {
      for (const p of level.platforms) {
        if (!p.oneWay) solidSolids.push(p);
      }
    }
    if (Array.isArray(dynamicWalls)) {
      solidSolids.push(...dynamicWalls);
    }

    // --- Pass 1: Horizontal resolution using previous vertical span ---
    player.x = targetX;
    const horizBox = {
      x: player.x - halfW,
      y: prevY - player.height,
      width: player.width,
      height: player.height,
    };

    for (const rect of solidSolids) {
      if (!rectIntersectsRect(horizBox, rect)) continue;

      if (player.vx > 0 || (typeof player.prevX === 'number' && player.prevX <= rect.x)) {
        player.x = rect.x - halfW;
      } else if (
        player.vx < 0 ||
        (typeof player.prevX === 'number' && player.prevX >= rect.x + rect.width)
      ) {
        player.x = rect.x + rect.width + halfW;
      }
      player.vx = 0;
      horizBox.x = player.x - halfW;
    }

    if (level.bounds) {
      const minX = level.bounds.x + halfW;
      const maxX = level.bounds.x + level.bounds.width - halfW;
      if (player.x < minX) {
        player.x = minX;
        player.vx = 0;
      } else if (player.x > maxX) {
        player.x = maxX;
        player.vx = 0;
      }
    }

    // --- Pass 2: Vertical resolution (solid walls + solid & one-way platforms) ---
    player.y = targetY;
    player.grounded = false;

    const vertBox = {
      x: player.x - halfW,
      y: player.y - player.height,
      width: player.width,
      height: player.height,
    };

    for (const rect of solidSolids) {
      if (!rectIntersectsRect(vertBox, rect)) continue;

      if (player.vy >= 0 && prevY <= rect.y + 6) {
        player.y = rect.y;
        player.vy = 0;
        player.grounded = true;
      } else if (player.vy < 0 && prevY - player.height >= rect.y + rect.height - 6) {
        player.y = rect.y + rect.height + player.height;
        player.vy = 0;
      }
      vertBox.y = player.y - player.height;
    }

    if (Array.isArray(level.platforms) && !(player.dropTimer > 0)) {
      for (const plat of level.platforms) {
        if (!plat.oneWay) continue;
        const horizOverlap =
          player.x + halfW > plat.x && player.x - halfW < plat.x + plat.width;
        if (!horizOverlap) continue;

        if (
          player.vy >= 0 &&
          prevY <= plat.y + 5 &&
          player.y >= plat.y &&
          player.y - player.height < plat.y + plat.height
        ) {
          player.y = plat.y;
          player.vy = 0;
          player.grounded = true;
        }
      }
    }

    // --- Pass 3: Molten-slag channel walkable crust & hazard detection ---
    if (Array.isArray(channels) && channels.length > 0) {
      for (const ch of channels) {
        if (ch.isWalkable()) {
          const box = ch.getSurfaceBox();
          const horizOverlap =
            player.x + halfW > box.x && player.x - halfW < box.x + box.width;
          if (
            horizOverlap &&
            player.vy >= 0 &&
            prevY <= box.y + 6 &&
            player.y >= box.y &&
            player.y - player.height < box.y + box.height
          ) {
            player.y = box.y;
            player.vy = 0;
            player.grounded = true;
            result.onChannelSurface = true;
          }
        }
      }

      const playerBox = {
        x: player.x - halfW,
        y: player.y - player.height,
        width: player.width,
        height: player.height,
      };
      for (const ch of channels) {
        if (!ch.isHazardous()) continue;
        if (rectIntersectsRect(playerBox, ch.getHazardBox())) {
          result.hazardChannel = ch;
          break;
        }
      }
    }

    // Clamp to playable vertical bounds
    if (level.bounds) {
      const minY = level.bounds.y + player.height;
      const maxY = level.bounds.y + level.bounds.height;
      if (player.y > maxY) {
        player.y = maxY;
        player.vy = 0;
        player.grounded = true;
      } else if (player.y < minY) {
        player.y = minY;
        player.vy = 0;
      }
    }

    return result;
  }

  Crucible.Collision = {
    rectIntersectsRect,
    circleIntersectsRect,
    resolveCircleRect,
    clampCircleToBounds,
    resolvePlayerWorld,
  };
})(window);
