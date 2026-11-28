// 숲지기와 나무꾼 (52단계): 한 달 흐름. 플레이어 없이도 돈다.
// - 숲마다 사람들이 베어 쓰는 만큼 준다. 큰 고장, 겨울, 뒤 시대일수록 많이 벤다. 막히거나 덜 베면 다시 자란다.
// - 여름에는 산불이 날 수 있다. 가뭄이 든 고장이면 훨씬 잦다. 불난 숲은 한두 달 타고 크게 준다.
// - 숲이 너무 줄면 주인이 벌목을 막는다(숲 법). 다시 자라면 풀린다.
// - 숯가마: 쌓은 다음 달에 불을 연다(그 자리에 있으면 장면, 없으면 혼자 탄다).
// - 숲지기: 다달이 품삯, 석 달 넘게 숲을 돌지 않으면 자리를 잃는다.
import { HOOKS } from '../hooks.js';
import { L, queueScene, chron, note } from '../adventure/core.js';
import { calamityAt } from '../nature/index.js';
import { techValue } from '../techtree/index.js';
import { J } from '../narrative/text.js';
import { W, M, mi, clamp, here, placeName, ownRng, pick, WOODS, WOOD_IDS, woodAt, OWNER, SUMMER, WINTER, KEEPERS, flog, wlog, grown } from './state.js';

const busy = (g) => L(g).queue.some((x) => /^fo_/.test(x.kind)) || !!g.pendingEvent;
const techF = (g) => { try { return clamp(techValue(g), 0, 3); } catch { return 0; } };

export function startFire(g, pl, rng, sev = null) {
  const w = W(g).woods[pl]; if (!w || w.fire) return null;
  const t = mi(g);
  w.fire = { at: t, until: t + (rng.chance(0.4) ? 1 : 0), sev: sev ?? 10 + Math.round(rng.next() * 18) };
  W(g).fires += 1;
  wlog(g, `${WOODS[pl].name}에 산불이 났다.`);
  return w.fire;
}

export function forestMonth(g, rng) {
  const s = W(g), t = mi(g), m = g.date.month, tech = techF(g);
  for (const pl of WOOD_IDS) {
    const a = WOODS[pl], w = s.woods[pl];
    if (m === 1) w.prev = w.size;
    // 타는 숲
    if (w.fire) {
      w.size = clamp(w.size - w.fire.sev / (w.fire.until - w.fire.at + 1), 0, 100);
      if (t >= w.fire.until) { wlog(g, `${a.name}의 불이 꺼졌다. 검은 그루터기만 남았다.`); w.fire = null; w.burnt = t; }
      continue;
    }
    // 베어 쓰는 양: 겨울엔 땔감이 많이 들고, 시대가 갈수록 공방·배·광산이 더 많이 쓴다. 막혔으면 몰래 조금만
    const use = a.use * (WINTER(m) ? 1.5 : 1) * (1 + tech * 0.35) * (w.ban ? 0.2 : 1);
    const grow = w.size < a.base ? 0.45 * (w.ban ? 1.5 : 1) * (w.burnt && t - w.burnt < 60 ? 1.3 : 1) * Math.max(0, 1 - w.size / (a.base + 30)) : 0;
    w.cut = use;
    w.size = clamp(w.size - use + grow, 0, 100);
    // 산불: 여름, 가뭄이면 훨씬 잦다
    if (SUMMER(m) && a.owner !== 'elf' && w.size > 20) {
      const dry = calamityAt(g, pl) === 'drought';
      if (rng.chance(dry ? 0.05 : 0.004)) {
        startFire(g, pl, rng, dry ? 18 + Math.round(rng.next() * 16) : null);
        if (here(g) === pl && !L(g).travel && grown(g) && !busy(g) && t - M(g).fireAt >= 12) { M(g).fireAt = t; queueScene(g, 'fo_fire', { place: pl }); }
        else if (here(g) === pl) g.news.unshift({ text: `${a.name}에서 연기가 오른다. 산불이다.`, rel: 80 });
      }
    }
    // 숲 법: 너무 줄면 막고, 다시 자라면 푼다 (엘프 숲은 늘 막혀 있다)
    if (a.owner !== 'elf') {
      if (!w.ban && w.size < 30) {
        w.ban = true;
        const who = a.owner === 'common' ? '마을 어른들이' : `${OWNER[a.owner]}의 사람들이`;
        wlog(g, `${who} ${a.name}의 벌목을 막았다.`);
        if (here(g) === pl) g.news.unshift({ text: `${who} ${a.name} 어귀에 말뚝을 박고 벌목 금지 방을 붙였다. 땔감 값이 뛴다.`, rel: 80 });
      } else if (w.ban && w.size >= 45) {
        w.ban = null;
        wlog(g, `${a.name}의 벌목 금지가 풀렸다.`);
        if (here(g) === pl) g.news.unshift({ text: `${a.name}의 벌목 금지 방이 내려졌다. 도끼 든 사람들이 다시 숲으로 간다.`, rel: 80 });
      }
    }
    // 연대기에 남는 큰 변화
    if (!w.low && w.size < 15) { w.low = true; chron(g, `${placeName(pl)}의 ${J(a.name, '이/가')} 거의 다 베여 나갔다.`, 40); }
    else if (w.low && w.size >= 55) { w.low = false; chron(g, `${placeName(pl)}의 ${J(a.name, '이/가')} 다시 우거졌다.`, 40); }
    if (rng.chance(0.004)) w.keeper = pick(rng, KEEPERS); // 숲지기가 바뀐다
  }
  meMonth(g, rng);
}

function meMonth(g, rng) {
  const me = M(g), t = mi(g);
  // 숯가마: 쌓은 다음 달 불을 연다
  for (const k of me.kilns) {
    if (k.state !== 'burn' || t - k.at < 1) continue;
    if (here(g) === k.place && !L(g).travel && !busy(g)) { k.state = 'ready'; queueScene(g, 'fo_kiln', { place: k.place, when: k.at }); }
    else if (t - k.at >= 2) { // 아무도 지키지 않은 가마
      const got = rng.chance(0.4) ? 0 : Math.max(1, Math.round(k.loads * 0.35));
      me.stock.coal += got; k.state = 'done';
      flog(g, got ? `${placeName(k.place)}에 두고 온 숯가마가 혼자 탔다. 숯 ${got}자루가 남았다.` : `${placeName(k.place)}에 두고 온 숯가마가 무너져 재만 남았다.`);
      if (!got && rng.chance(0.3)) startFire(g, k.place, rng, 6);
    }
  }
  me.kilns = me.kilns.filter((k) => k.state !== 'done');
  // 숲지기: 품삯, 오래 비우면 자리를 잃는다
  if (me.keeper) {
    const pl = me.keeper;
    if (t - me.keptAt > 3) {
      flog(g, `${J(WOODS[pl].name, '을/를')} 석 달 넘게 돌보지 않았다. 숲지기 자리를 잃었다.`);
      note(g, `${WOODS[pl].name} 숲지기 자리를 잃었다.`);
      me.keeper = null; if (me.job === 'keeper') me.job = null;
    } else {
      const wage = WOODS[pl].owner === 'crown' ? 9 : 6;
      g.player.money += wage; me.earned += wage;
    }
  }
}

HOOKS.afterMonth.push((g) => { if (!g.over) forestMonth(g, ownRng(g, 5203)); });
