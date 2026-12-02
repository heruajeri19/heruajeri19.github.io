/* demo-screens.js — layar preview untuk tiap sistem (interaktif, data TO-BE anonim). */
import { h, chip, kpis, bars, table, toast, btn, avatar, syncPanel, wildcard } from './demo.js';
import * as D from './demo-data.js';

const pad = (n, w = 4) => String(n).padStart(w, '0');
const pick = (arr, i) => arr[i % arr.length];

/* ------------------------------------------------------------------ PRISM */
const prism = [
  {
    id: 'dash',
    title: 'Dashboard',
    feature: 'Status model, progres tiap kategori, dan item terlambat dalam satu layar.',
    render() {
      const mark = ['Selesai', 'Selesai', 'Proses', 'Selesai', 'Terlambat', 'Proses'];
      const rows = D.MODELS.slice(0, 6).map((m, i) => [m, pick(D.SUFFIXES, i), pick(D.REGIONS, i), D.person(i + 1).sso, mark[i], mark[(i + 2) % 6], mark[(i + 1) % 6], mark[(i + 3) % 6]]);
      return h(
        'div',
        {},
        kpis([
          { value: '8', label: 'Model' },
          { value: '5', label: 'Selesai' },
          { value: '2', label: 'Proses' },
          { value: '1', label: 'Terlambat' },
        ]),
        h('h5', { text: 'Progres per kategori' }),
        bars([
          { label: 'Label', value: 88 },
          { label: 'Manual', value: 72 },
          { label: 'Box', value: 95 },
          { label: 'Packing', value: 64 },
        ]),
        h('h5', { text: 'Status model' }),
        table({ cols: ['Model', 'Suffix', 'Region', 'PIC', 'Label', 'Manual', 'Box', 'Packing'], rows, chipCols: [4, 5, 6, 7], filterCol: 2, filterLabel: 'Semua region' }),
      );
    },
  },
  {
    id: 'compose',
    title: 'Compose',
    feature: 'Ekstrak part dari BOM model memakai aturan, otomatis menentukan kategorinya.',
    render() {
      const catCells = [];
      const tb = table({ cols: ['Part No', 'Deskripsi', 'Kategori', 'Aturan yang cocok'], rows: [], search: false, chipCols: [], empty: 'Tekan “Jalankan Compose”' });
      const summary = h('p', { class: 'd-note', text: 'BOM terbaca: 10 baris. Belum diproses.' });
      const sel = h('select', { class: 'd-input', 'aria-label': 'Model' }, D.MODELS.slice(0, 4).map((m) => h('option', { value: m, text: m })));
      const run = btn('▶ Jalankan Compose', () => {
        let hit = 0;
        const rows = D.BOM_ROWS.map((r) => {
          const rule = D.RULES.find((x) => wildcard(x.pattern, r.desc));
          if (rule) hit++;
          return [r.part, r.desc, rule ? chip(rule.category, 'info') : chip('—', 'neutral'), rule ? rule.pattern : 'tidak ada aturan'];
        });
        tb.api.setRows(rows);
        summary.textContent = `${hit} dari ${D.BOM_ROWS.length} part cocok aturan; sisanya ditandai untuk dicek manual.`;
      }, 'is-primary');
      void catCells;
      return h('div', {}, h('div', { class: 'd-tools' }, h('label', { class: 'd-inline' }, 'Model ', sel), run), summary, tb);
    },
  },
  {
    id: 'cross',
    title: 'Crosscheck',
    feature: 'PIC memverifikasi tiap part hasil ekstraksi: OK atau NG, progres terhitung otomatis.',
    render() {
      const items = D.BOM_ROWS.slice(0, 6).map((r, i) => ({ ...r, state: i < 2 ? 'OK' : '' }));
      const progress = h('p', { class: 'd-note' });
      const list = h('div', { class: 'd-checks' });
      const draw = () => {
        const done = items.filter((i) => i.state).length;
        progress.textContent = `Terverifikasi ${done} dari ${items.length} part (${Math.round((done / items.length) * 100)}%)`;
        list.replaceChildren(
          ...items.map((it) =>
            h(
              'div',
              { class: 'd-check' },
              h('span', { class: 'd-mono', text: it.part }),
              h('span', { text: it.desc }),
              h('span', { class: 'd-seg' },
                ['OK', 'NG'].map((s) => h('button', { type: 'button', class: it.state === s ? `is-on is-${s}` : '', onclick: () => { it.state = it.state === s ? '' : s; draw(); }, text: s })),
              ),
            ),
          ),
        );
      };
      draw();
      return h('div', {}, progress, list);
    },
  },
  {
    id: 'rules',
    title: 'Aturan',
    feature: 'Master aturan pencocokan part (wildcard) → kategori Label / Manual / Box / Packing.',
    render() {
      return table({ cols: ['Pola deskripsi (rule)', 'Kategori', 'Contoh cocok'], rows: D.RULES.map((r) => [r.pattern, chip(r.category, 'info'), D.BOM_ROWS.find((b) => wildcard(r.pattern, b.desc))?.desc ?? '—']) });
    },
  },
];

