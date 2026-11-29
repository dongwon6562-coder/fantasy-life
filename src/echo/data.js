// 53단계 도우미2: 선택이 돌아온다 — 표와 글
let J = (w) => w;
export const setJosa = (fn) => { J = fn; };

/* ---------- 빚의 갈래 ----------
   tone: good(갚으러 온다) | bad(따지러 온다) | either(눈감아 준 일: 풀려난 쪽이 고마워하거나, 당한 쪽이 따진다)
   back: 돌아올 가능성, deed: 돌아왔을 때 평판 축 */
export const KINDS = {
  mercy: { name: '살려 줌', tone: 'good', back: 0.9, deed: 'kind' },
  help: { name: '도움', tone: 'good', back: 0.85, deed: 'kind' },
  lend: { name: '돈 빌려줌', tone: 'good', back: 0.95, deed: 'generous' },
  promise: { name: '약속', tone: 'due', back: 0.9, deed: 'honest' },
  betray: { name: '배신', tone: 'bad', back: 0.85, deed: 'loyal' },
  lie: { name: '거짓말', tone: 'bad', back: 0.7, deed: 'honest' },
  insult: { name: '모욕', tone: 'bad', back: 0.7, deed: 'kind' },
  snub: { name: '내침', tone: 'bad', back: 0.6, deed: 'kind' },
  blind: { name: '눈감아 줌', tone: 'either', back: 0.6, deed: 'brave' },
  witness: { name: '들킨 일', tone: 'bad', back: 0.6, deed: 'honest' },
};

/* ---------- 고른 것을 읽는 표 ----------
   k: 장면·사건 id(정규식), m: 고른 글(정규식), as: 갈래, anon: 이름 모를 상대를 부르는 말 */
export const RULES = [
  { k: /^road$/, m: /나눠 준다|나누어 준다/, as: 'help', anon: '길에서 굶던 사람' },
  { k: /^road$/, m: /못 본 척/, as: 'blind', anon: '길가에 쓰러져 있던 사람', bad: true },
  { k: /^fight_beat$/, m: /놓아주/, as: 'mercy', anon: '그날 달아나던 적' },
  { k: /^pr_kin$/, m: /넣어 준다|청원서/, as: 'help' },
  { k: /^pr_kin$/, m: /제 죄는 제가/, as: 'snub' },
  { k: /^sib_plea$/, m: /돌려보낸다/, as: 'snub' },
  { k: /^sib_plea$/, m: /빌려|내준다|보탠다|준다/, as: 'help' },
  { k: /^debt_collector$/, m: /주먹으로/, as: 'insult', anon: '빚을 받으러 왔던 사람' },
  { k: /^wi_client$/, m: /꾸며|속임수/, as: 'lie', anon: '주술을 청하러 왔던 사람' },
  { k: /^pol_spy_offer$/, m: /알린다/, as: 'betray', anon: '밀정 일을 맡기려던 사내' },
  { k: /^pol_spy_offer$/, m: /못 들은 척/, as: 'blind', anon: '밀정 일을 맡기려던 사내' },
  { k: /^poor_slum$/, m: /넘긴다/, as: 'betray', anon: '골목의 그 아이' },
  { k: /^poor_slum$/, m: /타이른다/, as: 'help', anon: '골목의 그 아이' },
  { k: /^trade_event$/, m: /알린다/, as: 'betray', anon: '장터의 그 장사꾼' },
  { k: /^trade_event$/, m: /모른 척/, as: 'blind', anon: '장터의 그 장사꾼' },
  { k: /^realm_slaves$/, m: /풀어 준다|값을 치르/, as: 'mercy', anon: '사슬에 묶여 있던 아이' },
  { k: /^realm_slaves$/, m: /못 본 척/, as: 'blind', anon: '사슬에 묶여 있던 아이', bad: true },
  { k: /^aftermath_foreigner$/, m: /못 본 척/, as: 'blind', bad: true },
  { k: /^aftermath_foreigner$/, m: /돕|도와|재워|먹여|나눠/, as: 'help' },
  { k: /^sea_event$/, m: /나눠 준다|건져|구한다/, as: 'help', anon: '바다에서 건진 사람' },
  { k: /^(demon_halfblood|demon_contact|seal_spy_found|seal_demon_offer|sx_invite|sx_preach|arts_forbidden_find|dg_order|realm_forbidden|out_join|city_story)$/, m: /알린다|넘긴다|일러바친다/, as: 'betray', anon: '그때 고발당한 사람' },
  { k: /^(seal_spy_found|demon_halfblood)$/, m: /못 본 척|모른 척|숨겨/, as: 'blind', anon: '그때 숨겨 준 사람' },
  { k: /^secret_exposed$/, m: /잡아뗀다/, as: 'lie' },
  { k: /^letters_forge$/, m: /꾸민다/, as: 'lie', anon: '이름을 빌린 그 집안' },
  { k: /^lineage_gathering$/, m: /빌려준다/, as: 'lend' },
  { k: /^merch_dark_goods$/, m: /모른 척/, as: 'blind', anon: '장물을 들고 왔던 사내' },
  { k: /^party_manage$/, m: /넉넉히/, as: 'help', anon: '그때의 동료' },
  { k: /^wounded_traveler$/, m: /싸매|돌본|데려|치료|물을/, as: 'mercy', anon: '다쳐 쓰러져 있던 나그네' },
  { k: /^wounded_traveler$/, m: /지나|모른 척/, as: 'blind', anon: '다쳐 쓰러져 있던 나그네', bad: true },
];

