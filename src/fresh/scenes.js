// 59단계 도우미4: 이미 있는 어른 삶·생산 장면의 첫 글을, 처음 본 뒤에는 짧게·여러 갈래로 바꾼다.
// 장면 정의를 고치지 않고 덧씌운다 (content.js 맨 뒤쪽에서 불러, 장면들이 다 정의된 뒤).
import { SCENES, L } from '../adventure/core.js';
import { SHOPS } from '../beasts/events.js';
import { KINDS } from '../beasts/core.js';
import { shortenAfterFirst, turn } from './index.js';
import { J } from '../narrative/text.js';

// 장물아비의 뒷방
shortenAfterFirst(SCENES.heist_target, 'heist:target', (g) => turn(g, 'heist:target', [
  '장물아비가 눈짓으로 뒷방을 가리켰다. "또 왔군. 요즘 들어온 이야기가 몇 있네."',
  '뒷방 등잔이 지난번보다 더 어둡다. 장물아비는 말없이 지도 몇 장을 펼쳤다.',
  '"마음이 섰나?" 장물아비가 문빗장을 걸며 물었다. 탁자 위에 쪽지 몇 장이 놓였다.',
  '장물아비가 장부를 덮고 목소리를 낮췄다. "큰 건은 서두르면 목이 날아가. 골라 보게."',
]));
// 대갓집 뒷문 (선대가 섬기던 집 이야기는 그대로)
shortenAfterFirst(SCENES.household_serve, (g, s) => (s?.heir ? null : 'household:serve'), (g) => turn(g, 'household:serve', [
  '다시 대갓집 뒷문 앞에 섰다. 집사가 나를 알아보는 눈치다.',
  '뒷문 앞 줄이 지난번보다 길다. 흉년이 들면 담 안으로 들어가려는 사람이 는다.',
  '장작 수레 뒤에 서서 차례를 기다렸다. 집사는 오늘도 손부터 본다.',
]));
// 짐승 파는 곳: 짐승 설명은 처음 한 번만
// 62단계: 설명 글을 마침표로 잘라 이름을 뽑다가 "말, 짐도 진다., 군마…"로 깨졌다. 이름은 표에서 바로 가져온다
shortenAfterFirst(SCENES.beast_buy, 'beast:buy', (g) => {
  const names = (SHOPS[L(g).place] ?? []).map((k) => `${KINDS[k].name}${KINDS[k].beast ? ' 새끼' : ''}`);
  return names.length ? `${turn(g, 'beast:buy', ['우리 안을 다시 둘러보았다.', '짐승 장수가 손짓으로 우리를 가리켰다.', '오늘 나온 짐승들이다.'])} ${names.join(', ')}.` : null;
});
export const FRESH_SCENES = ['heist_target', 'household_serve', 'beast_buy'];
void J;
