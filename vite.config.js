import { defineConfig } from 'vite';

// base './' membuat hasil build bisa dibuka dari sub-folder / sub-path mana pun
// (penting kalau di-host di belakang proxy atau di folder, bukan di root domain).
export default defineConfig({
  base: './',
  server: { host: true, port: 5173 },
});
