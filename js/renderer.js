(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  const COLORS = {
    background: '#0b111b',
    chamberFloor: '#101927',
    gridLine: 'rgba(56, 189, 248, 0.08)',
    chamberBorder: '#334866',
    wallFill: '#1e2c42',
    wallStroke: '#476186',
    playerBody: '#38bdf8',
    playerCore: '#e0f2fe',
    playerStroke: '#082f49',
    emitter: '#f59e0b',
    splitter: '#a78bfa',
    detector: '#34d399',
    label: '#8b9bb4',
  };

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
    }

    resize() {
      if (!this.ctx) return;
      this.dpr = Math.min(global.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(this.logicalWidth * this.dpr);
      this.canvas.height = Math.round(this.logicalHeight * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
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

      ctx.clearRect(0, 0, this.logicalWidth, this.logicalHeight);
      ctx.fillStyle = COLORS.background;
      ctx.fillRect(0, 0, this.logicalWidth, this.logicalHeight);

      if (scene.level) {
        this._drawChamber(ctx, scene.level);
        this._drawWalls(ctx, scene.level.walls || []);
      }

      if (scene.puzzleState && Array.isArray(scene.puzzleState.nodes)) {
        this._drawPuzzleNodes(ctx, scene.puzzleState.nodes, scene.elapsedTime || 0);
      }

      if (scene.player) {
        this._drawPlayer(ctx, scene.player);
      }

      this._drawCornerStamp(ctx, scene.puzzleState);
    }

    _drawChamber(ctx, level) {
      const { x, y, width, height } = level.bounds;

      ctx.fillStyle = COLORS.chamberFloor;
      ctx.fillRect(x, y, width, height);

      // Subtle optical bench grid
      const gridStep = 40;
      ctx.strokeStyle = COLORS.gridLine;
      ctx.lineWidth = 1;
      ctx.beginPath();

      for (let gx = x + gridStep; gx < x + width; gx += gridStep) {
        ctx.moveTo(gx, y);
        ctx.lineTo(gx, y + height);
      }
      for (let gy = y + gridStep; gy < y + height; gy += gridStep) {
        ctx.moveTo(x, gy);
        ctx.lineTo(x + width, gy);
      }
      ctx.stroke();

      ctx.strokeStyle = COLORS.chamberBorder;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, width, height);
    }

    _drawWalls(ctx, walls) {
      for (const wall of walls) {
        ctx.fillStyle = COLORS.wallFill;
        ctx.fillRect(wall.x, wall.y, wall.width, wall.height);

        ctx.strokeStyle = COLORS.wallStroke;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(wall.x, wall.y, wall.width, wall.height);
      }
    }

    _drawPuzzleNodes(ctx, nodes, elapsedTime) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 2.5);

      for (const node of nodes) {
        const color =
          node.type === 'emitter'
            ? COLORS.emitter
            : node.type === 'detector'
              ? COLORS.detector
              : COLORS.splitter;

        ctx.save();
        ctx.translate(node.x, node.y);

        // Outer reference ring
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.35 + pulse * 0.25;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 18, 0, Math.PI * 2);
        ctx.stroke();

        // Core node marker
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.fill();

        if (node.label) {
          ctx.globalAlpha = 0.75;
          ctx.fillStyle = COLORS.label;
          ctx.font = '10px ui-monospace, SFMono-Regular, Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(node.label, 0, 30);
        }

        ctx.restore();
      }
    }

    _drawPlayer(ctx, player) {
      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.rotate(player.facing || 0);

      // Outer body
      ctx.fillStyle = COLORS.playerBody;
      ctx.strokeStyle = COLORS.playerStroke;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Facing indicator notch
      ctx.fillStyle = COLORS.playerCore;
      ctx.beginPath();
      ctx.moveTo(player.radius - 2, 0);
      ctx.lineTo(4, -5);
      ctx.lineTo(4, 5);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    _drawCornerStamp(ctx, puzzleState) {
      const status = puzzleState ? puzzleState.status : 'STANDBY';
      ctx.save();
      ctx.fillStyle = COLORS.label;
      ctx.font = '11px ui-monospace, SFMono-Regular, Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`INTERFEROMETER // ${status}`, 48, 26);
      ctx.restore();
    }
  }

  Crucible.Renderer = Renderer;
})(window);
