// 경기 규칙, 선수 동작, 공 물리, AI. 화면과 무관하게 step(dt)만으로 돌아간다.
// 좌표: 림 중심이 (0, 3.05, 0), 하프라인 쪽이 +z, 단위는 미터.
const Sim = (() => {
  const RIM_Y = 3.05, RIM_R = 0.225, BALL_R = 0.12, GRAV = 9.8, ARC = 6.75, CORNER = 6.6;
  const BOUND = { x: 7.9, z0: -2.3, z1: 12.2 };
  const REACH = 2.25, CLOCK = 12;
  const SHOT = { gather: 0.16, ideal: 0.52, max: 0.8, perfect: 0.035, good: 0.09 };
  const FLOAT = { gather: 0.12, ideal: 0.36, max: 0.58, perfect: 0.04, good: 0.09 };
  const LEVELS = [
    { name: '쉬움', speed: 0.88, lag: 4.5, block: 0.32, delay: 0.3, bite: 0.7, steal: 0.12, crossSteal: 0.08, timing: 0.1, settle: 0.6, reb: 0.6, grab: 0.5, crash: 0.75, box: 0.1, rough: 0.12 },
    { name: '보통', speed: 0.96, lag: 7, block: 0.55, delay: 0.21, bite: 0.5, steal: 0.28, crossSteal: 0.2, timing: 0.065, settle: 0.35, reb: 0.42, grab: 0.55, crash: 0.85, box: 0.3, rough: 0.3 },
    { name: '어려움', speed: 1.02, lag: 11, block: 0.8, delay: 0.14, bite: 0.3, steal: 0.5, crossSteal: 0.35, timing: 0.035, settle: 0.12, reb: 0.24, grab: 0.62, crash: 1, box: 0.6, rough: 0.5 },
  ];

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hyp = Math.hypot, rnd = Math.random;
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.2832 * rnd());
  const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const dist = (a, b) => hyp(a.x - b.x, a.z - b.z);
  const hoopDist = p => hyp(p.x, p.z);
  const beyondArc = p => Math.abs(p.x) > CORNER || hoopDist(p) > ARC;

  let emit = () => {};
  const newInput = () => ({ mx: 0, mz: 0, sprint: false, shoot: false, jump: false, cross: false, layup: false, dunk: false, floater: false, fhold: false, steal: false, push: false, hold: false, box: false });
  const newStats = () => ({ fgm: 0, fga: 0, two: 0, dunk: 0, reb: 0, stl: 0, blk: 0, ankle: 0, foul: 0 });
  const newPlayer = i => ({ i, x: 0, y: 0, z: 6, vx: 0, vy: 0, vz: 0, yaw: Math.PI, act: null, t: 0, d: {}, hand: 1, stam: 100, cool: 0, box: 0, held: 0, heat: 0, dribble: 0, ai: { seen: null, tm: 0, side: 1, plan: 'drive', reactTo: null }, stats: newStats() });

  const G = {
    mode: 'demo', phase: 'check', wait: 0, target: 11, level: 1, score: [0, 0], last: 0, next: 0, cheer: -1, clock: CLOCK, slow: 0, time: 0,
    P: [newPlayer(0), newPlayer(1)], input: [newInput(), newInput()], human: [false, false],
    ball: { x: 0, y: 1, z: 6, vx: 0, vy: 0, vz: 0, state: 'held', owner: 0, shooter: 0, pts: 1, age: 0, grace: 0, rim: false, kind: '', spin: 0 },
  };
  const B = G.ball;
  const has = p => B.state === 'held' && B.owner === p.i;
  const other = p => G.P[1 - p.i];
  const airborne = p => p.y > 0.02;

  function reset(mode, opt = {}) {
    G.mode = mode;
    Object.assign(G, { score: [0, 0], target: opt.target || 11, level: opt.level ?? 1, time: 0, slow: 0 });
    G.human = [mode === 'play', !!opt.friend];
    G.input = [newInput(), newInput()];
    G.P.forEach(p => { p.stats = newStats(); p.heat = 0; });
    check(rnd() < 0.5 ? 0 : 1);
  }

  // 공격권을 받은 선수를 탑에 세우고 다시 시작
  function check(i) {
    const o = G.P[i], d = G.P[1 - i];
    for (const p of G.P) Object.assign(p, { y: 0, vx: 0, vy: 0, vz: 0, act: null, t: 0, d: {}, stam: 100, cool: 0, box: 0, held: 0 });
    Object.assign(o, { x: 0, z: 8, yaw: Math.PI, hand: 1 });
    Object.assign(d, { x: 0, z: 5.9, yaw: 0 });
    for (const p of G.P) p.ai = { seen: { x: other(p).x, z: other(p).z }, tm: 0.5, side: rnd() < 0.5 ? -1 : 1, plan: 'hold', reactTo: null };
    Object.assign(B, { state: 'held', owner: i, vx: 0, vy: 0, vz: 0, rim: false, age: 0, grace: 0 });
    Object.assign(G, { phase: 'check', wait: 0.8, last: i, cheer: -1, clock: CLOCK });
    placeHeld(o);
    emit('check', { i });
  }

  const start = (p, act, d = {}) => { p.act = act; p.t = 0; p.d = d; };

  function contest(p) {
    const o = other(p), d = dist(p, o);
    if (p.d.bump) return 1.2; // 슛하다 밀리거나 잡혔다
    if (o.act === 'stumble') return 0;
    let c = clamp((2 - d) / 1.3, 0, 1);
    const hd = hoopDist(p) || 1, front = ((o.x - p.x) * -p.x + (o.z - p.z) * -p.z) / (hd * (d || 1));
    if (front < -0.2) c *= 0.4;
    return c * (o.act === 'block' ? 1 : 0.6);
  }

  // 공을 림 근처의 목표점으로 던진다. err 는 목표에서 벗어나는 거리(표준편차), 실제 성공은 물리가 정한다.
  function launch(p, T, err, bias, kind, pts) {
    const hd = hyp(B.x, B.z) || 1, ux = -B.x / hd, uz = -B.z / hd;
    const along = gauss() * err + bias, side = gauss() * err * 0.7;
    const tx = ux * along - uz * side, tz = uz * along + ux * side;
    B.vx = (tx - B.x) / T; B.vz = (tz - B.z) / T; B.vy = (RIM_Y - B.y + 0.5 * GRAV * T * T) / T;
    Object.assign(B, { state: 'shot', shooter: p.i, owner: -1, age: 0, rim: false, kind, pts, grace: 0.35 });
    p.stats.fga++;
    emit('release', { i: p.i, kind });
  }

  function released(p) {
    const held = G.input[p.i], t = held.remote && !held.shoot ? clamp(held.held, SHOT.gather, SHOT.max) : Math.min(p.t, SHOT.max);
    const e = t - SHOT.ideal, d = p.d.dist, fade = p.d.v === 'fade', c = contest(p) * (fade ? 0.6 : 1);
    const perfect = Math.abs(e) < SHOT.perfect;
    let err = 0.052 + 0.0085 * d + c * 0.13 + Math.max(0, d - 7.6) * 0.045 + Math.max(0, Math.abs(e) - SHOT.perfect) * 0.75;
    if (perfect) err = 0.02 + c * 0.1 + Math.max(0, d - 8) * 0.03;
    if (fade && !perfect) err += 0.025;
    placeHeld(p);
    launch(p, 0.72 + 0.082 * d, err, clamp(e, -0.3, 0.3) * 0.5, p.d.v || 'jumper', p.d.pts);
    emit('timing', { i: p.i, grade: perfect ? 'perfect' : Math.abs(e) < SHOT.good ? 'good' : e < 0 ? 'early' : 'late', contest: c });
    p.d.done = true;
  }

  function canFinish(p, kind) {
    const d = hoopDist(p);
    if (kind === 'dunk') return d < 4.6 && p.z > -0.25 && p.stam >= 20;
    if (kind === 'layup') return d < 5;
    return d > 0.8 && d < 6;
  }

  function tryAct(p, inp) {
    const o = other(p);
    if (G.phase === 'live' && has(p)) {
      if (p.act === 'cross' && inp.cross && p.t > 0.08) return spin(p, inp);
      if (p.act === 'layup' && inp.layup && !p.d.done && !p.d.clutch && p.y > 0.1) { // 더블 클러치: 공중에서 공을 내렸다 다시 올린다
        const u = p.t / p.d.dur; p.d.dur = p.d.dur * 1.12 + 0.2; p.t = u * p.d.dur; p.d.clutch = p.t; p.d.v = 'clutch';
        return emit('move', { i: p.i, v: 'clutch' });
      }
    }
    if (p.act || airborne(p) || G.phase !== 'live') return;
    if (!has(p)) {
      if (inp.jump && p.held <= 0) { p.vy = G.human[p.i] ? 4.3 : 3.95; start(p, 'block', lunge(p, o)); if (p.d.v === 'chase') emit('move', { i: p.i, v: 'chase' }); p.stam = Math.max(0, p.stam - 10); emit('jump', { i: p.i }); }
      else if (inp.steal && p.cool <= 0) { start(p, 'steal'); emit('reach', { i: p.i }); }
      else if ((inp.push || inp.hold) && p.cool <= 0) { start(p, inp.push ? 'push' : 'hold'); p.stam = Math.max(0, p.stam - 15); emit('reach', { i: p.i }); }
      return;
    }
    if (inp.cross && p.cool <= 0) return crossover(p, inp);
    const wants = inp.shoot ? 'shot' : inp.dunk ? 'dunk' : inp.layup ? 'layup' : inp.floater ? 'floater' : null;
    if (!wants) return;
    const pts = beyondArc(p) ? 2 : 1, d = hoopDist(p);
    // 스틱 방향으로 기술이 갈린다. away: 골대 반대쪽, lat: 골대를 볼 때 옆쪽
    const hx = -p.x / (d || 1), hz = -p.z / (d || 1), away = -(inp.mx * hx + inp.mz * hz), lat = -inp.mx * hz + inp.mz * hx;
    if (wants === 'shot') {
      const fade = away > 0.5;
      start(p, 'shot', fade ? { dist: d, pts, v: 'fade', bx: -hx, bz: -hz } : { dist: d, pts });
      if (fade) emit('move', { i: p.i, v: 'fade' });
      return;
    }
    if (!canFinish(p, wants)) return emit('deny', { i: p.i, why: wants === 'dunk' && d < 4.6 && p.stam < 20 ? 'tired' : 'far' });
    if (wants === 'floater' && Math.abs(lat) > 0.55 && Math.abs(lat) > Math.abs(away) && d < 4.5) {
      p.hand = p.hand || 1; emit('move', { i: p.i, v: 'hook' });
      return start(p, 'floater', { dist: d, pts, v: 'hook', vx: p.vx * 0.55, vz: p.vz * 0.55 });
    }
    if (wants === 'floater') return start(p, 'floater', { dist: d, pts, vx: p.vx * 0.75, vz: p.vz * 0.75 });
    let ax = p.x / (d || 1), az = p.z / (d || 1);
    if (az < 0.3) { az = 0.3; ax = (Math.sign(p.x) || 1) * 0.954; }
    const r = wants === 'dunk' ? 0.5 : 0.8;
    let ex = ax * r, ez = az * r, v, sd = 0, extra = 0;
    if (wants === 'layup') {
      if (p.z < 2 && Math.abs(p.x) > 1 && inp.mx * -Math.sign(p.x) > 0.5) { v = 'reverse'; ex = -Math.sign(p.x) * 0.78; ez = 0.3; }
      else if (Math.abs(lat) > 0.5 && Math.abs(lat) > away && d > 1.8) {
        v = 'euro'; sd = Math.sign(lat); extra = 0.16;
        const ex2 = ax * 0.55 - hz * sd * 0.6, ez2 = Math.max(0.2, az * 0.55 + hx * sd * 0.6); ex = ex2; ez = ez2;
      }
    } else if (inp.sprint && d > 2.6 && dist(p, o) > 1.3) v = rnd() < 0.5 ? 'windmill' : 'turn';
    const run = hyp(p.x - ex, p.z - ez);
    if (wants === 'dunk') p.stam -= 20;
    start(p, wants, { sx: p.x, sz: p.z, ex, ez, pts, dist: d, v, sd, dur: clamp(run / (wants === 'dunk' ? 5.7 : 6.2), wants === 'dunk' ? (v ? 0.64 : 0.55) : 0.44, 0.85) + extra });
    if (v) emit('move', { i: p.i, v });
    p.hand = ex > 0.4 ? 1 : ex < -0.4 ? -1 : p.hand;
    if (dist(p, o) < 1) emit('squeak', {});
  }

  function crossover(p, inp) {
    const rx = -Math.cos(p.yaw), rz = Math.sin(p.yaw); // 선수 기준 오른쪽
    const lat = inp.mx * rx + inp.mz * rz;
    const side = Math.abs(lat) > 0.3 ? Math.sign(lat) : -p.hand;
    const d0 = hoopDist(p) || 1, away = (inp.mx * p.x + inp.mz * p.z) / d0;
    if (away > 0.55 && away > Math.abs(lat)) { // 스텝백
      p.stam = Math.max(0, p.stam - 10);
      start(p, 'stepback', { dx: p.x / d0, dz: p.z / d0, pow: p.stam > 5 ? 6.6 : 4.6 });
      emit('cross', { i: p.i }); emit('move', { i: p.i, v: 'stepback' });
      return shake(p, p.x / d0, p.z / d0, 1, 0.35);
    }
    const fwd = clamp(inp.mx * Math.sin(p.yaw) + inp.mz * Math.cos(p.yaw), -0.6, 0.8);
    let dx = rx * side + Math.sin(p.yaw) * fwd, dz = rz * side + Math.cos(p.yaw) * fwd;
    const n = hyp(dx, dz) || 1; dx /= n; dz /= n;
    const pow = p.stam > 12 ? 6.6 : 4.4;
    p.stam = Math.max(0, p.stam - 12);
    start(p, 'cross', { dx, dz, pow, from: p.hand, to: side });
    emit('cross', { i: p.i });
    shake(p, rx, rz, side, 0.5);
  }

  function spin(p, inp) {
    const d = hoopDist(p) || 1, hx = -p.x / d, hz = -p.z / d, side = p.d.to, rx = -Math.cos(p.yaw), rz = Math.sin(p.yaw);
    let dx = hx * 0.85 - rx * side * 0.55, dz = hz * 0.85 - rz * side * 0.55;
    const n = hyp(dx, dz) || 1, pow = p.stam > 14 ? 5.8 : 4;
    p.stam = Math.max(0, p.stam - 14);
    start(p, 'spin', { dx: dx / n, dz: dz / n, pow, sd: side, to: -side });
    emit('cross', { i: p.i }); emit('move', { i: p.i, v: 'spin' });
    shake(p, rx, rz, -side, 0.6);
  }

  // 수비가 가려는 쪽과 반대로 쏠려 있으면 중심을 잃는다
  function shake(p, rx, rz, side, base) {
    const o = other(p), gap = dist(p, o);
    if (gap < 2.5 && !o.act && !airborne(o)) {
      const lean = (o.vx * rx + o.vz * rz) * side;
      let len = 0;
      if (lean < -1.5 && rnd() < 0.7) len = 0.75;
      else if (!G.human[o.i] && lean < 1 && rnd() < LEVELS[G.level].settle * base) len = 0.4;
      if (len) {
        const fall = lean < -2.4 && rnd() < 0.35;
        start(o, 'stumble', { len: fall ? 1.3 : len, fall, side: -side });
        p.stats.ankle++;
        emit('ankle', { i: p.i, fall });
        if (fall) G.slow = 0.45;
      }
    }
  }

  function loose(vx, vy, vz, grace = 0.22) {
    Object.assign(B, { state: 'loose', owner: -1, vx, vy, vz, grace, age: 0 });
  }

  // 공격권이 넘어가면 플레이를 끊고 상대가 탑에서 새로 시작한다
  function turnover(to, why) {
    if (G.phase !== 'live') return;
    Object.assign(G, { phase: 'dead', wait: 1.2, next: to });
    emit('turnover', { to, why });
  }

  function stealCheck(p) {
    const o = other(p);
    if (!has(o) || dist(p, o) > 1.6 || airborne(o)) return false;
    const reach = hyp(B.x - p.x, B.z - p.z);
    let ch = 0.1 + (reach < 1 ? 0.16 : 0) + (hyp(o.vx, o.vz) > 4.6 ? 0.08 : 0);
    if (o.act === 'cross') ch = 0.48;
    if (o.act === 'fake') ch = 0.3;
    if (o.act === 'spin') ch = 0.06;
    if (o.act === 'stepback') ch = 0.12;
    if (rnd() > ch) return false;
    Object.assign(B, { state: 'held', owner: p.i, rim: false, shooter: -1 });
    p.dribble = 0;
    start(o, 'stumble', { len: 0.4, side: 1 });
    p.stats.stl++;
    emit('steal', { i: p.i });
    turnover(p.i, 'steal');
    return true;
  }

  // 길거리 반칙: 밀치기와 옷 잡기. 대개 그냥 넘어가지만 자주 쓸수록 파울이 불릴 확률이 오른다
  function rough(p) {
    const o = other(p), push = p.act === 'push', d = dist(p, o) || 0.01;
    if (G.phase !== 'live' || d > 1.35 || Math.abs(o.y - p.y) > 0.9) return;
    const shooting = threat(p, o);
    const call = (push ? 0.15 : 0.1) + 0.2 * p.heat + (shooting ? 0.45 : 0) + (push && o.box ? 0.15 : 0);
    p.heat = Math.min(3, p.heat + 1);
    if (rnd() < call) {
      p.stats.foul++;
      emit('foul', { i: p.i, shooting });
      if (shooting) return score(o.i, 1, 'foul', false);
      return turnover(o.i, 'foul');
    }
    emit('rough', { i: p.i, v: p.act });
    if (shooting) { o.d.bump = 1; return; }
    if (push) {
      const k = (o.box ? 2.4 : 4.4) / d;
      if (!o.act || !SHOTS.includes(o.act)) start(o, 'stumble', { len: o.box ? 0.22 : 0.45, side: 1 });
      o.vx = (o.x - p.x) * k; o.vz = (o.z - p.z) * k;
    } else { o.held = 0.75; o.vx *= 0.25; o.vz *= 0.25; }
  }

  // 사람이 슛 동작 중인 상대에게 블락을 뜨면 상대 쪽으로 몸을 날린다
  const SHOTS = ['shot', 'layup', 'dunk', 'floater'];
  const threat = (p, o) => B.state === 'held' ? has(o) && SHOTS.includes(o.act) : B.state === 'shot' && B.shooter === o.i && B.age < 0.25;
  // 돌파하는 상대보다 골대에서 멀리 있으면 뒤에서 쫓는 중
  const chasing = (p, o) => (o.act === 'layup' || o.act === 'dunk') && (has(o) ? !o.d.done : B.state === 'shot' && B.shooter === o.i && !B.rim && B.age < 0.22) && hoopDist(p) > hoopDist(o) + 0.25 && dist(p, o) < 4.6;
  const canBlock = p => { const o = other(p); return has(p) ? '' : chasing(p, o) ? 'chase' : threat(p, o) && dist(p, o) < 3 ? 'block' : ''; };
  function lunge(p, o) {
    const d = dist(p, o);
    const back = chasing(p, o);
    if (!threat(p, o) || (!back && (!G.human[p.i] || d > 3))) return { from: d };
    // 레이업과 덩크는 도착할 자리로 뛴다
    const drive = (o.act === 'layup' || o.act === 'dunk') && !o.d.done, fooled = o.d.sd && !o.d.cut, tx = fooled ? 0 : drive ? o.d.ex : o.x, tz = fooled ? 0.8 : drive ? o.d.ez : o.z;
    if (back) { // 체이스다운: 뒤에서 전속력으로 날아가 마무리 순간에 맞춰 닿는다
      const side = p.x > o.x ? 0.35 : -0.35, cx = o.d.ex * 0.8 + side, cz = o.d.ez * 0.8; // 공 옆으로 비켜 닿는다
      const m = hyp(cx - p.x, cz - p.z) || 1, lt = Math.max(0.16, o.d.done ? 0 : o.d.dur - o.t - 0.07), sp = Math.min(15, m / lt);
      p.vy = 4.8;
      return { from: d, v: 'chase', lt: lt + 0.05, lx: (cx - p.x) / m * sp, lz: (cz - p.z) / m * sp };
    }
    const n = hyp(tx - p.x, tz - p.z) || 1, sp = clamp((n - 0.55) / 0.3, 0, 5.5);
    return { from: d, lx: (tx - p.x) / n * sp, lz: (tz - p.z) / n * sp };
  }

  // 사람의 블락은 판정이 넉넉하고, AI는 손이 공에 가까워야 한다
  const BLOCK = { human: { side: 0.85, up: 0.75, late: 0.6, dunk: 0.2, low: 0.03 }, ai: { side: 0.48, up: 0.42, late: 0.45, dunk: 0.5, low: 0.12 } };
  const EVADE = { fade: 0.5, hook: 0.55, euro: 0.6, reverse: 0.6, clutch: 0.45 }; // 기술별로 블락이 성공할 비율
  function blockCheck(p) {
    const chase = p.d.v === 'chase', K = G.human[p.i] || chase ? BLOCK.human : BLOCK.ai;
    if (p.d.hit || p.y < K.low) return;
    const o = other(p);
    const inHand = has(o) && ['shot', 'layup', 'dunk', 'floater'].includes(o.act) && B.y > 1.9;
    const flying = B.state === 'shot' && B.shooter === o.i && !B.rim && B.age < K.late && (B.vy > 0 || B.age < 0.2 || (chase && B.age < 0.42));
    if (!inHand && !flying) return;
    const hx = p.x + Math.sin(p.yaw) * 0.3, hz = p.z + Math.cos(p.yaw) * 0.3, hy = p.y + REACH;
    if (hyp(B.x - hx, B.z - hz) > K.side || Math.abs(B.y - hy) > K.up) return;
    p.d.hit = true;
    if (o.act === 'dunk' && inHand && rnd() < K.dunk) return;
    // 멀리서 뛸수록 놓칠 수 있다
    const near = chase ? (G.human[p.i] ? 0.92 : 0.6) - Math.max(0, p.d.from - 2) * 0.09 : G.human[p.i] ? clamp(1.12 - (p.d.from - 1) * 0.26, 0.4, 1) : 1;
    if (rnd() > near * (EVADE[o.d.v] || 1)) return;
    if (chase) G.slow = Math.max(G.slow, 0.35);
    if (inHand) o.stats.fga++;
    const a = Math.atan2(B.x, B.z) + (rnd() - 0.5) * 1.6;
    loose(Math.sin(a) * 4.2, 1.8, Math.cos(a) * 4.2, 0.3);
    B.lastTouch = p.i;
    if (o.act) { o.d.done = true; o.d.blocked = true; }
    p.stats.blk++;
    emit('block', { i: p.i, v: chase ? 'chase' : '' });
  }

  function updatePlayer(p, inp, dt) {
    const o = other(p);
    p.cool -= dt; p.held = Math.max(0, p.held - dt); p.heat = Math.max(0, p.heat - 0.1 * dt);
    p.box = +(!!inp.box && !p.act && !airborne(p) && G.phase === 'live' && !has(p) && (B.state !== 'held' || SHOTS.includes(o.act)));
    tryAct(p, inp);
    p.t += dt;
    let wx = inp.mx, wz = inp.mz;
    const m = hyp(wx, wz);
    if (m > 1) { wx /= m; wz /= m; }
    if (G.phase !== 'live') wx = wz = 0;
    if (p.box && m < 0.2 && dist(p, o) < 2.2 && hoopDist(p) < hoopDist(o)) { // 스틱을 놓으면 상대와 골대 사이를 알아서 지킨다
      const h = hoopDist(o) || 1, k = Math.max(0, h - 0.9) / h;
      wx = clamp((o.x * k - p.x) * 4, -1, 1); wz = clamp((o.z * k - p.z) * 4, -1, 1);
    }
    const sprint = inp.sprint && p.stam > 1 && m > 0.3;
    p.stam = clamp(p.stam + (sprint ? -15 : 13) * dt, 0, 100);
    let sp = (sprint ? 6 : 4.2) * (has(p) ? 0.94 : 1);
    if (!G.human[p.i]) sp *= G.mode === 'demo' ? 1 : LEVELS[G.level].speed;
    if (p.held > 0) sp *= 0.35;
    if (p.box) sp *= 0.5;
    let acc = 11, free = true;

    switch (p.act) {
      case 'shot': {
        free = false; p.vx *= 1 - 7 * dt; p.vz *= 1 - 7 * dt;
        if (p.d.done) { if (p.d.v === 'fade' && airborne(p)) { p.vx = p.d.bx * 2.3; p.vz = p.d.bz * 2.3; } if (!airborne(p) && p.t > SHOT.ideal + 0.25) p.act = null; break; }
        if (p.t < SHOT.gather) { if (!inp.shoot && !(inp.remote && inp.held >= SHOT.gather)) { start(p, 'fake'); emit('fake', { i: p.i }); } break; }
        if (!p.d.up) { p.d.up = true; p.vy = 3.35; p.y = 0.021; }
        if (p.d.v === 'fade') { p.vx = p.d.bx * 2.7; p.vz = p.d.bz * 2.7; }
        if (!inp.shoot || p.t >= SHOT.max + (inp.remote ? 0.22 : 0)) released(p);
        break;
      }
      case 'fake':
        free = false; p.vx *= 1 - 7 * dt; p.vz *= 1 - 7 * dt;
        if (p.t > 0.26) p.act = null;
        break;
      case 'floater':
        free = false; p.vx = p.d.vx; p.vz = p.d.vz;
        if (p.t > 0.12 && !p.d.up) { p.d.up = true; p.vy = 3.1; p.y = 0.021; }
        if (!p.d.done && ((!inp.fhold && p.t > FLOAT.gather + 0.02) || p.t >= FLOAT.max + (inp.remote ? 0.22 : 0))) {
          const t = inp.remote && !inp.fhold ? clamp(inp.held, FLOAT.gather, FLOAT.max) : Math.min(p.t, FLOAT.max), e = t - FLOAT.ideal;
          const c = contest(p), d = hoopDist(p), perfect = Math.abs(e) < FLOAT.perfect;
          p.d.done = true; placeHeld(p);
          const err = 0.02 + Math.max(0, d - 4) * 0.02 + c * (p.d.v === 'hook' ? 0.03 : 0.05) + (perfect ? 0 : 0.03 + 0.016 * Math.abs(d - 3) + (Math.abs(e) - FLOAT.perfect) * 0.55);
          launch(p, 0.98 + 0.06 * d, err, perfect ? 0 : e * 0.45, p.d.v || 'floater', p.d.pts);
          emit('timing', { i: p.i, grade: perfect ? 'perfect' : Math.abs(e) < FLOAT.good ? 'good' : e < 0 ? 'early' : 'late', contest: c });
        }
        if (p.d.done && !airborne(p) && p.t > 0.4) p.act = null;
        break;
      case 'layup': case 'dunk': {
        free = false;
        const dunk = p.act === 'dunk', u = p.t / p.d.dur, J = dunk ? 1.12 : 0.68, t0 = dunk ? 0.38 : 0.42;
        if (p.d.done) {
          if (p.d.hang > 0) { p.d.hang -= dt; p.vx = p.vz = 0; p.vy = 0; }
          else { p.vx *= 1 - 3 * dt; p.vz *= 1 - 3 * dt; if (!airborne(p)) p.act = null; }
          break;
        }
        const k = clamp(u, 0, 1);
        let nx = p.d.sx + (p.d.ex - p.d.sx) * k, nz = p.d.sz + (p.d.ez - p.d.sz) * k;
        if (p.d.v === 'euro' || p.d.sd) { // 한 발은 반대로, 다음 발은 가려는 쪽으로
          const lx = p.d.ex - p.d.sx, lz = p.d.ez - p.d.sz, n = hyp(lx, lz) || 1, w = p.d.sd * (k < 0.34 ? -0.5 * Math.sin(k / 0.34 * 3.1416) : 0.6 * Math.sin((k - 0.34) / 0.66 * 3.1416));
          nx -= lz / n * w; nz += lx / n * w;
          if (k > 0.3 && !p.d.cut) { p.d.cut = true; emit('squeak', {}); shake(p, -lz / n, lx / n, p.d.sd, 0.7); }
        }
        p.vx = (nx - p.x) / dt; p.vz = (nz - p.z) / dt;
        if (u > t0) { p.y = Math.max(0.021, J * Math.sin(1.5708 * clamp((u - t0) / (1 - t0), 0, 1))); p.vy = 0; }
        if (u >= 1) {
          p.d.done = true; placeHeld(p);
          const c = contest(p) * (p.d.v === 'reverse' || p.d.v === 'clutch' ? 0.55 : 1);
          p.vx = -p.x * 0.6; p.vz = -p.z * 0.6;
          if (dunk) {
            const miss = rnd() < (o.act === 'block' ? c * 0.45 : c * 0.1);
            p.stats.fga++;
            Object.assign(B, { x: 0, z: 0.02, y: RIM_Y + 0.24, state: 'shot', shooter: p.i, owner: -1, age: 0, rim: true, kind: 'dunk', pts: p.d.pts, grace: 0.35, vx: 0, vy: -7, vz: 0 });
            if (miss) { B.vx = (rnd() - 0.5) * 3; B.vz = 2.2 + rnd() * 1.5; B.vy = 3.6; B.z = 0.3; emit('clank', { v: 6 }); }
            p.d.hang = miss ? 0.05 : 0.45;
            if (!miss) G.slow = Math.max(G.slow, 0.3);
            emit('slam', { i: p.i, miss });
          } else {
            launch(p, 0.5, 0.05 + c * 0.24 + Math.max(0, p.d.dist - 3.6) * 0.03, 0, p.d.v || 'layup', p.d.pts);
          }
        }
        break;
      }
      case 'cross': {
        free = false;
        const u = p.t / 0.32, w = p.d.pow * (1 - 0.45 * u);
        p.vx = p.d.dx * w; p.vz = p.d.dz * w;
        if (u > 0.5) p.hand = p.d.to;
        if (u >= 1) { p.act = null; p.cool = 0.16; p.dribble = 0; }
        break;
      }
      case 'stepback': {
        free = false;
        const u = p.t / 0.3, w = p.d.pow * (1 - 0.6 * u);
        p.vx = p.d.dx * w; p.vz = p.d.dz * w;
        if (u >= 1) { p.act = null; p.cool = 0.1; p.dribble = 0; p.vx *= 0.3; p.vz *= 0.3; }
        break;
      }
      case 'spin': {
        free = false;
        const u = p.t / 0.46;
        p.vx = p.d.dx * p.d.pow; p.vz = p.d.dz * p.d.pow;
        if (u > 0.5) p.hand = p.d.to;
        if (u >= 1) { p.act = null; p.cool = 0.25; p.dribble = 0; }
        break;
      }
      case 'steal':
        sp *= 0.6;
        if (p.t > 0.1 && !p.d.tried) { p.d.tried = true; p.d.ok = stealCheck(p); }
        if (p.t > 0.16 && !p.d.ok) sp *= 0.35;
        if (p.t > (p.d.ok ? 0.2 : 0.55)) { p.act = null; p.cool = 0.25; }
        break;
      case 'block':
        free = false; p.vx *= 1 - 1.5 * dt; p.vz *= 1 - 1.5 * dt;
        if (p.d.lx !== undefined && p.t < (p.d.lt || 0.3)) { p.vx = p.d.lx; p.vz = p.d.lz; }
        p.vx += wx * 5 * dt; p.vz += wz * 5 * dt;
        blockCheck(p);
        if (!airborne(p) && p.t > 0.2) { p.d.land = (p.d.land || 0) + dt; p.vx *= 0.9; p.vz *= 0.9; if (p.d.land > 0.13) p.act = null; }
        break;
      case 'push': case 'hold':
        sp *= 0.5;
        if (p.t > 0.09 && !p.d.tried) { p.d.tried = true; rough(p); }
        if (p.t > (p.act === 'push' ? 0.34 : 0.45)) { p.act = null; p.cool = 0.6; }
        break;
      case 'stumble':
        free = false; p.vx *= 1 - 4 * dt; p.vz *= 1 - 4 * dt;
        if (p.t > p.d.len) p.act = null;
        break;
    }
    if (free) {
      const k = Math.min(1, acc * dt);
      p.vx += (wx * sp - p.vx) * k; p.vz += (wz * sp - p.vz) * k;
    }
    p.x += p.vx * dt; p.z += p.vz * dt;
    const hanging = p.d.hang > 0, driving = (p.act === 'layup' || p.act === 'dunk') && !p.d.done;
    if (!hanging && !driving && (p.y > 0 || p.vy > 0)) {
      p.y += p.vy * dt; p.vy -= GRAV * dt;
      if (p.y <= 0) { p.y = 0; p.vy = 0; emit('land', { i: p.i }); }
    }
    p.x = clamp(p.x, -BOUND.x + 0.35, BOUND.x - 0.35); p.z = clamp(p.z, BOUND.z0 + 0.35, BOUND.z1 - 0.35);

    // 바라보는 방향
    let want;
    const v = hyp(p.vx, p.vz), toHoop = Math.atan2(-p.x, -p.z);
    if (has(p)) {
      want = toHoop;
      if (!p.act && v > 1.2) want = toHoop + clamp(angDiff(Math.atan2(p.vx, p.vz), toHoop), -1.15, 1.15) * 0.8;
    } else if (p.box) want = Math.atan2(p.x - o.x, p.z - o.z); // 등으로 막는다
    else if (B.state === 'held') want = Math.atan2(o.x - p.x, o.z - p.z);
    else want = p.act === 'shot' || p.act === 'floater' || p.act === 'layup' ? toHoop : Math.atan2(B.x - p.x, B.z - p.z);
    if (p.act !== 'stumble' && !(p.act === 'dunk' && p.d.done)) p.yaw += angDiff(want, p.yaw) * Math.min(1, 12 * dt);

    if (has(p)) {
      const before = p.dribble;
      if (!p.act || p.act === 'stumble') p.dribble += dt * (v > 4.5 ? 2.5 : 2.05);
      if (Math.floor(before + 0.5) !== Math.floor(p.dribble + 0.5)) emit('bounce', { v: 3 });
      placeHeld(p);
    }
  }

  // 들고 있는 공의 위치 (선수 기준 오른쪽 x, 위 y, 앞 z)
  function heldLocal(p) {
    const h = p.hand;
    const up = clamp((p.t - 0.05) / 0.2, 0, 1), s = up * up * (3 - 2 * up);
    switch (p.act) {
      case 'shot': return [0.12 * s + 0.3 * h * (1 - s), 0.95 + 1.17 * s, 0.34 - 0.06 * s];
      case 'fake': { const f = Math.sin(clamp(p.t / 0.26, 0, 1) * 3.1416); return [0.2 * h, 1 + 0.75 * f, 0.38]; }
      case 'floater': if (p.d.v === 'hook') return [(0.26 + 0.2 * s) * h, 0.95 + 1.42 * s, 0.24 - 0.16 * s]; return [0.24 * h, 0.95 + 1.3 * s, 0.32 + 0.08 * s];
      case 'layup': {
        const u = clamp(p.t / p.d.dur, 0, 1), k = clamp((u - 0.4) / 0.5, 0, 1);
        const dip = p.d.clutch ? 0.8 * Math.sin(clamp((p.t - p.d.clutch) / (p.d.dur * 0.95 - p.d.clutch), 0, 1) * 3.1416) : 0;
        const swing = p.d.v === 'euro' ? 0.34 * p.d.sd * (u < 0.34 ? -1 : 1) * Math.sin(clamp(u < 0.34 ? u / 0.34 : (u - 0.34) / 0.3, 0, 1) * 3.1416) : 0;
        return [0.28 * h * (swing ? 0.3 : 1) + swing, 1 + 1.28 * k * k * (3 - 2 * k) - dip, 0.36 + 0.12 * k];
      }
      case 'stepback': { const u = clamp(p.t / 0.3, 0, 1); return [0.36 * h, 0.13 + 0.62 * Math.abs(1 - 2 * u), 0.3]; }
      case 'spin': return [0.2 * h, 0.92, 0.3];
      case 'dunk': { if (p.d.v === 'windmill') { const w = clamp((p.t / p.d.dur - 0.28) / 0.66, 0, 1) * 9.4248; return [0.3 * h, 1.62 - 0.66 * Math.cos(w), 0.3 - 0.5 * Math.sin(w)]; }
        const u = clamp(p.t / p.d.dur, 0, 1), k = clamp((u - 0.35) / 0.45, 0, 1), e = clamp((u - 0.86) / 0.14, 0, 1); return [0.26 * h, 1 + 1.28 * k, 0.34 - 0.42 * Math.sin(k * 3.1416) * 0.7 + 0.2 * e]; }
      case 'cross': {
        const u = clamp(p.t / 0.32, 0, 1), a = p.d.from * 0.44, b = p.d.to * 0.44;
        const x = p.d.from === p.d.to ? a * (1 - 1.1 * Math.sin(u * 3.1416)) : a + (b - a) * u;
        return [x, 0.13 + 0.5 * Math.abs(1 - 2 * u), 0.46];
      }
    }
    const f = p.dribble % 1, q = 2 * f - 1; // f=0 손, f=.5 바닥
    return [0.42 * h, BALL_R + 0.72 * Math.pow(Math.abs(q), 0.75), 0.32];
  }
  // 스핀과 360 덩크에서 몸이 도는 각도
  function turn(p) {
    const e = (u, a, b) => { const k = clamp((u - a) / (b - a), 0, 1); return k * k * (3 - 2 * k) * 6.2832; };
    if (p.act === 'spin') return e(p.t / 0.46, 0, 1) * (p.d.sd > 0 ? -1 : 1);
    if (p.act === 'dunk' && p.d.v === 'turn') return e(p.t / p.d.dur, 0.3, 0.92);
    return 0;
  }
  function toWorld(p, l) {
    const a = p.yaw + turn(p), s = Math.sin(a), c = Math.cos(a);
    return [p.x - c * l[0] + s * l[2], p.y + l[1], p.z + s * l[0] + c * l[2]];
  }
  function placeHeld(p) {
    const w = toWorld(p, heldLocal(p));
    B.x = w[0]; B.y = w[1]; B.z = w[2]; B.vx = p.vx; B.vz = p.vz; B.vy = 0;
  }

  function bouncePoint(px, py, pz, r, e) {
    const dx = B.x - px, dy = B.y - py, dz = B.z - pz, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
    if (d >= r) return 0;
    const nx = dx / d, ny = dy / d, nz = dz / d, vn = B.vx * nx + B.vy * ny + B.vz * nz;
    B.x = px + nx * r; B.y = py + ny * r; B.z = pz + nz * r;
    if (vn < 0) { B.vx -= (1 + e) * vn * nx; B.vy -= (1 + e) * vn * ny; B.vz -= (1 + e) * vn * nz; }
    return Math.max(0, -vn);
  }

  function updateBall(dt) {
    B.age += dt; B.grace -= dt;
    if (B.state === 'held') return;
    const py = B.y;
    B.vy -= GRAV * dt;
    B.x += B.vx * dt; B.y += B.vy * dt; B.z += B.vz * dt;
    if (B.state !== 'net') {
      const hd = hyp(B.x, B.z);
      if (py >= RIM_Y && B.y < RIM_Y && hd < RIM_R - 0.02 && B.vy < 0 && (B.state === 'shot' || B.shooter >= 0)) {
        const swish = !B.rim;
        B.state = 'net'; B.vx *= 0.15; B.vz *= 0.15; B.vy = Math.max(B.vy * 0.45, -3.2);
        if (G.phase === 'live') score(B.shooter, B.pts, B.kind, swish);
        else emit('net', { swish });
      } else {
        const k = hd > 1e-4 ? RIM_R / hd : 0;
        let hit = k ? bouncePoint(B.x * k, RIM_Y, B.z * k, BALL_R + 0.012, 0.42) : 0;
        // 백보드
        hit = Math.max(hit, bouncePoint(clamp(B.x, -0.9, 0.9), clamp(B.y, 2.9, 3.95), clamp(B.z, -0.43, -0.38), BALL_R, 0.55));
        if (hit > 0.3) { if (!B.rim) B.rim = true; emit('clank', { v: hit }); }
        if (B.state === 'shot' && B.y < 2.7 && B.vy < 0 && (B.rim || hd > 0.4)) landShot();
      }
    } else { B.x *= 1 - 6 * dt; B.z *= 1 - 6 * dt; if (B.y < 2.4) { B.state = 'loose'; B.shooter = -1; B.vx = (rnd() - 0.5) * 0.8; B.vz = 0.5; } }
    if (B.y < BALL_R) {
      B.y = BALL_R;
      if (B.vy < -0.5) { emit('bounce', { v: -B.vy }); B.vy *= -0.7; } else B.vy = 0;
      B.vx *= 0.93; B.vz *= 0.93;
      if (B.state === 'shot') landShot();
    }
    if (Math.abs(B.x) > BOUND.x) { B.x = Math.sign(B.x) * BOUND.x; B.vx *= -0.55; emit('fence', {}); }
    if (B.z < BOUND.z0) { B.z = BOUND.z0; B.vz = Math.abs(B.vz) * 0.55; emit('fence', {}); }
    if (B.z > BOUND.z1) { B.z = BOUND.z1; B.vz = -Math.abs(B.vz) * 0.55; }

    if (G.phase !== 'live' || B.state !== 'loose' || B.grace > 0) return;
    let best = null, bd = 1;
    for (const p of G.P) {
      if (p.act === 'stumble' || (p.act && p.act !== 'block' && p.act !== 'steal')) continue;
      const d = hyp(B.x - p.x, B.z - p.z) / ((G.human[p.i] ? 0.8 : LEVELS[G.level].grab) + (p.box ? 0.15 : 0));
      if (d < bd && B.y < p.y + REACH + 0.1) { bd = d; best = p; }
    }
    if (best) grab(best);
  }

  // 슛이 빗나가 내려온 순간. 림도 백보드도 안 맞았으면 에어볼
  function landShot() {
    B.state = 'loose';
    if (!B.rim) turnover(1 - B.shooter, 'air');
  }

  function grab(p) {
    const changed = G.last !== p.i, rebound = B.rim;
    if (B.rim) p.stats.reb++;
    if (B.rim) G.clock = CLOCK;
    Object.assign(B, { state: 'held', owner: p.i, rim: false, shooter: -1 });
    p.dribble = 0; p.cool = 0.1; p.ai.tm = 0.15; p.ai.plan = 'hold';
    if (p.act === 'steal') p.act = null;
    emit('grab', { i: p.i, changed, rebound });
    if (changed) turnover(p.i, 'lost');
  }

  function score(i, pts, kind, swish) {
    const s = G.P[i].stats;
    G.score[i] += pts; if (kind !== 'foul') s.fgm++;
    if (pts === 2) s.two++;
    if (kind === 'dunk') s.dunk++;
    const win = G.score[i] >= G.target;
    G.phase = win && G.mode === 'play' ? 'over' : 'dead'; G.wait = kind === 'dunk' ? 2.1 : 1.7; G.next = 1 - i; G.cheer = i;
    emit('score', { i, pts, kind, swish, win });
  }

  function separate() {
    const [a, b] = G.P, dx = b.x - a.x, dz = b.z - a.z, d = hyp(dx, dz) || 0.01, R = a.box || b.box ? 0.92 : 0.72;
    if (d >= R || Math.abs(a.y - b.y) > 0.9 || a.d.v === 'chase' || b.d.v === 'chase') return;
    const push = R - d, nx = dx / d, nz = dz / d;
    const w = p => (['layup', 'dunk', 'spin'].includes(p.act) ? 0 : p.act === 'stumble' ? 1 : p.box ? 0.05 : has(p) ? 0.65 : 0.4);
    const wa = w(a), wb = w(b), sum = wa + wb || 1;
    a.x -= nx * push * wa / sum; a.z -= nz * push * wa / sum;
    b.x += nx * push * wb / sum; b.z += nz * push * wb / sum;
    for (const p of G.P) if (other(p).box && !p.box) { p.vx *= 0.94; p.vz *= 0.94; } // 등에 막히면 속도가 죽는다
  }

  /* ---------- AI: 사람과 똑같은 입력만 만든다 ---------- */
  function ai(p, inp, dt) {
    Object.assign(inp, newInput());
    if (G.phase !== 'live') return;
    const L = LEVELS[G.mode === 'demo' ? 1 : G.level], o = other(p), A = p.ai, d = hoopDist(p), gap = dist(p, o);
    const go = (x, z, sprint, stop = 0.12) => {
      const dx = x - p.x, dz = z - p.z, n = hyp(dx, dz);
      if (n < stop) return;
      const k = Math.min(1, n / 0.5); inp.mx = dx / n * k; inp.mz = dz / n * k; inp.sprint = sprint;
    };
    A.seen = A.seen || { x: o.x, z: o.z };
    const lk = Math.min(1, L.lag * dt);
    A.seen.x += (o.x - A.seen.x) * lk; A.seen.z += (o.z - A.seen.z) * lk;

    if (B.state !== 'loose') A.rb = L.reb * (0.7 + 0.6 * rnd());
    if (B.state === 'held') A.boxer = rnd() < L.box;
    if (!has(p) && B.state !== 'held') {
      const near = gap < 1.2 && !o.act && p.stam > 30;
      if (near && !p.box && rnd() < L.rough * (o.box ? 5 : 1) * dt) inp[rnd() < 0.6 ? 'push' : 'hold'] = true;
      if (B.state === 'shot') {
        inp.box = A.boxer && gap < 1.7 && d < hoopDist(o);
        if (B.shooter !== p.i) react(p, o, inp, L, dt, gap);
        const s = Math.sign(B.x) || 1;
        return go(clamp(B.x, -1, 1) * 0.7 + s * 0.3, 1.5, false, 0.3);
      }
      if ((A.rb -= dt) > 0) return;
      const T = 0.28;
      go(clamp(B.x + B.vx * T, -7.4, 7.4), clamp(B.z + B.vz * T, -1.9, 11.8), L.crash > 0.8, 0.05);
      inp.mx *= L.crash; inp.mz *= L.crash;
      if (hyp(B.x - p.x, B.z - p.z) < 0.8 && B.y > 2.4 && B.y < 3.1 && B.vy < 0 && rnd() < 6 * dt) inp.jump = true;
      return;
    }

    if (!has(p)) { // 수비
      react(p, o, inp, L, dt, gap);
      const od = hoopDist(A.seen) || 1, g = od > 7.5 ? 1.9 : od > 4 ? 1.25 : 0.85;
      const k = Math.max(0.15, od - g) / od, tx = A.seen.x * k, tz = A.seen.z * k;
      go(tx, tz, hyp(tx - p.x, tz - p.z) > 0.9 && p.stam > 15);
      if (gap < 1.5 && !o.act && rnd() < L.steal * dt) inp.steal = true;
      else if (gap < 1.2 && !o.act && hyp(o.vx, o.vz) > 3.5 && p.stam > 30 && rnd() < L.rough * 0.6 * dt) inp.hold = true;
      return;
    }

    // 공격
    if (p.act === 'shot') { inp.shoot = p.t < A.rel; return; }
    if (p.act === 'floater') { inp.fhold = p.t < A.frel; return; }
    if (p.act === 'cross' && A.spin && p.t > 0.12) { inp.cross = true; A.spin = false; return; }
    if (p.act === 'layup' && o.act === 'block' && gap < 1.4 && !p.d.clutch && rnd() < (G.level + 1) * 1.2 * dt) { inp.layup = true; return; }
    if (p.act) return;
    const ux = -p.x / (d || 1), uz = -p.z / (d || 1);
    const front = ((o.x - p.x) * ux + (o.z - p.z) * uz) / (gap || 1);
    const open = gap > 2 || o.act === 'stumble' || (front < 0.1 && gap > 0.8);
    const sideStick = k => { inp.mx = -uz * A.side * k; inp.mz = ux * A.side * k; }, back = () => { inp.mx = -ux; inp.mz = -uz; };
    const shoot = fake => { if (!fake && !open && d > 2) back(); inp.shoot = true; A.rel = fake ? 0.08 : SHOT.ideal + gauss() * L.timing; };
    A.frel = FLOAT.ideal + gauss() * L.timing * 0.75; inp.fhold = true;
    A.tm -= dt;
    if (G.clock < 2.2) {
      if (d < 3.2) inp.layup = true; else if (d < 4.8) inp.floater = true; else shoot(false);
      return;
    }
    if (open && d < 3.9 && A.plan !== 'hold') { if (canFinish(p, 'dunk') && rnd() < 0.5) { inp.dunk = true; inp.sprint = true; } else inp.layup = true; return; }
    if (A.tm <= 0) {
      const r = rnd();
      A.tm = 0.35 + rnd() * 0.5;
      if (open && d < 7.7 && d > 4 && r < 0.62) return shoot(false);
      if (d > 1.8 && d < 4.6 && r < 0.36) { if (r < 0.1) sideStick(1); inp.floater = true; return; }
      if (d > 2 && d < 4.8 && r < 0.56) { sideStick(1); inp.layup = true; return; }
      if (d < 3 && r < 0.75) { inp.layup = true; return; }
      if (d < 7.2 && gap < 1.8 && r > 0.93 && p.stam > 25) { back(); inp.cross = true; A.tm = 0.32; return; }
      if (d < 7.4 && r < 0.14) return shoot(rnd() < 0.45);
      if (gap < 2.3 && r < 0.66 && p.stam > 20) {
        A.side = -A.side; inp.cross = true;
        inp.mx = -uz * A.side; inp.mz = ux * A.side; A.plan = 'drive'; A.tm = 0.5; A.spin = rnd() < 0.3;
        return;
      }
      A.plan = d > 8.5 || r < 0.85 ? 'drive' : 'hold';
      if (rnd() < 0.3) A.side = -A.side;
    }
    if (A.plan === 'drive') {
      const off = open ? 0 : clamp(1.6 - gap * 0.35, 0.5, 1.15) * A.side;
      const c = Math.cos(off), s = Math.sin(off);
      let mx = ux * c - uz * s, mz = ux * s + uz * c;
      if (Math.abs(p.x) > 6.6 && Math.sign(mx) === Math.sign(p.x)) A.side = -A.side;
      inp.mx = mx; inp.mz = mz; inp.sprint = open || p.stam > 45;
    } else { inp.mx = -uz * A.side * 0.45; inp.mz = ux * A.side * 0.45; }
  }

  // 수비 AI가 슛 동작을 보고 블락을 뜰지 정한다
  function react(p, o, inp, L, dt, gap) {
    const A = p.ai, act = o.act;
    if (act !== A.reactTo) {
      if (act === 'fake') { if (A.jumpIn > 0 && rnd() > L.bite) A.jumpIn = 0; A.reactTo = act; }
      else {
        A.reactTo = act; if (B.state !== 'shot') A.jumpIn = 0;
        if (['shot', 'floater', 'layup', 'dunk'].includes(act) && rnd() < L.block)
          A.jumpIn = act === 'layup' || act === 'dunk' ? Math.max(0.05, o.d.dur - 0.3 + rnd() * L.delay) : L.delay + rnd() * 0.12;
        if (act === 'cross' && gap < 1.7 && rnd() < L.crossSteal) inp.steal = true;
      }
    }
    if (A.jumpIn > 0) { A.jumpIn -= dt; if (A.jumpIn <= 0 && (gap < 2.3 || (chasing(p, o) && gap < 3.6))) inp.jump = true; }
  }

  function step(dt) {
    if (G.mode === 'pause') return;
    if (G.slow > 0) { G.slow -= dt; dt *= 0.35; }
    G.time += dt;
    for (const p of G.P) if (!G.human[p.i]) ai(p, G.input[p.i], dt);
    for (const p of G.P) updatePlayer(p, G.input[p.i], dt);
    separate();
    if (B.state === 'held') placeHeld(G.P[B.owner]);
    updateBall(dt);
    if (G.phase === 'live') {
      if (B.state === 'held') {
        const p = G.P[B.owner];
        if (!airborne(p) && !['shot', 'layup', 'dunk', 'floater'].includes(p.act)) G.clock -= dt;
        if (G.clock <= 0) { G.clock = 0; G.phase = 'dead'; G.wait = 1.3; G.next = 1 - p.i; emit('violation', { i: p.i }); }
      }
    } else {
      G.wait -= dt;
      if (G.wait <= 0) {
        if (G.phase === 'check') { G.phase = 'live'; emit('live', {}); }
        else if (G.phase === 'dead') {
          if (G.mode === 'demo' && Math.max(...G.score) > 20) G.score = [0, 0];
          check(G.next);
        } else if (G.phase === 'over') { G.phase = 'done'; emit('over', { win: G.score[0] > G.score[1] }); }
      }
    }
    // 한 번 누름 입력은 한 스텝만 유효
    for (const p of G.P) if (G.human[p.i]) { const n = G.input[p.i]; n.jump = n.cross = n.layup = n.dunk = n.floater = n.steal = n.push = n.hold = false; }
  }

  return { G, B, step, canBlock, FLOAT, turn, threat, dist, placeHeld, reset, check, has, other, canFinish, airborne, hoopDist, beyondArc, heldLocal, SHOT, LEVELS, RIM_Y, RIM_R, BALL_R, BOUND, clamp, on: f => { emit = f; } };
})();
