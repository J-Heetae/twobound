// 물리와 투바운드 규칙. 화면이나 네트워크를 모르는 순수 함수만 있어요.
// 좌표: 림 중심이 (0, 3.05, 0), +z가 코트 안쪽, 단위는 미터.
export const RIM_Y = 3.05, RIM_R = 0.2286, BALL_R = 0.12, BOARD_Z = -0.381;
export const FT = [0, 4.191];
export const RELEASE_Y = 2.1;
const DRAG = 0.0219;   // 농구공 공기저항 (밀도, 단면적, 무게로 계산)
const G = 9.81, DT = 1 / 240, TUBE = 0.012;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const dist = s => Math.hypot(s[0], s[1]);

// 힘 게이지: 누르고 있으면 0에서 1까지 찼다가 다시 내려가요.
export const GAUGE_T = 1.9;
export const gauge = t => { const p = (t / GAUGE_T) % 2; return p <= 1 ? p : 2 - p; };
export const speed = g => 4.3 + 5.8 * g + 2.4 * g * g;   // m/s, 거리와 상관없는 실제 힘
export const PITCH = [32, 74];                     // 위아래 조준 범위(도)
export const swayAmp = (d, t, air) => (0.0025 + 0.0011 * d) * (1 + 0.35 * t) * (air ? 1.4 : 1);

// 점프: 뜬 시간(초)에 따라 던지는 높이와 다리 힘이 달라져요. 꼭대기는 약 0.32초.
const JUMP_V = 3.1;
export const JUMP_T = 2 * JUMP_V / G;
export const lift = t => t > 0 && t < JUMP_T ? JUMP_V * t - G * t * t / 2 : 0;

// 조준과 힘을 초기 속도로 바꿔요. 이 속도와 높이만 상대에게 보내요.
export function launch(spot, { g, yaw, pitch, air = 0 }) {
  const d = dist(spot), th = pitch * Math.PI / 180, v = speed(g), h = v * Math.cos(th);
  const ux = -spot[0] / d, uz = -spot[1] / d, ca = Math.cos(yaw), sa = Math.sin(yaw), up = lift(air);
  // yaw > 0 이면 슈터가 볼 때 오른쪽
  return { y: RELEASE_Y + up, vel: [h * (ux * ca - uz * sa), v * Math.sin(th) + (up ? 0.35 * (JUMP_V - G * air) : 0), h * (uz * ca + ux * sa)] };
}
// 바람이 없을 때 림에 닿는 힘. 연습 모드의 도움 표시에만 써요.
export function idealPower(spot, pitch) {
  const d = dist(spot), th = pitch * Math.PI / 180; let a = 0, b = 1;
  const reach = v => { let x = 0, y = RELEASE_Y, vx = v * Math.cos(th), vy = v * Math.sin(th); while (vy > 0 || y > RIM_Y) { const k = DRAG * Math.sqrt(vx * vx + vy * vy); vx -= k * vx * DT; vy -= (G + k * vy) * DT; x += vx * DT; y += vy * DT; if (y < 0) break; } return y < RIM_Y - .2 ? 0 : x; };
  const far = d + 0.06;            // 앞 림을 피해 살짝 뒤를 노려요
  if (reach(speed(1)) < far) return null;
  for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (reach(speed(m)) < far) a = m; else b = m; }
  return a;
}

// 턴마다 바뀌는 바람(m/s). 방의 씨앗과 순서로 정해져서 두 폰이 똑같아요.
export function windAt(seed, v) {
  let a = (seed + v * 7919) >>> 0;
  const rnd = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const x = rnd() * 2 - 1, z = rnd() * 2 - 1, L = Math.sqrt(x * x + z * z) || 1, p = 0.4 + 4.1 * rnd() * (0.4 + 0.6 * rnd());
  return [Math.round(x / L * p * 100) / 100, Math.round(z / L * p * 100) / 100];
}

