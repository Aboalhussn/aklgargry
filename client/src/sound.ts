// Slap ("راشدي") and small UI sounds synthesised with WebAudio — no audio files needed.
let ac: AudioContext | null = null;
function ctx() {
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ac) ac = new AC();
  if (ac.state === 'suspended') void ac.resume();
  return ac;
}
export function unlockAudio() { ctx(); }
if (typeof window !== 'undefined') ['pointerdown', 'touchstart', 'keydown'].forEach((ev) => window.addEventListener(ev, () => ctx(), { passive: true }));

export function slap(power = 1) {
  const a = ctx(); if (!a) return;
  const t = a.currentTime + 0.01;
  const len = Math.floor(a.sampleRate * 0.2), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = a.createBufferSource(); src.buffer = buf;
  const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2100; bp.Q.value = 0.7;
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1.4 * power, t + 0.003); g.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
  src.connect(bp).connect(g).connect(a.destination); src.start(t);
  const o = a.createOscillator(), og = a.createGain(); o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.13);
  og.gain.setValueAtTime(0.9 * power, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
  o.connect(og).connect(a.destination); o.start(t); o.stop(t + 0.16);
}

export function clang() {
  const a = ctx(); if (!a) return;
  const t = a.currentTime;
  [880, 1320, 1975].forEach((f, i) => {
    const o = a.createOscillator(), g = a.createGain(); o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.25 / (i + 1), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.5);
  });
}

export function chime() {
  const a = ctx(); if (!a) return;
  const t = a.currentTime;
  [660, 990].forEach((f, i) => {
    const o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t + i * 0.09); g.gain.exponentialRampToValueAtTime(0.2, t + i * 0.09 + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 0.35);
    o.connect(g).connect(a.destination); o.start(t + i * 0.09); o.stop(t + i * 0.09 + 0.4);
  });
}

/** swoosh of a card being thrown */
export function whoosh() {
  const a = ctx(); if (!a) return;
  const t = a.currentTime;
  const len = Math.floor(a.sampleRate * 0.45), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / len);
  const src = a.createBufferSource(); src.buffer = buf;
  const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
  bp.frequency.setValueAtTime(400, t); bp.frequency.exponentialRampToValueAtTime(2600, t + 0.4);
  const g = a.createGain(); g.gain.value = 0.35;
  src.connect(bp).connect(g).connect(a.destination); src.start(t);
}
