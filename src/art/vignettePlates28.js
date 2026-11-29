// 52단계 삽화: 숲지기와 나무꾼(forest), 성을 둘러싼 싸움(siege), 늙은 부모를 모시는 세월(filial). 27판과 같은 도구·같은 결로 그린다.
// 등급 선: 피와 주검 없음. 공성은 성벽 위 사람들과 투석기·참호까지, 굶주림은 빈 그릇과 배급 줄로. 산불은 연기와 불빛, 사람은 불을 끄는 쪽.
import { VW, VH, sky, far, ground, room, windowAt, glow, flame, candle, smoke, person, lying, finish } from './vignetteKit.js';

const TAU = Math.PI * 2;
const rect = (ctx, x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
const poly = (ctx, pts, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); ctx.fill(); };
const stroke = (ctx, pts, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.stroke(); };
const oval = (ctx, x, y, rx, ry, c, rot = 0) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); ctx.fill(); };
const CL = ['#4a4038', '#3e4a40', '#54463a', '#3a3e4a', '#5a4a3a', '#4e3a34'], HR = ['#2a1e16', '#6a4a2a', '#1c1614', '#8a6a44', '#3a2a1e', '#5a4030'];
const mine = (v, o = {}) => ({ cloth: v.me.cloth, hair: v.me.hair, female: v.me.female, long: v.me.long, ...o });
const folk = (i, o = {}) => ({ cloth: CL[i % 6], hair: HR[i % 6], female: i % 3 === 1, long: i % 3 === 1, ...o });

/* ───────── 숲에서 쓰는 조각 ───────── */
/** 아름드리 줄기 하나 (위는 그림 밖으로 나간다): 껍질 골, 해 쪽 밝은 결 */
function trunk(v, x, y, w, c = '#3a2e24') {
  const { ctx, t, S } = v;
  poly(ctx, [x - w * 0.5, 0, x + w * 0.5, 0, x + w * 0.62, y, x - w * 0.62, y], t(c));
  ctx.fillStyle = `rgba(255,236,200,${S.tod === 'night' ? 0.04 : 0.12})`; const sx = (S.dir ?? 1) > 0 ? x + w * 0.1 : x - w * 0.5; ctx.fillRect(sx, 0, w * 0.4, y);
  for (let i = 0; i < 5; i++) stroke(ctx, [x - w * 0.3 + i * w * 0.15, 0, x - w * 0.36 + i * w * 0.18, y], 1, 'rgba(20,14,8,.35)');
  poly(ctx, [x - w * 0.62, y, x - w * 1.1, y + 4, x - w * 0.4, y - 10], t(c)); poly(ctx, [x + w * 0.62, y, x + w * 1.1, y + 5, x + w * 0.4, y - 12], t(c)); // 뿌리
}
/** 숲 안쪽: 뒤로 갈수록 옅은 줄기 세 겹, 빛 줄기 */
function woodsBack(v, o = {}) {
  const { ctx, t, R, S } = v;
  const haze = S.tod === 'night' ? '#141a22' : o.haze ?? '#8a9a7a';
  rect(ctx, 0, 0, VW, VH, t(mixc(haze, '#2a3424', 0.35)));
  for (const [n, w0, a] of [[16, 8, 0.25], [12, 14, 0.45], [8, 22, 0.75]]) {
    for (let i = 0; i < n; i++) { const x = R() * VW, w = w0 * (0.7 + R() * 0.6); rect(ctx, x - w / 2, 0, w, 200, `rgba(40,34,26,${a})`); }
    rect(ctx, 0, 0, VW, VH, `rgba(${S.tod === 'night' ? '20,26,36' : '150,166,130'},.12)`);
  }
  // 우듬지 그늘과 빛 줄기
  for (let i = 0; i < 26; i++) oval(ctx, R() * VW, R() * 40, 40 + R() * 50, 18 + R() * 16, t(o.leaf ?? '#2e3e26'));
  if (S.tod !== 'night' && !o.noRays) for (let i = 0; i < 5; i++) { const x = 80 + R() * 480; poly(ctx, [x, 0, x + 18, 0, x + 70, 200, x + 30, 200], 'rgba(255,240,200,.07)'); }
}
const mixc = (a, b, k) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const A = p(a), B = p(b); return `#${A.map((x, i) => Math.round(x + (B[i] - x) * k).toString(16).padStart(2, '0')).join('')}`; };
/** 장작 더미: 통나무 끝이 동그랗게 보인다 */
function woodpile(ctx, x, y, cols, rows, r = 6) {
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols - (j % 2); i++) { const cx = x + i * r * 2 + (j % 2) * r, cy = y - j * r * 1.8; oval(ctx, cx, cy, r, r * 0.9, '#7a5a3a'); oval(ctx, cx, cy, r * 0.6, r * 0.55, '#a88458'); oval(ctx, cx, cy, r * 0.15, r * 0.14, '#6a4a2a'); }
}
/** 쓰러진 통나무 (옆에서 본 모습) */
function log(ctx, x, y, len, r, rot = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  rect(ctx, 0, -r, len, r * 2, '#4a3828'); rect(ctx, 0, -r, len, r * 0.6, 'rgba(255,230,190,.12)');
  for (let i = 0; i < 4; i++) stroke(ctx, [i * len / 4 + 6, -r + 2, i * len / 4 + 18, r - 2], 0.8, 'rgba(20,14,8,.4)');
  oval(ctx, len, 0, r * 0.45, r, '#b08a5c'); oval(ctx, len, 0, r * 0.25, r * 0.6, '#c8a070');
  ctx.restore();
}
/** 도끼 (자루 끝 x,y에서 각도 a로) */
function axe(ctx, x, y, len, a) {
  const tx = x + Math.cos(a) * len, ty = y + Math.sin(a) * len;
  stroke(ctx, [x, y, tx, ty], 2.4, '#5a4026');
  ctx.save(); ctx.translate(tx, ty); ctx.rotate(a); poly(ctx, [-2, -3, 6, -9, 9, 0, 6, 9, -2, 3], '#9aa0a4'); ctx.restore();
}

