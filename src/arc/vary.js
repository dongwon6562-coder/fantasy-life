// 일·생산·장사·단련 결과 글이 해마다 달라지게 (53단계 도우미4).
// 같은 할 일을 오래 하면 같은 글이 수백 번 떴다. 이 고리는 한 달 결과 가운데 일 쪽 글이
// 이 삶에서 이미 본 글이면 뒤에 짧은 한두 문장을 붙인다:
//  - 올해의 일터 사정: 해마다 하나를 골라, 철마다 한 마디씩 이어지는 작은 이야기 (해마다 다른 일)
//  - 고비 철이면 그 고비가 일하는 손에 얹힌 무게
//  - 그 밖엔 철(달)의 풍경 한 마디 + 내 곁 사람이나 손에 익은 일 한 마디
// 55단계: 쉬기·옥살이·찾아가기·잠자리 글도 같은 꼬리를 단다(한 삶 결과 글 되풀이의 대부분이 이쪽이었다).
//  꼬리는 철 풍경(옥살이는 옥 안의 철) + 손에 익은 일·나이·고장·곁 사람 한 마디. 붙인 글도 본 적 있으면 다른 꼬리로 다시 고른다.
import { HOOKS } from '../hooks.js';
import { J } from '../narrative/text.js';
import { A, mi, grown, spouseOf, kidsOf, friendOf, ageOf, ownRng } from './state.js';
import { L } from '../adventure/core.js';
import { PLACES, bornIn } from '../places.js';
import { playerAge } from '../game.js';
import { isTown } from '../narrative/setting.js';

const TRAIN = /^(train_body|meditate|study|sword_|magic_|spell_study|sw_form|sp_chant|school_study|law_study|research|harfen_dojo|leocast_dojo|harfen_library|leocast_library)/;
const TRADE = /^(trade_|open_shop|shop_manage|estate_|household_|house_|credit_|era_shop|company_manage|inn_manage)|_(sell|market|shop)$/;
const WORK = /^(work|day_labor|help_home|inn_|farm_|nature_|herd_(work|tend)|harbor_|cloth_|mine_|fo_|builder_|carrier_|hunter_go|cuisine_|brew_|apo_|herbs|voc_|af_|sv_|ut_|works_labor|poor_labor|frontier_work|cloister_(work|labor)|ld_work|sc_(copy|job)|mj_tutor|tower_(craft|duty)|shipyard|sea_deck|wilds_hunt|watch_gate|order_duty|beast_care)/;
const JAIL = /^jail_/;
const BOND = /^bondage_/;
export const catOf = (id, name) => (!id ? (name === '잠자리' ? 'lodge' : null) : id === 'rest' ? 'rest' : id === 'visit' ? 'visit' : JAIL.test(id) ? 'jail' : BOND.test(id) ? 'bond' : TRADE.test(id) ? 'trade' : TRAIN.test(id) ? 'train' : WORK.test(id) ? 'work' : null);
// 일·장사·단련 (53단계 몫, 재는 도구가 따로 센다)
export const WORK_CATS = new Set(['work', 'trade', 'train']);

