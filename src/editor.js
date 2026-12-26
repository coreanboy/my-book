import { Editor, Node, Mark, Extension } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyle, FontFamily, FontSize, Color, BackgroundColor } from '@tiptap/extension-text-style';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import { Table, TableRow, TableCell, TableHeader } from '@tiptap/extension-table';
import Typography from '@tiptap/extension-typography';
import { TextSelection, Selection } from '@tiptap/pm/state';
import { contDepth } from './paginate.js';
import { movable, figStyle, figBox } from './move.js';

export const hooks = {};
const attr = (name, d = null) => ({ default: d, parseHTML: e => e.getAttribute('data-' + name) || d, renderHTML: a => a[name] != null ? { ['data-' + name]: a[name] } : {} });
const Doc = Node.create({ name: 'doc', topNode: true, content: 'page+' });
const lastChar = t => [...new Intl.Segmenter('ko').segment(t)].at(-1)?.segment.length || 1;
const firstChar = t => [...new Intl.Segmenter('ko').segment(t)][0]?.segment.length || 1;
const Page = Node.create({
  name: 'page', content: 'block+', defining: true, priority: 1000,
  // music: 이 쪽부터 흐르는 곡의 이름표, 'stop'이면 여기서 멈춤. flow: 앞 쪽에서 글이 이어지는 쪽.
  addAttributes: () => ({ music: attr('music'), flow: attr('flow') }),
  addNodeView: () => ({ node }) => {
    const dom = document.createElement('section'), chip = document.createElement('div'), contentDOM = document.createElement('div');
    dom.className = 'page'; chip.className = 'chip'; chip.contentEditable = 'false'; dom.append(chip, contentDOM);
    const draw = n => { chip.replaceChildren(); if (n.attrs.music) hooks.chip?.(chip, n.attrs.music); };
    draw(node);
    return { dom, contentDOM, ignoreMutation: m => m.type !== 'selection' && !contentDOM.contains(m.target), stopEvent: e => chip.contains(e.target),
      update: n => { if (n.type.name !== 'page') return false; if (n.attrs.music !== node.attrs.music) draw(n); node = n; return true; } };
  },
  parseHTML: () => [{ tag: 'section.page' }],
  renderHTML: ({ HTMLAttributes }) => ['section', { ...HTMLAttributes, class: 'page' }, 0],
  addKeyboardShortcuts() {
    const { editor } = this;
    // 자동으로 나뉜 쪽의 경계는 글을 쓰는 데 걸리지 않게 합니다.
    const edge = dir => () => {
      const { state, view } = editor, { $from, empty } = state.selection; if (!empty || !$from.parent.isTextblock) return false;
      const i = $from.index(0), back = dir < 0;
      if (back ? $from.parentOffset : $from.parentOffset < $from.parent.content.size) return false;
      for (let d = 1; d < $from.depth; d++) if ($from.index(d) !== (back ? 0 : $from.node(d).childCount - 1)) return false;
      const k = back ? i : i + 1; if (k < 1 || k >= state.doc.childCount) return false;
      const at = back ? $from.before(1) : $from.after(1), page = state.doc.child(k);
      if (!page.attrs.flow) { view.dispatch(state.tr.join(at).scrollIntoView()); return true; }
      const c = contDepth(page);
      if (c) {
        const tr = state.tr.join(at, 1 + c), pos = at - 1 - c, $p = tr.doc.resolve(pos), t = $p.parent.textBetween(0, $p.parent.content.size, '', '\ufffc');
        if (back) tr.delete(pos - lastChar(t.slice(0, $p.parentOffset)), pos); else tr.delete(pos, pos + firstChar(t.slice($p.parentOffset)));
        view.dispatch(tr); return true;
      }
      view.dispatch(state.tr.join(at)); return back ? editor.commands.joinBackward() || true : editor.commands.joinForward() || true;
    };
    return { 'Mod-Enter': () => splitPage(editor), Backspace: edge(-1), Delete: edge(1) };
  },
});
const Sketch = Node.create({
  name: 'sketch', group: 'block', atom: true, draggable: false, selectable: true,
  addAttributes: () => ({ asset: attr('asset'), size: attr('size', 'small'), align: attr('align', 'right'), w: attr('w'), x: attr('x'), y: attr('y'), box: attr('box'), scene: attr('scene'), genre: attr('genre'), caption: { default: '', parseHTML: e => e.querySelector('figcaption')?.textContent || '', renderHTML: () => ({}) } }),
  parseHTML: () => [{ tag: 'figure.sketch' }],
  renderHTML: ({ node, HTMLAttributes }) => ['figure', { ...HTMLAttributes, class: 'sketch', ...(figStyle(node.attrs) && { style: figStyle(node.attrs) }) }, ...(node.attrs.caption ? [['figcaption', {}, node.attrs.caption]] : [])],
  addNodeView: () => ({ node, editor, getPos }) => {
    const dom = document.createElement('figure'); dom.className = 'sketch';
    const set = attrs => { const p = getPos(); if (p != null) editor.view.dispatch(editor.state.tr.setNodeMarkup(p, null, { ...node.attrs, ...attrs })); };
    const move = movable(dom, editor, getPos, () => node, () => hooks.moved?.());
    const draw = (n, first) => { if (!move.busy()) dom.style.cssText = figStyle(n.attrs); { const f = figBox(n.attrs); dom.dataset.half = f.x + f.w / 2 <= 50 ? 'l' : 'r'; } for (const k of ['size', 'align']) dom.dataset[k] = n.attrs[k]; hooks.sketch?.(dom, n.attrs, set, () => { const p = getPos(); editor.chain().focus().deleteRange({ from: p, to: p + 1 }).run(); }, first); if (dom.lastChild !== move.kit) dom.append(move.kit); };
    dom.redraw = () => draw(node); draw(node, true);
    return { dom, ignoreMutation: () => true, stopEvent: e => !!e.target.closest?.('button,input,select,textarea,.sk-move'), selectNode: () => { dom.classList.add('sel'); hooks.pick?.(dom, true); }, deselectNode: () => { dom.classList.remove('sel'); hooks.pick?.(dom, false); }, destroy: () => hooks.pick?.(dom, false),
      update: n => { if (n.type.name !== 'sketch') return false; const a = n.attrs.asset !== node.attrs.asset; node = n; draw(n, a); return true; } };
  },
});
// 원고에만 보이는 메모. 내보낼 때는 빠집니다.
const Memo = Mark.create({
  name: 'memo', inclusive: false, addAttributes: () => ({ text: { default: '', parseHTML: e => e.dataset.memo, renderHTML: a => ({ 'data-memo': a.text, title: a.text }) } }),
  parseHTML: () => [{ tag: 'span[data-memo]' }], renderHTML: ({ HTMLAttributes }) => ['span', { ...HTMLAttributes, class: 'memo' }, 0],
});
const Paragraphs = Extension.create({
  name: 'paragraphs', priority: 900,
  addGlobalAttributes: () => [
    { types: ['paragraph', 'blockquote', 'bulletList', 'orderedList', 'table'], attributes: { cont: { ...attr('cont'), keepOnSplit: false } } },
    { types: ['paragraph', 'heading', 'blockquote', 'bulletList', 'orderedList', 'table', 'sketch'], attributes: { song: { ...attr('song'), keepOnSplit: false } } },
    { types: ['paragraph', 'heading'], attributes: {
      lh: { default: null, parseHTML: e => e.style.lineHeight || null, renderHTML: a => a.lh ? { style: `line-height:${a.lh}` } : {} },
      ind: { default: 0, parseHTML: e => Math.min(8, +e.dataset.ind || 0), renderHTML: a => a.ind ? { 'data-ind': a.ind, style: `margin-left:${a.ind * 2}em` } : {} },
      gap: { default: null, parseHTML: e => e.dataset.gap || null, renderHTML: a => a.gap ? { 'data-gap': a.gap, style: `margin-bottom:${a.gap}em` } : {} },
      noin: attr('noin'),
    } },
  ],
  addCommands: () => ({ indent: by => ({ tr, state, dispatch }) => { let hit = false; state.doc.nodesBetween(state.selection.from, state.selection.to, (n, p) => { if (['paragraph', 'heading'].includes(n.type.name)) { const v = Math.max(0, Math.min(8, (n.attrs.ind || 0) + by)); if (v !== n.attrs.ind) { hit = true; dispatch && tr.setNodeMarkup(p, null, { ...n.attrs, ind: v }); } } }); return hit; } }),
  addKeyboardShortcuts() {
    const e = this.editor;
    return {
      Tab: () => { if (e.isActive('table') && e.commands.goToNextCell()) return true; if (e.isActive('listItem')) { e.commands.sinkListItem('listItem'); return true; } const { empty, $from } = e.state.selection; return !empty || !$from.parentOffset ? e.commands.indent(1) || true : e.commands.insertContent('\t'); },
      'Shift-Tab': () => { if (e.isActive('table')) return e.commands.goToPreviousCell() || true; if (e.isActive('listItem')) { e.commands.liftListItem('listItem'); return true; } return e.commands.indent(-1) || true; },
      'Mod-l': () => e.commands.setTextAlign('left'), 'Mod-e': () => e.commands.setTextAlign('center'), 'Mod-r': () => e.commands.setTextAlign('right'), 'Mod-j': () => e.commands.unsetTextAlign(),
      'Mod-]': () => bump(e, 1), 'Mod-[': () => bump(e, -1), 'Mod-Space': () => clearFormat(e),
    };
  },
});

