import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupTestEnvironment } from './setup-env.js';

setupTestEnvironment();

const {
  WORLD_UPGRADES, createWorldProgress, normalizeWorldProgress, getStudMultiplier, getMagnetFactor,
  getUpgradeState, purchaseUpgrade, registerRaceTime
} = await import('../src/progression/WorldProgress.js');
const { LegoHud } = await import('../src/ui/LegoHud.js');
const { writeSaveSlot, loadAllSaveSlots, deleteSaveSlot, loadGameSettings, saveGameSettings } = await import('../src/ui/FactionIconsAndSaveSystem.js');
const { captureSafePlayerSpot, AUTOSAVE_INTERVAL_SEC } = await import('../src/ui/hud/AutosaveController.js');
const { controllerInputAndEventsMethods } = await import('../src/controls/player/ControllerInputAndEvents.js');
const { createRoadRectGridIndex } = await import('../src/world/core/RoadRectGridIndex.js');
const { compactStaticGeometryMemory } = await import('../src/world/core/GeometryMemoryCompactor.js');

const makeController = (over = {}) => ({
  position: new THREE.Vector3(10, 0.5, 20), velocity: new THREE.Vector3(), yaw: 1.2, isGrounded: true,
  world: { destructibles: { magnetRadius: 5.2 }, livingCity: { factionWar: { activeMode: 'PEACEFUL_CITY' }, wantedSystem: { stars: 0 } } },
  ...over
});

function makePlayingHud(controller = makeController()) {
  const hud = new LegoHud();
  hud.isTitleScreenActive = false;
  hud.isLoadingActive = false;
  hud.activeSaveSlot = 1;
  hud._lastController = controller;
  return hud;
}

describe('Progresso do mundo aberto', () => {
  it('aceita save antigo, vazio ou corrompido sem quebrar', () => {
    for (const raw of [null, undefined, 7, 'x', [], { bricks: 'a', raceBest: 3, upgrades: {}, activity: 'caos' }]) {
      assert.deepEqual(normalizeWorldProgress(raw), createWorldProgress());
    }
    const p = normalizeWorldProgress({ bricks: ['a', 'a', 4, 'b'], raceBest: { r: 12.5, x: -1, y: 'z' }, upgrades: ['magnet_1', 'nada'], tutorialStep: 2.7, activity: 'war' });
    assert.deepEqual(p.bricks, ['a', 'b']);
    assert.deepEqual(p.raceBest, { r: 12.5 });
    assert.deepEqual(p.upgrades, ['magnet_1']);
    assert.equal(p.tutorialStep, 2);
    assert.equal(p.activity, 'war');
  });

  it('upgrades exigem studs, blocos e o anterior, e valem o maior comprado', () => {
    const p = createWorldProgress();
    assert.equal(getUpgradeState('studs_x4', p, 1e9, 99), 'locked');
    assert.equal(getUpgradeState('studs_x2', p, 10, 0), 'studs');
    assert.deepEqual(purchaseUpgrade('studs_x2', p, 100000, 0), { ok: true, reason: null, price: 100000 });
    assert.equal(purchaseUpgrade('studs_x2', p, 1e9, 0).reason, 'owned');
    assert.equal(getUpgradeState('studs_x4', p, 1e9, WORLD_UPGRADES.studs_x4.bricks - 1), 'bricks');
    assert.ok(purchaseUpgrade('studs_x4', p, 1e9, 5).ok);
    assert.equal(getStudMultiplier(p), 4);
    assert.equal(getMagnetFactor(p), 1);
  });

  it('corrida só troca o recorde quando o tempo melhora', () => {
    const p = createWorldProgress();
    assert.deepEqual(registerRaceTime(p, 'r', 90.126), { first: true, record: true, previous: null });
    assert.equal(p.raceBest.r, 90.13);
    assert.equal(registerRaceTime(p, 'r', 95).record, false);
    assert.equal(registerRaceTime(p, 'r', 80).record, true);
    assert.equal(p.raceBest.r, 80);
  });
});