/* ------------------------------------------------------------------ MPS */
const mps = [
  {
    id: 'list',
    title: 'Daftar MPS',
    feature: 'Daftar dengan sort per kolom, pencarian wildcard, dan filter status.',
    render() {
      const st = ['OPEN', 'RESOLVED', 'CLOSED', 'OPEN', 'OPEN', 'CLOSED', 'RESOLVED', 'OPEN'];
      const rows = D.CHANGES.map((c, i) => [`MPS-${pad(101 + i)}`, `Change ${c}`, pick(D.PART_NOS, i), pick(D.MODELS, i), `${pad(10 + i * 3, 2)} Des`, st[i]]);
      return table({ cols: ['MPS', 'Judul', 'P/N', 'Model', 'Due', 'Status'], rows, chipCols: [5], filterCol: 5, filterLabel: 'Semua status' });
    },
  },
  {
    id: 'approval',
    title: 'Approval',
    feature: 'Approver departemen dulu, lalu final approver. Setiap aksi tercatat di Approval Activity.',
    render() {
      const dept = [D.person(1), D.person(3), D.person(4)].map((p) => ({ p, s: 'Menunggu' }));
      const fin = { p: D.person(0), s: 'Terkunci' };
      const log = [];
      const root = h('div', { class: 'd-flow' });
      const when = () => new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const draw = () => {
        const allDept = dept.every((d) => d.s === 'OK');
        if (allDept && fin.s === 'Terkunci') fin.s = 'Menunggu';
        const closed = fin.s === 'OK';
        const row = (o, label, locked) =>
          h('div', { class: 'd-approver' }, avatar(o.p.name), h('div', {}, h('b', { text: o.p.name }), h('small', { text: `${label} · ${o.p.sso}` })), chip(o.s, o.s === 'OK' ? 'good' : o.s === 'Terkunci' ? 'neutral' : 'warn'),
            o.s === 'Menunggu' ? btn('Approve', () => { o.s = 'OK'; log.unshift(`${when()} — ${o.p.name} approve (${label})`); draw(); }, 'is-primary') : null,
            o.s === 'OK' && !locked ? h('small', { class: 'd-locked', text: '🔒 terkunci' }) : null);
        root.replaceChildren(
          h('div', { class: 'd-tools' }, h('b', { text: 'MPS-0101 · Change ' + D.CHANGES[0] }), chip(closed ? 'CLOSED' : 'OPEN'), btn('↺ Ulang', () => { dept.forEach((d) => (d.s = 'Menunggu')); fin.s = 'Terkunci'; log.length = 0; draw(); })),
          h('h5', { text: 'Approver departemen' }),
          ...dept.map((d) => row(d, 'Departemen')),
          h('h5', { text: 'Final approver' }),
          row(fin, 'Final'),
          closed ? h('p', { class: 'd-note d-ok', text: '✔ MPS ditutup. Reopen akan membuat revisi approval baru (Apprv Rev-1).' }) : h('p', { class: 'd-note', text: allDept ? 'Semua departemen OK — final approver sekarang bisa menyetujui.' : 'Final approver terkunci sampai semua approver departemen OK.' }),
          h('h5', { text: 'Approval Activity' }),
          log.length ? h('ul', { class: 'd-log' }, log.map((l) => h('li', { text: l }))) : h('p', { class: 'd-note', text: 'Belum ada aktivitas. Klik Approve untuk mencoba.' }),
        );
      };
      draw();
      return root;
    },
  },
  {
    id: 'todo',
    title: 'To-Do & Remind',
    feature: 'Pengingat e-mail per orang yang memuat daftar MPS tertunda — preview dulu sebelum kirim.',
    render(ctx) {
      const people = [D.person(1), D.person(3), D.person(4), D.person(7)];
      const pending = [3, 2, 2, 1];
      const preview = h('div', { class: 'd-mail', hidden: true });
      return h(
        'div',
        {},
        h('div', { class: 'd-tools' }, btn('📧 Remind semua', () => { show(null); }, 'is-primary')),
        h('div', { class: 'd-people' }, people.map((p, i) =>
          h('div', { class: 'd-person' }, avatar(p.name), h('div', {}, h('b', { text: p.name }), h('small', { text: p.role })), h('span', { class: 'd-badge', text: `${pending[i]} tertunda` }), btn('Remind', () => show(i))),
        )),
        preview,
      );
      function show(i) {
        const list = i == null ? people : [people[i]];
        preview.hidden = false;
        preview.replaceChildren(
          h('b', { text: 'Preview e-mail (mode TEST — belum terkirim)' }),
          ...list.map((p) => h('div', { class: 'd-mailitem' }, h('div', { text: `Kepada: ${p.sso}@example.com` }), h('div', { text: `Ada ${pending[people.indexOf(p)]} MPS menunggu persetujuan Anda: MPS-0101, MPS-0103, …` }))),
          btn('Kirim (simulasi)', () => toast(ctx.root, 'E-mail dicatat ke outbox — tidak benar-benar dikirim'), 'is-primary'),
        );
      }
    },
  },
];

