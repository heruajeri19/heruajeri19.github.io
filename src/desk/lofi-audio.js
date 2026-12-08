/* lofi-audio.js — Musik ambient lo-fi + tactile SFX (hover, click, whoosh, disc-insert) */

export function createLofiAudio() {
  let ctx = null;
  let master = null;
  let sfxGain = null;
  let timer = null;
  let musicOn = false;
  let sfxEnabled = true;
  let step = 0;

  const CHORDS = [
    [174.61, 220.0, 261.63, 329.63, 392.0],
    [164.81, 196.0, 246.94, 293.66, 392.0],
    [146.83, 174.61, 220.0, 261.63, 329.63],
    [130.81, 164.81, 196.0, 246.94, 329.63],
  ];

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();

      // Master musik Lo-Fi
      master = ctx.createGain();
      master.gain.value = 0.0001;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1150;
      master.connect(filter);
      filter.connect(ctx.destination);

      // Master SFX (hangat & lembut, tidak mengagetkan)
      sfxGain = ctx.createGain();
      sfxGain.gain.value = 0.22;
      sfxGain.connect(ctx.destination);

      // Vinyl warmth halus
      const bufLen = ctx.sampleRate * 3;
      const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.01 + (Math.random() > 0.9994 ? (Math.random() * 2 - 1) * 0.12 : 0);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;
      const nGain = ctx.createGain();
      nGain.gain.value = 0.32;
      noise.connect(nGain);
      nGain.connect(master);
      noise.start();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function playChord() {
    if (!musicOn || !ctx) return;
    const now = ctx.currentTime;
    const notes = CHORDS[step % CHORDS.length];
    step++;
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = (Math.random() - 0.5) * 6;
      const t0 = now + i * 0.055;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(i === 0 ? 0.12 : 0.065, t0 + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 3.4);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + 3.5);
    });
  }

  // Unlock AudioContext diam-diam pada klik pertama agar hover SFX langsung responsif
  const unlock = () => ensureCtx();
  addEventListener('pointerdown', unlock, { once: true, passive: true });

  return {
    isPlaying: () => musicOn,
    setSfxEnabled: (v) => { sfxEnabled = !!v; },
    toggle() {
      const c = ensureCtx();
      if (!c) return false;
      musicOn = !musicOn;
      const now = c.currentTime;
      if (musicOn) {
        master.gain.cancelScheduledValues(now);
        master.gain.setTargetAtTime(0.26, now, 0.35);
        playChord();
        timer = setInterval(playChord, 3200);
      } else {
        clearInterval(timer);
        timer = null;
        master.gain.cancelScheduledValues(now);
        master.gain.setTargetAtTime(0.0001, now, 0.2);
      }
      return musicOn;
    },

    /* SFX halus saat mouse hover ke objek 3D atau tombol */
    playHover() {
      if (!sfxEnabled || !ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.045);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
      osc.connect(g);
      g.connect(sfxGain);
      osc.start(now);
      osc.stop(now + 0.07);
    },

    /* SFX klik taktil kayu hangat */
    playClick() {
      if (!sfxEnabled) return;
      const c = ensureCtx();
      if (!c || c.state !== 'running') return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.06);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.2, now + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      osc.connect(g);
      g.connect(sfxGain);
      osc.start(now);
      osc.stop(now + 0.085);
    },

    /* SFX mekanis halus saat disc masuk ke drive player */
    playDiscInsert() {
      if (!sfxEnabled) return;
      const c = ensureCtx();
      if (!c || c.state !== 'running') return;
      const now = c.currentTime;
      // 1. Suara motor spin-up halus
      const motor = c.createOscillator();
      const mg = c.createGain();
      motor.type = 'sine';
      motor.frequency.setValueAtTime(110, now);
      motor.frequency.exponentialRampToValueAtTime(340, now + 0.55);
      mg.gain.setValueAtTime(0.0001, now);
      mg.gain.linearRampToValueAtTime(0.12, now + 0.15);
      mg.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
      motor.connect(mg);
      mg.connect(sfxGain);
      motor.start(now);
      motor.stop(now + 0.68);
      // 2. Bunyi klik "latch" konfirmasi disc terkunci
      const latch = c.createOscillator();
      const lg = c.createGain();
      latch.type = 'triangle';
      latch.frequency.setValueAtTime(520, now + 0.48);
      latch.frequency.exponentialRampToValueAtTime(780, now + 0.56);
      lg.gain.setValueAtTime(0.0001, now + 0.48);
      lg.gain.linearRampToValueAtTime(0.18, now + 0.5);
      lg.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
      latch.connect(lg);
      lg.connect(sfxGain);
      latch.start(now + 0.48);
      latch.stop(now + 0.64);
    },
  };
}
