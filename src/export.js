import { generateHTML } from '@tiptap/core';
import { zipSync, strToU8 } from 'fflate';
import qrcode from 'qrcode-generator';
import readerJs from 'virtual:reader';
import readerCss from './reader.css.txt';
import pageCss from './page.css.txt';
import { coverHtml, tocPages, endHtml, esc } from './matter.js';
import { unflow } from './paginate.js';
import { extensions } from './editor.js';
import { toPng, loadImg } from './sketch.js';

const frag = html => new DOMParser().parseFromString(html, 'text/html').body;
export const fileName = s => (s || '제목 없는 책').replace(/[\\/:*?"<>|]/g, ' ').trim();
// iPhone과 iPad에서는 파일이 준비된 뒤 한 번 더 눌러 '파일에 저장'이나 AirDrop을 고릅니다.
export const isApple = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
let ready = null; export const onReady = f => { ready = f; };
export function download(name, data, type) {
  if (isApple && ready) { const file = new File([data], name, { type: type || data.type || 'application/octet-stream' }); if (navigator.canShare?.({ files: [file] })) return ready(`‘${name}’ 준비됨`, '저장하기', () => navigator.share({ files: [file] }).catch(() => {})); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2e4);
}
// 읽기 화면과 내보내기가 함께 쓰는 책 자료
const pngCache = new WeakMap();
export async function pngOf(sk) { if (!sk) return null; if (!pngCache.has(sk)) pngCache.set(sk, await toPng(sk)); return pngCache.get(sk); }
const unmemo = root => root.querySelectorAll('span.memo').forEach(m => m.replaceWith(...m.childNodes));
export async function flatten(book, assets) {
  const pages = [], sketches = {}, audio = {}, pic = id => pngOf(assets.get(id));
  if (book.toc) pages.push(...tocPages(book));
  let no = 0;
  book.chapters.forEach((c, ci) => { const ps = [...frag(generateHTML(c.doc, extensions)).querySelectorAll('section.page')]; ps.forEach((p, i) => {
    let music = p.dataset.music || null;
    if (music && music !== 'stop') { const a = assets.get(music); if (a) audio[music] = a; else music = null; }
    p.querySelectorAll('figure.sketch').forEach(f => { const a = assets.get(f.dataset.asset); if (a) sketches[f.dataset.asset] = a; else f.remove(); }); unmemo(p);
    const cut = ps[i + 1]?.firstElementChild?.matches('p[data-cont]'); no++;
    pages.push({ no, chapter: ci, title: c.title, cls: 'page' + (cut ? ' cut' : ''), html: `${i ? '' : `<h1>${esc(c.title)}</h1>`}<div>${p.innerHTML}</div><i class="no">${no}</i>`, music });
  }); });
  if (book.end) pages.push(endHtml(book, await pic(book.end.pic)));
  return { title: (book.title || '').replace(/\n/g, ' '), author: book.author || '', cover: coverHtml(book, await pic(book.cover?.pic)), pages, sketches, audio };
}
const dataUrl = blob => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
const bytes = url => Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), c => c.charCodeAt(0));

// 책에 실제로 쓰인 글자의 글꼴 조각만 골라 담습니다.
function fontCss(text, families) {
  const cps = new Set([...text].map(c => c.codePointAt(0))), out = [];
  for (const sheet of document.styleSheets) for (const r of sheet.cssRules) {
    if (!(r instanceof CSSFontFaceRule) || !families.some(f => r.style.getPropertyValue('font-family').includes(f))) continue;
    const ranges = r.style.getPropertyValue('unicode-range').split(',').map(x => x.trim().replace(/^U\+/i, '')).filter(Boolean).map(x => { const [a, b] = x.split('-'); return [parseInt(a, 16), parseInt(b || a, 16)]; });
    if (!ranges.length || [...cps].some(c => ranges.some(([a, b]) => c >= a && c <= b))) out.push(r.cssText);
  }
  return out.join('\n');
}
const plain = d => [d.title, d.author, frag(d.cover.html).textContent, ...d.pages.map(p => frag(p.html).textContent), ...Object.values(d.audio).map(a => a.title), '0123456789이전다음음악끄켜기읽시작준비중♪제목없는책스케치'].join('');

