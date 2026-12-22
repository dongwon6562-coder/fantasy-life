// 62단계 도우미2: 나와 그 사람이 이미 어떤 사이인가. '처음 만남' 글과 장례·결투 글이 같은 답을 쓰게 한곳에서 본다.
import { ageYears } from '../npc.js';

const by = (g, id) => (id == null ? null : g.people.find((p) => p.id === id) ?? null);

/** 이 사람에게 이미 배우고 있거나 배운 적이 있나 */
export function pupilOf(g, p) {
  if (!p) return false;
  if (g.mpath?.teacher === p.id || g.sword?.master === p.id) return true;
  if (g.flags?.mage_student && p.job === 'hedge_mage' && p.known) return true;
  if (Object.values(g.pathfolk?.ways ?? {}).some((w) => w?.master === p.id)) return true;
  return (p.memories ?? []).some((x) => x.tag === 'pupil');
}

/** 식구면 부르는 말('아버지'·'언니'·'할멈'…), 아니면 null */
export function kinWord(g, p) {
  const m = by(g, g.player.id);
  if (!m || !p || p.id === m.id) return null;
  if (p.id === m.fatherId) return '아버지';
  if (p.id === m.motherId) return '어머니';
  if (p.id === m.spouseId || p.spouseWas === m.id) return p.sex === 'm' ? '남편' : '아내';
  if ((m.childIds ?? []).includes(p.id) || p.fatherId === m.id || p.motherId === m.id) return p.sex === 'm' ? '아들' : '딸';
  if (p.id === g.origins?.ties?.fence) return '할멈';
  const same = (k) => m[k] != null && p[k] === m[k];
  if (same('fatherId') || same('motherId')) {
    const older = p.ageMonths > m.ageMonths;
    return older ? (p.sex === 'm' ? (m.sex === 'm' ? '형' : '오빠') : (m.sex === 'm' ? '누나' : '언니')) : p.sex === 'm' ? '남동생' : '여동생';
  }
  for (const k of ['fatherId', 'motherId']) { const q = by(g, m[k]); if (q && (p.id === q.fatherId || p.id === q.motherId)) return p.sex === 'm' ? '할아버지' : '할머니'; }
  return (g.player.familyIds ?? []).includes(p.id) ? (ageYears(p) >= ageYears(m) + 15 ? '집안 어른' : '식구') : null;
}

/** 결투 상대가 가까운 사람인가: 'kin' | 'teacher' | 'friend' | null */
export function nearFoe(g, id) {
  const p = by(g, id);
  if (!p) return null;
  if (kinWord(g, p)) return 'kin';
  if (pupilOf(g, p)) return 'teacher';
  return g.childhood?.friend === p.id || (p.affection ?? 0) >= 25 ? 'friend' : null;
}
