// 53단계 도우미3: 넓지만 얕다(세상 쪽). 한 삶에서 한 번도 손대지 않은 갈래 가운데 지금 형편에 맞는 것이
// 한 해 남짓에 한 번, 조용한 달에 '문을 두드린다'. 누가 찾아와 권하거나, 길에서 기회를 본다.
// 문은 지금 할 수 있는 할 일(available)만 열고, 고르면 그 할 일을 이번 달에 한 번 해 본다. 같은 갈래는 한 삶에 한 번만 두드린다.
// 상태 g.knock = { pid, done{앞머리:1}, knocked{앞머리:달}, at(마지막 두드림 달), log[] }. 장면 앞머리 kn_.
import { HOOKS } from '../hooks.js';
import { ACTIONS } from '../actions.js';
import { L, defineScene, queueScene, sceneQueued, traveling } from '../adventure/core.js';
import { isJailed } from '../crime.js';
import { playerAge } from '../game.js';
import { makeRng } from '../rng.js';

const mi = (g) => g.date.year * 12 + g.date.month;
const prefixOf = (id) => String(id).split('_')[0];
// 문을 두드리지 않는 할 일: 죄·감옥·폭력·되돌릴 수 없는 큰일, 날마다 하는 흔한 일
const NEVER = /^(household_serve|domain|buy_title|slums|ac_smuggle|out|revolt|pi_raid|pirate|hunter_poach|herd_rustle|ut_plot|spy|crime|jail|bondage|forbidden|heist|gang|claim|found|feud|repute_slander|letters_forge|secret|sect_found|revolt_raid|after_rename|bloodyears|vessel|imprint|sealbreath|noah|dragonname|deep_throne|explore_hide|army_escape|exile|kin_will|elder_funeral|elder_tomb|house_move|travel|on_road|rest|play|help_home|study|wander|visit|tag_along|beg_story|mud_play|drift_years|work|seek_job|day_labor|pray|poor|siege_leave|sw_found|mentor_found|company_take|order_refound|elder|health|love|kin|filial|at_sea)/;
const SKIP_ID = new Set(['travel', 'rest', 'housing']);
// 고르면 이번 달에 바로 한 번 해 보는 가벼운 일 (처지·자리·사는 곳을 바꾸지 않는 것). 나머지는 '할 일에 올려 둔다'만 한다
const LIGHT = new Set(['apo_gather', 'brew_make', 'cuisine_kitchen', 'cuisine_taste', 'sv_commission', 'af_learn', 'st_watch', 'sc_copy', 'sc_read', 'wi_learn', 'cloth_spin', 'harbor_fish', 'carrier_haul', 'ut_coffin', 'trade_market', 'mine_prospect', 'lineage_crest', 'omen_read', 'mystery_probe', 'ruin_read', 'dg_lore', 'peoples_custom', 'spirit_seek', 'mana_ward', 'mana_well', 'contest_fair', 'arts_begin', 'arts_read', 'research', 'mj_board', 'voc_busk', 'village_help', 'village_duty', 'nature_harvest', 'realm_office', 'na_write', 'sp_chant', 'sw_form', 'haunt_medium', 'law_study', 'aftermath_rebuild', 'aftermath_aid', 'mg_help', 'works_labor', 'fo_patrol', 'fo_fell', 'crowns_court', 'court_attend', 'deep_tavern', 'envoy_tongue', 'hunter_go', 'herd_work', 'inn_work', 'bh_board', 'relic_trail', 'health_tend', 'era_shop', 'pray', 'worship', 'solaris_mass', 'serenia_lecture', 'serenia_teahouse', 'barka_harbor', 'graubel_forge', 'graubel_watch', 'silverleaf_tree', 'harfen_market', 'harfen_library', 'leocast_library', 'leocast_tower', 'verden_yard', 'eisen_academy', 'fur_trial']);
// 갈래마다 문 두드리는 글 (없으면 할 일 설명으로)
const DOOR = {
  apo: ['apo_gather', '약재상 노인이 가게 앞을 쓸다 말고 불렀다. 약초를 고를 줄 아는 손이 하나 모자라다고 한다. 해 보면 물약 다리는 법도 어깨너머로 배울 수 있다.'],
  brew: ['brew_make', '양조장 문간에서 시큼한 엿기름 냄새가 났다. 술도가 주인이 통 하나를 맡아 보겠느냐고 묻는다.'],
  builder: ['builder_apprentice', '무너진 담을 다시 쌓던 석공이 일손을 구한다. 돌 다루는 법을 배우고 싶으면 내일 새벽에 오라고 한다.'],
  cuisine: ['cuisine_kitchen', '여관 부엌장이 혀가 좋은 사람을 찾는다고 한다. 국 한 그릇 맛을 보고 무엇이 모자란지 말해 보라는 것이다.'],
  inn: ['inn_work', '길모퉁이 주점이 내놓였다는 말이 돈다. 주인이 늙어 손을 놓는다고 한다. 가게 일부터 해 보라는 권도 받았다.'],
  company: ['company_contract', '술집 벽에 용병단 깃발을 세울 사람을 찾는다는 쪽지가 붙었다. 계약서 쓰는 법은 모집관이 알려 준다고 한다.'],
  court: ['court_attend', '영주관 서기가 궁정 연회에 빈자리가 났다고 귀띔했다. 얼굴만 내밀어도 이름은 남는다.'],
  crowns: ['crowns_court', '왕궁 문지기가 오늘은 청원하는 날이라 문을 넓게 연다고 한다. 궁정 안을 들여다볼 수 있는 날이다.'],
  council: ['council_join', '시 의회 서기가 길드 회의에 사람 수가 모자란다고 투덜댔다. 이름만 올리면 회의 구경은 할 수 있다.'],
  envoy: ['envoy_tongue', '외교관 저택 하인이 말 잘하는 통역을 찾는다고 한다. 남의 나라 말 한두 마디부터 배우면 된다고 한다.'],
  hunter: ['hunter_apprentice', '사냥꾼 오두막 앞에 새로 잡은 사슴이 걸려 있다. 사냥꾼이 덫 놓는 법을 가르쳐 줄 테니 따라오라고 한다.'],
  mj: ['mj_board', '모험가 길드 게시판 한쪽에 마법 쓸 줄 아는 사람에게 맡길 일이 잔뜩 붙어 있다. 우물 정화, 쥐 쫓기, 등불 밝히기.'],
  mentor: ['mentor_take', '동네 아이 하나가 아침마다 문 앞을 서성인다. 내 솜씨를 배우고 싶다고 한다.'],
  mount: ['mount_nest', '절벽 마을에서 그리폰 둥지를 돌볼 사람을 찾는다는 소식이 왔다. 겁이 없으면 된다고 한다.'],
  sv: ['sv_commission', '측량사 하나가 장대를 들어 줄 사람을 찾는다. 지도 그리는 법은 걸으면서 알려 준다고 한다.'],
  tower: ['tower_join', '마탑에서 문을 두드릴 사람을 받는 철이라고 한다. 서클이 낮아도 심부름꾼 자리는 있다.'],
  watch: ['watch_gate', '경비대 초소에 신참을 뽑는다는 방이 붙었다. 키와 팔심만 보면 된다고 한다.'],
  bh: ['bh_board', '현상금 게시판 앞에 사람들이 모여 있다. 얼굴 그림 몇 장에 적힌 값이 한 해 품삯보다 많다.'],
  af: ['af_learn', '마도구 공방 장인이 마석 깎는 손을 구한다. 손끝이 야무지면 처음부터 배워도 된다고 한다.'],
  ld: ['ld_work', '새로 열린 땅으로 가는 사람들을 실어 나르는 수레가 선다. 일손을 구하는 소리가 장터에 가득하다.'],
  village: ['village_duty', '촌장이 마을 일 맡을 사람을 찾는다. 다리 고치기, 우물 치기 같은 일이다.'],
  voc: ['voc_busk', '떠돌이 장꾼이 같이 다니며 물건을 팔아 보지 않겠느냐고 한다. 장마다 다른 얼굴을 볼 수 있다고 한다.'],
  army: ['army_enlist', '왕국군 모병관이 광장에 탁자를 폈다. 밥과 신발, 그리고 은화를 준다고 한다.'],
  domain: ['domain_rule', '땅 문서를 팔겠다는 몰락한 기사가 찾아왔다. 작은 영지라도 다스려 보겠느냐고 한다.'],
  revolt: ['revolt_stir', '세리가 다녀간 밤, 골목에 사람들이 모였다. 누가 앞에 서 주기를 바라는 눈치다.'],
  deep: ['deep_tavern', '깊은 구렁 탐사대 주점에서 짐꾼 자리를 하나 내준다고 한다. 내려가 보면 세상이 달라 보인다고들 한다.'],
  cloister: ['cloister_gate', '수도원 문지기가 일손을 구한다. 몇 달 머물며 일하고 기도하는 사람도 받는다고 한다.'],
  harbor: ['harbor_fish', '포구 어부가 그물 당길 사람을 구한다. 새벽 물때에 나오라고 한다.'],
  carrier: ['carrier_haul', '짐마차꾼이 다음 장까지 같이 갈 사람을 찾는다. 짐 싣는 법만 알면 길에서 품삯을 준다.'],
  ut: ['ut_coffin', '장의사가 관 짤 나무를 같이 나를 사람을 찾는다. 꺼리는 사람이 많아 품삯이 후하다.'],
  cloth: ['cloth_spin', '염색 집 아낙이 실을 자을 사람을 찾는다. 물레 하나는 빌려준다고 한다.'],
  herd: ['herd_work', '목동이 양 떼를 몰고 지나가다 일손이 모자라다고 한다. 들에서 자는 것만 견디면 된다.'],
  trade: ['trade_market', '장터 거간꾼이 사고팔 물건 보는 눈이 있으면 같이 다녀 보자고 한다.'],
  mine: ['mine_prospect', '광산 감독이 갱도에 들어갈 사람을 찾는다. 품삯이 좋은 만큼 겁도 많이 난다고 한다.'],
  farm: ['farm_land', '빈 밭 하나가 임자를 찾는다는 말을 들었다. 씨앗은 외상으로 대 준다고 한다.'],
  st: ['st_watch', '천문대 학자가 밤마다 별을 같이 볼 사람을 찾는다. 졸지 않으면 된다고 한다.'],
  sc: ['sc_copy', '서고 사서가 책을 베껴 쓸 사람을 구한다. 글씨가 반듯하면 된다고 한다.'],
  wi: ['wi_learn', '마을 끝 노파가 약초 바구니를 들어 줄 사람을 찾는다. 따라가면 무언가 배울 수 있을지 모른다.'],
  fo: ['fo_patrol', '숲지기가 벌목권 없이 나무를 베는 이들이 늘었다고 한숨을 쉰다. 숲을 같이 돌 사람을 찾는다.'],
  pi: ['pi_mapbuy', '항구 뒷골목에서 보물 지도를 판다는 사내가 소매를 끈다. 반은 가짜라지만 반은 진짜라고 한다.'],
  spy: ['spy_seek', '낯선 사내가 술값을 대신 내며 귀 밝은 사람이 필요하다고 속삭였다.'],
  order: ['order_join', '기사단 문장을 단 기사가 종자를 구한다고 한다. 말을 돌보고 칼을 닦는 일부터다.'],
  arts: ['arts_begin', '떠돌이 화가가 그림 그리는 걸 보고 있자, 붓 한 자루를 쥐여 주며 해 보라고 한다.'],
  troupe: ['troupe_join', '유랑극단이 장터에 무대를 세웠다. 단장이 목소리 큰 사람을 찾는다고 한다.'],
  oath: ['oath_blood', '오래 같이 지낸 이가 술잔을 내밀며 형제의 맹세를 하자고 한다.'],
  research: ['research', '학자 하나가 연구를 거들 사람을 찾는다. 시킨 대로 적어 두기만 하면 된다고 한다.'],
  wilds: ['wilds_hunt', '마을 어귀에 마물 발자국이 찍혔다. 사냥꾼들이 사람을 모은다.'],
  contest: ['contest_fair', '고장 대회에 나갈 사람을 모은다는 북소리가 들린다.'],
  law: ['law_study', '법정 서기가 변론 구경을 해 보라고 한다. 법을 배우려는 사람은 늘 모자라다고 한다.'],
  school: ['school_study', '학원에서 청강생을 받는 철이라고 한다.'],
  mana: ['mana_ward', '마나 샘지기가 샘 둘레 결계를 손볼 사람을 찾는다.'],
  aftermath: ['aftermath_rebuild', '불탄 마을을 다시 세우는 사람들이 일손을 구한다.'],
  mg: ['mg_help', '성 밖 난민촌에서 일손을 구한다. 죽 끓이고 천막 세우는 일이다.'],
  credit: ['credit_pawn', '전당포 주인이 셈 잘하는 사람을 찾는다고 한다.'],
  beast: ['beast_buy', '장터에 망아지 한 마리가 헐값에 나왔다.'],
  ruin: ['ruin_read', '유적에서 나온 돌판을 읽을 줄 아는 사람을 찾는다는 말이 돈다.'],
  spirit: ['spirit_seek', '숲 깊은 샘가에서 이상한 빛을 보았다는 아이들 말이 돈다.'],
  dg: ['dg_lore', '감시탑 사람들이 옛 이야기를 모으러 고장을 돈다.'],
  peoples: ['peoples_custom', '이웃 종족 사람이 자기네 풍습을 보여 주겠다며 집으로 불렀다.'],
  works: ['works_labor', '큰 공사판에서 일꾼을 모은다. 몇 해 걸리는 일이라 한다.'],
  frontier: ['frontier_go', '개척촌으로 갈 사람을 모은다는 방이 붙었다.'],
  sect: ['sect_meet', '광장에서 새 가르침을 전하는 사람이 함께 들어 보자고 손짓한다.'],
  sw: ['sw_form', '도장 사범이 내 칼 쥐는 모양을 보고 초식 하나를 가르쳐 주겠다고 한다.'],
  sp: ['sp_chant', '마법사 하나가 영창을 줄이는 수련을 같이 해 보자고 한다.'],
  shop: ['open_shop', '장터 한구석 가게 자리가 비었다. 세가 싸다고 한다.'],
  gather: ['gather_party', '모험가 길드 주점에서 같이 다닐 동료를 찾는 이들이 많다.'],
  party: ['party_quest', '모험가 길드 주점에서 같이 다닐 동료를 찾는 이들이 많다.'],
  lineage: ['lineage_crest', '집안 어른이 우리 집 문장과 가훈을 정해 두자고 한다.'],
  haunt: ['haunt_medium', '마을에 귀신 나온다는 집이 있다. 영매가 같이 가 보자고 한다.'],
  relic: ['relic_trail', '성유물 이야기를 쫓는 순례자가 길동무를 찾는다.'],
  omen: ['omen_read', '징조를 풀 줄 아는 노인이 하늘을 보라고 한다.'],
  mystery: ['mystery_probe', '고장에 아직 풀리지 않은 일이 하나 있다는 말을 들었다.'],
  pol: ['pol_merc', '용병 모집관이 싸울 줄 아는 사람을 찾는다.'],
  estate: ['estate_invest', '재산을 돌봐 줄 집사 이야기가 나왔다.'],
  city: ['city_childwork', '공장에서 일손을 구한다는 방이 붙었다.'],
  demon: ['demon_trade', '해협 너머와 장사하는 배가 선다는 말이 돈다.'],
  ac: ['ac_smuggle', '국경 너머로 물건을 나르면 값이 곱절이라는 말이 돈다.'],
  out: ['out_ride', '산적 패가 길목을 잡고 있다는 말이 돈다. 그들 틈에 낄 사람을 찾는다는 소문도 있다.'],
  dv: ['dv_crew', '미궁 공략대가 짐꾼을 구한다.'],
  quest: ['quest', '모험가 길드 게시판에 새 의뢰가 붙었다.'],
  faction: ['faction_door', '이 고장 세력 하나가 사람을 받는다는 말이 돈다.'],
  realm: ['realm_office', '관청에서 일할 사람을 뽑는다는 방이 붙었다.'],
  nature: ['nature_harvest', '이웃들이 철 맞은 들일에 사람을 모은다.'],
  explore: ['explore_plan', '먼 땅 원정대를 꾸린다는 말이 돈다.'],
  spread: ['spread_patron', '새 기술을 들여올 돈을 댈 사람을 찾는다는 말이 돈다.'],
  na: ['na_write', '이 고장 이야기를 글로 남겨 볼 생각이 들었다.'],
};
const fresh = () => ({ pid: null, done: {}, knocked: {}, at: 0, log: [], invite: null });
const K = (g) => (g.knock ??= fresh());
const free = (g) => !!g.life && !g.over && !traveling(g) && !isJailed(g) && !g.army?.captive && !g.bondage?.slave && !g.explore?.exp;

