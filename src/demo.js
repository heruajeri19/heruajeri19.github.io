/* demo.js — komponen UI kecil untuk "jendela aplikasi" pada preview sistem.
   Semua teks dipasang dengan textContent (aman), tidak ada innerHTML dari data. */

export function h(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(n.style, v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    n.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return n;
}

const GOOD = /^(selesai|ok|sesuai|online|closed|done|terdaftar|ada|aktif|berhasil|sukses|matched|approved)/i;
const BAD = /^(terlambat|geser|ng|hilang|overdue|gagal|rejected|offline)/i;
const WARN = /^(resolved|baru|menunggu|pending|draft)/i;

export function chip(text, kind) {
  const k = kind || (GOOD.test(text) ? 'good' : BAD.test(text) ? 'bad' : WARN.test(text) ? 'warn' : /^(open|proses|running|doing|berjalan)/i.test(text) ? 'info' : 'neutral');
  return h('span', { class: `d-chip d-chip--${k}`, text });
}

export function kpis(items) {
  return h(
    'div',
    { class: 'd-kpis' },
    items.map((i) => h('div', { class: 'd-kpi' }, h('b', { text: i.value }), h('span', { text: i.label }), i.note && h('i', { text: i.note }))),
  );
}

export function bars(items, { onPick, suffix = '%' } = {}) {
  const wrap = h('div', { class: 'd-bars' });
  items.forEach((it) => {
    const fill = h('i', { style: { width: '0%' } });
    const row = h(
      onPick ? 'button' : 'div',
      { class: 'd-bar', type: onPick ? 'button' : null, onclick: onPick ? () => onPick(it, row) : null },
      h('span', { class: 'd-bar-label', text: it.label }),
      h('span', { class: 'd-bar-track' }, fill),
      h('b', { text: it.value + suffix }),
    );
    requestAnimationFrame(() => requestAnimationFrame(() => (fill.style.width = it.value + '%')));
    wrap.append(row);
  });
  return wrap;
}

/* Tabel: pencarian, filter kolom, urut kolom. Mengembalikan elemen dengan .api */
export function table({ cols, rows, search = true, filterCol = null, filterLabel = 'Semua', chipCols = [], empty = 'Tidak ada data', max = 99 }) {
  let data = rows.slice();
  let q = '';
  let f = '';
  let sort = { i: -1, dir: 1 };
  const tbody = h('tbody');
  const count = h('span', { class: 'd-count' });

  const searchBox = search ? h('input', { class: 'd-input', type: 'search', placeholder: 'Cari… (pakai * sebagai wildcard)', 'aria-label': 'Cari', oninput: (e) => { q = e.target.value; draw(); } }) : null;
  const select = filterCol != null
    ? h('select', { class: 'd-input', 'aria-label': 'Filter', onchange: (e) => { f = e.target.value; draw(); } }, h('option', { value: '', text: filterLabel }))
    : null;

  const fillSelect = () => {
    if (!select) return;
    const cur = select.value;
    const vals = [...new Set(data.map((r) => r[filterCol]))];
    select.replaceChildren(h('option', { value: '', text: filterLabel }), ...vals.map((v) => h('option', { value: v, text: v })));
    select.value = vals.includes(cur) ? cur : '';
    f = select.value;
  };

  const match = (cell) => {
    if (!q.trim()) return true;
    const re = new RegExp(q.trim().replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*'), 'i');
    return re.test(String(cell));
  };

  function draw() {
    let list = data.filter((r) => (!f || r[filterCol] === f) && (!q.trim() || r.some(match)));
    if (sort.i >= 0) list = list.slice().sort((a, b) => String(a[sort.i]).localeCompare(String(b[sort.i]), undefined, { numeric: true }) * sort.dir);
    tbody.replaceChildren(
      ...(list.length
        ? list.slice(0, max).map((r) => h('tr', {}, r.map((c, i) => h('td', {}, chipCols.includes(i) ? chip(String(c)) : c instanceof Node ? c : String(c)))))
        : [h('tr', {}, h('td', { colspan: cols.length, class: 'd-empty', text: empty }))]),
    );
    count.textContent = `${list.length} baris`;
  }

  const thead = h(
    'thead',
    {},
    h(
      'tr',
      {},
      cols.map((c, i) =>
        h('th', {}, h('button', { type: 'button', class: 'd-th', title: 'Klik untuk mengurutkan', onclick: () => { sort = { i, dir: sort.i === i ? -sort.dir : 1 }; draw(); } }, c)),
      ),
    ),
  );

  const el = h('div', { class: 'd-table' }, (searchBox || select) && h('div', { class: 'd-tools' }, searchBox, select, count), h('div', { class: 'd-scroll' }, h('table', {}, thead, tbody)));
  el.api = {
    setRows(r) { data = r.slice(); fillSelect(); draw(); },
    addRows(r, top = true) { data = top ? [...r, ...data] : [...data, ...r]; fillSelect(); draw(); },
  };
  fillSelect();
  draw();
  return el;
}

/* Toast kecil di dalam jendela aplikasi */
export function toast(root, text) {
  const t = h('div', { class: 'd-toast', role: 'status', text });
  root.append(t);
  setTimeout(() => t.classList.add('is-in'), 10);
  setTimeout(() => { t.classList.remove('is-in'); setTimeout(() => t.remove(), 300); }, 2600);
}

export const btn = (text, onclick, cls = '') => h('button', { type: 'button', class: `d-btn ${cls}`.trim(), onclick, text });

export function avatar(name) {
  return h('span', { class: 'd-avatar', title: name, text: name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() });
}

/* Panel sync: tombol + progress + riwayat run. Tiap klik mengambil 5 baris berikutnya dari seed
   (sama seperti rencana mode offline). */
export function syncPanel({ title, seed, modes = null, onBatch, label = 'Sync' }) {
  let pos = 0;
  let run = 0;
  let busy = false;
  const fill = h('i', { style: { width: '0%' } });
  const status = h('span', { class: 'd-sync-status', text: 'Siap' });
  const hist = table({ cols: ['#', 'Mode', 'Baris', 'Durasi', 'Hasil'], rows: [], search: false, chipCols: [4], empty: 'Belum ada sinkronisasi' });
  const modeSel = modes ? h('select', { class: 'd-input', 'aria-label': 'Mode sync' }, modes.map((m) => h('option', { value: m, text: m }))) : null;

  const button = btn(`▶ ${label}`, async () => {
    if (busy) return;
    busy = true;
    button.disabled = true;
    const t0 = performance.now();
    status.textContent = 'Menarik data…';
    for (let p = 0; p <= 100; p += 4) {
      fill.style.width = p + '%';
      await new Promise((r) => setTimeout(r, 22));
    }
    const batch = [];
    for (let i = 0; i < 5; i++) batch.push(seed[(pos + i) % seed.length]);
    pos += 5;
    run += 1;
    onBatch?.(batch, pos);
    hist.api.addRows([[String(run), modeSel ? modeSel.value : 'update', '+5', ((performance.now() - t0) / 1000).toFixed(1) + ' dtk', 'Berhasil']]);
    status.textContent = `Selesai — 5 baris baru (posisi ${pos})`;
    button.disabled = false;
    busy = false;
  }, 'is-primary');

  return h(
    'div',
    { class: 'd-sync' },
    h('div', { class: 'd-sync-head' }, h('b', { text: title }), modeSel, button),
    h('div', { class: 'd-progress' }, fill),
    status,
    h('h5', { text: 'Riwayat sinkronisasi' }),
    hist,
  );
}

/* Cocokkan pola wildcard (* = apa saja) */
export const wildcard = (pattern, text) => new RegExp('^' + pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i').test(text);
