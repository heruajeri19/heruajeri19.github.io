/* =====================================================================
   content.js — ISI PORTOFOLIO (bukan identitas; identitas ada di site.config.js)
   Sumber: CV + dokumentasi sistem internal.
   PENTING: semua data di "preview" adalah CONTOH SINTETIS. Tidak ada kode, URL,
   kredensial, atau data asli perusahaan di file ini.
   ===================================================================== */

export const STATS = [
  { prefix: 'Rp', value: 2, suffix: ' Miliar', label: 'Penghematan biaya dalam 1 tahun produksi global', note: 'Value Innovation Award 2025 — material label energi baru' },
  { value: 24, suffix: ' engineer', label: 'Dipimpin dan dimentori sebagai Part Leader', note: 'Tim TV Packaging Development' },
  { value: 9, suffix: ' bulan', label: 'Penugasan R&D dan NPD di HQ Korea', note: 'Teknologi kemasan tingkat lanjut' },
  { value: 100, suffix: '%', label: 'Target akurasi BOM dan dokumen teknis', note: 'Ditopang verifikasi digital “fool-proof”' },
];

export const SKILL_GROUPS = [
  { title: 'Struktur & desain', items: ['Desain 3D Box & EPS', 'Visual Design (Manual & Label)', 'Creo', 'AutoCAD', 'Inventor', '3DS Max', 'Ansys'] },
  { title: 'Kualitas & analisis', items: ['Six Sigma Green Belt', 'DFMEA', 'QC 7 Tools', '5 Whys', 'Uji durabilitas & simulasi lapangan'] },
  { title: 'Produk & proyek', items: ['New Product Development', 'BOM Management', 'Engineering Change', 'Cost Reduction', 'Vendor Development', 'Budget & forecasting'] },
  { title: 'Digital transformation', items: ['Otomasi gambar teknis', 'Verifikasi “fool-proof”', 'Node.js', 'PostgreSQL', 'Docker', 'GitLab CI'] },
];