// 달마다 철의 풍경 (한 달에 둘). 도시·항구에서는 MONTH_CITY에서 같은 달 것을 고른다(62단계: 왕도에서 '보리 이삭'이 패던 일)
const MONTH = [
  null,
  ['손끝이 얼어 입김으로 녹여 가며 했다', '처마 고드름이 하나씩 떨어지는 소리가 났다'],
  ['아침마다 마당 물동이에 살얼음이 끼었다', '눈 녹은 물이 골목을 따라 흘렀다'],
  ['볕 드는 담 밑에 쑥이 올라왔다', '바람 끝이 조금 순해졌다'],
  ['살구꽃이 지고 연둣빛이 번졌다', '봄비가 사흘 내려 길이 질척거렸다'],
  ['해가 길어져 저녁 먹고도 훤했다', '보리 이삭이 패기 시작했다'],
  ['장맛비가 지붕을 두드렸다', '모깃불 연기가 저녁마다 마을에 깔렸다'],
  ['한낮엔 그늘 한 뼘이 아쉬웠다', '매미 소리가 귀를 먹먹하게 했다'],
  ['땀이 마를 새가 없었다', '저녁 소나기가 지나가자 흙냄새가 올라왔다'],
  ['아침저녁으로 선선해졌다', '들판이 누렇게 익어 갔다'],
  ['감나무 가지가 휘었다', '장작 패는 소리가 집집마다 들렸다'],
  ['서리가 내려 풀잎이 하얬다', '해가 짧아져 일을 서둘렀다'],
  ['첫눈이 흩날렸다', '해 질 녘이면 굴뚝마다 연기가 올랐다'],
];
const MONTH_CITY = [
  null,
  ['손끝이 얼어 입김으로 녹여 가며 했다', '지붕 고드름이 골목으로 떨어지는 소리가 났다'],
  ['아침마다 물통에 살얼음이 끼었다', '눈 녹은 물이 돌길 틈을 따라 흘렀다'],
  ['볕 드는 담 밑에 빨래가 하나둘 널렸다', '바람 끝이 조금 순해졌다'],
  ['창가 화분에 싹이 돋았다', '봄비가 사흘 내려 골목이 질척거렸다'],
  ['해가 길어져 저녁 먹고도 훤했다', '장터에 햇나물 바구니가 나왔다'],
  ['장맛비가 지붕을 두드렸다', '비가 그치자 하수구 냄새가 올라왔다'],
  ['한낮엔 그늘 한 뼘이 아쉬웠다', '데워진 돌길이 밤까지 식지 않았다'],
  ['땀이 마를 새가 없었다', '저녁 소나기에 다들 처마 밑으로 뛰었다'],
  ['아침저녁으로 선선해졌다', '햇곡식을 실은 수레가 줄지어 들어왔다'],
  ['장터에 사과와 밤이 쌓였다', '장작 장수가 골목을 돌며 외쳤다'],
  ['아침 지붕들이 서리로 하얬다', '해가 짧아져 일을 서둘렀다'],
  ['첫눈이 흩날렸다', '해 질 녘이면 굴뚝마다 연기가 올랐다'],
];
// 갈래별 손에 익은 일 한 마디
const HAND = {
  work: [
    '손이 먼저 알아서 움직였다', '같이 일하는 사람이 새로 왔다가 사흘 만에 그만두었다', '연장 자루를 새로 갈아 끼웠다',
    '일을 마치고 우물가에서 손을 씻는데 물이 유난히 차가웠다', '옆 사람과 말 한마디 없이 하루를 보냈다', '실수를 하나 했는데 아무도 몰랐다',
    '처음 배울 때 혼나던 일이 생각났다', '오늘은 일이 유난히 잘 풀렸다', '일하는 사이 노래를 흥얼거리다 들켰다', '어깨가 결렸다. 나이를 먹는다',
  ],
  trade: [
    '셈이 한 닢 맞지 않아 한참을 다시 셌다', '단골 하나가 이사를 간다며 인사하러 왔다', '값을 깎으려는 손님과 한참 실랑이했다',
    '장부 귀퉁이가 닳아 새 장부를 샀다', '처음 보는 상인이 물건을 보고 갔다', '저울추 하나를 새로 맞췄다', '외상값을 받으러 두 집을 돌았다',
    '이웃 가게 주인과 값을 맞추자는 말이 오갔다', '먼 고장 물건 시세를 묻는 사람이 많았다',
  ],
  train: [
    '어제보다 숨이 조금 덜 찼다', '같은 동작을 백 번 되풀이하니 하나가 달랐다', '몸이 굳어 처음부터 다시 풀었다',
    '잘 안 되는 대목에서 오래 멈춰 있었다', '구경하던 아이 하나가 따라 했다', '스승의 말 한마디가 이제야 알아들렸다',
    '오늘은 마음이 들떠 잘 되지 않았다', '끝내고 나니 손바닥에 새 굳은살이 앉았다', '한 번도 쉬지 않고 끝까지 해냈다',
  ],
};
// 55단계: 쉬기·옥살이·찾아가기·잠자리
Object.assign(HAND, {
  rest: [
    '낮잠에서 깨니 해가 한 뼘 기울어 있었다', '오랜만에 손톱을 깎고 머리를 감았다', '창가에 앉아 지나가는 사람들 발소리를 셌다',
    '해진 옷 단을 꿰맸다', '아무것도 안 하니 오히려 하루가 길었다', '묵은 편지를 꺼내 다시 읽었다', '부엌에서 오래 끓인 국을 천천히 먹었다',
    '처마 밑 거미줄에 이슬이 맺힌 걸 한참 보았다', '골목 아이들 노는 소리를 들으며 졸았다', '등을 펴고 누우니 뼈마디가 소리를 냈다',
    '시장 끝 국숫집에서 국수 한 그릇을 사 먹었다', '오래 미뤄 둔 신발을 기웠다', '눈을 감고 지난 몇 해를 하나씩 떠올렸다',
  ],
  jail: [
    '옆방 죄수가 밤새 같은 노래를 불렀다', '벽에 금을 하나 더 그었다', '간수가 바뀌었다. 새 간수는 말이 없다',
    '죽 그릇에 오늘은 콩이 몇 알 떠 있었다', '창살 그림자로 시간을 가늠했다', '쥐 한 마리가 이제 내 발치까지 와서 앉는다',
    '바깥 종소리를 세며 날을 셌다', '누군가 벽 너머로 두드려 말을 걸었다', '짚단을 뒤집어 깔았다. 냄새는 그대로다',
    '손바닥 굳은살을 손톱으로 뜯었다', '꿈에서 고향 길을 걸었다',
  ],
  bond: [
    '주인집 부엌에서 식은 죽을 받아먹었다', '같이 묶인 사람 하나가 밤새 고향 말로 중얼거렸다', '발목에 앉은 쇠 자국을 헝겊으로 감았다',
    '감독이 바뀌었다. 새 감독은 말보다 채찍이 빠르다', '셈해 보니 여기 온 지도 꽤 되었다', '잠자리 짚을 뒤집어 깔았다. 냄새는 그대로다',
    '누군가 달아났다가 이틀 만에 붙잡혀 왔다', '꿈에서 고향 길을 걸었다', '손바닥 굳은살을 손톱으로 뜯었다', '주인집 아이가 몰래 빵 한 쪽을 두고 갔다',
  ],
  visit: [
    '돌아오는 길에 노을이 길었다', '헤어질 때 다음 장날을 약속했다', '그 집 개가 이제 나를 보고 짖지 않는다',
    '찻잔이 식을 때까지 이야기가 끝나지 않았다', '옛날 이야기가 나오자 둘 다 말이 많아졌다', '대문 앞에서 한참을 더 서서 이야기했다',
    '싸 준 떡을 들고 돌아왔다', '오는 길에 같은 이야기를 혼자 다시 떠올리며 웃었다',
  ],
  lodge: [
    '밤새 옆방 코 고는 소리가 들렸다', '창틈으로 새는 바람을 헝겊으로 막았다', '빗소리에 몇 번이나 깼다',
    '이불을 털어 볕에 널었다', '새벽 닭 울음에 눈을 떴다', '처마 밑 고양이와 자리를 나눠 썼다',
  ],
});
// 옥 안의 철
// 차례는 seasonIdx를 따른다: 봄·여름·가을·겨울 (전에는 겨울이 맨 앞이라 옥 안의 철이 한 철씩 어긋났다)
const JAIL_MONTH = [
  ['창살 틈으로 들어온 바람이 조금 순해졌다', '어디선가 꽃 냄새가 실려 왔다', '벽 틈에 풀 한 포기가 돋았다'],
  ['옥 안이 찜통 같았다', '모기가 밤새 귀 옆에서 울었다', '물 한 바가지가 귀했다'],
  ['바깥에서 낙엽 쓰는 소리가 들렸다', '밤이 길어졌다', '창살에 서리가 앉았다'],
  ['돌벽에 성에가 끼었다', '입김이 하얗게 피었다', '짚을 한 줌 더 달라고 빌었다'],
];
// 묶인 몸의 철 (봄·여름·가을·겨울)
const BOND_MONTH = [
  ['언 땅이 풀려 일이 늘었다', '담 너머로 꽃 핀 가지가 보였다', '비를 맞으며 짐을 날랐다'],
  ['해가 길어 일도 길었다', '땀에 젖은 옷이 마를 새가 없었다', '물통 앞에 줄을 서서 한 모금씩 마셨다'],
  ['주인집 곳간이 차는 것을 지켜보았다', '찬 바람에 헌 옷 솔기가 벌어졌다', '밤이 길어져 잠은 조금 더 잤다'],
  ['헛간 틈으로 눈이 들이쳤다', '언 손을 가축 등에 대고 녹였다', '짚 속에 몸을 묻고 잤다'],
];
// 나이에 따른 한 마디
const AGE = {
  young: ['몸은 아직 쌩쌩하다', '하고 싶은 일이 많아 마음이 바빴다', '젊은 날이 이렇게 가는구나 싶었다'],
  mid: ['허리가 예전 같지 않다', '이제 하루를 아껴 쓰는 법을 안다', '거울 속 얼굴에 주름이 하나 늘었다'],
  old: ['계단 하나에도 숨을 골랐다', '옛 동무들 얼굴이 하나둘 떠올랐다', '손등에 검버섯이 늘었다', '젊은이들 웃음소리가 듣기 좋았다'],
};
const ageBand = (g) => { const y = playerAge(g); return y < 30 ? 'young' : y < 50 ? 'mid' : 'old'; };
// 고장 이름이 든 한 마디
function placeLine(g, rng) {
  const nm = PLACES[L(g).place]?.name;
  if (!nm) return null;
  const born = bornIn(g) === L(g).place;
  return rng.pick([`${nm} 골목 냄새가 이제 몸에 뱄다`, `${nm} 장터 소리가 멀리서 들렸다`, born ? `${nm}에서 나고 자란 날들이 문득 떠올랐다` : `${nm}에 온 지도 꽤 되었다`, `${nm} 하늘에 새 떼가 지나갔다`, `${nm} 사람들 말투가 이제 귀에 익었다`]);
}

