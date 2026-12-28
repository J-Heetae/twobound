// 친구와 짝짓기. 방(relay.js) 안에서 서로를 고르면(with) 짝이 되고, 그 뒤로는 경기 상태를 주고받아요.
import { Relay } from './relay.js';
const now = () => performance.now();
export class Net {
  constructor(cb) { this.cb = cb; this.room = new Relay(); this.want = false; this.mate = null; this.linked = false; this.rtt = 0.15; this.info = {}; this.heard = 0; this.sent = 0; this.echo = null; this.room.onPeers(p => this.peers(p)); }
  get on() { return this.room.connected; }
  look(code) { this.room.join(code).catch(() => {}); } // 들어가기 전에 누가 기다리는지만 봐요
  put(p) { this.room.presence(p); }
  // 방에 들어가요. info: { code, to, t, role? }
  open(info) { this.want = true; this.info = info; this.mate = null; this.linked = false; this.seq = 0; this.look(info.code); this.put({ want: info, with: null, g: null }); this.peers(this.room.peers()); }
  close() { this.want = false; this.mate = null; this.linked = false; this.put({ want: null, with: null, g: null }); this.room.leave(); }
  others() { return this.waiting ?? []; }
  peers(list) {
    const me = list.find(p => p.sameTab), rest = list.filter(p => !p.sameTab);
    const open = rest.filter(p => p.presence.want && typeof p.presence.want === 'object');
    this.waiting = open.filter(p => !p.presence.with).map(p => p.presence.want);
    this.full = rest.filter(p => p.presence.with && p.presence.with !== me.peer && p.presence.g).length > 1; // 이미 둘이 치고 있어요
    if (this.want) {
      const cur = open.find(p => p.peer === this.mate), taken = p => p.presence.with && p.presence.with !== me.peer;
      if (this.linked) {
        if (!cur) { const there = rest.some(p => p.peer === this.mate); this.linked = false; this.mate = null; this.put({ with: null }); this.cb.lost(there); }
        else if (taken(cur)) { this.linked = false; this.mate = null; this.put({ with: null }); this.cb.lost(true); }
        else this.read(cur.presence.g);
      }
      if (!this.linked) {
        const pick = open.filter(p => !taken(p)).sort((a, b) => (b.presence.with === me.peer) - (a.presence.with === me.peer) || (a.peer < b.peer ? -1 : 1))[0];
        const id = pick ? pick.peer : null;
        if (id !== this.mate) { this.mate = id; this.put({ with: id }); }
        if (pick && pick.presence.with === me.peer) {
          this.linked = true; this.room.direct(pick.peer, me.peer < pick.peer); this.heard = now(); this.last = null;
          this.cb.linked(pick.peer, pick.presence.want, me.peer < pick.peer); this.read(pick.presence.g);
        }
      }
    }
    this.cb.status();
  }
  read(g) {
    if (!g || typeof g !== 'object' || g === this.last) return;
    this.last = g; const t = now();
    if (g.q !== this.lastQ) { this.lastQ = g.q; this.heard = t; this.echo = [g.pt, t]; if (Number.isFinite(g.pe) && g.pe > 0) this.rtt += (Math.min(1, Math.max(0, (t - g.pe) / 1000)) - this.rtt) * 0.15; }
    this.cb.data(g);
  }
  send(d, urgent) {
    const t = now(); if (!this.linked || (!urgent && t - this.sent < 48)) return; this.sent = t;
    this.put({ g: { ...d, q: ++this.seq, pt: Math.round(t), pe: this.echo ? Math.round(this.echo[0] + t - this.echo[1]) : 0 } });
  }
  get silent() { return this.linked ? (now() - this.heard) / 1000 : 0; }
}
