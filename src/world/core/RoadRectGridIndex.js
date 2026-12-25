/**
 * Índice espacial de retângulos de rua ({ x, z, w, d }) para acelerar a construção da cidade.
 * Evita varrer milhares de trechos de rua a cada casa/pilar posicionado. Mantém a ordem original
 * da lista, então o resultado é idêntico ao da varredura completa.
 */
export function createRoadRectGridIndex(roads, cellSize = 96) {
  const cells = new Map();
  const stamp = new Uint32Array(roads.length);
  let queryId = 0;
  const cellOf = (v) => Math.floor(v / cellSize);
  const keyOf = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);

  for (let i = 0; i < roads.length; i++) {
    const r = roads[i];
    const x1 = cellOf(r.x + r.w * 0.5), z1 = cellOf(r.z + r.d * 0.5);
    for (let cx = cellOf(r.x - r.w * 0.5); cx <= x1; cx++) {
      for (let cz = cellOf(r.z - r.d * 0.5); cz <= z1; cz++) {
        const k = keyOf(cx, cz);
        const list = cells.get(k);
        if (list) list.push(i);
        else cells.set(k, [i]);
      }
    }
  }

  return {
    /** Ruas cujas células tocam o retângulo (superconjunto das que o interceptam), na ordem original. */
    query(minX, maxX, minZ, maxZ) {
      queryId++;
      const hits = [];
      const x1 = cellOf(maxX), z1 = cellOf(maxZ);
      for (let cx = cellOf(minX); cx <= x1; cx++) {
        for (let cz = cellOf(minZ); cz <= z1; cz++) {
          const list = cells.get(keyOf(cx, cz));
          if (!list) continue;
          for (let j = 0; j < list.length; j++) {
            const i = list[j];
            if (stamp[i] === queryId) continue;
            stamp[i] = queryId;
            hits.push(i);
          }
        }
      }
      hits.sort((a, b) => a - b);
      return hits.map((i) => roads[i]);
    }
  };
}
