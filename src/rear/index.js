// 자식 키우기, 부모 쪽 (57단계 도우미4)
//  - 아이 가르치기(rear_teach): 내 일·글·검·마법·내가 잘하는 기술 가운데 무엇을 가르칠지 고른다. 가르친 만큼 아이 몫으로 쌓인다(t).
//  - 도제·학원 보내기(rear_appr): 열둘~열넷 아이를 이 고장 장인에게 도제로 맡기거나 학원에 보낸다. 다 배우면 그 일을 잡는다.
//  - 혼처 고르기(rear_match): 다 큰 자식의 짝을 이웃·넉넉한 집·자식이 마음에 둔 사람 가운데서 고르거나 자식 뜻에 맡긴다.
//  - 늙어 일을 넘기기: 물러날 때(elder_retire) 자식에게 넘기면 그 자식이 일을 잡고, 쌓은 달·공이 넘어간다. 내 일을 배운 자식이 곁에 있으면 먼저 묻는다.
//  - 대를 이으면: 내가 가르친 것이 이은 아이의 첫 기술·능력치가 되고, 넘겨받은 일·집안 일은 단계가 이어진다(가업 cr_family와 이음).
// 상태 g.rear { kids: {id: {t:{기술:n}, job:{id,n}, at, appr, school, asked}}, handed, lineJob, matchAt, lastHeir }. 화면 연결점 rearInfo(g).
import { J } from '../narrative/text.js';
import { ACTIONS } from '../actions.js';
import { HOOKS } from '../hooks.js';
import { me, playerAge, gainStat } from '../game.js';
import { makePerson, byId, ageYears } from '../npc.js';
import { JOBS, SKILLS } from '../data.js';
import { L, defineScene, queueScene, sceneQueued, traveling, note, chron, tired, stress, up, gains, SCENES } from '../adventure/core.js';
import { isJailed } from '../crime.js';
import { makeRng } from '../rng.js';
import { PLACES } from '../places.js';
import { WORK, takeJob, jobRank } from '../jobs.js';
import { kinState, myKids, GIFTS } from '../kin/index.js';
import { SKILL_NAME as KIN_NAME } from '../kin/data.js';
import { ACADEMIES } from '../school/index.js';

// 기술 이름: 자식 기르기 쪽 짧은 이름이 있으면 그것, 없으면 기술 목록 이름 (뒤에 붙은 기술도 다 가르칠 수 있게)
const SKILL_NAME = new Proxy({}, { get: (_, k) => KIN_NAME[k] ?? SKILLS.find((x) => x.id === k)?.name, has: (_, k) => !!(KIN_NAME[k] ?? SKILLS.find((x) => x.id === k)) });
const SKILL_IDS = () => SKILLS.map((x) => x.id);
const mi = (g) => g.date.year * 12 + g.date.month;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ownRng = (g, salt = 0) => makeRng({ s: ((g.rngState?.s ?? 57) ^ Math.imul(mi(g) * 41 + salt + 13, 2654435761)) | 0 });
export function rearState(g) {
  g.rear ??= {};
  const r = g.rear;
  r.kids ??= {};
  r.handed ??= null;   // { kid, id, months, merit, at }
  r.lineJob ??= null;  // 지금(마지막) 내 일 { id, months, merit }
  r.matchAt ??= -99;
  r.turn ??= {};
  return r;
}
const R = rearState;
const kr = (g, id) => (R(g).kids[id] ??= { t: {}, job: null, at: -99, appr: null, school: null, asked: false });
const cycle = (g, key, arr) => { const t = R(g).turn; t[key] = ((t[key] ?? -1) + 1) % arr.length; return arr[t[key]]; };
const kidWord = (p) => (p.sex === 'm' ? '아들' : '딸');
const kinRec = (g, id) => kinState(g).kids?.[id] ?? null;
const ready = (g) => playerAge(g) >= 17 && !traveling(g) && !isJailed(g) && !g.over && !g.bondage?.slave;
const SK_STATS = { sword: ['str', 'agi'], magic: ['int', 'wil'], letters: ['int'], farming: ['str', 'wil'], cooking: ['sen'], trade: ['cha'], herbs: ['sen', 'int'], smithing: ['str', 'wil'], sailing: ['agi', 'str'], healing: ['sen', 'int'], music: ['cha', 'sen'], alchemy: ['int', 'sen'], building: ['str', 'sen'], hunting: ['sen', 'agi'], animals: ['sen', 'wil'], fineart: ['sen', 'cha'] };
// 기술이 없는 일은 가까운 기술로 가르친다 (대장간 일 → 대장일)
const JOB_SKILL = { smith: 'smithing', hunter: null, laborer: null };
const workDef = (id) => (id ? WORK[id] ?? Object.values(WORK).find((w) => w.npcJob === id) ?? null : null);
const jobSkillOf = (d) => (d ? d.skill ?? JOB_SKILL[d.id] ?? null : null);
const jobName = (g, d) => (d ? (d.title ? d.title(g) : d.name) : '일');
// 넘겨줄 수 있는 일 (소속·숙소에 묶인 일, 따로 단계를 매기는 일, 일꾼·병사는 빼고)
const passable = (d) => d && !d.faction && !d.lodging && !d.rankOf && d.id !== 'laborer' && d.id !== 'soldier';
const homeKids = (g) => myKids(g).filter((p) => !kinRec(g, p.id)?.left && !kinRec(g, p.id)?.disowned && (p.place ?? 'ern') === (L(g).place ?? 'ern'));