/* ------------------------------------------------------------------ BCPRC */
const bcprc = [
  {
    id: 'dash',
    title: 'Dashboard',
    feature: 'KPI progres tiap Team; klik batang untuk drill-down ke Sub Team.',
    render() {
      const vals = [92, 78, 64, 88, 55, 71, 83];
      const sub = h('div', { class: 'd-note', text: 'Klik salah satu Team untuk melihat Sub Team-nya.' });
      return h(
        'div',
        {},
        kpis([
          { value: '7', label: 'Team' },
          { value: '186', label: 'Model dipantau' },
          { value: '76%', label: 'Rata-rata selesai' },
        ]),
        h('h5', { text: 'Progres per Team' }),
        bars(D.TEAMS.map((t, i) => ({ label: t, value: vals[i] })), {
          onPick: (it) => {
            const i = D.TEAMS.indexOf(it.label);
            const subs = [D.SUBTEAMS[(i * 2) % 14], D.SUBTEAMS[(i * 2 + 1) % 14]];
            sub.replaceChildren(h('b', { text: `${it.label} → ` }), ...subs.map((s, k) => chip(`${s} · ${Math.max(30, it.value - 6 + k * 9)}%`, 'info')));
          },
        }),
        h('h5', { text: 'Drill-down' }),
        sub,
      );
    },
  },
  {
    id: 'models',
    title: 'Model List',
    feature: 'Tabel MP BOM dan Dev BOM: model, change, coworker, dan status penyelesaian.',
    render() {
      const make = (off) => D.CHANGES.map((c, i) => [pick(D.MODELS, i + off), c, pick(D.SERIES, i + off), [D.person(i).sso, D.person(i + 3).sso].join(', '), ['Selesai', 'Proses', 'Selesai', 'Terlambat'][(i + off) % 4]]);
      const tb = table({ cols: ['Model', 'Change No', 'Series', 'Coworker', 'Status'], rows: make(0), chipCols: [4], filterCol: 4, filterLabel: 'Semua status' });
      const seg = h('div', { class: 'd-seg d-seg--wide' }, ['MP BOM', 'Dev BOM'].map((t, k) => h('button', { type: 'button', class: k === 0 ? 'is-on' : '', onclick: (e) => { [...seg.children].forEach((b) => b.classList.remove('is-on')); e.target.classList.add('is-on'); tb.api.setRows(make(k * 3)); }, text: t })));
      return h('div', {}, seg, tb);
    },
  },
  {
    id: 'sync',
    title: 'Data Sync',
    feature: 'Mesin sinkronisasi data dengan mode all / update / new dan riwayat run.',
    render() {
      return syncPanel({ title: 'Sinkron data', seed: D.CHANGES, modes: ['update', 'new', 'all'], label: 'Sync' });
    },
  },
  {
    id: 'map',
    title: 'Business Mapping',
    feature: 'Pemetaan Creator ID → kategori scope, dengan unggah/unduh Excel.',
    render(ctx) {
      const cats = ['Hardware', 'Software', 'Packaging', 'Hardware', 'Packaging', 'Software'];
      return h('div', {}, h('div', { class: 'd-tools' }, btn('⬇ Unduh Excel', () => toast(ctx.root, 'mapping-creator.xlsx (contoh) siap diunduh')), btn('⬆ Unggah Excel', () => toast(ctx.root, 'Simulasi: 6 baris divalidasi, 0 error'))),
        table({ cols: ['Creator ID', 'Nama', 'Kategori scope'], rows: D.PEOPLE.slice(0, 6).map((p, i) => [p.sso, p.name, chip(cats[i], 'info')]) }));
    },
  },
];

