import './lsshim.js';
import '../src/content.js';
// 53단계 페이블: 사건 글에서 그 사람의 기분을 얼마나 읽어 내는지 잰다 (사건 창에 초상이 뜨는 사건 가운데 몇 %가 표정이 바뀌나).
//   node tools/art53mood.js [씨앗 수]
import { newGame, endMonth, rngOf } from '../src/game.js';
import { resolveEvent } from '../src/events.js';
import { moodFromText, portrait } from '../src/art/portrait.js';
let withWho = 0, hit = 0, events = 0, bad = 0; const by = {};
for (let seed = 1; seed <= (+process.argv[2] || 4); seed++) {
  const g = newGame({ name: '한스', sex: 'm', familyId: 'merchant', mode: 'free', seed: 5300 + seed });
  for (let m = 0; m < 12 * 50 && !g.over; m++) {
    for (let k = 0; k < 6 && g.pendingEvent; k++) {
      const e = g.pendingEvent; events++;
      const c = e.ctx ?? {};
      let who = null;
      for (const key of ['id', 'pid', 'who', 'target']) { const q = typeof c[key] === 'number' ? g.people.find((x) => x.id === c[key]) : null; if (q && !q.isPlayer && q.name && `${e.title} ${e.text}`.includes(q.name)) { who = q; break; } }
      if (who && process.env.DUMP) console.log(who.name, '::', e.title, '::', String(e.text).slice(0, 110).replace(/\n/g, ' '));
      if (who) { withWho++; const md = moodFromText(`${e.title}. ${e.text}`, who.name); if (md) { hit++; by[md] = (by[md] ?? 0) + 1; } const s = portrait(g, who, { size: 88, bust: true }); if (/NaN|undefined/.test(s)) bad++; }
      resolveEvent(g, rngOf(g), 0);
    }
    if (!g.over) endMonth(g, [{ id: 'rest' }]);
  }
}
console.log(`사건 ${events}, 초상이 뜨는 사건 ${withWho}, 글에서 기분을 읽은 것 ${hit} (${(hit / Math.max(1, withWho) * 100).toFixed(0)}%)`, JSON.stringify(by), 'broken', bad);
