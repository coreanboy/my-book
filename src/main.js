import '@fontsource/gowun-batang/400.css';
import '@fontsource/gowun-batang/700.css';
import '@fontsource/gowun-dodum/400.css';
import './style.css';
import './page.css';
import './reader.css';
import { diffArrays } from 'diff';
import { allBooks, getBook, putBook, removeBook, getAssets, putAssets, sweep, getVersions, allVersions, putVersion } from './store.js';
import { measure } from './manuscript.js';
import { cleanKey, keyProblem, keyQr, readKeyPhoto } from './key.js';
import { MODELS, IMAGE_MODELS, editBlocks, writeNew, testKey } from './ai.js';
import { makeEditor, emptyDoc, appendPage, targetBlocks, pageStart, textAt, focusStart, TextSelection, hooks, toPx, toPt } from './editor.js';
import { paint, cleanStrokes, GENRES } from './sketch.js';
import { readMood, cleanScore, scoreFor } from './music.js';
import { makeStudio, mp3Of, urlOf, toggleSong, stopSong } from './studio.js';
import { mountReader } from './reader.js';
import { flatten, webBook, epub, printHtml, printBook, coverPng, pngOf, download, fileName, isApple, onReady } from './export.js';
import { paginate, unflow } from './paginate.js';
import { makeTools, FONTS } from './tools.js';
import { LAYOUTS, COVER, TOC, END, year, coverHtml, tocPages, endHtml, chapterText } from './matter.js';
import { canFolder, folderState, loadFolder, reopenFolder, pickFolder, dropFolder, writeFolder } from './folder.js';
import { toDocx, fromDocx } from './docx.js';
import { sample } from './sample.js';

const $ = s => document.querySelector(s);
const uid = () => crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

/* ── 설정 ── */
const THEMES = {
  옥색: { desk: '#c5d8d3', paper: '#fcfdfc', accent: '#1f4e79' },
  쪽빛: { desk: '#22344a', paper: '#eef2f5', accent: '#f0c75e' },
  치자: { desk: '#efd27a', paper: '#fffef8', accent: '#6b2d3c' },
  연분홍: { desk: '#e9ccd1', paper: '#fffdfd', accent: '#4d3b66' },
  먹: { desk: '#2b2d2f', paper: '#3a3d40', accent: '#9fc9bd' },
};
// 바탕화면 색. 이름, 바탕, 종이, 강조색
const LOOKS = {
  밝은: { 옥색: THEMES.옥색, 흰빛: { desk: '#eceeee', paper: '#ffffff', accent: '#1f4e79' }, 하늘: { desk: '#c9dcec', paper: '#fcfdfe', accent: '#234a7c' }, 연분홍: THEMES.연분홍, 치자: THEMES.치자, 연두: { desk: '#d3dfb8', paper: '#fdfef9', accent: '#3d5a1f' }, 보라: { desk: '#d9d2e8', paper: '#fefdff', accent: '#4b3a80' }, 모래: { desk: '#ddd3c2', paper: '#fefdfa', accent: '#5a3f24' } },
  어두운: { 먹: THEMES.먹, 깊은밤: { desk: '#17191c', paper: '#24272b', accent: '#8fb8e8' }, 쪽빛: THEMES.쪽빛, 솔숲: { desk: '#1f3329', paper: '#eff4f0', accent: '#e8c465' }, 포도: { desk: '#33253f', paper: '#f4f0f7', accent: '#e7b0c8' }, 밤색: { desk: '#3a2a22', paper: '#f7f2ea', accent: '#e9b877' } },
};
const DEFAULTS = { ...THEMES.옥색, tools: 'top', tocSide: 'left', font: '고운바탕', size: 17, leading: 1.9, toc: true, ai: true, model: MODELS[0][0], imageModel: IMAGE_MODELS[0][0], key: '', tab: 'write', auto: false, day: THEMES.옥색, night: THEMES.먹, flow: true, hide: [], zoom: 100, brk: 'char', smart: true, spell: false };
let cfg = { ...DEFAULTS };
try { cfg = { ...cfg, ...JSON.parse(localStorage.getItem('my-book:settings') || '{}') }; } catch { /* 기본값 사용 */ }
if (!MODELS.some(m => m[0] === cfg.model)) cfg.model = MODELS[0][0];
if (!IMAGE_MODELS.some(m => m[0] === cfg.imageModel)) cfg.imageModel = IMAGE_MODELS[0][0];

