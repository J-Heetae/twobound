// 잔디코트의 규칙과 물리. 화면이나 통신을 모르는 순수한 함수만 있어요.
// 좌표는 각자 자기 쪽이 +z, 오른쪽이 +x 예요. 상대에게 받은 값은 x와 z를 뒤집어서 써요.
export const W = 4.115, L = 11.885, BOX = 6.4, NET = 0.95, R = 0.04;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const G = 9.8;
// 처음 튈 때: 앞으로 남는 속도, 위로 남는 속도, 튀어 오르는 최고 높이(m)
const BOUNCE = { drive: [0.72, 0.62, 1.35], lob: [0.5, 0.7, 2.1], drop: [0.38, 0.55, 0.6], smash: [0.74, 0.8, 1.9], serve: [0.74, 0.75, 1.3] };

/* ---------- 공이 지나갈 길 ----------
   한 번 친 공의 길은 다음에 누가 칠 때까지 이미 정해져 있어요. 그래서 두 폰은 친 순간의 값만 주고받아요. */
export function path(h) {
  const [bk, bu, top] = BOUNCE[h.k], segs = [], out = { segs, net: false, tn: 0, b1: null, b2: null };
  let p = h.p.slice(), v = h.v.slice(), g = h.g, t = 0, bounces = 0;
  for (let i = 0; i < 7; i++) {
    const fall = (v[1] + Math.sqrt(Math.max(0, v[1] * v[1] + 2 * g * (p[1] - R)))) / g;
    segs.push({ t, p, v, g });
    const cross = v[2] ? -p[2] / v[2] : -1;
    if (!out.net && cross > 1e-6 && cross < fall && p[1] + v[1] * cross - g * cross * cross / 2 < NET) {
      out.net = true; out.tn = t + cross;
      p = [p[0] + v[0] * cross, Math.max(R, p[1] + v[1] * cross - g * cross * cross / 2), -Math.sign(v[2]) * 0.06];
      v = [v[0] * 0.08, 0, -v[2] * 0.05]; g = G; t += cross; continue;
    }
    t += fall; bounces++;
    p = [p[0] + v[0] * fall, R, p[2] + v[2] * fall];
    const b = { t, x: p[0], z: p[2] };
    if (bounces === 1) out.b1 = b; else if (bounces === 2) out.b2 = b;
    const keep = bounces === 1 ? bk : 0.7, up = g * fall - v[1];
    v = [v[0] * keep, bounces === 1 ? Math.min(up * bu, Math.sqrt(2 * G * top)) : up * 0.6, v[2] * keep]; g = G;
  }
  return out;
}
export function at(path, t) {
  let s = path.segs[0];
  for (const q of path.segs) if (q.t <= t) s = q;
  const d = Math.min(t - s.t, 3);
  return { x: s.p[0] + s.v[0] * d, y: Math.max(R, s.p[1] + s.v[1] * d - s.g * d * d / 2), z: s.p[2] + s.v[2] * d, vy: s.v[1] - s.g * d, vz: s.v[2] };
}
// 원하는 자리에 떨어지게 띄워요. 네트에 걸릴 것 같으면 조금 더 높고 느리게 바꿔요.
function solve(p, tx, tz, T, g, clear) {
  for (let i = 0; i < 60; i++, T += 0.03) {
    const v = [(tx - p[0]) / T, (R - p[1] + g * T * T / 2) / T, (tz - p[2]) / T], c = -p[2] / v[2];
    if (clear == null || p[1] + v[1] * c - g * c * c / 2 > NET + clear) return v;
  }
  return [(tx - p[0]) / T, (R - p[1] + g * T * T / 2) / T, (tz - p[2]) / T];
}

