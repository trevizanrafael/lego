import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ws } from '../core/WorldLayoutScale.js';
import { soundFX } from '../../audio/SoundFX.js';
import { GOLDEN_BRICK_ANCHORS } from './BrickAndRaceData.js';
import { findClearGround, findRoofSpot } from './ClearSpotFinder.js';
import { openWorldTexts } from './OpenWorldTexts.js';

const PUZZLE_TYPES = ['gold_vault', 'cracked_wall', 'silver_lego'];
const PICK_RADIUS = 2.6;
const PICK_RADIUS_VEHICLE = 5;
const ANIMATE_RADIUS = 260;
const BEAM_HEIGHT = 26;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function createBrickGeometry() {
  const parts = [new THREE.BoxGeometry(1.5, 0.75, 0.8)];
  for (const x of [-0.375, 0.375]) {
    const stud = new THREE.CylinderGeometry(0.22, 0.22, 0.2, 12);
    stud.translate(x, 0.47, 0);
    parts.push(stud);
  }
  return mergeGeometries(parts);
}

/** Lista (testável) com o ponto resolvido de cada bloco no mapa pronto. */
export function resolveGoldenBrickSpots(world) {
  const spots = [];
  for (const a of GOLDEN_BRICK_ANCHORS) {
    const x = ws(a.x), z = ws(a.z);
    const roof = a.kind === 'roof' ? findRoofSpot(world, x, z) : null;
    const spot = roof || findClearGround(world, x, z, { maxRadius: 90 });
    if (spot) spots.push({ id: `brick_${a.id}`, kind: roof ? 'roof' : 'ground', x: spot.x, y: spot.y, z: spot.z });
  }
  return spots;
}

export class GoldenBrickSystem {
  constructor(world, scene, destructibles, hud) {
    this.world = world;
    this.hud = hud;
    this.spots = resolveGoldenBrickSpots(world);
    this.puzzleIds = [];
    this._clock = 0;
    this._buildMeshes(scene);
    this._hookPuzzles(destructibles);
    this.sync();
  }

  get total() {
    return this.spots.length + this.puzzleIds.length;
  }

  _buildMeshes(scene) {
    const n = this.spots.length;
    const gold = new THREE.MeshStandardMaterial({
      color: 0xf5b301, metalness: 0.55, roughness: 0.28, emissive: 0xd97706, emissiveIntensity: 0.55
    });
    const glow = new THREE.MeshBasicMaterial({
      color: 0xfacc15, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, fog: false
    });
    gold.userData.isDynamicMaterial = true;
    glow.userData.isDynamicMaterial = true;
    this.bricks = new THREE.InstancedMesh(createBrickGeometry(), gold, n);
    const beamGeo = new THREE.CylinderGeometry(0.16, 0.5, BEAM_HEIGHT, 8, 1, true);
    beamGeo.translate(0, BEAM_HEIGHT * 0.5, 0);
    this.beams = new THREE.InstancedMesh(beamGeo, glow, n);
    for (const mesh of [this.bricks, this.beams]) {
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.userData.isDynamic = true;
      scene.add(mesh);
    }
  }

  /** Cofres de ouro, paredes rachadas e blocos prateados dão um Bloco Dourado na primeira vez. */
  _hookPuzzles(destructibles) {
    for (const obj of destructibles?.objects || []) {
      if (!PUZZLE_TYPES.includes(obj.type)) continue;
      // O id sai da posição, para o save continuar valendo se a ordem de construção mudar.
      const id = `${obj.type}_${Math.round(obj.basePos.x)}_${Math.round(obj.basePos.z)}`;
      if (this.puzzleIds.includes(id)) continue;
      this.puzzleIds.push(id);
      const previous = obj.onShattered;
      obj.onShattered = () => {
        previous?.();
        this.award(id);
      };
    }
  }

  award(id) {
    const t = openWorldTexts(this.hud);
    return this.hud?.awardGoldenBrick?.(id, t.brickFound, (n) => t.brickCount(n, this.total)) || false;
  }

  isCollected(id) {
    return Boolean(this.hud?.getWorldProgress?.().bricks.includes(id));
  }

  /** Reposiciona tudo conforme o save carregado. */
  sync() {
    this.spots.forEach((s, i) => {
      s.collected = this.isCollected(s.id);
      this._writeInstance(i, 0);
    });
    this.bricks.instanceMatrix.needsUpdate = true;
    this.beams.instanceMatrix.needsUpdate = true;
  }

  _writeInstance(i, clock) {
    const s = this.spots[i];
    const k = s.collected ? 0 : 1;
    _q.setFromAxisAngle(_up, clock * 1.6 + i);
    _m.compose(_p.set(s.x, s.y + 1.25 + Math.sin(clock * 2 + i) * 0.16, s.z), _q, _s.setScalar(k));
    this.bricks.setMatrixAt(i, _m);
    _m.compose(_p.set(s.x, s.y, s.z), _q, _s.setScalar(k));
    this.beams.setMatrixAt(i, _m);
  }

  /** Bloco não coletado mais próximo no nível da rua (usado pelos primeiros passos). */
  nearestOnGround(pos) {
    let best = null, bestD = Infinity;
    for (const s of this.spots) {
      if (s.collected || s.kind !== 'ground') continue;
      const d = Math.hypot(s.x - pos.x, s.z - pos.z);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  update(dt, pos, controller) {
    this._clock += dt;
    const reach = controller?.currentVehicle ? PICK_RADIUS_VEHICLE : PICK_RADIUS;
    let touched = false;
    for (let i = 0; i < this.spots.length; i++) {
      const s = this.spots[i];
      if (s.collected) continue;
      const d = Math.hypot(s.x - pos.x, s.z - pos.z);
      if (d > ANIMATE_RADIUS) continue;
      if (d < reach && pos.y > s.y - 2.5 && pos.y < s.y + 5) {
        s.collected = true;
        this.award(s.id);
        soundFX.playStudCollect?.(1000);
      }
      this._writeInstance(i, this._clock);
      touched = true;
    }
    if (touched) {
      this.bricks.instanceMatrix.needsUpdate = true;
      this.beams.instanceMatrix.needsUpdate = true;
    }
  }
}
