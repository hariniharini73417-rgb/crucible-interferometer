(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  const DEFAULT_STORAGE_KEY = 'g0514_crucible_progression_v1';

  /**
   * Reusable persistent level progression manager backed by localStorage.
   * Tracks unlocked level indices, completed level IDs, and active level selection
   * across browser refreshes for any number of levels.
   */
  class ProgressionManager {
    /**
     * @param {{
     *   totalLevels: number,
     *   storageKey?: string,
     *   storage?: Storage | null
     * }} options
     */
    constructor(options) {
      this.totalLevels = Math.max(1, (options && options.totalLevels) || 1);
      this.storageKey = (options && options.storageKey) || DEFAULT_STORAGE_KEY;
      this.storage = this._resolveStorage(options && options.storage);

      this.highestUnlockedIndex = 0;
      this.currentLevelIndex = 0;
      this.completedIds = new Set();

      this.load();
    }

    /**
     * Updates totalLevels dynamically if additional levels are registered later.
     * @param {number} count
     */
    setTotalLevels(count) {
      this.totalLevels = Math.max(1, count || 1);
      this.highestUnlockedIndex = Math.min(this.highestUnlockedIndex, this.totalLevels - 1);
      this.currentLevelIndex = Math.min(this.currentLevelIndex, this.highestUnlockedIndex);
    }

    isLevelUnlocked(index) {
      return index >= 0 && index < this.totalLevels && index <= this.highestUnlockedIndex;
    }

    isLevelCompleted(levelId) {
      return this.completedIds.has(String(levelId));
    }

    /**
     * Marks a level as completed and unlocks the next sequential level if available.
     * @param {number} levelIndex
     * @param {string} levelId
     * @returns {{ unlockedNewIndex: number | null }}
     */
    completeLevel(levelIndex, levelId) {
      const prevHighest = this.highestUnlockedIndex;
      if (levelId !== undefined && levelId !== null) {
        this.completedIds.add(String(levelId));
      }

      const nextIndex = Math.min(this.totalLevels - 1, levelIndex + 1);
      if (nextIndex > this.highestUnlockedIndex) {
        this.highestUnlockedIndex = nextIndex;
      }

      this.save();
      return {
        unlockedNewIndex: this.highestUnlockedIndex > prevHighest ? this.highestUnlockedIndex : null,
      };
    }

    /**
     * Persists the currently active unlocked level index.
     * @param {number} index
     * @returns {boolean}
     */
    setCurrentLevelIndex(index) {
      if (!this.isLevelUnlocked(index)) return false;
      this.currentLevelIndex = index;
      this.save();
      return true;
    }

    getCurrentLevelIndex() {
      return Math.max(0, Math.min(this.currentLevelIndex, this.highestUnlockedIndex));
    }

    getHighestUnlockedIndex() {
      return this.highestUnlockedIndex;
    }

    resetProgress() {
      this.highestUnlockedIndex = 0;
      this.currentLevelIndex = 0;
      this.completedIds.clear();
      this.save();
    }

    getState() {
      return {
        highestUnlockedIndex: this.highestUnlockedIndex,
        currentLevelIndex: this.currentLevelIndex,
        completedIds: Array.from(this.completedIds),
        totalLevels: this.totalLevels,
      };
    }

    load() {
      if (!this.storage) return;
      try {
        const raw = this.storage.getItem(this.storageKey);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return;

        if (typeof parsed.highestUnlockedIndex === 'number' && Number.isFinite(parsed.highestUnlockedIndex)) {
          this.highestUnlockedIndex = Math.max(
            0,
            Math.min(this.totalLevels - 1, Math.floor(parsed.highestUnlockedIndex))
          );
        }
        if (typeof parsed.currentLevelIndex === 'number' && Number.isFinite(parsed.currentLevelIndex)) {
          this.currentLevelIndex = Math.max(
            0,
            Math.min(this.highestUnlockedIndex, Math.floor(parsed.currentLevelIndex))
          );
        }
        if (Array.isArray(parsed.completedIds)) {
          this.completedIds = new Set(parsed.completedIds.map((id) => String(id)));
        }
      } catch (_err) {
        // Ignore corrupted or blocked storage gracefully
      }
    }

    save() {
      if (!this.storage) return;
      try {
        const payload = JSON.stringify({
          highestUnlockedIndex: this.highestUnlockedIndex,
          currentLevelIndex: this.currentLevelIndex,
          completedIds: Array.from(this.completedIds),
        });
        this.storage.setItem(this.storageKey, payload);
      } catch (_err) {
        // Ignore storage quota or privacy-mode errors gracefully
      }
    }

    _resolveStorage(explicitStorage) {
      if (explicitStorage) return explicitStorage;
      try {
        return global.localStorage || null;
      } catch (_err) {
        return null;
      }
    }
  }

  Crucible.ProgressionManager = ProgressionManager;
})(window);