// 할 일(행동)로 한 일은 그 사람의 기억(relations memories의 tag)으로 읽는다. f: 그때 그 일을 부르는 말
export const MEM = {
  victim: { as: 'lie', f: (n, t) => `${n}에게 ${J(t.replace(/[을를] 당했다$/, ''), '을/를')} 저지른 일` },
  blackmail: { as: 'insult', f: (n) => `약점을 쥐고 ${J(n, '을/를')} 협박한 일` },
  attempt: { as: 'betray', f: (n) => `${J(n, '을/를')} 죽이려 했던 일` },
  threat: { as: 'insult', f: (n) => `${J(n, '을/를')} 겁박한 일` },
  slander: { as: 'lie', f: (n) => `${n}에 대한 헛소문을 퍼뜨린 일` },
  saw_crime: { as: 'witness', f: (n, t) => `${n}에게 ${t.replace(/ 것을 보았다$/, ' 것을')} 들킨 일`, back: 0.3 },
  fraud_try: { as: 'lie', f: (n) => `${n}에게 수상한 거래를 꺼낸 일`, back: 0.2 },
  saved: { as: 'mercy', f: (n) => `${n}의 목숨을 구한 일` },
  bondage: { as: 'mercy', f: (n) => `${J(n, '을/를')} 풀어 준 일` },
  aftermath: { as: 'help', f: (n) => `${n}의 지붕을 고쳐 준 일` },
  school_help: { as: 'help', f: (n, t, tone) => (tone < 0 ? `찾아온 ${J(n, '을/를')} 문전박대한 일` : `${n}에게 일자리를 구해 준 일`), neg: 'snub' },
  household: { as: 'insult', f: (n) => `${J(n, '을/를')} 집에서 내보낸 일`, pos: null },
};

// 이 갈래들은 스스로 돌려준다(원한·맹세·재판·사랑·가족) 또는 무게 있는 선택이 아니다
export const DENY = /^(sib_|farm_|cuisine_|duel_|st_|beast_|lineage_motto|love_|order_|oath_|omen_|ec_|fi_|feud_|law_|haunt_|research_|trade_market|trade_toll|army_|housing|school_|realm_office|ad_|kin_|sib_estate|sib_trade|dragon_|ruin_|rt_|poor_chance|cn_|sx_vote|exile_|border|pilgrim_|gather_|frontier_|estate_|beast|wilds_buyer|poor_bond|poor_boss|na_guild|spread_)/;

// 다른 장면에서 쓰는 낱말로 어림한다 (위 표에 없을 때)
export const WORDS = [
  ['mercy', /살려|목숨을 살|놓아준|놓아 준|살려 보낸|풀어 준다|풀어준다|용서한다/],
  ['betray', /배신|팔아넘|밀고|일러바친|등을 돌린|넘긴다|고발한다/],
  ['lie', /거짓말|속인다|속여|둘러댄|잡아뗀/],
  ['help', /도와준|도와 준|돕는다|나눠 준|나누어 준|건넨다|거두어 키|거둬 키|구해 준|구한다|업고|숨겨 준|재워 준|먹여/],
  ['insult', /모욕|비웃|면박|내쫓|쫓아낸|망신|조롱|침을 뱉/],
  ['promise', /약속한다|맹세한다|꼭 .*겠다고/],
  ['lend', /빌려준|빌려 준|꿔 준|빚을 탕감|외상을 준|미뤄 준다/],
  ['blind', /눈감아|못 본 척|못 들은 척|모른 척/],
];
export const NEG = /않|거절|사양|그만|돌아선다|돌아간다|모르는 척 웃/;

