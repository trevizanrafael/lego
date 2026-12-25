import { ws } from '../core/WorldLayoutScale.js';

/**
 * Pontos de referência (em coordenadas do projeto, antes da escala do mundo) dos Blocos Dourados.
 * `ground`: calçada/praça livre mais próxima. `roof`: terraço do prédio mais alto por perto.
 */
export const GOLDEN_BRICK_ANCHORS = Object.freeze([
  { id: 'centro_rua', kind: 'ground', x: 34, z: -92 },
  { id: 'centro_topo', kind: 'roof', x: 60, z: -190 },
  { id: 'timessq_topo', kind: 'roof', x: -60, z: 40 },
  { id: 'torre_rua', kind: 'ground', x: -290, z: -136 },
  { id: 'torre_topo', kind: 'roof', x: -190, z: -190 },
  { id: 'parque', kind: 'ground', x: 60, z: 230 },
  { id: 'parque_oeste', kind: 'ground', x: -180, z: 330 },
  { id: 'suburbio_rua', kind: 'ground', x: 60, z: -700 },
  { id: 'suburbio_topo', kind: 'roof', x: -160, z: -760 },
  { id: 'oficina', kind: 'ground', x: 24, z: -430 },
  { id: 'praia', kind: 'ground', x: 90, z: 1000 },
  { id: 'praia_oeste', kind: 'ground', x: -240, z: 960 },
  { id: 'sul_topo', kind: 'roof', x: 200, z: 560 },
  { id: 'cdd_rua', kind: 'ground', x: -640, z: -90 },
  { id: 'cdd_topo', kind: 'roof', x: -740, z: -170 },
  { id: 'industrial_rua', kind: 'ground', x: 740, z: -300 },
  { id: 'industrial_topo', kind: 'roof', x: 860, z: -390 },
  { id: 'porto_rua', kind: 'ground', x: 850, z: 420 },
  { id: 'porto_topo', kind: 'roof', x: 960, z: 330 },
  { id: 'aeroporto_rua', kind: 'ground', x: -1050, z: 60 },
  { id: 'aeroporto_topo', kind: 'roof', x: -1160, z: -90 },
  { id: 'prisao', kind: 'ground', x: 1375, z: 1200 }
]);

const loop = (x0, z0, x1, z1) => {
  // Retângulo de avenidas: esquinas + pontos no meio de cada lado.
  const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
  return [[x0, mz], [x0, z0], [mx, z0], [x1, z0], [x1, mz], [x1, z1], [mx, z1], [x0, z1]];
};

/** Metas de tempo em segundos: [ouro, prata, bronze]. Bronze também é o tempo limite. */
export const RACE_SPECS = Object.freeze([
  { id: 'carro_centro', kind: 'car', name: { 'pt-BR': 'VOLTA DO BANCO', 'en-US': 'BANK LOOP' }, medals: [100, 140, 220], points: loop(-120, -250, 120, 0) },
  { id: 'carro_torre', kind: 'car', name: { 'pt-BR': 'CIRCUITO DA TORRE', 'en-US': 'TOWER CIRCUIT' }, medals: [110, 155, 240], points: loop(-384, -382, -120, -117) },
  { id: 'carro_leste', kind: 'car', name: { 'pt-BR': 'RACHA DO LESTE', 'en-US': 'EAST SIDE RUN' }, medals: [130, 180, 280], points: loop(120, -250, 384, 134) },
  {
    id: 'voo_torre', kind: 'air', name: { 'pt-BR': 'RASANTE DA TORRE', 'en-US': 'TOWER FLYBY' }, medals: [60, 90, 150],
    points: [[-120, -40, 150], [-230, -70, 220], [-384, -60, 300], [-410, -180, 345], [-330, -290, 330], [-200, -260, 260], [-60, -200, 210], [0, -60, 170]]
  },
  {
    id: 'voo_praia', kind: 'air', name: { 'pt-BR': 'VOO DA PRAIA', 'en-US': 'BEACH FLIGHT' }, medals: [65, 95, 160],
    points: [[0, 760, 70], [140, 900, 55], [220, 1060, 45], [80, 1200, 60], [-90, 1200, 85], [-230, 1050, 60], [-150, 900, 75], [-30, 780, 95]]
  },
  {
    id: 'voo_ceu', kind: 'air', name: { 'pt-BR': 'ANEL DO PORTA-AVIÕES', 'en-US': 'CARRIER RING' }, medals: [70, 105, 170],
    points: [[0, 90, 400], [120, 40, 430], [170, -60, 460], [110, -170, 440], [0, -220, 400], [-120, -170, 430], [-170, -60, 460], [-100, 40, 430]]
  }
]);

/** Converte um ponto do traçado para metros no mundo. Altura (Y) nunca é escalada. */
export function racePointToWorld(p) {
  return { x: ws(p[0]), z: ws(p[1]), y: p.length > 2 ? p[2] : null };
}