HOOKS.newGame.push((g) => { g.knock = fresh(); });
HOOKS.migrate.push((g) => { const k = K(g), f = fresh(); for (const x of Object.keys(f)) k[x] ??= f[x]; });
// 손댄 갈래를 적는다 (할 일 앞머리)
HOOKS.afterActions.push((g, rng, results) => {
  const k = K(g);
  if (k.pid !== g.player?.id) { k.pid = g.player?.id; k.done = {}; k.knocked = {}; }
  for (const r of results ?? []) if (r?.id && !r.skip) k.done[prefixOf(r.id)] = 1;
});

const can = (g, a) => { try { return !!a?.available?.(g) && !a.block?.(g); } catch { return false; } };
/** 지금 두드릴 만한 문: 손대지 않은 갈래의, 지금 할 수 있는 할 일 (갈래마다 하나: 글이 붙은 할 일이 되면 그것) */
export function doorsFor(g) {
  const k = K(g), by = new Map();
  for (const a of ACTIONS) {
    if (SKIP_ID.has(a.id) || NEVER.test(a.id) || a.crime || a.needsTarget) continue;
    const p = prefixOf(a.id);
    if (k.done[p] || k.knocked[p] || !can(g, a)) continue;
    if (DOOR[p]?.[0] === a.id || !by.has(p)) by.set(p, a);
  }
  return [...by.values()];
}
// 59단계: 권하는 사람을 돌려 쓴다 (예전에는 늘 '이웃 하나가')
const WHO = ['이웃 하나가', '주점 주인이', '장터에서 만난 사람이', '오래 알고 지낸 이가', '길에서 마주친 옛 얼굴이', '일터에서 같이 땀 흘린 사람이'];
const doorText = (a, n = 0) => {
  const d = DOOR[prefixOf(a.id)];
  if (d && d[0] === a.id) return d[1];
  const first = String(a.desc ?? '').split(/(?<=[.다])\s/)[0]?.trim();
  const who = WHO[Math.abs(n) % WHO.length];
  return first ? `${first} ${who} 한번 해 보라고 권했다.` : `${who} 「${a.name}」 일을 한번 해 보라고 권했다.`;
};
HOOKS.afterMonth.push((g) => {
  if (!g.knock || !free(g)) return;
  const k = K(g), age = playerAge(g), now = mi(g);
  if (k.pid !== g.player?.id) { k.pid = g.player?.id; k.done = {}; k.knocked = {}; k.at = now; k.n = 0; }
  if (age < 16 || g.pendingEvent || L(g).queue.length >= 2 || sceneQueued(g, 'kn_door')) return;
  const rng = makeRng({ s: ((g.rngState?.s ?? 7) ^ Math.imul(now * 131 + 977, 2654435761)) | 0 });
  // 59단계: 문을 많이 두드려 본 사람일수록 새 문은 드물게 (한 삶에 40번, 많으면 60번 뜨던 것)
  if (now - k.at < 10 + Math.min(24, (k.n ?? 0) * 2) + rng.int(0, 8)) return;
  const doors = doorsFor(g);
  if (!doors.length) { k.at = now; return; }
  // 한 고장에서 이미 이름이 붙은(글이 있는) 문을 먼저
  const named = doors.filter((a) => DOOR[prefixOf(a.id)]?.[0] === a.id);
  const a = rng.pick(named.length ? named : doors);
  k.at = now; k.knocked[prefixOf(a.id)] = now; k.n = (k.n ?? 0) + 1;
  queueScene(g, 'kn_door', { act: a.id });
});

