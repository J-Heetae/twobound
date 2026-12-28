// 컴퓨터끼리 붙여 보고 랠리 길이와 끝나는 이유를 재요. node dev/tune.mjs [지연ms]
import { Match, Bot } from '../match.js';
const lag = (+process.argv[2] || 0) / 1000;
for (const [a, b] of [['easy', 'easy'], ['normal', 'normal'], ['hard', 'hard'], ['easy', 'hard']]) {
  const why = {}, lens = [], q = [0, 0, 0], win = [0, 0]; let bad = 0, secs = 0;
  for (let k = 0; k < 6; k++) {
    const M = [0, 1].map(r => new Match(r, (e, x, mine) => { if (e === 'hit' && mine) q[x.q]++; if (e === 'state' && x.last && x.last.win >= 0 && r === 0) { why[x.last.why] = (why[x.last.why] || 0) + 1; win[x.last.win]++; lens.push(n); n = 0; } if (e === 'hit' && mine) n++; })); let n = 0;
    M.forEach(m => (m.lag = lag * 2)); const B = [new Bot(M[0], a), new Bot(M[1], b)], wire = [[], []]; M[0].start(3, k % 2);
    let t = 0; for (; t < 2400 && !(M[0].S.over >= 0 && M[1].S && M[1].S.over >= 0); t += 1 / 60) {
      B.forEach(x => x.tick(1 / 60));
      M.forEach((m, i) => { wire[1 - i].push([t + lag, JSON.stringify(m.pack())]); });
      M.forEach((m, i) => { while (wire[i].length && wire[i][0][0] <= t) { const s = wire[i].shift()[1]; if (Math.random() > 0.2) m.apply(JSON.parse(s)); } });
    }
    secs += t; if (JSON.stringify(M[0].S) !== JSON.stringify(M[1].S)) bad++;
  }
  lens.sort((x, y) => x - y);
  console.log(`${a}/${b}`, 'points', win.join(':'), 'rally med', lens[lens.length >> 1], 'p90', lens[lens.length * .9 | 0], 'why', JSON.stringify(why), 'q', q.join('/'), 'min/match', (secs / 720).toFixed(1), 'mismatch', bad);
}
