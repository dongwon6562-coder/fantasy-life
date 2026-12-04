// 55단계: 이번 달 화면이 폰에서 4천 픽셀 넘게 쌓였다(가게·옷감·수레·유배·저주·개척·마물 카드가 매달 그대로).
// 지난달과 글이 같은 카드는 '그대로인 일' 한 줄로 접고(누르면 펼침), 이번 달에 바뀐 카드(수치·단계·새 일)만 펼친다.
// sameFold(game, parts) → { open: [html], same: [{ html, line, bad }] }
// 카드 글의 지문을 이 기기에 달마다 적어 둔다(prefs.cardSig: 이번 달 cur, 지난달 prev). 첫 달·새 카드는 늘 펼친다.
// 56단계: <!--sfx-->…<!--/sfx--> 사이 글(달마다 조금씩 오르는 수치·가진 돈)은 지문에서 뺀다.
// 다른 갈래가 카드에 data-stalled를 달면(오래 진전 없는 일) 바뀌었어도 접는다.
import { prefs, setPref } from './settings.js';
import { lifeId } from './saves.js';
import { esc } from './util.js';

const textOf = (h) => h.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;|&#\d+;/g, ' ').replace(/\s+/g, ' ').trim();
// 달마다 저절로 바뀌는 글(몇 달째, 날짜, 나이, 남은 달)은 지문에서 뺀다
const norm = (t) => t.replace(/\d+(\.\d+)?\s*(년|월|달째|해째|달 남짓|달 남음|달 뒤|해 뒤|달|해|살|주|일째)/g, '#$2').replace(/(봄|여름|가을|겨울)/g, '#');
function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
const keyOf = (h) => (/<(?:section|details)[^>]*class="([^"]*)"/.exec(h)?.[1] ?? '').split(/\s+/).filter((c) => c && c !== 'card' && c !== 'bad' && c !== 'warn').slice(0, 2).join('.') || 'x';
const lifeKey = (game) => (game.uid ? lifeId(game) : `${game.player?.id}|${game.player?.familyId ?? ''}|${game.mode}`);

/** 한 줄 요약: 카드 글 앞부분 (펼치기·접기 같은 단추 글은 뺀다) */
function lineOf(h) {
  const t = textOf(h).replace(/\s*(펼치기|접기|자세히|닫기)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  return t.length > 54 ? `${t.slice(0, 52)}…` : t;
}

export function sameFold(game, parts) {
  const list = parts.filter((h) => h && h.trim());
  try {
    const mk = game.date.year * 12 + game.date.month;
    const life = lifeKey(game);
    let memo = prefs().cardSig;
    let dirty = false;
    if (!memo || memo.life !== life) { memo = { life, mk, prev: {}, cur: {} }; dirty = true; }
    else if (memo.mk !== mk) { memo = { life, mk, prev: memo.cur ?? {}, cur: {} }; dirty = true; }
    const open = [], same = [], seen = {};
    for (const h of list) {
      let k = keyOf(h); seen[k] = (seen[k] ?? 0) + 1; if (seen[k] > 1) k += `#${seen[k]}`;
      const sig = hash(norm(textOf(h.replace(/<!--sfx-->[\s\S]*?<!--\/sfx-->/g, ' '))));
      if (memo.cur[k] !== sig) { memo.cur = { ...memo.cur, [k]: sig }; dirty = true; }
      const stalled = /data-stalled/.test(h);
      if (memo.prev[k] === sig || stalled) same.push({ html: h, line: lineOf(h), bad: /class="[^"]*\bbad\b/.test(h), key: k, stalled });
      else open.push(h);
    }
    if (dirty) setPref('cardSig', memo);
    // 하나뿐이면 접어 봐야 줄지 않는다 (오래 멈춘 일은 하나여도 접는다)
    if (same.length < 2 && !same.some((s) => s.stalled)) return { open: list, same: [] };
    return { open, same };
  } catch (e) { console.error(e); return { open: list, same: [] }; }
}

/** '그대로인 일' 카드: 한 줄씩, 누르면 그 카드가 펼쳐진다 */
export function renderSame(same) {
  if (!same.length) return '';
  const opened = Array.isArray(prefs().openSame) ? prefs().openSame : [];
  const names = same.map((s) => s.line.split(/\s[·:]\s|\s/).slice(0, 2).join(' ')).slice(0, 4).join(' · ');
  return `<details class="card same-fold" data-sf="all"${opened.includes('all') ? ' open' : ''} aria-label="지난달과 같은 일">
    <summary class="sf-head"><span class="sf-t">그대로인 일 ${same.length}가지</span><span class="sf-names">${esc(names)}${same.length > 4 ? ' …' : ''}</span></summary>
    ${same.map((s) => `<details class="sf-row${s.bad ? ' bad' : ''}" data-sf="${esc(s.key)}"${opened.includes(s.key) ? ' open' : ''}><summary><span class="sf-line">${esc(s.line)}</span></summary><div class="sf-body">${s.html}</div></details>`).join('')}
  </details>`;
}

export function bindSame() {
  document.querySelectorAll('.td-log .results li').forEach((li) => { li.onclick = () => li.classList.toggle('full'); });
  document.querySelectorAll('details.same-fold[data-sf], .same-fold details.sf-row[data-sf]').forEach((d) => { d.ontoggle = () => {
    const k = d.dataset.sf;
    const cur = Array.isArray(prefs().openSame) ? prefs().openSame : [];
    const next = d.open ? [...new Set([...cur, k])] : cur.filter((x) => x !== k);
    setPref('openSame', next.slice(-30));
  }; });
}
