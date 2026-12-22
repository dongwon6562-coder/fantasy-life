// 숲지기와 나무꾼의 삶 (52단계): 나무 베기(장작·목재), 벌목권, 숯가마, 팔기, 어린나무 심기, 숲지기 되어 숲 돌기(밀렵꾼·도벌꾼·산불),
// 몰래 베다 들키기, 오래된 숲의 금기. 새 행동은 숲이 있는 고장에서만, 팔 것이 있을 때만, 숲지기일 때만 보인다.
import { ACTIONS } from '../actions.js';
import { gainStat } from '../game.js';
import { L, defineScene, queueScene, sceneQueued, note, chron, tired, stress, check } from '../adventure/core.js';
import { playerPower } from '../adventure/combat.js';
import { deed } from '../repute/index.js';
import { J } from '../narrative/text.js';
import {
  W, M, mi, clamp, here, placeName, pick, free, grown, WOODS, woodAt, woodOf, OWNER, KEEPER_WORD, needsPermit, hasPermit, barred, isKeeper, lawful,
  priceOf, ITEM, ITEM_UNIT, flog, wlog, stockCount, SUMMER,
} from './state.js';
import { startFire } from './world.js';

const stat = (g, id) => g.player.stats[id] ?? 0;
const pay = (g, n) => { const p = Math.max(0, Math.min(n, g.player.money)); g.player.money -= p; return p; };
const injure = (g, name, months) => g.player.injuries.push({ name, months });
const fee = (g, pl) => Math.round((WOODS[pl].fee ?? 10) * (1 + clamp((60 - woodOf(g, pl).size) / 80, 0, 0.5)));
const wanted = (g) => Object.values(g.crime?.bounty ?? {}).some((v) => (+v || 0) > 0) || !!g.crime?.jailed;
const name = (pl) => WOODS[pl].name;
const a0 = (pl) => WOODS[pl].tree.split('와 ')[0];
const setJob = (g, job) => { const me = M(g); if (me.job !== job) { me.job = job; me.since = mi(g); } };

/* ---------- 나무 베기 ---------- */
ACTIONS.push({
  id: 'fo_fell', name: '숲에서 나무를 벤다', icon: 'labor',
  desc: '도끼를 메고 숲에 든다. 장작을 패고, 곧은 줄기는 다듬어 목재로 쌓는다. 영주·왕실·교단의 숲은 벌목권이 있어야 떳떳하다.',
  available: (g) => { const pl = here(g), a = woodAt(pl); return grown(g) && free(g) && !!a && a.owner !== 'elf' && !woodOf(g).fire && !sceneQueued(g, 'fo_taboo') && !sceneQueued(g, 'fo_caught') && !(barred(g, pl) && (M(g).busted[pl] ?? 0) >= 3); },
  run(g, rng) {
    const pl = here(g), a = WOODS[pl], w = woodOf(g), me = M(g);
    tired(g, 12);
    // 오래된 숲의 금기: 처음 들면 먼저 그 나무 앞에 선다
    if (a.grove && !me.taboo[pl]) { queueScene(g, 'fo_taboo', { place: pl }, { first: true }); return `${a.name} 깊이 들어갔다. 숲이 갑자기 조용해졌다.`; }
    const ok = lawful(g, pl);
    if (!ok && !barred(g, pl) && rng.chance(w.ban ? 0.45 : 0.3)) {
      queueScene(g, 'fo_caught', { place: pl }, { first: true });
      return `도끼질 소리가 숲에 울렸다. 멀리서 누가 휘파람을 불었다.`;
    }
    if (!ok && barred(g, pl) && rng.chance(0.6)) {
      queueScene(g, 'fo_caught', { place: pl, again: true }, { first: true });
      return pick(rng, ['한 번 걸린 숲이다. 숲지기가 이 길목을 지키고 있었다.', '나무에 도끼를 대자마자 덤불이 움직였다. 낯익은 지팡이 끝이 보였다.', '숲 어귀 나무에 내 얼굴을 닮은 그림이 붙어 있었다. 그래도 들어갔다.']);
    }
    const v = stat(g, 'str') * 0.6 + stat(g, 'agi') * 0.2;
    const wood = 2 + (v >= 30 ? 1 : 0) + (rng.chance(0.5) ? 1 : 0) - (w.size < 25 ? 1 : 0), timber = w.size >= 35 && rng.chance(clamp(v / 60, 0.2, 0.8)) ? 1 + (v >= 40 ? 1 : 0) : 0;
    me.stock.wood += wood; me.stock.timber += timber; me.felled += 1;
    w.size = clamp(w.size - 0.3 - timber * 0.2, 0, 100);
    gainStat(g, 'str', 0.25);
    if (me.job !== 'keeper') setJob(g, 'cutter');
    const tree = a.tree, m = g.date.month, scene = pick(rng, [
      `${tree} 한 그루를 쓰러뜨렸다. 넘어가는 소리가 골짜기를 한참 울렸다.`,
      `해가 질 때까지 도끼를 휘둘렀다. 손바닥에 물집이 잡혔다가 터졌다.`,
      `쐐기를 박아 통나무를 쪼갰다. 갓 쪼갠 나무에서 달큰한 냄새가 났다.`,
      `다른 나무꾼과 톱 양 끝을 잡고 하루 종일 켰다. 저녁에 그가 빵을 나눠 주었다.`,
      `쓰러진 나무의 가지를 치고 줄기를 자로 재어 토막 냈다. 나이테를 세다가 쉰에서 그만두었다.`,
      `통나무를 소에 매어 숲길로 끌어냈다. 소가 몇 번이나 멈춰 서서 나를 돌아보았다.`,
      ...(m === 12 || m <= 2 ? ['언 나무는 도끼날을 튕겨 냈다. 입김이 수염에 하얗게 얼었다.', '눈 속에 쓰러진 나무를 파내어 장작으로 팼다. 해가 짧아 금세 어두워졌다.'] : []),
      ...(m >= 9 && m <= 11 ? ['도끼질할 때마다 노란 잎이 비처럼 쏟아졌다.', '겨울 땔감을 미리 하려는 사람들로 숲이 북적였다. 여기저기서 도끼 소리가 메아리쳤다.'] : []),
      ...(m >= 6 && m <= 8 ? ['송진 냄새가 숨이 막히게 짙었다. 땀이 눈에 들어가 따가웠다.', '한낮엔 그늘에서 쉬고 아침저녁으로만 도끼를 들었다.'] : []),
      ...(m >= 3 && m <= 5 ? ['물이 오른 나무는 무겁고 질겼다. 도끼 자국에서 수액이 배어 나왔다.'] : []),
    ]);
    const got = `${J(`장작 ${wood}바리${timber ? `, 목재 ${timber}짐` : ''}`, '을/를')} 쌓았다.`;
    const law = ok ? '' : ' 들키지는 않았다. 숲 주인의 나무였다.';
    if (w.size < 25) return `${scene} 쓸 만한 나무가 별로 없었다. 숲이 ${w.size < 15 ? '거의 남지 않았다' : '휑하다'}. ${got}${law}`;
    return `${scene} ${got}${law}`;
  },
});

