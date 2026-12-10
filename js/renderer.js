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
    label: '#c2b5a3',
  };

  /**
   * Pure 2D Canvas renderer for G0514: Crucible Interferometer.
   * Contains zero game/particle simulation updates; renders an explicit 6-layer pipeline:
   *   1. Background layer (parallax cavern, chasm girders/gears/pipes, outer lava, deep smoke)
   *   2. Environment layer (interior lava trench, metal platforms/grates, walls, furnaces, sconces)
   *   3. Puzzle layer (optical pedestals and node labels)
   *   4. Player layer (shadow and rotated automaton sprite)
   *   5. Particles layer (foreground smoke, embers, additive orange lighting, vignette)
   *   6. HUD layer (in-canvas status plaques and pointer reticle)
   */
  class Renderer {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {{
     *   logicalWidth?: number,
     *   logicalHeight?: number,
     *   frameElement?: HTMLElement | null,
     *   stageElement?: HTMLElement | null
     * }} [options]
     */
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.logicalWidth = options.logicalWidth || 960;
      this.logicalHeight = options.logicalHeight || 540;
      this.aspectRatio = this.logicalWidth / this.logicalHeight;

      this.frameEl = options.frameElement || canvas.parentElement || null;
      this.stageEl =
        options.stageElement || (this.frameEl ? this.frameEl.parentElement : null);

      this.dpr = 1;
      this.displayWidth = this.logicalWidth;
      this.displayHeight = this.logicalHeight;
      this.renderScale = 1;

      this.atlas = new Crucible.SpriteAtlas();
      this._deepBackdrop = this._buildDeepBackdrop();
      this._platformCache = null;
      this._cachedLevelKey = null;

      // Explicit ordered rendering pipeline
      this.layers = [
        { name: 'background', render: this.renderBackgroundLayer.bind(this) },
        { name: 'environment', render: this.renderEnvironmentLayer.bind(this) },
        { name: 'puzzle', render: this.renderPuzzleLayer.bind(this) },
        { name: 'player', render: this.renderPlayerLayer.bind(this) },
        { name: 'particles', render: this.renderParticlesLayer.bind(this) },
        { name: 'hud', render: this.renderHudLayer.bind(this) },
      ];
    }

    /**
     * Recomputes the largest crisp 16:9 viewport box inside the stage container
     * and scales the backing canvas buffer for HiDPI without stretching.
     */
    resize() {
      if (!this.ctx) return;

      const stage = this.stageEl;
      let availWidth = this.logicalWidth;
      let availHeight = this.logicalHeight;

      if (stage && stage.clientWidth > 0 && stage.clientHeight > 0) {
        const stageStyle = global.getComputedStyle(stage);
        const padX =
          (parseFloat(stageStyle.paddingLeft) || 0) + (parseFloat(stageStyle.paddingRight) || 0);
        const padY =
          (parseFloat(stageStyle.paddingTop) || 0) + (parseFloat(stageStyle.paddingBottom) || 0);

        let borderX = 0;
        let borderY = 0;
        if (this.frameEl) {
          const frameStyle = global.getComputedStyle(this.frameEl);
          borderX =
            (parseFloat(frameStyle.borderLeftWidth) || 0) +
            (parseFloat(frameStyle.borderRightWidth) || 0);
          borderY =
            (parseFloat(frameStyle.borderTopWidth) || 0) +
            (parseFloat(frameStyle.borderBottomWidth) || 0);
        }

        availWidth = Math.max(320, stage.clientWidth - padX - borderX);
        availHeight = Math.max(180, stage.clientHeight - padY - borderY);
      }

      // Fit exact 16:9 box inside available desktop stage without overflow or distortion
      let displayWidth = availWidth;
      let displayHeight = displayWidth / this.aspectRatio;
      if (displayHeight > availHeight) {
        displayHeight = availHeight;
        displayWidth = displayHeight * this.aspectRatio;
      }

      this.displayWidth = Math.floor(displayWidth);
      this.displayHeight = Math.floor(this.displayWidth / this.aspectRatio);

      if (this.frameEl) {
        this.frameEl.style.width = `${this.displayWidth}px`;
        this.frameEl.style.height = `${this.displayHeight}px`;
      }

      this.dpr = Math.min(global.devicePixelRatio || 1, 2);
      const pixelWidth = Math.max(1, Math.round(this.displayWidth * this.dpr));
      const pixelHeight = Math.max(1, Math.round(this.displayHeight * this.dpr));

      if (this.canvas.width !== pixelWidth || this.canvas.height !== pixelHeight) {
        this.canvas.width = pixelWidth;
        this.canvas.height = pixelHeight;
      }

      this.renderScale = pixelWidth / this.logicalWidth;
      const scaleY = pixelHeight / this.logicalHeight;
      this.ctx.setTransform(this.renderScale, 0, 0, scaleY, 0, 0);
      this.ctx.imageSmoothingEnabled = false;
    }

    /**
     * Converts client/screen pointer coordinates to logical canvas coordinates,
     * clamped to [0, logicalWidth] x [0, logicalHeight].
     * @param {number} clientX
     * @param {number} clientY
     * @returns {{ x: number, y: number, inside: boolean }}
     */
    screenToLogical(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return { x: this.logicalWidth / 2, y: this.logicalHeight / 2, inside: false };
      }

      const rawX = ((clientX - rect.left) / rect.width) * this.logicalWidth;
      const rawY = ((clientY - rect.top) / rect.height) * this.logicalHeight;
      const inside =
        rawX >= 0 && rawX <= this.logicalWidth && rawY >= 0 && rawY <= this.logicalHeight;

      return {
        x: Math.max(0, Math.min(this.logicalWidth, rawX)),
        y: Math.max(0, Math.min(this.logicalHeight, rawY)),
        inside,
      };
    }

    /**
     * Executes the 6-layer render pipeline from read-only frame state.
     * @param {{
     *   level: object | null,
     *   player: object,
     *   puzzleState: object,
     *   particles?: { embers: Array<object>, smoke: Array<object> },
     *   pointer?: { x: number, y: number, down: boolean, inside?: boolean },
     *   elapsedTime: number,
     *   paused?: boolean
     * }} state
     */
    render(state) {
      const ctx = this.ctx;
      if (!ctx) return;

      // Ensure transform stays locked to current logical scale on every frame
      const scaleY = this.canvas.height / this.logicalHeight;
      ctx.setTransform(this.renderScale, 0, 0, scaleY, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, this.logicalWidth, this.logicalHeight);

      for (const layer of this.layers) {
        layer.render(ctx, state);
      }
    }

    /**
     * Layer 1: Parallax cavern silhouettes, chasm pipes/gears, outer lava river, and deep smoke.
     */
    renderBackgroundLayer(ctx, state) {
      const elapsed = state.elapsedTime || 0;
      const player = state.player;
      const pxNorm = player ? (player.x - this.logicalWidth * 0.5) / this.logicalWidth : 0;
      const pyNorm = player ? (player.y - this.logicalHeight * 0.5) / this.logicalHeight : 0;

      ctx.drawImage(
        this._deepBackdrop,
        Math.round(-20 - pxNorm * 14),
        Math.round(-20 - pyNorm * 10)
      );

      this._drawChasmInfrastructure(ctx, elapsed, -pxNorm * 22, -pyNorm * 14);
      this._drawOuterLavaRiver(ctx, elapsed);

      if (state.particles && Array.isArray(state.particles.smoke)) {
        this._drawSmoke(ctx, state.particles.smoke, 'back');
      }
    }

    /**
     * Layer 2: Interior lava stream, metal platforms, floor grates, dark metallic walls,
     * bridges, giant furnaces, overhead pipes/valves, and wall sconces.
     */
    renderEnvironmentLayer(ctx, state) {
      const level = state.level;
      if (!level) return;

      const elapsed = state.elapsedTime || 0;
      this._ensurePlatformCache(level);
      this._drawInteriorLavaGlowAndStream(ctx, level, elapsed);
      ctx.drawImage(this._platformCache, 0, 0);
      this._drawElevatedPlatforms(ctx, level);
      this._drawDynamicMachineryWalls(ctx, level, elapsed);
      this._drawNorthFoundryStructures(ctx, level, elapsed);
      this._drawSconces(ctx, level, elapsed);
    }

    /**
     * Layer 3: Optical pedestals and puzzle node markers.
     */
    renderPuzzleLayer(ctx, state) {
      const nodes = state.puzzleState && state.puzzleState.nodes;
      if (!Array.isArray(nodes)) return;
      this._drawPuzzleNodes(ctx, nodes, state.elapsedTime || 0);
    }

    /**
     * Layer 4: Player clockwork automaton entity.
     */
    renderPlayerLayer(ctx, state) {
      if (!state.player) return;
      this._drawPlayer(ctx, state.player, state.elapsedTime || 0);
    }

    /**
     * Layer 5: Foreground smoke wisps, floating embers, additive orange lighting, and vignette.
     */
    renderParticlesLayer(ctx, state) {
      const elapsed = state.elapsedTime || 0;
      const particles = state.particles;

      if (particles) {
        if (Array.isArray(particles.smoke)) {
          this._drawSmoke(ctx, particles.smoke, 'front');
        }
        if (Array.isArray(particles.embers)) {
          this._drawEmbers(ctx, particles.embers);
        }
      }

      this._drawWarmLighting(ctx, state.level, state.player, elapsed);
      this._drawVignette(ctx);
    }

    /**
     * Layer 6: In-canvas HUD plaques, chamber telemetry badge, and pointer reticle.
     */
    renderHudLayer(ctx, state) {
      const puzzleState = state.puzzleState || { status: 'STANDBY', alignedCount: 0, totalDetectors: 0 };
      const level = state.level;

      // Top-left engraved brass nameplate
      ctx.save();
      ctx.fillStyle = 'rgba(14, 16, 22, 0.86)';
      ctx.fillRect(14, 10, 214, 22);
      ctx.strokeStyle = COLORS.brassDark;
      ctx.lineWidth = 1;
      ctx.strokeRect(14, 10, 214, 22);
      ctx.fillStyle = '#e3a857';
      ctx.font = 'bold 10px ui-monospace, SFMono-Regular, Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`CRUCIBLE FOUNDRY // ${puzzleState.status}`, 22, 24);

      // Top-right chamber & explorer state badge
      const pState = state.player && state.player.state ? state.player.state.toUpperCase() : 'IDLE';
      const rightText = level
        ? `CH-${level.id} // ${pState} // NODES ${puzzleState.alignedCount}/${puzzleState.totalDetectors}`
        : 'NO CHAMBER';
      ctx.fillStyle = 'rgba(14, 16, 22, 0.86)';
      ctx.fillRect(this.logicalWidth - 246, 10, 232, 22);
      ctx.strokeStyle = COLORS.brassDark;
      ctx.strokeRect(this.logicalWidth - 246, 10, 232, 22);
      ctx.fillStyle = '#c2b5a3';
      ctx.textAlign = 'right';
      ctx.fillText(rightText, this.logicalWidth - 22, 24);

      // Crisp pixel-art pointer reticle inside the canvas
      const pointer = state.pointer;
      if (pointer && pointer.inside) {
        const px = Math.round(pointer.x);
        const py = Math.round(pointer.y);
        ctx.strokeStyle = pointer.down ? '#fde047' : 'rgba(245, 158, 11, 0.78)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(px - 7, py);
        ctx.lineTo(px - 3, py);
        ctx.moveTo(px + 3, py);
        ctx.lineTo(px + 7, py);
        ctx.moveTo(px, py - 7);
        ctx.lineTo(px, py - 3);
        ctx.moveTo(px, py + 3);
        ctx.lineTo(px, py + 7);
        ctx.stroke();
      }

      ctx.restore();
    }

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
        ctx.fillRect(t.x + 12, t.y - 10, t.w - 24, 14);
        ctx.fillStyle = '#4a1808';
        for (let wy = t.y + 44; wy < 220; wy += 52) {
          ctx.fillRect(t.x + Math.floor(t.w / 2) - 6, wy, 12, 16);
          ctx.fillStyle = '#7c2d12';
          ctx.fillRect(t.x + Math.floor(t.w / 2) - 4, wy + 2, 8, 12);
          ctx.fillStyle = '#4a1808';
        }
      }

      ctx.fillStyle = COLORS.silhouetteMid;
      ctx.fillRect(0, 46, w, 14);
      for (let gx = 0; gx < w; gx += 32) {
        ctx.fillRect(gx, 36, 8, 34);
      }

      return canvas;
    }

    _drawChasmInfrastructure(ctx, elapsed, px, py) {
      ctx.save();
      ctx.translate(Math.round(px), Math.round(py));

      ctx.fillStyle = '#12151d';
      for (const gx of [24, 34, 922, 932]) {
        ctx.fillRect(gx, 0, 10, this.logicalHeight);
      }
      for (let x = 80; x <= 880; x += 120) {
        ctx.fillStyle = '#141822';
        ctx.fillRect(x - 8, 476, 16, 68);
        ctx.fillStyle = '#252c3b';
        ctx.fillRect(x - 8, 476, 4, 68);
      }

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

      this._drawPipeRun(ctx, 18, 60, 18, 500, 12, 'copper');
      this._drawPipeRun(ctx, 942, 60, 942, 500, 12, 'iron');

      ctx.restore();
    }

    _drawOuterLavaRiver(ctx, elapsed) {
      const tile = this.atlas.lavaTile;
      const scrollX = Math.floor((elapsed * 22) % tile.width);
      const scrollY = Math.floor(Math.sin(elapsed * 0.7) * 4);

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

        const shade = ctx.createLinearGradient(0, reg.y, 0, reg.y + 18);
        shade.addColorStop(0, 'rgba(8, 5, 6, 0.72)');
        shade.addColorStop(1, 'rgba(8, 5, 6, 0)');
        ctx.fillStyle = shade;
        ctx.fillRect(reg.x, reg.y, reg.w, 18);

        ctx.restore();
      }
    }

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

      ctx.fillStyle = '#0e1118';
      ctx.fillRect(x - 10, y + height, width + 20, 18);
      ctx.fillStyle = '#1e2430';
      ctx.fillRect(x - 8, y + height, width + 16, 6);

      // Base tiled dark metallic backwall paneling inside chamber bounds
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

      // Dim the backwall slightly so walkable foreground platforms and explorer pop clearly
      ctx.fillStyle = 'rgba(9, 10, 15, 0.42)';
      ctx.fillRect(x, y, width, height);

      // Horizontal industrial pipes along the chamber backwall
      this._drawPipeRun(ctx, x, y + 76, x + width, y + 76, 10, 'iron');
      this._drawPipeRun(ctx, x, y + 266, x + width, y + 266, 8, 'copper');

      // Solid lower foundry floor deck (y = 456..488)
      const decks = (level.platforms || []).filter((p) => !p.oneWay);
      for (const d of decks) {
        for (let gy = d.y; gy < d.y + d.height; gy += 32) {
          for (let gx = d.x; gx < d.x + d.width; gx += 32) {
            const dw = Math.min(32, d.x + d.width - gx);
            const dh = Math.min(32, d.y + d.height - gy);
            ctx.drawImage(plate1, 0, 0, dw, dh, gx, gy, dw, dh);
          }
        }
        // Top walkable edge highlight & brass rim
        ctx.fillStyle = '#3e4a61';
        ctx.fillRect(d.x, d.y, d.width, 3);
        ctx.fillStyle = COLORS.brassMid;
        ctx.fillRect(d.x, d.y + 3, d.width, 2);
      }

      // Cut & tile perforated steel floor grates so lower molten lava glows underneath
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
        ctx.strokeStyle = COLORS.brassDark;
        ctx.lineWidth = 2;
        ctx.strokeRect(g.x, g.y, g.width, g.height);
      }

      // Cut recessed back-wall molten lava cascade channels
      const cascades = (level.environment && level.environment.lavaCascades) || [];
      for (const c of cascades) {
        ctx.clearRect(c.x, c.y, c.width, c.height);
        ctx.fillStyle = '#242a38';
        ctx.fillRect(c.x - 6, c.y - 6, 6, c.height + 6);
        ctx.fillRect(c.x + c.width, c.y - 6, 6, c.height + 6);
        ctx.fillStyle = '#1b202b';
        ctx.fillRect(c.x - 10, c.y - 12, c.width + 20, 14);
        ctx.fillStyle = COLORS.brassMid;
        ctx.fillRect(c.x - 8, c.y - 4, c.width + 16, 4);
      }

      const wallTile = this.atlas.wallTile;
      const outer = {
        x: x - wallThick,
        y: y - wallThick,
        w: width + wallThick * 2,
        h: height + wallThick * 2,
      };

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

      ctx.strokeStyle = COLORS.ironLight;
      ctx.lineWidth = 2;
      ctx.strokeRect(outer.x + 1, outer.y + 1, outer.w - 2, outer.h - 2);
      ctx.strokeStyle = '#0a0c12';
      ctx.strokeRect(x - 1, y - 1, width + 2, height + 2);

      this._platformCache = canvas;
      this._cachedLevelKey = level.id;
    }

    _drawInteriorLavaGlowAndStream(ctx, level, elapsed) {
      const tile = this.atlas.lavaTile;
      const scrollX = Math.floor((elapsed * 26) % tile.width);
      const fallY = Math.floor((elapsed * 54) % tile.height);

      // Back-wall molten lava cascades pouring from upper crucible spouts into the lower chasm
      const cascades = (level.environment && level.environment.lavaCascades) || [];
      for (const c of cascades) {
        // Dark iron recessed sluice channel
        ctx.fillStyle = '#0e0a0b';
        ctx.fillRect(c.x - 6, c.y - 6, c.width + 12, c.height + 6);
        ctx.fillStyle = '#242a38';
        ctx.fillRect(c.x - 6, c.y - 6, 6, c.height + 6);
        ctx.fillRect(c.x + c.width, c.y - 6, 6, c.height + 6);

        ctx.save();
        ctx.beginPath();
        ctx.rect(c.x, c.y, c.width, c.height);
        ctx.clip();

        for (let ty = c.y - tile.height + fallY; ty < c.y + c.height; ty += tile.height) {
          for (let tx = c.x; tx < c.x + c.width; tx += tile.width) {
            ctx.drawImage(tile, tx, ty);
          }
        }
        // Hot bright vertical core streak
        ctx.fillStyle = 'rgba(255, 224, 130, 0.24)';
        ctx.fillRect(c.x + Math.floor(c.width * 0.35), c.y, Math.floor(c.width * 0.3), c.height);
        ctx.restore();

        // Top brass sluice spout hood
        ctx.fillStyle = '#1b202b';
        ctx.fillRect(c.x - 10, c.y - 12, c.width + 20, 14);
        ctx.fillStyle = COLORS.brassMid;
        ctx.fillRect(c.x - 8, c.y - 4, c.width + 16, 4);
      }

      // Glowing molten lava visible beneath lower floor grates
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
        ctx.fillStyle = 'rgba(14, 10, 12, 0.32)';
        ctx.fillRect(g.x, g.y, g.width, g.height);
        ctx.restore();
      }
    }

    _drawElevatedPlatforms(ctx, level) {
      const platforms = (level.platforms || []).filter((p) => p.oneWay);
      for (const p of platforms) {
        const isCrucible = p.kind === 'crucible-deck';

        // Support brackets underneath platform ends
        ctx.fillStyle = '#141821';
        ctx.fillRect(p.x + 8, p.y + p.height, 8, 12);
        ctx.fillRect(p.x + p.width - 16, p.y + p.height, 8, 12);
        ctx.fillStyle = '#2a3242';
        ctx.fillRect(p.x + 10, p.y + p.height, 4, 10);
        ctx.fillRect(p.x + p.width - 14, p.y + p.height, 4, 10);

        // Drop shadow under deck
        ctx.fillStyle = 'rgba(6, 7, 10, 0.5)';
        ctx.fillRect(p.x + 4, p.y + p.height, p.width - 4, 5);

        // Main steel platform girder body
        ctx.fillStyle = '#151922';
        ctx.fillRect(p.x, p.y, p.width, p.height);

        // Walkable top plate + highlight
        ctx.fillStyle = isCrucible ? '#313b4f' : '#283142';
        ctx.fillRect(p.x + 2, p.y + 2, p.width - 4, p.height - 6);
        ctx.fillStyle = isCrucible ? COLORS.brassLight : '#4d5d7a';
        ctx.fillRect(p.x + 2, p.y, p.width - 4, 3);

        // Brass underside trim & rivets
        ctx.fillStyle = isCrucible ? COLORS.brassMid : '#333d52';
        ctx.fillRect(p.x + 2, p.y + p.height - 4, p.width - 4, 3);

        for (let rx = p.x + 10; rx < p.x + p.width - 10; rx += 24) {
          ctx.fillStyle = '#12151c';
          ctx.fillRect(rx, p.y + 6, 3, 4);
          ctx.fillStyle = COLORS.brassLight;
          ctx.fillRect(rx, p.y + 4, 2, 2);
        }
      }
    }

    _drawDynamicMachineryWalls(ctx, level, elapsed) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.2);

      for (const wall of level.walls || []) {
        if (wall.kind === 'lava-trench') continue;

        ctx.fillStyle = 'rgba(6, 7, 11, 0.55)';
        ctx.fillRect(wall.x + 4, wall.y + 6, wall.width + 2, wall.height + 2);

        ctx.fillStyle = '#171c26';
        ctx.fillRect(wall.x, wall.y, wall.width, wall.height);

        ctx.fillStyle = '#2b3445';
        ctx.fillRect(wall.x + 2, wall.y + 2, wall.width - 4, 10);
        ctx.fillStyle = '#3e4a61';
        ctx.fillRect(wall.x + 2, wall.y + 2, wall.width - 4, 2);

        ctx.fillStyle = COLORS.brassDark;
        ctx.fillRect(wall.x, wall.y + 14, wall.width, 6);
        ctx.fillStyle = COLORS.brassMid;
        ctx.fillRect(wall.x + 2, wall.y + 14, wall.width - 4, 2);

        for (let vy = wall.y + 26; vy < wall.y + wall.height - 6; vy += 12) {
          ctx.fillStyle = '#0c0d12';
          ctx.fillRect(wall.x + 8, vy, wall.width - 16, 6);
          ctx.fillStyle = `rgba(255, 132, 24, ${0.55 + pulse * 0.35})`;
          ctx.fillRect(wall.x + 10, vy + 2, wall.width - 20, 2);
        }

        ctx.strokeStyle = '#0b0d12';
        ctx.lineWidth = 2;
        ctx.strokeRect(wall.x, wall.y, wall.width, wall.height);
      }
    }

    _drawNorthFoundryStructures(ctx, level, elapsed) {
      this._drawPipeRun(ctx, 48, 36, 912, 36, 12, 'iron');
      this._drawPipeRun(ctx, 84, 54, 876, 54, 10, 'copper');

      ctx.fillStyle = '#141821';
      ctx.fillRect(426, 6, 108, 68);
      ctx.fillStyle = '#273040';
      ctx.fillRect(430, 10, 100, 12);
      ctx.fillStyle = COLORS.brassMid;
      ctx.fillRect(448, 24, 64, 8);

      ctx.fillStyle = '#0c0f15';
      ctx.fillRect(468, 36, 24, 24);
      ctx.fillStyle = '#e7dcc8';
      ctx.fillRect(472, 40, 16, 16);
      const needleJitter = Math.round(Math.sin(elapsed * 5) * 3);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(479, 47, 2, 2);
      ctx.fillRect(479 + needleJitter, 42, 2, 6);

      const furnaces = (level.environment && level.environment.furnaces) || [];
      for (const f of furnaces) {
        ctx.drawImage(this.atlas.furnace, f.x, f.y);
        this._drawFurnaceFlames(ctx, f.x + 46, f.y + 48, 40, 40, elapsed);
      }

      for (const vx of [118, 356, 604, 842]) {
        this._drawValveWheel(ctx, vx, 54, elapsed * 0.4);
      }
    }

    _drawFurnaceFlames(ctx, x, y, w, h, elapsed) {
      const flicker = Math.sin(elapsed * 11 + x) * 2;
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 7 + x * 0.1);

      ctx.fillStyle = '#9a1c08';
      ctx.fillRect(x, y + 6, w, h - 6);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(x + 4, y + 10, w - 8, h - 10);

      for (let fx = x + 4; fx < x + w - 6; fx += 6) {
        const fh = 10 + Math.round(Math.sin(elapsed * 13 + fx * 0.4) * 5 + flicker);
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(fx, y + h - fh - 4, 4, fh);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(fx + 1, y + h - Math.max(4, fh - 6) - 2, 2, Math.max(4, fh - 6));
      }

      ctx.fillStyle = `rgba(255, 245, 190, ${0.65 + pulse * 0.3})`;
      ctx.fillRect(x + 8, y + h - 8, w - 16, 6);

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

        ctx.fillStyle = 'rgba(6, 7, 10, 0.55)';
        ctx.fillRect(-20, -18, 40, 40);

        ctx.drawImage(sprite, -22, -22);

        ctx.fillStyle = color;
        ctx.globalAlpha = 0.45 + pulse * 0.45;
        ctx.fillRect(-3, -3, 6, 6);

        if (node.interactPulse > 0) {
          const pNorm = node.interactPulse / 0.45;
          ctx.globalAlpha = pNorm * 0.9;
          ctx.strokeStyle = '#7dd3fc';
          ctx.lineWidth = 2;
          const r = 18 + (1 - pNorm) * 14;
          ctx.strokeRect(-r, -r, r * 2, r * 2);
        }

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

    _drawPlayer(ctx, player, _elapsed) {
      const animSet = this.atlas.explorer[player.state] || this.atlas.explorer.idle;
      const sprite = animSet[player.animFrame % animSet.length] || animSet[0];

      ctx.save();
      ctx.translate(Math.round(player.x), Math.round(player.y));

      // Ground contact shadow (shrinks softly while airborne)
      ctx.fillStyle = player.grounded ? 'rgba(5, 6, 9, 0.55)' : 'rgba(5, 6, 9, 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, 0, player.grounded ? 11 : 8, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      // Flip horizontally according to facing direction (1 = right, -1 = left)
      ctx.scale(player.facing < 0 ? -1 : 1, 1);
      ctx.drawImage(sprite, -18, -42);

      // Visual interaction ring flash when pressing E
      if (player.isInteracting && player.interactDuration > 0) {
        const progress = 1 - player.interactTimer / player.interactDuration;
        ctx.globalAlpha = Math.max(0, 1 - progress);
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 2;
        const radius = 10 + Math.round(progress * 18);
        ctx.strokeRect(18 - radius / 2, -22 - radius / 2, radius, radius);
      }

      ctx.restore();
    }

    _drawSmoke(ctx, smokeList, layer) {
      for (const s of smokeList) {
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

    _drawEmbers(ctx, embers) {
      for (const e of embers) {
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

    _drawWarmLighting(ctx, level, player, elapsed) {
      const flicker = 0.88 + 0.12 * Math.sin(elapsed * 9);
      const glow = this.atlas.glowOrange;
      const hot = this.atlas.glowHot;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      ctx.globalAlpha = 0.55 * flicker;
      ctx.drawImage(hot, 120, 10, 200, 180);
      ctx.drawImage(hot, 640, 10, 200, 180);

      // Back-wall molten lava cascade glow
      ctx.globalAlpha = 0.36 * flicker;
      ctx.drawImage(glow, 390, 130, 180, 220);
      ctx.drawImage(glow, 390, 270, 180, 200);

      // Lower deck grate & bottom chasm lava glow
      ctx.globalAlpha = 0.34 * flicker;
      for (let bx = 140; bx <= 820; bx += 220) {
        ctx.drawImage(glow, bx - 130, 405, 260, 160);
      }

      const sconces = (level && level.environment && level.environment.sconces) || [];
      ctx.globalAlpha = 0.35 * flicker;
      for (const s of sconces) {
        ctx.drawImage(hot, s.x - 44, s.y - 44, 88, 88);
      }

      if (player) {
        ctx.globalAlpha = 0.14;
        ctx.drawImage(glow, player.x - 42, player.y - 62, 84, 84);
      }

      ctx.restore();
    }

    _drawVignette(ctx) {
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
    }
  }

  Crucible.Renderer = Renderer;
})(window);