// 곁 사람 한 마디 (이름이 들어가 해마다 달라진다)
function nearLine(g, rng) {
  const sp = spouseOf(g), kid = kidsOf(g).filter((k) => ageOf(k) >= 4 && ageOf(k) < 16), f = friendOf(g);
  const out = [];
  if (sp) out.push(`돌아오니 ${J(sp.name, '이/가')} 국을 데워 두었다`, `${J(sp.name, '과/와')} 오늘 일을 이야기하다 같이 웃었다`, `${J(sp.name, '이/가')} 손등 갈라진 데에 기름을 발라 주었다`);
  if (kid.length) { const k = rng.pick(kid); out.push(`${J(k.name, '이/가')} 옆에서 흉내를 냈다`, `${J(k.name, '이/가')} 마중을 나와 있었다`, `저녁에 ${k.name}에게 오늘 일을 들려주었다`); }
  if (f) out.push(`${J(f.name, '이/가')} 지나가다 들러 한참 수다를 떨었다`, `일 끝나고 ${J(f.name, '과/와')} 한잔했다`);
  return out.length ? rng.pick(out) : null;
}

// 올해의 일터 사정: 해마다 하나. beats는 철마다(봄·여름·가을·겨울) 한 마디씩.
const YEAR = {
  work: [
    { id: 'apprentice', beats: ['새 견습이 하나 들어왔다. 연장 잡는 손이 서툴다', '견습 아이가 이제 제법 거든다', '견습 아이가 손을 크게 다쳤다. 내가 싸매 주었다', '견습 아이가 고맙다며 말린 과일을 들고 왔다'] },
    { id: 'price', beats: ['올봄엔 재료값이 올랐다는 말이 돈다', '재료가 모자라 일이 자꾸 끊긴다', '먼 데서 재료를 실은 수레가 들어와 숨통이 트였다', '한 해를 돌아보니 그래도 버텼다'] },
    { id: 'rival', beats: ['길 건너에 같은 일을 하는 집이 새로 생겼다', '건너편 집이 값을 낮췄다. 손님 몇이 그리로 갔다', '건너편 주인이 찾아와 같이 값을 맞추자고 했다', '건너편 집과 이제는 인사하고 지낸다'] },
    { id: 'tool', beats: ['새 연장 이야기가 들려왔다. 일이 반으로 준다고', '새 연장을 하나 들였다. 손에 익지 않는다', '새 연장이 손에 익었다. 일이 빨라졌다', '예전 연장은 벽에 걸어 두었다. 버리기는 아깝다'] },
    { id: 'master', beats: ['일터 어른이 기침을 자주 한다', '일터 어른이 자리를 비우는 날이 늘었다. 내가 대신 맡는 일이 생겼다', '어른이 내 일솜씨를 한참 보다가 고개를 끄덕였다', '어른이 내년부터는 네 몫을 늘리겠다고 했다'] },
    { id: 'order', beats: ['영주관에서 큰 일감이 들어올지 모른다는 말이 돈다', '큰 일감이 들어왔다. 다들 밤까지 일한다', '큰 일감을 넘겼다. 품삯에 웃돈이 붙었다', '큰 일 하나를 해낸 해였다'] },
    { id: 'weather', beats: ['겨울이 길어 일이 늦게 시작되었다', '여름 가뭄에 일손이 놀았다', '가을에 밀린 일이 한꺼번에 몰렸다', '해를 넘기며 그래도 굶지는 않았다고 서로 말했다'] },
  ],
  trade: [
    { id: 'road', beats: ['북쪽 길이 막혀 물건이 늦게 온다', '물건이 모자라 값이 올랐다. 사려는 사람이 줄었다', '길이 다시 열려 수레가 줄지어 들어왔다', '한 해 장부를 덮으며 길이 곧 장사라는 걸 다시 배웠다'] },
    { id: 'regular', beats: ['새 단골이 하나 생겼다. 셈이 깔끔한 사람이다', '단골이 친척까지 데려왔다', '단골이 외상을 부탁했다. 들어주었다', '단골이 외상을 갚으며 덤까지 얹어 주었다'] },
    { id: 'tax', beats: ['장터 세금이 오른다는 방이 붙었다', '세금 걷는 관리가 장부를 뒤졌다', '상인들이 모여 세금을 줄여 달라는 글을 올렸다', '세금은 반만 올랐다. 다들 그나마 다행이라고 했다'] },
    { id: 'fashion', beats: ['도시에서 새 물건이 유행한다는 말이 들렸다', '그 물건을 찾는 손님이 하나둘 온다', '그 물건을 조금 들여놓았더니 금세 나갔다', '유행이 지나자 남은 물건을 싸게 넘겼다'] },
    { id: 'thief', beats: ['장터에 소매치기가 돈다는 말이 있다', '이웃 가게가 털렸다', '밤에 가게 문을 두 번 확인하고 잔다', '도둑이 잡혔다는 소식에 장터가 들썩였다'] },
  ],
  train: [
    { id: 'wall', beats: ['한동안 늘지 않는 벽에 부딪혔다', '벽 앞에서 같은 데를 맴돈다', '어느 날 문득 벽 하나를 넘었다', '넘고 보니 다음 벽이 보인다'] },
    { id: 'rival', beats: ['같이 수련하는 사람이 하나 생겼다', '그 사람이 나보다 앞서 나간다. 속이 탄다', '그 사람과 겨루어 처음으로 이겼다', '그 사람과 이제 서로 고칠 데를 일러 준다'] },
    { id: 'body', beats: ['봄에 무릎이 시큰거렸다', '무릎을 아끼며 다른 데를 단련했다', '무릎이 나았다. 그동안 단련한 데가 단단해졌다', '몸을 아끼는 법도 수련이라는 걸 알았다'] },
    { id: 'book', beats: ['오래된 수련서 한 권을 얻었다', '수련서 글이 어려워 하루 한 쪽씩 읽는다', '수련서 한 대목을 몸으로 알아들었다', '수련서를 다 읽었다. 닳은 책장이 손에 익었다'] },
  ],
};
const seasonIdx = (m) => (m >= 3 && m <= 5 ? 0 : m >= 6 && m <= 8 ? 1 : m >= 9 && m <= 11 ? 2 : 3);

