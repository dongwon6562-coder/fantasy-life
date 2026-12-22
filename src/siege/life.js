// 내 삶의 공성: 에워싸인 성 안(배급 줄·굶주림·성벽 위의 밤·첩자·병·항복 회의·맞굴)과 성 밖 진지(참호·공성 무기·땅굴·종군 장사·사절·성문 공격).
// 성 안 사람은 성이 에워싸일 때 그 고장에 있던 사람이다. 성 밖은 이웃 고장에서 진지로 찾아간다(siege_camp).
// 장면 앞머리 sg_, 행동 앞머리 siege_. 굶주림과 죽음은 담담하게.
import { ACTIONS } from '../actions.js';
import { HOOKS } from '../hooks.js';
import { J } from '../narrative/text.js';
import { isJailed } from '../crime.js';
import { me, playerAge } from '../game.js';
import { PLACES, travelMonths } from '../places.js';
import { L, defineScene, queueScene, sceneQueued, traveling, note, stress, check } from '../adventure/core.js';
import { SG, active, siegeAt, siegeById, clamp, mi, sgRng, placeName, armyOf, sideShort, weaponsOf, foodPct, mlog } from './state.js';

const age = (g) => playerAge(g);
const here = (g) => L(g).place ?? 'ern';
const M = (g) => SG(g).me;
const free = (g) => !!g.siege && !traveling(g) && !isJailed(g) && !g.over && !g.army?.captive && !g.bondage?.slave && !g.explore?.exp;
const stat = (g, k) => g.player.stats?.[k] ?? 0;
const earn = (g, n) => { g.player.money += n; return n; };
const hurt = (g, name, months, hp = 6) => { g.player.injuries ??= []; g.player.injuries.push({ name, months }); const p = me(g); if (p) p.health = Math.max(15, (p.health ?? 70) - hp); };
const renown = (g, n) => { L(g).renown = (L(g).renown ?? 0) + n; };
const gap = (g, k, n) => mi(g) - (M(g).at[k] ?? -99) >= n;
const mark = (g, k) => { M(g).at[k] = mi(g); };
// 지금 내가 얽힌 공성
export const insideOf = (g) => (free(g) || isJailed(g) ? siegeAt(g, here(g)) : null);
export function outsideOf(g) {
  const Mm = g.siege?.me; if (!Mm || Mm.role !== 'outside') return null;
  const S = siegeById(g, Mm.sid);
  return S && !S.out && here(g) === S.near ? S : null;
}
const sname = (S) => S.name;

/* ---------- 성 안: 달마다 ---------- */
HOOKS.afterMonth.push((g) => {
  if (g.over || !g.siege) return;
  const Mm = M(g);
  // 내가 있던 성의 포위가 끝났다
  if (Mm.inside) {
    const P = siegeById(g, Mm.inside);
    if (!P || P.out || here(g) !== P.place) {
      if (P?.out && here(g) === P.place && !traveling(g)) queueScene(g, 'sg_end', { id: P.id, how: P.out, side: 'in' }, { first: true });
      Mm.inside = null;
    }
  }
  if (Mm.role === 'outside') {
    const P = siegeById(g, Mm.sid);
    if (!P || P.out) { if (P?.out && here(g) === P.near) queueScene(g, 'sg_end', { id: P.id, how: P.out, side: 'out' }); Object.assign(Mm, { role: null, sid: null, job: null }); }
  }
  const S = insideOf(g);
  if (S) {
    Mm.inside = S.id;
    // 배가 고프다
    if (S.food <= 0) { stress(g, 3); const p = me(g); if (p) p.health = Math.max(20, (p.health ?? 70) - 1); }
    else if (foodPct(S) < 25) stress(g, 1);
    if (!free(g) || age(g) < 6) return;
    // 성문이 닫히는 날은 다른 일보다 먼저
    if (!Mm.seen[S.id]) { Mm.seen[S.id] = 1; queueScene(g, 'sg_gate', { id: S.id }, { first: true }); return; }
    if (L(g).queue.length >= 2) return;
    const rng = sgRng(g, 41), a = age(g);
    const pool = [];
    if (foodPct(S) < 85 && gap(g, 'ration', 5)) pool.push('sg_ration');
    if ((S.food <= 0 || foodPct(S) < 15) && gap(g, 'hunger', 6)) pool.push('sg_hunger');
    if (a >= 16 && (S.morale < 35 || S.envoy) && !S.council) pool.push('sg_council');
    if (a >= 14 && !S.spy && rng.chance(0.1)) pool.push('sg_spy');
    if (S.sick >= 50 && gap(g, 'sick', 12)) pool.push('sg_sick');
    if (a <= 13 && gap(g, 'night', 10)) pool.push('sg_night');
    if (a >= 15 && S.tunnel >= 55 && !S.counter) pool.push('sg_countermine');
    if (!pool.length || !rng.chance(0.55)) return;
    const k = rng.pick(pool);
    mark(g, k.slice(3));
    if (k === 'sg_council') S.council = 1;
    if (k === 'sg_spy') S.spy = 1;
    if (k === 'sg_countermine') S.counter = 1;
    queueScene(g, k, { id: S.id });
    return;
  }
  // 성 밖 진지
  const O = outsideOf(g);
  if (O && free(g) && L(g).queue.length < 2) {
    const rng = sgRng(g, 43);
    const pool = [];
    if (!O.envoyMe && O.envoy && (L(g).renown ?? 0) >= 8) pool.push('sg_envoy');
    if (!O.assaultMe && O.walls < 32) pool.push('sg_assault');
    if (!O.campMe && O.campSick >= 45) pool.push('sg_campsick');
    if (!pool.length || !rng.chance(0.5)) return;
    const k = rng.pick(pool);
    O[k === 'sg_envoy' ? 'envoyMe' : k === 'sg_assault' ? 'assaultMe' : 'campMe'] = 1;
    queueScene(g, k, { id: O.id });
  }
});

const sNeed = (g, s) => { const S = siegeById(g, s.id); return !!S && !S.out && here(g) === S.place; };
const oNeed = (g, s) => { const S = siegeById(g, s.id); return !!S && !S.out && here(g) === S.near && M(g).role === 'outside'; };

