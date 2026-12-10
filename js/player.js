(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  const PLAYER_STATES = {
    IDLE: 'idle',
    WALK: 'walk',
    JUMP: 'jump',
    FALL: 'fall',
    INTERACT: 'interact',
  };

  class Player {
    /**
     * @param {{
     *   x?: number,
     *   y?: number,
     *   width?: number,
     *   height?: number,
     *   moveSpeed?: number,
     *   jumpVelocity?: number,
     *   gravity?: number
     * }} [options]
     */
    constructor(options = {}) {
      // Spatial & collision state (bottom-center anchor)
      this.x = options.x || 0;
      this.y = options.y || 0;
      this.prevX = this.x;
      this.prevY = this.y;
      this.width = options.width || 22;
      this.height = options.height || 38;
      this.vx = 0;
      this.vy = 0;

      // Tunable movement & jump physics
      this.moveSpeed = options.moveSpeed || 250;
      this.groundAccel = 2200;
      this.groundDecel = 2500;
      this.airAccel = 1550;
      this.airDecel = 550;
      this.gravity = options.gravity || 1350;
      this.fallGravityMultiplier = 1.25;
      this.maxFallSpeed = 680;
      this.jumpVelocity = options.jumpVelocity || -540;
      this.coyoteDuration = 0.1;
      this.jumpBufferDuration = 0.1;
      this.interactDuration = 0.34;

      // Reusable state flags & timers
      this.facing = 1; // 1 = right, -1 = left
      this.grounded = false;
      this.state = PLAYER_STATES.IDLE;
      this.isInteracting = false;
      this.animTimer = 0;
      this.animFrame = 0;

      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.interactTimer = 0;
      this.dropTimer = 0;

      // Hazard recovery & safe checkpoint tracking
      this.lastSafeX = this.x;
      this.lastSafeY = this.y;
      this.hazardFlashTimer = 0;
      this.hazardCooldown = 0;
    }

    /**
     * Resets the player to a chamber spawn coordinate and clears transient state.
     * @param {number} x
     * @param {number} y
     */
    reset(x, y) {
      this.x = x;
      this.y = y;
      this.prevX = x;
      this.prevY = y;
      this.vx = 0;
      this.vy = 0;
      this.facing = 1;
      this.grounded = false;
      this.state = PLAYER_STATES.IDLE;
      this.isInteracting = false;
      this.animTimer = 0;
      this.animFrame = 0;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.interactTimer = 0;
      this.dropTimer = 0;
      this.lastSafeX = x;
      this.lastSafeY = y;
      this.hazardFlashTimer = 0;
      this.hazardCooldown = 0;
    }

    /**
     * Records a safe grounded platform position for molten-channel hazard recovery.
     */
    markSafePosition() {
      this.lastSafeX = this.x;
      this.lastSafeY = this.y;
    }

    /**
     * Triggers hazard feedback and recovers the explorer to the last safe platform.
     */
    triggerHazard() {
      if (this.hazardCooldown > 0) return false;
      this.hazardFlashTimer = 0.55;
      this.hazardCooldown = 0.65;
      this.x = this.lastSafeX;
      this.y = this.lastSafeY - 6;
      this.prevX = this.x;
      this.prevY = this.y;
      this.vx = 0;
      this.vy = -180;
      this.grounded = false;
      return true;
    }

    /**
     * Triggers the interaction state & animation.
     */
    triggerInteract() {
      this.interactTimer = this.interactDuration;
      this.isInteracting = true;
      this.animTimer = 0;
      this.animFrame = 0;
    }

    /**
     * Updates horizontal movement, jump buffering, coyote time, and gravity.
     * Call Collision.resolvePlayerWorld() afterwards, then updateAnimation(dt).
     * @param {number} dt
     * @param {{
     *   moveX: number,
     *   jumpPressed: boolean,
     *   jumpHeld: boolean,
     *   dropPressed?: boolean,
     *   interactPressed?: boolean
     * }} input
     */
    update(dt, input) {
      this.prevX = this.x;
      this.prevY = this.y;

      const moveX = input && typeof input.moveX === 'number' ? input.moveX : 0;

      if (input && input.interactPressed) {
        this.triggerInteract();
      }

      if (this.interactTimer > 0) {
        this.interactTimer = Math.max(0, this.interactTimer - dt);
        this.isInteracting = this.interactTimer > 0;
      } else {
        this.isInteracting = false;
      }

      if (this.dropTimer > 0) {
        this.dropTimer = Math.max(0, this.dropTimer - dt);
      }
      if (this.hazardFlashTimer > 0) {
        this.hazardFlashTimer = Math.max(0, this.hazardFlashTimer - dt);
      }
      if (this.hazardCooldown > 0) {
        this.hazardCooldown = Math.max(0, this.hazardCooldown - dt);
      }

      // Track coyote time & jump buffer for responsive platforming
      if (this.grounded) {
        this.coyoteTimer = this.coyoteDuration;
      } else {
        this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      }

      if (input && input.jumpPressed) {
        this.jumpBufferTimer = this.jumpBufferDuration;
      } else {
        this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      }

      // Drop through one-way platforms when pressing down while grounded
      if (input && input.dropPressed && this.grounded) {
        this.dropTimer = 0.16;
        this.grounded = false;
        this.coyoteTimer = 0;
      }

      // Smooth horizontal acceleration & deceleration
      const targetVx = moveX * this.moveSpeed;
      const accel = this.grounded
        ? moveX !== 0
          ? this.groundAccel
          : this.groundDecel
        : moveX !== 0
          ? this.airAccel
          : this.airDecel;

      if (this.vx < targetVx) {
        this.vx = Math.min(targetVx, this.vx + accel * dt);
      } else if (this.vx > targetVx) {
        this.vx = Math.max(targetVx, this.vx - accel * dt);
      }

      if (moveX !== 0) {
        this.facing = moveX > 0 ? 1 : -1;
      }

      // Execute buffered / coyote jump
      if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
        this.vy = this.jumpVelocity;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
      }

      // Variable jump height on early key release
      if (input && !input.jumpHeld && this.vy < -180) {
        this.vy *= Math.pow(0.2, dt * 10);
      }

      // Gravity integration
      const gScale = this.vy > 0 ? this.fallGravityMultiplier : 1;
      this.vy = Math.min(this.maxFallSpeed, this.vy + this.gravity * gScale * dt);

      this.x += this.vx * dt;
      this.y += this.vy * dt;
    }

    /**
     * Resolves current reusable animation state and advances frame timing
     * after world collision has updated `grounded` and `vy`.
     * @param {number} dt
     */
    updateAnimation(dt) {
      let nextState = PLAYER_STATES.IDLE;

      if (this.isInteracting) {
        nextState = PLAYER_STATES.INTERACT;
      } else if (!this.grounded) {
        nextState = this.vy < 0 ? PLAYER_STATES.JUMP : PLAYER_STATES.FALL;
      } else if (Math.abs(this.vx) > 18) {
        nextState = PLAYER_STATES.WALK;
      }

      if (nextState !== this.state) {
        this.state = nextState;
        this.animTimer = 0;
        this.animFrame = 0;
      } else {
        this.animTimer += dt;
      }

      if (this.state === PLAYER_STATES.IDLE) {
        this.animFrame = Math.floor(this.animTimer * 2) % 2;
      } else if (this.state === PLAYER_STATES.WALK) {
        this.animFrame = Math.floor(this.animTimer * 10) % 4;
      } else if (this.state === PLAYER_STATES.INTERACT) {
        this.animFrame = Math.floor(this.animTimer * 8) % 2;
      } else {
        this.animFrame = 0;
      }
    }

    /**
     * Returns the player's axis-aligned bounding box.
     * @returns {{ x: number, y: number, width: number, height: number }}
     */
    getBounds() {
      return {
        x: this.x - this.width / 2,
        y: this.y - this.height,
        width: this.width,
        height: this.height,
      };
    }
  }

  Crucible.PLAYER_STATES = PLAYER_STATES;
  Crucible.Player = Player;
})(window);
