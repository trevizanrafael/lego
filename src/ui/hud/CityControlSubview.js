import { definePrototypeMethods } from './HudConstantsAndPortraits.js';
import { playMenuMoveSound, playMenuConfirmSound, playMenuBackSound } from './ConfirmDialog.js';
import { CITY_PANEL_TEXTS } from './CityPanelTexts.js';
import { buildCityPanelRows } from './CityPanelRows.js';

export const CITY_PANEL_TABS = Object.freeze(['city', 'upgrades', 'progress']);

function mk(tag, cls = '', { id = '', text = '', kids = [] } = {}) {
  const el = document.createElement(tag);
  if (id) el.id = id;
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  if (tag === 'button') el.type = 'button';
  for (const k of kids) el.appendChild(k);
  return el;
}

/** Sub-tela CIDADE da pausa: controle da cidade, loja de melhorias e progresso do mundo aberto. */
export function installCityControlSubview(LegoHud) {
  definePrototypeMethods(LegoHud, {
    _cityTexts() {
      return CITY_PANEL_TEXTS[this.settings?.language] || CITY_PANEL_TEXTS['pt-BR'];
    },

    _ensureCityPanelDom() {
      if (this.citySubviewEl || typeof document === 'undefined') return this.citySubviewEl;
      const r = {};
      r.title = mk('h2', 'settings-title');
      r.studs = mk('span', 'char-store-studs');
      r.back = mk('button', 'tactical-btn', { id: 'city-back-btn' });
      const header = mk('div', 'settings-header-bar', {
        kids: [r.title, mk('div', 'char-store-header-right', {
          kids: [mk('div', 'char-store-studs-box', { kids: [mk('span', 'pause-stud-icon char-store-stud-icon'), r.studs] }), r.back]
        })]
      });
      r.tabs = CITY_PANEL_TABS.map((id) => {
        const btn = mk('button', 'settings-tab-btn');
        btn.addEventListener('click', () => { playMenuMoveSound(); this.setCityPanelTab(id); });
        return btn;
      });
      const tabsBar = mk('div', 'settings-tabs-bar', { kids: [mk('span', 'tab-key-badge', { text: 'Q' }), ...r.tabs, mk('span', 'tab-key-badge', { text: 'E' })] });
      r.list = mk('div', 'settings-tab-panel');
      r.desc = mk('div', 'city-panel-desc');
      r.hints = mk('div', 'city-panel-keyhints');
      const footer = mk('div', 'city-panel-footer', { kids: [r.desc, r.hints] });
      const root = mk('div', 'settings-screen hidden', { id: 'city-subview', kids: [header, tabsBar, mk('div', 'settings-panels-wrap', { kids: [r.list] }), footer] });
      r.back.addEventListener('click', () => { playMenuBackSound(); this.openPauseMainView('btn-pause-city'); });
      (this.pauseModalEl || document.body).appendChild(root);
      this._cityRefs = r;
      this._cityTab = 'city';
      this.citySubviewEl = root;
      return root;
    },

    openCitySubview(tab = null) {
      if (!this._ensureCityPanelDom()) return;
      this.settingsSubviewEl?.classList?.add('hidden');
      this.charactersSubviewEl?.classList?.add('hidden');
      this.pauseMainViewEl?.classList?.add('hidden');
      this.citySubviewEl.classList.remove('hidden');
      this._pauseReturnBladeId = 'btn-pause-city';
      this.setCityPanelTab(tab || this._cityTab);
    },

    setCityPanelTab(tab) {
      this._cityTab = CITY_PANEL_TABS.includes(tab) ? tab : 'city';
      this._cityNotice = '';
      this._renderCityPanel();
      this.refreshMenuNavigationFocus?.(true);
    },

    stepCityPanelTab(dir) {
      const n = CITY_PANEL_TABS.length;
      this.setCityPanelTab(CITY_PANEL_TABS[(CITY_PANEL_TABS.indexOf(this._cityTab) + dir + n) % n]);
    },

    _renderCityPanel() {
      const r = this._cityRefs;
      if (!r) return;
      const t = this._cityTexts();
      const lang = this.settings?.language || 'pt-BR';
      r.title.textContent = t.title;
      r.back.textContent = t.back;
      r.studs.textContent = Math.floor(this.totalStuds || 0).toLocaleString(lang);
      r.tabs.forEach((btn, i) => {
        btn.textContent = t.tabs[CITY_PANEL_TABS[i]];
        btn.classList.toggle('active', CITY_PANEL_TABS[i] === this._cityTab);
      });
      r.hints.innerHTML = t.keyhints
        .map(([k, txt]) => `<span class="keyhint-item"><kbd class="keyhint-kbd">${k}</kbd><span class="keyhint-label">${txt}</span></span>`).join('');
      this._cityRows = buildCityPanelRows(this._cityTab, this, t, lang);
      while (r.list.firstChild) r.list.removeChild(r.list.firstChild);
      if (Array.isArray(r.list.children)) r.list.children.length = 0;
      this.cityRowEls = this._cityRows.map((row, i) => {
        const el = mk('div', 'option-row', { kids: [mk('div', 'option-label-col', { kids: [mk('span', 'option-title', { text: row.label })] }), this._buildCityRowControl(row, i)] });
        r.list.appendChild(el);
        return el;
      });
      this._syncCityRowDescription(this._menuFocusIndex || 0);
    },

    _buildCityRowControl(row, i) {
      if (row.step) {
        const arrow = (dir) => {
          const b = mk('button', 'stepper-arrow', { text: dir < 0 ? '◀' : '▶' });
          b.addEventListener('click', () => this.adjustCityRow(i, dir));
          return b;
        };
        const value = mk('span', 'stepper-value', { text: row.value });
        value.addEventListener('click', () => this.adjustCityRow(i, 1));
        return mk('div', 'ui-stepper', { kids: [arrow(-1), value, arrow(1)] });
      }
      const btn = mk('button', `tactical-toggle-btn${row.active ? ' active' : ''}`, { text: row.value });
      btn.disabled = Boolean(row.disabled);
      btn.addEventListener('click', () => this.activateCityRow(i));
      return mk('div', 'option-action-wrap', { kids: [btn] });
    },

    /** Mostra no rodapé o aviso da última ação ou a explicação da linha focada. */
    _syncCityRowDescription(i) {
      if (!this._cityRefs) return;
      this._cityRefs.desc.textContent = this._cityNotice || this._cityRows?.[i]?.desc || '';
      this._cityRefs.desc.classList.toggle('is-notice', Boolean(this._cityNotice));
    },

    _refreshCityPanelAt(i, notice = '') {
      this._cityNotice = notice;
      if (hasClosed(this)) return;
      this._menuFocusIndex = i;
      this._renderCityPanel();
      this.refreshMenuNavigationFocus?.(false);
      this._cityNotice = notice;
      this._syncCityRowDescription(i);
    },

    adjustCityRow(i, dir) {
      const row = this._cityRows?.[i];
      if (!row?.step) return;
      playMenuMoveSound();
      row.step(dir);
      this._refreshCityPanelAt(i);
    },

    activateCityRow(i) {
      const row = this._cityRows?.[i];
      if (!row) return;
      if (row.step) return this.adjustCityRow(i, 1);
      if (row.disabled) return;
      playMenuConfirmSound();
      this._refreshCityPanelAt(i, row.run() || '');
    },

    onCityRowFocused(el) {
      const i = (this.cityRowEls || []).indexOf(el);
      if (i === -1) return;
      this._cityNotice = '';
      this._syncCityRowDescription(i);
    }
  });
}

function hasClosed(hud) {
  return !hud.isPauseMenuOpen || hud.citySubviewEl.classList.contains('hidden');
}