/* ---------- 7 sistem internal ---------- */
export const SYSTEMS = [
  {
    id: 'prism',
    code: 'PRISM',
    benefit: 'Memastikan daftar komponen tiap model benar sebelum diproduksi.',
    featured: true,
    title: 'BOM compose & crosscheck',
    tagline: 'Mengekstrak part dari BOM menurut aturan, lalu memverifikasinya per model.',
    highlights: ['Compose & Crosscheck', 'Label · Manual · Box · Packing', 'Aturan part number'],
    purpose:
      'Pengecekan BOM untuk tim TV Packaging dibuat seragam dan terlacak: sistem menarik BOM model dari sumber data, mengekstrak part sesuai aturan, lalu PIC memverifikasi dan mencatat hasilnya per model.',
    features: [
      'Dua tahap: Compose (ekstrak part) dan Crosscheck (verifikasi)',
      'Kategori Label, Manual, Box, dan Packing',
      'Aturan Master Role/Group dan part number untuk mencocokkan baris BOM',
      'Manajemen PIC, region, suffix, dan pemetaan lokasi produksi',
      'Dashboard status model, progres tim, dan item terlambat',
      'Feedback pengguna dengan balasan dan status dari admin',
    ],
    stack: ['Node.js', 'Express', 'PostgreSQL', 'Docker', 'GitLab CI'],
  },
  {
    id: 'mps',
    code: 'MPS',
    benefit: 'Persetujuan perubahan yang tertata dan tercatat — tidak ada yang terlewat.',
    featured: true,
    title: 'Sistem approval MPS',
    tagline: 'Persetujuan berlapis dengan jejak aktivitas lengkap dan pengingat otomatis.',
    highlights: ['Approval berlapis', 'Remind via e-mail', 'Audit & riwayat lengkap'],
    purpose:
      'Alur persetujuan MPS dikelola dalam satu tempat: approver departemen lebih dulu, lalu final approver. Setiap tindakan wajib berkomentar dan tercatat, sehingga siapa menyetujui apa dan kapan selalu bisa ditelusuri.',
    features: [
      'Approver departemen + final approver, approver yang sudah OK terkunci',
      'Approval Activity dan audit log untuk setiap aksi',
      'Reopen MPS yang sudah CLOSED dengan revisi approval baru',
      'Update file approval massal per P/N tanpa mereset approval',
      'Remind via e-mail per orang, dengan preview sebelum kirim',
      'Team To-Do dan History per PIC, ekspor ke Excel',
      'Daftar dengan sort, pencarian wildcard, dan filter nilai/tanggal',
    ],
    stack: ['Node.js', 'Express', 'PostgreSQL'],
  },
  {
    id: 'bcprc',
    code: 'BCPRC',
    benefit: 'Melihat siapa yang belum selesai mengecek — dalam satu layar besar.',
    featured: true,
    title: 'BOM checking progress',
    tagline: 'Memantau progres cek BOM/change seluruh coworker dalam satu layar besar.',
    highlights: ['Team & Sub Team', 'Sinkron data', 'Dashboard KPI'],
    purpose:
      'Menjawab pertanyaan “siapa yang belum selesai mengecek BOM?” untuk seluruh coworker hardware, software, dan packaging — dengan tampilan gelap berkontras tinggi yang nyaman di TV maupun monitor ultrawide.',
    features: [
      'Team besar dan Sub Team beserta pengelolanya',
      'Mesin sinkronisasi data: mode all, update, dan new',
      'Dashboard KPI per Team dengan chart dan drill-down',
      'PIC Setting dengan deteksi otomatis',
      'Business Mapping: creator ke kategori scope, upload/download Excel',
      'Tabel MP BOM dan Dev BOM dengan riwayat sinkronisasi',
    ],
    stack: ['Node.js', 'Express', 'PostgreSQL', 'Chart dashboard'],
  },
  {
    id: 'gmate',
    code: 'GMATE',
    benefit: 'Menangkap item yang belum terdaftar sebelum jadi masalah di produksi.',
    featured: false,
    title: 'Pemeriksa & registrasi item prod',
    tagline: 'Menemukan item yang belum terdaftar, lalu membantu meregistrasinya dengan aman.',
    highlights: ['Deteksi item hilang', 'Registrasi dry-run', 'Auto-sync terjadwal'],
    purpose:
      'Memastikan item pada BOM model sudah ada di prod. Sistem mendeteksi item yang hilang, membantu menambahkannya, dan menyediakan dry-run sebelum registrasi sungguhan dikirim untuk approval.',
    features: [
      'Sinkron model/item yang hilang per tanggal terbit, lalu pengecekan',
      'Sinkron status BOM dari data',
      'Sinkron essential item, item master, dan opsi per item',
      'Tambah item manual dengan preview detail sebelum disimpan',
      'Registrasi (save + request approval) dengan mode dry-run',
      'Tes koneksi, pencarian approver, dan auto-sync terjadwal',
    ],
    stack: ['Node.js', 'PostgreSQL'],
  },
  {
    id: 'nprms',
    code: 'NPRMS',
    benefit: 'Jadwal produksi dari beberapa sumber, tersatukan otomatis.',
    featured: false,
    title: 'Monitor rilis & jadwal produksi',
    tagline: 'Menyatukan data, prod, dan plan; diperbarui otomatis tiap hari.',
    highlights: ['Sinkron multi-sumber', 'Auto-sync harian', 'Cek tanggal produksi'],
    purpose:
      'Satu tempat untuk melihat posisi model terhadap jadwal produksinya. Data dari beberapa sumber disatukan dan disegarkan otomatis setiap hari, sehingga tim tidak perlu mengumpulkannya manual.',
    features: [
      'Sinkron data dengan kontrol start / resume / stop dan progress',
      'Sinkron prod dan pengecekan tanggal produksi',
      'Auto-sync harian',
      'Tarik, jadwalkan, dan impor data plan',
      'Audit produksi',
    ],
    stack: ['Node.js', 'PostgreSQL', 'Multi-sumber data'],
  },
  {
    id: 'pone',
    code: 'P-ONE',
    benefit: 'Semua proyek dan tugas tim packaging di satu tempat.',
    featured: false,
    title: 'Satu platform aktivitas packaging',
    tagline: 'Proyek, task, dan anggota tim dalam satu antarmuka — siap diekspor ke Excel & PPTX.',
    highlights: ['Proyek & task', 'Ekspor Excel/PPTX', 'Dua bahasa'],
    purpose:
      'Menggantikan catatan aktivitas yang tersebar: proyek, anggota, task, pendukung task, dan komentar berada dalam satu platform bagi TV Packaging Development Team, dengan antarmuka kaca (glass UI) yang ringan.',
    features: [
      'Proyek dengan anggota, pin, dan foto profil',
      'Task lengkap dengan supporter dan komentar',
      'Editor Details untuk uraian aktivitas',
      'Ekspor laporan ke Excel dan PowerPoint',
      'Antarmuka dua bahasa (i18n) dan login terintegrasi',
    ],
    stack: ['Node.js', 'PostgreSQL', 'Excel/PPTX export', 'i18n'],
  },
  {
    id: 'pckg',
    code: 'PCKG',
    benefit: 'Satu pintu untuk membuka semua sistem di atas.',
    featured: false,
    title: 'Portal terpadu semua sistem',
    tagline: 'Satu pintu untuk membuka seluruh sistem, lengkap dengan pratinjau langsung.',
    highlights: ['Pratinjau langsung', 'Expand · Tab · Full Screen', 'Role admin/viewer'],
    purpose:
      'Daripada menghafal banyak alamat, tim cukup membuka satu portal: tiap sistem tampil sebagai kartu dengan pratinjau langsung, bisa dibuka di dalam portal, tab baru, atau layar penuh.',
    features: [
      'Grid kartu dengan mini-preview hidup dan filter kategori + pencarian',
      'Mode Expand: banyak sistem terbuka sebagai tab tanpa reload',
      'Open in New Tab dan Full Screen',
      'Tambah / ubah / hapus sistem (khusus admin)',
      'Peran admin dan viewer berbasis login',
      'System Status: pemantauan kesehatan dan versi tiap aplikasi',
    ],
    stack: ['Node.js', 'Express', 'PostgreSQL'],
  },
];