/* 글자 크기는 워드처럼 pt로 다룹니다. 쪽 너비 620px이 152mm이므로 1px은 약 0.695pt입니다. */
const PX = 72 * 152 / 25.4 / 620;
export const toPx = pt => (pt / PX).toFixed(2) + 'px', toPt = px => Math.round(parseFloat(px) * PX * 2) / 2;
export const SIZES = [8, 9, 10, 10.5, 11, 12, 13, 14, 16, 18, 20, 24, 28, 36, 48, 72];
export const sizeAt = e => { const s = e.getAttributes('textStyle').fontSize; if (s) return toPt(s); const { $from } = e.state.selection, d = e.view.domAtPos($from.pos).node; const el = (d.nodeType === 3 ? d.parentElement : d).closest('p,h2,h3') || e.view.dom; return toPt(getComputedStyle(el).fontSize); };
export function bump(e, dir) { const now = sizeAt(e), next = dir > 0 ? SIZES.find(s => s > now) : SIZES.findLast(s => s < now); return next ? e.commands.setFontSize(toPx(next)) : true; }
export const clearFormat = e => e.chain().focus().unsetAllMarks().unsetTextAlign().updateAttributes('paragraph', { lh: null, ind: 0, gap: null, noin: null }).run();

export function splitPage(editor) {
  const { state, view } = editor;
  const tr = state.tr.deleteSelection(), { $from } = tr.selection;
  if ($from.depth < 2) return false;
  tr.split($from.pos, $from.depth);
  // 새 쪽은 앞 쪽의 음악 표시를 이어받지 않습니다. 음악은 다음 표시까지 저절로 이어집니다.
  tr.setNodeMarkup(tr.selection.$from.before(1), null, { music: null, flow: null });
  view.dispatch(tr.scrollIntoView());
  return true;
}
export function appendPage(editor) {
  const { state, view } = editor, end = state.doc.content.size;
  const tr = state.tr.insert(end, state.schema.nodes.page.createAndFill());
  tr.setSelection(TextSelection.create(tr.doc, end + 2));
  view.dispatch(tr.scrollIntoView()); view.focus();
}
export const emptyDoc = () => ({ type: 'doc', content: [{ type: 'page', content: [{ type: 'paragraph' }] }] });

