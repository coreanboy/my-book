// PC 폴더에 자동 저장. 고른 폴더 안에 책마다 폴더를 만들고 책 파일, 원고 글, 그림을 넣습니다.
import { fileName, pngOf } from './export.js';
export const canFolder = () => 'showDirectoryPicker' in window;
const kv = (mode, f) => new Promise((ok, no) => { const r = indexedDB.open('my-book-folder', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onerror = () => no(r.error); r.onsuccess = () => { const tx = r.result.transaction('kv', mode), q = f(tx.objectStore('kv')); tx.oncomplete = () => { r.result.close(); ok(q.result); }; tx.onerror = () => no(tx.error); }; });
let dir = null, open = false; const done = new Set();
export const folderState = () => dir ? { name: dir.name, open } : null;
const allowed = async ask => { const o = { mode: 'readwrite' }; return !dir.queryPermission || await dir.queryPermission(o) === 'granted' || (ask && await dir.requestPermission(o) === 'granted'); };
export async function loadFolder() { if (!canFolder()) return; dir = await kv('readonly', s => s.get('dir')).catch(() => null) || null; if (dir) open = await allowed(false); }
// 브라우저는 다시 열 때 폴더 사용을 한 번 더 묻습니다. 사용자가 화면을 누른 순간에만 물을 수 있습니다.
export async function reopenFolder() { if (dir && !open) open = await allowed(true).catch(() => false); return open; }
export async function pickFolder() { dir = await window.showDirectoryPicker({ id: 'my-book', mode: 'readwrite', startIn: 'documents' }); open = true; done.clear(); await kv('readwrite', s => s.put(dir, 'dir')); }
export async function dropFolder() { dir = null; open = false; await kv('readwrite', s => s.delete('dir')); }
async function put(d, name, data) { const f = await d.getFileHandle(name, { create: true }), w = await f.createWritable(); await w.write(data); await w.close(); }
export async function writeFolder(book, data, text, sketches) {
  if (!dir || !open) return false; const title = fileName(book.title.replace(/\n/g, ' ')).replace(/[. ]+$/, '').slice(0, 60) || '책';
  if (!book.dir || (book.dir.startsWith('제목 없는 책') && book.title)) book.dir = `${title} (${book.id.slice(0, 4)})`;
  const d = await dir.getDirectoryHandle(book.dir, { create: true }); await put(d, '책.mybook', data); await put(d, '원고.txt', '\ufeff' + text);
  if (sketches.length) { const g = await d.getDirectoryHandle('그림', { create: true }); for (const [id, sk] of sketches) { const key = book.dir + id; if (done.has(key)) continue; const name = `${sk.style} ${id.slice(0, 8)}.png`; if (!await g.getFileHandle(name).catch(() => null)) await put(g, name, await (await fetch(await pngOf(sk))).blob()); done.add(key); } }
  return true;
}
