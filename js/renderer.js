(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  const COLORS = {
    voidTop: '#070508',
    voidMid: '#120a0a',
    voidAbyss: '#240d08',
    silhouetteFar: '#0d090c',
    silhouetteMid: '#140f13',
    ironDark: '#12151c',
    ironMid: '#212734',
    ironLight: '#384357',
    brassDark: '#593718',
    brassMid: '#8f5b28',
    brassLight: '#c98a42',
    copperMid: '#7c3f23',
    copperLight: '#b36139',
    hazardYellow: '#d97706',
    hazardDark: '#171920',
    label: '#c2b5a3',
  };

  function makeRng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  class Renderer {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {{ logicalWidth?: number, logicalHeight?: number }} [options]
     */
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.logicalWidth = options.logicalWidth || 960;
      this.logicalHeight = options.logicalHeight || 540;
      this.dpr = 1;

      this.atlas = new Crucible.SpriteAtlas();

      this._deepBackdrop = this._buildDeepBackdrop();
      this._platformCache = null;
      this._cachedLevelKey = null;

      this._lastElapsed = 0;
      this._embers = [];
      this._smoke = [];
      this._rng = makeRng(9001);
      this._initParticles();
    }

    resize() {
      if (!this.ctx) return;
      this.dpr = Math.min(global.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(this.logicalWidth * this.dpr);
      this.canvas.height = Math.round(this.logicalHeight * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.ctx.imageSmoothingEnabled = false;
    }

    /**
     * @param {{
     *   level: object | null,
     *   player: object,
     *   puzzleState: object,
     *   elapsedTime: number
     * }} scene
     */
    render(scene) {
      const ctx = this.ctx;
      if (!ctx) return;

      ctx.imageSmoothingEnabled = false;

      const elapsed = scene.elapsedTime || 0;
      let dt = elapsed - this._lastElapsed;
      if (dt < 0 || dt > 0.25) dt = 0;
      this._lastElapsed = elapsed;

      if (dt > 0) {
        this._updateParticles(dt, scene.level);
      }

      // Compute subtle parallax offset from player position
      const pxNorm = scene.player
        ? (scene.player.x - this.logicalWidth * 0.5) / this.logicalWidth
        : 0;
      const pyNorm = scene.player
        ? (scene.player.y - this.logicalHeight * 0.5) / this.logicalHeight
        : 0;

      // Layer 0: Deep cavern backdrop + distant furnace silhouettes (slow parallax)
      ctx.drawImage(
        this._deepBackdrop,
        Math.round(-20 - pxNorm * 14),
        Math.round(-20 - pyNorm * 10)
      );

      // Layer 1: Mid-background chasm pipes, rotating gears & support trusses
      this._drawChasmInfrastructure(ctx, elapsed, -pxNorm * 22, -pyNorm * 14);

      // Layer 2: Outer molten lava river flowing in the deep chasm
      this._drawOuterLavaRiver(ctx, elapsed);

      // Layer 3: Background smoke plumes rising behind the main platform
      this._drawSmoke(ctx, 'back');

      // Layer 4 & 5: Playable foundry platform, interior lava channel, walls, furnaces & structures
      if (scene.level) {
        this._ensurePlatformCache(scene.level);
        this._drawInteriorLavaGlowAndStream(ctx, scene.level, elapsed);
        ctx.drawImage(this._platformCache, 0, 0);
        this._drawBridgeDetails(ctx, scene.level);
        this._drawDynamicMachineryWalls(ctx, scene.level, elapsed);
        this._drawNorthFoundryStructures(ctx, scene.level, elapsed);
        this._drawSconces(ctx, scene.level, elapsed);
      }

      // Layer 6: Optical pedestals & clockwork player automaton
      if (scene.puzzleState && Array.isArray(scene.puzzleState.nodes)) {
        this._drawPuzzleNodes(ctx, scene.puzzleState.nodes, elapsed);
      }
      if (scene.player) {
        this._drawPlayer(ctx, scene.player, elapsed);
      }

      // Layer 7: Foreground smoke wisps, floating embers, warm orange lighting & vignette
      this._drawSmoke(ctx, 'front');
      this._drawEmbers(ctx);
      this._drawWarmLighting(ctx, scene.level, scene.player, elapsed);
      this._drawVignetteAndStamp(ctx, scene.puzzleState);
    }

    /**
     * Pre-bakes Layer 0: Deep industrial cavern silhouettes & distant furnace glow windows.
     */
    _buildDeepBackdrop() {
      const w = this.logicalWidth + 40;
      const h = this.logicalHeight + 40;
      const canvas = global.document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;

      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, COLORS.voidTop);
      bgGrad.addColorStop(0.55, COLORS.voidMid);
      bgGrad.addColorStop(1, COLORS.voidAbyss);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Distant structural cavern arches & colossal furnace towers
      const towers = [
        { x: 48, y: 12, w: 68, h: 460 },
        { x: 260, y: 0, w: 92, h: 480 },
        { x: 520, y: 18, w: 80, h: 460 },
        { x: 760, y: 0, w: 104, h: 480 },
        { x: 910, y: 24, w: 62, h: 450 },
      ];
      for (const t of towers) {
        ctx.fillStyle = COLORS.silhouetteFar;
        ctx.fillRect(t.x, t.y, t.w, t.h);
        // Distant chimney crown
        ctx.fillRect(t.x + 12, t.y - 10, t.w - 24, 14);
        // Distant faint furnace slit windows
        ctx.fillStyle = '#4a1808';
        for (let wy = t.y + 44; wy < 220; wy += 52) {
          ctx.fillRect(t.x + Math.floor(t.w / 2) - 6, wy, 12, 16);
          ctx.fillStyle = '#7c2d12';
          ctx.fillRect(t.x + Math.floor(t.w / 2) - 4, wy + 2, 8, 12);
          ctx.fillStyle = '#4a1808';
        }
      }

      // Distant horizontal overhead bridge truss silhouette
      ctx.fillStyle = COLORS.silhouetteMid;
      ctx.fillRect(0, 46, w, 14);
      for (let gx = 0; gx < w; gx += 32) {
        ctx.fillRect(gx, 36, 8, 34);
      }

      return canvas;
    }

    /**
     * Layer 1: Rotating mechanical gears, chasm pipes, and structural girders.
     */
    _drawChasmInfrastructure(ctx, elapsed, px, py) {
      ctx.save();
      ctx.translate(Math.round(px), Math.round(py));

      // Vertical & horizontal chasm support girders
      ctx.fillStyle = '#12151d';
      for (const gx of [24, 34, 922, 932]) {
        ctx.fillRect(gx, 0, 10, this.logicalHeight);
      }
      // Under-platform cross-girders extending into bottom chasm
      for (let x = 80; x <= 880; x += 120) {
        ctx.fillStyle = '#141822';
        ctx.fillRect(x - 8, 476, 16, 68);
        ctx.fillStyle = '#252c3b';
        ctx.fillRect(x - 8, 476, 4, 68);
      }

      // Rotating gear trains in side chasms & upper flanks
      const gearPlacements = [
        { sprite: this.atlas.gears.largeIron, x: 32, y: 184, speed: 0.35 },
        { sprite: this.atlas.gears.medBrass, x: 50, y: 232, speed: -0.5 },
        { sprite: this.atlas.gears.smallIron, x: 26, y: 422, speed: 0.7 },
        { sprite: this.atlas.gears.largeIron, x: 928, y: 204, speed: -0.35 },
        { sprite: this.atlas.gears.medBrass, x: 908, y: 252, speed: 0.5 },
        { sprite: this.atlas.gears.smallIron, x: 930, y: 410, speed: -0.75 },
      ];

      for (const g of gearPlacements) {
        ctx.save();
        ctx.translate(g.x, g.y);
        ctx.rotate(elapsed * g.speed);
        ctx.drawImage(
          g.sprite,
          Math.round(-g.sprite.width / 2),
          Math.round(-g.sprite.height / 2)
        );
        ctx.restore();
      }

      // Industrial side-chasm vertical pipes with brass flanges
      this._drawPipeRun(ctx, 18, 60, 18, 500, 12, 'copper');
      this._drawPipeRun(ctx, 942, 60, 942, 500, 12, 'iron');

      ctx.restore();
    }

    /**
     * Layer 2: Scrolling molten lava river visible in the outer chasm perimeter.
     */
    _drawOuterLavaRiver(ctx, elapsed) {
      const tile = this.atlas.lavaTile;
      const scrollX = Math.floor((elapsed * 22) % tile.width);
      const scrollY = Math.floor((Math.sin(elapsed * 0.7) * 4));

      // Bottom chasm molten river (y: 472..540) and side chasm lava glow channels (x: 0..68, 892..960)
      const regions = [
        { x: 0, y: 476, w: this.logicalWidth, h: 64 },
        { x: 0, y: 80, w: 66, h: 400 },
        { x: 894, y: 80, w: 66, h: 400 },
      ];

      for (const reg of regions) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(reg.x, reg.y, reg.w, reg.h);
        ctx.clip();

        for (let y = reg.y - tile.height + scrollY; y < reg.y + reg.h; y += tile.height) {
          for (let x = reg.x - tile.width + scrollX; x < reg.x + reg.w; x += tile.width) {
            ctx.drawImage(tile, Math.round(x), Math.round(y));
          }
        }

        // Darken outer chasm rim subtly for depth beneath the platform
        const shade = ctx.createLinearGradient(0, reg.y, 0, reg.y + 18);
        shade.addColorStop(0, 'rgba(8, 5, 6, 0.72)');
        shade.addColorStop(1, 'rgba(8, 5, 6, 0)');
        ctx.fillStyle = shade;
        ctx.fillRect(reg.x, reg.y, reg.w, 18);

        ctx.restore();
      }
    }

    /**
     * Builds/caches the static metal foundry deck, perforated floor grates, and perimeter walls.
     */
    _ensurePlatformCache(level) {
      if (this._platformCache && this._cachedLevelKey === level.id) {
        return;
      }

      const canvas = global.document.createElement('canvas');
      canvas.width = this.logicalWidth;
      canvas.height = this.logicalHeight;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;

      const { x, y, width, height } = level.bounds;
      const wallThick = 16;

      // Under-platform structural lip (3/4 perspective thickness at bottom edge)
      ctx.fillStyle = '#0e1118';
      ctx.fillRect(x - 10, y + height, width + 20, 18);
      ctx.fillStyle = '#1e2430';
      ctx.fillRect(x - 8, y + height, width + 16, 6);

      // Base tiled metal deck plates inside bounds
      const plate0 = this.atlas.plateTiles[0];
      const plate1 = this.atlas.plateTiles[1];
      for (let py = y; py < y + height; py += 32) {
        for (let px = x; px < x + width; px += 32) {
          const tile = ((px / 32 + py / 32) | 0) % 3 === 0 ? plate1 : plate0;
          const dw = Math.min(32, x + width - px);
          const dh = Math.min(32, y + height - py);
          ctx.drawImage(tile, 0, 0, dw, dh, px, py, dw, dh);
        }
      }

      // Cut & tile perforated steel grates so glowing lava peeks from underneath
      const grates = (level.environment && level.environment.grates) || [];
      for (const g of grates) {
        ctx.clearRect(g.x, g.y, g.width, g.height);
        for (let gy = g.y; gy < g.y + g.height; gy += 32) {
          for (let gx = g.x; gx < g.x + g.width; gx += 32) {
            const dw = Math.min(32, g.x + g.width - gx);
            const dh = Math.min(32, g.y + g.height - gy);
            ctx.drawImage(this.atlas.grateTile, 0, 0, dw, dh, gx, gy, dw, dh);
          }
        }
        // Brass grate trim frame
        ctx.strokeStyle = COLORS.brassDark;
        ctx.lineWidth = 2;
        ctx.strokeRect(g.x, g.y, g.width, g.height);
      }

      // Cut open interior lava trench areas so live animated lava flows through
      for (const wall of level.walls || []) {
        if (wall.kind === 'lava-trench') {
          ctx.clearRect(wall.x, wall.y, wall.width, wall.height);
        }
      }

      // Perimeter dark metallic chamber walls (3/4 beveled bulkhead around bounds)
      const wallTile = this.atlas.wallTile;
      const outer = {
        x: x - wallThick,
        y: y - wallThick,
        w: width + wallThick * 2,
        h: height + wallThick * 2,
      };

      // Top, bottom, left, right bulkhead strips
      const strips = [
        { x: outer.x, y: outer.y, w: outer.w, h: wallThick },
        { x: outer.x, y: y + height, w: outer.w, h: wallThick },
        { x: outer.x, y: y, w: wallThick, h: height },
        { x: x + width, y: y, w: wallThick, h: height },
      ];
      for (const s of strips) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(s.x, s.y, s.w, s.h);
        ctx.clip();
        for (let ty = s.y; ty < s.y + s.h; ty += 32) {
          for (let tx = s.x; tx < s.x + s.w; tx += 32) {
            ctx.drawImage(wallTile, tx, ty);
          }
        }
        ctx.restore();
      }

      // Crisp inner & outer metallic wall bevel highlights
      ctx.strokeStyle = COLORS.ironLight;
      ctx.lineWidth = 2;
      ctx.strokeRect(outer.x + 1, outer.y + 1, outer.w - 2, outer.h - 2);
      ctx.strokeStyle = '#0a0c12';
      ctx.strokeRect(x - 1, y - 1, width + 2, height + 2);

      // Interior lava trench iron curbs & hazard warning stripes
      for (const wall of level.walls || []) {
        if (wall.kind === 'lava-trench') {
          this._drawLavaTrenchFrame(ctx, wall);
        }
      }

      this._platformCache = canvas;
      this._cachedLevelKey = level.id;
    }

    _drawLavaTrenchFrame(ctx, wall) {
      // Top & bottom iron safety curbs along the interior lava channel
      for (const cy of [wall.y - 4, wall.y + wall.height - 4]) {
        ctx.fillStyle = '#181c24';
        ctx.fillRect(wall.x, cy, wall.width, 8);
        ctx.fillStyle = '#333b4d';
        ctx.fillRect(wall.x, cy, wall.width, 2);
        // Subtle hazard stripes
        for (let hx = wall.x + 4; hx < wall.x + wall.width - 8; hx += 16) {
          ctx.fillStyle = COLORS.hazardYellow;
          ctx.fillRect(hx, cy + 3, 8, 2);
        }
      }

      // Vertical end caps
      ctx.fillStyle = '#232936';
      ctx.fillRect(wall.x, wall.y, 4, wall.height);
      ctx.fillRect(wall.x + wall.width - 4, wall.y, 4, wall.height);
    }

    /**
     * Draws dynamic lava under perforated grates and inside the interior lava river trenches.
     */
    _drawInteriorLavaGlowAndStream(ctx, level, elapsed) {
      const tile = this.atlas.lavaTile;
      const scrollX = Math.floor((elapsed * 26) % tile.width);

      // Subtle dark-orange molten glow underneath floor grates
      const grates = (level.environment && level.environment.grates) || [];
      for (const g of grates) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(g.x, g.y, g.width, g.height);
        ctx.clip();
        for (let tx = g.x - tile.width + scrollX; tx < g.x + g.width; tx += tile.width) {
          for (let ty = g.y - (g.y % tile.height); ty < g.y + g.height; ty += tile.height) {
            ctx.drawImage(tile, tx, ty);
          }
        }
        // Dim beneath grate so playable floor remains calm & readable
        ctx.fillStyle = 'rgba(14, 10, 12, 0.56)';
        ctx.fillRect(g.x, g.y, g.width, g.height);
        ctx.restore();
      }

      // Full-brightness molten river inside the open interior trenches
      for (const wall of level.walls || []) {
        if (wall.kind !== 'lava-trench') continue;
        ctx.save();
        ctx.beginPath();
        ctx.rect(wall.x, wall.y, wall.width, wall.height);
        ctx.clip();

        for (let tx = wall.x - tile.width + scrollX; tx < wall.x + wall.width; tx += tile.width) {
          ctx.drawImage(tile, tx, wall.y - 6);
        }

        // Recessed shadow along top wall edge of trench
        const lipGrad = ctx.createLinearGradient(0, wall.y, 0, wall.y + 10);
        lipGrad.addColorStop(0, 'rgba(10, 6, 6, 0.72)');
        lipGrad.addColorStop(1, 'rgba(10, 6, 6, 0)');
        ctx.fillStyle = lipGrad;
        ctx.fillRect(wall.x, wall.y, wall.width, 10);

        ctx.restore();
      }
    }

    /**
     * Draws walkable riveted catwalk bridges spanning the interior lava channel.
     */
    _drawBridgeDetails(ctx, level) {
      const bridges = (level.environment && level.environment.bridges) || [];
      for (const b of bridges) {
        // Side steel handrails / girders
        ctx.fillStyle = '#151922';
        ctx.fillRect(b.x - 4, b.y, 6, b.height);
        ctx.fillRect(b.x + b.width - 2, b.y, 6, b.height);

        ctx.fillStyle = COLORS.brassMid;
        ctx.fillRect(b.x - 2, b.y + 2, 2, b.height - 4);
        ctx.fillRect(b.x + b.width, b.y + 2, 2, b.height - 4);

        // Bridge tread plates
        for (let py = b.y + 6; py < b.y + b.height - 6; py += 12) {
          ctx.fillStyle = '#293140';
          ctx.fillRect(b.x + 6, py, b.width - 12, 8);
          ctx.fillStyle = '#181d26';
          ctx.fillRect(b.x + 6, py + 8, b.width - 12, 2);
        }

        // Rivet studs at bridge ends
        for (const rx of [b.x + 8, b.x + b.width - 10]) {
          ctx.fillStyle = COLORS.brassLight;
          ctx.fillRect(rx, b.y + 4, 2, 2);
          ctx.fillRect(rx, b.y + b.height - 6, 2, 2);
        }
      }
    }

    /**
     * Draws 3/4-perspective dark metallic machinery wall pillars inside the chamber.
     */
    _drawDynamicMachineryWalls(ctx, level, elapsed) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.2);

      for (const wall of level.walls || []) {
        if (wall.kind === 'lava-trench') continue;

        // Cast shadow on floor
        ctx.fillStyle = 'rgba(6, 7, 11, 0.55)';
        ctx.fillRect(wall.x + 4, wall.y + 6, wall.width + 2, wall.height + 2);

        // Main dark metallic body
        ctx.fillStyle = '#171c26';
        ctx.fillRect(wall.x, wall.y, wall.width, wall.height);

        // Top beveled 3/4 cap
        ctx.fillStyle = '#2b3445';
        ctx.fillRect(wall.x + 2, wall.y + 2, wall.width - 4, 16);
        ctx.fillStyle = '#3e4a61';
        ctx.fillRect(wall.x + 2, wall.y + 2, wall.width - 4, 2);

        // Brass mounting band & central pressure slit
        ctx.fillStyle = COLORS.brassDark;
        ctx.fillRect(wall.x, wall.y + 24, wall.width, 6);
        ctx.fillStyle = COLORS.brassMid;
        ctx.fillRect(wall.x + 2, wall.y + 24, wall.width - 4, 2);

        // Glowing internal core vent slits
        for (let vy = wall.y + 38; vy < wall.y + wall.height - 16; vy += 14) {
          ctx.fillStyle = '#0c0d12';
          ctx.fillRect(wall.x + 8, vy, wall.width - 16, 6);
          ctx.fillStyle = `rgba(255, 132, 24, ${0.55 + pulse * 0.35})`;
          ctx.fillRect(wall.x + 10, vy + 2, wall.width - 20, 2);
        }

        // Rivets & edge border
        ctx.strokeStyle = '#0b0d12';
        ctx.lineWidth = 2;
        ctx.strokeRect(wall.x, wall.y, wall.width, wall.height);
      }
    }

    /**
     * Draws northern giant furnaces, overhead industrial pipes, gauges, and central gantry.
     */
    _drawNorthFoundryStructures(ctx, level, elapsed) {
      // Overhead pipe network running along the north foundry bulkhead
      this._drawPipeRun(ctx, 48, 36, 912, 36, 12, 'iron');
      this._drawPipeRun(ctx, 84, 54, 876, 54, 10, 'copper');

      // Central overhead crane / crucible manifold frame above splitter
      ctx.fillStyle = '#141821';
      ctx.fillRect(426, 6, 108, 68);
      ctx.fillStyle = '#273040';
      ctx.fillRect(430, 10, 100, 12);
      ctx.fillStyle = COLORS.brassMid;
      ctx.fillRect(448, 24, 64, 8);
      // Central pressure gauge
      ctx.fillStyle = '#0c0f15';
      ctx.fillRect(468, 36, 24, 24);
      ctx.fillStyle = '#e7dcc8';
      ctx.fillRect(472, 40, 16, 16);
      const needleJitter = Math.round(Math.sin(elapsed * 5) * 3);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(479, 47, 2, 2);
      ctx.fillRect(479 + needleJitter, 42, 2, 6);

      // Giant Furnaces with animated roaring fire hearts
      const furnaces = (level.environment && level.environment.furnaces) || [];
      for (const f of furnaces) {
        ctx.drawImage(this.atlas.furnace, f.x, f.y);
        this._drawFurnaceFlames(ctx, f.x + 46, f.y + 48, 40, 40, elapsed);
      }

      // Valve wheels along north pipe manifold
      for (const vx of [118, 356, 604, 842]) {
        this._drawValveWheel(ctx, vx, 54, elapsed * 0.4);
      }
    }

    _drawFurnaceFlames(ctx, x, y, w, h, elapsed) {
      const flicker = Math.sin(elapsed * 11 + x) * 2;
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 7 + x * 0.1);

      // Deep magma bed
      ctx.fillStyle = '#9a1c08';
      ctx.fillRect(x, y + 6, w, h - 6);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(x + 4, y + 10, w - 8, h - 10);

      // Pixel-stepped flame tongues
      for (let fx = x + 4; fx < x + w - 6; fx += 6) {
        const fh = 10 + Math.round(Math.sin(elapsed * 13 + fx * 0.4) * 5 + flicker);
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(fx, y + h - fh - 4, 4, fh);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(fx + 1, y + h - Math.max(4, fh - 6) - 2, 2, Math.max(4, fh - 6));
      }

      // White-hot core base
      ctx.fillStyle = `rgba(255, 245, 190, ${0.65 + pulse * 0.3})`;
      ctx.fillRect(x + 8, y + h - 8, w - 16, 6);

      // Iron furnace grate bars across the arch opening
      ctx.fillStyle = '#12141a';
      for (let gx = x + 6; gx < x + w - 4; gx += 8) {
        ctx.fillRect(gx, y, 2, h);
      }
      ctx.fillRect(x, y + 18, w, 2);
    }

    _drawPipeRun(ctx, x1, y1, x2, y2, thickness, material) {
      const isHoriz = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
      const dark = material === 'copper' ? '#4f2614' : '#141821';
      const mid = material === 'copper' ? COLORS.copperMid : '#2a3242';
      const light = material === 'copper' ? COLORS.copperLight : '#47546b';

      if (isHoriz) {
        const minX = Math.min(x1, x2);
        const len = Math.abs(x2 - x1);
        const top = y1 - Math.floor(thickness / 2);
        ctx.fillStyle = dark;
        ctx.fillRect(minX, top, len, thickness);
        ctx.fillStyle = mid;
        ctx.fillRect(minX, top + 2, len, thickness - 4);
        ctx.fillStyle = light;
        ctx.fillRect(minX, top + 2, len, 2);

        // Bolted pipe flanges
        for (let fx = minX + 24; fx < minX + len - 12; fx += 64) {
          ctx.fillStyle = '#10131a';
          ctx.fillRect(fx - 2, top - 2, 6, thickness + 4);
          ctx.fillStyle = COLORS.brassMid;
          ctx.fillRect(fx, top - 1, 2, thickness + 2);
        }
      } else {
        const minY = Math.min(y1, y2);
        const len = Math.abs(y2 - y1);
        const left = x1 - Math.floor(thickness / 2);
        ctx.fillStyle = dark;
        ctx.fillRect(left, minY, thickness, len);
        ctx.fillStyle = mid;
        ctx.fillRect(left + 2, minY, thickness - 4, len);
        ctx.fillStyle = light;
        ctx.fillRect(left + 2, minY, 2, len);

        for (let fy = minY + 24; fy < minY + len - 12; fy += 64) {
          ctx.fillStyle = '#10131a';
          ctx.fillRect(left - 2, fy - 2, thickness + 4, 6);
          ctx.fillStyle = COLORS.brassMid;
          ctx.fillRect(left - 1, fy, thickness + 2, 2);
        }
      }
    }

    _drawValveWheel(ctx, cx, cy, angle) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(-7, -7, 14, 14);
      ctx.fillStyle = '#0e1015';
      ctx.fillRect(-5, -5, 10, 10);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-7, -1, 14, 2);
      ctx.fillRect(-1, -7, 2, 14);
      ctx.fillStyle = COLORS.brassLight;
      ctx.fillRect(-2, -2, 4, 4);
      ctx.restore();
    }

    _drawSconces(ctx, level, elapsed) {
      const sconces = (level.environment && level.environment.sconces) || [];
      for (const s of sconces) {
        const flicker = Math.sin(elapsed * 14 + s.x) > 0 ? 1 : 0;
        ctx.fillStyle = '#1a1e28';
        ctx.fillRect(s.x - 5, s.y - 5, 10, 10);
        ctx.fillStyle = COLORS.brassMid;
        ctx.fillRect(s.x - 4, s.y - 4, 8, 8);
        ctx.fillStyle = '#ff9100';
        ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(s.x - 1, s.y - 2 + flicker, 2, 2);
      }
    }

    _drawPuzzleNodes(ctx, nodes, elapsedTime) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 3);

      for (const node of nodes) {
        const sprite = this.atlas.pedestals[node.type] || this.atlas.pedestals.splitter;
        const color =
          node.type === 'emitter'
            ? '#fb923c'
            : node.type === 'detector'
              ? '#34d399'
              : '#c084fc';

        ctx.save();
        ctx.translate(Math.round(node.x), Math.round(node.y));

        // Subtle floor shadow
        ctx.fillStyle = 'rgba(6, 7, 10, 0.55)';
        ctx.fillRect(-20, -18, 40, 40);

        // Pixel-art pedestal sprite
        ctx.drawImage(sprite, -22, -22);

        // Subtle animated arcane core shimmer
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.45 + pulse * 0.45;
        ctx.fillRect(-3, -3, 6, 6);

        if (node.label) {
          ctx.globalAlpha = 0.85;
          ctx.fillStyle = '#10141c';
          ctx.fillRect(-30, 24, 60, 12);
          ctx.strokeStyle = '#333b4d';
          ctx.lineWidth = 1;
          ctx.strokeRect(-30, 24, 60, 12);
          ctx.fillStyle = COLORS.label;
          ctx.font = 'bold 9px ui-monospace, SFMono-Regular, Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(node.label, 0, 33);
        }

        ctx.restore();
      }
    }

    _drawPlayer(ctx, player, elapsed) {
      const bob = Math.round(Math.sin(elapsed * 5) * 1);

      ctx.save();
      ctx.translate(Math.round(player.x), Math.round(player.y));

      // Ground contact shadow
      ctx.fillStyle = 'rgba(5, 6, 9, 0.55)';
      ctx.beginPath();
      ctx.ellipse(0, 6, player.radius - 1, player.radius * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();

      // Rotated pixel-art clockwork arcanist sprite
      ctx.translate(0, bob);
      ctx.rotate(player.facing || 0);
      ctx.drawImage(this.atlas.player, -16, -16);

      ctx.restore();
    }

    _initParticles() {
      // Rising embers over lava & furnaces
      for (let i = 0; i < 48; i++) {
        this._embers.push(this._spawnEmber(true));
      }
      // Background & foreground smoke wisps
      for (let i = 0; i < 22; i++) {
        this._smoke.push(this._spawnSmoke(true));
      }
    }

    _spawnEmber(randomY) {
      const rng = this._rng;
      const fromTopFurnace = rng() < 0.35;
      const x = fromTopFurnace
        ? (rng() < 0.5 ? 185 + rng() * 80 : 695 + rng() * 80)
        : 32 + rng() * (this.logicalWidth - 64);
      const y = randomY
        ? rng() * this.logicalHeight
        : fromTopFurnace
          ? 74 + rng() * 14
          : rng() < 0.55
            ? 352 + rng() * 44
            : 484 + rng() * 52;

      return {
        x,
        y,
        vy: -(18 + rng() * 34),
        vx: (rng() - 0.5) * 14,
        phase: rng() * Math.PI * 2,
        life: rng(),
        maxLife: 2.2 + rng() * 2.8,
        size: rng() > 0.72 ? 3 : 2,
      };
    }

    _spawnSmoke(randomY) {
      const rng = this._rng;
      const layer = rng() < 0.65 ? 'back' : 'front';
      const x =
        rng() < 0.5
          ? 160 + rng() * 130
          : rng() < 0.85
            ? 670 + rng() * 130
            : 300 + rng() * 360;
      const y = randomY ? rng() * this.logicalHeight : layer === 'back' ? 85 + rng() * 420 : 510;

      return {
        x,
        y,
        vy: -(10 + rng() * 16),
        vx: 4 + (rng() - 0.3) * 10,
        scale: 1.5 + rng() * 2.5,
        life: rng(),
        maxLife: 4 + rng() * 4,
        layer,
      };
    }

    _updateParticles(dt, _level) {
      for (let i = 0; i < this._embers.length; i++) {
        const e = this._embers[i];
        e.life += dt / e.maxLife;
        e.phase += dt * 4;
        e.x += (e.vx + Math.sin(e.phase) * 14) * dt;
        e.y += e.vy * dt;
        if (e.life >= 1 || e.y < -8) {
          this._embers[i] = this._spawnEmber(false);
        }
      }

      for (let i = 0; i < this._smoke.length; i++) {
        const s = this._smoke[i];
        s.life += dt / s.maxLife;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.scale += dt * 0.35;
        if (s.life >= 1 || s.y < -40) {
          this._smoke[i] = this._spawnSmoke(false);
        }
      }
    }

    _drawSmoke(ctx, layer) {
      for (const s of this._smoke) {
        if (s.layer !== layer) continue;
        const alpha = Math.sin(s.life * Math.PI) * (layer === 'back' ? 0.28 : 0.16);
        if (alpha <= 0.01) continue;

        ctx.save();
        ctx.globalAlpha = alpha;
        const size = Math.round(16 * s.scale);
        ctx.drawImage(
          this.atlas.smokePuff,
          Math.round(s.x - size / 2),
          Math.round(s.y - size / 2),
          size,
          size
        );
        ctx.restore();
      }
    }

    _drawEmbers(ctx) {
      for (const e of this._embers) {
        const fade = Math.sin(e.life * Math.PI);
        if (fade <= 0.05) continue;

        const color =
          e.life < 0.35 ? '#fef08a' : e.life < 0.7 ? '#ff8f00' : '#dc2626';

        ctx.save();
        ctx.globalAlpha = Math.min(1, fade * 1.2);
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(e.x), Math.round(e.y), e.size, e.size);
        ctx.restore();
      }
    }

    /**
     * Additive warm orange furnace, lava, and sconce lighting pass.
     */
    _drawWarmLighting(ctx, level, player, elapsed) {
      const flicker = 0.88 + 0.12 * Math.sin(elapsed * 9);
      const glow = this.atlas.glowOrange;
      const hot = this.atlas.glowHot;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Giant north furnace glow pools spilling onto floor
      ctx.globalAlpha = 0.55 * flicker;
      ctx.drawImage(hot, 120, 10, 200, 180);
      ctx.drawImage(hot, 640, 10, 200, 180);

      // Interior lava trench continuous warm underglow
      ctx.globalAlpha = 0.32 * flicker;
      for (const lx of [100, 340, 480, 620, 820]) {
        ctx.drawImage(glow, lx - 90, 290, 180, 150);
      }

      // Bottom & side chasm lava bounce light
      ctx.globalAlpha = 0.28 * flicker;
      for (let bx = 120; bx <= 840; bx += 240) {
        ctx.drawImage(glow, bx - 130, 410, 260, 160);
      }

      // Wall sconce pools
      const sconces = (level && level.environment && level.environment.sconces) || [];
      ctx.globalAlpha = 0.35 * flicker;
      for (const s of sconces) {
        ctx.drawImage(hot, s.x - 44, s.y - 44, 88, 88);
      }

      // Subtle warm reflection around player visor
      if (player) {
        ctx.globalAlpha = 0.14;
        ctx.drawImage(glow, player.x - 42, player.y - 42, 84, 84);
      }

      ctx.restore();
    }

    _drawVignetteAndStamp(ctx, puzzleState) {
      // Subtle warm-dark edge vignette
      const vig = ctx.createRadialGradient(
        this.logicalWidth / 2,
        this.logicalHeight / 2,
        this.logicalHeight * 0.38,
        this.logicalWidth / 2,
        this.logicalHeight / 2,
        this.logicalWidth * 0.65
      );
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(1, 'rgba(5, 3, 4, 0.55)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, this.logicalWidth, this.logicalHeight);

      // Engraved brass corner plaque
      const status = puzzleState ? puzzleState.status : 'STANDBY';
      ctx.save();
      ctx.fillStyle = 'rgba(14, 16, 22, 0.85)';
      ctx.fillRect(14, 10, 214, 22);
      ctx.strokeStyle = COLORS.brassDark;
      ctx.lineWidth = 1;
      ctx.strokeRect(14, 10, 214, 22);
      ctx.fillStyle = '#e3a857';
      ctx.font = 'bold 10px ui-monospace, SFMono-Regular, Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`CRUCIBLE FOUNDRY // ${status}`, 22, 24);
      ctx.restore();
    }
  }

  Crucible.Renderer = Renderer;
})(window);
