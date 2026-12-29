/**
 * TabEQ — Draggable Floating Shadow DOM Mini-EQ Panel (Apple-Minimal Edition)
 */
(() => {
  if (window.__TABEQ_FLOATING_LOADED__) return;
  window.__TABEQ_FLOATING_LOADED__ = true;

  const PRESETS = [{"id":"flat","name":"Flat","gains":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]},{"id":"headphones:signature","name":"Signature","gains":[3,2.5,1,0,-1,-1,-1,-0.5,0,0,0.5,1,2,2,1.5,1.5,1.5,1.5]},{"id":"headphones:rock","name":"Rock","gains":[4.5,3.5,2.5,1.5,0.5,0,-0.5,-1,-1,-0.5,0,1,2,2.5,2.5,2.5,3.5,3.5]},{"id":"headphones:pop","name":"Pop","gains":[0,0,0,0,0.5,1.5,2.5,3,3,3,2,1,0.5,0,-1,-1.5,-1,-1]},{"id":"headphones:jazz","name":"Jazz","gains":[3.5,3,1.5,1,1,0,-1,-1.5,-1.5,-1,0,0.5,1.5,2,2,2.5,3,3]},{"id":"headphones:acoustic","name":"Acoustic","gains":[5,4.5,3.5,2,0.5,0,1,1.5,1.5,2,2.5,3,3.5,3,2.5,2,1.5,1.5]},{"id":"headphones:bass","name":"Bass boost","gains":[4.5,4,3,2,1.5,1,0.5,0.5,0,0,0,0,0.5,0,-0.5,-0.5,0,0]},{"id":"headphones:vocal","name":"Vocal","gains":[-1,-1.5,-2,-1.5,-0.5,1,2,2.5,3,3,2.5,2,2,1,0,-0.5,-1,-1]}];

  let hostEl = null;
  let shadow = null;
  let isOpen = false;
  let state = {
    volume: 100,
    muted: false,
    eqEnabled: true,
    presetId: 'flat',
    gains: new Array(18).fill(0)
  };
  let vizBars = [];

  function createPanel() {
    if (hostEl) return;
    hostEl = document.createElement('div');
    hostEl.id = 'tabeq-floating-host';
    hostEl.style.cssText = 'position: fixed; top: 20px; right: 20px; z-index: 2147483647; pointer-events: auto;';
    shadow = hostEl.attachShadow({ mode: 'open' });

    shadow.innerHTML = `
      <style>
        :host {
          --accent: #0a84ff;
          --ease: cubic-bezier(0.22, 1, 0.36, 1);
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif;
        }
        .panel {
          width: 276px;
          background: light-dark(#fbfbfa, #0c0c0d);
          color-scheme: light dark;
          backdrop-filter: blur(24px) saturate(160%);
          -webkit-backdrop-filter: blur(24px) saturate(160%);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 16px;
          color: light-dark(#161618, #f2f2f0);
          padding: 12px 14px;
          box-shadow: 0 18px 42px rgba(0, 0, 0, 0.44);
          user-select: none;
          transform-origin: top right;
          animation: pop-in 260ms var(--ease) both;
        }
        @keyframes pop-in {
          from { opacity: 0; transform: scale(0.94) translateY(-6px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
        @media (prefers-reduced-motion: reduce) {
          .panel { animation: none; }
        }
        .drag-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          cursor: grab;
          padding-bottom: 8px;
          margin-bottom: 8px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
        }
        .drag-bar:active { cursor: grabbing; }
        .title {
          font-size: 12.5px;
          font-weight: 600;
          display: flex;
          align-items: center;
          gap: 6px;
          letter-spacing: -0.01em;
        }
        .dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: var(--accent);
        }
        .close-btn {
          background: rgba(120, 120, 128, 0.24);
          border: none;
          color: #98989d;
          width: 22px;
          height: 22px;
          border-radius: 50%;
          cursor: pointer;
          font-size: 11px;
          line-height: 1;
        }
        .close-btn:hover { background: rgba(120, 120, 128, 0.38); color: #fff; }
        .vol-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 11.5px;
          color: #98989d;
          margin-bottom: 6px;
        }
        .vol-val { font-weight: 600; font-variant-numeric: tabular-nums; color: light-dark(#161618, #f2f2f0); }
        .controls-row {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 10px;
        }
        input[type="range"] {
          flex: 1;
          accent-color: var(--accent);
          cursor: pointer;
        }
        .mute-btn {
          background: rgba(120, 120, 128, 0.24);
          border: none;
          color: light-dark(#161618, #f2f2f0);
          border-radius: 999px;
          padding: 4px 10px;
          font-size: 11px;
          font-weight: 500;
          cursor: pointer;
        }
        .mute-btn.is-muted {
          background: rgba(255, 69, 58, 0.22);
          color: #ff453a;
        }
        .viz {
          display: grid;
          grid-template-columns: repeat(18, 1fr);
          gap: 2px;
          height: 22px;
          align-items: end;
          margin-bottom: 10px;
          padding: 4px;
          border-radius: 10px;
          background: rgba(0, 0, 0, 0.28);
        }
        .viz-bar {
          height: 100%;
          border-radius: 2px;
          background: var(--accent);
          opacity: 0.72;
          transform-origin: bottom center;
          transform: scaleY(0.06);
          transition: transform 85ms linear;
        }
        .presets {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 4px;
        }
        .p-btn {
          background: rgba(120, 120, 128, 0.22);
          border: 1px solid transparent;
          color: #d1d1d6;
          border-radius: 8px;
          padding: 5px 4px;
          font-size: 10.5px;
          font-weight: 500;
          cursor: pointer;
          transition: transform 220ms var(--ease), background 140ms;
        }
        .p-btn:hover { background: rgba(120, 120, 128, 0.34); color: #fff; }
        .p-btn:active { transform: scale(0.95); }
        .p-btn.is-active {
          background: rgba(10, 132, 255, 0.22);
          border-color: rgba(10, 132, 255, 0.5);
          color: #0a84ff;
          font-weight: 600;
        }
      </style>
      <div class="panel">
        <div class="drag-bar" id="drag-bar">
          <div class="title"><span class="dot"></span>TabEQ</div>
          <button class="close-btn" id="close-btn" title="Close">✕</button>
        </div>
        <div class="vol-row">
          <span>Volume</span>
          <span class="vol-val" id="vol-val">100%</span>
        </div>
        <div class="controls-row">
          <input type="range" id="vol-slider" min="0" max="250" value="100" />
          <button class="mute-btn" id="mute-btn">Mute</button>
        </div>
        <div class="viz" id="viz"></div>
        <div class="presets" id="presets"></div>
      </div>
    `;

    const vizEl = shadow.getElementById('viz');
    for (let i = 0; i < 18; i++) {
      const bar = document.createElement('div');
      bar.className = 'viz-bar';
      vizEl.appendChild(bar);
      vizBars.push(bar);
    }

    const presetsEl = shadow.getElementById('presets');
    PRESETS.forEach((p) => {
      const btn = document.createElement('button');
      btn.className = 'p-btn';
      btn.dataset.id = p.id;
      btn.textContent = p.name;
      btn.addEventListener('click', () => {
        pushState({ presetId: p.id, gains: [...p.gains], eqEnabled: true });
      });
      presetsEl.appendChild(btn);
    });

    shadow.getElementById('close-btn').addEventListener('click', () => togglePanel(false));
    shadow.getElementById('vol-slider').addEventListener('input', (e) => {
      const volume = Number(e.target.value);
      pushState({ volume, muted: volume === 0 });
    });
    shadow.getElementById('mute-btn').addEventListener('click', () => {
      pushState({ muted: !state.muted });
    });

    makeDraggable(shadow.getElementById('drag-bar'), hostEl);
  }

  function makeDraggable(handle, target) {
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;

    handle.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      handle.setPointerCapture(e.pointerId);
      const rect = target.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;
      target.style.right = 'auto';
      target.style.left = `${origLeft}px`;
      target.style.top = `${origTop}px`;

      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        const nextX = Math.max(8, Math.min(window.innerWidth - rect.width - 8, origLeft + dx));
        const nextY = Math.max(8, Math.min(window.innerHeight - rect.height - 8, origTop + dy));
        target.style.left = `${nextX}px`;
        target.style.top = `${nextY}px`;
      };

      const onUp = () => {
        handle.removeEventListener('pointermove', onMove);
        handle.removeEventListener('pointerup', onUp);
      };

      handle.addEventListener('pointermove', onMove);
      handle.addEventListener('pointerup', onUp);
    });
  }

  function renderUI() {
    if (!shadow) return;
    shadow.getElementById('vol-slider').value = state.volume;
    shadow.getElementById('vol-val').textContent = state.muted ? 'Muted' : `${state.volume}%`;
    const muteBtn = shadow.getElementById('mute-btn');
    muteBtn.classList.toggle('is-muted', state.muted);
    muteBtn.textContent = state.muted ? 'Unmute' : 'Mute';

    shadow.querySelectorAll('.p-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.id === state.presetId);
    });
  }

  async function pushState(partial) {
    state = { ...state, ...partial };
    renderUI();
    window.postMessage({ source: 'TABEQ_BRIDGE', type: 'APPLY_STATE', payload: state }, '*');
  }

  async function togglePanel(forceState = null) {
    isOpen = forceState !== null ? forceState : !isOpen;
    if (isOpen) {
      createPanel();
      if (!hostEl.isConnected) document.documentElement.appendChild(hostEl);
      const res = await chrome.runtime.sendMessage({ type: 'GET_MY_TAB_STATE' }).catch(() => null);
      if (res?.state) state = res.state;
      renderUI();
      window.postMessage({ source: 'TABEQ_BRIDGE', type: 'START_VISUALIZER' }, '*');
    } else if (hostEl && hostEl.isConnected) {
      hostEl.remove();
      window.postMessage({ source: 'TABEQ_BRIDGE', type: 'STOP_VISUALIZER' }, '*');
    }
  }

  window.addEventListener('tabeq:spectrum', (e) => {
    if (!isOpen || !Array.isArray(e.detail)) return;
    e.detail.forEach((val, idx) => {
      if (vizBars[idx]) {
        vizBars[idx].style.transform = `scaleY(${Math.max(0.06, Math.min(1, val)).toFixed(3)})`;
      }
    });
  });

  window.addEventListener('tabeq:state-updated', (e) => {
    if (e.detail) {
      state = { ...state, ...e.detail };
      if (isOpen) renderUI();
    }
  });

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === 'TOGGLE_FLOATING_PANEL') {
      togglePanel();
      sendResponse({ ok: true });
      return false;
    }
    return false;
  });
})();
