/**
 * TabEQ — ISOLATED World Bridge
 * Connects the MAIN world Web Audio engine with the Extension Service Worker,
 * Popup, Side Panel, and Floating Panel.
 */
(() => {
  if (window.__TABEQ_BRIDGE_LOADED__) return;
  window.__TABEQ_BRIDGE_LOADED__ = true;

  let latestStatus = {
    drmDetected: false,
    hasMedia: false,
    hasPlayingMedia: false,
    engineActive: false
  };

  let latestSpectrum = new Array(18).fill(0);
  let spectrumConsumers = 0;

  function postToMain(type, payload) {
    window.postMessage({ source: 'TABEQ_BRIDGE', type, payload }, '*');
  }

  // Request initial state for this tab from the service worker
  async function syncInitialState() {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_MY_TAB_STATE' });
      if (response && response.state) {
        postToMain('APPLY_STATE', response.state);
      }
      postToMain('GET_STATUS');
    } catch (_) {
      // Extension context may be reloading
    }
  }

  // Forward MAIN world status & spectrum to extension UI / SW
  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data) return;

    if (event.data.source === 'TABEQ_MAIN') {
      const { type, payload } = event.data;
      if (type === 'STATUS' && payload) {
        latestStatus = payload;
        chrome.runtime.sendMessage({
          type: 'TAB_AUDIO_STATUS',
          payload
        }).catch(() => {});

        // Notify floating panel if present in this frame
        window.dispatchEvent(new CustomEvent('tabeq:status', { detail: payload }));
      } else if (type === 'SPECTRUM' && Array.isArray(payload)) {
        latestSpectrum = payload;
        chrome.runtime.sendMessage({
          type: 'TAB_SPECTRUM',
          payload
        }).catch(() => {});
        window.dispatchEvent(new CustomEvent('tabeq:spectrum', { detail: payload }));
      }
    }
  });

  // Listen for messages from Service Worker / Popup / Side Panel
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || !message.type) return false;

    if (message.type === 'APPLY_AUDIO_STATE') {
      postToMain('APPLY_STATE', message.payload);
      window.dispatchEvent(new CustomEvent('tabeq:state-updated', { detail: message.payload }));
      sendResponse({ ok: true });
      return false;
    }

    if (message.type === 'GET_AUDIO_STATUS') {
      postToMain('GET_STATUS');
      sendResponse({ status: latestStatus, spectrum: latestSpectrum });
      return false;
    }

    if (message.type === 'SET_VISUALIZER_ACTIVE') {
      if (message.active) {
        spectrumConsumers++;
        postToMain('START_VISUALIZER');
      } else {
        spectrumConsumers = Math.max(0, spectrumConsumers - 1);
        if (spectrumConsumers === 0) {
          postToMain('STOP_VISUALIZER');
        }
      }
      sendResponse({ ok: true });
      return false;
    }

    return false;
  });

  // Only top frame requests initial sync; subframes also receive APPLY_AUDIO_STATE broadcasts
  syncInitialState();
})();
