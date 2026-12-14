// Prism Orchard — tiny WebAudio synth: no audio files, every sound is generated.
let ctx = null;
function ensureAudio() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; } }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type, gain, slideTo) {
  const ac = ensureAudio(); if (!ac) return;
  const osc = ac.createOscillator(), g = ac.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
  g.gain.setValueAtTime(gain, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(); osc.stop(ac.currentTime + dur);
}
export const sfx = {
  select() { tone(660, 0.07, 'sine', 0.05); },
  move() { tone(330, 0.09, 'triangle', 0.04, 440); },
  hit() { tone(180, 0.14, 'square', 0.06, 90); },
  crit() { tone(880, 0.2, 'square', 0.07, 220); },
  miss() { tone(520, 0.12, 'sine', 0.04, 300); },
  heal() { tone(523, 0.25, 'sine', 0.05, 784); },
  death() { tone(240, 0.4, 'sawtooth', 0.05, 60); },
  bell() { tone(1046, 0.7, 'sine', 0.07); setTimeout(() => tone(1568, 0.7, 'sine', 0.05), 120); },
  victory() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.07), i * 140)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.07), i * 170)); },
};
