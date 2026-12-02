/* settings.js — penyimpanan & panel pengaturan (⚙). Semua tersimpan lokal di browser. */
import { DEFAULTS, FIELDS } from './site.config.js';

const KEY = 'portfolio.settings.v1';

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    return sanitize(JSON.parse(raw));
  } catch {
    return { ...DEFAULTS };
  }
}

function save(cfg) {
  try {
    localStorage.setItem(KEY, JSON.stringify(cfg));
  } catch {
    /* penyimpanan diblokir (mode privat) — pengaturan tetap berlaku selama halaman terbuka */
  }
}

// Hanya kunci yang dikenal & bernilai valid yang diterima (aman untuk file impor).
function sanitize(obj) {
  const out = { ...DEFAULTS };
  if (!obj || typeof obj !== 'object') return out;
  for (const f of FIELDS) {
    const v = obj[f.key];
    if (typeof v !== 'string') continue;
    if (f.type === 'color' && v !== '' && !/^#[0-9a-f]{6}$/i.test(v)) continue;
    if (f.type === 'select' && !f.options.some(([val]) => val === v)) continue;
    out[f.key] = v.slice(0, 200);
  }
  return out;
}

export function initSettings({ onChange, onOpen, onClose, getAccent }) {
  let cfg = load();

  const btn = document.querySelector('#settings-btn');
  const panel = document.querySelector('#settings');
  const form = document.querySelector('#settings-form');
  const closeBtn = document.querySelector('#settings-close');
  const inputs = {};

  const update = (partial) => {
    cfg = { ...cfg, ...partial };
    save(cfg);
    onChange(cfg);
    if (!panel.hidden) fill();
  };

  // Bangun form dari FIELDS, dikelompokkan
  let group = null;
  let fs = null;
  for (const f of FIELDS) {
    if (f.group !== group) {
      group = f.group;
      fs = document.createElement('fieldset');
      const lg = document.createElement('legend');
      lg.textContent = group;
      fs.append(lg);
      form.append(fs);
    }
    const label = document.createElement('label');
    const span = document.createElement('span');
    span.textContent = f.label;

    let input;
    if (f.type === 'select') {
      input = document.createElement('select');
      for (const [val, text] of f.options) {
        const o = document.createElement('option');
        o.value = val;
        o.textContent = text;
        input.append(o);
      }
    } else {
      input = document.createElement('input');
      input.type = f.type;
      input.autocomplete = 'off';
      if (f.placeholder) input.placeholder = f.placeholder;
    }
    input.name = f.key;
    input.addEventListener('input', () => update({ [f.key]: input.value }));
    label.append(span, input);
    fs.append(label);
    inputs[f.key] = input;

    if (f.clearable) {
      const clear = document.createElement('button');
      clear.type = 'button';
      clear.className = 'mini-btn';
      clear.textContent = 'Pakai warna bawaan tema';
      clear.addEventListener('click', () => update({ [f.key]: '' }));
      fs.append(clear);
    }
  }

  function fill() {
    for (const f of FIELDS) {
      if (f.type === 'color') inputs[f.key].value = cfg[f.key] || getAccent?.() || '#4de1c1';
      else inputs[f.key].value = cfg[f.key] ?? '';
    }
  }

  function open() {
    fill();
    panel.hidden = false;
    requestAnimationFrame(() => panel.classList.add('is-open'));
    btn.setAttribute('aria-expanded', 'true');
    onOpen?.();
    inputs.name.focus({ preventScroll: true });
  }
  function close() {
    panel.classList.remove('is-open');
    btn.setAttribute('aria-expanded', 'false');
    setTimeout(() => (panel.hidden = true), 280);
    onClose?.();
    btn.focus({ preventScroll: true });
  }

  btn.addEventListener('click', () => (panel.hidden ? open() : close()));
  closeBtn.addEventListener('click', close);
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) close();
  });

  document.querySelector('#settings-reset').addEventListener('click', () => update({ ...DEFAULTS }));

  document.querySelector('#settings-export').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'portfolio-settings.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  const file = document.querySelector('#settings-file');
  document.querySelector('#settings-import').addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    try {
      update(sanitize(JSON.parse(await file.files[0].text())));
    } catch {
      alert('File pengaturan tidak valid.');
    }
    file.value = '';
  });

  const reload = () => {
    cfg = load();
    onChange(cfg);
    if (!panel.hidden) fill();
  };

  return { get: () => cfg, open, update, reload };
}
