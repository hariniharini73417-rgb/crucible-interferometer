(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  /**
   * Creates an offscreen canvas with crisp pixel-art rendering settings.
   * @param {number} width
   * @param {number} height
   * @returns {{ canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D }}
   */
  function createCanvas(width, height) {
    const canvas = global.document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return { canvas, ctx };
  }

  /**
   * Draws a single integer-snapped pixel block on an offscreen sprite canvas.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   * @param {string} color
   */
  function px(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  /**
   * Deterministic pseudo-random helper for consistent pixel textures.
   * @param {number} seed
   * @returns {() => number}
   */
  function makeRng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  /**
   * Generates a 32x32 (16x16 @ 2x) riveted dark steel floor tile.
   */
  function buildMetalPlateTile(variant = 0) {
    const { canvas, ctx } = createCanvas(32, 32);
    const rng = makeRng(100 + variant * 37);

    px(ctx, 0, 0, 32, 32, '#1d222c');
    // Subtle plate highlight & shadow bevel
    px(ctx, 0, 0, 32, 2, '#2c3442');
    px(ctx, 0, 0, 2, 32, '#272e3b');
    px(ctx, 0, 30, 32, 2, '#11141b');
    px(ctx, 30, 0, 2, 32, '#11141b');

    // Inner recessed seam
    px(ctx, 2, 2, 28, 28, '#202631');

    // Subtle pixel wear / soot speckles
    for (let i = 0; i < 18; i++) {
      const sx = 4 + Math.floor(rng() * 12) * 2;
      const sy = 4 + Math.floor(rng() * 12) * 2;
      px(ctx, sx, sy, 2, 2, rng() > 0.5 ? '#252c39' : '#191e27');
    }

    // Diamond-tread notches on variant 1
    if (variant === 1) {
      for (let gx = 6; gx <= 24; gx += 6) {
        for (let gy = 6; gy <= 24; gy += 6) {
          px(ctx, gx, gy, 2, 2, '#2a3240');
          px(ctx, gx + 2, gy + 2, 2, 2, '#161b23');
        }
      }
    }

    // Corner rivets
    const rivets = [
      [4, 4],
      [26, 4],
      [4, 26],
      [26, 26],
    ];
    for (const [rx, ry] of rivets) {
      px(ctx, rx, ry, 2, 2, '#3b4557');
      px(ctx, rx, ry + 2, 2, 1, '#12151c');
    }

    return canvas;
  }

  /**
   * Generates a 32x32 steel grate tile with transparent holes so lava glow shows beneath.
   */
  function buildGrateTile() {
    const { canvas, ctx } = createCanvas(32, 32);
    px(ctx, 0, 0, 32, 32, '#181c24');

    // Cut transparent grate slots
    for (let y = 4; y < 28; y += 6) {
      for (let x = 4; x < 28; x += 6) {
        ctx.clearRect(x, y, 4, 4);
        // Warm inner bevel on slot top
        px(ctx, x, y - 1, 4, 1, '#2b3240');
      }
    }

    // Heavy border frame
    px(ctx, 0, 0, 32, 2, '#333b4a');
    px(ctx, 0, 30, 32, 2, '#11141a');
    px(ctx, 0, 0, 2, 32, '#2b3240');
    px(ctx, 30, 0, 2, 32, '#11141a');

    return canvas;
  }

  /**
   * Generates a 128x64 seamless pixel-art molten lava texture tile.
   */
  function buildLavaTile() {
    const { canvas, ctx } = createCanvas(128, 64);
    const rng = makeRng(4049);

    // Base molten orange-red
    px(ctx, 0, 0, 128, 64, '#b8290b');

    // Mid bright orange currents (seamless wrapping)
    for (let i = 0; i < 42; i++) {
      const x = Math.floor(rng() * 64) * 2;
      const y = Math.floor(rng() * 32) * 2;
      const w = (2 + Math.floor(rng() * 7)) * 2;
      const h = (1 + Math.floor(rng() * 3)) * 2;
      const col = rng() > 0.35 ? '#e65100' : '#ff7b00';
      px(ctx, x, y, w, h, col);
      if (x + w > 128) px(ctx, x - 128, y, w, h, col);
      if (y + h > 64) px(ctx, x, y - 64, w, h, col);
    }

    // White-gold hot veins
    for (let i = 0; i < 24; i++) {
      const x = Math.floor(rng() * 64) * 2;
      const y = Math.floor(rng() * 32) * 2;
      const w = (1 + Math.floor(rng() * 5)) * 2;
      const col = rng() > 0.65 ? '#ffe082' : '#ffb300';
      px(ctx, x, y, w, 2, col);
      if (x + w > 128) px(ctx, x - 128, y, w, 2, col);
    }

    // Dark cooled slag crust islands
    for (let i = 0; i < 20; i++) {
      const x = Math.floor(rng() * 64) * 2;
      const y = Math.floor(rng() * 32) * 2;
      const w = (1 + Math.floor(rng() * 3)) * 2;
      const h = (1 + Math.floor(rng() * 2)) * 2;
      px(ctx, x, y, w, h, '#4a1409');
      px(ctx, x + 2, y, Math.max(2, w - 2), 2, '#6b1d0b');
      if (x + w > 128) px(ctx, x - 128, y, w, h, '#4a1409');
    }

    return canvas;
  }

  /**
   * Generates a 32x32 dark metallic masonry/bulkhead wall texture.
   */
  function buildDarkMetalWallTile() {
    const { canvas, ctx } = createCanvas(32, 32);
    px(ctx, 0, 0, 32, 32, '#13161e');

    // Horizontal dark iron courses
    px(ctx, 0, 0, 30, 14, '#1b202b');
    px(ctx, 0, 0, 30, 2, '#2a3140');
    px(ctx, 2, 16, 28, 14, '#191d27');
    px(ctx, 2, 16, 28, 2, '#252c3a');

    // Rivets
    px(ctx, 4, 6, 2, 2, '#343d4f');
    px(ctx, 24, 6, 2, 2, '#343d4f');
    px(ctx, 8, 22, 2, 2, '#343d4f');
    px(ctx, 26, 22, 2, 2, '#343d4f');

    return canvas;
  }

  /**
   * Generates a pixel-art brass/iron cogwheel sprite of given radius.
   * @param {number} radius
   * @param {number} teeth
   * @param {'iron'|'brass'} material
   */
  function buildGearSprite(radius, teeth, material) {
    const size = radius * 2 + 8;
    const { canvas, ctx } = createCanvas(size, size);
    const cx = size / 2;
    const cy = size / 2;

    const palette =
      material === 'brass'
        ? { main: '#8a5a2b', light: '#c78a44', dark: '#4a2e14', rim: '#261709' }
        : { main: '#2b3342', light: '#455268', dark: '#171c26', rim: '#0d1016' };

    // Rasterize pixel-snapped circle & teeth on 2px grid
    const step = 2;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const dx = x + 1 - cx;
        const dy = y + 1 - cy;
        const dist = Math.hypot(dx, dy);
        const angle = Math.atan2(dy, dx);
        const toothWave = Math.cos(angle * teeth);
        const outerR = radius + (toothWave > 0.2 ? 3 : -1);

        if (dist <= outerR && dist >= radius * 0.28) {
          // Cut 4 spokes
          const spokeAngle = Math.abs(Math.sin(angle * 2));
          const inHollow = dist > radius * 0.42 && dist < radius * 0.72 && spokeAngle > 0.45;
          if (!inHollow) {
            let color = palette.main;
            if (dist > radius * 0.85) color = palette.dark;
            else if (dx + dy < 0) color = palette.light;
            if (dist > outerR - 2) color = palette.rim;
            px(ctx, x, y, step, step, color);
          }
        } else if (dist < radius * 0.22) {
          px(ctx, x, y, step, step, palette.dark);
        }
      }
    }

    // Center axle pin
    px(ctx, cx - 2, cy - 2, 4, 4, palette.light);
    return canvas;
  }

  /**
   * Generates a giant pixel-art industrial fantasy blast furnace (132x96).
   * Note: Fire/glow core is drawn dynamically on top so it animates smoothly.
   */
  function buildGiantFurnaceSprite() {
    const { canvas, ctx } = createCanvas(132, 96);

    // Tall outer smokestacks (left and right)
    for (const sx of [10, 102]) {
      px(ctx, sx, 0, 20, 56, '#181c26');
      px(ctx, sx + 2, 0, 6, 56, '#262d3c');
      px(ctx, sx + 16, 0, 4, 56, '#0f1218');
      // Pipe bands
      for (let by = 8; by < 52; by += 14) {
        px(ctx, sx - 2, by, 24, 4, '#363f52');
        px(ctx, sx - 2, by + 4, 24, 2, '#0f1218');
      }
    }

    // Main furnace iron housing
    px(ctx, 20, 14, 92, 82, '#171b24');
    px(ctx, 24, 16, 84, 78, '#202634');

    // Stepped top crown & brass trim
    px(ctx, 28, 6, 76, 12, '#2a3244');
    px(ctx, 32, 2, 68, 6, '#39445a');
    px(ctx, 26, 16, 80, 4, '#9a622d');
    px(ctx, 26, 20, 80, 2, '#4a2d12');

    // Riveted vertical buttresses
    for (const bx of [24, 42, 84, 102]) {
      px(ctx, bx, 22, 6, 70, '#2c3547');
      px(ctx, bx + 4, 22, 2, 70, '#12151d');
      for (let ry = 26; ry < 88; ry += 10) {
        px(ctx, bx + 2, ry, 2, 2, '#4c5973');
      }
    }

    // Upper pressure vent slits
    for (const vx of [52, 62, 72]) {
      px(ctx, vx, 28, 6, 10, '#0c0e14');
      px(ctx, vx + 2, 30, 2, 6, '#5c1d0c');
    }

    // Vaulted central hearth arch recess
    px(ctx, 44, 44, 44, 46, '#0a0b10');
    px(ctx, 42, 42, 48, 4, '#434f66');
    px(ctx, 46, 46, 40, 4, '#9c632e');

    // Base stone-iron plinth
    px(ctx, 16, 88, 100, 8, '#12151c');
    px(ctx, 18, 86, 96, 4, '#2c3445');

    return canvas;
  }

  /**
   * Generates pixel-art optical-mechanical pedestal sprites for puzzle nodes.
   * @param {'emitter'|'splitter'|'detector'} type
   */
  function buildNodePedestalSprite(type) {
    const { canvas, ctx } = createCanvas(44, 44);
    const accent =
      type === 'emitter' ? '#ff9100' : type === 'detector' ? '#34d399' : '#a78bfa';
    const accentDark =
      type === 'emitter' ? '#7c2d12' : type === 'detector' ? '#065f46' : '#4c1d95';

    // Octagonal iron baseplate
    px(ctx, 8, 6, 28, 32, '#141821');
    px(ctx, 6, 8, 32, 28, '#141821');
    px(ctx, 10, 8, 24, 28, '#232a38');
    px(ctx, 8, 10, 28, 24, '#232a38');

    // Brass mounting collar
    px(ctx, 14, 12, 16, 20, '#6e4720');
    px(ctx, 12, 14, 20, 16, '#8a5a2b');
    px(ctx, 14, 14, 16, 16, '#b0763a');

    // Dark socket core
    px(ctx, 16, 16, 12, 12, '#0e1118');
    px(ctx, 18, 18, 8, 8, accentDark);
    px(ctx, 20, 20, 4, 4, accent);

    // Corner rivets
    for (const [rx, ry] of [
      [10, 10],
      [32, 10],
      [10, 32],
      [32, 32],
    ]) {
      px(ctx, rx, ry, 2, 2, '#47546b');
    }

    return canvas;
  }

  /**
   * Draws a single 36x42 pixel-art Industrial Explorer frame facing right.
   * Feet rest cleanly at y = 40 (bottom of canvas = y = 42, leaving 2px margin? Wait:
   * let's put boot soles right at y = 42 so drawing at (x - 18, y - 42) aligns feet to y!).
   * @param {{
   *   headY?: number,
   *   torsoY?: number,
   *   leftLeg?: [number, number],
   *   rightLeg?: [number, number],
   *   armAngle?: 'rest'|'swingF'|'swingB'|'up'|'out'|'reach',
   *   visorBright?: boolean,
   *   spark?: number
   * }} pose
   */
  function drawExplorerFrame(pose) {
    const { canvas, ctx } = createCanvas(36, 42);
    const headY = pose.headY || 0;
    const torsoY = pose.torsoY || 0;
    const [lLegX, lLegY] = pose.leftLeg || [0, 0];
    const [rLegX, rLegY] = pose.rightLeg || [0, 0];

    // --- Rear brass oxygen/aether backpack ---
    px(ctx, 6, 16 + torsoY, 6, 14, '#141821');
    px(ctx, 7, 17 + torsoY, 4, 12, '#7c4d21');
    px(ctx, 7, 19 + torsoY, 4, 2, '#c98a42');
    px(ctx, 8, 23 + torsoY, 2, 3, '#ff9100');

    // --- Back leg & boot ---
    px(ctx, 13 + lLegX, 28 + lLegY, 5, 10, '#161b24');
    px(ctx, 12 + lLegX, 36 + lLegY, 7, 6, '#3b2b20');
    px(ctx, 13 + lLegX, 39 + lLegY, 6, 3, '#12151c');

    // --- Torso / dark iron greatcoat & brass belt ---
    px(ctx, 11, 16 + torsoY, 14, 15, '#131720');
    px(ctx, 12, 17 + torsoY, 12, 13, '#273142');
    px(ctx, 13, 17 + torsoY, 6, 10, '#364359');
    // Leather shoulder strap & brass belt
    px(ctx, 12, 26 + torsoY, 12, 3, '#5c3818');
    px(ctx, 17, 26 + torsoY, 4, 3, '#e3a857');

    // --- Front leg & steel-toed boot ---
    px(ctx, 18 + rLegX, 28 + rLegY, 5, 10, '#1f2633');
    px(ctx, 17 + rLegX, 36 + rLegY, 8, 6, '#593b27');
    px(ctx, 18 + rLegX, 39 + rLegY, 7, 3, '#171b24');

    // --- Helmeted head & glowing visor ---
    px(ctx, 10, 2 + headY, 16, 15, '#12151c');
    px(ctx, 11, 3 + headY, 14, 13, '#7a4e24'); // Brass/bronze helmet dome
    px(ctx, 12, 4 + headY, 11, 5, '#b87a3d');
    px(ctx, 13, 2 + headY, 9, 2, '#e3a857'); // Top crest ridge
    // Side ear bolts
    px(ctx, 12, 9 + headY, 3, 4, '#384357');
    // Goggle visor frame & glowing cyan lens
    px(ctx, 18, 7 + headY, 8, 7, '#0f1722');
    px(ctx, 19, 8 + headY, 6, 5, pose.visorBright ? '#7dd3fc' : '#38bdf8');
    px(ctx, 21, 9 + headY, 3, 3, '#e0f2fe');

    // --- Front arm / gauntlet ---
    const arm = pose.armAngle || 'rest';
    if (arm === 'rest') {
      px(ctx, 15, 19 + torsoY, 5, 9, '#2f3a4d');
      px(ctx, 15, 26 + torsoY, 5, 4, '#8a5a2b');
    } else if (arm === 'swingF') {
      px(ctx, 17, 19 + torsoY, 6, 8, '#364359');
      px(ctx, 20, 25 + torsoY, 5, 4, '#b87a3d');
    } else if (arm === 'swingB') {
      px(ctx, 12, 19 + torsoY, 5, 8, '#252d3b');
      px(ctx, 10, 25 + torsoY, 5, 4, '#8a5a2b');
    } else if (arm === 'up') {
      px(ctx, 18, 12 + torsoY, 5, 9, '#364359');
      px(ctx, 19, 9 + torsoY, 5, 4, '#b87a3d');
    } else if (arm === 'out') {
      px(ctx, 19, 17 + torsoY, 7, 5, '#364359');
      px(ctx, 24, 16 + torsoY, 4, 5, '#b87a3d');
    } else if (arm === 'reach') {
      px(ctx, 18, 18 + torsoY, 8, 5, '#364359');
      px(ctx, 25, 17 + torsoY, 5, 5, '#c98a42');
      // Brass interferometer tuning tool
      px(ctx, 29, 15 + torsoY, 3, 7, '#e3a857');
      px(ctx, 30, 14 + torsoY, 2, 2, '#fef08a');
      if (pose.spark) {
        const r = pose.spark;
        px(ctx, 32 - r, 16 + torsoY, 2, 2, '#38bdf8');
        px(ctx, 32, 14 + torsoY - r, 2, 2, '#fde047');
        px(ctx, 33, 18 + torsoY + r, 2, 2, '#fb923c');
      }
    }

    return canvas;
  }

  /**
   * Builds all animation frames for the Industrial Explorer character.
   */
  function buildExplorerAnimations() {
    return {
      idle: [
        drawExplorerFrame({ headY: 0, torsoY: 0, armAngle: 'rest', visorBright: false }),
        drawExplorerFrame({ headY: 1, torsoY: 1, armAngle: 'rest', visorBright: true }),
      ],
      walk: [
        drawExplorerFrame({
          headY: 0,
          torsoY: 0,
          leftLeg: [-4, 0],
          rightLeg: [4, -2],
          armAngle: 'swingB',
        }),
        drawExplorerFrame({
          headY: -1,
          torsoY: -1,
          leftLeg: [-1, -1],
          rightLeg: [1, 0],
          armAngle: 'rest',
        }),
        drawExplorerFrame({
          headY: 0,
          torsoY: 0,
          leftLeg: [4, -2],
          rightLeg: [-4, 0],
          armAngle: 'swingF',
        }),
        drawExplorerFrame({
          headY: -1,
          torsoY: -1,
          leftLeg: [1, 0],
          rightLeg: [-1, -1],
          armAngle: 'rest',
        }),
      ],
      jump: [
        drawExplorerFrame({
          headY: -1,
          torsoY: -1,
          leftLeg: [-3, -2],
          rightLeg: [4, -5],
          armAngle: 'up',
          visorBright: true,
        }),
      ],
      fall: [
        drawExplorerFrame({
          headY: 1,
          torsoY: 0,
          leftLeg: [-2, 0],
          rightLeg: [3, -1],
          armAngle: 'out',
        }),
      ],
      interact: [
        drawExplorerFrame({
          headY: 0,
          torsoY: 0,
          armAngle: 'reach',
          visorBright: true,
          spark: 1,
        }),
        drawExplorerFrame({
          headY: 1,
          torsoY: 1,
          armAngle: 'reach',
          visorBright: true,
          spark: 3,
        }),
      ],
    };
  }

  /**
   * Generates a reusable radial glow sprite for warm additive lighting.
   * @param {string} innerColor
   * @param {string} midColor
   */
  function buildGlowSprite(innerColor, midColor) {
    const size = 128;
    const { canvas, ctx } = createCanvas(size, size);
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0, innerColor);
    grad.addColorStop(0.45, midColor);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return canvas;
  }

  /**
   * Generates a soft pixel-stepped smoke puff sprite (16x16).
   */
  function buildSmokePuffSprite() {
    const { canvas, ctx } = createCanvas(16, 16);
    px(ctx, 4, 2, 8, 12, 'rgba(38, 34, 36, 0.7)');
    px(ctx, 2, 4, 12, 8, 'rgba(38, 34, 36, 0.7)');
    px(ctx, 4, 4, 8, 8, 'rgba(62, 54, 54, 0.65)');
    px(ctx, 6, 4, 4, 4, 'rgba(88, 72, 66, 0.45)');
    return canvas;
  }

  class SpriteAtlas {
    constructor() {
      this.plateTiles = [buildMetalPlateTile(0), buildMetalPlateTile(1)];
      this.grateTile = buildGrateTile();
      this.lavaTile = buildLavaTile();
      this.wallTile = buildDarkMetalWallTile();
      this.furnace = buildGiantFurnaceSprite();

      this.gears = {
        largeIron: buildGearSprite(28, 12, 'iron'),
        medBrass: buildGearSprite(20, 10, 'brass'),
        smallIron: buildGearSprite(14, 8, 'iron'),
      };

      this.pedestals = {
        emitter: buildNodePedestalSprite('emitter'),
        splitter: buildNodePedestalSprite('splitter'),
        detector: buildNodePedestalSprite('detector'),
      };

      this.explorer = buildExplorerAnimations();
      this.player = this.explorer.idle[0];
      this.glowOrange = buildGlowSprite(
        'rgba(255, 165, 50, 0.55)',
        'rgba(240, 82, 12, 0.18)'
      );
      this.glowHot = buildGlowSprite(
        'rgba(255, 215, 120, 0.65)',
        'rgba(255, 110, 20, 0.22)'
      );
      this.smokePuff = buildSmokePuffSprite();
    }
  }

  Crucible.SpriteAtlas = SpriteAtlas;
})(window);
