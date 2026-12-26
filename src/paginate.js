// 워드처럼 글을 쪽에 맞춰 흘립니다. 넘치면 문단을 줄 단위로 잘라 다음 쪽으로 보내고, 자리가 나면 다시 당겨 옵니다.
// 화면에 보이지 않는 곳에서 먼저 재어 보고, 쪽 경계가 실제로 달라질 때만 원고를 고칩니다.
import { DOMSerializer } from '@tiptap/pm/model';
export const PAGE_W = 620, PAGE_H = 918, BODY_H = 772;

// 앞 쪽에서 이어지는 덩어리의 깊이 (문단 1, 인용 안의 문단 2 …)
export function contDepth(node) { let d = 0, n = node.firstChild; while (n?.attrs.cont) { d++; n = n.firstChild; } return d; }
const joinable = (a, b) => { // a 쪽 끝과 b 쪽 처음이 실제로 이어 붙을 수 있는 깊이
  let d = 0, x = a.lastChild, y = b.firstChild; while (y?.attrs.cont && x && x.type === y.type) { d++; x = x.lastChild; y = y.firstChild; } return d;
};
function glue(a, b, d) { // 두 조각을 깊이 d만큼 이어 붙입니다.
  if (!d) return a.append(b);
  const x = a.lastChild, y = b.firstChild;
  return a.replaceChild(a.childCount - 1, x.copy(glue(x.content, y.content, d - 1))).append(b.cut(y.nodeSize));
}
let box;
function sheet(editor) {
  if (!box?.isConnected) { box = document.createElement('div'); box.className = 'ProseMirror measure'; box.setAttribute('aria-hidden', 'true'); document.body.append(box); }
  const s = document.createElement('section'), c = document.createElement('div'); s.className = 'page'; s.append(c); box.replaceChildren(s); return c;
}
// 글 덩어리 안에서 글자 순서와 화면 위치를 잇습니다.
function lines(dom) {
  const leaves = []; let size = 0;
  const w = document.createTreeWalker(dom, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  while (w.nextNode()) { const n = w.currentNode; if (n.nodeType === 3) { leaves.push([size, n]); size += n.length; } else if (n.tagName === 'BR' && !n.classList.contains('ProseMirror-trailingBreak')) { leaves.push([size, n]); size++; } }
  const lh = parseFloat(getComputedStyle(dom).lineHeight), r = document.createRange();
  const at = i => {
    let k = leaves.length - 1; while (k > 0 && leaves[k][0] > i) k--; const [o, n] = leaves[k];
    if (n.nodeType === 3) { r.setStart(n, i - o); r.setEnd(n, i - o + 1); } else r.selectNode(n);
    const b = r.getBoundingClientRect(), mid = (b.top + b.bottom) / 2, h = Math.max(lh, b.height); return { top: mid - h / 2, bottom: mid + h / 2 };
  };
  return { size, at };
}
// 나눌 자리의 목록. pos는 합친 글에서의 위치, depth는 쪽 아래로 함께 나눌 깊이
function findBreaks(content, dom, first) {
  const out = []; let limit = dom.getBoundingClientRect().top + first, start = 0;
  const cut = (pos, depth, top, types) => { out.push({ pos, depth, types }); start = pos; limit = top + BODY_H; };
  const over = b => b > limit + 1.5;
  (function walk(frag, el, base, chain) {
    let pos = base; const kids = [...el.children].filter(x => x.tagName !== 'COLGROUP');
    frag.forEach((node, _, i) => {
      const d = kids[i], p = pos; pos += node.nodeSize; if (!d) return;
      const rect = () => d.getBoundingClientRect(); if (!over(rect().bottom)) return;
      const before = () => { // 이 덩어리 앞에서 나누기. 제목이 쪽 끝에 홀로 남지 않게 함께 보냅니다.
        let j = i, q = p; if (j === 0) { return false; }
        while (j > 1 && frag.child(j - 1).type.name === 'heading' && q - frag.child(j - 1).nodeSize > start) { j--; q -= frag.child(j).nodeSize; }
        if (q <= start) return false; const m = kids[j].tagName === 'FIGURE' ? parseFloat(getComputedStyle(kids[j]).marginTop) || 0 : 0; cut(q, chain.length, kids[j].getBoundingClientRect().top - m, chain); return true;
      };
      if (node.type.name === 'paragraph' && node.content.size) {
        const L = lines(d); let done = 0;
        for (let guard = 0; guard < 500; guard++) {
          if (!over(L.at(L.size - 1).bottom)) break;
          let lo = done, hi = L.size - 1; while (lo < hi) { const m = (lo + hi) >> 1; over(L.at(m).bottom) ? hi = m : lo = m + 1; }
          if (lo === done) { if (done === 0 && before()) continue; break; }
          done = lo; cut(p + 1 + lo, chain.length + 1, L.at(lo).top, [...chain, node]);
        }
      } else if (['blockquote', 'bulletList', 'orderedList', 'table'].includes(node.type.name)) {
        const inner = node.type.name === 'table' ? d.querySelector('tbody') || d : d, f = node.firstChild, fd = inner.children[0];
        if (fd && over(f?.isTextblock && f.content.size ? lines(fd).at(0).bottom : f?.type.name === 'listItem' || f?.type.name === 'tableRow' ? fd.getBoundingClientRect().bottom : fd.getBoundingClientRect().top + 20)) before();
        walk(node.content, inner, p + 1, [...chain, node]);
      } else before();
    });
  })(content, dom, 0, []);
  return out;
}

export function paginate(editor, { titleH = 104, from = null, to = from } = {}) {
  const { view } = editor, caretPage = () => view.state.selection.$from.index(0), startCaret = caretPage(); let changed = false;
  tidy(view);
  // 고친 쪽의 바로 앞쪽부터 봅니다. 당겨 올 자리가 생겼을 수 있습니다.
  let i = Math.min(from ?? 0, view.state.doc.childCount - 1); if (from != null && i > 0 && view.state.doc.child(i).attrs.flow) i--;
  for (let guard = 0; guard < 2000 && i < view.state.doc.childCount; guard++) {
    const { state } = view, { doc } = state, SPAN = 3; let last = i; while (last + 1 < doc.childCount && last - i < SPAN && doc.child(last + 1).attrs.flow) last++;
    const pages = []; let offset = 0; for (let k = 0; k <= last; k++) { if (k >= i) pages.push({ node: doc.child(k), at: offset }); offset += doc.child(k).nodeSize; }
    // 1. 이어진 쪽들을 한 덩어리로 합쳐 봅니다.
    let merged = pages[0].node.content; const old = [], songs = [];
    for (let k = 1; k < pages.length; k++) {
      const d = joinable(merged, pages[k].node), pos = merged.size - d; merged = glue(merged, pages[k].node.content, d); old.push({ pos, depth: d });
      if (pages[k].node.attrs.music) songs.push([pos, pages[k].node.attrs.music]);
    }
    const dom = sheet(editor); dom.append(DOMSerializer.fromSchema(state.schema).serializeFragment(merged));
    const want = findBreaks(merged, dom, i === 0 ? BODY_H - titleH : BODY_H);
    box.replaceChildren();
    const same = want.length === old.length && want.every((w, k) => w.pos === old[k].pos && w.depth === old[k].depth);
    const next = k => { // 다음에 볼 쪽. 뒤에 이어진 쪽이 없으면 그다음 덩어리로 갑니다.
      const more = k + 1 < view.state.doc.childCount && view.state.doc.child(k + 1).attrs.flow; if (more && (k > i || !same)) i = k; else if (from != null && k >= to) return false; else i = k + 1; return true;
    };
    if (same) { if ((from != null && last >= to) || !next(last)) break; continue; }
    // 2. 경계가 달라졌으면 합친 뒤 새 자리에서 나눕니다. 한 단계씩 기록되어 되돌리기와 커서가 어긋나지 않습니다.
    const tr = state.tr, base = pages[0].at + 1; for (let k = pages.length - 1; k > 0; k--) tr.join(pages[k].at, 1 + old[k - 1].depth);
    const page = state.schema.nodes.page;
    for (const w of [...want].reverse()) {
      const $p = tr.doc.resolve(base + w.pos), after = [{ type: page, attrs: { music: null, flow: '1' } }];
      w.types.forEach((n, k) => after.push({ type: n.type, attrs: { ...n.attrs, cont: '1', ...(n.type.name === 'orderedList' ? { start: (n.attrs.start || 1) + $p.index(k + 2) } : {}) } }));
      tr.split(base + w.pos, w.depth + 1, after);
    }
    // 음악 표시는 붙어 있던 글을 따라갑니다.
    for (const [pos, music] of songs) { let k = 0; while (k < want.length && want[k].pos <= pos) k++; let o = 0; for (let n = 0; n < i + k; n++) o += tr.doc.child(n).nodeSize; tr.setNodeMarkup(o, null, { ...tr.doc.child(i + k).attrs, music }); }
    tr.setMeta('addToHistory', false).setMeta('paginate', true); view.dispatch(tr); changed = true;
    if (!next(i + want.length)) break;
  }
  if (changed && caretPage() !== startCaret && view.hasFocus()) view.dispatch(view.state.tr.scrollIntoView().setMeta('addToHistory', false));
  return changed;
}
// 쪽 맨 앞이 아닌 곳에 남은 '이어짐' 표시를 지웁니다.
function tidy(view) {
  const tr = view.state.tr; view.state.doc.forEach((p, o, i) => {
    let d = i && p.attrs.flow ? joinable(view.state.doc.child(i - 1), p) : 0;
    (function walk(n, at, open) { n.forEach((c, co, k) => { if (c.isText || c.isLeaf) return; const ok = open > 0 && k === 0; if (c.attrs.cont && !ok) tr.setNodeMarkup(at + co, null, { ...c.attrs, cont: null }); if (!c.isTextblock) walk(c, at + co + 1, ok ? open - 1 : 0); }); })(p, o + 1, d);
  });
  if (tr.docChanged) view.dispatch(tr.setMeta('addToHistory', false));
}
// 저장된 원고에서 자동으로 생긴 쪽을 합쳐, 작가가 나눈 쪽만 남깁니다. 음악은 그 글이 든 덩어리에 표시합니다.
export function unflow(doc) {
  const out = [];
  for (const p of doc.content) {
    const copy = structuredClone(p), kids = copy.content || []; let song = p.attrs?.music;
    if (!p.attrs?.flow || !out.length) { out.push({ ...copy, attrs: { ...copy.attrs, flow: null, music: null }, content: kids }); if (song && kids[0]) kids[0].attrs = { ...kids[0].attrs, song }; continue; }
    const dst = out.at(-1).content; let a = dst.at(-1), b = kids[0];
    if (b?.attrs?.cont && a?.type === b.type) {
      kids.shift(); if (song) a.attrs = { ...a.attrs, song }; song = null;
      while (true) { const x = a.content?.at(-1), y = b.content?.[0]; if (x && y?.attrs?.cont && x.type === y.type) { a.content.push(...b.content.slice(1)); [a, b] = [x, y]; continue; } a.content = [...(a.content || []), ...(b.content || [])]; break; }
    }
    if (song && kids[0]) kids[0].attrs = { ...kids[0].attrs, song };
    dst.push(...kids);
  }
  (function clean(l) { l.forEach(n => { if (n.attrs?.cont) n.attrs.cont = null; if (n.content) clean(n.content); }); })(out);
  return { type: 'doc', content: out };
}