/* ------------------------------------------------------------------ GMATE */
const gmate = [
  {
    id: 'missing',
    title: 'Item hilang',
    feature: 'Sync data prod per tanggal terbit, lalu deteksi item BOM yang belum terdaftar.',
    render() {
      const seed = Array.from({ length: 15 }, (_, i) => [pick(D.ITEM_NAMES, i), pick(D.MODELS, i + 2), `${pad(1 + (i % 28), 2)} Nov`, i % 3 === 1 ? 'Ada' : 'Hilang']);
      const tb = table({ cols: ['Item', 'Model', 'Tgl. terbit', 'Di prod'], rows: seed.slice(0, 5), chipCols: [3], filterCol: 3, filterLabel: 'Semua' });
      return h('div', {}, syncPanel({ title: 'Sync prod', seed, label: 'Sync prod', onBatch: (b) => tb.api.addRows(b) }), h('h5', { text: 'Hasil pengecekan' }), tb);
    },
  },
  {
    id: 'register',
    title: 'Registrasi',
    feature: 'Registrasi item ke prod dengan dry-run: semua langkah diperiksa tanpa mengirim apa pun.',
    render(ctx) {
      const sel = h('select', { class: 'd-input', 'aria-label': 'Item' }, D.ITEM_NAMES.slice(0, 4).map((x) => h('option', { value: x, text: x })));
      const steps = h('ol', { class: 'd-steps' });
      const real = btn('Kirim registrasi', () => toast(ctx.root, 'Simulasi: registrasi tercatat dengan status sukses (tidak dikirim ke sistem apa pun)'), 'is-primary');
      real.disabled = true;
      const labels = ['Validasi data item', 'Cek duplikat di prod', 'Cari approver', 'Susun payload registrasi'];
      const dry = btn('Dry-run', async () => {
        dry.disabled = true;
        real.disabled = true;
        steps.replaceChildren(...labels.map((l) => h('li', { text: l })));
        for (const li of steps.children) {
          li.classList.add('is-run');
          await new Promise((r) => setTimeout(r, 420));
          li.classList.replace('is-run', 'is-ok');
        }
        steps.append(h('li', { class: 'is-done', text: `DRY-RUN OK untuk ${sel.value} — tidak ada data yang dikirim.` }));
        real.disabled = false;
        dry.disabled = false;
      });
      return h('div', {}, h('div', { class: 'd-tools' }, h('label', { class: 'd-inline' }, 'Item ', sel), dry, real), h('p', { class: 'd-note', text: 'Tombol kirim baru aktif setelah dry-run berhasil.' }), steps);
    },
  },
];

