/**
 * Progresso do mundo aberto (módulo puro, sem DOM nem Three.js):
 * blocos dourados encontrados, recordes de corrida, upgrades comprados,
 * primeiros passos e ritmo da guerra na cidade. Vai inteiro para o save em `worldProgress`.
 */
export const CITY_ACTIVITY_LEVELS = Object.freeze(['peace', 'normal', 'war']);
export const BASE_MAGNET_RADIUS = 5.2;

/** `bricks` = Blocos Dourados exigidos; `needs` = upgrade anterior da mesma linha. */
export const WORLD_UPGRADES = Object.freeze({
  studs_x2: { line: 'studs', value: 2, price: 100000, bricks: 0, needs: null },
  studs_x4: { line: 'studs', value: 4, price: 300000, bricks: 5, needs: 'studs_x2' },
  studs_x8: { line: 'studs', value: 8, price: 750000, bricks: 12, needs: 'studs_x4' },
  studs_x10: { line: 'studs', value: 10, price: 1500000, bricks: 20, needs: 'studs_x8' },
  magnet_1: { line: 'magnet', value: 2, price: 30000, bricks: 0, needs: null },
  magnet_2: { line: 'magnet', value: 3.5, price: 120000, bricks: 3, needs: 'magnet_1' },
  magnet_3: { line: 'magnet', value: 6, price: 300000, bricks: 8, needs: 'magnet_2' }
});

export function createWorldProgress() {
  return { bricks: [], raceBest: {}, upgrades: [], tutorialStep: 0, tutorialDone: false, activity: 'normal' };
}

/** Aceita qualquer coisa vinda do localStorage e devolve um progresso válido. */
export function normalizeWorldProgress(raw) {
  const out = createWorldProgress();
  if (!raw || typeof raw !== 'object') return out;
  if (Array.isArray(raw.bricks)) out.bricks = [...new Set(raw.bricks.filter((id) => typeof id === 'string' && id))];
  if (raw.raceBest && typeof raw.raceBest === 'object') {
    for (const [id, sec] of Object.entries(raw.raceBest)) {
      if (Number.isFinite(sec) && sec > 0) out.raceBest[id] = sec;
    }
  }
  if (Array.isArray(raw.upgrades)) out.upgrades = Object.keys(WORLD_UPGRADES).filter((k) => raw.upgrades.includes(k));
  out.tutorialStep = Number.isFinite(raw.tutorialStep) ? Math.max(0, Math.floor(raw.tutorialStep)) : 0;
  out.tutorialDone = Boolean(raw.tutorialDone);
  if (CITY_ACTIVITY_LEVELS.includes(raw.activity)) out.activity = raw.activity;
  return out;
}

function bestOwnedValue(progress, line, fallback) {
  let best = fallback;
  for (const key of progress?.upgrades || []) {
    const up = WORLD_UPGRADES[key];
    if (up?.line === line && up.value > best) best = up.value;
  }
  return best;
}

export const getStudMultiplier = (progress) => bestOwnedValue(progress, 'studs', 1);
export const getMagnetFactor = (progress) => bestOwnedValue(progress, 'magnet', 1);

/** @returns {'owned'|'locked'|'bricks'|'studs'|'available'} */
export function getUpgradeState(key, progress, studs, goldenBricks) {
  const up = WORLD_UPGRADES[key];
  if (!up) return 'locked';
  if (progress.upgrades.includes(key)) return 'owned';
  if (up.needs && !progress.upgrades.includes(up.needs)) return 'locked';
  if ((goldenBricks || 0) < up.bricks) return 'bricks';
  if ((studs || 0) < up.price) return 'studs';
  return 'available';
}

/** Compra sem efeito colateral fora do `progress`; quem chama desconta `price`. */
export function purchaseUpgrade(key, progress, studs, goldenBricks) {
  const state = getUpgradeState(key, progress, studs, goldenBricks);
  if (state !== 'available') return { ok: false, reason: state, price: 0 };
  progress.upgrades.push(key);
  return { ok: true, reason: null, price: WORLD_UPGRADES[key].price };
}

/** Marca um bloco como encontrado. `false` se ele já tinha sido pego. */
export function registerBrick(progress, id) {
  if (!id || progress.bricks.includes(id)) return false;
  progress.bricks.push(id);
  return true;
}

/** Guarda o tempo se for recorde. */
export function registerRaceTime(progress, raceId, seconds) {
  const prev = progress.raceBest[raceId];
  const first = !(prev > 0);
  const record = first || seconds < prev;
  if (record) progress.raceBest[raceId] = Math.round(seconds * 100) / 100;
  return { first, record, previous: first ? null : prev };
}