/* ---------- 벌목권 ---------- */
ACTIONS.push({
  id: 'fo_permit', name: '벌목권을 산다', icon: 'seal',
  desc: '숲 주인에게 한 해 동안 이 숲에서 나무를 벨 수 있는 허가를 산다. 숲이 줄수록 값이 오른다.',
  available: (g) => { const pl = here(g); return grown(g) && free(g) && needsPermit(pl) && !hasPermit(g, pl) && !isKeeper(g, pl) && !woodOf(g, pl).ban && !barred(g, pl) && g.player.money >= fee(g, pl); },
  run(g) {
    const pl = here(g), n = fee(g, pl), me = M(g), a = WOODS[pl];
    if (barred(g, pl)) return `${J(KEEPER_WORD[a.owner], '이/가')} 장부를 넘겨 보더니 내 이름에서 손가락을 멈추었다. "몰래 베다 걸린 사람한테는 허가를 안 내주오. ${Math.max(1, Math.ceil((me.barred[pl] - mi(g)) / 12))}해는 기다리시오."`;
    if (g.player.money < n) return `${OWNER[a.owner]}의 장부 관리인이 값을 불렀다. 은화 ${n}닢. 주머니에 그만큼이 없었다.`;
    pay(g, n);
    me.permit[pl] = mi(g) + 12;
    flog(g, `${a.name}의 벌목권을 샀다 (은화 ${n}닢).`);
    return `은화 ${n}닢을 세어 주었다. 관리인이 나무패에 인두로 표식을 지져 내밀었다. "${a.name}. 한 해 동안이오. 어린나무와 표시한 나무는 손대지 마시오."`;
  },
});

/* ---------- 팔기 ---------- */
ACTIONS.push({
  id: 'fo_sell', name: '장작과 목재, 숯을 판다', icon: 'coin',
  desc: '쌓아 둔 장작·목재·숯을 장에 내다 판다. 겨울엔 장작이, 대장간 많은 고장에선 숯이, 큰 공사가 많은 도시에선 목재가 비싸다.',
  available: (g) => grown(g) && free(g) && stockCount(g) > 0,
  run(g, rng) {
    const pl = here(g), me = M(g), parts = [], soldCoal = me.stock.coal > 0, soldTimber = me.stock.timber > 0;
    let sum = 0;
    for (const k of ['wood', 'timber', 'coal']) {
      const n = me.stock[k]; if (!n) continue;
      const p = priceOf(g, pl, k), v = Math.round(n * p);
      sum += v; me.stock[k] = 0; parts.push(`${ITEM[k]} ${n}${ITEM_UNIT[k]}에 ${v}닢`);
    }
    g.player.money += sum; me.earned += sum;
    flog(g, `${placeName(pl)} 장에서 ${J(parts.join(', '), '을/를')} 받았다.`);
    const m = g.date.month, st0 = parts.join(', ');
    const open = pick(rng, [
      `${placeName(pl)} 장터에 수레를 댔다.`,
      ...(m === 12 || m <= 2 ? ['언 장터에 장작 수레를 대자 사람들이 줄을 섰다. 값을 깎는 사람도 없었다.'] : []),
      ...(soldCoal ? ['대장간 도제가 숯 자루를 들어 흔들어 보더니 쇳소리가 난다며 다 가져갔다.'] : []),
      ...(soldTimber ? ['목수 하나가 목재 결을 손톱으로 긁어 보고 값을 불렀다.'] : []),
      '장터 귀퉁이에 나무를 부려 놓고 해 질 때까지 기다렸다.',
    ]);
    return `${open} ${st0}. 모두 은화 ${sum}닢이었다.`;
  },
});

