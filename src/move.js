// 그림을 끌어서 옮기고 크기를 바꿉니다. 자리는 쪽 너비에 대한 비율로 저장해, PC와 휴대폰, PDF에서 똑같이 보입니다.
import { NodeSelection } from '@tiptap/pm/state';
const WIDTH = { small: 44, medium: 66, large: 100 }, num = v => Number.isFinite(parseFloat(v)) ? parseFloat(v) : null, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export function figBox(a) {
  const w = clamp(num(a.w) ?? WIDTH[a.size] ?? 44, 15, 100), free = 100 - w;
  return { w, x: clamp(num(a.x) ?? (a.align === 'left' ? 0 : a.align === 'center' ? free / 2 : free), 0, free), y: clamp(num(a.y) ?? 0, 0, 760) };
}
// 옆에 글이 들어갈 자리가 있으면 넓은 쪽으로 글이 흐르고, 가운데 놓이거나 좁으면 그림만 한 줄을 차지합니다.
export function figStyle(a) {
  if (num(a.w) == null && num(a.x) == null && !num(a.y)) return '';
  const { w, x, y } = figBox(a), r = 100 - w - x, wrap = Math.abs(x - r) > 3 && Math.max(x, r) >= 26, f = v => +v.toFixed(2);
  // 위쪽 자리는 여백이 아니라 투명한 테두리로 둡니다. Safari는 위쪽 여백이 있으면 글이 도는 자리를 잘못 계산합니다.
  const gap = [wrap && x > r ? '1.1em' : f(x) + '%', wrap && x <= r ? '1.1em' : wrap ? f(r) + '%' : f(r) + '%'];
  return `float:${wrap && x > r ? 'right' : 'left'};width:${f(w)}%;margin:0 ${gap[1]} .5em ${gap[0]};border:0 solid transparent;border-top-width:${Math.round(y + 8)}px;shape-outside:inset(${Math.round(y)}px 0 0 0)`;
}
const mark = (cls, r) => { let e = document.querySelector('.' + cls); if (!r) return e?.remove(); if (!e) { e = document.createElement('div'); e.className = cls; document.body.append(e); } Object.assign(e.style, Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v + 'px']))); };