const darkPaper = () => lum(cfg.paper) < .2;
const lum = hex => { const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const inkOn = hex => lum(hex) > .2 ? '#17211f' : '#f1f4f3';
// 휴대폰에서는 아래 단추로 창을 하나씩 엽니다. 글, 차례, AI가 서로 겹치지 않습니다.
const small = matchMedia('(max-width:760px), (pointer:coarse) and (max-height:520px)'), phone = () => small.matches; let sheet = null;
const aiOn = () => phone() ? sheet === 'ai' : cfg.ai;
const safari = /AppleWebKit/.test(navigator.userAgent) && !/Chrom(e|ium)\//.test(navigator.userAgent);
const nightMq = matchMedia('(prefers-color-scheme:dark)'); nightMq.addEventListener('change', () => cfg.auto && setCfg({}));
function setCfg(patch) {
  if (phone()) { patch = { ...patch }; for (const k of ['ai', 'toc']) if (k in patch) { if (patch[k]) sheet = k; else if (sheet === k) sheet = null; delete patch[k]; } }
  Object.assign(cfg, patch); if (cfg.auto && patch.auto !== false) Object.assign(cfg, nightMq.matches ? cfg.night : cfg.day);
  localStorage.setItem('my-book:settings', JSON.stringify(cfg));
  const r = document.documentElement.style;
  r.setProperty('--desk', cfg.desk); r.setProperty('--paper', cfg.paper); r.setProperty('--accent', cfg.accent);
  r.setProperty('--ui-ink', inkOn(cfg.desk)); r.setProperty('--ink', inkOn(cfg.paper)); r.setProperty('--on-accent', inkOn(cfg.accent));
  r.setProperty('--lift', lum(cfg.desk) > .2 ? '#fff' : '#8b9a9a');
  r.setProperty('--font', FONTS[cfg.font] || FONTS.고운바탕); r.setProperty('--size', cfg.size + 'px'); r.setProperty('--leading', cfg.leading); r.setProperty('--break', cfg.brk === 'word' ? 'keep-all' : 'normal');
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', cfg.desk);
  document.documentElement.style.colorScheme = lum(cfg.desk) > .2 ? 'light' : 'dark';
  Object.assign($('#app').dataset, { phone: phone() ? 'on' : 'off', land: innerWidth > innerHeight ? 'on' : 'off', tools: phone() ? 'top' : cfg.tools, toc: (phone() ? sheet === 'toc' : cfg.toc) ? cfg.tocSide : 'off', ai: aiOn() ? 'on' : 'off', side: cfg.tocSide, tab: cfg.tab, plate: darkPaper() ? 'on' : 'off', view });
  document.querySelectorAll('#tools .group[data-name]').forEach(g => g.hidden = cfg.hide.includes(g.dataset.name));
  drawTabbar(); fitZoom(); if (book) { drawCount(); syncTools(); syncPane(); }
  if ('key' in patch) document.querySelectorAll('#editor [data-box]').forEach(d => d.redraw?.());
}

function drawTabbar() {
  const on = !sheet ? '' : sheet === 'toc' ? 'toc' : cfg.tab, v = view === 'chapter';
  $('#tabbar').replaceChildren(...[['원고', ''], ['차례', 'toc'], [v ? '글 AI' : '꾸미기', 'write'], ['그림', 'draw'], ...(v ? [['음악', 'song']] : [])].filter(t => !(view === 'toc' && t[1] === 'draw')).map(([t, k]) => { const b = el('button', { textContent: t, onclick: () => { document.activeElement?.blur(); if (!k || k === on) { sheet = null; setCfg({}); } else setCfg(k === 'toc' ? { toc: true } : { ai: true, tab: k }); } }); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', k === on); return b; }));
}
small.addEventListener('change', () => { sheet = null; setCfg({}); if (editor && !editor.isDestroyed) document.querySelectorAll('#editor [data-box]').forEach(d => d.redraw?.()); });
addEventListener('resize', () => { $('#app').dataset.land = innerWidth > innerHeight ? 'on' : 'off'; });
// 화면 자판이 올라오면 앱을 남은 높이에 맞춰, 쓰는 줄과 도구가 자판에 가리지 않게 합니다.
{ const vv = window.visualViewport, fit = () => { const r = document.documentElement.style, typing = document.activeElement?.matches('input:not([type=range]),textarea,[contenteditable=true]'), kb = phone() && !!typing && innerHeight - vv.height * vv.scale > 120; r.setProperty('--vh', vv.height + 'px'); r.setProperty('--vt', vv.offsetTop + 'px'); $('#app').dataset.kb = kb ? 'on' : 'off'; };
  if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); for (const e of ['resize', 'focusin', 'focusout']) addEventListener(e, () => setTimeout(fit)); fit(); }
  if (isApple) document.querySelector('meta[name=viewport]').content += ', maximum-scale=1'; }

/* ── PC 폴더 자동 저장 ── */
let folderTimer;
function drawFolder(say) { const f = folderState(), b = $('#folder'); b.hidden = !canFolder(); b.textContent = say || (!f ? 'PC 폴더에도 자동 저장하기' : f.open ? `‘${f.name}’ 폴더에도 저장됨` : `‘${f.name}’ 폴더 저장 다시 켜기`); b.title = f ? '누르면 폴더를 바꾸거나 끕니다' : '책과 그림을 고른 폴더에 저절로 넣습니다'; }
async function chooseFolder() { try { await pickFolder(); await toFolder(true); toast(`이제 ‘${folderState().name}’ 폴더에 책과 그림이 저절로 저장됩니다.`); } catch (e) { if (e.name !== 'AbortError') toast('이 폴더에는 저장할 수 없습니다. 문서 폴더 안에 새 폴더를 만들어 골라 보세요.'); } drawFolder(); }
$('#folder').onclick = async () => { const f = folderState(); if (!f) return chooseFolder(); if (!f.open) { if (await reopenFolder()) await toFolder(true); return drawFolder(); }
  show('PC 폴더 자동 저장', el('p', { textContent: `글을 쓰면 ‘${f.name}’ 폴더 안의 책 폴더에 책 파일(책.mybook), 글(원고.txt), 그림(PNG)이 저절로 저장됩니다.` }), el('div', { className: 'row' }, el('button', { className: 'main', textContent: '지금 저장', onclick: async () => { dlg.close(); await toFolder(true); } }), el('button', { textContent: '다른 폴더 고르기', onclick: () => { dlg.close(); chooseFolder(); } }), el('button', { textContent: '자동 저장 끄기', onclick: async () => { await dropFolder(); dlg.close(); drawFolder(); } }))); };
async function toFolder(now) {
  clearTimeout(folderTimer); if (!folderState()?.open || !book) return; if (!now) return void (folderTimer = setTimeout(() => toFolder(true), 3000)); sync(); const b = book, was = b.dir;
  try { await writeFolder(b, bookFile(), b.chapters.map(c => `${c.title}\n\n${chapterText(c)}`).join('\n\n\n'), picsInBook().map(id => [id, assets.get(id)])); if (b.dir !== was && b === book) changed(); drawFolder(); } catch (e) { console.warn(e); drawFolder('폴더에 저장하지 못했습니다. 눌러서 확인하세요'); }
}
addEventListener('pointerdown', async function ask() { const f = folderState(); if (!f) return; removeEventListener('pointerdown', ask); if (!f.open && await reopenFolder()) toFolder(true); drawFolder(); });

/* ── 이전 버전 ── */
let keptAt = 0;
function keepVersion(label = '자동 저장', force) { if (!book.rev || (!force && Date.now() - keptAt < 6e5)) return; keptAt = Date.now(); sync(); return putVersion(book, label).catch(() => {}); }
async function versions() {
  sync(); const list = await getVersions(book.id), sheets = b => (b.chapters.reduce((n, c) => n + measure(c.doc).lines, 0) / 10).toFixed(1);
  show('이전 버전', el('p', { textContent: '글을 쓰는 동안 10분마다, 그리고 크게 바꾸기 직전에 저절로 남깁니다. 최근 40개를 보관합니다.' }), el('button', { textContent: '지금 상태 남기기', onclick: async () => { await save(); await keepVersion('직접 남김', true); versions(); } }),
    el('ul', { className: 'books' }, ...list.map(v => el('li', {}, el('span', { className: 'grow' }, el('b', { textContent: new Date(v.at).toLocaleString('ko', { dateStyle: 'medium', timeStyle: 'short' }) }), el('span', { textContent: `${v.label}, 원고지 ${sheets(v.data)}매, ${v.data.chapters.length}장` })), el('button', { textContent: '이 버전으로', onclick: async () => { await save(); await keepVersion('되돌리기 직전', true); const { rev, id } = book; dlg.close(); await openBook({ ...structuredClone(v.data), id, rev }); changed(); toast('이전 버전으로 되돌렸습니다. 되돌리기 직전의 글도 이전 버전에 남아 있습니다.'); } })))), list.length ? '' : el('p', { textContent: '아직 남긴 버전이 없습니다.' }));
}

/* ── 책 ── */
let view = 'chapter', book, chapter, editor, saveTimer, dirty = false, saving = null, assets = new Map(), typed = false, typedTimer;
const spots = [];
const log = what => { (book.log ||= []).push({ at: new Date().toISOString(), chapter: chapter.title, what }); changed(); };
// 글을 칠 때마다 전체를 다시 세지 않도록, 잠깐 멈춘 뒤에 한 번만 정리합니다.
function sync() { if (typed && editor && !editor.isDestroyed) { chapter.doc = editor.getJSON(); counts.delete(chapter); typed = false; } }
function settle(all) {
  clearTimeout(typedTimer); if (!editor || editor.isDestroyed) return; if (editor.view.composing) return void (typedTimer = setTimeout(settle, 200));
  if (cfg.flow) paginate(editor, { titleH: titleHeight(), from: all === true ? null : dirtyPage, to: dirtyEnd }); dirtyPage = null; dirtyEnd = 0;
  sync(); drawCount(); syncPane();
}
const newBook = () => ({ id: uid(), rev: 0, title: '', author: '', memo: '', goal: 0, url: '', log: [], chapters: [{ id: uid(), title: '', doc: emptyDoc() }] });
let dirtyPage = null, dirtyEnd = 0, titleBox;
// 장 제목이 차지하는 높이. 첫 쪽의 본문은 그 아래에서 시작합니다.
function titleHeight() {
  if (!titleBox) { titleBox = el('div', { className: 'measure' }, el('section', { className: 'page' }, el('h1'))); document.body.append(titleBox); }
  const h = titleBox.querySelector('h1'); h.textContent = chapter.title || ''; const v = Math.ceil(h.getBoundingClientRect().height); $('#paper').style.setProperty('--title-h', v + 'px'); return v;
}

function changed() {
  dirty = true; $('#saved').textContent = '저장하는 중';
  clearTimeout(saveTimer); saveTimer = setTimeout(save, 500);
}
async function save() {
  clearTimeout(saveTimer);
  if (saving) await saving;
  if (!dirty) return;
  keepVersion();
  sync(); dirty = false;
  saving = (async () => {
    try {
      if (await putBook(book) === 'conflict') {
        book.id = uid(); book.rev = 0; book.title += ' (다른 창의 사본)';
        await putBook(book); await putAssets(book.id, assets); localStorage.setItem('my-book:current', book.id); $('#bookTitle').value = book.title;
        toast('다른 창에서 이 책을 고쳤습니다. 이 창의 내용은 사본으로 따로 저장했습니다.');
      }
      if (!dirty) $('#saved').textContent = isApple ? '이 기기에 저장됨' : '이 컴퓨터에 저장됨'; toFolder();
    } catch {
      dirty = true; $('#saved').textContent = '저장하지 못했습니다. ‘책’ 메뉴에서 파일로 저장하세요.';
    }
  })();
  await saving; saving = null;
}
addEventListener('visibilitychange', () => document.hidden && save().then(() => toFolder(true)));
addEventListener('beforeunload', e => { if (dirty) { save(); e.preventDefault(); } });

async function openBook(b, media) {
  sync(); stopSong(); editor?.destroy(); editor = null;
  if (media) await putAssets(b.id, media);
  assets = media ? new Map(media) : await getAssets(b.id).catch(() => new Map());
  book = b; b.log ||= []; keptAt = 0; view = 'chapter'; localStorage.setItem('my-book:current', b.id);
  jobs.splice(0).forEach(j => j.abort?.abort()); drawJobs();
  studio.stopAll(); $('#bookTitle').value = b.title; $('#memo').value = b.memo; $('#goal').value = b.goal || '';
  counts.clear(); openChapter(b.chapters[0]);
}
function openChapter(c) {
  sync(); if ($('#app').dataset.view !== 'chapter') setView('chapter', true); clearTimeout(typedTimer); chapter = c; editor?.destroy(); $('#editor').textContent = '';
  $('#chapterTitle').value = c.title;
  titleHeight();
  editor = makeEditor($('#editor'), c.doc, { smart: cfg.smart, spell: cfg.spell, props: { handleKeyDown: (v, e) => tools.onKey(v, e) },
    onUpdate: ({ transaction: tr }) => { typed = true; changed(); if (tr.getMeta('paginate')) return; { const k = editor.state.selection.$from.index(0); dirtyPage = Math.min(k, dirtyPage ?? 1e9); dirtyEnd = Math.max(k, dirtyEnd); } clearTimeout(typedTimer); typedTimer = setTimeout(settle, 140); },
    onSelectionUpdate: () => { clearTimeout(paneTimer); paneTimer = setTimeout(syncPane, 200); },
    onTransaction: ({ transaction: tr }) => {
      if (tr.docChanged) for (const j of jobs) if (j.chapter === c) {
        for (const r of j.items) { r.from = tr.mapping.map(r.from, 1); r.to = Math.max(r.from, tr.mapping.map(r.to, -1)); }
        if (j.at != null) j.at = tr.mapping.map(j.at, 1);
      }
      if (tr.docChanged) for (const s of spots) if (s.chapter === c) s.at = tr.mapping.map(s.at, 1);
      if (editor) { syncTools(); drawTarget(); }
    },
  });
  focusStart(editor); $('#desk').scrollTop = 0;
  drawChapters(); drawCount(); syncTools(); drawTitleHint(); drawTarget(); drawJobs(); studio.reset(); lastPage = null; syncPane();
  if (cfg.flow) document.fonts.ready.then(() => { if (chapter === c) settle(true); });
}

/* ── 목차 ── */
let dragged;
function drawChapters() {
  $('#chapters').replaceChildren(...book.chapters.map((c, i) => {
    const li = el('li', { draggable: true, className: c === chapter && view === 'chapter' ? 'on' : '' });
    const go = el('button', { className: 'go', textContent: c.title || `제목 없는 ${i + 1}장`, title: 'Alt+↑, Alt+↓로 순서를 바꿉니다', onclick: () => { if (phone()) setCfg({ toc: false }); if (c !== chapter) openChapter(c); else if (view !== 'chapter') { setView('chapter'); if (!phone()) editor.commands.focus(); } } });
    if (c === chapter && view === 'chapter') go.setAttribute('aria-current', 'true');
    go.onkeydown = e => { if (e.altKey && /Arrow(Up|Down)/.test(e.key)) { e.preventDefault(); move(i, i + (e.key === 'ArrowUp' ? -1 : 1)); $('#chapters').children[book.chapters.indexOf(c)].firstChild.focus(); } };
    const del = el('button', { className: 'del', textContent: '삭제', ariaLabel: `${go.textContent} 삭제`, onclick: () => dropChapter(c) });
    li.append(go, del);
    li.ondragstart = () => dragged = i;
    li.ondragover = e => e.preventDefault();
    li.ondrop = e => { e.preventDefault(); if (dragged != null) move(dragged, i); dragged = null; };
    return li;
  }));
  const part = (k, name) => el('button', { className: 'part' + (view === k ? ' on' : '') + (book[k] ? '' : ' none'), textContent: book[k] ? name : `${name} 추가`, onclick: () => addPart(k) });
  $('#front').replaceChildren(part('cover', '표지'), part('toc', '차례')); $('#back').replaceChildren(part('end', '마지막 장'));
}
function move(a, b) {
  if (b < 0 || b >= book.chapters.length || a === b) return;
  book.chapters.splice(b, 0, ...book.chapters.splice(a, 1)); changed(); drawChapters(); drawCount();
}
function dropChapter(c) {
  sync();
  const b = book, i = b.chapters.indexOf(c);
  b.chapters.splice(i, 1);
  if (!b.chapters.length) b.chapters.push({ id: uid(), title: '', doc: emptyDoc() });
  changed(); if (c === chapter) { typed = false; openChapter(b.chapters[Math.min(i, b.chapters.length - 1)]); } else { drawChapters(); drawCount(); }
  toast(`‘${c.title || '제목 없는 장'}’을 삭제했습니다.`, '되돌리기', () => { if (b !== book) return; b.chapters.splice(i, 0, c); changed(); openChapter(c); });
}
$('#addChapter').onclick = () => { const c = { id: uid(), title: '', doc: emptyDoc() }; book.chapters.push(c); changed(); if (phone()) setCfg({ toc: false }); openChapter(c); $('#chapterTitle').focus(); };
$('#chapterTitle').oninput = e => { if (e.target.value.includes('\n')) e.target.value = e.target.value.replace(/\n/g, ' '); chapter.title = e.target.value; titleHeight(); drawTitleHint(); drawTarget(); clearTimeout(typedTimer); dirtyPage = 0; typedTimer = setTimeout(settle, 140); changed(); drawChapters(); };
$('#chapterTitle').onkeydown = e => { if ((e.key === 'Enter' || (e.key === 'ArrowDown' && e.target.selectionStart === e.target.value.length)) && !e.isComposing) { e.preventDefault(); focusStart(editor); } };
$('#bookTitle').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('#chapterTitle').focus(); } };
$('#bookTitle').oninput = e => { book.title = e.target.value; changed(); if (view !== 'chapter') drawMatter(); };
$('#memo').oninput = e => { book.memo = e.target.value; changed(); };
$('#goal').oninput = e => { book.goal = Math.max(0, +e.target.value || 0); changed(); drawCount(); };
// 제목 칸에 본문을 길게 쓴 경우: AI가 읽지 못하고 쪽에도 맞춰지지 않으니 본문으로 옮깁니다.
const longTitle = () => chapter.title.length > 45;
function titleToBody(quiet) {
  const c = chapter, t = c.title, { state } = editor; if (!t.trim()) return;
  $('#chapterTitle').value = c.title = ''; titleHeight(); editor.view.dispatch(state.tr.insert(1, state.schema.nodes.paragraph.create(null, state.schema.text(t)))); const p = editor.state.doc.nodeAt(1 + t.length + 2);
  if (p?.type.name === 'paragraph' && !p.content.size) editor.view.dispatch(editor.state.tr.delete(1 + t.length + 2, 1 + t.length + 2 + p.nodeSize));
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 2 + t.length))); if (!quiet) editor.view.focus(); changed(); drawChapters(); drawTitleHint(); settle(true); toast('제목 칸에 쓴 글을 본문으로 옮겼습니다.');
}
function drawTitleHint() { $('#titleHint').hidden = view !== 'chapter' || !longTitle(); }
$('#titleHint').onclick = () => titleToBody();
$('#addPage').onclick = () => appendPage(editor);