defineScene('sg_gate', {
  need: sNeed,
  title: () => '성문이 닫혔다',
  text: (g, s) => { const S = siegeById(g, s.id); return `종이 쉬지 않고 울렸다. ${armyOf(S.by)}이 온다는 말에 들판의 사람들이 수레를 끌고 성 안으로 몰려들고, 해 질 녘 ${S.name} 성문이 닫혔다. 이튿날 아침 성벽 너머 들판에 천막이 하얗게 섰다. ${J(weaponsOf(g, S.by)[0], '을/를')} 짜 맞추는 망치 소리가 성 안까지 들린다.${age(g) < 14 ? ' 어른들은 괜찮다고 하는데, 아무도 웃지 않는다.' : ''}`; },
  choices: (g) => [
    ...(age(g) >= 14 ? [{ label: '성벽 지키는 사람들 명단에 이름을 올린다', key: 'wall' }] : [{ label: '어른들을 도와 물통을 나른다', key: 'help' }]),
    ...(age(g) >= 16 ? [{ label: '곡식 몇 자루를 집 마루 밑에 감춘다', key: 'hoard' }] : []),
    { label: '창가에 앉아 성 밖 천막을 센다', key: 'none' },
  ],
  resolve(g, rng, s, key) {
    const S = siegeById(g, s.id), Mm = M(g);
    mlog(g, `${J(S.name, '이/가')} 에워싸일 때 성 안에 있었다.`);
    note(g, `${J(S.name, '이/가')} ${armyOf(S.by)}에 에워싸일 때 성 안에 있었다.`);
    if (key === 'wall') { Mm.wall += 1; S.voice = (S.voice ?? 0) + 2; renown(g, 1); return '성벽 위 망루 셋째 칸이 내 자리가 되었다. 늙은 병사가 창 쥐는 법부터 다시 가르쳤다. "겁나는 건 다 같다. 자리를 뜨지만 마라."'; }
    if (key === 'help') { S.voice = (S.voice ?? 0) + 1; return '우물에서 성벽까지 물통을 날랐다. 불화살이 날아오면 쓸 물이라고 했다. 팔이 빠질 것 같았지만 아무도 쉬라고 하지 않았다.'; }
    if (key === 'hoard') { Mm.hid += 1; return '밤에 몰래 곡식 세 자루를 마루 밑에 넣었다. 성주가 곳간을 하나로 모으라는 포고를 내기 바로 전날이었다. 들키면 도둑으로 몰린다.'; }
    return `천막은 마흔까지 세다 그만두었다. 그 뒤에도 수레가 계속 들어왔다. 이 성이 ${S.foodMax}달 치 곡식을 가졌다는 말이 돈다.`;
  },
});

defineScene('sg_ration', {
  need: sNeed,
  title: () => '배급 줄',
  text: (g, s) => { const S = siegeById(g, s.id); return `광장 곳간 앞에 새벽부터 줄이 섰다. 오늘 배급은 ${foodPct(S) < 30 ? '귀리 한 줌과 소금에 절인 무 한 쪽' : '거친 빵 반 덩이'}이다. 앞의 여자가 아이 둘을 데리고 섰는데, 셋이서 한 사람 몫을 받는다. 서기가 이름을 적고 손등에 숯으로 표시를 한다.`; },
  choices: (g) => [
    { label: '내 몫을 받고 조용히 돌아간다', key: 'take' },
    { label: '내 몫의 반을 앞의 아이들에게 나눠 준다', key: 'give' },
    ...(age(g) >= 14 ? [{ label: '숯 표시를 문질러 지우고 한 번 더 줄을 선다', key: 'cheat' }] : []),
  ],
  resolve(g, rng, s, key) {
    const S = siegeById(g, s.id);
    if (key === 'give') { stress(g, 1); S.voice = (S.voice ?? 0) + 1; renown(g, 1); mlog(g, '배급 줄에서 내 몫을 나눴다.'); return '아이가 받아 들고 한참 나를 보더니 고개를 꾸벅 숙였다. 그 어머니는 아무 말도 못 했다. 그날 밤 배가 울었지만 잠은 잘 왔다.'; }
    if (key === 'cheat') {
      if (check(rng, stat(g, 'agi') * 1.5, 22)) { stress(g, -1); return '두 번째 줄에서 서기가 내 손등을 보고도 그냥 넘어갔다. 피곤한 눈이었다. 빵 반 덩이를 더 품에 넣었다. 누군가의 몫이었을 것이다.'; }
      S.voice = (S.voice ?? 0) - 1; renown(g, -2); hurt(g, '배급 줄에서 맞은 멍', 1, 3);
      return '"이 사람 아까 받았소!" 뒤에서 누가 소리쳤다. 경비병 몽둥이에 어깨를 맞고 줄 밖으로 끌려 나왔다. 사흘 동안 내 몫이 없었다.';
    }
    return '배급을 품에 넣고 돌아왔다. 성 밖에서 투석기 돌이 성벽에 부딪는 소리가 오늘도 규칙적으로 들린다. 사람들은 이제 그 소리로 시간을 센다.';
  },
});

defineScene('sg_hunger', {
  need: sNeed,
  title: () => '굶주림',
  text: (g, s) => { const S = siegeById(g, s.id); return `${S.name} 곳간이 바닥났다. 사람들은 가죽 띠를 삶고, 지붕의 이끼를 긁는다. 말은 이미 남지 않았다. 늙은이 몇이 잠든 채 깨어나지 않았다는 말이 아침마다 돈다. 성주는 아직 버티라고 한다.${M(g).hid ? ' 우리 집 마루 밑에는 아직 곡식 자루가 있다.' : ''}`; },
  choices: (g) => [
    ...(M(g).hid ? [{ label: '마루 밑 곡식을 꺼내 골목 사람들과 나눈다', key: 'share' }, { label: '마루 밑 곡식을 우리 식구끼리만 몰래 먹는다', key: 'keep' }] : []),
    ...(age(g) >= 14 ? [{ label: '밤에 성벽 배수구로 나가 들풀을 캐 온다', key: 'forage' }] : []),
    { label: '물로 배를 채우고 견딘다', key: 'none' },
  ],
  resolve(g, rng, s, key) {
    const S = siegeById(g, s.id), Mm = M(g);
    if (key === 'share') { Mm.hid = 0; S.fed = (S.fed ?? 0) + 0.6; S.voice = (S.voice ?? 0) + 4; renown(g, 3); mlog(g, '굶주린 성에서 숨겨 둔 곡식을 나눴다.'); note(g, `${S.name} 포위 때 숨겨 둔 곡식을 골목 사람들과 나눴다.`); return '자루를 풀자 골목이 조용해졌다. 아무도 숨긴 걸 탓하지 않았다. 늙은 대장장이가 죽을 쑤고, 아이들부터 한 국자씩 받았다. 사흘을 더 버틸 수 있다.'; }
    if (key === 'keep') { Mm.hid = Math.max(0, Mm.hid - 1); stress(g, 2); return '문을 걸어 잠그고 죽을 쑤었다. 냄새가 새어 나갈까 봐 창을 천으로 막았다. 배는 찼다. 옆집 아이가 문을 두드린 건 못 들은 척했다.'; }
    if (key === 'forage') {
      if (check(rng, stat(g, 'agi') * 1.5 + stat(g, 'sen'), 26)) { S.fed = (S.fed ?? 0) + 0.15; Mm.sneak += 1; return '배수구 쇠창살 사이로 빠져나가 성벽 그늘을 따라 기었다. 진지 보초의 모닥불이 멀다. 냉이와 쐐기풀을 한 자루 캐서 돌아왔다. 쐐기풀에 손이 부었지만 그날 밤 우리 골목은 국을 먹었다.'; }
      hurt(g, '성벽 밑에서 맞은 화살', 3, 10);
      return '들판으로 나서자마자 개가 짖었다. 화살 하나가 팔을 스쳤다. 빈손으로 배수구로 기어 돌아왔다.';
    }
    stress(g, 2);
    return '우물물을 퍼서 마셨다. 배가 출렁거렸다. 사람들이 성벽 위를 쳐다보는 횟수가 늘었다. 구원군이 오는지, 아니면 흰 천이 언제 올라가는지.';
  },
});

