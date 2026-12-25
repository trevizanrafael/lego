import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupTestEnvironment } from './setup-env.js';

setupTestEnvironment();

const { Minifigure } = await import('../src/entities/Minifigure.js');
const { DestructibleManager } = await import('../src/world/DestructibleManager.js');
const { TestBlockWorld } = await import('../src/world/TestBlockWorld.js');
const { ThirdPersonController } = await import('../src/controls/ThirdPersonController.js');
const { LegoHud } = await import('../src/ui/LegoHud.js');
const { OpenWorldActivities } = await import('../src/world/OpenWorldActivities.js');
const { isSpotClear, getRoofHeightAt } = await import('../src/world/open-world/ClearSpotFinder.js');
const { medalForTime, RACE_REWARDS } = await import('../src/world/open-world/RingRaceSystem.js');
const { GUIDE_STEP_COUNT, GUIDE_FINAL_REWARD } = await import('../src/world/open-world/FirstStepsGuide.js');
const { ws } = await import('../src/world/core/WorldLayoutScale.js');

const scene = new THREE.Scene();
const hud = new LegoHud();
const destructibles = new DestructibleManager(scene, hud);
const world = new TestBlockWorld(scene, destructibles);
const controller = new ThirdPersonController(
  new THREE.PerspectiveCamera(60, 16 / 9, 0.65, 2200), document.getElementById('game-container'),
  new Minifigure('cv_marretao'), world, destructibles, hud
);
const fw = world.livingCity.factionWar;
hud.isTitleScreenActive = false;
hud.isLoadingActive = false;
hud._lastController = controller;
world.livingCity.setPlayerFaction('cv', controller, []);
const banners = [];
hud.showWantedBanner = (title, sub, kind) => banners.push({ title, sub, kind });
const open = new OpenWorldActivities({ world, scene, destructibles, hud });
hud.getWorldProgress().tutorialDone = true;

const at = (x, y, z) => controller.position.set(x, y, z);
const step = (dt = 0.05) => open.update(dt, controller.position, controller);
const car = (category) => ({ mesh: { userData: { vehicleSpec: category ? { category } : {} } } });

function resetProgress(raw = { tutorialDone: true }) {
  controller.currentVehicle = null;
  controller.isFlying = false;
  hud.goldenBricks = 0;
  hud.totalStuds = 0;
  hud.applyWorldProgress(raw);
  banners.length = 0;
}

describe('Blocos dourados no mapa', () => {
  it('todos ficam em lugar livre, seco e alcançável, longe uns dos outros', () => {
    assert.equal(open.bricks.spots.length, 22);
    assert.equal(new Set(open.bricks.puzzleIds).size, open.bricks.puzzleIds.length);
    for (const s of open.bricks.spots) {
      if (s.kind === 'roof') assert.ok(Math.abs(getRoofHeightAt(world, s.x, s.z) - s.y) < 0.01 && s.y > 2.5, s.id);
      else assert.ok(isSpotClear(world, s.x, s.z), `${s.id} está preso em alguma coisa`);
      for (const o of open.bricks.spots) if (o !== s) assert.ok(Math.hypot(o.x - s.x, o.z - s.z) > 30, `${s.id} colado em ${o.id}`);
    }
  });

  it('encostar pega uma vez, e o save lembra', () => {
    resetProgress();
    const s = open.bricks.spots[0];
    at(s.x, s.y + 30, s.z);
    step();
    assert.equal(hud.goldenBricks, 0, 'passar voando por cima não pega');
    at(s.x + 1, s.y + 0.5, s.z);
    step();
    step();
    assert.equal(hud.goldenBricks, 1);
    hud.applyWorldProgress(hud.exportWorldProgress());
    assert.equal(s.collected, true);
    hud.applyWorldProgress(null);
    assert.equal(s.collected, false, 'jogo novo devolve o bloco');
  });

  it('cofre de ouro quebrado rende um bloco só na primeira vez', () => {
    resetProgress();
    const vault = destructibles.objects.find((o) => o.type === 'gold_vault');
    vault.onShattered();
    vault.onShattered();
    assert.equal(hud.goldenBricks, 1);
  });
});

