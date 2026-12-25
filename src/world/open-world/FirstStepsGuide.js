import { ObjectiveHud } from '../../ui/ObjectiveHud.js';
import { soundFX } from '../../audio/SoundFX.js';
import { openWorldTexts } from './OpenWorldTexts.js';

const STEP_REWARD = 2000;
export const GUIDE_FINAL_REWARD = 50000;
const START_DELAY_SEC = 2.5;

/** Cada passo devolve 0..1; completo em 1. `m` é a memória do passo. */
const STEPS = [
  { id: 'move', progress: (g, c, dt, m) => (m.dist = (m.dist || 0) + g.stepDistance) / 14 },
  { id: 'sprint', progress: (g, c, dt, m) => (m.t = (m.t || 0) + (c.keys?.sprint && g.stepDistance > 0.02 ? dt : 0)) / 1.2 },
  { id: 'jump', progress: (g, c) => (c.keys?.jump && !c.currentVehicle ? 1 : 0) },
  { id: 'shoot', progress: (g, c, dt, m) => (m.t = (m.t || 0) + (c.mouseButtons?.left ? Math.max(dt, 0.2) : 0)) / 0.6 },
  { id: 'ability', progress: (g, c) => (g.usedAbility(c) ? 1 : 0) },
  { id: 'grid', progress: (g) => (g.hud.isCharacterGridOpen || g.hud.isHeroWheelOpen ? 1 : 0) },
  { id: 'map', progress: (g) => (g.hud.isFullMapOpen ? 1 : 0) },
  { id: 'vehicle', progress: (g, c) => (c.currentVehicle ? 1 : 0) },
  { id: 'brick', progress: (g) => (g.brickGoal && !g.brickGoal.collected ? 0 : 1) }
];
export const GUIDE_STEP_COUNT = STEPS.length;

/** Primeiros passos: um objetivo por vez no topo da tela, só na primeira partida de cada save. */
export class FirstStepsGuide {
  constructor(world, hud, bricks) {
    this.world = world;
    this.hud = hud;
    this.bricks = bricks;
    this.panel = new ObjectiveHud(globalThis.document, 'first-steps-hud');
    this.reset();
  }

  reset() {
    this._memory = {};
    this._delay = START_DELAY_SEC;
    this._last = null;
    this._shown = -1;
    this.brickGoal = null;
    this.stepDistance = 0;
    this.panel.hide();
  }

  usedAbility(c) {
    const cd = c.operatorAbilities?.getCooldownState?.();
    return Boolean(cd?.q > 0 || cd?.e > 0 || c.secondaryCooldown > 0 || c.supernovaCooldown > 0);
  }

  update(dt, pos, controller, busy) {
    const p = this.hud?.getWorldProgress?.();
    if (!p || p.tutorialDone) {
      if (this.panel.visible) this.panel.hide();
      return;
    }
    this.stepDistance = this._last ? Math.min(3, Math.hypot(pos.x - this._last.x, pos.z - this._last.z)) : 0;
    this._last = { x: pos.x, z: pos.z };
    if ((this._delay -= dt) > 0) return;
    if (busy) {
      if (this.panel.visible) { this.panel.hide(); this._shown = -1; }
      return;
    }
    const i = Math.min(p.tutorialStep, STEPS.length - 1);
    const step = STEPS[i];
    if (this._shown !== i) this._showStep(i, pos);
    const ratio = Math.min(1, step.progress(this, controller, dt, this._memory));
    this.panel.setProgress(ratio, 'capture');
    if (ratio < 1) return;

    this._memory = {};
    this._delay = 0.7;
    if (i + 1 < STEPS.length) {
      p.tutorialStep = i + 1;
      this.hud.addStuds?.(STEP_REWARD, 'blue');
      soundFX.playStudCollect?.(1000);
    } else this._complete(p);
  }

  _showStep(i, pos) {
    const t = openWorldTexts(this.hud);
    this._shown = i;
    this.panel.show({ tag: t.guideTag, title: t.guideSteps[STEPS[i].id], accent: '#facc15' });
    this.panel.setTimer(null);
    this.panel.setStatus(t.guideSkip, '');
    this.panel.setWave(i + 1, STEPS.length, t.guideStep);
    if (STEPS[i].id === 'brick') {
      this.brickGoal = this.bricks.nearestOnGround(pos);
      if (this.brickGoal) this.world.setWaypoint?.(this.brickGoal.x, this.brickGoal.z);
    }
  }

  _complete(p) {
    const t = openWorldTexts(this.hud);
    p.tutorialDone = true;
    this.panel.hide();
    this.world.clearWaypoint?.();
    this.hud.addStuds?.(GUIDE_FINAL_REWARD, 'purple');
    this.hud.showWantedBanner?.(t.guideDone, t.guideDoneSub, 'escaped', 4200);
    this.hud.saveCurrentProgress?.();
  }
}