defineScene('sg_council', {
  need: sNeed,
  title: () => '항복할 것인가',
  text: (g, s) => { const S = siegeById(g, s.id); return `성주의 큰 방에 성 안의 어른들이 모였다. 길드장들, 사제, 늙은 기사, 그리고 골목마다 뽑힌 사람 하나씩. ${S.envoy ? `${armyOf(S.by)} 사절이 내건 것은 ${S.envoy}이다.` : '성 밖에서는 아직 아무 조건도 내걸지 않았다.'} 곳간은 ${foodPct(S) <= 0 ? '바닥났다' : foodPct(S) < 20 ? '거의 비었다' : foodPct(S) < 50 ? '절반도 남지 않았다' : '아직 절반은 넘게 남았다'}. 성벽은 ${S.walls < 35 ? '여러 군데 무너졌다' : '아직 버틴다'}. 누군가 내 이름을 불렀다. "자네 생각은 어떤가."`; },
  choices: (g, s) => [
    { label: '"버팁시다. 구원군이 올 겁니다."', key: 'hold' },
    { label: '"조건을 받읍시다. 사람이 먼저 살아야 합니다."', key: 'yield' },
    ...(siegeById(g, s.id)?.envoy ? [{ label: '조건을 낫게 하려고 사절로 성문 밖에 나가겠다고 한다', key: 'envoy' }] : []),
    { label: '말없이 고개를 숙인다', key: 'none' },
  ],
  resolve(g, rng, s, key) {
    const S = siegeById(g, s.id), Mm = M(g);
    Mm.voice += 1;
    if (key === 'hold') { S.voice = (S.voice ?? 0) + 6; renown(g, 1); return '몇 사람이 탁자를 두드렸다. 늙은 기사가 내 어깨를 쥐었다. 길드장 하나는 고개를 돌렸다. 회의는 버티는 쪽으로 끝났다. 버틴다는 건 내일 배급이 또 준다는 뜻이다.'; }
    if (key === 'yield') { S.voice = (S.voice ?? 0) - 6; S.yieldVote = (S.yieldVote ?? 0) + 1; return '방이 조용해졌다. 사제가 먼저 고개를 끄덕였고, 길드장들이 따라 끄덕였다. 늙은 기사는 칼을 탁자에 내려놓고 나가 버렸다. 성주는 사흘만 더 생각하겠다고 했다.'; }
    if (key === 'envoy') {
      renown(g, 3);
      if (check(rng, stat(g, 'cha') * 2 + (L(g).renown ?? 0) / 4, 26)) { S.envoy = '성문을 열면 사람과 집은 건드리지 않겠다는 조건'; S.voice = (S.voice ?? 0) + 2; mlog(g, '포위된 성의 사절로 나가 조건을 고쳐 왔다.'); note(g, `${S.name} 포위 때 사절로 성문 밖에 나갔다.`); return `흰 깃발을 들고 성문 밖으로 나갔다. ${armyOf(S.by)} 장교가 천막 안에서 포도주를 따르며 나를 오래 보았다. 돌아올 때 조건 하나가 바뀌어 있었다. 집과 사람은 건드리지 않는다. 성 안에서 누가 울었다.`; }
      return `흰 깃발을 들고 나갔지만 ${armyOf(S.by)} 장교는 끝까지 나를 앉히지 않았다. "성주에게 전해라. 조건은 그대로다." 돌아오는 길에 성벽 위의 얼굴들이 내 표정을 읽었다.`;
    }
    return '말 대신 고개를 숙였다. 회의는 밤늦게까지 이어졌고 아무것도 정해지지 않았다. 돌아오는 골목에서 누가 내 소매를 잡고 어떻게 되었느냐고 물었다.';
  },
});

defineScene('sg_spy', {
  need: sNeed,
  title: () => '수상한 사람',
  text: (g, s) => { const S = siegeById(g, s.id); return `밤마다 같은 시각에 성벽 북쪽 망루 밑에서 등불이 세 번 깜빡인다. 오늘 보니 그 밑에 서 있던 건 피란 온 행상이라던 사내다. 성 밖 ${armyOf(S.by)} 진지 쪽에서도 불빛이 대답하듯 깜빡였다.`; },
  choices: () => [
    { label: '성주 경비대에 알린다', key: 'tell' },
    { label: '혼자 뒤를 밟아 본다', key: 'follow' },
    { label: '못 본 걸로 한다', key: 'none' },
  ],
  resolve(g, rng, s, key) {
    const S = siegeById(g, s.id);
    if (key === 'tell') {
      if (rng.chance(0.7)) { S.voice = (S.voice ?? 0) + 3; S.walls = clamp(S.walls + 3, 0, 100); renown(g, 2); return '경비대가 사내의 짐을 뒤지자 성벽 약한 곳을 그린 쪽지가 나왔다. 사내는 이튿날 아침 광장에서 끌려 나갔다. 다들 고개를 끄덕였지만 나는 그 얼굴이 자꾸 떠올랐다.'; }
      stress(g, 2); return '경비대가 사내를 잡아갔다. 짐에서는 아무것도 나오지 않았다. 등불은 헤어진 딸에게 보내는 신호였다고 했다. 풀려난 사내가 골목에서 나를 보고 고개를 돌렸다.';
    }
    if (key === 'follow') {
      if (check(rng, stat(g, 'sen') * 2, 24)) { S.voice = (S.voice ?? 0) + 2; renown(g, 3); mlog(g, '포위된 성 안에서 첩자를 찾아냈다.'); return '사내는 망루 밑 돌 틈에 쪽지를 끼워 넣었다. 내가 그 쪽지를 들고 경비대장에게 갔다. 성벽 약한 곳 셋이 그려져 있었다. 경비대장이 그 세 곳에 밤새 돌을 쌓게 했다.'; }
      hurt(g, '골목에서 칼에 베인 팔', 2, 8);
      return '모퉁이를 돌자 사내가 기다리고 있었다. 칼날이 팔을 그었다. 소리를 지르자 사내는 지붕으로 사라졌고, 다시는 보이지 않았다.';
    }
    return '창을 닫았다. 등불은 그 뒤로도 며칠 더 깜빡이다 멈췄다.';
  },
});