describe('Corridas de anéis', () => {
  it('anéis de rua ficam na pista livre e os do céu não atravessam prédio', () => {
    const onRoad = (p) => world.mapRoads.some((r) => Math.abs(p.x - r.x) <= r.w / 2 && Math.abs(p.z - r.z) <= r.d / 2);
    for (const { spec, route } of open.races.races) {
      for (const p of route) {
        if (spec.kind === 'car') assert.ok(onRoad(p) && isSpotClear(world, p.x, p.z, { radius: 3.5, height: 4 }), `${spec.id} ${p.x},${p.z}`);
        else {
          const hit = world.getCollidersNear(p.x, p.z, 12).filter((c) => !c.disabled && c.minX < p.x + 12 && c.maxX > p.x - 12 &&
            c.minZ < p.z + 12 && c.maxZ > p.z - 12 && Math.max(c.minY, c.maxY) > p.y - 12 && Math.min(c.minY, c.maxY) < p.y + 12);
          assert.equal(hit.length, 0, `${spec.id} ${p.x},${p.y},${p.z}`);
        }
      }
    }
  });

  const start = (race) => {
    const p = race.route[0];
    at(p.x, p.y, p.z);
    for (let i = 0; i < 12 && !open.races.isActive; i++) step(0.25);
  };

  it('larga parado, conta 3s, passa pelos anéis em ordem e paga medalha e bloco', () => {
    resetProgress();
    const race = open.races.races[0];
    start(race);
    assert.equal(open.races.isActive, false, 'a pé não corre');
    controller.currentVehicle = car();
    controller.vehicleSpeed = 30;
    start(race);
    assert.equal(open.races.isActive, false, 'atravessar o anel andando não larga');
    controller.vehicleSpeed = 0;
    start(race);
    assert.equal(open.races.state, 'COUNTDOWN');
    for (let i = 0; i < 13; i++) step(0.25);
    assert.equal(open.races.state, 'RUNNING');
    const far = race.route[3];
    at(far.x, far.y, far.z);
    step();
    assert.equal(open.races.index, 1, 'anel fora de ordem não conta');
    for (let i = 1; i <= race.route.length; i++) {
      const p = race.route[i % race.route.length];
      at(p.x + 3, p.y, p.z);
      step(1);
    }
    assert.equal(open.races.isActive, false);
    assert.equal(medalForTime(race.spec, hud.getWorldProgress().raceBest[race.spec.id]), 'gold');
    assert.equal(hud.totalStuds, RACE_REWARDS.gold);
    for (let i = 0; i < 20; i++) step(0.25);
    assert.equal(hud.goldenBricks, 1);
  });

  it('tempo esgotado e carro abandonado encerram a corrida sem prêmio', () => {
    resetProgress();
    const race = open.races.races[1];
    const go = () => {
      controller.currentVehicle = car();
      controller.vehicleSpeed = 0;
      for (let i = 0; i < 30; i++) step(0.25);
      start(race);
      for (let i = 0; i < 13; i++) step(0.25);
      assert.equal(open.races.state, 'RUNNING');
    };
    go();
    controller.currentVehicle = null;
    for (let i = 0; i < 40; i++) step(0.25);
    assert.equal(open.races.isActive, false);
    go();
    for (let i = 0; i < race.spec.medals[2] + 2 && open.races.isActive; i++) step(1);
    assert.equal(open.races.isActive, false);
    assert.equal(hud.totalStuds, 0);
    assert.deepEqual(hud.getWorldProgress().raceBest, {});
  });

  it('circuito aéreo começa ao atravessar o anel voando, mesmo em alta velocidade', () => {
    resetProgress();
    for (let i = 0; i < 30; i++) step(0.25);
    const race = open.races.races[3];
    controller.isFlying = true;
    start(race);
    assert.equal(open.races.state, 'RUNNING');
    const [a, b] = race.route;
    const d = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z).normalize();
    at(b.x - d.x * 60, b.y - d.y * 60, b.z - d.z * 60);
    step();
    at(b.x + d.x * 60, b.y + d.y * 60, b.z + d.z * 60);
    step();
    assert.equal(open.races.index, 2, 'passar entre dois frames conta');
    open.races.cancel(false);
  });
});

