// 어른 삶의 큰 고비 여섯 (53단계 도우미4): 일터를 잃음·큰 기회·큰 병·이사할 까닭·집안 큰일·전쟁의 손.
// 한 고비는 몇 달 이어진다. 첫 달 'open', 사이 달마다 'mids' 가운데 하나, 마지막 달 끝맺음(outcome을 정하고 'close' 장면).
// 고른 것은 무겁다: 모은 돈의 몫, 일자리, 사는 곳, 몸, 식구의 마음이 걸린다. 끝은 고른 것(score·flags)에 따라 갈린다.
import { TRADES } from '../craft/core.js';
import { L, note, chron, tired, stress, check } from '../adventure/core.js';
import { gainStat, playerAge } from '../game.js';
import { J } from '../narrative/text.js';
import { WORK, jobDef, jobRank, jobTitle } from '../jobs.js';
import { PLACES, leaveJob, travelMonths } from '../places.js';
import { takeJob } from '../jobs.js';
import { deed } from '../repute/index.js';
import { atWar } from '../world.js';
import { calamityAt } from '../nature/index.js';
import { spouseOf, kidsOf, parentsOf, ageOf, friendOf, fond, byPid, means, share, pay, lose, earn, statDown, clamp } from './state.js';

const wageOf = (g) => PLACES[L(g).place]?.wage ?? 1;
const placeNm = (g) => PLACES[L(g).place]?.name ?? '이 고장';
const st = (g, id) => g.player.stats?.[id] ?? 30;
const famNear = (g) => spouseOf(g) ?? parentsOf(g)[0] ?? kidsOf(g).find((k) => ageOf(k) >= 12) ?? null;
// 지금 고장에서 조건 없이 얻을 수 있는 일
function jobHere(g, rng, not) {
  const here = L(g).place;
  const list = Object.values(WORK).filter((d) => !d.faction && d.places?.includes(here) && d.id !== not && !d.req?.(g));
  return list.length ? rng.pick(list) : null;
}
// 이웃 고장 하나 (이사할 곳)
function nearPlace(g, rng) {
  const here = L(g).place;
  const near = Object.keys(PLACES).filter((id) => id !== here && !PLACES[id].hidden && (PLACES[id].inn ?? 0) > 0 && travelMonths(here, id) <= 2 && (PLACES[id].realm ?? 'leonia') === (PLACES[here].realm ?? 'leonia'));
  return near.length ? rng.pick(near) : null;
}

const CRAFT_JOBS = new Set(Object.values(TRADES).map((t) => t.job));
export const KINDS = {};
const def = (id, d) => { KINDS[id] = { id, ...d }; };