defineScene('sg_sick', {
  need: sNeed,
  title: () => '에워싸인 성의 병',
  text: (g, s) => { const S = siegeById(g, s.id); return `${S.name} 성 안 좁은 골목마다 기침 소리가 난다. 피란 온 사람들이 마구간과 성당 바닥에서 잔다. 사제와 약초꾼이 문마다 다니며 젖은 천을 이마에 얹는다. 누가 병자를 성벽 밖으로 내보내자는 말을 꺼냈다.`; },
  choices: () => [
    { label: '성당에서 병자를 돌보는 일손이 된다', key: 'care' },
    { label: '식구들을 데리고 문을 걸어 잠근다', key: 'shut' },
    { label: '병자를 내보내자는 말에 맞선다', key: 'argue' },
  ],
  resolve(g, rng, s, key) {
    const S = siegeById(g, s.id);
    if (key === 'care') { S.sick = clamp(S.sick - 4, 0, 100); renown(g, 2); if (rng.chance(0.3)) { hurt(g, '옮은 기침병', 2, 8); return '밤새 물을 끓이고 천을 갈았다. 열흘째에 나도 기침을 시작했다. 사제가 내 이마에 손을 얹고 웃었다. "이제 당신이 누울 차례요."'; } return '병자들 사이를 오가며 물을 먹였다. 몇은 일어났고 몇은 일어나지 못했다. 이름을 다 기억하지는 못한다.'; }
    if (key === 'argue') { S.voice = (S.voice ?? 0) + 2; renown(g, 1); return '"내보내면 성 밖 들판에서 죽소. 같은 성 사람이오." 광장이 시끄러워졌지만, 병자를 내보내는 일은 없던 일이 되었다.'; }
    stress(g, 1); return '문틈을 천으로 막았다. 골목에서 나는 기침 소리를 식구들이 못 듣는 척했다.';
  },
});

defineScene('sg_night', {
  need: (g, s) => sNeed(g, s) && age(g) <= 13,
  title: () => '성벽 위의 밤',
  text: (g, s) => { const S = siegeById(g, s.id); return `몰래 성벽 계단을 올랐다. 성 밖 들판이 온통 모닥불이다. ${armyOf(S.by)} 진지에서 누가 노래를 부르는데, 말은 몰라도 가락은 우리 자장가와 비슷하다. 보초를 서던 병사가 나를 보고 혀를 차다가 자리를 조금 비켜 주었다.`; },
  choices: () => [
    { label: '병사에게 저 사람들도 집이 있느냐고 묻는다', key: 'ask' },
    { label: '모닥불을 세다가 잠든다', key: 'count' },
    { label: '얼른 내려가 이불 속으로 들어간다', key: 'none' },
  ],
  resolve(g, rng, s, key) {
    if (key === 'ask') { stress(g, -1); return '병사가 한참 있다가 말했다. "있지. 저기 저 불 하나하나마다 어미가 기다리는 놈이 앉아 있다. 그래서 더 무서운 거다." 그날 밤 꿈에 모닥불이 집 창문으로 바뀌었다.'; }
    if (key === 'count') { return '불을 쉰여섯까지 셌다. 깨어 보니 병사의 망토를 덮고 있었다. 병사는 그 망토 없이 밤새 떨었다고 했다.'; }
    return '계단을 뛰어 내려왔다. 이불 속에서도 성 밖 노랫소리가 들렸다.';
  },
});

defineScene('sg_countermine', {
  need: sNeed,
  title: () => '땅 밑의 소리',
  text: (g, s) => { const S = siegeById(g, s.id); return `성벽 밑 지하 창고 바닥에 물그릇을 놓아 두었더니 물이 잘게 떨린다. ${armyOf(S.by)}이 성벽 밑으로 땅굴을 파고 있다. 성의 광부 몇이 맞굴을 파서 그 굴을 무너뜨리자고 한다. 사람이 모자라다.`; },
  choices: () => [
    { label: '곡괭이를 들고 맞굴로 내려간다', key: 'dig' },
    { label: '흙을 나르는 일만 돕는다', key: 'carry' },
    { label: '내 일이 아니라며 돌아선다', key: 'none' },
  ],
  resolve(g, rng, s, key) {
    const S = siegeById(g, s.id);
    if (key === 'dig') {
      renown(g, 3);
      if (check(rng, stat(g, 'str') * 1.5 + stat(g, 'wil'), 26)) { S.tunnel = 0; S.walls = clamp(S.walls + 4, 0, 100); mlog(g, '맞굴을 파서 적의 땅굴을 무너뜨렸다.'); note(g, `${S.name} 포위 때 맞굴을 파서 적의 땅굴을 무너뜨렸다.`); return '열흘째 밤, 곡괭이 끝에 흙벽이 무너지고 저쪽 굴의 등불이 보였다. 저쪽도 우리를 보았다. 우리가 먼저 버팀목을 쳐냈다. 굴이 저쪽으로 내려앉았다. 올라와서 한참 손이 떨렸다.'; }
      S.tunnel = Math.max(0, S.tunnel - 25); hurt(g, '무너진 굴에 깔린 다리', 4, 12);
      return '맞굴이 저쪽 굴보다 먼저 무너졌다. 흙더미 속에서 끌려 나왔다. 저쪽 굴도 반쯤은 막혔다고 했다.';
    }
    if (key === 'carry') { S.tunnel = Math.max(0, S.tunnel - 12); return '흙 바구니를 지고 계단을 수백 번 오르내렸다. 맞굴은 아직 저쪽에 닿지 못했다. 그래도 물그릇의 떨림이 조금 멀어졌다.'; }
    return '창고 문을 닫고 나왔다. 그날 밤 물그릇 소리가 귀에서 떠나지 않았다.';
  },
});

