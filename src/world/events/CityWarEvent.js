import { soundFX } from '../../audio/SoundFX.js';
import { getTerritoryZoneAt, FACTION_THEME } from '../factions/TerritoryZonesAndConfigs.js';
import { findClearGround } from '../open-world/ClearSpotFinder.js';
import { openWorldTexts } from '../open-world/OpenWorldTexts.js';
import { WaveDirector, WAVE_STATE, buildFactionSquad } from './WaveDirector.js';

// ============================================================================
// GUERRA NA CIDADE NEUTRA
//   clash: grupo rival aparece na rua e troca tiro com o time do jogador.
//   mecha: invasão da A.R.E.S. em três ondas, com o Mecha Gigante no fim.
// Usa a mesma IA de combate das invasões, com uma zona temporária ao redor do ponto.
// ============================================================================
const LEAVE_RADIUS = 170;
const TERRITORY_MARGIN = 60;
/** Segundos até o próximo confronto espontâneo, por ritmo da cidade. */
const CLASH_INTERVAL = { peace: Infinity, normal: 360, war: 110 };
const FIRST_CLASH_DELAY = 150;

export class CityWarEvent {
  constructor(factionWar, hud) {
    this.fw = factionWar;
    this.hud = hud;
    this.kind = null;
    this.zoneState = null;
    this.director = null;
    this.clashTimer = FIRST_CLASH_DELAY;
    factionWar.cityEvent = this;
  }

  get isEngaged() {
    return Boolean(this.zoneState);
  }

  /** Só em terreno aberto da cidade neutra, a pé ou de carro, sem outro evento rolando. */
  canStart(pos, controller) {
    const fw = this.fw;
    if (this.isEngaged || fw.isInvasionActive || fw.activeMode !== 'PEACEFUL_CITY') return false;
    if (fw.bankHeist.isActive || fw.counterAttack.isActive || !FACTION_THEME[fw.playerFaction]) return false;
    if (getTerritoryZoneAt(pos.x, pos.z, TERRITORY_MARGIN)) return false;
    if (controller?.isFlying || controller?.activeRide || controller?.isSwimming || controller?.fastTravelState?.active) return false;
    const ground = fw.world.getTerrainHeightAt(pos.x, pos.z);
    return pos.y > ground - 1.5 && pos.y < ground + 6;
  }

  _pickCenter(pos, yaw) {
    const world = this.fw.world;
    for (const turn of [0, 0.7, -0.7, 1.5, -1.5, Math.PI]) {
      const a = (yaw || 0) + turn;
      const spot = findClearGround(world, pos.x - Math.sin(a) * 52, pos.z - Math.cos(a) * 52, { radius: 3, maxRadius: 18 });
      if (!spot || Math.abs(spot.y - pos.y) > 7) continue;
      if (Math.hypot(spot.x - pos.x, spot.z - pos.z) < 32 || getTerritoryZoneAt(spot.x, spot.z, 30)) continue;
      return spot;
    }
    return null;
  }

  start(kind, pos, controller) {
    const fw = this.fw;
    if (!this.canStart(pos, controller)) return false;
    const center = this._pickCenter(pos, controller?.yaw);
    if (!center) return false;
    const t = openWorldTexts(this.hud);
    const rivals = Object.keys(FACTION_THEME).filter((f) => f !== fw.playerFaction);
    this.enemy = kind === 'mecha' ? 'ares' : rivals[Math.floor(Math.random() * rivals.length)];
    this.kind = kind;
    this.center = center;
    fw._cleanupActiveZoneUnits();
    fw._prewarmWarPoolsOnce?.();
    fw.activeZoneId = 'city';
    fw.activeMode = 'CITY_EVENT';
    fw.isInvasionActive = true;
    this.zoneState = {
      id: 'city',
      spec: { title: kind === 'mecha' ? t.mechaTag : t.clashTag, bossCourtyard: center, safeExitGate: { x: pos.x, z: pos.z } },
      outposts: [], captureZones: [], activeIndex: 0, conqueredByPlayer: true, bossPhaseTriggered: false
    };
    fw.activeWarzones.push({ x: center.x, z: center.z, outpostId: 'city_event' });
    fw.livingCity.triggerPedestrianPanicNear?.(center, 72);

    for (let i = 0; i < (kind === 'mecha' ? 4 : 3); i++) {
      fw._spawnCombatUnit({
        faction: fw.playerFaction,
        role: i === 1 ? 'medic' : 'rifleman',
        x: pos.x + (center.x - pos.x) * 0.3 + (i - 1) * 3,
        z: pos.z + (center.z - pos.z) * 0.3 + (i % 2) * 3,
        forceAllied: true
      });
    }
    const f = this.enemy;
    this.director = new WaveDirector({
      breakTime: 7,
      firstBreak: 0.1,
      maxAlive: 9,
      waves: kind === 'mecha'
        ? [{ roles: buildFactionSquad(f, 1) }, { roles: ['brute', 'brute', 'special'] }, { roles: ['boss', ...buildFactionSquad(f, 1)] }]
        : [{ roles: [...buildFactionSquad(f, 1), 'rifleman'] }, { roles: buildFactionSquad(f, 2) }]
    });
    this.director.start();

    const theme = fw.getFactionTheme(f);
    const title = kind === 'mecha' ? t.mechaTitle : t.clashTitle(theme.shortTag);
    const dist = Math.round(Math.hypot(center.x - pos.x, center.z - pos.z) / 10) * 10;
    soundFX.playRadioAlertSiren?.();
    fw.objectiveHud?.show({ tag: this.zoneState.spec.title, title, accent: theme.color });
    fw.objectiveHud?.setTimer(null);
    this.hud?.showWantedBanner?.(this.zoneState.spec.title, kind === 'mecha' ? t.mechaSub : t.clashSub(dist), 'pursuit', 3400);
    return true;
  }

