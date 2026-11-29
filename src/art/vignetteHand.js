// 53단계: 손그림 마무리. 삽화 몇 장을 펜과 물감으로 종이에 그린 그림처럼 바꾼다.
//   - 모양의 가장자리를 찾아 떨리는 먹선으로 다시 긋는다 (군데군데 끊기고 굵기가 달라진다)
//   - 빛깔은 종이 위에 얹은 물감처럼: 조금 밝히고, 물 얼룩처럼 짙고 옅은 곳이 생기고, 종이 결이 비친다
//   - 어두운 곳은 손으로 그은 빗금, 가장자리는 붓이 닿지 않은 종이
// 그림은 한 번만 그려 JPEG로 기억하므로(vignette.js) 점마다 도는 셈이어도 달 넘김에 얹히는 무게는 작다.
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// 낮은 결의 잡음 판: (gw×gh) 격자를 부드럽게 이어 읽는다
function noiseGrid(gw, gh, seed) {
  const a = new Float32Array(gw * gh);
  let s = (seed >>> 0) || 1;
  for (let i = 0; i < a.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; a[i] = s / 4294967296 * 2 - 1; }
  return a;
}
function sampler(grid, gw, gh, cell) {
  return (x, y) => {
    const fx = x / cell, fy = y / cell;
    let x0 = fx | 0, y0 = fy | 0;
    const tx = fx - x0, ty = fy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    x0 %= gw - 1; y0 %= gh - 1;
    const i = y0 * gw + x0;
    const top = grid[i] + (grid[i + 1] - grid[i]) * sx, bot = grid[i + gw] + (grid[i + gw + 1] - grid[i + gw]) * sx;
    return top + (bot - top) * sy;
  };
}

/**
 * ctx 전체를 손그림처럼 다듬는다. S: 하늘 상태({ tod }), o.seed: 그림마다 다른 떨림, o.inside: 방 안 그림
 */