// 고비 철이면 일하는 손에도 그 무게가 얹힌다
const CRISIS = {
  job: ['남의 일을 거들면서도 머릿속은 내 일자리 생각뿐이었다', '연장을 쥐니 잃은 일터가 생각났다'],
  chance: ['손은 일을 하는데 마음은 걸어 둔 일에 가 있었다', '셈을 하다가도 그 일 생각에 손이 멈췄다'],
  sick: ['몸이 무거워 반나절 만에 손을 놓았다', '기침 때문에 몇 번이나 쉬어 가며 했다'],
  move: ['이 일도 여기서 하는 마지막일까 하는 생각이 들었다', '정든 일터 구석구석이 새삼 눈에 들어왔다'],
  family: ['일하는 내내 집 걱정이 떠나지 않았다', '일을 서둘러 마치고 집으로 달려갔다'],
  war: ['멀리서 북소리가 들릴 때마다 손이 멈췄다', '병사들이 지나갈 때마다 다들 고개를 숙였다'],
};

// 32비트 해시 (본 글 기록용)
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
const norm = (t) => String(t ?? '').replace(/\d+(\.\d+)?/g, '#').replace(/\s+/g, ' ').trim();
const SEEN_MAX = 1200;
function seenBefore(a, key) {
  const h = hash(key);
  if (a.seen[h]) return true;
  a.seen[h] = 1;
  if (++a.seenN > SEEN_MAX) { const ks = Object.keys(a.seen); for (const k of ks.slice(0, ks.length - SEEN_MAX / 2)) delete a.seen[k]; a.seenN = Object.keys(a.seen).length; }
  return false;
}
function yearStory(g, a, cat) {
  const y = g.date.year;
  if (!a.year || a.year.y !== y) a.year = { y, pick: {}, told: {} };
  if (!a.year.pick[cat]) { const r = ownRng(g, cat.length * 31 + y); a.year.pick[cat] = r.pick(YEAR[cat]).id; }
  return YEAR[cat].find((s) => s.id === a.year.pick[cat]);
}
const end = (s) => (/[.!?]$/.test(s) ? s : `${s}.`);

