// 아이가 식구의 병을 돌보는 길 (62단계). 병 카드는 '치료 구하기'를 하라는데 열두 살 아래 아이에게는 그 할 일이 없었다.
//  - health_kid_nurse 곁에서 간병하기 (5~13살): 이마를 식히고 물을 떠 온다. 병이 조금 가라앉고 그 사람과 가까워진다.
//  - health_kid_call  의원 부르러 가기 (6~11살): 집안 돈으로 의원·약초꾼을 데려온다. 돈이 모자라면 매달려 본다.
//  - health_kid_herb  약이 될 풀 구하기 (6~11살): 약초꾼에게 물어 풀을 뜯어 온다. 어른 약만은 못하다.
// 열두 살부터는 '치료 구하기'(health_seek)로 누구에게 맡길지 고른다. 병의 셈은 life.js가 그대로 한다(treat.by·power·left).
import { ACTIONS } from '../actions.js';
import { playerAge, gainSkill, gainStat } from '../game.js';
import { J, up, gains } from '../narrative/text.js';
import { L, note, tired, stress } from '../adventure/core.js';
import { isJailed } from '../crime.js';
import { PLACES } from '../places.js';
import { byId } from '../npc.js';
import { remember } from '../relations.js';
import { seasonOf } from '../fit.js';
import { settingOf } from '../narrative/setting.js';
import { HS, HEALERS, KINDS, clamp, mi, sevWord } from './state.js';
import { closeKin, healPower } from './life.js';

const free = (g) => !L(g).travel && !isJailed(g) && !g.over;
const kinSick = (g) => {
  const ids = new Set(closeKin(g).map((p) => p.id));
  return HS(g).sick.filter((s) => s.who !== 'me' && ids.has(s.who)).sort((a, b) => b.sev - a.sev);
};
const age = (g) => playerAge(g);
const nameOf = (g, s) => byId(g, s.who)?.name ?? '식구';
const closer = (g, s, n) => { const p = byId(g, s.who); if (p) p.affection = clamp((p.affection ?? 0) + n, -100, 100); return p; };

const NURSE = [
  (n) => `물수건을 갈아 ${n}의 이마에 얹었다. 금세 뜨거워졌다. 또 갈았다. 물통을 네 번 비웠다.`,
  (n) => `${J(n, '이/가')} 잠든 사이 숨소리를 세었다. 백까지 세고 나면 처음부터 다시 세었다.`,
  (n) => `묽은 죽을 식혀 ${n}의 입에 한 숟갈씩 넣었다. 반은 흘렸다. 그래도 반은 삼켰다.`,
  (n) => `${n} 곁에서 아는 노래를 다 불렀다. 모르는 데는 지어 불렀다. ${J(n, '이/가')} 눈을 감은 채 조금 웃었다.`,
  (n) => `밤에 ${n}의 손을 잡고 잤다. 깨어 보니 그 손이 내 머리 위에 와 있었다.`,
];
ACTIONS.push({
  id: 'health_kid_nurse', name: '곁에서 간병하기', icon: 'heart',
  desc: '앓는 식구 곁을 지킨다. 물수건을 갈고 죽을 먹인다. 아이 손이라도 없는 것보다 낫다.',
  available: (g) => age(g) >= 5 && age(g) < 14 && free(g) && kinSick(g).length > 0,
  run(g, rng) {
    const s = kinSick(g)[0];
    if (!s) return '이제 아무도 앓지 않는다. 물수건을 널어 말렸다.';
    const H = HS(g), n = nameOf(g, s), first = H.kidNurseAt !== mi(g);
    if (first) { H.kidNurseAt = mi(g); s.sev = clamp(s.sev - 4 - age(g) / 4, 0, 100); closer(g, s, 6); }
    tired(g, 8); stress(g, first ? 2 : 4);
    const h = gainSkill(g, 'healing', 0.4, 'int'), w = gainStat(g, 'wil', 0.3);
    const k = H.kidNurseN = (H.kidNurseN ?? 0) + 1;
    return `${NURSE[(k - 1) % NURSE.length](n)} ${J(n, '은/는')} ${sevWord(s.sev)}. ${gains(up('의술', h), up('의지', w))}`.trim();
  },
});

