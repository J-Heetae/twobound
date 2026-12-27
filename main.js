import * as R from './rules.js?v=2';
import { Court, COLORS } from './court.js?v=2';
import { Room } from './net.js?v=2';

const $ = id => document.getElementById(id);
const store = { get(k) { try { return JSON.parse(localStorage.getItem('twobound:' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('twobound:' + k, JSON.stringify(v)); } catch { } }, del(k) { try { localStorage.removeItem('twobound:' + k); } catch { } } };
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const rand = (n, set = ABC) => Array.from(crypto.getRandomValues(new Uint32Array(n)), v => set[v % set.length]).join('');
const embedded = window.self !== window.top;           // 미리보기 틀 안에서는 폰끼리 연결이 막혀요
let id = store.get('id'); if (!id) store.set('id', id = rand(12));

const court = new Court($('court'));
let room = null, code = '', host = false, solo = false, name = '';
let game = null;          // 화면에 보이는 상태
let queue = [];           // 아직 재생하지 않은 상태들
let latest = null;        // 가장 최신 상태
let aim = { yaw: 0, pitch: 48 }, aimKey = '', lastG = null, drag = null;
let busy = false, press = null, peerAt = 0, helloAt = 0, epoch = 0;

// ---------- 소리 ----------
let ac = null, mute = !!store.get('mute');
const wake = () => { if (!ac && window.AudioContext) ac = new AudioContext(); if (ac?.state === 'suspended') ac.resume().catch(() => { }); };
function tone(type, f, f2, len, vol) {
  if (!ac || mute || ac.state !== 'running') return;
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(ac.destination); o.start(); o.stop(t + len);
}
function swish() {
  if (!ac || mute || ac.state !== 'running') return;
  const n = ac.sampleRate * .3, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = 3200; g.gain.value = .5; s.connect(f).connect(g).connect(ac.destination); s.start();
}
function sound(e) {
  const v = Math.min(1, e.p / 6);
  if (e.type === 'floor') tone('sine', 170, 60, .16, .5 * v + .05);
  if (e.type === 'rim') { tone('triangle', 620, 540, .28, .22 * v + .05); tone('square', 1130, 1080, .12, .05); }
  if (e.type === 'board') tone('sine', 240, 140, .12, .5 * v + .1);
  if (e.type === 'goal') { swish(); setTimeout(() => tone('triangle', 660, 990, .3, .2), 120); }
}

// ---------- 화면 ----------
const show = view => { for (const s of document.querySelectorAll('[data-view]')) s.hidden = s.dataset.view !== view; document.body.dataset.at = view; };
let popT; function pop(text, sub = '', kind = '') { const p = $('pop'); p.className = ''; void p.offsetWidth; $('popMain').textContent = text; $('popSub').textContent = sub; p.className = 'on ' + kind; clearTimeout(popT); popT = setTimeout(() => p.className = '', 1700); }
let tipT; function tip(text) { $('tip').textContent = text; $('tip').classList.add('on'); clearTimeout(tipT); tipT = setTimeout(() => $('tip').classList.remove('on'), 2600); }
const mine = () => game && !busy && game.winner < 0 && (solo || game.players[game.turn].id === id);

function render() {
  if (!game) return;
  const s = game, d = R.dist(s.spot);
  $('board').classList.toggle('solo', solo);
  s.players.forEach((p, i) => { $('n' + i).textContent = p.name + (!solo && p.id === id ? ' (나)' : ''); $('s' + i).textContent = s.score[i]; $('p' + i).classList.toggle('turn', s.turn === i && s.winner < 0); });
  $('goalTo').textContent = solo ? '연습' : s.opts.target + '점';
  const my = mine(), pts = s.ft ? 1 : s.opts.reb;
  $('gauge').hidden = $('shootBtn').hidden = $('jumpBtn').hidden = !my; $('air').hidden = s.winner >= 0; $('info').hidden = busy || s.winner >= 0;
  $('where').textContent = s.ft ? '자유투 라인' : `투바운드 자리 ${d.toFixed(1)}m`;
  $('pts').textContent = `넣으면 ${pts}점`;
  $('hint').textContent = !my ? `${s.players[s.turn].name} 차례예요` : s.streak ? `${s.streak}개 연속!` : '화면을 밀어 조준하고, 슛을 눌렀다 떼세요';
  windUI(); band();
  $('over').hidden = s.winner < 0 || busy;
  if (s.winner >= 0) { $('overTitle').textContent = s.players[s.winner].id === id ? '이겼어요!' : `${s.players[s.winner].name} 승리`; $('overScore').textContent = `${s.score[0]} : ${s.score[1]}`; }
}
// 바람 화살표는 던지는 사람이 골대를 볼 때 기준이에요 (위쪽이 골대 방향)
function windUI() {
  const [x, z] = game.wind, d = R.dist(game.spot), ux = -game.spot[0] / d, uz = -game.spot[1] / d, right = x * -uz + z * ux, fwd = x * ux + z * uz;
  $('arrow').style.transform = `rotate(${Math.atan2(right, fwd) * 180 / Math.PI}deg)`; $('windTxt').textContent = `바람 ${Math.hypot(x, z).toFixed(1)}m/s`;
}
// 연습에서만 바람이 없을 때의 알맞은 힘을 보여줘요
function band() {
  const g = solo && mine() ? R.idealPower(game.spot, aim.pitch) : null; $('band').hidden = g === null;
  if (g !== null) { $('band').style.bottom = (g - .02) * 100 + '%'; $('band').style.height = '4%'; }
  $('lastG').hidden = lastG === null; if (lastG !== null) $('lastG').style.bottom = lastG * 100 + '%';
}
function settle() {
  const s = game, key = s.game + '/' + s.turn + '/' + s.spot; court.setSpot(s.spot, s.turn, s.players.length, s.wind);
  // 자리가 바뀌면 대충 골대 쪽만 보고 시작해요. 정확한 조준은 직접.
  if (key !== aimKey) { aimKey = key; aim = { yaw: (Math.random() < .5 ? -1 : 1) * (.04 + Math.random() * .08), pitch: 42 + Math.random() * 8 }; }
  render();
}

// ---------- 진행 ----------
function start(s) {
  epoch++; aimKey = ''; lastG = null; game = latest = s; queue = []; busy = false; press = null; court.marks.forEach(m => m.visible = false); $('pop').className = ''; court.setAim(false);
  show('game'); settle(); save();
}
function save() { if (room && !solo && latest) store.set('room', { code, host, name, state: latest, at: Date.now() }); }
// 새 상태를 받으면 순서대로 슛을 재생하고, 중간을 놓쳤으면 바로 맞춰요
function receive(s) {
  if (!latest) return start(s);
  if (s.v <= latest.v) return;
  latest = s; queue.push(s); save(); drain();
}
async function drain() {
  if (busy || !queue.length) return;
  const s = queue.shift(), my = epoch;
  if (s.v !== game.v + 1 || !s.shot || s.game !== game.game) { game = s; if (!queue.length) { court.marks.forEach(m => m.visible = false); } settle(); return drain(); }
  busy = true; cancelPress(); render();
  const by = s.shot.by, sim = R.simulate(s.shot.from, s.shot, s.shot.wind);
  await court.shoot(sim, s.shot.y, e => {
    if (my !== epoch) return; sound(e);
    if (e.type === 'goal') pop('골!', `+${s.shot.pts}점`, 'goal');
    if (e.type === 'floor' && sim.type === 'rim' && e.n === 2) pop('투바운드!', solo ? '여기서 다시 던져요' : `${s.players[s.turn].name}, 여기서 던져요`);
    if (e.type === 'floor' && sim.type === 'air' && e.n === 1) pop('에어볼', solo ? '자유투 라인으로' : `${s.players[s.turn].name}, 자유투 라인으로`, 'air');
  });
  if (my !== epoch) return;
  busy = false; game = s; settle();
  if (s.winner >= 0) pop(s.winner === by ? '게임 끝!' : '', '', 'goal');
  drain();
}
function shoot(a) {
  if (!mine() || queue.length) return;
  const s = R.applyShot(game, R.launch(game.spot, a));
  receive(s); if (room) room.send({ t: 'state', s });
}

// ---------- 조작 ----------
// 화면 밀기 = 좌우·위아래 조준, 슛 버튼을 누르는 시간 = 힘, 누른 채 점프 = 점프슛
const cv = $('court'), sb = $('shootBtn'), jb = $('jumpBtn');
const cancelPress = () => { press = null; drag = null; court.setAim(false); $('needle').style.bottom = '0%'; $('gauge').classList.remove('on'); };
const now3 = now => {
  const t = press ? (now - press.t) / 1000 : 0, air = press?.jump ? (now - press.jump) / 1000 : 0, up = air < R.JUMP_T ? air : 0, w = R.swayAmp(R.dist(game.spot), t, up > 0), k = now / 1000;
  return { t, air: up, g: R.gauge(t), yaw: aim.yaw + w * (Math.sin(k * 2.9) + Math.sin(k * 4.7 + 1)) / 1.5, pitch: aim.pitch + w * 40 * Math.sin(k * 3.7 + 2) };
};
const grab = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch { } };
cv.addEventListener('pointerdown', e => { wake(); if (drag || !mine()) return; grab(cv, e); drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
cv.addEventListener('pointermove', e => {
  if (drag?.id !== e.pointerId) return;
  aim.yaw = Math.max(-.6, Math.min(.6, aim.yaw + (e.clientX - drag.x) * .0011)); aim.pitch = Math.max(R.PITCH[0], Math.min(R.PITCH[1], aim.pitch - (e.clientY - drag.y) * .09)); drag.x = e.clientX; drag.y = e.clientY;
});
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { if (drag?.id === e.pointerId) { drag = null; if (game) band(); } });
sb.addEventListener('pointerdown', e => { wake(); if (press || !mine()) return; grab(sb, e); press = { id: e.pointerId, t: performance.now(), jump: 0 }; $('gauge').classList.add('on'); });
sb.addEventListener('pointerup', e => {
  if (press?.id !== e.pointerId) return; const a = now3(performance.now()); cancelPress();
  if (a.t < .15) return tip('슛을 꾹 누르고 있으면 힘이 차요'); lastG = a.g; shoot(a);
});
sb.addEventListener('pointercancel', cancelPress);
jb.addEventListener('pointerdown', () => { wake(); if (!press) return tip('슛을 누르고 있는 동안 점프를 누르세요'); if (!press.jump) press.jump = performance.now(); });
for (const el of [cv, sb, jb]) el.addEventListener('contextmenu', e => e.preventDefault());
let last = performance.now();
(function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
  if (mine()) { const a = now3(performance.now()); court.setAim(true, a.yaw, a.pitch, press ? R.speed(a.g) : 6, !!press, R.lift(a.air)); $('needle').style.bottom = a.g * 100 + '%'; $('angle').textContent = `각도 ${Math.round(aim.pitch)}°`; }
  court.frame(dt);
})(last);

// ---------- 방 ----------
function openRoom(c, asHost, state = null) {
  code = c; host = asHost; solo = false; peerAt = 0; helloAt = Date.now(); latest = null; game = null;
  try { history.replaceState(null, '', '#' + code); } catch { }
  room = new Room(code, id, onMessage, on => { if (on) beat(); link(); });
  if (state) start(state);
  else if (asHost) { $('code').textContent = code; show('lobby'); }
  else { $('waitCode').textContent = code; $('waitMsg').textContent = '친구 방에 들어가는 중이에요'; show('wait'); }
  link();
}
function leave() { if (room) { room.send({ t: 'bye' }); const r = room; room = null; setTimeout(() => r.close(), 200); } epoch++; store.del('room'); solo = false; game = latest = null; queue = []; busy = false; cancelPress(); court.mode = 'menu'; court.play = null; court.marks.forEach(m => m.visible = false); court.players = 2; try { history.replaceState(null, '', location.pathname + location.search); } catch { } $('over').hidden = true; joinMode(''); show('home'); }
const beat = () => room?.send(latest ? { t: 'state', s: latest } : { t: host ? 'open' : 'hello', name });
const seed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const target = () => +document.querySelector('[name=target]:checked').value, reb = () => +document.querySelector('[name=reb]:checked').value;
function onMessage(m) {
  if (!room) return;
  const known = !latest || latest.players.some(p => p.id === m.from);
  if (m.t === 'hello') {
    if (!host && !latest) return;
    if (!latest) { peerAt = Date.now(); start(R.newGame([{ id, name }, { id: m.from.slice(0, 24), name: clean(m.name) || '친구' }], { ...room.opts, seed: seed() }, Math.random() < .5 ? 0 : 1)); }
    room.send(latest.players.some(p => p.id === m.from) ? { t: 'state', s: latest } : { t: 'full', to: m.from });
  } else if (m.t === 'state') {
    const s = R.cleanState(m.s); if (!s || !known) return;
    if (!s.players.some(p => p.id === id)) { if (!latest && !host) full(); return; }
    if (!s.players.some(p => p.id === m.from) || (latest && s.players.some((p, i) => p.id !== latest.players[i].id))) return;
    peerAt = Date.now(); receive(s);
  } else if (m.t === 'full' && m.to === id && !latest) full();
  else if (m.t === 'bye' && latest && known) { peerAt = 1; }
  link();
}
function full() { const r = room; room = null; r?.close(); show('home'); joinMode(''); try { history.replaceState(null, '', location.pathname + location.search); } catch { } tip('이미 두 명이 하고 있는 방이에요'); }
function link() {
  const bar = $('link'); if (!room) return bar.hidden = true;
  let t = '';
  if (!room.online) t = '인터넷에 연결하는 중이에요';
  else if (latest) { const o = latest.players.find(p => p.id !== id); if (peerAt === 1) t = `${o.name} 나갔어요`; else if (Date.now() - Math.max(peerAt, helloAt) > 9000) t = `${o.name} 연결을 기다리는 중이에요`; }
  else if (!host && Date.now() - helloAt > 12000) $('waitMsg').textContent = '방이 안 보여요. 코드가 맞는지, 친구가 게임 화면을 켜 두었는지 확인해 주세요.';
  bar.textContent = t; bar.hidden = !t;
}
setInterval(() => { if (room) { beat(); link(); } }, 2500);
document.addEventListener('visibilitychange', () => { if (!document.hidden && room) { helloAt = Date.now(); beat(); } else cancelPress(); });

// ---------- 메뉴 ----------
const clean = v => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 8);
const getName = () => { name = clean($('name').value); if (!name) { $('name').focus(); tip('별명을 먼저 적어주세요'); return false; } store.set('name', name); return true; };
function joinMode(c) { document.body.classList.toggle('invited', !!c); $('joinCode').value = c; $('invite').hidden = !c; }
const blocked = () => embedded && (tip('미리보기에서는 연습만 돼요'), true);
$('make').onclick = () => { wake(); if (blocked() || !getName()) return; const o = { target: target(), reb: reb() }; store.set('opts', o); openRoom(rand(6), true); room.opts = o; $('rule').textContent = `${o.target}점 먼저 내면 승리, 투바운드 자리 골은 ${o.reb}점`; };
$('joinForm').onsubmit = e => { e.preventDefault(); wake(); if (blocked()) return; const c = $('joinCode').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length !== 6) return tip('방 코드는 여섯 글자예요'); if (getName()) openRoom(c, false); };
$('soloBtn').onclick = () => { wake(); solo = true; start(R.newGame([{ id, name: clean($('name').value) || '나' }], { target: 9999, reb: reb(), seed: seed() }, 0)); };
$('other').onclick = () => { joinMode(''); try { history.replaceState(null, '', location.pathname + location.search); } catch { } };
const url = () => location.origin + location.pathname + location.search + '#' + code;
$('share').onclick = async () => {
  if (navigator.share) try { return await navigator.share({ title: '투바운드', text: '투바운드 한 판 하자!', url: url() }); } catch (e) { if (e.name === 'AbortError') return; }
  copy();
};
async function copy() { try { await navigator.clipboard.writeText(url()); tip('링크를 복사했어요'); } catch { tip('복사가 안 돼요. 방 코드를 알려주세요'); } }
$('copy').onclick = copy;
for (const b of document.querySelectorAll('.leave')) b.onclick = leave;
$('exit').onclick = () => { if (solo) return leave(); $('sure').hidden = false; };
$('stay').onclick = () => $('sure').hidden = true; $('go').onclick = () => { $('sure').hidden = true; leave(); };
$('again').onclick = () => { if (!game || game.winner < 0) return; const s = R.rematch(game); receive(s); room?.send({ t: 'state', s }); };
const muteUI = () => { $('mute').textContent = mute ? '소리 켜기' : '소리 끄기'; }; $('mute').onclick = () => { mute = !mute; store.set('mute', mute); muteUI(); }; muteUI();

$('name').value = store.get('name') || '';
const o = store.get('opts'); if (o) for (const k of ['target', 'reb']) { const e = document.querySelector(`[name=${k}][value="${o[k]}"]`); if (e) e.checked = true; }
const hash = location.hash.slice(1).toUpperCase(), saved = store.get('room'), fresh = saved && Date.now() - saved.at < 6 * 3600e3;
show('home'); if (embedded) document.body.classList.add('embedded');
if (/^[A-Z0-9]{6}$/.test(hash) && !embedded) {
  const s = fresh && saved.code === hash && R.cleanState(saved.state);
  if (s) { name = saved.name; openRoom(hash, saved.host, s); } else joinMode(hash);
}
addEventListener('hashchange', () => location.reload());
if (['localhost', '127.0.0.1'].includes(location.hostname)) window.dev = { shoot, R, get aim() { return aim; }, get game() { return game; }, get busy() { return busy; }, court };