/* ================= 일터를 잃음 ================= */
// 56단계: 일터가 흔들려도 버티면 자리는 지킨다 (몇 달 품삯이 깎인다)
function keepJob(g, a, months = 3) {
  a.flags.kept = 1;
  if (L(g).job?.id === a.flags.was) L(g).job.cut = { until: g.date.year * 12 + g.date.month + months, mul: 0.7 };
}
def('job', {
  name: (a) => (a?.flags?.kept ? '일터가 흔들린 철' : '일터를 잃은 철'),
  len: [3, 5],
  // 솜씨가 붙은 사람일수록 내보내질 일이 드물다. 제 손으로 먹고사는 장인(농사·요리·대장일·약초·가게)은 내보낼 사람이 없다
  weight: (g) => (L(g).job && !jobDef(g)?.faction && !jobDef(g)?.lodging && !CRAFT_JOBS.has(L(g).job.id) ? [2.2, 1.2, 0.5, 0.3][jobRank(g)] ?? 0.3 : 0),
  begin(g, rng, a) {
    const jd = jobDef(g);
    a.flags.was = L(g).job.id; a.flags.wasName = jd?.name ?? '하던';
    a.flags.wasJob = { months: L(g).job.months ?? 0, merit: L(g).job.merit ?? 0 }; // 같은 일을 다시 얻으면 쌓인 경력은 그대로
    a.sub = rng.pick(['shut', 'owner', 'blame']);
    a.flags.money0 = means(g);
    a.flags.rank = jobTitle(g) ?? a.flags.wasName;
    // 56단계: 일은 아직 잃지 않았다. 첫 장면에서 버틸지·옮길지·놓을지 고른다
  },
  stakes(g, a) {
    const out = [`모아 둔 돈 은화 ${means(g)}닢으로 몇 달을 버틸까`];
    const k = kidsOf(g).find((x) => ageOf(x) < 14);
    if (k) out.push(`${k.name}의 끼니와 겨울옷`);
    else if (L(g).home === 'rent' || L(g).home === 'inn') out.push('밀리면 방에서 쫓겨난다');
    else out.push('식구들 볼 낯');
    return out;
  },
  line: (g, a) => [
    '아침마다 갈 곳이 없다. 그래도 몸은 버릇대로 새벽에 눈을 뜬다.',
    '돈주머니를 하루에도 몇 번씩 쥐어 본다. 줄어드는 게 손끝에 느껴진다.',
    '길에서 옛 일터 사람을 마주칠까 봐 골목을 돌아 다닌다.',
    '저녁마다 남은 날을 손가락으로 센다. 다음 달이 고비다.',
  ][Math.min(3, a.step)],
  open: {
    title: (g, s, a) => ({ shut: '일터가 문을 닫았다', owner: '내보내진 날', blame: '누명' })[a.sub],
    text: (g, s, a) => {
      const w = a.flags.wasName;
      const head = {
        shut: `${w} 일터가 문을 닫는다는 말이 돈다. 주인이 빚에 몰려 연장까지 넘길 판이라고. 이달 품삯은 아직 받지 못했다.`,
        owner: `${w} 일터 주인이 바뀌었다. 새 주인은 첫날 사람들을 줄 세우더니 절반을 내보내겠다고 했다. 그 절반에 내 이름이 들어 있다.`,
        blame: `${w} 일터 창고에서 물건이 없어졌다. 누가 했는지 아무도 모르는데, 주인의 눈이 나를 향했다. 내일까지 나가라고 한다. 뒤에서 수군거리는 소리가 들렸다.`,
      }[a.sub];
      return `${head} 모아 둔 돈은 은화 ${means(g)}닢이다. 붙어 있을지, 다른 데로 옮길지, 놓아 버릴지.`;
    },
    extra: (g, s, a) => {
      const yrs = Math.max(1, Math.round((L(g).job?.months ?? 0) / 12));
      const job = `${a.flags.rank} 일, ${yrs}해째`;
      const LOSE = { hold: '못 버티면 일자리, 버티면 석 달 깎인 품삯', clear: '못 벗으면 일자리', wage: job, tight: job, own: `${job}, 모은 돈 은화 ${share(g, 0.4, 10)}닢`, far: `${job}, 이 고장`, drink: `${job}, 은화 몇 닢` };
      return { stake: [job, `모아 둔 은화 ${means(g)}닢`], loses: (s.choices ?? []).map((c) => LOSE[c.key] ?? null) };
    },
    choices: (g, s, a) => {
      const out = [];
      if (a.sub === 'blame') out.push({ label: '누명을 벗을 때까지 따진다 (매력·의지)', key: 'clear' });
      else out.push({ label: '품삯이 깎여도 붙어 있겠다고 버틴다 (의지)', key: 'hold' });
      if (a.sub !== 'blame') out.push({ label: '밀린 품삯을 받아 내고 나온다', key: 'wage' });
      out.push({ label: '허리띠를 졸라매고 바로 다음 자리를 찾는다', key: 'tight' });
      if (means(g) >= 25) out.push({ label: `모아 둔 돈 은화 ${share(g, 0.4, 10)}닢으로 내 손으로 일을 벌인다`, key: 'own' });
      out.push({ label: '다른 고장에서 일을 찾아볼 생각을 한다', key: 'far' });
      out.push({ label: '며칠은 주점에서 잊는다', key: 'drink' });
      return out;
    },
    resolve(g, rng, s, key, a) {
      const drop = () => { if (L(g).job?.id === a.flags.was) leaveJob(g, `${a.flags.wasName} 일자리를 잃었다.`); };
      if (key === 'hold') {
        if (check(rng, (st(g, 'wil') + st(g, 'str')) / 2, 40)) { keepJob(g, a); a.score += 1; return '남은 사람들 틈에 끼어 고개를 숙였다. 품삯을 석 달 깎는다는 말에도 그냥 연장을 들었다. 자리는 지켰다.'; }
        drop(); stress(g, 8); return '버텨 보려 했지만 주인은 이름을 지우지 않았다. 연장을 내려놓고 나왔다.';
      }
      if (key === 'wage' || key === 'clear') {
        const ok = check(rng, (st(g, 'cha') + st(g, 'wil')) / 2, 42);
        if (key === 'clear') {
          if (ok) { keepJob(g, a, 1); a.score += 2; deed(g, 'honest', 1, '누명을 쓰고도 끝까지 따져 벗어난 사람이 있다더라'); return '사흘을 일터 앞에 서서 하나하나 따졌다. 결국 창고지기가 장부를 잘못 적었다는 게 드러났다. 주인이 헛기침을 하더니 내일 나오라고 했다.'; }
          drop(); stress(g, 10); a.score -= 1; return '따질수록 사람들은 눈을 피했다. 억울함만 목에 걸린 채 돌아섰다. 일터 문은 닫혔다.';
        }
        drop();
        if (ok) { const n = earn(g, Math.round(rng.int(6, 12) * wageOf(g))); a.score += 1; return `닷새를 주인 집 앞에 앉아 있었다. 엿새째 아침, 주인이 문을 열고 은화 ${n}닢을 던지듯 내주었다. 다 받은 건 아니지만 빈손은 아니다.`; }
        stress(g, 8); return '주인 집 대문은 끝내 열리지 않았다. 하인이 나와 주인은 먼 데 갔다고만 했다.';
      }
      drop();
      if (key === 'tight') { stress(g, 4); a.score += 1; a.flags.tight = 1; return '저녁 한 끼를 줄이고 장작을 아꼈다. 그리고 다음 날 새벽부터 다시 일자리를 찾아 나섰다.'; }
      if (key === 'own') { const n = share(g, 0.4, 10); pay(g, n); a.flags.own = n; return `은화 ${n}닢을 꺼냈다. 연장을 사고, 빈 처마 밑 한 칸을 빌렸다. 손님이 올지는 아무도 모른다.`; }
      if (key === 'far') { a.flags.far = 1; return '밤에 지도를 펴 놓고 이웃 고장 이름을 하나씩 짚어 보았다. 떠나는 게 지는 건지, 사는 길인지 아직 모르겠다.'; }
      lose(g, rng.int(3, 6)); stress(g, -12); a.score -= 1;
      return '주점 구석에서 며칠을 보냈다. 잔이 비면 누군가 채워 주었다. 깨고 나니 돈주머니가 가벼웠다.';
    },
  },
  mids: [
    {
      id: 'offer',
      need: (g, a) => !a.flags.kept,
      title: () => '반값 일자리',
      text: (g) => `새벽 인력 시장에서 일을 하나 얻을 수 있다. 짐 부리는 일인데 품삯은 예전의 절반이다. 줄 선 사람들이 내 뒤로 길다.`,
      choices: (g) => {
        const f = friendOf(g);
        const out = [{ label: '받아들인다. 반이라도 번다', key: 'take' }, { label: '제 값을 주는 자리를 기다린다', key: 'wait' }];
        if (f) out.push({ label: `옛 동무 ${f.name}에게 자리를 부탁한다`, key: 'ask', pid: f.id });
        return out;
      },
      resolve(g, rng, s, key, a) {
        if (key === 'take') { const n = earn(g, Math.round(rng.int(3, 6) * wageOf(g))); tired(g, 16); a.score += 1; a.flags.labored = (a.flags.labored ?? 0) + 1; return `한 달 내내 짐을 졌다. 어깨가 벗겨졌고 은화 ${n}닢을 받았다. 부끄럽지 않았다. 빈손보다는 낫다.`; }
        if (key === 'wait') {
          if (check(rng, st(g, 'sen'), 50)) { a.score += 2; return '기다린 보람이 있었다. 장터에서 일손이 모자란 공방 이야기를 주워들었다. 다음 달에 찾아가 보기로 했다.'; }
          stress(g, 8); return '기다리는 동안 돈만 줄었다. 줄 선 사람들 가운데 나보다 늦게 온 사람들이 먼저 불려 갔다.';
        }
        const f = byPid(g, s.choices.find((c) => c.key === 'ask')?.pid);
        fond(f, -2);
        if (f && check(rng, st(g, 'cha') + (f.affection ?? 0) / 3, 45)) { a.score += 2; fond(f, 4); return `${J(f.name, '이/가')} 한참 생각하더니 아는 집에 말을 넣어 주겠다고 했다. 부탁하는 입이 쓰긴 했지만, 고마움이 더 컸다.`; }
        stress(g, 6); return `${J(f?.name ?? '동무', '은/는')} 미안하다며 고개를 저었다. 그쪽도 사정이 넉넉하지 않았다. 돌아오는 길이 멀었다.`;
      },
    },
    {
      id: 'rent',
      need: (g, a) => !a.flags.kept,
      title: (g) => (L(g).home === 'family' ? '식구들의 눈치' : '방값 독촉'),
      text: (g) => (L(g).home === 'family'
        ? '부모님 집 밥상에 앉기가 점점 어렵다. 아무도 뭐라 하지 않는데, 그게 더 무겁다. 집안 돈 단지가 눈에 띄게 가벼워졌다.'
        : `${L(g).home === 'inn' ? '여관 주인' : '집주인'}이 문 앞에 섰다. 밀린 값을 이달 안에 내지 못하면 짐을 빼라고 한다.`),
      choices: (g) => {
        const n = Math.max(4, Math.round((PLACES[L(g).place]?.rent ?? 3) * 2));
        const out = [];
        if (means(g) >= n) out.push({ label: `남은 돈에서 은화 ${n}닢을 내준다`, key: 'pay', n });
        out.push({ label: '아끼던 물건을 판다', key: 'sell' });
        out.push({ label: '한 달만 봐 달라고 사정한다 (매력)', key: 'plead' });
        return out;
      },
      resolve(g, rng, s, key, a) {
        if (key === 'pay') { const n = s.choices.find((c) => c.key === 'pay').n; pay(g, n); a.score += 1; return `은화 ${n}닢을 세어 건넸다. 셀 때마다 손끝이 떨렸다. 이제 남은 건 더 적다.`; }
        if (key === 'sell') { const n = earn(g, rng.int(6, 14)); stress(g, 6); a.flags.sold = 1; return `아버지께 물려받은 칼집이며 장날 산 망토를 내다 팔았다. 은화 ${n}닢. 물건은 돌아오지 않는다.`; }
        if (check(rng, st(g, 'cha'), 45)) { a.score += 1; return '머리를 숙이고 사정했다. 한숨을 쉬더니 한 달만이라고 했다. 그 한 달 안에 무엇이든 해야 한다.'; }
        stress(g, 10); a.score -= 1;
        if (L(g).home === 'rent' || L(g).home === 'inn') { L(g).home = 'street'; return '사정은 통하지 않았다. 그날 저녁 짐 보따리를 안고 처마 밑에서 밤을 보냈다.'; }
        return '말을 꺼내다 말았다. 밥상 앞에서 숟가락만 오래 쥐고 있었다.';
      },
    },
    {
      id: 'back',
      need: (g, a) => !a.flags.kept && !!WORK[a.flags.was] && WORK[a.flags.was].places?.includes(L(g).place) && a.sub !== 'blame',
      title: () => '옛 일터의 부름',
      text: (g, s, a) => `옛 ${a.flags.wasName} 일터 사람이 찾아왔다. 다시 와 달라는데, 품삯은 깎고 일은 두 배라고 한다. 같이 내보내진 동료들은 아직 일이 없다.`,
      choices: () => [
        { label: '돌아간다. 깎인 품삯이라도', key: 'back' },
        { label: '제 값을 쳐 주면 가겠다고 버틴다 (매력)', key: 'haggle' },
        { label: '동료들도 같이 불러 달라고 한다', key: 'all' },
        { label: '거절한다', key: 'no' },
      ],
      resolve(g, rng, s, key, a) {
        if (key === 'back') { a.flags.back = 1; stress(g, 6); return '다시 그 문을 들어섰다. 예전 자리에 앉으니 손이 먼저 기억했다. 마음은 따라오지 않았다.'; }
        if (key === 'haggle') {
          if (check(rng, st(g, 'cha'), 50)) { a.flags.back = 1; a.score += 1; return '사흘을 버텼더니 품삯을 예전대로 쳐 주겠다는 기별이 왔다. 버틴 보람이 있었다.'; }
          a.score -= 1; return '버티는 사이 다른 사람이 그 자리를 채웠다.';
        }
        if (key === 'all') {
          deed(g, 'loyal', 2, '일터에서 같이 쫓겨난 동료들까지 챙긴 사람이 있다더라');
          if (check(rng, st(g, 'cha'), 55)) { a.flags.back = 1; a.score += 1; return '주인은 얼굴을 찌푸렸지만 결국 넷을 다시 받았다. 동료들이 술을 샀다.'; }
          a.score -= 1; return '주인은 그럼 없던 일로 하자며 돌아섰다. 동료 하나가 내 어깨를 두드렸다.';
        }
        deed(g, 'brave', 1, null); gainStat(g, 'wil', 0.6); return '고개를 저었다. 그 문으로 다시 들어가면 다음에도 이렇게 될 것 같았다.';
      },
    },
    {
      id: 'cut',
      need: (g, a) => !!a.flags.kept && L(g).job?.id === a.flags.was,
      title: () => '깎인 품삯',
      text: (g, s, a) => `${a.flags.wasName} 일터에 남은 사람들은 말수가 줄었다. 깎인 품삯으로는 방값 내고 나면 남는 게 없다. 주인은 일이 다시 늘면 올려 주겠다고만 한다.`,
      choices: () => [
        { label: '참고 일한다', key: 'bear' },
        { label: '밤일까지 맡아 메운다', key: 'night' },
        { label: '이럴 바엔 그만두고 나온다', key: 'quit' },
      ],
      resolve(g, rng, s, key, a) {
        if (key === 'bear') { stress(g, 6); gainStat(g, 'wil', 0.4); a.score += 1; return '이를 악물고 같은 일을 했다. 주인이 지나가다 내 어깨를 한 번 두드렸다.'; }
        if (key === 'night') { const n = earn(g, Math.round(rng.int(3, 6) * wageOf(g))); tired(g, 16); a.score += 1; return `해가 지고도 등잔 밑에서 일했다. 은화 ${n}닢을 더 받았다. 몸이 축나는 게 느껴진다.`; }
        a.flags.kept = 0; if (L(g).job?.id === a.flags.was) leaveJob(g, `${a.flags.wasName} 일을 그만두었다.`); stress(g, -4); return '연장을 내려놓고 나왔다. 속은 시원한데 내일이 막막하다.';
      },
    },
    {
      id: 'kin',
      need: (g) => !!famNear(g),
      title: () => '저녁상',
      text: (g) => { const p = famNear(g); return `${J(p.name, '이/가')} 아무 말 없이 저녁상을 차렸다. 반찬이 하나 줄어 있었다. 눈이 마주치자 먼저 웃어 보였다.`; },
      choices: () => [
        { label: '털어놓는다. 무섭다고', key: 'tell' },
        { label: '괜찮다고, 곧 된다고 둘러댄다', key: 'hide' },
        { label: '같이 날품을 팔자고 한다', key: 'both' },
      ],
      resolve(g, rng, s, key, a) {
        const p = famNear(g);
        if (key === 'tell') { fond(p, 6); stress(g, -10); a.score += 1; return `말을 꺼내자 목이 메었다. ${J(p?.name ?? '식구', '은/는')} 끝까지 들었다. 해결된 건 없는데, 밤에 잠이 왔다.`; }
        if (key === 'hide') { stress(g, 8); return '괜찮다고 했다. 둘 다 그 말을 믿지 않았다.'; }
        const n = earn(g, Math.round(rng.int(4, 8) * wageOf(g))); tired(g, 12); fond(p, 3); a.score += 1;
        return `둘이 나란히 남의 밭에서 김을 맸다. 허리가 끊어질 것 같았다. 은화 ${n}닢. 저녁에 같이 웃었다.`;
      },
    },
  ],
  outcome(g, rng, a) {
    if (a.flags.kept && L(g).job?.id === a.flags.was) {
      if (L(g).job.cut) L(g).job.cut = null;
      gainStat(g, 'wil', 0.5);
      return { end: '일터를 지켰다', text: `흔들리던 ${a.flags.wasName} 일터가 자리를 잡았다. 깎였던 품삯도 이달부터 예전대로다. 그때 나간 사람들 자리는 아직 비어 있다. 내가 남은 게 운이었는지 버틴 덕이었는지는 모르겠다.` };
    }
    if (a.flags.back && WORK[a.flags.was]?.places?.includes(L(g).place)) { takeJob(g, a.flags.was, a.flags.wasJob ?? {}); return { end: '옛 일터로 돌아갔다', text: `다시 ${a.flags.wasName} 일을 한다. 예전과 같은 자리, 같은 연장인데 같은 사람은 아닌 것 같다. 이번 일로 모아 둔 돈이 얼마나 쉽게 사라지는지 알았다.` }; }
    if (a.flags.own) {
      const ok = check(rng, (st(g, 'cha') + st(g, 'int')) / 2 + a.score * 6, 48);
      if (ok) { const n = earn(g, Math.round(a.flags.own * rng.float(1.6, 2.4))); L(g).renown += 1; chron(g, `${g.player.name}, 일터를 잃고 ${placeNm(g)}에 제 손으로 작은 일을 벌이다.`); return { end: '내 손으로 벌인 일이 자리를 잡았다', text: `처마 밑 한 칸에 손님이 하나둘 들기 시작했다. 넉 달 만에 들인 돈이 돌아오고도 남았다(은화 ${n}닢). 남 밑에서 일할 때와는 다른 무게가 어깨에 얹혔다.` }; }
      stress(g, 12);
      return { end: '벌인 일을 접었다', text: `손님은 오지 않았다. 빌린 칸을 비우던 날, 들인 은화 ${a.flags.own}닢이 그대로 사라졌다는 걸 셈해 보았다. 다시 남의 일터 문을 두드려야 한다.` };
    }
    if (a.flags.far) {
      const to = nearPlace(g, rng);
      if (to) { a.flags.travelTo = to; return { end: '다른 고장으로 떠나기로 했다', text: `짐을 쌌다. ${J(PLACES[to].name, '으로/로')} 가 보면 일이 있다는 말을 들었다. ${placeNm(g)}의 골목이 처음으로 작아 보였다.` }; }
    }
    // 같은 일을 하는 다른 일터가 이 고장에 있으면 거기부터 (솜씨는 그대로 간다)
    if (a.score >= 2 && WORK[a.flags.was]?.places?.includes(L(g).place) && !WORK[a.flags.was].req?.(g) && a.sub !== 'blame') {
      takeJob(g, a.flags.was, a.flags.wasJob ?? {});
      return { end: '다른 일터에서 같은 일을 얻었다', text: `몇 달을 헤맨 끝에 같은 ${a.flags.wasName} 일을 하는 다른 집에 들어갔다. 손에 익은 일이라 첫날부터 어색하지 않았다. 다시는 모아 둔 돈 없이 살지 않겠다고 다짐했다.` };
    }
    if (a.score >= 2) {
      const j = jobHere(g, rng, a.flags.was);
      if (j) { takeJob(g, j.id); return { end: `${j.name} 일을 새로 얻었다`, text: `몇 달을 헤맨 끝에 ${j.name} 일을 얻었다. 첫날 연장을 쥐는데 손이 떨렸다. 다시는 모아 둔 돈 없이 살지 않겠다고 다짐했다.` }; }
    }
    stress(g, 10);
    return { end: '끝내 마땅한 자리를 얻지 못했다', text: '고비는 지나갔지만 자리는 얻지 못했다. 날품으로 하루하루를 메운다. 모아 둔 돈은 바닥 가까이 내려갔다.' };
  },
});