  _spawnEnemy(role) {
    const a = Math.random() * Math.PI * 2;
    const r = role === 'boss' ? 0 : 5 + Math.random() * 6;
    return this.fw._spawnCombatUnit({
      faction: this.enemy, role, forceAllied: false,
      x: this.center.x + Math.cos(a) * r, z: this.center.z + Math.sin(a) * r,
      patrolAnchor: { x: this.center.x, z: this.center.z }
    });
  }

  /** Conta o tempo até o próximo confronto e conduz o que estiver rolando. */
  update(dt, pos, controller, { allowSpontaneous = true } = {}) {
    if (this.isEngaged) return this._updateActive(dt, pos);
    const interval = CLASH_INTERVAL[this.fw.cityActivity] ?? CLASH_INTERVAL.normal;
    if (interval === Infinity) return;
    this.clashTimer = Math.min(this.clashTimer - dt, interval);
    if (this.clashTimer > 0) return;
    if (allowSpontaneous && this.start('clash', pos, controller)) this.clashTimer = interval;
    else this.clashTimer = 8;
  }

  _updateActive(dt, pos) {
    const t = openWorldTexts(this.hud);
    if (this.fw.activeMode !== 'CITY_EVENT') return this._reset(false);
    if (Math.hypot(pos.x - this.center.x, pos.z - this.center.z) > LEAVE_RADIUS) {
      this._reset(true);
      this.hud?.showWantedBanner?.(t.eventLeft, t.eventLeftSub, 'busted', 2600);
      return;
    }
    for (const role of this.director.update(dt)) this.director.register(this._spawnEnemy(role));
    const d = this.director;
    if (d.state === WAVE_STATE.DONE) return this._win();
    const panel = this.fw.objectiveHud;
    const roles = d.currentWave?.roles.length || 1;
    const alive = d.aliveCount() + d.pending.length;
    panel?.setWave(Math.max(1, d.waveNumber), d.totalWaves, t.wave);
    if (d.state === WAVE_STATE.BREAK) {
      panel?.setProgress(1, 'neutral');
      panel?.setStatus(t.nextWaveIn(Math.ceil(d.breakRemaining())), 'ok');
    } else {
      panel?.setProgress(1 - alive / roles, 'capture');
      panel?.setStatus(t.enemiesLeft(alive), '');
    }
  }

  _win() {
    const t = openWorldTexts(this.hud);
    const { kind, center, fw } = this;
    const tiers = kind === 'mecha' ? ['purple', 'purple', 'purple', 'blue', 'blue', 'gold'] : ['blue', 'blue', 'gold'];
    for (let i = 0; i < tiers.length * 2; i++) {
      const a = (i / (tiers.length * 2)) * Math.PI * 2;
      const x = center.x + Math.cos(a) * 3, z = center.z + Math.sin(a) * 3;
      fw.destructibles.spawnAmbientStud(x, fw._groundAt(x, z, center.y + 1) + 0.7, z, tiers[i % tiers.length]);
    }
    this._reset(true);
    soundFX.playTrueHeroFanfare?.();
    this.hud?.showWantedBanner?.(kind === 'mecha' ? t.mechaWin : t.clashWin, t.eventWinSub, 'escaped', 3200);
    this.onWin?.(kind);
  }

  onPlayerDown() {
    const t = openWorldTexts(this.hud);
    const state = this.zoneState;
    this._reset(false);
    this.fw._failInvasion(state, t.playerDown, t.playerDownSub);
  }

  /** Encerra sem prêmio (troca de save, troca de facção...). */
  cancel() {
    if (this.isEngaged) this._reset(true);
  }

  _reset(releaseCity) {
    const fw = this.fw;
    this.zoneState = null;
    this.director = null;
    this.kind = null;
    if (!releaseCity) return;
    fw.objectiveHud?.hide();
    if (fw.activeMode !== 'CITY_EVENT') return;
    fw._cleanupActiveZoneUnits();
    fw.activeZoneId = null;
    fw.activeMode = 'PEACEFUL_CITY';
    fw.isInvasionActive = false;
  }
}
