// 마법 삶의 큰 순간 (62단계). 마력이 깨어나고, 스승을 만나고, 서클이 오르는 일이 결과 글 한 줄로 지나가던 것을 bigMoment(fit.js)로 크게 남긴다.
// 깨어남·서클은 길이 여럿(사건·수정구·집안 내력·문턱·수업)이라 자리마다 적지 않고 여기서 앞뒤를 견준다. 스승은 path.js가 직접 부른다.
// 그리고 아직 스승이 없는 아이(5~11살)가 혼자 조금씩 솜씨를 키우는 할 일 magic_play.
import { ACTIONS } from '../actions.js';
import { HOOKS } from '../hooks.js';
import { CHOICE_HOOKS } from '../events/core.js';
import { playerAge, gainSkill, gainStat, circleOf } from '../game.js';
import { L, tired, stress, up, gains } from '../adventure/core.js';
import { isJailed } from '../crime.js';
import { J, join } from '../narrative/text.js';
import { bigMoment } from '../fit.js';
import { turn } from '../fresh/index.js';
import { MP } from './path.js';

const CIRCLE_TEXT = {
  1: '몸속 마력이 처음으로 둥근 고리를 이루어 굳었다. 이제 마법사라 불릴 수 있다. 대부분은 평생 여기 닿지 못한다.',
  2: '고리 안에 고리가 하나 더 들어앉았다. 촛불을 흔들던 손이 이제 불을 다룬다.',
  3: '세 번째 고리가 닫혔다. 작은 고장 하나에 하나 있을까 말까 한 마법사가 되었다.',
  4: '네 번째 고리다. 영주가 이름을 묻고, 탑이 자리를 비워 두는 경지다.',
  5: '다섯 번째 고리가 닫히던 순간 방 안의 불이 한꺼번에 숨을 죽였다. 한 나라에 몇 없는 경지다.',
  6: '여섯 번째 고리. 이제 내 이름을 아는 마법사가 내가 아는 마법사보다 많다.',
};
/** 깨어남과 서클이 전보다 올랐으면 큰 순간으로 적는다. 처음 보는 판(옛 저장·대를 이은 직후)은 지금을 바탕으로 삼는다 */
export function magicMoments(g) {
  if (!g.player || g.over) return;
  const s = MP(g), awake = !!g.player.manaAwakened, c = circleOf(g);
  if (s.peak == null) { s.awake = awake; s.peak = c; return; }
  const name = g.player.name, age = playerAge(g);
  if (awake && !s.awake) {
    s.awake = true;
    bigMoment(g, {
      kind: 'awaken', title: '마력이 깨어나다', tone: 'good', todo: age >= 12 ? 'magic_seek' : 'magic_play',
      text: `${age}살의 ${name}, 몸속에서 마력이 흐르기 시작했다. ${g.flags?.mana_known ? '백에 하나 있을까 말까 한 일이라고들 한다.' : '아직 아무도 모른다.'} ${age >= 12 ? '이제 가르쳐 줄 사람을 찾아야 한다.' : '가르쳐 줄 사람을 만날 때까지는 혼자 더듬어 가는 수밖에 없다.'}`,
    });
  }
  if (c > s.peak) {
    s.peak = c;
    bigMoment(g, { kind: 'circle', title: `${c}서클에 오르다`, tone: 'good', text: CIRCLE_TEXT[c] ?? `${c}번째 고리가 닫혔다. 이 높이에서 만날 수 있는 사람은 대륙에 손꼽을 만큼이다.` });
  }
}
HOOKS.afterActions.push((g) => magicMoments(g));
HOOKS.endOfMonth.push((g) => magicMoments(g));
CHOICE_HOOKS.push((g, x) => { if (x.phase === 'post') magicMoments(g); });

/* ---------- 스승 없는 아이 ---------- */
// 1서클(기술 15)은 혼자 못 넘는다. 열두 살에 스승을 찾을 때 빈손이 아니게 하는 만큼만 (한 달 0.1~0.5, 끝은 9)
export const CHILD_CAP = 9;
const PLAY = [
  (g) => `이불 속에서 손끝에 빛을 띄웠다. 셋을 세기 전에 꺼졌다. ${g.flags?.mana_known ? '내일은 넷까지 세어 볼 생각이다.' : '아무도 깨지 않았는지 숨을 죽이고 들었다.'}`,
  () => '깃털 하나를 손바닥 위에 놓고 노려보았다. 한참 뒤 깃털이 떨렸다. 창문은 분명히 닫혀 있었다.',
  () => '물 담은 대접에 손을 담그고 흐름을 흘려 보았다. 물이 아주 천천히 돌기 시작했다. 놀라서 손을 빼자 멈췄다.',
  () => '흙바닥에 막대로 동그라미를 그리고 그 안에 서 보았다. 책에서 본 것 같은 일은 일어나지 않았다. 발바닥만 조금 따뜻했다.',
  () => '손끝의 열기를 왼손에서 오른손으로 옮겨 보았다. 가다가 자꾸 어깨에서 길을 잃었다.',
  () => '꺼진 심지를 붙들고 하루 종일 씨름했다. 연기가 한 가닥 올라왔다. 불은 아니었지만 불이 되려던 것이었다.',
];
ACTIONS.push({
  id: 'magic_play', name: '손끝 빛으로 놀기', icon: 'magic',
  desc: '깨어난 마력을 혼자 놀이처럼 다뤄 본다. 가르쳐 주는 사람이 없으니 아주 조금씩만 는다.',
  available: (g) => !!g.player.manaAwakened && playerAge(g) >= 5 && playerAge(g) < 12 && !L(g).travel && !isJailed(g) && !g.over && (g.player.skills.magic ?? 0) < CHILD_CAP,
  run(g, rng) {
    tired(g, 5);
    if (rng.chance(0.05)) {
      stress(g, 6);
      return '빛이 튀어 앞머리가 그을렸다. 탄내가 방에 가득했다. 며칠은 손을 주머니에 넣고 다녔다.';
    }
    const left = 1 - (g.player.skills.magic ?? 0) / CHILD_CAP;
    const k = gainSkill(g, 'magic', 0.12 + 0.4 * left, 'sen'), w = gainStat(g, 'sen', 0.2);
    MP(g).seek += 0.05; // 마법 이야기가 들리면 귀를 세운다. 나중에 스승 찾기가 조금 빠르다
    return join(turn(g, 'mp_play', PLAY.map((f) => f(g))), gains([up('마법', k), up('감각', w)]));
  },
});
