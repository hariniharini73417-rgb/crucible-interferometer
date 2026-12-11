(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});
  const STORAGE_KEY = 'g0514_audio_settings_v1';
  const DEFAULT_SETTINGS = {
    muted: false,
    musicVolume: 0.32,
    sfxVolume: 0.68,
  };
  const EVENT_SOUNDS = {
    'splitter:interact': 'splitter-interaction',
    'splitter:move_start': 'splitter-interaction',
    'gear:transfer': 'gear-rotation',
    'ripple:ring_shift': 'ripple-propagation',
    'channel:stabilized': 'destructive-interference',
    'hazard:warning': 'cooling-warning',
    'hazard:critical': 'cooling-critical',
    'hazard:scheduled_warning': 'cooling-warning',
    'hazard:scheduled_active': 'cooling-critical',
    'puzzle:stabilized': 'puzzle-stabilization',
    'level:completed': 'level-completion',
    'puzzle:failed': 'failure',
  };

  function clampVolume(value, fallback) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(0, Math.min(1, number)) : fallback;
  }

  class AudioSystem {
    /**
     * AudioContext creation is deferred until a user gesture for autoplay-policy support.
     * @param {{
     *   document?: Document | null,
     *   storage?: Storage | null,
     *   AudioContext?: Function,
     *   listenForGestures?: boolean
     * }} [options]
     */
    constructor(options = {}) {
      this.document =
        Object.prototype.hasOwnProperty.call(options, 'document')
          ? options.document
          : global.document;
      this.storage = Object.prototype.hasOwnProperty.call(options, 'storage')
        ? options.storage
        : this._getStorage();
      this.AudioContextCtor =
        options.AudioContext || global.AudioContext || global.webkitAudioContext || null;
      this.settings = this._loadSettings();
      this.context = null;
      this.masterGain = null;
      this.musicGain = null;
      this.sfxGain = null;
      this._musicNodes = [];
      this._unlockPromise = null;
      this._unlocked = false;
      this._unsupported = false;
      this._lastEffectAt = Object.create(null);
      this._stepTimer = 0;
      this._controlBindings = [];
      this._disposed = false;
      this.status = 'Audio starts after first interaction';

      this._soundHandler = (event) => this._handleSoundEvent(event.detail);
      this._gestureHandler = () => {
        this.unlock();
      };
      global.addEventListener('crucible:sound', this._soundHandler);
      if (options.listenForGestures !== false) {
        global.addEventListener('pointerdown', this._gestureHandler, true);
        global.addEventListener('keydown', this._gestureHandler, true);
      }

      this._bindControls();
      this._syncControls();
      this._setStatus(this.status);
    }

    unlock() {
      if (this._unsupported) return Promise.resolve(false);
      if (this._unlocked && this.context && this.context.state !== 'suspended') {
        return Promise.resolve(true);
      }
      if (this._unlockPromise) return this._unlockPromise;

      if (!this.context) {
        if (typeof this.AudioContextCtor !== 'function') {
          this._unsupported = true;
          this._setStatus('Web Audio is unavailable in this browser');
          return Promise.resolve(false);
        }
        try {
          this._createAudioGraph();
        } catch (error) {
          this._unsupported = true;
          this._setStatus('Audio could not be initialized');
          console.warn('Crucible audio initialization failed:', error);
          return Promise.resolve(false);
        }
      }

      let resume;
      try {
        resume =
          this.context.state === 'suspended' && typeof this.context.resume === 'function'
            ? this.context.resume()
            : Promise.resolve();
      } catch (error) {
        this._setStatus('Tap or press a key to enable audio');
        console.warn('Crucible audio could not resume:', error);
        return Promise.resolve(false);
      }

      this._unlockPromise = Promise.resolve(resume)
        .then(() => {
          if (this.context.state === 'suspended' || this.context.state === 'closed') {
            this._setStatus('Tap or press a key to enable audio');
            return false;
          }
          this._unlocked = true;
          this._startMusic();
          this._applyVolumes();
          this._setStatus(this.settings.muted ? 'Audio muted' : 'Foundry audio active');
          return true;
        })
        .catch((error) => {
          this._setStatus('Tap or press a key to enable audio');
          console.warn('Crucible audio playback was blocked:', error);
          return false;
        })
        .finally(() => {
          this._unlockPromise = null;
        });

      return this._unlockPromise;
    }

    updateMovement(speed, grounded, dt) {
      if (!grounded || Math.abs(speed) < 38) {
        this._stepTimer = 0;
        return;
      }
      this._stepTimer -= Math.max(0, dt);
      if (this._stepTimer > 0) return;

      const intensity = Math.min(1, Math.abs(speed) / 250);
      this.playEffect('player-movement', intensity);
      this._stepTimer = 0.34;
    }

    playEffect(name, intensity = 1) {
      if (
        !this._unlocked ||
        !this.context ||
        this.settings.muted ||
        this.settings.sfxVolume <= 0
      ) {
        return false;
      }

      const now = this.context.currentTime;
      const cooldown = name === 'cooling-warning' || name === 'cooling-critical' ? 0.55 : 0.07;
      const lastPlayed = this._lastEffectAt[name];
      if (typeof lastPlayed === 'number' && now - lastPlayed < cooldown) return false;
      this._lastEffectAt[name] = now;
      const strength = Math.max(0.15, Math.min(1, intensity));

      switch (name) {
        case 'player-movement':
          this._tone(92, 54, 0.075, 0.12 * strength, 'sine');
          break;
        case 'splitter-interaction':
          this._tone(580, 280, 0.14, 0.2 * strength, 'triangle');
          this._tone(1120, 620, 0.055, 0.07 * strength, 'sine', 0.015);
          break;
        case 'gear-rotation':
          this._tone(150, 88, 0.24, 0.13 * strength, 'sawtooth');
          this._tone(310, 190, 0.18, 0.07 * strength, 'triangle', 0.035);
          break;
        case 'ripple-propagation':
          this._tone(720, 260, 0.36, 0.13 * strength, 'sine');
          this._tone(480, 880, 0.24, 0.055 * strength, 'triangle', 0.035);
          break;
        case 'destructive-interference':
          this._tone(510, 92, 0.42, 0.16 * strength, 'sine');
          break;
        case 'cooling-warning':
          this._tone(760, 700, 0.16, 0.13 * strength, 'square');
          this._tone(760, 700, 0.16, 0.13 * strength, 'square', 0.22);
          break;
        case 'cooling-critical':
          this._tone(880, 520, 0.34, 0.18 * strength, 'square');
          break;
        case 'puzzle-stabilization':
          this._chord([330, 440, 554], 0.58, 0.11 * strength);
          break;
        case 'level-completion':
          this._chord([440, 554, 659, 880], 0.82, 0.12 * strength, 0.12);
          break;
        case 'failure':
          this._tone(220, 55, 0.72, 0.22 * strength, 'triangle');
          this._tone(110, 48, 0.55, 0.1 * strength, 'sine', 0.08);
          break;
        default:
          return false;
      }
      return true;
    }

    setMuted(muted) {
      this.settings.muted = Boolean(muted);
      this._applyVolumes();
      this._persistSettings();
      this._syncControls();
      this._setStatus(
        this.settings.muted
          ? 'Audio muted'
          : this._unlocked
            ? 'Foundry audio active'
            : 'Audio starts after first interaction'
      );
    }

    setMusicVolume(volume) {
      this.settings.musicVolume = clampVolume(volume, DEFAULT_SETTINGS.musicVolume);
      this._applyVolumes();
      this._persistSettings();
      this._syncControls();
    }

    setSfxVolume(volume) {
      this.settings.sfxVolume = clampVolume(volume, DEFAULT_SETTINGS.sfxVolume);
      this._applyVolumes();
      this._persistSettings();
      this._syncControls();
    }

    dispose() {
      if (this._disposed) return Promise.resolve();
      this._disposed = true;
      global.removeEventListener('crucible:sound', this._soundHandler);
      global.removeEventListener('pointerdown', this._gestureHandler, true);
      global.removeEventListener('keydown', this._gestureHandler, true);
      for (const binding of this._controlBindings) {
        binding.element.removeEventListener(binding.type, binding.handler);
      }
      this._controlBindings.length = 0;
      for (const node of this._musicNodes) {
        if (typeof node.stop === 'function') {
          try {
            node.stop();
          } catch (error) {
            if (error.name !== 'InvalidStateError') throw error;
          }
        }
        if (typeof node.disconnect === 'function') node.disconnect();
      }
      if (this.context && typeof this.context.close === 'function') {
        return this.context.close();
      }
      return Promise.resolve();
    }

    _createAudioGraph() {
      this.context = new this.AudioContextCtor();
      this.masterGain = this.context.createGain();
      this.musicGain = this.context.createGain();
      this.sfxGain = this.context.createGain();
      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.context.destination);
      this._applyVolumes();
    }

    _startMusic() {
      if (this._musicNodes.length > 0) return;
      const context = this.context;
      const now = context.currentTime;
      const voices = [
        { frequency: 55, type: 'sine', gain: 0.12, detune: 0 },
        { frequency: 82.4, type: 'triangle', gain: 0.035, detune: -4 },
        { frequency: 110, type: 'sine', gain: 0.018, detune: 3 },
      ];

      for (const voice of voices) {
        const oscillator = context.createOscillator();
        const filter = context.createBiquadFilter();
        const gain = context.createGain();
        oscillator.type = voice.type;
        oscillator.frequency.setValueAtTime(voice.frequency, now);
        oscillator.detune.setValueAtTime(voice.detune, now);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(420, now);
        gain.gain.setValueAtTime(voice.gain, now);
        oscillator.connect(filter);
        filter.connect(gain);
        gain.connect(this.musicGain);
        oscillator.start(now);
        this._musicNodes.push(oscillator, filter, gain);
      }

      const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const samples = buffer.getChannelData(0);
      let seed = 7521;
      for (let i = 0; i < samples.length; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        samples[i] = (seed / 2147483648 - 1) * 0.3;
      }
      const noise = context.createBufferSource();
      const noiseFilter = context.createBiquadFilter();
      const noiseGain = context.createGain();
      noise.buffer = buffer;
      noise.loop = true;
      noiseFilter.type = 'lowpass';
      noiseFilter.frequency.setValueAtTime(700, now);
      noiseGain.gain.setValueAtTime(0.035, now);
      noise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(this.musicGain);
      noise.start(now);
      this._musicNodes.push(noise, noiseFilter, noiseGain);
    }

    _tone(startFrequency, endFrequency, duration, volume, type, delay = 0) {
      const context = this.context;
      const start = context.currentTime + delay;
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      const peak = Math.max(0.0001, volume);
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(startFrequency, start);
      oscillator.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFrequency),
        start + duration
      );
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.exponentialRampToValueAtTime(peak, start + 0.012);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(envelope);
      envelope.connect(this.sfxGain);
      oscillator.onended = () => {
        oscillator.disconnect();
        envelope.disconnect();
      };
      oscillator.start(start);
      oscillator.stop(start + duration + 0.02);
    }

    _chord(frequencies, duration, volume, delay = 0) {
      for (const frequency of frequencies) {
        this._tone(frequency, frequency * 1.015, duration, volume, 'sine', delay);
      }
    }

    _handleSoundEvent(event) {
      if (!event || !event.type) return;
      const effect = EVENT_SOUNDS[event.type];
      if (effect) this.playEffect(effect);
    }

    _bindControls() {
      if (!this.document) return;
      this.controls = {
        mute: this.document.getElementById('audio-mute'),
        music: this.document.getElementById('audio-music-volume'),
        musicValue: this.document.getElementById('audio-music-value'),
        sfx: this.document.getElementById('audio-sfx-volume'),
        sfxValue: this.document.getElementById('audio-sfx-value'),
        status: this.document.getElementById('audio-status'),
      };
      if (this.controls.mute) {
        const handler = () => {
          this.setMuted(!this.settings.muted);
        };
        this.controls.mute.addEventListener('click', handler);
        this._controlBindings.push({ element: this.controls.mute, type: 'click', handler });
      }
      if (this.controls.music) {
        const handler = () => {
          this.setMusicVolume(this.controls.music.value);
        };
        this.controls.music.addEventListener('input', handler);
        this._controlBindings.push({ element: this.controls.music, type: 'input', handler });
      }
      if (this.controls.sfx) {
        const handler = () => {
          this.setSfxVolume(this.controls.sfx.value);
        };
        this.controls.sfx.addEventListener('input', handler);
        this._controlBindings.push({ element: this.controls.sfx, type: 'input', handler });
      }
    }

    _syncControls() {
      if (!this.controls) return;
      if (this.controls.mute) {
        this.controls.mute.textContent = this.settings.muted ? 'Unmute' : 'Mute';
        this.controls.mute.setAttribute('aria-pressed', String(this.settings.muted));
      }
      if (this.controls.music) {
        this.controls.music.value = String(this.settings.musicVolume);
      }
      if (this.controls.musicValue) {
        this.controls.musicValue.textContent = `${Math.round(this.settings.musicVolume * 100)}%`;
      }
      if (this.controls.sfx) {
        this.controls.sfx.value = String(this.settings.sfxVolume);
      }
      if (this.controls.sfxValue) {
        this.controls.sfxValue.textContent = `${Math.round(this.settings.sfxVolume * 100)}%`;
      }
    }

    _applyVolumes() {
      if (!this.context || !this.masterGain) return;
      const now = this.context.currentTime;
      this._rampGain(this.masterGain, this.settings.muted ? 0 : 1, now);
      this._rampGain(this.musicGain, this.settings.musicVolume, now);
      this._rampGain(this.sfxGain, this.settings.sfxVolume, now);
    }

    _rampGain(node, value, now) {
      if (!node || !node.gain) return;
      const param = node.gain;
      if (typeof param.cancelScheduledValues === 'function') {
        param.cancelScheduledValues(now);
      }
      if (typeof param.setTargetAtTime === 'function') {
        param.setTargetAtTime(value, now, 0.035);
      } else {
        param.value = value;
      }
    }

    _loadSettings() {
      const settings = { ...DEFAULT_SETTINGS };
      if (!this.storage) return settings;
      try {
        const stored = this.storage.getItem(STORAGE_KEY);
        if (!stored) return settings;
        const parsed = JSON.parse(stored);
        if (typeof parsed.muted === 'boolean') settings.muted = parsed.muted;
        settings.musicVolume = clampVolume(parsed.musicVolume, settings.musicVolume);
        settings.sfxVolume = clampVolume(parsed.sfxVolume, settings.sfxVolume);
      } catch (error) {
        console.warn('Crucible audio settings could not be read:', error);
      }
      return settings;
    }

    _persistSettings() {
      if (!this.storage) return;
      try {
        this.storage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
      } catch (error) {
        console.warn('Crucible audio settings could not be saved:', error);
      }
    }

    _getStorage() {
      try {
        return global.localStorage || null;
      } catch (error) {
        console.warn('Crucible audio settings storage is unavailable:', error);
        return null;
      }
    }

    _setStatus(message) {
      this.status = message;
      if (this.controls && this.controls.status) {
        this.controls.status.textContent = message;
      }
    }
  }

  Crucible.AudioSystem = AudioSystem;
})(window);
