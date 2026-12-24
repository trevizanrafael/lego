import * as THREE from 'three';

/**
 * Feixe de luz que some até a base: grava cor de vértice (1 na ponta, 0 na boca do cone).
 * Com blending aditivo, preto = invisível. O material precisa de `vertexColors: true`.
 * Aceita qualquer geometria com `uv` em que v=1 é a origem da luz (cone, cilindro, plano).
 */
export function applyBeamFade(geometry, { sideFade = false } = {}) {
  const uv = geometry.attributes.uv;
  const colors = new Float32Array(uv.count * 3);
  for (let i = 0; i < uv.count; i++) {
    let k = Math.max(0, Math.min(1, uv.getY(i)));
    if (sideFade) k *= Math.sin(Math.max(0, Math.min(1, uv.getX(i))) * Math.PI);
    colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = k;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/** Poça de luz no chão: cheia no centro, some na borda (disco no plano XZ, raio 1). */
export function applyPoolFade(geometry) {
  const pos = geometry.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const k = Math.max(0, 1 - Math.hypot(pos.getX(i), pos.getZ(i)));
    colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = k;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/** Luz de fachada subindo do chão, com bordas suaves (plano virado para +Z). */
export function createUplightGeometry(width, height) {
  const geometry = new THREE.PlaneGeometry(width, height, 12, 6);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  return applyBeamFade(geometry, { sideFade: true });
}
