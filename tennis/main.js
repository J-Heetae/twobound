// 화면, 손가락, 경기 진행을 이어요.
import { Match, Bot } from './match.js';
import { clamp, label, kmh } from './rules.js';
import { View } from './view.js';
import { Net } from './net.js';
import { sound, wake, play } from './sound.js';

const $ = id => document.getElementById(id), store = { get(k) { try { return localStorage.getItem('jandi:' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('jandi:' + k, v); } catch {} } };
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
let view = null, m = null, bot = null, foe = null, online = false, screen = 'menu', role = null, waitSince = 0, again = false, foeAgain = false, swings = +(store.get('swings') || 0), rally = 0, best = 0;

/* ---------- 화면 바꾸기 ---------- */
function show(s) { screen = s; for (const id of ['menu', 'lobby', 'help', 'over', 'lost', 'ask']) $(id).hidden = id !== s; $('hud').hidden = !['play', 'over', 'lost', 'ask'].includes(s); if (s !== 'play') { stick(null); $('tip').hidden = true; } }
function call(text, sub = '', secs = 1.5) { const c = $('call'); c.textContent = text; if (sub) { const s = document.createElement('small'); s.textContent = sub; c.append(s); } c.style.setProperty('--d', secs + 's'); c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); }
function judge(text, color) { const j = $('judge'); if (!view) return; const v = view.a.g.position.clone(); v.y = 2.5; v.project(view.cam); j.textContent = text; j.style.color = color; j.style.left = clamp((v.x + 1) / 2 * innerWidth - 40, 8, innerWidth - 110) + 'px'; j.style.top = (1 - v.y) / 2 * innerHeight - 24 + 'px'; j.classList.remove('on'); void j.offsetWidth; j.classList.add('on'); }
function board() {
  const S = m.S, me = m.role; if (!S) return;
  for (const [row, i] of [[document.querySelector('#board .me'), me], [document.querySelector('#board .op'), 1 - me]]) { row.classList.toggle('on', S.sv === i); row.querySelector('.gm').textContent = S.gm[i]; row.querySelector('.pt').textContent = label(S, i); }
}

/* ---------- 경기 ---------- */
const WHY = { ace: '에이스!', winner: '포인트!', out: '아웃', net: '네트', double: '더블 폴트' };
function happen(e, x, mine) {
  if (e === 'state') {
    board(); const l = x.last, me = m.role; if (rally > best) best = rally; const long = rally; rally = 0;
    if (x.r === 1 || !l) { if (x.over < 0) call(x.sv === me ? '내 서브' : (online ? '친구 서브' : '상대 서브'), `${x.to}게임 먼저 이기면 승리`); again = foeAgain = false; if (screen === 'over') show('play'); return; }
    if (l.win < 0) { call(l.why === 'net' ? '네트' : '폴트', '두 번째 서브'); play.aww(); return; }
    const won = l.win === me, word = l.why === 'winner' && !won ? '실점' : l.why === 'ace' && !won ? '서브 에이스' : WHY[l.why] || '';
    if (x.over >= 0) { setTimeout(finish, 1300); call(word); play.clap(true); return; }
    const deuce = x.pt[0] === 3 && x.pt[1] === 3, sub = l.game ? `게임 ${x.gm[me]} 대 ${x.gm[1 - me]}` : deuce ? '듀스' : x.pt[me] > 3 ? '내 어드밴티지' : x.pt[1 - me] > 3 ? '상대 어드밴티지' : `${label(x, me)} 대 ${label(x, 1 - me)}`;
    call(l.game ? (won ? '게임 획득!' : '게임을 내줬어요') : word, long >= 8 ? `${sub}, ${long}번 주고받았어요` : sub, l.game ? 2.4 : 1.6); won ? play.clap(l.game || long >= 8) : play.aww();
  } else if (e === 'hit') {
    rally++; const p = x.p; play.hit(x.q, mine); view?.puff(p[0], p[1], p[2], x.q === 2 ? 6 : 2);
    if (x.q === 2 && !calm && view && ['drive', 'smash', 'serve'].includes(x.k)) view.shake = mine ? 0.09 : 0.05;
    if (mine) { navigator.vibrate?.(x.q === 2 ? 22 : 10); swings++; store.set('swings', swings); if (x.k === 'serve') judge(`시속 ${kmh(x)}km`, x.q === 2 ? '#e6ff3a' : '#fff'); else judge(x.q === 2 ? '완벽해요' : x.q ? '좋아요' : x.err < 0 ? '빨랐어요' : '늦었어요', x.q === 2 ? '#e6ff3a' : x.q ? '#fff' : '#ffb3c0'); }
  } else if (e === 'bounce') { play.bounce(); view?.puff(x.x, 0.1, x.z, 3); }
  else if (e === 'net') play.net(); else if (e === 'whiff') { play.whiff(); judge('헛스윙', '#ffb3c0'); }
}
function begin(r, isOnline) {
  role = r; online = isOnline; bot = foe = null; again = foeAgain = false; rally = 0; m = new Match(r, happen); $('opName').textContent = online ? '친구' : '상대'; show('play'); lock();
}
function solo(level) { const to = goal(); begin(0, false); foe = new Match(1); bot = new Bot(foe, level); m.start(to, Math.random() < 0.5 ? 0 : 1); }
const goal = () => +document.querySelector('[name=to]:checked').value;
function finish() {
  if (!m?.S || m.S.over < 0) return; const won = m.S.over === m.role; $('overT').textContent = won ? '이겼어요!' : '졌어요'; $('overS').textContent = `${m.S.gm[m.role]} : ${m.S.gm[1 - m.role]}`; $('overM').textContent = best > 2 ? `가장 긴 랠리는 ${best}번이었어요.` : ''; $('again').disabled = false; $('again').textContent = '한 판 더'; best = 0; show('over'); if (won) play.win();
}
function rematch() {
  if (!m?.S || m.S.over < 0) return;
  if (!online) { m.start(m.S.to, 1 - m.S.over); return; }
  if (again && foeAgain) { if (m.role === 0) m.start(m.S.to, 1 - m.S.over); }
}
function home() { net.close(); m = bot = foe = null; online = false; waitSince = 0; setHash(null); show('menu'); status(); unlock(); }

