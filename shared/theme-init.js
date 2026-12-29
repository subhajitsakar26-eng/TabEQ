/**
 * TabEQ — Synchronous Theme & Accent Initializer (FOUC prevention)
 */
(() => {
  const meta = document.querySelector('meta[name="color-scheme"]');
  try {
    const cachedTheme = localStorage.getItem('tabeq_theme') || 'system';
    const cachedAccent = localStorage.getItem('tabeq_accent') || '#0a84ff';
    const cachedGlow = localStorage.getItem('tabeq_accent_glow') || 'rgba(10, 132, 255, 0.28)';

    if (meta) {
      meta.content = cachedTheme === 'system' ? 'light dark' : cachedTheme;
    }
    document.documentElement.style.setProperty('--accent', cachedAccent);
    document.documentElement.style.setProperty('--accent-glow', cachedGlow);
  } catch (_) {}

  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    chrome.storage.local.get('tabeq_settings').then((data) => {
      const s = data.tabeq_settings;
      if (!s) return;
      const theme = s.theme || 'system';
      if (meta) {
        meta.content = theme === 'system' ? 'light dark' : theme;
      }
      try {
        localStorage.setItem('tabeq_theme', theme);
      } catch (_) {}
    }).catch(() => {});
  }
})();
