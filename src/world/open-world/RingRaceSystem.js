import * as THREE from 'three';
import { ObjectiveHud } from '../../ui/ObjectiveHud.js';
import { soundFX } from '../../audio/SoundFX.js';
import { isAirVehicleCategory } from '../../controls/player/gamepad/GamepadBindings.js';
import { RACE_SPECS, racePointToWorld } from './BrickAndRaceData.js';
import { isSpotClear } from './ClearSpotFinder.js';
import { openWorldTexts, formatRaceTime } from './OpenWorldTexts.js';

const RING = { car: { visual: 6, reach: 14 }, air: { visual: 14, reach: 19 } };
const START_HOLD_SEC = 1.0;
const COUNTDOWN_SEC = 3;
const OUT_OF_VEHICLE_SEC = 8;
const RESTART_COOLDOWN_SEC = 6;
const HINT_COOLDOWN_SEC = 20;
export const RACE_REWARDS = Object.freeze({ gold: 60000, silver: 30000, bronze: 15000 });
const MEDAL_ORDER = ['gold', 'silver', 'bronze'];

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

export function medalForTime(spec, seconds) {
  const i = spec.medals.findIndex((limit) => seconds <= limit);
  return i === -1 ? null : MEDAL_ORDER[i];
}

/** Traçado em metros. Na rua, desvia lateralmente de poste/pilar mantendo o ponto na pista. */
export function resolveRaceRoute(world, spec) {
  return spec.points.map((raw) => {
    const p = racePointToWorld(raw);
    if (spec.kind === 'air') return p;
    const free = { radius: 3.5, height: 4 };
    for (const off of [0, 5, -5, 9, -9]) {
      for (const [ox, oz] of [[off, 0], [0, off], [off, off]]) {
        const spot = isSpotClear(world, p.x + ox, p.z + oz, free);
        if (spot) return spot;
      }
    }
    return { x: p.x, z: p.z, y: world.getSurfaceHeightAt(p.x, p.z, 1) };
  });
}

/** Distância do ponto ao trecho percorrido no frame (não deixa passar batido em alta velocidade). */
function distanceToStep(p, a, b, ignoreY) {
  const ay = ignoreY ? p.y : a.y, by = ignoreY ? p.y : b.y;
  const dx = b.x - a.x, dy = by - ay, dz = b.z - a.z;
  const len = dx * dx + dy * dy + dz * dz;
  const t = len > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - ay) * dy + (p.z - a.z) * dz) / len)) : 0;
  return Math.hypot(p.x - a.x - dx * t, p.y - ay - dy * t, p.z - a.z - dz * t);
}

export class RingRaceSystem {
  constructor(world, scene, hud) {
    this.world = world;
    this.hud = hud;
    this.races = RACE_SPECS.map((spec) => ({ spec, route: resolveRaceRoute(world, spec) }));
    this.state = 'IDLE'; // IDLE | COUNTDOWN | RUNNING
    this.active = null;
    this.index = 0;
    this.elapsed = 0;
    this._hold = 0;
    this._timer = 0;
    this._outTime = 0;
    this._cooldown = 0;
    this._hintCooldown = 0;
    this._clock = 0;
    this._prev = null;
    this.panel = new ObjectiveHud(globalThis.document, 'race-hud');
    this._buildMeshes(scene);
  }

  get isActive() {
    return this.state !== 'IDLE';
  }

