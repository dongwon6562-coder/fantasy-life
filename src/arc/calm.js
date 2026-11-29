// 조용한 철 (54단계 도우미4): 조용한 달의 띠 글과, 오래 조용할 때 찾아오는 작은 고를 일.
//  - calmLine: 철 머리말 + 지금 처지에 맞는 몸말. 한 삶에서 같은 몸말이 세 번을 넘지 않게 센다(a.lineN).
//  - QUIET: 석 달 넘게 고를 일이 없으면 오는 작은 일 (일터·살림·이웃·몸). 가까운 사람이 찾아오는 일은 도우미2 몫이라 여기엔 넣지 않는다.
import { L, tired, stress, check } from '../adventure/core.js';
import { gainStat, playerAge } from '../game.js';
import { J } from '../narrative/text.js';
import { PLACES } from '../places.js';
import { jobDef } from '../jobs.js';
import { deed } from '../repute/index.js';
import { spouseOf, kidsOf, means, share, pay, lose, earn, mi } from './state.js';

const st = (g, id) => g.player.stats?.[id] ?? 30;
const placeNm = (g) => PLACES[L(g).place]?.name ?? '이 고장';
const jobNm = (g) => jobDef(g)?.name ?? null;
const season = (m) => (m >= 3 && m <= 5 ? 0 : m >= 6 && m <= 8 ? 1 : m >= 9 && m <= 11 ? 2 : 3);
const hurt = (g, name, months) => { (g.player.injuries ??= []).push({ name, months }); };

/* ---------- 띠 글 ---------- */
const OPEN = [
  ['봄볕이 길어졌다.', '땅이 녹아 길이 질다.', '버드나무에 물이 올랐다.', '들에 쟁기 소리가 난다.', '아침 안개가 늦게 걷힌다.', '처마 밑에 제비가 돌아왔다.'],
  ['한낮엔 그늘만 찾게 된다.', '해가 길어 저녁이 늦다.', '밤에도 창을 열어 둔다.', '소나기가 지나가고 흙냄새가 난다.', '우물물이 유난히 차다.', '풀벌레가 밤새 운다.'],
  ['바람 끝이 서늘해졌다.', '들이 누렇게 익었다.', '장터에 햇것이 쌓였다.', '해가 짧아졌다.', '아침마다 서리가 내린다.', '굴뚝 연기가 늘었다.'],
  ['문틈으로 찬바람이 든다.', '눈이 길을 덮었다.', '화로 곁을 떠나기 싫다.', '밤이 길다.', '처마에 고드름이 달렸다.', '장작이 빨리 준다.'],
];
// 몸말: (g, a) => 글 | null. tag: base(늘), after(고비 뒤 여섯 달 안), long(열여덟 달 넘게 조용)
const BODY = [
  { tag: 'base', f: (g) => (jobNm(g) ? `${J(jobNm(g), '은/는')} 손에 익어 하루가 빨리 간다.` : null) },
  { tag: 'base', f: (g) => (jobNm(g) ? `${jobNm(g)} 일, 어제와 같은 오늘이다. 그게 나쁘지 않다.` : null) },
  { tag: 'base', f: (g) => (jobNm(g) ? null : '매인 일이 없으니 날마다 할 일을 스스로 정한다.') },
  { tag: 'base', f: (g) => (jobNm(g) ? null : '일거리를 찾아 장터 게시판을 기웃거리는 날이 많다.') },
  { tag: 'base', f: (g) => `${placeNm(g)}의 골목은 이제 눈을 감고도 다닌다.` },
  { tag: 'base', f: (g) => `${placeNm(g)} 장날 소리가 멀리서 들린다.` },
  { tag: 'base', f: () => '큰일 없이 하루하루가 지난다. 고마운 일이다.' },
  { tag: 'base', f: () => '손에 익은 일이 마음을 덜어 준다.' },
  { tag: 'base', f: () => '해야 할 일과 하고 싶은 일 사이에서 하루가 저문다.' },
  { tag: 'base', f: (g) => (spouseOf(g) ? `${J(spouseOf(g).name, '과/와')} 저녁상을 마주하는 날이 이어진다.` : null) },
  { tag: 'base', f: (g) => (spouseOf(g) ? `${spouseOf(g).name}의 잔소리마저 익숙하다.` : null) },
  { tag: 'base', f: (g) => (kidsOf(g).length ? `${J(kidsOf(g)[0].name, '이/가')} 하루가 다르게 큰다.` : null) },
  { tag: 'base', f: (g) => (kidsOf(g).length >= 2 ? '아이들 떠드는 소리에 집이 좁다.' : null) },
  { tag: 'base', f: (g) => (!spouseOf(g) && playerAge(g) >= 25 ? '혼자 먹는 저녁이 길다.' : null) },
  { tag: 'base', f: (g) => (means(g) >= 80 ? '돈 걱정은 덜하다. 대신 쓸 데를 고민한다.' : null) },
  { tag: 'base', f: (g) => (means(g) < 10 ? '주머니가 가볍다. 다음 끼니를 셈하며 걷는다.' : null) },
  { tag: 'base', f: (g) => (means(g) >= 10 && means(g) < 80 ? '모자라지도 넉넉하지도 않게 산다.' : null) },
  { tag: 'base', f: (g) => (L(g).home === 'inn' ? '여관 방 창으로 드나드는 손님들을 본다.' : null) },
  { tag: 'base', f: (g) => (L(g).home === 'street' ? '처마 밑 잠자리가 몸에 붙었다. 좋은 일은 아니다.' : null) },
  { tag: 'base', f: (g) => (L(g).home === 'family' ? '부모님 집 지붕 아래에서 지내는 날이 이어진다.' : null) },
  { tag: 'base', f: (g) => (L(g).home === 'own' || L(g).home === 'rent' ? '내 방 문을 닫으면 세상이 조용해진다.' : null) },
  { tag: 'base', f: (g) => (playerAge(g) >= 40 ? '계단을 오르면 숨이 조금 찬다. 나이를 먹었다.' : null) },
  { tag: 'base', f: (g) => (playerAge(g) >= 50 ? '젊은 사람들 말이 빨라졌다. 아니면 내가 느려졌다.' : null) },
  { tag: 'base', f: (g) => (playerAge(g) < 30 ? '아직 해 보지 않은 일이 많다.' : null) },
  { tag: 'base', f: (g) => ((g.player.fatigue ?? 0) > 50 ? '몸이 무겁다. 쉬어 갈 때다.' : null) },
  { tag: 'base', f: () => '주점에서 들은 먼 데 이야기가 귀에 남는다.' },
  { tag: 'base', f: () => '오늘 할 일을 내일로 미뤄도 아무도 모른다.' },
  { tag: 'after', f: (g, a) => (a.endName ? `${J(a.endName, '이/가')} 지나간 뒤로 숨을 고르는 철이다.` : null) },
  { tag: 'after', f: (g, a) => (a.endName ? `${a.endName}의 일을 아직 가끔 꿈에서 본다.` : null) },
  { tag: 'after', f: () => '지난 고비가 아직 몸에 남아 있다.' },
  { tag: 'after', f: () => '고비를 넘긴 뒤라 조용한 날이 낯설다.' },
  { tag: 'after', f: () => '잃은 것과 남은 것을 가끔 셈해 본다.' },
  { tag: 'after', f: () => '사람들이 그 일을 묻지 않아서 고맙다.' },
  { tag: 'after', f: () => '한숨 돌렸다. 아직 다 돌린 건 아니다.' },
  { tag: 'long', f: () => '오래 조용했다. 이럴 때 무언가 준비해 두면 좋다는 말이 있다.' },
  { tag: 'long', f: (g) => `조용한 날이 길다. 모아 둔 은화를 한 번 세어 본다. ${means(g)}닢.` },
  { tag: 'long', f: () => '이렇게 몇 해가 가도 괜찮을까, 문득 생각한다.' },
  { tag: 'long', f: () => '같은 길을 오래 걸으니 길가 돌멩이까지 낯이 익다.' },
  { tag: 'long', f: () => '무언가 바꿀 때가 되었는지도 모른다.' },
  { tag: 'long', f: () => '조용함이 길면 사람이 무뎌진다는 말이 떠오른다.' },
];
const key = (s) => s.replace(/\d+/g, '#');

