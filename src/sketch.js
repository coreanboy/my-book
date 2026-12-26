// 획 단위로 저장한 스케치를 장르에 맞는 재료로 그립니다. 좌표계는 1000 × 700입니다.
export const W = 1000, H = 700;
export const GENRES = {
  소묘: { hint: '연필 명암으로 형태와 빛을 쌓는 그림', ink: '#33353a' },
  크로키: { hint: '콩테로 움직임과 인상을 빠르게 잡는 그림', ink: '#4a3029' },
  펜화: { hint: '잉크 펜 선과 빗금으로 세밀하게 그린 그림', ink: '#1d2433' },
  채색화: { hint: '맑은 물감을 겹쳐 칠한 그림', ink: '#4b4a4d' },
  수묵화: { hint: '먹의 농담과 여백으로 그린 그림', ink: '#1b1c1e' },
  추상화: { hint: '색면과 굵은 획으로 감정을 드러낸 그림', ink: '#22252b' },
};
export const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// 저장된 점들을 부드러운 곡선 위의 촘촘한 점으로 바꿉니다.
function smooth(p, step = 5) {
  if (p.length < 2) return p.length ? [p[0], [p[0][0] + 1, p[0][1]]] : [];
  const out = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], d = p[i + 2] || c;
    const n = Math.max(1, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3)));
    }
  }
  out.push(p.at(-1)); return out;
}
// 다각형 안을 빗금으로 채울 선분들
function hatch(p, gap, angle, R) {
  const c = Math.cos(angle), s = Math.sin(angle), q = p.map(([x, y]) => [x * c + y * s, -x * s + y * c]);
  const ys = q.map(v => v[1]), out = [];
  for (let y = Math.min(...ys) + gap / 2; y < Math.max(...ys); y += gap * (.8 + R() * .4)) {
    const xs = [];
    for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const e = () => (R() - .5) * gap * 1.4, l = [xs[i] + e(), y + e() * .3], r = [xs[i + 1] + e(), y + e() * .3];
      out.push([[l[0] * c - l[1] * s, l[0] * s + l[1] * c], [r[0] * c - r[1] * s, r[0] * s + r[1] * c]]);
    }
  }
  return out;
}
// Safari에는 그림판의 번짐 효과가 없어, 화면 밖에 그린 모양의 그림자로 같은 번짐을 만듭니다.
let hasFilter; const FAR = 4000;
function soft(g, px, p, stroke) {
  hasFilter ??= 'filter' in CanvasRenderingContext2D.prototype; if (hasFilter) { g.filter = `blur(${px}px)`; poly(g, p); return stroke ? g.stroke() : g.fill(); }
  g.shadowColor = stroke ? g.strokeStyle : g.fillStyle; g.shadowBlur = px * 2; g.shadowOffsetX = FAR; poly(g, p.map(([x, y]) => [x - FAR, y])); stroke ? g.stroke() : g.fill();
}
const poly = (g, p) => { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); };

