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
  const NORTH_FOUNDRY_VALVES = [118, 356, 604, 842];
  const CHASM_SIDE_COLUMNS = [24, 34, 922, 932];
  const GEAR_PALETTES = {
    iron: { body: '#273040', rim: '#43516b', dark: '#11151d', tooth: '#344054' },
    brass: { body: '#8f5b28', rim: '#c98a42', dark: '#3d240d', tooth: '#ad7033' },
    copper: { body: '#7c3f23', rim: '#b8643c', dark: '#36190c', tooth: '#964c2a' },
  };

  /**
   * Pure 2D Canvas renderer for G0514: Crucible Interferometer.
   * Contains zero game/particle simulation updates; renders an explicit 6-layer pipeline:
   *   1. Background layer (parallax cavern, chasm girders/gears/pipes, outer lava, deep smoke)
   *   2. Environment layer (interior lava trench, metal platforms/grates, walls, furnaces, sconces)
   *   3. Puzzle layer (optical pedestals and node labels)
   *   4. Player layer (shadow and rotated automaton sprite)
   *   5. Particles layer (pooled foundry effects, smoke, embers, additive lighting, vignette)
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
      this._outerLavaRegions = [
        { x: 0, y: 476, w: this.logicalWidth, h: 64 },
        { x: 0, y: 80, w: 66, h: 400 },
        { x: this.logicalWidth - 66, y: 80, w: 66, h: 400 },
      ];
      this._outerLavaTexture = this._buildOuterLavaTexture();
      this._outerLavaShade = this._buildOuterLavaShade();
      this._vignetteCanvas = this._buildVignetteCanvas();
      this._sconceGlow = this._buildSconceGlow();
      this._splitterGlow = {
        active: this._buildSplitterGlow('rgba(125, 211, 252, 0.68)'),
        moving: this._buildSplitterGlow('rgba(255, 215, 120, 0.75)'),
      };
      this._furnaceGlowCache = new Map();
      this._gearGlowCache = new Map();
      this._ringGlowCache = new Map();
      this._channelGradientCache = new Map();
      this._victoryGlowCanvas = this._buildVictoryGlowCanvas();
      this._chasmGearPlacements = [
        { sprite: this.atlas.gears.largeIron, x: 32, y: 184, speed: 0.35 },
        { sprite: this.atlas.gears.medBrass, x: 50, y: 232, speed: -0.5 },
        { sprite: this.atlas.gears.smallIron, x: 26, y: 422, speed: 0.7 },
        { sprite: this.atlas.gears.largeIron, x: 928, y: 204, speed: -0.35 },
        { sprite: this.atlas.gears.medBrass, x: 908, y: 252, speed: 0.5 },
        { sprite: this.atlas.gears.smallIron, x: 930, y: 410, speed: -0.75 },
      ];
      this._deepBackdrop = this._buildDeepBackdrop();
      this._platformCache = null;
      this._elevatedPlatformSprites = [];
      this._cachedElevatedLevelKey = null;
      this._cachedLevelKey = null;
      this._ripplePathMetrics = new WeakMap();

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
     *   particles?: {
     *     embers: Array<object>,
     *     smoke: Array<object>,
     *     moltenSparks?: Array<object>,
     *     lavaBubbles?: Array<object>,
     *     gearSparks?: Array<object>,
     *     rippleParticles?: Array<object>,
     *     interferenceEffects?: Array<object>,
     *     completionEffects?: Array<object>,
     *     celebration?: Array<object>
     *   },
     *   pointer?: { x: number, y: number, down: boolean, inside?: boolean },
     *   elapsedTime: number,
     *   victorySequence?: { active: boolean, elapsed: number, balanceProgress: number, illuminationProgress: number } | null,
     *   levelTransition?: { elapsed: number, duration: number, levelId: string, levelName: string } | null,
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
      if (state.levelTransition) {
        this._drawLevelTransition(ctx, state.levelTransition);
      }
    }

    _drawLevelTransition(ctx, transition) {
      const progress = Math.max(0, Math.min(1, transition.elapsed / transition.duration));
      const pulse = Math.sin(progress * Math.PI);
      if (pulse <= 0.01) return;

      const sweepX = (progress * 1.5 - 0.25) * this.logicalWidth;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = pulse * 0.42;
      const sweep = ctx.createLinearGradient(sweepX - 180, 0, sweepX + 180, 0);
      sweep.addColorStop(0, 'rgba(248, 113, 48, 0)');
      sweep.addColorStop(0.5, 'rgba(255, 207, 123, 0.7)');
      sweep.addColorStop(1, 'rgba(248, 113, 48, 0)');
      ctx.fillStyle = sweep;
      ctx.fillRect(sweepX - 180, 0, 360, this.logicalHeight);

      const titleAlpha = Math.min(1, pulse * 1.4);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = titleAlpha;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 10px ui-monospace, SFMono-Regular, Consolas, monospace';
      ctx.fillText(`CHAMBER ${transition.levelId}`, this.logicalWidth / 2, 286);
      ctx.fillStyle = '#fff7e6';
      ctx.font = '600 20px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(transition.levelName, this.logicalWidth / 2, 314);
      ctx.restore();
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
      this._drawMoltenChannels(
        ctx,
        (state.puzzleState && state.puzzleState.channels) || [],
        elapsed,
        state.puzzleState
      );
      if (state.particles && Array.isArray(state.particles.lavaBubbles)) {
        this._drawLavaBubbles(ctx, state.particles.lavaBubbles);
      }
      this._drawDynamicMachineryWalls(ctx, level, elapsed);
      const puzzleState = state.puzzleState || {};
      const hazards = puzzleState.hazards || {};
      this._drawMovingObstructions(ctx, hazards.movingObstructions || [], elapsed);
      this._drawScheduledHazardIndicators(
        ctx,
        hazards,
        puzzleState.channels || [],
        elapsed
      );
      this._drawNorthFoundryStructures(ctx, level, elapsed);
      this._drawSconces(ctx, level, elapsed, state.victorySequence);
    }

    /**
     * Layer 3: Coupled gear train, puzzle rings, optical pedestals, and wave-splitters.
     */
    renderPuzzleLayer(ctx, state) {
      const puzzleState = state.puzzleState;
      if (!puzzleState) return;
      const elapsed = state.elapsedTime || 0;

      if (puzzleState.gearNetwork) {
        this._drawGearNetwork(
          ctx,
          puzzleState.gearNetwork,
          puzzleState.splitters || [],
          elapsed,
          puzzleState,
          state.victorySequence
        );
      }
      if (Array.isArray(puzzleState.nodes)) {
        this._drawPuzzleNodes(ctx, puzzleState.nodes, elapsed);
      }
      if (Array.isArray(puzzleState.splitters)) {
        this._drawWaveSplitters(ctx, puzzleState.splitters, elapsed);
      }
    }

    /**
     * Layer 4: Player clockwork automaton entity.
     */
    renderPlayerLayer(ctx, state) {
      if (!state.player) return;
      this._drawPlayer(ctx, state.player, state.elapsedTime || 0);
    }

    /**
     * Layer 5: Pooled effects, foreground smoke, floating embers, additive lighting, and vignette.
     */
    renderParticlesLayer(ctx, state) {
      const elapsed = state.elapsedTime || 0;
      const particles = state.particles;

      const calm = Boolean(state.level && state.level.calmMode);
      if (particles) {
        if (Array.isArray(particles.smoke)) {
          this._drawSmoke(ctx, particles.smoke, 'front');
        }
        if (Array.isArray(particles.embers)) {
          this._drawEmbers(ctx, particles.embers, calm);
        }
        if (Array.isArray(particles.moltenSparks)) {
          this._drawSparks(ctx, particles.moltenSparks, '#ff9f1c');
        }
        if (Array.isArray(particles.gearSparks)) {
          this._drawSparks(ctx, particles.gearSparks, '#fde68a');
        }
        if (Array.isArray(particles.rippleParticles)) {
          this._drawRippleParticles(ctx, particles.rippleParticles);
        }
        if (Array.isArray(particles.interferenceEffects)) {
          this._drawInterferenceEffects(ctx, particles.interferenceEffects);
        }
        if (Array.isArray(particles.completionEffects)) {
          this._drawCompletionParticles(ctx, particles.completionEffects);
        }
        if (Array.isArray(particles.celebration)) {
          this._drawVictoryParticles(ctx, particles.celebration);
        }
      }

      this._drawWarmLighting(
        ctx,
        state.level,
        state.player,
        (state.puzzleState && state.puzzleState.channels) || [],
        elapsed,
        state.victorySequence
      );
      if (state.victorySequence) {
        this._drawVictoryLighting(ctx, state.victorySequence, elapsed);
      }
      this._drawVignette(ctx);
    }

    /**
     * Layer 6: Minimal unobtrusive in-canvas contextual prompt and pointer reticle.
     */
    renderHudLayer(ctx, state) {
      const puzzleState = state.puzzleState;
      const tutorialState = state.tutorialState;
      const nearbySplitter = puzzleState && puzzleState.nearbySplitter;
      const nearby = puzzleState && puzzleState.nearbyNode;
      const nearbyChannel = puzzleState && puzzleState.nearbyChannel;

      ctx.save();

      // Contextual tutorial object highlights & directional guide
      if (tutorialState && tutorialState.visible && !tutorialState.finished && !state.paused) {
        this._drawTutorialHighlights(ctx, tutorialState, puzzleState, state.elapsedTime || 0);
      }

      // Contextual [E] badge above nearest interactive splitter, pedestal, or channel
      if (!state.paused && nearbySplitter) {
        const sx = Math.round(nearbySplitter.x);
        const sy = Math.round(nearbySplitter.y - 46);
        ctx.fillStyle = 'rgba(14, 16, 22, 0.92)';
        ctx.fillRect(sx - 34, sy - 10, 68, 18);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(sx - 34, sy - 10, 68, 18);
        ctx.fillStyle = '#e0f2fe';
        ctx.font = 'bold 10px ui-monospace, SFMono-Regular, Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('[E] SHIFT', sx, sy + 3);
      } else if (!state.paused && nearby) {
        const nx = Math.round(nearby.x);
        const ny = Math.round(nearby.y - 38);
        ctx.fillStyle = 'rgba(14, 16, 22, 0.9)';
        ctx.fillRect(nx - 26, ny - 10, 52, 18);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(nx - 26, ny - 10, 52, 18);
        ctx.fillStyle = '#fde68a';
        ctx.font = 'bold 10px ui-monospace, SFMono-Regular, Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('[E] USE', nx, ny + 3);
      } else if (!state.paused && nearbyChannel) {
        const cx = Math.round(nearbyChannel.x + nearbyChannel.width / 2);
        const cy = Math.round(nearbyChannel.y - 16);
        const actionText = nearbyChannel.isWalkable() ? '[E] MELT' : '[E] COOL';
        ctx.fillStyle = 'rgba(14, 16, 22, 0.92)';
        ctx.fillRect(cx - 30, cy - 10, 60, 18);
        ctx.strokeStyle = nearbyChannel.isWalkable() ? '#fb923c' : '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(cx - 30, cy - 10, 60, 18);
        ctx.fillStyle = nearbyChannel.isWalkable() ? '#fed7aa' : '#bae6fd';
        ctx.font = 'bold 10px ui-monospace, SFMono-Regular, Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(actionText, cx, cy + 3);
      }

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

    _drawTutorialHighlights(ctx, tutorialState, puzzleState, elapsed) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 5);
      const bounce = Math.round(Math.sin(elapsed * 4.5) * 3);

      // 1. Movement guide chevrons toward Wave Splitter
      if (tutorialState.guidePoint) {
        const gx = tutorialState.guidePoint.x;
        const gy = tutorialState.guidePoint.y;
        ctx.save();
        for (let i = 0; i < 3; i++) {
          const waveAlpha = 0.35 + 0.65 * Math.max(0, Math.sin(elapsed * 5 - i * 0.9));
          ctx.globalAlpha = waveAlpha;
          ctx.fillStyle = '#7dd3fc';
          const cx = Math.round(gx + i * 16);
          ctx.fillRect(cx, gy - 4, 4, 2);
          ctx.fillRect(cx + 3, gy - 2, 4, 2);
          ctx.fillRect(cx, gy, 4, 2);
        }
        ctx.restore();
      }

      // 2. Highlighted Wave Splitter beacon
      if (tutorialState.highlightSplitterId && puzzleState && Array.isArray(puzzleState.splitters)) {
        const sp = puzzleState.splitters.find((s) => s.id === tutorialState.highlightSplitterId);
        if (sp) {
          const sx = Math.round(sp.x);
          const sy = Math.round(sp.y);
          ctx.save();
          ctx.strokeStyle = '#38bdf8';
          ctx.globalAlpha = 0.45 + pulse * 0.45;
          ctx.lineWidth = 2;
          ctx.strokeRect(sx - 18, sy - 38, 36, 44);

          // Bouncing downward guide pointer well above [E] SHIFT badge
          const ay = sy - 64 + bounce;
          ctx.fillStyle = '#7dd3fc';
          ctx.globalAlpha = 0.9;
          ctx.fillRect(sx - 5, ay - 6, 10, 4);
          ctx.fillRect(sx - 3, ay - 2, 6, 3);
          ctx.fillRect(sx - 1, ay + 1, 2, 3);
          ctx.restore();
        }
      }

      // 3. Highlighted Molten Channel ripple/stabilization focus frame
      if (tutorialState.highlightChannelId && puzzleState && Array.isArray(puzzleState.channels)) {
        const ch = puzzleState.channels.find((c) => c.id === tutorialState.highlightChannelId);
        if (ch) {
          ctx.save();
          ctx.strokeStyle = ch.waveStabilized ? '#34d399' : '#38bdf8';
          ctx.globalAlpha = 0.45 + pulse * 0.45;
          ctx.lineWidth = 2;
          ctx.strokeRect(ch.x - 4, ch.y - 4, ch.width + 8, ch.height + 8);
          ctx.restore();
        }
      }
    }

    _buildOuterLavaTexture() {
      const tile = this.atlas.lavaTile;
      const canvas = global.document.createElement('canvas');
      canvas.width = this.logicalWidth + tile.width;
      canvas.height = this.logicalHeight + tile.height;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      for (let y = 0; y < canvas.height; y += tile.height) {
        for (let x = 0; x < canvas.width; x += tile.width) {
          ctx.drawImage(tile, x, y);
        }
      }
      return canvas;
    }

    _buildOuterLavaShade() {
      const canvas = global.document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 18;
      const ctx = canvas.getContext('2d');
      const shade = ctx.createLinearGradient(0, 0, 0, canvas.height);
      shade.addColorStop(0, 'rgba(8, 5, 6, 0.72)');
      shade.addColorStop(1, 'rgba(8, 5, 6, 0)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return canvas;
    }

    _buildVignetteCanvas() {
      const canvas = global.document.createElement('canvas');
      canvas.width = this.logicalWidth;
      canvas.height = this.logicalHeight;
      const ctx = canvas.getContext('2d');
      const vignette = ctx.createRadialGradient(
        this.logicalWidth / 2,
        this.logicalHeight / 2,
        this.logicalHeight * 0.38,
        this.logicalWidth / 2,
        this.logicalHeight / 2,
        this.logicalWidth * 0.65
      );
      vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vignette.addColorStop(1, 'rgba(5, 3, 4, 0.55)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return canvas;
    }

    _buildSconceGlow() {
      const canvas = global.document.createElement('canvas');
      canvas.width = 68;
      canvas.height = 68;
      const ctx = canvas.getContext('2d');
      const glow = ctx.createRadialGradient(34, 34, 1, 34, 34, 34);
      glow.addColorStop(0, 'rgba(255, 195, 86, 0.62)');
      glow.addColorStop(1, 'rgba(255, 108, 24, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return canvas;
    }

    _buildSplitterGlow(innerColor) {
      const canvas = global.document.createElement('canvas');
      canvas.width = 30;
      canvas.height = 30;
      const ctx = canvas.getContext('2d');
      const glow = ctx.createRadialGradient(15, 15, 1, 15, 15, 15);
      glow.addColorStop(0, innerColor);
      glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return canvas;
    }

    _buildVictoryGlowCanvas() {
      const canvas = global.document.createElement('canvas');
      canvas.width = this.logicalWidth;
      canvas.height = this.logicalHeight;
      const ctx = canvas.getContext('2d');
      const glow = ctx.createRadialGradient(480, 244, 36, 480, 244, 510);
      glow.addColorStop(0, 'rgba(255, 244, 204, 0.32)');
      glow.addColorStop(0.52, 'rgba(52, 211, 153, 0.12)');
      glow.addColorStop(1, 'rgba(52, 211, 153, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return canvas;
    }

    _getGearGlow(radius) {
      let canvas = this._gearGlowCache.get(radius);
      if (canvas) return canvas;
      const size = Math.ceil(radius * 3);
      canvas = global.document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      const glow = ctx.createRadialGradient(
        size / 2,
        size / 2,
        radius * 0.28,
        size / 2,
        size / 2,
        radius * 1.45
      );
      glow.addColorStop(0, 'rgba(255, 202, 112, 0.42)');
      glow.addColorStop(1, 'rgba(255, 153, 54, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, size, size);
      this._gearGlowCache.set(radius, canvas);
      return canvas;
    }

    _getRingGlow(radius, synchronized) {
      const key = `${radius}:${synchronized ? 'synced' : 'rotating'}`;
      let canvas = this._ringGlowCache.get(key);
      if (canvas) return canvas;
      const size = Math.ceil(radius * 2.8);
      canvas = global.document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      const glow = ctx.createRadialGradient(
        size / 2,
        size / 2,
        radius * 0.55,
        size / 2,
        size / 2,
        radius * 1.35
      );
      glow.addColorStop(
        0,
        synchronized ? 'rgba(52, 211, 153, 0.14)' : 'rgba(56, 189, 248, 0.12)'
      );
      glow.addColorStop(1, 'rgba(52, 211, 153, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, size, size);
      this._ringGlowCache.set(key, canvas);
      return canvas;
    }

    _getChannelGradient(height) {
      let canvas = this._channelGradientCache.get(height);
      if (canvas) return canvas;
      canvas = global.document.createElement('canvas');
      canvas.width = 1;
      canvas.height = Math.max(1, Math.ceil(height));
      const ctx = canvas.getContext('2d');
      const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
      gradient.addColorStop(0, '#fff3bf');
      gradient.addColorStop(0.22, '#ffd43b');
      gradient.addColorStop(0.55, '#ff7b00');
      gradient.addColorStop(1, '#7c1d07');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      this._channelGradientCache.set(height, canvas);
      return canvas;
    }

    _getFurnaceGlow(width, height) {
      const key = `${width}x${height}`;
      let canvas = this._furnaceGlowCache.get(key);
      if (canvas) return canvas;

      canvas = global.document.createElement('canvas');
      canvas.width = Math.ceil(width * 2.3);
      canvas.height = Math.ceil(height * 2.1);
      const ctx = canvas.getContext('2d');
      const centerX = width * 1.15;
      const glow = ctx.createRadialGradient(
        centerX,
        height + 4,
        2,
        centerX,
        height * 0.65 + 4,
        width * 1.15
      );
      glow.addColorStop(0, 'rgba(255, 195, 86, 0.62)');
      glow.addColorStop(0.35, 'rgba(249, 92, 24, 0.28)');
      glow.addColorStop(1, 'rgba(249, 92, 24, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      this._furnaceGlowCache.set(key, canvas);
      return canvas;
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
      for (const gx of CHASM_SIDE_COLUMNS) {
        ctx.fillRect(gx, 0, 10, this.logicalHeight);
      }
      for (let x = 80; x <= 880; x += 120) {
        ctx.fillStyle = '#141822';
        ctx.fillRect(x - 8, 476, 16, 68);
        ctx.fillStyle = '#252c3b';
        ctx.fillRect(x - 8, 476, 4, 68);
      }

      for (const g of this._chasmGearPlacements) {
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
      const scrollX = (elapsed * 22) % tile.width;
      const scrollY = Math.sin(elapsed * 0.7) * 4;
      const sourceX = (tile.width - scrollX) % tile.width;
      const sourceY = (tile.height - scrollY) % tile.height;

      for (const region of this._outerLavaRegions) {
        ctx.drawImage(
          this._outerLavaTexture,
          sourceX,
          sourceY,
          region.w,
          region.h,
          region.x,
          region.y,
          region.w,
          region.h
        );
        ctx.drawImage(this._outerLavaShade, region.x, region.y, region.w, 18);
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
      this._buildElevatedPlatformSprites(level);
    }

    _drawInteriorLavaGlowAndStream(ctx, level, elapsed) {
      const tile = this.atlas.lavaTile;
      const scrollX = (elapsed * 26) % tile.width;
      const fallY = (elapsed * 54) % tile.height;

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
      if (this._cachedElevatedLevelKey === level.id) {
        for (const sprite of this._elevatedPlatformSprites) {
          ctx.drawImage(sprite.canvas, sprite.x, sprite.y);
        }
        return;
      }

      for (const platform of level.platforms || []) {
        if (platform.oneWay) this._drawElevatedPlatform(ctx, platform);
      }
    }

    _buildElevatedPlatformSprites(level) {
      this._elevatedPlatformSprites = [];
      for (const platform of level.platforms || []) {
        if (!platform.oneWay) continue;
        const canvas = global.document.createElement('canvas');
        canvas.width = Math.ceil(platform.width);
        canvas.height = Math.ceil(platform.height + 12);
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.translate(-platform.x, -platform.y);
        this._drawElevatedPlatform(ctx, platform);
        this._elevatedPlatformSprites.push({
          canvas,
          x: platform.x,
          y: platform.y,
        });
      }
      this._cachedElevatedLevelKey = level.id;
    }

    _drawElevatedPlatform(ctx, p) {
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

    _drawMovingObstructions(ctx, obstructions, elapsed) {
      for (const obstruction of obstructions) {
        const pulse = 0.55 + 0.45 * Math.sin(elapsed * 8 + (obstruction.offset || 0));
        const centerX = obstruction.x + obstruction.width / 2;
        const centerY = obstruction.y + obstruction.height / 2;

        ctx.save();
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.45)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        if (obstruction.axis === 'x') {
          ctx.moveTo(obstruction.min + obstruction.width / 2, centerY);
          ctx.lineTo(obstruction.max + obstruction.width / 2, centerY);
        } else {
          ctx.moveTo(centerX, obstruction.min + obstruction.height / 2);
          ctx.lineTo(centerX, obstruction.max + obstruction.height / 2);
        }
        ctx.stroke();

        ctx.fillStyle = 'rgba(4, 7, 12, 0.75)';
        ctx.fillRect(obstruction.x + 3, obstruction.y + 4, obstruction.width, obstruction.height);
        ctx.fillStyle = '#303949';
        ctx.fillRect(obstruction.x, obstruction.y, obstruction.width, obstruction.height);
        ctx.fillStyle = '#59677b';
        ctx.fillRect(obstruction.x + 2, obstruction.y + 2, obstruction.width - 4, 4);
        ctx.fillStyle = '#161b25';
        ctx.fillRect(obstruction.x + 4, obstruction.y + 8, obstruction.width - 8, obstruction.height - 11);

        ctx.translate(centerX, centerY + 2);
        ctx.rotate(elapsed * 3 * obstruction.direction);
        ctx.strokeStyle = '#c98a42';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, Math.min(obstruction.width, obstruction.height) * 0.25, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-5, 0);
        ctx.lineTo(5, 0);
        ctx.moveTo(0, -5);
        ctx.lineTo(0, 5);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(obstruction.x + 4, obstruction.y - 2, 3, 0, Math.PI * 2);
        ctx.arc(obstruction.x + obstruction.width - 4, obstruction.y - 2, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawScheduledHazardIndicators(ctx, hazards, channels, elapsed) {
      for (const state of hazards.rippleDirectionShifts || []) {
        this._drawScheduledHazardIndicator(
          ctx,
          state,
          channels,
          elapsed,
          'RIPPLE REVERSAL'
        );
      }
      for (const state of hazards.unstableChannels || []) {
        this._drawScheduledHazardIndicator(
          ctx,
          state,
          channels,
          elapsed,
          'SLAG INSTABILITY'
        );
      }

      const window = hazards.adjustmentWindow;
      if (window && window.warning) {
        const pulse = 0.65 + 0.35 * Math.sin(elapsed * 12);
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(472, 96, 16, 5);
        ctx.fillRect(478, 91, 4, 5);
        ctx.restore();
      }
    }

    _drawScheduledHazardIndicator(ctx, state, channels, elapsed, hazardLabel) {
      if (!state.warning && !state.active) return;
      let channel = null;
      for (const candidate of channels) {
        if (candidate.id === state.channelId) {
          channel = candidate;
          break;
        }
      }
      if (!channel) return;

      const x = channel.x + channel.width / 2;
      const y = channel.y - 17;
      const pulse = 0.65 + 0.35 * Math.sin(elapsed * 10);
      const color = state.active ? '#ef4444' : '#fbbf24';
      const countdown = Math.max(0, Math.ceil(state.secondsRemaining));
      const label = state.active ? hazardLabel : `${hazardLabel} IN ${countdown}s`;

      ctx.save();
      ctx.globalAlpha = state.active ? pulse : 0.9;
      ctx.fillStyle = 'rgba(12, 14, 20, 0.92)';
      ctx.fillRect(x - 54, y - 10, 108, 13);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.strokeRect(x - 54, y - 10, 108, 13);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x - 47, y - 3.5, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = 'bold 7px ui-monospace, SFMono-Regular, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(label, x + 3, y - 1);
      ctx.restore();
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

      for (const vx of NORTH_FOUNDRY_VALVES) {
        this._drawValveWheel(ctx, vx, 54, elapsed * 0.4);
      }
    }

    _drawFurnaceFlames(ctx, x, y, w, h, elapsed) {
      const flicker = Math.sin(elapsed * 6.5 + x) * 2;
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.8 + x * 0.1);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.25 + pulse * 0.12;
      ctx.drawImage(
        this._getFurnaceGlow(w, h),
        x - w * 0.65,
        y - 4,
        w * 2.3,
        h * 2.1
      );
      ctx.restore();

      ctx.fillStyle = '#9a1c08';
      ctx.fillRect(x, y + 6, w, h - 6);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(x + 4, y + 10, w - 8, h - 10);

      const flameGradient = ctx.createLinearGradient(0, y + h, 0, y + 6);
      flameGradient.addColorStop(0, '#fff3bf');
      flameGradient.addColorStop(0.24, '#ffd447');
      flameGradient.addColorStop(0.68, '#fb923c');
      flameGradient.addColorStop(1, 'rgba(220, 38, 12, 0)');
      ctx.fillStyle = flameGradient;
      for (let flame = 0; flame < 3; flame++) {
        const centerX = x + w * (0.25 + flame * 0.25);
        const sway = Math.sin(elapsed * 5 + flame * 2.3 + x * 0.05) * 3;
        const flameHeight = h * (0.48 + 0.13 * Math.sin(elapsed * 4.2 + flame));
        ctx.beginPath();
        ctx.moveTo(centerX - 7, y + h - 5);
        ctx.bezierCurveTo(
          centerX - 10 + sway,
          y + h - flameHeight * 0.48,
          centerX + 8 - sway,
          y + h - flameHeight * 0.72,
          centerX + sway,
          y + h - flameHeight
        );
        ctx.bezierCurveTo(
          centerX + 12 + sway,
          y + h - flameHeight * 0.45,
          centerX + 8,
          y + h - 7,
          centerX + 7,
          y + h - 5
        );
        ctx.closePath();
        ctx.fill();
      }

      for (let fx = x + 4; fx < x + w - 6; fx += 6) {
        const fh = 10 + Math.sin(elapsed * 7.5 + fx * 0.4) * 5 + flicker;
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

    _drawSconces(ctx, level, elapsed, victorySequence) {
      const sconces = (level.environment && level.environment.sconces) || [];
      for (const s of sconces) {
        const flicker =
          victorySequence && victorySequence.active
            ? 0.9 + 0.06 * Math.sin(elapsed * 2 + s.x)
            : 0.76 +
              0.12 * Math.sin(elapsed * 4.1 + s.x) +
              0.07 * Math.sin(elapsed * 8.3 + s.y);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.2 + flicker * 0.16;
        ctx.drawImage(this._sconceGlow, s.x - 34, s.y - 34);
        ctx.restore();

        ctx.fillStyle = '#1a1e28';
        ctx.fillRect(s.x - 5, s.y - 5, 10, 10);
        ctx.fillStyle = COLORS.brassMid;
        ctx.fillRect(s.x - 4, s.y - 4, 8, 8);
        ctx.globalAlpha = flicker;
        ctx.fillStyle = '#ff9100';
        ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
        ctx.fillStyle = victorySequence ? '#fff2b2' : '#fef08a';
        ctx.fillRect(s.x - 1, s.y - 2 - Math.sin(elapsed * 5 + s.x) * 1.2, 2, 2);
        ctx.globalAlpha = 1;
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

    _drawPlayer(ctx, player, elapsed) {
      const animSet = this.atlas.explorer[player.state] || this.atlas.explorer.idle;
      const sprite = animSet[player.animFrame % animSet.length] || animSet[0];
      const walking = player.state === 'walk';
      const jumping = player.state === 'jump';
      const falling = player.state === 'fall';
      const speed = player.moveSpeed > 0 ? Math.min(1, Math.abs(player.vx) / player.moveSpeed) : 0;
      const stridePhase = elapsed * (9 + speed * 5);
      const bob = walking
        ? Math.abs(Math.sin(stridePhase)) * 1.15
        : player.grounded
          ? Math.sin(elapsed * 2.4) * 0.45
          : Math.sin(elapsed * 5) * 0.55;
      const bodyTilt = walking
        ? Math.sin(stridePhase) * 0.035 * speed
        : jumping
          ? -0.035
          : falling
            ? 0.035
            : 0;

      ctx.save();
      ctx.translate(player.x, player.y);

      const airHeight = Math.min(1, Math.abs(player.vy || 0) / 540);
      const shadowScale = player.grounded ? 1 : 1 - airHeight * 0.28;
      ctx.fillStyle = 'rgba(5, 6, 9, 0.42)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 12 * shadowScale, 3 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(0, -bob);
      ctx.scale(player.facing < 0 ? -1 : 1, 1);
      ctx.rotate(bodyTilt);
      ctx.scale(jumping ? 0.96 : falling ? 1.025 : 1, jumping ? 1.045 : falling ? 0.975 : 1);
      ctx.drawImage(sprite, -18, -42);

      if (player.isInteracting && player.interactDuration > 0) {
        const progress = 1 - player.interactTimer / player.interactDuration;
        const pulse = Math.sin(Math.max(0, Math.min(1, progress)) * Math.PI);
        ctx.globalAlpha = Math.max(0, pulse * 0.8);
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 1.5;
        const radius = 10 + progress * 18;
        ctx.beginPath();
        ctx.arc(0, -22, radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (player.hazardFlashTimer > 0) {
        const pulse = 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(elapsed * 22));
        ctx.globalAlpha = pulse;
        ctx.strokeStyle = '#ff5722';
        ctx.lineWidth = 2;
        ctx.strokeRect(-14, -40, 28, 38);
      }

      ctx.restore();
      ctx.restore();
    }

    /**
     * Renders reusable MoltenChannel instances with glowing orange/yellow gradients,
     * flowing molten textures, surface ripples, bubbles, and cooling slag crust states.
     */
    _drawMoltenChannels(ctx, channels, elapsed, puzzleState) {
      const tile = this.atlas.lavaTile;

      for (const ch of channels) {
        const { x, y, width, height } = ch;
        const walkable = ch.isWalkable();
        const visualCrust = ch.getVisualCrustProgress
          ? ch.getVisualCrustProgress()
          : ch.crustProgress;
        const warningBlink =
          ch.warningState === 'critical'
            ? Math.sin(elapsed * 16) > 0
            : ch.warningState === 'warning'
              ? Math.sin(elapsed * 8) > 0
              : false;

        // Recessed dark iron sluice trough & rim brackets
        ctx.fillStyle = '#0e0a0c';
        ctx.fillRect(x - 3, y - 2, width + 6, height + 5);
        ctx.fillStyle =
          ch.penaltyFlashTimer > 0 || (warningBlink && ch.warningState === 'critical')
            ? '#ef4444'
            : warningBlink
              ? '#f59e0b'
              : '#252c3b';
        ctx.fillRect(x - 3, y - 2, 4, height + 4);
        ctx.fillRect(x + width - 1, y - 2, 4, height + 4);
        ctx.fillStyle = ch.isStabilized()
          ? '#34d399'
          : walkable
            ? '#38bdf8'
            : ch.seized
              ? '#dc2626'
              : '#f59e0b';
        ctx.fillRect(x - 2, y - 2, 2, 4);
        ctx.fillRect(x + width, y - 2, 2, 4);

        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, width, height);
        ctx.clip();

        // 1. Glowing orange & yellow base gradient
        ctx.drawImage(this._getChannelGradient(height), x, y, width, height);

        // 2. Animated flowing molten material texture
        const flowShift = ch.flowOffset;
        ctx.globalAlpha = 0.65;
        for (let tx = x - tile.width + flowShift; tx < x + width + tile.width; tx += tile.width) {
          ctx.drawImage(tile, tx, y);
        }

        // Flowing incandescent yellow-orange ribbons
        ctx.globalAlpha = 0.85 * ch.temperature;
        const ribbonY = y + Math.floor(height * 0.45);
        for (let rx = -24; rx < width + 24; rx += 28) {
          const sx = x + ((rx + ch.flowOffset * 1.3 + 256) % (width + 48)) - 24;
          ctx.fillStyle = '#ffd43b';
          ctx.fillRect(sx, ribbonY, 14, 2);
          ctx.fillStyle = '#fff3bf';
          ctx.fillRect(sx + 4, ribbonY - 1, 6, 2);
        }

        ctx.globalAlpha = 0.22 * ch.temperature;
        ctx.lineWidth = 1.25;
        for (let lane = 0; lane < 2; lane++) {
          ctx.beginPath();
          for (let sampleX = 0; sampleX <= width; sampleX += 12) {
            const waveY =
              y +
              height * (lane === 0 ? 0.28 : 0.72) +
              Math.sin((sampleX + ch.flowOffset) * 0.035 + elapsed * 2.4 + lane) * 1.6;
            if (sampleX === 0) ctx.moveTo(x + sampleX, waveY);
            else ctx.lineTo(x + sampleX, waveY);
          }
          ctx.strokeStyle = lane === 0 ? '#fff2b2' : '#ff8f3d';
          ctx.stroke();
        }

        // 3. Active two-source ripple propagation, resultant interference & cancellation points
        if (visualCrust < 0.92 && !ch.seized) {
          const samples = ch.waveformSamples || [];
          const visAlpha = Math.max(0.25, 1 - visualCrust);

          if (samples.length > 1) {
            // Smooth guide waves and a brighter resultant trace make cancellation readable.
            ctx.globalAlpha = visAlpha * 0.55;
            for (let sourceIndex = 0; sourceIndex < 2; sourceIndex++) {
              const sourceKey = sourceIndex === 0 ? 'y1' : 'y2';
              ctx.beginPath();
              for (let i = 0; i < samples.length; i++) {
                const sample = samples[i];
                const sx = x + sample.u * (width - 2);
                const sy = y + 5 + sample[sourceKey] * 2.2;
                if (i === 0) ctx.moveTo(sx, sy);
                else ctx.lineTo(sx, sy);
              }
              ctx.strokeStyle = sourceIndex === 0 ? '#fbbf24' : '#38bdf8';
              ctx.lineWidth = 1;
              ctx.stroke();
            }

            ctx.globalAlpha = visAlpha * 0.95;
            ctx.beginPath();
            for (let i = 0; i < samples.length; i++) {
              const sample = samples[i];
              const sx = x + sample.u * (width - 3);
              const sy = y + 5 + sample.ySum * 2.0;
              if (i === 0) ctx.moveTo(sx, sy);
              else ctx.lineTo(sx, sy);
            }
            ctx.strokeStyle = ch.waveStabilized ? '#6ee7b7' : '#fff3bf';
            ctx.lineWidth = ch.waveStabilized ? 1.8 : 1.35;
            ctx.stroke();
          }

          // Propagating ripples from Source A (gold) and Source B (cyan)
          for (const r of ch.ripples) {
            const rx = x + r.x;
            const ry = y + 8;
            const radius = Math.max(2, r.t * r.maxRadius);
            const color = r.source === 'B' ? '#7dd3fc' : '#fff3bf';
            ctx.globalAlpha = (1 - r.t) * visAlpha * 0.62;
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.ellipse(rx, ry, radius, 2 + radius * 0.12, 0, Math.PI, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = (1 - r.t) * visAlpha * 0.25;
            ctx.lineWidth = 2.8;
            ctx.stroke();
          }

          for (const b of ch.bubbles) {
            const swell = Math.sin(b.phase);
            if (swell <= 0.2) continue;
            const bx = Math.round(x + b.x);
            const by = Math.round(y + b.yOffset - swell * 2);
            ctx.globalAlpha = swell * visAlpha;
            ctx.fillStyle = '#fff3bf';
            ctx.fillRect(bx, by, swell > 0.7 ? 4 : 2, 2);
          }
        }

        // 4. Gradual cooling slag crust plates & glowing fissure cracks
        if (visualCrust > 0.02) {
          const halfCover = Math.round((width * 0.5) * visualCrust);
          const reheating = ch.state === 'reheating';
          const isHazardCrust = ch.coolingHazard && !ch.waveStabilized;
          const crackPulse = ch.seized
            ? 0.12
            : isHazardCrust && ch.warningState === 'critical'
              ? 0.45 + 0.55 * Math.sin(elapsed * 16)
              : reheating
                ? 0.55 + 0.45 * Math.sin(elapsed * 14)
                : 0.28;

          ctx.globalAlpha = Math.min(1, 0.42 + visualCrust * 0.58);

          // Left & right solidifying slag crust plates
          ctx.fillStyle = ch.seized ? '#141114' : '#1b1619';
          ctx.fillRect(x, y, halfCover, height);
          ctx.fillRect(x + width - halfCover, y, halfCover, height);

          // Crust surface bevel & rocky basalt texture
          ctx.fillStyle = ch.seized ? '#292226' : '#332b2f';
          ctx.fillRect(x, y + 1, halfCover, 4);
          ctx.fillRect(x + width - halfCover, y + 1, halfCover, 4);
          ctx.fillStyle = ch.isStabilized()
            ? '#527a6c'
            : walkable
              ? '#64585f'
              : '#4a3d42';
          ctx.fillRect(x, y, halfCover, 2);
          ctx.fillRect(x + width - halfCover, y, halfCover, 2);

          // Glowing magma fissures across cooling/solidifying crust
          ctx.globalAlpha = crackPulse;
          ctx.fillStyle = isHazardCrust
            ? ch.warningState === 'critical'
              ? '#f87171'
              : '#fb923c'
            : reheating
              ? '#fde047'
              : '#ea580c';
          for (let fx = x + 8; fx < x + width - 8; fx += 18) {
            if (fx < x + halfCover || fx > x + width - halfCover) {
              ctx.fillRect(fx, y + 4, 2, Math.max(4, height - 10));
              ctx.fillRect(fx - 2, y + Math.floor(height * 0.45), 6, 2);
            }
          }

          if (visualCrust >= 0.95) {
            ctx.globalAlpha = crackPulse;
            ctx.fillStyle = ch.isStabilized() ? '#34d399' : '#c2410c';
            ctx.fillRect(x + Math.floor(width / 2) - 1, y + 2, 2, height - 4);
          }
        }

        ctx.restore();

        // Cancellation node markers & stabilization lock feedback
        if (!ch.seized) {
          const cancelPts = ch.cancellationPoints || [];
          for (const pt of cancelPts) {
            const nx = Math.round(x + pt.u * width);
            const ny = Math.round(y + 2);
            const strongCancel = pt.residualAmplitude <= 0.28;
            const markerPulse = 0.68 + 0.32 * Math.sin(elapsed * 4 + pt.u * 12);
            ctx.globalAlpha = markerPulse;
            ctx.fillStyle = strongCancel ? '#34d399' : '#38bdf8';
            ctx.fillRect(nx - 2, ny - 2, 4, 4);
            ctx.fillStyle = '#e0f2fe';
            ctx.fillRect(nx - 1, ny - 1, 2, 2);
          }
          ctx.globalAlpha = 1;
        }

        // Cooling hazard progression bar & warning indicators
        const midX = x + Math.floor(width / 2);
        if (ch.coolingHazard && !ch.isStabilized()) {
          const barW = Math.min(width - 4, 68);
          const barX = midX - Math.floor(barW / 2);
          const barY = y - 8;
          ctx.fillStyle = 'rgba(10, 8, 10, 0.9)';
          ctx.fillRect(barX - 1, barY - 1, barW + 2, 6);
          ctx.fillStyle =
            ch.seized || ch.warningState === 'critical'
              ? '#ef4444'
              : ch.warningState === 'warning'
                ? '#f59e0b'
                : '#fb923c';
          ctx.fillRect(barX, barY, Math.round(barW * ch.coolingProgress), 4);

          if (ch.reliefFlashTimer > 0) {
            ctx.fillStyle = '#bae6fd';
            ctx.font = 'bold 9px ui-monospace, SFMono-Regular, Consolas, monospace';
            ctx.textAlign = 'center';
            ctx.fillText('SYNC RELIEF!', midX, barY - 4);
          } else if (ch.penaltyFlashTimer > 0) {
            ctx.fillStyle = '#fecaca';
            ctx.font = 'bold 9px ui-monospace, SFMono-Regular, Consolas, monospace';
            ctx.textAlign = 'center';
            ctx.fillText('SURGE!', midX, barY - 4);
          } else if (ch.seized) {
            ctx.fillStyle = '#fca5a5';
            ctx.font = 'bold 9px ui-monospace, SFMono-Regular, Consolas, monospace';
            ctx.textAlign = 'center';
            ctx.fillText('SEIZED', midX, barY - 4);
          } else if (warningBlink) {
            ctx.fillStyle = ch.warningState === 'critical' ? '#fca5a5' : '#fde68a';
            ctx.font = 'bold 9px ui-monospace, SFMono-Regular, Consolas, monospace';
            ctx.textAlign = 'center';
            const rem = ch.getCoolingTimeRemaining();
            const warnTxt =
              ch.warningState === 'critical'
                ? `! CRITICAL ${rem !== null ? Math.ceil(rem) + 's' : ''}`
                : `! COOLING ${rem !== null ? Math.ceil(rem) + 's' : ''}`;
            ctx.fillText(warnTxt, midX, barY - 4);
          }
        } else if (
          ch.isStabilized() &&
          puzzleState &&
          typeof puzzleState.syncHoldTimer === 'number' &&
          puzzleState.timingConfig &&
          puzzleState.timingConfig.syncHoldDuration > 0
        ) {
          const holdRatio = Math.max(
            0,
            Math.min(1, puzzleState.syncHoldTimer / puzzleState.timingConfig.syncHoldDuration)
          );
          const barW = Math.min(width - 4, 68);
          const barX = midX - Math.floor(barW / 2);
          const barY = y - 8;
          ctx.fillStyle = 'rgba(10, 14, 18, 0.9)';
          ctx.fillRect(barX - 1, barY - 1, barW + 2, 6);
          ctx.fillStyle = puzzleState.syncHoldTimer <= 4.0 ? '#fbbf24' : '#38bdf8';
          ctx.fillRect(barX, barY, Math.round(barW * holdRatio), 4);
        }

        // Walkable crust / stabilized rim highlight & status readout
        if (ch.isStabilized()) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.28 + 0.14 * (0.5 + 0.5 * Math.sin(elapsed * 3.2));
          ctx.strokeStyle = '#6ee7b7';
          ctx.lineWidth = 2;
          ctx.strokeRect(x - 1, y - 1, width + 2, height + 2);
          ctx.restore();

          ctx.fillStyle = '#34d399';
          ctx.fillRect(x + 2, y, width - 4, 2);
          ctx.fillStyle = 'rgba(12, 16, 22, 0.86)';
          ctx.fillRect(midX - 22, y + height + 3, 44, 11);
          ctx.fillStyle = '#6ee7b7';
          ctx.font = 'bold 8px ui-monospace, SFMono-Regular, Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText('STABLE', midX, y + height + 11);
        } else {
          if (walkable) {
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(x + 2, y, width - 4, 1);
          }
          if (ch.isTarget && ch.interference) {
            const res = ch.interference.resultingAmplitude.toFixed(1);
            const tag = ch.seized
              ? 'FROZEN'
              : ch.interference.opposing
                ? `R:${res}`
                : 'SYNC';
            ctx.fillStyle = 'rgba(12, 14, 20, 0.84)';
            ctx.fillRect(midX - 20, y + height + 3, 40, 11);
            ctx.fillStyle = ch.seized
              ? '#f87171'
              : ch.interference.opposing
                ? '#7dd3fc'
                : '#fbbf24';
            ctx.font = 'bold 8px ui-monospace, SFMono-Regular, Consolas, monospace';
            ctx.textAlign = 'center';
            ctx.fillText(tag, midX, y + height + 11);
          }
        }
      }
    }

    /**
     * Renders mechanical wave-splitter rails, predefined position detents,
     * smoothly sliding carriages, and active position/phase indicators.
     */
    _drawWaveSplitters(ctx, splitters, elapsed) {
      for (const s of splitters) {
        const positions = s.positions || [];
        if (positions.length === 0) continue;

        let minX = positions[0].x;
        let maxX = positions[0].x;
        const railY = positions[0].y;
        for (const p of positions) {
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
        }

        // 1. Horizontal steel track rail & end stops
        ctx.fillStyle = '#11151d';
        ctx.fillRect(minX - 10, railY - 3, maxX - minX + 20, 6);
        ctx.fillStyle = '#333d52';
        ctx.fillRect(minX - 8, railY - 2, maxX - minX + 16, 2);
        ctx.fillStyle = COLORS.brassDark;
        ctx.fillRect(minX - 10, railY - 5, 4, 8);
        ctx.fillRect(maxX + 6, railY - 5, 4, 8);

        // 2. Predefined detent notch markers
        for (let i = 0; i < positions.length; i++) {
          const p = positions[i];
          const isActive = i === s.currentIndex;
          ctx.fillStyle = '#141821';
          ctx.fillRect(p.x - 3, p.y - 6, 6, 8);
          ctx.fillStyle = isActive ? '#38bdf8' : '#7c5329';
          ctx.fillRect(p.x - 2, p.y - 5, 4, 4);
        }

        // 3. Sliding mechanical splitter carriage
        const cx = s.x;
        const cy = s.y;
        const slot = positions[s.currentIndex] || positions[0];
        const glowPulse = 0.55 + 0.45 * Math.sin(elapsed * 4 + s.phaseOffset);

        if (s.isMoving) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.3 + 0.12 * Math.sin(elapsed * 12 + s.phaseOffset);
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 9;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(s.x, s.y - 28);
          ctx.lineTo(s.targetX, s.targetY - 28);
          ctx.stroke();
          ctx.restore();
        }

        ctx.save();
        ctx.translate(cx, cy);

        // Base clamp & iron chassis
        ctx.fillStyle = '#10131a';
        ctx.fillRect(-11, -7, 22, 8);
        ctx.fillStyle = '#252e3d';
        ctx.fillRect(-9, -24, 18, 18);
        ctx.fillStyle = '#3c4961';
        ctx.fillRect(-8, -23, 16, 3);

        // Brass collar & rotating gear drive
        ctx.fillStyle = COLORS.brassMid;
        ctx.fillRect(-10, -14, 20, 4);
        ctx.save();
        ctx.translate(0, -12);
        ctx.rotate(s.gearAngle || 0);
        ctx.fillStyle = COLORS.brassLight;
        ctx.fillRect(-4, -1, 8, 2);
        ctx.fillRect(-1, -4, 2, 8);
        ctx.restore();

        // Tuning fork emitter prongs & glowing phase crystal
        ctx.fillStyle = '#1d2432';
        ctx.fillRect(-7, -32, 3, 9);
        ctx.fillRect(4, -32, 3, 9);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.18 + glowPulse * 0.16;
        ctx.drawImage(this._splitterGlow[s.isMoving ? 'moving' : 'active'], -15, -42);
        ctx.restore();
        ctx.fillStyle = s.isMoving ? '#fde047' : '#38bdf8';
        ctx.globalAlpha = glowPulse;
        ctx.fillRect(-3, -30, 6, 6);
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(-1, -28, 2, 2);

        // Interaction pulse feedback ring
        if (s.interactPulse > 0) {
          const pNorm = 1 - s.interactPulse / 0.45;
          ctx.globalAlpha = Math.max(0, 1 - pNorm);
          ctx.strokeStyle = '#7dd3fc';
          ctx.lineWidth = 2;
          const r = 14 + Math.round(pNorm * 14);
          ctx.strokeRect(-r, -18 - r, r * 2, r * 2);
          ctx.globalAlpha = 1;
        }

        // Visual position & ripple-direction indicator tag
        const dirArrow = slot.rippleDir > 0 ? '>' : slot.rippleDir < 0 ? '<' : '=';
        const posLabel = s.channelId
          ? `${s.currentIndex + 1}/${positions.length} ${dirArrow}`
          : `${slot.label || s.currentIndex + 1} <>`;
        ctx.fillStyle = 'rgba(12, 14, 20, 0.88)';
        ctx.fillRect(-20, 5, 40, 12);
        ctx.strokeStyle = s.isMoving ? '#fbbf24' : '#4a5568';
        ctx.lineWidth = 1;
        ctx.strokeRect(-20, 5, 40, 12);
        ctx.fillStyle = s.isMoving ? '#fde68a' : '#bae6fd';
        ctx.font = 'bold 9px ui-monospace, SFMono-Regular, Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(posLabel, 0, 14);

        ctx.restore();
      }
    }

    /**
     * Renders interconnected PuzzleRings, coupled rotating MechanicalGears of varying sizes,
     * splitter drive linkages, and synchronization indicators.
     */
    _drawGearNetwork(ctx, gearNetwork, splitters, elapsed, puzzleState, victorySequence) {
      const rings = gearNetwork.rings || [];
      const gears = gearNetwork.gears || [];
      if (rings.length === 0 && gears.length === 0) return;
      const balanceProgress = victorySequence
        ? Math.max(0, Math.min(1, victorySequence.balanceProgress))
        : 0;
      const balanceEase = balanceProgress * balanceProgress * (3 - 2 * balanceProgress);
      const balanceWobble = victorySequence
        ? Math.sin(victorySequence.elapsed * 14) * (1 - balanceProgress)
        : 0;

      // 1. Horizontal mounting beam dynamically sized to active rings & gears
      let minBeamX = this.logicalWidth;
      let maxBeamX = 0;
      for (const r of rings) {
        minBeamX = Math.min(minBeamX, r.x - r.radius);
        maxBeamX = Math.max(maxBeamX, r.x + r.radius);
      }
      for (const g of gears) {
        minBeamX = Math.min(minBeamX, g.x - g.radius);
        maxBeamX = Math.max(maxBeamX, g.x + g.radius);
      }
      const beamX = Math.round(minBeamX - 8);
      const beamW = Math.max(40, Math.round(maxBeamX - minBeamX + 16));

      ctx.save();
      ctx.fillStyle = '#12161f';
      ctx.fillRect(beamX, 168, beamW, 10);
      ctx.fillStyle = '#252d3d';
      ctx.fillRect(beamX, 170, beamW, 3);

      // 1b. Ripple-path wave conduits routing active channel ripples to neighboring rings
      this._drawRipplePaths(
        ctx,
        gearNetwork.ripplePaths || [],
        elapsed,
        Boolean(victorySequence && victorySequence.active)
      );

      // 2. Mechanical linkage rods from each PuzzleRing down to its coupled WaveSplitter
      for (const ring of rings) {
        const sp = splitters.find((s) => s.id === ring.splitterId);
        if (!sp) continue;

        const startX = Math.round(ring.x);
        const startY = Math.round(ring.y + ring.radius - 2);
        const endX = Math.round(sp.x);
        const endY = Math.round(sp.y - 26);
        const midY = Math.round((startY + endY) * 0.5);

        ctx.strokeStyle = '#181c26';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(startX, midY);
        ctx.lineTo(endX, midY);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        ctx.strokeStyle = ring.synchronized
          ? 'rgba(52, 211, 153, 0.85)'
          : ring.isRotating
            ? 'rgba(56, 189, 248, 0.9)'
            : 'rgba(245, 158, 11, 0.45)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Coupler linkage rods connecting auxiliary coupler splitters to the nearest central gear
      for (const sp of splitters) {
        const hasRing = rings.some((r) => r.splitterId === sp.id);
        if (hasRing || gears.length === 0) continue;

        let nearestGear = gears[0];
        let bestDist = Math.abs(sp.x - gears[0].x);
        for (const g of gears) {
          const d = Math.abs(sp.x - g.x);
          if (d < bestDist) {
            bestDist = d;
            nearestGear = g;
          }
        }

        const startX = Math.round(nearestGear.x);
        const startY = Math.round(nearestGear.y + nearestGear.radius - 2);
        const endX = Math.round(sp.x);
        const endY = Math.round(sp.y - 26);
        const midY = Math.round((startY + endY) * 0.5);

        ctx.strokeStyle = '#181c26';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(startX, midY);
        ctx.lineTo(endX, midY);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        ctx.strokeStyle = sp.isMoving
          ? 'rgba(56, 189, 248, 0.95)'
          : 'rgba(167, 139, 250, 0.55)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // 3. Coupled rotating spur gears of different sizes & materials
      let gearIndex = 0;
      for (const gear of gears) {
        const pal = GEAR_PALETTES[gear.material] || GEAR_PALETTES.iron;
        const r = gear.radius;
        const teeth = gear.teeth;

        ctx.save();
        ctx.translate(Math.round(gear.x), Math.round(gear.y));
        const balancedAngle =
          typeof gear.targetAngle === 'number' ? gear.targetAngle : gear.angle;
        const wobble = balanceWobble * 0.16 * (gearIndex % 2 === 0 ? 1 : -1);
        ctx.rotate(gear.angle + (balancedAngle - gear.angle) * balanceEase + wobble);

        if (gear.activePulse > 0) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = Math.min(0.26, gear.activePulse * 0.42);
          const gearGlow = this._getGearGlow(r);
          const glowSize = gearGlow.width;
          ctx.drawImage(gearGlow, -glowSize / 2, -glowSize / 2);
          ctx.restore();
        }

        // Gear teeth
        ctx.fillStyle = gear.activePulse > 0 ? '#e3a857' : pal.tooth;
        this._traceGearTeeth(ctx, r, teeth);
        ctx.fill();

        // Gear rim & spokes
        ctx.fillStyle = pal.dark;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = pal.body;
        ctx.beginPath();
        ctx.arc(0, 0, r - 2, 0, Math.PI * 2);
        ctx.fill();

        // Inner cutout with 4 cross-spokes
        ctx.fillStyle = '#0e1118';
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(4, r * 0.62), 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = pal.rim;
        ctx.fillRect(-r + 3, -2, (r - 3) * 2, 4);
        ctx.fillRect(-2, -r + 3, 4, (r - 3) * 2);

        // Axle pin & rotation marker dot
        ctx.fillStyle = pal.rim;
        ctx.fillRect(-3, -3, 6, 6);
        ctx.fillStyle = gear.activePulse > 0 ? '#7dd3fc' : '#fde68a';
        ctx.fillRect(Math.round(r * 0.72), -1, 2, 2);

        ctx.restore();
        gearIndex += 1;
      }

      // 4. Interconnected hollow PuzzleRings with harmonic notch indicators
      let ringIndex = 0;
      for (const ring of rings) {
        const rx = Math.round(ring.x);
        const ry = Math.round(ring.y);
        const r = ring.radius;
        const synced = ring.synchronized;

        ctx.save();
        ctx.translate(rx, ry);

        if (synced || ring.isRotating) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = synced
            ? 0.1 + 0.08 * (0.5 + 0.5 * Math.sin(elapsed * 3.2 + ringIndex))
            : 0.1;
          const ringGlow = this._getRingGlow(r, synced);
          ctx.drawImage(ringGlow, -ringGlow.width / 2, -ringGlow.height / 2);
          ctx.restore();
        }

        // Fixed top target alignment chevron
        ctx.fillStyle = synced ? '#34d399' : '#f59e0b';
        ctx.fillRect(-4, -r - 9, 8, 4);
        ctx.fillRect(-2, -r - 5, 4, 3);

        ctx.save();
        const balancedAngle =
          typeof ring.targetAngle === 'number' ? ring.targetAngle : ring.angle;
        const wobble = balanceWobble * 0.07 * (ringIndex % 2 === 0 ? 1 : -1);
        ctx.rotate(ring.angle + (balancedAngle - ring.angle) * balanceEase + wobble);

        // Ring outer teeth
        ctx.fillStyle = synced ? '#2b5e4c' : '#6e4720';
        this._traceGearTeeth(ctx, r, ring.teeth);
        ctx.fill();

        // Hollow astrolabe ring body (keeps central cascade visible inside ring-center)
        ctx.strokeStyle = '#11151d';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(0, 0, r - 3, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = synced ? '#34d399' : ring.isRotating ? '#38bdf8' : COLORS.brassLight;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, r - 3, 0, Math.PI * 2);
        ctx.stroke();

        // Draw 3 engraved detent notches; target notch aligns to top (-PI/2) when stepIndex === targetStep
        for (let d = 0; d < ring.detents; d++) {
          const notchAngle = -Math.PI / 2 - d * ring.stepAngle;
          const nx = Math.round(Math.cos(notchAngle) * (r - 3));
          const ny = Math.round(Math.sin(notchAngle) * (r - 3));
          const isTargetNotch = d === ring.targetStep;

          ctx.fillStyle = isTargetNotch
            ? synced
              ? '#6ee7b7'
              : '#fde047'
            : '#273040';
          ctx.fillRect(nx - 3, ny - 3, 6, 6);
        }

        ctx.restore();
        ringIndex += 1;

        // Ring synchronization pulse halo & compact status badge
        if (ring.syncPulse > 0) {
          ctx.globalAlpha = ring.syncPulse * 1.4;
          ctx.strokeStyle = synced ? '#34d399' : '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, r + 6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        const adjustment = ring.getAdjustmentSteps();
        const badge = synced
          ? 'SYNC'
          : `ADJ ${adjustment > 0 ? '+' : ''}${adjustment}`;
        ctx.fillStyle = 'rgba(12, 14, 20, 0.88)';
        ctx.fillRect(-20, r + 5, 40, 11);
        ctx.strokeStyle = synced ? '#34d399' : '#6e4720';
        ctx.lineWidth = 1;
        ctx.strokeRect(-20, r + 5, 40, 11);
        ctx.fillStyle = synced ? '#6ee7b7' : '#fcd34d';
        ctx.font = 'bold 8px ui-monospace, SFMono-Regular, Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(badge, 0, r + 13);

        ctx.restore();
      }

      // 5. Master gear-network synchronization readout above central ring
      const syncPulse = 0.7 + 0.3 * Math.sin(elapsed * 4);
      const allSynced = gearNetwork.allSynchronized;
      const syncLabel = allSynced
        ? 'RINGS SYNCHRONIZED'
        : `GEAR SYNC ${gearNetwork.synchronizedCount}/${gearNetwork.totalRings}`;
      ctx.fillStyle = 'rgba(12, 14, 20, 0.9)';
      ctx.fillRect(416, 108, 128, 14);
      ctx.strokeStyle = allSynced ? '#34d399' : '#9a642c';
      ctx.lineWidth = 1;
      ctx.strokeRect(416, 108, 128, 14);
      ctx.globalAlpha = allSynced ? syncPulse : 0.95;
      ctx.fillStyle = allSynced ? '#6ee7b7' : '#fde68a';
      ctx.font = 'bold 9px ui-monospace, SFMono-Regular, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(syncLabel, 480, 118);

      // Synchronized ripple timing beat indicator beside central readout
      if (
        puzzleState &&
        puzzleState.timingConfig &&
        puzzleState.timingConfig.syncBeatPeriod > 0 &&
        !allSynced
      ) {
        const beatOn = Boolean(puzzleState.syncBeatActive);
        ctx.globalAlpha = 1;
        ctx.fillStyle = beatOn ? '#38bdf8' : '#334155';
        ctx.fillRect(548, 111, 8, 8);
        if (beatOn) {
          ctx.fillStyle = '#e0f2fe';
          ctx.fillRect(550, 113, 4, 4);
        }
      }

      ctx.restore();
    }

    _traceGearTeeth(ctx, radius, toothCount) {
      ctx.beginPath();
      for (let i = 0; i < toothCount; i++) {
        const angle = (i / toothCount) * Math.PI * 2;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const inner = radius - 2;
        const outer = radius + 3;
        ctx.moveTo(inner * cos + 2 * sin, inner * sin - 2 * cos);
        ctx.lineTo(outer * cos + 2 * sin, outer * sin - 2 * cos);
        ctx.lineTo(outer * cos - 2 * sin, outer * sin + 2 * cos);
        ctx.lineTo(inner * cos - 2 * sin, inner * sin + 2 * cos);
        ctx.closePath();
      }
    }

    /**
     * Renders etched ripple conduits from molten channels into neighboring PuzzleRings,
     * with live flowing wave crests when primed and bright surge pulses when triggered.
     */
    _drawRipplePaths(ctx, ripplePaths, elapsed, settled = false) {
      if (!Array.isArray(ripplePaths) || ripplePaths.length === 0) return;

      for (const rp of ripplePaths) {
        const pts = rp.waypoints || [];
        if (pts.length < 2) continue;

        const isActive = !settled && Boolean(rp.active);
        const pulsing = !settled && rp.pulseTimer > 0;
        const pulseNorm = pulsing ? Math.min(1, rp.pulseTimer / 0.85) : 0;

        // Outer iron conduit housing
        ctx.strokeStyle = '#0f131b';
        ctx.lineWidth = 7;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x, pts[i].y);
        }
        ctx.stroke();

        if (isActive || pulsing) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = pulsing ? 0.22 + 0.22 * pulseNorm : 0.16;
          ctx.strokeStyle = pulsing ? '#7dd3fc' : '#fbbf24';
          ctx.lineWidth = pulsing ? 7 : 5;
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) {
            ctx.lineTo(pts[i].x, pts[i].y);
          }
          ctx.stroke();
          ctx.restore();
        }

        // Inner conduit channel glow
        ctx.strokeStyle = settled
          ? 'rgba(52, 211, 153, 0.82)'
          : pulsing
            ? `rgba(125, 211, 252, ${0.65 + 0.35 * pulseNorm})`
            : isActive
              ? 'rgba(251, 146, 60, 0.72)'
              : 'rgba(71, 85, 105, 0.38)';
        ctx.lineWidth = pulsing ? 3.5 : isActive ? 2.5 : 1.5;
        ctx.stroke();

        // Traveling ripple crest beads along conduit polyline when active or pulsing
        if (isActive || pulsing) {
          const metrics = this._getRipplePathMetrics(rp);
          const totalLen = metrics.totalLength;

          if (totalLen > 1) {
            const speed = pulsing ? 1.5 : 0.65;
            const beadCount = pulsing ? 4 : 3;
            for (let b = 0; b < beadCount; b++) {
              const t = (elapsed * speed + b / beadCount) % 1;
              let targetDist = t * totalLen;
              let px = pts[0].x;
              let py = pts[0].y;
              for (let i = 0; i < metrics.segmentLengths.length; i++) {
                if (targetDist <= metrics.segmentLengths[i] || i === metrics.segmentLengths.length - 1) {
                  const u =
                    metrics.segmentLengths[i] > 0
                      ? Math.min(1, targetDist / metrics.segmentLengths[i])
                      : 0;
                  px = pts[i].x + (pts[i + 1].x - pts[i].x) * u;
                  py = pts[i].y + (pts[i + 1].y - pts[i].y) * u;
                  break;
                }
                targetDist -= metrics.segmentLengths[i];
              }
              ctx.save();
              ctx.globalCompositeOperation = 'lighter';
              ctx.globalAlpha = pulsing ? 0.78 : 0.58;
              ctx.fillStyle = pulsing ? '#e0f2fe' : '#fde047';
              ctx.beginPath();
              ctx.arc(px, py, pulsing ? 3 : 2.2, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          }
        }

        // Compact directional conduit badge on middle segment
        const midSeg = Math.floor((pts.length - 1) / 2);
        const mx = Math.round((pts[midSeg].x + pts[midSeg + 1].x) * 0.5);
        const my = Math.round((pts[midSeg].y + pts[midSeg + 1].y) * 0.5);
        const deltaTxt = rp.stepDelta > 0 ? '+1' : `${rp.stepDelta}`;
        const badgeText = `${rp.label || 'RP'} ${deltaTxt}`;

        ctx.fillStyle = 'rgba(10, 14, 20, 0.88)';
        ctx.fillRect(mx - 19, my - 6, 38, 11);
        ctx.strokeStyle = settled
          ? '#34d399'
          : pulsing
            ? '#38bdf8'
            : isActive
              ? '#f59e0b'
              : '#334155';
        ctx.lineWidth = 1;
        ctx.strokeRect(mx - 19, my - 6, 38, 11);
        ctx.fillStyle = settled
          ? '#a7f3d0'
          : pulsing
            ? '#e0f2fe'
            : isActive
              ? '#fde68a'
              : '#64748b';
        ctx.font = 'bold 8px ui-monospace, SFMono-Regular, Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(badgeText, mx, my + 2);
      }
    }

    _getRipplePathMetrics(path) {
      let metrics = this._ripplePathMetrics.get(path);
      if (metrics) return metrics;

      const points = path.waypoints || [];
      const segmentLengths = [];
      let totalLength = 0;
      for (let i = 0; i < points.length - 1; i++) {
        const length = Math.hypot(
          points[i + 1].x - points[i].x,
          points[i + 1].y - points[i].y
        );
        segmentLengths.push(length);
        totalLength += length;
      }
      metrics = { segmentLengths, totalLength };
      this._ripplePathMetrics.set(path, metrics);
      return metrics;
    }

    _drawSmoke(ctx, smokeList, layer) {
      ctx.save();
      for (const s of smokeList) {
        if (s.layer !== layer) continue;
        const alpha = Math.sin(s.life * Math.PI) * (layer === 'back' ? 0.28 : 0.16);
        if (alpha <= 0.01) continue;

        ctx.globalAlpha = alpha;
        const size = Math.round(16 * s.scale);
        ctx.drawImage(
          this.atlas.smokePuff,
          Math.round(s.x - size / 2),
          Math.round(s.y - size / 2),
          size,
          size
        );
      }
      ctx.restore();
    }

    _drawEmbers(ctx, embers, calm = false) {
      ctx.save();
      for (let i = 0; i < embers.length; i++) {
        if (calm && i % 2 === 1) continue;
        const e = embers[i];
        const fade = Math.sin(e.life * Math.PI);
        if (fade <= 0.05) continue;

        const color =
          e.life < 0.35 ? '#fef08a' : e.life < 0.7 ? '#ff8f00' : '#dc2626';

        ctx.globalAlpha = Math.min(1, fade * (calm ? 0.8 : 1.2));
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(e.x), Math.round(e.y), e.size, e.size);
      }
      ctx.restore();
    }

    _drawLavaBubbles(ctx, particles) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const particle of particles) {
        const fade = Math.sin(particle.life * Math.PI);
        if (fade <= 0.04) continue;

        const radius = Math.max(1, particle.size * (0.65 + particle.life * 0.35));
        ctx.globalAlpha = fade * 0.7;
        ctx.fillStyle = '#ffb347';
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = fade * 0.8;
        ctx.strokeStyle = '#fff3bf';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(
          particle.x - radius * 0.2,
          particle.y - radius * 0.2,
          radius * 0.55,
          Math.PI,
          Math.PI * 1.8
        );
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawSparks(ctx, particles, baseColor) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const particle of particles) {
        const fade = Math.sin(particle.life * Math.PI);
        if (fade <= 0.04) continue;

        const tailX = particle.x - particle.vx * 0.025;
        const tailY = particle.y - particle.vy * 0.025;
        ctx.globalAlpha = Math.min(1, fade * 1.2);
        ctx.strokeStyle = particle.color || baseColor;
        ctx.lineWidth = Math.max(1, particle.size * 0.65);
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(particle.x, particle.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawRippleParticles(ctx, particles) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const particle of particles) {
        const fade = Math.sin(particle.life * Math.PI);
        if (fade <= 0.04) continue;

        ctx.globalAlpha = fade * 0.85;
        ctx.fillStyle = particle.color;
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawInterferenceEffects(ctx, particles) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const particle of particles) {
        const fade = Math.sin(particle.life * Math.PI);
        if (fade <= 0.04) continue;

        ctx.globalAlpha = fade * 0.85;
        ctx.strokeStyle = particle.color;
        ctx.lineWidth = Math.max(1, 2 - particle.life);
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawCompletionParticles(ctx, particles) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const particle of particles) {
        const fade = Math.sin(particle.life * Math.PI);
        if (fade <= 0.04) continue;

        const cos = Math.cos(particle.rotation);
        const sin = Math.sin(particle.rotation);
        const halfWidth = particle.size;
        const halfHeight = particle.size * 0.45;
        ctx.globalAlpha = fade;
        ctx.fillStyle = particle.color;
        ctx.beginPath();
        ctx.moveTo(
          particle.x - cos * halfWidth + sin * halfHeight,
          particle.y - sin * halfWidth - cos * halfHeight
        );
        ctx.lineTo(
          particle.x + cos * halfWidth + sin * halfHeight,
          particle.y + sin * halfWidth - cos * halfHeight
        );
        ctx.lineTo(
          particle.x + cos * halfWidth - sin * halfHeight,
          particle.y + sin * halfWidth + cos * halfHeight
        );
        ctx.lineTo(
          particle.x - cos * halfWidth - sin * halfHeight,
          particle.y - sin * halfWidth + cos * halfHeight
        );
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    _drawVictoryParticles(ctx, particles) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const particle of particles) {
        const fade = Math.sin(particle.life * Math.PI);
        if (fade <= 0.03) continue;

        ctx.globalAlpha = fade;
        ctx.fillStyle = particle.color;
        const cos = Math.cos(particle.rotation);
        const sin = Math.sin(particle.rotation);
        const halfWidth = particle.size;
        const halfHeight = particle.size * 0.5;
        ctx.beginPath();
        ctx.moveTo(
          particle.x - cos * halfWidth + sin * halfHeight,
          particle.y - sin * halfWidth - cos * halfHeight
        );
        ctx.lineTo(
          particle.x + cos * halfWidth + sin * halfHeight,
          particle.y + sin * halfWidth - cos * halfHeight
        );
        ctx.lineTo(
          particle.x + cos * halfWidth - sin * halfHeight,
          particle.y + sin * halfWidth + cos * halfHeight
        );
        ctx.lineTo(
          particle.x - cos * halfWidth - sin * halfHeight,
          particle.y - sin * halfWidth + cos * halfHeight
        );
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    _drawWarmLighting(ctx, level, player, channels, elapsed, victorySequence) {
      const calm = Boolean(level && level.calmMode);
      const calmScale = calm ? 0.7 : 1.0;
      const flicker =
        victorySequence && victorySequence.active
          ? 1
          : 0.92 + 0.045 * Math.sin(elapsed * 2.2) + 0.025 * Math.sin(elapsed * 6.1);
      const glow = this.atlas.glowOrange;
      const hot = this.atlas.glowHot;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      ctx.globalAlpha = 0.46 * flicker * calmScale;
      const furnaces = (level && level.environment && level.environment.furnaces) || [];
      for (const furnace of furnaces) {
        ctx.drawImage(hot, furnace.x + 14, furnace.y + 16, 104, 132);
      }

      // Back-wall molten lava cascade glow (only when cascades exist)
      const cascades = (level && level.environment && level.environment.lavaCascades) || [];
      for (const cascade of cascades) {
        ctx.globalAlpha = 0.34 * flicker;
        ctx.drawImage(
          glow,
          cascade.x - cascade.width * 0.55,
          cascade.y - 24,
          cascade.width * 2.1,
          cascade.height + 64
        );
      }

      // Dynamic glow over each molten-slag channel scaled by current temperature
      if (Array.isArray(channels)) {
        for (const ch of channels) {
          if (ch.temperature <= 0.15) continue;
          ctx.globalAlpha = 0.45 * ch.temperature * flicker;
          const cx = ch.x + ch.width / 2;
          const cy = ch.y + ch.height / 2;
          ctx.drawImage(hot, cx - ch.width * 0.9, cy - 48, ch.width * 1.8, 96);
        }
      }

      // Lower deck grate & bottom chasm lava glow
      ctx.globalAlpha = 0.34 * flicker;
      for (let bx = 140; bx <= 820; bx += 220) {
        ctx.drawImage(glow, bx - 130, 405, 260, 160);
      }

      const sconces = (level && level.environment && level.environment.sconces) || [];
      ctx.globalAlpha = 0.3 * flicker;
      for (const s of sconces) {
        const sconcePulse = 0.92 + 0.08 * Math.sin(elapsed * 3.8 + s.x);
        ctx.globalAlpha = 0.3 * flicker * sconcePulse;
        ctx.drawImage(hot, s.x - 52, s.y - 52, 104, 104);
      }

      if (player) {
        ctx.globalAlpha = 0.13 + 0.025 * Math.sin(elapsed * 3);
        ctx.drawImage(glow, player.x - 46, player.y - 68, 92, 92);
      }

      ctx.restore();
    }

    _drawVictoryLighting(ctx, victorySequence, elapsed) {
      const progress = Math.max(0, Math.min(1, victorySequence.illuminationProgress));
      if (progress <= 0) return;

      const pulse = 0.94 + Math.sin(elapsed * 1.8) * 0.06;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = progress * pulse;
      ctx.fillStyle = 'rgba(255, 224, 150, 0.1)';
      ctx.fillRect(0, 0, this.logicalWidth, this.logicalHeight);

      ctx.drawImage(this._victoryGlowCanvas, 0, 0);
      ctx.restore();
    }

    _drawVignette(ctx) {
      ctx.drawImage(this._vignetteCanvas, 0, 0);
    }
  }

  Crucible.Renderer = Renderer;
})(window);