/* ---------- 치기 ---------- */
export const TIMING = { perfect: [-0.17, 0.035], good: [-0.36, 0.085], weak: [-0.75, 0.15] };
export const grade = e => (e >= TIMING.perfect[0] && e <= TIMING.perfect[1] ? 2 : e >= TIMING.good[0] && e <= TIMING.good[1] ? 1 : 0);
// kind: drive(위로 밀기) lob(톡) drop(아래로 밀기). err: 이상적인 순간보다 빠르면 음수, 늦으면 양수.
// heat: 랠리가 길어질수록 공이 빨라져서 언젠가는 끝나요.
export function stroke(p, kind, aim, pow, err, far, heat = 0, rnd = Math.random) {
  let q = grade(err); if (far && q) q--;
  const late = err > 0, dist = z => Math.hypot(p[2] - z, 3), wob = () => (q ? 0 : (rnd() - 0.5) * 2.4);
  aim = clamp(aim, -1.25, 1.25);
  if (kind === 'lob') {
    const top = q === 2 ? 6.4 : q ? 7.2 : 6, T = (Math.sqrt(2 * G * (top - p[1])) + Math.sqrt(2 * G * top)) / G;
    return { p, v: solve(p, aim * 3.4 + wob(), -(q === 2 ? 10.7 : q ? 9.6 : 7.4), T, G, 0.5), g: G, k: 'lob', q };
  }
  if (kind === 'drop') {
    const tz = -(q === 2 ? 2.2 : q ? 3.2 : 4.8);
    return { p, v: solve(p, aim * 3.5 + wob(), tz, dist(tz) / 14, G, q === 2 ? 0.2 : 0.45), g: G, k: 'drop', q };
  }
  if (p[1] > 1.9) {
    const tz = -(7.6 + 1.6 * pow);
    return { p, v: solve(p, aim * 4 + wob(), tz, dist(tz) / ((q === 2 ? 36 : q ? 31 : 24) * (1 + heat)), G, 0.1), g: G, k: 'smash', q };
  }
  const tz = -(q ? 9.2 + 1.5 * pow : late ? 11.2 : 7.4) - (q ? 0 : wob() * 0.5);
  const sp = (q === 2 ? 29 : q ? 23.5 : 17) * (0.88 + 0.12 * pow) * (p[1] < 0.3 ? 0.86 : 1) * (1 + heat);
  return { p, v: solve(p, aim * 4 + wob() + (q ? 0 : (late ? 1 : -1) * 0.5 * Math.sign(aim || 1)), tz, dist(tz) / sp, 17, 0.22), g: 17, k: 'drive', q };
}
export const TOSS = { v: 5.5, y: 1.25, top: 0.561, end: 1.02 };
export const tossY = t => TOSS.y + TOSS.v * t - 4.9 * t * t;
export const serveGrade = t => { const d = Math.abs(t - TOSS.top); return d < 0.075 ? 2 : d < 0.18 ? 1 : d < 0.32 ? 0 : -1; };
export function serve(x, z, side, aim, tossT) {
  const q = serveGrade(tossT), p = [x + 0.25, clamp(tossY(tossT) + 0.15, 1.2, 2.95), z - 0.35];
  const tx = -side * (W / 2) + clamp(aim, -1.25, 1.25) * 2.15, tz = -5.7;
  if (q < 0) return { p, v: solve(p, tx, -0.5, 0.75, G, null), g: G, k: 'serve', q: 0 };
  return { p, v: solve(p, tx, tz, 18 / [19, 25, 30][q], 14, 0.12), g: 14, k: 'serve', q };
}
export const kmh = h => Math.round(Math.hypot(...h.v) * 3.6 * 1.25);

/* ---------- 점수 ---------- */
export const newMatch = (to, sv = 0, r = 1) => ({ r, sv, sec: 0, pt: [0, 0], gm: [0, 0], to, over: -1, last: null });
export const sideOf = S => ((S.pt[0] + S.pt[1]) % 2 ? -1 : 1);
export function award(S, win, why) {
  const n = { ...S, r: S.r + 1, sec: 0, pt: S.pt.slice(), gm: S.gm.slice(), last: { win, why, game: false } };
  n.pt[win]++;
  if (n.pt[win] >= 4 && n.pt[win] - n.pt[1 - win] >= 2) {
    n.gm[win]++; n.pt = [0, 0]; n.sv = 1 - S.sv; n.last.game = true;
    if (n.gm[win] >= S.to) n.over = win;
  } else if (n.pt[0] >= 4 && n.pt[0] === n.pt[1]) n.pt = [3, 3];
  return n;
}
export const fault = (S, why) => (S.sec ? award(S, 1 - S.sv, 'double') : { ...S, r: S.r + 1, sec: 1, last: { win: -1, why, game: false } });
export const label = (S, i) => { const a = S.pt[i], b = S.pt[1 - i]; return a > 3 ? 'A' : a === 3 && b > 3 ? '40' : ['0', '15', '30', '40'][a]; };