/* ---------- 아이 가르치기 ---------- */
function teachable(g) {
  return homeKids(g).filter((p) => { const a = ageYears(p); return a >= 4 && a <= 20; });
}
function subjects(g, p) {
  const out = [], age = ageYears(p), s = g.player.skills, d = L(g).job ? WORK[L(g).job.id] : null;
  const jsk = jobSkillOf(d);
  if (d && age >= 7) out.push({ label: `${jobName(g, d)} 일을 가르친다`, key: 'job' });
  const mine = SKILL_IDS().filter((k) => k !== jsk && (s[k] ?? 0) >= 15 && (k !== 'magic' || canMagic(g, p))).sort((a, b) => (s[b] ?? 0) - (s[a] ?? 0)).slice(0, 3);
  for (const k of mine) out.push({ label: `${J(SKILL_NAME[k], '을/를')} 가르친다`, key: `sk:${k}` });
  if (!mine.includes('letters') && jsk !== 'letters') out.push({ label: '글을 깨우쳐 준다', key: 'sk:letters' });
  if (!mine.includes('sword') && jsk !== 'sword' && age >= 7) out.push({ label: '목검을 쥐여 준다', key: 'sk:sword' });
  out.push({ label: '오늘은 가르치지 않고 같이 논다', key: 'play' });
  return out.slice(0, 7);
}
function canMagic(g, p) {
  const r = kinRec(g, p.id);
  return (g.player.skills.magic ?? 0) >= 20 && ((r?.giftKnown && r.gift === 'magic') || (p.manaPotential ?? 0) >= 0.2 || (g.player.manaPotential ?? 0) >= 0.3);
}
// 가르친 양: 내 솜씨, 아이 나이, 타고난 것, 정에 따라
function teachAmount(g, p, sk, mine) {
  const age = ageYears(p), r = kinRec(g, p.id);
  let n = 1.6 + mine / 14;
  n *= age < 7 ? 0.5 : age < 16 ? 1 : 0.7;
  if (r?.gift && GIFTS[r.gift] && (SK_STATS[sk] ?? []).includes(GIFTS[r.gift].stat)) n *= 1.3;
  if (sk === 'magic' && r?.gift === 'magic') n *= 1.3;
  if (r) n *= r.bond >= 70 ? 1.15 : r.bond < 25 ? 0.7 : 1;
  return n;
}
const capFor = (mine, sk) => clamp(Math.max(sk === 'letters' || sk === 'sword' ? 22 : 0, mine * 0.85 + 8), 0, 80);

const TEACH_LINES = {
  letters: {
    small: ['부엌 바닥에 숯으로 글자를 그렸다. 아이는 제 이름 첫 글자를 하루 종일 따라 썼다.', '등잔 밑에서 기도문 한 줄을 같이 읽었다. 틀린 글자를 짚어 주니 입을 삐죽였다.'],
    mid: ['장부 한 장을 펴 놓고 숫자를 맞춰 보게 했다. 두 번 틀리고 세 번째에 맞혔다.', '낡은 연대기 한 권을 같이 읽었다. 아이는 전쟁 대목만 골라 다시 읽었다.', '편지 한 통을 아이 손으로 쓰게 했다. 글씨는 삐뚤었지만 할 말은 다 들어 있었다.'],
    big: ['계약서 읽는 법을 알려 주었다. 작은 글씨로 적힌 줄이 제일 비싸다는 것도.', '아이가 쓴 글을 같이 고쳤다. 고칠 데가 줄어드는 것이 눈에 보였다.'],
  },
  sword: {
    small: ['나뭇가지를 휘두르며 마당을 뛰어다녔다. 쥐는 법부터 다시 잡아 주었다.'],
    mid: ['목검을 쥐고 발 딛는 자리부터 가르쳤다. 해가 질 때쯤 아이는 처음으로 내 칼을 막았다.', '막는 것만 백 번 시켰다. 아이는 투덜댔지만 다음 날 먼저 목검을 들고 나왔다.', '헛간 기둥에 짚단을 묶고 베는 법을 보였다. 아이 손바닥에 처음으로 물집이 잡혔다.'],
    big: ['진검을 처음 쥐여 주었다. 무게가 다르다는 것을 아이는 말없이 알았다.', '일부러 빈틈을 보였다. 아이가 그걸 찔렀다. 칭찬하는 대신 한 번 더 보였다.'],
  },
  magic: {
    small: ['등잔불을 가만히 보게 했다. 숨을 고르는 법부터.'],
    mid: ['마나를 손끝에 모으는 법을 보였다. 아이 손등 위에서 먼지가 잠깐 떴다 내려앉았다.', '첫 서클 그리는 법을 바닥에 그려 주었다. 선이 자꾸 끊겼다. 나도 그랬다.'],
    big: ['주문 하나를 끝까지 외우게 했다. 촛불이 꺼졌다 켜졌다. 아이는 웃지 않았다. 그게 마음에 들었다.', '마나가 바닥날 때 몸이 어떻게 무너지는지 미리 알려 주었다. 겁을 주려는 것이 아니었다.'],
  },
  craft: {
    small: ['연장을 만지게 해 주었다. 아이는 제 손보다 큰 망치를 두 손으로 들었다.'],
    mid: ['일터에 데려가 옆에 세웠다. 처음엔 구경만 하더니 점심 무렵엔 손을 보탰다.', '내가 하는 것을 그대로 따라 하게 했다. 망친 것을 버리지 않고 왜 망쳤는지 같이 보았다.', '단골에게 아이를 인사시켰다. "그 집 애구나." 아이 어깨가 조금 펴졌다.'],
    big: ['하루를 통째로 맡겨 보았다. 저녁에 들어와 보니 서툴러도 끝까지 해 놓았다.', '내가 평생 걸려 안 요령 하나를 일러 주었다. 아이는 그걸 사흘 만에 제 것으로 했다.'],
  },
};
const PLAY_LINES = ['가르치려던 것을 접고 냇가에 갔다. 물수제비는 아이가 이겼다.', '오늘은 아무것도 가르치지 않았다. 아이가 제가 아는 것을 나에게 가르쳤다.', '장에 데리고 가 군것질을 시켰다. 배운 것은 없어도 남는 것은 있었다.'];
const band = (age) => (age < 8 ? 'small' : age < 14 ? 'mid' : 'big');