/* ───────── 숲지기와 나무꾼 ───────── */
/** 벌목: 숲 안쪽 빈터, 막 쓰러진 나무와 그루터기, 도끼를 든 나와 톱을 든 동료, 장작 더미 */
function foFell(v) {
  const { ctx, R } = v; woodsBack(v);
  ground(v, () => 196, { color: '#4a5a34', color2: '#2e3a22', tufts: 30 });
  trunk(v, 40, 200, 46); trunk(v, 600, 204, 52);
  // 그루터기와 쓰러진 나무
  oval(ctx, 360, 204, 26, 8, '#c8a070'); rect(ctx, 334, 190, 52, 14, '#4a3828'); oval(ctx, 360, 190, 26, 8, '#d8b080'); for (let r = 6; r < 24; r += 5) { ctx.strokeStyle = 'rgba(120,80,40,.4)'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.ellipse(360, 190, r, r * 0.3, 0, 0, TAU); ctx.stroke(); }
  log(ctx, 392, 210, 210, 13, -0.06);
  for (let i = 0; i < 26; i++) oval(ctx, 380 + R() * 60, 206 + R() * 14, 2, 1, '#d8b080'); // 나뭇조각
  woodpile(ctx, 470, 230, 5, 3, 7);
  person(v, 250, 236, 104, mine(v, { f: 1, arm: 'up' }));
  axe(ctx, 266, 136, 46, -2.2);
  person(v, 540, 232, 92, folk(2, { f: -1, arm: 'fwd' }));
  stroke(ctx, [512, 178, 600, 186], 2, '#8a8e90'); // 톱
  finish(v, {});
}
/** 숯가마: 밤의 빈터, 흙을 덮은 둥근 가마와 꼭대기 연기, 틈의 불빛, 곁에 앉아 지키는 나 */
function foKiln(v) {
  const { ctx, S, R } = v; woodsBack(v, { noRays: true });
  ground(v, () => 192, { color: '#3e3a2a', color2: '#2a261c', tufts: 16 });
  // 가마
  ctx.fillStyle = '#4a3a2a'; ctx.beginPath(); ctx.ellipse(350, 196, 110, 70, 0, Math.PI, TAU); ctx.fill();
  for (let i = 0; i < 40; i++) { const a = Math.PI + R() * Math.PI, r = R(); oval(ctx, 350 + Math.cos(a) * 104 * r, 196 + Math.sin(a) * 66 * r, 10, 5, i % 2 ? '#3a4a2a' : '#5a4632'); } // 떼와 흙
  for (const [x, y] of [[300, 176], [400, 170], [350, 150], [270, 190], [430, 188]]) { rect(ctx, x - 3, y - 2, 6, 4, '#ff9a48'); glow(v, x, y, 18, '#ff8a3a', 0.4); }
  smoke(v, 350, 126, 120, 34, '#c8c4bc', 0.35);
  glow(v, 350, 180, 160, '#ff9a48', 0.12);
  woodpile(ctx, 520, 222, 4, 3, 7);
  stroke(ctx, [140, 230, 150, 160], 2.4, '#5a4026'); // 삽 자루
  poly(ctx, [146, 160, 156, 160, 158, 144, 144, 144], '#7a7e80');
  person(v, 200, 232, 96, mine(v, { f: 1, pose: 'sit', rim: 'rgba(255,160,80,.6)', rimDir: 1 }));
  if (S.tod === 'night') for (let i = 0; i < 30; i++) rect(ctx, R() * VW, R() * 60, 1.2, 1.2, 'rgba(240,236,220,.7)');
  finish(v, { inside: false });
}
/** 숲지기와 밀렵꾼: 덤불 속 올무, 웅크린 밀렵꾼과 토끼, 녹색 두건에 뿔피리를 찬 나 */
function foKeeper(v) {
  const { ctx } = v; woodsBack(v);
  ground(v, () => 196, { color: '#44542e', color2: '#2a3620', tufts: 40 });
  trunk(v, 70, 204, 40); trunk(v, 560, 200, 48);
  for (let i = 0; i < 9; i++) oval(ctx, 300 + i * 30, 214 + (i % 2) * 6, 34, 16, i % 2 ? '#2e3e22' : '#3a4a2a'); // 덤불
  stroke(ctx, [330, 222, 340, 210, 352, 222], 1, '#c8b890'); // 올무
  person(v, 410, 232, 70, folk(0, { pose: 'huddle', f: -1 }));
  oval(ctx, 384, 228, 10, 4, '#8a7a5a'); // 토끼
  person(v, 220, 236, 104, mine(v, { f: 1, arm: 'fwd', hood: true, cloth: '#3a5a34' }));
  stroke(ctx, [204, 168, 214, 160, 224, 166], 3, '#c8b890'); // 뿔피리
  finish(v, {});
}
/** 산불: 능선을 넘는 불길과 붉은 연기, 앞에 맨땅 띠를 파는 사람들과 양동이 줄 */
function foFire(v) {
  const { ctx, R } = v;
  rect(ctx, 0, 0, VW, VH, '#3a2a26');
  const g = ctx.createLinearGradient(0, 0, 0, 160); g.addColorStop(0, '#4a2a22'); g.addColorStop(1, '#c86a3a'); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, 160);
  for (let i = 0; i < 10; i++) smoke(v, 60 + i * 60 + R() * 30, 70, 120, 50, '#3a2a28', 0.45);
  // 타는 능선의 나무들
  for (let i = 0; i < 26; i++) { const x = i * 26 + R() * 10, h = 40 + R() * 30, y = 148 - Math.sin(i * 0.5) * 10; poly(ctx, [x, y, x + 9, y - h, x + 18, y], '#1a1210'); if (i % 2) { flame(v, x + 9, y - h * 0.5, 7 + R() * 6); glow(v, x + 9, y - h * 0.5, 40, '#ff7a30', 0.25); } }
  glow(v, 320, 140, 360, '#ff6a2a', 0.18, 80);
  ground(v, () => 170, { color: '#3a3226', color2: '#221c16', tufts: 10, haze: 0 });
  rect(ctx, 0, 176, VW, 8, 'rgba(90,70,50,.6)'); // 판 맨땅 띠
  for (let i = 0; i < 5; i++) { const x = 140 + i * 70; person(v, x, 214 + (i % 2) * 6, 70, folk(i, { f: i % 2 ? 1 : -1, arm: 'up', noShadow: true, rim: 'rgba(255,140,60,.7)', rimDir: -1 })); }
  person(v, 560, 236, 104, mine(v, { f: -1, arm: 'fwd', rim: 'rgba(255,150,70,.8)', rimDir: -1 }));
  for (let i = 0; i < 40; i++) rect(ctx, R() * VW, R() * 160, 1.6, 1.6, '#ffb060'); // 불티
  finish(v, { noLeaves: true });
}
/** 오래된 숲의 금기: 빈터 한가운데 아름드리, 뿌리 곁의 마른 꽃과 동전, 멀찍이 선 나 */
function foGrove(v) {
  const { ctx, S, R } = v; woodsBack(v, { leaf: '#24321e' });
  ground(v, () => 200, { color: '#3e4e2c', color2: '#26321c', tufts: 20 });
  // 둥근 빈터의 빛
  glow(v, 330, 190, 220, S.tod === 'night' ? '#8ab0c8' : '#fff0c0', 0.18, 60);
  // 아름드리: 굵은 줄기, 넓게 퍼진 뿌리, 큰 가지 둘
  trunk(v, 330, 204, 110, '#2e261e');
  for (const s of [-1, 1]) { // 큰 가지: 줄기에서 굵게 나와 가늘어지며 우듬지 그늘 속으로
    for (const [y0, w0, dx, dy] of [[60, 22, 190, -60], [110, 12, 120, -50]]) {
      ctx.fillStyle = '#2e261e'; ctx.beginPath(); ctx.moveTo(330 + s * 40, y0 - w0 / 2); ctx.quadraticCurveTo(330 + s * (40 + dx * 0.5), y0 - w0 / 2 + dy * 0.2, 330 + s * (40 + dx), y0 + dy); ctx.lineTo(330 + s * (40 + dx), y0 + dy + 3); ctx.quadraticCurveTo(330 + s * (40 + dx * 0.5), y0 + w0 / 2 + dy * 0.2, 330 + s * 40, y0 + w0 / 2); ctx.fill();
    }
  }
  for (let i = 0; i < 26; i++) oval(ctx, 330 + (R() - 0.5) * 520, R() * 30, 50 + R() * 40, 20 + R() * 14, '#1e2a18'); // 그 나무의 우듬지
  for (const [x, y] of [[312, 118], [350, 140], [324, 160]]) { oval(ctx, x, y, 6, 9, 'rgba(10,8,6,.55)'); oval(ctx, x, y, 9, 12, 'rgba(10,8,6,.18)'); } // 옹이
  for (let i = 0; i < 8; i++) { const x = 280 + i * 13; stroke(ctx, [x, 214, x + 3, 206], 1.2, '#6a5a3a'); oval(ctx, x + 3, 205, 2.4, 2, ['#c89a8a', '#d8c898', '#a8a0c0'][i % 3]); } // 마른 꽃
  for (let i = 0; i < 5; i++) oval(ctx, 360 + i * 7, 214, 2, 1.2, '#c8a858');
  for (let i = 0; i < 20; i++) glow(v, 200 + R() * 260, 60 + R() * 120, 3, '#e8f0c0', 0.5); // 떠도는 꽃가루
  person(v, 120, 236, 96, mine(v, { f: 1, arm: 'chest' }));
  finish(v, {});
}
export const FOREST28 = { fell: foFell, kiln: foKiln, keeper: foKeeper, fire: foFire, grove: foGrove };