/* ── 원고지 ── */
const counts = new Map();
const countOf = c => { if (!counts.has(c)) counts.set(c, { ...measure(c.doc), pages: c.doc.content.length }); return counts.get(c); };
function drawCount() {
  const me = countOf(chapter), all = book.chapters.map(countOf), lines = all.reduce((n, x) => n + x.lines, 0);
  const sheets = l => (l / 10).toLocaleString('ko', { maximumFractionDigits: 1 });
  $('#count').replaceChildren(el('b', { textContent: `${sheets(me.lines)}매` }), ` 이 장, ${me.chars.toLocaleString('ko')}자`, el('br'), el('b', { textContent: `${sheets(lines)}매` }), ' 책 전체');
  $('#goalBar').hidden = !book.goal; $('#goalBar i').style.width = Math.min(100, book.goal ? lines / 10 / book.goal * 100 : 0) + '%';
  $('#editor').style.setProperty('--first', all.slice(0, book.chapters.indexOf(chapter)).reduce((n, x) => n + x.pages, 0));
  // 지금 쓰는 원고지 한 장: 채운 줄만큼 칸을 칠합니다.
  const g = $('#grid').getContext('2d'), W = 440, H = 230, w = W / 20, h = H / 10, fill = me.lines ? (me.lines - 1) % 10 + 1 : 0;
  g.clearRect(0, 0, W, H); g.fillStyle = cfg.paper; g.fillRect(0, 0, W, H);
  g.fillStyle = cfg.accent; g.globalAlpha = .8;
  for (let y = 0; y < fill; y++) for (let x = 0; x < 20; x++) g.fillRect(x * w + 4, y * h + 6, w - 8, h - 10);
  g.globalAlpha = 1; g.strokeStyle = '#c4574e'; g.lineWidth = 1.5; g.beginPath();
  for (let y = 0; y <= 10; y++) { const yy = Math.min(H - 1, Math.max(1, y * h)); g.moveTo(0, yy); g.lineTo(W, yy); }
  for (let x = 0; x <= 20; x++) { const xx = Math.min(W - 1, Math.max(1, x * w)); g.moveTo(xx, 0); g.lineTo(xx, H); }
  g.stroke();
}

/* ── 도구 막대 ── */
const pane = (t, k, tip) => [t, tip, () => setCfg(cfg.ai && cfg.tab === k ? { ai: false } : { ai: true, tab: k }), () => cfg.ai && cfg.tab === k];
const tools = makeTools({
  phone,
  editor: () => editor, cfg: () => cfg, toast: (...a) => toast(...a), desk: () => $('#desk'), writing: () => view === 'chapter' && !$('#app').inert && !$('#dlg').open, openTab: k => setCfg({ ai: true, tab: k }),
  picture: () => putBox(), quick: name => { const q = QUICK.find(x => x[0] === name); setCfg({ ai: true, tab: 'write' }); ask(q[1], q[2], q[0]); },
  fileButtons: [['책', '책 열기, 새 책, 파일로 저장, 이전 버전', () => bookMenu()], ['설정', '색, 도구 위치, 글꼴, AI 키', () => settings()], ['읽기', '책처럼 넘기며 음악과 함께 읽기', () => read()], ['내보내기', '워드, PDF, 전자책, 웹 책으로 내보내기', () => exportMenu()]],
  viewButtons: [['화면 색', '다크 모드와 바탕색 고르기', () => looks()], ['흐름', '책 전체의 분위기, 그림, 음악을 한눈에 보기', () => flowMap()], ['찾기', '책 전체에서 찾아 바꾸기 (Ctrl+F)', () => finder()]],
  paneButtons: [['목차', '목차 보이기 또는 숨기기', () => setCfg({ toc: !cfg.toc }), () => cfg.toc], pane('글 도우미', 'write', 'AI 글쓰기'), pane('그림', 'draw', '이 쪽에 그림 넣기'), pane('음악', 'song', '이 쪽에 음악 넣기')],
});
{
  const grip = el('span', { id: 'grip', title: '끌어서 화면의 위, 아래, 왼쪽, 오른쪽으로 옮깁니다' }); $('#tools').append(grip, ...tools.bar);
  const edge = e => { const d = { left: e.clientX / innerWidth, right: 1 - e.clientX / innerWidth, top: e.clientY / innerHeight, bottom: 1 - e.clientY / innerHeight }; return Object.keys(d).sort((a, b) => d[a] - d[b])[0]; };
  grip.onpointerdown = e => { e.preventDefault(); grip.setPointerCapture(e.pointerId); $('#app').dataset.moving = cfg.tools; };
  grip.onpointermove = e => { if (grip.hasPointerCapture(e.pointerId)) $('#app').dataset.moving = edge(e); };
  grip.onpointerup = e => { setCfg({ tools: edge(e) }); };
  grip.onlostpointercapture = () => { delete $('#app').dataset.moving; };
}
function syncTools() { if (!editor || editor.isDestroyed) return; tools.sync(); drawWhere(); }

/* ── 아래쪽 상태 줄 ── */
function drawWhere() {
  if (view !== 'chapter') { $('#where').textContent = { cover: '표지', toc: '차례', end: '마지막 장' }[view]; $('#picked').textContent = ''; return; }
  const all = book.chapters.reduce((n, c) => n + (c === chapter ? editor.state.doc.childCount : c.doc.content.length), 0), first = book.chapters.slice(0, book.chapters.indexOf(chapter)).reduce((n, c) => n + c.doc.content.length, 0), { from, to, $from } = editor.state.selection;
  $('#where').textContent = `${first + $from.index(0) + 1}쪽 / 모두 ${all}쪽`; $('#picked').textContent = from === to || editor.state.selection.node ? '' : `${[...editor.state.doc.textBetween(from, to)].length.toLocaleString('ko')}자 선택`;
}
// 쪽 너비는 늘 620px로 두고 배율만 바꿉니다. 창이 좁아도 줄바꿈이 책과 같습니다.
// 휴대폰에서는 쪽의 빈 여백을 화면 밖으로 내보내 글자를 더 크게 보여 줍니다.
function fitZoom() {
  const wide = $('#desk').clientWidth; if (!wide) return; const room = (wide - 24) / 620, z = phone() ? Math.min(1, view === 'chapter' ? wide / 508 : room) : Math.max(.35, Math.min(cfg.zoom / 100, room)), scale = phone() || safari;
  for (const e of [$('#paper'), $('#matter')]) { const s = e.style; s.zoom = scale ? '' : z; s.transform = scale && z !== 1 ? `scale(${z})` : ''; s.marginInline = scale ? (z - 1) * 310 + 'px' : ''; s.marginBottom = scale ? (z - 1) * e.offsetHeight + 'px' : ''; } $('#zoom').value = cfg.zoom; $('#zoomFit').textContent = Math.round(z * 100) + '%'; }
$('#zoom').oninput = e => setCfg({ zoom: +e.target.value }); $('#zoomFit').onclick = () => setCfg({ zoom: 100 }); { const watch = new ResizeObserver(() => fitZoom()); ['#desk', '#paper', '#matter'].forEach(s => watch.observe($(s))); }

