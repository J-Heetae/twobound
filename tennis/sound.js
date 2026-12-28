// 소리는 파일 없이 바로 만들어요.
let ac = null, out = null, noise = null; export const sound = { on: true };
export function wake() {
  if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C(); out = ac.createGain(); out.gain.value = 0.7; out.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  if (ac.state !== 'running') ac.resume().catch(() => {});
}
function hiss(freq, q, vol, a, d, type = 'bandpass') {
  if (!ac || !sound.on) return; const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noise; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + a + d + 0.05);
}
function tone(f0, f1, vol, d, type = 'sine', at = 0) {
  if (!ac || !sound.on) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.02);
}
export const play = {
  hit(q, mine) { const v = mine ? 1 : 0.55; tone(q === 2 ? 420 : 320, q === 2 ? 170 : 130, 0.7 * v, 0.11, 'triangle'); hiss(q === 2 ? 1900 : 1200, 1.2, 0.6 * v, 0.002, 0.07); },
  bounce() { tone(190, 80, 0.3, 0.09); hiss(500, 1, 0.12, 0.002, 0.05); },
  net() { hiss(300, 0.8, 0.5, 0.01, 0.22); }, whiff() { hiss(900, 0.8, 0.16, 0.06, 0.12); },
  clap(big) { hiss(1500, 0.5, big ? 0.32 : 0.14, 0.15, big ? 2.2 : 1.1); }, aww() { hiss(420, 1.5, 0.22, 0.12, 0.7); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 0.3, 'triangle', i * 0.13)); play.clap(true); },
  tap() { tone(600, 500, 0.12, 0.05); },
};