/* ================= 큰 기회 ================= */
const CHANCE_SUB = {
  partner: { title: '동업 제안', text: (g) => `장터에서 몇 번 본 상인이 찾아왔다. 먼 고장에서 소금과 가죽을 들여와 ${placeNm(g)}에 풀자고 한다. 밑천을 대면 남는 것을 반씩 나누자고.` },
  shop: { title: '싸게 나온 가게', text: (g) => `${placeNm(g)} 큰길가 가게 하나가 헐값에 나왔다. 주인이 급히 떠나야 한다고 한다. 지금 잡지 않으면 내일은 다른 사람 차지다.` },
  master: { title: '이름난 장인의 눈', text: () => '이름난 장인이 내 손놀림을 한참 보더니, 일 년만 자기 밑에서 배우라고 했다. 품삯은 없고 배우는 값을 내야 한다. 그 밑에서 나온 사람들은 다 제 이름을 걸고 산다.' },
};
def('chance', {
  name: () => '큰 기회가 온 철',
  len: [3, 5],
  weight: (g) => (means(g) >= 15 ? 1.6 : 0.5),
  begin(g, rng, a) {
    a.sub = rng.pick(Object.keys(CHANCE_SUB));
    a.flags.real = rng.chance(a.sub === 'master' ? 0.85 : 0.62) ? 1 : 0;
  },
  stakes(g, a) {
    const out = [];
    if (a.flags.stake) out.push(`걸어 둔 은화 ${a.flags.stake}닢`);
    else out.push(`쥔 돈 은화 ${means(g)}닢을 걸지 말지`);
    out.push(a.sub === 'master' ? '이 길이 내 이름이 될지' : '이 사람을 믿어도 될지');
    return out;
  },
  line: (g, a) => (a.flags.no ? '거절한 일이 자꾸 생각난다. 잘한 걸까.' : [
    '잠자리에 누워도 셈이 끝나지 않는다. 잘되면, 안되면.',
    '하루에도 몇 번씩 마음이 바뀐다. 남들은 모르는 열이 속에서 오른다.',
    '이번 달에 판가름이 날 것 같다. 손에 땀이 밴다.',
    '될 대로 되라는 마음과 다 걸었다는 마음이 번갈아 온다.',
  ][Math.min(3, a.step)]),
  open: {
    title: (g, s, a) => CHANCE_SUB[a.sub].title,
    text: (g, s, a) => `${CHANCE_SUB[a.sub].text(g)} 지금 쥔 돈은 은화 ${means(g)}닢이다.`,
    choices: (g, s, a) => {
      const big = share(g, 0.6, 8), small = share(g, 0.2, 3);
      const out = [{ label: '한 달 더 알아보고 정한다', key: 'think' }];
      if (means(g) >= 3) out.push({ label: `조금만 건다 (은화 ${small}닢)`, key: 'some' });
      if (means(g) >= 8) out.push({ label: `크게 건다 (은화 ${big}닢)`, key: 'all' });
      if (a.sub !== 'master') out.push({ label: '돈 대신 몸으로 거든다', key: 'labor' });
      out.push({ label: '거절한다', key: 'no' });
      return out;
    },
    resolve(g, rng, s, key, a) {
      if (key === 'all' || key === 'some') {
        const n = key === 'all' ? share(g, 0.6, 8) : share(g, 0.2, 3);
        if (!pay(g, n)) { a.flags.no = 1; return '셈을 해 보니 그만한 돈이 없었다. 손을 거두었다.'; }
        a.flags.stake = n; a.flags.bold = key === 'all' ? 1 : 0;
        return key === 'all' ? `은화 ${n}닢을 건넸다. 주머니가 텅 비는 소리가 났다. 이제 물러설 데가 없다.` : `은화 ${n}닢만 걸었다. 잃어도 버틸 만큼. 대신 크게 벌 생각도 접었다.`;
      }
      if (key === 'labor') { a.flags.labor = 1; tired(g, 10); return '돈은 못 대지만 수레를 끌고 장부를 맡겠다고 했다. 상대는 그것도 좋다고 했다.'; }
      if (key === 'think') { a.flags.careful = 1; return '답을 미루고 그 사람에 대해 알아보기 시작했다. 어디서 왔는지, 누구와 일했는지.'; }
      a.flags.no = 1; return '고개를 저었다. 상대는 아쉽다는 얼굴로 다른 사람을 찾아갔다. 문이 닫히자 이상하게 가슴이 뛰었다.';
    },
  },
  mids: [
    {
      id: 'doubt',
      need: (g, a) => !a.flags.no,
      title: () => '수상한 낌새',
      text: (g, s, a) => (a.sub === 'master' ? '장인의 공방에 드나드는 사람들이 수군거린다. 제자들 몫까지 장인 이름으로 판다는 말이다.' : '동업자 장부에 모르는 이름이 적혀 있다. 물건이 들어온다던 날이 벌써 두 번 미뤄졌다.'),
      choices: (g, s, a) => {
        const out = [{ label: '대놓고 따진다 (지능)', key: 'ask' }, { label: '믿고 기다린다', key: 'trust' }, { label: '몰래 뒤를 캐 본다 (감각)', key: 'spy' }];
        if (a.flags.stake) out.push({ label: '걸어 둔 돈을 지금 빼낸다', key: 'pull' });
        return out;
      },
      resolve(g, rng, s, key, a) {
        const bonus = a.flags.careful ? 12 : 0;
        if (key === 'trust') { if (a.flags.real) a.score += 1; return a.flags.real ? '기다렸다. 며칠 뒤 수레가 들어왔다. 괜한 의심이었다.' : '기다렸다. 다음 달에도 수레는 오지 않았다.'; }
        if (key === 'pull') { const back = earn(g, Math.round(a.flags.stake * (a.flags.real ? 0.9 : 0.6))); a.flags.pulled = 1; a.flags.stake = 0; return `빼 달라고 했다. 실랑이 끝에 은화 ${back}닢을 돌려받았다. 판에서 빠지니 숨이 쉬어졌다.`; }
        const ok = check(rng, (key === 'ask' ? st(g, 'int') : st(g, 'sen')) + bonus, 48);
        if (!ok) { stress(g, 6); return key === 'ask' ? '따졌지만 말로는 당할 수 없었다. 오히려 사람을 못 믿는 사람이 되었다.' : '뒤를 밟았지만 별것을 보지 못했다. 피곤만 남았다.'; }
        if (a.flags.real) { a.score += 1; return '알아보니 사정이 있었다. 길이 막혀 늦었을 뿐, 장부의 이름은 짐꾼 우두머리였다. 마음이 놓였다.'; }
        a.flags.found = 1; return '알아보니 같은 수법으로 다른 고장에서 돈을 걷고 사라진 일이 있었다. 이제 어떻게 할지 정해야 한다.';
      },
    },
    {
      id: 'more',
      need: (g, a) => !a.flags.no && !a.flags.pulled,
      title: () => '더 걸까',
      text: (g, s, a) => (a.flags.real ? '일이 생각보다 잘 풀린다. 조금만 더 넣으면 두 배로 키울 수 있다고 한다. 장부의 숫자가 날마다 불어난다.' : '조금만 더 넣으면 곧 큰 물건이 들어온다고 한다. 앞서 넣은 돈을 찾으려면 지금이 고비라고.'),
      choices: (g) => {
        const n = share(g, 0.35, 4);
        const out = [{ label: '그대로 둔다', key: 'keep' }];
        if (means(g) >= 4) out.push({ label: `더 넣는다 (은화 ${n}닢)`, key: 'more', n });
        out.push({ label: '여기서 손을 턴다', key: 'out' });
        return out;
      },
      resolve(g, rng, s, key, a) {
        if (key === 'more') { const n = s.choices.find((c) => c.key === 'more').n; if (pay(g, n)) { a.flags.stake = (a.flags.stake ?? 0) + n; a.flags.bold = 1; return `은화 ${n}닢을 더 넣었다. 이제 이 일이 내 살림 절반이다.`; } return '넣을 돈이 없었다.'; }
        if (key === 'keep') { a.score += 1; return '그대로 두기로 했다. 욕심을 누르는 것도 셈이다.'; }
        if (!a.flags.stake) { a.flags.pulled = 1; a.flags.labor = 0; return '손을 털었다. 넣은 돈이 없으니 잃을 것도 없었다. 다만 그동안 거든 품은 돌려받지 못했다.'; }
        const back = earn(g, Math.round(a.flags.stake * (a.flags.real ? 1.25 : 0.5))); a.flags.pulled = 1; a.flags.stake = 0;
        return a.flags.real ? `손을 털었다. 넣은 것보다 조금 더 받았다(은화 ${back}닢). 크게는 못 벌었지만 잃지도 않았다.` : `손을 털었다. 반은 날렸지만 반은 건졌다(은화 ${back}닢).`;
      },
    },
    {
      id: 'kin',
      need: (g, a) => !!famNear(g) && !a.flags.no,
      title: () => '식구의 반대',
      text: (g) => { const p = famNear(g); return `${J(p.name, '이/가')} 밤늦게 마주 앉았다. 그 돈이 어떤 돈인지 아느냐고, 잘못되면 어떻게 하느냐고 물었다.`; },
      choices: () => [{ label: '설득한다. 이번이 아니면 평생 이렇게 산다고', key: 'push' }, { label: '듣는다. 반만 빼자고 한다', key: 'half' }, { label: '대답하지 않는다', key: 'mute' }],
      resolve(g, rng, s, key, a) {
        const p = famNear(g);
        if (key === 'push') { if (check(rng, st(g, 'cha'), 45)) { fond(p, 1); return '한참 말을 주고받았다. 끝내 믿어 보겠다는 대답을 들었다. 이제 잘되어야 할 까닭이 하나 늘었다.'; } fond(p, -6); stress(g, 6); return '말이 길어질수록 목소리가 높아졌다. 그날 밤은 등을 돌리고 잤다.'; }
        if (key === 'half') { const back = a.flags.stake ? earn(g, Math.round(a.flags.stake * 0.45)) : 0; if (back) a.flags.stake = Math.round(a.flags.stake * 0.5); fond(p, 5); a.score += 1; return back ? `반을 빼 왔다(은화 ${back}닢). ${J(p?.name ?? '식구', '이/가')} 처음으로 웃었다.` : '알았다고 했다. 그 말 한마디에 집 안 공기가 풀렸다.'; }
        fond(p, -3); stress(g, 4); return '아무 말도 하지 않았다. 침묵이 대답이 되었다.';
      },
    },
  ],
  outcome(g, rng, a) {
    const label = CHANCE_SUB[a.sub].title;
    if (a.flags.no) {
      if (a.flags.real) { stress(g, 6); return { end: '잡지 않은 기회', text: `${J(label, '을/를')} 거절한 지 몇 달, 그 일로 큰돈을 번 사람이 있다는 말이 들려왔다. 그 자리에 내가 있을 수도 있었다. 한동안 그 생각이 떠나지 않았다.` }; }
      gainStat(g, 'wil', 0.6); return { end: '거절하길 잘했다', text: `${J(label, '을/를')} 했던 사람이 다른 고장에서 돈을 걷고 사라졌다는 소문이 돌았다. 그때 고개를 저은 내가 처음으로 대견했다.` };
    }
    if (a.sub === 'master' && (a.flags.stake || a.flags.labor)) {
      const k = a.flags.bold ? 1.6 : 1;
      for (const s of ['int', 'sen', 'wil']) gainStat(g, s, 0.9 * k);
      L(g).renown += a.flags.bold ? 2 : 1;
      chron(g, `${g.player.name}, 이름난 장인 밑에서 한 해를 배우다.`);
      return { end: '장인 밑에서 배웠다', text: '몇 달을 장인 옆에서 보냈다. 꾸지람이 반, 칭찬이 한 줌이었다. 그래도 손이 달라졌다. 이제 내 일에 내 이름을 걸어도 될 것 같다.' };
    }
    if (a.flags.labor && !a.flags.stake) {
      if (a.flags.real) { const n = earn(g, rng.int(10, 20)); gainStat(g, 'str', 0.6); return { end: '몸으로 거든 몫을 받았다', text: `몸으로 거든 몫이라며 은화 ${n}닢을 받았다. 큰돈은 아니지만, 그 사람이 다음 일에도 나를 부르겠다고 했다.` }; }
      stress(g, 8); return { end: '헛수고였다', text: '수레를 끌고 장부를 맡은 몇 달이 헛수고가 되었다. 그 사람은 어느 날 밤 사라졌다. 남은 건 굳은살뿐이다.' };
    }
    const stake = a.flags.stake ?? 0;
    if (!stake) return { end: '손을 털고 나왔다', text: `${label}에서 빠져나왔다. 크게 얻은 것도 잃은 것도 없지만, 몇 달 동안 가슴이 뛰던 일은 오래 기억날 것 같다.` };
    if (a.flags.real) {
      const n = earn(g, Math.round(stake * (a.flags.bold ? rng.float(2.0, 2.8) : rng.float(1.4, 1.8))));
      L(g).renown += a.flags.bold ? 2 : 1; stress(g, -10);
      if (a.flags.bold) chron(g, `${g.player.name}, ${placeNm(g)}에서 ${J(label, '을/를')} 잡아 큰돈을 벌다.`);
      return { end: a.flags.bold ? '크게 걸어 크게 벌었다' : '조금 걸어 조금 벌었다', text: `물건이 다 팔렸다. 셈을 마치고 받은 돈은 은화 ${n}닢이었다. ${a.flags.bold ? '그날 밤 잠이 오지 않았다. 사람들이 나를 보는 눈이 달라졌다.' : '더 걸었으면 하는 마음이 잠깐 들었다가 사라졌다.'}` };
    }
    if (a.flags.found) { const back = earn(g, Math.round(stake * 0.5)); deed(g, 'brave', 1, '사기꾼을 먼저 알아채고 돈을 되찾은 사람이 있다더라'); return { end: '속은 걸 먼저 알아챘다', text: `미리 알아본 덕에 그 사람이 떠나기 전에 붙잡았다. 반은 되찾았다(은화 ${back}닢). 나머지 반은 배운 값으로 치기로 했다.` }; }
    stress(g, 14);
    return { end: '건 돈을 잃었다', text: `어느 아침 그 사람의 집이 비어 있었다. 걸어 둔 은화 ${stake}닢은 돌아오지 않았다. 몇 해 모은 돈이었다. 사람을 보는 눈이 하나 늘었다고 스스로를 달랬다.` };
  },
});

