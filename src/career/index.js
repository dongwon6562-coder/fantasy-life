// 일의 이어짐 (56단계 도우미4): 가업 잇기와 '내 일' 카드 정보.
//  - 가업: 집안 어른의 일(농사·가게·대장간 등)이 일자리 목록에 있으면, 열여섯이 넘어 집에 사는 동안 그 일을 이어받을 수 있다.
//    한 번 거절하면 두 해 뒤에 다시 묻는다(스물다섯까지). 일자리 구하기 목록에도 '가업'으로 맨 위에 보인다.
//  - jobInfo(g): 화면(도우미1) '내 일' 카드.
import { HOOKS } from '../hooks.js';
import { L, defineScene, queueScene, sceneQueued, traveling, stress, note, SCENES } from '../adventure/core.js';
import { me, playerAge, byId, gainStat } from '../game.js';
import { J } from '../narrative/text.js';
import { FAMILIES } from '../data.js';
import { PLACES } from '../places.js';
import { WORK, jobDef, jobRank, jobTitle, takeJob } from '../jobs.js';
import { isJailed } from '../crime.js';
import { isSite } from '../frontier/state.js';

const mi = (g) => g.date.year * 12 + g.date.month;
const C = (g) => (g.career ??= { home: null, famJob: null, askedAt: -99, said: null });

/** 집안 어른의 일 가운데 내가 이어받을 수 있는 일 id (없으면 null) */
export function familyJob(g) {
  const fam = FAMILIES.find((f) => f.id === g.player.familyId);
  const kin = [me(g)?.fatherId, me(g)?.motherId].map((id) => byId(g, id)).filter(Boolean);
  const cands = [...kin.map((p) => p.job), fam?.fatherJob, fam?.motherJob].filter(Boolean);
  for (const pj of cands) {
    const d = WORK[pj] ?? Object.values(WORK).find((w) => w.npcJob === pj);
    if (d && !d.faction && !d.lodging && !d.rankOf && d.id !== 'laborer' && d.id !== 'soldier') return d.id;
  }
  return null;
}
const homePlace = (g) => C(g).home ?? (L(g).home === 'family' ? L(g).place : null);
/** 가업을 이을 수 있는 처지인가 */
export function canInherit(g) {
  const id = familyJob(g), home = homePlace(g);
  if (!id || !home || L(g).place !== home || L(g).job) return null;
  if (traveling(g) || isJailed(g) || g.bondage?.slave || g.over) return null;
  if (WORK[id].req?.(g)) return null;
  return id;
}
export function inherit(g, id) {
  const home = homePlace(g);
  if (home && !WORK[id].places.includes(home)) WORK[id].places.push(home);
  takeJob(g, id, { family: true });
  C(g).said = 'yes';
}

defineScene('cr_family', {
  need: (g) => !!canInherit(g),
  title: () => '가업',
  text: (g) => {
    const d = WORK[canInherit(g)], kin = [me(g)?.fatherId, me(g)?.motherId].map((id) => byId(g, id)).find((p) => p?.alive);
    const who = kin ? kin.name : '집안 어른들';
    return `${J(who, '이/가')} 저녁상을 물리고 나를 불러 앉혔다. ${d.name} 일은 이 집이 대대로 해 온 일이다. 이제 손을 보탤 나이가 되었으니, 이어받을 생각이 있느냐고 묻는다. 지금 정하지 않아도 된다고 했다.`;
  },
  choices: (g) => [
    { label: `${WORK[canInherit(g)].name} 일을 이어받는다`, key: 'yes' },
    { label: '내 길을 따로 찾아보겠다고 한다', key: 'no' },
    { label: '조금 더 생각해 보겠다고 한다', key: 'later' },
  ],
  extra: (g) => ({ stake: ['집안 일', `${WORK[canInherit(g)].name}의 길`] }),
  resolve(g, rng, s, key) {
    const id = canInherit(g), c = C(g);
    c.askedAt = mi(g);
    if (!id) return '그 사이 사정이 바뀌어 이야기는 없던 일이 되었다.';
    if (key === 'yes') {
      inherit(g, id);
      gainStat(g, WORK[id].stat ?? 'wil', 0.4);
      return `고개를 끄덕였다. 다음 날 새벽, 어른들 옆에서 연장을 잡았다. 어릴 때 어깨너머로 본 것들이 손에 먼저 왔다. 이제 "일하러 가기"로 ${WORK[id].name} 일을 할 수 있다.`;
    }
    if (key === 'no') { c.said = 'no'; stress(g, 4); return '내 길을 찾겠다고 했다. 어른들은 한참 말이 없다가, 그래도 집은 늘 여기 있다고 했다.'; }
    c.said = 'later'; return '조금 더 생각해 보겠다고 했다. 어른들은 재촉하지 않았다.';
  },
});