/* ---------- 성 안: 행동 ---------- */
ACTIONS.push({
  id: 'siege_wall',
  name: '성벽 위에서 밤을 지킨다',
  icon: 'shield',
  desc: '에워싸인 성의 성벽. 불화살을 끄고, 무너진 곳에 돌을 쌓고, 사다리를 밀어낸다. 공은 쌓이고 몸은 다친다.',
  available: (g) => free(g) && age(g) >= 14 && !!siegeAt(g, here(g)) && gap(g, 'wall', 2) && !sceneQueued(g, 'sg_wall'),
  run(g) { mark(g, 'wall'); queueScene(g, 'sg_wall', { id: siegeAt(g, here(g)).id }); return '창을 받아 들고 성벽 계단을 올랐다.'; },
});
defineScene('sg_wall', {
  need: sNeed,
  title: () => '성벽의 밤',
  text: (g, s) => { const S = siegeById(g, s.id); const w = weaponsOf(g, S.by); return `자정 무렵 ${J(w[0], '이/가')} 성벽을 두드리기 시작했다. ${w.includes('화석 불단지') ? '불붙은 단지가 지붕 위로 날아와 깨진다. ' : ''}${S.walls < 40 ? '무너진 자리 너머로 사다리 끝이 보인다. ' : ''}망루 대장이 소리친다. "물! 돌! 아니면 창!"`; },
  choices: (g, s) => [
    { label: '불을 끄러 지붕으로 뛴다', key: 'fire' },
    { label: '무너진 자리에 돌과 흙을 지고 나른다', key: 'mend' },
    ...(age(g) >= 16 ? [{ label: '창을 들고 사다리 끝을 지킨다', key: 'spear' }] : []),
  ],
  resolve(g, rng, s, key) {
    const S = siegeById(g, s.id), Mm = M(g);
    Mm.wall += 1; renown(g, 1);
    if (key === 'mend') { S.mend = (S.mend ?? 0) + 3; return '새벽까지 돌을 졌다. 어깨가 까졌다. 아침 해가 들 때 무너졌던 자리에 사람 키만 한 돌무더기가 서 있었다.'; }
    if (key === 'fire') { if (rng.chance(0.25)) { hurt(g, '불똥에 덴 손', 2, 6); return '지붕 위 불을 겉옷으로 덮어 껐다. 손등이 데었다. 아래에서 집주인 할머니가 울면서 고맙다고 했다.'; } S.voice = (S.voice ?? 0) + 1; return '물동이를 이어 받아 지붕 위 불을 껐다. 다섯 집이 탈 뻔했다. 다 끄고 나니 하늘이 밝았다.'; }
    const ok = check(rng, stat(g, 'str') + stat(g, 'agi') + (g.player.skills?.sword ?? 0) / 4, 24);
    if (ok) { S.voice = (S.voice ?? 0) + 2; renown(g, 3); mlog(g, '성벽 무너진 자리에서 사다리를 밀어냈다.'); return '사다리 끝에 손이 걸리는 걸 보고 창 자루로 밀었다. 사다리가 뒤로 넘어가며 비명이 멀어졌다. 망루 대장이 내 이름을 물었다. 다음 날 배급에 빵 반 덩이가 더 얹혔다.'; }
    hurt(g, '성벽에서 맞은 창끝', 3, 12);
    return '사다리를 밀어내다 창끝이 옆구리를 스쳤다. 옆 사람이 나를 끌어 내렸다. 그 자리는 다른 사람이 지켰다.';
  },
});

ACTIONS.push({
  id: 'siege_sneak',
  name: '에워싸인 성을 몰래 빠져나간다',
  icon: 'boot',
  desc: '밤에 배수구나 무너진 성벽 틈으로 나간다. 진지 보초에게 들키면 끝이다. 성 안에 남은 사람들은 등 뒤에서 무어라 할 것이다.',
  available: (g) => free(g) && age(g) >= 14 && !!siegeAt(g, here(g)) && gap(g, 'sneak', 3) && !sceneQueued(g, 'sg_sneak') && !!safeOut(g, siegeAt(g, here(g))),
  run(g) { mark(g, 'sneak'); queueScene(g, 'sg_sneak', { id: siegeAt(g, here(g)).id }); return '어두워지기를 기다렸다.'; },
});
function safeOut(g, S) {
  if (!S) return null;
  const links = Object.keys(PLACES[S.place]?.links ?? {}).filter((p) => PLACES[p] && !PLACES[p].hidden && !siegeAt(g, p) && !g.occ?.places?.[p]);
  return links.sort((a, b) => travelMonths(S.place, a) - travelMonths(S.place, b))[0] ?? null;
}
defineScene('sg_sneak', {
  need: sNeed,
  title: () => '성벽 틈',
  text: (g, s) => { const S = siegeById(g, s.id), to = safeOut(g, S); return `무너진 성벽 밑, 물이 빠지는 쇠창살 하나가 녹슬어 헐겁다. 몸 하나가 빠질 만하다. 그 너머는 ${armyOf(S.by)} 보초선, 그리고 그 너머 ${placeName(to)} 쪽으로 가는 들길이다. 짐은 들 수 없다.`; },
  choices: (g, s) => [
    { label: ((to) => (to ? `${placeName(to)} 쪽으로 빠져나간다` : '성 밖으로 빠져나간다'))(safeOut(g, siegeById(g, s?.id))), key: 'go' },
    { label: '보초선 앞 들판에서 먹을 것만 캐고 돌아온다', key: 'forage' },
    { label: '창살을 도로 끼우고 돌아선다', key: 'none' },
  ],
  resolve(g, rng, s, key) {
    const S = siegeById(g, s.id), to = safeOut(g, S), Mm = M(g);
    if (key === 'none') return '창살을 제자리에 끼웠다. 여기 남은 사람들 얼굴이 떠올랐다.';
    Mm.sneak += 1;
    const ok = check(rng, stat(g, 'agi') * 1.5 + stat(g, 'sen'), key === 'go' ? 30 : 24);
    if (key === 'forage') {
      if (ok) { S.fed = (S.fed ?? 0) + 0.15; return '들판 끝 버려진 밭에서 무 몇 뿌리와 콩 줄기를 뽑았다. 돌아오는 길에 보초의 웃음소리가 아주 가까이서 들렸다.'; }
      hurt(g, '보초선에서 맞은 화살', 3, 10); return '들판에 엎드리자마자 횃불이 다가왔다. 화살 하나가 종아리에 박혔다. 기어서 돌아왔다.';
    }
    if (!ok || !to) { hurt(g, '보초선에서 맞은 화살', 3, 10); stress(g, 3); return '들판 중간에서 개가 짖었다. 화살이 등 뒤로 쏟아졌다. 하나가 어깨에 박혔고, 나는 배수구로 도로 기어들어왔다.'; }
    const t = Math.max(1, travelMonths(S.place, to));
    L(g).travel = { to, left: t, from: S.place };
    mlog(g, `${J(S.name, '을/를')} 몰래 빠져나왔다.`);
    note(g, `에워싸인 ${J(S.name, '을/를')} 몰래 빠져나왔다.`);
    stress(g, 2);
    return `보초선 사이 어둠을 기어 지났다. 새벽에 돌아보니 ${S.name} 성벽 위에 아직 횃불이 타고 있었다. ${placeName(to)}까지 ${t}달 길이다. 두고 온 사람들 생각은 걸으면서 하기로 했다.`;
  },
});