describe('HUD, save e autosave', () => {
  beforeEach(() => { for (const i of [0, 1, 2]) deleteSaveSlot(i); });

  it('multiplica só os studs recolhidos e aumenta o ímã de verdade', () => {
    const hud = makePlayingHud();
    hud.totalStuds = 130000;
    assert.ok(hud.buyWorldUpgrade('studs_x2').ok);
    assert.ok(hud.buyWorldUpgrade('magnet_1').ok);
    assert.equal(hud.totalStuds, 0);
    assert.equal(hud._lastController.world.destructibles.magnetRadius, 10.4);
    hud.collectStuds(100, 'gold');
    hud.addStuds(100, 'gold');
    assert.equal(hud.totalStuds, 300);
    assert.equal(hud.buyWorldUpgrade('studs_x4').ok, false);
    assert.equal(hud.totalStuds, 300, 'compra recusada não cobra');
  });

  it('cada bloco conta uma vez e vai para o save', () => {
    const hud = makePlayingHud();
    assert.equal(hud.awardGoldenBrick('b1', 'T', (n) => `${n}`), true);
    assert.equal(hud.awardGoldenBrick('b1', 'T', (n) => `${n}`), false);
    assert.equal(hud.goldenBricks, 1);
    const slot = loadAllSaveSlots()[1];
    assert.equal(slot.goldenBricks, 1);
    assert.deepEqual(slot.worldProgress.bricks, ['b1']);
    const other = makePlayingHud();
    other.applyWorldProgress(slot.worldProgress);
    assert.deepEqual(other.getWorldProgress().bricks, ['b1']);
    other.applyWorldProgress(null);
    assert.deepEqual(other.getWorldProgress(), createWorldProgress(), 'jogo novo começa do zero');
  });

  it('salva sozinho a cada minuto de jogo, e não com a pausa aberta', () => {
    const hud = makePlayingHud();
    let saves = 0;
    hud.saveCurrentProgress = () => { saves++; };
    const run = (sec) => { for (let t = 0; t < sec; t += 0.25) hud.updateAutosave(0.25); };
    run(AUTOSAVE_INTERVAL_SEC - 1);
    assert.equal(saves, 0);
    run(2);
    assert.equal(saves, 1);
    hud.isPauseMenuOpen = true;
    run(AUTOSAVE_INTERVAL_SEC * 2);
    assert.equal(saves, 1);
    hud.isTitleScreenActive = true;
    assert.equal(hud.autosaveNow(), false);
  });

  it('só guarda a posição em lugar seguro', () => {
    assert.deepEqual(captureSafePlayerSpot(makeController()), { x: 10, y: 0.5, z: 20, yaw: 1.2 });
    for (const unsafe of [{ isGrounded: false }, { currentVehicle: {} }, { isFlying: true }, { isSwimming: true }, { position: new THREE.Vector3(NaN, 0, 0) }]) {
      assert.equal(captureSafePlayerSpot(makeController(unsafe)), null);
    }
    const fighting = makeController();
    fighting.world.livingCity.factionWar.activeMode = 'CITY_EVENT';
    assert.equal(captureSafePlayerSpot(fighting), null);
    const wanted = makeController();
    wanted.world.livingCity.wantedSystem.stars = 2;
    assert.equal(captureSafePlayerSpot(wanted), null);
  });

  it('"Continuar" volta ao ponto salvo e jogo novo volta ao início', () => {
    const ctl = makeController();
    const hud = makePlayingHud(ctl);
    assert.equal(hud.placePlayerForSession({ playerPos: { x: 300, y: 2, z: -40, yaw: 0.5 } }), true);
    assert.deepEqual([ctl.position.x, ctl.position.z, ctl.yaw], [300, -40, 0.5]);
    assert.equal(hud.placePlayerForSession({ playerPos: { x: 300, y: 2, z: -40 } }, true), false);
    assert.deepEqual([ctl.position.x, ctl.position.z], [10, 20]);
    assert.equal(hud.placePlayerForSession({ playerPos: { x: 'a', y: 2, z: 0 } }), false);
  });

  it('brilho escolhido fica salvo, dentro do limite', () => {
    const original = loadGameSettings();
    saveGameSettings({ ...original, brightness: 1.3 });
    assert.equal(loadGameSettings().brightness, 1.3);
    saveGameSettings({ ...original, brightness: 99 });
    assert.equal(loadGameSettings().brightness, 1.6);
    saveGameSettings(original);
  });

  it('slot apagado não deixa blocos nem progresso para o próximo jogo', () => {
    writeSaveSlot(1, { faction: 'cv', goldenBricks: 9, worldProgress: { bricks: ['x'], tutorialDone: true } });
    assert.equal(writeSaveSlot(1, { faction: 'cv' }).worldProgress.bricks.length, 1);
    deleteSaveSlot(1);
    const fresh = writeSaveSlot(1, { faction: 'pcc' });
    assert.equal(fresh.goldenBricks, 0);
    assert.deepEqual(fresh.worldProgress, createWorldProgress());
  });
});