/* ───────── 성을 둘러싼 싸움 ───────── */
/** 성벽 위: 흉벽 사이로 내다보는 사람들, 멀리 적 진지의 천막과 투석기, 연기 */
function sgWalls(v) {
  const { ctx, R } = v; sky(v);
  far(v, {});
  // 들판의 적 진지
  for (let i = 0; i < 18; i++) { const x = 40 + i * 34 + R() * 10, y = 132 + (i % 3) * 4; poly(ctx, [x - 9, y, x, y - 12, x + 9, y], i % 4 ? '#b8ae96' : '#8a6a4a'); }
  for (const x of [180, 470]) { stroke(ctx, [x - 16, 132, x, 104, x + 16, 132], 2, '#2a2018'); stroke(ctx, [x, 104, x + 30, 84], 2, '#2a2018'); oval(ctx, x + 30, 84, 3, 3, '#2a2018'); }
  for (let i = 0; i < 4; i++) smoke(v, 100 + i * 140, 120, 60, 20, '#5a5650', 0.25);
  stroke(ctx, [0, 150, 640, 146], 2, 'rgba(60,44,30,.6)'); // 참호
  // 성벽 위
  rect(ctx, 0, 176, VW, 70, '#8a8274'); for (let i = 0; i < 16; i++) rect(ctx, i * 42, 156, 26, 22, '#948c7e');
  for (let y = 186; y < 240; y += 12) stroke(ctx, [0, y, VW, y], 0.8, 'rgba(40,34,28,.3)');
  person(v, 120, 200, 70, folk(1, { f: 1, stick: 'spear', noShadow: true }));
  person(v, 470, 200, 70, folk(3, { f: -1, stick: 'spear', noShadow: true }));
  person(v, 300, 246, 110, mine(v, { f: 1, arm: 'chest' }));
  finish(v, { noLeaves: true });
}
/** 공성 진지: 참호와 목책, 거대한 투석기, 멀리 성벽과 탑 */
function sgCamp(v) {
  const { ctx } = v; sky(v);
  // 멀리 성
  rect(ctx, 300, 96, 300, 44, '#8c8476'); for (let i = 0; i < 12; i++) rect(ctx, 300 + i * 26, 88, 14, 10, '#8c8476');
  for (const x of [320, 450, 580]) { rect(ctx, x - 14, 64, 28, 76, '#7e7668'); poly(ctx, [x - 18, 64, x, 40, x + 18, 64], '#5a4a40'); }
  smoke(v, 420, 80, 70, 24, '#5a5650', 0.3);
  ground(v, () => 150, { tufts: 30 });
  // 목책
  for (let x = 0; x < VW; x += 10) poly(ctx, [x, 196, x, 172, x + 4, 166, x + 8, 172, x + 8, 196], '#5a4630');
  // 투석기
  rect(ctx, 90, 150, 110, 12, '#4a3626'); stroke(ctx, [110, 150, 145, 96, 180, 150], 5, '#4a3626');
  stroke(ctx, [145, 100, 70, 40], 4, '#5a4026'); stroke(ctx, [145, 100, 190, 130], 4, '#5a4026'); rect(ctx, 180, 128, 22, 22, '#3a3a3a');
  oval(ctx, 120, 162, 10, 10, '#3a2e22'); oval(ctx, 180, 162, 10, 10, '#3a2e22');
  person(v, 240, 210, 80, folk(4, { f: -1, arm: 'up', noShadow: true }));
  person(v, 470, 236, 104, mine(v, { f: -1, arm: 'fwd' }));
  finish(v, { noLeaves: true });
}
/** 에워싸인 성 안: 배급 줄, 빈 그릇을 든 사람들, 곡식 자루가 몇 남지 않은 창고 문 */
function sgHunger(v) {
  const { ctx } = v; sky(v);
  for (let i = 0; i < 5; i++) { const x = i * 136 - 20; rect(ctx, x, 80, 142, 120, i % 2 ? '#8a7e6c' : '#7c7262'); poly(ctx, [x - 6, 80, x + 65, 44, x + 136, 80], '#4a3e36'); windowAt(v, x + 30, 110, 16, 20, {}); }
  ground(v, () => 200, { color: '#7a7060', color2: '#5a5244', tufts: 0 });
  rect(ctx, 470, 130, 80, 72, '#2a2018'); for (let i = 0; i < 3; i++) oval(ctx, 490 + i * 20, 192, 12, 10, '#a89068'); // 창고 문과 자루 셋
  person(v, 540, 204, 84, folk(5, { f: -1, arm: 'out' }));
  for (let i = 0; i < 6; i++) { const x = 440 - i * 52; person(v, x, 210 + (i % 2) * 4, 76 - i * 2, folk(i, { f: 1, arm: 'chest', noShadow: true, old: i === 3 })); }
  person(v, 120, 238, 100, mine(v, { f: 1, arm: 'chest' }));
  finish(v, {});
}
export const SIEGE28 = { walls: sgWalls, camp: sgCamp, hunger: sgHunger };

