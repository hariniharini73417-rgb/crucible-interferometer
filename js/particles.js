(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  function makeRng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  /**
   * Manages simulation state for atmospheric foundry smoke plumes and floating embers.
   * Purely simulation/update logic; rendering is handled by Crucible.Renderer.
   */
  class ParticleSystem {
    /**
     * @param {{ logicalWidth?: number, logicalHeight?: number }} [options]
     */
    constructor(options = {}) {
      this.logicalWidth = options.logicalWidth || 960;
      this.logicalHeight = options.logicalHeight || 540;
      this._rng = makeRng(9001);
      this.embers = [];
      this.smoke = [];
      this.celebration = [];
      this.reset();
    }

    reset() {
      this._rng = makeRng(9001);
      this.embers = [];
      this.smoke = [];
      this.celebration = [];

      for (let i = 0; i < 48; i++) {
        this.embers.push(this._spawnEmber(true));
      }
      for (let i = 0; i < 22; i++) {
        this.smoke.push(this._spawnSmoke(true));
      }
    }

    /**
     * Spawns crisp mechanical spark particles when shifting a wave-splitter.
     * @param {number} x
     * @param {number} y
     */
    spawnSplitterSpark(x, y) {
      const rng = this._rng;
      for (let i = 0; i < 6; i++) {
        this.embers.push({
          x: x + (rng() - 0.5) * 10,
          y: y - 10 - rng() * 10,
          vy: -(25 + rng() * 45),
          vx: (rng() - 0.5) * 60,
          phase: rng() * Math.PI * 2,
          life: 0.05,
          maxLife: 0.45 + rng() * 0.35,
          size: 2,
        });
      }
      if (this.embers.length > 84) {
        this.embers.splice(0, this.embers.length - 84);
      }
    }

    /**
     * Spawns a burst of bright molten embers when touching a hazardous channel.
     * @param {number} x
     * @param {number} y
     */
    spawnHazardBurst(x, y) {
      for (let i = 0; i < 12; i++) {
        const rng = this._rng;
        this.embers.push({
          x: x + (rng() - 0.5) * 18,
          y: y - rng() * 8,
          vy: -(45 + rng() * 70),
          vx: (rng() - 0.5) * 90,
          phase: rng() * Math.PI * 2,
          life: 0.05,
          maxLife: 0.65 + rng() * 0.5,
          size: rng() > 0.4 ? 3 : 2,
        });
      }
      if (this.embers.length > 84) {
        this.embers.splice(0, this.embers.length - 84);
      }
    }

    spawnVictoryBurst(x, y) {
      const colors = ['#fff2b2', '#fbbf24', '#34d399', '#7dd3fc', '#ffffff'];
      for (let i = 0; i < 28; i++) {
        const angle = this._rng() * Math.PI * 2;
        const speed = 42 + this._rng() * 112;
        this.celebration.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 28,
          gravity: 54,
          rotation: this._rng() * Math.PI * 2,
          spin: (this._rng() - 0.5) * 9,
          life: 0,
          maxLife: 1.2 + this._rng() * 0.9,
          size: 2 + this._rng() * 2,
          color: colors[Math.floor(this._rng() * colors.length)],
        });
      }
      if (this.celebration.length > 196) {
        this.celebration.splice(0, this.celebration.length - 196);
      }
    }

    /**
     * Advances all embers and smoke particles by dt seconds.
     * @param {number} dt
     */
    update(dt) {
      if (dt <= 0) return;

      for (let i = 0; i < this.embers.length; i++) {
        const e = this.embers[i];
        e.life += dt / e.maxLife;
        e.phase += dt * 4;
        e.x += (e.vx + Math.sin(e.phase) * 14) * dt;
        e.y += e.vy * dt;
        if (e.life >= 1 || e.y < -8) {
          this.embers[i] = this._spawnEmber(false);
        }
      }

      for (let i = 0; i < this.smoke.length; i++) {
        const s = this.smoke[i];
        s.life += dt / s.maxLife;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.scale += dt * 0.35;
        if (s.life >= 1 || s.y < -40) {
          this.smoke[i] = this._spawnSmoke(false);
        }
      }

      for (let i = this.celebration.length - 1; i >= 0; i--) {
        const particle = this.celebration[i];
        particle.life += dt / particle.maxLife;
        particle.vy += particle.gravity * dt;
        particle.vx *= Math.pow(0.985, dt * 60);
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.rotation += particle.spin * dt;
        if (particle.life >= 1) {
          this.celebration.splice(i, 1);
        }
      }
    }

    /**
     * @returns {{ embers: Array<object>, smoke: Array<object>, celebration: Array<object> }}
     */
    getState() {
      return {
        embers: this.embers,
        smoke: this.smoke,
        celebration: this.celebration,
      };
    }

    _spawnEmber(randomY) {
      const rng = this._rng;
      const fromTopFurnace = rng() < 0.35;
      const x = fromTopFurnace
        ? rng() < 0.5
          ? 185 + rng() * 80
          : 695 + rng() * 80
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
      const y = randomY
        ? rng() * this.logicalHeight
        : layer === 'back'
          ? 85 + rng() * 420
          : 510;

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
  }

  Crucible.ParticleSystem = ParticleSystem;
})(window);
