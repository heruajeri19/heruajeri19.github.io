/* =====================================================================
   main.js — Titik masuk: Framed Layout, 3D Stage, 3 Tema, ID/EN, & /admin Double-Click CMS
   ===================================================================== */
import { resolveTheme, applyTheme, THEME_ORDER, THEME_LABELS } from './theme.js';
import { renderPortfolio } from './ui.js';
import { LIVE_SYSTEM_URLS } from './site.config.js';
import {
  isSupabaseEnabled,
  getDefaultStore,
  loadLocalStore,
  saveLocalStore,
  clearLocalStore,
  fetchRemoteStore,
  saveRemoteStore,
  saveSystemOverridesToSupabase,
  loginAdmin,
  getAdminSession,
  logoutAdmin,
} from './cms.js';

const $ = (s) => document.querySelector(s);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const PREFS_KEY = 'portfolio.settings.v1';

/* ---------- Preferensi tampilan per pengunjung (tema, mode, bahasa) ---------- */
function loadPrefs() {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
  } catch {
    return {};
  }
}
function savePrefs(patch) {
  const next = { ...loadPrefs(), ...patch };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

/* ---------- Toast notifikasi ---------- */
let toastTimer = null;
function showToast(msg) {
  const t = $('#toast');
  if (!t) return;
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 2800);
}

/* ---------- State Global ---------- */
let store = loadLocalStore();
let prefs = loadPrefs();
let currentLang = prefs.lang === 'en' ? 'en' : store.profile.lang || 'id';
let current3DMode = prefs.mode3d === 'scroll' ? 'scroll' : 'stage';
let currentTheme = null;
let isAdmin = !!getAdminSession();
let scene = null;

function curLangData() {
  return store.content[currentLang] || store.content.id;
}

function applyAll() {
  const cfg = {
    ...store.profile,
    theme: prefs.theme || store.profile.theme || 'editorial',
    mode: prefs.mode || store.profile.mode || 'light',
  };
  currentTheme = resolveTheme(cfg);
  applyTheme(currentTheme);
  document.documentElement.lang = currentLang;

  document.querySelectorAll('[data-bind]').forEach((n) => (n.textContent = cfg[n.dataset.bind] ?? ''));
  document.title = `${cfg.name} · ${cfg.role}`;

  const themeLabel = THEME_LABELS[currentTheme.theme] || 'Editorial';
  $('#theme-btn').textContent = innerWidth <= 720 ? themeLabel : `${currentLang === 'en' ? 'Theme' : 'Tema'}: ${themeLabel}`;
  $('#mode-btn').textContent = currentTheme.mode === 'dark' ? '☾' : '☀';
  $('#lang-btn').textContent = currentLang === 'id' ? 'EN' : 'ID';

  document.body.classList.toggle('is-scroll-3d', current3DMode === 'scroll');
  const stageBar = document.querySelector('.stage-bar');
  const stageBox = $('#stage-3d');
  if (stageBar && stageBox) {
    if (current3DMode === 'scroll' && stageBar.parentElement !== document.body) {
      document.body.append(stageBar);
    } else if (current3DMode === 'stage' && stageBar.parentElement !== stageBox) {
      stageBox.append(stageBar);
    }
  }
  const btn3d = $('#layout-3d-btn');
  if (btn3d) {
    btn3d.textContent = current3DMode === 'scroll' ? '3D: Scroll' : '3D: Stage';
    btn3d.title = current3DMode === 'scroll' ? '3D pecah mengikuti scroll & mouse (klik untuk Stage)' : '3D di bingkai Hero (klik untuk mode Scroll)';
  }

  document.body.classList.toggle('is-admin', isAdmin);
  $('#admin-bar').hidden = !isAdmin;

  renderPortfolio({
    data: curLangData(),
    profile: store.profile,
    liveSystems: store.liveSystems,
    lang: currentLang,
    isAdmin,
    admin: adminHandlers,
  });

  scene?.setConfig(cfg);
  scene?.setTheme(currentTheme);
  scene?.setCalloutLabels(curLangData().callouts);
  scene?.setLayoutMode(current3DMode);
}

