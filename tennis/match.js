// 한 사람 몫의 경기. 내 움직임과 내 타구는 내가 정하고, 상대 것은 받아서 그대로 따라 해요.
// 공을 받을 차례인 쪽이 그 랠리의 끝(아웃, 네트, 두 번 튀김)을 정하므로 두 폰의 판정이 갈리지 않아요.
import { path, at, stroke, serve, grade, serveGrade, award, fault, sideOf, newMatch, clamp, TIMING, TOSS, W, L, BOX, R } from './rules.js';

const r3 = v => Math.round(v * 1000) / 1000, fin = (v, a, b) => (Number.isFinite(v) ? clamp(v, a, b) : 0);
export const RUN = 5.7, ASSIST = 3.5, BACK = 3.2;
const step = (o, tx, tz, sp, dt) => { const dx = tx - o.x, dz = tz - o.z, d = Math.hypot(dx, dz), m = Math.min(d, sp * dt); if (d > 1e-4) { o.x += dx / d * m; o.z += dz / d * m; } return d > 0.05; };

export class Match {
  constructor(role, on = () => {}) {
    this.role = role; this.on = on; this.S = null; this.time = 0;
    this.me = { x: 0, z: 12.4, vx: 0, vz: 0, sw: null, swn: 0 };
    this.op = { x: 0, z: -12.4, vx: 0, vz: 0, nx: 0, nz: -12.4, sw: null, swn: 0, toss: -1 };
    this.lag = 0; this.clear();
  }
  clear() { this.n = 0; this.ball = null; this.toss = -1; this.arm = null; this.lastHit = null; this.cool = 0; this.pause = 0; }
  start(to, sv) { this.set(newMatch(to, sv, this.S ? this.S.r + 1 : 1)); }
  // 상대가 새로고침하고 돌아오면 점수는 그대로 두고 그 포인트만 다시 해요
  redo() { if (this.S && this.S.over < 0) this.set({ ...this.S, r: this.S.r + 1, last: null }); }
  set(S) {
    const old = this.ball; this.clear(); this.S = S; this.op.toss = -1;
    if (old && S.last) { this.ball = old; old.dead = true; }
    this.pause = S.last ? (S.last.game ? 2.6 : 1.7) : 1;
    this.on('state', S);
  }
  get serving() { return this.S && this.S.sv === this.role; }
  get ready() { return this.S && this.S.over < 0 && this.pause <= 0 && !this.n; }
  get incoming() { return !!this.ball && !this.ball.dead && !this.ball.mine; }

  /* ---------- 내 조작 ---------- */
  press() { if (this.ready && this.serving && this.toss < 0) { this.toss = 0; this.on('toss'); return true; } return false; }
  swing(kind, aim, pow) {
    if (this.toss >= 0) {
      const h = serve(this.me.x, this.me.z, sideOf(this.S), aim, this.toss);
      this.toss = -1; this.shoot(h, 'serve', 1); return true;
    }
    if (!this.incoming || this.cool > 0 || this.arm) return false;
    this.arm = { kind, aim, pow, t: this.time }; return true;
  }
  shoot(h, kind, side) {
    h.p = h.p.map(r3); h.v = h.v.map(r3); h.r = this.S.r; h.n = ++this.n; h.side = side;
    this.lastHit = h; this.arm = null; this.me.sw = { t: 0, kind, side }; this.me.swn++;
    const pa = path(h), D = (pa.b1 ? pa.b1.t : pa.tn) + 0.3;
    // 상대의 타구가 돌아오는 데 걸리는 시간만큼 공을 살짝 느리게 보여 줘서 끊김을 감춰요
    this.ball = { h, path: pa, t: 0, mine: true, rate: D / (D + clamp(this.lag, 0, 0.7)), off: [0, 0, 0] };
    this.on('hit', h, true);
  }
  // 공을 치기에 딱 좋은 순간까지 남은 시간
  untilContact() {
    const b = this.ball; if (!this.incoming || b.path.net) return null;
    for (let t = b.t - 0.3; t < b.t + 3; t += 0.012) { const q = at(b.path, Math.max(0, t)); if (q.z >= this.me.z - 0.4 && q.y < 2.45 && t >= 0) return t - b.t; }
    return null;
  }
  // 이번 공을 치러 가면 좋은 자리
  spot() {
    const b = this.ball; if (!this.incoming || b.path.net || !b.path.b1) return null;
    const p = b.path, t = p.b1.t + clamp((p.b2 ? p.b2.t - p.b1.t : 0.6) * 0.62, 0.25, 0.75), q = at(p, t);
    const s = q.x >= this.me.x - 0.15 ? 1 : -1;
    return { x: q.x - s * 0.7, z: clamp(q.z + 0.4, 1, 17), t: t - b.t };
  }
  canHit() {
    const b = this.ball, m = this.me; if (!this.incoming) return null;
    if (this.n === 1 && b.t < b.path.b1?.t) return null; // 서브는 튄 다음에만
    const q = at(b.path, b.t), dx = q.x - m.x, dz = q.z - m.z;
    if (q.z < 0.15 || Math.abs(dx) > 1.55 || q.y > 2.75) return null;
    const dying = b.t > (b.path.b1?.t ?? 99) && q.vy < 0 && q.y < 0.9 && dz > -1.35;
    return (dz >= -0.45 || dying) && dz < 2.1 ? { q, dx } : null;
  }

