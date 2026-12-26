// 표지, 차례, 마지막 장. 같은 HTML을 편집 화면, 읽기 화면, PDF, 전자책 표지에 씁니다.
import { unflow } from './paginate.js';
export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const LAYOUTS = { top: '제목 먼저', middle: '가운데', full: '그림 가득', band: '아래 띠', tate: '세로쓰기', grid: '원고지' };
export const COVER = { layout: 'top', subtitle: '', publisher: '', bg: '#1f4e79', fg: '#ffffff', size: 54, pic: null };
export const TOC = { title: '차례', depth: 1, style: 'dots' };
export const END = { heading: '맺음말', text: '', pic: null, colophon: true, date: '', publisher: '', isbn: '', rights: '이 책의 글과 그림, 음악을 허락 없이 옮겨 쓰거나 나누어 줄 수 없습니다.' };
export const year = () => { const d = new Date(); return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`; };

export function coverHtml(book, pic) {
  const c = { ...COVER, ...book.cover }, title = book.title || '제목 없는 책', img = pic ? `<img class="pic" src="${pic}" alt="">` : '', foot = `<div class="foot"><p class="a">${esc(book.author)}</p><p class="p">${esc(c.publisher)}</p></div>`, sub = c.subtitle ? `<p class="s">${esc(c.subtitle)}</p>` : '';
  const t = `<p class="t">${esc(title)}</p>`, L = LAYOUTS[c.layout] ? c.layout : 'top';
  let inner;
  if (L === 'grid') { const n = [...title.replace(/\n/g, ' ')], rows = Math.max(3, Math.ceil((n.length + 1) / 8)); inner = `<div class="in"><div class="squares">${[...Array(rows * 8)].map((_, i) => `<i>${esc((n[i - 1] || '').trim())}</i>`).join('')}</div>${sub}${img}${foot}</div>`; }
  else if (L === 'top') inner = `<div class="in">${t}${sub}${img}${foot}</div>`;
  else if (L === 'middle') inner = `<div class="in">${img}${t}${sub}${foot}</div>`;
  else if (L === 'tate') inner = `<div class="in">${t}${sub}${img}${foot}</div>`;
  else inner = `${img}<div class="in">${t}${sub}${foot}</div>`;
  return { cls: `page matter cover ${L}`, style: `--c-bg:${c.bg};--c-fg:${c.fg};--c-size:${c.size}px`, html: inner };
}
const texts = n => n.text || (n.content || []).map(texts).join('');
export function tocRows(book) {
  const t = { ...TOC, ...book.toc }, rows = []; let no = 1;
  for (const [ci, c] of book.chapters.entries()) {
    rows.push({ title: c.title || `제목 없는 ${ci + 1}장`, no, ci, i: 0 });
    c.doc.content.forEach((p, i) => { if (t.depth > 1) (p.content || []).forEach(n => { if (n.type === 'heading' && (n.attrs.level === 2 || t.depth > 2) && texts(n).trim()) rows.push({ title: texts(n), no: no + i, ci, i, sub: true }); }); });
    no += c.doc.content.length;
  }
  return rows;
}
export function tocPages(book) {
  const t = { ...TOC, ...book.toc }, pages = [[]]; let h = 0;
  for (const r of tocRows(book)) { const need = (r.sub ? 27 : 38) * Math.max(1, Math.ceil(r.title.length / (r.sub ? 29 : 24))); if (h + need > (pages.length === 1 ? 640 : 740)) { pages.push([]); h = 0; } pages.at(-1).push(r); h += need; }
  return pages.map((rows, k) => ({ cls: `page matter toc ${t.style}`, style: '', html: `<div>${k ? '' : `<h2>${esc(t.title)}</h2>`}<ol>${rows.map(r => `<li${r.sub ? ' class="sub"' : ''}><b><a href="#p${r.no}" data-no="${r.no}" data-ci="${r.ci}" data-i="${r.i}">${esc(r.title)}</a></b><u></u><span>${r.no}</span></li>`).join('')}</ol></div>` }));
}
export function endHtml(book, pic) {
  const e = { ...END, ...book.end }, row = (k, v) => v ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : '';
  const colo = e.colophon ? `<div class="colo"><strong>${esc((book.title || '제목 없는 책').replace(/\n/g, ' '))}</strong><dl>${row('지은이', book.author)}${row('펴낸날', e.date)}${row('펴낸곳', e.publisher)}${row('ISBN', e.isbn)}</dl>${e.rights ? `<p>${esc(e.rights)}</p>` : ''}</div>` : '';
  return { cls: 'page matter last', style: '', html: `<div>${pic ? `<img class="pic" src="${pic}" alt="">` : ''}${e.heading ? `<h2>${esc(e.heading)}</h2>` : ''}<div class="txt">${esc(e.text)}</div>${colo}</div>` };
}
export const chapterText = c => unflow(c.doc).content.map(p => (p.content || []).map(texts).join('\n')).join('\n\n');