// 누구를 부를 수 있나: 의원이 있는 고장이면 의원, 없으면 약초꾼
const callee = (g) => {
  const pl = L(g).place, w = PLACES[pl]?.wage ?? 1;
  const by = HEALERS.physician.places.includes(pl) ? 'physician' : 'herbalist';
  return { by, word: by === 'physician' ? '의원' : '약초꾼', cost: Math.max(1, Math.round(HEALERS[by].cost * w)) };
};
ACTIONS.push({
  id: 'health_kid_call', name: '의원 부르러 가기', icon: 'flask',
  desc: '혼자 달려가 병을 볼 줄 아는 사람을 데려온다. 값은 집안 돈으로 치른다. 돈이 모자라면 매달려 보는 수밖에 없다.',
  available: (g) => age(g) >= 6 && age(g) < 12 && free(g) && (PLACES[L(g).place]?.house ?? 0) > 0 && kinSick(g).some((s) => !s.treat),
  run(g, rng) {
    const s = kinSick(g).find((x) => !x.treat);
    if (!s) return '이미 약을 쓰고 있다. 문밖까지 나갔다가 돌아왔다.';
    const { by, word, cost } = callee(g), n = nameOf(g, s);
    tired(g, 8);
    const paid = (g.player.familyMoney ?? 0) >= cost;
    if (!paid && !rng.chance(0.3 + g.player.stats.cha / 200)) {
      stress(g, 6); gainStat(g, 'wil', 0.3);
      return `${word} 집 문을 두드렸다. "돈은 있느냐." 고개를 저었다. 문이 닫혔다. 집까지 오는 길이 갈 때보다 멀었다.`;
    }
    if (paid) g.player.familyMoney -= cost;
    s.treat = { by, power: healPower(g, by, s.kind), left: 3 };
    const p = closer(g, s, 8);
    if (p) remember(g, p, '앓을 때 혼자 의원을 부르러 달려갔다', 2, { tag: 'nursed' });
    note(g, `${J(n, '이/가')} 앓아누웠을 때 혼자 ${word} 집까지 달려갔다.`);
    const w = gainStat(g, 'wil', 0.6);
    return `${paid
      ? `숨이 턱에 닿도록 달려가 ${J(word, '을/를')} 끌고 왔다. ${J(word, '이/가')} ${n}의 맥을 짚고 약을 지어 놓았다. 집안 돈 은화 ${cost}닢이 나갔다.`
      : `돈이 없다고 하자 ${J(word, '이/가')} 문을 닫으려 했다. 문틈에 발을 넣고 버텼다. ${J(word, '은/는')} 한숨을 쉬더니 약가방을 들었다. "네 발이 꺾이겠다. 가자."`} ${gains(up('의지', w))}`.trim();
  },
});

const HERB = {
  spring: '눈 녹은 자리에서 어린 쑥을 뜯었다.', summer: '볕이 뜨거운 데서 박하와 질경이를 뜯었다.',
  autumn: '마른 줄기 사이에서 들국화와 뿌리 몇 개를 캤다.', winter: '언 땅에는 풀이 없었다. 버드나무 껍질을 손톱으로 벗겼다.',
};
ACTIONS.push({
  id: 'health_kid_herb', name: '약이 될 풀 구하기', icon: 'herb',
  desc: '약초 아는 어른에게 물어 앓는 식구에게 달여 줄 풀을 구해 온다. 의원 약만은 못해도 아무것도 안 쓰는 것보다 낫다.',
  available: (g) => age(g) >= 6 && age(g) < 12 && free(g) && kinSick(g).some((s) => !s.treat),
  run(g, rng) {
    const s = kinSick(g).find((x) => !x.treat);
    if (!s) return '이미 약을 쓰고 있다. 뜯어 온 풀은 처마에 매달아 말렸다.';
    const n = nameOf(g, s), town = ['city', 'harbor'].includes(settingOf(g)), h = gainSkill(g, 'herbs', 0.8, 'sen');
    tired(g, 8);
    const got = `${HERB[seasonOf(g.date.month)]}${town ? ' 성문 밖 둑까지 나가야 했다.' : ''}`;
    if (!rng.chance(clamp(0.6 + (g.player.skills.herbs ?? 0) / 80 - (seasonOf(g.date.month) === 'winter' ? 0.15 : 0), 0.4, 0.95))) {
      return `${got} 약초 아는 할멈이 하나하나 들춰 보더니 고개를 저었다. "이건 약이 아니라 토끼 밥이다." 그래도 어떻게 생긴 것이 약인지는 알려 주었다. ${gains(up('약초', h))}`.trim();
    }
    s.treat = { by: 'self_herbs', power: Math.round(clamp((KINDS[s.kind].cure.herbalist ?? 0.4) * (0.55 + (g.player.skills.herbs ?? 0) / 70), 0, 0.7) * 100) / 100, left: 2 };
    closer(g, s, 5);
    return `${got} 약초 아는 할멈이 반을 골라내고 남은 것을 달이는 법을 일러 주었다. ${J(n, '은/는')} 쓰다고 얼굴을 찡그리면서도 끝까지 마셨다. ${gains(up('약초', h))}`.trim();
  },
});
/** 화면이 병 카드에 적을 한 줄: 지금 나이에 할 수 있는 일 */
export function careHint(g) {
  if (age(g) >= 12) return "할 일의 '치료 구하기'로 누구에게 맡길지 언제든 다시 정할 수 있다. 내가 앓을 땐 '몸조리하기'도 있다.";
  if (!kinSick(g).length) return "할 일의 '몸조리하기'로 누워 쉬면 빨리 낫는다.";
  if (age(g) < 5) return '아직은 어른들이 돌본다. 문틈으로 들여다보는 것밖에 할 수 없다.';
  if (age(g) < 6) return "할 일의 '곁에서 간병하기'로 앓는 식구 곁을 지킬 수 있다.";
  return "할 일에 '곁에서 간병하기', '의원 부르러 가기', '약이 될 풀 구하기'가 있다. 아이라도 할 수 있는 일이다.";
}
