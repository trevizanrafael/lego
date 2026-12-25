import { soundFX } from '../../audio/SoundFX.js';
import {
  BASE_MAGNET_RADIUS, CITY_ACTIVITY_LEVELS, createWorldProgress, getMagnetFactor, getStudMultiplier,
  normalizeWorldProgress, purchaseUpgrade, registerBrick, registerRaceTime
} from '../../progression/WorldProgress.js';
import { definePrototypeMethods } from './HudConstantsAndPortraits.js';

/** Liga o progresso do mundo aberto (blocos, corridas, upgrades) ao HUD, ao save e ao mundo. */
export function installWorldProgressHud(LegoHud) {
  definePrototypeMethods(LegoHud, {
    getWorldProgress() {
      if (!this.worldProgress) this.worldProgress = createWorldProgress();
      return this.worldProgress;
    },

    /** Recebe o que veio do save; `null` começa do zero. */
    applyWorldProgress(raw = null) {
      this.worldProgress = normalizeWorldProgress(raw);
      this._applyUpgradesToWorld();
      this._lastController?.world?.openWorld?.syncWithProgress?.();
    },

    exportWorldProgress() {
      return JSON.parse(JSON.stringify(this.getWorldProgress()));
    },

    _applyUpgradesToWorld() {
      const destructibles = this._lastController?.world?.destructibles;
      if (destructibles) destructibles.magnetRadius = BASE_MAGNET_RADIUS * getMagnetFactor(this.getWorldProgress());
    },

    /** Studs recolhidos no chão: aqui (e só aqui) entra o multiplicador comprado. */
    collectStuds(value, tier = 'silver') {
      this.addStuds(value * getStudMultiplier(this.getWorldProgress()), tier);
    },

    /** Dá um Bloco Dourado uma única vez por `id`. `subtitle` recebe quantos já foram achados. */
    awardGoldenBrick(id, title, subtitle) {
      const progress = this.getWorldProgress();
      if (!registerBrick(progress, id)) return false;
      this.goldenBricks = (this.goldenBricks || 0) + 1;
      soundFX.playTrueHeroFanfare();
      this.showWantedBanner?.(title, subtitle(progress.bricks.length), 'escaped', 3200);
      this.saveCurrentProgress();
      return true;
    },

    recordRaceTime(raceId, seconds) {
      return registerRaceTime(this.getWorldProgress(), raceId, seconds);
    },

    buyWorldUpgrade(key) {
      const res = purchaseUpgrade(key, this.getWorldProgress(), this.totalStuds, this.goldenBricks);
      if (!res.ok) return res;
      this.totalStuds -= res.price;
      this._applyUpgradesToWorld();
      this.saveCurrentProgress();
      return res;
    },

    setCityActivity(level) {
      if (!CITY_ACTIVITY_LEVELS.includes(level)) return;
      this.getWorldProgress().activity = level;
      this._lastController?.world?.openWorld?.setCityActivity?.(level);
    }
  });
}