/* ---------- 돌아올 때 ---------- */
// c: { who 부르는 이름, by 온 사람(본인이면 who, 식구면 '그 사람의 딸 아무개'), what 그때 그 일 한 줄, ago 'N해 전', place, dead(본인이 죽었나), inh(물려받은 빚), pw '아버지'|'어머니', pn }
const lead = (c) => (c.inh ? `돌아가신 ${c.pw} ${c.pn}의 일이다. ` : '');
export const OPEN = {
  mercy: [
    (c) => `${lead(c)}낯선 사람이 문간에 섰다. ${J(c.by1, '이었/였')}다. "${c.ago}, ${c.inh ? `${c.pw}께서` : '당신이'} 저를 살려 주셨지요. 그때 그 일을 하루도 잊은 적이 없습니다."`,
    (c) => `${lead(c)}${J(c.by1, '이/가')} 찾아왔다. 얼굴을 한참 보고서야 알았다. ${c.ago} ${c.place}에서의 그 일이다. "그날 ${c.inh ? `${c.pw}께서` : '당신이'} 손을 거두지 않았다면 저는 거기서 끝났을 겁니다."`,
    (c) => `${lead(c)}${c.dead ? `${J(c.by1, '이/가')} 찾아왔다. "${c.orig}께서 숨을 거두시기 전에 꼭 찾아가라 하셨습니다. ${c.ago} 그때 그 일 말입니다."` : `${J(c.by1, '이/가')} 짐수레를 끌고 왔다. "${c.ago}에 살려 주신 목숨입니다. 이제야 조금 갚을 형편이 되었습니다."`}`,
  ],
  help: [
    (c) => `${lead(c)}${J(c.by1, '이/가')} 찾아왔다. "${c.ago} ${c.place}에서 ${c.inh ? `${c.pw}께서` : '당신이'} 내민 손을 기억하십니까? 저는 그 손으로 겨울을 넘겼습니다."`,
    (c) => `${lead(c)}${c.dead ? `${J(c.by1, '이/가')} 문을 두드렸다. "돌아가신 분이 늘 하시던 말이 있었습니다. 그때 그 일을 갚지 못하고 가는 게 한이라고요."` : `${J(c.by1, '이/가')} 웃으며 들어섰다. 처음엔 누군지 몰랐다. "${c.ago}에 도와주신 사람입니다. 이번엔 제 차례예요."`}`,
    (c) => `${lead(c)}${c.here ? '이웃 하나가 문을 두드렸다' : `${c.place} 쪽에서 온 사람이 내 이름을 물었다`}. ${J(c.by1, '이었/였')}다. "그때 그 일 이후로 형편이 피었습니다. 빚진 걸 그냥 두고는 못 삽니다."`,
  ],
  lend: [
    (c) => `${lead(c)}${J(c.by1, '이/가')} 은화 주머니를 들고 왔다. "${c.ago}에 빌린 돈입니다. 늦어서 면목이 없습니다."`,
    (c) => `${lead(c)}${c.dead ? `${J(c.by1, '이/가')} 찾아왔다. "돌아가신 분의 장부에 ${c.inh ? `${c.pw} ${c.pn}` : '당신'} 이름이 있었습니다. 빌린 돈이라고요."` : `${J(c.by1, '이/가')} 찾아와 머리를 숙였다. "${c.ago} 빌린 돈 말입니다. 그때 그 일 덕에 집을 지켰습니다."`}`,
  ],
  promise: [
    (c) => `${lead(c)}${J(c.by1, '이/가')} 찾아왔다. "${c.ago}에 하신 약속, 기억하시지요. 이제 그 약속을 지킬 때가 됐습니다."`,
    (c) => `${lead(c)}오래된 약속이 문을 두드렸다. ${J(c.by1, '이/가')} 내 앞에 앉아 그때 그 일을 꺼냈다. ${c.ago}, ${c.place}에서 한 말이다.`,
  ],
  betray: [
    (c) => `${lead(c)}${J(c.by1, '이/가')} 찾아왔다. 문을 닫지 않고 문간에 섰다. "${c.ago} ${c.place}에서, ${c.inh ? `${c.pw}께서` : '당신이'} 누구를 넘겼는지 기억하오? ${c.dead ? '그 사람은 그 일로 죽었소.' : '나는 그 일로 몇 해를 잃었소.'}"`,
    (c) => `${lead(c)}${c.place} 쪽에서 소문이 먼저 왔다. 그리고 ${J(c.by1, '이/가')} 왔다. "그때 그 일을 잊었을 거라 생각했소? ${c.ago}이오. 나는 하루도 안 잊었소."`,
    (c) => `${lead(c)}${J(c.by1, '이/가')} 사람들 앞에서 내 이름을 불렀다. "${c.ago}, 이 사람이 ${c.dead ? `내 ${J(c.orig, '을/를')}` : '나를'} 팔았소!" 장터가 조용해졌다.`,
  ],
  lie: [
    (c) => `${lead(c)}${J(c.by1, '이/가')} 찾아왔다. "${c.ago}에 ${c.inh ? `${c.pw}께서` : '당신이'} 한 말이 거짓이었다는 걸 이제야 알았소. 그때 그 일 말이오."`,
    (c) => `${lead(c)}오래 묻혀 있던 거짓이 드러났다. ${J(c.by1, '이/가')} 그때 그 일의 앞뒤를 다 알아 가지고 왔다. ${c.ago}의 일이다.`,
  ],
  insult: [
    (c) => `${lead(c)}${J(c.by1, '이/가')} 찾아왔다. 예전 같은 모습이 아니었다. "${c.ago} ${c.place}에서 ${c.inh ? `${c.pw}께서` : '당신이'} 나를 어떻게 대했는지 기억하오? 나는 기억하오."`,
    (c) => `${lead(c)}${c.dead ? `${J(c.by1, '이/가')} 찾아왔다. "돌아가신 분이 평생 그 이야기를 했소. ${c.ago}, 사람들 앞에서 당한 그 일 말이오."` : `${J(c.by1, '이/가')} 이제는 제법 행세하는 사람이 되어 나타났다. 그때 그 일의 앙금이 얼굴에 그대로였다.`}`,
  ],
  snub: [
    (c) => `${lead(c)}${J(c.by1, '이/가')} 찾아왔다. "${c.ago}에 내가 손을 벌렸을 때 ${c.inh ? `${c.pw}께서` : '당신이'} 문을 닫았지. 그때 그 일 말이야."`,
    (c) => `${lead(c)}${J(c.by1, '이/가')} 형편이 피어 돌아왔다. 그리고 그때 그 일을 꺼냈다. ${c.ago}, 도와 달라던 사람을 돌려보낸 날이다.`,
  ],
  witness: [
    (c) => `${lead(c)}${J(c.by1, '이/가')} 찾아왔다. 목소리를 낮췄다. "${c.ago}에 내가 본 걸 기억하오? 그때 그 일 말이오. 나는 지금까지 입을 다물었소."`,
    (c) => `${lead(c)}${J(c.by1, '이/가')} 내 앞에 앉았다. 그 사람은 그때 그 일을 다 보았다. ${c.ago}의 일이다. 이제 와서 그 이야기를 꺼내는 데는 까닭이 있을 것이다.`,
  ],
  blindGood: [
    (c) => `${lead(c)}${J(c.by1, '이/가')} 찾아왔다. "${c.ago}에 ${c.inh ? `${c.pw}께서` : '당신이'} 못 본 척해 주셨지요. 그때 그 일이 아니었으면 저는 끌려갔을 겁니다."`,
  ],
  blindBad: [
    (c) => `${lead(c)}${J(c.by1, '이/가')} 찾아왔다. "${c.ago} ${c.place}에서 ${c.inh ? `${c.pw}께서는` : '당신은'} 다 보고도 지나갔소. 그때 그 일 말이오."`,
    (c) => `${lead(c)}${J(c.by1, '이/가')} 나를 알아보았다. 그때 그 일, ${c.ago} 그 자리에 내가 있었다는 것을 그 사람은 잊지 않았다.`,
  ],
};

