// 잔디 코트 그리기. three.js
import * as T from './vendor/three.min.js';
import { W, L, BOX, at, tossY } from './rules.js';

const lam = (c, o = {}) => new T.MeshLambertMaterial({ color: c, ...o }), flat = (c, o = {}) => new T.MeshBasicMaterial({ color: c, ...o });
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); return o; };
const box = (w, h, d, c, x, y, z) => mesh(new T.BoxGeometry(w, h, d), typeof c === 'string' ? lam(c) : c, x, y, z);
const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function lawn() {
  return tex(1024, 2048, (g, w, h) => { // 가로 20m, 세로 40m
    const s = 51.2, X = x => (x + 10) * s, Z = z => (z + 20) * s;
    g.fillStyle = '#4f9a3a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 20; i++) { g.fillStyle = i % 2 ? '#5dab42' : '#519d39'; g.fillRect(i * s, 0, s, h); }
    for (let i = 0; i < 9000; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(20,70,10,.10)' : 'rgba(210,255,140,.10)'; g.fillRect(rnd() * w, rnd() * h, 2, 5 + rnd() * 7); }
    // 많이 뛴 베이스라인은 닳아 있어요
    for (const z of [-L - 0.4, L + 0.4]) for (let i = 0; i < 420; i++) { const a = (rnd() + rnd() + rnd() - 1.5) * 3.6; g.fillStyle = 'rgba(196,170,96,.10)'; g.beginPath(); g.ellipse(X(a), Z(z + (rnd() + rnd() - 1) * 0.9), 8 + rnd() * 24, 4 + rnd() * 9, 0, 0, 7); g.fill(); }
    g.fillStyle = '#fff'; const ln = (x, z, a, b) => g.fillRect(X(x), Z(z), a * s, b * s), k = 0.09;
    for (const x of [-5.485, -W, W, 5.485]) ln(x - k / 2, -L, k, L * 2);
    for (const z of [-L, L]) ln(-5.485 - k / 2, z - 0.07, 10.97 + k, 0.14);
    for (const z of [-BOX, BOX]) ln(-W, z - k / 2, W * 2, k);
    ln(-k / 2, -BOX, k, BOX * 2); ln(-k / 2, -L, k, 0.35); ln(-k / 2, L - 0.35, k, 0.35);
  });
}
function crowd() {
  const cloth = ['#ffffff', '#f7e9f2', '#e0314f', '#5b2a86', '#ffd83d', '#7cc0ea', '#f4a6bf', '#2d5f3a'], skin = ['#ffd9b8', '#eab58c', '#b87f57', '#8a5a3c'];
  return tex(1024, 256, (g, w, h) => {
    g.fillStyle = '#23472d'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 6; r++) for (let i = 0; i < 40; i++) {
      if (rnd() < 0.1) continue; const x = i * 26 + (r % 2) * 13 + rnd() * 5, y = 30 + r * 42;
      g.fillStyle = cloth[rnd() * 8 | 0]; g.beginPath(); g.roundRect(x - 10, y + 2, 20, 34, 8); g.fill();
      g.fillStyle = skin[rnd() * 4 | 0]; g.beginPath(); g.arc(x, y - 6, 8, 0, 7); g.fill();
      const hat = rnd(); g.fillStyle = hat < 0.3 ? '#fff3c9' : ['#3a2a22', '#1d1a22', '#7a4a24'][rnd() * 3 | 0]; g.beginPath(); g.arc(x, y - 8, 8.5, Math.PI, 0); g.fill(); if (hat < 0.3) g.fillRect(x - 13, y - 9, 26, 3);
    }
  });
}
function racket(color) {
  const g = new T.Group(), str = tex(64, 64, (c, w) => { c.clearRect(0, 0, w, w); c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 2; for (let i = 4; i < 64; i += 8) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 64); c.moveTo(0, i); c.lineTo(64, i); c.stroke(); } });
  g.add(mesh(new T.CylinderGeometry(0.028, 0.032, 0.34, 8), lam('#3b2316'), 0, 0.1, 0));
  const hoop = mesh(new T.TorusGeometry(0.19, 0.026, 8, 24), lam(color), 0, 0.48, 0); hoop.scale.y = 1.22; g.add(hoop);
  const s = mesh(new T.CircleGeometry(0.18, 24), new T.MeshBasicMaterial({ map: str, transparent: true, side: T.DoubleSide }), 0, 0.48, 0); s.scale.y = 1.22; g.add(s); g.scale.setScalar(1.25); return g;
}
// 앞은 -z. 라켓은 오른손.
function player(kit, trim, hairC, cap) {
  const g = new T.Group(), body = new T.Group(), skin = lam('#f6c49d'), shirt = lam(kit), tr = lam(trim), white = lam('#ffffff'), hair = lam(hairC); g.add(body);
  body.add(mesh(new T.CapsuleGeometry(0.235, 0.36, 6, 18), shirt, 0, 1.13, 0));
  const band = mesh(new T.CylinderGeometry(0.242, 0.242, 0.09, 20), tr, 0, 1.17, 0); body.add(band);
  body.add(mesh(new T.CylinderGeometry(0.22, 0.3, 0.3, 18), white, 0, 0.83, 0));
  const head = new T.Group(); head.position.set(0, 1.72, 0); body.add(head);
  head.add(mesh(new T.SphereGeometry(0.225, 24, 18), skin));
  const h = mesh(new T.SphereGeometry(0.243, 24, 18, 0, 6.3, 0, 1.75), hair, 0, 0.02, 0.025); h.rotation.x = 0.42; head.add(h);
  if (cap) { const c = mesh(new T.SphereGeometry(0.25, 24, 12, 0, 6.3, 0, 1.25), tr, 0, 0.045, 0); head.add(c); const b = mesh(new T.CylinderGeometry(0.17, 0.17, 0.025, 20), tr, 0, 0.1, -0.2); b.scale.z = 1.1; head.add(b); }
  else { const t = mesh(new T.TorusGeometry(0.232, 0.032, 8, 28), tr, 0, 0.06, 0); t.rotation.x = Math.PI / 2 - 0.12; head.add(t); const p = mesh(new T.CapsuleGeometry(0.075, 0.2, 4, 10), hair, 0, -0.02, 0.29); p.rotation.x = -0.35; head.add(p); }
  for (const s of [-1, 1]) head.add(mesh(new T.SphereGeometry(0.03, 8, 8), lam('#2a1b22'), s * 0.08, 0.01, -0.208));
  const limb = (r, l, m, x, y) => { const j = new T.Group(); j.position.set(x, y, 0); j.add(mesh(new T.CapsuleGeometry(r, l, 4, 10), m, 0, -l / 2 - r * 0.4, 0)); return j; };
  const legs = [-1, 1].map(s => { const j = limb(0.085, 0.5, skin, s * 0.13, 0.75); j.add(mesh(new T.CylinderGeometry(0.09, 0.085, 0.12, 12), white, 0, -0.5, 0)); const sh = mesh(new T.CapsuleGeometry(0.085, 0.14, 4, 10), white, 0, -0.64, -0.06); sh.rotation.x = Math.PI / 2; j.add(sh); body.add(j); return j; });
  const arms = [-1, 1].map(s => { const j = limb(0.068, 0.42, skin, s * 0.29, 1.36); j.add(mesh(new T.SphereGeometry(0.1, 12, 10), shirt, 0, -0.02, 0)); body.add(j); return j; });
  const rk = racket(trim); rk.position.set(0, -0.5, 0); rk.rotation.x = Math.PI - 0.5; arms[1].add(rk);
  const sh = mesh(new T.CircleGeometry(0.42, 24), flat('#0d2a10', { transparent: true, opacity: 0.35, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.012; g.add(sh);
  return { g, body, legs, arms, head, run: 0, lean: 0 };
}

export class View {
  constructor(canvas) {
    this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    const s = this.s = new T.Scene(); s.background = new T.Color('#8fd0f2'); s.fog = new T.Fog('#a9dcf4', 60, 130);
    this.cam = new T.PerspectiveCamera(50, 1, 0.1, 200); this.cx = 0; this.shake = 0;
    s.add(new T.HemisphereLight('#ffffff', '#6fa85a', 2.1)); const sun = new T.DirectionalLight('#fff3d0', 2.2); sun.position.set(-8, 16, 10); s.add(sun);
    const ground = mesh(new T.PlaneGeometry(120, 120), lam('#3f8432'), 0, -0.02, 0); ground.rotation.x = -Math.PI / 2; s.add(ground);
    const court = mesh(new T.PlaneGeometry(20, 40), new T.MeshLambertMaterial({ map: lawn() })); court.rotation.x = -Math.PI / 2; s.add(court);
    this.stadium(); this.net();
    this.a = player('#ffffff', '#6a2c9b', '#2b1c18', false); this.b = player('#ffe3ea', '#e0314f', '#4a2a18', true); this.b.g.rotation.y = Math.PI; s.add(this.a.g, this.b.g);
    this.ball = mesh(new T.SphereGeometry(0.125, 18, 14), new T.MeshLambertMaterial({ color: '#e6ff3a', emissive: '#7d8f00' })); s.add(this.ball);
    this.bs = mesh(new T.CircleGeometry(0.17, 18), flat('#0b260d', { transparent: true, opacity: 0.55, depthWrite: false }), 0, 0.02, 0); this.bs.rotation.x = -Math.PI / 2; s.add(this.bs);
    this.trail = Array.from({ length: 12 }, (_, i) => { const m = mesh(new T.SphereGeometry(0.105 * (1 - i / 14), 8, 6), flat('#f6ff9a', { transparent: true, opacity: 0.42 * (1 - i / 12), depthWrite: false })); s.add(m); return m; }); this.hist = [];
    const ring = (r, w, c, o) => { const m = mesh(new T.RingGeometry(r - w, r, 40), flat(c, { transparent: true, opacity: o, side: T.DoubleSide, depthWrite: false }), 0, 0.03, 0); m.rotation.x = -Math.PI / 2; m.visible = false; s.add(m); return m; };
    this.mark = ring(0.42, 0.09, '#ffffff', 0.95); this.feet = ring(0.72, 0.08, '#ffffff', 0.9); this.shrink = ring(0.72, 0.08, '#ffe14a', 0.95);
    this.puffs = Array.from({ length: 10 }, () => { const m = mesh(new T.SphereGeometry(0.1, 8, 6), flat('#fdfbe6', { transparent: true, opacity: 0, depthWrite: false })); m.life = 0; s.add(m); return m; });
    const [bx, bz] = [W, BOX]; this.box = mesh(new T.PlaneGeometry(bx, bz), flat('#ffe14a', { transparent: true, opacity: 0.28, depthWrite: false }), 0, 0.015, -bz / 2); this.box.rotation.x = -Math.PI / 2; s.add(this.box);
  }
  stadium() {
    const s = this.s, wall = lam('#1f5a35'), people = new T.MeshLambertMaterial({ map: crowd() });
    const stand = (x, z, ry, len) => { const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = ry; g.add(box(len, 1.5, 0.3, wall, 0, 0.75, 0), box(len, 0.16, 0.34, '#6a2c9b', 0, 1.42, 0.02)); const p = mesh(new T.PlaneGeometry(len, 7.5), people, 0, 4.2, -2.9); p.rotation.x = -0.75; g.add(p, box(len, 0.5, 0.4, wall, 0, 6.9, -5.7)); s.add(g); };
    stand(0, -21, 0, 27); stand(-12.6, -3, Math.PI / 2, 36); stand(12.6, -3, -Math.PI / 2, 36);
    const tree = [lam('#2f7a3c'), lam('#3d8f45'), lam('#276a36')];
    for (let i = 0; i < 26; i++) { const x = -40 + i * 3.2, r = 2.6 + rnd() * 2; const m = mesh(new T.SphereGeometry(r, 14, 10), tree[i % 3], x, 6 + rnd() * 2.6, -36 - rnd() * 6); s.add(m); }
    // 클럽하우스
    const g = new T.Group(); g.position.set(0, 0, -31); g.add(box(15, 10, 4, '#f7f3e6', 0, 5, 0), box(16, 0.6, 5, '#5b2a86', 0, 10.2, 0)); const roof = mesh(new T.ConeGeometry(8.6, 3.4, 4), lam('#355e4a'), 0, 12.1, 0); roof.rotation.y = Math.PI / 4; roof.scale.z = 0.5; g.add(roof);
    for (let i = -3; i <= 3; i++) g.add(box(1.1, 1.5, 0.2, '#7fb9d8', i * 2, 8.3, 2)); s.add(g);
    for (const x of [-9.6, -4.8, 4.8, 9.6]) { s.add(mesh(new T.CylinderGeometry(0.06, 0.06, 4, 8), lam('#ffffff'), x, 9.2, -26.6)); s.add(box(1.7, 1, 0.05, Math.abs(x) > 6 ? '#6a2c9b' : '#e0314f', x + 0.9, 10.6, -26.6)); }
    for (const [x, y, z, k] of [[-14, 25, -60, 3], [9, 29, -64, 3.6], [24, 23, -60, 2.4]]) for (let i = 0; i < 4; i++) s.add(mesh(new T.SphereGeometry(k * (0.7 + rnd() * 0.5), 12, 10), flat('#ffffff', { fog: false }), x + i * k * 0.9, y + rnd() * k * 0.5, z));
    // 심판석
    const c = new T.Group(); c.position.set(-7.1, 0, 0); for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) c.add(box(0.08, 2, 0.08, '#1f5a35', x, 1, z));
    c.add(box(1, 0.1, 1, '#1f5a35', 0, 2, 0), box(0.1, 0.8, 1, '#1f5a35', -0.45, 2.45, 0)); c.add(mesh(new T.CapsuleGeometry(0.24, 0.4, 4, 12), lam('#5b2a86'), -0.05, 2.55, 0), mesh(new T.SphereGeometry(0.21, 16, 12), lam('#eab58c'), -0.05, 3.15, 0), box(0.62, 0.05, 0.62, '#fff3c9', -0.05, 3.3, 0), mesh(new T.CylinderGeometry(0.17, 0.19, 0.16, 16), lam('#fff3c9'), -0.05, 3.38, 0)); s.add(c);
  }
  net() {
    const t = tex(1024, 96, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(16,40,24,.85)'; g.lineWidth = 2; for (let x = 0; x <= w; x += 11) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 11) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } });
    const n = mesh(new T.PlaneGeometry(12.6, 0.95), new T.MeshBasicMaterial({ map: t, transparent: true, side: T.DoubleSide, depthWrite: false }), 0, 0.48, 0); this.mesh = n;
    this.s.add(n, box(12.6, 0.1, 0.05, '#ffffff', 0, 0.95, 0), box(0.07, 0.95, 0.05, '#ffffff', 0, 0.48, 0.02)); for (const x of [-6.3, 6.3]) this.s.add(mesh(new T.CylinderGeometry(0.06, 0.06, 1.12, 10), lam('#5b2a86'), x, 0.56, 0));
    const sh = mesh(new T.PlaneGeometry(12.6, 0.5), flat('#0d2a10', { transparent: true, opacity: 0.18, depthWrite: false }), 0, 0.011, -0.25); sh.rotation.x = -Math.PI / 2; this.s.add(sh);
  }
  size() {
    const w = innerWidth, h = innerHeight; if (w === this.w && h === this.h) return; this.w = w; this.h = h; this.r.setSize(w, h, false);
    const a = w / h; this.cam.aspect = a; this.tall = a < 0.9;
    this.cam.fov = this.tall ? Math.min(66, 2 * Math.atan(Math.tan(0.325) / a) * 57.3) : 36; this.cam.updateProjectionMatrix();
  }
  puff(x, y, z, n = 4) { for (const p of this.puffs) { if (p.life > 0 || n-- <= 0) continue; p.life = 0.35; p.position.set(x, y, z); p.v = [(Math.random() - 0.5) * 2, 0.8 + Math.random(), (Math.random() - 0.5) * 2]; } }
  pose(p, o, toss, dt, flip) {
    p.g.position.set(o.x, 0, o.z); const sp = Math.hypot(o.vx, o.vz), k = 1 - Math.exp(-14 * dt); p.run += sp * dt * 2.5;
    const amp = Math.min(1, sp / 4) * 0.85, sw = Math.sin(p.run) * amp, f = flip ? -1 : 1;
    p.legs[0].rotation.x = sw; p.legs[1].rotation.x = -sw; p.body.position.y = Math.abs(Math.sin(p.run)) * amp * 0.09;
    p.lean += (-o.vx * f * 0.035 - p.lean) * k; p.body.rotation.z = p.lean; p.body.rotation.x = -Math.min(0.2, sp * 0.03);
    let rx = 0.75, rz = 0.35, ry = -0.1, lx = 0.55 - sw * 0.5;
    if (o.sw) {
      const u = Math.min(1, o.sw.t / 0.34), e = 1 - (1 - u) ** 3;
      if (o.sw.kind === 'serve' || o.sw.kind === 'smash') { rx = 3.6 - e * 3.2; rz = 0.15; ry = 0.3 * (1 - u); }
      else if (o.sw.kind === 'lob') { rx = -0.7 + e * 3.1; rz = 0.3; ry = 0.4 - e * 0.5; }
      else { const s = o.sw.side; rx = 1.25; rz = s * (1.5 - e * 2.6); ry = -s * (0.9 - e * 1.7); }
      if (u >= 1) { const b = Math.min(1, (o.sw.t - 0.34) / 0.26); rx += (0.75 - rx) * b; rz += (0.35 - rz) * b; ry += (-0.1 - ry) * b; }
    } else if (toss >= 0) { lx = 2.9; rx = -0.6 + Math.min(1, toss / 0.5) * 3.9; rz = 0.5; ry = -0.6; }
    p.arms[1].rotation.set(rx, 0, rz); p.arms[0].rotation.x = lx; p.arms[0].rotation.z = -0.25; p.body.rotation.y = ry;
  }
  draw(m, dt, time, hint) {
    this.size(); const me = m?.me ?? { x: Math.sin(time * 0.7) * 1.2, z: 12.2, vx: Math.cos(time * 0.7) * 0.84, vz: 0 }, op = m?.op ?? { x: -Math.sin(time * 0.6) * 1.6, z: -12.2, vx: 0.8, vz: 0, toss: -1 };
    if (!op.shown) op.shown = [op.x, op.z]; const ovx = m ? (op.x - op.shown[0]) / dt : op.vx, ovz = m ? (op.z - op.shown[1]) / dt : 0; op.shown = [op.x, op.z];
    this.pose(this.a, me, m ? m.toss : -1, dt, false); this.pose(this.b, { x: op.x, z: op.z, vx: ovx, vz: ovz, sw: op.sw }, op.toss, dt, true);
    let b = m ? m.where() : null;
    if (m && m.toss >= 0) b = { x: me.x + 0.25, y: Math.max(0.9, tossY(m.toss)), z: me.z - 0.35 }; else if (m && op.toss >= 0) b = { x: op.x - 0.25, y: Math.max(0.9, tossY(op.toss)), z: op.z + 0.35 };
    else if (m && m.ready) { const s = m.serving; b = { x: s ? me.x - 0.3 : op.x + 0.3, y: 0.95, z: s ? me.z - 0.3 : op.z + 0.3 }; }
    this.ball.visible = this.bs.visible = !!b;
    if (b) { this.ball.position.set(b.x, b.y + 0.08, b.z); this.bs.position.set(b.x, 0.02, b.z); const k = 1 + b.y * 0.12; this.bs.scale.set(k, k, 1); this.bs.material.opacity = 0.55 / k; const far = Math.max(1, (this.cam.position.z - b.z) / 17); this.ball.scale.setScalar(far); }
    const live = b && m.ball && !m.ready && m.toss < 0 && op.toss < 0; this.hist.unshift(live ? [b.x, b.y + 0.08, b.z] : null); this.hist.length = Math.min(this.hist.length, 14);
    this.trail.forEach((t, i) => { const h = this.hist[i + 1]; t.visible = !!h; if (h) t.position.set(...h); });
    for (const p of this.puffs) { if (p.life > 0) { p.life -= dt; p.position.x += p.v[0] * dt; p.position.y += p.v[1] * dt; p.position.z += p.v[2] * dt; p.material.opacity = Math.max(0, p.life * 2); p.scale.setScalar(1.6 - p.life * 2); } else p.material.opacity = 0; }
    // 도움 표시: 떨어질 자리와, 칠 순간에 딱 겹치는 고리
    const inc = m && m.incoming && !m.ball.path.net, land = inc && m.ball.path.b1; this.mark.visible = !!land && m.ball.t < land.t; if (this.mark.visible) { this.mark.position.set(land.x, 0.03, land.z); this.mark.scale.setScalar(1 + Math.max(0, land.t - m.ball.t) * 0.6); }
    const u = inc ? m.untilContact() : null; this.feet.visible = this.shrink.visible = !!hint && u != null && u > -0.12 && u < 1.1;
    if (this.feet.visible) { const hot = u < 0.17, c = hot ? '#ffe14a' : '#ffffff'; this.feet.material.color.set(c); for (const r of [this.feet, this.shrink]) r.position.set(me.x, 0.03, me.z); this.feet.scale.setScalar(hot ? 1.15 : 1); this.shrink.scale.setScalar(1 + Math.max(0, u - 0.05) * 2.6); }
    const S = m?.S; this.box.visible = !!(S && m.serving && (m.ready || m.toss >= 0)); if (this.box.visible) this.box.position.x = -((S.pt[0] + S.pt[1]) % 2 ? -1 : 1) * W / 2;
    this.cx += (me.x * 0.42 - this.cx) * (1 - Math.exp(-5 * dt)); this.shake *= Math.exp(-9 * dt); const q = this.shake * Math.sin(time * 70);
    if (this.tall) { this.cam.position.set(this.cx + q, 10.4, 25.4); this.cam.lookAt(this.cx * 0.75, 0, 0.6); } else { this.cam.position.set(this.cx + q, 8.2, 25); this.cam.lookAt(this.cx * 0.75, 0.6, 1); }
    this.r.render(this.s, this.cam);
  }
}