describe('Painel CIDADE na pausa', () => {
  it('abre, troca de aba com Q/E, ajusta com as setas e volta com ESC', () => {
    const hud = makePlayingHud();
    hud.setPauseMenuOpen(true, hud._lastController);
    hud.openCitySubview();
    const press = (code) => { hud._onMenuKeyDown({ code, preventDefault() {}, stopPropagation() {} }); };
    assert.equal(hud._resolveActiveMenuScreen(), 'pause-city');
    assert.equal(hud._getNavigableItems('pause-city').length, 6);
    press('ArrowDown');
    press('ArrowRight');
    assert.equal(hud.getWorldProgress().activity, 'war');
    press('KeyE');
    assert.equal(hud._cityTab, 'upgrades');
    assert.equal(hud.cityRowEls.length, Object.keys(WORLD_UPGRADES).length);
    hud.totalStuds = 100000;
    press('Enter');
    assert.deepEqual(hud.getWorldProgress().upgrades, [], 'linha mostrada sem studs suficientes não compra');
    hud.setCityPanelTab('upgrades');
    press('Enter');
    assert.deepEqual(hud.getWorldProgress().upgrades, ['studs_x2']);
    press('Escape');
    assert.equal(hud._resolveActiveMenuScreen(), 'pause-main');
  });
});

describe('Base: mouse, índice de ruas e memória', () => {
  it('ignora o salto do mouse ao travar o ponteiro', () => {
    const c = { _skipNextLockedMouseMove: true };
    const accept = controllerInputAndEventsMethods._acceptMouseLook;
    assert.equal(accept.call(c, 480, -300), false);
    assert.equal(accept.call(c, 480, -300), true, 'só o primeiro movimento é descartado');
  });

  it('índice de ruas devolve o mesmo que a varredura completa', () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const roads = Array.from({ length: 400 }, () => ({ x: (rnd() - 0.5) * 4000, z: (rnd() - 0.5) * 4000, w: 5 + rnd() * 500, d: 5 + rnd() * 60 }));
    const index = createRoadRectGridIndex(roads);
    const hits = (list, a) => list.filter((r) => Math.abs(r.x - a.x) < (r.w + a.w) / 2 && Math.abs(r.z - a.z) < (r.d + a.d) / 2);
    for (let i = 0; i < 300; i++) {
      const a = { x: (rnd() - 0.5) * 4400, z: (rnd() - 0.5) * 4400, w: rnd() * 80, d: rnd() * 80 };
      const got = index.query(a.x - a.w / 2, a.x + a.w / 2, a.z - a.d / 2, a.z + a.d / 2);
      assert.deepEqual(hits(got, a), hits(roads, a));
    }
  });

  it('malha compactada mantém posição, normal e cor', () => {
    const geo = new THREE.SphereGeometry(3, 40, 30);
    const n = geo.attributes.position.count;
    geo.setAttribute('color', new THREE.Float32BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => (i % 97) / 97), 3));
    const before = { p: geo.attributes.position.array.slice(), n: geo.attributes.normal.clone(), c: geo.attributes.color.clone() };
    const root = new THREE.Group();
    root.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true })));
    assert.ok(compactStaticGeometryMemory(root).savedBytes > 0);
    assert.deepEqual(geo.attributes.position.array, before.p);
    assert.equal(geo.attributes.uv, undefined);
    for (let i = 0; i < n; i++) {
      assert.ok(Math.abs(geo.attributes.normal.getY(i) - before.n.getY(i)) < 0.005);
      assert.ok(Math.abs(geo.attributes.color.getX(i) - before.c.getX(i)) < 0.0001);
    }
  });
});