/* ---------- 숯가마 ---------- */
ACTIONS.push({
  id: 'fo_kiln', name: '숯가마를 쌓는다', icon: 'torch',
  desc: '장작 여섯 바리를 둥글게 세우고 흙과 떼로 덮어 불을 넣는다. 다음 달에 가마를 연다. 지키지 않으면 무너지거나 불이 번진다.',
  available: (g) => { const pl = here(g); return grown(g) && free(g) && !!woodAt(pl) && M(g).stock.wood >= 6 && !M(g).kilns.some((k) => k.place === pl) && M(g).kilns.length < 2; },
  run(g) {
    const pl = here(g), me = M(g), loads = Math.min(12, me.stock.wood);
    me.stock.wood -= loads;
    me.kilns.push({ place: pl, at: mi(g), loads, state: 'burn' });
    if (me.job !== 'keeper') setJob(g, 'charcoal');
    tired(g, 10);
    return `${name(pl)}의 빈터에 장작 ${loads}바리를 둥글게 세우고 젖은 흙과 떼를 덮었다. 꼭대기 구멍에 불씨를 떨어뜨리자 흰 연기가 가늘게 올랐다. 다음 달에 연다.`;
  },
});
const kilnOf = (g, s) => M(g).kilns.find((k) => k.place === s.place && k.at === s.when && k.state === 'ready');
defineScene('fo_kiln', {
  need: (g, s) => !!kilnOf(g, s) && here(g) === s.place,
  title: () => '숯가마를 여는 밤',
  text: (g, s) => {
    const k = kilnOf(g, s);
    return `한 달 동안 연기가 흰빛에서 푸른빛으로 바뀌었다. 장작 ${k.loads}바리가 든 가마다. 연기 빛이 맑아지면 구멍을 막아 불을 죽여야 한다. 너무 일찍 막으면 덜 탄 나무가 나오고, 늦으면 재가 된다.${SUMMER(g.date.month) ? ' 바람이 마른 풀 위로 분다.' : ''}`;
  },
  choices: () => [
    { label: '밤새 가마 곁에서 연기 빛을 지킨다', key: 'watch' },
    { label: '연기가 맑아 보이니 지금 막는다', key: 'early' },
    { label: '늙은 숯쟁이에게 은화를 주고 봐 달라 한다', key: 'hire' },
    { label: '눈을 붙이고 새벽에 본다', key: 'sleep' },
  ],
  resolve(g, rng, s, key) {
    const k = kilnOf(g, s), me = M(g);
    k.state = 'done'; me.kilns = me.kilns.filter((x) => x !== k);
    let got, text;
    if (key === 'watch') {
      tired(g, 15);
      const good = check(rng, stat(g, 'sen') * 0.7 + stat(g, 'wil') * 0.3, 22);
      got = Math.round(k.loads * (good ? 0.9 : 0.65)); gainStat(g, 'sen', 0.3);
      text = good ? '새벽녘 연기가 물빛처럼 맑아졌을 때 구멍을 막았다. 사흘 뒤 흙을 걷자 검고 단단한 숯이 쇳소리를 내며 부딪혔다.' : '졸다가 깨어 보니 연기가 조금 늦었다. 숯 절반은 좋고 절반은 바스러졌다.';
    } else if (key === 'early') {
      got = Math.round(k.loads * 0.5);
      text = '서둘러 막았다. 흙을 걷자 속이 덜 탄 검붉은 장작이 반쯤 섞여 나왔다. 그래도 팔 만한 숯은 건졌다.';
    } else if (key === 'hire') {
      if (pay(g, 4) < 4) { got = Math.round(k.loads * 0.55); text = '주머니가 비어 숯쟁이가 고개를 저었다. 혼자 어설프게 막았다. 숯이 반쯤 바스러졌다.'; }
      else { got = Math.round(k.loads * 0.85); text = '늙은 숯쟁이가 가마 둘레를 한 바퀴 돌며 흙을 손바닥으로 두드리더니, 해 뜨기 직전에 막으라고 했다. 그 말대로 했다. 좋은 숯이 나왔다.'; }
    } else {
      if (rng.chance(SUMMER(g.date.month) ? 0.35 : 0.2)) {
        got = 0; text = '새벽에 매캐한 냄새에 깼다. 가마 한쪽이 무너져 불이 바람을 먹고 있었다. 흙을 퍼부어 겨우 껐다. 숯은 하나도 건지지 못했다.';
        if (SUMMER(g.date.month) && rng.chance(0.4)) { startFire(g, s.place, rng, 6); text += ' 불씨 몇 개가 마른 덤불로 날아갔다. 숲 한 귀퉁이가 탔다.'; deed(g, 'kind', -1, `${placeName(s.place)}의 숲에 불을 냈다더라`); }
      } else { got = Math.round(k.loads * 0.6); text = '새벽에 보니 연기가 이미 맑았다. 서둘러 막았다. 조금 재가 됐지만 숯은 숯이었다.'; }
    }
    me.stock.coal += got;
    if (got) flog(g, `숯가마를 열어 숯 ${got}자루를 얻었다.`);
    return got ? `${text} 숯 ${got}자루.` : text;
  },
});