/* ================= 큰 병 ================= */
const ILLS = ['폐에 든 열병', '뼈마디가 붓는 병', '오래 가는 배앓이', '눈이 흐려지는 열', '등창'];
def('sick', {
  name: (a) => `${J(a.flags.ill ?? '큰 병', '을/를')} 앓은 철`,
  len: [3, 5],
  weight: (g) => 0.5 + (playerAge(g) >= 40 ? 0.7 : 0) + (playerAge(g) >= 55 ? 0.6 : 0) + (g.player.fatigue > 60 ? 0.4 : 0),
  begin(g, rng, a) {
    a.flags.ill = rng.pick(ILLS);
    g.player.injuries.push({ name: a.flags.ill, months: a.len + 1 });
    stress(g, 10); tired(g, 20);
  },
  stakes: (g, a) => [a.flags.doc ? '의원에게 든 돈' : '병값을 댈 수 있을지', kidsOf(g).length ? '누워 있는 동안 식구들 살림' : '일을 쉬는 동안의 품삯'],
  line: (g, a) => [
    '아침에 일어나는 데만 한참 걸린다. 몸이 남의 것 같다.',
    '열이 오르내린다. 좋아진 날은 괜히 겁이 난다. 다시 나빠질까 봐.',
    '조금씩 걸음을 뗀다. 문밖까지 나가 보는 게 이달의 일이다.',
    '거울에 비친 얼굴이 낯설다. 병이 지나간 자리가 보인다.',
  ][Math.min(3, a.step)],
  open: {
    title: (g, s, a) => `${a.flags.ill}`,
    text: (g, s, a) => `${J(a.flags.ill, '이/가')} 들었다. 처음엔 며칠 앓고 말 줄 알았는데 일어나지지가 않는다. 이웃 노파가 들여다보더니 오래 갈 병이라고 했다.`,
    choices: (g) => {
      const fee = Math.round(rng0(g) * wageOf(g));
      const out = [];
      if (means(g) >= fee) out.push({ label: `의원을 부른다 (은화 ${fee}닢)`, key: 'doc', fee });
      out.push({ label: '약초와 민간 처방으로 다스린다', key: 'herb' });
      out.push({ label: '앓으면서도 일을 나간다', key: 'push' });
      if (means(g) >= fee * 2) out.push({ label: `사원에서 치유를 청한다 (은화 ${fee * 2}닢)`, key: 'pray', fee: fee * 2 });
      return out;
    },
    resolve(g, rng, s, key, a) {
      if (key === 'doc' || key === 'pray') { const fee = s.choices.find((c) => c.key === key).fee; pay(g, fee); a.flags.doc = 1; a.score += key === 'pray' ? 2 : 2; return key === 'pray' ? `은화 ${fee}닢을 헌금하고 사제의 손을 받았다. 손이 닿은 자리가 따뜻했다. 그래도 몸은 하루아침에 돌아오지 않는다.` : `의원은 맥을 짚고 혀를 보더니 쓴 약 몇 첩을 두고 갔다. 은화 ${fee}닢. 약이 쓸수록 낫는다는 말을 믿기로 했다.`; }
      if (key === 'herb') { const ok = check(rng, (g.player.skills?.herbs ?? 0) + st(g, 'sen') / 2, 40); if (ok) a.score += 1; return ok ? '할머니께 배운 대로 뿌리를 달여 마셨다. 열이 조금 내렸다.' : '이웃이 일러 준 풀을 달였는데 속만 더 뒤집혔다.'; }
      a.flags.push = 1; const n = earn(g, Math.round(rng.int(3, 6) * wageOf(g))); tired(g, 18); a.score -= 1;
      return `이를 악물고 일을 나갔다. 은화 ${n}닢을 벌었지만, 저녁마다 열이 더 올랐다.`;
    },
  },
  mids: [
    {
      id: 'night',
      title: () => '열이 오른 밤',
      text: (g) => { const p = famNear(g); return p ? `밤새 열이 끓었다. 눈을 뜰 때마다 ${J(p.name, '이/가')} 젖은 수건을 갈고 있었다.` : '밤새 열이 끓었다. 물 한 모금 떠다 줄 사람이 없다. 천장 얼룩이 사람 얼굴로 보였다.'; },
      choices: (g) => {
        const out = [];
        if (famNear(g)) out.push({ label: '고맙다는 말을 한다', key: 'thank' }); else out.push({ label: '이웃 문을 두드린다', key: 'neigh' });
        out.push({ label: '혼자 이겨 낸다고 이를 악문다 (의지)', key: 'grit' });
        if (means(g) >= 5) out.push({ label: '새벽에 의원을 다시 부른다 (은화 5닢)', key: 'doc' });
        return out;
      },
      resolve(g, rng, s, key, a) {
        if (key === 'thank') { const p = famNear(g); fond(p, 6); a.score += 1; return `${J(p?.name ?? '식구', '은/는')} 쓸데없는 소리 말라며 이불을 끌어 올려 주었다. 그 손이 거칠고 따뜻했다.`; }
        if (key === 'neigh') { a.score += 1; deed(g, 'kind', 0.5, null); return '옆집 사람이 죽 한 그릇을 들고 왔다. 이름도 잘 모르던 사람이었다. 나으면 꼭 갚겠다고 했다.'; }
        if (key === 'doc') { pay(g, 5); a.flags.doc = 1; a.score += 1; return '의원이 새벽길을 와서 침을 놓았다. 아침 무렵 열이 꺾였다.'; }
        if (check(rng, st(g, 'wil'), 50)) { a.score += 1; gainStat(g, 'wil', 0.8); return '이를 악물고 밤을 넘겼다. 새벽닭이 울 때 이겼다는 걸 알았다.'; }
        a.score -= 1; return '버티다 정신을 잃었다. 깨어나니 이틀이 지나 있었다.';
      },
    },
    {
      id: 'money',
      title: () => '병값',
      text: () => '약값과 끼닛값이 쌓인다. 일을 못 하니 들어오는 건 없다. 손에 쥔 돈을 세어 보니 한 달을 넘기기 어렵다.',
      choices: (g) => {
        const out = [{ label: '아끼던 물건을 내다 판다', key: 'sell' }, { label: '덜 나았지만 일을 나간다', key: 'push' }];
        const p = parentsOf(g)[0] ?? friendOf(g);
        if (p) out.push({ label: `${p.name}에게 돈을 빌린다`, key: 'borrow', pid: p.id });
        out.push({ label: '약을 끊고 버틴다', key: 'stop' });
        return out;
      },
      resolve(g, rng, s, key, a) {
        if (key === 'sell') { const n = earn(g, rng.int(5, 12)); return `장 깊숙이 넣어 둔 것들을 꺼냈다. 은화 ${n}닢. 나으면 다시 살 수 있을 거라고 생각하기로 했다.`; }
        if (key === 'push') { a.flags.push = 1; const n = earn(g, Math.round(rng.int(3, 5) * wageOf(g))); tired(g, 18); a.score -= 1; return `비틀거리며 일을 나갔다. 은화 ${n}닢. 돌아오는 길에 두 번 주저앉았다.`; }
        if (key === 'borrow') { const p = byPid(g, s.choices.find((c) => c.key === 'borrow').pid); const n = earn(g, rng.int(8, 15)); fond(p, -2); a.score += 1; return `${J(p?.name ?? '그 사람', '은/는')} 군말 없이 은화 ${n}닢을 내주었다. 받는 손이 부끄러웠다.`; }
        a.score -= 1; stress(g, 6); return '약을 끊었다. 돈은 아꼈지만 기침이 다시 길어졌다.';
      },
    },
    {
      id: 'quack',
      title: () => '떠돌이 약장수',
      text: () => '떠돌이 약장수가 문을 두드렸다. 남쪽 바다 건너 들여온 영약이라며 작은 병을 흔든다. 값은 은화 여덟 닢.',
      choices: (g) => {
        const out = [];
        if (means(g) >= 8) out.push({ label: '산다 (은화 8닢)', key: 'buy' });
        out.push({ label: '쫓아 보낸다', key: 'no' }, { label: '무슨 풀로 만들었는지 캐묻는다 (지능)', key: 'ask' });
        return out;
      },
      resolve(g, rng, s, key, a) {
        if (key === 'buy') { pay(g, 8); if (rng.chance(0.35)) { a.score += 2; return '반신반의하며 마셨는데, 그날 밤 땀을 쏟고 열이 내렸다. 약장수는 이미 떠난 뒤였다.'; } a.score -= 1; return '마시고 나서 속이 뒤집혔다. 병에 남은 건 단물에 쓴 풀을 탄 것이었다.'; }
        if (key === 'ask') { if (check(rng, st(g, 'int'), 45)) { gainStat(g, 'int', 0.5); return '몇 마디 묻자 약장수 말이 꼬였다. 단물에 쓴 풀을 탄 거라는 걸 알아채고 돌려보냈다.'; } return '약장수 말이 너무 그럴듯해서 오히려 무서워졌다. 사지는 않았다.'; }
        return '고개를 젓자 약장수는 다음 집으로 갔다. 그 집 문이 열리는 소리가 들렸다.';
      },
    },
  ],
  outcome(g, rng, a) {
    const inj = g.player.injuries.find((x) => x.name === a.flags.ill);
    const sc = a.score + (a.flags.doc ? 1 : 0) - (a.flags.push ? 1 : 0);
    if (sc >= 3) { if (inj) inj.months = 0; stress(g, -10); return { end: '털고 일어났다', text: `${J(a.flags.ill, '이/가')} 물러갔다. 처음 문밖에 나섰을 때 햇볕이 그렇게 눈부신 줄 몰랐다. 아프기 전보다 하루가 조금 더 아깝다.` }; }
    if (sc >= 1) { if (inj) inj.months = 1; statDown(g, 'str', 1); return { end: '나았지만 기운이 줄었다', text: `${J(a.flags.ill, '은/는')} 나았다. 다만 예전처럼 무거운 걸 들면 숨이 찬다. 몸이 한 번 꺾였다는 걸 안다.` }; }
    if (inj) inj.months = 2;
    statDown(g, 'str', 2); statDown(g, 'agi', 1); gainStat(g, 'wil', 1);
    (g.player.scars ??= []).push(`${a.flags.ill}의 흔적`);
    note(g, `${J(a.flags.ill, '을/를')} 오래 앓았다. 몸에 흔적이 남았다.`);
    return { end: '오래 앓고 흔적이 남았다', text: `병은 끝내 다 물러가지 않았다. 몇 달 만에 일어났지만 손이 가끔 떨리고 걸음이 느려졌다. 그래도 살아 있다. 그걸로 다시 시작한다.` };
  },
});
// 의원 값: 고장마다, 달마다 조금씩 다르다 (장면을 다시 그려도 같은 값이 나오게 날짜로 정한다)
function rng0(g) { return 8 + ((g.date.year * 7 + g.date.month * 3) % 7); }