  _buildMeshes(scene) {
    const geo = new THREE.TorusGeometry(1, 0.055, 8, 40);
    const mk = (color, opacity) => {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, fog: false });
      mat.userData.isDynamicMaterial = true;
      return mat;
    };
    this.startRings = new THREE.InstancedMesh(geo, mk(0xfacc15, 0.85), this.races.length);
    this.startRings.frustumCulled = false;
    this.targetRing = new THREE.Mesh(geo, mk(0xfacc15, 0.95));
    this.nextRing = new THREE.Mesh(geo, mk(0xe7e2d6, 0.4));
    for (const mesh of [this.startRings, this.targetRing, this.nextRing]) {
      mesh.castShadow = false;
      mesh.userData.isDynamic = true;
      scene.add(mesh);
    }
    this.targetRing.visible = this.nextRing.visible = false;
    this._syncStartRings();
  }

  /** Direção média entre a chegada e a saída: nas esquinas o anel fica visível dos dois lados. */
  _headingAt(route, i) {
    const a = route[(i + route.length - 1) % route.length], b = route[(i + 1) % route.length];
    return Math.atan2(b.x - a.x, b.z - a.z);
  }

  _ringCenterY(kind, p) {
    return kind === 'car' ? p.y + RING.car.visual * 0.72 : p.y;
  }

  _syncStartRings() {
    this.races.forEach(({ spec, route }, i) => {
      const p = route[0];
      _q.setFromAxisAngle(_up, this._headingAt(route, 0));
      _m.compose(_p.set(p.x, this._ringCenterY(spec.kind, p), p.z), _q, _s.setScalar(this.isActive ? 0 : RING[spec.kind].visual));
      this.startRings.setMatrixAt(i, _m);
    });
    this.startRings.instanceMatrix.needsUpdate = true;
  }

  _placeRing(mesh, idx) {
    const { spec, route } = this.active;
    mesh.visible = idx <= route.length;
    if (!mesh.visible) return;
    const p = route[idx % route.length];
    mesh.position.set(p.x, this._ringCenterY(spec.kind, p), p.z);
    mesh.rotation.y = this._headingAt(route, idx % route.length);
    mesh.scale.setScalar(RING[spec.kind].visual);
    mesh.updateMatrixWorld(true);
  }

  _canRace(kind, controller) {
    const category = controller?.currentVehicle?.mesh?.userData?.vehicleSpec?.category;
    const inAir = isAirVehicleCategory(category);
    if (kind === 'air') return Boolean(inAir || controller?.isFlying);
    return Boolean(controller?.currentVehicle && !inAir && category !== 'boat');
  }

  _raceName(race) {
    return race.spec.name[this.hud?.settings?.language] || race.spec.name['pt-BR'];
  }

  _busyElsewhere() {
    return Boolean(this.world.livingCity?.factionWar?.isInvasionActive);
  }

  update(dt, pos, controller) {
    this._clock += dt;
    this._cooldown = Math.max(0, this._cooldown - dt);
    this._hintCooldown = Math.max(0, this._hintCooldown - dt);
    const prev = this._prev || { x: pos.x, y: pos.y, z: pos.z };
    if (this.state === 'IDLE') this._updateIdle(dt, pos, controller);
    else if (this.state === 'COUNTDOWN') this._updateCountdown(dt, pos, controller);
    else this._updateRunning(dt, prev, pos, controller);
    this._prev = { x: pos.x, y: pos.y, z: pos.z };
  }

  _updateIdle(dt, pos, controller) {
    let near = null;
    for (const race of this.races) {
      const p = race.route[0];
      const dy = Math.abs(pos.y - p.y);
      if (Math.hypot(pos.x - p.x, pos.z - p.z) < RING[race.spec.kind].reach && dy < RING[race.spec.kind].reach) { near = race; break; }
    }
    if (!near || this._cooldown > 0 || this._busyElsewhere()) {
      this._hold = 0;
      return;
    }
    const t = openWorldTexts(this.hud);
    const { kind } = near.spec;
    if (!this._canRace(kind, controller)) {
      this._hint(near, kind === 'car' ? t.raceNeedCar : t.raceNeedAir);
      return;
    }
    if (kind === 'air') return this._begin(near);
    // Carro só larga parado: atravessar o anel no trânsito não começa corrida sem querer.
    if (controller.getHorizontalSpeed() > 5) {
      this._hold = 0;
      this._hint(near, t.raceStopHere);
      return;
    }
    this._hold += dt;
    if (this._hold >= START_HOLD_SEC) this._begin(near);
  }

  _hint(race, sub) {
    if (this._hintCooldown > 0) return;
    this._hintCooldown = HINT_COOLDOWN_SEC;
    this.hud?.showWantedBanner?.(this._raceName(race), sub, 'pursuit', 2600);
  }

  _begin(race) {
    const t = openWorldTexts(this.hud);
    this.active = race;
    this.index = 1;
    this.elapsed = 0;
    this._hold = 0;
    this._outTime = 0;
    const flying = race.spec.kind === 'air';
    this.state = flying ? 'RUNNING' : 'COUNTDOWN';
    this._timer = flying ? 0 : COUNTDOWN_SEC;
    this._syncStartRings();
    this._placeRing(this.targetRing, 1);
    this._placeRing(this.nextRing, 2);
    this.panel.show({ tag: t.raceTag[race.spec.kind], title: this._raceName(race), accent: '#facc15' });
    this.panel.setTimer(race.spec.medals[2]);
    this.panel.setProgress(0, 'capture');
    this.panel.setStatus(flying ? t.raceGo : t.raceGetReady, 'ok');
    this.panel.setWave(1, race.route.length, t.raceRing);
    soundFX.playHeroSwap?.();
  }

  _updateCountdown(dt, pos, controller) {
    const t = openWorldTexts(this.hud);
    if (!this._canRace('car', controller)) return this.cancel(true);
    const start = this.active.route[0];
    // Quem queima a largada volta para o anel.
    if (Math.hypot(pos.x - start.x, pos.z - start.z) > RING.car.reach + 8) return this.cancel(true);
    const before = Math.ceil(this._timer);
    this._timer -= dt;
    const now = Math.ceil(this._timer);
    if (now !== before) soundFX.playHitmarkerTick?.();
    if (this._timer > 0) this.panel.setStatus(`${t.raceGetReady} ${now}`, 'capture');
    else {
      this.state = 'RUNNING';
      this.panel.setStatus(t.raceGo, 'ok');
      soundFX.playHeroSwap?.();
    }
  }

  _updateRunning(dt, prev, pos, controller) {
    const t = openWorldTexts(this.hud);
    const { spec, route } = this.active;
    if (this._busyElsewhere()) return this.cancel(true);
    this.elapsed += dt;
    const left = spec.medals[2] - this.elapsed;
    this.panel.setTimer(left);
    if (left <= 0) return this._stop(t.raceTimeUp, t.raceTryAgain, 'busted');

    const target = route[this.index % route.length];
    const canScore = this._canRace(spec.kind, controller);
    if (canScore) this._outTime = 0;
    else {
      this._outTime += dt;
      const s = Math.ceil(OUT_OF_VEHICLE_SEC - this._outTime);
      if (s <= 0) return this.cancel(true);
      this.panel.setStatus(spec.kind === 'car' ? t.raceBackToCar(s) : t.raceBackToAir(s), 'danger');
      return;
    }
    const car = spec.kind === 'car';
    if (distanceToStep(target, prev, pos, car) < RING[spec.kind].reach) return this._passRing();
    const dist = Math.hypot(pos.x - target.x, pos.z - target.z, car ? 0 : pos.y - target.y);
    this.panel.setStatus(t.raceNext(Math.round(dist / 10) * 10), '');
    this.targetRing.scale.setScalar(RING[spec.kind].visual * (1 + Math.sin(this._clock * 5) * 0.04));
    this.targetRing.updateMatrixWorld(true);
  }

  _passRing() {
    const total = this.active.route.length;
    if (this.index >= total) return this._finish();
    this.index++;
    soundFX.playStudCollect?.(1000);
    this._placeRing(this.targetRing, this.index);
    this._placeRing(this.nextRing, this.index + 1);
    this.panel.setProgress((this.index - 1) / total, 'capture');
    this.panel.setWave(this.index, total, openWorldTexts(this.hud).raceRing);
  }

  _finish() {
    const t = openWorldTexts(this.hud);
    const { spec } = this.active;
    const medal = medalForTime(spec, this.elapsed) || 'bronze';
    const res = this.hud?.recordRaceTime?.(spec.id, this.elapsed) || { first: true, record: true, previous: null };
    const oldMedal = res.previous ? medalForTime(spec, res.previous) : null;
    const improved = !oldMedal || MEDAL_ORDER.indexOf(medal) < MEDAL_ORDER.indexOf(oldMedal);
    const prize = Math.round(RACE_REWARDS[medal] * (improved ? 1 : 0.25));
    this.hud?.addStuds?.(prize, medal === 'bronze' ? 'blue' : 'purple');
    const name = this._raceName(this.active);
    this._stop(
      `${name}: ${t.raceMedal[medal]}`,
      `${formatRaceTime(this.elapsed)}${res.record && !res.first ? ` // ${t.raceRecord}` : ''} // +${prize.toLocaleString(this.hud?.settings?.language || 'pt-BR')} STUDS`,
      'escaped'
    );
    soundFX.playTrueHeroFanfare?.();
    // O bloco sai logo depois, para não atropelar o aviso da medalha.
    if (res.first) this._pendingBrick = { id: `race_${spec.id}`, wait: 3.4 };
    this.hud?.saveCurrentProgress?.();
  }

  /** Devolve o id do bloco ganho na corrida quando chega a hora de anunciar. */
  takePendingBrick(dt) {
    if (!this._pendingBrick) return null;
    this._pendingBrick.wait -= dt;
    if (this._pendingBrick.wait > 0) return null;
    const { id } = this._pendingBrick;
    this._pendingBrick = null;
    return id;
  }

  _stop(title, sub, kind) {
    this.state = 'IDLE';
    this.active = null;
    this._cooldown = RESTART_COOLDOWN_SEC;
    this.targetRing.visible = this.nextRing.visible = false;
    this.panel.hide();
    this._syncStartRings();
    if (title) this.hud?.showWantedBanner?.(title, sub, kind, 3200);
  }

  cancel(announce = false) {
    if (!this.isActive) return;
    const t = openWorldTexts(this.hud);
    this._stop(announce ? t.raceCancelled : '', t.raceTryAgain, 'busted');
  }
}