/* ---------- 어린나무 심기 ---------- */
ACTIONS.push({
  id: 'fo_plant', name: '어린나무를 심는다', icon: 'sheaf',
  desc: '봄에 벤 자리와 탄 자리에 어린나무를 심는다. 돈은 안 되지만 숲은 그만큼 돌아온다.',
  available: (g) => { const pl = here(g), w = woodOf(g, pl); const m = g.date.month; return grown(g) && free(g) && !!w && WOODS[pl].owner !== 'elf' && w.size < 70 && !w.fire && m >= 3 && m <= 5 && M(g).plantAt !== mi(g); },
  run(g, rng) {
    const pl = here(g), w = woodOf(g, pl), me = M(g);
    w.size = clamp(w.size + 1.2, 0, 100); me.planted += 1; me.plantAt = mi(g); tired(g, 8);
    if (me.planted === 5) deed(g, 'kind', 2, `${name(pl)}에 해마다 어린나무를 심는 사람이 있다더라`);
    if (me.planted === 20) chron(g, `${g.player.name}, ${name(pl)}에 어린나무 스무 해 몫을 심다.`, 30);
    flog(g, `${name(pl)}에 어린나무를 심었다.`);
    return w.burnt && mi(g) - w.burnt < 36
      ? '불탄 그루터기 사이 검은 흙에 어린 묘목을 꽂았다. 재가 손톱 밑에 끼었다. 이것들이 자라 그늘이 될 때 나는 여기 없을지도 모른다.'
      : pick(rng, [
        '벤 자리마다 한 뼘짜리 묘목을 꽂고 발로 흙을 눌렀다. 지나가던 아이가 무슨 나무냐고 물었다.',
        `작년에 심은 ${a0(pl)} 묘목 가운데 절반이 살아남았다. 죽은 자리에 새로 꽂았다.`,
        '도토리를 한 주머니 주워 그루터기 사이에 묻었다. 다람쥐가 반은 파 먹을 것이다.',
        '묘목 둘레에 가시덤불을 둘러 사슴이 뜯지 못하게 했다. 손등이 온통 긁혔다.',
        '비 오는 날을 골라 심었다. 흙이 부드러워 하루에 백 그루를 넘게 꽂았다.',
      ]);
  },
});

/* ---------- 숲지기 ---------- */
ACTIONS.push({
  id: 'fo_keeper', name: '숲지기 자리를 청한다', icon: 'eye',
  desc: '숲 주인에게 숲지기가 되겠다고 청한다. 다달이 품삯을 받고 숲을 돌며 밀렵꾼과 도벌꾼을 잡는다. 석 달 넘게 숲을 비우면 자리를 잃는다.',
  available: (g) => { const pl = here(g), a = woodAt(pl); return grown(g) && free(g) && !!a && ['lord', 'crown', 'church'].includes(a.owner) && !M(g).keeper && !barred(g, pl) && !wanted(g); },
  run(g) {
    const pl = here(g), a = WOODS[pl], me = M(g), w = woodOf(g, pl);
    if (playerPower(g) < 12 && stat(g, 'sen') < 28) return `${OWNER[a.owner]}의 집사가 나를 위아래로 훑었다. "밀렵꾼은 칼을 찬다오. 몸을 더 만들어 오시오."`;
    me.keeper = pl; me.keptAt = mi(g); setJob(g, 'keeper');
    flog(g, `${a.name}의 숲지기가 되었다.`);
    note(g, `${a.name}의 숲지기가 되었다.`);
    const old = w.keeper; w.keeper = g.player.name;
    return `${OWNER[a.owner]}의 집사가 녹색 두건과 뿔피리, 숲 지도를 내주었다. "${J(old, '이/가')} 다른 숲으로 옮겨 갔소. 다달이 은화 ${a.owner === 'crown' ? 9 : 6}닢. 사슴 한 마리 없어지면 그 값은 당신 품삯에서 나가오."`;
  },
});
const keeperHere = (g) => isKeeper(g, here(g));
const BAND = (g) => (g.outlaws?.bands ?? []).find((b) => !b.gone)?.name ?? null;
ACTIONS.push({
  id: 'fo_patrol', name: '숲을 돈다', icon: 'lantern',
  desc: '맡은 숲을 한 바퀴 돈다. 덫과 도끼 자국, 연기를 살핀다.',
  available: (g) => grown(g) && free(g) && keeperHere(g) && !sceneQueued(g, 'fo_poacher') && !sceneQueued(g, 'fo_feller') && !sceneQueued(g, 'fo_fire'),
  run(g, rng) {
    const pl = here(g), w = woodOf(g, pl), me = M(g), m = g.date.month;
    me.keptAt = mi(g); tired(g, 10); gainStat(g, 'sen', 0.2);
    const r = rng.next();
    if (w.fire) { queueScene(g, 'fo_fire', { place: pl }, { first: true }); return '바람에 탄내가 실려 왔다.'; }
    if (SUMMER(m) && r < 0.06) { startFire(g, pl, rng, 8); queueScene(g, 'fo_fire', { place: pl }, { first: true }); return '능선 너머로 연기 한 줄기가 올랐다.'; }
    if (r < 0.32) { queueScene(g, 'fo_poacher', { place: pl, who: rng.int(0, 2) }, { first: true }); return '덤불 사이에 갓 놓은 올무가 보였다. 발자국이 아직 젖어 있다.'; }
    if (r < 0.5 || (w.ban && r < 0.6)) { queueScene(g, 'fo_feller', { place: pl, band: rng.chance(0.3) ? BAND(g) : null, cold: m === 12 || m <= 2 }, { first: true }); return '멀리서 도끼질 소리가 들렸다. 오늘은 벌목하는 날이 아니다.'; }
    const quiet = pick(rng, [
      '숲은 조용했다. 어린 사슴 두 마리가 개울에서 물을 마시다 나를 보고 달아났다.',
      '쓰러진 나무 하나가 길을 막고 있어 반나절을 들여 치웠다.',
      `표시해 둔 ${WOODS[pl].tree} 가운데 하나에 벼락 자국이 있었다. 장부에 적었다.`,
      '숲 가장자리 아이들이 도토리를 줍고 있었다. 못 본 척 지나갔다.',
    ]);
    return quiet;
  },
});