describe('Guerra na cidade', () => {
  const street = () => { at(ws(-120), world.getSurfaceHeightAt(ws(-120), ws(-60), 1), ws(-60)); controller.yaw = 0; };
  const beatWave = () => { for (const n of fw.combatNpcs) if (!n.isAllied) n.destructible.destroyed = true; };

  it('confronto e invasão de mechas correm até a vitória e devolvem a cidade em paz', () => {
    for (const kind of ['clash', 'mecha']) {
      resetProgress();
      street();
      assert.equal(open.cityEvent.start(kind, controller.position, controller), true, kind);
      assert.equal(open.cityEvent.start(kind, controller.position, controller), false, 'um por vez');
      let sawBoss = false;
      for (let i = 0; i < 400 && open.cityEvent.isEngaged; i++) {
        step(0.25);
        sawBoss ||= fw.combatNpcs.some((n) => n.isBoss && !n.isAllied);
        if (i % 12 === 0) fw.update(0.05, controller.position, controller);
        if (open.cityEvent.isEngaged && i % 30 === 29) beatWave();
      }
      assert.equal(open.cityEvent.isEngaged, false);
      assert.equal(sawBoss, kind === 'mecha');
      assert.equal(fw.activeMode, 'PEACEFUL_CITY');
      assert.equal(fw.combatNpcs.length, 0);
      for (let i = 0; i < 20; i++) step(0.25);
      assert.equal(hud.goldenBricks, 1);
    }
  });

  it('cair ou ir embora encerra o confronto e cura o jogador', () => {
    resetProgress();
    street();
    open.cityEvent.start('clash', controller.position, controller);
    fw._damagePlayerInInvasion(1e6, controller, open.cityEvent.zoneState);
    assert.equal(open.cityEvent.isEngaged, false);
    assert.equal(fw.activeMode, 'PEACEFUL_CITY');
    assert.equal(world.livingCity.playerHp, world.livingCity.playerMaxHp);
    street();
    assert.equal(open.cityEvent.start('clash', controller.position, controller), true);
    at(ws(-120), 0.5, ws(-60) + 400);
    step();
    assert.equal(open.cityEvent.isEngaged, false);
  });

  it('não começa em território, no céu nem com a cidade em paz', () => {
    resetProgress();
    const court = fw.territories.pcc.spec.bossCourtyard;
    at(court.x, world.getTerrainHeightAt(court.x, court.z), court.z);
    assert.equal(open.cityEvent.start('clash', controller.position, controller), false);
    street();
    controller.position.y = 200;
    assert.equal(open.cityEvent.start('clash', controller.position, controller), false);
    street();
    hud.setCityActivity('peace');
    for (let i = 0; i < 200; i++) step(5);
    assert.equal(open.cityEvent.isEngaged, false);
    hud.setCityActivity('war');
    for (let i = 0; i < 60 && !open.cityEvent.isEngaged; i++) step(5);
    assert.equal(open.cityEvent.isEngaged, true, 'em guerra total o confronto aparece sozinho');
    open.cityEvent.cancel();
  });

  it('em paz dá para entrar em território rival sem invasão; no normal ela começa', () => {
    resetProgress();
    const court = fw.territories.pcc.spec.bossCourtyard;
    at(court.x, world.getTerrainHeightAt(court.x, court.z), court.z);
    hud.setCityActivity('peace');
    fw.update(0.05, controller.position, controller);
    assert.equal(fw.activeMode, 'PEACEFUL_CITY');
    hud.setCityActivity('normal');
    fw.update(0.05, controller.position, controller);
    assert.equal(fw.activeMode, 'INVASION_1V1');
    street();
    fw.update(0.05, controller.position, controller);
    assert.equal(fw.activeMode, 'PEACEFUL_CITY');
  });
});

describe('Primeiros passos', () => {
  it('avança um objetivo por vez até o primeiro bloco e nunca mais aparece', () => {
    resetProgress(null);
    const p = hud.getWorldProgress();
    let x = ws(-120);
    const act = {
      0: () => { x += 1; }, 1: () => { x += 1; controller.keys.sprint = true; }, 2: () => { controller.keys.jump = true; },
      3: () => { controller.keys.jump = controller.keys.sprint = false; controller.mouseButtons.left = true; },
      4: () => { controller.mouseButtons.left = false; controller.secondaryCooldown = 3; },
      5: () => { hud.isCharacterGridOpen = true; }, 6: () => { hud.isCharacterGridOpen = false; hud.isFullMapOpen = true; },
      7: () => { hud.isFullMapOpen = false; controller.currentVehicle = car(); },
      8: () => { const g = open.guide.brickGoal; if (g) { x = g.x; at(g.x, g.y, g.z); } }
    };
    assert.equal(Object.keys(act).length, GUIDE_STEP_COUNT);
    const seen = new Set();
    for (let i = 0; i < 600 && !p.tutorialDone; i++) {
      seen.add(p.tutorialStep);
      if (p.tutorialStep < 8) at(x, 0.2, ws(-60));
      if (open.guide.panel.visible) act[p.tutorialStep]();
      step(0.1);
    }
    controller.secondaryCooldown = 0;
    controller.currentVehicle = null;
    assert.equal(seen.size, GUIDE_STEP_COUNT);
    assert.equal(p.tutorialDone, true);
    assert.ok(hud.totalStuds >= GUIDE_FINAL_REWARD);
    step();
    assert.equal(open.guide.panel.visible, false);
  });
});
