/* phone.js — Preview HP: menampilkan situs ini di dalam bingkai ponsel (iframe ?embed=1).
   Karena lebar iframe = lebar HP, media query mobile berlaku persis seperti di perangkat asli.
   Tema/pengaturan ikut tersinkron lewat localStorage (event "storage"). */

export function initPhonePreview({ onOpen, onClose }) {
  const overlay = document.querySelector('#phone');
  const btn = document.querySelector('#phone-btn');
  if (!overlay || !btn) return;
  const stage = document.querySelector('#phone-stage');
  const frame = document.querySelector('#phone-frame');
  const iframe = document.querySelector('#phone-iframe');
  const select = document.querySelector('#phone-device');
  let landscape = false;

  const size = () => {
    const [w, h] = select.value.split('x').map(Number);
    return landscape ? [h, w] : [w, h];
  };

  function layout() {
    const [w, h] = size();
    const bezel = 14;
    const fw = w + bezel * 2;
    const fh = h + bezel * 2;
    const scale = Math.min(1, (stage.clientWidth - 16) / fw, (stage.clientHeight - 8) / fh);
    iframe.style.width = w + 'px';
    iframe.style.height = h + 'px';
    frame.style.width = fw + 'px';
    frame.style.height = fh + 'px';
    frame.style.transform = `scale(${scale})`;
    frame.classList.toggle('is-landscape', landscape);
    // ruang layout mengikuti ukuran setelah di-scale supaya tetap di tengah
    frame.style.marginBlock = `${(fh * scale - fh) / 2}px`;
    frame.style.marginInline = `${(fw * scale - fw) / 2}px`;
  }

  const load = () => {
    const url = new URL(location.href);
    url.search = '?embed=1';
    url.hash = '';
    iframe.src = url.toString();
  };

  function open() {
    overlay.hidden = false;
    requestAnimationFrame(() => {
      overlay.classList.add('is-open');
      layout();
    });
    load();
    onOpen?.();
    document.querySelector('#phone-close').focus({ preventScroll: true });
  }

  function close() {
    overlay.classList.remove('is-open');
    iframe.src = 'about:blank'; // lepas konteks WebGL milik iframe
    setTimeout(() => (overlay.hidden = true), 300);
    onClose?.();
    btn.focus({ preventScroll: true });
  }

  btn.addEventListener('click', open);
  document.querySelector('#phone-close').addEventListener('click', close);
  document.querySelector('#phone-reload').addEventListener('click', load);
  document.querySelector('#phone-rotate').addEventListener('click', () => {
    landscape = !landscape;
    layout();
  });
  select.addEventListener('change', () => {
    landscape = false;
    layout();
    load();
  });
  addEventListener('resize', () => !overlay.hidden && layout());
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !overlay.hidden) close();
  });
}
