// 도구 막대, 선택 도구, "/" 메뉴
import { SIZES, toPx, sizeAt, bump, clearFormat, splitPage } from './editor.js';
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const svg = d => `<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`;
const ICON = { left: 'M2 4h14M2 7.5h9M2 11h14M2 14.5h9', center: 'M2 4h14M4.5 7.5h9M2 11h14M4.5 14.5h9', right: 'M2 4h14M7 7.5h9M2 11h14M7 14.5h9', justify: 'M2 4h14M2 7.5h14M2 11h14M2 14.5h14', ul: 'M7 4h9M7 9h9M7 14h9M2.5 4h.1M2.5 9h.1M2.5 14h.1', ol: 'M7 4h9M7 9h9M7 14h9M2 2.8l1-.6v3.6M1.8 12.4c.4-1 2-.8 1.7.3-.2.7-1.7 1.6-1.7 2.2h2', out: 'M8 4h8M8 9h8M8 14h8M5 6.5L2.5 9 5 11.5', in: 'M8 4h8M8 9h8M8 14h8M2.5 6.5L5 9l-2.5 2.5', undo: 'M6 3L2.5 6.5 6 10M3 6.5h7.5a4.2 4.2 0 010 8.4H6', redo: 'M12 3l3.5 3.5L12 10M15 6.5H7.5a4.2 4.2 0 000 8.4H12' };
export const FONTS = { '고운바탕': '"Gowun Batang", serif', '고운돋움': '"Gowun Dodum", sans-serif', '바탕': 'Batang, "바탕", AppleMyungjo, serif', '궁서': 'Gungsuh, "궁서", serif', '맑은 고딕': '"Malgun Gothic", "맑은 고딕", "Apple SD Gothic Neo", sans-serif', '돋움': 'Dotum, "돋움", sans-serif', '굴림': 'Gulim, "굴림", sans-serif', 'Times New Roman': '"Times New Roman", serif', 'Georgia': 'Georgia, serif', 'Arial': 'Arial, sans-serif' };
const INKS = ['#1c2422', '#5b6462', '#a83232', '#c4652a', '#96741a', '#2f7a4d', '#1f6d80', '#1f4e79', '#5a3f8c', '#9a3d6e'], MARKS = ['#fff2a8', '#ffd9a8', '#ffc9cf', '#e3d0f5', '#c9e2fa', '#c3ecdc', '#dcebb4', '#e2e4e4'];
const CHARS = '※ ★ ☆ ○ ● ◎ ◇ ◆ □ ■ △ ▲ ▽ ▼ → ← ↑ ↓ ↔ 〈 〉 《 》 「 」 『 』 【 】 … · — ― ～ “ ” ‘ ’ ° ′ ″ ℃ ₩ € £ ¥ § ¶ † ‡ ½ ¼ ¾ × ÷ ± ≠ ≤ ≥ ∞ ♪ ♥ ① ② ③ ④ ⑤ ⑥ ⑦ ⑧ ⑨ ⑩'.split(' ');

