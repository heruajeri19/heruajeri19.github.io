# Portofolio 3D — Heru Ajeri Ramadhani

Portofolio interaktif: sebuah **karton kemasan TV** (lengkap dengan bantalan EPS dan panel TV) yang terbuka,
terpisah menjadi tampilan *exploded*, lalu menutup kembali mengikuti scroll — dan bereaksi pada kursor.

Dibangun dari starter `scroll-3d-starter` (Three.js + GSAP + Lenis + Vite). Yang dipertahankan dari starter:
scroll halus, 3D yang digerakkan scroll, reaksi kursor, titik-titik latar, counter & progress bar.
Yang diganti: bentuk 3D, palet, tipografi, seluruh konten, plus sistem pengaturan.

## Menjalankan

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # hasil di dist/ (bisa di-host statis; base './')
```

## Peta file

| File | Fungsi |
|---|---|
| `src/site.config.js` | **Identitas default**: nama, jabatan, email, LinkedIn, Instagram, GitHub, WhatsApp, website, warna aksen |
| `src/content.js` | **Isi portofolio**: angka dampak, skill, 7 sistem (tujuan, fitur, stack, data contoh), timeline, sertifikasi |
| `src/settings.js` | Panel ⚙ (pojok kiri bawah): ubah identitas & tautan langsung di browser, simpan ke `localStorage`, ekspor/impor JSON |
| `src/theme.js` | 2 tema (Futuristik, Soft) × 2 mode (Gelap, Terang) + palet aksen |
| `src/demo-data.js` | **Data TO-BE (anonim)** untuk preview sistem — tidak ada data asli |
| `src/demo-screens.js` / `src/demo.js` / `src/demo.css` | Layar preview interaktif tiap sistem + komponen UI-nya |
| `src/media.js` | Foto profil & galeri karya (upload lokal) |
| `src/phone.js` | Fitur Preview HP (bingkai ponsel + iframe) |
| `src/ui.js` | Merender kartu, timeline, kontak, dan modal detail sistem |
| `src/scene.js` | Adegan 3D + `STAGES` (pose box per panel) |
| `src/textures.js` | Tekstur kardus, EPS, dan cetakan di muka box (nama ikut berubah dari pengaturan) |
| `src/shaders.js` | Shader layar TV (aliran noise + riak mengikuti kursor) |
| `src/style.css` | Tema "blueprint": gelap, kraft, aksen mint |

## Tema

Tombol **Futuristik/Soft** dan ☾/☀ ada di navbar (juga di panel ⚙). Futuristik = tegas, mono, cahaya aksen.
Soft = pastel, membulat, gerak lambat dan melayang. Mode *Otomatis* mengikuti pengaturan perangkat.

## Preview HP & dibuka di HP

- Tombol **📱 Preview HP** di navbar (desktop) membuka bingkai ponsel berisi situs ini dalam ukuran HP asli:
  pilih iPhone / Android / HP kecil / tablet, putar (potret/lanskap), muat ulang. Perubahan tema atau nama di panel ⚙ ikut tersinkron.
  Mekanismenya: iframe `?embed=1` ([src/phone.js](src/phone.js)).
- **Di HP asli**: `npm run dev` (sudah memakai `--host`), lalu buka alamat **Network** yang tampil di terminal dari HP
  (HP dan komputer satu Wi-Fi). Untuk dibagikan ke orang lain: `npm run build` lalu unggah folder `dist/` ke hosting statis.

## Breakdown kemasan

Panel Keahlian menampilkan tampilan *exploded* dengan label komponen: **Box** (karton, alas), **Packing** (EPS atas/bawah),
**Manual** (di atas EPS atas), **Label** (label energi + stiker spesifikasi di depan layar), dan **Panel TV**.

## Cara mengubah

- **Nama / sosial media**: klik ⚙ di halaman, atau ubah `DEFAULTS` di `src/site.config.js`.
  Kolom yang dikosongkan disembunyikan di bagian Kontak. Username saja cukup (mis. `@heru.ramadhani`).
- **Tambah / ubah sistem**: edit array `SYSTEMS` di `src/content.js` (satu objek = satu kartu + modal).
- **Gerakan box per panel**: edit `STAGES` di `src/scene.js` (urutan = urutan section di `index.html`).
  Jika menambah section, tambahkan satu baris `STAGES`, dan ubah angka "/ 06" di navbar.

## Catatan keamanan konten

Halaman ini sengaja **tidak memuat** kode, URL, kredensial, atau data asli sistem internal.
Data pada tabel contoh di tiap sistem bersifat sintetis. Folder `File Refference/` berisi kode dan data
internal — **jangan** ikut diunggah/di-commit/di-deploy bersama proyek ini (pindahkan ke luar folder proyek).

## CV, Open Graph, deploy

- **Tombol Unduh CV**: letakkan file PDF di `public/cv.pdf`. Tombolnya muncul otomatis di bagian Kontak (tanpa file, tombol tersembunyi).
- **Gambar saat link dibagikan**: `public/og.png` (1200×630, dibuat dari hero). Setelah tahu domain final, ubah `og:image` di `index.html`
  menjadi alamat lengkap (mis. `https://domainanda.com/og.png`) agar muncul di WhatsApp/LinkedIn.
