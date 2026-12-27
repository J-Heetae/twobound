// 친구와 온라인 대결. 공개 MQTT 중계로 서로를 찾고, 되면 WebRTC로 두 기기를 직접 잇는다(안 되면 중계로 계속).
// 방장의 기기가 경기를 계산하고, 손님은 입력을 보내고 받은 장면을 그린다.
const Net = (() => {
  const { G, B, SHOT, FLOAT, clamp } = Sim;
  const onLocal = ['localhost', '127.0.0.1'].includes(location.hostname), q = new URLSearchParams(location.search);
  const BROKERS = onLocal && q.get('broker') ? [q.get('broker')] : ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://mqtt.eclipseprojects.io:443/mqtt'];
  const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478', 'stun:stun1.l.google.com:3478'] }];
  const available = onLocal || location.hostname.endsWith('github.io');
  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rand = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), v => LETTERS[v % 32]).join('');
  const r3 = v => Math.round(v * 1000) / 1000;

  const N = { role: null, code: '', available, linked: false, direct: false, broker: false, peer: null, heard: 0, fresh: 0 }; // heard: 마지막 신호, fresh: 마지막 경기 데이터
  let dcAt = 0, peerHears = false, tries = 0, held = []; // dcAt: 직접 연결로 마지막에 들은 때
  let me = '', clients = [], seen = new Set(), n = 0, pc = null, dc = null, cb = {}, timers = [], txSeq = 0, rxSeq = 0, sendAt = 0, boot = '', fullAt = 0, watching = null;
  const LOBBY = 'halfcourt-v1/lobby';

  /* ---------- 연결 ---------- */
  function script(src) { return new Promise((ok, no) => { if (window.mqtt) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); }); }
  async function open(role, code, handlers) {
    leave();
    fullAt = 0; early = []; echo = null; N.rtt = 0; tries = 0; boot = rand(6); // 새로 들어올 때마다 바뀌어, 상대가 순번을 처음부터 다시 센다
    try { me = sessionStorage.getItem('halfcourt-id') || ''; if (!me) sessionStorage.setItem('halfcourt-id', me = rand(10)); } catch (e) { me = rand(10); }
    Object.assign(N, { role, code: code || rand(6), linked: false, direct: false, broker: false, peer: null, heard: 0 });
    cb = handlers; txSeq = 0; rxSeq = 0; log = []; evId = 0; evSeen = -1; remote = null; R.shoot = 0;
    const my = N.code;
    await script('vendor/mqtt.min.js');
    if (N.code !== my || N.role !== role) return;
    connect();
    timers.push(setInterval(hello, 1200), setInterval(() => { if (!N.linked) return; const now = performance.now(); send({ boot, ping: 1, pt: Math.round(now), pe: echo ? Math.round(echo[0] + now - echo[1]) : 0 }); echo = null; }, 1000));
  }
  function connect() {
    const old = clients, topic = `halfcourt-v1/${N.code}`;
    clients = brokers(topic, c => { status(); hello(); }, status, (c, s) => { if (clients.includes(c)) relay(s); });
    old.forEach(c => c.end(true));
  }
  const brokers = (topic, up, down, got) => BROKERS.map(url => {
    const c = window.mqtt.connect(url, { clientId: 'hc' + rand(12), clean: true, keepalive: 15, reconnectPeriod: 1500, connectTimeout: 8000, queueQoSZero: false });
    c.on('connect', () => c.subscribe(topic, err => { if (!err) { c.ready = true; up(c); } }));
    c.on('close', () => { c.ready = false; down(c); });
    c.on('error', () => {});
    c.on('message', (t, buf) => { if (buf.length < 9000) got(c, buf.toString()); });
    return c;
  });
  // 메신저에 다녀오면 소켓이 살아 있는 척 죽어 있을 수 있어, 화면이 돌아오면 새로 잇는다
  let hidAt = 0;
  function back() {
    if (!N.role || !clients.length || !hidAt || performance.now() - hidAt < 2500) { hidAt = 0; return; }
    hidAt = 0; connect();
    if (pc && pc.connectionState !== 'connected') { pc.close(); pc = dc = null; N.direct = false; }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) hidAt = performance.now(); else back(); });
  addEventListener('online', () => { if (N.role && clients.length) connect(); });

  // 코드 없이 주소만 받은 친구도 찾을 수 있게, 기다리는 방을 알리고 듣는다
  async function watch(fn) {
    unwatch(); const w = watching = { fn, c: [], rooms: new Map() };
    try { await script('vendor/mqtt.min.js'); } catch (e) { return; }
    if (watching !== w) return;
    const tell = () => { for (const [k, t] of w.rooms) if (performance.now() - t > 5000) w.rooms.delete(k); fn([...w.rooms.keys()]); };
    w.c = brokers(LOBBY, () => {}, () => {}, (c, s) => {
      let m; try { m = JSON.parse(s); } catch (e) { return; }
      if (watching !== w || !m || !/^[A-Z2-9]{6}$/.test(m.code) || (w.rooms.size > 5 && !w.rooms.has(m.code))) return;
      if (m.open) w.rooms.set(m.code, performance.now()); else w.rooms.delete(m.code);
      tell();
    });
    w.t = setInterval(tell, 1500);
  }
  function unwatch() { if (!watching) return; clearInterval(watching.t); watching.c.forEach(c => c.end(true)); watching = null; }
  const announce = open => { const s = JSON.stringify({ code: N.code, open }); for (const c of clients) if (c.ready) c.publish(LOBBY, s); };
  const status = () => { N.broker = clients.some(c => c.ready); cb.status && cb.status(); };
  function publish(m) {
    const s = JSON.stringify({ ...m, from: me, mid: me + Date.now().toString(36) + n++ });
    // 밀린 소켓에 계속 쌓으면 갈수록 늦어지므로, 경기 데이터는 밀린 곳을 건너뛴다
    for (const c of clients) if (c.ready && !(m.k === 'd' && backlog(c) > 6000)) c.publish(`halfcourt-v1/${N.code}`, s);
  }
  const backlog = c => { const s = c.stream || {}; return (s.writableLength || 0) + ((s.socket && s.socket.bufferedAmount) || 0); };
  const hello = () => { if (document.hidden) return; if (N.role === 'host' && !N.linked) announce(true); if (N.role === 'guest' && !N.direct && (!N.linked || !dc)) publish({ k: 'hi' }); };
  function relay(s) {
    let m; try { m = JSON.parse(s); } catch (e) { return; }
    if (!m || typeof m.from !== 'string' || typeof m.mid !== 'string' || m.from === me || seen.has(m.mid)) return;
    seen.add(m.mid); if (seen.size > 400) seen.delete(seen.values().next().value);
    if (N.role === 'host') {
      if (m.k === 'hi') {
        // 링크를 다른 앱에서 다시 연 친구는 새 사람처럼 보인다. 먼저 온 쪽이 조용하면 자리를 넘긴다
        if (N.peer && N.peer !== m.from && silent() < 3500) return publish({ k: 'full', to: m.from });
        const first = N.peer !== m.from; N.peer = m.from; N.heard = performance.now();
        publish({ k: 'ok', to: m.from });
        if (first) tries = 0;
        if (first || !pc || pc.at < performance.now() - (tries < 4 ? 8000 : 45000)) offer();
        if (!N.linked) { announce(false); N.linked = true; cb.linked(); }
        return;
      }
      if (m.from !== N.peer) return;
    } else {
      if (m.to && m.to !== me) return;
      // 방금 다른 창에서 나온 본인일 수 있어 잠시 더 두드려 본다
      if (m.k === 'full') { fullAt = fullAt || performance.now(); if (performance.now() - fullAt > 6500) cb.full(); return; }
      if (m.k === 'ok') { N.peer = m.from; N.heard = performance.now(); if (!N.linked) { N.linked = true; cb.linked(); } return; }
      if (m.from !== N.peer) return;
    }
    if (m.k === 'sdp') return signal(m.d);
    if (m.k === 'ice') return addIce(m.d);
    if (m.k === 'd') return data(m.d);
    if (m.k === 'bye') { const was = cb.gone; leave(true); was && was(); }
  }
  function newPc() {
    if (pc) pc.close();
    if (!window.RTCPeerConnection) return null;
    pc = new RTCPeerConnection({ iceServers: ICE }); pc.at = performance.now();
    const mine = pc;
    pc.onconnectionstatechange = () => { if (mine !== pc) return;
      // 'disconnected' 는 잠깐일 수 있다. 채널은 두고 중계로 함께 보내다가 돌아오면 그대로 쓴다
      if (['failed', 'closed'].includes(mine.connectionState)) { dc = null; mine.at = 0; }
      N.direct = !!dc && dc.readyState === 'open' && mine.connectionState === 'connected'; status();
    };
    // 주소 후보는 찾는 대로 바로 보낸다
    pc.onicecandidate = e => { if (mine === pc && e.candidate) publish({ k: 'ice', d: { g: mine.gen, c: e.candidate.toJSON() } }); };
    held = [];
    return pc;
  }
  let early = []; // 제안보다 먼저 도착한 후보
  function addIce(d) {
    if (!d || !d.c) return;
    if (!pc || pc.gen !== d.g) { early.push(d); if (early.length > 40) early.shift(); return; }
    if (!pc.remoteDescription) held.push(d.c); else pc.addIceCandidate(d.c).catch(() => {});
  }
  function flushIce(p) { for (const c of held) p.addIceCandidate(c).catch(() => {}); held = []; for (const d of early) if (d.g === p.gen) p.addIceCandidate(d.c).catch(() => {}); early = early.filter(d => d.g !== p.gen); }
  // 끝난 연결에서 늦게 도착한 메시지는 버린다
  function wire(ch) {
    const mine = pc;
    ch.onopen = () => { if (mine !== pc) return; dc = ch; dcAt = performance.now(); peerHears = true; N.direct = true; tries = 0; status(); };
    ch.onclose = () => { if (dc === ch) { dc = null; N.direct = false; status(); } };
    ch.onmessage = e => { if (mine === pc && N.role && typeof e.data === 'string' && e.data.length < 9000) { let m; try { m = JSON.parse(e.data); } catch (x) { return; } if (m && m.bye) { const was = cb.gone; leave(true); was && was(); } else { dcAt = performance.now(); data(m); } } };
  }
  async function offer() {
    const p = newPc(); if (!p) return;
    p.gen = rand(5); tries++;
    try { wire(p.createDataChannel('g', { ordered: false, maxRetransmits: 0 })); const o = await p.createOffer(); if (p !== pc) return; publish({ k: 'sdp', d: { type: 'offer', sdp: o.sdp, g: p.gen } }); await p.setLocalDescription(o); } catch (e) {}
  }
  async function signal(d) {
    try {
      if (d.type === 'offer' && N.role === 'guest') {
        const p = newPc(); if (!p) return; p.gen = d.g; p.ondatachannel = e => wire(e.channel);
        await p.setRemoteDescription({ type: 'offer', sdp: d.sdp }); flushIce(p);
        const a = await p.createAnswer(); if (p !== pc) return;
        publish({ k: 'sdp', d: { type: 'answer', sdp: a.sdp, g: d.g } }); await p.setLocalDescription(a);
      } else if (d.type === 'answer' && N.role === 'host' && pc && pc.gen === d.g) { const p = pc; for (let i = 0; i < 20 && p.signalingState !== 'have-local-offer'; i++) await new Promise(ok => setTimeout(ok, 25)); await p.setRemoteDescription({ type: 'answer', sdp: d.sdp }); flushIce(p); }
    } catch (e) {}
  }
  let relayAt = 0, echo = null;
  function send(d) {
    d.q = ++txSeq;
    // 직접 연결이 조용해지면 끊겼다고 판정될 때까지 기다리지 않고 바로 중계로도 보낸다
    const open = dc && dc.readyState === 'open', hears = open && performance.now() - dcAt < 450;
    d.h = hears ? 1 : 0;
    if (open && dc.bufferedAmount < 20000) { try { dc.send(JSON.stringify(d)); } catch (e) {} }
    if (!hears || !peerHears) { const t = performance.now(); if (t - relayAt > 60 || d.ping) { relayAt = t; publish({ k: 'd', d }); } }
  }
  function data(d) {
    if (!d || typeof d !== 'object') return;
    if (d.boot !== N.peerBoot) { N.peerBoot = d.boot; rxSeq = 0; remote = null; } // 상대가 새로고침함
    if (!(d.q > rxSeq)) return;
    rxSeq = d.q; N.heard = performance.now(); peerHears = d.h === 1;
    if (d.pt) echo = [d.pt, performance.now()];
    if (d.pe) N.rtt = Math.round(0.7 * (N.rtt || performance.now() - d.pe) + 0.3 * (performance.now() - d.pe));
    if (d.ping) return;
    N.fresh = N.heard;
    if (N.role === 'host') fromGuest(d); else fromHost(d);
  }
  function leave(quiet) {
    if (N.role === 'host' && !N.linked) announce(false);
    if (N.role && !quiet) { try { if (dc && dc.readyState === 'open') dc.send('{"bye":1}'); publish({ k: 'bye' }); } catch (e) {} }
    timers.forEach(clearInterval); timers = [];
    const old = clients, op = pc; clients = []; pc = dc = null;
    setTimeout(() => { old.forEach(c => c.end()); if (op) op.close(); }, 150);
    Object.assign(N, { role: null, linked: false, direct: false, peer: null });
  }
  const silent = () => performance.now() - N.heard;
  const stale = () => performance.now() - N.fresh;
  const due = () => { const t = performance.now(), gap = N.direct ? 30 : 66; if (t - sendAt < gap) return false; sendAt = t; return true; };

  /* ---------- 손님 → 방장: 입력 ---------- */
  const KEYS = ['jump', 'cross', 'layup', 'dunk', 'steal', 'push', 'hold'];
  const R = { kind: 'shot', shoot: 0, hold: false, held: 0, t: 0, saw: false, c: [0, 0, 0, 0, 0, 0, 0] }; // 손님 쪽 버튼 상태
  let remote = null; // 방장이 마지막으로 처리한 손님의 누름 횟수
  function press(k) {
    if (k !== 'shoot' && k !== 'floater') { R.c[KEYS.indexOf(k)]++; return; }
    const m = G.P[0]; R.kind = k === 'shoot' ? 'shot' : 'floater'; R.shoot++; R.hold = true; R.held = 0; R.saw = false; R.t = G.phase === 'live' && Sim.has(m) && !m.act ? 1e-4 : 0;
  }
  function release() { if (R.hold) { R.hold = false; R.held = R.t; } }
  // 손님 화면의 슛 게이지는 전송 지연과 상관없이 자기 손 기준으로 흐른다
  function holdClock(dt) {
    if (!R.hold) return;
    const m = G.P[0], shooting = m.act === R.kind && !m.d.done, max = R.kind === 'shot' ? SHOT.max : FLOAT.max;
    if (shooting) R.saw = true;
    if (R.t > 0) R.t += dt; else if (shooting) R.t = Math.max(1e-4, m.t);
    if (R.t > 1 && !R.saw) R.t = 0;
    if (R.saw && R.t >= max) { R.t = max; release(); }
  }
  const meter = () => (R.hold && R.t > 0 && (R.saw || R.t < 0.6) ? R.t : -1);
  function sendInput(inp, again) {
    if (due()) send({ boot, m: [r3(inp.mx), r3(inp.mz), inp.sprint ? 1 : 0, inp.box ? 1 : 0], s: [R.shoot, R.hold ? 1 : 0, r3(R.held), R.kind === 'shot' ? 0 : 1], c: R.c, ag: again });
  }
  const num = (v, a, b) => (Number.isFinite(v) ? clamp(v, a, b) : 0);
  function fromGuest(d) {
    if (!Array.isArray(d.m) || !Array.isArray(d.s) || !Array.isArray(d.c)) return;
    const i = G.input[1]; i.remote = true;
    i.mx = num(d.m[0], -1, 1); i.mz = num(d.m[1], -1, 1); i.sprint = !!d.m[2]; i.box = !!d.m[3];
    if (!remote) remote = { s: d.s[0], c: d.c.slice() };
    if (d.s[0] !== remote.s) { remote.s = d.s[0]; if (d.s[3]) i.floater = i.fhold = true; else i.shoot = true; i.fresh = true; }
    if (!d.s[1]) { i.held = num(d.s[2], 0, SHOT.max); if (i.fresh) i.letGo = true; else i.shoot = i.fhold = false; }
    KEYS.forEach((k, j) => { if (d.c[j] !== remote.c[j]) { remote.c[j] = d.c[j]; i[k] = true; } });
    N.again = d.ag;
  }
  // 한 메시지에 누름과 뗌이 같이 오면 누름을 먼저 한 스텝 적용한다
  function afterStep() { const i = G.input[1]; if (i.fresh) { i.fresh = false; if (i.letGo) { i.letGo = false; i.shoot = i.fhold = false; } } }

  /* ---------- 방장 → 손님: 장면 ---------- */
  let log = [], evId = 0, evSeen = -1;
  const D = ['done', 'hang', 'dur', 'dx', 'dz', 'from', 'to', 'len', 'fall', 'side', 'dist', 'land', 'v', 'sd', 'clutch'];
  const PK = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 't', 'hand', 'stam', 'dribble', 'box', 'held'], BK = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'owner', 'shooter', 'pts', 'age'];
  const GK = ['phase', 'next', 'cheer', 'clock', 'target', 'slow', 'time', 'wait'];
  const val = v => (typeof v === 'number' ? r3(v) : v);
  function record(e, d) { log.push([++evId, performance.now(), e, d]); while (log.length > 16 || (log.length && log[0][1] < performance.now() - 900)) log.shift(); }
  function sendState(again) {
    if (!due()) return;
    send({
      boot, ag: again, g: GK.map(k => val(G[k])), sc: G.score, b: BK.map(k => val(B[k])), bs: B.state, br: B.rim, bk: B.kind,
      p: G.P.map(p => ({ v: PK.map(k => val(p[k])), a: p.act, d: Object.fromEntries(D.filter(k => p.d[k] !== undefined).map(k => [k, val(p.d[k])])), s: G.phase === 'over' || G.phase === 'done' ? p.stats : undefined })),
      e: log.map(l => [l[0], l[2], l[3]]),
    });
  }
  const flip = i => (i === 0 ? 1 : i === 1 ? 0 : i);
  const smooth = o => (o.net = o.net || { x: o.x, y: o.y, z: o.z, ex: 0, ey: 0, ez: 0 });
  const ACTS = ['shot', 'fake', 'layup', 'dunk', 'floater', 'cross', 'steal', 'block', 'stumble', 'stepback', 'spin', 'push', 'hold'];
  // 손님 화면에서는 항상 내가 0번이 되도록 뒤집어 넣는다
  function fromHost(m) {
    if (!Array.isArray(m.p) || m.p.length !== 2 || !Array.isArray(m.b) || !Array.isArray(m.g)) return;
    GK.forEach((k, i) => { if (typeof m.g[i] === typeof G[k]) G[k] = m.g[i]; });
    G.next = flip(G.next); G.cheer = flip(G.cheer); G.score = [m.sc[1] | 0, m.sc[0] | 0];
    const put = (o, keys, vals) => {
      const s = smooth(o), ox = o.x, oy = o.y, oz = o.z;
      keys.forEach((k, i) => { if (Number.isFinite(vals[i])) o[k] = vals[i]; });
      s.x = o.x; s.y = o.y; s.z = o.z; s.vx = o.vx; s.vz = o.vz;
      s.ex = ox - o.x; s.ey = oy - o.y; s.ez = oz - o.z;
      if (Math.hypot(s.ex, s.ez) > 2.2) s.ex = s.ey = s.ez = 0;
      o.x = s.x + s.ex; o.y = Math.max(0, s.y + s.ey); o.z = s.z + s.ez;
    };
    for (const i of [0, 1]) {
      const p = G.P[i], w = m.p[1 - i]; put(p, PK, w.v);
      p.act = ACTS.includes(w.a) ? w.a : null; p.d = w.d && typeof w.d === 'object' ? w.d : {};
      if (w.s) for (const k in p.stats) p.stats[k] = w.s[k] | 0;
    }
    const held = B.state === 'held'; put(B, BK, m.b);
    B.owner = flip(B.owner); B.shooter = flip(B.shooter); B.rim = !!m.br; B.kind = String(m.bk);
    B.state = ['held', 'shot', 'loose', 'net'].includes(m.bs) ? m.bs : 'loose';
    N.again = m.ag;
    const ev = Array.isArray(m.e) ? m.e : [];
    if (evSeen < 0) { evSeen = ev.length ? ev[ev.length - 1][0] : 0; cb.start && cb.start(); return; }
    for (const [id, e, d] of ev) if (id > evSeen) {
      evSeen = id; const x = { ...d };
      if ('i' in x) x.i = flip(x.i); if ('to' in x) x.to = flip(x.to);
      if (e === 'over') x.win = G.score[0] > G.score[1];
      cb.event(e, x);
    }
  }
  // 다음 장면이 올 때까지 이어서 움직이고, 내 선수는 입력에 바로 반응시킨다
  function coast(dt, inp) {
    if (stale() > 700) return;
    if (G.slow > 0) { G.slow -= dt; dt *= 0.35; }
    for (const p of G.P) {
      const s = smooth(p); p.t += dt;
      let { vx = 0, vz = 0 } = s;
      if (Sim.has(p) && (!p.act || p.act === 'stumble')) p.dribble += dt * (Math.hypot(vx, vz) > 4.5 ? 2.5 : 2.05);
      if (!(p.d.hang > 0)) { s.x += vx * dt; s.z += vz * dt; if (s.y > 0 && !((p.act === 'layup' || p.act === 'dunk') && !p.d.done)) { s.y = Math.max(0, s.y + p.vy * dt); p.vy -= 9.8 * dt; } }
      let k = Math.exp(-11 * dt);
      if (p.i === 0 && !p.act && G.phase === 'live') {
        const sp = (inp.sprint && p.stam > 1 ? 6 : 4.2) * (Sim.has(p) ? 0.94 : 1) * (p.held > 0 ? 0.35 : 1) * (p.box ? 0.5 : 1), wx = inp.mx * sp, wz = inp.mz * sp;
        s.ex += (wx - vx) * dt; s.ez += (wz - vz) * dt; p.vx = wx; p.vz = wz; k = Math.exp((Math.hypot(wx - vx, wz - vz) < 0.4 ? -8 : -4) * dt);
      } else { p.vx = vx; p.vz = vz; }
      s.ex *= k; s.ey *= k; s.ez *= k;
      p.x = clamp(s.x + s.ex, -7.5, 7.5); p.y = Math.max(0, s.y + s.ey); p.z = clamp(s.z + s.ez, -1.9, 11.8);
    }
    const s = smooth(B);
    if (B.state === 'held' && G.P[B.owner]) { Sim.placeHeld(G.P[B.owner]); }
    else {
      B.vy -= 9.8 * dt; s.x += B.vx * dt; s.y += B.vy * dt; s.z += B.vz * dt;
      const k = Math.exp(-14 * dt); s.ex *= k; s.ey *= k; s.ez *= k;
      B.x = s.x + s.ex; B.y = Math.max(0.12, s.y + s.ey); B.z = s.z + s.ez;
    }
  }
  return Object.assign(N, { open, leave, stale, watch, unwatch, connect, silent, press, release, holdClock, meter, held: () => R.kind, sendInput, sendState, record, afterStep, coast });
})();
