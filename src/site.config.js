/* =====================================================================
   site.config.js — PENGATURAN DEFAULT PORTOFOLIO
   Nilai di sini dipakai saat pertama kali halaman dibuka (termasuk saat di-publish).
   Saat dijalankan lokal (localhost / LAN / ?edit=1), tombol ⚙ tersedia untuk uji coba cepat.
   ===================================================================== */

export const DEFAULTS = {
  name: 'Heru Ajeri Ramadhani',
  role: 'Packaging R&D Engineer',
  company: 'LG Electronics Indonesia R&D Center',
  location: 'Indonesia',

  // Kontak — kosongkan kalau tidak ingin ditampilkan.
  // Boleh isi URL lengkap ATAU cukup username (mis. "heru.ramadhani").
  email: 'heruajeri13@gmail.com',
  linkedin: 'https://www.linkedin.com/in/heruajeriramahdani/',
  instagram: 'https://www.instagram.com/heruajr/',
  github: 'https://github.com/heruajeri19',
  whatsapp: 'https://wa.me/6281267220758',
  website: '',

  // Tampilan: editorial (hangat & kraft) | studio (minimalis senior) | blueprint (teknis modern)
  theme: 'editorial',
  mode: 'light', // light | dark | auto
  lang: 'id', // id | en
  accent: '', // kosong = warna bawaan tema; isi #rrggbb untuk menimpa
};

/* URL publik opsional untuk 5 sistem asli (jika sudah di-deploy ke Render/Koyeb/VPS HTTPS).
   Jika kosong, saat lokal tetap otomatis tersambung ke localhost:4101-4105,
   dan di GitHub Pages menampilkan preview interaktif sintetis. */
export const LIVE_SYSTEM_URLS = {
  prism: 'https://systems-demo-14ed6.containers.snapdeploy.app/prism/',
  mps: 'https://systems-demo-14ed6.containers.snapdeploy.app/mps/',
  bcprc: 'https://systems-demo-14ed6.containers.snapdeploy.app/bcprc/',
  pckg: 'https://systems-demo-14ed6.containers.snapdeploy.app/pckg/',
  pone: 'https://systems-demo-14ed6.containers.snapdeploy.app/pone/',
};

/* Konfigurasi Supabase untuk menyimpan perubahan /admin ke publik.
   Isi url & anonKey dari Project Settings -> API di supabase.com (gratis).
   Jika kosong, /admin tetap bisa dipakai di lokal dengan localPin (default: 2026). */
export const SUPABASE_CONFIG = {
  url: 'https://wlumxpiqvfscmrquvzno.supabase.co',
  anonKey: 'sb_publishable_6bvGm4ZQz0HswVZWEEPPcw_0z9kcDPE',
  localPin: '2026',
};

/* Definisi field untuk panel pengaturan ⚙ */
export const FIELDS = [
  { key: 'name', label: 'Nama lengkap', type: 'text', group: 'Identitas' },
  { key: 'role', label: 'Jabatan / profesi', type: 'text', group: 'Identitas' },
  { key: 'company', label: 'Perusahaan', type: 'text', group: 'Identitas' },
  { key: 'location', label: 'Lokasi', type: 'text', group: 'Identitas' },

  { key: 'email', label: 'Email', type: 'email', placeholder: 'nama@email.com', group: 'Kontak & sosial media' },
  { key: 'linkedin', label: 'LinkedIn', type: 'text', placeholder: 'username atau URL profil', group: 'Kontak & sosial media' },
  { key: 'instagram', label: 'Instagram', type: 'text', placeholder: '@username', group: 'Kontak & sosial media' },
  { key: 'github', label: 'GitHub', type: 'text', placeholder: 'username', group: 'Kontak & sosial media' },
  { key: 'whatsapp', label: 'WhatsApp', type: 'text', placeholder: '628123456789', group: 'Kontak & sosial media' },
  { key: 'website', label: 'Website', type: 'text', placeholder: 'example.com', group: 'Kontak & sosial media' },

  {
    key: 'theme',
    label: 'Tema tampilan',
    type: 'select',
    group: 'Tampilan',
    options: [
      ['editorial', 'Editorial Craft (Hangat)'],
      ['studio', 'Studio Minimalis (Bersih)'],
      ['blueprint', 'Technical Blueprint (Teknik)'],
    ],
  },
  {
    key: 'mode',
    label: 'Mode warna',
    type: 'select',
    group: 'Tampilan',
    options: [
      ['light', 'Terang'],
      ['dark', 'Gelap'],
      ['auto', 'Otomatis (ikuti perangkat)'],
    ],
  },
  { key: 'accent', label: 'Warna aksen (opsional)', type: 'color', group: 'Tampilan', clearable: true },
];

const handle = (v) => v.trim().replace(/^@/, '');
const isUrl = (v) => /^https?:\/\//i.test(v.trim());

export const LINKS = [
  { key: 'email', label: 'Email', href: (v) => `mailto:${v.trim()}`, text: (v) => v.trim() },
  { key: 'linkedin', label: 'LinkedIn', href: (v) => (isUrl(v) ? v.trim() : `https://www.linkedin.com/in/${handle(v)}`), text: (v) => (isUrl(v) ? 'Profil LinkedIn' : handle(v)) },
  { key: 'instagram', label: 'Instagram', href: (v) => (isUrl(v) ? v.trim() : `https://instagram.com/${handle(v)}`), text: (v) => (isUrl(v) ? 'Profil Instagram' : '@' + handle(v)) },
  { key: 'github', label: 'GitHub', href: (v) => (isUrl(v) ? v.trim() : `https://github.com/${handle(v)}`), text: (v) => (isUrl(v) ? 'Profil GitHub' : handle(v)) },
  { key: 'whatsapp', label: 'WhatsApp', href: (v) => `https://wa.me/${v.replace(/\D/g, '')}`, text: (v) => v.trim() },
  { key: 'website', label: 'Website', href: (v) => (isUrl(v) ? v.trim() : `https://${v.trim()}`), text: (v) => v.trim().replace(/^https?:\/\//i, '') },
];