// 투명한 테두리를 뺀, 눈에 보이는 그림의 자리
const seen = dom => { const r = dom.getBoundingClientRect(), t = dom.clientTop * r.width / dom.offsetWidth; return { left: r.left, top: r.top + t, width: r.width, height: r.height - t }; };
export function movable(dom, editor, getPos, current, onDone) {
  const kit = document.createElement('div'); kit.className = 'sk-move'; kit.contentEditable = 'false';
  kit.innerHTML = '<span class="sk-grip" title="끌어서 옮기기">옮기기</span>' + ['nw', 'ne', 'sw', 'se'].map(k => `<span class="sk-h ${k}" title="끌어서 크기 바꾸기"></span>`).join('');
  let drag = null;
  function begin(e, kind, el) {
    const body = dom.closest('.page')?.lastElementChild; if (!body) return; const b = body.getBoundingClientRect(), f = seen(dom), desk = document.getElementById('desk');
    drag = { kind, el, id: e.pointerId, px: e.clientX, py: e.clientY, cx: e.clientX, cy: e.clientY, k: b.width / body.offsetWidth, b, f, desk, s0: desk.scrollTop, box: figBox(current().attrs), next: null };
    try { el.setPointerCapture(e.pointerId); } catch { /* 이미 떼었음 */ } dom.classList.add('moving'); addEventListener('keydown', esc, true); drag.timer = setInterval(roll, 30);
  }
  const roll = () => { if (drag?.kind !== 'move') return; const d = drag.desk.getBoundingClientRect(), v = drag.cy < d.top + 36 ? -9 : drag.cy > d.bottom - 36 ? 9 : 0; if (v) { drag.desk.scrollTop += v; step(); } };
  function step() {
    const { kind, k, b, f, box } = drag, dx = drag.cx - drag.px, dy = drag.cy - drag.py + drag.desk.scrollTop - drag.s0;
    if (kind === 'move') {
      let x = clamp((f.left + dx - b.left) / b.width * 100, 0, 100 - box.w); const spots = [0, (100 - box.w) / 2, 100 - box.w], near = spots.findIndex(s => Math.abs(s - x) < 1.8); if (near >= 0) x = spots[near];
      drag.next = { ...box, x, top: drag.cy - drag.py + f.top }; dom.style.transform = `translate(${(b.left + x / 100 * b.width - f.left) / k}px,${dy / k}px)`;
      const d = drag.desk.getBoundingClientRect(); mark('guide', near >= 0 ? { left: b.left + [0, .5, 1][near] * b.width, top: d.top, height: d.height } : null);
    } else {
      const left = kind.includes('w'), end = box.x + box.w; let w = clamp((f.width + (left ? -dx : dx)) / b.width * 100, 15, left ? end : 100 - box.x);
      for (const s of [25, 50, 75, 100]) if (Math.abs(w - s) < 1.2) w = Math.min(s, left ? end : 100 - box.x);
      drag.next = { w, x: left ? end - w : box.x, y: box.y }; dom.style.cssText = figStyle(drag.next); dom.dataset.say = Math.round(w) + '%';
    }
  }
  function stop(keep) {
    if (!drag) return; const d = drag; clearInterval(d.timer); drag = null; removeEventListener('keydown', esc, true); try { d.el.releasePointerCapture(d.id); } catch { /* 이미 떼었음 */ }
    mark('guide'); dom.classList.remove('moving'); delete dom.dataset.say; dom.style.cssText = figStyle(current().attrs); if (!keep || !d.next) return;
    const at = getPos(), r = v => Math.round(v * 100) / 100; if (at == null) return;
    if (d.kind !== 'move') { editor.view.dispatch(editor.state.tr.setNodeMarkup(at, null, { ...current().attrs, w: r(d.next.w), x: r(d.next.x) })); return onDone(); }
    drop(at, d, r);
  }
  function drop(at, d, r) {
    const { view } = editor, { doc, schema } = view.state, node = doc.nodeAt(at), mid = d.next.top + d.f.height / 2; dom.style.display = 'none';
    let page = null, best = 1e9; doc.forEach((p, o) => { const e = view.nodeDOM(o), q = e.getBoundingClientRect(), far = Math.max(q.top - mid, mid - q.bottom, 0); if (far < best) { best = far; page = { p, o, body: e.lastElementChild }; } });
    const area = page.body.getBoundingClientRect(), top = clamp(d.next.top - 8 * d.k, area.top, Math.max(area.top, area.bottom - d.f.height - 16 * d.k)); let to = null, y = 0, cut = null, last = null;
    page.p.forEach((n, o) => {
      const pos = page.o + 1 + o; if (pos === at) return; last = pos + n.nodeSize; if (to != null) return; const q = view.nodeDOM(pos).getBoundingClientRect(); if (q.bottom <= top + 2) return;
      const inside = (top - q.top) / d.k; if (n.type.name === 'paragraph' && n.content.size) { to = pos; y = inside > 14 ? inside : 0; } else to = inside > q.height / d.k / 2 ? pos + n.nodeSize : pos;
      if (to === pos && n.attrs.cont) cut = pos; // 앞쪽에서 이어지던 문단은 여기서 나누되 들여 쓰지 않습니다.
    });
    dom.style.display = ''; to ??= last ?? at; const tr = view.state.tr; if (cut != null) tr.setNodeMarkup(cut, null, { ...doc.nodeAt(cut).attrs, cont: null, noin: '1' });
    const alone = doc.resolve(at).parent.childCount === 1; alone ? tr.replaceWith(at, at + 1, schema.nodes.paragraph.create()) : tr.delete(at, at + 1);
    const pos = tr.mapping.map(to, to > at ? -1 : 1); tr.insert(pos, node.type.create({ ...node.attrs, w: r(d.next.w), x: r(d.next.x), y: r(y) })); tr.setSelection(NodeSelection.create(tr.doc, pos)); view.dispatch(tr); onDone();
  }
  const esc = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); stop(false); } };
  kit.onpointerdown = e => { if (e.button || drag) return; e.preventDefault(); e.stopPropagation(); begin(e, e.target.classList.contains('sk-h') ? e.target.classList[1] : 'move', e.target); };
  // 그림 자체를 끌어도 옮겨집니다. 터치 화면에서는 한 번 눌러 고른 뒤에 끕니다.
  dom.addEventListener('dragstart', e => e.preventDefault());
  let press = null; dom.addEventListener('pointerdown', e => { if (e.button || e.target.tagName !== 'CANVAS' || (e.pointerType === 'touch' && !dom.classList.contains('sel'))) return; press = { x: e.clientX, y: e.clientY, e }; });
  dom.addEventListener('pointermove', e => { if (press && !drag && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6) { begin(press.e, 'move', dom); press = null; } if (!drag || e.pointerId !== drag.id) return; e.preventDefault(); drag.cx = e.clientX; drag.cy = e.clientY; step(); });
  dom.addEventListener('pointerup', () => { press = null; stop(true); }); dom.addEventListener('pointercancel', () => { press = null; stop(false); });
  return { kit, busy: () => !!drag };
}