/* ================= 이사할 까닭 ================= */
def('move', {
  name: (a) => ({ evict: '방을 빼야 하는 철', flood: '물이 든 철', feud: '고장 사람들과 틀어진 철', call: '먼 데서 부르는 철' })[a.sub] ?? '떠날까 하는 철',
  len: [3, 4],
  weight: (g) => (L(g).home === 'own' ? 0.15 : 0.45) + (calamityAt(g) ? 1.2 : 0),
  begin(g, rng, a) {
    const subs = ['feud', 'call'];
    if (L(g).home === 'rent' || L(g).home === 'inn') subs.push('evict', 'evict');
    if (calamityAt(g)) subs.push('flood', 'flood');
    a.sub = rng.pick(subs);
    a.flags.to = nearPlace(g, rng);
  },
  stakes: (g, a) => [`${placeNm(g)}에 남을지`, a.flags.to ? `${PLACES[a.flags.to].name}의 새 삶` : '떠날 곳'],
  line: (g, a) => [
    '짐을 쌀지 말지, 마음이 하루에도 몇 번씩 오간다.',
    '정든 골목이 갑자기 낯설다. 아니면 처음으로 제대로 보인다.',
    '이달 안에 정해야 한다.',
  ][Math.min(2, a.step)],
  open: {
    title: (g, s, a) => ({ evict: '방을 비우라는 말', flood: '물난리', feud: '등을 돌린 이웃', call: '먼 데서 온 기별' })[a.sub],
    text: (g, s, a) => {
      const to = a.flags.to ? PLACES[a.flags.to].name : '먼 고장';
      return {
        evict: `${L(g).home === 'inn' ? '여관 주인' : '집주인'}이 아들 내외를 들이겠다며 두 달 안에 방을 비우라고 했다. ${placeNm(g)}에 빈방은 드물고 값은 올랐다.`,
        flood: `큰물이 지나갔다. 사는 집 바닥에 진흙이 무릎까지 찼고 벽이 기울었다. 고쳐서 살지, 이참에 ${J(to, '으로/로')} 갈지.`,
        feud: `장터에서 있었던 다툼이 고장 전체의 말이 되었다. 인사를 받아 주지 않는 집이 늘었다. 우물가에서 내 이름이 나오면 말이 끊긴다.`,
        call: `${to}에 사는 먼 친척이 기별을 보냈다. 그쪽에 일손이 모자라 자리를 하나 내줄 수 있다고. 대신 이번 철 안에 와야 한다고.`,
      }[a.sub];
    },
    choices: (g, s, a) => {
      const out = [{ label: a.sub === 'feud' ? '버틴다. 잘못한 게 없다' : '여기 남는다. 어떻게든 버틴다', key: 'stay' }];
      if (a.sub === 'flood') out.push({ label: `집을 고친다 (은화 ${share(g, 0.3, 6)}닢)`, key: 'fix' });
      if (a.sub === 'feud') out.push({ label: '먼저 고개를 숙이고 술을 산다', key: 'mend' });
      if (a.sub === 'evict') out.push({ label: '고장 안에서 다른 방을 알아본다', key: 'room' });
      if (a.flags.to) out.push({ label: `${PLACES[a.flags.to].name}에 갈 채비를 한다`, key: 'go' });
      return out;
    },
    resolve(g, rng, s, key, a) {
      if (key === 'go') { a.flags.go = 1; return '짐을 하나씩 추리기 시작했다. 가져갈 것보다 두고 갈 것이 더 많았다.'; }
      if (key === 'fix') { const n = share(g, 0.3, 6); if (pay(g, n)) { a.score += 2; tired(g, 14); return `은화 ${n}닢으로 나무와 흙을 사서 벽을 다시 세웠다. 손바닥이 다 갈라졌다.`; } return '고칠 돈이 없었다.'; }
      if (key === 'mend') { if (check(rng, st(g, 'cha'), 48)) { a.score += 2; lose(g, 3); deed(g, 'generous', 1, null); return '주점에서 먼저 잔을 돌렸다. 처음엔 어색했는데, 셋째 잔쯤에 누군가 웃었다.'; } stress(g, 8); a.score -= 1; return '술을 샀지만 잔은 비지 않았다. 몇은 자리를 떴다.'; }
      if (key === 'room') { if (check(rng, st(g, 'sen'), 45)) { a.score += 2; return '골목 끝 염색집 위층에 방이 하나 났다. 냄새는 나지만 값은 맞다.'; } a.score -= 1; return '빈방은 다 비쌌다. 몇 집을 돌고 빈손으로 왔다.'; }
      gainStat(g, 'wil', 0.5); a.flags.stay = 1; return '여기서 태어나지 않았어도, 여기서 산 날이 있다. 쉽게 내줄 수 없다.';
    },
  },
  mids: [
    {
      id: 'neigh',
      title: () => '이웃의 말',
      text: (g, s, a) => (a.flags.go ? '떠난다는 말이 퍼지자 이웃 하나가 찾아왔다. 여기 사람들이 모질어도 버리지는 않는다고, 남으라고 했다.' : '이웃 하나가 찾아왔다. 이 고장은 이제 틀렸다고, 자기는 떠날 거라고, 같이 가자고 했다.'),
      choices: () => [{ label: '정한 대로 한다', key: 'firm' }, { label: '이웃을 붙잡는다', key: 'hold' }, { label: '마음이 흔들린다', key: 'sway' }],
      resolve(g, rng, s, key, a) {
        if (key === 'sway') { a.flags.go = a.flags.go ? 0 : 1; return a.flags.go ? '밤새 뒤척이다 떠나기로 마음을 바꿨다.' : '풀던 짐을 다시 묶지 않았다. 남기로 했다.'; }
        if (key === 'hold') { deed(g, 'kind', 1, null); a.score += 1; return '이웃의 손을 잡고 오래 이야기했다. 둘 다 남을지는 모르지만, 혼자는 아니라는 걸 알았다.'; }
        gainStat(g, 'wil', 0.4); return '고개를 끄덕여 주었지만 마음은 바꾸지 않았다.';
      },
    },
    {
      id: 'pack',
      title: () => '짐과 돈',
      text: (g, s, a) => (a.flags.go ? '짐을 꾸리니 수레 한 대로는 모자란다. 길삯도 든다. 무엇을 팔고 무엇을 가져갈까.' : '남기로 하니 돈이 든다. 방을 구하든 벽을 고치든, 사람들 앞에 다시 서든.'),
      choices: (g, s, a) => (a.flags.go
        ? [{ label: '살림을 팔아 길삯을 마련한다', key: 'sell' }, { label: '다 싣고 간다. 걸어서라도', key: 'all' }, { label: '마지막으로 고장을 한 바퀴 돈다', key: 'walk' }]
        : [{ label: '일을 두 배로 한다', key: 'work' }, { label: '빚을 낸다', key: 'debt' }, { label: '덜 먹고 덜 쓴다', key: 'tight' }]),
      resolve(g, rng, s, key, a) {
        if (key === 'sell') { const n = earn(g, rng.int(6, 12)); return `솥과 의자, 겨울 이불 하나를 팔았다. 은화 ${n}닢. 가벼워진 수레가 이상하게 서글펐다.`; }
        if (key === 'all') { tired(g, 10); return '하나도 버리지 못했다. 수레가 삐걱거린다.'; }
        if (key === 'walk') { stress(g, -8); gainStat(g, 'sen', 0.4); return '어릴 적 뛰놀던 개울, 처음 일한 집, 자주 가던 주점 앞을 지났다. 다 그대로였다. 나만 떠난다.'; }
        if (key === 'work') { const n = earn(g, Math.round(rng.int(4, 8) * wageOf(g))); tired(g, 18); a.score += 1; return `밤일까지 맡았다. 은화 ${n}닢. 몸은 축났지만 버틸 밑천이 생겼다.`; }
        if (key === 'debt') { earn(g, 12); a.flags.debt = 12; a.score += 1; return '은화 열두 닢을 빌렸다. 갚을 날이 벌써 무겁다.'; }
        stress(g, 6); a.score += 1; return '하루 한 끼를 줄였다. 배가 고프니 오히려 정신이 들었다.';
      },
    },
  ],
  outcome(g, rng, a) {
    if (a.flags.debt) lose(g, a.flags.debt);
    if (a.flags.go && a.flags.to) {
      a.flags.travelTo = a.flags.to;
      return { end: `${J(PLACES[a.flags.to].name, '으로/로')} 떠나기로 했다`, text: `${J(placeNm(g), '을/를')} 떠나기로 했다. 갈 곳은 ${PLACES[a.flags.to].name}. 마지막 밤, 창밖 불빛을 오래 보았다. 이제 길을 고르면 된다.` };
    }
    if (a.score >= 2) { gainStat(g, 'wil', 0.6); if (a.sub === 'feud') deed(g, 'loyal', 1, `${J(placeNm(g), '을/를')} 끝내 떠나지 않은 사람이 있다더라`); return { end: '남아서 버텼다', text: `고비를 넘기고 ${placeNm(g)}에 남았다. 사람들이 나를 보는 눈이 조금 달라졌다. 쉽게 떠나지 않는 사람이라는 눈이다.` }; }
    stress(g, 10);
    if (a.sub === 'evict' && (L(g).home === 'rent' || L(g).home === 'inn')) { const n = lose(g, share(g, 0.2, 4, 40)); return { end: '웃돈을 얹고 방을 지켰다', text: `방을 비우는 날까지 새 방을 구하지 못했다. 결국 집주인에게 은화 ${n}닢을 웃돈으로 얹어 주고 몇 해를 더 살기로 했다. 속이 쓰리다.` }; }
    return { end: '남았지만 상처가 남았다', text: `남기는 남았다. 다만 ${J(placeNm(g), '이/가')} 예전 같지 않다. 웃으며 지나던 길을 고개 숙이고 지난다.` };
  },
});

