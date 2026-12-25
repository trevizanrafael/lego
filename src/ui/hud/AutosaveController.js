import { definePrototypeMethods } from './HudConstantsAndPortraits.js';

/**
 * Salvamento automático da partida:
 *  - a cada `AUTOSAVE_INTERVAL_SEC` de jogo ativo;
 *  - ao trocar de aba, minimizar ou fechar o navegador.
 * Também guarda o último ponto seguro do jogador, para o "Continuar" voltar ao mesmo lugar.
 */
export const AUTOSAVE_INTERVAL_SEC = 60;
/** Evita gravações repetidas quando `visibilitychange` e `pagehide` disparam juntos. */
const EXIT_SAVE_DEBOUNCE_MS = 800;

const isFiniteNum = (v) => typeof v === 'number' && Number.isFinite(v);

export function isValidSavedSpot(pos) {
  return Boolean(pos) && isFiniteNum(pos.x) && isFiniteNum(pos.y) && isFiniteNum(pos.z) && pos.y > -80 && pos.y < 900;
}

/** Ponto do jogador só vale se ele estiver parado no chão, a pé e fora de combate. */
export function captureSafePlayerSpot(controller) {
  const pos = controller?.position;
  if (!pos || !controller.isGrounded) return null;
  if (
    controller.currentVehicle || controller.activeRide || controller.isFlying ||
    controller.isSwimming || controller.fastTravelState?.active
  ) return null;
  const living = controller.world?.livingCity;
  const mode = living?.factionWar?.activeMode;
  if (mode && mode !== 'PEACEFUL_CITY' && mode !== 'ALLY_HQ') return null;
  if ((living?.wantedSystem?.stars || 0) > 0) return null;
  const spot = { x: Number(pos.x), y: Number(pos.y), z: Number(pos.z), yaw: Number(controller.yaw) || 0 };
  return isValidSavedSpot(spot) ? spot : null;
}

export function installAutosaveController(LegoHud) {
  definePrototypeMethods(LegoHud, {
    _initAutosave() {
      this._autosaveAccum = 0;
      this._lastExitSaveMs = -Infinity;
      if (this._autosaveBound || typeof window === 'undefined') return;
      this._autosaveBound = true;
      const saveOnExit = () => {
        const now = Date.now();
        if (now - this._lastExitSaveMs < EXIT_SAVE_DEBOUNCE_MS) return;
        if (this.autosaveNow()) this._lastExitSaveMs = now;
      };
      window.addEventListener?.('pagehide', saveOnExit);
      document.addEventListener?.('visibilitychange', () => { if (document.hidden) saveOnExit(); });
    },

    canAutosave() {
      return Boolean(!this.isTitleScreenActive && !this.isLoadingActive && this._lastController?.world);
    },

    autosaveNow() {
      if (!this.canAutosave()) return false;
      this._autosaveAccum = 0;
      try {
        this.saveCurrentProgress();
        return true;
      } catch (err) {
        console.warn('[Autosave]', err);
        return false;
      }
    },

    updateAutosave(dt) {
      if (!this.canAutosave() || this.isPauseMenuOpen) return;
      this._autosaveAccum = (this._autosaveAccum || 0) + Math.max(0, Math.min(0.25, Number(dt) || 0));
      if (this._autosaveAccum >= AUTOSAVE_INTERVAL_SEC) this.autosaveNow();
    },

    /** Coloca o herói no ponto salvo; jogo novo (ou save sem ponto) volta ao ponto inicial da cidade. */
    placePlayerForSession(slotData, isNewGame = false) {
      const ctl = this._lastController;
      if (!ctl?.position) return false;
      if (!ctl.sessionSpawnPoint) {
        ctl.sessionSpawnPoint = { x: ctl.position.x, y: ctl.position.y, z: ctl.position.z, yaw: Number(ctl.yaw) || 0 };
      }
      const saved = !isNewGame && isValidSavedSpot(slotData?.playerPos) ? slotData.playerPos : null;
      const target = saved || ctl.sessionSpawnPoint;
      if (ctl.currentVehicle) ctl.exitVehicle?.();
      const safe = ctl._resolveSafeSpawnPoint?.(target) || target;
      ctl.position.set?.(safe.x, safe.y, safe.z);
      ctl.velocity?.set?.(0, 0, 0);
      ctl.isGrounded = true;
      ctl.isFlying = false;
      ctl.yaw = Number(target.yaw) || 0;
      ctl.minifigure?.root?.position?.set?.(safe.x, safe.y, safe.z);
      return Boolean(saved);
    }
  });
}