/** 한 결과 글에 붙일 꼬리 (없으면 null) */
export function tailFor(g, rng, cat, a) {
  const m = g.date.month, si = seasonIdx(m);
  if (WORK_CATS.has(cat)) {
    // 올해의 일터 사정: 철마다 한 번
    const story = yearStory(g, a, cat), tk = `${cat}${si}`;
    // 겨울 마디는 한 해를 맺는 말이라 12월에만 (1·2월에 '한 해를 돌아보니'가 먼저 나오던 일)
    if (story && (si !== 3 || m === 12) && !a.year.told[tk]) { a.year.told[tk] = 1; return end(story.beats[si]); }
    if (a.phase === 'crisis' && CRISIS[a.kind] && !a.year.told[`c${mi(g)}`]) { a.year.told[`c${mi(g)}`] = 1; return end(rng.pick(CRISIS[a.kind])); }
  }
  const mon = end(rng.pick(cat === 'jail' ? JAIL_MONTH[si] : cat === 'bond' ? BOND_MONTH[si] : isTown(g) ? MONTH_CITY[m] : MONTH[m]));
  const r = rng.next();
  let second = null;
  const shut = cat === 'jail' || cat === 'bond';
  if (!shut && r < 0.3) second = nearLine(g, rng);
  else if (r < 0.45) second = rng.pick(AGE[ageBand(g)]);
  else if (!shut && r < 0.6) second = placeLine(g, rng);
  return `${mon} ${end(second ?? rng.pick(HAND[cat]))}`;
}