/* ───────── 늙은 부모를 모시는 세월 ───────── */
/** 병수발: 등잔 아래 누운 늙은 부모, 곁에 앉아 손을 잡은 나, 약사발 */
function flBedside(v) {
  const { ctx } = v; room(v, { wall: '#5a4a3a', floor: '#3a2e22', fy: 176 });
  windowAt(v, 470, 60, 50, 60, {});
  rect(ctx, 150, 170, 300, 30, '#5a4630'); rect(ctx, 150, 150, 300, 22, '#d8ccb4');
  lying(v, 190, 156, 220, { cloth: '#c8bca4', hair: '#c8c4c0', old: true });
  candle(v, 500, 176, 1);
  oval(ctx, 470, 180, 12, 5, '#6a5a44');
  person(v, 330, 236, 96, mine(v, { pose: 'sit', f: -1, arm: 'fwd' }));
  finish(v, { inside: true });
}
/** 먼 데서 쓰는 편지: 객지 방의 책상, 펜을 든 나, 창밖의 낯선 지붕 */
function flLetter(v) {
  const { ctx } = v; room(v, { wall: '#4a4440', floor: '#2e2824', fy: 180 });
  windowAt(v, 420, 50, 90, 80, {});
  for (let i = 0; i < 4; i++) poly(ctx, [430 + i * 20, 120, 440 + i * 20, 100, 450 + i * 20, 120], 'rgba(60,50,44,.6)');
  rect(ctx, 180, 160, 240, 12, '#5a4630'); rect(ctx, 200, 172, 8, 40, '#4a3a28'); rect(ctx, 392, 172, 8, 40, '#4a3a28');
  rect(ctx, 270, 150, 50, 12, '#e8dcc0'); candle(v, 380, 160, 1);
  person(v, 240, 236, 100, mine(v, { pose: 'sit', f: 1, arm: 'fwd' }));
  finish(v, { inside: true });
}
/** 누가 모실지: 늙은 부모 집 마당, 서로 등을 돌린 형제, 문간의 부모 */
function flQuarrel(v) {
  const { ctx } = v; sky(v); far(v, {});
  rect(ctx, 380, 100, 220, 110, '#8a7a62'); poly(ctx, [370, 100, 490, 50, 610, 100], '#5a4a3e'); rect(ctx, 470, 150, 34, 60, '#2a2018'); windowAt(v, 410, 130, 24, 22, { lit: true });
  ground(v, () => 206, { tufts: 20 });
  person(v, 487, 208, 64, { cloth: '#6a5a4a', hair: '#c8c4c0', old: true, f: -1, arm: 'chest' });
  person(v, 160, 236, 100, mine(v, { f: -1, arm: 'chest' }));
  person(v, 300, 236, 100, folk(2, { f: 1, arm: 'out' }));
  finish(v, {});
}
export const FILIAL28 = { bedside: flBedside, letter: flLetter, quarrel: flQuarrel };

