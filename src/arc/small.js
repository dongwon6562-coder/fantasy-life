// 작은 고비 (53단계 도우미4): 조용한 철에 한 해 한 번쯤, 한 달짜리로 손에 땀 쥐는 일.
// 밤도둑·이웃집 불·빚보증·주운 돈주머니·떠돌이 아이·술집 칼부림·무너진 다리. 고른 것은 돈·몸·평판에 남는다.
import { L, tired, stress, check } from '../adventure/core.js';
import { gainStat } from '../game.js';
import { J } from '../narrative/text.js';
import { PLACES } from '../places.js';
import { deed } from '../repute/index.js';
import { friendOf, fond, byPid, means, share, pay, lose, earn } from './state.js';

const st = (g, id) => g.player.stats?.[id] ?? 30;
const placeNm = (g) => PLACES[L(g).place]?.name ?? '이 고장';

export const SMALL = [
  {
    id: 'thief',
    title: () => '밤손님',
    text: () => '한밤중에 부엌 쪽에서 무언가 넘어지는 소리가 났다. 문틈으로 보니 낯선 그림자가 돈 단지를 안고 창문으로 나가려 한다.',
    choices: () => [{ label: '맨손으로 덮친다 (민첩)', key: 'jump' }, { label: '소리를 질러 이웃을 깨운다', key: 'shout' }, { label: '숨죽이고 지나가길 기다린다', key: 'hide' }],
    resolve(g, rng, s, key) {
      if (key === 'jump') {
        if (check(rng, (st(g, 'agi') + st(g, 'str')) / 2, 50)) { deed(g, 'brave', 1, '밤도둑을 맨손으로 잡은 사람이 있다더라'); return '창틀에 걸린 다리를 붙잡고 끌어내렸다. 뒹굴다 보니 열댓 살 난 아이였다. 단지는 무사했다. 아이를 어떻게 할지 한참 망설이다 빵 한 덩이를 쥐여 내보냈다.'; }
        const n = lose(g, share(g, 0.25, 2)); g.player.injuries.push({ name: '도둑에게 걷어차인 정강이', months: 1 }); return `덮치다 걷어차였다. 그림자는 단지째 사라졌다. 은화 ${n}닢이 들어 있었다.`;
      }
      if (key === 'shout') { if (rng.chance(0.6)) { deed(g, 'brave', 0.5, null); return '고함에 옆집 개가 짖고 불이 켜졌다. 도둑은 단지를 떨어뜨리고 달아났다.'; } const n = lose(g, share(g, 0.15, 2)); return `이웃이 깨어났을 땐 이미 늦었다. 단지에서 은화 ${n}닢이 빠져 있었다.`; }
      const n = lose(g, share(g, 0.3, 2)); stress(g, 8); return `숨죽이고 있었다. 창문이 닫히는 소리. 은화 ${n}닢이 사라졌다. 몸은 다치지 않았지만, 한동안 밤마다 그 소리가 들렸다.`;
    },
  },
  {
    id: 'fire',
    title: () => '이웃집 불',
    text: () => '이웃집 지붕에서 불길이 솟았다. 사람들이 물동이를 들고 뛰어다닌다. 안에서 아이 우는 소리가 들린다는 말이 들린다.',
    choices: () => [{ label: '불 속으로 뛰어든다', key: 'in' }, { label: '물동이 줄에 선다', key: 'line' }, { label: '우리 집 지붕에 물을 끼얹는다', key: 'mine' }],
    resolve(g, rng, s, key) {
      if (key === 'in') {
        if (check(rng, (st(g, 'agi') + st(g, 'wil')) / 2, 52)) { deed(g, 'brave', 3, '불난 집에 뛰어들어 아이를 안고 나온 사람이 있다더라'); L(g).renown += 1; return '젖은 이불을 뒤집어쓰고 뛰어들었다. 연기 속에서 아이를 찾아 안고 나왔다. 나오자마자 뒤에서 들보가 무너졌다. 아이 어머니가 땅에 엎드려 울었다.'; }
        g.player.injuries.push({ name: '불에 덴 팔', months: 3 }); (g.player.scars ??= []).push('불에 덴 자국'); deed(g, 'brave', 2, '불 속에 뛰어들었다가 데고 나온 사람이 있다더라');
        return '뛰어들었지만 연기에 눈을 뜰 수 없었다. 누군가 내 허리를 잡고 끌어냈다. 아이는 뒷문으로 이미 나와 있었다. 팔에 덴 자국이 남았다.';
      }
      if (key === 'line') { tired(g, 14); deed(g, 'kind', 1, null); return '새벽까지 물동이를 날랐다. 불은 그 집 하나로 그쳤다. 아침에 다들 그을린 얼굴로 서로를 보며 웃었다.'; }
      stress(g, 6); deed(g, 'kind', -1, null); return '우리 집 지붕부터 적셨다. 불은 옮겨 붙지 않았다. 다음 날 불탄 집 사람과 눈이 마주쳤다. 아무 말도 하지 않았다.';
    },
  },
  {
    id: 'surety',
    need: (g) => !!friendOf(g),
    title: () => '빚보증',
    text: (g) => { const f = friendOf(g); return `${J(f.name, '이/가')} 찾아왔다. 장사 밑천을 빌리는데 보증을 서 달라고 한다. 잘못되면 은화 ${share(g, 0.4, 8)}닢을 내가 물어야 한다.`; },
    choices: (g) => { const f = friendOf(g); return [{ label: '서 준다', key: 'yes', pid: f.id }, { label: '반만 서 주겠다고 한다', key: 'half', pid: f.id }, { label: '거절한다', key: 'no', pid: f.id }]; },
    resolve(g, rng, s, key) {
      const f = byPid(g, s.choices[0]?.pid), n = share(g, 0.4, 8);
      if (key === 'no') { fond(f, -10); return `${J(f?.name ?? '그 사람', '은/는')} 알았다며 돌아갔다. 문을 닫는 손이 무거웠다. 그 뒤로 길에서 마주치면 인사가 짧다.`; }
      const k = key === 'half' ? 0.5 : 1;
      fond(f, key === 'half' ? 4 : 10);
      if (rng.chance(0.62)) { deed(g, 'loyal', 1, null); return `도장을 찍어 주었다. 몇 달 뒤 ${J(f?.name ?? '그 사람', '이/가')} 빚을 다 갚았다며 술병을 들고 왔다.`; }
      const lost = lose(g, Math.round(n * k)); stress(g, 10);
      return `도장을 찍어 주었다. 그리고 몇 달 뒤 빚쟁이가 우리 집 문을 두드렸다. 은화 ${lost}닢을 물었다. ${J(f?.name ?? '그 사람', '은/는')} 고개를 들지 못했다.`;
    },
  },
  {
    id: 'purse',
    title: () => '주운 돈주머니',
    text: () => '장터 끝 수레바퀴 옆에 묵직한 돈주머니가 떨어져 있다. 주위에 보는 사람이 없다. 수놓인 문장으로 보아 어느 상단 사람 것 같다.',
    choices: () => [{ label: '주인을 찾아 돌려준다', key: 'return' }, { label: '갖는다', key: 'keep' }, { label: '관청에 맡긴다', key: 'office' }],
    resolve(g, rng, s, key) {
      if (key === 'return') { deed(g, 'honest', 2, '주운 돈주머니를 주인에게 돌려준 사람이 있다더라'); const n = earn(g, rng.int(2, 5)); return `상단 객주를 수소문해 주인을 찾았다. 주인은 주머니를 열어 세어 보더니 은화 ${n}닢을 사례로 내밀었다. 거절하다가 받았다.`; }
      if (key === 'keep') { const n = earn(g, rng.int(12, 22)); if (rng.chance(0.3)) { deed(g, 'honest', -2, '남의 돈주머니를 주워 꿀꺽한 사람이 있다더라'); stress(g, 6); return `은화 ${n}닢이 들어 있었다. 며칠 뒤 장터에 그 주머니를 찾는 방이 붙었고, 누군가 내가 그걸 줍는 걸 봤다고 수군거렸다.`; } stress(g, 4); return `은화 ${n}닢이 들어 있었다. 아무도 보지 못했다. 그 돈을 쓸 때마다 수놓인 문장이 떠올랐다.`; }
      deed(g, 'honest', 1, null); return '관청 서기에게 맡겼다. 서기는 귀찮은 얼굴로 장부에 적었다. 그 주머니가 주인에게 갔는지는 모른다.';
    },
  },
  {
    id: 'stray',
    title: () => '떠돌이 아이',
    text: (g) => `${placeNm(g)} 다리 밑에 떠돌이 아이 하나가 며칠째 웅크리고 있다. 맨발이 터 있고 눈만 반짝인다. 지나가는 사람마다 못 본 척한다.`,
    choices: (g) => { const out = [{ label: '먹을 것을 주고 일자리를 알아봐 준다', key: 'help' }]; if (means(g) >= 4) out.push({ label: '은화 4닢을 쥐여 보낸다', key: 'coin' }); out.push({ label: '못 본 척 지나간다', key: 'pass' }); return out; },
    resolve(g, rng, s, key) {
      if (key === 'help') { tired(g, 6); lose(g, 2); deed(g, 'kind', 2, '떠돌이 아이에게 밥을 먹이고 일자리까지 알아봐 준 사람이 있다더라'); return '국밥을 사 먹이고 아는 집에 심부름 자리를 부탁했다. 아이는 이름도 말하지 않고 꾸벅 절만 했다. 몇 해 뒤 어디선가 다시 만날지도 모른다.'; }
      if (key === 'coin') { pay(g, 4); deed(g, 'generous', 1, null); return '은화 네 닢을 손에 쥐여 주었다. 아이는 돈을 쥔 채 한참 나를 보다가 뛰어갔다.'; }
      stress(g, 4); return '지나쳤다. 다음 날 그 자리는 비어 있었다. 어디로 갔는지 아무도 몰랐다.';
    },
  },
  {
    id: 'brawl',
    title: () => '주점의 칼',
    text: () => '주점에서 말다툼이 번지더니 한 사내가 칼을 뽑았다. 상대는 맨손이고 술에 취해 비틀거린다. 사람들이 벽에 붙어 숨을 죽였다.',
    choices: () => [{ label: '사이에 끼어든다 (힘·매력)', key: 'between' }, { label: '의자로 칼 든 손을 친다 (민첩)', key: 'chair' }, { label: '경비를 부르러 뛰어나간다', key: 'guard' }, { label: '자리를 뜬다', key: 'leave' }],
    resolve(g, rng, s, key) {
      if (key === 'between') { if (check(rng, (st(g, 'str') + st(g, 'cha')) / 2, 52)) { deed(g, 'brave', 1, null); gainStat(g, 'cha', 0.5); return '두 팔을 벌리고 사이에 섰다. 칼끝이 떨리더니 내려갔다. 주인이 그날 술값을 받지 않았다.'; } g.player.injuries.push({ name: '칼에 베인 손바닥', months: 2 }); return '끼어들다 칼에 손바닥을 베였다. 피를 보자 둘 다 술이 깼다.'; }
      if (key === 'chair') { if (check(rng, st(g, 'agi'), 50)) { deed(g, 'brave', 2, '주점에서 칼부림을 의자 하나로 막은 사람이 있다더라'); return '의자를 휘둘러 칼 든 손목을 쳤다. 칼이 바닥에 떨어져 미끄러졌다. 주점이 한순간 조용해졌다가 박수가 터졌다.'; } g.player.injuries.push({ name: '얻어맞은 턱', months: 1 }); return '의자가 빗나갔다. 엉겨 붙어 뒹굴다 턱을 맞았다. 그래도 칼은 누군가 치웠다.'; }
      if (key === 'guard') { if (rng.chance(0.6)) return '경비를 데리고 돌아오니 칼 든 사내는 붙잡혀 있었다. 다친 사람은 없었다.'; stress(g, 6); return '경비를 데리고 돌아왔을 땐 한 사람이 바닥에 쓰러져 있었다. 조금만 빨랐다면.'; }
      stress(g, 4); return '조용히 문을 나섰다. 다음 날 무슨 일이 있었는지 듣지 않으려 했다.';
    },
  },
  {
    id: 'bridge',
    title: () => '불어난 개울',
    text: () => '큰비에 개울이 불어 나무다리가 반쯤 떠내려갔다. 건너편에 짐을 진 노인 하나가 발이 묶여 있다. 물살이 거세다.',
    choices: () => [{ label: '밧줄을 허리에 매고 건너간다 (힘)', key: 'rope' }, { label: '사람들을 모아 다리를 임시로 잇는다', key: 'gather' }, { label: '물이 빠질 때까지 기다리라고 소리친다', key: 'wait' }],
    resolve(g, rng, s, key) {
      if (key === 'rope') { if (check(rng, st(g, 'str'), 52)) { deed(g, 'brave', 1, null); tired(g, 16); return '허리까지 차는 물을 헤치고 건너가 노인을 업고 돌아왔다. 노인은 떨리는 손으로 말린 고기 한 줌을 내밀었다.'; } tired(g, 20); g.player.injuries.push({ name: '물살에 쓸린 무릎', months: 1 }); return '물살에 발이 쓸려 밧줄에 매달렸다. 사람들이 끌어 올렸다. 노인은 결국 다음 날 물이 빠지고 건넜다.'; }
      if (key === 'gather') { if (check(rng, st(g, 'cha'), 45)) { deed(g, 'kind', 2, '떠내려간 다리를 사람들을 모아 이은 사람이 있다더라'); tired(g, 12); return '이웃 몇을 불러 통나무를 걸쳤다. 노인이 건너오자 누군가 박수를 쳤다. 그 통나무 다리는 새 다리가 놓일 때까지 쓰였다.'; } tired(g, 8); return '사람들이 모이기 전에 해가 졌다. 노인은 건너편 헛간에서 밤을 보냈다.'; }
      return '기다리라고 외쳤다. 노인은 고개를 끄덕이고 나무 밑에 앉았다. 다음 날 아침 물이 빠지자 천천히 건너왔다.';
    },
  },
];