/* ---------- Foto profil & CV statis ---------- */
(async () => {
  for (const name of ['Profil.jpg', 'profile.jpg']) {
    try {
      const r = await fetch(name, { method: 'HEAD' });
      if (r.ok && /image/i.test(r.headers.get('content-type') || '')) {
        const img = $('#avatar');
        if (img) {
          img.src = name;
          img.hidden = false;
        }
        break;
      }
    } catch {}
  }
})();

(async () => {
  for (const name of ['CV.pdf', 'cv.pdf']) {
    try {
      const r = await fetch(name, { method: 'HEAD' });
      if (r.ok && /pdf/i.test(r.headers.get('content-type') || '')) {
        ['#cv-link', '#hero-cv-link'].forEach((sel) => {
          const a = $(sel);
          if (a) {
            a.href = name;
            a.hidden = false;
          }
        });
        break;
      }
    } catch {}
  }
})();

/* ---------- Progress scroll ---------- */
addEventListener(
  'scroll',
  () => {
    const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    const p = Math.min(1, Math.max(0, scrollY / max));
    const bar = $('#bar');
    if (bar) bar.style.transform = `scaleX(${p})`;
  },
  { passive: true },
);

/* ---------- Tombol Navbar: Mode 3D, Bahasa, Tema, Mode ---------- */
$('#layout-3d-btn')?.addEventListener('click', () => {
  current3DMode = current3DMode === 'stage' ? 'scroll' : 'stage';
  prefs = savePrefs({ mode3d: current3DMode });
  applyAll();
  showToast(current3DMode === 'scroll' ? 'Mode 3D Scroll aktif (pecah mengikuti scroll & kursor).' : 'Mode 3D Stage aktif (rapi di bingkai Hero).');
});

$('#lang-btn').addEventListener('click', () => {
  currentLang = currentLang === 'id' ? 'en' : 'id';
  prefs = savePrefs({ lang: currentLang });
  applyAll();
});

$('#theme-btn').addEventListener('click', () => {
  const next = THEME_ORDER[(THEME_ORDER.indexOf(currentTheme.theme) + 1) % THEME_ORDER.length];
  prefs = savePrefs({ theme: next });
  applyAll();
});

$('#mode-btn').addEventListener('click', () => {
  const next = currentTheme.mode === 'dark' ? 'light' : 'dark';
  prefs = savePrefs({ mode: next });
  applyAll();
});

/* ---------- Modal Editor Universal (Double-Click Edit / Tambah / Hapus) ---------- */
const editorDlg = $('#admin-editor-modal');
const editorForm = $('#admin-editor-form');
const editorTitle = $('#admin-editor-title');
$('#admin-editor-close').addEventListener('click', () => editorDlg.close());
editorDlg.addEventListener('click', (e) => {
  if (e.target === editorDlg) editorDlg.close();
});

