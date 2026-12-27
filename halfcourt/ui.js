// 입력, 소리, 점수판, 메뉴
{
  const { G, B, SHOT, FLOAT } = Sim, $ = id => document.getElementById(id), me = G.P[0];
  let inp = G.input[0], opp = '상대';
  const KEY = 'halfcourt-1v1';
  let save = { lv: 1, tg: 11, mute: false, win: 0, loss: 0 };
  try { save = Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} };

  /* ---------- 소리 ---------- */
  let ac = null, noiseBuf;
  const wake = () => {
    try {
      if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      ac.resume().catch(() => {});
    } catch (e) { ac = null; }
  };
  const env = (v, dur, at = 0) => { const g = ac.createGain(), t = ac.currentTime + at; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); g.connect(ac.destination); return g; };
  const tone = (f, f2, dur, v, type = 'sine', at = 0) => { if (!ac || save.mute) return; const o = ac.createOscillator(), t = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur); o.connect(env(v, dur, at)); o.start(t); o.stop(t + dur); };
  const hiss = (f, q, dur, v, at = 0) => { if (!ac || save.mute) return; const s = ac.createBufferSource(), b = ac.createBiquadFilter(), t = ac.currentTime + at; s.buffer = noiseBuf; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; s.connect(b); b.connect(env(v, dur, at)); s.start(t, Math.random() * 0.4, dur); };
  const buzz = () => tone(330, 320, 0.45, 0.12, 'sawtooth');

  /* ---------- 알림 ---------- */
  let noteT;
  const note = (s, ms = 1300) => { $('note').textContent = s; $('note').classList.add('on'); clearTimeout(noteT); noteT = setTimeout(() => $('note').classList.remove('on'), ms); };
  const toast = s => { const t = $('toast'); t.textContent = s; t.classList.remove('on'); void t.offsetWidth; t.classList.add('on'); };

  const mine = i => i === 0;
  const NAMES = { fade: '페이드어웨이', euro: '유로스텝', stepback: '스텝백', spin: '스핀무브', hook: '훅슛', reverse: '리버스 레이업', clutch: '더블 클러치', chase: '체이스다운', windmill: '윈드밀 덩크', foul: '자유투', turn: '360 덩크', layup: '레이업', floater: '플로터' };
  Sim.on((e, d) => { if (Net.role === 'host') Net.record(e, d); onEvent(e, d); });
  function onEvent(e, d) {
    const play = G.mode === 'play';
    if (e === 'net' || (e === 'score' && d.kind !== 'foul')) { View.net(); if (play) hiss(5200, 0.8, 0.28, 0.35); }
    if (e === 'clank') View.rim(Math.min(0.5, d.v * 0.07));
    if (e === 'slam') { View.rim(1); View.kick(0.4); }
    if (!play) return;
    switch (e) {
      case 'bounce': tone(150, 62, 0.1, Math.min(0.5, d.v * 0.1)); break;
      case 'clank': tone(520, 470, 0.18, Math.min(0.2, d.v * 0.05), 'triangle'); tone(1290, 1240, 0.1, 0.05, 'triangle'); break;
      case 'fence': hiss(2600, 3, 0.22, 0.2); break;
      case 'squeak': case 'cross': tone(1500, 2300, 0.07, 0.035, 'sawtooth'); break;
      case 'land': tone(95, 50, 0.08, 0.2); break;
      case 'slam': tone(190, 45, 0.35, 0.6); hiss(900, 1, 0.3, 0.4); toast(d.miss ? '덩크 실패!' : '덩크!'); break;
      case 'block': tone(230, 90, 0.12, 0.5); hiss(1400, 1, 0.1, 0.4); toast(d.v === 'chase' ? '체이스다운 블락!' : '블락!'); View.kick(d.v === 'chase' ? 0.45 : 0.2); break;
      case 'steal': hiss(1800, 2, 0.08, 0.4); toast('스틸!'); break;
      case 'ankle': toast(d.fall ? '앵클 브레이크!' : '제쳤다!'); break;
      case 'move': if (NAMES[d.v]) note(mine(d.i) ? NAMES[d.v] : `${opp}의 ${NAMES[d.v]}`, 900); break;
      case 'rough': tone(140, 70, 0.1, 0.35); hiss(700, 1, 0.1, 0.3); View.kick(0.12); note(d.v === 'push' ? (mine(d.i) ? '밀쳤어요. 심판은 못 봤네요' : `${opp}가 밀쳤어요`) : mine(d.i) ? '옷을 잡았어요. 상대가 느려져요' : `${opp}가 옷을 잡았어요`, 900); break;
      case 'foul': tone(2300, 2250, 0.4, 0.12, 'square'); toast('파울!'); break;
      case 'fake': if (mine(d.i)) note('펌프 페이크. 슛은 버튼을 길게 눌렀다 떼세요'); break;
      case 'timing': if (mine(d.i)) note({ perfect: '완벽한 타이밍', good: '좋은 타이밍', early: '조금 일찍 뗐어요', late: '조금 늦게 뗐어요' }[d.grade] + (d.contest > 0.45 ? ', 수비가 붙었어요' : '')); break;
      case 'deny': if (mine(d.i)) note({ far: '골대에 더 가까이 가야 해요', tired: '체력이 부족해요' }[d.why]); break;
      case 'grab': if (!d.changed && d.rebound) note(mine(d.i) ? '공격 리바운드! 계속 공격하세요' : `${opp}가 리바운드를 잡았어요`); break;
      case 'turnover':
        if (d.why === 'foul') { note(mine(d.to) ? `${opp}의 파울. 내 공격으로 시작` : `내 파울. ${opp} 공격으로 시작`); break; }
        if (d.why === 'air') { toast('에어볼!'); buzz(); }
        note(mine(d.to) ? '공격권을 가져왔어요. 내 공격으로 시작' : `공격권을 내줬어요. ${opp} 공격으로 시작`); break;
      case 'check': note(mine(d.i) ? '내 공격' : `${opp} 공격, 막으세요`); break;
      case 'violation': buzz(); note(mine(d.i) ? '12초 안에 슛을 못 했어요' : `${opp}가 12초를 넘겼어요`); break;
      case 'score':
        if (d.kind !== 'dunk') toast(`${mine(d.i) ? '' : opp + ' '}${NAMES[d.kind] || (d.pts === 2 ? '2점슛' : '골')} +${d.pts}`);
        [523, 659, 784].forEach((f, k) => tone(mine(d.i) ? f : f * 0.6, mine(d.i) ? f : f * 0.55, 0.16, 0.09, 'triangle', 0.12 + k * 0.08));
        if (d.win) buzz();
        break;
      case 'over': finish(d.win);
    }
  }

  /* ---------- 키보드 ---------- */
  const down = new Set();
  const DEF = { floater: 'push', dunk: 'hold' }; // 공이 없을 때 같은 자리 버튼이 하는 일
  const ACT = { Space: 'shoot', KeyJ: 'cross', KeyZ: 'cross', KeyK: 'layup', KeyX: 'layup', KeyL: 'dunk', KeyC: 'dunk', KeyI: 'floater', KeyV: 'floater' };
  const MOVE = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ShiftLeft', 'ShiftRight'];
  function press(k) {
    const off = Sim.has(me);
    if (!off && k === 'layup') inp.box = true;
    if (Net.role === 'guest') {
      if (!off && DEF[k]) Net.press(DEF[k]);
      if (off || k === 'shoot' || k === 'cross') Net.press(off ? k : k === 'shoot' ? 'jump' : 'steal');
      return document.querySelector(`#act [data-k=${k}]`).classList.add('down');
    }
    if (k === 'shoot') { if (off) inp.shoot = true; else inp.jump = true; }
    else if (k === 'cross') { if (off) inp.cross = true; else inp.steal = true; }
    else if (off) { inp[k] = true; if (k === 'floater') inp.fhold = true; }
    else if (DEF[k]) inp[DEF[k]] = true;
    document.querySelector(`#act [data-k=${k}]`).classList.add('down');
  }
  function release(k) { if (k === 'layup') inp.box = false; if (k === 'shoot' || k === 'floater') { inp.shoot = inp.fhold = false; Net.release(); } document.querySelector(`#act [data-k=${k}]`).classList.remove('down'); }
  addEventListener('keydown', e => {
    if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) { if (G.mode === 'play') pause(); else if (G.mode === 'pause') resume(); } return; }
    if (G.mode !== 'play') return;
    if (ACT[e.code] || MOVE.includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    down.add(e.code); if (ACT[e.code]) press(ACT[e.code]);
  });
  addEventListener('keyup', e => { down.delete(e.code); if (ACT[e.code]) release(ACT[e.code]); });

  /* ---------- 터치 ---------- */
  const stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 }, zone = $('stick'), base = $('base'), knob = $('knob');
  zone.addEventListener('pointerdown', e => {
    if (stick.id !== null) return;
    zone.setPointerCapture(e.pointerId); const r = zone.getBoundingClientRect();
    Object.assign(stick, { id: e.pointerId, ox: Math.max(66, e.clientX), oy: Math.min(innerHeight - 66, e.clientY) });
    base.style.left = stick.ox - r.left + 'px'; base.style.top = stick.oy - r.top + 'px'; base.style.bottom = 'auto'; moveStick(e);
  });
  function moveStick(e) {
    if (e.pointerId !== stick.id) return;
    const dx = e.clientX - stick.ox, dy = e.clientY - stick.oy, n = Math.hypot(dx, dy), k = n > 58 ? 58 / n : 1;
    stick.x = dx * k / 58; stick.y = dy * k / 58; if (n < 8) stick.x = stick.y = 0;
    knob.style.transform = `translate(${dx * k}px,${dy * k}px)`;
  }
  zone.addEventListener('pointermove', moveStick);
  const endStick = e => { if (e.pointerId !== stick.id) return; dropStick(); };
  function dropStick() { stick.id = null; stick.x = stick.y = 0; knob.style.transform = base.style.left = base.style.top = base.style.bottom = ''; }
  zone.addEventListener('pointerup', endStick); zone.addEventListener('pointercancel', endStick);
  for (const b of document.querySelectorAll('#act button')) {
    b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) {} press(b.dataset.k); });
    for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => release(b.dataset.k));
  }
  addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('touchmove', e => { if (!e.target.closest('.sheet')) e.preventDefault(); }, { passive: false });
  function clearInput() { down.clear(); dropStick(); inp.mx = inp.mz = 0; inp.sprint = inp.shoot = inp.fhold = inp.box = false; Net.release(); document.querySelectorAll('#act .down').forEach(b => b.classList.remove('down')); }

  function readMove() {
    let x = 0, z = 0, run = false;
    if (stick.id !== null) { x = stick.x; z = stick.y; const n = Math.hypot(x, z); run = n > 0.9; if (n) { const k = Math.min(1, n / 0.6) / n; x *= k; z *= k; } }
    else {
      const on = (...c) => c.some(k => down.has(k));
      x = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'); z = on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp'); run = on('ShiftLeft', 'ShiftRight');
      if (x && z) { x *= 0.707; z *= 0.707; }
    }
    inp.mx = x; inp.mz = z; inp.sprint = run; base.classList.toggle('run', run);
  }

  /* ---------- 메뉴 ---------- */
  const seg = (id, key, opts) => {
    $(id).innerHTML = opts.map(([v, t]) => `<label><input type="radio" name="${id}" id="${id}${v}" value="${v}"><span>${t}</span></label>`).join('');
    ($(id + save[key]) || $(id + opts[1][0])).checked = true;
    $(id).addEventListener('change', e => { save[key] = +e.target.value; store(); });
  };
  seg('lv', 'lv', Sim.LEVELS.map((l, i) => [i, l.name])); seg('tg', 'tg', [[7, '7점'], [11, '11점'], [21, '21점']]);
  const touch = matchMedia('(pointer:coarse)').matches, kb = s => touch ? '' : `<kbd>${s}</kbd>`;
  const MOVES = [
    ['이동', touch ? '왼쪽을 누른 채 끌기. 끝까지 밀면 전력 질주' : 'WASD 또는 방향키, Shift로 전력 질주'],
    ['슛' + kb('Space'), '길게 눌렀다가 초록 구간에서 떼기. 짧게 누르면 페이크'],
    ['크로스오버' + kb('J'), '수비가 쏠린 반대쪽으로 쓰면 중심을 무너뜨려요'],
    ['레이업' + kb('K'), '골대로 파고들며 마무리'],
    ['덩크' + kb('L'), '골대 가까이에서 체력을 써서 내리꽂기'],
    ['플로터' + kb('I'), '슛처럼 길게 눌렀다 초록 구간에서 떼기. 블락을 넘기는 높은 포물선이에요'],
    ['블락' + kb('Space'), '상대가 슛할 때 버튼이 노랗게 커지면 누르기. 떠 있는 리바운드도 잡아요'],
    ['스틸' + kb('J'), '상대가 크로스오버할 때 노리기. 빗나가면 느려져요'],
    ['규칙', '3점 라인 안 1점, 밖 2점. 공을 놓치거나 뺏기거나 에어볼이면 상대 공격으로 시작'],
  ];
  const MORE = [
    ['박스아웃' + kb('K'), '슛이 올라가면 상대와 골대 사이에서 꾹 누르기. 등으로 막고 공도 더 멀리서 잡아요'],
    ['밀치기' + kb('I'), '붙어 있을 때 누르면 상대가 휘청해요. 리바운드 자리싸움에 좋아요'],
    ['옷 잡기' + kb('L'), '붙어 있을 때 누르면 상대가 잠깐 느려지고 못 뛰어요'],
    ['파울', '밀치기와 잡기는 자주 쓸수록 잘 걸려요. 걸리면 상대 공격, 슛하는 상대였다면 상대가 1점'],
    ['페이드어웨이', '스틱을 골대 반대로 하고 슛. 뒤로 물러나며 던져 블락이 어려워요'],
    ['스텝백', '스틱을 골대 반대로 하고 크로스. 순간 거리를 벌려요'],
    ['유로스텝', '스틱을 옆으로 하고 레이업. 반대로 한 발, 그쪽으로 한 발'],
    ['스핀무브', '크로스를 연달아 두 번. 수비를 등지고 돌아 들어가요'],
    ['훅슛', '스틱을 옆으로 하고 플로터. 4.5m 안에서만'],
    ['리버스 레이업', '골대 옆에서 스틱을 반대편으로 하고 레이업'],
    ['더블 클러치', '레이업으로 떠 있을 때 레이업 한 번 더. 블락을 피해요'],
    ['체이스다운 블락', '돌파당했을 때 뒤에서 쫓다가 버튼이 노란 추격으로 바뀌면 누르기'],
    ['윈드밀, 360 덩크', '수비가 멀 때 전력 질주하면서 덩크'],
  ];
  document.querySelectorAll('.moves').forEach(d => { d.innerHTML = (d.closest('#menu') ? MOVES : [...MOVES, ...MORE]).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join(''); });
  const show = id => { for (const s of ['menu', 'how', 'pause', 'over', 'online']) $(s).hidden = s !== id; };
  const inGame = on => { $('hud').hidden = $('pad').hidden = $('pau').hidden = !on; $('net').hidden = !on || !Net.role; $('mark').hidden = true; };
  function begin() { wake(); clearInput(); $('toast').classList.remove('on'); show(null); inGame(true); opp = Net.role ? '친구' : '상대'; $('opName').textContent = opp; if (Net.role !== 'guest') Sim.reset('play', { target: save.tg, level: save.lv, friend: Net.role === 'host' }); else G.mode = 'play'; inp = G.input[0]; again = false; document.activeElement && document.activeElement.blur(); }
  function menu() { if (Net.role === 'host') mark(''); Net.leave(); Net.unwatch(); waiting(false); show('menu'); inGame(false); $('note').classList.remove('on'); $('meter').hidden = true; Sim.reset('demo'); inp = G.input[0]; }
  function pause() { if (!Net.role) G.mode = 'pause'; clearInput(); inGame(false); $('meter').hidden = true; $('pause').querySelector('h2').textContent = Net.role ? '경기는 계속되고 있어요' : '일시정지'; show('pause'); }
  function resume() { show(null); inGame(true); G.mode = 'play'; document.activeElement.blur(); }
  function finish(win) {
    if (!Net.role) { save[win ? 'win' : 'loss']++; store(); }
    again = false; $('again').textContent = '다시 하기'; $('opTh').textContent = opp; inGame(false); $('note').classList.remove('on');
    $('res').textContent = win ? '이겼어요' : '졌어요'; $('final').textContent = G.score.join(' : ');
    const S = G.P.map(p => p.stats), row = (n, f) => `<tr><td>${n}</td><td>${f(S[0])}</td><td>${f(S[1])}</td></tr>`;
    $('stats').innerHTML = row('야투', s => `${s.fgm}/${s.fga}`) + row('2점슛', s => s.two) + row('덩크', s => s.dunk) + row('리바운드', s => s.reb) + row('스틸', s => s.stl) + row('블락', s => s.blk) + row('앵클 브레이크', s => s.ankle) + row('파울', s => s.foul) + (Net.role ? '' : `<tr><td>통산 승리</td><td>${save.win}</td><td>${save.loss}</td></tr>`);
    show('over');
  }
  const icon = () => { $('snd').innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 9v6h4l6 5V4L7 9z"/>${save.mute ? '<path d="M15.5 9l5 6m0-6l-5 6" stroke="currentColor" stroke-width="2"/>' : '<path d="M16 8.5a5 5 0 010 7M18.5 6a9 9 0 010 12" fill="none" stroke="currentColor" stroke-width="2"/>'}</svg>`; $('snd').setAttribute('aria-label', save.mute ? '소리 켜기' : '소리 끄기'); };
  icon();
  $('snd').onclick = () => { save.mute = !save.mute; store(); icon(); wake(); $('snd').blur(); };
  $('pau').onclick = pause; $('resume').onclick = resume; $('quit').onclick = menu; $('start').onclick = begin; $('again').onclick = () => { if (!Net.role) return begin(); again = true; $('again').textContent = '친구를 기다리는 중'; }; $('toMenu').onclick = menu;
  $('howBtn').onclick = () => show('how'); $('howClose').onclick = () => show('menu');
  document.addEventListener('visibilitychange', () => { if (document.hidden && !Net.role && G.mode === 'play' && G.phase !== 'done') pause(); });
  addEventListener('blur', clearInput);

  /* ---------- 매 프레임 ---------- */
  const mt = $('meter'); let gauge = null;
  function drawGauge(W) {
    const pct = t => t / W.max * 100, [win, , line] = mt.children;
    win.style.bottom = pct(W.ideal - W.good * 0.7) + '%'; win.style.height = pct(W.good * 1.4) + '%'; line.style.bottom = pct(W.ideal) + '%';
  }
  const btn = Object.fromEntries([...document.querySelectorAll('#act button')].map(b => [b.dataset.k, b]));
  const set = (el, s) => { if (el.textContent !== s) el.textContent = s; };
  const LABEL = { floater: ['플로터', '밀치기'], layup: ['레이업', '박스\n아웃'], dunk: ['덩크', '잡기'] };
  function hud() {
    set($('s0'), String(G.score[0])); set($('s1'), String(G.score[1]));
    set($('clock'), String(Math.ceil(G.clock))); $('clock').classList.toggle('low', G.clock < 4);
    const off = Sim.has(me) || (B.state === 'shot' && B.shooter === 0 && B.age < 0.3) || (G.phase !== 'live' && G.next === 0);
    set(btn.shoot.firstElementChild, off ? '슛' : Sim.canBlock(me) === 'chase' ? '추격' : B.state !== 'held' && !Sim.threat(me, G.P[1]) ? '점프' : '블락'); set(btn.cross.firstElementChild, off ? '크로스' : '스틸');
    const bk = Sim.canBlock(me); btn.shoot.classList.toggle('now', !!bk);
    for (const k of ['floater', 'layup', 'dunk']) { set(btn[k].firstElementChild, LABEL[k][off ? 0 : 1]); btn[k].classList.toggle('off', off ? !Sim.canFinish(me, k) : k !== 'layup' && Sim.dist(me, G.P[1]) > 1.35); }
    btn.layup.classList.toggle('now', !off && !!me.box);
    const mtT = Net.role === 'guest' ? Net.meter() : (me.act === 'shot' || me.act === 'floater') && !me.d.done ? me.t : -1, m = mtT >= 0 && !$('hud').hidden;
    const lost = B.state === 'loose' || B.state === 'shot'; $('mark').hidden = !lost;
    if (lost) { const [bx, by] = View.project(B.x, B.y, B.z); $('mark').style.transform = `translate(${Sim.clamp(bx, 24, innerWidth - 24)}px,${Sim.clamp(by, 24, innerHeight - 24)}px)`; $('mark').classList.toggle('free', B.state === 'loose'); }
    mt.hidden = !m;
    const W = (Net.role === 'guest' ? Net.held() : me.act) === 'floater' ? FLOAT : SHOT;
    if (m && W !== gauge) { gauge = W; drawGauge(W); }
    if (m) { const [x, y] = View.project(me.x, me.y + 1.5, me.z); mt.style.transform = `translate(${x + 44}px,${y - 52}px)`; mt.children[1].style.transform = `scaleY(${Math.min(1, mtT / W.max)})`; }
  }
  /* ---------- 친구와 대결 ---------- */
  const SITE = 'https://j-heetae.github.io/twobound/halfcourt/'; // 친구가 로그인 없이 들어올 수 있는 공개 주소
  let again = false, waitOn = false, quiet = 0, lobbyT = 0;
  function waiting(on) { if (on === waitOn) return; waitOn = on; $('wait').hidden = !on; }
  const say = s => { $('lobbyMsg').textContent = s; };
  const link = () => location.href.split('#')[0] + '#' + Net.code;
  function online(dt) {
    // 잠깐 늦는 건 넘기고, 3초 넘게 소식이 없을 때만 경기를 멈춘다
    const st = Net.stale(); waiting(st > 3000);
    if (Net.role === 'host' && st > 500) { const o = G.input[1]; o.mx = o.mz = 0; }
    const way = Net.direct ? '직접 연결' : '중계 연결', tag = `${way} ${Net.rtt ? Net.rtt + 'ms' : ''}`; if ($('net').textContent !== tag) $('net').textContent = tag;
    $('net').classList.toggle('bad', st > 500 || Net.rtt > 350);
    // 화면이 켜져 있는 동안만 센다. 메신저에 다녀온 시간은 넣지 않는다
    quiet = Net.silent() > 1500 ? quiet + dt : 0;
    if (quiet > 45) return gone();
    if (Net.role === 'guest') {
      Net.holdClock(dt); Net.coast(dt, inp); Net.sendInput(inp, again);
      if (G.phase !== 'done' && !$('over').hidden && G.phase !== 'over') begin();
    } else {
      if (!waitOn) { acc = Math.min(acc + dt, 0.1); while (acc >= STEP) { Sim.step(STEP); Net.afterStep(); acc -= STEP; } }
      if (G.phase === 'done' && again && Net.again) begin();
      Net.sendState(again);
    }
  }
  function gone() { menu(); lobby(); say('친구가 나갔어요. 새 방을 만들어 다시 초대하세요.'); }
  const mark = c => { try { if (c) sessionStorage.setItem('halfcourt-host', c); else sessionStorage.removeItem('halfcourt-host'); } catch (e) {} history.replaceState(null, '', c ? '#' + c : location.pathname + location.search); };
  function lobby() {
    show('online'); $('found').innerHTML = '';
    if (Net.available) Net.watch(rooms => {
      $('found').innerHTML = rooms.map(c => `<button class="go" data-c="${c}">${c} 방에 들어가기</button>`).join('');
      if (rooms.length && $('make').hidden === false) say('기다리는 방이 있어요. 친구가 알려 준 코드와 같은지 보고 들어가세요.');
    });
    $('room').hidden = true; $('make').hidden = $('joinRow').hidden = !Net.available; $('site').hidden = Net.available || !SITE; $('site').href = SITE || '#';
    say(Net.available ? '방을 만들고 링크를 보내면, 친구는 눌러서 바로 들어와요.' : SITE ? '온라인 대결은 아래 주소에서 할 수 있어요. 친구도 로그인 없이 들어와요.' : '온라인 대결은 아직 이 주소에서 할 수 없어요.');
  }
  const handlers = {
    status() { if (Net.role && !Net.linked) say(Net.role === 'host' ? (Net.broker ? '방이 열렸어요. 링크를 보낸 뒤 이 화면으로 돌아와 기다려 주세요.' : '서버에 연결하는 중이에요.') : Net.broker ? '방을 찾는 중이에요. 친구 휴대폰에 게임 화면이 켜져 있어야 해요.' : '서버에 연결하는 중이에요.'); },
    linked() { if (Net.role === 'host') { begin(); } else { clearTimeout(lobbyT); say('방을 찾았어요. 친구가 게임 화면으로 돌아오면 시작해요.'); } },
    start() { begin(); },
    event: onEvent,
    full() { menu(); lobby(); say('이미 두 명이 하고 있는 방이에요.'); },
    gone() { gone(); },
  };
  const fail = () => { Net.leave(); lobby(); say('연결하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.'); };
  $('friend').onclick = lobby; $('onBack').onclick = menu;
  const slow = () => { clearTimeout(lobbyT); lobbyT = setTimeout(() => { if (Net.role && !Net.linked && !Net.broker) say('서버에 연결하지 못하고 있어요. 와이파이를 끄고 데이터로, 또는 반대로 바꿔 보세요.'); else if (Net.role === 'guest' && !Net.linked) say(`${Net.code} 방이 안 보여요. 친구에게 방 화면을 켜 두라고 하거나, 새 링크를 받아 주세요. 계속 찾고 있어요.`); }, 12000); };
  $('found').onclick = e => { const c = e.target.dataset.c; if (c) join(c); };
  $('make').onclick = () => host('');
  function host(code) { wake(); Net.unwatch(); $('found').innerHTML = ''; Net.open('host', code, handlers).catch(fail); mark(Net.code); slow(); $('linkTxt').textContent = link(); $('make').hidden = $('joinRow').hidden = true; $('room').hidden = false; $('code').textContent = Net.code; $('invite').textContent = '초대 링크 보내기'; say('서버에 연결하는 중이에요.'); }
  $('invite').onclick = async () => {
    const url = link();
    try { if (navigator.share && touch) { await navigator.share({ title: '1대1 반코트', text: '농구 한 판 하자', url }); return; } } catch (e) { if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); $('invite').textContent = '링크를 복사했어요'; } catch (e) { say(url); }
  };
  const join = c => {
    const code = c.trim().toUpperCase();
    if (!/^[A-Z2-9]{6}$/.test(code)) return say('방 코드는 여섯 글자예요.');
    wake(); Net.unwatch(); $('found').innerHTML = ''; Net.open('guest', code, handlers).catch(fail); slow(); $('make').hidden = $('joinRow').hidden = true; say('서버에 연결하는 중이에요.');
  };
  $('joinRow').onsubmit = e => { e.preventDefault(); $('codeIn').blur(); join($('codeIn').value); };
  function invited() { const c = location.hash.slice(1); if (Net.available && /^[A-Z2-9]{6}$/.test(c) && !Net.role) { let mineCode = ''; try { mineCode = sessionStorage.getItem('halfcourt-host'); } catch (e) {} lobby(); if (mineCode === c) return host(c); $('codeIn').value = c; $('make').hidden = true; say('친구가 농구 한 판 하자고 불렀어요.'); } }
  addEventListener('hashchange', invited);

  const STEP = 1 / 120; let acc = 0, prev = 0, manual = false;
  function frame(dt, real) {
    if (G.mode === 'play') readMove();
    if (Net.role && G.mode === 'play') online(dt);
    else { acc = Math.min(acc + dt, 0.1); while (acc >= STEP) { Sim.step(STEP); acc -= STEP; } }
    if (G.mode === 'play') hud();
    View.render(dt, real);
  }
  function loop(t) { if (manual) return; const real = Math.min(1, (t - prev) / 1000 || 0); prev = t; frame(Math.min(real, 0.05), real); requestAnimationFrame(loop); }
  show('menu'); inGame(false); Sim.reset('demo'); inp = G.input[0]; invited(); requestAnimationFrame(loop);
  window.halfcourt = { manual: () => { manual = true; }, frame, begin, finish, save };
}