const sideOf = (s) => ['굶주린 아비', '젊은 사냥꾼 패거리', '이웃 마을 대장장이'][s.who ?? 0];
defineScene('fo_poacher', {
  need: (g, s) => isKeeper(g, s.place) && here(g) === s.place,
  title: () => '올무 곁의 사람',
  text: (g, s) => {
    const k = s.who ?? 0;
    const who = k === 0 ? '올무 곁에 웅크린 사람은 마른 사내였다. 품에서 산토끼 한 마리가 늘어져 있다. "애들이 사흘째 죽만 먹었소."'
      : k === 1 ? '젊은이 셋이 활을 들고 영주의 사슴을 쫓고 있었다. 하나가 나를 보고 휘파람을 불었다. 나머지 둘은 물러서지 않았다.'
        : '수레 옆에서 이웃 마을 대장장이가 사슴 한 마리를 끌어 올리고 있었다. 잔치에 쓸 고기라고 했다. 그는 나를 알고, 나도 그를 안다.';
    return `${J(WOODS[s.place].name, '을/를')} 돌다 밀렵꾼을 만났다. ${who}${s.heard ? ' 사정은 이미 들었다.' : ''}`;
  },
  choices: (g, s) => [
    { label: '붙잡아 영주의 집사에게 넘긴다', key: 'catch' },
    { label: '잡은 것만 빼앗고 쫓아 보낸다', key: 'take' },
    { label: '은화를 받고 못 본 척한다', key: 'bribe' },
    ...(!s.heard ? [{ label: '어디 사는 누군지 먼저 묻는다', key: 'ask' }] : [{ label: '아무것도 빼앗지 않고 보내 준다', key: 'free' }]),
  ],
  resolve(g, rng, s, key) {
    const me = M(g), k = s.who ?? 0, who = sideOf(s);
    if (key === 'ask') { queueScene(g, 'fo_poacher', { ...s, heard: true }, { first: true }); return k === 0 ? '숲 아래 오두막에 산다고 했다. 아내가 앓아누웠다고 했다. 말하는 동안 눈을 한 번도 들지 않았다.' : k === 1 ? '읍내 가죽장이 아들들이었다. 내기를 했다고 했다. 영주의 사슴을 먼저 잡는 쪽이 술을 산다고.' : '"딸 혼례요. 고기 없이 혼례를 치르면 그 집이 평생 흉을 들어." 그가 사슴 다리를 놓지 않고 말했다.'; }
    if (key === 'catch') {
      const fight = k === 1 && !check(rng, playerPower(g) + 6, 30);
      if (fight) { injure(g, '밀렵꾼의 화살이 스친 어깨', 1); stress(g, 4); return '다가서자 화살이 날아왔다. 어깨를 스쳤다. 셋은 숲 속으로 흩어졌다. 그들이 떨어뜨린 활 하나만 들고 돌아왔다.'; }
      me.caught += 1; g.player.money += 3; me.earned += 3;
      deed(g, 'honest', 1, null); if (k !== 1) deed(g, 'kind', -1, k === 0 ? '굶주린 사람을 영주에게 넘긴 숲지기가 있다더라' : null);
      flog(g, `밀렵꾼(${who})을 잡아 넘겼다.`);
      return k === 0 ? '손목을 묶어 영주관으로 데려갔다. 집사가 상으로 은화 세 닢을 주었다. 사내는 벌금을 낼 돈이 없어 노역에 끌려갔다. 그날 저녁 빵이 목에 걸렸다.' : k === 1 ? '한 놈의 활시위를 끊고 멱살을 잡았다. 나머지는 달아났다. 집사가 은화 세 닢을 주며 가죽장이 집에 벌금을 매기겠다고 했다.' : '대장장이는 순순히 따라왔다. 집사가 벌금을 매기는 동안 그는 나를 보지 않았다. 다음에 그 마을에 가면 말굽 갈아 줄 사람이 없을 것이다.';
    }
    if (key === 'take') { return `잡은 것을 내려놓게 하고 숲 밖으로 내쫓았다. "다음엔 넘기오." ${k === 0 ? '사내는 빈손으로 비틀비틀 내려갔다.' : '그들은 뒤돌아보며 욕을 했다.'}`; }
    if (key === 'bribe') {
      const n = k === 0 ? 0 : 5 + rng.int(0, 5);
      if (!n) return '"돈이 있으면 밀렵을 하겠소?" 사내가 빈 주머니를 뒤집어 보였다. 할 말이 없었다. 보내 주었다.';
      g.player.money += n; deed(g, 'honest', -1, null); flog(g, `밀렵꾼에게서 은화 ${n}닢을 받고 눈감아 주었다.`);
      return `은화 ${n}닢이 손바닥에 놓였다. 사슴은 그들 수레에 실려 갔다. 장부에는 "이상 없음"이라고 적었다.`;
    }
    deed(g, 'kind', 2, k === 0 ? '숲지기가 굶주린 밀렵꾼을 그냥 보내 주었다더라' : null);
    return k === 0 ? '"토끼는 가져가시오. 올무는 두고." 사내가 무릎을 꿇으려 했다. 일으켜 세웠다.' : '아무 말 없이 길을 비켜 주었다. 대장장이가 다음 날 내 집 문간에 사슴 뒷다리 하나를 놓고 갔다.';
  },
});