/* ------------------------------------------------------------------ NPRMS */
const nprms = [
  {
    id: 'sched',
    title: 'Jadwal produksi',
    feature: 'Model, sumber data, tanggal produksi, dan status kesesuaian jadwal.',
    render() {
      const src = ['prod', 'plan', 'data'];
      const st = ['Sesuai', 'Sesuai', 'Geser', 'Sesuai', 'Geser', 'Sesuai'];
      const rows = D.MODELS.slice(0, 6).map((m, i) => [m, src[i % 3], pick(D.SITES, i), `${pad(5 + i * 4, 2)} Jan`, st[i]]);
      return table({ cols: ['Model', 'Sumber', 'Site', 'Tgl. produksi', 'Status'], rows, chipCols: [4], filterCol: 1, filterLabel: 'Semua sumber' });
    },
  },
  {
    id: 'sync',
    title: 'Sync center',
    feature: 'Data, prod, dan plan dengan kontrol start / stop dan auto-sync harian.',
    render() {
      const mk = (name, desc) => {
        const fill = h('i', { style: { width: '0%' } });
        let timer = null;
        let p = 0;
        const label = h('small', { text: 'Berhenti' });
        const b = btn('▶ Start', () => {
          if (timer) { clearInterval(timer); timer = null; b.textContent = '▶ Resume'; label.textContent = `Dijeda ${p}%`; return; }
          b.textContent = '⏸ Stop'; label.textContent = 'Berjalan';
          timer = setInterval(() => { p = Math.min(100, p + 5); fill.style.width = p + '%'; if (p >= 100) { clearInterval(timer); timer = null; b.textContent = '↺ Ulang'; label.textContent = 'Selesai'; p = 0; } }, 90);
        }, 'is-primary');
        return h('div', { class: 'd-source' }, h('b', { text: name }), h('small', { text: desc }), h('div', { class: 'd-progress' }, fill), label, b);
      };
      return h('div', {}, h('p', { class: 'd-note' }, '⏰ Auto-sync harian: ', chip('aktif', 'info'), ' (dipicu otomatis)'), h('div', { class: 'd-sources' }, mk('Data', 'Model & BOM'), mk('Prod', 'Model + tanggal produksi'), mk('Plan', 'Tarik / jadwalkan / impor')));
    },
  },
];

/* ------------------------------------------------------------------ P-ONE */
const pone = [
  {
    id: 'board',
    title: 'Board task',
    feature: 'Task dengan pendukung dan komentar; klik panah untuk memindahkan antar kolom.',
    render() {
      const cols = ['To do', 'Doing', 'Done'];
      const tasks = D.MODELS.slice(0, 6).map((m, i) => ({ t: `Cek BOM ${m}`, who: D.person(i), c: (i * 2) % 5, col: i % 3 }));
      const root = h('div', { class: 'd-board' });
      const draw = () => root.replaceChildren(...cols.map((c, ci) =>
        h('div', { class: 'd-col' }, h('h5', { text: `${c} (${tasks.filter((t) => t.col === ci).length})` }),
          ...tasks.filter((t) => t.col === ci).map((t) =>
            h('div', { class: 'd-task' }, h('b', { text: t.t }), h('div', { class: 'd-task-meta' }, avatar(t.who.name), h('small', { text: `💬 ${t.c}` }), ci < 2 ? btn('→', () => { t.col += 1; draw(); }, 'is-mini') : h('span', { class: 'd-ok', text: '✔' })))),
        )));
      draw();
      return root;
    },
  },
  {
    id: 'projects',
    title: 'Proyek & ekspor',
    feature: 'Proyek dengan anggota dan pin; ekspor laporan ke Excel atau PowerPoint.',
    render(ctx) {
      const projects = D.TEAMS.slice(0, 4).map((t, i) => ({ n: `Proyek ${t}`, m: [D.person(i), D.person(i + 2), D.person(i + 4)], p: [72, 40, 100, 18][i], pin: i === 0 }));
      const root = h('div', {});
      const draw = () => root.replaceChildren(
        h('div', { class: 'd-tools' }, btn('⬇ Excel', () => toast(ctx.root, 'laporan-proyek.xlsx dibuat (contoh)')), btn('⬇ PowerPoint', () => toast(ctx.root, 'laporan-proyek.pptx dibuat (contoh)'))),
        h('div', { class: 'd-cards' }, projects.map((p) =>
          h('div', { class: 'd-card' }, h('div', { class: 'd-tools' }, h('b', { text: p.n }), btn(p.pin ? '📌' : '📍', () => { p.pin = !p.pin; draw(); }, 'is-mini')),
            h('div', { class: 'd-avatars' }, p.m.map((x) => avatar(x.name))),
            h('div', { class: 'd-progress' }, h('i', { style: { width: p.p + '%' } })), h('small', { text: `${p.p}% selesai` })))),
      );
      draw();
      return root;
    },
  },
];

