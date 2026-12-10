/* =====================================================================
   cms.js — Penyimpanan konten portofolio (Supabase + fallback lokal).
   - Publik: membaca konten dari Supabase (jika dikonfigurasi) -> fallback default.
   - Admin (#/admin): login via Supabase Auth (atau PIN lokal jika Supabase belum diisi),
     lalu bisa edit/tambah/hapus semua konten dengan double-click.
   ===================================================================== */
import { getContent } from './content.js';
import { DEFAULTS, LIVE_SYSTEM_URLS, SUPABASE_CONFIG } from './site.config.js';

const LOCAL_CONTENT_KEY = 'portfolio.cms.v2';
const LOCAL_AUTH_KEY = 'portfolio.admin.session.v1';

const clone = (v) => JSON.parse(JSON.stringify(v));

export function isSupabaseEnabled() {
  return !!(SUPABASE_CONFIG?.url && SUPABASE_CONFIG?.anonKey);
}

export function getDefaultStore() {
  return {
    profile: { ...DEFAULTS },
    liveSystems: { ...LIVE_SYSTEM_URLS },
    content: {
      id: clone(getContent('id')),
      en: clone(getContent('en')),
    },
  };
}

function deepMerge(base, patch) {
  if (!patch || typeof patch !== 'object') return base;
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const k of Object.keys(patch)) {
    const pv = patch[k];
    const bv = base?.[k];
    if (pv && typeof pv === 'object' && !Array.isArray(pv) && bv && typeof bv === 'object' && !Array.isArray(bv)) {
      out[k] = deepMerge(bv, pv);
    } else if (pv !== undefined) {
      out[k] = pv;
    }
  }
  return out;
}

const LEGACY_CODES = {
  PRISM: 'VERIBO',
  MPS: 'SPECFLOW',
  BCPRC: 'CHECKPULSE',
  GMATE: 'PARTGUARD',
  NPRMS: 'LAUNCHSYNC',
  'P-ONE': 'PACKHUB',
  PCKG: 'ENGDECK',
};

function normalizeStore(st) {
  if (!st || typeof st !== 'object') return st;
  if (st.liveSystems && typeof st.liveSystems === 'object') {
    for (const k of Object.keys(st.liveSystems)) {
      if (String(st.liveSystems[k] || '').includes('snapdeploy.app')) st.liveSystems[k] = '';
    }
  }
  for (const lang of ['id', 'en']) {
    const list = st.content?.[lang]?.systems;
    if (Array.isArray(list)) {
      for (const s of list) {
        if (s && LEGACY_CODES[s.code]) s.code = LEGACY_CODES[s.code];
        if (s && String(s.liveUrl || '').includes('snapdeploy.app')) s.liveUrl = '';
      }
    }
  }
  return st;
}

export function loadLocalStore() {
  const base = getDefaultStore();
  try {
    const raw = localStorage.getItem(LOCAL_CONTENT_KEY);
    if (!raw) return base;
    return normalizeStore(deepMerge(base, JSON.parse(raw)));
  } catch {
    return base;
  }
}

export function saveLocalStore(store) {
  try {
    localStorage.setItem(LOCAL_CONTENT_KEY, JSON.stringify(store));
  } catch (e) {
    console.warn('Gagal simpan ke localStorage:', e);
  }
}

export function clearLocalStore() {
  try {
    localStorage.removeItem(LOCAL_CONTENT_KEY);
  } catch {}
}

/* ---------- Supabase REST helpers (tanpa library berat) ---------- */
export async function fetchRemoteStore() {
  if (!isSupabaseEnabled()) return null;
  try {
    const res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/portfolio_store?id=eq.main&select=data`, {
      headers: {
        apikey: SUPABASE_CONFIG.anonKey,
      },
    });
    if (!res.ok) return null;
    const rows = await res.json();
    if (rows?.[0]?.data) return normalizeStore(deepMerge(getDefaultStore(), rows[0].data));
    return null;
  } catch {
    return null;
  }
}

export async function loginAdmin({ email, password, pin }) {
  if (isSupabaseEnabled()) {
    const res = await fetch(`${SUPABASE_CONFIG.url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_CONFIG.anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok || !data.access_token) {
      throw new Error(data.error_description || data.msg || 'Email atau password salah.');
    }
    const session = { mode: 'supabase', token: data.access_token, email: data.user?.email || email };
    sessionStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify(session));
    return session;
  }

  // Mode lokal (sebelum Supabase dikonfigurasi): PIN default "2026"
  const expectedPin = SUPABASE_CONFIG?.localPin || '2026';
  if (String(pin || '').trim() !== String(expectedPin)) {
    throw new Error('PIN admin salah.');
  }
  const session = { mode: 'local', email: 'admin@local' };
  sessionStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify(session));
  return session;
}

export function getAdminSession() {
  try {
    const raw = sessionStorage.getItem(LOCAL_AUTH_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function logoutAdmin() {
  try {
    sessionStorage.removeItem(LOCAL_AUTH_KEY);
  } catch {}
}

export async function saveRemoteStore(store) {
  saveLocalStore(store);
  const session = getAdminSession();
  if (!isSupabaseEnabled() || !session?.token) {
    return { target: 'local' };
  }
  const res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/portfolio_store`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_CONFIG.anonKey,
      Authorization: `Bearer ${session.token}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates',
    },
    body: JSON.stringify({ id: 'main', data: store, updated_at: new Date().toISOString() }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal simpan ke Supabase: ${errText}`);
  }
  return { target: 'supabase' };
}

export async function saveSystemOverridesToSupabase(overrides) {
  const session = getAdminSession();
  if (!isSupabaseEnabled() || !session?.token) {
    throw new Error('Harus login sebagai Admin Supabase di /admin terlebih dahulu.');
  }
  const res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/portfolio_store`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_CONFIG.anonKey,
      Authorization: `Bearer ${session.token}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates',
    },
    body: JSON.stringify({ id: 'system_overrides', data: overrides, updated_at: new Date().toISOString() }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal simpan ke Supabase: ${errText}`);
  }
  return true;
}

export async function fetchSystemOverridesFromSupabase() {
  if (!isSupabaseEnabled()) return {};
  try {
    const res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/portfolio_store?id=eq.system_overrides&select=data`, {
      headers: { apikey: SUPABASE_CONFIG.anonKey },
    });
    if (!res.ok) return {};
    const rows = await res.json();
    return rows?.[0]?.data || {};
  } catch {
    return {};
  }
}