// 사칙연산과 sqrt만 써서 두 폰에서 똑같이 계산돼요.
export function simulate(spot, { y: y0, vel }, wind = [0, 0]) {
  let x = spot[0], y = y0, z = spot[1], [vx, vy, vz] = vel;
  const path = [], events = [];
  let rim = false, goal = false, floor = 0, landing = null, end = null, lastRim = -1, lastBoard = -1;
  for (let i = 0; i < 240 * 9; i++) {
    const t = i * DT;
    if (i % 4 === 0) path.push([x, y, z]);
    if (end !== null && t >= end) break;
    const py = y;
    // 공기저항은 바람과의 속도 차이로 생겨요. 오래 떠 있을수록 더 밀려요
    const wx = vx - wind[0], wz = vz - wind[1], k = DRAG * Math.sqrt(wx * wx + vy * vy + wz * wz) * DT;
    vx -= k * wx; vz -= k * wz; vy -= G * DT + k * vy; x += vx * DT; y += vy * DT; z += vz * DT;

    // 백보드 (1.83 x 1.05, 두께 5cm)
    const bx = clamp(x, -0.915, 0.915), by = clamp(y, 2.9, 3.95), bz = clamp(z, BOARD_Z - 0.05, BOARD_Z);
    let nx = x - bx, ny = y - by, nz = z - bz, L = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (L < BALL_R && L > 0) {
      nx /= L; ny /= L; nz /= L;
      x = bx + nx * BALL_R; y = by + ny * BALL_R; z = bz + nz * BALL_R;
      const vn = vx * nx + vy * ny + vz * nz;
      if (vn < 0) {
        vx -= 1.72 * vn * nx; vy -= 1.72 * vn * ny; vz -= 1.72 * vn * nz;
        if (t - lastBoard > 0.1) { events.push({ t, type: 'board', p: -vn }); lastBoard = t; }
      }
    }
    // 림: 공에서 가장 가까운 고리 위의 점과 부딪혀요
    const h = Math.sqrt(x * x + z * z);
    if (!goal && h > 0) {
      const rx = x / h * RIM_R, rz = z / h * RIM_R;
      let ax = x - rx, ay = y - RIM_Y, az = z - rz;
      const D = Math.sqrt(ax * ax + ay * ay + az * az);
      if (D < BALL_R + TUBE && D > 0) {
        ax /= D; ay /= D; az /= D;
        x = rx + ax * (BALL_R + TUBE); y = RIM_Y + ay * (BALL_R + TUBE); z = rz + az * (BALL_R + TUBE);
        const vn = vx * ax + vy * ay + vz * az;
        if (vn < 0) {
          // 살살 맞으면 죽고, 세게 맞으면 멀리 튕겨요
          const e = 1 + clamp(0.4 + 0.085 * (-vn - 2), 0.4, 0.82);
          vx -= e * vn * ax; vy -= e * vn * ay; vz -= e * vn * az;
          rim = true;
          if (t - lastRim > 0.06) events.push({ t, type: 'rim', p: -vn });
          lastRim = t;
        }
      }
    }
    // 골: 림 높이를 위에서 아래로, 고리 안쪽으로 통과
    if (!goal && floor === 0 && py >= RIM_Y && y < RIM_Y && x * x + z * z < RIM_R * RIM_R) {
      goal = true; events.push({ t, type: 'goal', p: 1 });
      vx *= 0.25; vz *= 0.25; vy *= 0.55; end = t + 1.5;
    }
    // 바닥
    if (y < BALL_R && vy < 0) {
      y = BALL_R; const p = -vy; vy = -0.78 * vy; vx *= 0.9; vz *= 0.9; floor++;
      events.push({ t, type: 'floor', p, n: floor, x, z });
      if (!goal && rim && floor === 2) { landing = [x, z]; end = t + 0.9; }
      if (!goal && !rim && floor === 1) end = t + 0.9;
    }
  }
  const type = goal ? 'goal' : rim ? 'rim' : 'air';
  return { type, path, events, spot: type === 'rim' ? toSpot(landing || [x, z]) : FT.slice() };
}

// 두 번째 바운드 위치를 던질 수 있는 자리로. 코트 밖, 골대 뒤, 골대 바로 밑만 옮겨요.
export function toSpot([x, z]) {
  x = clamp(x, -7.2, 7.2); z = clamp(z, 0.2, 11.5);
  const d = Math.sqrt(x * x + z * z);
  if (d < 1.3) { const k = 1.3 / d; x *= k; z *= k; }
  return [Math.round(x * 1000) / 1000, Math.round(z * 1000) / 1000];
}

export const newGame = (players, opts, first, v = 1, game = 1) =>
  ({ v, game, players, opts, first, turn: first, score: players.map(() => 0), spot: FT.slice(), wind: windAt(opts.seed, v), ft: true, streak: 0, winner: -1, shot: null });

export function applyShot(s, l) {
  const r = simulate(s.spot, l, s.wind), n = s.players.length, me = s.turn;
  const next = { ...s, v: s.v + 1, score: s.score.slice(), spot: r.spot, wind: windAt(s.opts.seed, s.v + 1), shot: { from: s.spot, y: l.y, vel: l.vel, wind: s.wind, by: me, type: r.type, pts: 0 } };
  if (r.type === 'goal') {
    next.shot.pts = s.ft ? 1 : s.opts.reb;
    next.score[me] += next.shot.pts; next.ft = true; next.streak = s.streak + 1;
    if (next.score[me] >= s.opts.target) next.winner = me;
  } else {
    next.turn = (me + 1) % n; next.streak = 0; next.ft = r.type === 'air';
  }
  return next;
}
// 진 사람이 먼저. 둘이 동시에 눌러도 같은 결과가 나와요.
export const rematch = s => newGame(s.players, s.opts, (s.winner + 1) % s.players.length, s.v + 1, s.game + 1);

// 네트워크로 온 상태는 모양을 확인하고 받아요.
export function cleanState(s) {
  const num = (v, a, b) => { if (typeof v !== 'number' || !(v >= a && v <= b)) throw 0; return v; };
  const pt = p => [num(p[0], -20, 20), num(p[1], -20, 20)];
  try {
    if (s.players.length !== 2) throw 0;
    const o = {
      v: num(s.v, 1, 1e6), game: num(s.game, 1, 1e5), first: num(s.first, 0, 1), turn: num(s.turn, 0, 1),
      players: s.players.map(p => ({ id: String(p.id).slice(0, 24), name: String(p.name).slice(0, 8) })),
      opts: { target: num(s.opts.target, 1, 99), reb: num(s.opts.reb, 1, 3), seed: num(s.opts.seed, 0, 4294967295) },
      score: [num(s.score[0], 0, 200), num(s.score[1], 0, 200)], spot: pt(s.spot), wind: pt(s.wind), ft: !!s.ft,
      streak: num(s.streak, 0, 200), winner: num(s.winner, -1, 1), shot: null,
    };
    if (s.shot) o.shot = {
      from: pt(s.shot.from), y: num(s.shot.y, 1, 4), wind: pt(s.shot.wind), vel: [0, 1, 2].map(i => num(s.shot.vel[i], -40, 40)), by: num(s.shot.by, 0, 1),
      type: ['goal', 'rim', 'air'].includes(s.shot.type) ? s.shot.type : 'air', pts: num(s.shot.pts, 0, 3),
    };
    return o;
  } catch { return null; }
}