ACTIONS.push({
  id: 'rear_teach', name: '아이 가르치기', icon: 'book',
  desc: '집에 있는 아이를 붙잡고 직접 가르친다. 내 일, 글, 검, 마법, 내가 잘하는 것 가운데 무엇을 가르칠지 고른다. 가르친 것은 아이가 커서도, 대를 이어도 남는다.',
  available: (g) => ready(g) && teachable(g).length > 0 && !sceneQueued(g, 'rear_teach'),
  run(g) {
    const pool = teachable(g);
    const p = pool.slice().sort((a, b) => kr(g, a.id).at - kr(g, b.id).at || b.ageMonths - a.ageMonths)[0];
    kr(g, p.id).at = mi(g);
    queueScene(g, 'rear_teach', { id: p.id });
    return `${kidWord(p)} ${J(p.name, '을/를')} 불렀다. 오늘은 무엇을 가르칠까.`;
  },
});
defineScene('rear_teach', {
  title: (g, s) => `${byId(g, s.id)?.name ?? '아이'}에게 가르치기`,
  need: (g, s) => { const p = byId(g, s.id); return !!p?.alive && ready(g); },
  text: (g, s) => {
    const p = byId(g, s.id), rr = kr(g, s.id);
    const done = Object.entries(rr.t).filter(([, v]) => v >= 5).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, v]) => `${SKILL_NAME[k] ?? k} ${Math.round(v)}`);
    const job = rr.job?.n >= 3 ? `${jobName(g, WORK[rr.job.id])} 일 ${Math.round(rr.job.n)}달 남짓` : null;
    const so = [...done, job].filter(Boolean);
    return `${kidWord(p)} ${J(p.name, '이/가')} 앞에 앉았다. ${ageYears(p)}살. ${so.length ? `지금까지 내게서 배운 것: ${so.join(', ')}.` : '아직 내게서 제대로 배운 것은 없다.'} 무엇을 가르칠까.`;
  },
  choices: (g, s) => { const p = byId(g, s.id); return p ? subjects(g, p) : []; },
  resolve(g, rng, s, key) {
    const p = byId(g, s.id);
    if (!p?.alive) return '아이는 이제 곁에 없다.';
    const rr = kr(g, p.id), age = ageYears(p), kin = kinRec(g, p.id);
    tired(g, 5);
    if (kin) kin.bond = clamp(kin.bond + (key === 'play' ? 5 : 2), 0, 100);
    if (key === 'play') { stress(g, -5); return cycle(g, 'play', PLAY_LINES); }
    let sk, mine, line, extra = '';
    if (key === 'job') {
      const d = L(g).job ? WORK[L(g).job.id] : null;
      if (!d) return '가르칠 일이 이제 없다.';
      sk = jobSkillOf(d);
      mine = sk ? g.player.skills[sk] ?? 0 : Math.min(60, (L(g).job.months ?? 0) / 2);
      // 일의 요령은 달수로 쌓인다 (넘겨받거나 대를 이으면 단계가 이어진다)
      if (!rr.job || rr.job.id !== d.id) rr.job = { id: d.id, n: 0 };
      const add = clamp(teachAmount(g, p, sk ?? 'farming', mine) * 0.8, 0.5, 4);
      rr.job.n = clamp(rr.job.n + add, 0, 48);
      extra = up('일 요령', add) ?? '';
      line = cycle(g, `craft${band(age)}`, TEACH_LINES.craft[band(age)]);
      if (!sk) { rr.t._work = (rr.t._work ?? 0) + add; return `${line}${gains([extra])}`; }
    } else {
      sk = key.slice(3);
      mine = g.player.skills[sk] ?? 0;
      const set = TEACH_LINES[sk] ?? TEACH_LINES.craft;
      line = cycle(g, `${sk}${band(age)}`, set[band(age)]);
    }
    const cap = capFor(mine, sk);
    const before = rr.t[sk] ?? 0;
    const n = before >= cap ? 0 : Math.min(cap - before, teachAmount(g, p, sk, mine));
    rr.t[sk] = before + n;
    // 아이 수첩의 솜씨도 오른다 (그 일을 잡으면 그만큼 하고 시작)
    if (n && workDef(p.job) && jobSkillOf(workDef(p.job)) === sk) p.skill = clamp(Math.max(p.skill ?? 0, rr.t[sk] * 0.8), 0, 80);
    if (n && kin && kin.path && (kin.path === 'craft' ? kin.craft === sk : kin.path === ({ letters: 'school', sword: 'sword', magic: 'magic', farming: 'home' })[sk])) kin.learned = clamp(kin.learned + n * 0.5, 0, 100);
    if (mine >= 40 && n) gainStat(g, 'cha', 0.1);
    const full = before >= cap ? ` 내가 가르칠 수 있는 것은 거의 다 가르쳤다. 이제 ${p.sex === 'm' ? '그 녀석' : '그 아이'}에게는 더 나은 스승이 필요하다.` : '';
    return `${line}${full}${gains([up(SKILL_NAME[sk] ?? '배움', n), extra || null])}`;
  },
});