/* ---------- 친구 ---------- */
const net = new Net({
  status, lost(there) {
    if (!online || !m) return;
    if (there) { gone('친구가 나갔어요', '새로 붙으려면 처음으로 돌아가서 다시 시작하세요.'); return; }
    waitSince = performance.now(); // 새로고침이나 잠깐 끊긴 것일 수 있어 기다려요
  },
  linked(id, want, low) {
    const back = m && online, theirs = want.live ? want.role : undefined; // live: 이미 진행 중인 경기가 있어요
    if (!back) begin(theirs === 0 || theirs === 1 ? 1 - theirs : low ? 0 : 1, true);
    waitSince = 0;
    if (back) { m.op.swn = undefined; m.lag = net.rtt; if (screen === 'lost') show(m.S?.over >= 0 ? 'over' : 'play'); m.redo(); }
    // 먼저 와서 기다린 사람이 고른 게임 수로 시작해요
    else if (role === 0 && theirs === undefined) { const to = want.t < net.info.t ? want.to : net.info.to; m.start([1, 2, 4].includes(to) ? to : 2, Math.random() < 0.5 ? 0 : 1); }
  },
  data(g) { if (!online || !m) return; m.lag = net.rtt; m.apply(g); if (foeAgain !== !!g.ag) { foeAgain = !!g.ag; if (screen === 'over' && foeAgain && !again) $('overM').textContent = '친구가 한 판 더 하고 싶대요.'; rematch(); } },
});
/* 방 코드는 주소 끝의 #room-코드 로 오가요 */
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789', newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), v => LETTERS[v % LETTERS.length]).join('');
const invited = () => (location.hash.match(/^#room-([a-z0-9]{6})$/) || [])[1] || null, setHash = c => history.replaceState(null, '', location.pathname + location.search + (c ? '#room-' + c : ''));
let code = null, joinedAt = 0, lobbyText = '';
function gone(t, s) { $('lostT').textContent = t; $('lostM').textContent = s; show('lost'); }
function status() {
  const c = invited(), w = net.others().length; $('online').textContent = c ? '친구 방에 들어가기' : '방 만들기'; $('other').hidden = !c;
  $('netmsg').textContent = !c ? '방을 만들고 친구에게 링크를 보내면, 친구는 누르기만 하면 돼요.' : w ? '친구가 기다리고 있어요. 누르면 바로 시작해요.' : '초대받은 방이에요. 들어가서 친구를 기다릴 수 있어요.';
  if (screen === 'lobby') $('lobbyMsg').textContent = net.full ? '이 방에서는 이미 두 사람이 치고 있어요. 새 방을 만들어 주세요.' : !net.on && performance.now() - joinedAt > 7000 ? '연결이 안 되고 있어요. 인터넷을 확인해 주세요. 계속 다시 시도할게요.' : lobbyText;
}
function join(c) {
  code = c || newCode(); setHash(code); $('link').textContent = location.href; $('share').hidden = !navigator.share; $('copy').textContent = '초대 링크 복사';
  joinedAt = performance.now(); lobbyText = c ? '친구가 방에 들어오면 바로 시작해요. 이 화면은 켜 두세요.' : '아래 링크를 친구에게 보내세요. 친구가 들어오면 바로 시작해요.';
  show('lobby'); lock(); net.open({ code, to: goal(), t: Date.now() }); status();
}
function peek() { const c = invited(); if (screen !== 'menu') return; if (c) net.look(c); status(); }
async function copy() {
  let ok = false; try { await navigator.clipboard.writeText($('link').textContent); ok = true; } catch {}
  if (!ok) { const r = document.createRange(); r.selectNodeContents($('link')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); try { ok = document.execCommand('copy'); } catch {} }
  $('copy').textContent = ok ? '복사했어요' : '아래 링크를 길게 눌러 복사하세요'; setTimeout(() => { $('copy').textContent = '초대 링크 복사'; }, 2500);
}

/* ---------- 손가락 ---------- */
const inp = { mx: 0, mz: 0 }, keys = new Set(); let left = null, right = null;
function stick(p) { const s = $('stick'); if (!p) { s.hidden = true; left = null; inp.mx = inp.mz = 0; return; } s.hidden = false; s.style.left = p.x + 'px'; s.style.top = p.y + 'px'; s.firstElementChild.style.transform = ''; }
const pad = $('touch');
pad.addEventListener('pointerdown', e => {
  wake(); if (screen !== 'play' || !m) return; e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch {}
  if (e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.45 && !left) { left = { id: e.pointerId, x: e.clientX, y: e.clientY }; stick(left); return; }
  if (!right) right = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), pts: [[e.clientX, e.clientY, performance.now()]], toss: m.press(), done: false };
});
pad.addEventListener('pointermove', e => {
  if (left?.id === e.pointerId) {
    const dx = e.clientX - left.x, dy = e.clientY - left.y, d = Math.hypot(dx, dy), k = Math.min(1, d / 44); if (d > 7) { inp.mx = dx / d * k; inp.mz = dy / d * k; } else inp.mx = inp.mz = 0;
    $('stick').firstElementChild.style.transform = `translate(${dx / (d || 1) * Math.min(d, 44)}px,${dy / (d || 1) * Math.min(d, 44)}px)`; return;
  }
  if (right?.id !== e.pointerId || right.done) return;
  // 떼기를 기다리지 않고, 충분히 빠르게 밀린 순간 바로 쳐요
  const t = performance.now(), P = right.pts; P.push([e.clientX, e.clientY, t]); while (P.length > 2 && t - P[0][2] > 130) P.shift();
  const dx = e.clientX - P[0][0], dy = e.clientY - P[0][1], d = Math.hypot(dx, dy); if (d < 42) return; flick(dx, dy, d / Math.max(16, t - P[0][2]));
});
function flick(dx, dy, speed) {
  const down = dy > Math.abs(dx) * 0.8, a = Math.atan2(dx, Math.abs(dy)); if (right.toss && down) return; right.done = true;
  m.swing(down ? 'drop' : 'drive', clamp(a / 0.72, -1.25, 1.25), clamp((speed - 0.4) / 1.6, 0, 1));
}
function up(e) {
  if (left?.id === e.pointerId) return stick(null); if (right?.id !== e.pointerId) return;
  const r = right, dx = e.clientX - r.x, dy = e.clientY - r.y, d = Math.hypot(dx, dy); if (!r.done && m && screen === 'play' && e.type === 'pointerup' && performance.now() - r.t < 450 && !r.toss) { if (d > 20) flick(dx, dy, 0.8); else m.swing('lob', (e.clientX / innerWidth - 0.72) * 2.4, 0.5); } right = null;
}
pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
for (const ev of ['touchstart', 'gesturestart', 'contextmenu', 'dblclick']) document.addEventListener(ev, e => { if (e.target === pad && e.cancelable) e.preventDefault(); }, { passive: false });
addEventListener('keydown', e => {
  if (screen !== 'play' || !m) return; const k = e.code; if (/^Arrow|Space/.test(k)) e.preventDefault(); if (e.repeat) return; wake(); keys.add(k); steer();
  const kind = { KeyZ: 'drive', Space: 'drive', KeyX: 'lob', KeyC: 'drop' }[k]; if (!kind) return;
  if (!m.press()) m.swing(kind, (keys.has('ArrowRight') - keys.has('ArrowLeft')) * 0.82, keys.has('ArrowDown') ? 0.2 : 0.9);
});
addEventListener('keyup', e => { keys.delete(e.code); steer(); }); addEventListener('blur', () => { keys.clear(); steer(); });
function steer() { if (left) return; const x = keys.has('ArrowRight') - keys.has('ArrowLeft'), z = keys.has('ArrowDown') - keys.has('ArrowUp'), d = Math.hypot(x, z) || 1; inp.mx = x / d; inp.mz = z / d; }