defineScene('fo_feller', {
  need: (g, s) => isKeeper(g, s.place) && here(g) === s.place,
  title: () => '몰래 베는 도끼',
  text: (g, s) => {
    const a = WOODS[s.place], w = woodOf(g, s.place);
    const who = s.band ? `${s.band} 패거리 몇이 수레를 대 놓고` : s.cold ? '마을 아낙과 늙은이들이 언 손으로' : '낯선 일꾼 여럿이 톱을 들고';
    return `${a.tree} 숲 안쪽에서 ${who} 나무를 베고 있었다.${w.ban ? ' 이 숲은 벌목이 막혀 있다.' : ' 벌목권 패를 찬 사람은 없다.'}${s.cold ? ' 땔감 없는 겨울이다.' : ''}`;
  },
  choices: (g, s) => [
    { label: '나서서 도끼를 내려놓게 한다', key: 'stop' },
    { label: '숨어서 얼굴과 수레를 세어 둔다', key: 'count' },
    ...(s.cold ? [{ label: '쓰러진 나무만 가져가라고 한다', key: 'mercy' }] : [{ label: '나무 값 몫을 받고 눈감는다', key: 'bribe' }]),
  ],
  resolve(g, rng, s, key) {
    const me = M(g), w = woodOf(g, s.place);
    if (key === 'stop') {
      if (s.band && !check(rng, playerPower(g), 36)) { injure(g, '도벌꾼 몽둥이에 맞은 머리', 2); stress(g, 6); w.size = clamp(w.size - 1, 0, 100); return `"숲지기 하나뿐이네." 몽둥이가 날아왔다. 정신을 차리니 수레도 사람도 없고 그루터기만 남았다.`; }
      me.caught += 1; g.player.money += 4; me.earned += 4; deed(g, 'brave', 1, null);
      if (s.cold) deed(g, 'kind', -2, '언 겨울에 땔감 줍는 늙은이들을 쫓아낸 숲지기가 있다더라');
      flog(g, '숲에서 몰래 베던 사람들을 막았다.');
      return s.cold ? '도끼를 빼앗았다. 늙은이 하나가 언 손을 비비며 울었다. 영주의 집사가 은화 네 닢을 주었다. 그 겨울 마을에서 나를 보는 눈이 차가웠다.' : '뿔피리를 불자 영주의 사냥꾼들이 달려왔다. 도벌꾼 둘이 묶여 갔다. 집사가 은화 네 닢을 주었다.';
    }
    if (key === 'count') {
      me.caught += s.band ? 2 : 1; g.player.money += 3; me.earned += 3;
      flog(g, '도벌꾼들의 얼굴과 수레를 세어 집사에게 알렸다.');
      return `덤불에 엎드려 얼굴 넷, 수레 둘, 말 한 필을 외웠다. 집사가 그 말을 듣고 병사들을 보냈다. 사흘 뒤 장터에서 수레 주인이 붙잡혔다. 은화 세 닢이 내 몫이었다.`;
    }
    if (key === 'mercy') { deed(g, 'kind', 2, '숲지기가 언 겨울 땔감은 눈감아 준다더라'); w.size = clamp(w.size - 0.5, 0, 100); return '"쓰러진 것, 마른 것만. 산 나무에 도끼 대면 그땐 나도 못 봐 주오." 그들은 고개를 숙이고 마른 가지를 묶었다.'; }
    const n = 6 + rng.int(0, 6);
    g.player.money += n; deed(g, 'honest', -2, null); w.size = clamp(w.size - 1.5, 0, 100);
    flog(g, `도벌꾼에게서 은화 ${n}닢을 받았다.`);
    return `우두머리가 웃으며 은화 ${n}닢을 내밀었다. 그날 숲에서 큰 나무 여섯 그루가 사라졌다. 장부에는 "바람에 쓰러짐"이라고 적었다.`;
  },
});