// 달마다: 집에 사는 동안의 고장을 기억하고, 열여섯이 넘어 일이 없으면 가업을 묻는다
HOOKS.afterMonth.push((g) => {
  if (!g?.player || g.over) return;
  const c = C(g), age = playerAge(g);
  if (L(g).home === 'family' && !traveling(g)) c.home = L(g).place;
  // 일자리 구하기 목록에도 가업이 보이게 (집이 있는 고장에서)
  if (age >= 16 && c.home && !c.famJob) { const id = familyJob(g); if (id) { c.famJob = id; if (!WORK[id].places.includes(c.home)) WORK[id].places.push(c.home); } }
  // 개척단을 따라 새 땅에 닿았으면 나눠 받은 밭을 일군다 (그곳엔 다른 일자리가 없다)
  const pl = L(g).place;
  if (age >= 16 && !L(g).job && !traveling(g) && isSite(pl) && g.frontier?.me?.home === pl && WORK.farmer && !isJailed(g) && !g.bondage?.slave) {
    if (!WORK.farmer.places.includes(pl)) WORK.farmer.places.push(pl);
    takeJob(g, 'farmer', { settler: true });
    note(g, `${PLACES[pl]?.name ?? '새 땅'}에서 나눠 받은 밭을 일구기 시작했다.`);
    return;
  }
  if (age < 16 || age > 25 || L(g).job || sceneQueued(g, 'cr_family')) return;
  if (c.said === 'yes' || mi(g) - c.askedAt < (c.said === 'no' ? 36 : 24)) return;
  if (!canInherit(g) || L(g).queue.length >= 2) return;
  c.askedAt = mi(g);
  queueScene(g, 'cr_family', {});
});
HOOKS.heir.push((g) => { g.career = { home: null, famJob: null, askedAt: -99, said: null }; });

/* ---------- 화면: '내 일' 카드 ---------- */
const SKILL_STEP = [30, 55, 80], MONTH_STEP = [12, 36, 84];
/** 지금 일 (없으면 null) */
export function jobInfo(g) {
  const life = L(g), def = jobDef(g);
  if (!def || !life.job) return null;
  const rank = jobRank(g), t = mi(g);
  let next = null;
  if (rank < 3 && !def.rankOf) {
    if (def.skill) next = { rankName: def.ranks[rank + 1], what: '기술', have: Math.floor(g.player.skills?.[def.skill] ?? 0), need: SKILL_STEP[rank] };
    else next = { rankName: def.ranks[rank + 1], what: '달', have: Math.floor(life.job.months ?? 0), need: MONTH_STEP[rank] };
  }
  const pw = PLACES[life.place]?.wage ?? 1;
  return {
    name: def.title ? def.title(g) : def.name,
    rank, rankName: def.ranks[rank] ?? '',
    place: PLACES[life.job.place]?.name ?? '',
    months: Math.floor(life.job.months ?? 0),
    next,
    wage: Array.isArray(def.wage) ? Math.max(1, Math.round((def.wage[rank] ?? def.wage[0]) * pw)) : null,
    paid: life.job.paid && t - life.job.paid.t <= 1 ? life.job.paid.n : 0, // 지난 달 끝에 받은 품삯 (달이 넘어간 뒤 화면이 보여 준다)
    kept: life.job.kept ?? 0,
    family: life.job.family ? def.name : null,
    cut: life.job.cut && t < life.job.cut.until ? true : false,
  };
}

/* ---------- 일을 잃게 하는 장면: 걸린 것과 잃는 것 (화면 꼬리표) ---------- */
// 다른 갈래의 장면은 고치지 않고, 정의에 extra를 덧씌운다. 일이 있을 때만 붙는다.
const JOB_LOSS = {
  arrest: { go: '일자리 (옥에 갇히면)', bribe: '안 통하면 일자리' },
  bounty_hunters: { charge: '지면 일자리', ambush: '지면 일자리', yield: '일자리 (옥살이)' },
  realm_inquisitor: { submit: '잘못 걸리면 일자리', flee: '일자리와 이 나라의 삶' },
  bondage_taken: { fight: '지면 몸과 일자리', pay: '은화 서른 닢, 떼이면 일자리까지', yield: '몸과 일자리, 가진 돈' },
  bondage_debtsold: { go: '몸과 일자리', run: '붙잡히면 몸과 일자리' },
};
export function jobStake(g) {
  const job = L(g).job, t = jobTitle(g);
  if (!job || !t) return null;
  const yrs = Math.floor((job.months ?? 0) / 12);
  return `${t}${yrs ? `, ${yrs}해째` : ''}`;
}
for (const [kind, map] of Object.entries(JOB_LOSS)) {
  const def = SCENES[kind];
  if (!def) continue;
  const prev = def.extra;
  def.extra = (g, s) => {
    const base = prev ? prev(g, s) ?? {} : {};
    const st = jobStake(g);
    if (!st) return base;
    return { ...base, stake: [...(base.stake ?? []), st], loses: (s.choices ?? []).map((c, i) => base.loses?.[i] ?? map[c.key] ?? null) };
  };
}
void note;
