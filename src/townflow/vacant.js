// 마을 자리가 비어 못 하는 까닭 (62단계 도우미4). actions.js가 읽으므로 가벼운 것만 불러온다. 자리를 채우는 일은 posts.js.
import { living } from '../npc.js';

const WHY = {
  priest: '예배당 사제 자리가 비었다. 교구에서 새 사제를 보낸다고 한다',
  guard: '초소가 비어 있다. 영주가 새 경비대원을 보낸다고 한다',
  innkeeper: '여관 주인이 없어 부엌 불이 꺼져 있다. 맡을 사람을 찾는 중이다',
};
/** 에른에서 그 자리를 맡은 사람 */
export const holder = (g, job) => living(g).find((p) => !p.isPlayer && (p.place ?? 'ern') === 'ern' && p.job === job);
/** 비어 있으면 까닭 한 줄, 사람이 있으면 null */
export const vacantWhy = (g, job) => (holder(g, job) ? null : WHY[job] ?? '맡은 사람이 없다');
