/* lofi-audio.js — Musik ambient lo-fi lembut (Web Audio API, tanpa file eksternal) */

export function createLofiAudio() {
  let ctx = null;
  let master = null;
  let noiseNode = null;
  let timer = null;
  let playing = false;
  let step = 0;

  // Progresi akor Lo-Fi hangat: Fmaj7 -> Em7 -> Dm9 -> Cmaj7 (Hz)
  const CHORDS = [
    [174.61, 220.0, 261.63, 329.63, 392.0],
    [164.81, 196.0, 246.94, 293.66, 392.0],
    [146.83, 174.61, 220.0, 261.63, 329.63],
    [130.81, 164.81, 196.0, 246.94, 329.63],
  ];

  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.0001;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1150;
    filter.Q.value = 0.7;

    master.connect(filter);
    filter.connect(ctx.destination);

    // Vinyl warmth lembut
    const bufLen = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.012 + (Math.random() > 0.9994 ? (Math.random() * 2 - 1) * 0.14 : 0);
    }
    noiseNode = ctx.createBufferSource();
    noiseNode.buffer = buf;
    noiseNode.loop = true;
    const nGain = ctx.createGain();
    nGain.gain.value = 0.35;
    noiseNode.connect(nGain);
    nGain.connect(master);
    noiseNode.start();
  }

  function playChord() {
    if (!playing || !ctx) return;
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

  return {
    isPlaying: () => playing,
    toggle() {
      init();
      if (ctx.state === 'suspended') ctx.resume();
      playing = !playing;
      const now = ctx.currentTime;
      if (playing) {
        master.gain.cancelScheduledValues(now);
        master.gain.setTargetAtTime(0.28, now, 0.35);
        playChord();
        timer = setInterval(playChord, 3200);
      } else {
        clearInterval(timer);
        timer = null;
        master.gain.cancelScheduledValues(now);
        master.gain.setTargetAtTime(0.0001, now, 0.2);
      }
      return playing;
    },
  };
}