export function makeTools(app) {
  const ed = () => app.editor(), run = f => () => { f(ed().chain().focus()).run(); }, state = [];
  /* 펼침 상자 */
  const pop = el('div', { id: 'pop', popover: 'auto' }); document.body.append(pop);
  const open = (anchor, ...kids) => { pop.replaceChildren(...kids); pop.showPopover(); const a = anchor.getBoundingClientRect(), b = pop.getBoundingClientRect(), side = ['left', 'right'].includes(app.cfg().tools) && anchor.closest('#tools'); const x = side ? (app.cfg().tools === 'left' ? a.right + 6 : a.left - b.width - 6) : a.left, y = side ? a.top : a.bottom + 6 + b.height > innerHeight ? a.top - b.height - 6 : a.bottom + 6; pop.style.left = Math.max(6, Math.min(innerWidth - b.width - 6, x)) + 'px'; pop.style.top = Math.max(6, Math.min(innerHeight - b.height - 6, y)) + 'px'; };
  const shut = () => pop.matches(':popover-open') && pop.hidePopover();
  pop.onmousedown = e => { if (!e.target.closest('input')) e.preventDefault(); };
  const btn = (t, tip, fn, on, cls = '') => { const b = el('button', { title: tip, ariaLabel: tip, className: cls, onclick: () => fn(b) }); ICON[t] ? b.innerHTML = svg(ICON[t]) : b.textContent = t; b.onmousedown = e => e.preventDefault(); if (on) state.push(() => b.setAttribute('aria-pressed', !!on(ed()))); return b; };
  const sel = (tip, opts, get, set) => { const s = el('select', { title: tip, ariaLabel: tip }); const fill = () => s.replaceChildren(...opts().map(([v, t, css]) => { const o = el('option', { value: v, textContent: t }); if (css) o.style.fontFamily = css; return o; })); fill(); s.onchange = () => { set(s.value); ed().commands.focus(); }; state.push(() => { const v = get(ed()); if (![...s.options].some(o => o.value === v)) { fill(); if (![...s.options].some(o => o.value === v)) s.append(el('option', { value: v, textContent: v || '여러 값' })); } s.value = v; }); return s; };

  const style = sel('문단 모양', () => [['p', '본문'], ['h2', '제목'], ['h3', '소제목'], ['q', '인용']], e => e.isActive('heading', { level: 2 }) ? 'h2' : e.isActive('heading', { level: 3 }) ? 'h3' : e.isActive('blockquote') ? 'q' : 'p', v => { const c = ed().chain().focus(); if (v !== 'q' && ed().isActive('blockquote')) c.lift('blockquote'); v === 'p' ? c.setParagraph().run() : v === 'q' ? c.setParagraph().setBlockquote().run() : c.setHeading({ level: +v[1] }).run(); });
  let mine = []; const font = sel('글꼴', () => [['', '책 글꼴'], ...Object.entries(FONTS).map(([n, f]) => [f, n, f]), ...mine.map(f => [`"${f}"`, f, `"${f}"`]), ['+', '내 컴퓨터의 글꼴…']], e => e.getAttributes('textStyle').fontFamily || '', async v => {
    if (v === '+') { try { mine = [...new Set((await window.queryLocalFonts()).map(f => f.family))].sort((a, b) => a.localeCompare(b, 'ko')); app.toast(mine.length ? `글꼴 ${mine.length}개를 목록에 넣었습니다.` : '글꼴을 읽지 못했습니다.'); } catch { app.toast('이 브라우저에서는 글꼴 목록을 읽을 수 없습니다. Chrome이나 Edge에서 권한을 허용해 주세요.'); } return sync(); }
    v ? ed().chain().focus().setFontFamily(v).run() : ed().chain().focus().unsetFontFamily().run(); });
  font.className = 'font';
  const size = sel('글자 크기(pt)', () => SIZES.map(s => [String(s), String(s)]), e => String(sizeAt(e)), v => ed().chain().focus().setFontSize(toPx(+v)).run()); size.className = 'size';
  const lh = sel('줄 간격', () => [['', '줄 간격'], ...[1.2, 1.5, 1.7, 1.9, 2.2, 2.6, 3].map(v => [String(v), String(v)])], e => String(e.getAttributes(e.isActive('heading') ? 'heading' : 'paragraph').lh || ''), v => ed().chain().focus().updateAttributes('paragraph', { lh: v || null }).updateAttributes('heading', { lh: v || null }).run()); lh.className = 'lh';
  const palette = (b, mark) => { const list = mark ? MARKS : INKS, set = c => { const x = ed().chain().focus(); (mark ? c ? x.setBackgroundColor(c) : x.unsetBackgroundColor() : c ? x.setColor(c) : x.unsetColor()).run(); if (c) { last[mark ? 'mark' : 'ink'] = c; dye(); } shut(); };
    const custom = el('input', { type: 'color', value: last[mark ? 'mark' : 'ink'], onchange: e => set(e.target.value) });
    open(b, el('div', { className: 'swatches' }, ...list.map(c => { const s = el('button', { ariaLabel: c, title: c, onclick: () => set(c) }); s.style.background = c; return s; })), el('div', { className: 'row' }, el('button', { textContent: mark ? '형광펜 지우기' : '기본 색', onclick: () => set(null) }), el('label', { className: 'pick' }, '다른 색', custom))); };
  const last = { ink: '#a83232', mark: '#fff2a8' }, dyes = []; const dye = () => dyes.forEach(([b, k]) => b.style.setProperty('--dye', last[k]));
  const inkBtn = () => { const b = btn('가', '글자 색', b => palette(b, false), null, 'dye'); dyes.push([b, 'ink']); return b; }, markBtn = () => { const b = btn('가', '형광펜', b => palette(b, true), null, 'dye mark'); dyes.push([b, 'mark']); return b; };
  // 서식 복사: 지금 글의 모양을 기억했다가 다음에 선택하는 글에 입힙니다.
  let brush = null; const brushBtn = btn('서식 복사', '지금 글의 모양을 복사해 다음에 선택한 글에 입히기', () => { if (brush) return stopBrush(); const e = ed(), { $from } = e.state.selection; brush = { marks: e.state.storedMarks || $from.marksAcross($from) || $from.marks(), attrs: (({ textAlign, lh, ind, gap, noin }) => ({ textAlign, lh, ind, gap, noin }))($from.parent.attrs) }; document.body.classList.add('brushing'); sync(); }, () => !!brush);
  const stopBrush = () => { brush = null; document.body.classList.remove('brushing'); sync(); };
  document.addEventListener('mouseup', () => setTimeout(() => { const e = ed(); if (!brush || !e || e.state.selection.empty || !e.view.hasFocus()) return; const { from, to } = e.state.selection, tr = e.state.tr; e.state.doc.nodesBetween(from, to, n => { n.marks.forEach(m => { if (m.type.name !== 'memo') tr.removeMark(from, to, m.type); }); }); brush.marks.forEach(m => m.type.name !== 'memo' && tr.addMark(from, to, m)); e.state.doc.nodesBetween(from, to, (n, p) => { if (['paragraph', 'heading'].includes(n.type.name)) tr.setNodeMarkup(p, null, { ...n.attrs, ...brush.attrs }); }); e.view.dispatch(tr); stopBrush(); }));
  addEventListener('keydown', e => { if (e.key === 'Escape' && brush) stopBrush(); });

  const addTable = () => run(c => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true }))();
  const chars = b => open(b, el('div', { className: 'chars' }, ...CHARS.map(c => el('button', { textContent: c, onclick: () => { ed().chain().focus().insertContent(c).run(); } }))));
  const menu = (b, items) => open(b, el('div', { className: 'menu' }, ...items.map(([t, d, f]) => el('button', { onclick: () => { shut(); f(b); } }, el('b', { textContent: t }), el('span', { textContent: d })))));
  const inserts = b => menu(b, [['표', '3행 3열로 시작', addTable], ['장면 구분', '가운데 ＊ 표시', run(c => c.setHorizontalRule())], ['쪽 나누기', 'Ctrl+Enter', () => { splitPage(ed()); ed().commands.focus(); }], ['그림 상자', '이 자리에 그림 넣기', app.picture], ['음악', '이 쪽의 장면 음악', () => app.openTab('song')], ['특수 문자', '※ ★ 《 》 …', () => chars(b)]]);
  async function memo(b) {
    const e = ed(), now = e.getAttributes('memo').text || ''; if (!now && e.state.selection.empty) return app.toast('메모를 붙일 글을 먼저 선택하세요.');
    if (now && e.state.selection.empty) e.commands.extendMarkRange('memo');
    const t = el('textarea', { rows: 4, value: now, placeholder: '나만 보는 메모. 내보낼 때는 빠집니다.', ariaLabel: '메모' }), save = v => { const c = e.chain().focus(); (v ? c.setMark('memo', { text: v }) : c.unsetMark('memo')).run(); shut(); };
    open(b, el('div', { className: 'memo-box' }, t, el('div', { className: 'row' }, el('button', { className: 'main', textContent: '메모 저장', onclick: () => save(t.value.trim()) }), now ? el('button', { textContent: '메모 지우기', onclick: () => save('') }) : ''))); t.focus();
  }
  const align = (k, tip) => btn(k, tip, run(c => k === 'justify' ? c.unsetTextAlign() : c.setTextAlign(k)), e => k === 'justify' ? !['left', 'center', 'right'].some(x => e.isActive({ textAlign: x })) : e.isActive({ textAlign: k }));
  const groups = [
    [null, app.fileButtons.map(([t, tip, fn]) => btn(t, tip, fn))],
    ['흐름과 찾기', app.viewButtons.map(([t, tip, fn]) => btn(t, tip, fn))],
    ['글꼴과 크기', [style, font, size, btn('가+', '글자 크게 (Ctrl+])', () => { bump(ed(), 1); }, null, 'big'), btn('가-', '글자 작게 (Ctrl+[)', () => { bump(ed(), -1); }, null, 'small-t')], 1],
    ['글자 꾸미기', [btn('가', '굵게 (Ctrl+B)', run(c => c.toggleBold()), e => e.isActive('bold'), 'b'), btn('가', '기울임 (Ctrl+I)', run(c => c.toggleItalic()), e => e.isActive('italic'), 'i'), btn('가', '밑줄 (Ctrl+U)', run(c => c.toggleUnderline()), e => e.isActive('underline'), 'u'), btn('가', '취소선', run(c => c.toggleStrike()), e => e.isActive('strike'), 's'), inkBtn(), markBtn(), btn('x²', '위 첨자', run(c => c.toggleSuperscript()), e => e.isActive('superscript')), btn('x₂', '아래 첨자', run(c => c.toggleSubscript()), e => e.isActive('subscript'))], 1],
    ['정렬과 목록', [align('justify', '양쪽 맞춤 (Ctrl+J)'), align('left', '왼쪽 맞춤 (Ctrl+L)'), align('center', '가운데 맞춤 (Ctrl+E)'), align('right', '오른쪽 맞춤 (Ctrl+R)'), btn('ul', '글머리표 목록', run(c => c.toggleBulletList()), e => e.isActive('bulletList')), btn('ol', '번호 목록', run(c => c.toggleOrderedList()), e => e.isActive('orderedList')), btn('out', '내어쓰기 (Shift+Tab)', run(c => c.indent(-1))), btn('in', '들여쓰기 (Tab)', run(c => c.indent(1))), lh], 1],
    ['넣기와 메모', [btn('그림 상자', '커서가 있는 자리에 그림 상자 넣기', app.picture), btn('넣기', '표, 장면 구분, 쪽 나누기, 특수 문자', inserts), btn('메모', '선택한 글에 나만 보는 메모 붙이기', memo, e => e.isActive('memo'))], 1],
    ['서식과 되돌리기', [brushBtn, btn('서식 지우기', '서식 지우기 (Ctrl+Space)', () => clearFormat(ed())), btn('undo', '되돌리기 (Ctrl+Z)', run(c => c.undo())), btn('redo', '다시 실행 (Ctrl+Y)', run(c => c.redo()))], 1],
    [null, app.paneButtons.map(([t, tip, fn, on]) => btn(t, tip, fn, on))],
  ];
  const bar = groups.map(([name, kids, edit]) => { const g = el('div', { className: 'group' }, ...kids); if (name) g.dataset.name = name; if (edit) g.dataset.edit = ''; if (kids.some(k => k.textContent === '글 도우미')) g.dataset.pane = ''; return g; });

  /* 글을 선택하면 바로 옆에 뜨는 도구. 표 안에서는 표 도구가 뜹니다. */
  const bubble = el('div', { id: 'bubble', role: 'toolbar', ariaLabel: '선택한 글 도구', hidden: true }), t = (n, tip, f) => btn(n, tip, () => { f(ed().chain().focus()).run(); });
  const textKit = [btn('가', '굵게', run(c => c.toggleBold()), e => e.isActive('bold'), 'b'), btn('가', '기울임', run(c => c.toggleItalic()), e => e.isActive('italic'), 'i'), btn('가', '밑줄', run(c => c.toggleUnderline()), e => e.isActive('underline'), 'u'), inkBtn(), markBtn(), btn('메모', '메모 붙이기', memo), btn('오류 고치기', 'AI가 맞춤법과 비문을 고칩니다', () => app.quick('오류 고치기')), btn('다듬기', 'AI가 문장을 다듬습니다', () => app.quick('문장 다듬기'))];
  const tableKit = [t('행 추가', '아래에 행 추가', c => c.addRowAfter()), t('열 추가', '오른쪽에 열 추가', c => c.addColumnAfter()), t('행 삭제', '이 행 삭제', c => c.deleteRow()), t('열 삭제', '이 열 삭제', c => c.deleteColumn()), t('칸 합치기', '선택한 칸을 합치거나 나누기', c => c.mergeOrSplit()), t('제목 줄', '첫 행을 제목으로', c => c.toggleHeaderRow()), t('표 삭제', '표 삭제', c => c.deleteTable())];
  document.body.append(bubble); let held = false;
  document.addEventListener('mousedown', e => { if (!bubble.contains(e.target) && !pop.contains(e.target)) { held = true; bubble.hidden = true; } }); document.addEventListener('mouseup', () => { held = false; setTimeout(place); });
  function place() {
    const e = ed(); if (!e || e.isDestroyed || held || !app.writing() || !e.view.hasFocus() || e.view.composing) { if (!pop.matches(':popover-open')) bubble.hidden = true; return; }
    const { empty, from, to, node } = e.state.selection, table = e.isActive('table'), cells = e.state.selection.$anchorCell; if (node || (empty && !table)) return void (bubble.hidden = true);
    const kit = table && (empty || cells) ? tableKit : textKit; if (bubble.firstChild !== kit[0]) bubble.replaceChildren(...kit);
    let a; if (kit === tableKit) { let n = e.view.domAtPos(from).node; a = (n.nodeType === 3 ? n.parentElement : n).closest('table')?.getBoundingClientRect(); } else { const x = e.view.coordsAtPos(from), y = e.view.coordsAtPos(to); a = { left: Math.min(x.left, y.left), top: x.top, bottom: y.bottom }; }
    const d = app.desk().getBoundingClientRect(); if (!a || a.bottom < d.top || a.top > d.bottom) return void (bubble.hidden = true);
    if (app.phone()) { bubble.hidden = false; const h = bubble.getBoundingClientRect(); bubble.style.left = Math.max(6, (innerWidth - h.width) / 2) + 'px'; bubble.style.top = d.bottom - h.height - 6 + 'px'; return; }
    bubble.hidden = false; const b = bubble.getBoundingClientRect(), up = a.top - b.height - 8; bubble.style.left = Math.max(6, Math.min(innerWidth - b.width - 6, a.left)) + 'px'; bubble.style.top = (up > d.top ? up : Math.min(a.bottom + 8, innerHeight - b.height - 6)) + 'px';
  }
  app.desk().addEventListener('scroll', () => place(), { passive: true });

  /* 빈 줄에서 "/"를 치면 넣을 것을 고르는 메뉴 */
  const slash = el('div', { id: 'slash', className: 'menu', role: 'listbox', ariaLabel: '넣을 것 고르기', hidden: true }); document.body.append(slash); let hits = [], pick = 0, muted = null;
  const wipe = () => { const { $from } = ed().state.selection; ed().chain().focus().deleteRange({ from: $from.start(), to: $from.end() }).run(); };
  const ITEMS = [['제목', '큰 제목', run(c => c.setHeading({ level: 2 }))], ['소제목', '작은 제목', run(c => c.setHeading({ level: 3 }))], ['인용', '들여 쓴 인용문', run(c => c.setBlockquote())], ['목록', '글머리표 목록', run(c => c.toggleBulletList())], ['번호 목록', '1. 2. 3.', run(c => c.toggleOrderedList())], ['표', '3행 3열', addTable], ['장면 구분', '가운데 ＊', run(c => c.setHorizontalRule())], ['쪽 나누기', '여기서 새 쪽', () => splitPage(ed())], ['그림 상자', '이 자리에 그림', app.picture], ['음악', '이 쪽의 음악', () => app.openTab('song')], ['이어 쓰기', 'AI가 앞글을 잇기', () => app.quick('이어 쓰기')]];
  const choose = i => { const h = hits[i]; closeSlash(); wipe(); h[2](); }, closeSlash = () => { slash.hidden = true; hits = []; };
  function look() {
    const e = ed(); if (!e || !app.writing() || !e.view.hasFocus()) return closeSlash(); const { $from, empty } = e.state.selection, s = $from.parent.textContent;
    if (!empty || $from.parent.type.name !== 'paragraph' || !/^\/\S{0,6}$/.test(s) || $from.parentOffset !== s.length) { muted = null; return closeSlash(); } if (muted === $from.start()) return;
    hits = ITEMS.filter(i => (i[0] + i[1]).replace(/ /g, '').includes(s.slice(1))).sort((a, b) => b[0].replace(/ /g, '').startsWith(s.slice(1)) - a[0].replace(/ /g, '').startsWith(s.slice(1))); if (!hits.length) return closeSlash(); pick = Math.min(pick, hits.length - 1);
    slash.replaceChildren(...hits.map((h, i) => { const b = el('button', { onclick: () => choose(i), onmousedown: x => x.preventDefault() }, el('b', { textContent: h[0] }), el('span', { textContent: h[1] })); b.setAttribute('role', 'option'); b.setAttribute('aria-selected', i === pick); return b; }));
    slash.hidden = false; const c = e.view.coordsAtPos($from.pos), b = slash.getBoundingClientRect(); slash.style.left = Math.min(innerWidth - b.width - 6, c.left) + 'px'; slash.style.top = (c.bottom + b.height + 8 > innerHeight ? Math.max(6, c.top - b.height - 4) : c.bottom + 4) + 'px'; slash.children[pick]?.scrollIntoView({ block: 'nearest' });
  }
  const onKey = (_, e) => { if (slash.hidden || e.isComposing) return false; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { pick = (pick + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length; look(); return true; } if (e.key === 'Enter' || e.key === 'Tab') { choose(pick); pick = 0; return true; } if (e.key === 'Escape') { muted = ed().state.selection.$from.start(); closeSlash(); return true; } return false; };
  let raf; function sync() { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const e = ed(); if (!e || e.isDestroyed) return; state.forEach(f => f()); place(); look(); }); }
  dye(); return { bar, names: groups.map(g => g[0]).filter(Boolean), sync, onKey };
}