const peek = (a, key) => !!a.seen[hash(key)];
const join = (text, t) => {
  // 끝에 붙은 '(솜씨 +0.3)' 같은 오른 값은 맨 뒤에 남긴다
  const m = /\s*\([^()]*[+-]\d[^()]*\)\s*$/.exec(text);
  return m ? `${text.slice(0, m.index)} ${t}${text.slice(m.index)}` : `${text} ${t}`;
};
// afterActions 맨 끝에 건다 (content.js에서 arc를 맨 뒤에 불러온다)
export function varyResults(g, rng, results) {
  if (!grown(g) || !Array.isArray(results)) return;
  const a = A(g), r2 = ownRng(g, 7);
  for (const r of results) {
    const cat = catOf(r?.id, r?.name);
    if (!cat || typeof r.text !== 'string' || !r.text) continue;
    const id = r.id ?? r.name;
    if (!seenBefore(a, `${id}|${norm(r.text)}`)) continue;
    // 꼬리를 붙인 글도 본 적 있으면 다른 꼬리로 (몇 번까지만)
    for (let i = 0; i < 6; i++) {
      const t = tailFor(g, r2, cat, a);
      if (!t) break;
      const out = join(r.text, t), k = `${id}|${norm(out)}`;
      if (!peek(a, k) || i === 5) { seenBefore(a, k); r.text = out; break; }
    }
  }
}
HOOKS.afterActions.push(varyResults);
