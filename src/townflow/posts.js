// 마을에 꼭 있어야 하는 자리 (62단계 도우미4): 에른의 사제·경비대원·대장장이·약초사·방앗간·여관·빵집 주인·촌장이 죽거나 떠나면
// 그 자리가 몇 해씩, 사제는 대개 끝까지 비어 있었다(25년 삶에서 사제 없는 달 77%). 몇 달 뒤 새 사람이 온다.
// - 사제는 교구가, 경비대원은 영주가 보낸다. 가게와 일터는 일을 거들던 마을 사람이 잇거나 다른 고장에서 새 사람이 온다.
// - 촌장은 플레이어가 마을에 사는 어른이면 선거 장면(village)의 몫이라 여기서는 고르지 않는다.
// 비어 있는 동안 못 하는 까닭은 vacant.js의 vacantWhy(g, job). 상태 g.townflow.posts = { [job]: { since, at } }. 게임 난수는 쓰지 않는다(ownRng).
import { HOOKS } from '../hooks.js';
import { J } from '../narrative/text.js';
import { living, ageYears, fullName } from '../npc.js';
import { playerAge } from '../game.js';
import { PLACES } from '../places.js';
import { holder } from './vacant.js';
import { TF, mi, ownRng, newcomer, NEAR, HOME, tlog } from './index.js';

const POSTS = {
  priest: { name: '사제', wait: [3, 6], age: [28, 42], sex: 'm', traits: ['pious', 'kind'], from: ['harfen', 'leocast'], come: (p, f) => `${f} 교구에서 보낸 젊은 사제 ${J(p, '이/가')} 예배당 문을 다시 열었다. 첫 종이 조금 늦게 울렸다.` },
  guard: { name: '경비대원', wait: [2, 4], age: [20, 32], from: ['harfen', 'verden'], come: (p, f) => `영주가 보낸 경비대원 ${J(p, '이/가')} ${f}에서 와 초소에 짐을 풀었다.` },
  smith: { name: '대장장이', wait: [4, 8], age: [25, 42], heir: '대장간 불을 다시 지폈다', come: (p, f) => `${f}에서 온 대장장이 ${J(p, '이/가')} 식어 있던 대장간을 맡았다. 아침부터 망치 소리가 난다.` },
  herbalist: { name: '약초사', wait: [4, 8], age: [25, 45], heir: '약초 다발을 물려받았다', come: (p, f) => `${f}에서 온 약초사 ${J(p, '이/가')} 처마에 약초를 널었다. 앓던 사람들이 벌써 문 앞에 섰다.` },
  miller: { name: '방앗간 주인', wait: [3, 7], age: [28, 45], heir: '방앗간 물레바퀴를 다시 돌렸다', come: (p, f) => `${f}에서 온 ${J(p, '이/가')} 멈춰 있던 방앗간을 맡았다.` },
  innkeeper: { name: '여관 주인', wait: [3, 7], age: [28, 48], heir: '여관 문을 다시 열었다', come: (p, f) => `${f}에서 온 ${J(p, '이/가')} 닫혀 있던 여관을 맡았다. 저녁에 창마다 불이 켜졌다.` },
  baker: { name: '빵집 주인', wait: [3, 7], age: [25, 45], heir: '화덕에 다시 불을 넣었다', come: (p, f) => `${f}에서 온 ${J(p, '이/가')} 빵집을 맡았다. 새벽 냄새가 돌아왔다.` },
  elder: { name: '촌장', wait: [2, 5], heir: '촌장이 되었다', pick: (p) => ageYears(p) >= 45 && ageYears(p) <= 65 },
};
const isHere = (p) => (p.place ?? HOME) === HOME;
const HANDS = ['apprentice', 'laborer'];
/** 이을 마을 사람: 일을 배우던 젊은이·일꾼 (촌장은 나이 지긋한 농부·일꾼) */
function heirFor(g, job, rng) {
  const P = POSTS[job];
  if (!P.heir) return null;
  const ok = P.pick ?? ((p) => ageYears(p) >= 18 && ageYears(p) <= 40);
  const list = living(g).filter((p) => !p.isPlayer && isHere(p) && !g.player.familyIds.includes(p.id) && (P.pick ? ['farmer', ...HANDS] : HANDS).includes(p.job) && ok(p));
  return list.length ? rng.pick(list) : null;
}

HOOKS.afterNpc.push((g, _rng, sim) => {
  if (!g.player || !g.people || g.over) return;
  const posts = (TF(g).posts ??= {}), now = mi(g);
  Object.keys(POSTS).forEach((job, i) => {
    if (holder(g, job)) { delete posts[job]; return; }
    const P = POSTS[job], rng = ownRng(g, 71 + i * 7);
    if (job === 'elder' && (g.village?.office?.place === HOME || (playerAge(g) >= 18 && (g.life?.place ?? HOME) === HOME))) { delete posts[job]; return; }
    const v = (posts[job] ??= { since: now, at: now + rng.int(...P.wait) });
    if (now < v.at) return;
    const heir = job === 'elder' || rng.chance(0.5) ? heirFor(g, job, rng) : null;
    let p = heir, text;
    if (heir) {
      heir.job = job;
      text = job === 'elder' ? `빈 촌장 자리에 ${J(fullName(heir), '이/가')} 앉게 되었다. 몇 달을 끈 이야기였다.` : `마을에서 일을 거들던 ${J(fullName(heir), '이/가')} ${P.heir}.`;
      heir.history.push({ y: g.date.year, m: g.date.month, text: job === 'elder' ? '에른 마을의 촌장이 되었다.' : `비어 있던 ${P.name} 자리를 이었다.` });
    } else {
      if (!P.come) { v.at = now + 3; return; }
      const from = rng.pick(P.from ?? NEAR);
      p = newcomer(g, rng, { job, sex: P.sex, age: rng.int(...P.age) * 12, why: 'post', from });
      p.skill = rng.int(35, 60);
      if (P.traits) p.traits = [...P.traits];
      text = P.come(fullName(p), PLACES[from]?.name ?? '먼 고장');
      p.history.push({ y: g.date.year, m: g.date.month, text: `${PLACES[from]?.name ?? '먼 고장'}에서 에른 마을로 와 ${P.name} 자리를 맡았다.` });
    }
    delete posts[job];
    sim?.push?.({ text, who: [p.id], weight: 3 });
    tlog(g, 'in', text);
  });
});