/* ── AI ── */
const jobs = [];
const QUICK = [
  ['이어 쓰기', 'write', '앞글에 자연스럽게 이어지는 내용을 두세 문단 써 주세요.'],
  ['오류 고치기', 'edit', '맞춤법, 띄어쓰기, 문장 부호, 비문만 고쳐 주세요. 표현과 내용은 바꾸지 마세요. 일부러 쓴 사투리와 말투는 그대로 두세요.'],
  ['문장 다듬기', 'edit', '뜻을 지키면서 문장을 더 자연스럽고 읽기 좋게 다듬어 주세요.'],
  ['짧게', 'edit', '핵심을 지키면서 각 문단을 절반쯤으로 줄여 주세요.'],
  ['자세히', 'edit', '묘사와 감각을 더해 각 문단을 더 풍부하게 써 주세요.'],
];
$('#quick').append(...QUICK.map(([t, mode, cmd]) => el('button', { textContent: t, onclick: () => ask(mode, cmd, t) })));
$('#ask').onsubmit = e => {
  e.preventDefault(); const cmd = $('#cmd').value.trim();
  if (!cmd) return $('#cmd').focus();
  if (ask(e.submitter?.value || 'edit', cmd, cmd)) $('#cmd').value = '';
};
// AI가 읽을 쪽을 고릅니다. 커서가 있는 쪽이 화면에 없으면 지금 보고 있는 쪽을, 그 쪽이 비었으면 글이 있는 가장 가까운 쪽을 읽습니다.
function readPage() {
  const { doc, selection } = editor.state, has = i => doc.child(i).textContent.trim(), caret = selection.$from.index(0); if (!selection.empty && !selection.node) return { at: caret, from: caret };
  const d = $('#desk').getBoundingClientRect(), seen = [...$('#editor').querySelectorAll('.page')].map(e => { const r = e.getBoundingClientRect(); return Math.min(r.bottom, d.bottom) - Math.max(r.top, d.top); }); let at = caret;
  if (view === 'chapter' && (seen[caret] ?? 0) <= 40) { const m = Math.max(...seen); if (m > 40) at = seen.indexOf(m); }
  let from = at; if (!has(at)) for (let k = 1; k < doc.childCount; k++) { if (at - k >= 0 && has(at - k)) { from = at - k; break; } if (at + k < doc.childCount && has(at + k)) { from = at + k; break; } }
  return { at, from, caret };
}
const target = () => { const r = readPage(); return { ...r, ...targetBlocks(editor.state, r.from) }; };
function drawTarget() {
  if (!editor || editor.isDestroyed) return; const { whole, blocks, at, from } = target(), n = blocks.reduce((s, b) => s + b.text.length, 0), head = blocks.map(b => b.text).join(' ').slice(0, 34), box = $('#target');
  if (!n) return void box.replaceChildren(longTitle() ? '글이 제목 칸에 들어 있습니다. AI를 부르면 본문으로 옮겨서 읽습니다.' : chapter.title.trim() ? `본문은 비어 있습니다. ‘새 글 쓰기’를 누르면 장 제목 ‘${chapter.title}’을 읽고 씁니다.` : '이 장은 비어 있습니다. 아래에 쓰고 싶은 내용을 적고 ‘새 글 쓰기’를 눌러 보세요.');
  box.replaceChildren(!whole ? `선택한 ${n}자를 읽습니다.` : from !== at ? `이 쪽은 비어 있어 ${from + 1}번째 쪽의 글 ${n}자를 읽습니다.` : `이 장의 ${from + 1}번째 쪽에서 글 ${n}자를 읽습니다. 일부만 맡기려면 글을 선택하세요.`, el('q', { textContent: head + (n > 34 ? '…' : '') }));
}
let scrollTimer; $('#desk').addEventListener('scroll', () => { clearTimeout(scrollTimer); scrollTimer = setTimeout(() => { if (view === 'chapter' && editor && !editor.isDestroyed) { drawTarget(); syncPane(); } }, 150); }, { passive: true });
function ask(mode, cmd, label) {
  if (!cfg.key) { needKey(() => ask(mode, cmd, label)); return true; }
  if (longTitle() && !editor.state.doc.textContent.trim()) titleToBody(true);
  const st = editor.state, job = { id: uid(), mode, cmd, label, chapter, items: [], state: 'busy' };
  if (mode === 'edit') {
    job.items = target().blocks;
    if (!job.items.length) { toast('이 장에는 고칠 글이 없습니다. 먼저 글을 쓰거나 ‘새 글 쓰기’를 눌러 보세요.'); return false; }
  } else {
    const { $to } = st.selection, r = readPage(); job.at = r.at !== $to.index(0) ? pageStart(st.doc, r.at + 1) - 1 : $to.depth > 1 ? $to.after(2) : $to.pos;
  }
  jobs.unshift(job); runJob(job); return true;
}
async function runJob(job) {
  job.state = 'busy'; job.error = ''; job.abort = new AbortController(); drawJobs();
  const opt = { key: cfg.key, model: cfg.model, signal: job.abort.signal }, ctx = { book: book.title, chapter: job.chapter.title, memo: book.memo };
  try {
    if (job.mode === 'edit') {
      const texts = job.items.map(i => i.text), out = await editBlocks(opt, ctx, job.cmd, texts);
      job.items = job.items.map((it, i) => Object.assign(it, { next: out[i] })).filter(it => it.next !== it.text);
    } else {
      const doc = editor.state.doc, k = book.chapters.indexOf(job.chapter); let before = textAt(doc, 0, job.at).slice(-8000); if (before.trim().length < 400 && k > 0) before = `(앞 장)\n${chapterText(book.chapters[k - 1]).slice(-3000)}\n(이 장)\n${before}`; const after = textAt(doc, Math.min(job.at, doc.content.size), doc.content.size).slice(0, 1500);
      job.paras = await writeNew(opt, ctx, job.cmd, before, after);
    }
    job.state = 'done';
  } catch (e) {
    if (e.name === 'AbortError') { const i = jobs.indexOf(job); if (i >= 0) jobs.splice(i, 1); }
    else { job.state = 'error'; job.error = e.message; }
  }
  drawJobs(); $('#jobs').firstChild?.scrollIntoView({ block: 'nearest' });
}
const parts = it => diffArrays(it.text.split(/(\s+)/), it.next.split(/(\s+)/)).map(d => ({ ...d, value: d.value.join('') }));
function here(job) { if (job.chapter === chapter) return true; if (!book.chapters.includes(job.chapter)) { toast('이 글이 있던 장이 삭제되었습니다.'); return false; } openChapter(job.chapter); return true; }
function applyItems(job, items) {
  if (!here(job)) return;
  const tr = editor.state.tr; let stale = 0;
  for (const it of [...items].sort((a, b) => b.from - a.from)) {
    if (textAt(editor.state.doc, it.from, it.to) !== it.text) { stale++; it.stale = true; continue; }
    // 바뀐 낱말만 갈아 끼워 굵게, 밑줄 같은 서식을 지킵니다.
    let pos = it.from; const steps = [];
    for (const d of parts(it)) { if (d.added) steps.push([pos, pos, d.value]); else { if (d.removed) steps.push([pos, pos + d.value.length, '']); pos += d.value.length; } }
    for (const [f, t, v] of steps.reverse()) v ? tr.insertText(v, f, t) : tr.delete(f, t);
    it.applied = true; log(`AI 제안 반영: ${job.label}`);
  }
  if (tr.docChanged) editor.view.dispatch(tr);
  job.items = job.items.filter(i => !i.applied);
  if (stale) toast('제안을 받은 뒤 원고가 바뀐 문단은 반영하지 않았습니다.');
  if (!job.items.length) jobs.splice(jobs.indexOf(job), 1);
  drawJobs();
}
function applyText(job) {
  if (!here(job)) return;
  const { state, view } = editor, s = state.schema, nodes = job.paras.map(t => s.nodes.paragraph.create(null, s.text(t)));
  const $at = state.doc.resolve(Math.min(job.at, state.doc.content.size)), prev = $at.nodeBefore;
  const from = $at.depth === 1 && prev?.type.name === 'paragraph' && !prev.content.size ? $at.pos - prev.nodeSize : $at.pos;
  if ($at.depth !== 1) { toast('넣을 자리가 없어졌습니다. ‘복사’를 눌러 원하는 곳에 붙여 넣으세요.'); return; }
  view.dispatch(state.tr.replaceWith(from, $at.pos, nodes).scrollIntoView());
  log(`AI가 쓴 글을 넣음: ${job.label}`);
  jobs.splice(jobs.indexOf(job), 1); drawJobs(); editor.commands.focus();
}
function drawJobs() {
  $('#jobs').replaceChildren(...jobs.map(job => {
    const close = () => { job.abort?.abort(); const i = jobs.indexOf(job); if (i >= 0) jobs.splice(i, 1); drawJobs(); };
    const box = el('section', { className: 'job' }, el('h3', { textContent: job.label }));
    const btn = (t, f, c = '') => el('button', { textContent: t, onclick: f, className: c });
    if (job.state === 'busy') box.append(el('p', { className: 'busy', textContent: 'AI가 쓰고 있습니다' }), btn('멈추기', close));
    else if (job.state === 'error') box.append(el('p', { textContent: job.error }), el('div', { className: 'row' }, btn('다시 시도', () => runJob(job)), btn('닫기', close)));
    else if (job.mode === 'write') box.append(el('div', { className: 'draft' }, ...job.paras.map(t => el('p', { textContent: t }))),
      el('div', { className: 'row' }, btn('원고에 넣기', () => applyText(job), 'main'), btn('다시 쓰기', () => runJob(job)), btn('복사', () => navigator.clipboard.writeText(job.paras.join('\n')).then(() => toast('복사했습니다.'))), btn('버리기', close)));
    else if (!job.items.length) box.append(el('p', { textContent: '고칠 곳을 찾지 못했습니다.' }), btn('닫기', close));
    else {
      box.append(el('div', { className: 'row' }, btn(`모두 반영 (${job.items.length})`, () => applyItems(job, job.items), 'main'), btn('모두 버리기', close)));
      for (const it of job.items) box.append(el('div', { className: 'draft' },
        el('p', {}, ...parts(it).map(d => d.added ? el('ins', { textContent: d.value }) : d.removed ? el('del', { textContent: d.value }) : d.value)),
        it.stale ? el('p', { className: 'stale', textContent: '원고가 바뀌어 반영할 수 없습니다.' }) : '',
        el('div', { className: 'row' }, btn('반영', () => applyItems(job, [it])), btn('버리기', () => { job.items = job.items.filter(x => x !== it); job.items.length ? drawJobs() : close(); }))));
    }
    return box;
  }));
}

/* ── 그림과 음악 ── */
let paneTimer, lastPage = null;
function pageInfo() {
  const { at: i, from } = readPage(), doc = editor.state.doc, page = doc.child(i), src = doc.child(from), text = src.textBetween(0, src.content.size, '\n').trim() || chapter.title;
  let carry = null;
  outer: for (const c of book.chapters) { const pages = c === chapter ? editor.getJSON().content : c.doc.content; for (const [k, p] of pages.entries()) { if (c === chapter && k === i) break outer; if (p.attrs?.music) carry = p.attrs.music; } }
  const info = { i, node: page, text, read: readMood(text), music: page.attrs.music, carry: carry === 'stop' ? null : carry };
  info.mood = info.read.name; info.pos = pageStart(doc, i); info.other = from !== i;
  return info;
}
const app = {
  phone, cfg: () => cfg, toast, log: w => log(w), uid, show: (...a) => show(...a), close: () => dlg.close(), asset: id => assets.get(id),
  guard: then => cfg.key ? true : (needKey(then), false),
  context: () => ({ book: book.title, chapter: chapter.title, memo: book.memo }),
  openTab: tab => setCfg({ ai: true, tab }),
  // spot: 작업을 시작한 자리. 결과가 늦게 와도 그 자리에 들어갑니다.
  page() {
    if (view !== 'chapter') { const text = [book.title, book.cover?.subtitle, book.memo, ...book.chapters.map(chapterText)].filter(Boolean).join('\n').slice(0, 4000), read = readMood(text); return { text, read, mood: read.name, music: null, carry: null, spot: { matter: view } }; }
    const p = pageInfo(), { $from } = editor.state.selection; p.spot = { chapter, at: $from.index(0) !== p.i ? p.pos + p.node.nodeSize - 1 : $from.depth > 1 ? $from.before(2) : $from.pos }; spots.push(p.spot); if (spots.length > 30) spots.shift(); return p; },
  // 그림 상자는 이름표로 찾습니다. 그리는 동안 글이 옮겨지거나 다른 장을 열어도 제자리에 들어갑니다.
  around(id) {
    let at = null; editor.state.doc.descendants((n, p) => { if (n.type.name === 'sketch' && n.attrs.box === id) at ??= p; return at == null; }); if (at == null) return null;
    const doc = editor.state.doc, k = book.chapters.indexOf(chapter), before = textAt(doc, 0, at).trim().slice(-900), after = textAt(doc, at + 1, doc.content.size).trim().slice(0, before.length < 200 ? 900 : 400);
    const own = [before, after].filter(Boolean).join('\n'); return { text: own || chapter.title || (k > 0 ? chapterText(book.chapters[k - 1]).slice(-900) : '') || book.memo || book.title, before, after };
  },
  setBox(c, id, attrs) {
    let hit = 0; if (c === chapter && editor && !editor.isDestroyed) { const tr = editor.state.tr; editor.state.doc.descendants((n, p) => { if (n.type.name === 'sketch' && n.attrs.box === id) { tr.setNodeMarkup(p, null, { ...n.attrs, ...attrs }); hit++; } }); if (hit) editor.view.dispatch(tr); return !!hit; }
    if (!book.chapters.includes(c)) return false; (function walk(n) { if (n.type === 'sketch' && n.attrs.box === id) { Object.assign(n.attrs, attrs); hit++; } n.content?.forEach(walk); })(c.doc); if (hit) changed(); return !!hit;
  },
  addBox(attrs = {}) {
    const { state, view: v } = editor, { spot } = app.page(), id = uid(); let $p = state.doc.resolve(Math.min(spot.at, state.doc.content.size - 1)), at = $p.depth ? ($p.depth > 1 ? $p.before(2) : $p.pos) : $p.pos + 1;
    // 글이 있는 문단에서는 그 문단 뒤에, 빈 줄에서는 그 자리에 넣습니다.
    const n = state.doc.nodeAt(at); if (n?.isBlock && n.textContent.trim()) at += n.nodeSize;
    const tr = state.tr.insert(at, state.schema.nodes.sketch.create({ box: id, size: 'medium', align: 'center', ...attrs })), last = at + 1 === tr.doc.resolve(at).end(1); if (last) tr.insert(at + 1, state.schema.nodes.paragraph.create());
    v.dispatch(tr); requestAnimationFrame(() => document.querySelector(`#editor [data-box="${id}"]`)?.scrollIntoView({ block: 'nearest' })); return id;
  },
  chapter: () => chapter, inBook: c => book.chapters.includes(c), inMatter: () => view !== 'chapter',
  addAsset(id, a) { assets.set(id, a); putAssets(book.id, [[id, a]]).catch(() => toast('저장 공간이 모자랍니다. ‘책’ 메뉴에서 파일로 저장하세요.')); },
  insertSketch(sk, spot = app.page().spot) {
    if (spot.matter) { const id = uid(); app.addAsset(id, sk); book[spot.matter].pic = id; changed(); if (view === spot.matter) { drawMatter(); drawMatterPane(); } return true; }
    if (!here(spot)) return false; const id = uid(); app.addAsset(id, sk);
    const { state, view: v } = editor, $p = state.doc.resolve(Math.min(spot.at, state.doc.content.size - 1)), at = $p.depth === 1 ? $p.pos : $p.depth > 1 ? $p.before(2) : $p.pos + 1;
    v.dispatch(state.tr.insert(at, state.schema.nodes.sketch.create({ asset: id })).scrollIntoView()); return true;
  },
  setSong(id, a, spot) { if (!here(spot)) return false; app.addAsset(id, a); app.markSong(id, spot.at); return true; },
  markSong(value, at = editor.state.selection.from) {
    const { state, view } = editor, $p = state.doc.resolve(Math.min(at, state.doc.content.size - 1)), pos = $p.depth ? $p.before(1) : $p.pos, n = state.doc.nodeAt(pos);
    if (n) view.dispatch(state.tr.setNodeMarkup(pos, null, { ...n.attrs, music: value }));
  },
};
const studio = makeStudio(app);
function putBox() { if (view !== 'chapter') setView('chapter'); app.addBox(); }
$('#paneDraw').append(studio.drawPane); $('#paneSong').append(studio.songPane);
$('#tabs').append(...[['글', 'write'], ['그림', 'draw'], ['음악', 'song']].map(([t, k]) => { const b = el('button', { textContent: t, onclick: () => setCfg({ tab: k }) }); b.setAttribute('role', 'tab'); b.dataset.k = k; return b; }));
function syncPane() {
  if (!editor || editor.isDestroyed) return;
  [...$('#tabs').children].forEach(b => { b.setAttribute('aria-selected', b.dataset.k === cfg.tab); if (b.dataset.k === 'write') b.textContent = view === 'chapter' ? '글' : '꾸미기'; b.hidden = view !== 'chapter' && b.dataset.k !== 'write' && !(b.dataset.k === 'draw' && view !== 'toc'); });
  if (!aiOn() || cfg.tab === 'write') return;
  const key = view + chapter.id + editor.state.selection.$from.index(0); if (key !== lastPage) { if (lastPage && !studio.busy()) studio.reset(); lastPage = key; }
  studio.sync();
}
hooks.chip = (dom, id) => {
  if (id === 'stop') return dom.append(el('span', { textContent: '여기서 음악이 멈춥니다' }));
  const a = assets.get(id); if (!a) return;
  const b = el('button', { textContent: `♪ ${a.title}`, title: '들어 보기', onclick: () => toggleSong(id, a, s => { b.textContent = `${s === 'on' ? '■' : '♪'} ${a.title}${s === 'wait' ? ' 준비 중' : ''}`; }).catch(() => toast('음악을 재생하지 못했습니다. 다시 눌러 보세요.')) });
  dom.append(b);
};
hooks.moved = () => settle(true);
// 휴대폰에서는 고른 그림의 도구를 화면 아래 한 줄에 모읍니다.
hooks.pick = (dom, on) => { const box = $('#picbar'); if (on && phone() && dom._bar) box.replaceChildren(dom._bar); else if (!on && dom._bar?.parentNode === box) { box.replaceChildren(); if (dom.isConnected && dom.querySelector('canvas')) dom.append(dom._bar); } };
const shown = new Set(); // 쪽이 다시 나뉠 때 이미 본 그림을 또 재생하지 않습니다.
hooks.sketch = (dom, at, set, remove, first) => {
  if (at.box) dom.dataset.box = at.box; else delete dom.dataset.box;
  if (studio.box(dom, at, set, remove)) return; if (dom.querySelector('.picbox')) { dom.replaceChildren(); first = true; }
  const sk = assets.get(at.asset); let c = dom.querySelector('canvas');
  if (!c) { c = el('canvas'); dom.append(c, el('figcaption'), el('div', { className: 'sk-tools' })); }
  c.setAttribute('role', 'img'); c.setAttribute('aria-label', at.caption || '스케치');
  if (!sk) { dom.querySelector('figcaption').textContent = '그림을 찾을 수 없습니다'; } else if (first) { paint(c, sk, !!editor && !shown.has(at.asset)).catch(() => {}); shown.add(at.asset); }
  if (sk) dom.querySelector('figcaption').textContent = at.caption;
  dom._bar = dom.querySelector('.sk-tools') || dom._bar; const own = k => at[k === 'size' ? 'w' : 'x'] != null, opt = (k, list) => el('select', { ariaLabel: k === 'size' ? '크기' : '위치', onchange: e => { if (e.target.value) set({ [k]: e.target.value, x: null, ...(k === 'size' ? { w: null } : {}) }); } }, ...(own(k) ? [el('option', { value: '', textContent: k === 'size' ? Math.round(at.w) + '%' : '끌어 놓은 자리', selected: true })] : []), ...list.map(([v, t]) => el('option', { value: v, textContent: t, selected: !own(k) && at[k] === v })));
  const bar = dom.querySelector('.sk-tools') || dom._bar || dom.appendChild(el('div', { className: 'sk-tools' })), cap = el('input', { value: at.caption, placeholder: '그림 설명', ariaLabel: '그림 설명', onchange: e => set({ caption: e.target.value }) });
  cap.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) cap.blur(); };
  bar.replaceChildren(opt('size', [['small', '작게'], ['medium', '보통'], ['large', '크게']]), opt('align', [['left', '왼쪽'], ['center', '가운데'], ['right', '오른쪽']]),
    el('button', { textContent: '다시 그리기', title: '장면이나 장르를 바꿔 같은 자리에 다시 그립니다', onclick: () => { const id = at.box || uid(); studio.reopen(id); at.box ? dom.redraw() : set({ box: id }); } }), el('button', { textContent: '그려지는 과정', onclick: () => sk && paint(c, sk, true, 3600) }), el('button', { textContent: '손보기', onclick: () => sk && studio.easel(sk, null, n => { const id = uid(); app.addAsset(id, n); set({ asset: id }); }, at.box) }), el('button', { textContent: '삭제', onclick: remove }), cap);
};