/* ---------- 도제·학원 보내기 ---------- */
const masters = (g) => {
  const here = L(g).place;
  return Object.values(WORK).filter((d) => passable(d) && d.places.includes(here) && jobSkillOf(d) && !d.req?.(g)).slice(0, 3);
};
const apprFee = (d) => 10 + Math.round((Array.isArray(d.wage) ? d.wage[3] : 6) * 1.5);
const purse = (g) => g.player.money + g.player.familyMoney;
function pay(g, n) {
  const f = Math.min(g.player.familyMoney, n); g.player.familyMoney -= f; g.player.money -= n - f;
}
const ACAD = 'solaris';
const schoolFee = () => Math.round((ACADEMIES[ACAD]?.fee ?? 12) * 2);
defineScene('rear_appr', {
  title: (g, s) => `${J(byId(g, s.id)?.name ?? '아이', '을/를')} 어디에 맡길까`,
  need: (g, s) => { const p = byId(g, s.id); return !!p?.alive && ready(g) && !kr(g, s.id).appr && !kr(g, s.id).school; },
  text: (g, s) => {
    const p = byId(g, s.id), kin = kinRec(g, s.id);
    const gift = kin?.giftKnown && GIFTS[kin.gift] ? ` ${J(GIFTS[kin.gift].name, '을/를')} 타고난 아이다.` : '';
    return `${kidWord(p)} ${J(p.name, '이/가')} ${ageYears(p)}살이 되었다.${gift} 이 나이면 남의 집 밥을 먹으며 일을 배우기 시작한다. 장인에게 도제로 맡기면 몇 해 뒤 제 손으로 먹고살 기술을 갖고 돌아온다. 학원에 보내면 글과 셈이 남는다. 내 곁에 둘 수도 있다.`;
  },
  choices: (g, s) => {
    const out = masters(g).map((d) => ({ label: `${d.name} 장인에게 도제로 맡긴다 (은화 ${apprFee(d)}닢${purse(g) < apprFee(d) ? ', 모자람' : ''})`, key: `m:${d.id}` }));
    if (ACADEMIES[ACAD]) out.push({ label: `${ACADEMIES[ACAD].name}에 보낸다 (은화 ${schoolFee()}닢${purse(g) < schoolFee() ? ', 모자람' : ''})`, key: 'school' });
    out.push({ label: '내 곁에 두고 직접 가르친다', key: 'home' });
    out.push({ label: '아이에게 무엇을 하고 싶은지 묻는다', key: 'ask' });
    return out;
  },
  resolve(g, rng, s, key) {
    const p = byId(g, s.id);
    if (!p?.alive) return '아이는 이제 곁에 없다.';
    const rr = kr(g, p.id), kin = kinRec(g, p.id);
    if (key === 'home') { if (kin) kin.bond = clamp(kin.bond + 4, 0, 100); return `곁에 두기로 했다. ${J(p.name, '은/는')} 서운한 얼굴도, 기쁜 얼굴도 아니었다. "아이 가르치기"로 내가 아는 것을 하나씩 넘겨줄 수 있다.`; }
    if (key === 'ask') {
      // 타고난 것에 맞는 장인을 아이가 고른다. 없으면 곁에 남는다
      const st = GIFTS[kin?.gift]?.stat;
      const d = masters(g).find((x) => (SK_STATS[jobSkillOf(x)] ?? []).includes(st)) ?? masters(g)[0];
      if (!d || purse(g) < apprFee(d)) { if (kin) kin.bond = clamp(kin.bond + 6, 0, 100); return `물어보니 ${J(p.name, '은/는')} 한참 생각하다가 아직 모르겠다고 했다. 모르겠다는 대답을 들을 수 있어서 다행이었다. 곁에 두기로 했다.`; }
      key = `m:${d.id}`;
      if (kin) kin.bond = clamp(kin.bond + 6, 0, 100);
    }
    if (key === 'school') {
      const fee = schoolFee();
      if (purse(g) < fee) return `학원에서 적어 보낸 수업료는 은화 ${fee}닢. 돈궤를 몇 번 세어 봐도 모자랐다. 아이에게는 내년에 다시 보자고 했다.`;
      pay(g, fee);
      rr.school = { place: ACAD, from: mi(g), until: mi(g) + 36 };
      note(g, `${kidWord(p)} ${J(p.name, '을/를')} ${ACADEMIES[ACAD].name}에 보냈다.`);
      return `${ACADEMIES[ACAD].name}에 보냈다. 수업료 은화 ${fee}닢. 떠나는 날 아이는 새 옷이 어색한지 자꾸 소매를 당겼다. 세 해 동안 글과 셈을 배운다.`;
    }
    const d = WORK[key.slice(2)];
    if (!d) return '맡길 곳이 없어졌다.';
    const fee = apprFee(d);
    if (purse(g) < fee) return `${d.name} 장인은 맡는 값으로 은화 ${fee}닢을 불렀다. 그만한 돈이 없었다. 장인은 내년에도 자리가 있을지는 모른다고 했다.`;
    pay(g, fee);
    const master = makePerson(ownRng(g, p.id), { sex: ownRng(g, p.id + 1).chance(0.6) ? 'm' : 'f', ageMonths: 12 * (40 + (p.id % 15)), job: d.npcJob && JOBS[d.npcJob] ? d.npcJob : 'laborer' });
    rr.appr = { id: d.id, master: master.name, from: mi(g), until: mi(g) + 48 };
    note(g, `${kidWord(p)} ${J(p.name, '을/를')} ${d.name} 장인 ${master.name}에게 도제로 맡겼다.`);
    return `${d.name} 장인 ${master.name}에게 맡겼다. 맡는 값 은화 ${fee}닢. 장인은 아이 손바닥부터 뒤집어 보더니 고개를 끄덕였다. "네 해. 그동안 집 생각은 접어라." ${J(p.name, '은/는')} 대답 대신 짐 보따리를 고쳐 멨다.`;
  },
});