/* ---------- 산불 ---------- */
defineScene('fo_fire', {
  need: (g, s) => here(g) === s.place && !!woodOf(g, s.place)?.fire && grown(g),
  title: () => '산불',
  text: (g, s) => `${WOODS[s.place].name}에서 불이 났다. 연기가 해를 가리고, 바람이 불티를 마을 쪽으로 몰아온다.${isKeeper(g, s.place) ? ' 이 숲은 내가 맡은 숲이다.' : ''}`,
  choices: (g, s) => [
    { label: '마을로 뛰어가 종을 치고 사람을 모은다', key: 'call' },
    { label: '불 앞의 덤불을 베어 불길을 끊는다', key: 'break' },
    { label: '짐을 챙겨 바람 반대쪽으로 피한다', key: 'flee' },
  ],
  resolve(g, rng, s, key) {
    const w = woodOf(g, s.place), me = M(g), keep = isKeeper(g, s.place);
    if (keep) me.keptAt = mi(g);
    if (key === 'call') {
      w.fire.sev = Math.max(4, Math.round(w.fire.sev * 0.55)); tired(g, 15); deed(g, 'brave', 1, null);
      flog(g, `${WOODS[s.place].name}의 산불에 마을 사람을 모았다.`);
      return '종탑에 올라 줄을 당겼다. 양동이와 삽을 든 사람들이 쏟아져 나왔다. 밤새 물을 날랐다. 숲 한 자락을 잃었지만 불은 마을 앞 개울을 넘지 못했다.';
    }
    if (key === 'break') {
      const ok = check(rng, stat(g, 'str') * 0.6 + stat(g, 'wil') * 0.4 + (keep ? 6 : 0), 30);
      tired(g, 25);
      if (ok) { w.fire.sev = Math.max(3, Math.round(w.fire.sev * 0.4)); deed(g, 'brave', 2, `${placeName(s.place)}의 산불에 혼자 불길을 끊은 사람이 있다더라`); if (keep) g.player.money += 6; return `도끼로 덤불을 쳐 내고 흙을 뒤집어 맨땅 띠를 냈다. 불길이 그 띠 앞에서 머뭇거리다 주저앉았다.${keep ? ' 영주가 은화 여섯 닢을 보냈다.' : ''}`; }
      injure(g, '불에 덴 팔', 2); stress(g, 8);
      return '덤불을 반도 못 쳤을 때 바람이 돌았다. 불길이 머리 위로 넘어왔다. 팔을 데고 겨우 빠져나왔다.';
    }
    if (keep) { deed(g, 'brave', -2, '숲지기가 불난 숲을 두고 도망쳤다더라'); me.keptAt = mi(g) - 2; }
    return '보따리를 메고 바람을 등졌다. 돌아보니 산 하나가 붉게 타고 있었다. 사흘 뒤 비가 와서야 불이 잦아들었다.';
  },
});

/* ---------- 몰래 베다 들키기 ---------- */
defineScene('fo_caught', {
  need: (g, s) => here(g) === s.place && !!woodAt(s.place),
  title: (g, s) => woodOf(g, s.place).keeper,
  text: (g, s) => {
    const a = WOODS[s.place], w = woodOf(g, s.place);
    const why = w.ban ? '벌목이 막힌 숲' : `${OWNER[a.owner]}의 숲`;
    return `${KEEPER_WORD[a.owner]} ${J(w.keeper, '이/가')} 덤불에서 나왔다. 손에 쇠 박은 지팡이가 들려 있다. "${why}에서 허가 없이 도끼질이라." ${s.again ? '"또 당신이오?"' : '내 발밑에 갓 벤 나무가 누워 있다.'}`;
  },
  choices: () => [
    { label: '벌금을 내겠다고 한다', key: 'fine' },
    { label: '숲지기 손에 은화를 쥐여 준다', key: 'bribe' },
    { label: '도끼를 버리고 달아난다', key: 'run' },
  ],
  resolve(g, rng, s, key) {
    const pl = s.place, a = WOODS[pl], me = M(g), n = fee(g, pl) * (s.again ? 2 : 1);
    if (!barred(g, pl)) me.busted[pl] = 0;
    me.busted[pl] = (me.busted[pl] ?? 0) + 1; // 금지 중 세 번 걸리면 금지가 풀릴 때까지 숲 어귀에서 쫓겨난다
    if (key === 'fine') {
      const p = pay(g, n); me.fined += 1; me.barred[pl] = mi(g) + 12;
      flog(g, `${a.name}에서 몰래 베다 걸려 벌금 은화 ${p}닢을 냈다.`);
      return p >= n ? `벌금 은화 ${p}닢. 숲지기가 장부에 내 이름을 적었다. "한 해 동안 이 숲에서 허가는 없소." 벤 나무는 그가 가져갔다.` : `가진 돈을 다 털었다. 은화 ${p}닢. 숲지기가 혀를 차며 모자란 몫은 사흘 부역으로 갚으라 했다. 사흘 동안 영주의 울타리를 고쳤다.`;
    }
    if (key === 'bribe') {
      if (check(rng, stat(g, 'cha') * 0.5 + 10, s.again ? 34 : 24)) { pay(g, Math.round(n * 0.5)); deed(g, 'honest', -1, null); return `숲지기가 은화를 굴려 보더니 품에 넣었다. "나무는 가져가시오. 다음엔 밤에 오지 마시오. 귀가 밝은 건 나뿐이 아니오."`; }
      const p = pay(g, n * 2); me.fined += 1; me.barred[pl] = mi(g) + 24; deed(g, 'honest', -2, `${a.name}에서 몰래 나무를 베고 숲지기를 매수하려던 사람이 있다더라`);
      return `숲지기가 은화를 땅에 내던졌다. "나를 사려고?" 벌금은 두 배가 되었다. 은화 ${p}닢. 두 해 동안 이 숲에서 허가는 없다.`;
    }
    if (check(rng, stat(g, 'agi') * 0.7 + 8, 28)) { me.barred[pl] = mi(g) + 12; me.stock.wood = Math.max(0, me.stock.wood - 2); return '도끼를 던지고 내달렸다. 뒤에서 뿔피리 소리가 났다. 개울을 건너서야 숨을 돌렸다. 얼굴은 보였을 것이다.'; }
    injure(g, '숲지기 지팡이에 맞은 정강이', 1);
    const p = pay(g, n * 2); me.fined += 1; me.barred[pl] = mi(g) + 24;
    return `세 걸음도 못 가서 지팡이가 정강이를 쳤다. 벌금은 두 배였다. 은화 ${p}닢.`;
  },
});