/* ── 표지, 차례, 마지막 장 ── */
const picOf = id => pngOf(assets.get(id));
function setView(v, quiet) { sync(); view = v; $('#app').dataset.view = v; $('#paper').hidden = v !== 'chapter'; $('#matter').hidden = v === 'chapter'; $('#addPage').hidden = v !== 'chapter'; drawTabbar(); fitZoom(); if (v !== 'chapter' && (cfg.tab === 'song' || (v === 'toc' && cfg.tab === 'draw'))) setCfg({ tab: 'write' }); if (quiet) return; drawChapters(); syncPane(); syncTools(); $('#desk').scrollTop = 0; }
function addPart(k) {
  if (!book[k]) { const m = readMood(book.chapters.map(chapterText).join('\n')); book[k] = k === 'cover' ? { ...COVER, bg: m.n ? COVER_COLOR[m.name] : COVER.bg, pic: firstPic() } : k === 'toc' ? { ...TOC } : { ...END, date: year() }; changed(); }
  setView(k); setCfg({ ai: true, tab: 'write' }); drawMatter(); drawMatterPane();
}
const COVER_COLOR = { 평온: '#3f6b57', 기쁨: '#b8741a', 그리움: '#7a4636', 쓸쓸함: '#3a4c60', 슬픔: '#2c3f66', 긴장: '#5e1f2a', 신비: '#43356b', 웅장함: '#5a3318', 고풍: '#46502c' };
const picsInBook = () => { sync(); return [...usedIn(book)].filter(id => assets.get(id)?.kind === 'sketch'); }, firstPic = () => picsInBook()[0] || null;
let drawing = 0;
async function drawMatter() {
  const me = ++drawing, v = view; if (v === 'chapter' || !book[v]) return; const pic = v === 'toc' ? null : await picOf(book[v].pic); if (me !== drawing || view !== v || !book[v]) return;
  const pages = v === 'cover' ? [coverHtml(book, pic)] : v === 'toc' ? tocPages(book) : [endHtml(book, pic)];
  $('#matter').replaceChildren(...pages.map(p => { const s = el('section', { className: p.cls }); s.style.cssText = p.style; s.innerHTML = p.html; s.querySelectorAll('a[data-ci]').forEach(a => a.onclick = e => { e.preventDefault(); goPage(book.chapters[a.dataset.ci], +a.dataset.i); }); return s; }));
  if (v === 'end') { const s = $('#matter .page>div'); $('#overflow')?.toggleAttribute('hidden', s.scrollHeight <= 774); }
}
function drawMatterPane() {
  const k = view, d = book[k]; if (k === 'chapter' || !d) return;
  const put = (o, key, v) => { o[key] = v; changed(); drawMatter(); }, text = (label, o, key, ph = '', rows = 0) => { const i = el(rows ? 'textarea' : 'input', { value: o[key] || '', placeholder: ph, oninput: e => put(o, key, e.target.value) }); if (rows) i.rows = rows; return el('label', { className: 'stack' }, label, i); };
  const color = (label, key) => el('label', { className: 'pick' }, label, el('input', { type: 'color', value: d[key], oninput: e => put(d, key, e.target.value) }));
  const chips = (list, key) => el('div', { className: 'chips' }, ...Object.entries(list).map(([v, t]) => { const b = el('button', { textContent: t, onclick: () => { put(d, key, isNaN(v) ? v : +v); drawMatterPane(); } }); b.setAttribute('aria-pressed', String(d[key]) === v); return b; }));
  const thumbs = () => { const box = el('div', { className: 'thumbs' }), none = el('button', { textContent: '없음', onclick: () => { put(d, 'pic', null); drawMatterPane(); } }); none.setAttribute('aria-pressed', !d.pic); box.append(none); for (const id of new Set([...(d.pic ? [d.pic] : []), ...picsInBook()])) { const b = el('button', { ariaLabel: '이 그림 쓰기', onclick: () => { put(d, 'pic', id); drawMatterPane(); } }); b.setAttribute('aria-pressed', d.pic === id); picOf(id).then(u => { if (u) b.append(el('img', { src: u, alt: '' })); }); box.append(b); } return box; };
  const pics = [el('h3', { textContent: '그림' }), thumbs(), el('button', { textContent: '새 그림 그리기', title: 'AI로 그리거나 직접 그립니다', onclick: () => setCfg({ tab: 'draw' }) })];
  const drop = el('button', { textContent: `${{ cover: '표지', toc: '차례', end: '마지막 장' }[k]} 빼기`, onclick: () => { const b = book, was = b[k]; delete b[k]; changed(); setView('chapter'); toast('책에서 뺐습니다.', '되돌리기', () => { if (b !== book) return; b[k] = was; changed(); addPart(k); }); } });
  $('#paneMatter').replaceChildren(...(k === 'cover' ? [el('h3', { textContent: '모양' }), chips(LAYOUTS, 'layout'), text('부제', d, 'subtitle', '한 줄 소개'), text('지은이', book, 'author', '이름이나 필명'), text('펴낸곳', d, 'publisher'), el('div', { className: 'row' }, color('바탕', 'bg'), color('글자', 'fg')), el('label', { className: 'line' }, '제목 크기', el('input', { type: 'range', min: 30, max: 84, value: d.size, oninput: e => put(d, 'size', +e.target.value) })), el('button', { textContent: '책의 분위기로 색 고르기', onclick: () => { const m = readMood(book.chapters.map(chapterText).join('\n')); d.fg = '#ffffff'; put(d, 'bg', COVER_COLOR[m.name]); drawMatterPane(); toast(m.n ? `‘${m.name}’에 어울리는 색으로 바꿨습니다.` : '아직 글이 적어 기본 분위기의 색을 골랐습니다.'); } }), ...pics]
    : k === 'toc' ? [el('p', { textContent: '장과 제목, 쪽 번호는 원고에서 저절로 가져옵니다. 줄을 누르면 그 쪽으로 갑니다.' }), text('제목', d, 'title'), el('h3', { textContent: '보여 줄 깊이' }), chips({ 1: '장', 2: '제목까지', 3: '소제목까지' }, 'depth'), el('h3', { textContent: '모양' }), chips({ dots: '점선', plain: '여백', big: '굵은 장' }, 'style')]
    : [text('제목', d, 'heading', '맺음말, 작가의 말'), text('글', d, 'text', '독자에게 남길 말', 9), el('p', { id: 'overflow', hidden: true, textContent: '한 쪽을 넘쳤습니다. 글을 줄이거나 새 장으로 옮기세요.' }), el('button', { textContent: 'AI로 맺음말 쓰기', onclick: writeEnd }), el('label', { className: 'check' }, el('input', { type: 'checkbox', checked: d.colophon, onchange: e => { put(d, 'colophon', e.target.checked); drawMatterPane(); } }), '판권 넣기'), ...(d.colophon ? [text('지은이', book, 'author'), text('펴낸날', d, 'date'), text('펴낸곳', d, 'publisher'), text('ISBN', d, 'isbn'), text('저작권 문구', d, 'rights', '', 3)] : []), ...pics]), drop);
}
async function writeEnd(e) {
  if (!app.guard(() => writeEnd({ target: [...document.querySelectorAll('#paneMatter button')].find(x => x.textContent === 'AI로 맺음말 쓰기') }))) return; const b = e.target, d = book.end, name = b.textContent; b.disabled = true; b.textContent = 'AI가 쓰고 있습니다';
  try { const p = await writeNew({ key: cfg.key, model: cfg.model }, { book: book.title, chapter: '맺음말', memo: book.memo }, '이 책의 맺음말(작가의 말)을 담담하게 세 문단, 500자 안팎으로 써 주세요.', book.chapters.map(chapterText).join('\n').slice(-8000), ''); d.text = p.join('\n\n'); log('AI가 쓴 맺음말을 넣음'); changed(); if (book.end === d && view === 'end') { drawMatter(); drawMatterPane(); } }
  catch (x) { toast(x.message); b.disabled = false; b.textContent = name; }
}

