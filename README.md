# TabEQ — Per-Tab Audio & Equalizer

**TabEQ** is a lightweight, zero-dependency Manifest V3 browser extension that gives every browser tab independent volume control (`0% – 250%`), a real-time 10-band graphic equalizer, and device-tuned acoustic presets for earphones, earbuds, TWS, and headsets.

## Features

- **True Per-Tab Audio Isolation**: Each tab runs its own Web Audio graph (`AudioContext` + 10 `BiquadFilterNode`s + `GainNode` + `DynamicsCompressorNode` anti-clipping limiter + `AnalyserNode`) inside its own renderer process.
- **Device-Specific EQ Presets**:
  - **In-Ear**: Deeper sub-bass and tamed 2–4 kHz ear-canal resonance.
  - **Earbuds**: Compensates for non-sealing buds with fuller bass and vocal lift.
  - **Bluetooth TWS**: Restores compressed low-end, adds 4 kHz presence, and tames 8 kHz sibilance.
  - **Headset**: Smooth, fatigue-free over-ear/on-ear balance.
  - **Gaming**: Controlled bass with boosted 2–8 kHz footstep and directional cues.
  - **Bass Heavy**, **Vocal**, **Night Mode** (Fletcher-Munson), **Cinema**, **Flat**, plus 6 classic genre presets and custom user presets.
- **Three Ways to Control**:
  - **Toolbar Popup**: Fast, glassy control surface with live 10-band spectrum visualizer.
  - **Persistent Side Panel**: Follows your active tab across tab switches.
  - **Draggable Floating Panel**: Shadow DOM mini-EQ overlay directly on any webpage.
- **Dynamic Toolbar Feedback**: Toolbar icon updates with glowing EQ bars and a green dot when a tab plays audio, plus volume/mute badge.
- **Keyboard Shortcuts**:
  - `Alt+Shift+E` — Open TabEQ
  - `Alt+Shift+Up` / `Alt+Shift+Down` — Volume +10% / -10%
  - `Alt+Shift+M` — Mute / Unmute current tab

## Installation (Unpacked)

1. Open Chrome (or Edge/Brave/Arc) and navigate to `chrome://extensions`.
2. Enable **Developer mode** in the top-right corner.
3. Click **Load unpacked** and select the `TabEQ` folder.
4. Pin **TabEQ** to your toolbar for quick access and live audio feedback.

## How Per-Tab Audio Isolation Works

1. `content/audio-engine.js` is injected into the page's `MAIN` world at `document_start`, hooking both DOM `<audio>`/`<video>` elements and detached `new Audio()` playback.
2. When you adjust volume or EQ (or open the visualizer), TabEQ lazily creates an `AudioContext` for that tab only and routes media through a 10-band `BiquadFilterNode` chain, `GainNode`, soft `DynamicsCompressorNode` limiter, and `AnalyserNode`.
3. `content/bridge.js` (isolated world) syncs state with `background/service-worker.js`, which persists per-tab settings in `chrome.storage.local` and cleans up automatically when tabs close.
4. On DRM-protected streams (e.g., Netflix, Spotify Web), Encrypted Media Extensions block sample-level Web Audio access; TabEQ detects `mediaKeys` / `encrypted` events, shows a non-intrusive notice, and keeps native tab mute/unmute working.