/* ------------------------------------------------------------------ PCKG */
const pckg = [
  {
    id: 'portal',
    title: 'Portal',
    feature: 'Kartu semua sistem dengan filter kategori & pencarian; Expand membuka sistem di dalam portal.',
    render(ctx) {
      const items = [
        ['PRISM', 'BOM', 'prism'], ['MPS', 'Approval', 'mps'], ['BCPRC', 'Monitoring', 'bcprc'], ['GMATE', 'BOM', 'gmate'], ['NPRMS', 'Monitoring', 'nprms'], ['P-ONE', 'Platform', 'pone'],
      ];
      let cat = 'Semua';
      let q = '';
      const root = h('div', {});
      const stage = h('div', { class: 'd-stage', hidden: true });
      const draw = () => {
        const cats = ['Semua', ...new Set(items.map((i) => i[1]))];
        const list = items.filter((i) => (cat === 'Semua' || i[1] === cat) && i[0].toLowerCase().includes(q.toLowerCase()));
        grid.replaceChildren(...list.map((i) => h('div', { class: 'd-sys' }, h('div', { class: 'd-mini' }, h('i'), h('i'), h('i')), h('b', { text: i[0] }), chip(i[1], 'neutral'), btn('Expand', () => expand(i)))));
        tabs.replaceChildren(...cats.map((c) => h('button', { type: 'button', class: c === cat ? 'is-on' : '', onclick: () => { cat = c; draw(); }, text: c })));
      };
      const tabs = h('div', { class: 'd-seg d-seg--wide' });
      const grid = h('div', { class: 'd-sysgrid' });
      const search = h('input', { class: 'd-input', type: 'search', placeholder: 'Cari sistem…', 'aria-label': 'Cari sistem', oninput: (e) => { q = e.target.value; draw(); } });
      const expand = (i) => {
        const fs = h('button', { type: 'button', class: 'd-btn', onclick: () => stage.classList.toggle('is-full'), text: '⛶ Full Screen' });
        const screen = DEMO[i[2]]?.[0]?.render?.(ctx);
        stage.hidden = false;
        stage.classList.remove('is-full');
        stage.replaceChildren(h('div', { class: 'd-tools' }, h('b', { text: `${i[0]} (di dalam portal)` }), fs, btn('↗ Tab baru', () => toast(ctx.root, 'Simulasi: membuka sistem di tab baru')), btn('✕ Tutup', () => (stage.hidden = true))), screen || h('p', { text: 'Pratinjau tidak tersedia.' }));
      };
      root.append(h('div', { class: 'd-tools' }, tabs, search), grid, stage);
      draw();
      return root;
    },
  },
  {
    id: 'status',
    title: 'System Status',
    feature: 'Kesehatan dan versi tiap aplikasi dipantau dari satu tempat.',
    render() {
      const rows = [['PRISM', 'v2.3', 'Online'], ['MPS', 'v3.1', 'Online'], ['BCPRC', 'v1.8', 'Online'], ['GMATE', 'v1.2', 'Online'], ['NPRMS', 'v2.0', 'Online'], ['P-ONE', 'v1.3.0', 'Online']].map((r, i) => [...r, `${99 + (i % 2) * 0.5 - 0.1}%`]);
      const tb = table({ cols: ['Sistem', 'Versi', 'Status', 'Uptime'], rows, chipCols: [2], search: false });
      const b = btn('⟳ Refresh', async () => { b.disabled = true; b.textContent = 'Memeriksa…'; await new Promise((r) => setTimeout(r, 900)); tb.api.setRows(rows); b.textContent = '⟳ Refresh'; b.disabled = false; });
      return h('div', {}, h('div', { class: 'd-tools' }, b), tb);
    },
  },
];