/** 이번 달 조용한 철 글을 정해 a.calmText에 둔다 (한 달에 한 번, 달 끝에서) */
export function pickCalmLine(g, a, rng) {
  const t = mi(g), since = t - (a.endAt > -99 ? a.endAt : a.calmFrom ?? t);
  const want = a.past.length && since <= 6 ? 'after' : since >= 18 ? 'long' : 'base';
  const n = (a.lineN ??= {});
  const pool = BODY.map((b) => (b.tag === want || (b.tag === 'base' && want !== 'base' && rng.chance(0.4)) ? b : null)).filter(Boolean)
    .map((b) => { try { return b.f(g, a); } catch { return null; } }).filter(Boolean);
  if (!pool.length) { a.calmText = null; return; }
  const least = Math.min(...pool.map((s) => n[key(s)] ?? 0));
  const body = rng.pick(pool.filter((s) => (n[key(s)] ?? 0) === least));
  n[key(body)] = (n[key(body)] ?? 0) + 1;
  // 셈이 900개를 넘으면 비운다 (저장 크기)
  if (Object.keys(n).length > 900) a.lineN = {};
  // 머리말은 이 몸말과 함께 덜 본 것으로 (온 글이 한 삶에 세 번 넘지 않게)
  const op = OPEN[season(g.date.month)];
  const fulls = op.map((_, i) => `${op[(t + i) % op.length]} ${body}`);
  const fl = Math.min(...fulls.map((f) => n[`F${key(f)}`] ?? 0));
  const full = fulls.find((f) => (n[`F${key(f)}`] ?? 0) === fl);
  n[`F${key(full)}`] = fl + 1;
  a.calmText = full;
  a.calmAt = t;
}

