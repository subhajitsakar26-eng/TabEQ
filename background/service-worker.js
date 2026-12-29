/**
 * TabEQ — Background Service Worker (Manifest V3)
 * - Persists per-tab audio state in chrome.storage.local (no volatile globals)
 * - Syncs state to content scripts & extension UI
 * - Renders dynamic toolbar icon feedback when tabs play audio
 * - Handles keyboard shortcuts (volume up/down, mute, floating panel)
 * - Cleans up closed tabs automatically
 */

import { DEFAULT_TAB_STATE, ACCENT_COLORS, getPresetById } from '../shared/presets.js';

const STORAGE_KEYS = {
  TAB_STATES: 'tabeq_tab_states',
  SETTINGS: 'tabeq_settings',
  CUSTOM_PRESETS: 'tabeq_custom_presets'
};

const DEFAULT_SETTINGS = {
  theme: 'system', // 'dark' | 'light' | 'system'
  accentId: 'blue',
  customAccent: '#0a84ff',
  defaultPresetId: 'flat',
  maxVolume: 250
};

async function getSettings() {
  const data = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
  return { ...DEFAULT_SETTINGS, ...(data[STORAGE_KEYS.SETTINGS] || {}) };
}

async function getAllTabStates() {
  const data = await chrome.storage.local.get(STORAGE_KEYS.TAB_STATES);
  return data[STORAGE_KEYS.TAB_STATES] || {};
}

async function getTabState(tabId) {
  const states = await getAllTabStates();
  if (states[tabId]) {
    return { ...DEFAULT_TAB_STATE, ...states[tabId] };
  }
  const settings = await getSettings();
  const defaultPreset = getPresetById(settings.defaultPresetId);
  return {
    ...DEFAULT_TAB_STATE,
    presetId: defaultPreset ? defaultPreset.id : 'flat',
    gains: defaultPreset ? [...defaultPreset.gains] : [...DEFAULT_TAB_STATE.gains]
  };
}

async function setTabState(tabId, partialState) {
  const states = await getAllTabStates();
  const current = await getTabState(tabId);
  const next = { ...current, ...partialState };
  states[tabId] = next;
  await chrome.storage.local.set({ [STORAGE_KEYS.TAB_STATES]: states });

  // Push to content script in all frames of this tab
  try {
    await chrome.tabs.sendMessage(tabId, {
      type: 'APPLY_AUDIO_STATE',
      payload: next
    });
  } catch (_) {
    // Tab may not have content script (e.g., chrome:// pages)
  }

  // Sync browser tab mute state
  if (typeof partialState.muted === 'boolean') {
    try {
      await chrome.tabs.update(tabId, { muted: partialState.muted });
    } catch (_) {}
  }

  await updateToolbarFeedback(tabId, next);
  return next;
}

function getAccentHex(settings) {
  if (settings.accentId === 'custom' && settings.customAccent) {
    return settings.customAccent;
  }
  const found = ACCENT_COLORS.find((c) => c.id === settings.accentId);
  return found ? found.hex : '#0a84ff';
}

/**
 * Generates a crisp dynamic toolbar icon using OffscreenCanvas
 * Shows subtle glowing EQ bars when audio is actively playing in the tab.
 */
async function buildToolbarIconImageData(size, isAudible, isMuted, accentHex) {
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const pad = Math.max(1, Math.round(size * 0.06));
  const r = Math.round(size * 0.24);
  const box = size - pad * 2;

  // Rounded dark studio badge background
  ctx.beginPath();
  ctx.roundRect(pad, pad, box, box, r);
  ctx.fillStyle = isMuted ? '#27272a' : '#0f172a';
  ctx.fill();

  // Subtle border glow when audible
  ctx.lineWidth = Math.max(1, size * 0.06);
  ctx.strokeStyle = isMuted ? '#52525b' : (isAudible ? accentHex : '#334155');
  ctx.stroke();

  // 3 vertical EQ bars
  const barWidth = Math.max(2, Math.round(size * 0.14));
  const gap = Math.max(1.5, Math.round(size * 0.10));
  const totalW = barWidth * 3 + gap * 2;
  const startX = (size - totalW) / 2;
  const bottomY = size * 0.74;
  const maxBarH = size * 0.48;

  const heights = isMuted
    ? [0.22, 0.22, 0.22]
    : isAudible
      ? [0.65, 1.0, 0.78]
      : [0.42, 0.72, 0.52];

  heights.forEach((ratio, i) => {
    const h = Math.max(2, maxBarH * ratio);
    const x = startX + i * (barWidth + gap);
    const y = bottomY - h;
    ctx.beginPath();
    ctx.roundRect(x, y, barWidth, h, barWidth / 2);
    ctx.fillStyle = isMuted ? '#71717a' : (isAudible ? accentHex : '#e2e8f0');
    ctx.fill();
  });

  // Active playing indicator dot in top-right
  if (isAudible && !isMuted) {
    const dotR = Math.max(1.5, size * 0.09);
    ctx.beginPath();
    ctx.arc(size - pad - dotR * 1.4, pad + dotR * 1.4, dotR, 0, Math.PI * 2);
    ctx.fillStyle = '#22c55e';
    ctx.fill();
  }

  return ctx.getImageData(0, 0, size, size);
}