function openEditor({ title, fields, onSubmit, onDelete }) {
  editorTitle.textContent = title;
  editorForm.replaceChildren();
  fields.forEach((f) => {
    const lbl = document.createElement('label');
    const sp = document.createElement('span');
    sp.textContent = f.label;
    let inp;
    if (f.type === 'textarea') {
      inp = document.createElement('textarea');
      inp.value = f.value ?? '';
    } else if (f.type === 'checkbox') {
      inp = document.createElement('input');
      inp.type = 'checkbox';
      inp.checked = !!f.value;
      inp.style.width = 'auto';
    } else {
      inp = document.createElement('input');
      inp.type = f.type || 'text';
      inp.value = f.value ?? '';
    }
    inp.name = f.name;
    if (f.placeholder) inp.placeholder = f.placeholder;
    lbl.append(sp, inp);
    editorForm.append(lbl);
  });

  const actions = document.createElement('div');
  actions.className = 'admin-form-actions';
  if (onDelete) {
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'button button--ghost';
    del.style.color = '#dc2626';
    del.textContent = 'Hapus';
    del.addEventListener('click', () => {
      if (confirm('Hapus item ini?')) {
        onDelete();
        persistDraft();
        editorDlg.close();
      }
    });
    actions.append(del);
  }
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'button button--ghost';
  cancel.textContent = 'Batal';
  cancel.addEventListener('click', () => editorDlg.close());
  const save = document.createElement('button');
  save.type = 'submit';
  save.className = 'button';
  save.textContent = 'Terapkan';
  actions.append(cancel, save);
  editorForm.append(actions);

  editorForm.onsubmit = (e) => {
    e.preventDefault();
    const values = {};
    fields.forEach((f) => {
      const el = editorForm.elements[f.name];
      values[f.name] = f.type === 'checkbox' ? el.checked : el.value;
    });
    onSubmit(values);
    persistDraft();
    editorDlg.close();
  };
  editorDlg.showModal();
  editorForm.querySelector('input, textarea')?.focus();
}

function persistDraft() {
  saveLocalStore(store);
  applyAll();
  showToast('Perubahan diterapkan. Klik "Simpan" di Admin Bar untuk publikasi.');
}

/* ---------- Double-click langsung pada teks statis [data-edit] ---------- */
document.addEventListener('dblclick', (e) => {
  if (!isAdmin) return;
  const target = e.target.closest('[data-edit]');
  if (!target) return;
  e.preventDefault();
  const path = target.dataset.edit.split('.');
  const langObj = curLangData();
  let cur = langObj;
  for (let i = 0; i < path.length - 1; i++) cur = cur[path[i]];
  const key = path[path.length - 1];
  const isHtml = target.dataset.editHtml === '1';

  openEditor({
    title: `Edit Teks (${currentLang.toUpperCase()})`,
    fields: [
      {
        name: 'val',
        label: isHtml ? 'Teks (boleh pakai <em>miring</em> atau <strong>tebal</strong>)' : 'Teks',
        type: 'textarea',
        value: cur[key] ?? '',
      },
    ],
    onSubmit: ({ val }) => {
      cur[key] = val.trim();
    },
  });
});