/* ---------- 혼처 고르기 ---------- */
// 집안끼리 혼약(oath marry)이 살아 있으면 그 약속이 먼저다
const promised = (g) => (g.oath?.pacts ?? []).some((x) => x.kind === 'marry' && !x.done);
const matchable = (g) => promised(g) ? [] : myKids(g).filter((p) => { const a = ageYears(p), k = kinRec(g, p.id); return a >= 18 && a <= 30 && !p.spouseId && !k?.disowned && !p.away; });
function candidates(g, p) {
  const rng = ownRng(g, p.id * 7);
  const sex = p.sex === 'm' ? 'f' : 'm', age = ageYears(p);
  const mk = (kind, job) => { const c = makePerson(rng, { sex, ageMonths: (age + rng.int(-3, 3)) * 12 + rng.int(0, 11), job }); c.wealth = kind === 'rich' ? rng.int(200, 500) : rng.int(10, 60); return { kind, person: c }; };
  const myJob = workDef(me(g).job)?.npcJob;
  const out = [mk('near', myJob && JOBS[myJob] ? myJob : 'farmer'), mk('rich', 'merchant')];
  if (rng.chance(0.5)) out.push(mk('love', rng.pick(['laborer', 'hunter', 'cook', 'farmer'].filter((x) => JOBS[x]))));
  return out;
}
const DOWRY = { near: 4, rich: -30, love: 0 };
defineScene('rear_match', {
  title: (g, s) => `${byId(g, s.id)?.name ?? '자식'}의 혼처`,
  need: (g, s) => { const p = byId(g, s.id); return !!p?.alive && !p.spouseId && ready(g) && !promised(g); },
  text: (g, s) => {
    const p = byId(g, s.id);
    const love = s.cands.find((c) => c.kind === 'love');
    const lines = { near: (c) => `이웃 ${c.person.lastName}네의 ${c.person.name}. 같은 일을 하는 집이라 사정을 서로 안다.`, rich: (c) => `${c.person.lastName} 상단 집안의 ${c.person.name}. 혼수가 넉넉하다는 말이 먼저 돌았다.`, love: (c) => `그리고 ${J(p.name, '이/가')} 요즘 저녁마다 늦게 들어오는 까닭, ${c.person.name}.` };
    return `${kidWord(p)} ${J(p.name, '이/가')} ${ageYears(p)}살이다. 중매쟁이가 두 집 이야기를 들고 왔다. ${s.cands.map((c) => lines[c.kind](c)).join(' ')}${love ? '' : ' 자식 마음이 어디에 있는지는 아직 모른다.'} 누구로 정할까.`;
  },
  choices: (g, s) => [
    ...s.cands.map((c) => { const n = J(c.person.name, '으로/로'); return { label: { near: `이웃 ${n} 정한다`, rich: `넉넉한 집 ${n} 정한다 (혼수 은화 서른)`, love: `자식이 마음에 둔 ${n} 정한다` }[c.kind], key: c.kind }; }),
    { label: '자식 뜻에 맡긴다', key: 'free' },
    { label: '아직 이르다', key: 'later' },
  ],
  extra: (g, s) => ({ stake: [`${byId(g, s.id)?.name ?? '자식'}의 혼인`] }),
  resolve(g, rng, s, key) {
    const p = byId(g, s.id), kin = kinRec(g, s.id);
    if (!p?.alive || p.spouseId) return '그 사이 혼담은 없던 일이 되었다.';
    const bond = (n) => { if (kin) kin.bond = clamp(kin.bond + n, 0, 100); };
    if (key === 'later') return '아직 이르다고 했다. 중매쟁이는 혀를 차고 돌아갔다. 자식은 어딘가 안도하는 얼굴이었다.';
    let c = s.cands.find((x) => x.kind === key);
    if (key === 'free') {
      c = s.cands.find((x) => x.kind === 'love');
      bond(6);
      if (!c) return `${J(p.name, '을/를')} 불러 네 뜻대로 하라고 했다. ${J(p.name, '은/는')} 고개를 숙이고 고맙다고 했다. 아직 정한 사람은 없는 모양이다.`;
    }
    if (!c) return '혼담이 깨졌다.';
    const q = c.person;
    q.known = true; q.affection = 30; q.place = p.place ?? L(g).place;
    q.history.push({ y: g.date.year, m: g.date.month, text: `${J(p.name, '과/와')} 혼인했다.` });
    g.people.push(q);
    p.spouseId = q.id; q.spouseId = p.id; q.bond = 'spouse';
    q.lastName = p.lastName; // 집안 이름은 내 쪽으로 (대를 이을 손주가 이 집 사람이다)
    p.history.push({ y: g.date.year, m: g.date.month, text: `${J(q.name, '과/와')} 혼인했다.` });
    const dowry = key === 'free' ? 0 : DOWRY[c.kind];
    if (dowry > 0) g.player.familyMoney += dowry; else if (dowry < 0) { if (purse(g) >= -dowry) pay(g, -dowry); }
    if (c.kind === 'rich') { g.player.familyMoney += Math.round(q.wealth * 0.15); bond(kin?.temper === 'stubborn' || kin?.temper === 'dreamy' ? -10 : -3); }
    if (c.kind === 'love' && key !== 'free') bond(10);
    if (c.kind === 'near') bond(1);
    R(g).matchAt = mi(g);
    chron(g, `${p.name} ${p.lastName}, ${J(q.name, '과/와')} 혼인하다.`, 25);
    note(g, `${kidWord(p)} ${J(p.name, '을/를')} ${q.name}에게 혼인시켰다.`);
    const tail = {
      near: `잔치는 마당에서 했다. 이웃들이 저마다 그릇을 들고 왔다. ${q.lastName}네 어른과 나는 같은 술을 마시며 같은 걱정을 했다.`,
      rich: `혼수 수레가 세 대 들어왔다. ${J(p.name, '은/는')} 웃었지만 잔치 내내 한 번도 나와 눈을 맞추지 않았다. 그래도 이 집 돈궤는 한결 무거워졌다.`,
      love: `${J(p.name, '이/가')} 그렇게 웃는 것을 오랜만에 보았다. 잔치는 작았고 술은 모자랐다. 아무도 탓하지 않았다.`,
    }[c.kind];
    return `${J(q.name, '과/와')} 혼인시켰다. ${tail}`;
  },
});