/* ---------- 오래된 숲의 금기 ---------- */
defineScene('fo_taboo', {
  need: (g, s) => here(g) === s.place && !!WOODS[s.place]?.grove && !M(g).taboo[s.place],
  title: (g, s) => WOODS[s.place].grove.tree,
  text: (g, s) => {
    const gr = WOODS[s.place].grove;
    return `숲 한가운데 ${J(gr.tree, '이/가')} 서 있다. 둘레에 아무도 베지 않은 빈터가 동그랗다. 뿌리 곁에 누가 놓고 간 마른 꽃과 동전이 있다.${s.heard ? ` ${gr.who}에게 들은 말: ${gr.lore}` : ''}`;
  },
  choices: (g, s) => [
    ...(!s.heard ? [{ label: `${WOODS[s.place].grove.who}에게 이 나무 이야기를 묻는다`, key: 'ask' }] : []),
    { label: '뿌리에 술 한 모금을 붓고 다른 데서 벤다', key: 'pay' },
    { label: '빈터를 돌아 그냥 숲을 나온다', key: 'leave' },
    ...(WOODS[s.place].owner !== 'elf' ? [{ label: '이 아름드리를 베어 넘긴다', key: 'cut' }] : []),
  ],
  resolve(g, rng, s, key) {
    const pl = s.place, a = WOODS[pl], gr = a.grove, me = M(g), w = woodOf(g, pl);
    if (key === 'ask') { queueScene(g, 'fo_taboo', { ...s, heard: true }, { first: true }); return `${J(gr.who, '이/가')} 담뱃대를 털며 말했다. "그 나무 말이오?"`; }
    if (key === 'pay') { me.taboo[pl] = 'paid'; me.stock.wood += 2; flog(g, `${gr.tree}에 술을 붓고 다른 데서 나무를 했다.`); return `뿌리에 술을 붓고 한참 서 있었다. 바람이 가지를 흔들었다. 그 뒤로 이 숲에서는 도끼가 손에 잘 붙었다. 다른 데서 장작 2바리를 했다.`; }
    if (key === 'leave') { me.taboo[pl] = 'paid'; return '빈터를 크게 돌아 나왔다. 숲 어귀에서 돌아보니 그 나무만 혼자 해를 받고 있었다.'; }
    // 금기를 깬다
    me.taboo[pl] = 'cut'; me.stock.timber += 6; me.stock.wood += 4; w.size = clamp(w.size - 3, 0, 100);
    stress(g, 10); deed(g, 'kind', -3, `${placeName(pl)}의 ${J(gr.tree, '을/를')} 벤 사람이 있다더라`);
    chron(g, `${placeName(pl)}의 ${J(gr.tree, '이/가')} 베였다.`, 50);
    wlog(g, `${placeName(pl)}의 ${J(gr.tree, '이/가')} 베였다.`);
    if (rng.chance(0.5)) injure(g, '쓰러지는 가지에 맞은 등', 2);
    return `하루 종일 도끼질을 했다. 해 질 녘 ${J(gr.tree, '이/가')} 천둥 같은 소리를 내며 넘어갔다. 목재 6짐, 장작 4바리. 그날 밤 숲 쪽에서 오래 바람이 울었다. 마을 사람들은 다음 날부터 내게 인사를 하지 않았다.`;
  },
});

export { fee };