/* ---------- Handler CRUD untuk semua item (Stats, Skills, Systems, Cases, Timeline, Certs) ---------- */
const adminHandlers = {
  editStat(idx) {
    const arr = curLangData().stats;
    const isNew = idx == null;
    const s = isNew ? { prefix: '', value: '', suffix: '', label: '', note: '' } : arr[idx];
    openEditor({
      title: isNew ? 'Tambah Dampak' : 'Edit Dampak',
      fields: [
        { name: 'prefix', label: 'Awalan (mis. Rp)', value: s.prefix || '' },
        { name: 'value', label: 'Angka utama (mis. 24)', value: s.value ?? '' },
        { name: 'suffix', label: 'Akhiran (mis. engineer / Miliar / %)', value: s.suffix || '' },
        { name: 'label', label: 'Keterangan utama', value: s.label || '' },
        { name: 'note', label: 'Catatan kecil', value: s.note || '' },
      ],
      onSubmit: (v) => {
        if (isNew) arr.push(v);
        else arr[idx] = v;
      },
      onDelete: isNew ? null : () => arr.splice(idx, 1),
    });
  },
  deleteStat(idx) {
    if (!confirm('Hapus kartu dampak ini?')) return;
    curLangData().stats.splice(idx, 1);
    persistDraft();
  },

  editSkillGroup(idx) {
    const arr = curLangData().skillGroups;
    const isNew = idx == null;
    const g = isNew ? { title: '', items: [] } : arr[idx];
    openEditor({
      title: isNew ? 'Tambah Kategori Keahlian' : 'Edit Kategori Keahlian',
      fields: [
        { name: 'title', label: 'Nama kategori', value: g.title || '' },
        { name: 'items', label: 'Daftar skill (pisahkan dengan koma)', type: 'textarea', value: (g.items || []).join(', ') },
      ],
      onSubmit: (v) => {
        const next = { title: v.title.trim(), items: v.items.split(',').map((x) => x.trim()).filter(Boolean) };
        if (isNew) arr.push(next);
        else arr[idx] = next;
      },
      onDelete: isNew ? null : () => arr.splice(idx, 1),
    });
  },
  deleteSkillGroup(idx) {
    if (!confirm('Hapus kategori keahlian ini?')) return;
    curLangData().skillGroups.splice(idx, 1);
    persistDraft();
  },
  addSkillItem(gIdx) {
    openEditor({
      title: 'Tambah Keahlian Baru',
      fields: [{ name: 'item', label: 'Nama keahlian / tools', value: '' }],
      onSubmit: ({ item }) => {
        if (item.trim()) curLangData().skillGroups[gIdx].items.push(item.trim());
      },
    });
  },
  editSkillItem(gIdx, iIdx) {
    const items = curLangData().skillGroups[gIdx].items;
    openEditor({
      title: 'Edit Keahlian',
      fields: [{ name: 'item', label: 'Nama keahlian / tools', value: items[iIdx] }],
      onSubmit: ({ item }) => {
        if (item.trim()) items[iIdx] = item.trim();
      },
      onDelete: () => items.splice(iIdx, 1),
    });
  },
  deleteSkillItem(gIdx, iIdx) {
    curLangData().skillGroups[gIdx].items.splice(iIdx, 1);
    persistDraft();
  },

  editSystem(idx) {
    const arr = curLangData().systems;
    const isNew = idx == null;
    const s = isNew
      ? { id: 'sys-' + Date.now(), code: '', title: '', benefit: '', purpose: '', highlights: [], features: [], stack: [], featured: true, liveUrl: '' }
      : arr[idx];
    openEditor({
      title: isNew ? 'Tambah Sistem' : `Edit Sistem ${s.code}`,
      fields: [
        { name: 'code', label: 'Kode Sistem (mis. PRISM)', value: s.code || '' },
        { name: 'title', label: 'Judul Sistem', value: s.title || '' },
        { name: 'benefit', label: 'Ringkasan manfaat (tampil di kartu)', type: 'textarea', value: s.benefit || '' },
        { name: 'purpose', label: 'Tujuan lengkap (tampil di modal)', type: 'textarea', value: s.purpose || '' },
        { name: 'highlights', label: 'Chip highlight (pisahkan koma)', value: (s.highlights || []).join(', ') },
        { name: 'features', label: 'Daftar fitur (satu baris = satu fitur)', type: 'textarea', value: (s.features || []).join('\n') },
        { name: 'stack', label: 'Teknologi (pisahkan koma)', value: (s.stack || []).join(', ') },
        { name: 'liveUrl', label: 'URL Live System HTTPS (opsional)', placeholder: 'https://...', value: s.liveUrl || store.liveSystems[s.id] || '' },
        { name: 'featured', label: 'Tampilkan di 3 sistem unggulan', type: 'checkbox', value: !!s.featured },
      ],
      onSubmit: (v) => {
        const next = {
          ...s,
          code: v.code.trim(),
          title: v.title.trim(),
          benefit: v.benefit.trim(),
          purpose: v.purpose.trim(),
          highlights: v.highlights.split(',').map((x) => x.trim()).filter(Boolean),
          features: v.features.split('\n').map((x) => x.trim()).filter(Boolean),
          stack: v.stack.split(',').map((x) => x.trim()).filter(Boolean),
          liveUrl: v.liveUrl.trim(),
          featured: !!v.featured,
        };
        if (next.liveUrl) store.liveSystems[next.id] = next.liveUrl;
        if (isNew) arr.push(next);
        else arr[idx] = next;
      },
      onDelete: isNew ? null : () => arr.splice(idx, 1),
    });
  },
  deleteSystem(idx) {
    if (!confirm('Hapus kartu sistem ini?')) return;
    curLangData().systems.splice(idx, 1);
    persistDraft();
  },

  editCase(idx) {
    const arr = curLangData().cases;
    const isNew = idx == null;
    const c = isNew ? { tag: '', title: '', metric: '', metricNote: '', did: [], result: '' } : arr[idx];
    openEditor({
      title: isNew ? 'Tambah Studi Kasus' : 'Edit Studi Kasus',
      fields: [
        { name: 'tag', label: 'Label / Tahun', value: c.tag || '' },
        { name: 'title', label: 'Judul studi kasus', value: c.title || '' },
        { name: 'metric', label: 'Angka utama (mis. Rp2 Miliar)', value: c.metric || '' },
        { name: 'metricNote', label: 'Keterangan angka', value: c.metricNote || '' },
        { name: 'did', label: 'Langkah yang dilakukan (satu baris = satu poin)', type: 'textarea', value: (c.did || []).join('\n') },
        { name: 'result', label: 'Hasil akhir', value: c.result || '' },
      ],
      onSubmit: (v) => {
        const next = {
          tag: v.tag.trim(),
          title: v.title.trim(),
          metric: v.metric.trim(),
          metricNote: v.metricNote.trim(),
          did: v.did.split('\n').map((x) => x.trim()).filter(Boolean),
          result: v.result.trim(),
        };
        if (isNew) arr.push(next);
        else arr[idx] = next;
      },
      onDelete: isNew ? null : () => arr.splice(idx, 1),
    });
  },
  deleteCase(idx) {
    if (!confirm('Hapus studi kasus ini?')) return;
    curLangData().cases.splice(idx, 1);
    persistDraft();
  },

  editTimeline(idx) {
    const arr = curLangData().timeline;
    const isNew = idx == null;
    const t = isNew ? { when: '', title: '', text: '' } : arr[idx];
    openEditor({
      title: isNew ? 'Tambah Perjalanan' : 'Edit Perjalanan',
      fields: [
        { name: 'when', label: 'Tahun / Periode', value: t.when || '' },
        { name: 'title', label: 'Judul / Posisi', value: t.title || '' },
        { name: 'text', label: 'Deskripsi', type: 'textarea', value: t.text || '' },
      ],
      onSubmit: (v) => {
        const next = { when: v.when.trim(), title: v.title.trim(), text: v.text.trim() };
        if (isNew) arr.push(next);
        else arr[idx] = next;
      },
      onDelete: isNew ? null : () => arr.splice(idx, 1),
    });
  },
  deleteTimeline(idx) {
    if (!confirm('Hapus item perjalanan ini?')) return;
    curLangData().timeline.splice(idx, 1);
    persistDraft();
  },

  editCert(idx) {
    const arr = curLangData().certs;
    const isNew = idx == null;
    openEditor({
      title: isNew ? 'Tambah Sertifikasi' : 'Edit Sertifikasi',
      fields: [{ name: 'val', label: 'Nama sertifikasi / skor bahasa', value: isNew ? '' : arr[idx] }],
      onSubmit: ({ val }) => {
        if (!val.trim()) return;
        if (isNew) arr.push(val.trim());
        else arr[idx] = val.trim();
      },
      onDelete: isNew ? null : () => arr.splice(idx, 1),
    });
  },
  deleteCert(idx) {
    curLangData().certs.splice(idx, 1);
    persistDraft();
  },
};