/* ------------------------------------------------------------------ layar tambahan */
prism.push({
  id: 'feedback',
  title: 'Feedback',
  feature: 'Pengguna mengirim masukan; admin membalas dan memperbarui statusnya.',
  render(ctx) {
    const items = [
      { who: D.person(1), text: 'Kolom Region ingin bisa difilter per beberapa nilai sekaligus.', st: 'Baru', reply: '' },
      { who: D.person(2), text: 'Hasil Compose untuk kategori Manual tidak menampilkan aturan yang cocok.', st: 'Proses', reply: 'Sedang dicek, perbaikan masuk rilis berikutnya.' },
      { who: D.person(4), text: 'Mohon tombol ekspor Excel di halaman Crosscheck.', st: 'Selesai', reply: 'Sudah tersedia di menu Ekspor.' },
    ];
    const root = h('div', { class: 'd-flow' });
    const draw = () => root.replaceChildren(...items.map((it) =>
      h('div', { class: 'd-card' },
        h('div', { class: 'd-tools' }, avatar(it.who.name), h('b', { text: it.who.name }), chip(it.st)),
        h('p', { text: it.text }),
        it.reply ? h('p', { class: 'd-note', text: '↳ Admin: ' + it.reply }) : null,
        h('div', { class: 'd-tools' },
          btn('Balas & tandai Proses', () => { it.st = 'Proses'; it.reply = it.reply || 'Terima kasih, sedang kami tinjau.'; draw(); toast(ctx.root, 'Balasan tersimpan (contoh)'); }),
          btn('Tandai Selesai', () => { it.st = 'Selesai'; draw(); }, 'is-primary')),
      )));
    draw();
    return root;
  },
});

mps.push({
  id: 'files',
  title: 'File per P/N',
  feature: 'Ganti nama/tautan/revisi file approval semua MPS satu P/N sekaligus, tanpa mereset approval.',
  render(ctx) {
    const pn = D.PART_NOS[0];
    const rows = D.CHANGES.slice(0, 4).map((c, i) => [`MPS-${pad(101 + i)}`, `Change ${c}`, 'Rev-' + i, ['OPEN', 'RESOLVED', 'CLOSED', 'OPEN'][i]]);
    const tb = table({ cols: ['MPS', 'Judul', 'File Rev', 'Status'], rows, chipCols: [3], search: false });
    const rev = h('input', { class: 'd-input', type: 'text', value: 'Rev-5', 'aria-label': 'Revisi baru', style: { width: '6rem' } });
    const closed = h('input', { type: 'checkbox', id: 'd-closed' });
    return h('div', {},
      h('p', { class: 'd-note' }, 'P/N ', h('b', { class: 'd-mono', text: pn }), ` — ${rows.length} MPS terkait`),
      h('div', { class: 'd-tools' }, h('label', { class: 'd-inline' }, 'Revisi baru ', rev), h('label', { class: 'd-inline' }, closed, 'ikut MPS CLOSED'),
        btn('📎 Terapkan ke semua', () => {
          const r = rev.value || 'Rev-5';
          tb.api.setRows(rows.filter((x) => closed.checked || x[3] !== 'CLOSED').map((x) => [x[0], x[1], r, x[3]]));
          toast(ctx.root, `File diperbarui ke ${r}; approval tidak direset, tiap MPS mendapat catatan di Approval Activity`);
        }, 'is-primary')),
      tb);
  },
});

export const DEMO = { prism, mps, bcprc, gmate, nprms, pone, pckg };