// 갚으러 온 사람의 몫
export const REPAY_OFFER = [
  (c) => `${J(c.by, '이/가')} 은화 주머니를 내밀었다. 은화 ${c.gift}닢쯤 되어 보였다.`,
  (c) => `${J(c.by, '은/는')} 은화 ${c.gift}닢과 함께, 앞으로 무슨 일이 있으면 자기를 찾으라고 했다.`,
  (c) => `${J(c.by, '이/가')} 가져온 것은 은화 ${c.gift}닢과 좋은 천 한 필이었다.`,
];
export const RECKON_ASK = [
  (c) => `${J(c.by, '은/는')} 은화 ${c.fine}닢으로 셈하자고 했다. 아니면 이 고장 사람들이 다 알게 될 거라고.`,
  (c) => `${J(c.by, '은/는')} 사과를 받으러 왔다고 했다. 돈은 필요 없다고. 그 말이 더 무거웠다.`,
  (c) => `${J(c.by, '은/는')} 갚을 것을 갚으라고 했다. 은화 ${c.fine}닢. 그 일로 잃은 것에 비하면 적은 돈이라고.`,
];
export const DUE_ASK = [
  (c) => `약속을 지키려면 은화 ${c.fine}닢과 몇 달의 수고가 든다.`,
  (c) => `약속을 지키려면 내 일을 접고 한 철을 그 사람 일에 써야 한다.`,
];

