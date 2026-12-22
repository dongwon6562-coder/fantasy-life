// 62단계 도우미2: 집안 이야기(origins·kindred·demonkind)의 글이 부르는 사람이 아직 살아 있나.
// 글을 한 번 지어 보면서 c.fa·c.mo·c.t.역할을 읽었는지, 이름 없이 '아버지'·'어머니'·'할멈'으로 불렀는지 본다.
// 죽은 사람을 부르는 글이면 그 역할들을 돌려준다(빈 배열이면 괜찮다). 부르는 쪽은 그 글을 건너뛰거나 다른 글로 바꾼다.
const FATHER = /(?<![가-힣])아버지/, MOTHER = /(?<![가-힣])어머니/;

/** c: ctx(g) 결과, alive: (역할|'father'|'mother') => 살아 있나, fns: (c) => 글 여럿, words: { 역할: 정규식 } 이름 없이 부르는 말 */
export function castGone(c, alive, fns, words = {}, plain = true) {
  const used = new Set();
  const t = new Proxy(c.t ?? {}, { get: (o, k) => { if (typeof k === 'string' && k in o) used.add(k); return o[k]; } });
  const cc = Object.create(c, {
    t: { value: t },
    fa: { get: () => { used.add('father'); return c.fa; } },
    mo: { get: () => { used.add('mother'); return c.mo; } },
  });
  let text = '';
  for (const f of fns) if (typeof f === 'function') { try { text += ` ${f(cc)}`; } catch { /* 지어 볼 수 없는 글은 보지 않는다 */ } }
  // 이름 없는 '아버지'는 parents.js가 살아 있는 쪽으로 바꿔 주니 plain이 거짓이면 세지 않는다
  if (plain && FATHER.test(text)) used.add('father');
  if (plain && MOTHER.test(text)) used.add('mother');
  for (const [k, re] of Object.entries(words)) if (re.test(text)) used.add(k);
  return [...used].filter((k) => !alive(k));
}
const outs = (x) => [x.out, x.ok?.out, x.bad?.out, typeof x.label === 'function' ? x.label : null];
/** 장면에서 고를 수 있는 것의 번호: 첫 글이 떠난 사람을 부르면 하나도 없고, 갈래마다 결과 글이 떠난 사람 이름을 부르면 그 갈래만 뺀다 */
export function openChoices(sc, c, alive, words = {}) {
  if (!sc || castGone(c, alive, [sc.text], words).some((k) => !sc.past?.includes(k))) return []; // past: 떠난 뒤에도 이름이 나와도 되는 역할 (장부의 보증인 칸)
  return (sc.choices ?? []).map((_, i) => i).filter((i) => !castGone(c, alive, outs(sc.choices[i]), words, false).length);
}
/** 집안이 바란 것: 바라던 사람이 떠났으면 지난 말로 ('어머니는 …바란다' → '바랐다') */
export function wantText(text, alive) {
  const by = /^아버지/.test(text) ? alive('father') : /^어머니/.test(text) ? alive('mother') : /^부모/.test(text) ? alive('father') || alive('mother') : /할멈/.test(text) ? alive('fence') : true;
  return by ? text : text.replace(/바란다\./, '바랐다.').replace(/믿는다\./, '믿었다.').replace(/된다고 한다\./, '된다고 했다.');
}
