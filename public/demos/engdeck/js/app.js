(function () {
  'use strict';
  // PCKGRC_PATCH_01: admins, light mode, online users, workspace return,
  // per-system activity, show_in_all visibility, tab rename fix.

  const PING_MS = 30000;
  const THEME_KEY = 'pckgrc-theme';
  const SVG_USERS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>';

  const state = {
    systems: [],
    categories: ['All'],
    activeCategory: 'All',
    searchTerm: '',
    openTabs: [], // array of system objects currently open in workspace
    activeTabId: null,
    isFullscreen: false,
    editingId: null, // null = Add mode, number = Edit mode (system id)
    user: { username: null, displayName: 'Guest', role: 'viewer' },
    online: [],
    bySystem: {},
    clientId: getClientId()
  };

  const el = {
    userName: document.getElementById('userName'),
    userRole: document.getElementById('userRole'),
    addSystemBtn: document.getElementById('addSystemBtn'),
    categoryBar: document.getElementById('categoryBar'),
    systemGrid: document.getElementById('systemGrid'),
    emptyState: document.getElementById('emptyState'),
    gridView: document.getElementById('gridView'),
    workspaceView: document.getElementById('workspaceView'),
    openTabsBar: document.getElementById('openTabs'),
    workspaceFrames: document.getElementById('workspaceFrames'),
    backToPortalBtn: document.getElementById('backToPortalBtn'),
    fullscreenBtn: document.getElementById('fullscreenBtn'),
    searchInput: document.getElementById('searchInput'),
    modal: document.getElementById('addSystemModal'),
    modalTitle: document.getElementById('modalTitle'),
    submitSystemBtn: document.getElementById('submitSystemBtn'),
    form: document.getElementById('addSystemForm'),
    closeModalBtn: document.getElementById('closeModalBtn'),
    cancelAddBtn: document.getElementById('cancelAddBtn'),
    formError: document.getElementById('formError'),
    ssoDebug: document.getElementById('ssoDebug'),
    themeBtn: document.getElementById('themeBtn'),
    workspaceBtn: document.getElementById('workspaceBtn'),
    workspaceCount: document.getElementById('workspaceCount'),
    onlineBtn: document.getElementById('onlineBtn'),
    onlineCount: document.getElementById('onlineCount'),
    infoModal: document.getElementById('infoModal'),
    infoTitle: document.getElementById('infoTitle'),
    infoBody: document.getElementById('infoBody'),
    infoCloseBtn: document.getElementById('infoCloseBtn')
  };

  // ---------------------------------------------------------------
  // INIT
  // ---------------------------------------------------------------
  async function init() {
    paintThemeButton();
    await loadSession();
    await loadSystems();
    bindEvents();
    loadPresets(); // PCKGRC_PATCH_02
    initPatch03(); // PCKGRC_PATCH_03
    startPresence();
  }

  async function loadSession() {
    try {
      const res = await fetch('/api/session');
      state.user = await res.json();
    } catch (err) {
      console.error('Failed to load session', err);
    }
    el.userName.textContent = state.user.displayName || 'Guest';
    el.userRole.textContent = state.user.role;
    if (state.user.role === 'admin') {
      el.addSystemBtn.classList.remove('hidden');
    }
    if (state.user.ssoDebugReason) {
      el.ssoDebug.textContent = 'SSO not resolved: ' + state.user.ssoDebugReason;
      el.ssoDebug.classList.remove('hidden');
    }
  }

  async function loadSystems() {
    try {
      const res = await fetch('/api/systems');
      state.systems = await res.json();
    } catch (err) {
      console.error('Failed to load systems', err);
      state.systems = [];
    }
    rebuildCategories();
    renderGrid();
  }

  function rebuildCategories() {
    const cats = new Set(['All']);
    state.systems.forEach((s) => cats.add(s.category || 'General'));
    state.categories = p03Categories(Array.from(cats)); // PCKGRC_PATCH_03

    el.categoryBar.innerHTML = '';
    state.categories.forEach((cat) => {
      const btn = document.createElement('button');
      btn.className = 'cat-chip' + (cat === state.activeCategory ? ' active' : '');
      btn.textContent = cat;
      btn.dataset.cat = cat;
      btn.addEventListener('click', () => {
        state.activeCategory = cat;
        rebuildCategories();
        renderGrid();
      });
      el.categoryBar.appendChild(btn);
    });
  }

  // ---------------------------------------------------------------
  // GRID RENDERING
  // ---------------------------------------------------------------
  function filteredSystems() {
    return state.systems.filter((s) => {
      const inAll = s.show_in_all !== false;
      // "All" tab hides category-only systems, but search still finds them
      const matchesCat = state.activeCategory === 'All'
        ? (inAll || !!state.searchTerm)
        : (s.category || 'General') === state.activeCategory;
      const matchesSearch =
        !state.searchTerm ||
        s.name.toLowerCase().includes(state.searchTerm) ||
        (s.description || '').toLowerCase().includes(state.searchTerm);
      return matchesCat && matchesSearch;
    });
  }

  function renderGrid() {
    const list = p03Arrange(filteredSystems()); // PCKGRC_PATCH_03
    el.systemGrid.innerHTML = '';
    el.emptyState.classList.toggle('hidden', list.length > 0);
    list.forEach((sys) => {
      el.systemGrid.appendChild(buildCard(sys));
    });
    setupLazyPreviews();
    decorateCards(); // PCKGRC_PATCH_03
    paintCardStatus();
  }

  function buildCard(sys) {
    const card = document.createElement('div');
    card.className = 'system-card';
    card.dataset.id = sys.id;

    const isAdmin = state.user.role === 'admin';

    const previewInner = sys.allow_embed
      ? `<iframe class="preview-iframe" data-src="${escapeAttr(sys.url)}" loading="lazy" referrerpolicy="no-referrer"></iframe>`
      : `<div class="preview-fallback">${escapeHtml(initials(sys.name))}</div>`;

    const adminTools = isAdmin
      ? `<div class="card-admin-tools">
           <button class="icon-btn" data-action="edit" title="Edit system">&#9998;</button>
           <button class="icon-btn icon-danger" data-action="delete" title="Delete system">&#128465;</button>
         </div>`
      : '';

    const catOnly = isAdmin && sys.show_in_all === false
      ? '<span class="cat-only-badge" title="Hidden from the All tab">Category only</span>'
      : '';

    card.innerHTML = `
      <div class="preview-wrap">
        ${previewInner}
        <button class="icon-btn card-activity" data-action="activity" title="Activity: online now &amp; last access">${SVG_USERS}<span class="act-n"></span></button>
        ${adminTools}
        <div class="preview-click-catcher" title="Expand ${escapeAttr(sys.name)}"></div>
      </div>
      <div class="card-body">
        <div class="card-title-row">
          <span class="card-title-left">
            <span class="card-title">${escapeHtml(sys.name)}</span>
            <span class="open-badge" title="Open in Workspace">Open</span>
            ${catOnly}
          </span>
          <span class="card-category">${escapeHtml(sys.category || 'General')}</span>
        </div>
        <div class="card-desc">${escapeHtml(sys.description || '')}</div>
        <div class="card-actions">
          <button class="btn btn-ghost btn-sm" data-action="newtab">Open in New Tab</button>
          <button class="btn btn-primary btn-sm" data-action="expand">Expand</button>
        </div>
      </div>
    `;

    card.querySelector('.preview-click-catcher').addEventListener('click', () => openTab(sys));
    card.querySelector('[data-action="expand"]').addEventListener('click', () => openTab(sys));
    card.querySelector('[data-action="newtab"]').addEventListener('click', (e) => {
      e.stopPropagation();
      logAccess(sys.id, 'newtab');
      window.open(sys.url, '_blank', 'noopener,noreferrer');
    });
    card.querySelector('[data-action="activity"]').addEventListener('click', (e) => {
      e.stopPropagation();
      openActivity(sys);
    });

    const editBtn = card.querySelector('[data-action="edit"]');
    if (editBtn) {
      editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openModal(sys);
      });
    }
    const deleteBtn = card.querySelector('[data-action="delete"]');
    if (deleteBtn) {
      deleteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        handleDeleteSystem(sys);
      });
    }

    return card;
  }

  // Updates "Open" badge + online counter on cards without re-rendering previews
  function paintCardStatus() {
    const openIds = new Set(state.openTabs.map((t) => t.id));
    el.systemGrid.querySelectorAll('.system-card').forEach((card) => {
      const id = Number(card.dataset.id);
      card.classList.toggle('is-open', openIds.has(id));
      const n = state.bySystem[id] || 0;
      const btn = card.querySelector('.card-activity');
      if (btn) {
        btn.classList.toggle('has-online', n > 0);
        btn.querySelector('.act-n').textContent = n > 0 ? String(n) : '';
      }
    });
  }

  function setupLazyPreviews() {
    const iframes = document.querySelectorAll('.preview-iframe[data-src]');
    if (!('IntersectionObserver' in window)) {
      iframes.forEach((f) => {
        f.src = f.dataset.src;
        f.removeAttribute('data-src');
      });
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const f = entry.target;
          f.src = f.dataset.src;
          f.removeAttribute('data-src');
          observer.unobserve(f);
        }
      });
    }, { rootMargin: '150px' });
    iframes.forEach((f) => observer.observe(f));
  }

  // ---------------------------------------------------------------
  // WORKSPACE (EXPAND) VIEW
  // ---------------------------------------------------------------
  function openTab(sys) {
    if (!state.openTabs.find((t) => t.id === sys.id)) {
      state.openTabs.push(sys);
    }
    state.activeTabId = sys.id;
    logAccess(sys.id, 'expand');
    showWorkspace();
    renderWorkspace();
    sendPing();
  }

  function closeTab(id, e) {
    if (e) e.stopPropagation();
    const wasOpen = state.openTabs.some((t) => t.id === id);
    state.openTabs = state.openTabs.filter((t) => t.id !== id);
    const frame = document.getElementById('frame-' + id);
    if (frame) frame.remove();
    if (state.activeTabId === id) {
      state.activeTabId = state.openTabs.length ? state.openTabs[state.openTabs.length - 1].id : null;
    }
    if (!state.openTabs.length) {
      exitFullscreen();
      showGrid();
    } else {
      renderWorkspace();
    }
    updateWorkspaceBtn();
    paintCardStatus();
    if (wasOpen) sendPing();
  }

  function renderWorkspace() {
    // Tab bar
    el.openTabsBar.innerHTML = '';
    state.openTabs.forEach((sys) => {
      const tab = document.createElement('button');
      tab.className = 'tab-item' + (sys.id === state.activeTabId ? ' active' : '');
      tab.innerHTML = `${escapeHtml(sys.name)} <span class="tab-close" data-id="${sys.id}">&times;</span>`;
      tab.addEventListener('click', () => {
        state.activeTabId = sys.id;
        renderWorkspace();
        sendPing();
      });
      tab.querySelector('.tab-close').addEventListener('click', (e) => closeTab(sys.id, e));
      el.openTabsBar.appendChild(tab);
    });

    // Frames - keep existing iframes in DOM (preserve state), add missing, toggle active
    state.openTabs.forEach((sys) => {
      let frameWrap = document.getElementById('frame-' + sys.id);
      if (!frameWrap) {
        frameWrap = document.createElement('div');
        frameWrap.className = 'workspace-frame-item';
        frameWrap.id = 'frame-' + sys.id;
        if (sys.allow_embed) {
          frameWrap.innerHTML = `<iframe src="${escapeAttr(sys.url)}" referrerpolicy="no-referrer"></iframe>`;
        } else {
          frameWrap.innerHTML = `
            <div class="workspace-frame-blocked">
              <p>${escapeHtml(sys.name)} is not configured for embedding.</p>
              <button class="btn btn-primary" onclick="window.open('${escapeAttr(sys.url)}','_blank')">Open in New Tab</button>
            </div>`;
        }
        el.workspaceFrames.appendChild(frameWrap);
      }
      frameWrap.classList.toggle('active', sys.id === state.activeTabId);
    });
  }

  function showWorkspace() {
    el.gridView.classList.add('hidden');
    el.workspaceView.classList.remove('hidden');
    updateWorkspaceBtn();
  }

  function showGrid() {
    el.workspaceView.classList.add('hidden');
    el.gridView.classList.remove('hidden');
    updateWorkspaceBtn();
    paintCardStatus();
  }

  function isWorkspaceVisible() {
    return !el.workspaceView.classList.contains('hidden');
  }

  // Topbar "Workspace (n)" button - visible on the portal while tabs are still open
  function updateWorkspaceBtn() {
    const n = state.openTabs.length;
    el.workspaceCount.textContent = String(n);
    el.workspaceBtn.classList.toggle('hidden', !n || isWorkspaceVisible());
  }

  function returnToWorkspace() {
    if (!state.openTabs.length) return;
    if (!state.openTabs.find((t) => t.id === state.activeTabId)) {
      state.activeTabId = state.openTabs[state.openTabs.length - 1].id;
    }
    showWorkspace();
    renderWorkspace();
    sendPing();
  }

  // ---------------------------------------------------------------
  // FULLSCREEN TOGGLE (app-level, not browser Fullscreen API - hides
  // the portal chrome so the expanded system takes the whole viewport)
  // ---------------------------------------------------------------
  function toggleFullscreen() {
    state.isFullscreen ? exitFullscreen() : enterFullscreen();
  }

  function enterFullscreen() {
    state.isFullscreen = true;
    document.body.classList.add('app-fullscreen');
    el.fullscreenBtn.classList.add('active');
    el.fullscreenBtn.innerHTML = '&#10005; Exit Full Screen';
  }

  function exitFullscreen() {
    state.isFullscreen = false;
    document.body.classList.remove('app-fullscreen');
    el.fullscreenBtn.classList.remove('active');
    el.fullscreenBtn.innerHTML = '&#9974; Full Screen';
  }

  // ---------------------------------------------------------------
  // THEME (light / dark)
  // ---------------------------------------------------------------
  function currentTheme() {
    return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  }

  function setTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem(THEME_KEY, t); } catch (e) { /* ignore */ }
    paintThemeButton();
  }

  function paintThemeButton() {
    const light = currentTheme() === 'light';
    el.themeBtn.innerHTML = light ? '&#127769;' : '&#9728;';
    el.themeBtn.title = light ? 'Switch to dark mode' : 'Switch to light mode';
  }

  // ---------------------------------------------------------------
  // PRESENCE (online users) + ACCESS LOG
  // ---------------------------------------------------------------
  function getClientId() {
    const gen = () => 'c' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
    try {
      let id = sessionStorage.getItem('pckgrc-client');
      if (!id) {
        id = gen();
        sessionStorage.setItem('pckgrc-client', id);
      }
      return id;
    } catch (e) {
      return gen();
    }
  }

  function presencePayload() {
    return {
      clientId: state.clientId,
      openSystems: state.openTabs.map((t) => t.id),
      activeSystem: isWorkspaceVisible() ? state.activeTabId : null
    };
  }

  async function sendPing() {
    if (document.visibilityState !== 'visible') return; // only while the browser tab is active
    try {
      const res = await fetch('/api/presence/ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(presencePayload())
      });
      const d = await res.json();
      if (d && d.ok) {
        state.online = d.online || [];
        state.bySystem = d.bySystem || {};
        paintOnline();
        paintCardStatus();
      }
    } catch (err) {
      /* network hiccup - next heartbeat will retry */
    }
  }

  function startPresence() {
    sendPing();
    setInterval(sendPing, PING_MS);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') sendPing();
    });
    window.addEventListener('pagehide', () => {
      try {
        navigator.sendBeacon('/api/presence/leave', JSON.stringify({ clientId: state.clientId }));
      } catch (e) { /* ignore */ }
    });
  }

  function logAccess(systemId, mode) {
    if (!state.user.username) return; // guests are not logged
    fetch('/api/presence/access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ systemId, mode })
    }).catch(() => {});
  }

  function systemName(id) {
    const s = state.systems.find((x) => x.id === id);
    return s ? s.name : '#' + id;
  }

  function paintOnline() {
    el.onlineCount.textContent = String(state.online.length);
    if (document.getElementById('onlinePop')) renderOnlinePop();
  }

  function renderOnlinePop() {
    const pop = document.getElementById('onlinePop');
    if (!pop) return;
    const me = state.user.username;
    const rows = state.online.map((u) => {
      const you = me && me === u.sso;
      const sysParts = (u.open || []).map((id) => {
        const nm = escapeHtml(systemName(id));
        return (u.active || []).includes(id) ? `<b>${nm}</b>` : nm;
      });
      const sysLine = sysParts.length ? `<small class="on-sys">Expand: ${sysParts.join(', ')}</small>` : '';
      return `<div class="on-row">
          <span class="av">${escapeHtml(personInitials(u.name || u.sso))}</span>
          <span class="on-nm">
            <b>${escapeHtml(u.name || u.sso)}${you ? ' <em>(you)</em>' : ''}</b>
            <small>${escapeHtml(u.sso)}${u.dept ? ' &middot; ' + escapeHtml(u.dept) : ''}</small>
            ${sysLine}
          </span>
          <span class="on-ago">${ago(u.ago)}</span>
        </div>`;
    }).join('');

    pop.innerHTML =
      `<div class="pop-h"><b>Online now</b><small>${state.online.length} user(s) with PCKGRC open</small></div>` +
      `<div class="on-list">${rows || '<div class="muted">No SSO session detected.</div>'}</div>` +
      (state.user.role === 'admin'
        ? '<div class="pop-foot"><button type="button" class="btn btn-ghost btn-sm" id="manageAdminsBtn">Manage admins</button></div>'
        : '');

    const admBtn = document.getElementById('manageAdminsBtn');
    if (admBtn) {
      admBtn.addEventListener('click', () => {
        closeOnlinePop();
        openAdmins();
      });
    }
  }

  function toggleOnlinePop(e) {
    if (e) e.stopPropagation();
    if (document.getElementById('onlinePop')) {
      closeOnlinePop();
      return;
    }
    const pop = document.createElement('div');
    pop.id = 'onlinePop';
    pop.className = 'pop';
    document.body.appendChild(pop);
    renderOnlinePop();
    placePop(pop, el.onlineBtn);
    sendPing();
  }

  function closeOnlinePop() {
    const p = document.getElementById('onlinePop');
    if (p) p.remove();
  }

  function placePop(pop, anchor) {
    const r = anchor.getBoundingClientRect();
    const w = pop.offsetWidth;
    const left = Math.min(window.innerWidth - w - 8, Math.max(8, r.right - w));
    pop.style.left = left + 'px';
    pop.style.top = (r.bottom + 6) + 'px';
  }

  // ---------------------------------------------------------------
  // INFO MODAL (shared by Activity + Manage admins)
  // ---------------------------------------------------------------
  function openInfo(title, html) {
    el.infoTitle.textContent = title;
    el.infoBody.innerHTML = html;
    el.infoModal.classList.remove('hidden');
  }

  function closeInfo() {
    el.infoModal.classList.add('hidden');
    el.infoBody.innerHTML = '';
  }

  // ---------------------------------------------------------------
  // ACTIVITY PER SYSTEM (online now + last 10 access)
  // ---------------------------------------------------------------
  async function openActivity(sys) {
    openInfo('Activity \u00b7 ' + sys.name, '<div class="muted">Loading&hellip;</div>');
    const token = 'act-' + sys.id + '-' + Date.now();
    el.infoBody.dataset.token = token;
    try {
      const res = await fetch(`/api/presence/system/${sys.id}`);
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.ok) throw new Error(d.error || 'Failed to load activity.');
      if (el.infoBody.dataset.token !== token) return; // modal was closed / reused
      renderActivity(d);
    } catch (err) {
      if (el.infoBody.dataset.token === token) {
        el.infoBody.innerHTML = `<div class="muted">${escapeHtml(err.message)}</div>`;
      }
    }
  }

  function renderActivity(d) {
    const me = state.user.username;
    const online = d.online || [];
    const recent = d.recent || [];

    const onlineHtml = online.length
      ? online.map((u) => `<div class="act-row">
          <span class="av">${escapeHtml(personInitials(u.name || u.sso))}</span>
          <span class="on-nm">
            <b>${escapeHtml(u.name || u.sso)}${me === u.sso ? ' <em>(you)</em>' : ''}</b>
            <small>${escapeHtml(u.sso)}${u.dept ? ' &middot; ' + escapeHtml(u.dept) : ''}</small>
          </span>
          <span class="act-right">
            ${u.viewing ? '<span class="tag tag-green">Viewing</span>' : '<span class="tag">Open in background</span>'}
            <span>${ago(u.ago)}</span>
          </span>
        </div>`).join('')
      : '<div class="muted">Nobody has this system open via Expand right now.</div>';

    const recentHtml = recent.length
      ? recent.map((r, i) => `<div class="act-row">
          <span class="act-idx">${i + 1}</span>
          <span class="av">${escapeHtml(personInitials(r.name || r.sso))}</span>
          <span class="on-nm">
            <b>${escapeHtml(r.name || r.sso)}${me === r.sso ? ' <em>(you)</em>' : ''}</b>
            <small>${escapeHtml(r.sso)}${r.dept ? ' &middot; ' + escapeHtml(r.dept) : ''}</small>
          </span>
          <span class="act-right">
            <span>${escapeHtml(formatWIB(r.accessed_at))}</span>
            <span class="tag ${r.mode === 'newtab' ? '' : 'tag-accent'}">${r.mode === 'newtab' ? 'New Tab' : 'Expand'}</span>
          </span>
        </div>`).join('')
      : '<div class="muted">No access recorded yet.</div>';

    el.infoBody.innerHTML =
      `<div class="sec-h">Online now <span class="cnt">${online.length}</span></div>${onlineHtml}` +
      `<div class="sec-h">Last ${recent.length || 10} access <span class="cnt">latest per user</span></div>${recentHtml}` +
      '<div class="muted note">Online = opened via Expand in PCKGRC (heartbeat within 90s). ' +
      'Open in New Tab is logged but not counted as online. Logs are kept 90 days.</div>';
  }

  // ---------------------------------------------------------------
  // MANAGE ADMINS (admin only)
  // ---------------------------------------------------------------
  function openAdmins() {
    openInfo('PCKGRC admins',
      '<div class="muted">Admins can add, edit and delete systems and manage admins. ' +
      'Default admins (from server config) cannot be removed here.</div>' +
      '<div id="admList" class="adm-list"><div class="muted">Loading&hellip;</div></div>' +
      '<div class="lbl">Add admin (SSO username, e.g. feri.scott)</div>' +
      '<div class="adm-row"><input type="text" id="admIn" list="admDl" placeholder="username" autocomplete="off" />' +
      '<datalist id="admDl"></datalist>' +
      '<button type="button" class="btn btn-primary btn-sm" id="admAdd">Add</button></div>' +
      '<p id="admErr" class="form-error hidden"></p>');

    document.getElementById('admAdd').addEventListener('click', addAdmin);
    document.getElementById('admIn').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') addAdmin();
    });
    loadAdmins();
  }

  function admError(msg) {
    const p = document.getElementById('admErr');
    if (!p) return;
    p.textContent = msg || '';
    p.classList.toggle('hidden', !msg);
  }

  async function loadAdmins() {
    const box = document.getElementById('admList');
    if (!box) return;
    try {
      const res = await fetch('/api/admins');
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.ok) throw new Error(d.error || 'Failed to load admins.');

      box.innerHTML = (d.admins || []).map((a) => `<div class="act-row">
          <span class="av">${escapeHtml(personInitials(a.name || a.sso))}</span>
          <span class="on-nm">
            <b>${escapeHtml(a.name || a.sso)}${state.user.username === a.sso ? ' <em>(you)</em>' : ''}</b>
            <small>${escapeHtml(a.sso)}${a.dept ? ' &middot; ' + escapeHtml(a.dept) : ''}${a.last_login_at ? '' : ' &middot; never logged in'}</small>
          </span>
          <span class="act-right">
            ${a.bootstrap
              ? '<span class="tag tag-accent">Default</span>'
              : `<button type="button" class="btn btn-ghost btn-sm adm-remove" data-sso="${escapeAttr(a.sso)}">Remove</button>`}
          </span>
        </div>`).join('') || '<div class="muted">No admins.</div>';

      box.querySelectorAll('.adm-remove').forEach((b) => {
        b.addEventListener('click', () => removeAdmin(b.dataset.sso));
      });

      const dl = document.getElementById('admDl');
      if (dl) {
        dl.innerHTML = (d.users || []).map((u) =>
          `<option value="${escapeAttr(u.sso)}">${escapeHtml(u.name || u.sso)}</option>`).join('');
      }
    } catch (err) {
      box.innerHTML = `<div class="muted">${escapeHtml(err.message)}</div>`;
    }
  }

  async function addAdmin() {
    const input = document.getElementById('admIn');
    const sso = (input.value || '').trim();
    if (!sso) return;
    admError('');
    try {
      const res = await fetch('/api/admins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sso })
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.ok) throw new Error(d.error || 'Failed to add admin.');
      input.value = '';
      loadAdmins();
    } catch (err) {
      admError(err.message);
    }
  }

  async function removeAdmin(sso) {
    if (!window.confirm(`Remove admin rights from "${sso}"?`)) return;
    admError('');
    try {
      const res = await fetch('/api/admins/' + encodeURIComponent(sso), { method: 'DELETE' });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.ok) throw new Error(d.error || 'Failed to remove admin.');
      if (sso === state.user.username) {
        window.location.reload(); // you removed yourself - reload as viewer
        return;
      }
      loadAdmins();
    } catch (err) {
      admError(err.message);
    }
  }

  // ---------------------------------------------------------------
  // ADD / EDIT SYSTEM MODAL
  // ---------------------------------------------------------------
  function openModal(sys) {
    el.formError.classList.add('hidden');
    el.form.reset();

    if (sys) {
      state.editingId = sys.id;
      el.modalTitle.textContent = 'Edit System';
      el.submitSystemBtn.textContent = 'Save Changes';
      el.form.elements['id'].value = sys.id;
      el.form.elements['name'].value = sys.name || '';
      el.form.elements['description'].value = sys.description || '';
      el.form.elements['url'].value = sys.url || '';
      el.form.elements['category'].value = sys.category || '';
      el.form.elements['allow_embed'].checked = !!sys.allow_embed;
      el.form.elements['show_in_all'].checked = sys.show_in_all !== false;
    } else {
      state.editingId = null;
      el.modalTitle.textContent = 'Add New System';
      el.submitSystemBtn.textContent = 'Save System';
      el.form.elements['allow_embed'].checked = true;
      el.form.elements['show_in_all'].checked = true;
    }

    p03FillVersion(sys); // PCKGRC_PATCH_03
    el.modal.classList.remove('hidden');
  }

  function closeModal() {
    el.modal.classList.add('hidden');
    state.editingId = null;
  }

  async function handleSubmitSystem(e) {
    e.preventDefault();
    const fd = new FormData(el.form);
    const payload = {
      name: fd.get('name').trim(),
      description: fd.get('description').trim(),
      url: fd.get('url').trim(),
      category: fd.get('category').trim() || 'General',
      allow_embed: fd.get('allow_embed') === 'on',
      show_in_all: fd.get('show_in_all') === 'on'
    };

    // Capture BEFORE closeModal() clears it (fixes tab name not updating after edit)
    const editingId = state.editingId;
    const isEdit = !!editingId;
    const url = isEdit ? `/api/systems/${editingId}` : '/api/systems';
    const method = isEdit ? 'PUT' : 'POST';

    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) await p03SaveVersion(res.clone(), editingId); // PCKGRC_PATCH_03
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Failed to ${isEdit ? 'update' : 'add'} system.`);
      }
      closeModal();
      await loadSystems();

      // If this system is currently open in the workspace, refresh its tab
      // metadata (e.g. renamed) - but keep the iframe itself untouched so
      // we don't force a reload of a live session.
      if (isEdit) {
        const updated = state.systems.find((s) => s.id === editingId);
        const tabIdx = state.openTabs.findIndex((t) => t.id === editingId);
        if (updated && tabIdx !== -1) {
          state.openTabs[tabIdx] = updated;
          if (isWorkspaceVisible()) renderWorkspace();
        }
      }
    } catch (err) {
      el.formError.textContent = err.message;
      el.formError.classList.remove('hidden');
    }
  }

  async function handleDeleteSystem(sys) {
    const confirmed = window.confirm(`Delete "${sys.name}"? This cannot be undone.`);
    if (!confirmed) return;
    try {
      const res = await fetch(`/api/systems/${sys.id}`, { method: 'DELETE' });
      if (!res.ok && res.status !== 204) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to delete system.');
      }
      closeTab(sys.id); // no-op if it wasn't open
      await loadSystems();
    } catch (err) {
      alert(err.message);
    }
  }

  // ---------------------------------------------------------------
  // PCKGRC_PATCH_02: Refresh active system + per-user Launch sets
  // ---------------------------------------------------------------
  let presets = [];       // my launch sets (from /api/presets)
  let setEditor = null;   // editor state while a set is created/edited in "Manage sets"

  function $id(id) { return document.getElementById(id); }

  function toast(msg) {
    const old = $id('pckgrcToast');
    if (old) old.remove();
    const t = document.createElement('div');
    t.id = 'pckgrcToast';
    t.className = 'toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => { if (t.parentNode) t.remove(); }, 3500);
  }

  // ---- Refresh the active system (reloads its iframe to the system start URL) ----
  function refreshActiveTab() {
    const sys = state.openTabs.find((t) => t.id === state.activeTabId);
    if (!sys) return;
    const wrap = document.getElementById('frame-' + sys.id);
    const frame = wrap && wrap.querySelector('iframe');
    if (!frame) {
      toast(sys.name + ' is not embedded - nothing to refresh here.');
      return;
    }
    const btn = $id('refreshBtn');
    if (btn) {
      btn.classList.add('spinning');
      setTimeout(() => btn.classList.remove('spinning'), 700);
    }
    frame.src = 'about:blank';
    setTimeout(() => { frame.src = sys.url; }, 60);
    toast('Refreshed ' + sys.name);
  }

  // ---- Launch sets: data ----
  async function loadPresets() {
    if (!state.user || !state.user.username) {
      presets = [];
      paintLaunch();
      return;
    }
    try {
      const res = await fetch('/api/presets');
      const d = await res.json().catch(() => ({}));
      presets = res.ok && d.ok ? (d.presets || []) : [];
    } catch (err) {
      presets = [];
    }
    paintLaunch();
  }

  async function presetApi(method, id, body) {
    const res = await fetch('/api/presets' + (id ? '/' + id : ''), {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok || !d.ok) throw new Error(d.error || 'Request failed.');
    return d;
  }

  function defaultPreset() {
    return presets.find((p) => p.is_default) || null;
  }

  // systems of a set that still exist, in saved order
  function presetSystems(p) {
    return (p.system_ids || []).map((id) => state.systems.find((s) => s.id === id)).filter(Boolean);
  }

  // ---- Launch sets: open every system of a set as workspace tabs ----
  function launchPreset(p) {
    const list = presetSystems(p);
    if (!list.length) {
      toast('No available systems in "' + p.name + '".');
      return;
    }
    const missing = (p.system_ids || []).length - list.length;
    list.forEach((sys) => {
      if (!state.openTabs.find((t) => t.id === sys.id)) {
        state.openTabs.push(sys);
        logAccess(sys.id, 'expand');
      }
    });
    state.activeTabId = list[0].id;
    showWorkspace();
    renderWorkspace();
    paintCardStatus();
    sendPing();
    toast('Opened "' + p.name + '" (' + list.length + ' system' + (list.length === 1 ? '' : 's') + ')' +
      (missing > 0 ? ' - ' + missing + ' no longer exist' : ''));
  }

  // ---- Launch sets: top bar button + popover ----
  function paintLaunch() {
    const wrap = $id('launchWrap');
    if (!wrap) return;
    wrap.classList.toggle('hidden', !(state.user && state.user.username));
    const main = $id('launchMainBtn');
    const def = defaultPreset();
    if (main) {
      main.innerHTML = def ? '&#9654; ' + escapeHtml(def.name) : '&#9654; Launch';
      main.title = def ? 'Open default set: ' + def.name : 'Open a saved set of systems';
    }
    if ($id('launchPop')) renderLaunchPop();
  }

  function onLaunchMain(e) {
    const def = defaultPreset();
    if (def) launchPreset(def);
    else toggleLaunchPop(e);
  }

  function renderLaunchPop() {
    const pop = $id('launchPop');
    if (!pop) return;
    const rows = presets.map((p) => {
      const n = presetSystems(p).length;
      return `<button type="button" class="set-row" data-launch="${p.id}">
          <span class="set-nm"><b>${escapeHtml(p.name)}</b>${p.is_default ? ' <span class="tag tag-accent">&#9733; Default</span>' : ''}</span>
          <small>${n} system${n === 1 ? '' : 's'}</small>
        </button>`;
    }).join('');
    pop.innerHTML =
      '<div class="pop-h"><b>Launch set</b><small>Opens every system of the set as a workspace tab</small></div>' +
      `<div class="on-list">${rows || '<div class="muted">No sets yet. Use Manage sets to create one.</div>'}</div>` +
      '<div class="pop-foot"><button type="button" class="btn btn-ghost btn-sm" id="manageSetsBtn">Manage sets</button></div>';
    pop.querySelectorAll('[data-launch]').forEach((b) => {
      b.addEventListener('click', () => {
        const p = presets.find((x) => x.id === Number(b.dataset.launch));
        closeLaunchPop();
        if (p) launchPreset(p);
      });
    });
    $id('manageSetsBtn').addEventListener('click', () => {
      closeLaunchPop();
      openSets();
    });
  }

  function toggleLaunchPop(e) {
    if (e) e.stopPropagation();
    if ($id('launchPop')) {
      closeLaunchPop();
      return;
    }
    closeOnlinePop();
    const pop = document.createElement('div');
    pop.id = 'launchPop';
    pop.className = 'pop';
    document.body.appendChild(pop);
    renderLaunchPop();
    placePop(pop, $id('launchWrap'));
  }

  function closeLaunchPop() {
    const p = $id('launchPop');
    if (p) p.remove();
  }

  // ---- Manage sets (modal): list view ----
  function openSets() {
    openInfo('Manage sets', '');
    el.infoBody.dataset.token = 'sets-' + Date.now();
    renderSets();
  }

  function setError(msg) {
    const p = $id('setErr');
    if (!p) return;
    p.textContent = msg || '';
    p.classList.toggle('hidden', !msg);
  }

  function renderSets() {
    setEditor = null;
    const rows = presets.map((p) => {
      const names = presetSystems(p).map((s) => escapeHtml(s.name)).join(' &rarr; ');
      return `<div class="act-row">
          <span class="on-nm">
            <b>${escapeHtml(p.name)}${p.is_default ? ' <span class="tag tag-accent">&#9733; Default</span>' : ''}</b>
            <small>${names || 'No available systems'}</small>
          </span>
          <span class="act-right set-btns">
            <button type="button" class="btn btn-ghost btn-sm" data-sa="launch" data-id="${p.id}">Open</button>
            <button type="button" class="btn btn-ghost btn-sm" data-sa="default" data-id="${p.id}">${p.is_default ? 'Unset default' : 'Set default'}</button>
            <button type="button" class="btn btn-ghost btn-sm" data-sa="edit" data-id="${p.id}">Edit</button>
            <button type="button" class="btn btn-ghost btn-sm" data-sa="delete" data-id="${p.id}">Delete</button>
          </span>
        </div>`;
    }).join('');
    el.infoBody.innerHTML =
      '<div class="muted">A set is a group of systems you open together with one click. Sets are saved to your SSO account, ' +
      'so they follow you to any PC or browser. The default set is the shortcut on the top bar.</div>' +
      `<div class="adm-list">${rows || '<div class="muted">No sets yet.</div>'}</div>` +
      '<div class="set-new"><button type="button" class="btn btn-primary btn-sm" data-sa="new">+ New set</button></div>' +
      '<p id="setErr" class="form-error hidden"></p>';
    el.infoBody.querySelectorAll('[data-sa]').forEach((b) => {
      b.addEventListener('click', () => setsAction(b.dataset.sa, Number(b.dataset.id)));
    });
  }

  async function setsAction(action, id) {
    const p = presets.find((x) => x.id === id);
    try {
      if (action === 'new') {
        openEditor(null);
      } else if (action === 'edit' && p) {
        openEditor(p);
      } else if (action === 'launch' && p) {
        closeInfo();
        launchPreset(p);
      } else if (action === 'default' && p) {
        await presetApi('PUT', p.id, { is_default: !p.is_default });
        await loadPresets();
        renderSets();
      } else if (action === 'delete' && p) {
        if (!window.confirm('Delete set "' + p.name + '"?')) return;
        await presetApi('DELETE', p.id);
        await loadPresets();
        renderSets();
      }
    } catch (err) {
      setError(err.message);
    }
  }

  // ---- Manage sets (modal): editor view ----
  function openEditor(p) {
    setEditor = p
      ? { id: p.id, name: p.name, is_default: !!p.is_default, ids: presetSystems(p).map((s) => s.id), saving: false }
      : { id: null, name: '', is_default: presets.length === 0, ids: [], saving: false };
    renderEditor();
  }

  function syncEditorFields() {
    if (!setEditor) return;
    const n = $id('setName');
    const d = $id('setDefault');
    if (n) setEditor.name = n.value;
    if (d) setEditor.is_default = d.checked;
  }

  function renderEditor() {
    const ed = setEditor;
    if (!ed) return;
    const chosen = ed.ids.map((id) => state.systems.find((s) => s.id === id)).filter(Boolean);
    const rest = state.systems.filter((s) => !ed.ids.includes(s.id));
    const chosenHtml = chosen.map((s, i) => `<div class="act-row">
        <span class="act-idx">${i + 1}</span>
        <span class="on-nm"><b>${escapeHtml(s.name)}</b><small>${escapeHtml(s.category || 'General')}${s.allow_embed ? '' : ' &middot; not embeddable (opens as a tab with a New Tab button)'}</small></span>
        <span class="act-right set-btns">
          <button type="button" class="btn btn-ghost btn-sm" data-ea="up" data-id="${s.id}"${i === 0 ? ' disabled' : ''}>&#9650;</button>
          <button type="button" class="btn btn-ghost btn-sm" data-ea="down" data-id="${s.id}"${i === chosen.length - 1 ? ' disabled' : ''}>&#9660;</button>
          <button type="button" class="btn btn-ghost btn-sm" data-ea="remove" data-id="${s.id}">Remove</button>
        </span>
      </div>`).join('');
    const restHtml = rest.map((s) => `<div class="act-row">
        <span class="on-nm"><b>${escapeHtml(s.name)}</b><small>${escapeHtml(s.category || 'General')}</small></span>
        <span class="act-right set-btns"><button type="button" class="btn btn-ghost btn-sm" data-ea="add" data-id="${s.id}">+ Add</button></span>
      </div>`).join('');
    el.infoBody.innerHTML =
      '<label class="lbl" for="setName">Set name</label>' +
      `<input type="text" id="setName" class="set-input" maxlength="60" placeholder="e.g. Label daily" value="${escapeAttr(ed.name)}" autocomplete="off" />` +
      `<label class="inline-label set-check"><input type="checkbox" id="setDefault"${ed.is_default ? ' checked' : ''} /> Default set (shortcut button on the top bar)</label>` +
      `<div class="sec-h">Systems in this set <span class="cnt">${chosen.length}</span><span class="cnt">tab order</span></div>` +
      (chosenHtml || '<div class="muted">No system selected yet. Add from the list below.</div>') +
      '<div class="sec-h">Available systems</div>' +
      (restHtml || '<div class="muted">All systems are already in this set.</div>') +
      '<p id="setErr" class="form-error hidden"></p>' +
      '<div class="modal-actions">' +
      '<button type="button" class="btn btn-ghost" data-ea="cancel">Back</button>' +
      '<button type="button" class="btn btn-primary" data-ea="save">Save set</button>' +
      '</div>';
    el.infoBody.querySelectorAll('[data-ea]').forEach((b) => {
      b.addEventListener('click', () => editorAction(b.dataset.ea, Number(b.dataset.id)));
    });
  }

  function editorAction(action, id) {
    const ed = setEditor;
    if (!ed) return;
    syncEditorFields();
    const i = ed.ids.indexOf(id);
    if (action === 'add' && i === -1) ed.ids.push(id);
    else if (action === 'remove' && i !== -1) ed.ids.splice(i, 1);
    else if (action === 'up' && i > 0) { ed.ids.splice(i - 1, 0, ed.ids.splice(i, 1)[0]); }
    else if (action === 'down' && i !== -1 && i < ed.ids.length - 1) { ed.ids.splice(i + 1, 0, ed.ids.splice(i, 1)[0]); }
    else if (action === 'cancel') { renderSets(); return; }
    else if (action === 'save') { saveEditor(); return; }
    renderEditor();
  }

  async function saveEditor() {
    const ed = setEditor;
    if (!ed || ed.saving) return;
    const name = (ed.name || '').trim();
    if (!name) { setError('Please enter a set name.'); return; }
    if (!ed.ids.length) { setError('Select at least one system.'); return; }
    ed.saving = true;
    try {
      await presetApi(ed.id ? 'PUT' : 'POST', ed.id, { name, system_ids: ed.ids, is_default: ed.is_default });
      await loadPresets();
      renderSets();
    } catch (err) {
      ed.saving = false;
      setError(err.message);
    }
  }

  function bindPresetEvents() {
    const rb = $id('refreshBtn');
    if (rb) rb.addEventListener('click', refreshActiveTab);
    const lm = $id('launchMainBtn');
    if (lm) lm.addEventListener('click', onLaunchMain);
    const lb = $id('launchMenuBtn');
    if (lb) lb.addEventListener('click', toggleLaunchPop);
    if (el.onlineBtn) el.onlineBtn.addEventListener('click', closeLaunchPop);
    document.addEventListener('click', (e) => {
      const p = $id('launchPop');
      const w = $id('launchWrap');
      if (p && !p.contains(e.target) && !(w && w.contains(e.target))) closeLaunchPop();
    });
    window.addEventListener('resize', closeLaunchPop);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeLaunchPop();
    });
  }

  // ---------------------------------------------------------------
  // PCKGRC_PATCH_03: app version badge, favorites, system status, system version
  // ---------------------------------------------------------------
  const FAV_CAT = '\u2605 Favorites';
  const STATUS_POLL_MS = 60000;
  let favIds = new Set();
  let healthMap = {};
  let appInfo = null;

  function p03LoggedIn() { return !!(state.user && state.user.username); }
  function p03IsAdmin() { return state.user && state.user.role === 'admin'; }

  async function initPatch03() {
    p03InjectVersionField();
    loadVersionBadge();
    await loadFavorites();
    loadHealth();
    setInterval(() => { if (document.visibilityState === 'visible') loadHealth(); }, STATUS_POLL_MS);
  }

  // ---- A. PCKGRC version badge ----
  async function loadVersionBadge() {
    try {
      const r = await fetch('/api/version');
      const d = await r.json();
      if (!r.ok || !d.ok) return;
      appInfo = d;
    } catch (e) {
      return;
    }
    const host = document.querySelector('.brand-sub') || document.querySelector('.brand');
    if (!host) return;
    let b = $id('appVersion');
    if (!b) {
      b = document.createElement('button');
      b.id = 'appVersion';
      b.type = 'button';
      b.className = 'app-ver';
      host.appendChild(b);
      b.addEventListener('click', () => {
        toast('PCKGRC v' + appInfo.version + ' \u00b7 server started ' + formatWIB(appInfo.startedAt));
      });
    }
    b.textContent = 'v' + appInfo.version;
    b.title = 'PCKGRC version (click for details)';
  }

  // ---- B. Favorites ----
  async function loadFavorites() {
    favIds = new Set();
    if (p03LoggedIn()) {
      try {
        const r = await fetch('/api/favorites');
        const d = await r.json().catch(() => ({}));
        if (r.ok && d.ok) favIds = new Set(d.ids || []);
      } catch (e) { /* ignore */ }
    }
    rebuildCategories();
    renderGrid();
  }

  function p03Categories(cats) {
    if (!p03LoggedIn() || cats.includes(FAV_CAT)) return cats;
    const out = cats.slice();
    out.splice(out[0] === 'All' ? 1 : 0, 0, FAV_CAT);
    return out;
  }

  function p03Arrange(list) {
    if (state.activeCategory !== FAV_CAT) return list;
    const q = state.searchTerm;
    return state.systems.filter((s) => favIds.has(s.id) && (!q ||
      s.name.toLowerCase().includes(q) || (s.description || '').toLowerCase().includes(q)));
  }

  async function toggleFavorite(sys) {
    const was = favIds.has(sys.id);
    if (was) favIds.delete(sys.id); else favIds.add(sys.id);
    p03Paint();
    try {
      const r = await fetch('/api/favorites/' + sys.id, { method: was ? 'DELETE' : 'PUT' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) throw new Error(d.error || 'Failed to update favorite.');
      toast((was ? 'Removed from' : 'Added to') + ' favorites: ' + sys.name);
    } catch (err) {
      if (was) favIds.add(sys.id); else favIds.delete(sys.id);
      p03Paint();
      toast(err.message);
    }
  }

  // ---- C + D. System status + version ----
  async function loadHealth() {
    try {
      const r = await fetch('/api/system-status');
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) return;
      const m = {};
      (d.items || []).forEach((it) => { m[it.id] = it; });
      healthMap = m;
      p03Paint();
    } catch (e) { /* next poll retries */ }
  }

  async function refreshHealthNow() {
    toast('Checking all systems...');
    try {
      const r = await fetch('/api/system-status/refresh', { method: 'POST' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) throw new Error(d.error || 'Check failed.');
      await loadHealth();
      toast(d.skipped ? 'A check is already running - try again in a moment.' :
        'Checked ' + (d.checked || 0) + ' system(s), ' + (d.offline || 0) + ' offline.');
    } catch (err) {
      toast(err.message);
    }
  }

  function p03Health(sys) {
    const h = healthMap[sys.id] || {};
    return {
      status: h.health_status || sys.health_status || 'unknown',
      code: h.health_code != null ? h.health_code : sys.health_code,
      ms: h.health_ms != null ? h.health_ms : sys.health_ms,
      ago: h.ago,
      auto: (h.auto_version != null ? h.auto_version : sys.auto_version) || '',
      manual: sys.version || ''
    };
  }

  function p03Ago(sec) {
    if (sec == null) return '';
    if (sec < 60) return 'just now';
    if (sec < 3600) return Math.round(sec / 60) + ' min ago';
    return Math.round(sec / 3600) + ' h ago';
  }

  function p03StatusTitle(h) {
    const when = h.ago != null ? ' \u00b7 checked ' + p03Ago(h.ago) : '';
    if (h.status === 'online') return 'Online' + (h.code ? ' \u00b7 HTTP ' + h.code : '') + (h.ms != null ? ' \u00b7 ' + h.ms + ' ms' : '') + when;
    if (h.status === 'offline') return 'Offline' + (h.code ? ' \u00b7 HTTP ' + h.code : ' \u00b7 no response') + when;
    return 'Status not checked yet';
  }

  // ---- Card decoration (no re-render: keeps live previews intact) ----
  function decorateCards() {
    el.systemGrid.querySelectorAll('.system-card').forEach((card) => {
      const sys = state.systems.find((s) => s.id === Number(card.dataset.id));
      if (!sys) return;
      const left = card.querySelector('.card-title-left');
      const title = card.querySelector('.card-title');
      if (left && p03LoggedIn() && !card.querySelector('.fav-btn')) {
        const fb = document.createElement('button');
        fb.type = 'button';
        fb.className = 'fav-btn';
        fb.addEventListener('click', (e) => { e.stopPropagation(); toggleFavorite(sys); });
        left.insertBefore(fb, left.firstChild);
      }
      if (title && !card.querySelector('.st-dot')) {
        const dot = document.createElement('i');
        dot.className = 'st-dot';
        if (p03IsAdmin()) {
          dot.classList.add('st-click');
          dot.addEventListener('click', (e) => { e.stopPropagation(); refreshHealthNow(); });
        }
        title.insertAdjacentElement('beforebegin', dot);
        const ver = document.createElement('span');
        ver.className = 'ver-badge';
        title.insertAdjacentElement('afterend', ver);
      }
    });
    p03Paint();
  }

  function p03Paint() {
    const favTab = state.activeCategory === FAV_CAT;
    let visible = 0;
    el.systemGrid.querySelectorAll('.system-card').forEach((card) => {
      const sys = state.systems.find((s) => s.id === Number(card.dataset.id));
      if (!sys) return;
      const isFav = favIds.has(sys.id);
      card.style.order = isFav ? '0' : '1';
      card.classList.toggle('is-fav', isFav);
      card.classList.toggle('hidden', favTab && !isFav);
      if (!(favTab && !isFav)) visible++;
      const fb = card.querySelector('.fav-btn');
      if (fb) {
        fb.innerHTML = isFav ? '&#9733;' : '&#9734;';
        fb.title = isFav ? 'Remove from favorites' : 'Add to favorites';
      }
      const h = p03Health(sys);
      const dot = card.querySelector('.st-dot');
      if (dot) {
        dot.classList.toggle('st-online', h.status === 'online');
        dot.classList.toggle('st-offline', h.status === 'offline');
        dot.title = p03StatusTitle(h) + (p03IsAdmin() ? ' (click to check now)' : '');
      }
      const ver = card.querySelector('.ver-badge');
      if (ver) {
        const v = h.auto || h.manual;
        ver.textContent = v ? (/^v/i.test(v) ? v : 'v' + v) : '';
        ver.title = h.auto ? 'Version detected automatically from the system' : (v ? 'Version set by admin' : '');
        ver.classList.toggle('ver-auto', !!h.auto);
      }
    });
    if (favTab) {
      el.emptyState.textContent = 'No favorites yet. Click \u2606 on a system card to add one.';
      el.emptyState.classList.toggle('hidden', visible > 0);
    } else {
      el.emptyState.textContent = 'No systems found.';
    }
  }

  // ---- D. Manual version field in Add / Edit System modal ----
  function p03InjectVersionField() {
    const cat = el.form && el.form.elements['category'];
    if (!cat || el.form.elements['version']) return;
    const lab = cat.closest('label');
    if (!lab) return;
    lab.insertAdjacentHTML('afterend',
      '<label>Version <small class="muted">(optional - shown on the card; a version detected from the system\'s /api/version overrides it)</small>' +
      '<input type="text" name="version" maxlength="32" placeholder="e.g. 1.2.0" autocomplete="off" /></label>');
  }

  function p03FillVersion(sys) {
    const f = el.form && el.form.elements['version'];
    if (f) f.value = sys ? (sys.version || '') : '';
  }

  async function p03SaveVersion(res, editingId) {
    if (!p03IsAdmin()) return;
    const f = el.form && el.form.elements['version'];
    if (!f) return;
    const v = f.value.trim();
    let id = editingId;
    if (!id) {
      const d = await res.json().catch(() => null);
      id = d && d.id;
      if (!v) return;
    }
    if (!id) return;
    const cur = state.systems.find((s) => s.id === id);
    if (cur && (cur.version || '') === v) return;
    try {
      const r = await fetch('/api/system-status/' + id + '/version', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: v })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) throw new Error(d.error || 'Failed to save version.');
    } catch (err) {
      toast(err.message);
    }
  }

  // ---------------------------------------------------------------
  // EVENTS
  // ---------------------------------------------------------------
  function bindEvents() {
    el.backToPortalBtn.addEventListener('click', () => {
      exitFullscreen();
      showGrid();
      sendPing();
    });
    el.fullscreenBtn.addEventListener('click', toggleFullscreen);
    bindPresetEvents(); // PCKGRC_PATCH_02
    el.addSystemBtn.addEventListener('click', () => openModal(null));
    el.closeModalBtn.addEventListener('click', closeModal);
    el.cancelAddBtn.addEventListener('click', closeModal);
    el.form.addEventListener('submit', handleSubmitSystem);

    el.themeBtn.addEventListener('click', () => setTheme(currentTheme() === 'light' ? 'dark' : 'light'));
    el.workspaceBtn.addEventListener('click', returnToWorkspace);
    el.onlineBtn.addEventListener('click', toggleOnlinePop);
    el.infoCloseBtn.addEventListener('click', closeInfo);
    el.infoModal.addEventListener('click', (e) => {
      if (e.target === el.infoModal) closeInfo();
    });

    document.addEventListener('click', (e) => {
      const p = document.getElementById('onlinePop');
      if (p && !p.contains(e.target) && !el.onlineBtn.contains(e.target)) closeOnlinePop();
    });
    window.addEventListener('resize', closeOnlinePop);

    el.searchInput.addEventListener('input', (e) => {
      state.searchTerm = e.target.value.trim().toLowerCase();
      renderGrid();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (document.getElementById('onlinePop')) { closeOnlinePop(); return; }
      if (!el.infoModal.classList.contains('hidden')) { closeInfo(); return; }
      if (state.isFullscreen) exitFullscreen();
    });
  }

  // ---------------------------------------------------------------
  // HELPERS
  // ---------------------------------------------------------------
  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function escapeAttr(str) { return escapeHtml(str); }

  function initials(name) {
    return String(name || '?').trim().slice(0, 2).toUpperCase();
  }

  function personInitials(name) {
    const p = String(name || '').trim().split(/[\s.]+/).filter(Boolean);
    if (!p.length) return '--';
    return p.length === 1 ? p[0].slice(0, 2).toUpperCase() : (p[0][0] + p[p.length - 1][0]).toUpperCase();
  }

  function ago(sec) {
    sec = Number(sec) || 0;
    if (sec < 10) return 'just now';
    if (sec < 60) return sec + 's ago';
    return Math.round(sec / 60) + ' min ago';
  }

  // e.g. "Jumat, 16 Okt 2026 13:15 WIB"
  function formatWIB(ts) {
    const d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    const p = {};
    new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'long', day: 'numeric', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(d).forEach((x) => { p[x.type] = x.value; });
    return `${p.weekday}, ${p.day} ${p.month} ${p.year} ${p.hour}:${p.minute} WIB`;
  }

  document.addEventListener('DOMContentLoaded', init);
})();
