// 로그인 없이 두 폰을 잇는 방. 공개 MQTT 중계로 같은 방 코드를 든 사람을 찾고, 되면 WebRTC 로 두 폰을 직접 이어요.
// 각자 자기 상태(presence) 전체를 계속 덮어쓰므로, 몇 개를 잃어버리거나 순서가 바뀌어도 괜찮아요.
const now = () => performance.now(), local = ['localhost', '127.0.0.1'].includes(location.hostname), q = new URLSearchParams(location.search);
const BROKERS = local && q.get('broker') ? [q.get('broker')] : ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://mqtt.eclipseprojects.io:443/mqtt'];
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
const rand = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), v => 'abcdefghijkmnpqrstuvwxyz23456789'[v % 32]).join('');

export class Relay {
  constructor() {
    this.id = rand(12); this.mine = {}; this.others = new Map(); this.seq = 0; this.subs = []; this.clients = []; this.code = null; this.mate = null; this.sent = 0;
    setInterval(() => this.beat(), 1000);
    addEventListener('pagehide', () => { this.raw({ bye: 1 }); });
    let hid = 0; // 메신저에 다녀오면 소켓이 살아 있는 척 죽어 있을 수 있어서 새로 이어요
    document.addEventListener('visibilitychange', () => { if (document.hidden) hid = now(); else if (this.code && now() - hid > 2500) this.connect(); });
    addEventListener('online', () => this.code && this.connect());
  }
  onPeers(f) { this.subs.push(f); }
  fire() { const p = this.peers(); this.subs.forEach(f => f(p)); }
  peers() { return [{ peer: this.id, sameTab: true, presence: this.mine }, ...[...this.others].map(([peer, o]) => ({ peer, sameTab: false, presence: o.p }))]; }
  get connected() { return this.clients.some(c => c.up); }

  async join(code) {
    if (code === this.code) return; this.leave(); this.code = code;
    if (!window.mqtt) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/mqtt.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
    if (this.code === code) this.connect();
  }
  connect() {
    if (!window.mqtt) return; this.clients.forEach(c => c.end(true)); const topic = `jandi-court-v1/${this.code}`;
    this.clients = BROKERS.map(url => {
      const c = window.mqtt.connect(url, { clientId: 'jc' + rand(12), clean: true, keepalive: 15, reconnectPeriod: 1500, connectTimeout: 8000, queueQoSZero: false }); c.topic = topic;
      c.on('connect', () => c.subscribe(topic, e => { if (!e) { c.up = true; this.push(true); this.fire(); } }));
      c.on('close', () => { if (c.up) { c.up = false; if (this.clients.includes(c)) this.fire(); } }); c.on('error', () => {});
      c.on('message', (t, buf) => { if (buf.length < 12000 && this.clients.includes(c)) this.got(buf.toString()); }); return c;
    });
  }
  leave() {
    if (!this.code) return; this.raw({ bye: 1 }); const old = this.clients; this.clients = []; this.code = null; this.others.clear(); this.cut(); this.mate = null;
    setTimeout(() => old.forEach(c => c.end()), 300);
  }
  // 밀린 소켓에 계속 쌓으면 갈수록 늦어지므로, 상태는 밀린 곳을 건너뛰어요
  raw(m, state) { const s = JSON.stringify({ ...m, id: this.id }); for (const c of this.clients) if (c.up && !(state && (c.stream?.writableLength || 0) > 6000)) c.publish(c.topic, s); }

  /* ---------- 상태 ---------- */
  presence(patch) { const m = { ...this.mine }; let big = false; for (const k in patch) { if (k !== 'g') big = true; if (patch[k] === null) delete m[k]; else m[k] = patch[k]; } this.mine = m; this.push(big); }
  push(all) {
    const m = { s: ++this.seq, p: this.mine }, open = this.dc?.readyState === 'open';
    if (open && this.dc.bufferedAmount < 20000) { try { this.dc.send(JSON.stringify({ ...m, id: this.id })); } catch {} }
    const fine = open && now() - this.dcAt < 450; // 직접 연결이 조용해지면 바로 중계로도 보내요
    if (all || (!fine && now() - this.sent > 60)) { this.sent = now(); this.raw(m, !all); }
  }
  beat() { if (!this.code) return; this.push(true); let gone = false; for (const [k, o] of this.others) if (now() - o.t > 7000) { this.others.delete(k); gone = true; } if (gone) this.fire(); if (this.mate && this.low && !this.live && now() - this.tried > 9000) this.offer(); }
  got(s, direct) {
    let m; try { m = JSON.parse(s); } catch { return; } if (!m || typeof m.id !== 'string' || m.id === this.id || m.id.length > 20) return;
    if (m.bye) { if (this.others.delete(m.id)) this.fire(); return; }
    if (m.to) { if (m.to === this.id && m.id === this.mate && m.d) this.signal(m.d); return; }
    if (!Number.isFinite(m.s) || !m.p || typeof m.p !== 'object') return; const o = this.others.get(m.id); if (direct) this.dcAt = now();
    if (o && m.s <= o.s) { if (!direct) o.t = now(); return; } if (!o && this.others.size > 8) return; this.others.set(m.id, { s: m.s, p: m.p, t: now() }); this.fire();
  }

  /* ---------- 직접 연결: 안 되면 중계로 계속해요 ---------- */
  direct(mate, low) { if (this.mate === mate) return; this.cut(); this.mate = mate; this.low = low; if (mate && low) this.offer(); }
  get live() { return this.dc?.readyState === 'open' && this.pc?.connectionState === 'connected'; }
  cut() { const p = this.pc; this.pc = this.dc = null; if (p) p.close(); }
  make() { this.cut(); this.tried = now(); if (!window.RTCPeerConnection) return null; return (this.pc = new RTCPeerConnection({ iceServers: ICE })); }
  wire(ch, p) { ch.onopen = () => { if (p === this.pc) { this.dc = ch; this.dcAt = now(); } }; ch.onclose = () => { if (this.dc === ch) this.dc = null; }; ch.onmessage = e => { if (p === this.pc && typeof e.data === 'string' && e.data.length < 12000) this.got(e.data, true); }; }
  async gather(p, desc) { await p.setLocalDescription(desc); if (p.iceGatheringState !== 'complete') await new Promise(ok => { setTimeout(ok, 1500); p.addEventListener('icegatheringstatechange', () => p.iceGatheringState === 'complete' && ok()); }); if (p === this.pc) this.raw({ to: this.mate, d: { type: desc.type, sdp: p.localDescription.sdp, k: p.k } }); }
  async offer() { const p = this.make(); if (!p) return; p.k = rand(5); try { this.wire(p.createDataChannel('g', { ordered: false, maxRetransmits: 0 }), p); await this.gather(p, await p.createOffer()); } catch {} }
  async signal(d) {
    try {
      if (d.type === 'offer' && !this.low && d.k !== this.pc?.k) { const p = this.make(); if (!p) return; p.k = d.k; p.ondatachannel = e => this.wire(e.channel, p); await p.setRemoteDescription({ type: 'offer', sdp: d.sdp }); await this.gather(p, await p.createAnswer()); }
      else if (d.type === 'answer' && this.low && this.pc && this.pc.k === d.k && this.pc.signalingState === 'have-local-offer') await this.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp });
    } catch {}
  }
}
