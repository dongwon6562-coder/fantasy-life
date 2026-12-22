import '../src/content.js';
// 이야기 앞뒤 맞추기 (src/fit.js) 점검. 직접 실행: node tools/fittest.js
import assert from 'node:assert';
import { newGame, endMonth, availableActions, blockedActions, me } from '../src/game.js';
import { ACTIONS } from '../src/actions.js';
import { EVENTS } from '../src/events.js';
import { defineScene, showScene, L } from '../src/adventure/core.js';
import { misfit, rest, rested, bigMoment, bigNow } from '../src/fit.js';

const mk = () => newGame({ name: '점검', sex: 'f', familyId: 'farmer', mode: 'free', seed: 62 });
let g = mk();
const mom = g.people.find((p) => p.id === g.player.familyIds[1]);
const at = (y) => { me(g).ageMonths = y * 12; };
at(7);
assert.equal(misfit(g, { fit: { age: [7, 7] } }), null);
at(11);
assert.equal(misfit(g, { fit: { age: [7, 7] } }), 'age');
assert.equal(misfit(g, EVENTS.find((e) => e.id === 'first_chores')), 'age', '열한 살에게 "너도 일곱이다"가 뜨면 안 된다');
g.date.month = 10;
assert.equal(misfit(g, { fit: { season: ['spring'] } }), 'season');
assert.equal(misfit(g, { fit: { notPlace: ['ern'] } }), 'place');
const who = { fit: { who: () => mom.id } };
assert.equal(misfit(g, who), null);
assert.equal(misfit(g, { fit: { who: () => mom.id, met: false } }), mom.known ? 'met' : null);
// 죽은 사람이 나오는 장면은 뜨지 않는다
defineScene('fit_probe', { fit: { who: (gg, s) => s.id }, title: () => '점검', text: () => '말을 건다', choices: () => [{ label: '듣는다', key: 'a' }], resolve: () => '들었다' });
g.pendingEvent = null; assert.ok(showScene(g, { kind: 'fit_probe', id: mom.id }));
g.pendingEvent = null; L(g).scene = null; mom.alive = false;
assert.ok(!showScene(g, { kind: 'fit_probe', id: mom.id }));
assert.equal(misfit(g, who), 'dead');
// 한 죽음에 한 번
assert.ok(!rested(g, mom.id)); rest(g, mom.id); assert.ok(rested(g, mom.id)); assert.ok(!rested(g, mom.id, 'estate'));
// 못 하는 일은 까닭과 함께 따로
g = mk(); at(8); g.player.money = 0; g.player.familyMoney = 0;
assert.ok(!availableActions(g).some((a) => a.id === 'study'));
assert.match(blockedActions(g).find((x) => x.action.id === 'study').why, /은화 1닢/);
g.player.familyMoney = 50;
assert.ok(availableActions(g).some((a) => a.id === 'study') && !blockedActions(g).some((x) => x.action.id === 'study'));
assert.ok(ACTIONS.every((a) => !a.block || typeof a.block === 'function'));
// 큰일은 다음에 달을 보낼 때까지 보이고 연대기에 남는다
bigMoment(g, { kind: 'jail', title: '아버지가 갇혔다', text: '경비대가 데려갔다.', tone: 'bad' });
bigMoment(g, { kind: 'jail', title: '아버지가 갇혔다', text: '경비대가 데려갔다.', tone: 'bad' });
assert.equal(bigNow(g).length, 1);
assert.ok(g.chronicle.some((c) => c.big && /갇혔다/.test(c.text)));
endMonth(g, []); assert.ok(!bigNow(g).some((b) => b.kind === 'jail'));
const back = JSON.parse(JSON.stringify(g)); assert.equal(bigNow(back).length, bigNow(g).length);
console.log('fit 점검 모두 통과');
