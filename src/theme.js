/* theme.js — 3 tema profesional (editorial, studio, blueprint) × 2 mode (terang, gelap) */

export const THEME_ORDER = ['editorial', 'studio', 'blueprint'];

export const THEME_LABELS = {
  editorial: 'Editorial',
  studio: 'Studio',
  blueprint: 'Blueprint',
};

export const PALETTE = {
  editorial: {
    light: { accent: '#2f5d50', accent2: '#9a6420' },
    dark: { accent: '#62b39c', accent2: '#d9a464' },
  },
  studio: {
    light: { accent: '#1e293b', accent2: '#8c5a1b' },
    dark: { accent: '#cbd5e1', accent2: '#d9a464' },
  },
  blueprint: {
    light: { accent: '#1d4ed8', accent2: '#a16207' },
    dark: { accent: '#60a5fa', accent2: '#e0a96d' },
  },
};

export function resolveMode(mode) {
  if (mode === 'light' || mode === 'dark') return mode;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function resolveTheme(cfg) {
  const theme = THEME_ORDER.includes(cfg.theme) ? cfg.theme : 'editorial';
  const mode = resolveMode(cfg.mode);
  const base = PALETTE[theme][mode];
  const custom = /^#[0-9a-f]{6}$/i.test(cfg.accent || '');
  return {
    theme,
    mode,
    accent: custom ? cfg.accent : base.accent,
    accent2: custom ? cfg.accent : base.accent2,
  };
}

export function applyTheme(t) {
  const r = document.documentElement;
  r.dataset.theme = t.theme;
  r.dataset.mode = t.mode;
  r.style.setProperty('--accent', t.accent);
  r.style.setProperty('--accent-2', t.accent2);
}