/* ---------- 버튼 ---------- */
document.addEventListener('click', e => { wake(); if (e.target.closest('button')) play.tap(); });
$('online').onclick = () => join(invited()); $('other').onclick = () => join(null); $('copy').onclick = copy; addEventListener('hashchange', peek); setInterval(() => { if (screen === 'lobby') status(); }, 1000);
$('share').onclick = () => navigator.share({ title: '잔디코트', text: '테니스 한 판 하자!', url: $('link').textContent }).catch(() => {}); $('cancel').onclick = $('home').onclick = $('lostHome').onclick = $('leave').onclick = home;
document.querySelectorAll('[data-level]').forEach(b => (b.onclick = () => solo(b.dataset.level)));
$('how').onclick = () => show('help'); $('helpOk').onclick = () => show('menu'); $('quit').onclick = () => show('ask'); $('stay').onclick = () => show(m?.S?.over >= 0 ? 'over' : 'play');
$('again').onclick = () => { again = true; if (online) { $('again').disabled = true; $('again').textContent = '친구를 기다려요'; } rematch(); };
$('mute').onclick = () => { sound.on = !sound.on; $('mute').classList.toggle('no', !sound.on); $('mute').setAttribute('aria-label', sound.on ? '소리 끄기' : '소리 켜기'); store.set('mute', sound.on ? '' : '1'); };
if (store.get('mute')) $('mute').click();
{ const r = document.querySelector(`[name=to][value="${store.get('to')}"]`); if (r) r.checked = true; $('to').onchange = () => store.set('to', goal()); }
let wl = null; async function lock() { try { wl = await navigator.wakeLock?.request('screen'); } catch {} } function unlock() { wl?.release?.().catch(() => {}); wl = null; }
document.addEventListener('visibilitychange', () => { if (!document.hidden && m) lock(); });