// 그림을 작은 그리기 동작의 목록으로 풉니다. 앞에서부터 차례로 실행하면 그려지는 과정이 됩니다.
export function plan(sk) {
  const ops = [], R = rng(sk.seed || 1), style = sk.style, base = (GENRES[style] || GENRES.소묘).ink;
  const line = (pts, w, a, color, { grain = 0, taper = .5, dry = 0 } = {}) => {
    const n = pts.length - 1;
    for (let i = 0; i < n; i += 3) {
      const t = i / n, ww = w * (taper ? 1 - taper + taper * Math.sin(Math.PI * clamp(t + .06, 0, 1)) : 1), al = a * (1 - grain * R()) * (dry && t > .6 && R() < dry * (t - .6) * 2 ? .15 : 1);
      const seg = pts.slice(i, i + 4);
      ops.push(g => { g.globalAlpha = clamp(al, 0, 1); g.strokeStyle = color; g.lineWidth = Math.max(.5, ww); g.lineCap = i === 0 || i + 3 >= n || a > .88 ? 'round' : 'butt'; g.lineJoin = 'round'; g.beginPath(); seg.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); });
    }
  };
  const wobble = (pts, m) => { let a = R() * 6, b = R() * 6; return pts.map(([x, y], i) => [x + Math.sin(i * .11 + a) * m, y + Math.cos(i * .09 + b) * m]); };
  const wash = (p, color, a, blur, layers) => {
    for (let k = 0; k < layers; k++) {
      const q = p.map(([x, y]) => [x + (R() - .5) * blur, y + (R() - .5) * blur]);
      ops.push(g => { g.save(); g.globalAlpha = a / layers * 1.5; g.fillStyle = color; soft(g, blur * .16, q); g.restore(); });
    }
  };
  for (const s of sk.strokes || []) {
    const pts = smooth(s.p), w = s.w || 4, t = clamp(s.t ?? .7, .05, 1), color = s.c || base;
    if (pts.length < 2) continue;
    if (s.hand) { line(pts, w, .9, color, { taper: .25, grain: .1 }); continue; }
    if (s.f) {
      // 앞에 놓인 면은 뒤의 선을 가립니다.
      ops.push(g => { g.save(); g.globalCompositeOperation = 'destination-out'; g.globalAlpha = .88; poly(g, pts); g.fill(); g.restore(); });
      if (style === '소묘') { const g = 13 - t * 7; for (const h of hatch(pts, g, -.8, R)) line(smooth(h, 9), 1.9, .2 + t * .45, color, { grain: .5 }); if (t > .55) for (const h of hatch(pts, g * 1.2, .5, R)) line(smooth(h, 9), 1.6, t * .4, color, { grain: .5 }); }
      else if (style === '크로키') for (const h of hatch(pts, 24 - t * 9, -1, R)) line(smooth(h, 9), 5, .12 + t * .25, color, { grain: .6 });
      else if (style === '펜화') { for (const h of hatch(pts, 14 - t * 8, -.75, R)) line(smooth(h, 12), 1.3, .85, color, { taper: .3 }); if (t > .6) for (const h of hatch(pts, 12 - t * 5, .8, R)) line(smooth(h, 12), 1.2, .8, color, { taper: .3 }); }
      else if (style === '수묵화') { wash(pts, color, t * .62, 26, 3); ops.push(g => { g.save(); g.globalAlpha = t * .16; g.strokeStyle = color; g.lineWidth = 3; soft(g, 2, pts, true); g.restore(); }); }
      else if (style === '추상화') { ops.push(g => { g.globalAlpha = .6 + t * .4; g.fillStyle = color; poly(g, pts); g.fill(); }); for (const h of hatch(pts, 16, .2, R)) line(smooth(h, 14), 5, .1, R() > .5 ? '#ffffff' : '#000000', { grain: .8 }); }
      else { wash(pts, color, .35 + t * .4, 14, 3); ops.push(g => { g.save(); g.globalAlpha = .22; g.strokeStyle = color; g.lineWidth = 2.5; poly(g, pts); g.stroke(); g.restore(); }); }
      continue;
    }
    if (style === '소묘') { line(wobble(pts, 1), 1.2 + w * .5, .25 + t * .55, color, { grain: .5 }); line(wobble(pts, 1.8), 1 + w * .25, t * .4, color, { grain: .6 }); }
    else if (style === '크로키') { line(wobble(pts, 2.5), 2 + w * .85, .3 + t * .55, color, { grain: .45, taper: .7 }); line(wobble(pts, 6), 1.5, .3, color, { grain: .6 }); }
    else if (style === '펜화') line(wobble(pts, .6), 1.2 + w * .35, .95, color, { taper: .45 });
    else if (style === '수묵화') { line(wobble(pts, 1.5), w * 2.6, t * .13, color, { taper: .4 }); line(wobble(pts, 1), w * 1.7, .25 + t * .65, color, { taper: .85, grain: .12, dry: .8 }); }
    else if (style === '추상화') line(pts, w * 2.2, .9, color, { taper: .12, grain: .06, dry: .5 });
    else line(wobble(pts, 1), 1 + w * .5, .35 + t * .45, color, { grain: .35 });
  }
  return ops;
}
export const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('그림을 읽지 못했습니다.')); i.src = src; });
const fit = (g, img) => { const k = Math.min(W / img.width, H / img.height), w = img.width * k, h = img.height * k; g.drawImage(img, (W - w) / 2, (H - h) / 2, w, h); };

// animate가 참이면 획을 차례로 그립니다. 돌려주는 함수를 부르면 멈추고 완성된 그림을 보여 줍니다.
export async function paint(canvas, sk, animate = false, ms = 2600) {
  if (canvas.width !== W) { canvas.width = W; canvas.height = H; }
  const g = canvas.getContext('2d'), token = canvas._token = {}, img = sk.img && await loadImg(sk.img);
  if (canvas._token !== token) return;
  g.clearRect(0, 0, W, H); g.globalAlpha = 1; if (img) fit(g, img);
  const ops = plan(sk); let i = 0;
  if (!animate || matchMedia('(prefers-reduced-motion: reduce)').matches) { ops.forEach(o => o(g)); return; }
  await new Promise(done => {
    const t0 = performance.now();
    const tick = now => {
      if (canvas._token !== token) return done();
      const end = Math.min(ops.length, Math.ceil((now - t0) / ms * ops.length)); while (i < end) ops[i++](g);
      i < ops.length ? requestAnimationFrame(tick) : done();
    };
    requestAnimationFrame(tick);
  });
}
// 바깥에서 받은 획 자료를 검사합니다. 쓸 수 없는 값은 버립니다.
export function cleanStrokes(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 400).map(s => {
    let p = s?.p; if (!Array.isArray(p)) return null;
    if (typeof p[0] === 'number') p = p.reduce((a, v, i) => (i % 2 ? a.at(-1).push(v) : a.push([v]), a), []);
    p = p.filter(q => Array.isArray(q) && q.length === 2 && q.every(Number.isFinite)).slice(0, 400).map(([x, y]) => [clamp(x, -50, W + 50), clamp(y, -50, H + 50)]);
    return p.length < 2 ? null : { p, w: clamp(+s.w || 4, .5, 60), t: clamp(+s.t || .6, .05, 1), ...(s.f ? { f: 1 } : {}), ...(/^#[0-9a-f]{6}$/i.test(s.c) ? { c: s.c } : {}), ...(s.hand ? { hand: 1 } : {}) };
  }).filter(Boolean);
}
export async function toPng(sk) { const c = document.createElement('canvas'); await paint(c, sk); return c.toDataURL('image/png'); }