/* ---------- 성 밖: 진지로 ---------- */
// 에워싸인 성의 이웃 고장에 있으면 진지로 가서 일할 수 있다
const campOf = (g) => active(g).find((S) => S.near === here(g) && S.place !== here(g)) ?? null;
ACTIONS.push({
  id: 'siege_camp',
  name: '공성 진지로 일하러 간다',
  icon: 'tent',
  desc: '이웃 성을 에워싼 진지는 늘 일손이 모자라다. 참호를 파고, 투석기를 끌고, 땅굴을 파고, 장사를 한다. 품삯이 높은 만큼 위험하다.',
  available: (g) => free(g) && age(g) >= 15 && !!campOf(g) && M(g).role !== 'outside' && !sceneQueued(g, 'sg_camp'),
  run(g) { queueScene(g, 'sg_camp', { id: campOf(g).id }); return '진지 쪽으로 걸었다.'; },
});
defineScene('sg_camp', {
  need: (g, s) => { const S = siegeById(g, s.id); return !!S && !S.out && S.near === here(g); },
  title: () => '공성 진지',
  text: (g, s) => { const S = siegeById(g, s.id); return `${S.name} 성벽에서 화살이 닿지 않는 거리에 ${armyOf(S.by)} 진지가 펼쳐져 있다. 천막, 말뚝 울타리, 참호, 그리고 ${weaponsOf(g, S.by).slice(0, 2).join('와 ')}. 진지 서기가 일손을 찾는다. "흙 파는 놈, 끄는 놈, 굴 파는 놈, 아니면 팔 거 있는 놈."`; },
  choices: () => [
    { label: '참호 파는 일꾼이 된다', key: 'trench' },
    { label: '공성 무기를 끌고 돌을 나르는 일꾼이 된다', key: 'engine' },
    { label: '성벽 밑 땅굴꾼이 된다 (품삯이 두 배)', key: 'tunnel' },
    { label: '진지에 빵과 술을 파는 종군 장사꾼이 된다', key: 'sutler' },
    { label: '진지를 한 바퀴 둘러보고 돌아간다', key: 'none' },
  ],
  resolve(g, rng, s, key) {
    const S = siegeById(g, s.id), Mm = M(g);
    if (key === 'none') return '진지 냄새가 옷에 배었다. 땀과 거름과 젖은 흙 냄새. 돌아오는 길에 성벽 위의 작은 얼굴들이 자꾸 생각났다.';
    Object.assign(Mm, { role: 'outside', sid: S.id, job: key, since: mi(g) });
    mlog(g, `${S.name} 공성 진지에서 ${JOB[key]} 일을 시작했다.`);
    return `서기가 내 이름을 장부에 적었다. "${JOB[key]} 일이다. 날마다 해 뜰 때 나와라. 다치면 품삯은 없다."`;
  },
});
const JOB = { trench: '참호 파는', engine: '공성 무기 끄는', tunnel: '땅굴 파는', sutler: '종군 장사' };
ACTIONS.push({
  id: 'siege_work',
  name: '공성 진지에서 일한다',
  icon: 'pick',
  desc: '맡은 일을 한다. 참호, 공성 무기, 땅굴, 장사.',
  available: (g) => free(g) && !!outsideOf(g) && gap(g, 'work', 1) && !sceneQueued(g, 'sg_work'),
  run(g) { mark(g, 'work'); queueScene(g, 'sg_work', { id: outsideOf(g).id }); return '해 뜰 무렵 진지로 나갔다.'; },
});
defineScene('sg_work', {
  need: oNeed,
  title: (g) => ({ trench: '참호', engine: '공성 무기', tunnel: '땅굴', sutler: '종군 장사' })[M(g).job] ?? '진지 일',
  text: (g, s) => {
    const S = siegeById(g, s.id), w = weaponsOf(g, S.by);
    return ({
      trench: `참호가 성벽 쪽으로 지그재그로 뻗어 간다. 머리를 내밀면 성벽 위 궁수가 쏜다. 삽질 소리가 날 때마다 성벽 위에서 돌이 떨어진다.`,
      engine: `${w[0]}의 팔을 감아 올리는 굴대에 여섯이 매달린다. 돌을 얹고 줄을 끊으면 땅이 울린다. 오늘 겨눈 곳은 성벽의 ${S.walls < 40 ? '이미 금 간 자리' : '성문 옆 탑'}이다.`,
      tunnel: `땅굴은 허리를 펼 수 없을 만큼 낮다. 등불 하나, 버팀목, 그리고 머리 위 어딘가에 ${S.name}의 성벽. 저쪽에서 맞굴을 판다는 말이 있다. 귀를 벽에 대 본다.`,
      sutler: `진지 장터에 수레를 댔다. 병사들은 품삯을 받으면 하루 만에 쓴다. 빵, 묽은 맥주, 양말, 편지 대필. 성벽 위 사람들은 굶는다는데 여기는 소시지 굽는 냄새가 난다.`,
    })[M(g).job] ?? '진지 일을 한다.';
  },
  choices: (g) => (M(g).job === 'sutler'
    ? [{ label: '값을 제대로 받고 판다', key: 'fair' }, { label: '굶주린 병사들 사정을 보아 외상을 준다', key: 'credit' }, { label: '값을 올려 받는다', key: 'gouge' }]
    : [{ label: '시키는 대로 꾸준히 한다', key: 'steady' }, { label: '남들보다 앞에 나가 서두른다', key: 'push' }, { label: '몸을 사리며 일한다', key: 'safe' }]),
  resolve(g, rng, s, key) {
    const S = siegeById(g, s.id), Mm = M(g), job = Mm.job;
    if (job === 'sutler') {
      if (key === 'gouge') { renown(g, -1); return `은화 ${earn(g, rng.int(9, 15))}닢을 벌었다. 병사 하나가 수레를 발로 차고 갔다. "성 안 놈들이나 너나."`; }
      if (key === 'credit') { if (rng.chance(0.4)) return `외상 장부가 길어졌다. 은화 ${earn(g, rng.int(2, 5))}닢. 장부 이름 셋은 다음 공격 뒤로 지워졌다.`; renown(g, 1); return `은화 ${earn(g, rng.int(4, 7))}닢을 벌었다. 병사들이 내 수레 앞에 줄을 선다. 고참 하나가 "이 사람 건 건드리지 마라"고 했다.`; }
      return `은화 ${earn(g, rng.int(6, 10))}닢을 벌었다. 진지 장사는 성벽이 버틸수록 잘된다. 그 생각을 하면 기분이 좀 이상하다.`;
    }
    const pay = { trench: [4, 7], engine: [5, 8], tunnel: [9, 14] }[job] ?? [4, 6];
    const risk = (job === 'tunnel' ? 0.14 : job === 'trench' ? 0.08 : 0.06) * (key === 'push' ? 1.8 : key === 'safe' ? 0.4 : 1);
    if (job === 'tunnel') S.dig = (S.dig ?? 0) + (key === 'push' ? 4 : key === 'safe' ? 1 : 2.5), Mm.dug += 1;
    else if (job === 'trench') S.trenches = clamp(S.trenches + (key === 'push' ? 4 : 2), 0, 100);
    else S.walls = clamp(S.walls - (key === 'push' ? 1.5 : 0.8), 0, 100);
    const n = earn(g, Math.round(rng.int(pay[0], pay[1]) * (key === 'safe' ? 0.7 : 1)));
    if (rng.chance(risk)) {
      const hurtName = job === 'tunnel' ? '무너진 굴에 깔린 등' : job === 'trench' ? '성벽 위에서 날아온 화살' : '굴대에 찧은 손';
      hurt(g, hurtName, job === 'tunnel' ? 4 : 2, job === 'tunnel' ? 14 : 8);
      g.player.money -= n - Math.round(n / 2);
      return `${job === 'tunnel' ? '버팀목 하나가 부러지며 흙이 쏟아졌다. 동료들이 발목을 잡아 끌어냈다.' : job === 'trench' ? '고개를 너무 들었다. 화살이 어깨에 박혔다.' : '줄이 미끄러지며 굴대가 거꾸로 돌았다.'} 품삯은 반만 받았다. 은화 ${Math.round(n / 2)}닢.`;
    }
    if (key === 'push') renown(g, 1);
    if (key === 'push') return `${job === 'tunnel' ? '남들 둘 몫을 팠다. 굴 반장이 내 등을 두드렸다.' : job === 'trench' ? '맨 앞 참호 끝에서 삽을 휘둘렀다. 화살이 귀 옆을 스쳤지만 참호가 반나절 만에 스무 걸음 나아갔다.' : '줄을 남보다 한 번 더 감았다. 돌이 성벽 위 망루를 맞혔다. 장교가 내 이름을 물었다.'} 은화 ${n}닢을 받았다.`;
    if (key === 'safe') return `${job === 'tunnel' ? '버팀목을 두 번씩 확인하며 천천히 팠다.' : job === 'trench' ? '고개를 숙인 채 뒤쪽 흙만 퍼 날랐다.' : '굴대 뒤쪽에서 줄만 잡았다.'} 아무도 뭐라 하지 않았지만 품삯은 덜 나왔다. 은화 ${n}닢.`;
    return `${job === 'tunnel' ? '굴이 한 길 더 나아갔다. 귀를 대면 성벽 밑 돌이 숨 쉬는 소리가 난다.' : job === 'trench' ? '참호가 성벽 쪽으로 열 걸음 더 다가갔다.' : '돌 하나가 성벽 모서리를 깨뜨렸다. 진지에서 함성이 올랐다.'} 은화 ${n}닢을 받았다.`;
  },
});
ACTIONS.push({
  id: 'siege_leave',
  name: '공성 진지 일을 그만둔다',
  icon: 'door',
  desc: '장부에서 이름을 지운다.',
  available: (g) => free(g) && M(g).role === 'outside' && !!outsideOf(g),
  run(g) { const S = outsideOf(g); Object.assign(M(g), { role: null, sid: null, job: null }); return `진지 서기가 장부에서 내 이름에 줄을 그었다. ${S.name} 성벽은 아직 서 있다.`; },
});

