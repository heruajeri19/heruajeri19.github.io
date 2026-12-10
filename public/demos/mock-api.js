/* mock-api.js - Client-Side Static Demo API Engine + Brand Renamer + Supabase Overrides */
(function () {
  if (window.__MOCK_API_INSTALLED__) return;
  window.__MOCK_API_INSTALLED__ = true;

  const REAL_FETCH = window.fetch.bind(window);
  let snapPromise = null;
  let snapData = null;

  function loadSnapshot() {
    if (snapData) return Promise.resolve(snapData);
    if (!snapPromise) {
      snapPromise = REAL_FETCH('./api-snapshot.json', { cache: 'no-cache' })
        .then((r) => (r.ok ? r.json() : {}))
        .catch(() => ({}))
        .then((d) => {
          snapData = d || {};
          return snapData;
        });
    }
    return snapPromise;
  }

  // Preload immediately
  loadSnapshot();

  function extractApiPath(urlStr) {
    try {
      const u = new URL(urlStr, location.href);
      const idx = u.pathname.indexOf('/api/');
      if (idx >= 0) return { path: u.pathname.slice(idx), search: u.search || '' };
      if (u.pathname.endsWith('/api')) return { path: '/api', search: u.search || '' };
      return null;
    } catch {
      return null;
    }
  }

  function resolveGet(snap, apiPath, search) {
    const clean = apiPath.replace(/\/+$/, '') || '/api';
    if (search && snap[clean + search] !== undefined) return snap[clean + search];
    if (snap[clean] !== undefined) return snap[clean];
    if (snap[apiPath] !== undefined) return snap[apiPath];

    // Health / heartbeat / online fallbacks
    if (clean === '/api/health') return { ok: true, status: 'ok', mode: 'static-demo' };
    if (clean.includes('online') || clean.includes('beat') || clean.includes('presence')) {
      return { ok: true, online: 1, count: 1, users: [{ sso: 'alan.safitri', name: 'Alan Sugeng Safitri' }] };
    }
    if (clean.includes('progress') || clean.includes('status')) {
      return { ok: true, running: false, status: 'idle', pct: 100, progress: 100 };
    }
    if (clean.includes('count') || clean.includes('badge')) {
      return { ok: true, count: 0, unread: 0, total: 0 };
    }

    // Dynamic /api/model/:suffix lookup for LAUNCHSYNC right panel
    if (clean.startsWith('/api/model/')) {
      const suffix = decodeURIComponent(clean.slice('/api/model/'.length));
      if (snap['/api/model/' + suffix]) return snap['/api/model/' + suffix];
      if (snap['/api/model/__default']) return { ...snap['/api/model/__default'], modelSuffix: suffix };
    }

    // Try matching parent list for /:id detail requests
    const m = clean.match(/^(\/api\/[a-z0-9\-]+)\/([^/]+)$/i);
    if (m && snap[m[1]]) {
      const parent = snap[m[1]];
      const arr = Array.isArray(parent) ? parent : (parent.rows || parent.items || parent.models || parent.projects || []);
      const found = arr.find((x) => String(x?.id) === m[2] || String(x?.code) === m[2]);
      if (found) return found;
    }

    return { ok: true, rows: [], items: [], data: [] };
  }

  function jsonResponse(data, status = 200) {
    return new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  window.fetch = async function (input, init) {
    const urlStr = typeof input === 'string' ? input : (input && input.url) || '';
    const method = ((init && init.method) || (typeof input !== 'string' && input && input.method) || 'GET').toUpperCase();
    const api = extractApiPath(urlStr);

    if (!api) return REAL_FETCH(input, init);

    const snap = await loadSnapshot();
    if (method === 'GET' || method === 'HEAD') {
      const data = resolveGet(snap, api.path, api.search);
      return jsonResponse(data, 200);
    }

    // Mutations (POST / PUT / PATCH / DELETE): succeed cleanly in static demo mode
    let bodyObj = {};
    try {
      if (init && typeof init.body === 'string') bodyObj = JSON.parse(init.body);
    } catch {}
    return jsonResponse({ ok: true, success: true, saved: true, demo: true, ...bodyObj }, 200);
  };

  /* ---------- Visible Brand Renaming (PRISM->VERIBO, MPS->SPECFLOW, BCPRC->CHECKPULSE, P-ONE->PACKHUB, PCKG->ENGDECK) ---------- */
  const BRAND_RULES = [
    [/\bPCKGRC\b/g, 'ENGDECK'],
    [/\bENGDECKRC\b/g, 'ENGDECK'],
    [/\bMPSRC-/g, 'SPEC-'],
    [/\[MPS\]/g, '[SPEC]'],
    [/\bPRISM\b/g, 'VERIBO'],
    [/\bBCPRC\b/g, 'CHECKPULSE'],
    [/\bP-ONE\b/g, 'PACKHUB'],
    [/\bP-One\b/g, 'PACKHUB'],
    [/\bPCKG\b/g, 'ENGDECK'],
    [/\bG-MATE\b/gi, 'PARTGUARD'],
    [/\bGMATE\b/gi, 'PARTGUARD'],
    [/\bNPRMS\b/g, 'LAUNCHSYNC'],
    [/\bPRMS\b/g, 'LAUNCHSYNC'],
    [/Printing Resource Management System/gi, 'NPD Release & Production Schedule'],
    [/Manual Drawing Approval/gi, 'Manual Book Spec Approval'],
    [/\bMPS\b/g, 'Manual Book Spec'],
    [/\bGMES\b/g, 'ERP'],
    [/\bNPDM\b/g, 'PLM'],
    [/\bLGERC\b/g, 'Packaging R&D'],
    [/\bLG Electronics\b/g, 'Global R&D Center'],
  ];

  // Optional Supabase global text overrides
  const SB_URL = 'https://wlumxpiqvfscmrquvzno.supabase.co';
  const SB_KEY = 'sb_publishable_6bvGm4ZQz0HswVZWEEPPcw_0z9kcDPE';
  let customOverrides = [];

  function applyTextTransform(node) {
    if (!node || !node.nodeValue || !node.nodeValue.trim()) return;
    const p = node.parentElement;
    if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|INPUT|CODE)$/i.test(p.tagName)) return;
    let txt = node.nodeValue;
    let changed = false;
    for (const [re, rep] of BRAND_RULES) {
      if (re.test(txt)) {
        txt = txt.replace(re, rep);
        changed = true;
      }
    }
    for (const [from, to] of customOverrides) {
      if (from && txt.includes(from)) {
        txt = txt.split(from).join(to);
        changed = true;
      }
    }
    if (changed) node.nodeValue = txt;
  }

  function sweepDOM(root) {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const list = [];
    while (walker.nextNode()) list.push(walker.currentNode);
    for (const n of list) applyTextTransform(n);
  }

  // Fetch optional Supabase AS-IS -> TO-BE overrides
  REAL_FETCH(`${SB_URL}/rest/v1/portfolio_store?id=eq.system_overrides&select=data`, {
    headers: { apikey: SB_KEY },
  })
    .then((r) => (r.ok ? r.json() : []))
    .then((rows) => {
      const map = rows && rows[0] && rows[0].data && rows[0].data.replacements;
      if (map && typeof map === 'object') {
        customOverrides = Object.entries(map).sort((a, b) => b[0].length - a[0].length);
        if (document.body) sweepDOM(document.body);
      }
    })
    .catch(() => {});

  window.addEventListener('DOMContentLoaded', () => {
    sweepDOM(document.body);
    const obs = new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === 'characterData') applyTextTransform(m.target);
        else for (const n of m.addedNodes) {
          if (n.nodeType === 3) applyTextTransform(n);
          else if (n.nodeType === 1) sweepDOM(n);
        }
      }
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  });
})();
