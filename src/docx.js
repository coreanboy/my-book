// 워드 파일(.docx) 내보내기와 가져오기
import { figBox } from './move.js';
import * as D from 'docx';
import mammoth from 'mammoth/mammoth.browser.min.js';
import { generateJSON } from '@tiptap/core';
import { extensions, toPt } from './editor.js';
import { unflow } from './paginate.js';
import { tocRows, TOC, END } from './matter.js';

const W_MM = 152, H_MM = 225, mm = v => D.convertMillimetersToTwip(v), px = v => mm(v / 620 * W_MM), pt2 = s => Math.round(toPt(s) * 2);
const hex = c => { if (!c) return; const m = /^#([0-9a-f]{6})$/i.exec(c); if (m) return m[1]; const r = /rgba?\((\d+), ?(\d+), ?(\d+)/.exec(c); return r && r.slice(1).map(v => (+v).toString(16).padStart(2, '0')).join(''); };
const face = f => { const n = (f || '').split(',')[0].replace(/"/g, '').trim(); return { 'Gowun Batang': '바탕', 'Gowun Dodum': '맑은 고딕' }[n] || n || '바탕'; };
const bytes = url => Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), c => c.charCodeAt(0));
const AL = { left: 'left', center: 'center', right: 'right', justify: 'both' };

export async function toDocx(book, look, picOf, coverPng) {
  const base = look.size, runs = (n, extra = {}) => (n.content || []).map(t => {
    if (t.type === 'hardBreak') return new D.TextRun({ break: 1 });
    const m = Object.fromEntries((t.marks || []).map(x => [x.type, x.attrs || true])), s = m.textStyle || {};
    return new D.TextRun({ text: t.text || '', bold: !!m.bold || extra.bold, italics: !!m.italic, underline: m.underline ? {} : undefined, strike: !!m.strike, subScript: !!m.subscript, superScript: !!m.superscript, color: hex(s.color), font: s.fontFamily ? face(s.fontFamily) : undefined, size: s.fontSize ? pt2(s.fontSize) : extra.size, shading: s.backgroundColor ? { type: 'clear', fill: hex(s.backgroundColor) } : undefined });
  });
  const pics = new Map(); let lists = 0; const numbering = [];
  const block = async (n, o = {}) => {
    const a = n.attrs || {}, ind = (a.ind || 0) * 2 * base + (o.left || 0), common = { alignment: AL[a.textAlign] || (n.type === 'heading' ? 'left' : 'both'), spacing: { line: Math.round(240 * (parseFloat(a.lh) || look.leading) / 1.3), after: a.gap ? px(a.gap * base) : 0 } };
    if (n.type === 'paragraph') { const flat = a.textAlign === 'center' || a.textAlign === 'right' || a.noin || o.flat; return [new D.Paragraph({ ...common, ...(o.num ? { numbering: o.num } : { indent: { left: px(ind), right: px(o.right || 0), firstLine: flat ? 0 : px(base) } }), children: runs(n) })]; }
    if (n.type === 'heading') return [new D.Paragraph({ ...common, heading: a.level === 2 ? 'Heading2' : 'Heading3', keepNext: true, indent: { left: px(ind) }, children: runs(n, { bold: true, size: pt2(base * (a.level === 2 ? 1.45 : 1.15)) }) })];
    if (n.type === 'horizontalRule') return [new D.Paragraph({ alignment: 'center', spacing: { before: 200, after: 200 }, children: [new D.TextRun('＊')] })];
    if (n.type === 'sketch') { const u = await picOf(a.asset); if (!u) return []; const f = figBox(a), w = f.w * 4.8, r = 100 - f.w - f.x, at = Math.abs(f.x - r) < 3 ? 'center' : f.x > r ? 'right' : 'left'; return [new D.Paragraph({ alignment: at === 'center' ? 'center' : at, spacing: { before: 120, after: 60 }, children: [new D.ImageRun({ type: 'png', data: bytes(u), transformation: { width: w * .9266, height: w * .7 * .9266 }, altText: { name: a.caption || '스케치', title: a.caption || '스케치', description: a.caption || '스케치' } })] }), ...(a.caption ? [new D.Paragraph({ alignment: at === 'center' ? 'center' : at, children: [new D.TextRun({ text: a.caption, size: pt2(base * .8) })] })] : [])]; }
    if (n.type === 'blockquote') return (await Promise.all((n.content || []).map(c => block(c, { ...o, left: (o.left || 0) + 27, right: 27, flat: true })))).flat();
    if (n.type === 'bulletList' || n.type === 'orderedList') {
      const level = o.level ?? 0, ref = n.type === 'orderedList' ? `n${++lists}` : 'bullets'; if (ref !== 'bullets') numbering.push({ reference: ref, levels: [...Array(9)].map((_, l) => ({ level: l, format: 'decimal', text: `%${l + 1}.`, start: l === level ? a.start || 1 : 1, alignment: 'left', style: { paragraph: { indent: { left: px(29 * (l + 1)), hanging: px(24) } } } })) });
      const out = []; for (const li of n.content || []) for (const [k, c] of (li.content || []).entries()) out.push(...await block(c, c.type === 'paragraph' && !k ? { num: { reference: ref, level }, level: level + 1 } : { level: level + 1, left: 29 * (level + 1), flat: true })); return out;
    }
    if (n.type === 'table') { const rows = []; for (const r of n.content || []) { const cells = []; for (const c of r.content || []) { const kids = []; for (const x of c.content || []) kids.push(...await block(x, { flat: true })); cells.push(new D.TableCell({ children: kids.length ? kids : [new D.Paragraph('')], columnSpan: c.attrs?.colspan || 1, rowSpan: c.attrs?.rowspan || 1, shading: c.type === 'tableHeader' ? { type: 'clear', fill: 'EEF1F0' } : undefined, margins: { top: 60, bottom: 60, left: 100, right: 100 } })); } rows.push(new D.TableRow({ children: cells })); } return [new D.Table({ rows, width: { size: 100, type: 'pct' } }), new D.Paragraph('')]; }
    return [];
  };
  const size = { width: mm(W_MM), height: mm(H_MM) }, margin = { top: px(68), bottom: px(78), left: px(70), right: px(70), footer: px(24) }, sections = [];
  const footer = () => ({ default: new D.Footer({ children: [new D.Paragraph({ alignment: 'center', children: [new D.TextRun({ children: [D.PageNumber.CURRENT], size: 18 })] })] }) }), none = () => ({ default: new D.Footer({ children: [new D.Paragraph('')] }) });
  sections.push({ properties: { page: { size, margin: { top: 0, bottom: 0, left: 0, right: 0, header: 0, footer: 0 } } }, footers: none(), children: [new D.Paragraph({ children: [new D.ImageRun({ type: 'png', data: bytes(coverPng), transformation: { width: W_MM / 25.4 * 96, height: H_MM / 25.4 * 96 }, floating: { horizontalPosition: { relative: 'page', offset: 0 }, verticalPosition: { relative: 'page', offset: 0 }, allowOverlap: true }, altText: { name: '표지', title: '표지', description: book.title || '표지' } })] })] });
  if (book.toc) sections.push({ properties: { page: { size, margin } }, footers: none(), children: [new D.Paragraph({ alignment: 'center', spacing: { after: 600 }, children: [new D.TextRun({ text: { ...TOC, ...book.toc }.title, bold: true, size: 36 })] }), ...tocRows(book).map(r => new D.Paragraph({ tabStops: [{ type: 'right', position: px(480), leader: 'dot' }], indent: { left: r.sub ? px(26) : 0 }, spacing: { after: 100 }, children: [new D.TextRun(`${r.title}\t${r.no}`)] }))] });
  const body = [];
  for (const [ci, c] of book.chapters.entries()) {
    const pages = unflow(c.doc).content;
    body.push(new D.Paragraph({ heading: 'Heading1', alignment: 'center', pageBreakBefore: ci > 0, spacing: { after: px(60) }, children: [new D.TextRun({ text: c.title || `제목 없는 ${ci + 1}장`, bold: true, size: 35 })] }));
    for (const [k, p] of pages.entries()) { if (k) body.push(new D.Paragraph({ children: [new D.PageBreak()] })); for (const n of p.content || []) body.push(...await block(n)); }
  }
  sections.push({ properties: { page: { size, margin, pageNumbers: { start: 1 } } }, footers: footer(), children: body });
  if (book.end) { const e = { ...END, ...book.end }, u = e.pic && await picOf(e.pic), p = (t, o = {}) => new D.Paragraph({ alignment: 'both', ...o, children: [new D.TextRun({ text: t, bold: o.bold, size: o.size })] }); sections.push({ properties: { page: { size, margin } }, footers: none(), children: [...(u ? [new D.Paragraph({ alignment: 'center', children: [new D.ImageRun({ type: 'png', data: bytes(u), transformation: { width: 240, height: 168 } })] })] : []), ...(e.heading ? [p(e.heading, { alignment: 'center', bold: true, size: 36, spacing: { after: 500 } })] : []), ...e.text.split('\n').map(t => p(t)), ...(e.colophon ? [p(''), p(book.title || '', { bold: true, spacing: { before: 800 } }), ...[['지은이', book.author], ['펴낸날', e.date], ['펴낸곳', e.publisher], ['ISBN', e.isbn]].filter(x => x[1]).map(([k, v]) => p(`${k}  ${v}`, { alignment: 'left' })), ...(e.rights ? [p(e.rights, { alignment: 'left' })] : [])] : [])] }); }
  const doc = new D.Document({ title: book.title, creator: book.author || '', styles: { default: { document: { run: { font: face(look.font), size: pt2(base) } }, heading1: { run: { color: '000000' } }, heading2: { run: { color: '000000' } }, heading3: { run: { color: '000000' } } } },
    numbering: { config: [{ reference: 'bullets', levels: [...Array(9)].map((_, l) => ({ level: l, format: 'bullet', text: ['•', '◦', '▪'][l % 3], alignment: 'left', style: { paragraph: { indent: { left: px(29 * (l + 1)), hanging: px(20) } } } })) }, ...numbering] }, sections });
  return D.Packer.toBlob(doc);
}

// 워드의 "제목 1"마다 장을 나눕니다. 글꼴과 색은 옮기지 않고 굵게, 기울임, 목록, 표, 그림을 옮깁니다.
export async function fromDocx(buffer, name, uid, toAsset) {
  const { value } = await mammoth.convertToHtml({ arrayBuffer: buffer }, { styleMap: ["p[style-name='Title'] => h1.title", 'u => u'] });
  const body = new DOMParser().parseFromString(value, 'text/html').body, chapters = [], assets = []; let title = name.replace(/\.\w+$/, ''), cur;
  for (const e of [...body.querySelectorAll('img')]) { const id = uid(); try { assets.push([id, await toAsset(e.src)]); const f = document.createElement('figure'); f.className = 'sketch'; f.dataset.asset = id; f.dataset.size = 'large'; f.dataset.align = 'center'; const host = e.closest('body > *') || e; host.before(f); } catch { /* 읽을 수 없는 그림 */ } e.remove(); }
  const start = t => chapters.push(cur = { id: uid(), title: t, html: '' });
  for (const e of body.children) {
    if (e.matches('h1.title')) { title = e.textContent.trim() || title; continue; }
    if (e.tagName === 'H1') { start(e.textContent.trim()); continue; }
    if (!cur) start(''); if (/^H[4-6]$/.test(e.tagName)) cur.html += `<h3>${e.innerHTML}</h3>`; else if (e.textContent.trim() || e.querySelector('figure') || e.tagName === 'FIGURE' || e.tagName === 'TABLE') cur.html += e.outerHTML;
  }
  return { title, assets, chapters: chapters.filter(c => c.title || c.html).map(({ html, ...c }) => ({ ...c, doc: generateJSON(`<section class="page">${html || '<p></p>'}</section>`, extensions) })) };
}