/* ---------- 오래 조용할 때 오는 작은 일 ---------- */
// theme: work 일터 · home 살림 · town 이웃(가까운 사람 말고 고장 사람) · body 몸
export const QUIET = [
  /* 일터 */
  {
    id: 'w_tool', theme: 'work', need: (g) => !!jobNm(g),
    title: () => '부러진 연장',
    text: (g) => `${jobNm(g)} 일을 하다 늘 쓰던 연장이 부러졌다. 새것을 사자니 돈이 들고, 고쳐 쓰자니 손이 간다.`,
    choices: (g) => [{ label: `새것을 산다 (은화 ${share(g, 0.08, 3, 20)}닢)`, key: 'buy' }, { label: '밤에 직접 고쳐 쓴다', key: 'fix' }, { label: '옆 사람 것을 빌려 쓴다', key: 'borrow' }],
    resolve(g, rng, s, k) {
      if (k === 'buy') { const n = share(g, 0.08, 3, 20); if (pay(g, n)) { gainStat(g, 'sen', 0.2); return `은화 ${n}닢을 주고 새 연장을 샀다. 손에 붙기까지 며칠 걸렸지만 일이 빨라졌다.`; } return '살 돈이 모자랐다. 부러진 걸 끈으로 묶어 썼다.'; }
      if (k === 'fix') { tired(g, 8); if (check(rng, st(g, 'sen'), 40)) { gainStat(g, 'sen', 0.4); return '등잔 밑에서 쇠못과 아교로 손을 봤다. 전보다 손에 더 맞는다.'; } return '고치다 더 망가뜨렸다. 결국 반쪽짜리를 들고 일했다.'; }
      if (rng.chance(0.6)) return '옆 사람이 군말 없이 빌려주었다. 다음엔 내가 빌려줘야겠다.';
      stress(g, 4); return '빌려주긴 했는데 눈치를 줬다. 하루가 길었다.';
    },
  },
  {
    id: 'w_new', theme: 'work', need: (g) => !!jobNm(g),
    title: () => '새로 온 사람',
    text: (g) => `일터에 새 사람이 들어왔다. 손이 느리고 실수가 잦다. 다들 슬슬 피하는 눈치다.`,
    choices: () => [{ label: '요령을 가르쳐 준다', key: 'teach' }, { label: '내 일만 한다', key: 'mine' }, { label: '대놓고 나무란다', key: 'scold' }],
    resolve(g, rng, s, k) {
      if (k === 'teach') { tired(g, 6); deed(g, 'kind', 1, null); gainStat(g, 'cha', 0.3); return '손 잡는 법부터 다시 보여 주었다. 한 달쯤 지나니 제법 따라온다. 고맙다는 말을 세 번 들었다.'; }
      if (k === 'scold') { stress(g, -2); deed(g, 'kind', -1, null); return '한마디 했더니 다음 날부터 실수가 줄었다. 대신 나를 보면 고개를 숙이고 지나간다.'; }
      return '내 몫만 했다. 그 사람은 석 달을 못 버티고 나갔다.';
    },
  },
  {
    id: 'w_extra', theme: 'work', need: (g) => !!jobNm(g),
    title: () => '밤일 제안',
    text: () => '일이 밀렸다며 밤까지 남아 줄 사람을 찾는다. 품삯은 더 쳐준다고 한다.',
    choices: () => [{ label: '남는다', key: 'stay' }, { label: '사양하고 집에 간다', key: 'home' }],
    resolve(g, rng, s, k) {
      if (k === 'stay') { const n = earn(g, rng.int(2, 5) + Math.round((PLACES[L(g).place]?.wage ?? 1) * 2)); tired(g, 14); return `등잔 기름이 다할 때까지 일했다. 은화 ${n}닢을 더 받았다. 다음 날 아침은 몸이 말을 안 들었다.`; }
      stress(g, -6); return '해 질 녘 일찍 나와 노을을 보며 걸었다. 돈보다 귀한 저녁이었다.';
    },
  },
  {
    id: 'w_praise', theme: 'work', need: (g) => !!jobNm(g),
    title: () => '윗사람의 눈',
    text: () => '윗사람이 내 일을 한참 들여다보다 갔다. 칭찬인지 트집인지 알 수 없는 얼굴이었다.',
    choices: () => [{ label: '먼저 찾아가 묻는다', key: 'ask' }, { label: '더 꼼꼼히 한다', key: 'care' }, { label: '신경 쓰지 않는다', key: 'skip' }],
    resolve(g, rng, s, k) {
      if (k === 'ask') { if (check(rng, st(g, 'cha'), 45)) { if (L(g).job) L(g).job.merit = (L(g).job.merit ?? 0) + 2; return '물어보니 손이 빠르다는 말이었다. 다음 달 일을 하나 더 맡겼다.'; } stress(g, 5); return '괜히 물었다. 고칠 데를 세 가지나 들었다.'; }
      if (k === 'care') { tired(g, 6); if (L(g).job) L(g).job.merit = (L(g).job.merit ?? 0) + 1; return '한 달 내내 한 번 더 들여다보고 넘겼다. 실수가 줄었다.'; }
      return '모르는 척 지냈다. 그 뒤로 별말은 없었다.';
    },
  },
  {
    id: 'w_seek', theme: 'work', need: (g) => !jobNm(g),
    title: () => '하루 품',
    text: (g) => `${placeNm(g)} 장터 어귀에 하루 품 팔 사람을 찾는 수레가 섰다. 짐 나르는 일이다.`,
    choices: () => [{ label: '수레에 올라탄다', key: 'go' }, { label: '더 나은 일을 기다린다', key: 'wait' }],
    resolve(g, rng, s, k) {
      if (k === 'go') { const n = earn(g, rng.int(2, 5)); tired(g, 12); return `해 질 때까지 자루를 날랐다. 은화 ${n}닢. 어깨가 빨갛게 부었다.`; }
      if (rng.chance(0.3)) { const n = earn(g, rng.int(3, 6)); return `기다린 보람이 있었다. 오후에 글 아는 사람을 찾는 집이 있어 장부를 정리해 주고 은화 ${n}닢을 받았다.`; }
      stress(g, 4); return '기다리다 해가 졌다. 빈손이다.';
    },
  },
  {
    id: 'w_guild', theme: 'work', need: (g) => !jobNm(g),
    title: () => '게시판의 쪽지',
    text: () => '장터 게시판에 "손 빠른 사람 구함, 석 달"이라는 쪽지가 붙었다. 어디서 무슨 일인지는 적혀 있지 않다.',
    choices: () => [{ label: '적힌 곳을 찾아간다', key: 'go' }, { label: '수상하다. 그냥 둔다', key: 'no' }],
    resolve(g, rng, s, k) {
      if (k === 'go') { if (rng.chance(0.55)) { const n = earn(g, rng.int(4, 8)); return `염색집이었다. 석 달은 아니고 열흘 일이었지만 은화 ${n}닢을 받았다. 손톱 밑이 아직 파랗다.`; } lose(g, 1); stress(g, 4); return '찾아가 보니 먼저 소개비를 내라고 했다. 은화 한 닢을 날리고 나왔다.'; }
      return '그냥 지나쳤다. 다음 장날에 보니 쪽지는 없어졌다.';
    },
  },
  {
    id: 'w_skill', theme: 'work',
    title: () => '어깨너머',
    text: () => '오가는 길에 늘 지나치던 공방 앞에 오늘은 오래 서 있게 되었다. 늙은 장인이 손을 멈추고 들어와 보라고 한다.',
    choices: () => [{ label: '들어가 구경한다', key: 'in' }, { label: '갈 길을 간다', key: 'go' }],
    resolve(g, rng, s, k) {
      if (k === 'in') { gainStat(g, rng.pick(['sen', 'int']), 0.4); return '반나절을 앉아 손놀림을 봤다. 몇 가지는 내 일에도 쓸 수 있겠다. 나올 때 장인이 또 오라고 했다.'; }
      return '고개만 숙이고 지나갔다. 등 뒤에서 망치 소리가 이어졌다.';
    },
  },
  /* 살림 */
  {
    id: 'h_leak', theme: 'home', need: (g) => L(g).home !== 'street',
    title: () => '새는 지붕',
    text: () => '밤새 비가 오더니 천장에서 물이 떨어진다. 대야를 받쳐 두었지만 소리가 귀에 박힌다.',
    choices: (g) => [{ label: `사람을 불러 고친다 (은화 ${share(g, 0.1, 3, 25)}닢)`, key: 'pay' }, { label: '직접 지붕에 오른다', key: 'self' }, { label: '대야로 버틴다', key: 'wait' }],
    resolve(g, rng, s, k) {
      if (k === 'pay') { const n = share(g, 0.1, 3, 25); if (pay(g, n)) return `은화 ${n}닢. 지붕장이가 반나절 만에 기와를 갈았다. 그날 밤 처음으로 푹 잤다.`; return '부를 돈이 없었다. 대야를 하나 더 놓았다.'; }
      if (k === 'self') { if (check(rng, st(g, 'agi'), 42)) { gainStat(g, 'agi', 0.3); return '젖은 기와를 밟고 올라가 금 간 것 둘을 갈았다. 내려와 보니 손바닥이 다 까졌지만 물은 멎었다.'; } hurt(g, '지붕에서 미끄러져 삔 발목', 1); return '미끄러졌다. 처마 끝에 매달렸다가 떨어졌다. 발목을 삐었다. 물은 아직 샌다.'; }
      stress(g, 5); return '대야 소리를 들으며 한 철을 났다. 벽에 곰팡이가 피었다.';
    },
  },
  {
    id: 'h_price', theme: 'home',
    title: () => '오른 곡식 값',
    text: (g) => `${placeNm(g)} 장터에서 곡식 값이 한 달 새 눈에 띄게 올랐다. 더 오를 거라는 말도 있고, 곧 내릴 거라는 말도 있다.`,
    choices: (g) => [{ label: `미리 한 철 치를 사 둔다 (은화 ${share(g, 0.12, 3, 30)}닢)`, key: 'stock' }, { label: '덜 먹고 버틴다', key: 'tight' }, { label: '그때그때 산다', key: 'as' }],
    resolve(g, rng, s, k) {
      if (k === 'stock') { const n = share(g, 0.12, 3, 30); if (!pay(g, n)) return '쌓아 둘 돈이 없었다.'; if (rng.chance(0.55)) { stress(g, -4); return `은화 ${n}닢어치를 들였다. 다음 달 값이 더 올랐다. 광을 보면 마음이 놓인다.`; } return `은화 ${n}닢어치를 들였는데 다음 달 값이 내렸다. 쥐가 한 자루를 뚫었다.`; }
      if (k === 'tight') { stress(g, 6); gainStat(g, 'wil', 0.3); return '죽을 묽게 쑤었다. 배는 고팠지만 주머니는 지켰다.'; }
      lose(g, rng.int(1, 3)); return '그때그때 샀다. 비싸게 산 날도, 싸게 산 날도 있었다.';
    },
  },
  {
    id: 'h_mouse', theme: 'home', need: (g) => L(g).home !== 'street',
    title: () => '쥐',
    text: () => '찬장 안 자루에 구멍이 났다. 밤마다 벽 속에서 사각거린다.',
    choices: () => [{ label: '고양이를 얻어 온다', key: 'cat' }, { label: '덫을 놓는다', key: 'trap' }, { label: '구멍을 다 막는다', key: 'seal' }],
    resolve(g, rng, s, k) {
      if (k === 'cat') { stress(g, -5); return '장터 생선 장수가 새끼 고양이를 하나 줬다. 쥐는 줄었고, 대신 이불 위에 고양이가 잔다.'; }
      if (k === 'trap') { if (rng.chance(0.7)) return '사흘 만에 셋을 잡았다. 사각거림이 멎었다.'; return '덫에 내 손가락이 걸렸다. 쥐는 덫 옆에서 콩을 먹고 갔다.'; }
      tired(g, 6); return '진흙을 이겨 구멍을 하나하나 막았다. 한동안은 조용했다.';
    },
  },
  {
    id: 'h_cloth', theme: 'home',
    title: () => '해진 옷',
    text: () => '겨울 외투 팔꿈치가 뚫렸다. 기워 입기엔 너무 낡았고, 새로 맞추기엔 아깝다.',
    choices: (g) => [{ label: `새 옷을 맞춘다 (은화 ${share(g, 0.1, 4, 25)}닢)`, key: 'new' }, { label: '헌옷 장수에게 간다', key: 'used' }, { label: '기워 입는다', key: 'mend' }],
    resolve(g, rng, s, k) {
      if (k === 'new') { const n = share(g, 0.1, 4, 25); if (pay(g, n)) { gainStat(g, 'cha', 0.2); return `은화 ${n}닢. 새 옷을 입고 나서니 장터 사람들 인사가 달라졌다.`; } return '맞출 돈이 없었다.'; }
      if (k === 'used') { lose(g, rng.int(1, 3)); return '헌옷 장수 가판에서 남이 입던 외투를 골랐다. 주머니에 누군가의 편지 조각이 들어 있었다.'; }
      tired(g, 4); return '등잔 밑에서 천을 덧대 기웠다. 모양은 없지만 따뜻하다.';
    },
  },
  {
    id: 'h_save', theme: 'home', need: (g) => means(g) >= 20,
    title: () => '돈 단지',
    text: (g) => `모아 둔 돈이 은화 ${means(g)}닢쯤 된다. 단지에 두자니 불안하고, 맡기자니 믿을 데가 마땅치 않다.`,
    choices: () => [{ label: '마루 밑에 묻는다', key: 'bury' }, { label: '사원에 맡긴다', key: 'temple' }, { label: '조금 써서 살림을 바꾼다', key: 'spend' }],
    resolve(g, rng, s, k) {
      if (k === 'bury') { stress(g, -3); return '밤에 마루 한 칸을 뜯고 단지를 묻었다. 그 자리를 밟을 때마다 발끝이 조심스럽다.'; }
      if (k === 'temple') { lose(g, 1); stress(g, -5); return '사원 금고에 맡기고 은화 한 닢을 보관료로 냈다. 영수 패를 목에 걸었다.'; }
      const n = lose(g, Math.min(10, Math.round(means(g) * 0.1))); stress(g, -6); return `은화 ${n}닢으로 새 솥과 의자를 들였다. 집이 조금 사람 사는 곳 같아졌다.`;
    },
  },
  {
    id: 'h_garden', theme: 'home', need: (g) => L(g).home === 'own' || L(g).home === 'family' || L(g).home === 'rent',
    title: () => '빈 땅 한 뙈기',
    text: () => '집 뒤에 버려진 땅이 한 뙈기 있다. 잡초만 무성하다.',
    choices: () => [{ label: '푸성귀를 심는다', key: 'veg' }, { label: '꽃을 심는다', key: 'flower' }, { label: '그냥 둔다', key: 'leave' }],
    resolve(g, rng, s, k) {
      if (k === 'veg') { tired(g, 8); earn(g, rng.int(1, 3)); return '파와 상추를 심었다. 한 달 뒤 밥상이 푸르러졌고, 남은 건 이웃에 팔았다.'; }
      if (k === 'flower') { stress(g, -8); return '장터에서 얻은 씨앗을 뿌렸다. 여름에 노란 꽃이 피자 지나가던 사람들이 걸음을 늦췄다.'; }
      return '잡초는 잡초대로 자랐다. 여름엔 그 속에서 메뚜기가 뛰었다.';
    },
  },
  /* 이웃 (고장 사람들) */
  {
    id: 't_well', theme: 'town',
    title: () => '우물 청소',
    text: (g) => `${placeNm(g)} 우물물이 탁해졌다. 골목 사람들이 날을 잡아 함께 퍼내자고 한다.`,
    choices: () => [{ label: '두레박을 든다', key: 'join' }, { label: '먹을 걸 해 간다', key: 'food' }, { label: '바쁘다고 빠진다', key: 'skip' }],
    resolve(g, rng, s, k) {
      if (k === 'join') { tired(g, 12); deed(g, 'kind', 1, null); return '하루 종일 물을 퍼냈다. 바닥에서 녹슨 칼 한 자루와 동전 몇 닢이 나왔다. 저녁엔 다 같이 웃었다.'; }
      if (k === 'food') { lose(g, rng.int(1, 3)); deed(g, 'generous', 1, null); return '보리떡을 한 바구니 쪄 갔다. 일하던 사람들이 손을 털고 몰려들었다.'; }
      deed(g, 'kind', -0.5, null); return '빠졌다. 다음 날 우물가에서 인사가 조금 짧았다.';
    },
  },
  {
    id: 't_dog', theme: 'town',
    title: () => '떠돌이 개',
    text: () => '며칠째 같은 개가 문 앞에 앉아 있다. 갈비뼈가 드러났다.',
    choices: () => [{ label: '밥을 나눠 준다', key: 'feed' }, { label: '쫓아 보낸다', key: 'shoo' }],
    resolve(g, rng, s, k) {
      if (k === 'feed') { stress(g, -6); return '남은 국에 밥을 말아 줬다. 다음 날도 왔다. 그다음 날도. 이제는 내가 나가면 따라 나선다.'; }
      return '돌을 던지는 시늉을 했더니 꼬리를 내리고 갔다. 저녁에 골목 끝에서 다시 봤다.';
    },
  },
  {
    id: 't_fest', theme: 'town',
    title: () => '고장 잔치',
    text: (g) => `${placeNm(g)}에 잔치가 열린다. 광장에 천막이 서고, 춤판도 벌어진다고 한다.`,
    choices: () => [{ label: '춤판에 낀다', key: 'dance' }, { label: '구경만 한다', key: 'watch' }, { label: '잔치 일손을 돕는다', key: 'help' }],
    resolve(g, rng, s, k) {
      if (k === 'dance') { stress(g, -10); gainStat(g, 'cha', 0.3); return '발이 꼬였지만 아무도 신경 쓰지 않았다. 밤늦게까지 웃었다.'; }
      if (k === 'help') { tired(g, 8); deed(g, 'kind', 1, null); return '천막을 세우고 술통을 굴렸다. 다 끝나고 남은 고기를 한 보따리 얻었다.'; }
      stress(g, -4); return '가장자리에 서서 불빛을 봤다. 그것도 괜찮았다.';
    },
  },
  {
    id: 't_quarrel', theme: 'town',
    title: () => '담장 싸움',
    text: () => '골목 두 집이 담장 한 자를 두고 다툰다. 둘 다 나더러 증인을 서 달라고 한다.',
    choices: () => [{ label: '본 대로 말한다', key: 'true' }, { label: '둘을 앉혀 놓고 말린다', key: 'mediate' }, { label: '못 봤다고 한다', key: 'no' }],
    resolve(g, rng, s, k) {
      if (k === 'true') { deed(g, 'honest', 1, null); stress(g, 4); return '본 대로 말했다. 한 집은 고개를 끄덕였고, 한 집은 문을 쾅 닫았다.'; }
      if (k === 'mediate') { if (check(rng, st(g, 'cha'), 48)) { deed(g, 'kind', 1, '골목 싸움을 말린 사람이 있다더라'); return '술 한 병을 놓고 셋이 앉았다. 담장은 반 자씩 물리기로 했다.'; } stress(g, 6); return '말리다 양쪽에서 욕을 먹었다.'; }
      return '못 봤다고 했다. 둘 다 서운해했다.';
    },
  },
  {
    id: 't_stranger', theme: 'town',
    title: () => '길을 묻는 사람',
    text: () => '먼 데서 온 듯한 사람이 사원으로 가는 길을 묻는다. 말투가 낯설고 짐이 무거워 보인다.',
    choices: () => [{ label: '데려다준다', key: 'lead' }, { label: '손짓으로 알려 준다', key: 'point' }],
    resolve(g, rng, s, k) {
      if (k === 'lead') { tired(g, 4); if (rng.chance(0.4)) { const n = earn(g, rng.int(1, 4)); return `짐을 나눠 들고 사원까지 갔다. 그 사람이 고맙다며 은화 ${n}닢을 쥐여 주었다. 먼 남쪽 바다 이야기를 들었다.`; } return '사원까지 함께 걸었다. 그 사람 고향 이야기를 들었다. 바다가 보이는 곳이라 했다.'; }
      return '손가락으로 길을 알려 줬다. 그 사람은 두 번 절하고 갔다.';
    },
  },
  {
    id: 't_notice', theme: 'town',
    title: () => '광장의 방',
    text: (g) => `${placeNm(g)} 광장에 새 방이 붙었다. 다리를 고칠 돈을 집집마다 조금씩 걷는다고 한다.`,
    choices: (g) => [{ label: `내라는 만큼 낸다 (은화 ${share(g, 0.05, 2, 8)}닢)`, key: 'pay' }, { label: '더 낸다', key: 'more' }, { label: '모른 척한다', key: 'no' }],
    resolve(g, rng, s, k) {
      if (k === 'pay') { const n = share(g, 0.05, 2, 8); if (pay(g, n)) return `은화 ${n}닢을 냈다. 장부에 이름이 적혔다.`; return '낼 돈이 없었다. 다음에 내겠다고 했다.'; }
      if (k === 'more') { const n = share(g, 0.1, 4, 20); if (pay(g, n)) { deed(g, 'generous', 1, '다리 고칠 돈을 넉넉히 낸 사람이 있다더라'); return `은화 ${n}닢을 냈다. 다리 난간에 이름 새긴 돌이 하나 박혔다.`; } return '마음만큼 낼 돈이 없었다.'; }
      deed(g, 'generous', -0.5, null); return '모른 척했다. 다리는 몇 달 뒤 다른 사람들 돈으로 고쳐졌다.';
    },
  },
  /* 몸 */
  {
    id: 'b_back', theme: 'body',
    title: () => '결리는 허리',
    text: () => '아침에 일어나는데 허리가 뜨끔했다. 숙일 때마다 결린다.',
    choices: (g) => [{ label: `약초꾼에게 간다 (은화 ${share(g, 0.06, 2, 12)}닢)`, key: 'herb' }, { label: '사흘 쉰다', key: 'rest' }, { label: '참고 일한다', key: 'push' }],
    resolve(g, rng, s, k) {
      if (k === 'herb') { const n = share(g, 0.06, 2, 12); if (pay(g, n)) { g.player.fatigue = Math.max(0, (g.player.fatigue ?? 0) - 15); return `은화 ${n}닢. 쑥뜸을 뜨고 고약을 붙였다. 냄새는 지독했지만 닷새 만에 허리가 펴졌다.`; } return '갈 돈이 없었다. 뜨거운 돌을 수건에 싸서 댔다.'; }
      if (k === 'rest') { g.player.fatigue = Math.max(0, (g.player.fatigue ?? 0) - 20); stress(g, -4); return '사흘을 누워 지냈다. 천장 나뭇결을 다 외웠다. 허리는 나았다.'; }
      if (rng.chance(0.5)) { hurt(g, '삐끗한 허리', 2); return '참고 일하다 짐을 들던 중에 허리가 완전히 나갔다. 두 달은 고생하겠다.'; }
      gainStat(g, 'wil', 0.3); return '이를 악물고 버텼다. 열흘쯤 지나니 저절로 풀렸다.';
    },
  },
  {
    id: 'b_sleep', theme: 'body',
    title: () => '잠 못 드는 밤',
    text: () => '요즘 밤마다 잠이 오지 않는다. 눈을 감으면 이런저런 생각이 꼬리를 문다.',
    choices: () => [{ label: '밤 산책을 한다', key: 'walk' }, { label: '술 한 잔 하고 잔다', key: 'drink' }, { label: '생각을 종이에 적는다', key: 'write' }],
    resolve(g, rng, s, k) {
      if (k === 'walk') { stress(g, -8); return '달 밝은 골목을 한 바퀴 돌았다. 개 짖는 소리, 먼 데 노랫소리. 돌아와 누우니 잠이 왔다.'; }
      if (k === 'drink') { lose(g, 1); if (rng.chance(0.6)) { stress(g, -5); return '한 잔이 두 잔이 되었지만 잠은 잘 왔다.'; } tired(g, 8); return '세 잔째에 정신이 맑아졌다. 날이 밝도록 천장만 봤다.'; }
      gainStat(g, 'int', 0.3); stress(g, -6); return '떠오르는 걸 다 적었다. 적고 보니 별것 아닌 것도 많았다.';
    },
  },
  {
    id: 'b_walk', theme: 'body',
    title: () => '굳은 몸',
    text: () => '오랜만에 뛰어 보았더니 숨이 턱까지 찬다. 몸이 예전 같지 않다.',
    choices: () => [{ label: '새벽마다 뛴다', key: 'run' }, { label: '나무를 패며 몸을 푼다', key: 'wood' }, { label: '나이 탓이라 여긴다', key: 'age' }],
    resolve(g, rng, s, k) {
      if (k === 'run') { tired(g, 10); gainStat(g, 'agi', 0.4); return '한 달을 새벽마다 강둑을 뛰었다. 처음엔 다리가 후들거렸는데 끝 무렵엔 숨이 덜 찼다.'; }
      if (k === 'wood') { tired(g, 10); gainStat(g, 'str', 0.4); return '장작을 한 수레 팼다. 팔이 저렸지만 겨울 땔감이 쌓였다.'; }
      stress(g, 3); return '그러려니 했다. 계단 앞에서 한숨이 나오는 날이 늘었다.';
    },
  },
  {
    id: 'b_tooth', theme: 'body',
    title: () => '이앓이',
    text: () => '어금니가 욱신거린다. 찬물만 마셔도 머리까지 울린다.',
    choices: (g) => [{ label: `이 뽑는 사람에게 간다 (은화 ${share(g, 0.05, 2, 10)}닢)`, key: 'pull' }, { label: '정향을 문다', key: 'clove' }, { label: '참는다', key: 'bear' }],
    resolve(g, rng, s, k) {
      if (k === 'pull') { const n = share(g, 0.05, 2, 10); if (pay(g, n)) return `은화 ${n}닢. 장터 한구석에서 집게로 뽑았다. 눈물이 쏙 빠졌지만 그날 밤은 잘 잤다.`; return '갈 돈이 없었다. 정향을 물었다.'; }
      if (k === 'clove') { lose(g, 1); stress(g, -2); return '정향 한 줌을 사서 물었다. 혀가 얼얼하지만 통증은 무뎌졌다.'; }
      stress(g, 8); return '참았다. 보름 동안 한쪽으로만 씹었다.';
    },
  },
  {
    id: 'b_bath', theme: 'body',
    title: () => '목욕탕',
    text: (g) => `${placeNm(g)}에 새 목욕탕이 문을 열었다. 뜨거운 물에 몸을 담그는 데 은화 한 닢이라고 한다.`,
    choices: () => [{ label: '가 본다 (은화 1닢)', key: 'go' }, { label: '개울물로 충분하다', key: 'no' }],
    resolve(g, rng, s, k) {
      if (k === 'go') { if (pay(g, 1)) { g.player.fatigue = Math.max(0, (g.player.fatigue ?? 0) - 12); stress(g, -8); return '뜨거운 물에 들어가자 온몸이 녹았다. 옆 사람들이 고장 소문을 나누는 소리를 들으며 졸았다.'; } return '은화 한 닢이 없었다. 문 앞에서 김만 보고 왔다.'; }
      return '개울에서 찬물로 씻었다. 정신이 번쩍 들었다.';
    },
  },
  {
    id: 'b_eat', theme: 'body',
    title: () => '입맛',
    text: () => '요즘 무엇을 먹어도 맛이 없다. 끼니를 거르는 날이 늘었다.',
    choices: () => [{ label: '장터에서 처음 보는 음식을 사 먹는다', key: 'try' }, { label: '어릴 적 먹던 걸 직접 끓인다', key: 'old' }, { label: '그냥 거른다', key: 'skip' }],
    resolve(g, rng, s, k) {
      if (k === 'try') { lose(g, rng.int(1, 2)); if (rng.chance(0.6)) { stress(g, -6); return '남쪽 사람들이 파는 매운 꼬치를 먹었다. 혀가 놀라니 입맛이 돌아왔다.'; } tired(g, 6); return '처음 보는 생선 절임을 먹고 밤새 배를 움켜쥐었다.'; }
      if (k === 'old') { stress(g, -8); return '보리죽에 말린 나물을 넣고 끓였다. 어머니 맛은 아니었지만 비슷했다. 두 그릇을 먹었다.'; }
      tired(g, 6); return '거르고 일했다. 해 질 녘 손이 떨렸다.';
    },
  },
];