/* ---------- 매 순간 ---------- */
function tip() {
  let t = ''; const S = m?.S;
  if (screen === 'play' && online && (waitSince || net.silent > 2.5)) t = '친구 연결을 기다리고 있어요';
  else if (screen === 'play' && S && S.over < 0) {
    if (m.serving && m.toss >= 0) t = swings < 12 ? '공이 가장 높을 때 위로 밀어요' : '';
    else if (m.ready && m.serving) t = swings < 12 ? '오른쪽을 누르고 있으면 공이 떠요' : '서브 차례예요';
    else if (m.ready && swings < 12) t = '왼쪽을 끌어서 뛰고, 오른쪽을 밀어서 쳐요';
    else if (m.incoming && swings < 8) t = '발밑 고리가 노랗게 되면 위로 밀어요';
  }
  const el = $('tip'); if (el.textContent !== t) el.textContent = t; el.hidden = !t;
}
let last = performance.now(), sent = '';
function frame(t) {
  const real = Math.min(0.25, Math.max(0.001, (t - last) / 1000)); last = t; let left = real * (window.dev?.speed || 1);
  if (m && (online || screen !== 'ask')) while (left > 1e-5) { const dt = Math.min(left, 1 / 60); left -= dt; m.tick(dt, screen === 'play' ? inp : undefined); if (bot) { bot.tick(dt); foe.apply(m.pack()); m.apply(foe.pack()); } }
  if (online && m) {
    if (m.S && !net.info.live) { net.info = { ...net.info, role, live: 1 }; net.put({ want: net.info }); }
    const key = m.S ? `${m.S.r}/${m.lastHit?.n}/${m.toss >= 0}/${again}` : ''; net.send({ ...m.pack(), ag: again ? 1 : 0 }, key !== sent); sent = key;
    if (waitSince && performance.now() - waitSince > 45000 && screen !== 'lost') gone('친구 연결이 끊겼어요', '친구가 같은 링크로 다시 들어오면 이어서 할 수 있어요.');
  }
  tip(); try { if (!window.dev?.blind) view?.draw(m, real, t / 1000, swings < 60 || !online); } catch (e) { console.error(e); }
  requestAnimationFrame(frame);
}
try { view = new View($('c')); } catch (e) { console.error(e); $('netmsg').textContent = '이 브라우저에서는 3D 화면을 그릴 수 없어요. 다른 브라우저로 열어 주세요.'; }
show('menu'); peek(); requestAnimationFrame(frame);
if (new URLSearchParams(location.search).has('dev')) window.dev = { get m() { return m; }, get foe() { return foe; }, net, view, auto(level) { const b = new Bot(m, level), go = m.tick.bind(m); let on = false; m.tick = (dt, i) => { if (on) return go(dt, i); on = true; b.tick(dt); on = false; }; } };