const quotes = Typography.configure({ emDash: false, leftArrow: false, rightArrow: false, copyright: false, trademark: false, servicemark: false, registeredTrademark: false, oneHalf: false, plusMinus: false, notEqual: false, laquo: false, raquo: false, multiplication: false, superscriptTwo: false, superscriptThree: false, oneQuarter: false, threeQuarters: false });
export const extensions = [Doc, Page, Sketch, Memo, Paragraphs,
  StarterKit.configure({ document: false, codeBlock: false, code: false, link: false, trailingNode: false, heading: { levels: [2, 3] } }),
  TextAlign.configure({ types: ['paragraph', 'heading'] }), TextStyle, FontFamily, FontSize, Color, BackgroundColor, Subscript, Superscript,
  Table.configure({ resizable: false }), TableRow, TableCell, TableHeader];

export const makeEditor = (element, content, { smart = true, spell = false, props = {}, ...on } = {}) => new Editor({
  element, content, enableContentCheck: true,
  extensions: smart ? [...extensions, quotes] : extensions,
  editorProps: { attributes: { 'aria-label': '원고', spellcheck: String(spell) }, ...props }, ...on,
});

// 선택한 범위(없으면 현재 쪽)를 문단별로 나눕니다. from/to는 문서 안의 위치입니다.
export const pageStart = (doc, i) => { let o = 0; for (let k = 0; k < i; k++) o += doc.child(k).nodeSize; return o; };
export function targetBlocks(state, page = state.selection.$from.index(0)) {
  const { from, to } = state.selection, empty = state.selection.empty || !!state.selection.node, at = pageStart(state.doc, page);
  const [a, b] = empty ? [at + 1, at + state.doc.child(page).nodeSize - 1] : [from, to], out = [];
  state.doc.nodesBetween(a, b, (n, pos) => {
    if (!n.isTextblock) return true;
    const f = Math.max(a, pos + 1), t = Math.min(b, pos + 1 + n.content.size);
    if (t > f) { const text = textAt(state.doc, f, t); if (text.trim()) out.push({ from: f, to: t, text }); }
    return false;
  });
  return { whole: empty, blocks: out };
}
export const textAt = (doc, f, t) => doc.textBetween(f, t, '\n', '\n');
export { TextSelection };
export function focusStart(editor) { const s = Selection.findFrom(editor.state.doc.resolve(0), 1, true); if (s) editor.view.dispatch(editor.state.tr.setSelection(s)); editor.view.focus(); }