export const PLATES28 = {
  /** 숲지기와 나무꾼. variant: fell·kiln·keeper·fire·grove */
  forest(v) { return (FOREST28[v.variant] ?? foFell)(v); },
  /** 성을 둘러싼 싸움. variant: walls·camp·hunger */
  siege(v) { return (SIEGE28[v.variant] ?? sgWalls)(v); },
  /** 늙은 부모를 모시는 세월. variant: bedside·letter·quarrel */
  filial(v) { return (FILIAL28[v.variant] ?? flBedside)(v); },
};

// 장면 → 판. 표에 없는 장면은 낱말로 고른다.
export const FO_ART = { fo_kiln: 'forest:kiln', fo_poacher: 'forest:keeper', fo_feller: 'forest:fell', fo_fire: 'forest:fire', fo_caught: 'forest:keeper', fo_taboo: 'forest:grove' };
export const SG_ART = {
  sg_gate: 'siege:walls', sg_ration: 'siege:hunger', sg_hunger: 'siege:hunger', sg_council: 'siege:walls', sg_spy: 'siege:walls', sg_sick: 'siege:hunger',
  sg_night: 'siege:walls', sg_countermine: 'siege:camp', sg_wall: 'siege:walls', sg_sneak: 'siege:walls', sg_camp: 'siege:camp', sg_work: 'siege:camp',
  sg_envoy: 'siege:camp', sg_assault: 'siege:walls', sg_campsick: 'siege:camp', sg_end: 'siege:walls',
  siege_camp: 'siege:camp', siege_work: 'siege:camp', siege_wall: 'siege:walls', siege_sneak: 'siege:walls', siege_leave: 'siege:walls',
};
export const FL_ART = {
  fi_who: 'filial:quarrel', fi_nurse: 'filial:bedside', fi_fog: 'filial:bedside', fi_letter: 'filial:letter', fi_quarrel: 'filial:quarrel',
  fi_missed: 'filial:letter', fi_wish: 'filial:bedside', fi_words: 'filial:bedside', fi_share: 'filial:quarrel', fi_elf: 'filial:bedside',
  filial_visit: 'filial:bedside', filial_care: 'filial:bedside', filial_send: 'filial:letter',
};
const SG_WORDS = [[/굶|배급|식량|빵|쥐|곡식|창고|hunger|ration/, 'siege:hunger'], [/진지|참호|투석기|땅굴|공성|사절|camp|trebuchet/, 'siege:camp']];
const FL_WORDS = [[/편지|멀리|객지|소식|letter/, 'filial:letter'], [/형제|누가 모실|다툼|몫|나누|quarrel/, 'filial:quarrel']];
const byWords = (table, ...texts) => { for (const t of texts) for (const [re, art] of table) if (re.test(t)) return art; return null; };
export const FILIAL_RE = /^(filial|fl|fi)_/;
export function plate52(key, words = '') {
  const k = String(key ?? '');
  if (/^(fo|forest)_/.test(k)) return FO_ART[k] ?? (/불|연기|산불/.test(words) ? 'forest:fire' : /숯/.test(words) ? 'forest:kiln' : 'forest:fell');
  if (/^(sg|siege)_/.test(k)) return SG_ART[k] ?? byWords(SG_WORDS, k, words) ?? 'siege:walls';
  if (FILIAL_RE.test(k)) return FL_ART[k] ?? byWords(FL_WORDS, k, words) ?? 'filial:bedside';
  return null;
}
export { woodpile, trunk };