defineScene('sg_envoy', {
  need: oNeed,
  title: () => '사절을 따라',
  text: (g, s) => { const S = siegeById(g, s.id); return `진지 장교가 나를 불렀다. 성 안에 보낼 사절에 말 잘하는 사람 하나가 필요하다고 한다. 내건 조건은 ${J(S.envoy, '이다/다')}. 성문 앞까지 흰 깃발을 들고 걸어가야 한다. 성벽 위 궁수들이 조건을 듣기 전에 쏠 수도 있다.`; },
  choices: () => [
    { label: '깃발을 들고 앞장선다', key: 'go' },
    { label: '조건을 조금 너그럽게 고치자고 장교에게 말한다', key: 'soft' },
    { label: '사양한다', key: 'none' },
  ],
  resolve(g, rng, s, key) {
    const S = siegeById(g, s.id);
    if (key === 'none') return '장교가 어깨를 으쓱하고 다른 사람을 불렀다.';
    renown(g, 2);
    if (key === 'soft') { if (check(rng, stat(g, 'cha') * 2, 24)) { S.envoy = '성문을 열면 사람과 집은 건드리지 않겠다는 조건'; S.voice = (S.voice ?? 0) - 4; return '장교가 한참 나를 보다가 조건 한 줄을 고쳤다. "집과 사람은 건드리지 않는다." 성 안 사람들이 그 말을 믿을지는 모르겠다.'; } return '"전쟁은 장사가 아니다." 장교가 조건을 그대로 두었다. 대신 나를 사절에서 뺐다.'; }
    S.voice = (S.voice ?? 0) - 3;
    mlog(g, `${S.name} 성문 앞에 사절로 갔다.`);
    return `성문 앞에서 조건을 외쳤다. 한참 뒤 쪽문이 열리고 늙은 기사가 나왔다. 둘이서 반 시진을 이야기했다. 돌아오는 길에 성벽 위에서 돌 하나 날아오지 않았다. 그게 무슨 뜻인지 진지 사람들은 저마다 다르게 풀었다.`;
  },
});
defineScene('sg_assault', {
  need: oNeed,
  title: () => '성문 공격의 날',
  text: (g, s) => { const S = siegeById(g, s.id); return `북이 울린다. 오늘 ${S.name}의 무너진 성벽으로 몰려간다고 한다. 진지 일꾼들에게도 창이 돌았다. 맨 앞에 서는 사람은 품삯 석 달 치를 미리 준다고 한다.`; },
  choices: () => [
    { label: '창을 받아 맨 앞에 선다', key: 'front' },
    { label: '뒤에서 다친 사람을 나른다', key: 'carry' },
    { label: '진지에 남는다', key: 'none' },
  ],
  resolve(g, rng, s, key) {
    const S = siegeById(g, s.id);
    if (key === 'none') return '천막 안에서 함성과 비명이 섞여 들려왔다. 해 질 녘에 돌아온 사람 수를 셌다. 아침보다 적었다.';
    if (key === 'carry') { renown(g, 1); stress(g, 2); return '들것을 들고 성벽 밑을 열두 번 오갔다. 몇은 진지에 닿기 전에 조용해졌다. 그 얼굴들은 오래 갈 것이다.'; }
    S.assaults += 1; S.walls = clamp(S.walls - 4, 0, 100);
    const n = earn(g, rng.int(12, 20));
    if (check(rng, stat(g, 'str') + stat(g, 'agi') + (g.player.skills?.sword ?? 0) / 4, 28)) { renown(g, 4); mlog(g, `${S.name} 성문 공격에서 맨 앞에 섰다.`); note(g, `${S.name} 성문 공격에서 맨 앞에 섰다.`); return `무너진 자리까지 뛰었다. 돌이 쏟아지고 사다리가 넘어갔다. 끝내 들어가지는 못했지만 살아서 돌아왔다. 받은 은화 ${n}닢을 손에 쥐고 한참 앉아 있었다.`; }
    hurt(g, '성벽 밑에서 맞은 돌', 4, 15);
    return `성벽 밑에 닿기도 전에 위에서 돌이 떨어졌다. 정신을 차려 보니 진지 천막이었다. 미리 받은 은화 ${n}닢은 그대로 주머니에 있었다.`;
  },
});
defineScene('sg_campsick', {
  need: oNeed,
  title: () => '진지의 이질',
  text: (g, s) => { const S = siegeById(g, s.id); return `${armyOf(S.by)} 진지에 이질이 돈다. 참호 옆 구덩이마다 사람이 쪼그려 앉아 있다. 물을 끓여 마시라는 말을 듣는 사람은 많지 않다. 진지 의원이 일손을 구한다.`; },
  choices: () => [
    { label: '물을 끓이고 병자를 돌본다', key: 'care' },
    { label: '병이 지나갈 때까지 이웃 고장으로 물러난다', key: 'away' },
    { label: '아무 일 없다는 듯 하던 일을 한다', key: 'none' },
  ],
  resolve(g, rng, s, key) {
    const S = siegeById(g, s.id);
    if (key === 'care') { S.campSick = clamp(S.campSick - 6, 0, 100); renown(g, 1); if (rng.chance(0.3)) { hurt(g, '진지에서 옮은 이질', 2, 10); return '물을 끓이다 나도 쓰러졌다. 열흘을 앓았다. 일어나 보니 같은 천막 사람 둘이 없었다.'; } return '솥 셋을 걸고 밤낮으로 물을 끓였다. 끓인 물을 마신 천막에서는 병이 덜 났다. 진지 의원이 내 이름을 장부에 따로 적었다.'; }
    if (key === 'away') { Object.assign(M(g), { role: null, sid: null, job: null }); return '진지 일을 그만두고 나왔다. 서기가 비웃었지만 나는 살아 있다.'; }
    if (rng.chance(0.35)) { hurt(g, '진지에서 옮은 이질', 2, 10); return '사흘 뒤 나도 구덩이 옆에 쪼그려 앉았다.'; }
    return '운이 좋았다. 이질은 내 천막을 비켜 갔다.';
  },
});