/* ---------- 늙어 일을 넘기기 ---------- */
// 물러날 때 자식에게 넘기면, 그 자식이 일을 잡고 내가 쌓은 달·공이 넘어간다. elder_retire 장면을 고치지 않고 덧씌운다.
{
  const def = SCENES.elder_retire;
  if (def) {
    const prev = def.resolve;
    def.resolve = function (g, rng, s, key) {
      const job = L(g).job ? { ...L(g).job } : null;
      const text = prev.call(this, g, rng, s, key);
      if (!job || L(g).job || typeof key !== 'string' || !key.startsWith('kid:')) return text;
      const k = byId(g, Number(key.slice(4))), d = WORK[job.id];
      if (!k?.alive || !d) return text;
      if (d.npcJob && JOBS[d.npcJob]) k.job = d.npcJob;
      const sk = jobSkillOf(d), rr = kr(g, k.id);
      const got = sk ? Math.max(rr.t[sk] ?? 0, (g.player.skills[sk] ?? 0) * 0.5) : 0;
      if (sk) k.skill = clamp(Math.max(k.skill ?? 0, got), 0, 80);
      R(g).handed = { kid: k.id, id: d.id, months: job.months ?? 0, merit: job.merit ?? 0, at: mi(g), skill: sk ? Math.round(k.skill) : 0 };
      k.history.push({ y: g.date.year, m: g.date.month, text: `부모에게서 ${d.name} 일을 넘겨받았다.` });
      const yrs = Math.floor((job.months ?? 0) / 12);
      return `${text} ${yrs ? `${yrs}해 동안 쌓은 단골과 요령이` : '내가 쌓은 것이'} 그대로 ${k.name}에게 넘어간다.`;
    };
  }
}