async function updateToolbarFeedback(tabId, stateOverride = null) {
  try {
    const tab = await chrome.tabs.get(tabId);
    const state = stateOverride || (await getTabState(tabId));
    const settings = await getSettings();
    const accentHex = getAccentHex(settings);

    const isMuted = Boolean(state.muted || tab.mutedInfo?.muted);
    const isAudible = Boolean(tab.audible);

    const [img16, img32] = await Promise.all([
      buildToolbarIconImageData(16, isAudible, isMuted, accentHex),
      buildToolbarIconImageData(32, isAudible, isMuted, accentHex)
    ]);

    await chrome.action.setIcon({
      tabId,
      imageData: { 16: img16, 32: img32 }
    });

    let badgeText = '';
    let badgeColor = accentHex;
    if (isMuted) {
      badgeText = 'MUTE';
      badgeColor = '#ef4444';
    } else if (state.volume !== 100) {
      badgeText = `${state.volume}%`;
      badgeColor = state.volume > 100 ? '#f59e0b' : accentHex;
    }

    await chrome.action.setBadgeText({ tabId, text: badgeText });
    await chrome.action.setBadgeBackgroundColor({ tabId, color: badgeColor });
  } catch (_) {
    // Tab may have closed
  }
}

async function toggleFloatingPanelOnTab(tabId) {
  try {
    await chrome.tabs.sendMessage(tabId, { type: 'TOGGLE_FLOATING_PANEL' });
  } catch (_) {
    // Inject floating-panel.js if not yet injected
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ['content/floating-panel.js']
      });
      await chrome.tabs.sendMessage(tabId, { type: 'TOGGLE_FLOATING_PANEL' });
    } catch (err) {
      console.warn('TabEQ: Cannot inject floating panel on this page:', err?.message);
    }
  }
}

// --- Lifecycle & Cleanup ---

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    await chrome.storage.local.set({
      [STORAGE_KEYS.SETTINGS]: DEFAULT_SETTINGS,
      [STORAGE_KEYS.TAB_STATES]: {}
    });
  }
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const states = await getAllTabStates();
  if (states[tabId]) {
    delete states[tabId];
    await chrome.storage.local.set({ [STORAGE_KEYS.TAB_STATES]: states });
  }
  const sessionKey = `status_${tabId}`;
  await chrome.storage.session.remove(sessionKey).catch(() => {});
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.audible !== undefined || changeInfo.mutedInfo !== undefined || changeInfo.status === 'complete') {
    if (changeInfo.mutedInfo !== undefined) {
      const states = await getAllTabStates();
      if (states[tabId] && states[tabId].muted !== changeInfo.mutedInfo.muted) {
        states[tabId].muted = changeInfo.mutedInfo.muted;
        await chrome.storage.local.set({ [STORAGE_KEYS.TAB_STATES]: states });
        chrome.tabs.sendMessage(tabId, {
          type: 'APPLY_AUDIO_STATE',
          payload: states[tabId]
        }).catch(() => {});
      }
    }
    await updateToolbarFeedback(tabId);
  }
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  await updateToolbarFeedback(tabId);
});

// --- Keyboard Shortcuts ---

chrome.commands.onCommand.addListener(async (command) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) return;

  const current = await getTabState(tab.id);
  const settings = await getSettings();

  if (command === 'volume-up') {
    const nextVol = Math.min(settings.maxVolume || 250, current.volume + 10);
    await setTabState(tab.id, { volume: nextVol, muted: false });
  } else if (command === 'volume-down') {
    const nextVol = Math.max(0, current.volume - 10);
    await setTabState(tab.id, { volume: nextVol });
  } else if (command === 'toggle-mute') {
    await setTabState(tab.id, { muted: !current.muted });
  } else if (command === 'toggle-floating-panel') {
    await toggleFloatingPanelOnTab(tab.id);
  }
});

// --- Message Router ---

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.type) return false;

  (async () => {
    try {
      if (message.type === 'GET_MY_TAB_STATE') {
        const tabId = sender.tab?.id;
        if (!tabId) {
          sendResponse({ state: DEFAULT_TAB_STATE });
          return;
        }
        const state = await getTabState(tabId);
        sendResponse({ state });
        return;
      }

      if (message.type === 'GET_TAB_STATE') {
        const state = await getTabState(message.tabId);
        const statusKey = `status_${message.tabId}`;
        const sessionData = await chrome.storage.session.get(statusKey);
        sendResponse({ state, status: sessionData[statusKey] || null });
        return;
      }

      if (message.type === 'SET_TAB_STATE') {
        const next = await setTabState(message.tabId, message.payload);
        sendResponse({ state: next });
        return;
      }

      if (message.type === 'RESET_TAB_STATE') {
        const next = await setTabState(message.tabId, { ...DEFAULT_TAB_STATE });
        sendResponse({ state: next });
        return;
      }

      if (message.type === 'TAB_AUDIO_STATUS' && sender.tab?.id) {
        const statusKey = `status_${sender.tab.id}`;
        await chrome.storage.session.set({ [statusKey]: message.payload });
        await updateToolbarFeedback(sender.tab.id);
        sendResponse({ ok: true });
        return;
      }

      if (message.type === 'TOGGLE_FLOATING_PANEL') {
        const tabId = message.tabId || sender.tab?.id;
        if (tabId) await toggleFloatingPanelOnTab(tabId);
        sendResponse({ ok: true });
        return;
      }

      if (message.type === 'OPEN_SIDE_PANEL') {
        const windowId = message.windowId;
        if (windowId) {
          await chrome.sidePanel.open({ windowId });
        }
        sendResponse({ ok: true });
        return;
      }

      if (message.type === 'REFRESH_ALL_ICONS') {
        const tabs = await chrome.tabs.query({});
        await Promise.all(tabs.map((t) => updateToolbarFeedback(t.id)));
        sendResponse({ ok: true });
        return;
      }
    } catch (err) {
      sendResponse({ error: err?.message || 'Unknown error' });
    }
  })();

  return true;
});
