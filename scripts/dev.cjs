#!/usr/bin/env node
/* dev.cjs — `npm run dev`: menjalankan Vite (portofolio) + sistem asli lokal (systems/run.cjs) sekaligus.
   - Bila folder systems/ tidak ada, hanya Vite yang jalan.
   - Bila port 4101-4105 sudah dipakai (server sistem sudah hidup), sistem tidak dijalankan lagi (hindari bentrok & data rusak).
   - Ctrl+C sekali: kedua proses diberi waktu menutup rapi (PGlite perlu ditutup dengan baik). */
'use strict';
const { spawn } = require('child_process');
const net = require('net');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const RUN = path.join(ROOT, 'systems', 'run.cjs');
const VITE = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
const PORTS = [4101, 4102, 4103, 4104, 4105];

// cek lewat koneksi (bukan bind) supaya server yang hanya di IPv6/IPv4 pun terdeteksi
const inUse = (port) => new Promise((res) => {
  const c = net.connect({ port, host: 'localhost' });
  c.once('connect', () => { c.destroy(); res(true); });
  c.once('error', () => res(false));
  c.setTimeout(1500, () => { c.destroy(); res(false); });
});

(async () => {
  const kids = [];
  const start = (label, file, args, cwd) => {
    const c = spawn(process.execPath, [file, ...args], { cwd, stdio: 'inherit' });
    c.on('exit', (code) => { console.log(`[dev] ${label} berhenti (kode ${code})`); shutdown(); });
    kids.push(c);
    return c;
  };

  let stopping = false;
  const shutdown = () => {
    if (stopping) return;
    stopping = true;
    // beri waktu proses menutup diri (Ctrl+C sudah dikirim konsol ke semuanya)
    const t = setTimeout(() => process.exit(0), 6000);
    const wait = () => { if (kids.every((k) => k.exitCode !== null || k.killed)) { clearTimeout(t); process.exit(0); } else setTimeout(wait, 200); };
    kids.forEach((k) => { if (k.exitCode === null) { try { k.kill('SIGINT'); } catch { /* sudah berhenti */ } } });
    wait();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  if (fs.existsSync(RUN)) {
    const busy = (await Promise.all(PORTS.map(inUse))).some(Boolean);
    if (busy) console.log('[dev] port sistem (4101-4105) sudah dipakai: server sistem dianggap sudah hidup, tidak dijalankan lagi.');
    else start('sistem', RUN, [], ROOT);
  } else {
    console.log('[dev] folder systems/ tidak ditemukan: hanya portofolio yang dijalankan.');
  }
  if (await inUse(5173)) {
    console.log('[dev] Vite sudah berjalan di http://localhost:5173/ (proses lain). Tidak dijalankan lagi; hentikan proses itu bila ingin memulai ulang.');
    if (!kids.length) process.exit(0);
  } else start('portofolio', VITE, ['--host'], ROOT);
})();