/* ---------- Perjalanan ---------- */
export const TIMELINE = [
  { when: '2025', title: 'Value Innovation Award', text: 'Mengembangkan material label energi baru: hemat Rp2 miliar dalam satu tahun produksi global.' },
  { when: '2024 — kini', title: 'Part Leader, TV Packaging Development', text: 'Memimpin empat divisi (Box & Packing, Manual, Label) dengan 24 engineer; mengikuti Leadership Training Program 2024–2026.' },
  { when: '2022 — kini', title: 'Mechanical R&D Engineer, LG Electronics Indonesia R&D Center', text: '9 bulan penugasan R&D/NPD di HQ Korea; DFMEA, desain 3D box & EPS, pengelolaan BOM; nominee proyek DX otomasi gambar.' },
  { when: '2022', title: 'S1 Teknik Mesin, Universitas Andalas', text: 'Tugas akhir: evaluasi kondisi tube pada fired heater 11-F-101 CDU RU VI Balongan.' },
  { when: '2021', title: 'Construction Engineer Intern, PT Rekayasa Industri', text: 'Inspeksi P&ID dan model 3D Navisworks, rencana lifting & rigging, serta rincian biaya dan jadwal proyek RDMP Balongan.' },
  { when: '2019 — 2022', title: 'Tim kampus & organisasi', text: 'Design Engineer tim Marawa (simulasi aerodinamika Ansys), asisten laboratorium desain & pemrograman, koordinator INFOKOM & Research Event.' },
  { when: '2019', title: 'Juara 3 AutoCAD Competition & PKM tahap nasional', text: 'Juara 3 kompetisi AutoCAD Universitas Negeri Padang; pendanaan PKM nasional sebagai desainer “Automatic Catfish Sorter and Counter”.' },
];

export const CERTS = [
  'Ahli K3 Umum',
  'ISO 9001:2015',
  'ISO 14001:2015',
  'ISO 45001:2018',
  'CSMS',
  'JSA',
  'HAZOPS',
  'LOTO',
  'Working at Height',
  'TOEFL 527',
];

/* ---------- Studi kasus (hanya fakta dari CV; lengkapi dengan detail Anda sendiri) ---------- */
export const CASES = [
  {
    tag: 'Value Innovation · 2025',
    title: 'Material label energi baru',
    metric: 'Rp2 Miliar',
    metricNote: 'hemat dalam 1 tahun produksi global',
    did: [
      'Mengembangkan material baru untuk label energi pada produk TV.',
      'Memvalidasinya bersama divisi Label Design dan produksi agar dapat dipakai secara global.',
    ],
    result: 'Meraih Value Innovation Award 2025.',
  },
  {
    tag: 'Digital Transformation',
    title: 'Sistem gambar otomatis & verifikasi fool-proof',
    metric: '100%',
    metricNote: 'integritas data dokumen teknis',
    did: [
      'Membangun sistem otomasi gambar teknis untuk tim.',
      'Merancang verifikasi digital “fool-proof” yang menghilangkan kesalahan manual pada dokumen teknis.',
    ],
    result: 'Produktivitas dan output tim meningkat; masuk nominasi proyek DX.',
  },
  {
    tag: 'Kepemimpinan',
    title: 'Memimpin tim packaging 24 engineer',
    metric: '24',
    metricNote: 'engineer dipimpin & dimentori',
    did: [
      'Memimpin empat divisi: Box & Packing, Manual, dan Label.',
      'Mengelola BOM banyak model global dengan target akurasi 100%, plus anggaran dan forecast departemen.',
    ],
    result: 'Terpilih mengikuti Leadership Training Program 2 tahun (2024–2026).',
  },
];

/* ---------- Glosarium: istilah teknis yang muncul bergaris putus-putus & bisa di-hover/tap ---------- */
export const GLOSSARY = {
  BOM: 'Bill of Materials — daftar semua komponen dan material penyusun satu produk.',
  EPS: 'Expanded Polystyrene — styrofoam pelindung di dalam kardus.',
  DFMEA: 'Design Failure Mode & Effects Analysis — cara memperkirakan bagian desain yang bisa gagal sebelum produk dibuat.',
  'Six Sigma': 'Metode peningkatan kualitas dengan mengurangi variasi dan cacat proses.',
  'New Product Development': 'Proses mengembangkan produk baru dari ide sampai produksi massal.',
  NPD: 'New Product Development — proses mengembangkan produk baru dari ide sampai produksi massal.',
  'fool-proof': 'Dirancang agar kesalahan manusia tidak bisa lolos begitu saja.',
  'Part Leader': 'Pemimpin satu bagian tim engineering.',
  DX: 'Digital Transformation — memakai teknologi digital untuk mengubah cara kerja.',
  'QC 7 Tools': 'Tujuh alat dasar pengendalian kualitas, mis. diagram Pareto dan fishbone.',
  '5 Whys': 'Teknik mencari akar masalah dengan bertanya “kenapa” berulang kali.',
  'P/N': 'Part Number — nomor unik untuk tiap komponen.',
  PIC: 'Person In Charge — penanggung jawab.',
};