- **Deploy**: `npm run build`, lalu unggah isi folder `dist/` ke hosting statis (Netlify, Vercel, Cloudflare Pages, GitHub Pages).
  `base: "./"` membuatnya aman di sub-folder. `.gitignore` sudah mengecualikan `File Refference/`.
- **Ukuran**: JS awal ±170 kB (±63 kB gzip); Three.js dan layar demo sistem dimuat belakangan.

## Kejelasan untuk pengunjung awam

- **Glosarium**: istilah teknis (BOM, EPS, DFMEA, NPD, dst.) bergaris putus-putus; hover atau tap untuk penjelasan. Daftar istilah ada di
  `GLOSSARY` pada `src/content.js` (muncul sekali per bagian).
- **Kartu sistem berbasis manfaat**: tiap sistem punya `benefit` (kalimat awam) dan `featured`. Tiga sistem unggulan tampil dulu,
  sisanya lewat tombol "Lihat sistem lainnya".
- **Foto profil & karya**: unggah lewat ⚙ → "Foto & karya" (disimpan di browser, diperkecil otomatis), atau taruh `public/profile.jpg`.
  Karya tampil sebagai galeri di panel Keahlian (klik untuk memperbesar).
- **Kontak kosong disembunyikan**; hanya tampil yang sudah diisi.
- Panel Dampak menampilkan label **Manual / Packing / Panel TV** pada kotak yang baru dibuka.

## Animasi pembuka

Saat halaman dibuka di posisi paling atas, kotak tampil **terurai** dengan label Box / Packing / Manual / Label / Panel TV, lalu menyatu
menjadi kotak tertutup (±3 detik). Menggulir, menyentuh layar, atau menekan tombol akan melewatinya. Dilewati otomatis jika
pengunjung memilih "reduce motion" atau membuka halaman di tengah (mis. setelah reload). Logikanya: `intro` di `src/scene.js`.

## Sistem asli di dalam modal (opsional, lokal)
Folder `systems/` (tidak ikut git/bundle) berisi source front + back lima sistem (PRISM, MPS, BCPRC, PCKG, P-ONE) yang berjalan dengan **data TO-BE** di database tertanam PGlite — tanpa install database.

```
cd systems && npm install      # sekali saja
node systems/run.cjs --reset   # dari root proyek; hapus --reset untuk mempertahankan data lokal
```
`npm run dev` sudah menjalankan portofolio **dan** kelima sistem sekaligus (bila `systems/` ada dan portnya belum dipakai). Hanya portofolio: `npm run dev:web`; hanya sistem: `npm run dev:systems`. Hentikan dengan Ctrl+C sekali dan tunggu beberapa detik (jangan dimatikan paksa, agar database tertanam tidak rusak).
Port: prism 4101 · mps 4102 · bcprc 4103 · pckg 4104 · pone 4105. Login SSO disimulasikan (admin palsu). E-mail tidak dikirim, sinkronisasi ke sumber luar diblokir.
Saat portofolio dibuka, modal sistem otomatis menampilkan **sistem asli** (iframe) bila servernya hidup; jika tidak (mis. di hosting publik) tampil preview tiruan. GMATE & NPRMS selalu preview tiruan. Tombol ⛶ = layar penuh.
Catatan: tombol **Sync** ke sumber luar sengaja nonaktif (tampil pesan "OFFLINE_MODE"), halaman **Feedback** sengaja kosong, dan gambar di seed diganti placeholder. Selain itu, seluruh fitur memakai data TO-BE lokal.