/* ---------- 고비 철 띠 글 (54단계): 갈래마다 몇 줄 더, 한 삶에 같은 줄 세 번 넘지 않게 ---------- */
export const CRISIS_BAND = {
  job: [
    '남의 일터 앞을 지날 때 걸음이 느려진다.',
    '아침 종소리가 들려도 갈 데가 없다. 이불을 걷는 손이 무겁다.',
    '아는 얼굴마다 일 없느냐고 묻는다. 묻는 쪽이 더 민망하다.',
    '쓸 데 없는 것부터 줄인다. 무엇이 쓸 데 없는지가 날마다 바뀐다.',
    '장터 게시판 쪽지를 외울 지경이다.',
    '손이 근질거린다. 일이 없으니 몸이 먼저 안다.',
  ],
  chance: [
    '꿈에서도 셈을 한다. 깨면 숫자가 남아 있다.',
    '좋은 날은 다 될 것 같고, 나쁜 날은 다 틀린 것 같다.',
    '사람들이 내 얼굴을 보고 무슨 좋은 일 있느냐고 묻는다. 아직 모른다.',
    '걸어 둔 것이 마음 한구석을 늘 당긴다.',
    '한 번 더 따져 보고, 또 한 번 더 따져 본다.',
    '잘될 때 무엇부터 할지 생각하다가 고개를 젓는다. 아직 이르다.',
  ],
  sick: [
    '죽 한 그릇 비우는 게 이달의 자랑이다.',
    '밤마다 식은땀에 깬다. 창밖이 밝아 오면 안도한다.',
    '약 냄새가 옷에 배었다.',
    '누워서 듣는 바깥소리가 유난히 크다.',
    '한 걸음, 또 한 걸음. 문지방이 산처럼 높다.',
    '아픈 데를 손으로 짚어 보는 버릇이 생겼다.',
  ],
  move: [
    '짐 꾸러미를 묶었다 풀었다 한다.',
    '정 붙인 것들이 하나하나 눈에 밟힌다.',
    '떠나는 꿈과 남는 꿈을 번갈아 꾼다.',
    '남의 말이 다 내 이야기 같다.',
    '창밖 길이 어디까지 이어지는지 처음으로 궁금하다.',
    '이 고장 흙냄새를 오래 맡는다. 마지막일지도 몰라서.',
  ],
  family: [
    '집 안 공기가 무겁다. 웃음소리가 드물다.',
    '식구들 얼굴을 살피는 게 하루 일이 되었다.',
    '밤늦게 부엌에서 혼자 앉아 있는 날이 늘었다.',
    '남의 집 일 같던 일이 내 집 문턱을 넘었다.',
    '말 한마디를 고르는 데 한참 걸린다.',
    '모두 괜찮다고 한다. 아무도 괜찮지 않다.',
  ],
  war: [
    '먼 데서 연기가 오른다. 어느 마을일까.',
    '장터에 쇠붙이 값이 뛰었다. 다들 칼을 산다.',
    '밤에 말발굽 소리가 나면 등잔을 끈다.',
    '이름 모를 병사들이 지나간 자리에 발자국이 깊다.',
    '전쟁 이야기를 안 하려 해도 결국 그 이야기로 끝난다.',
    '곡식을 몇 군데 나눠 숨겼다.',
  ],
};
/** 이번 달 고비 띠 글: 갈래의 정해진 줄과 덧줄 가운데 이 삶에서 덜 본 것 */
export function pickCrisisLine(g, a, rng, base) {
  const n = (a.lineN ??= {});
  const pool = [base, ...(CRISIS_BAND[a.kind] ?? [])].filter(Boolean);
  if (!pool.length) return null;
  // 첫 달·마지막 달의 정해진 줄은 그 고비의 처지를 말하니 처음 볼 때는 그 줄을 먼저
  const least = Math.min(...pool.map((s) => n[key(s)] ?? 0));
  const pick = base && (n[key(base)] ?? 0) === least ? base : rng.pick(pool.filter((s) => (n[key(s)] ?? 0) === least));
  n[key(pick)] = (n[key(pick)] ?? 0) + 1;
  return pick;
}
