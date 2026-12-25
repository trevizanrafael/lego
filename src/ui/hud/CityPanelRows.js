import {
  BASE_MAGNET_RADIUS, CITY_ACTIVITY_LEVELS, WORLD_UPGRADES, getUpgradeState
} from '../../progression/WorldProgress.js';
import { medalForTime } from '../../world/open-world/RingRaceSystem.js';
import { formatRaceTime } from '../../world/open-world/OpenWorldTexts.js';
import { MAP_LANDMARKS } from '../../world/MapRegionsData.js';
import { UI_TEXTS } from '../FactionIconsAndSaveSystem.js';

const step = (list, cur, dir) => list[(Math.max(0, list.indexOf(cur)) + dir + list.length) % list.length];
const markOnMap = (hud, point) => {
  hud._lastController?.world?.setWaypoint?.(point.x, point.z);
  return true;
};

/**
 * Linhas de cada aba do painel CIDADE. Uma linha é
 * `{ id, label, desc, value, step?(dir), run?(), disabled? }`; `run` devolve um aviso curto ou nada.
 */
function cityRows(hud, t, lang) {
  const progress = hud.getWorldProgress();
  const openWorld = hud._lastController?.world?.openWorld;
  const bank = MAP_LANDMARKS.find((l) => l.id === 'lm_banco').spawn;
  const callEvent = (kind) => () => {
    const ctl = hud._lastController;
    if (!openWorld || openWorld.races.isActive || !openWorld.cityEvent.start(kind, ctl.position, ctl)) return t.cantHere;
    hud.setPauseMenuOpen(false, ctl);
    return '';
  };
  // Zera a espera entre assaltos: ele começa assim que o jogador entrar no banco.
  const startHeist = () => {
    const heist = hud._lastController?.world?.livingCity?.factionWar?.bankHeist;
    if (heist && !heist.isActive) heist.timer = 0;
    return markOnMap(hud, bank) && t.marked;
  };
  return [
    {
      id: 'time', label: t.time, desc: t.timeDesc,
      value: (UI_TEXTS[lang] || UI_TEXTS['pt-BR']).timeModes[hud.settings.timeMode || 'auto'],
      step: (dir) => hud._stepSettingValue('timeMode', dir)
    },
    {
      id: 'activity', label: t.activity, desc: t.activityDesc[progress.activity], value: t.activityLevels[progress.activity],
      step: (dir) => hud.setCityActivity(step(CITY_ACTIVITY_LEVELS, progress.activity, dir))
    },
    { id: 'clash', label: t.clash, desc: t.clashDesc, value: t.call, run: callEvent('clash') },
    { id: 'mecha', label: t.mecha, desc: t.mechaDesc, value: t.call, run: callEvent('mecha') },
    { id: 'heist', label: t.heist, desc: t.heistDesc, value: t.mark, run: startHeist },
    {
      id: 'guide', label: t.guide, desc: t.guideDesc, value: progress.tutorialDone ? t.guideRestart : t.guideSkip,
      run: () => {
        progress.tutorialDone = !progress.tutorialDone;
        progress.tutorialStep = 0;
        openWorld?.guide.reset();
        return progress.tutorialDone ? t.guideSkipped : t.guideRestarted;
      }
    }
  ];
}

function upgradeRows(hud, t, lang) {
  const progress = hud.getWorldProgress();
  const studs = hud.totalStuds || 0;
  const num = (n) => Math.ceil(n).toLocaleString(lang);
  return Object.entries(WORLD_UPGRADES).map(([key, up]) => {
    const state = getUpgradeState(key, progress, studs, hud.goldenBricks);
    const isStuds = up.line === 'studs';
    return {
      id: key,
      label: isStuds ? t.studsLine(up.value) : t.magnetLine(Number(key.slice(-1))),
      desc: isStuds ? t.studsDesc(up.value) : t.magnetDesc(Math.round(BASE_MAGNET_RADIUS * up.value)),
      value: {
        owned: t.owned, locked: t.needPrevious, bricks: t.needBricks(up.bricks),
        studs: t.needStuds(num(up.price - studs)), available: t.buy(num(up.price))
      }[state],
      disabled: state !== 'available',
      active: state === 'owned',
      run: () => (hud.buyWorldUpgrade(key).ok ? t.bought : '')
    };
  });
}

function progressRows(hud, t, lang) {
  const progress = hud.getWorldProgress();
  const openWorld = hud._lastController?.world?.openWorld;
  const pos = hud._lastController?.position;
  const near = openWorld && pos ? openWorld.bricks.nearestOnGround(pos) || openWorld.bricks.spots.find((s) => !s.collected) : null;
  const rows = [{
    id: 'bricks', label: `${t.bricks}: ${progress.bricks.length}/${openWorld?.brickTotal ?? '-'}`, desc: t.bricksDesc,
    value: near ? t.nearest : t.allFound, disabled: !near, run: () => markOnMap(hud, near) && t.marked
  }];
  for (const race of openWorld?.races.races || []) {
    const { spec, route } = race;
    const best = progress.raceBest[spec.id];
    const result = best ? `${t.medal[medalForTime(spec, best) || 'bronze']} ${formatRaceTime(best)}` : t.noTime;
    rows.push({
      id: spec.id, label: `${spec.name[lang] || spec.name['pt-BR']}: ${result}`,
      desc: t.raceDesc(...spec.medals.map((m) => formatRaceTime(m).slice(0, -3))),
      value: t.mark, run: () => markOnMap(hud, route[0]) && t.marked
    });
  }
  const conquered = new Set(hud.getConqueredTerritories?.() || []);
  if (hud.playerFaction) conquered.add(hud.playerFaction);
  rows.push({ id: 'territories', label: t.territories, desc: t.territoriesDesc, value: `${Math.min(3, conquered.size)}/3`, disabled: true });
  return rows;
}

export function buildCityPanelRows(tab, hud, t, lang) {
  if (tab === 'upgrades') return upgradeRows(hud, t, lang);
  if (tab === 'progress') return progressRows(hud, t, lang);
  return cityRows(hud, t, lang);
}