/* ---------- 달마다 ---------- */
HOOKS.endOfMonth.push((g) => {
  if (!g?.player || g.over) return;
  const j = L(g).job;
  if (j && passable(WORK[j.id])) R(g).lineJob = { id: j.id, months: j.months ?? 0, merit: j.merit ?? 0 };
});
HOOKS.afterMonth.push((g) => {
  if (!g?.player || g.over) return;
  const st = R(g), t = mi(g);
  for (const p of myKids(g)) {
    const rr = st.kids[p.id];
    const age = ageYears(p);
    // 도제: 장인 밑에서 다 배우면 그 일을 잡는다
    if (rr?.appr) {
      const d = WORK[rr.appr.id], sk = jobSkillOf(d);
      const kin = kinRec(g, p.id);
      const fit = kin?.gift && GIFTS[kin.gift] && (SK_STATS[sk] ?? []).includes(GIFTS[kin.gift].stat) ? 1.25 : 1;
      if (sk) rr.t[sk] = clamp((rr.t[sk] ?? 0) + 0.75 * fit, 0, 55);
      if (!rr.job || rr.job.id !== rr.appr.id) rr.job = { id: rr.appr.id, n: 0 };
      rr.job.n = clamp(rr.job.n + 0.5, 0, 48);
      if (t >= rr.appr.until || age >= 18) {
        if (d?.npcJob && JOBS[d.npcJob]) p.job = d.npcJob;
        if (sk) p.skill = clamp(Math.max(p.skill ?? 0, rr.t[sk]), 0, 80);
        if (kin) kin.jobSet = true;
        p.history.push({ y: g.date.year, m: g.date.month, text: `${rr.appr.master} 장인 밑에서 도제살이를 마치고 ${d?.name ?? '일'} 일을 시작했다.` });
        g.news.unshift({ text: `${kidWord(p)} ${J(p.name, '이/가')} 도제살이를 마치고 돌아왔다. 이제 제 손으로 ${d?.name ?? '일'} 일을 한다.`, rel: 100 });
        rr.done = rr.appr.id; rr.appr = null;
      }
    }
    if (rr?.school) {
      rr.t.letters = clamp((rr.t.letters ?? 0) + 0.8, 0, 55);
      if (t >= rr.school.until || age >= 19) {
        g.news.unshift({ text: `${ACADEMIES[rr.school.place]?.name ?? '학원'}에 갔던 ${kidWord(p)} ${J(p.name, '이/가')} 세 해 공부를 마치고 돌아왔다.`, rel: 100 });
        if (!p.job || p.job === 'child' || p.job === 'idle') p.job = JOBS.scholar ? 'scholar' : p.job;
        rr.school = null; rr.schooled = true;
      }
    }
  }
  if (!ready(g) || L(g).queue.length >= 3) return;
  // 열둘~열넷 아이: 어디에 맡길지 한 번 묻는다
  const ap = homeKids(g).find((p) => { const a = ageYears(p), rr = kr(g, p.id); return a >= 12 && a <= 14 && !rr.asked && !rr.appr && !rr.school; });
  if (ap && !sceneQueued(g, 'rear_appr')) { kr(g, ap.id).asked = true; queueScene(g, 'rear_appr', { id: ap.id }); return; }
  // 혼처: 두 해에 한 번쯤
  if (playerAge(g) >= 34 && t - st.matchAt >= 24 && !sceneQueued(g, 'rear_match')) {
    const p = matchable(g)[0];
    if (p) { st.matchAt = t; queueScene(g, 'rear_match', { id: p.id, cands: candidates(g, p) }); return; }
  }
  // 늙어 일을 넘기기: 내 일을 배운 자식이 곁에 있으면 먼저 묻는다
  const j = L(g).job;
  if (j && playerAge(g) >= 52 && passable(WORK[j.id]) && !g.elder?.retired && !sceneQueued(g, 'elder_retire') && t - (st.handAskAt ?? -99) >= 36) {
    const k = homeKids(g).find((p) => ageYears(p) >= 18 && ((kr(g, p.id).job?.id === j.id && kr(g, p.id).job.n >= 6) || kr(g, p.id).done === j.id));
    if (k && SCENES.elder_retire) { st.handAskAt = t; queueScene(g, 'elder_retire', { ask: true }); }
  }
});