defineScene('kn_door', {
  need: (g, s) => free(g) && can(g, ACTIONS.find((x) => x.id === s.act)),
  title: () => '두드리는 문',
  text: (g, s) => doorText(ACTIONS.find((x) => x.id === s.act), K(g).n ?? 0),
  choices: (g, s) => {
    const a = ACTIONS.find((x) => x.id === s.act);
    return [
      { label: `한번 해 본다 (${a?.name ?? '그 일'})`, key: 'go' },
      { label: '고맙다고만 하고 마음에 둔다', key: 'none' },
    ];
  },
  resolve(g, rng, s, key) {
    const a = ACTIONS.find((x) => x.id === s.act), k = K(g);
    if (key === 'go' && a && !LIGHT.has(a.id)) {
      // 처지가 바뀌는 일은 바로 하지 않고, 할 일에서 고를 수 있게 마음에 올려 둔다
      k.invite = a.id; k.done[prefixOf(a.id)] = 1;
      k.log.push({ y: g.date.year, act: s.act, go: true });
      return `「${a.name}」 일을 해 보기로 마음먹었다. 다음 달 할 일에서 고르면 된다.`;
    }
    if (key !== 'go' || !a) { k.log.push({ y: g.date.year, act: s.act, go: false }); return `「${a?.name ?? '그 일'}」 일은 마음에만 두었다. 마음이 바뀌면 할 일에서 고르면 된다.`; }
    let out = '';
    // 59단계 헤드: 문을 두드린 사이 처지가 바뀌어 그 일을 할 수 없으면 돌리지 않는다(말 배우기가 배울 말이 없을 때 'undefined를 쓰는' 글)
    if (a.available && !a.available(g)) { k.invite = a.id; k.done[prefixOf(a.id)] = 1; k.log.push({ y: g.date.year, act: s.act, go: true }); return `「${a.name}」 일을 해 보려 했지만 지금은 형편이 닿지 않는다. 다음에 할 일에서 고르면 된다.`; }
    try { out = a.run(g, rng, {}) ?? ''; } catch (e) { out = ''; }
    k.done[prefixOf(a.id)] = 1;
    k.log.push({ y: g.date.year, act: s.act, go: true });
    if (k.log.length > 30) k.log.splice(0, k.log.length - 30);
    return out || `「${a.name}」 일을 처음 해 보았다.`;
  },
});