export function handFinish(ctx, w, h, S, o = {}) {
  if (!ctx || typeof ctx.getImageData !== 'function') return;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  let img;
  try { img = ctx.getImageData(0, 0, w, h); } catch { ctx.restore(); return; }
  const d = img.data, n = w * h, seed = (o.seed ?? 7) >>> 0, night = S?.tod === 'night', unit = Math.max(1, w / 960);
  // 밝기
  const L = new Uint8Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) L[i] = (d[j] * 77 + d[j + 1] * 151 + d[j + 2] * 28) >> 8;
  // 가장자리 세기 (소벨)
  const E = new Uint8Array(n);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
      const a = L[i - w - 1], b = L[i - w], c = L[i - w + 1], e = L[i - 1], g = L[i + 1], p = L[i + w - 1], q = L[i + w], r = L[i + w + 1];
      const gx = c + 2 * g + r - a - 2 * e - p, gy = p + 2 * q + r - a - 2 * b - c;
      const m = (gx < 0 ? -gx : gx) + (gy < 0 ? -gy : gy);
      E[i] = m > 255 ? 255 : m;
    }
  }
  const GW = 48, GH = 24;
  const wob = sampler(noiseGrid(GW, GH, seed * 3 + 1), GW, GH, 26 * unit), wob2 = sampler(noiseGrid(GW, GH, seed * 5 + 2), GW, GH, 26 * unit);
  const wash = sampler(noiseGrid(GW, GH, seed * 7 + 3), GW, GH, 90 * unit), wash2 = sampler(noiseGrid(GW, GH, seed * 11 + 4), GW, GH, 34 * unit);
  const weight = sampler(noiseGrid(GW, GH, seed * 13 + 5), GW, GH, 44 * unit);
  // 종이 빛과 먹 빛
  const PR = night ? 236 : 244, PG = night ? 230 : 234, PB = night ? 218 : 208;
  const IR = 34, IG = 24, IB = 20;
  const sat = 1.08, gam = night ? 0.7 : 0.8, GAM = new Float32Array(256);
  for (let i = 0; i < 256; i++) GAM[i] = Math.pow(i / 255, gam) * 255;
  const edgeW = 9 * unit, hatchP = Math.round(6 * unit), hatchT = night ? 20 : 34, crossT = night ? 8 : 14;
  let hs = seed || 1;
  const out = new Uint8ClampedArray(d.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0, i = y * w; x < w; x++, i++) {
      const j = i * 4;
      // 물감: 조금 밝히고 종이 빛을 곱한다. 물 얼룩으로 짙고 옅게
      const wv = 1 + wash(x, y) * 0.085 + wash2(x, y) * 0.05;
      hs = (Math.imul(hs, 1103515245) + 12345) >>> 0;
      const gr = 1 + ((hs >>> 16 & 255) / 255 - 0.5) * 0.07;
      const l0 = L[i];
      const k = wv * gr, ln = GAM[l0], sc = l0 > 2 ? Math.min(5, ln / l0) : 1;
      let r = d[j] * sc, g = d[j + 1] * sc, b = d[j + 2] * sc;
      r = (ln + (r - ln) * sat) * k * PR / 255; g = (ln + (g - ln) * sat) * k * PG / 255; b = (ln + (b - ln) * sat) * k * PB / 255;
      // 먹선: 떨리는 자리에서 가장자리를 읽는다
      const dx = wob(x, y) * 1.7 * unit, dy = wob2(x, y) * 1.7 * unit;
      let xx = (x + dx + 0.5) | 0, yy = (y + dy + 0.5) | 0;
      if (xx < 0) xx = 0; else if (xx >= w) xx = w - 1;
      if (yy < 0) yy = 0; else if (yy >= h) yy = h - 1;
      const e = E[yy * w + xx], wt = 0.62 + weight(x, y) * 0.5;
      let ink = e > 22 ? clamp((e - 22) / 50, 0, 1) * wt : 0;
      if (ink > 0) { // 불빛과 불티 둘레에는 선을 긋지 않는다 (빛이 먹 고리로 바뀌지 않게)
        const q = (yy * w + xx) * 4, i2 = yy * w + xx;
        const i3 = i2 + (i2 + 2 * w < n ? 2 * w : 0), i4 = i2 - (i2 >= 2 * w ? 2 * w : 0), i5 = i2 + 2 < n ? i2 + 2 : i2, i6 = i2 >= 2 ? i2 - 2 : i2;
        const mx = Math.max(L[i2], L[i3], L[i4], L[i5], L[i6]);
        if (mx > 120 && d[q] - d[q + 2] > 24) ink *= clamp((190 - mx) / 70, 0, 1);
        else if (d[q] - d[q + 2] > 70 && L[i2] > 70) ink *= 0.3;
      }
      // 빗금: 어두운 곳에 손으로 그은 줄 (줄마다 조금씩 휜다)
      if (l0 < hatchT) {
        const ph = (x + y * 0.82 + dx * 2.2) % hatchP;
        if (ph < unit * 1.1) ink = Math.max(ink, clamp((hatchT - l0) / 24, 0, 0.3) * wt);
        if (l0 < crossT) { const ph2 = (x - y * 0.9 + dy * 2.2 + 4096) % (hatchP + unit); if (ph2 < unit * 1.1) ink = Math.max(ink, 0.24 * wt); }
      }
      if (ink > 0) { const a = ink > 0.9 ? 0.9 : ink; r += (IR - r) * a; g += (IG - g) * a; b += (IB - b) * a; }
      // 가장자리: 붓이 닿지 않은 종이 (들쭉날쭉하게)
      const de = Math.min(x, y, w - 1 - x, h - 1 - y);
      if (de < edgeW * 1.8) {
        const t = clamp((de + wash2(x * 2.3, y * 2.3) * edgeW * 0.7) / edgeW, 0, 1), m = 1 - t * t * (3 - 2 * t);
        if (m > 0) { r += (PR - 44 - r) * m; g += (PG - 52 - g) * m; b += (PB - 70 - b) * m; }
      }
      out[j] = r; out[j + 1] = g; out[j + 2] = b; out[j + 3] = 255;
    }
  }
  img.data.set(out);
  ctx.putImageData(img, 0, 0);
  ctx.restore();
}
