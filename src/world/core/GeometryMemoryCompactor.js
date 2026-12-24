import * as THREE from 'three';

/**
 * Compacta, sem mudança visual, as malhas estáticas grandes depois que a cidade termina de ser montada:
 *   - normal: Float32 (12 bytes/vértice) -> Int8 normalizado (4 bytes);
 *   - color:  Float32 (12 bytes/vértice) -> Uint16 normalizado (8 bytes, sem banding nos tons escuros);
 *   - uv / color que nenhum material usa são removidos;
 *   - índice Uint32 -> Uint16 quando a malha tem menos de 65.536 vértices.
 * Os atributos continuam com `getX/getY/getZ` funcionando. Só entra malha grande e nunca reescrita em runtime.
 */
const MIN_VERTICES = 600;
const TEXTURE_SLOTS = [
  'map', 'alphaMap', 'aoMap', 'bumpMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap',
  'displacementMap', 'emissiveMap', 'iridescenceMap', 'lightMap', 'metalnessMap', 'normalMap', 'roughnessMap',
  'sheenColorMap', 'sheenRoughnessMap', 'specularColorMap', 'specularIntensityMap', 'specularMap',
  'thicknessMap', 'transmissionMap', 'gradientMap'
];

const materialsOf = (mesh) => (Array.isArray(mesh.material) ? mesh.material : [mesh.material]);

function packVec3Normalized(attr, ArrayType, scale) {
  const src = attr.array;
  const count = attr.count;
  const packed = new ArrayType(count * 4); // 4 componentes = alinhamento de 4 bytes; o 4º é preenchimento
  const lo = ArrayType === Int8Array ? -scale : 0;
  for (let i = 0, s = 0, d = 0; i < count; i++, s += 3, d += 4) {
    for (let c = 0; c < 3; c++) {
      const v = Math.round(src[s + c] * scale);
      packed[d + c] = v < lo ? lo : v > scale ? scale : v;
    }
  }
  const out = new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(packed, 4), 3, 0, true);
  out.name = attr.name;
  return out;
}

const isPlainFloatVec3 = (a) =>
  a && !a.isInterleavedBufferAttribute && a.itemSize === 3 && a.array instanceof Float32Array &&
  a.usage === THREE.StaticDrawUsage;

function colorsFitUnitRange(arr) {
  for (let i = 0; i < arr.length; i++) if (arr[i] > 1.0001 || arr[i] < 0) return false;
  return true;
}

export function compactStaticGeometryMemory(root) {
  const users = new Map();
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    const list = users.get(o.geometry);
    if (list) list.push(o);
    else users.set(o.geometry, [o]);
  });

  const stats = { geometries: 0, savedBytes: 0 };
  for (const [geo, meshes] of users) {
    const vertexCount = geo.attributes.position.count;
    if (vertexCount < MIN_VERTICES || Object.keys(geo.morphAttributes || {}).length) continue;
    const mats = meshes.flatMap(materialsOf).filter(Boolean);
    // Shaders próprios podem ler qualquer atributo: não mexe
    if (!mats.length || mats.some((m) => m.isShaderMaterial || m.isRawShaderMaterial)) continue;

    let saved = 0;
    const { normal, color, uv } = geo.attributes;
    if (uv && !mats.some((m) => TEXTURE_SLOTS.some((slot) => m[slot]))) {
      saved += uv.array.byteLength;
      geo.deleteAttribute('uv');
    }
    if (color && !mats.some((m) => m.vertexColors)) {
      saved += color.array.byteLength;
      geo.deleteAttribute('color');
    } else if (isPlainFloatVec3(color) && colorsFitUnitRange(color.array)) {
      geo.setAttribute('color', packVec3Normalized(color, Uint16Array, 65535));
      saved += vertexCount * 4;
    }
    if (isPlainFloatVec3(normal)) {
      geo.setAttribute('normal', packVec3Normalized(normal, Int8Array, 127));
      saved += vertexCount * 8;
    }
    const idx = geo.index;
    if (idx?.array instanceof Uint32Array && vertexCount < 65536) {
      geo.setIndex(new THREE.BufferAttribute(new Uint16Array(idx.array), 1));
      saved += idx.array.byteLength / 2;
    }
    if (saved > 0) {
      stats.geometries++;
      stats.savedBytes += saved;
    }
  }
  return stats;
}
