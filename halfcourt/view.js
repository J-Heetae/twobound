// three.js 로 그리는 부분: 코트, 강변 배경, 관절 선수, 카메라
const View = (() => {
  const T = THREE, { G, B, RIM_Y, RIM_R, BALL_R, clamp } = Sim;
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const canvas = document.getElementById('c');
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  gl.outputEncoding = T.sRGBEncoding;
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
  let ratio = Math.min(devicePixelRatio || 1, 2);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(50, 1, 0.1, 400);
  

  const tex = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t;
  };
  const ramp = new T.DataTexture(new Uint8Array([150, 215, 255]), 3, 1, T.LuminanceFormat);
  ramp.minFilter = ramp.magFilter = T.NearestFilter; ramp.needsUpdate = true;
  const lin = c => new T.Color(c).convertSRGBToLinear();
  const toon = (color, o = {}) => new T.MeshToonMaterial({ color: lin(color), gradientMap: ramp, ...o });
  const flat = (color, o = {}) => new T.MeshBasicMaterial({ color: lin(color), ...o });
  const add = (geo, mat, x = 0, y = 0, z = 0, par = scene) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); par.add(m); return m; };

  scene.fog = new T.Fog(lin('#cdeae4'), 55, 300);
  scene.background = tex(4, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#2f9fc4'); g.addColorStop(0.42, '#8fd6da'); g.addColorStop(0.62, '#fdeccb'); g.addColorStop(1, '#fdeccb');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
  scene.add(new T.HemisphereLight('#e9f7ff', '#d9b3b8', 0.66));
  const sun = new T.DirectionalLight('#fff1d2', 0.62);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 40 });
  sun.shadow.bias = -0.002;
  scene.add(sun, sun.target);

  /* ---------- 코트 ---------- */
  {
    const S = 64, X0 = -9.5, Z0 = -4, W = 19, H = 18; // 텍스처 1px = 1/64 m
    const t = tex(W * S, H * S, c => {
      const px = x => (x - X0) * S, pz = z => (z - Z0) * S, base = -1.575;
      c.fillStyle = '#ff9fae'; c.fillRect(0, 0, W * S, H * S);
      c.fillStyle = '#2a50e0'; c.fillRect(px(-7.5), pz(base), 15 * S, 14 * S);
      const zone = () => { c.beginPath(); c.moveTo(px(-6.6), pz(base)); c.lineTo(px(-6.6), pz(1.415)); c.arc(px(0), pz(0), 6.75 * S, Math.PI - 0.211, 0.211, true); c.lineTo(px(6.6), pz(base)); };
      zone(); c.fillStyle = '#1b38b4'; c.fill();
      // 키 구역에서 퍼지는 큰 원 무늬
      c.save(); zone(); c.clip();
      c.fillStyle = '#ffd23c'; c.beginPath(); c.arc(px(-6.6), pz(base), 3.1 * S, 0, 7); c.fill();
      c.fillStyle = '#ff9fae'; c.beginPath(); c.arc(px(6.6), pz(4.6), 2.3 * S, 0, 7); c.fill();
      c.restore();
      c.fillStyle = '#ff5546'; c.fillRect(px(-2.45), pz(base), 4.9 * S, 5.8 * S);
      c.beginPath(); c.arc(px(0), pz(4.225), 1.8 * S, 0, 7); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = 0.07 * S;
      c.strokeRect(px(-7.5), pz(base), 15 * S, 14 * S);
      zone(); c.stroke();
      c.strokeRect(px(-2.45), pz(base), 4.9 * S, 5.8 * S);
      c.beginPath(); c.arc(px(0), pz(4.225), 1.8 * S, 0, Math.PI); c.stroke();
      c.beginPath(); c.arc(px(0), pz(0), 1.25 * S, 0, Math.PI); c.stroke();
      c.beginPath(); c.arc(px(0), pz(base + 14), 1.8 * S, Math.PI, 0); c.stroke();
      c.globalAlpha = 0.05; // 아스팔트 질감
      for (let i = 0; i < 9000; i++) { c.fillStyle = i % 2 ? '#000' : '#fff'; c.fillRect(Math.random() * W * S, Math.random() * H * S, 3, 3); }
    });
    const f = add(new T.PlaneGeometry(W, H), new T.MeshLambertMaterial({ map: t }), X0 + W / 2, 0, Z0 + H / 2);
    f.rotation.x = -Math.PI / 2; f.receiveShadow = true;
  }

  /* ---------- 배경: 강, 다리, 아파트, 산 ---------- */
  const land = (col, z, y, d, w = 420) => { const m = add(new T.PlaneGeometry(w, d), flat(col), 0, y, z); m.rotation.x = -Math.PI / 2; return m; };
  land('#6fbf73', 0, -0.03, 60);
  land('#e9d3b0', -7, -0.02, 3);
  land('#4fb3c8', -92, -1.2, 128);
  for (let i = 0; i < 16; i++) { const m = add(new T.PlaneGeometry(6 + (i * 7) % 11, 0.35), flat('#c9f0ee'), (i * 37) % 130 - 65, -1.1, -38 - (i * 13) % 75); m.rotation.x = -Math.PI / 2; }
  land('#58a86c', -158, -1, 12);
  {
    const hill = (col, z, pts) => { const s = new T.Shape(); s.moveTo(-190, -4); s.lineTo(-190, pts[0]); s.splineThru(pts.map((h, i) => new T.Vector2(-190 + (i + 1) * 380 / pts.length, h))); s.lineTo(190, -4); add(new T.ShapeGeometry(s, 24), flat(col, { fog: false }), 0, 0, z); };
    hill('#a9d9d6', -215, [16, 30, 22, 40, 25, 34, 18, 28]);
    hill('#7fc3b8', -190, [6, 12, 20, 34, 22, 10, 15, 8]);
    const tw = flat('#fff6e6', { fog: false });
    add(new T.CylinderGeometry(0.5, 1, 20, 8), tw, -26, 40, -188); add(new T.CylinderGeometry(2.4, 1.6, 4, 12), tw, -26, 47, -188); add(new T.CylinderGeometry(0.15, 0.3, 14, 6), flat('#ff5546', { fog: false }), -26, 55, -188);
    const face = ['#fff3dd', '#ffd9c7', '#e6eef7'].map(col => tex(64, 128, (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); c.fillStyle = '#7fa6bd'; for (let y = 6; y < h; y += 10) for (let x = 5; x < w; x += 15) c.fillRect(x, y, 10, 5); }));
    for (let i = 0; i < 19; i++) {
      const h = 15 + (i * 17) % 14, w = 7 + (i * 5) % 5, x = -118 + i * 13 + (i % 3) * 2;
      const m = flat('#fff', { map: face[i % 3] }), side = flat('#c4cfd6');
      add(new T.BoxGeometry(w, h, 6), [side, side, side, side, m, side], x, h / 2 - 1, -160);
    }
    const steel = flat('#ff7a5c'), deck = flat('#f4f0e6');
    add(new T.BoxGeometry(260, 1.1, 4), deck, 0, 6.4, -95);
    for (let i = -4; i <= 4; i++) {
      add(new T.BoxGeometry(2, 8, 3), deck, i * 26, 2.2, -95);
      add(new T.TorusGeometry(12.4, 0.45, 6, 24, Math.PI), steel, i * 26 + 13, 6.4, -93).scale.y = 0.62;
      for (let k = -2; k <= 2; k++) { const hh = 7.6 * Math.sqrt(1 - (k * 4 / 12.4) ** 2); add(new T.BoxGeometry(0.22, hh, 0.22), steel, i * 26 + 13 + k * 4, 6.4 + hh / 2, -93); }
    }
    const cloud = flat('#fff', { fog: false });
    for (const [x, y, s] of [[-70, 74, 9], [38, 88, 12], [104, 66, 8], [-128, 96, 10]]) for (const [dx, dy, r] of [[-1.3, 0, 0.7], [0, 0.25, 1], [1.2, 0, 0.8], [2.1, -0.15, 0.45]]) { const m = add(new T.CircleGeometry(s * r, 28), cloud, x + dx * s, y + dy * s, -222); m.scale.y = 0.55; }
    const trunk = toon('#a56b4b');
    for (const [x, z, s, col] of [[-12.5, -7, 1.25, '#3d9a5f'], [-15.5, -3, 1.05, '#54b06b'], [12.6, -8, 1.35, '#54b06b'], [15.6, -2.5, 1.1, '#3d9a5f'], [-16, 5, 1.2, '#54b06b'], [17, 5, 1.2, '#3d9a5f']]) {
      add(new T.CylinderGeometry(0.14, 0.22, 3 * s, 7), trunk, x, 1.5 * s, z);
      const l = toon(col); for (const [a, b, c, r] of [[0, 3.7, 0, 1.5], [-0.9, 3, 0.3, 1.05], [1, 3.1, 0.1, 1.1]]) add(new T.IcosahedronGeometry(r * s, 2), l, x + a * s, b * s, z + c * s);
    }
  }
  /* ---------- 펜스 ---------- */
  {
    const mesh = tex(64, 64, c => { c.strokeStyle = '#fff'; c.lineWidth = 3.5; c.beginPath(); c.moveTo(0, 0); c.lineTo(64, 64); c.moveTo(64, 0); c.lineTo(0, 64); c.stroke(); });
    const wall = (w, x, z, r) => {
      const t = mesh.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(w * 3.2, 3.2 * 3.2);
      const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = r; scene.add(g);
      add(new T.PlaneGeometry(w, 3.2), new T.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.6, side: T.DoubleSide, depthWrite: false }), 0, 1.6, 0, g);
      const post = toon('#1f3fc4');
      for (let i = 0; i <= Math.round(w / 3); i++) add(new T.CylinderGeometry(0.05, 0.05, 3.3, 8), post, -w / 2 + i * w / Math.round(w / 3), 1.65, 0, g);
      for (const y of [0.1, 3.2]) add(new T.CylinderGeometry(0.04, 0.04, w, 8), post, 0, y, 0, g).rotation.z = Math.PI / 2;
    };
    wall(17, 0, -2.9, 0); wall(12, -8.5, 3.1, Math.PI / 2); wall(12, 8.5, 3.1, Math.PI / 2);
  }
  /* ---------- 골대 ---------- */
  const hoop = new T.Group(); scene.add(hoop);
  const rimG = new T.Group(); rimG.position.set(0, RIM_Y, -0.38); hoop.add(rimG);
  let net, netBase;
  {
    const pole = toon('#ffd23c');
    const board = tex(360, 210, (c, w, h) => { c.fillStyle = '#fffffff0'; c.fillRect(0, 0, w, h); c.strokeStyle = '#1f3fc4'; c.lineWidth = 14; c.strokeRect(7, 7, w - 14, h - 14); c.strokeStyle = '#ff5546'; c.lineWidth = 9; c.strokeRect(w / 2 - 59, h - 118, 118, 90); });
    const w = toon('#fff'), f = new T.MeshToonMaterial({ map: board, gradientMap: ramp });
    add(new T.BoxGeometry(1.8, 1.05, 0.05), [w, w, w, w, f, w], 0, 3.425, -0.405, hoop).castShadow = true;
    add(new T.CylinderGeometry(0.11, 0.13, 3.4, 12), pole, 0, 1.7, -1.95, hoop).castShadow = true;
    const arm = add(new T.CylinderGeometry(0.08, 0.08, 1.62, 10), pole, 0, 3.4, -1.2, hoop); arm.rotation.x = Math.PI / 2;
    add(new T.BoxGeometry(0.5, 1.5, 0.45), toon('#ff5546'), 0, 0.75, -1.95, hoop);
    const r = add(new T.TorusGeometry(RIM_R + 0.012, 0.016, 8, 32), toon('#ff5546'), 0, 0, 0.38, rimG); r.rotation.x = Math.PI / 2; r.castShadow = true;
    add(new T.BoxGeometry(0.12, 0.05, 0.16), toon('#ff5546'), 0, -0.01, 0.08, rimG);
    // 그물: 마름모 선
    const p = [], N = 12, R = [0.235, 0.2, 0.165, 0.14, 0.135];
    const at = (i, k) => { const a = (i + k * 0.5) / N * 6.2832; return [Math.cos(a) * R[k], -k * 0.105, 0.38 + Math.sin(a) * R[k]]; };
    for (let k = 0; k < 4; k++) for (let i = 0; i < N; i++) p.push(...at(i, k), ...at(i, k + 1), ...at(i, k), ...at(i - 1, k + 1));
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); netBase = p.slice();
    net = new T.LineSegments(g, new T.LineBasicMaterial({ color: '#fff' })); net.frustumCulled = false; rimG.add(net);
  }

  /* ---------- 공 ---------- */
  const ball = new T.Group(); scene.add(ball);
  const ink = new T.ShaderMaterial({ side: T.BackSide, uniforms: { c: { value: new T.Color('#14206a') } }, vertexShader: 'void main(){vec4 p=modelMatrix*vec4(position,1.);vec3 n=normalize(mat3(modelMatrix)*normal);p.xyz+=n*.014;gl_Position=projectionMatrix*viewMatrix*p;}', fragmentShader: 'uniform vec3 c;void main(){gl_FragColor=vec4(c,1.);}' });
  const inked = (geo, mat, par) => { const m = new T.Mesh(geo, mat); m.castShadow = true; m.add(new T.Mesh(geo, ink)); par.add(m); return m; };
  {
    const g = new T.SphereGeometry(BALL_R, 24, 16); inked(g, toon('#ff8a2b'), ball);
    const l = flat('#5a2412');
    for (const r of [[0, 0, 0], [Math.PI / 2, 0, 0], [0, Math.PI / 2, 0]]) { const m = add(new T.TorusGeometry(BALL_R + 0.001, 0.004, 4, 32), l, 0, 0, 0, ball); m.rotation.set(...r); }
  }
  const dot = add(new T.RingGeometry(0.1, 0.15, 24), flat('#fff', { transparent: true, opacity: 0.85, depthWrite: false }), 0, 0.012, 0); dot.rotation.x = -Math.PI / 2;

  /* ---------- 선수 ---------- */
  const UP = V(0, 1, 0), tmp = V(), tmp2 = V();
  const LEG = 0.49, ARM = 0.345;
  const GEO = {
    ball: new T.SphereGeometry(1, 16, 12),
    limb: (a, b) => new T.CylinderGeometry(a, b, 1, 12, 1),
    torso: (() => { const p = [[0.001, -0.02], [0.165, 0], [0.17, 0.12], [0.195, 0.32], [0.215, 0.44], [0.19, 0.52], [0.09, 0.57], [0.001, 0.575]]; return new T.LatheGeometry(p.map(a => new T.Vector2(...a)), 20); })(),
    hips: new T.LatheGeometry([[0.001, -0.13], [0.17, -0.12], [0.19, -0.04], [0.175, 0.07], [0.001, 0.08]].map(a => new T.Vector2(...a)), 18),
    shoe: (() => { const s = new T.Shape(); s.moveTo(-0.1, 0); s.lineTo(0.2, 0); s.quadraticCurveTo(0.23, 0.075, 0.13, 0.09); s.quadraticCurveTo(0.04, 0.11, 0.03, 0.17); s.lineTo(-0.09, 0.17); s.quadraticCurveTo(-0.12, 0.08, -0.1, 0); const g = new T.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }); g.translate(0, 0, -0.05); g.rotateY(-Math.PI / 2); return g; })(),
  };
  function between(m, a, b) { tmp.copy(b).sub(a); const l = tmp.length() || 0.001; m.position.copy(a).addScaledVector(tmp, 0.5); m.scale.set(1, l, 1); m.quaternion.setFromUnitVectors(UP, tmp.divideScalar(l)); }
  // 두 마디 역기구학: 뿌리 a 에서 목표 t 로, pole 쪽으로 굽힌다 (t 는 닿는 범위로 잘린다)
  function bend(a, t, len, pole, out) {
    tmp.copy(t).sub(a); let d = tmp.length() || 0.001; const max = len * 1.995;
    if (d > max) { t.copy(a).addScaledVector(tmp, max / d); d = max; }
    tmp.normalize(); tmp2.copy(pole).addScaledVector(tmp, -pole.dot(tmp)).normalize();
    return out.copy(a).addScaledVector(tmp, d / 2).addScaledVector(tmp2, Math.sqrt(Math.max(0, len * len - d * d / 4)));
  }
  function makePlayer(o) {
    const g = new T.Group(); scene.add(g);
    const M = { skin: toon(o.skin), shirt: toon(o.shirt), trim: toon(o.trim), shorts: toon(o.shorts), hair: toon(o.hair), shoe: toon(o.shoe), sock: toon('#fff') };
    const limb = (a, b, m) => inked(GEO.limb(a, b), m, g), knob = (r, m) => { const k = inked(GEO.ball, m, g); k.scale.setScalar(r); return k; };
    const body = new T.Group(); g.add(body);
    const torso = inked(GEO.torso, M.shirt, body); torso.scale.z = 0.66;
    const hips = inked(GEO.hips, M.shorts, g); hips.scale.z = 0.8;
    const num = tex(128, 128, c => { c.font = '900 104px Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = o.ink; c.fillText(o.num, 64, 70); });
    for (const s of [1, -1]) { const n = add(new T.PlaneGeometry(0.25, 0.25), new T.MeshBasicMaterial({ map: num, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }), 0, 0.29, s * 0.153, body); n.rotation.y = s > 0 ? 0 : Math.PI; }
    const neck = limb(0.06, 0.07, M.skin);
    const head = new T.Group(); g.add(head);
    const sk = inked(GEO.ball, M.skin, head); sk.scale.set(0.135, 0.16, 0.145);
    for (const s of [-1, 1]) {
      const e = add(GEO.ball, flat('#1a1530'), s * 0.05, 0.012, 0.137, head); e.scale.set(0.017, 0.025, 0.012);
      const b = add(new T.BoxGeometry(0.055, 0.013, 0.015), M.hair, s * 0.052, 0.058, 0.136, head); b.rotation.z = s * 0.14;
      const ear = add(GEO.ball, M.skin, s * 0.135, 0, 0, head); ear.scale.set(0.022, 0.036, 0.026);
    }
    const nose = add(GEO.ball, M.skin, 0, -0.022, 0.148, head); nose.scale.set(0.018, 0.02, 0.02);
    add(new T.BoxGeometry(0.05, 0.01, 0.01), flat('#8a3b30'), 0, -0.072, 0.129, head);
    if (o.style === 'band') {
      const h = inked(new T.SphereGeometry(1, 20, 12, 0, 7, 0, 1.45), M.hair, head); h.scale.set(0.152, 0.185, 0.162); h.position.set(0, 0.02, -0.012); h.rotation.x = -0.28;
      const bd = add(new T.CylinderGeometry(0.147, 0.15, 0.042, 24, 1, true), M.trim, 0, 0.075, 0, head); bd.scale.z = 1.05; bd.rotation.x = -0.08; bd.material.side = T.DoubleSide;
    } else {
      const top = inked(GEO.ball, M.hair, head); top.scale.set(0.15, 0.09, 0.155); top.position.set(0, 0.12, -0.02);
      const bk = inked(new T.SphereGeometry(1, 20, 12, 0, 7, 0, 1.5), M.hair, head); bk.scale.set(0.146, 0.17, 0.155); bk.position.z = -0.014; bk.rotation.x = -0.5;
      const bun = inked(GEO.ball, M.hair, head); bun.scale.setScalar(0.07); bun.position.set(0, 0.2, -0.09);
    }
    const arms = [1, -1].map(s => ({ s, sh: knob(0.078, M.shirt), up: limb(0.052, 0.06, M.skin), el: knob(0.052, M.skin), lo: limb(0.04, 0.052, s > 0 === (o.style === 'band') ? M.trim : M.skin), hand: knob(0.062, M.skin), pos: V(s * 0.35, 1, 0.1), v: V() }));
    const legs = [1, -1].map(s => ({ s, sleeve: limb(0.12, 0.135, M.shorts), up: limb(0.07, 0.085, M.skin), kn: knob(0.068, M.skin), lo: limb(0.045, 0.066, M.skin), sock: limb(0.054, 0.056, M.sock), shoe: inked(GEO.shoe, M.shoe, g), v: V() }));
    return { g, body, hips, neck, head, arms, legs, phase: 0, crouch: 0.05, lean: V(), tilt: 0, sp: 0 };
  }
  const rigs = [
    makePlayer({ skin: '#f3bd93', shirt: '#ffd23c', trim: '#ff5546', shorts: '#fff', hair: '#2b1d1a', shoe: '#ff5546', ink: '#1f3fc4', num: '1', style: 'band' }),
    makePlayer({ skin: '#a96a48', shirt: '#ff5546', trim: '#ffd23c', shorts: '#2b1c5a', hair: '#1b1420', shoe: '#fff', ink: '#fff', num: '7', style: 'bun' }),
  ];
  // 내 선수 발밑 고리: 남은 체력
  const ringGeo = new T.RingGeometry(0.46, 0.54, 48, 1), ring = add(ringGeo, flat('#fff', { transparent: true, opacity: 0.95, depthWrite: false }), 0, 0.014, 0);
  ring.rotation.x = -Math.PI / 2;

  const hipP = V(), sh = V(), a1 = V(), b1 = V(), tgt = V(), pole = V(), kn = V();
  const ease = (a, b, r, dt) => a + (b - a) * Math.min(1, r * dt);
  function pose(p, r, dt) {
    const has = Sim.has(p), act = p.act, s = Math.sin(p.yaw), c = Math.cos(p.yaw), air = Sim.airborne(p);
    const lx = -(p.vx * c) + p.vz * s, lz = p.vx * s + p.vz * c, sp = Math.hypot(lx, lz); // 선수 기준 속도 (오른쪽, 앞)
    r.g.position.set(p.x, p.y, p.z); r.g.rotation.y = p.yaw + Sim.turn(p);
    const defend = !has && B.state === 'held' && Sim.hoopDist(p) < 9;
    r.sp = ease(r.sp, sp, 12, dt);
    r.phase += dt * (3.4 + r.sp * 1.75) * (r.sp > 0.25 ? 1 : 0);
    let crouch = has ? 0.13 : defend ? 0.17 : 0.05, fx = 0, fz = 0.1 + Math.min(0.24, Math.max(0, lz) * 0.045);
    if (defend) fz = 0.2;
    if (act === 'shot') { crouch = p.t < Sim.SHOT.gather ? 0.24 : 0; fz = 0; }
    if (act === 'shot' && p.d.v === 'fade') fz = p.t < 0.12 ? 0.05 : -0.26;
    if (act === 'stepback') { crouch = 0.22; fz = -0.1; }
    if (act === 'spin') { crouch = 0.2; fz = 0.16; }
    if (act === 'fake') { crouch = 0.1; fz = 0; }
    if (act === 'cross') { crouch = 0.27; fz = 0.24; fx = -(p.d.dx * c) + p.d.dz * s; fx *= 0.22; }
    if (act === 'steal') { crouch = 0.24; fz = 0.42; }
    if (p.box) { crouch = 0.3; fz = -0.12; }
    if (act === 'push') { crouch = 0.18; fz = 0.34; }
    if (act === 'hold') { crouch = 0.2; fz = 0.2; }
    if (act === 'block') { crouch = air ? 0 : 0.2; fz = p.d.v === 'chase' && air ? 0.22 : 0.02; }
    if (['layup', 'dunk', 'floater'].includes(act)) { crouch = air ? 0.02 : 0.14; fz = act === 'dunk' ? 0.06 : 0.1; if (p.d.v === 'hook') fx = p.hand * -0.16; if (p.d.v === 'euro' && !air) { crouch = 0.24; fx = p.d.sd * (p.t / p.d.dur < 0.34 ? -0.24 : 0.24); } }
    if (act === 'stumble') { crouch = p.d.fall ? 0.62 * Math.min(1, p.t * 4) * (p.t > p.d.len - 0.3 ? (p.d.len - p.t) / 0.3 : 1) : 0.24; fz = p.d.fall ? -0.25 : -0.12; fx = p.d.side * 0.25; }
    const cheer = G.phase !== 'live' && G.cheer === p.i && !act && !air;
    r.crouch = ease(r.crouch, crouch, 14, dt); r.lean.x = ease(r.lean.x, fx + lx * 0.012, 12, dt); r.lean.z = ease(r.lean.z, fz, 12, dt);
    const bob = r.sp > 0.4 && !air ? Math.abs(Math.sin(r.phase)) * 0.035 : 0;
    hipP.set(0, 0.99 - r.crouch + bob, -r.lean.z * 0.35);
    // 몸통
    r.hips.position.copy(hipP); r.body.position.copy(hipP); r.body.position.y += 0.04;
    r.body.rotation.set(r.lean.z * 1.15, 0, r.lean.x * 1.3 * 1);
    r.body.rotation.y = Math.sin(r.phase) * 0.12 * Math.min(1, r.sp / 3);
    const local = (x, y, z, out) => out.set(-x, y, z).applyEuler(r.body.rotation).add(r.body.position);
    local(0, 0.55, 0, a1); local(0, 0.65, 0.015, b1); between(r.neck, a1, b1);
    local(0, 0.77, 0.03, r.head.position); r.head.rotation.set(act === 'shot' || act === 'layup' || act === 'floater' ? -0.3 : 0.05, 0, 0);

    // 팔 (x 는 선수 오른쪽이 +, 메시 좌표에서는 부호가 뒤집힌다)
    const bl = has ? Sim.heldLocal(p) : null;
    for (const a of r.arms) {
      local(a.s * 0.225, 0.47, 0, sh);
      const sw = Math.sin(r.phase + (a.s > 0 ? Math.PI : 0)) * Math.min(1, r.sp / 4);
      let x = a.s * 0.3, y = 1.02 - r.crouch * 0.8 + Math.abs(sw) * 0.12, z = 0.12 + sw * 0.32, q = 16;
      pole.set(-a.s * 0.5, -0.4, -0.8);
      if (defend) { x = a.s * 0.62; y = 1.22; z = 0.3; pole.set(-a.s, -0.6, -0.4); }
      if (has) {
        const main = a.s === p.hand;
        if (!act) { if (main) { x = bl[0]; y = Math.max(0.74, bl[1] + 0.13); z = bl[2]; q = 40; } else { x = a.s * 0.42; y = 1.05; z = 0.36; } }
        else if (act === 'cross') { const near = Math.sign(bl[0] || 1) === a.s; x = near ? bl[0] : a.s * 0.36; y = near ? Math.max(0.55, bl[1] + 0.12) : 0.72; z = 0.44; q = 40; }
        else if (act === 'shot' || act === 'fake') { x = bl[0] + (a.s > 0 ? 0.03 : -0.13); y = bl[1] - (a.s > 0 ? 0.09 : 0.02); z = bl[2] - (a.s > 0 ? 0.08 : 0); q = 40; pole.set(-a.s * 0.35, -0.5, 0.8); }
        else if (act === 'spin') { x = bl[0] + a.s * 0.12; y = bl[1]; z = bl[2]; q = 40; pole.set(-a.s * 0.8, -0.3, 0); }
        else if (act === 'stepback') { if (main) { x = bl[0]; y = Math.max(0.6, bl[1] + 0.12); z = bl[2]; q = 40; } else { x = a.s * 0.4; y = 1.05; z = 0.35; } }
        else if (main || (act === 'dunk' && y < 1.4) || (act === 'layup' && !air)) { x = bl[0] + (main ? 0.02 : a.s * 0.13); y = bl[1] - 0.1; z = bl[2]; q = 40; pole.set(-a.s * 0.4, -0.5, 0.6); }
        else { x = a.s * 0.45; y = 1.25; z = 0.3; }
      } else if (act === 'shot' || act === 'floater' || act === 'layup') {
        if (a.s === (act === 'shot' ? 1 : p.hand)) { x = a.s * 0.15; y = 2.16; z = 0.42; } else { x = a.s * 0.3; y = 1.7; z = 0.3; }
      } else if (act === 'dunk') { if (p.d.hang > 0) { x = a.s === p.hand ? 0 : a.s * 0.3; y = a.s === p.hand ? RIM_Y - p.y : 1.3; z = a.s === p.hand ? 0.32 : 0.25; q = 40; } }
      else if (act === 'block') { x = a.s * (a.s > 0 ? 0.12 : 0.3); y = a.s > 0 ? 2.3 : 1.9; z = 0.3; q = 24; pole.set(-a.s, 0, 0.5); }
      else if (act === 'steal') { const k = Math.sin(Math.min(1, p.t / 0.32) * 3.14); if (a.s > 0) { x = 0.1; y = 0.85; z = 0.35 + 0.5 * k; q = 30; } }
      else if (act === 'push') { const k = Math.sin(Math.min(1, p.t / 0.3) * 3.14); x = a.s * 0.17; y = 1.12; z = 0.28 + 0.42 * k; q = 34; }
      else if (act === 'hold') { x = a.s > 0 ? 0.08 : -0.3; y = a.s > 0 ? 1 : 1.1; z = a.s > 0 ? 0.62 : 0.25; q = 30; }
      else if (p.box) { x = a.s * 0.66; y = 1.0; z = -0.08; pole.set(-a.s, 0.2, 0.3); }
      else if (act === 'stumble') { x = a.s * 0.65; y = 1.3 - r.crouch + 0.2 * Math.sin(p.t * 22 + a.s); z = -0.1; }
      else if (cheer) { x = a.s * 0.35; y = 1.95 + 0.1 * Math.sin(G.time * 14); z = 0.1; }
      else if (B.state !== 'held' && G.phase === 'live' && Math.hypot(B.x - p.x, B.z - p.z) < 1.4) { x = a.s * 0.18; y = clamp(B.y - p.y, 0.7, 2.1); z = 0.45; }
      tgt.set(-x, y, z);
      a.pos.lerp(tgt, Math.min(1, q * dt)); a1.copy(a.pos);
      bend(sh, a1, ARM, pole, kn);
      a.sh.position.copy(sh); between(a.up, sh, kn); a.el.position.copy(kn); between(a.lo, kn, a1); a.hand.position.copy(a1);
    }
    // 다리
    for (const l of r.legs) {
      const ph = r.phase + (l.s > 0 ? 0 : Math.PI), k = Math.min(1, r.sp / 1.2), st = Math.min(0.42, 0.1 + r.sp * 0.065) * k, dir = r.sp > 0.25 ? 1 / (sp || 1) : 0;
      let x = l.s * (p.box ? 0.33 : defend ? 0.27 : 0.15 + r.crouch * 0.4), y = Math.max(0, Math.cos(ph)) * (0.1 + r.sp * 0.03) * k, z = 0;
      x += Math.sin(ph) * st * lx * dir * (defend ? 0.7 : 1); z += Math.sin(ph) * st * lz * dir;
      if (act === 'shot' || act === 'fake') { x = l.s * 0.17; y = air ? -0.06 : 0; z = l.s > 0 ? 0.06 : -0.04; if (p.d.v === 'fade' && air) { z = l.s > 0 ? 0.42 : 0.12; y = l.s > 0 ? 0.2 : 0; } }
      else if (act === 'stepback') { x = l.s * 0.24; z = l.s === p.hand ? -0.28 : 0.3; y = l.s === p.hand ? 0 : 0.07; }
      else if (act === 'cross') { x = l.s * 0.36; z = l.s * p.d.to * 0.2; y = l.s === p.d.to ? 0.08 : 0; }
      else if (act === 'stumble') { x = l.s * 0.3; z = p.d.fall ? 0.5 : l.s * 0.25; y = p.d.fall && r.crouch > 0.4 ? 0.12 : 0; }
      else if (air) { const lead = l.s !== p.hand; if (act === 'layup' || act === 'dunk') { x = l.s * 0.16; y = lead ? 0.44 : 0.05; z = lead ? 0.24 : -0.3; } else if (p.d.v === 'chase') { x = l.s * 0.16; y = l.s > 0 ? 0.3 : 0.12; z = l.s > 0 ? -0.1 : -0.5; } else { x = l.s * 0.16; y = 0.04; z = -0.12; } }
      l.v.lerp(tgt.set(-x, y, z), Math.min(1, 26 * dt));
      a1.set(hipP.x - l.s * 0.095, hipP.y - 0.04, hipP.z); b1.copy(l.v); b1.y += 0.1;
      pole.set(-l.s * 0.22, 0.1, 1); bend(a1, b1, LEG * 0.96, pole, kn);
      between(l.up, a1, kn); l.kn.position.copy(kn); between(l.lo, kn, b1);
      tgt.copy(a1).lerp(kn, 0.86); between(l.sleeve, a1, tgt);
      tgt.copy(b1).lerp(kn, 0.36); between(l.sock, tgt, b1);
      l.shoe.position.copy(b1); l.shoe.position.y -= 0.1; l.shoe.rotation.set(y > 0.02 || air ? 0.4 : 0, -l.s * 0.14, 0);
    }
  }

  const RED = lin('#ff5546'), WHITE = lin('#fff');
  /* ---------- 카메라와 화면 ---------- */
  const focus = V(0, 0, 7), look = V(); let shake = 0, rimHit = 0, swish = 0, portrait = false, orbit = 0;
  function resize() {
    const w = innerWidth, h = innerHeight; gl.setPixelRatio(ratio); gl.setSize(w, h, false);
    cam.aspect = w / h; portrait = w < h; cam.fov = portrait ? 62 : 46; cam.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();
  // 공과 두 선수가 화면 안(점수판과 버튼을 뺀 자리)에 들어올 때까지 뒤로 물러난다
  let zoom = 1; const base = V(), pt = V(), eye = V();
  function fits(k) {
    eye.copy(base).sub(look).multiplyScalar(k).add(look); cam.position.copy(eye); cam.lookAt(look); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    const see = (x, y, z, mx, top, bot) => { pt.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); if (pt.z > -1) return false; pt.applyMatrix4(cam.projectionMatrix); return Math.abs(pt.x) < mx && pt.y < top && pt.y > -bot; };
    const [a, b] = G.P, side = portrait ? 0.88 : 0.82;
    // 가로 화면 아래 양쪽 구석은 스틱과 버튼 자리라 공이 거기 있으면 더 물러난다
    return see(B.x, B.y, B.z, side, 0.7, portrait ? 0.38 : 0.84) && (portrait || (pt.x < 0.3 && pt.x > -0.6) || pt.y > 0.1 || (pt.x < 0 && pt.y > -0.2)) && see(a.x, 0.9, a.z, side, 0.9, portrait ? 0.48 : 0.86) && see(b.x, 0.9, b.z, 0.94, 0.95, portrait ? 0.6 : 0.9);
  }
  function fit(dt) {
    base.copy(cam.position); let k = 1;
    while (k < 3.2 && !fits(k)) k += 0.06;
    zoom = ease(zoom, k, k > zoom ? 9 : 1.8, dt);
    cam.position.copy(base).sub(look).multiplyScalar(zoom).add(look);
  }
  function camera(dt) {
    const me = G.P[0], demo = G.mode === 'demo', held = B.state === 'held', o = held ? G.P[B.owner] : null;
    let fx = held ? o.x : B.x * 0.5 + me.x * 0.5, fz = held ? Math.max(o.z, G.P[1 - o.i].z - 0.5) : B.z * 0.4 + me.z * 0.6;
    if (!demo) { fx = fx * 0.6 + me.x * 0.4; fz = Math.max(fz, me.z - 0.3); }
    focus.x = ease(focus.x, clamp(fx, -5.5, 5.5), 3.6, dt); focus.z = ease(focus.z, clamp(fz, 1.6, 11), 3.6, dt);
    if (demo) {
      orbit += dt * 0.1; const a = Math.sin(orbit) * 0.5, R = portrait ? 11.5 : 12.5;
      cam.position.set(focus.x * 0.4 + Math.sin(a) * R, 2.5, 3 + Math.cos(a) * R); look.set(focus.x * 0.4, portrait ? 0.2 : -0.5, 2.2);
    } else {
      cam.position.set(focus.x * 0.82, portrait ? 4.5 : 3.5, focus.z + (portrait ? 6.6 : 6.1));
      look.set(focus.x * 0.6, portrait ? 1.0 : 1.35, focus.z - 3.2);
      fit(dt);
    }
    if (shake > 0) { shake -= dt; const s = shake * 0.22; cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s; }
    cam.lookAt(look);
  }
  let slowFrames = 0, last = V();
  function render(dt, realDt) {
    const sdt = G.slow > 0 ? dt * 0.35 : dt, moving = G.mode !== 'pause';
    if (moving) G.P.forEach((p, i) => pose(p, rigs[i], sdt));
    ball.position.set(B.x, B.y, B.z);
    if (moving) { const dx = B.x - last.x, dz = B.z - last.z; ball.rotation.x += dz * 5 + (B.state === 'shot' ? -9 * sdt : 0); ball.rotation.z -= dx * 5; last.copy(ball.position); }
    dot.position.set(B.x, 0.012, B.z); dot.visible = B.state === 'loose' || (B.y > 1.3 && B.state !== 'held'); dot.scale.setScalar(B.state === 'loose' ? 1.6 * zoom : 1);
    const me = G.P[0]; ring.visible = G.mode !== 'demo'; ring.position.set(me.x, 0.014, me.z);
    ringGeo.setDrawRange(0, Math.round(me.stam / 100 * 48) * 6); ring.material.color.copy(me.stam < 20 ? RED : WHITE);
    rimHit = Math.max(0, rimHit - dt * 1.6); rimG.rotation.x = Math.sin(rimHit * 38) * rimHit * 0.13 + (G.P.some(p => p.act === 'dunk' && p.d.hang > 0) ? 0.1 : 0);
    if (swish > 0) { swish = Math.max(0, swish - dt * 1.5); const a = net.geometry.attributes.position, w = Math.sin(swish * 16) * swish; for (let i = 0; i < a.count; i++) { const y = netBase[i * 3 + 1], k = -y * 2.4; a.setXYZ(i, netBase[i * 3] * (1 + w * k * 0.7), y * (1 - w * 0.45), 0.38 + (netBase[i * 3 + 2] - 0.38) * (1 + w * k * 0.7)); } a.needsUpdate = true; }
    if (moving) camera(dt);
    sun.target.position.set(focus.x * 0.7, 0, focus.z - 2.5); sun.position.copy(sun.target.position).add(tmp.set(-7, 14, 6));
    gl.render(scene, cam);
    // 느린 기기에서는 해상도를 낮춘다
    slowFrames = realDt > 0.03 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    if (slowFrames > 50 && ratio > 0.8) { ratio = Math.max(0.75, ratio * 0.78); slowFrames = 0; resize(); }
  }
  const project = (x, y, z) => { tmp.set(x, y, z).project(cam); return [(tmp.x + 1) / 2 * innerWidth, (1 - tmp.y) / 2 * innerHeight]; };
  return { render, project, zoom: () => zoom, resize, kick: s => { shake = Math.max(shake, s); }, rim: v => { rimHit = Math.max(rimHit, v); }, net: () => { swish = 1; }, rigs, gl, cam };
})();