/* ---------- 대를 이으면: 가르친 것이 첫 기술로, 넘겨받은 일은 단계가 이어진다 ---------- */
HOOKS.heir.push((g) => {
  const st = R(g), p = g.player, child = me(g);
  const rr = st.kids[child?.id];
  const age = child ? ageYears(child) : 0;
  const got = {};
  if (rr) {
    const k = age >= 15 ? 0.85 : 0.6;
    for (const [sk, v] of Object.entries(rr.t)) {
      if (sk.startsWith('_') || !(sk in p.skills)) continue;
      const n = v * k;
      if (n > (p.skills[sk] ?? 0)) { p.skills[sk] = clamp(n, 0, 80); got[sk] = Math.round(n); }
      for (const s2 of SK_STATS[sk] ?? []) p.stats[s2] = clamp((p.stats[s2] ?? 0) + v * 0.06, 0, 100);
    }
    if ((rr.t.magic ?? 0) >= 10 && (p.manaPotential ?? 0) >= 0.2 && age >= 10 && !p.manaAwakened) { p.manaAwakened = true; p.mana = Math.max(p.mana ?? 0, p.manaPotential * Math.min(age, 15) * 1.5); }
  }
  // 일: 넘겨받은 일이면 그대로 잇고, 아니면 앞 사람의 일을 배운 만큼 단계가 이어진다 (가업 cr_family·일자리 구하기에서)
  const life = L(g);
  life.jobPast ??= {};
  const h = st.handed, lj = st.lineJob;
  let jobLine = '';
  if (h && h.kid === child?.id && WORK[h.id]) {
    // 넘겨받은 일의 솜씨 (기술로 단계를 매기는 일)
    const hsk = jobSkillOf(WORK[h.id]);
    if (hsk && hsk in p.skills && (h.skill ?? 0) > (p.skills[hsk] ?? 0)) { p.skills[hsk] = h.skill; got[hsk] = h.skill; }
    const months = Math.round(h.months * 0.6 + (mi(g) - h.at));
    life.jobPast[h.id] = { months, merit: Math.round((h.merit ?? 0) * 0.5) };
    // 이을 때 heir.js가 아이 수첩의 일을 먼저 잡아 두었으면 거기에 쌓은 달을 얹는다
    if (life.job?.id === h.id) { life.job.months = Math.max(life.job.months ?? 0, months); life.job.merit = Math.max(life.job.merit ?? 0, life.jobPast[h.id].merit); life.job.family = true; life.job.lastRank = jobRank(g); jobLine = `${WORK[h.id].name} 일은 이미 내 손에 있었다.`; }
    else if (age >= 15 && !life.job && !WORK[h.id].req?.(g)) {
      if (!WORK[h.id].places.includes(life.place)) WORK[h.id].places.push(life.place);
      takeJob(g, h.id, { family: true });
      jobLine = `${WORK[h.id].name} 일은 이미 내 손에 있었다.`;
    }
  } else if (lj && WORK[lj.id] && passable(WORK[lj.id])) {
    const learned = (rr?.job?.id === lj.id ? rr.job.n : 0) + (rr?.done === lj.id ? 12 : 0);
    const months = Math.round(Math.min(lj.months * 0.3, 30) + learned);
    if (months >= 3) life.jobPast[lj.id] = { months, merit: 0 };
    if (months >= 3 && life.job?.id === lj.id) { life.job.months = Math.max(life.job.months ?? 0, months); life.job.lastRank = jobRank(g); }
    if (months >= 3 && g.career) { g.career.famJob = lj.id; g.career.home = g.career.home ?? (life.home === 'family' || life.home === 'own' ? life.place : null); if (g.career.home && !WORK[lj.id].places.includes(g.career.home)) WORK[lj.id].places.push(g.career.home); }
  }
  const taught = Object.entries(got).sort((a, b) => b[1] - a[1]).map(([k2, v]) => `${SKILL_NAME[k2] ?? k2} ${v}`);
  st.lastHeir = { skills: got, job: life.job?.id ?? null, line: jobLine };
  if (taught.length) note(g, `부모에게서 배운 것: ${taught.join(', ')}.`);
  // 새 대: 내 자식 기록은 새로 시작한다
  st.kids = {}; st.handed = null; st.lineJob = life.job ? { id: life.job.id, months: life.job.months, merit: life.job.merit } : null; st.matchAt = -99; st.handAskAt = -99;
});
HOOKS.newGame.push((g) => { R(g); });
HOOKS.migrate.push((g) => { R(g); });

/* ---------- 화면: 자식마다 배운 것 ---------- */
export function rearInfo(g) {
  const st = R(g), t = mi(g);
  const kids = myKids(g).map((p) => {
    const rr = st.kids[p.id] ?? { t: {} };
    return {
      id: p.id, name: p.name, age: ageYears(p),
      taught: Object.entries(rr.t).filter(([k, v]) => !k.startsWith('_') && v >= 1).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ skill: k, name: SKILL_NAME[k] ?? k, n: Math.round(v) })),
      job: rr.job ? { id: rr.job.id, name: WORK[rr.job.id]?.name ?? '', months: Math.round(rr.job.n) } : null,
      appr: rr.appr ? { name: WORK[rr.appr.id]?.name ?? '', master: rr.appr.master, left: Math.max(0, rr.appr.until - t) } : null,
      school: rr.school ? { name: ACADEMIES[rr.school.place]?.name ?? '학원', left: Math.max(0, rr.school.until - t) } : null,
      married: !!p.spouseId,
    };
  });
  const h = st.handed ? { kid: st.handed.kid, name: byId(g, st.handed.kid)?.name ?? '', job: WORK[st.handed.id]?.name ?? '' } : null;
  return { kids, handed: h, lastHeir: st.lastHeir ?? null, place: PLACES[L(g).place]?.name ?? '' };
}