/* ---------- Tombol "+ Tambah" di tiap section ---------- */
$('#add-stat-btn').addEventListener('click', () => adminHandlers.editStat(null));
$('#add-skill-group-btn').addEventListener('click', () => adminHandlers.editSkillGroup(null));
$('#add-system-btn').addEventListener('click', () => adminHandlers.editSystem(null));
$('#add-case-btn').addEventListener('click', () => adminHandlers.editCase(null));
$('#add-timeline-btn').addEventListener('click', () => adminHandlers.editTimeline(null));
$('#add-cert-btn').addEventListener('click', () => adminHandlers.editCert(null));

/* ---------- Admin Bar Actions ---------- */
$('#admin-profile-btn').addEventListener('click', () => {
  const p = store.profile;
  openEditor({
    title: 'Edit Identitas & Kontak',
    fields: [
      { name: 'name', label: 'Nama lengkap', value: p.name || '' },
      { name: 'role', label: 'Jabatan', value: p.role || '' },
      { name: 'company', label: 'Perusahaan', value: p.company || '' },
      { name: 'email', label: 'Email', type: 'email', value: p.email || '' },
      { name: 'linkedin', label: 'LinkedIn URL', value: p.linkedin || '' },
      { name: 'instagram', label: 'Instagram URL', value: p.instagram || '' },
      { name: 'github', label: 'GitHub URL', value: p.github || '' },
      { name: 'whatsapp', label: 'WhatsApp (628...)', value: p.whatsapp || '' },
      { name: 'website', label: 'Website', value: p.website || '' },
    ],
    onSubmit: (v) => {
      Object.assign(store.profile, v);
    },
  });
});