export async function webBook(d, look, mp3, say) {
  const audio = {}; let n = 0; const ids = Object.keys(d.audio);
  for (const id of ids) { say(`음악을 만들고 있습니다 (${++n}/${ids.length})`); audio[id] = { title: d.audio[id].title, src: await dataUrl(await mp3(id)) }; }
  const json = JSON.stringify({ ...d, audio }).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>${esc(d.title || '제목 없는 책')}</title>${d.author ? `<meta name="author" content="${esc(d.author)}">` : ''}
<style>${fontCss(plain(d), ['Gowun Batang', 'Gowun Dodum'])}
:root{${look}}*{box-sizing:border-box}body{margin:0;word-break:keep-all;overflow-wrap:anywhere}${pageCss}${readerCss}</style></head>
<body><div id="reader"></div><script>window.MY_BOOK=${json}</script><script>${readerJs}</script></body></html>`;
}

async function pngs(d, say) { const m = {}; for (const [id, sk] of Object.entries(d.sketches)) { say('그림을 옮기고 있습니다'); m[id] = await toPng(sk); } return m; }
function placeImages(html, src) {
  const b = frag(html);
  b.querySelectorAll('figure.sketch').forEach(f => { const i = document.createElement('img'); i.src = src(f.dataset.asset); i.alt = f.querySelector('figcaption')?.textContent || '스케치'; if (!i.getAttribute('src')) return f.remove(); f.prepend(i); });
  return b;
}
// 표지 HTML을 그림으로 바꿉니다. 전자책과 워드 파일에 씁니다.
export async function coverPng(d) {
  const sec = document.createElement('section'); sec.className = d.cover.cls; sec.style.cssText = d.cover.style; sec.innerHTML = d.cover.html;
  const css = fontCss(d.title + sec.textContent, ['Gowun Batang', 'Gowun Dodum']) + pageCss, svg = `<svg xmlns="http://www.w3.org/2000/svg" width="620" height="918"><foreignObject width="620" height="918"><div xmlns="http://www.w3.org/1999/xhtml"><style>${css.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</style>${new XMLSerializer().serializeToString(sec)}</div></foreignObject></svg>`;
  const img = await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)); await img.decode().catch(() => {}); await new Promise(r => setTimeout(r, 120));
  const c = document.createElement('canvas'); c.width = 1240; c.height = 1836; c.getContext('2d').drawImage(img, 0, 0, 1240, 1836); return c.toDataURL('image/png');
}
export async function epub(book, d, mp3, say) {
  const z = {}, xml = s => strToU8('<?xml version="1.0" encoding="utf-8"?>\n' + s), items = [], spine = [], toc = [];
  z.mimetype = [strToU8('application/epub+zip'), { level: 0 }];
  z['META-INF/container.xml'] = xml('<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  const add = (id, href, type, data, prop) => { z['OEBPS/' + href] = typeof data === 'string' ? xml(data) : [data, { level: 0 }]; items.push(`<item id="${id}" href="${href}" media-type="${type}"${prop ? ` properties="${prop}"` : ''}/>`); };
  add('cover-img', 'cover.png', 'image/png', bytes(await coverPng(d)), 'cover-image');
  const imgs = await pngs(d, say); for (const [id, u] of Object.entries(imgs)) add('i-' + id, `img/${id}.png`, 'image/png', bytes(u));
  const ids = Object.keys(d.audio); let n = 0; for (const id of ids) { say(`음악을 만들고 있습니다 (${++n}/${ids.length})`); const b = await mp3(id); add('a-' + id, `audio/${id}.${/mpeg|mp3/.test(b.type) ? 'mp3' : 'm4a'}`, /mpeg|mp3/.test(b.type) ? 'audio/mpeg' : 'audio/mp4', new Uint8Array(await b.arrayBuffer())); }
  const page = (t, body) => `<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="ko" lang="ko"><head><title>${esc(t)}</title><link rel="stylesheet" type="text/css" href="book.css"/></head><body>${body}</body></html>`;
  const S = new XMLSerializer(), xhtml = root => [...root.childNodes].map(x => S.serializeToString(x)).join(''), href = id => items.find(i => i.includes(`"a-${id}"`)).match(/href="([^"]+)"/)[1];
  for (const [ci, c] of book.chapters.entries()) {
    const t = c.title || `${ci + 1}장`, id = 'c' + (ci + 1), root = placeImages(generateHTML(unflow(c.doc), extensions), a => imgs[a] && `img/${a}.png`); unmemo(root);
    root.querySelectorAll('[data-song]').forEach(e => { const s = e.dataset.song; e.removeAttribute('data-song'); if (!d.audio[s]) return; const box = document.createElement('div'), p = document.createElement('p'), au = document.createElement('audio'); box.className = 'song'; p.textContent = `♪ ${d.audio[s].title}`; au.setAttribute('controls', 'controls'); au.setAttribute('src', href(s)); box.append(p, au); e.before(box); });
    let k = 0; const subs = [...root.querySelectorAll('h2')].map(h => { h.id = 'h' + ++k; return `<li><a href="${id}.xhtml#${h.id}">${esc(h.textContent || '제목')}</a></li>`; });
    add(id, id + '.xhtml', 'application/xhtml+xml', page(t, `<h1>${esc(t)}</h1>${xhtml(root)}`)); spine.push(`<itemref idref="${id}"/>`); toc.push(`<li><a href="${id}.xhtml">${esc(t)}</a>${subs.length ? `<ol>${subs.join('')}</ol>` : ''}</li>`);
  }
  if (book.end) { const e = d.pages.at(-1), r = frag(e.html); r.querySelectorAll('img').forEach((im, i) => { add('end-img', 'img/end.png', 'image/png', bytes(im.src)); im.src = 'img/end.png'; }); add('end', 'end.xhtml', 'application/xhtml+xml', page('마지막 장', `<section class="last">${xhtml(r)}</section>`)); spine.push('<itemref idref="end"/>'); }
  add('cover', 'cover.xhtml', 'application/xhtml+xml', page('표지', '<div class="coverpage"><img src="cover.png" alt="표지"/></div>')); spine.unshift('<itemref idref="cover"/>', ...(book.toc ? ['<itemref idref="nav"/>'] : []));
  add('nav', 'nav.xhtml', 'application/xhtml+xml', page('목차', `<nav epub:type="toc" id="toc"><h1>목차</h1><ol>${toc.join('')}</ol></nav>`), 'nav');
  z['OEBPS/book.css'] = strToU8('body{line-height:1.8;margin:0 1em}p{margin:0;text-indent:1em}h1{font-size:1.5em;text-align:center;margin:2em 0}h2{font-size:1.3em}h3{font-size:1.1em}blockquote{margin:1em 1.5em}.sketch{margin:.5em 0}.sketch img{width:100%}.sketch[data-size=small]{width:44%}.sketch[data-size=medium]{width:66%}.sketch[data-align=left]{float:left;margin-right:1em}.sketch[data-align=right]{float:right;margin-left:1em}.sketch[data-align=center],.sketch[data-size=large]{float:none;margin-left:auto;margin-right:auto}figcaption{font-size:.8em;text-align:center}.song{margin:1em 0;text-align:center}.song p{text-indent:0;font-size:.85em}.page{margin-bottom:1.6em}audio{max-width:100%}.coverpage{text-align:center}.coverpage img{max-width:100%;max-height:100vh}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:.3em .5em}blockquote p,li p,td p,th p{text-indent:0}.txt{white-space:pre-wrap}.last{margin-top:2em}.last .pic{width:50%;display:block;margin:0 auto 2em}.last dl{margin:2em 0 0}');
  items.push('<item id="css" href="book.css" media-type="text/css"/>');
  z['OEBPS/book.opf'] = xml(`<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="ko"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:uuid:${crypto.randomUUID()}</dc:identifier><dc:title>${esc(d.title || '제목 없는 책')}</dc:title><dc:language>ko</dc:language>${d.author ? `<dc:creator>${esc(d.author)}</dc:creator>` : ''}<meta property="dcterms:modified">${new Date().toISOString().slice(0, 19)}Z</meta></metadata><manifest>${items.join('')}</manifest><spine>${spine.join('')}</spine></package>`);
  say('파일로 묶고 있습니다'); return new Blob([zipSync(z)], { type: 'application/epub+zip' });
}
export function qrSvg(url) { const q = qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 2, margin: 0, scalable: true }); }
export async function printHtml(d, look, webUrl, say) {
  const imgs = await pngs(d, say), one = (p, extra = '') => `<section class="${p.cls}"${p.style ? ` style="${p.style}"` : ''}${p.no ? ` id="p${p.no}"` : ''}>${p.html.includes('class="sketch"') ? placeImages(p.html, a => imgs[a]).innerHTML : p.html}${extra}</section>`;
  const qr = p => webUrl && p.music && p.music !== 'stop' ? `<div class="qr"><span>이 장면의 음악<br>${esc(d.audio[p.music].title)}</span>${qrSvg(`${webUrl.split('#')[0]}#p=${p.no}`)}</div>` : '';
  // 편집 화면과 줄바꿈이 똑같도록, 같은 620px 쪽을 종이 크기로 줄여 찍습니다.
  return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${esc(d.title || '제목 없는 책')}</title><style>${fontCss(plain(d), ['Gowun Batang', 'Gowun Dodum'])}
${pageCss}:root{${look};--paper:#fff;--ink:#111}@page{size:152mm 225mm;margin:0}.page.cover{box-shadow:0 0 0 3px var(--c-bg)}body{margin:0;zoom:${152 / 25.4 * 96 / 620}}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}
.page,.page.matter{height:917px;min-height:0;overflow:hidden;break-after:page}.page:last-child{break-after:auto}
.qr{position:absolute;right:22px;bottom:12px;display:flex;align-items:center;gap:10px;font:11px/1.45 "Gowun Dodum",sans-serif;text-align:right}.qr svg{width:62px;height:62px}</style></head>
<body>${one(d.cover)}${d.pages.map(p => one(p, qr(p))).join('')}</body></html>`;
}
export async function printBook(html) {
  if (isApple && ready) return ready('인쇄할 책 준비됨', '인쇄 창 열기', () => { const w = open(URL.createObjectURL(new Blob([html], { type: 'text/html' }))); if (w) w.onload = () => w.print(); });
  document.getElementById('printer')?.remove(); const f = document.createElement('iframe'); f.id = 'printer'; f.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
  await new Promise(ok => { f.onload = ok; f.srcdoc = html; document.body.append(f); });
  await f.contentDocument.fonts.ready; await Promise.all([...f.contentDocument.images].map(i => i.decode().catch(() => {}))); f.contentWindow.focus(); f.contentWindow.print();
}