/* ── 읽기와 내보내기 ── */
const snapshot = () => { settle(true); return flatten(book, assets); };
const mp3 = id => mp3Of(id, assets.get(id));
async function read() {
  stopSong(); const d = await snapshot(); dlg.close(); $('#app').inert = true;
  mountReader($('#reader'), d, { audioUrl: id => urlOf(id, assets.get(id)), onClose: () => { $('#app').inert = false; editor.commands.focus(); }, onError: () => toast('음악을 재생하지 못했습니다.') });
}
const look = () => ['--size', '--leading', '--break', '--desk', '--paper', '--accent', '--ui-ink', '--ink', '--on-accent', '--font'].map(k => `${k}:${document.documentElement.style.getPropertyValue(k)}`).join(';');
function exportMenu() {
  const say = el('p', { className: 'busy', role: 'status', hidden: true }); let busy = false;
  const go = fn => async () => {
    if (busy) return; busy = true; say.hidden = false; const tell = t => { say.textContent = t; };
    try { tell('책을 정리하고 있습니다'); await fn(await snapshot(), tell); await save(); } catch (e) { console.error(e); toast(`내보내지 못했습니다. ${e.message}`); }
    busy = false; say.hidden = true;
  };
  const field = (label, k, ph) => el('label', { className: 'stack' }, label, el('input', { value: book[k] || '', placeholder: ph, oninput: e => { book[k] = e.target.value.trim(); changed(); } }));
  const item = (t, d, fn) => el('li', {}, el('button', { className: 'main', textContent: t, onclick: go(fn) }), el('span', { textContent: d }));
  show('내보내기', field('지은이', 'author', '이름이나 필명'), field('웹 책 주소', 'url', 'https://… (PDF에 음악 QR 코드를 넣을 때만)'),
    el('ul', { className: 'exports' },
      item('워드', 'DOCX 파일입니다. 서식, 그림, 표, 차례를 함께 옮깁니다. 출판사나 편집자에게 보낼 때 좋습니다.', async (d, t) => { t('워드 파일로 옮기고 있습니다'); download(fileName(d.title) + '.docx', await toDocx(book, { size: cfg.size, leading: cfg.leading, font: FONTS[cfg.font] }, picOf, await coverPng(d))); toast('워드 파일을 저장했습니다.'); }),
      item('웹 책', '파일 하나로 열립니다. 책장을 넘기면 그림이 그려지고 음악이 바뀝니다.', async (d, t) => { download(fileName(book.title) + '.html', await webBook(d, look(), mp3, t), 'text/html'); toast('웹 책을 저장했습니다.'); }),
      item('전자책', 'EPUB 파일입니다. 음악은 소리를 지원하는 전자책 앱에서 들립니다.', async (d, t) => { download(fileName(book.title) + '.epub', await epub(book, d, mp3, t)); toast('전자책을 저장했습니다.'); }),
      item('PDF, 인쇄', '신국판(152×225mm)입니다. 인쇄 창에서 ‘PDF로 저장’을 고르세요.', async (d, t) => { const u = /^https?:\/\//.test(book.url) ? book.url : ''; await printBook(await printHtml(d, look(), u, t)); }),
      el('li', {}, el('button', { textContent: '작업 기록', onclick: () => { const rows = book.log || []; download(fileName(book.title) + ' 작업 기록.csv', '\ufeff날짜,장,한 일\n' + rows.map(r => [new Date(r.at).toLocaleString('ko'), r.chapter, r.what].map(x => `"${String(x).replace(/"/g, '""').replace(/^[=+@-]/, "'$&")}"`).join(',')).join('\n'), 'text/csv'); } }), el('span', { textContent: 'AI가 만든 것과 직접 고친 것을 시간순으로 적은 표입니다. 창작 과정을 보여 줄 때 씁니다.' }))), say);
}

/* ── 흐름: 책 전체의 분위기 지도 ── */
const pageText = p => { const t = n => n.text || (n.type === 'hardBreak' ? ' ' : (n.content || []).map(t).join('')); return (p.content || []).map(t).join('\n'); };
function goPage(c, i, text) {
  if (c !== chapter) openChapter(c); else if (view !== 'chapter') setView('chapter');
  let pos = null; editor.state.doc.forEach((n, o, k) => { if (k === i) pos = o; }); if (pos == null) return;
  let from = null, to = null;
  if (text) editor.state.doc.nodeAt(pos).descendants((n, o) => { if (from != null || !n.isText) return; const k = n.text.indexOf(text); if (k >= 0) { from = pos + 1 + o + k; to = from + text.length; } });
  const near = from != null ? TextSelection.create(editor.state.doc, from, to) : TextSelection.near(editor.state.doc.resolve(pos + 1));
  editor.view.dispatch(editor.state.tr.setSelection(near)); editor.view.focus();
  const n = from != null ? editor.view.domAtPos(from).node : editor.view.nodeDOM(pos); (n.nodeType === 3 ? n.parentElement : n).scrollIntoView({ block: from != null ? 'center' : 'start' });
}
// 원고를 통째로 바꾸고, 한 번에 되돌릴 수 있게 합니다.
function rewrite(fn, message) {
  sync(); const b = book, before = b.chapters.map(c => [c, c.doc]), at = b.chapters.indexOf(chapter);
  keepVersion('크게 바꾸기 직전', true); fn(); typed = false; counts.clear(); changed(); openChapter(b.chapters[at]);
  toast(message, '되돌리기', () => { if (b !== book) return; before.forEach(([c, d]) => c.doc = d); typed = false; counts.clear(); changed(); openChapter(chapter); });
}
function flowMap() {
  settle(); let song = null, bare = 0;
  const rows = book.chapters.map((c, ci) => el('li', {}, el('b', { textContent: c.title || `제목 없는 ${ci + 1}장` }), el('div', { className: 'cells' }, ...c.doc.content.map((p, i) => {
    const m = readMood(pageText(p)), pic = (p.content || []).some(n => n.type === 'sketch' && n.attrs.asset), own = p.attrs?.music; if (own) song = own === 'stop' ? null : own; if (!song) bare++;
    const what = [m.n ? `${m.name} (${m.found.slice(0, 4).join(', ')})` : '분위기를 읽을 낱말이 적음', pic && '그림 있음', song && `음악 ‘${assets.get(song)?.title || ''}’`].filter(Boolean).join(', ');
    const x = el('button', { title: what, ariaLabel: `${c.title || ci + 1 + '장'} ${i + 1}쪽, ${what}`, onclick: () => { dlg.close(); goPage(c, i); } }, el('span', { textContent: m.n ? m.name : '·' }), el('small', { textContent: (pic ? '그림 ' : '') + (own && own !== 'stop' ? '♪' : '') }));
    x.style.setProperty('--mood', m.n ? MOOD_COLOR[m.name] : 'transparent'); x.classList.toggle('sung', !!song); return x;
  }))));
  show('흐름', el('p', { textContent: '칸 하나가 한 쪽입니다. 색은 글에서 읽은 분위기, 아래 줄은 음악이 흐르는 구간입니다. 칸을 누르면 그 쪽으로 갑니다.' }), el('ol', { className: 'flow' }, ...rows),
    el('div', { className: 'row' }, el('button', { className: 'main', textContent: '책 전체에 음악 입히기', onclick: scoreBook }), el('span', { className: 'note', textContent: bare ? `음악이 없는 쪽 ${bare}개에, 분위기가 바뀌는 곳마다 새 곡을 붙입니다. 이미 넣은 음악은 그대로 둡니다.` : '모든 쪽에 음악이 흐릅니다.' })));
}
const MOOD_COLOR = { 평온: '#8fbf9f', 기쁨: '#f0b94a', 그리움: '#d99a7c', 쓸쓸함: '#8ea3b8', 슬픔: '#5f7fae', 긴장: '#b8484a', 신비: '#9079b8', 웅장함: '#a8642f', 고풍: '#7d8b57' };
function scoreBook() {
  sync(); let song = null, mood = null, n = 0; const themes = new Map(), next = [];
  for (const c of book.chapters) {
    const doc = structuredClone(c.doc);
    for (const p of doc.content) {
      const own = p.attrs?.music, text = pageText(p), m = readMood(text);
      if (own) { song = own === 'stop' ? 'stop' : own; mood = null; continue; }
      if (song && !themes.has(song) || !text.trim()) continue; // 작가가 넣은 음악이 흐르는 구간
      if (mood && (m.n < 2 || m.name === mood)) continue;
      // 같은 분위기가 돌아오면 같은 주제곡을 다시 씁니다.
      let id = [...themes].find(([, v]) => v === m.name)?.[0];
      if (!id) { id = uid(); themes.set(id, m.name); app.addAsset(id, { ...scoreFor(m.name, Math.floor(Math.random() * 2 ** 31)), title: `${m.name}의 주제` }); }
      p.attrs = { ...p.attrs, music: id }; song = id; mood = m.name; n++;
    }
    next.push(doc);
  }
  if (!n) return toast('음악을 새로 붙일 쪽이 없습니다.');
  rewrite(() => { book.chapters.forEach((c, i) => c.doc = next[i]); log(`책 전체에 음악 ${themes.size}곡을 붙임 (내장 작곡기)`); }, `${themes.size}곡을 ${n}곳에 붙였습니다.`); flowMap();
}

/* ── 찾아 바꾸기 ── */
function finder() {
  settle(); const picked = editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to), list = el('ul', { className: 'found' }), info = el('p', { role: 'status' });
  const q = el('input', { value: picked.length < 40 ? picked : '', ariaLabel: '찾을 말', placeholder: '찾을 말', oninput: look }), r = el('input', { ariaLabel: '바꿀 말', placeholder: '바꿀 말' }); q.dataset.focus = '';
  const walk = (n, f) => { if (n.text) f(n); (n.content || []).forEach(x => walk(x, f)); };
  function look() {
    const t = q.value, hits = []; let total = 0; if (t) for (const c of book.chapters) c.doc.content.forEach((p, i) => walk(p, n => { const k = n.text.indexOf(t); if (k >= 0) { total += n.text.split(t).length - 1; hits.push({ c, i, k, s: n.text }); } }));
    info.textContent = t ? (total ? `${total}곳에서 찾았습니다.` : '찾지 못했습니다.') : '';
    list.replaceChildren(...hits.slice(0, 200).map(h => el('li', {}, el('button', { className: 'go', onclick: () => { dlg.close(); goPage(h.c, h.i, t); } }, el('span', {}, h.s.slice(Math.max(0, h.k - 18), h.k), el('mark', { textContent: t }), h.s.slice(h.k + t.length, h.k + t.length + 34)), el('small', { textContent: `${h.c.title || '제목 없는 장'} ${h.i + 1}쪽` })))));
    return total;
  }
  show('찾아 바꾸기', el('div', { className: 'row two' }, q, r, el('button', { textContent: '모두 바꾸기', onclick: () => { const n = look(), a = q.value, z = r.value; if (!n) return; if (a === z) return; dlg.close(); rewrite(() => book.chapters.forEach(c => { const d = structuredClone(c.doc), prune = x => { if (x.content) { x.content = x.content.filter(y => y.type !== 'text' || y.text); x.content.forEach(prune); } }; walk(d, x => { x.text = x.text.replaceAll(a, () => z); }); prune(d); c.doc = d; }), `${n}곳을 바꿨습니다.`); } })), info, list);
  q.focus(); q.select(); look();
}

/* ── 화면 색 ── */
// 고른 색을 밝은 색이면 낮, 어두운 색이면 밤의 색으로 기억해 두고, 다크 모드를 켜고 끌 때 다시 씁니다.
const isDark = c => lum(c.desk) <= .2, colors = () => ({ desk: cfg.desk, paper: cfg.paper, accent: cfg.accent });
const putLook = c => { c = { desk: c.desk, paper: c.paper, accent: c.accent }; setCfg({ ...c, auto: false, [isDark(c) ? 'night' : 'day']: c }); };
function looks() {
  const on = (b, v) => { b.setAttribute('aria-pressed', !!v); return b; }, again = f => () => { f(); looks(); };
  const mode = (t, v, f) => on(el('button', { textContent: t, onclick: again(f) }), v), same = c => ['desk', 'paper', 'accent'].every(k => c[k] === cfg[k]);
  const swatch = ([n, c]) => { const b = el('button', { className: 'look', onclick: again(() => putLook(c)) }, el('i'), el('span', { textContent: n })); b.style.cssText = `background:${c.desk};color:${inkOn(c.desk)}`; b.firstChild.style.cssText = `background:${c.paper};border-left:6px solid ${c.accent}`; return on(b, same(c)); };
  // 직접 고른 바탕색에서 단추가 잘 보이도록 강조색을 함께 맞춥니다.
  const desk = el('input', { type: 'color', value: cfg.desk, oninput: e => { const d = e.target.value, dark = lum(d) <= .2; putLook({ desk: d, paper: cfg.paper, accent: dark === (lum(cfg.accent) > .2) ? cfg.accent : dark ? '#f0c75e' : '#1f4e79' }); } });
  const paper = (t, v) => on(el('button', { textContent: t, onclick: again(() => putLook({ ...colors(), paper: v })) }), cfg.paper === v);
  show('화면 색', el('div', { className: 'seg' }, mode('밝게', !cfg.auto && !isDark(cfg), () => putLook(cfg.day)), mode('다크 모드', !cfg.auto && isDark(cfg), () => putLook(cfg.night)), mode('기기 설정대로', cfg.auto, () => setCfg({ auto: true }))),
    ...Object.entries(LOOKS).flatMap(([t, l]) => [el('h3', { textContent: `${t} 바탕` }), el('div', { className: 'looks' }, ...Object.entries(l).map(swatch))]),
    el('h3', { textContent: '직접 고르기' }), el('label', { className: 'pick' }, '바탕색', desk),
    el('h3', { textContent: '종이' }), el('div', { className: 'seg' }, paper('흰 종이', '#fcfdfc'), paper('미색 종이', '#f8f1e0'), paper('어두운 종이', '#2a2d30')), el('p', { textContent: '화면에서만 바뀝니다. PDF와 워드로 내보낼 때는 늘 흰 종이에 검은 글자입니다.' }));
}

/* ── 대화 상자 ── */
const dlg = $('#dlg');
dlg.onclick = e => { if (e.target === dlg) dlg.close(); };
const toastBox = $('#toast'); // 대화 상자가 열려 있으면 그 안에 두어야 누를 수 있습니다.
dlg.onclose = () => { document.body.append(toastBox); dlg.replaceChildren(); };
const show = (title, ...kids) => { dlg.replaceChildren(el('header', {}, el('h2', { textContent: title }), el('button', { textContent: '닫기', onclick: () => dlg.close() })), ...kids, toastBox); if (!dlg.open) dlg.showModal(); dlg.querySelector('[data-focus], button.main')?.focus(); };

// 비밀번호 칸으로 만들면 아이폰이 저장된 암호를 대신 채우므로, 보통 칸을 가려서 씁니다.
const keyInput = () => el('input', { className: 'key', type: 'text', value: cfg.key, autocomplete: 'off', autocapitalize: 'off', spellcheck: false, placeholder: 'Gemini API 키', ariaLabel: 'Gemini API 키', oninput: e => setCfg({ key: cleanKey(e.target.value) }) });
function keyCheck(input, then) {
  const say = el('p', { role: 'status', className: 'keysay' }), b = el('button', { className: then ? 'main' : '', textContent: then ? '연결하고 계속하기' : '연결 확인', onclick: async () => {
    const odd = keyProblem(cfg.key); if (!cfg.key || /[^\x21-\x7e]|\.{2}|\*/.test(cfg.key)) { say.textContent = odd; return input.focus(); } input.value = cfg.key; b.disabled = true; say.textContent = '확인하고 있습니다';
    try { const wait = await testKey(cfg.key); say.textContent = wait ? `키는 맞습니다. ${wait}` : '연결되었습니다. AI를 쓸 수 있습니다.'; if (then && !wait) { dlg.close(); toast('AI에 연결되었습니다.'); then(); } } catch (e) { say.textContent = `${e.message}${odd && /키가 맞지/.test(e.message) ? ` ${odd}` : ''}`; } b.disabled = false; } });
  const eye = el('button', { textContent: '키 보기', onclick: () => { eye.textContent = input.classList.toggle('seen') ? '키 가리기' : '키 보기'; } });
  const take = k => { input.value = k; setCfg({ key: cleanKey(k) }); b.click(); };
  const photo = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => { const f = photo.files[0]; photo.value = ''; if (!f) return; say.textContent = 'QR을 읽고 있습니다'; try { take(await readKeyPhoto(f)); } catch (e) { say.textContent = e.message; } } }); photo.setAttribute('capture', 'environment');
  const move = phone() ? el('button', { textContent: 'PC 화면의 QR 찍기', onclick: () => photo.click() }) : el('button', { textContent: '아이폰으로 키 옮기기', onclick: () => { const odd = keyProblem(cfg.key); if (odd) say.textContent = odd; else sendKey(); } });
  return [b, eye, move, photo, say];
}
function sendKey() {
  const box = el('div', { className: 'keyqr', role: 'img', ariaLabel: 'AI 키를 담은 QR 코드' }); box.innerHTML = keyQr(cfg.key);
  show('아이폰으로 키 옮기기', el('ol', { className: 'steps' }, el('li', { textContent: '아이폰의 My Book에서 ‘설정’을 엽니다.' }), el('li', { textContent: 'AI의 ‘PC 화면의 QR 찍기’를 누릅니다.' }), el('li', { textContent: '아래 QR을 찍고 ‘사진 사용’을 누릅니다.' })), box,
    el('p', { className: 'warn', textContent: '이 QR에는 키가 그대로 들어 있습니다. 다른 사람에게 보여 주거나 화면을 찍어 올리지 마세요. 키 하나를 여러 기기에서 함께 쓸 수 있고, 사용 한도도 함께 줄어듭니다.' }));
}
// 키가 없을 때: 무엇을 해야 하는지 보여 주고, 연결되면 하려던 일을 이어서 합니다.
function needKey(then) {
  const key = keyInput(); key.dataset.focus = '';
  show('AI 연결하기', el('p', { textContent: 'AI가 글을 읽고 쓰려면 Google의 무료 AI 키가 한 번 필요합니다. 지금 쓴 글은 그대로 있습니다.' }),
    el('ol', { className: 'steps' }, el('li', {}, el('a', { href: 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noopener', textContent: 'Google AI Studio' }), '를 열고 Google 계정으로 로그인합니다.'), el('li', { textContent: '‘API 키 만들기(Create API key)’를 누르고 만들어진 키를 복사합니다.' }), el('li', { textContent: '아래에 붙여 넣고 ‘연결하고 계속하기’를 누릅니다.' })),
    phone() ? el('p', { textContent: 'PC에서 이미 연결했다면 PC의 ‘설정’에서 ‘아이폰으로 키 옮기기’를 누르고, 여기서 그 QR을 찍으세요.' }) : '',
    key, el('div', { className: 'row' }, ...keyCheck(key, then || (() => {}))), el('p', { className: 'warn', textContent: '키는 이 브라우저에만 저장됩니다. 무료 등급으로 보낸 원고는 Google의 제품 개선에 쓰일 수 있습니다. 그림과 음악은 키 없이도 앱 안에서 만들 수 있습니다.' }));
}
function settings(focus) {
  const color = (label, k) => el('label', {}, label, el('input', { type: 'color', value: cfg[k], oninput: e => putLook({ ...colors(), [k]: e.target.value }) }));
  const pick = (label, k, opts) => el('label', {}, label, el('select', { onchange: e => { setCfg({ [k]: e.target.value }); if (k === 'font' || k === 'brk') document.fonts.load(`17px ${FONTS[cfg.font]}`, '가').finally(() => settle(true)); } }, ...opts.map(([v, t]) => el('option', { value: v, textContent: t, selected: cfg[k] === v }))));
  const range = (label, k, min, max, step) => el('label', {}, label, el('input', { type: 'range', min, max, step, value: cfg[k], oninput: e => setCfg({ [k]: +e.target.value }), onchange: () => settle(true) }));
  const key = keyInput();
  show('설정',
    el('h3', { textContent: '색' }),
    el('div', { className: 'themes' }, ...Object.entries(THEMES).map(([n, t]) => { const b = el('button', { textContent: n, onclick: () => { putLook(t); settings(); } }); b.style.cssText = `background:${t.desk};color:${inkOn(t.desk)};border-bottom:.5rem solid ${t.accent}`; return b; })),
    el('div', { className: 'fields' }, color('배경', 'desk'), color('종이', 'paper'), color('강조', 'accent')),
    el('h3', { textContent: '배치' }),
    el('div', { className: 'fields' }, pick('도구 막대', 'tools', [['top', '위'], ['bottom', '아래'], ['left', '왼쪽'], ['right', '오른쪽']]), pick('목차', 'tocSide', [['left', '왼쪽 (AI는 오른쪽)'], ['right', '오른쪽 (AI는 왼쪽)']])),
    el('div', { className: 'row checks' }, '보일 도구', ...tools.names.map(n => el('label', {}, el('input', { type: 'checkbox', checked: !cfg.hide.includes(n), onchange: e => setCfg({ hide: e.target.checked ? cfg.hide.filter(x => x !== n) : [...cfg.hide, n] }) }), n))),
    el('h3', { textContent: '글자' }),
    el('div', { className: 'fields' }, pick('글꼴', 'font', Object.keys(FONTS).map(f => [f, f])), el('label', {}, '크기', el('select', { onchange: e => { setCfg({ size: parseFloat(toPx(+e.target.value)) }); settle(true); } }, ...[9, 10, 10.5, 11, 12, 13, 14, 16].map(v => el('option', { value: v, textContent: v + 'pt', selected: toPt(cfg.size) === v })))), pick('줄 나눔', 'brk', [['char', '글자 단위 (책처럼 꽉 차게)'], ['word', '낱말 단위']]), range('줄 간격', 'leading', 1.4, 2.4, .1),
      el('label', {}, el('input', { type: 'checkbox', checked: cfg.flow, onchange: e => { setCfg({ flow: e.target.checked }); settle(true); } }), '한 쪽이 차면 다음 쪽으로 넘기기'),
      ...[['smart', '곧은 따옴표를 둥근 따옴표로 바꾸기'], ['spell', '브라우저 맞춤법 밑줄 보이기']].map(([k, t]) => el('label', {}, el('input', { type: 'checkbox', checked: cfg[k], onchange: e => { setCfg({ [k]: e.target.checked }); openChapter(chapter); } }), t))),
    el('h3', { textContent: 'AI' }),
    el('p', {}, '키는 ', el('a', { href: 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noopener', textContent: 'Google AI Studio' }), '에서 만들어 붙여 넣으세요. 키는 이 기기의 이 브라우저에만 저장되므로, 기기마다 한 번씩 연결해야 합니다.'),
    key, el('div', { className: 'row' }, ...keyCheck(key)),
    el('div', { className: 'fields' }, pick('글', 'model', MODELS), pick('정밀 그림', 'imageModel', IMAGE_MODELS)),
    el('p', { className: 'warn', textContent: '무료 등급으로 쓰면 보낸 원고가 Google의 제품 개선에 쓰일 수 있습니다. 공개 전 원고라면 유료 등급을 쓰세요.' }));
  if (focus === 'key') key.focus();
}

async function bookMenu() {
  await save(); const list = (await allBooks()).sort((a, b) => b.updated - a.updated);
  show('책',
    el('div', { className: 'row' },
      el('button', { textContent: '새 책', onclick: async () => { await openBook(newBook()); changed(); await save(); dlg.close(); focusStart(editor); } }),
      el('button', { textContent: '파일로 저장', onclick: saveFile }), el('button', { textContent: '파일에서 열기', onclick: loadFile }), el('button', { textContent: '이전 버전', onclick: versions }), el('button', { textContent: '예시 책', onclick: openSample })),
    el('p', { textContent: '브라우저 기록을 지우면 책도 지워질 수 있습니다. 중요한 원고는 파일로도 저장해 두세요.' }),
    el('ul', { className: 'books' }, ...list.map(b => el('li', {},
      el('button', { className: 'go', onclick: async () => { if (b.id !== book.id) await openBook(await getBook(b.id)); dlg.close(); } }, el('b', { textContent: b.title || '제목 없는 책' }), el('span', { textContent: b.id === book.id ? '지금 열려 있음' : new Date(b.updated).toLocaleString('ko', { dateStyle: 'medium', timeStyle: 'short' }) })),
      b.id === book.id ? '' : el('button', { textContent: '삭제', onclick: async () => { const full = await getBook(b.id); await removeBook(b.id); bookMenu(); dlg.close(); toast(`‘${b.title || '제목 없는 책'}’을 삭제했습니다.`, '되돌리기', () => putBook(full)); } })))));
}
async function openSample() { const s = sample(uid); await openBook(s.book, s.assets); changed(); await save(); dlg.close(); }
const usedIn = b => new Set(JSON.stringify([b.chapters, b.cover, b.end]).match(/"(?:asset|music|pic)":"[^"]+"/g)?.map(x => x.split('"')[3]) || []);
const bookFile = () => { sync(); const { rev, updated, dir, ...data } = book, used = usedIn(book); return JSON.stringify({ format: 'my-book', version: 1, book: data, assets: [...assets].filter(([id]) => used.has(id)) }); };
function saveFile() {
  download(fileName(book.title) + '.mybook', bookFile(), 'application/json');
  if (!isApple) toast('다운로드 폴더에 책 파일을 저장했습니다.');
}
const para = t => t ? { type: 'paragraph', content: [{ type: 'text', text: t }] } : { type: 'paragraph' };
function fromText(name, text) {
  const chapters = []; let cur;
  for (const l of text.replace(/\r/g, '').split('\n')) {
    const t = l.trim();
    if (/^(제\s*)?\d+\s*장(\s|\.|$)|^(프롤로그|에필로그|머리말|맺음말)$/.test(t) && t.length < 50 || !cur) { cur = { id: uid(), title: '', blocks: [] }; chapters.push(cur); if (/장|로그|말$/.test(t) && t.length < 50) { cur.title = t; continue; } }
    if (t) cur.blocks.push(para(t));
  }
  return { title: name.replace(/\.\w+$/, ''), chapters: chapters.filter(c => c.title || c.blocks.length).map(({ blocks, ...c }) => ({ ...c, doc: { type: 'doc', content: [{ type: 'page', content: blocks.length ? blocks : [para('')] }] } })) };
}
function cleanAsset([id, a]) {
  if (typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id) || !a) return null;
  const media = (v, kind) => typeof v === 'string' && new RegExp(`^data:${kind}/[\\w.+-]+;base64,[A-Za-z0-9+/=]+$`).test(v) ? v : null, title = String(a.title || '음악').slice(0, 80);
  if (a.kind === 'sketch') return [id, { kind: 'sketch', style: GENRES[a.style] ? a.style : '소묘', seed: a.seed | 0, strokes: cleanStrokes(a.strokes), ...(media(a.img, 'image') ? { img: a.img } : {}) }];
  if (a.kind === 'score') return [id, { ...cleanScore(a), title }];
  return a.kind === 'audio' && media(a.src, 'audio') ? [id, { kind: 'audio', title, src: a.src, from: String(a.from || '').slice(0, 40) }] : null;
}
async function toAsset(src) { const b = await createImageBitmap(await (await fetch(src)).blob()), k = Math.min(1, 1400 / Math.max(b.width, b.height)), c = el('canvas', { width: b.width * k, height: b.height * k }), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); return { kind: 'sketch', style: '소묘', seed: 1, strokes: [], img: c.toDataURL('image/jpeg', .88) }; }
// 파일에서 온 표지, 차례, 마지막 장은 아는 항목만 받습니다.
function cleanParts(b) {
  const take = (o, base) => o && typeof o === 'object' ? Object.fromEntries(Object.entries(base).map(([k, d]) => [k, k === 'pic' ? (typeof o.pic === 'string' ? o.pic : null) : typeof o[k] === typeof d ? o[k] : d])) : undefined, out = { cover: take(b.cover, COVER), toc: take(b.toc, TOC), end: take(b.end, END) }, color = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v : d;
  if (out.cover) Object.assign(out.cover, { bg: color(out.cover.bg, COVER.bg), fg: color(out.cover.fg, COVER.fg), layout: LAYOUTS[out.cover.layout] ? out.cover.layout : 'top' }); if (out.toc && !['dots', 'plain', 'big'].includes(out.toc.style)) out.toc.style = 'dots';
  for (const k in out) if (!out[k]) delete out[k]; return out;
}
function loadFile() {
  const f = el('input', { type: 'file', accept: '.mybook,.docx,.txt' });
  if (isApple) f.accept = ''; // iPhone은 .mybook을 모르는 형식으로 보고 고르지 못하게 합니다.
  f.onchange = async () => {
    try {
      const file = f.files[0]; let b, media = [];
      if (/\.txt$/i.test(file.name)) { const buf = await file.arrayBuffer(); let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { t = new TextDecoder('euc-kr').decode(buf); } b = fromText(file.name, t); if (!b.chapters.length) throw 0; }
      else if (/\.docx$/i.test(file.name)) { b = await fromDocx(await file.arrayBuffer(), file.name, uid, toAsset); media = b.assets; if (!b.chapters.length) throw 0; }
      else { const d = JSON.parse(await file.text()); if (d.format !== 'my-book') throw 0; b = d.book; media = (d.assets || []).map(cleanAsset).filter(Boolean); }
      if (!b?.chapters?.length || !b.chapters.every(c => c.doc?.type === 'doc' && c.doc.content?.length)) throw 0;
      await save();
      await openBook({ id: uid(), rev: 0, title: String(b.title || ''), author: String(b.author || ''), url: String(b.url || ''), memo: String(b.memo || ''), goal: +b.goal || 0, log: Array.isArray(b.log) ? b.log : [], ...cleanParts(b), chapters: b.chapters.map(c => ({ id: uid(), title: String(c.title || ''), doc: c.doc })) }, media);
      changed(); await save(); dlg.close(); toast('책을 열었습니다.');
    } catch { toast('이 파일은 열 수 없습니다. ‘파일로 저장’으로 만든 책 파일이나 워드(.docx), 텍스트(.txt) 파일을 고르세요.'); }
  };
  f.click();
}
addEventListener('keydown', e => {
  if ($('#app').inert) return;
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyS') { e.preventDefault(); changed(); save().then(() => toast('저장했습니다. 중요한 원고는 ‘책’ 메뉴에서 파일로도 저장하세요.')); }
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyF') { e.preventDefault(); finder(); }
  if (e.key === 'F9') { e.preventDefault(); const on = cfg.toc || cfg.ai; setCfg({ toc: !on, ai: !on }); if (on) toast('글에만 집중하는 화면입니다. F9를 다시 누르면 돌아옵니다.'); }
});
let toastTimer;
function toast(text, action, fn) {
  const t = toastBox; t.replaceChildren(text, ...(action ? [el('button', { textContent: action, onclick: () => { t.className = ''; fn(); } })] : []));
  t.className = 'on'; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.className = '', action ? 9000 : 5000);
}

// 파일이 준비되면 누를 수 있는 단추를 띄웁니다. iPhone은 누른 순간에만 저장 창을 엽니다.
onReady((text, action, fn) => { document.querySelector('.ready')?.remove(); const box = el('div', { className: 'ready' }, el('span', { textContent: text }), el('button', { className: 'main', textContent: action, onclick: () => { box.remove(); fn(); } }), el('button', { textContent: '닫기', onclick: () => box.remove() })); (dlg.open ? dlg : document.body).append(box); });

/* ── 시작 ── */
(async () => {
  let b;
  try { const id = localStorage.getItem('my-book:current'); b = id && await getBook(id); b ||= (await allBooks()).sort((x, y) => y.updated - x.updated)[0]; navigator.storage?.persist?.(); }
  catch { toast('이 브라우저에는 저장할 수 없습니다. Chrome이나 Edge의 일반 창에서 여세요.'); }
  await loadFolder(); setCfg({}); await openBook(b || newBook()); setCfg({}); drawFolder();
  $('#saved').textContent = b ? (isApple ? '이 기기에 저장됨' : '이 컴퓨터에 저장됨') : '쓰기 시작하면 저절로 저장됩니다';
  if (!b) show('어떻게 시작할까요?', el('ul', { className: 'exports' },
    el('li', {}, el('button', { className: 'main', textContent: '새 책 쓰기', onclick: () => { dlg.close(); focusStart(editor); } }), el('span', { textContent: '빈 원고에서 시작합니다. 바로 본문을 쓸 수 있습니다.' })),
    el('li', {}, el('button', { textContent: '예시 책 둘러보기', onclick: async () => { await openSample(); read(); } }), el('span', { textContent: '그림이 그려지고 음악이 흐르는 짧은 책을 읽어 봅니다.' })),
    el('li', {}, el('button', { textContent: '파일에서 열기', onclick: loadFile }), el('span', { textContent: '저장해 둔 책이나 워드(.docx), 텍스트(.txt) 원고를 가져옵니다.' }))), isApple && !navigator.standalone && !matchMedia('(display-mode:standalone)').matches ? el('p', { className: 'warn', textContent: 'iPhone에서는 Safari의 공유 단추를 누르고 ‘홈 화면에 추가’를 고르세요. 앱처럼 열리고, 쓴 글이 지워지지 않게 보관됩니다.' }) : '');
  // 어느 책에서도 쓰지 않는 그림과 음악은 시작할 때 치웁니다.
  try { const used = new Set(); for (const x of await allBooks()) for (const id of usedIn(x)) used.add(x.id + '/' + id); for (const v of await allVersions()) for (const id of usedIn(v.data)) used.add(v.book + '/' + id); await sweep(used); } catch { /* 다음에 다시 */ }
})();
