/** Procura pontos livres no mapa pronto, sem mexer em nada do layout. */
const _near = [];

function isColumnFree(world, x, z, baseY, radius, height) {
  _near.length = 0;
  const list = world.getCollidersNear?.(x, z, radius, _near) || [];
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (!c || c.disabled) continue;
    if (c.minX > x + radius || c.maxX < x - radius || c.minZ > z + radius || c.maxZ < z - radius) continue;
    const lo = Math.min(c.minY, c.maxY), hi = Math.max(c.minY, c.maxY);
    if (hi > baseY + 0.35 && lo < baseY + height) return false;
  }
  return true;
}

export function isSpotClear(world, x, z, { radius = 1.4, height = 3, dryLand = true } = {}) {
  const y = world.getSurfaceHeightAt(x, z, 1);
  if (dryLand && (world.isDeepWaterAt?.(x, z) || y < -0.4)) return null;
  return isColumnFree(world, x, z, y, radius, height) ? { x, y, z } : null;
}

/** Espiral ao redor do ponto pedido até achar chão livre. */
export function findClearGround(world, x, z, opts = {}) {
  const max = opts.maxRadius ?? 60;
  for (let r = 0; r <= max; r += 3) {
    const steps = r === 0 ? 1 : Math.max(8, Math.round((r * Math.PI * 2) / 5));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const spot = isSpotClear(world, x + Math.cos(a) * r, z + Math.sin(a) * r, opts);
      if (spot) return spot;
    }
  }
  return null;
}

/** Topo sólido acima de (x, z): maior colisor que cobre o ponto. */
export function getRoofHeightAt(world, x, z) {
  _near.length = 0;
  let top = -Infinity;
  for (const c of world.getCollidersNear?.(x, z, 0.5, _near) || []) {
    if (!c || c.disabled || x < c.minX || x > c.maxX || z < c.minZ || z > c.maxZ) continue;
    top = Math.max(top, c.minY, c.maxY);
  }
  return top;
}

/** Terraço do prédio mais alto num raio de `reach` metros. */
export function findRoofSpot(world, x, z, reach = 130) {
  let best = null;
  for (const b of world.mapBuildings || []) {
    if (Math.hypot(b.x - x, b.z - z) > reach || Math.min(b.w, b.d) < 7) continue;
    if (!best || b.height > best.height) best = b;
  }
  if (!best) return null;
  // Desvia do centro: caixas d'água e helipontos costumam ficar no meio do terraço.
  const offsets = [[0.28, 0.28], [-0.28, 0.28], [0.28, -0.28], [-0.28, -0.28], [0, 0]];
  let pick = null;
  for (const [ox, oz] of offsets) {
    const px = best.x + best.w * ox, pz = best.z + best.d * oz;
    const y = getRoofHeightAt(world, px, pz);
    if (y > 2.5 && (!pick || y < pick.y)) pick = { x: px, y, z: pz };
  }
  return pick;
}
