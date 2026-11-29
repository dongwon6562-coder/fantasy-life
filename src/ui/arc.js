// 53단계: 어른 삶의 고비 철(src/arc)을 화면에 분명하게. 읽기만 한다.
// renderArcBand(game, ui): 이번 달 맨 위 띠 — 고비 철이면 붉은 띠(이름·몇 달째·걸린 것), 끝난 뒤면 끝난 모양, 조용한 철이면 '지난달 그대로·석 달 보내기'
import { arcInfo } from '../arc/index.js';
import { icon } from '../art/icons.js';
import { esc } from './util.js';

const safe = (fn, d = null) => { try { return fn() ?? d; } catch (e) { console.error(e); return d; } };
const list = (x) => (Array.isArray(x) ? x : []);
const ic = (n, s = 16) => safe(() => icon(n, s), '');
const KIND_IC = { job: 'labor', chance: 'coin', sick: 'flask', move: 'cart', family: 'home', war: 'sword' };
const when = (n) => (n?.y ? `${n.y}년${n.m ? ` ${n.m}월` : ''}` : '');

export function renderArcBand(game, ui) {
  const a = safe(() => arcInfo(game));
  if (!a) return '';
  if (a.phase === 'crisis') {
    const left = a.monthsLeft != null ? ` · 앞으로 ${a.monthsLeft}달 남짓` : '';
    return `<section class="arc-band crisis k-${esc(a.kind ?? '')}" aria-label="삶의 고비">
      <span class="arc-ic" aria-hidden="true">${ic(KIND_IC[a.kind] ?? 'flag', 20)}</span>
      <div class="arc-txt"><span class="arc-eye">삶의 고비 · ${a.monthsIn ?? 0}달째${left}</span><b>${esc(a.name ?? '')}</b>
        ${a.line ? `<p>${esc(a.line)}</p>` : ''}
        ${list(a.stakes).length ? `<ul class="arc-stakes">${a.stakes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>
    </section>`;
  }
  if (a.phase === 'after') {
    return `<section class="arc-band after" aria-label="지나간 고비">
      <span class="arc-ic" aria-hidden="true">${ic('sun', 20)}</span>
      <div class="arc-txt"><span class="arc-eye">고비가 지나갔다</span><b>${esc(a.name ?? '')}</b>${a.line ? `<p>${esc(a.line)}</p>` : ''}</div>
    </section>`;
  }
  if (a.quietSuggest) {
    const last = ui?.lastPlan?.length;
    return `<section class="arc-band calm" aria-label="조용한 철">
      <span class="arc-ic" aria-hidden="true">${ic('hourglass', 18)}</span>
      <div class="arc-txt"><span class="arc-eye">조용한 철</span>${a.line ? `<p>${esc(a.line)}</p>` : '<p>별일 없는 날들이 이어진다.</p>'}
        <div class="arc-go">${last ? '<button class="ghost sm" id="arc-last">지난달 그대로</button>' : ''}<button class="ghost sm" id="arc-skip3">석 달 보내기</button></div></div>
    </section>`;
  }
  return '';
}

