(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});
  const PARTICLE_LIMITS = {
    moltenSparks: 64,
    embers: 56,
    lavaBubbles: 24,
    smoke: 24,
    gearSparks: 32,
    rippleParticles: 48,
    interferenceEffects: 36,
    completionEffects: 48,
    celebration: 160,
  };
  const PARTICLE_GROUPS = Object.keys(PARTICLE_LIMITS);
  const DYNAMIC_GROUPS = [
    'moltenSparks',
    'lavaBubbles',
    'gearSparks',
    'rippleParticles',
    'interferenceEffects',
    'completionEffects',
    'celebration',
  ];

  function makeRng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  /**
   * Owns bounded, pooled foundry and puzzle particles. Rendering stays in Renderer.
   */
  class ParticleSystem {
    /**
     * @param {{ logicalWidth?: number, logicalHeight?: number }} [options]
     */
    constructor(options = {}) {
      this.logicalWidth = options.logicalWidth || 960;
      this.logicalHeight = options.logicalHeight || 540;
      this._rng = makeRng(9001);
      this._groups = {};
      this._pools = {};
      this._pathMetrics = new WeakMap();
      for (const name of PARTICLE_GROUPS) {
        this._groups[name] = [];
        this._pools[name] = [];
        this[name] = this._groups[name];
      }
      this._state = {
        embers: this.embers,
        floatingEmbers: this.embers,
        smoke: this.smoke,
        moltenSparks: this.moltenSparks,
        lavaBubbles: this.lavaBubbles,
        gearSparks: this.gearSparks,
        rippleParticles: this.rippleParticles,
        interferenceEffects: this.interferenceEffects,
        completionEffects: this.completionEffects,
        celebration: this.celebration,
      };
      this.reset();
    }

    reset() {
      for (const name of PARTICLE_GROUPS) {
        const active = this._groups[name];
        const pool = this._pools[name];
        for (let i = 0; i < active.length && pool.length < PARTICLE_LIMITS[name]; i++) {
          pool.push(active[i]);
        }
        active.length = 0;
      }

      this._rng = makeRng(9001);
      this._pathMetrics = new WeakMap();
      this._bubbleTimer = 0.25;
      for (let i = 0; i < 48; i++) {
        this._add('embers', this._emberConfig(true));
      }
      for (let i = 0; i < 22; i++) {
        this._add('smoke', this._smokeConfig(true));
      }
    }

    spawnMoltenSparks(x, y, count = 12) {
      for (let i = 0; i < count; i++) {
        const angle = -Math.PI * (0.18 + this._rng() * 0.64);
        const speed = 42 + this._rng() * 92;
        this._add('moltenSparks', {
          x: x + (this._rng() - 0.5) * 18,
          y: y - this._rng() * 8,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          gravity: 105,
          life: 0,
          maxLife: 0.55 + this._rng() * 0.55,
          size: 2 + this._rng() * 2,
          phase: this._rng() * Math.PI * 2,
        });
      }
    }

    spawnHazardBurst(x, y) {
      this.spawnMoltenSparks(x, y);
    }

    spawnFloatingEmbers(x, y, count = 6) {
      for (let i = 0; i < count; i++) {
        const ember = this._add('embers', this._emberConfig(false));
        if (!ember) break;
        ember.x = x + (this._rng() - 0.5) * 16;
        ember.y = y + (this._rng() - 0.5) * 10;
      }
    }

    spawnLavaBubble(x, y) {
      return this._add('lavaBubbles', {
        x: x + (this._rng() - 0.5) * 12,
        y,
        originX: x,
        vx: (this._rng() - 0.5) * 7,
        vy: -(14 + this._rng() * 22),
        phase: this._rng() * Math.PI * 2,
        life: 0,
        maxLife: 0.8 + this._rng() * 0.75,
        size: 2 + this._rng() * 2.5,
      });
    }

    spawnSmoke(x, y, count = 3) {
      for (let i = 0; i < count; i++) {
        const smoke = this._add('smoke', this._smokeConfig(false));
        if (!smoke) break;
        smoke.x = x + (this._rng() - 0.5) * 14;
        smoke.y = y + (this._rng() - 0.5) * 8;
      }
    }

    spawnGearSparks(x, y, count = 6) {
      for (let i = 0; i < count; i++) {
        const angle = this._rng() * Math.PI * 2;
        const speed = 28 + this._rng() * 72;
        this._add('gearSparks', {
          x: x + (this._rng() - 0.5) * 10,
          y: y - 10 - this._rng() * 10,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 14,
          gravity: 72,
          life: 0,
          maxLife: 0.35 + this._rng() * 0.35,
          size: 1.5 + this._rng() * 1.5,
          phase: angle,
        });
      }
    }

    spawnSplitterSpark(x, y) {
      this.spawnGearSparks(x, y);
    }

    spawnRippleParticles(path, count = 6) {
      const points = path && path.waypoints;
      if (!Array.isArray(points) || points.length < 2) return;
      const pathMetrics = this._getPathMetrics(path);

      for (let i = 0; i < count; i++) {
        const progress = (i + this._rng() * 0.6) / count;
        const particle = this._add('rippleParticles', {
          x: points[0].x,
          y: points[0].y,
          pathMetrics,
          progress,
          life: 0,
          maxLife: 0.48 + this._rng() * 0.28,
          size: 1.5 + this._rng() * 1.4,
          color: this._rng() < 0.5 ? '#7dd3fc' : '#fef08a',
        });
        if (particle) this._placeOnPath(particle);
      }
    }

    spawnDestructiveInterference(x, y) {
      for (let i = 0; i < 3; i++) {
        this._add('interferenceEffects', {
          x,
          y,
          life: 0,
          maxLife: 0.48 + i * 0.12,
          radius: i * 5,
          size: 1.5,
          color: i === 1 ? '#a7f3d0' : '#34d399',
        });
      }
    }

    spawnCompletionEffect(x, y) {
      const colors = ['#fff2b2', '#fbbf24', '#34d399', '#7dd3fc'];
      for (let i = 0; i < 24; i++) {
        const angle = (i / 24) * Math.PI * 2 + (this._rng() - 0.5) * 0.24;
        const speed = 26 + this._rng() * 54;
        this._add('completionEffects', {
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          gravity: 18,
          life: 0,
          maxLife: 0.8 + this._rng() * 0.55,
          size: 2 + this._rng() * 2,
          color: colors[Math.floor(this._rng() * colors.length)],
          rotation: this._rng() * Math.PI * 2,
        });
      }
    }

    spawnVictoryBurst(x, y) {
      const colors = ['#fff2b2', '#fbbf24', '#34d399', '#7dd3fc', '#ffffff'];
      for (let i = 0; i < 28; i++) {
        const angle = this._rng() * Math.PI * 2;
        const speed = 42 + this._rng() * 112;
        this._add('celebration', {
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
    }

    /**
     * Advances active particles and emits at most one ambient bubble per update.
     * @param {number} dt
     * @param {Array<object>} [channels]
     */
    update(dt, channels = []) {
      if (!Number.isFinite(dt) || dt <= 0) return;

      this._updateAmbient('embers', dt);
      this._updateAmbient('smoke', dt);
      this._bubbleTimer -= dt;
      if (this._bubbleTimer <= 0) {
        this._emitAmbientBubble(channels);
        this._bubbleTimer = 0.55 + this._rng() * 0.8;
      }

      const dragFactor = Math.exp(-1.3 * dt);
      for (const name of DYNAMIC_GROUPS) {
        this._updateGroup(name, dt, dragFactor);
      }
    }

    getState() {
      return this._state;
    }

    _add(group, properties) {
      const active = this._groups[group];
      if (active.length >= PARTICLE_LIMITS[group]) return null;
      const particle = this._pools[group].pop() || {};
      Object.assign(particle, properties);
      active.push(particle);
      return particle;
    }

    _releaseAt(group, index) {
      const active = this._groups[group];
      const particle = active[index];
      active[index] = active[active.length - 1];
      active.pop();
      if (this._pools[group].length < PARTICLE_LIMITS[group]) {
        this._pools[group].push(particle);
      }
    }

    _updateAmbient(group, dt) {
      const active = this._groups[group];
      for (let i = 0; i < active.length; i++) {
        const particle = active[i];
        particle.life += dt / particle.maxLife;
        if (group === 'embers') {
          particle.phase += dt * 4;
          particle.x += (particle.vx + Math.sin(particle.phase) * 14) * dt;
          particle.y += particle.vy * dt;
          if (particle.life >= 1 || particle.y < -8) {
            this._setEmber(particle, false);
          }
        } else {
          particle.phase += dt * 0.9;
          particle.x += (particle.vx + Math.sin(particle.phase) * 4) * dt;
          particle.y += particle.vy * dt;
          particle.scale += dt * 0.35;
          if (particle.life >= 1 || particle.y < -40) {
            this._setSmoke(particle, false);
          }
        }
      }
    }

    _updateGroup(group, dt, dragFactor) {
      const active = this._groups[group];
      const appliesDrag =
        group === 'moltenSparks' ||
        group === 'gearSparks' ||
        group === 'completionEffects' ||
        group === 'celebration';
      for (let i = active.length - 1; i >= 0; i--) {
        const particle = active[i];
        particle.life += dt / particle.maxLife;
        if (particle.life >= 1) {
          this._releaseAt(group, i);
          continue;
        }

        if (group === 'rippleParticles') {
          particle.progress = Math.min(1, particle.progress + dt / particle.maxLife);
          this._placeOnPath(particle);
        } else if (group === 'interferenceEffects') {
          particle.radius += 42 * dt;
        } else {
          if (particle.gravity) particle.vy += particle.gravity * dt;
          if (appliesDrag) particle.vx *= dragFactor;
          if (group === 'lavaBubbles') {
            particle.phase += dt * 5;
            particle.x += (particle.vx + Math.sin(particle.phase) * 5) * dt;
          } else {
            particle.x += particle.vx * dt;
          }
          particle.y += particle.vy * dt;
          if (typeof particle.rotation === 'number') {
            particle.rotation += (particle.spin || 0) * dt;
          }
        }
      }
    }

    _emitAmbientBubble(channels) {
      if (!Array.isArray(channels) || channels.length === 0) return;
      const startIndex = Math.floor(this._rng() * channels.length);
      let channel = null;
      for (let offset = 0; offset < channels.length; offset++) {
        const candidate = channels[(startIndex + offset) % channels.length];
        if (!candidate.seized && !(candidate.isWalkable && candidate.isWalkable())) {
          channel = candidate;
          break;
        }
      }
      if (!channel) return;
      const inset = Math.min(8, channel.width * 0.2);
      const x = channel.x + inset + this._rng() * Math.max(1, channel.width - inset * 2);
      this.spawnLavaBubble(x, channel.y + 4);
    }

    _getPathMetrics(path) {
      let metrics = this._pathMetrics.get(path);
      if (metrics) return metrics;

      const lengths = [];
      const segmentDx = [];
      const segmentDy = [];
      const inverseLengths = [];
      let totalLength = 0;
      for (let i = 1; i < path.waypoints.length; i++) {
        const dx = path.waypoints[i].x - path.waypoints[i - 1].x;
        const dy = path.waypoints[i].y - path.waypoints[i - 1].y;
        const length = Math.sqrt(dx * dx + dy * dy);
        lengths.push(length);
        segmentDx.push(dx);
        segmentDy.push(dy);
        inverseLengths.push(length > 0 ? 1 / length : 0);
        totalLength += length;
      }
      metrics = {
        points: path.waypoints,
        lengths,
        segmentDx,
        segmentDy,
        inverseLengths,
        totalLength,
      };
      this._pathMetrics.set(path, metrics);
      return metrics;
    }

    _placeOnPath(particle) {
      const { points, lengths, segmentDx, segmentDy, inverseLengths, totalLength } =
        particle.pathMetrics;
      let distance = totalLength * particle.progress;
      for (let i = 0; i < lengths.length; i++) {
        const start = points[i];
        const segmentLength = lengths[i];
        if (distance <= segmentLength || i === lengths.length - 1) {
          const ratio = Math.min(1, distance * inverseLengths[i]);
          particle.x = start.x + segmentDx[i] * ratio;
          particle.y = start.y + segmentDy[i] * ratio;
          return;
        }
        distance -= segmentLength;
      }
    }

    _emberConfig(randomY) {
      return this._setEmber({}, randomY);
    }

    _setEmber(particle, randomY) {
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

      particle.x = x;
      particle.y = y;
      particle.vy = -(18 + rng() * 34);
      particle.vx = (rng() - 0.5) * 14;
      particle.phase = rng() * Math.PI * 2;
      particle.life = rng();
      particle.maxLife = 2.2 + rng() * 2.8;
      particle.size = rng() > 0.72 ? 3 : 2;
      return particle;
    }

    _smokeConfig(randomY) {
      return this._setSmoke({}, randomY);
    }

    _setSmoke(particle, randomY) {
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

      particle.x = x;
      particle.y = y;
      particle.vy = -(10 + rng() * 16);
      particle.vx = 4 + (rng() - 0.3) * 10;
      particle.scale = 1.5 + rng() * 2.5;
      particle.phase = rng() * Math.PI * 2;
      particle.life = rng();
      particle.maxLife = 4 + rng() * 4;
      particle.layer = layer;
      return particle;
    }
  }

  Crucible.ParticleSystem = ParticleSystem;
})(window);