$('#admin-save-btn').addEventListener('click', async () => {
  try {
    const res = await saveRemoteStore(store);
    showToast(res.target === 'supabase' ? 'Tersimpan ke Supabase (live untuk semua pengunjung)!' : 'Tersimpan di browser lokal (isi Supabase untuk live ke semua pengunjung).');
  } catch (err) {
    showToast(err.message || 'Gagal menyimpan.');
  }
});

$('#admin-export-btn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'portfolio-backup.json';
  a.click();
});

$('#admin-import-btn').addEventListener('click', () => $('#admin-import-file').click());
$('#admin-import-file').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (parsed.content && parsed.profile) {
      store = parsed;
      persistDraft();
      showToast('Backup JSON berhasil diimpor!');
    }
  } catch {
    showToast('File JSON tidak valid.');
  }
  e.target.value = '';
});

$('#admin-reset-btn').addEventListener('click', () => {
  if (!confirm('Reset semua perubahan lokal kembali ke konten default?')) return;
  clearLocalStore();
  store = getDefaultStore();
  applyAll();
  showToast('Konten dikembalikan ke default.');
});

$('#admin-logout-btn').addEventListener('click', () => {
  logoutAdmin();
  isAdmin = false;
  if (location.hash === '#/admin') history.replaceState(null, '', location.pathname + location.search);
  applyAll();
  showToast('Keluar dari Mode Admin.');
});

/* ---------- Login Admin via #/admin atau Ctrl+Shift+E ---------- */
const loginDlg = $('#admin-login-modal');
const loginForm = $('#admin-login-form');
const loginErr = $('#admin-login-error');

function openAdminLogin() {
  if (isAdmin) {
    showToast('Mode Admin sudah aktif. Double-click teks untuk edit.');
    return;
  }
  const supa = isSupabaseEnabled();
  $('#admin-supabase-fields').hidden = !supa;
  $('#admin-pin-fields').hidden = supa;
  $('#admin-login-hint').textContent = supa
    ? 'Masuk dengan akun Admin Supabase untuk mengedit portofolio secara live.'
    : 'Supabase belum dikonfigurasi. Masuk dengan PIN lokal (default: 2026) untuk mencoba editor double-click.';
  loginErr.hidden = true;
  loginForm.reset();
  loginDlg.showModal();
}