  tick(dt, inp = { mx: 0, mz: 0 }) {
    this.time += dt; if (this.pause > 0) this.pause -= dt; if (this.cool > 0) this.cool -= dt;
    if (!this.S) return;
    this.move(dt, inp);
    const o = this.op;
    o.nx += o.vx * dt; o.nz += o.vz * dt; const k = 1 - Math.exp(-13 * dt); o.x += (o.nx - o.x) * k; o.z += (o.nz - o.z) * k;
    if (o.toss >= 0) { o.toss += dt; if (o.toss > TOSS.end + 0.1) o.toss = -1; }
    for (const p of [this.me, o]) if (p.sw && (p.sw.t += dt) > 0.6) p.sw = null;
    if (this.toss >= 0 && (this.toss += dt) > TOSS.end) { this.toss = -1; this.on('catch'); }
    const b = this.ball; if (!b) return;
    const was = b.t; b.t += dt * b.rate;
    for (const h of [b.path.b1, b.path.b2]) if (h && was < h.t && b.t >= h.t) this.on('bounce', h);
    if (b.path.net && was < b.path.tn && b.t >= b.path.tn) this.on('net');
    const f = Math.exp(-12 * dt); b.off = b.off.map(v => v * f);
    if (b.dead || b.mine) return;
    if (b.open == null) { const q = at(b.path, b.t); if (q.z >= this.me.z - 0.4 && q.y < 2.45) b.open = this.time; }
    if (this.arm) {
      const c = this.canHit(), early = this.arm.t - this.time;
      if (c) {
        // 공이 치기 좋은 자리에 들어온 때(open)보다 먼저 휘둘렀으면 음수, 늦었으면 양수
        const err = b.open == null ? early : this.arm.t - b.open;
        if (err <= TIMING.weak[1]) {
          const h = stroke([c.q.x, Math.max(0.12, c.q.y), c.q.z], this.arm.kind, this.arm.aim, this.arm.pow, err, Math.abs(c.dx) > 1.1, Math.min(this.n, 28) * 0.016);
          h.err = r3(err); this.shoot(h, h.k, c.dx >= 0 ? 1 : -1); return;
        }
      }
      if (early < TIMING.weak[0]) { this.me.sw = { t: 0, kind: 'drive', side: 1 }; this.me.swn++; this.arm = null; this.cool = 0.25; this.on('whiff'); }
    }
    this.judge();
  }
  move(dt, inp) {
    const m = this.me, S = this.S, ox = m.x, oz = m.z, side = sideOf(S);
    if (!this.n || (this.ball && this.ball.dead)) {
      const home = this.serving ? [side * 1.1, 12.05] : [side * 3.0, 12.7];
      if (this.pause > 0 || this.toss >= 0) { if (this.toss < 0) step(m, home[0], home[1], 7, dt); }
      else if (inp.mx || inp.mz) {
        m.x += inp.mx * RUN * 0.6 * dt; if (!this.serving) m.z += inp.mz * RUN * 0.6 * dt;
        m.x = this.serving ? side * clamp(m.x * side, 0.3, W - 0.2) : clamp(m.x, -5, 5); m.z = this.serving ? 12.05 : clamp(m.z, 7, 15);
      } else if (this.serving) step(m, clamp(m.x * side, 0.3, W - 0.2) * side, home[1], 7, dt);
    } else if (inp.mx || inp.mz) { m.x += inp.mx * RUN * dt; m.z += inp.mz * RUN * dt; }
    else if (this.incoming) { const s = this.spot(); if (s) step(m, s.x, s.z, ASSIST, dt); }
    else step(m, 0, m.z < 7 ? 4 : 12.3, BACK, dt);
    m.x = clamp(m.x, -7.4, 7.4); m.z = clamp(m.z, 0.9, 17);
    m.vx = (m.x - ox) / dt; m.vz = (m.z - oz) / dt;
  }
  judge() {
    const b = this.ball, p = b.path, first = this.n === 1, him = 1 - this.role;
    const lose = why => this.set(first ? fault(this.S, why) : award(this.S, this.role, why));
    if (p.net) { if (b.t > p.tn + 0.55) lose('net'); return; }
    if (b.t < p.b1.t) return;
    if (!b.ok) {
      // 받는 쪽 좌표예요. 서브는 내 오른쪽(듀스) 또는 왼쪽 박스 안이어야 해요
      const { x, z } = p.b1, e = R + 0.02, s = sideOf(this.S);
      const good = first ? z <= BOX + e && z > 0 && x * s >= -e && x * s <= W + e : Math.abs(x) <= W + e && z <= L + e && z > 0;
      if (!good) return lose('out');
      b.ok = true;
    }
    if (b.t >= p.b2.t) this.set(award(this.S, him, first ? 'ace' : 'winner'));
  }