/* ================= 집안 큰일 ================= */
function famSubs(g) {
  const out = [];
  const small = kidsOf(g).filter((k) => ageOf(k) < 14);
  const grownKid = kidsOf(g).filter((k) => ageOf(k) >= 17 && ageOf(k) <= 30 && !k.spouseId);
  const par = parentsOf(g);
  if (small.length) out.push(['kidsick', small[0]]);
  if (grownKid.length) out.push(['wed', grownKid[0]]);
  // 부모님 빚은 한 삶에 자주 오지 않게 (지난 열 해 안에 있었으면 빼기)
  if (par.length && !(g.arc?.past ?? []).some((x) => x.sub === 'debt' && g.date.year - x.y < 10)) out.push(['debt', par[0]]);
  if (spouseOf(g)) out.push(['rift', spouseOf(g)]);
  return out;
}
def('family', {
  name: (a) => ({ kidsick: `${J(a.flags.who ?? '아이', '이/가')} 앓은 철`, wed: `${a.flags.who ?? '자식'}의 혼사`, debt: '집안 빚', rift: '부부가 크게 다툰 철' })[a.sub] ?? '집안 큰일',
  len: [3, 4],
  weight: (g) => (famSubs(g).length ? 1.6 : 0),
  begin(g, rng, a) {
    const [sub, p] = rng.pick(famSubs(g));
    a.sub = sub; a.flags.pid = p.id; a.flags.who = p.name;
  },
  stakes: (g, a) => ({ kidsick: [`${a.flags.who}의 몸`, '약값'], wed: [`${a.flags.who}의 앞날`, '혼사 치를 돈'], debt: ['부모님 집', '모아 둔 돈'], rift: ['한 지붕 아래의 마음', '아이들 눈'] })[a.sub] ?? [],
  line: (g, a) => ({
    kidsick: ['밤마다 아이 숨소리를 세며 잠든다.', '열이 오르내린다. 아이가 웃으면 그날은 산다.', '조금씩 죽을 넘긴다. 아직 마음을 놓을 수 없다.'],
    wed: ['혼담이 오간다. 집 안이 들떠 있다.', '돈 셈과 체면 셈이 따로 논다.', '날이 다가온다.'],
    debt: ['빚쟁이가 다녀간 뒤로 부모님 얼굴이 어둡다.', '장부를 몇 번이고 다시 셈한다.', '이달이 넘기는 날이다.'],
    rift: ['같은 밥상에서 말이 없다.', '아이들이 눈치를 본다.', '한쪽이 먼저 손을 내밀어야 한다.'],
  })[a.sub]?.[Math.min(2, a.step)] ?? '집안이 무겁다.',
  open: {
    title: (g, s, a) => ({ kidsick: `${a.flags.who}의 열`, wed: `${a.flags.who}의 혼담`, debt: '부모님의 빚', rift: '깨진 그릇' })[a.sub],
    text: (g, s, a) => {
      const w = a.flags.who;
      return {
        kidsick: `${J(w, '이/가')} 사흘째 열이 내리지 않는다. 밤에 헛소리를 하고 물도 잘 넘기지 못한다. 동네 아이 하나가 같은 병으로 크게 앓았다는 말이 들린다.`,
        wed: `${w}에게 혼담이 들어왔다. 상대 집안은 번듯한데 예물과 잔치를 크게 바란다. ${J(w, '은/는')} 싫지 않은 눈치다.`,
        debt: `${J(w, '이/가')} 남몰래 빚을 지고 있었다. 은화 ${share(g, 0.5, 10)}닢을 이번 철 안에 갚지 못하면 집을 넘겨야 한다고 한다.`,
        rift: `${J(w, '과/와')} 크게 다퉜다. 시작은 사소한 돈 셈이었는데, 쌓인 말들이 한꺼번에 터졌다. 그릇 하나가 깨졌다.`,
      }[a.sub];
    },
    choices: (g, s, a) => {
      const big = share(g, a.sub === 'debt' ? 0.5 : 0.35, 6);
      if (a.sub === 'kidsick') return [{ label: '밤낮으로 곁을 지킨다', key: 'watch' }, { label: `이름난 의원을 모셔 온다 (은화 ${big}닢)`, key: 'doc' }, { label: '약초를 구하러 산에 오른다', key: 'herb' }, { label: '하던 일을 계속한다. 약값을 벌어야 한다', key: 'work' }];
      if (a.sub === 'wed') return [{ label: '형편대로 수수하게 하자고 한다', key: 'plain' }, { label: `크게 치러 준다 (은화 ${big}닢)`, key: 'big' }, { label: '이 혼사는 안 된다고 한다', key: 'no' }];
      if (a.sub === 'debt') return [{ label: '반만 보탠다', key: 'half' }, { label: `다 갚아 드린다 (은화 ${big}닢)`, key: 'all' }, { label: '같이 빚쟁이를 만나러 간다 (매력)', key: 'talk' }, { label: '못 본 척한다', key: 'no' }];
      return [{ label: '먼저 사과한다', key: 'sorry' }, { label: '내 말이 맞다고 버틴다', key: 'firm' }, { label: '며칠 집을 나가 있는다', key: 'away' }];
    },
    resolve(g, rng, s, key, a) {
      const p = byPid(g, a.flags.pid), big = share(g, a.sub === 'debt' ? 0.5 : 0.35, 6);
      if (a.sub === 'kidsick') {
        if (key === 'doc') { if (pay(g, big)) { a.score += 2; fond(p, 4); return `은화 ${big}닢을 들여 이름난 의원을 모셔 왔다. 의원은 아이 가슴에 귀를 대고 오래 들었다. 쉬운 병은 아니라고 했다.`; } return '모셔 올 돈이 없었다. 문 앞에서 돌아섰다.'; }
        if (key === 'watch') { tired(g, 18); fond(p, 8); a.score += 1; a.flags.watched = 1; return '일을 놓고 곁에 앉았다. 작은 손이 내 손가락을 꼭 쥐었다 놓았다 했다.'; }
        if (key === 'herb') { tired(g, 12); if (check(rng, (g.player.skills?.herbs ?? 0) + st(g, 'sen') / 2, 42)) { a.score += 2; return '이틀을 헤맨 끝에 바위틈에서 열내림 풀을 찾았다. 달여 먹이니 땀을 흘렸다.'; } return '산을 헤맸지만 찾던 풀은 없었다. 무릎만 깨졌다.'; }
        const n = earn(g, Math.round(rng.int(4, 7) * wageOf(g))); fond(p, -3); return `약값을 벌러 나갔다. 은화 ${n}닢. 일하는 내내 아이 얼굴이 떠올랐다.`;
      }
      if (a.sub === 'wed') {
        if (key === 'big') { if (pay(g, big)) { a.score += 2; fond(p, 10); deed(g, 'generous', 1, null); a.flags.big = 1; return `은화 ${big}닢을 털어 예물을 마련했다. ${J(a.flags.who, '이/가')} 눈시울을 붉혔다.`; } return '그만한 돈이 없었다.'; }
        if (key === 'plain') { if (check(rng, st(g, 'cha'), 45)) { a.score += 1; fond(p, 2); return '상대 집안을 찾아가 형편을 털어놓았다. 의외로 고개를 끄덕였다.'; } fond(p, -4); a.score -= 1; return '상대 집안 얼굴이 굳었다. 혼담이 흔들린다.'; }
        fond(p, -12); a.flags.no = 1; return `안 된다고 했다. ${J(a.flags.who, '은/는')} 문을 닫고 들어가 나오지 않았다.`;
      }
      if (a.sub === 'debt') {
        if (key === 'all') { if (pay(g, big)) { a.score += 2; fond(p, 12); deed(g, 'loyal', 1, '부모 빚을 대신 갚은 자식이 있다더라'); return `은화 ${big}닢을 내놓았다. 부모님은 받지 않으려 했다. 억지로 쥐여 드렸다.`; } return '갚을 돈이 없었다.'; }
        if (key === 'half') { const n = Math.round(big / 2); if (pay(g, n)) { a.score += 1; fond(p, 5); return `은화 ${n}닢을 보탰다. 나머지는 같이 궁리하기로 했다.`; } return '보탤 돈도 없었다.'; }
        if (key === 'talk') { if (check(rng, st(g, 'cha'), 50)) { a.score += 2; fond(p, 6); return '빚쟁이와 마주 앉아 반나절을 이야기했다. 갚을 날을 한 해 늦추고 이자를 깎았다.'; } stress(g, 8); return '빚쟁이는 웃기만 했다. 문서에 찍힌 도장은 바뀌지 않는다.'; }
        fond(p, -10); a.flags.no = 1; stress(g, 6); return '모른 척했다. 내 살림도 빠듯하다고 스스로에게 말했다. 그 말이 오래 귀에 남았다.';
      }
      if (key === 'sorry') { fond(p, 8); a.score += 2; stress(g, -6); return '먼저 고개를 숙였다. 한참 뒤에 등 뒤에서 나도 미안하다는 말이 들렸다.'; }
      if (key === 'firm') { fond(p, -8); stress(g, 8); return '물러서지 않았다. 집 안이 얼음장 같다.'; }
      fond(p, -4); a.flags.away = 1; return '며칠 동무 집에서 잤다. 집에 돌아가는 길이 생각보다 멀었다.';
    },
  },
  mids: [
    {
      id: 'other',
      title: () => '다른 식구의 마음',
      text: (g, s, a) => { const o = [spouseOf(g), ...parentsOf(g), ...kidsOf(g)].find((x) => x && x.id !== a.flags.pid); return o ? `${J(o.name, '이/가')} 조용히 말했다. 요즘 집에 나밖에 없는 사람 같다고. 자기도 식구라고.` : '혼자 짊어지고 있다는 생각이 든다. 누구에게라도 털어놓고 싶다.'; },
      choices: (g, s, a) => { const o = [spouseOf(g), ...parentsOf(g), ...kidsOf(g)].find((x) => x && x.id !== a.flags.pid); return o ? [{ label: '미안하다고 하고 같이 짐을 나눈다', key: 'share', pid: o.id }, { label: '지금은 이 일이 먼저라고 한다', key: 'first', pid: o.id }] : [{ label: '동무를 찾아간다', key: 'friend' }, { label: '혼자 삭인다', key: 'alone' }]; },
      resolve(g, rng, s, key, a) {
        const o = byPid(g, s.choices[0]?.pid);
        if (key === 'share') { fond(o, 6); a.score += 1; stress(g, -6); return '짐을 반으로 나누니 생각보다 가벼웠다. 진작 그럴 걸 그랬다.'; }
        if (key === 'first') { fond(o, -6); return '고개를 끄덕였지만, 그 눈에서 무언가 식는 게 보였다.'; }
        if (key === 'friend') { const f = friendOf(g); fond(f, 3); stress(g, -8); return f ? `${J(f.name, '은/는')} 말없이 술을 따라 주었다. 그거면 됐다.` : '주점 주인이 말을 받아 주었다. 아는 사이도 아닌데 고마웠다.'; }
        stress(g, 6); return '혼자 삭였다. 밤이 길었다.';
      },
    },
    {
      id: 'turn',
      title: (g, s, a) => ({ kidsick: '고비의 밤', wed: '잔칫날을 앞두고', debt: '빚쟁이의 두 번째 걸음', rift: '아이의 물음' })[a.sub],
      text: (g, s, a) => ({
        kidsick: `의원이 오늘 밤이 고비라고 했다. ${J(a.flags.who, '은/는')} 숨이 가쁘다. 촛불 하나를 켜 두었다.`,
        wed: '잔칫날이 다가오는데 상대 집안에서 예물을 더 바란다는 기별이 왔다. 들어주면 살림이 휘청인다.',
        debt: '빚쟁이가 다시 왔다. 이번엔 장정 둘을 데리고. 부모님 집 문간에 서서 날짜를 손가락으로 센다.',
        rift: '아이가 물었다. 우리 집은 이제 둘로 나뉘는 거냐고.',
      })[a.sub],
      choices: (g, s, a) => ({
        kidsick: [{ label: '밤새 손을 잡고 노래를 불러 준다', key: 'sing' }, { label: '사원에 달려가 빈다', key: 'pray' }, { label: '의원 곁에서 무엇이든 거든다', key: 'help' }],
        wed: [{ label: '들어준다', key: 'yes' }, { label: '이만하면 됐다고 선을 긋는다', key: 'line' }, { label: '혼사를 미루자고 한다', key: 'wait' }],
        debt: [{ label: '장정들 앞을 막아선다 (힘·의지)', key: 'stand' }, { label: '가진 걸 다 내놓는다', key: 'give' }, { label: '영주 관아에 호소한다', key: 'law' }],
        rift: [{ label: '아니라고, 그럴 일 없다고 안아 준다', key: 'hug' }, { label: '솔직하게 모르겠다고 한다', key: 'true' }],
      })[a.sub],
      resolve(g, rng, s, key, a) {
        const p = byPid(g, a.flags.pid);
        switch (key) {
          case 'sing': fond(p, 6); a.score += 1; tired(g, 10); return '아는 노래를 다 불렀다. 새벽 무렵 숨이 고르게 바뀌었다.';
          case 'pray': lose(g, 3); a.score += 1; return '사원 계단에 이마를 대고 빌었다. 무엇을 약속했는지는 나만 안다.';
          case 'help': a.score += 2; tired(g, 12); return '의원이 시키는 대로 물을 끓이고 수건을 짰다. 새벽에 의원이 처음으로 고개를 끄덕였다.';
          case 'yes': { const n = share(g, 0.25, 5); pay(g, n); a.score += 1; fond(p, 4); return `은화 ${n}닢을 더 보냈다. 살림이 휘청였지만 ${J(a.flags.who, '이/가')} 웃었다.`; }
          case 'line': if (check(rng, st(g, 'cha'), 50)) { a.score += 1; return '이만하면 됐다고 말하자 상대 집안도 물러섰다. 체면보다 사람이 먼저라는 말이 통했다.'; } a.score -= 1; fond(p, -4); return '말이 통하지 않았다. 혼담에 금이 갔다.';
          case 'wait': fond(p, -6); return '미루자고 했다. 미룬 혼사가 다시 오는 일은 드물다.';
          case 'stand': if (check(rng, (st(g, 'str') + st(g, 'wil')) / 2, 52)) { a.score += 2; deed(g, 'brave', 1, null); return '문간을 막아섰다. 한참 노려보던 장정들이 물러갔다. 빚은 그대로지만 집은 지켰다.'; } g.player.injuries.push({ name: '멍든 어깨', months: 1 }); a.score -= 1; return '밀치락달치락하다 넘어졌다. 어깨에 멍이 들었다.';
          case 'give': { const n = lose(g, Math.round(g.player.money * 0.5)); a.score += 2; fond(p, 8); return `은화 ${n}닢을 내놓았다. 빚쟁이는 장부에 줄을 그었다.`; }
          case 'law': if (check(rng, st(g, 'int'), 50)) { a.score += 2; return '관아 서기가 문서를 들여다보더니 이자가 법보다 높다고 했다. 빚이 절반으로 줄었다.'; } stress(g, 6); return '관아는 빚 문서 편을 들었다.';
          case 'hug': fond(p, 3); a.score += 1; for (const k of kidsOf(g)) fond(k, 4); return '아이를 안았다. 그 말이 거짓말이 되지 않게 해야 한다.';
          default: for (const k of kidsOf(g)) fond(k, -2); a.score -= 1; return '모르겠다고 했다. 아이는 고개를 끄덕였다. 다 안다는 얼굴이었다.';
        }
      },
    },
  ],
  outcome(g, rng, a) {
    const p = byPid(g, a.flags.pid), w = a.flags.who;
    if (a.sub === 'kidsick') {
      if (a.score >= 2) { fond(p, 6); return { end: `${J(w, '이/가')} 일어났다`, text: `${J(w, '이/가')} 다시 마당을 뛰어다닌다. 그 소리를 듣는데 다리에 힘이 풀렸다. 몇 달 동안 쓴 돈과 잠은 하나도 아깝지 않다.` }; }
      if (p) p.weak = 1;
      return { end: `${J(w, '이/가')} 오래 앓았다`, text: `${J(w, '은/는')} 살았다. 다만 또래보다 숨이 짧고 자주 앓는다. 아이가 기침할 때마다 그 겨울이 떠오른다.` };
    }
    if (a.sub === 'wed') {
      if (a.flags.no || a.score < 1) { fond(p, -4); return { end: '혼사가 깨졌다', text: `혼담은 없던 일이 되었다. ${J(w, '은/는')} 한동안 말이 없었다. 잘한 건지 아직 모르겠다.` }; }
      chron(g, `${g.player.name}의 자식 ${w}, 혼례를 올리다.`);
      return { end: '혼례를 치렀다', text: `${J(w, '이/가')} 혼례를 올렸다. ${a.flags.big ? '고장 사람들이 오래 이야기할 잔치였다.' : '수수했지만 웃음이 많은 잔치였다.'} 잔칫상을 치우며 내 혼례 날이 생각났다.` };
    }
    if (a.sub === 'debt') {
      if (a.flags.no) { fond(p, -6); return { end: '부모님 빚을 외면했다', text: '부모님은 집을 넘기고 작은 방으로 옮겼다. 원망하는 말은 한마디도 없었다. 그래서 더 아팠다.' }; }
      if (a.score >= 2) return { end: '집을 지켰다', text: '빚은 정리되었다. 부모님 집 처마 밑 제비집도 그대로다. 그 대신 내 돈 단지는 한참 가벼워졌다.' };
      return { end: '반쯤 지켰다', text: '집은 지켰지만 빚은 아직 남았다. 해마다 조금씩 갚아 나가야 한다.' };
    }
    if (a.score >= 2) { fond(p, 6); return { end: '다시 한 지붕 아래', text: '어느 저녁, 아무 일 없었던 것처럼 밥을 같이 먹었다. 그 일은 다시 꺼내지 않는다. 그래도 서로를 조금 더 조심스럽게 대한다.' }; }
    fond(p, -6);
    return { end: '금 간 채로 산다', text: '싸움은 끝났지만 금은 남았다. 같은 지붕 아래에서 각자의 방을 산다. 아이들이 그걸 안다.' };
  },
});