$('#admin-login-close').addEventListener('click', () => {
  loginDlg.close();
  if (location.hash === '#/admin') history.replaceState(null, '', location.pathname + location.search);
});

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginErr.hidden = true;
  try {
    await loginAdmin({
      email: loginForm.elements.email?.value,
      password: loginForm.elements.password?.value,
      pin: loginForm.elements.pin?.value,
    });
    isAdmin = true;
    loginDlg.close();
    applyAll();
    showToast('Mode Admin aktif! Double-click teks atau kartu untuk mengedit.');
  } catch (err) {
    loginErr.textContent = err.message || 'Gagal login.';
    loginErr.hidden = false;
  }
});

const checkAdminRoute = () => {
  if (location.hash === '#/admin' || location.pathname.endsWith('/admin')) openAdminLogin();
};
addEventListener('hashchange', checkAdminRoute);
addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'e') {
    e.preventDefault();
    openAdminLogin();
  }
});

/* ---------- Auto-wake server 5 sistem saat pengunjung membuka portofolio ---------- */
(() => {
  const sampleUrl = Object.values(LIVE_SYSTEM_URLS).find(Boolean);
  if (!sampleUrl) return;
  try {
    const origin = new URL(sampleUrl).origin;
    fetch(`${origin}/health`, { mode: 'no-cors' }).catch(() => {});
  } catch {}
})();

/* ---------- Bridge postMessage dari iframe sistem untuk simpan AS-IS -> TO-BE permanen ke Supabase ---------- */
addEventListener('message', async (e) => {
  const msg = e.data;
  if (!msg || msg.type !== 'SYS_SAVE_OVERRIDES') return;
  if (!isAdmin) {
    e.source?.postMessage({ type: 'SYS_SAVE_RESULT', ok: false, error: 'Login /admin terlebih dahulu.' }, '*');
    return;
  }
  try {
    await saveSystemOverridesToSupabase(msg.overrides || {});
    e.source?.postMessage({ type: 'SYS_SAVE_RESULT', ok: true }, '*');
    showToast('Perubahan teks sistem (AS-IS -> TO-BE) tersimpan permanen ke publik!');
  } catch (err) {
    e.source?.postMessage({ type: 'SYS_SAVE_RESULT', ok: false, error: err.message || 'Gagal simpan.' }, '*');
    showToast(err.message || 'Gagal simpan ke Supabase.');
  }
});

/* ---------- Muat data remote (Supabase) bila tersedia ---------- */
applyAll();
checkAdminRoute();

fetchRemoteStore().then((remote) => {
  if (remote) {
    store = remote;
    applyAll();
  }
});

/* ---------- Panggung 3D Interaktif di dalam .stage-3d ---------- */
const stageEl = $('#stage-3d');
const resetBtn = $('#scene-reset');
const poseBtns = document.querySelectorAll('[data-pose]');

(async () => {
  try {
    const { createScene } = await import('./scene.js');
    scene = createScene({
      container: stageEl,
      canvas: $('#gl'),
      calloutHost: $('#callouts'),
      config: store.profile,
      theme: currentTheme,
      reduceMotion,
      onUserRotate: (rotated) => {
        if (resetBtn) resetBtn.hidden = !rotated;
      },
    });
    scene.setCalloutLabels(curLangData().callouts);
    scene.setLayoutMode(current3DMode);

    poseBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        poseBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
        scene.setPose(btn.dataset.pose);
      });
    });

    resetBtn?.addEventListener('click', () => scene.resetRotation());

    const fsBtn = $('#stage-fs');
    fsBtn?.addEventListener('click', () => {
      const full = stageEl.classList.toggle('is-full');
      fsBtn.textContent = full ? '✕' : '⛶';
    });
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && stageEl.classList.contains('is-full')) {
        stageEl.classList.remove('is-full');
        if (fsBtn) fsBtn.textContent = '⛶';
      }
    });
  } catch (err) {
    console.warn('WebGL tidak tersedia:', err);
  }
})();