  /* ---------- 주고받기: 늘 지금 상태 전체를 보내므로 몇 개 잃어버려도 괜찮아요 ---------- */
  pack() {
    const m = this.me;
    return { S: this.S, h: this.lastHit, to: this.toss >= 0 ? 1 : 0, p: [m.x, m.z, m.vx, m.vz].map(r3), w: m.swn };
  }
  apply(m) {
    const o = this.op, v = Array.isArray(m.p) ? m.p : [];
    o.nx = -fin(v[0], -8, 8); o.nz = -fin(v[1], 0, 18); o.vx = -fin(v[2], -8, 8); o.vz = -fin(v[3], -8, 8);
    const S = m.S && cleanState(m.S); if (S && (!this.S || S.r > this.S.r)) this.set(S);
    if (!this.S) return;
    if (m.to && o.toss < 0 && !this.n) { o.toss = 0; } else if (!m.to && !m.h) o.toss = -1;
    if (o.swn !== m.w) { if (o.swn !== undefined && !m.h) o.sw = { t: 0, kind: 'drive', side: 1 }; o.swn = m.w; }
    const h = m.h; if (!h || h.r !== this.S.r || !(h.n > this.n) || !Array.isArray(h.p) || !Array.isArray(h.v)) return;
    const c = { r: h.r, n: h.n | 0, q: h.q | 0, k: ['drive', 'lob', 'drop', 'smash', 'serve'].includes(h.k) ? h.k : 'drive', err: fin(h.err, -1, 1),
      p: [-fin(h.p[0], -9, 9), fin(h.p[1], 0.05, 4), -fin(h.p[2], 0.1, 19)], v: [-fin(h.v[0], -40, 40), fin(h.v[1], -40, 40), -Math.min(-1, fin(h.v[2], -70, 70))],
      g: fin(h.g, 5, 25) || 9.8 };
    const old = this.ball && !this.ball.dead ? this.where() : null;
    this.n = c.n; this.lastHit = null; this.arm = null; this.cool = 0; o.toss = -1;
    o.sw = { t: 0, kind: c.k, side: h.side < 0 ? -1 : 1 };
    this.ball = { h: c, path: path(c), t: 0, mine: false, rate: 1, off: old ? [old.x - c.p[0], old.y - c.p[1], old.z - c.p[2]] : [0, 0, 0] };
    this.on('hit', c, false);
  }
  where() { const b = this.ball; if (!b) return null; const q = at(b.path, b.t); return { x: q.x + b.off[0], y: Math.max(R, q.y + b.off[1]), z: q.z + b.off[2] }; }
}
function cleanState(s) {
  const two = a => Array.isArray(a) && a.length === 2 && a.every(v => Number.isInteger(v) && v >= 0 && v < 99);
  if (!Number.isInteger(s.r) || !two(s.pt) || !two(s.gm) || ![0, 1].includes(s.sv)) return null;
  const l = s.last;
  return { r: s.r, sv: s.sv, sec: s.sec ? 1 : 0, pt: s.pt.slice(), gm: s.gm.slice(), to: clamp(s.to | 0, 1, 6), over: [0, 1].includes(s.over) ? s.over : -1,
    last: l && typeof l === 'object' ? { win: [0, 1].includes(l.win) ? l.win : -1, why: String(l.why).slice(0, 10), game: !!l.game } : null };
}

