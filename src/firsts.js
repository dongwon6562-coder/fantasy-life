// 내 삶의 처음들 (62단계 도우미4): 첫 싸움·첫 일자리와 옥살이는 큰 장면(bigMoment)으로 남긴다.
// 큰 장면은 여러 달 보내기를 멈춘다. 그래서 첫 의뢰는 연대기에만 적는다.
// 처음은 삶마다 한 번. 이미 여러 번 겪은 옛 저장에서는 뒤늦게 '처음'이라고 하지 않는다.
// g.fit.firsts = { fight, quest, job, jails(갇힌 횟수) } (대를 이으면 비운다)
import { HOOKS } from './hooks.js';
import { bigMoment } from './fit.js';
import { J } from './narrative/text.js';

const firsts = (g) => ((g.fit ??= {}).firsts ??= {});
/** 처음이면 표시하고 true */
function first(g, what) { const f = firsts(g); if (f[what]) return false; f[what] = g.date.year * 12 + g.date.month; return true; }

/** 교전이나 결투가 끝난 뒤. foe: 상대 이름, end: 'win' | 'flee' | 'lose' */
export function firstFight(g, foe, end, who = null) {
  if (!first(g, 'fight')) return;
  foe = String(foe).replace(/\s*×\d+/g, ' 무리'); // '거대 쥐 ×6와' 대신 '거대 쥐 무리와'
  const T = {
    win: ['첫 싸움에서 이겼다', `${J(foe, '과/와')} 맞서 끝까지 서 있었다. 손이 한참 떨렸다. 이긴 뒤에야 무서웠다.`, 'good'],
    flee: ['첫 싸움에서 물러났다', `${J(foe, '을/를')} 앞에 두고 등을 돌렸다. 살아 돌아왔다. 그날 밤 몇 번이고 그 자리로 되돌아가 보았다.`, 'bad'],
    lose: ['첫 싸움에서 졌다', `${foe}에게 졌다. 바닥이 얼마나 차가운지, 쓰러져 본 사람만 안다.`, 'bad'],
  }[end];
  bigMoment(g, { kind: 'fight', title: T[0], text: T[1], tone: T[2], who });
}
export function firstQuest(g, name) {
  if (!first(g, 'quest')) return;
  g.chronicle.push({ y: g.date.year, m: g.date.month, text: `길드 장부에 처음으로 이름을 올리고 "${name}" 의뢰를 맡았다.`, rel: 100 });
}
export function firstJob(g, place, job) {
  if (!first(g, 'job')) return;
  bigMoment(g, { kind: 'job', title: '첫 일자리를 얻었다', text: `${place}에서 ${job} 일을 시작했다. 내 손으로 버는 돈은 처음이 아니어도, 내 자리는 처음이다.`, tone: 'good' });
}
export function jailedNow(g, place, months) {
  const f = firsts(g), n = f.jails = (f.jails ?? 0) + 1;
  if (n === 1) return bigMoment(g, { kind: 'jail', title: '감옥에 갇혔다', text: `${place}에서 붙잡혔다. ${months}달을 살아야 한다. 등 뒤에서 빗장이 걸리는 소리가 났다.`, tone: 'bad' });
  // 두 번째부터는 한 해 넘는 형만 크게, 짧은 옥살이는 연대기에만 (자주 갇히는 삶에서 같은 카드가 되풀이됐다)
  const text = `${place}에서 또 붙잡혔다. 이번이 ${n}번째다. ${months}달. 간수가 얼굴을 알아보고 아무 말 없이 문을 열었다.`;
  if (months >= 12) bigMoment(g, { kind: 'jail', title: '긴 형을 받다', text, tone: 'bad' });
  else g.chronicle.push({ y: g.date.year, m: g.date.month, text, rel: 100 });
}

HOOKS.heir.push((g) => { if (g.fit) g.fit.firsts = {}; });
HOOKS.migrate.push((g) => {
  if (g.fit?.firsts) return;
  const f = firsts(g), st = g.life?.stats ?? {}, d = g.duelStats ?? {};
  if (st.fights || d.wins || d.losses) f.fight = -1;
  if (st.quests || g.swordway?.gd?.first) f.quest = -1;
  if (g.life?.job || Object.keys(g.life?.jobPast ?? {}).length) f.job = -1;
});
