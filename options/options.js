import { ALL_PRESETS, ACCENT_COLORS } from '../shared/presets.js';

const STORAGE_SETTINGS = 'tabeq_settings';
const STORAGE_CUSTOM = 'tabeq_custom_presets';

let settings = {
  theme: 'system',
  accentId: 'blue',
  customAccent: '#0a84ff',
  defaultPresetId: 'flat',
  maxVolume: 250
};

let saveTimer = null;

function flashSaved() {
  const badge = document.getElementById('save-badge');
  badge.classList.add('is-visible');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => badge.classList.remove('is-visible'), 1500);
}

function applyThemeAndAccent() {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.content = settings.theme === 'system' ? 'light dark' : settings.theme;
  }
  const accent =
    ACCENT_COLORS.find((c) => c.id === settings.accentId) || ACCENT_COLORS[0];
  document.documentElement.style.setProperty('--accent', accent.hex);
  document.documentElement.style.setProperty('--accent-glow', accent.glow);

  try {
    localStorage.setItem('tabeq_theme', settings.theme);
    localStorage.setItem('tabeq_accent', accent.hex);
    localStorage.setItem('tabeq_accent_glow', accent.glow);
  } catch (_) {}
}

async function saveSettings() {
  await chrome.storage.local.set({ [STORAGE_SETTINGS]: settings });
  applyThemeAndAccent();
  chrome.runtime.sendMessage({ type: 'REFRESH_ALL_ICONS' }).catch(() => {});
  flashSaved();
}

async function renderCustomPresets() {
  const container = document.getElementById('custom-presets-list');
  const data = await chrome.storage.local.get(STORAGE_CUSTOM);
  const list = Array.isArray(data[STORAGE_CUSTOM]) ? data[STORAGE_CUSTOM] : [];

  container.innerHTML = '';
  if (list.length === 0) {
    container.innerHTML = '<div class="option-desc">No custom presets saved yet. Save one from the TabEQ popup or side panel.</div>';
    return;
  }

  list.forEach((preset) => {
    const row = document.createElement('div');
    row.className = 'custom-item';
    row.innerHTML = `
      <div>
        <div class="option-label">${preset.name}</div>
        <div class="option-desc">${preset.gains.map((g) => (g > 0 ? `+${g}` : g)).join(' / ')} dB</div>
      </div>
      <button class="mini-pill-btn" data-del="${preset.id}">Delete</button>
    `;
    row.querySelector('[data-del]').addEventListener('click', async () => {
      const next = list.filter((p) => p.id !== preset.id);
      await chrome.storage.local.set({ [STORAGE_CUSTOM]: next });
      flashSaved();
      renderCustomPresets();
    });
    container.appendChild(row);
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  const data = await chrome.storage.local.get(STORAGE_SETTINGS);
  if (data[STORAGE_SETTINGS]) {
    settings = { ...settings, ...data[STORAGE_SETTINGS] };
  }
  applyThemeAndAccent();

  // Theme buttons
  const themeBtns = document.querySelectorAll('.seg-btn[data-theme]');
  const syncThemeBtns = () => {
    themeBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.theme === settings.theme));
  };
  syncThemeBtns();
  themeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      settings.theme = btn.dataset.theme;
      syncThemeBtns();
      saveSettings();
    });
  });

  // Accent swatches
  const swatchContainer = document.getElementById('accent-swatches');
  ACCENT_COLORS.forEach((color) => {
    const btn = document.createElement('button');
    btn.className = 'swatch';
    btn.title = color.name;
    btn.style.background = color.hex;
    btn.classList.toggle('is-active', settings.accentId === color.id);
    btn.addEventListener('click', () => {
      settings.accentId = color.id;
      swatchContainer.querySelectorAll('.swatch').forEach((s) => s.classList.remove('is-active'));
      btn.classList.add('is-active');
      saveSettings();
    });
    swatchContainer.appendChild(btn);
  });

  // Default preset select
  const select = document.getElementById('default-preset-select');
  ALL_PRESETS.forEach((p) => {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name;
    select.appendChild(opt);
  });
  select.value = settings.defaultPresetId || 'flat';
  select.addEventListener('change', () => {
    settings.defaultPresetId = select.value;
    saveSettings();
  });

  renderCustomPresets();
});