/* ---------- 연습 상대 ---------- */
export const LEVELS = {
  easy: { run: 3.9, err: 0.19, bias: -0.16, aim: 0.45, wild: 0.16 },
  normal: { run: 4.8, err: 0.14, bias: -0.13, aim: 0.72, wild: 0.13 },
  hard: { run: 5.6, err: 0.085, bias: -0.1, aim: 0.88, wild: 0.08 },
};
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.283 * Math.random());
export class Bot {
  constructor(m, level) { this.m = m; this.c = LEVELS[level] || LEVELS.normal; this.wait = 0.8; this.hit = -1; }
  tick(dt) {
    const m = this.m, c = this.c, inp = { mx: 0, mz: 0 }; if (!m.S) return m.tick(dt, inp);
    if (m.ready && m.serving) {
      if (m.toss < 0) { this.wait -= dt; if (this.wait <= 0) { m.press(); this.wait = 0.7 + Math.random() * 0.8; this.at = TOSS.top + gauss() * c.err * 0.75; this.aim = (Math.random() * 1.7 - 0.85) * (0.6 + c.aim * 0.4) + gauss() * c.wild * 0.6; } }
      else if (m.toss >= this.at) m.swing('drive', this.aim, 0.8);
    }
    if (m.incoming) {
      const s = m.spot(), out = m.ball.path.b1 && !m.ball.path.net && (Math.abs(m.ball.path.b1.x) > W + 0.25 || m.ball.path.b1.z > L + 0.4);
      if (s) { const dx = s.x - m.me.x, dz = s.z - m.me.z, d = Math.hypot(dx, dz), v = Math.min(1, d / 0.35) * c.run / RUN; if (d > 0.08) { inp.mx = dx / d * v; inp.mz = dz / d * v; } }
      if (this.hit !== m.n) { this.hit = m.n; this.e = c.bias + gauss() * c.err; this.late = 0; }
      const u = m.untilContact();
      if (!out && !m.arm && u != null && -u >= this.e && u < 0.6) {
        const foe = m.op.x, r = Math.random(), kind = m.me.z > 13.6 && r < 0.4 ? 'lob' : m.op.z < -13 && r < 0.3 ? 'drop' : -m.op.z < 5 && r < 0.45 ? 'lob' : 'drive';
        const far = foe > 0.4 ? -1 : foe < -0.4 ? 1 : Math.random() < 0.5 ? -1 : 1;
        m.swing(kind, (Math.random() < 0.72 ? far : -far) * c.aim * (0.45 + Math.random() * 0.55) + gauss() * c.wild, 0.5 + Math.random() * 0.5);
      }
    }
    m.tick(dt, inp);
  }
}