/* ---------- 끝 ---------- */
defineScene('sg_end', {
  need: (g, s) => !!siegeById(g, s.id),
  title: (g, s) => ({ fell: '성이 무너진 날', surrendered: '흰 천', lifted: '포위가 풀렸다' })[s.how] ?? '포위의 끝',
  text: (g, s) => {
    const S = siegeById(g, s.id), n = Math.max(1, (S.end ?? mi(g)) - S.start);
    if (s.side === 'out') return s.how === 'lifted' ? `${J(S.name, '을/를')} 에워쌌던 진지가 불탔다. 철수 명령이 내려왔다. ${n}달 동안 판 참호가 그대로 남았다. 서기가 마지막 품삯을 셈했다.` : `${S.name} 성문이 열렸다. ${armyOf(S.by)}이 성 안으로 들어간다. 진지 일꾼들은 성 밖에 남으라는 명이 떨어졌다. 성 안에서 연기가 오른다.`;
    if (s.how === 'lifted') return `아침에 일어나 보니 성 밖 들판의 천막이 반쯤 걷혀 있었다. 정오에는 마지막 수레가 떠났다. ${n}달 만에 ${S.name} 성문이 열렸다. 사람들이 들판으로 달려 나가 아무 풀이나 뜯었다. 성당 종이 하루 종일 울렸다.`;
    if (s.how === 'surrendered') return `성벽 위에 흰 천이 올랐다. ${n}달 만이다. 성문이 열리고 ${armyOf(S.by)}이 줄지어 들어온다. ${S.envoy ? `조건은 ${S.envoy}이었다. 그 조건이 지켜질지는 아무도 모른다.` : '조건은 없었다.'} 사람들은 문 앞에 서서 고개를 숙였다.`;
    return `새벽에 무너진 성벽으로 ${armyOf(S.by)}이 쏟아져 들어왔다. 골목마다 고함과 말발굽 소리. 집집마다 문이 부서진다. 지금 정해야 한다.`;
  },
  choices: (g, s) => (s.side === 'out' || s.how === 'lifted'
    ? [{ label: '고개를 끄덕이고 다음 날을 생각한다', key: 'none' }]
    : [
      { label: '식구들과 지하 창고에 숨는다', key: 'hide' },
      ...(age(g) >= 15 ? [{ label: '골목 입구에서 식구들 앞을 막아선다', key: 'stand' }] : []),
      { label: '문을 열고 고개를 숙인다', key: 'none' },
    ]),
  resolve(g, rng, s, key) {
    const S = siegeById(g, s.id), Mm = M(g);
    if (s.side === 'out') { mlog(g, `${S.name} 공성이 끝났다 (${s.how === 'lifted' ? '풀림' : '함락'}).`); return s.how === 'lifted' ? '진지 냄새를 씻어 내는 데 한 달이 걸렸다.' : '성 안에서 나온 사람들이 진지 옆을 지나 들판으로 흩어졌다. 그중 하나가 내 얼굴을 오래 보았다.'; }
    note(g, `${S.name} ${s.how === 'fell' ? '함락' : s.how === 'surrendered' ? '항복' : '포위가 풀림'}을 성 안에서 겪었다.`);
    mlog(g, `${S.name} ${s.how === 'fell' ? '함락' : s.how === 'surrendered' ? '항복' : '포위가 풀림'}을 성 안에서 겪었다.`);
    if (s.how === 'lifted') { stress(g, -4); renown(g, Mm.wall ? 2 : 0); return Mm.wall ? '성벽을 지킨 사람들 이름이 성당 문에 붙었다. 내 이름도 거기 있었다.' : '들판 흙냄새가 이렇게 좋은 줄 몰랐다.'; }
    const loss = Math.min(g.player.money, Math.round(g.player.money * (s.how === 'fell' ? rng.float(0.3, 0.7) : rng.float(0.1, 0.3))));
    g.player.money -= loss;
    if (key === 'hide') return `지하 창고 문을 닫고 숨을 죽였다. 위에서 발소리가 오갔다. 하루가 지나 올라와 보니 집 안이 뒤집혀 있었다. ${loss ? `감춰 둔 은화 ${loss}닢이 없다. ` : ''}식구들은 다 무사했다.`;
    if (key === 'stand') {
      if (check(rng, stat(g, 'cha') + stat(g, 'wil') + (L(g).renown ?? 0) / 5, 24)) { renown(g, 3); return `말 탄 장교가 골목 입구에서 멈췄다. 나를 한참 보더니 병사들에게 손짓했다. "이 골목은 지나간다."${loss ? ` 은화 ${loss}닢을 내주고 끝났다.` : ''}`; }
      hurt(g, '골목에서 맞은 칼등', 3, 12);
      return `병사 하나가 칼등으로 나를 쳐 넘겼다. 정신을 차렸을 때는 골목이 조용했다. 식구들은 살았다.${loss ? ` 집에 있던 은화 ${loss}닢은 없었다.` : ''}`;
    }
    return `문을 열고 고개를 숙였다. 병사들이 들어와 쓸 만한 것을 가져갔다. ${loss ? `은화 ${loss}닢. ` : ''}아무도 다치지 않았다. 그게 다행인지 부끄러운 건지 오래 생각했다.`;
  },
});
export { safeOut };