/* ================= 전쟁의 손 ================= */
def('war', {
  name: (a) => ({ levy: '징집 명부에 오른 철', billet: '군대가 묵어 간 철', seize: '곡식을 빼앗긴 철' })[a.sub] ?? '전쟁의 손',
  len: [3, 5],
  weight: (g) => (atWar(g) ? 2.6 : 0.35),
  begin(g, rng, a) {
    a.sub = rng.pick(playerAge(g) <= 45 ? ['levy', 'levy', 'billet', 'seize'] : ['billet', 'seize']);
  },
  stakes: (g, a) => (a.flags.went ? ['살아서 돌아올지', '집에 남은 사람들'] : a.sub === 'levy' ? ['명부의 내 이름', '숨으면 치를 값'] : ['곳간의 곡식', '식구들의 안전']),
  line: (g, a) => (a.flags.went
    ? ['진흙 속에서 잔다. 집 생각을 하면 더 춥다.', '북소리에 잠을 깬다. 오늘은 무슨 일이 있을까.', '돌아갈 날을 손가락으로 센다.', '같이 온 사람 하나가 돌아가지 못하게 되었다.'][Math.min(3, a.step)]
    : ['길에 병사들 발소리가 끊이지 않는다.', '곳간 문을 몇 번이고 확인한다.', '병사들이 떠날 날만 기다린다.', '전쟁 소식에 귀를 막고 싶다.'][Math.min(3, a.step)]),
  open: {
    title: (g, s, a) => ({ levy: '징집 명부', billet: '들이닥친 병사들', seize: '징발' })[a.sub],
    text: (g, s, a) => ({
      levy: `영주의 관리가 광장에 명부를 붙였다. ${atWar(g) ? '전선에 보낼' : '국경 성채를 보수할'} 장정의 이름이다. 내 이름이 셋째 줄에 있다. 석 달이다.`,
      billet: '병사 한 무리가 고장에 들어와 집집마다 나눠 묵는다. 우리 집에도 넷이 들었다. 대장은 밥과 잠자리를 내라고 했다.',
      seize: '군량을 걷는 관리가 왔다. 곳간의 곡식 절반을 내라고 한다. 내지 않으면 장부에 반역이라고 적힌다.',
    })[a.sub],
    choices: (g, s, a) => {
      const sub = share(g, 0.4, 10);
      if (a.sub === 'levy') {
        const out = [{ label: '명부를 따른다', key: 'go' }];
        if (means(g) >= sub) out.push({ label: `대신 갈 사람을 산다 (은화 ${sub}닢)`, key: 'buy' });
        out.push({ label: '산으로 숨는다 (감각)', key: 'hide' }, { label: '관리에게 사정한다 (매력)', key: 'plead' });
        return out;
      }
      if (a.sub === 'billet') return [{ label: '군말 없이 대접한다', key: 'host' }, { label: '식구들을 친척 집에 보낸다', key: 'send' }, { label: '대장에게 규율을 지켜 달라고 따진다', key: 'demand' }];
      return [{ label: '내라는 대로 낸다', key: 'give' }, { label: '반을 숨기고 나머지만 낸다 (감각)', key: 'hide' }, { label: '관리에게 뒷돈을 쥐여 준다 (은화 6닢)', key: 'bribe' }];
    },
    resolve(g, rng, s, key, a) {
      const sub = share(g, 0.4, 10);
      switch (key) {
        case 'go': a.flags.went = 1; tired(g, 10); deed(g, 'loyal', 1, null); return '보따리 하나를 메고 광장에 섰다. 같은 골목 사내들이 다 거기 있었다. 아무도 말이 없었다.';
        case 'buy': pay(g, sub); stress(g, 6); return `은화 ${sub}닢을 주고 대신 갈 사람을 샀다. 열일곱 살 난 떠돌이였다. 그 아이 얼굴이 오래 남을 것 같다.`;
        case 'hide': if (check(rng, st(g, 'sen'), 50)) { a.score += 1; a.flags.hid = 1; return '밤에 산으로 올라 숯막에 숨었다. 관리들이 두 번 마을을 뒤지고 돌아갔다.'; } a.flags.went = 1; lose(g, 6); deed(g, 'loyal', -1, null); return '숨은 지 사흘 만에 붙잡혔다. 벌금을 물고 끌려가듯 행렬에 섰다.';
        case 'plead': if (check(rng, st(g, 'cha'), 55)) { a.score += 1; return '식구들 사정을 늘어놓자 관리가 명부의 내 이름에 줄을 그었다. 대신 누군가의 이름이 들어갔을 것이다.'; } a.flags.went = 1; return '관리는 다들 사정이 있다며 고개를 저었다.';
        case 'host': lose(g, rng.int(3, 6)); a.score += 1; return '없는 살림에 밥을 지었다. 병사 하나가 고향 이야기를 하다 울었다. 그들도 끌려온 사람들이었다.';
        case 'send': a.flags.sent = 1; a.score += 1; stress(g, 4); return '식구들을 이웃 고장 친척 집에 보냈다. 빈집에 병사들과 남았다.';
        case 'demand': if (check(rng, (st(g, 'cha') + st(g, 'wil')) / 2, 50)) { a.score += 2; deed(g, 'brave', 1, null); return '대장 앞에 서서 따졌다. 대장은 한참 노려보더니 부하들을 불러 세웠다. 그 뒤로 행패는 없었다.'; } g.player.injuries.push({ name: '맞은 얼굴', months: 1 }); a.score -= 1; return '따지다 뺨을 맞았다. 병사들이 웃었다.';
        case 'give': lose(g, share(g, 0.2, 3)); a.score += 1; return '곳간 절반을 내주었다. 겨울이 걱정이다.';
        case 'bribe': if (pay(g, 6)) { a.score += 1; return '관리 소매에 은화를 넣었다. 장부에는 곳간이 반만 찼다고 적혔다.'; } return '줄 돈이 없었다.';
        default: if (check(rng, st(g, 'sen'), 50)) { a.score += 2; return '곡식 절반을 마루 밑에 숨겼다. 관리는 눈치채지 못했다.'; } lose(g, share(g, 0.3, 4)); deed(g, 'honest', -1, null); return '숨긴 곡식이 들켰다. 전부 빼앗기고 벌금까지 물었다.';
      }
    },
  },
  mids: [
    {
      id: 'front',
      need: (g, a) => !!a.flags.went,
      title: (g) => (atWar(g) ? '보급 행렬' : '성벽 보수'),
      text: () => '수레를 끌고 진흙길을 걷던 중, 숲 쪽에서 화살이 날아왔다. 앞 수레 말이 쓰러지고 사람들이 흩어진다.',
      choices: () => [{ label: '수레 밑에 엎드린다', key: 'down' }, { label: '다친 사람을 끌어낸다 (힘)', key: 'save' }, { label: '숲으로 달려든다 (용기)', key: 'charge' }],
      resolve(g, rng, s, key, a) {
        if (key === 'down') { a.score += 1; return '수레 밑에 엎드려 숨을 죽였다. 화살 소리가 그칠 때까지 얼마나 걸렸는지 모른다.'; }
        if (key === 'save') { if (check(rng, st(g, 'str'), 48)) { a.score += 2; deed(g, 'brave', 1, '보급 행렬에서 다친 사람을 끌어낸 사람이 있다더라'); return '쓰러진 사람의 팔을 잡고 수레 뒤로 끌었다. 나중에 그 사람이 내 이름을 물었다.'; } g.player.injuries.push({ name: '화살이 스친 팔', months: 2 }); return '끌어내다 팔에 화살이 스쳤다. 그래도 사람은 살았다.'; }
        if (check(rng, (st(g, 'str') + st(g, 'agi')) / 2, 58)) { a.score += 2; gainStat(g, 'wil', 0.8); return '소리를 지르며 숲으로 달려들었다. 매복한 놈들은 몇 안 되었고, 놀라 달아났다.'; }
        g.player.injuries.push({ name: '베인 옆구리', months: 3 }); a.score -= 1; return '숲에 들어서자마자 칼에 옆구리를 베였다. 동료들이 끌고 나왔다.';
      },
    },
    {
      id: 'camp',
      need: (g, a) => !!a.flags.went,
      title: () => '진영의 밤',
      text: () => '진영에 병이 돈다. 옆 자리 사내가 밤새 기침을 했다. 탈영하는 사람도 있다는 말이 돈다.',
      choices: () => [{ label: '끝까지 버틴다', key: 'stay' }, { label: '탈영하는 무리에 낀다', key: 'desert' }, { label: '앓는 사람을 돌본다', key: 'nurse' }],
      resolve(g, rng, s, key, a) {
        if (key === 'desert') { if (rng.chance(0.55)) { a.flags.deserted = 1; a.flags.went = 0; deed(g, 'loyal', -2, '징집에서 도망쳐 온 사람이 있다더라'); return '그믐밤에 울타리를 넘었다. 사흘을 걸어 고향 언덕이 보였다. 이제 숨어 살아야 한다.'; } lose(g, 6); stress(g, 10); return '울타리 앞에서 붙잡혔다. 매를 맞고 품삯을 빼앗겼다.'; }
        if (key === 'nurse') { deed(g, 'kind', 1, null); a.score += 1; if (rng.chance(0.25)) g.player.injuries.push({ name: '진영에서 옮은 기침', months: 2 }); return '앓는 사람에게 물을 떠다 주었다. 그 사람은 고향에 전해 달라며 이름 하나를 일러 주었다.'; }
        gainStat(g, 'wil', 0.6); a.score += 1; return '이를 악물고 버텼다. 하루하루가 지나간다.';
      },
    },
    {
      id: 'home',
      need: (g, a) => !a.flags.went,
      title: () => '병사들의 행패',
      text: () => '술에 취한 병사들이 골목에서 행패를 부린다. 이웃집 딸이 겁에 질려 문을 걸어 잠갔다.',
      choices: () => [{ label: '나서서 막는다 (힘·의지)', key: 'stop' }, { label: '대장을 부르러 간다', key: 'call' }, { label: '문을 닫고 모른 척한다', key: 'shut' }],
      resolve(g, rng, s, key, a) {
        if (key === 'stop') { if (check(rng, (st(g, 'str') + st(g, 'wil')) / 2, 52)) { a.score += 2; deed(g, 'brave', 2, '술 취한 병사들을 막아선 사람이 있다더라'); return '골목 가운데 서서 길을 막았다. 병사들이 욕을 하고 돌아갔다. 이웃들이 하나둘 문을 열었다.'; } g.player.injuries.push({ name: '얻어맞은 갈비뼈', months: 2 }); a.score += 1; deed(g, 'brave', 1, null); return '막아서다 몰매를 맞았다. 그래도 병사들은 그 집 문 앞을 지나쳐 갔다.'; }
        if (key === 'call') { if (rng.chance(0.6)) { a.score += 1; return '대장이 와서 병사들을 끌고 갔다. 다음 날 아침 그중 하나가 매를 맞았다.'; } return '대장은 오지 않았다. 행패는 밤늦게까지 이어졌다.'; }
        deed(g, 'kind', -1, null); stress(g, 8); return '문을 닫았다. 밤새 들려오는 소리를 이불로 막았다.';
      },
    },
  ],
  outcome(g, rng, a) {
    if (a.flags.deserted) { stress(g, 8); return { end: '도망쳐 왔다', text: '살아서 돌아왔지만 떳떳하지 않다. 관리가 지나가면 몸을 숨긴다. 같이 갔던 사람들이 돌아오는 날이 두렵다.' }; }
    if (a.flags.went) {
      const n = earn(g, rng.int(6, 12)); gainStat(g, 'str', 0.8); gainStat(g, 'wil', 0.8);
      if (a.score >= 2) { L(g).renown += 1; chron(g, `${g.player.name}, 징집되어 석 달을 치르고 돌아오다.`); }
      return { end: '살아서 돌아왔다', text: `석 달 만에 고향 언덕을 넘었다. 품삯이라며 은화 ${n}닢을 받았다. 식구들이 문 앞에 나와 있었다. 돌아오지 못한 이름들을 하나씩 떠올리며 대문을 들어섰다.` };
    }
    if (a.score >= 2) return { end: '집과 식구를 지켰다', text: '병사들이 떠났다. 곳간은 비었지만 사람은 다 있다. 다음 전쟁이 오기 전에 다시 채우면 된다.' };
    stress(g, 8);
    return { end: '전쟁이 할퀴고 갔다', text: '병사들이 지나간 자리에 남은 건 빈 곳간과 깨진 울타리다. 고칠 것이 많다. 그래도 사람은 산다.' };
  },
});
