import { EQ_BANDS, ALL_PRESETS, DEFAULT_TAB_STATE, ACCENT_COLORS, SOUNDS, DEVICES, buildGains } from './presets.js';

const send = (m) => chrome.runtime.sendMessage(m);

export class TabEQController {
  constructor(root, { isSidePanel = false } = {}) {
    this.root = root;
    this.side = isSidePanel;
    this.state = { ...DEFAULT_TAB_STATE };
    this.init();
  }

  $(s) { return this.root.querySelector(s); }

  async init() {
    const d = await chrome.storage.local.get(['tabeq_settings', 'tabeq_custom_presets', 'tabeq_device']);
    const s = d.tabeq_settings || {};
    this.custom = d.tabeq_custom_presets || [];
    this.device = d.tabeq_device || 'headphones';
    const accent = s.accentId === 'custom' ? s.customAccent : ACCENT_COLORS.find((c) => c.id === s.accentId)?.hex;
    if (accent) document.documentElement.style.setProperty('--accent', accent);
    const theme = s.theme || 'system';
    document.querySelector('meta[name="color-scheme"]').content = theme === 'system' ? 'light dark' : theme;
    this.build();
    await this.attach();
    if (this.side) chrome.tabs.onActivated.addListener(() => this.attach());
  }

  build() {
    this.root.innerHTML = `<div class="shell">
      <header><b>TabEQ</b><span id="title"></span>
        <button id="float">Float</button>${this.side ? '' : '<button id="dock">Dock</button>'}<button id="opts">Settings</button></header>
      <nav aria-label="Your device">${DEVICES.map(([id, n]) => `<button data-d="${id}">${n}</button>`).join('')}</nav>
      <div class="sounds" aria-label="Sound preset"></div>
      <div class="vol"><div id="vol"></div><div style="flex:1"><strong id="volText"></strong>Volume</div><button id="mute">Mute</button></div>
      <div class="row"><b>Fine-tune</b><span><button id="power"></button><button id="save">Save</button><button id="reset">Reset</button></span></div>
      <div class="knobs"></div>
      <p id="note">Drag, scroll or use arrow keys on a knob. Double-click to zero it.</p></div>`;

    this.volKnob = this.knob(0, 250, 5, 'Volume', (v) => this.update({ volume: v, muted: false }), 100);
    this.$('#vol').append(this.volKnob.el);
    this.knobs = EQ_BANDS.map((b, i) => {
      const k = this.knob(-12, 12, 0.5, b.fullLabel, (v) => {
        const gains = [...this.state.gains];
        gains[i] = v;
        this.update({ gains, presetId: 'custom', eqEnabled: true });
      }, 0);
      const cell = document.createElement('div');
      cell.append(k.el, b.label);
      this.$('.knobs').append(cell);
      return k;
    });

    this.root.querySelectorAll('[data-d]').forEach((btn) => btn.addEventListener('click', () => {
      this.device = btn.dataset.d;
      chrome.storage.local.set({ tabeq_device: this.device });
      const sound = this.state.presetId.split(':')[1];
      if (sound) this.apply(sound);
      else { this.renderSounds(); this.sync(); }
    }));
    this.$('#mute').onclick = () => this.update({ muted: !this.state.muted });
    this.$('#power').onclick = () => this.update({ eqEnabled: !this.state.eqEnabled });
    this.$('#reset').onclick = () => this.update({ volume: 100, muted: false, eqEnabled: true, presetId: 'flat', gains: new Array(18).fill(0) });
    this.$('#save').onclick = async () => {
      const id = `user-${Date.now()}`;
      this.custom.push({ id, name: `My sound ${this.custom.length + 1}`, category: 'custom', gains: [...this.state.gains] });
      await chrome.storage.local.set({ tabeq_custom_presets: this.custom });
      this.update({ presetId: id });
      this.renderSounds();
    };
    this.$('#opts').onclick = () => chrome.runtime.openOptionsPage();
    this.$('#float').onclick = async () => {
      await send({ type: 'TOGGLE_FLOATING_PANEL', tabId: this.tabId });
      if (!this.side) window.close();
    };
    if (!this.side) this.$('#dock').onclick = async () => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      await send({ type: 'OPEN_SIDE_PANEL', windowId: tab.windowId });
      window.close();
    };
    chrome.runtime.onMessage.addListener((m) => {
      if (m?.type === 'TAB_AUDIO_STATUS' && m.payload?.drmDetected) this.drm();
    });
    this.renderSounds();
  }

  drm() { this.$('#note').textContent = 'This site protects its audio, so the equalizer can’t change it. Mute still works.'; }

  knob(min, max, step, label, onChange, home) {
    const el = document.createElement('div');
    el.className = 'knob';
    el.tabIndex = 0;
    el.setAttribute('role', 'slider');
    el.setAttribute('aria-label', label);
    el.setAttribute('aria-valuemin', min);
    el.setAttribute('aria-valuemax', max);
    el.innerHTML = '<i></i>';
    let value = home, startY, startV;
    const set = (v) => {
      value = Math.max(min, Math.min(max, v));
      el.style.setProperty('--a', `${((value - min) / (max - min)) * 270 - 135}deg`);
      el.setAttribute('aria-valuenow', value);
      el.title = `${label}: ${value}`;
    };
    const change = (v) => {
      const next = Math.max(min, Math.min(max, Math.round(v / step) * step));
      if (next === value) return;
      set(next);
      navigator.vibrate?.(4);
      onChange(next);
    };
    el.onpointerdown = (e) => { el.setPointerCapture(e.pointerId); startY = e.clientY; startV = value; };
    el.onpointermove = (e) => { if (el.hasPointerCapture(e.pointerId)) change(startV + ((startY - e.clientY) / 150) * (max - min)); };
    el.addEventListener('wheel', (e) => { e.preventDefault(); change(value - Math.sign(e.deltaY) * step); }, { passive: false });
    el.onkeydown = (e) => {
      const dir = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
      if (dir) { e.preventDefault(); change(value + dir * step); }
    };
    el.ondblclick = () => change(home);
    set(home);
    return { el, set };
  }

  renderSounds() {
    const box = this.$('.sounds');
    box.replaceChildren(...[...SOUNDS.map(([id, name]) => ({ id, name })), ...this.custom].map((p) => {
      const b = document.createElement('button');
      b.textContent = p.name;
      b.dataset.id = p.id;
      b.onclick = () => (p.gains ? this.update({ presetId: p.id, gains: [...p.gains], eqEnabled: true }) : this.apply(p.id));
      return b;
    }));
  }

  apply(sound) {
    this.update({ presetId: sound === 'flat' ? 'flat' : `${this.device}:${sound}`, gains: buildGains(sound, this.device), eqEnabled: true });
  }

  async attach() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;
    this.tabId = tab.id;
    this.$('#title').textContent = tab.title || '';
    const res = await send({ type: 'GET_TAB_STATE', tabId: tab.id });
    if (res?.state) this.state = { ...DEFAULT_TAB_STATE, ...res.state };
    if (res?.status?.drmDetected) this.drm();
    this.sync();
  }

  update(partial) {
    this.state = { ...this.state, ...partial };
    this.sync();
    if (this.tabId) send({ type: 'SET_TAB_STATE', tabId: this.tabId, payload: partial });
  }

  sync() {
    const { volume, muted, eqEnabled, presetId, gains } = this.state;
    this.volKnob.set(volume);
    this.knobs.forEach((k, i) => k.set(gains[i] || 0));
    this.$('#volText').textContent = muted ? 'Muted' : `${volume}%`;
    this.$('#mute').textContent = muted ? 'Unmute' : 'Mute';
    this.$('#power').textContent = eqEnabled ? 'EQ on' : 'EQ off';
    this.$('.knobs').classList.toggle('bypass', !eqEnabled);
    const current = presetId.split(':')[1] || presetId;
    this.root.querySelectorAll('[data-id]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === current));
    this.root.querySelectorAll('[data-d]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.d === this.device));
  }
}