export const RESULT = {
  takeGift: ['은화를 받았다. ${by:은/는} 그제야 홀가분한 얼굴로 돌아갔다.', '받기로 했다. 갚을 것을 갚는 사람의 얼굴은 생각보다 밝았다.', '고맙게 받았다. 오래 묵은 셈 하나가 끝났다.'],
  refuse: ['"갚을 것 없소." ${by:은/는} 한참 머뭇거리다 주머니를 거두었다. 그리고 이 고장 사람들에게 그 이야기를 했다.', '받지 않았다. ${by:은/는} 대신 내 손을 오래 잡았다.'],
  favor: ['돈 대신 부탁 하나를 했다. ${by:은/는} 두말없이 들어주었다. 그때 심은 것이 이렇게 돌아왔다.', '은화는 반만 받고, 나머지는 나중에 내 식구가 어려울 때 써 달라고 했다. ${by:은/는} 그러겠다고 약속했다.'],
  sorryOk: ['고개를 숙였다. 변명하지 않았다. ${by:은/는} 오래 나를 보다가 "됐소" 하고 돌아섰다. 다 풀린 것은 아니겠지만 매듭 하나는 풀렸다.', '그때 그 일을 처음부터 끝까지 내 입으로 말하고 사과했다. ${by}의 어깨가 조금 내려갔다.'],
  sorryInh: ['${pw}의 일을 내가 대신 사과했다. 변명은 하지 않았다. ${by:은/는} 한참 나를 보다가 "자식이 무슨 죄겠소" 하고 돌아섰다.', '집안의 이름으로 고개를 숙였다. ${by:은/는} 그 사과를 받았다. ${pw}가 지고 간 짐 하나를 내가 내려놓았다.'],
  sorryBad: ['사과했지만 ${by:은/는} 받지 않았다. "말로 끝날 일이 아니오." 그 사람은 돌아가서 그 이야기를 했다.', '사과는 너무 늦었다. ${by:은/는} 내 말을 끝까지 듣지도 않고 나갔다.'],
  pay: ['은화를 셈해 주었다. ${by:은/는} 받고서도 한동안 서 있었다. 돈으로 끝나는 일도 있고, 끝난 척하는 일도 있다.', '은화를 건넸다. 셈은 끝났다. ${by:은/는} 다시는 오지 않을 것이다.'],
  stand: ['"지난 일이오." 물러서지 않았다. ${by:은/는} 이를 악물고 돌아갔다. 그 이름은 앞으로도 내 근처를 맴돌 것이다.', '맞섰다. 그때 그 일에도 까닭이 있었다고 말했다. ${by:은/는} 듣지 않았다. 그 뒤로 고장에 내 이야기가 돌았다.'],
  standWin: ['맞섰다. 그때 그 일의 앞뒤를 차근차근 말하자 둘러선 사람들이 내 쪽으로 기울었다. ${by:은/는} 말없이 물러났다.'],
  keep: ['약속을 지켰다. 몇 달이 걸렸고 은화도 들었다. ${by:은/는} 떠나며 "그쪽 집안 말은 믿을 만하다"고 했다.', '약속대로 했다. 쉽지 않았다. 그래도 그때의 나와 지금의 나가 같은 사람이라는 것은 지켰다.'],
  delay: ['조금만 더 기다려 달라고 했다. ${by:은/는} 내키지 않는 얼굴로 고개를 끄덕였다. 다음에는 기다려 주지 않을 것이다.'],
  breakIt: ['못 지키겠다고 했다. ${by:은/는} 아무 말 없이 일어섰다. 그 말이 고장에 퍼지는 데는 한 달도 걸리지 않았다.'],
};
