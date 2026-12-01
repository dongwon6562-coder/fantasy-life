// 화면용: 풀리지 않은 일의 모든 것을 한 번에.
import { M, KINDS, mi, here, placeName, openHere, kindName, caseTitle } from './core.js';

const view = (c, g) => ({
  id: c.id, kind: c.kind, kindName: kindName(c), place: c.place, placeName: placeName(c.place), year: c.year, victim: c.victim, title: caseTitle(c), state: c.state, by: c.by ?? null,
  suspects: c.suspects.map((s) => ({ name: s.name, role: s.role, motive: s.motive, cleared: !!s.cleared, pointed: !!s.pointed })),
  clues: [...(c.clues ?? [])], heat: c.heat ?? 0,
  // 55단계 도우미3: 여섯 달 넘게 아무 진전이 없으면 stalled (화면이 접을 수 있게), fadesIn: 흐지부지 맺기까지 남은 달
  // 다섯 해 넘게 한 번도 캐지 않은 삶이면 새 사건도 처음부터 stalled (안 캐는 삶에 카드가 마흔 해 서지 않게)
  stalled: c.state === 'open' && (mi(g) - (c.probedAt ?? c.at) >= 6 || (!c.clues?.length && mi(g) - (M(g).probedAt ?? -999) >= 60)),
  fadesIn: c.state === 'open' ? Math.max(0, (c.clues?.length ? 36 : 18) - (mi(g) - (c.probedAt ?? c.at))) : null,
});

export function mysteryStatus(g) {
  const m = M(g), c = openHere(g);
  return {
    here: c ? view(c, g) : null,
    open: m.cases.map((x) => view(x, g)),
    cold: m.cold.map((x) => ({ ...view(x, g), accused: x.accused ?? null, exposed: !!x.exposed, ancestor: !!x.ancestor, culprit: x.exposed || x.state === 'cleared' ? x.culprit ?? null : null })),
    solved: m.solved, wrong: m.wrong, framed: m.framed, dropped: m.dropped, oldSolved: m.oldSolved,
    kinds: Object.entries(KINDS).map(([id, k]) => ({ id, name: k.name })),
    place: here(g), log: m.log.slice(0, 12),
  };
}
