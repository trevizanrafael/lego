import { GoldenBrickSystem } from './open-world/GoldenBrickSystem.js';
import { RingRaceSystem } from './open-world/RingRaceSystem.js';
import { FirstStepsGuide } from './open-world/FirstStepsGuide.js';
import { CityWarEvent } from './events/CityWarEvent.js';

const EVENT_BRICKS = { mecha: 'event_mecha', clash: 'event_clash' };

/** Atividades livres do mundo aberto: blocos dourados, corridas, guerra de rua e primeiros passos. */
export class OpenWorldActivities {
  constructor({ world, scene, destructibles, hud }) {
    this.world = world;
    this.hud = hud;
    this.bricks = new GoldenBrickSystem(world, scene, destructibles, hud);
    this.races = new RingRaceSystem(world, scene, hud);
    this.guide = new FirstStepsGuide(world, hud, this.bricks);
    this.cityEvent = new CityWarEvent(world.livingCity.factionWar, hud);
    this.cityEvent.onWin = (kind) => { this._eventBrick = { id: EVENT_BRICKS[kind], wait: 3.4 }; };
    world.openWorld = this;
    this.syncWithProgress();
  }

  /** Total de Blocos Dourados que o mapa inteiro oferece (sem contar o prêmio do banco). */
  get brickTotal() {
    return this.bricks.total + this.races.races.length + Object.keys(EVENT_BRICKS).length;
  }

  /** Chamado depois de carregar um save ou começar jogo novo. */
  syncWithProgress() {
    this._eventBrick = null;
    this.races.cancel(false);
    this.cityEvent.cancel();
    this.bricks.sync();
    this.guide.reset();
    this.setCityActivity(this.hud?.getWorldProgress?.().activity || 'normal');
  }

  setCityActivity(level) {
    this.world.livingCity.factionWar.cityActivity = level;
  }

  /** Pontos para o mapa e o radar. Devolve sempre o mesmo array. */
  getMapMarkers() {
    const out = this._markers || (this._markers = []);
    out.length = 0;
    for (const s of this.bricks.spots) if (!s.collected) out.push({ kind: 'brick', x: s.x, z: s.z });
    for (const r of this.races.races) out.push({ kind: 'race', x: r.route[0].x, z: r.route[0].z, done: Boolean(this.hud?.getWorldProgress?.().raceBest[r.spec.id]) });
    if (this.races.isActive) {
      const { route } = this.races.active;
      const p = route[this.races.index % route.length];
      out.push({ kind: 'target', x: p.x, z: p.z });
    }
    return out;
  }

  _awardPending(dt) {
    const race = this.races.takePendingBrick(dt);
    if (race) this.bricks.award(race);
    if (this._eventBrick && (this._eventBrick.wait -= dt) <= 0) {
      this.bricks.award(this._eventBrick.id);
      this._eventBrick = null;
    }
  }

  update(dt, pos, controller) {
    const wanted = (this.world.livingCity.wantedSystem?.stars || 0) > 0;
    this.bricks.update(dt, pos, controller);
    this.races.update(dt, pos, controller);
    const learning = this.guide.panel.visible;
    this.cityEvent.update(dt, pos, controller, { allowSpontaneous: !wanted && !this.races.isActive && !learning });
    const war = this.world.livingCity.factionWar;
    this.guide.update(dt, pos, controller, this.races.isActive || Boolean(war.objectiveHud?.visible));
    this._awardPending(dt);
  }
}
