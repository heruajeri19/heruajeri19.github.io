/* media.js — foto profil & galeri karya.
   Sumber: (1) upload lewat panel ⚙ (disimpan di localStorage, diperkecil otomatis),
           (2) file statis public/profile.jpg bila ada.
   Tidak ada yang dikirim ke server. */

const KEY = 'portfolio.media.v1';
const empty = () => ({ profile: '', gallery: [] });

export function loadMedia() {
  try {
    const m = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!m) return empty();
    return {
      profile: typeof m.profile === 'string' && m.profile.startsWith('data:image/') ? m.profile : '',
      gallery: Array.isArray(m.gallery) ? m.gallery.filter((x) => typeof x === 'string' && x.startsWith('data:image/')).slice(0, 12) : [],
    };
  } catch {
    return empty();
  }
}

function save(m) {
  try {
    localStorage.setItem(KEY, JSON.stringify(m));
    return true;
  } catch {
    alert('Penyimpanan browser penuh. Hapus beberapa foto lalu coba lagi.');
    return false;
  }
}

async function shrink(file, max = 900, quality = 0.82) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', quality);
}

/* Tampilkan avatar & galeri di halaman */
export function renderMedia(media, staticProfile = '') {
  const avatar = document.querySelector('#avatar');
  const src = media.profile || staticProfile;
  if (avatar) {
    avatar.hidden = !src;
    if (src) avatar.src = src;
  }
  const wrap = document.querySelector('#gallery-wrap');
  const grid = document.querySelector('#gallery');
  if (!wrap || !grid) return;
  wrap.hidden = media.gallery.length === 0;
  grid.replaceChildren(
    ...media.gallery.map((u, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gallery-item';
      b.setAttribute('aria-label', `Perbesar karya ${i + 1}`);
      const im = document.createElement('img');
      im.src = u;
      im.alt = `Karya ${i + 1}`;
      im.loading = 'lazy';
      b.append(im);
      b.addEventListener('click', () => {
        document.querySelector('#lightbox-img').src = u;
        document.querySelector('#lightbox').showModal();
      });
      return b;
    }),
  );
}

export function initMedia({ onChange }) {
  let media = loadMedia();
  const thumbs = document.querySelector('#media-thumbs');
  const lb = document.querySelector('#lightbox');
  document.querySelector('#lightbox-close')?.addEventListener('click', () => lb.close());
  lb?.addEventListener('click', (e) => e.target === lb && lb.close());

  const commit = () => {
    if (save(media)) {
      drawThumbs();
      onChange(media);
    }
  };

  function drawThumbs() {
    thumbs.replaceChildren();
    const add = (u, label, remove) => {
      const w = document.createElement('div');
      w.className = 'thumb';
      const im = document.createElement('img');
      im.src = u;
      im.alt = label;
      const x = document.createElement('button');
      x.type = 'button';
      x.textContent = '×';
      x.setAttribute('aria-label', `Hapus ${label}`);
      x.addEventListener('click', remove);
      w.append(im, x);
      thumbs.append(w);
    };
    if (media.profile) add(media.profile, 'foto profil', () => { media.profile = ''; commit(); });
    media.gallery.forEach((u, i) => add(u, `karya ${i + 1}`, () => { media.gallery.splice(i, 1); commit(); }));
  }

  document.querySelector('#media-profile').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try { media.profile = await shrink(f, 360, 0.85); commit(); } catch { alert('Gambar tidak bisa dibaca.'); }
    e.target.value = '';
  });
  document.querySelector('#media-gallery').addEventListener('change', async (e) => {
    try {
      for (const f of [...e.target.files].slice(0, 12 - media.gallery.length)) media.gallery.push(await shrink(f));
      commit();
    } catch { alert('Salah satu gambar tidak bisa dibaca.'); }
    e.target.value = '';
  });
  document.querySelector('#media-clear').addEventListener('click', () => { media = empty(); commit(); });

  drawThumbs();
  return { get: () => media };
}
