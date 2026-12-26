// 책은 이 컴퓨터의 브라우저 저장소(IndexedDB)에만 보관합니다.
let dbp;
const db = () => dbp ??= new Promise((ok, no) => {
  const r = indexedDB.open('my-book', 2);
  r.onupgradeneeded = e => { const d = r.result; if (e.oldVersion < 1) { d.createObjectStore('books', { keyPath: 'id' }); d.createObjectStore('assets', { keyPath: ['book', 'id'] }); } if (e.oldVersion < 2) d.createObjectStore('versions', { keyPath: ['book', 'at'] }); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const done = tx => new Promise((ok, no) => { tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => no(tx.error); });
const get = req => new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });

export const allBooks = async () => get((await db()).transaction('books').objectStore('books').getAll());
export const getBook = async id => get((await db()).transaction('books').objectStore('books').get(id));

// 다른 창에서 더 새로운 내용이 저장되었으면 덮어쓰지 않고 'conflict'를 돌려줍니다.
export async function putBook(book) {
  const tx = (await db()).transaction('books', 'readwrite'), s = tx.objectStore('books');
  let result = 'ok';
  const next = { ...structuredClone(book), rev: (book.rev || 0) + 1, updated: Date.now() };
  const r = s.get(book.id);
  r.onsuccess = () => { if (r.result && r.result.rev !== book.rev) result = 'conflict'; else s.put(next); };
  await done(tx);
  if (result === 'ok') { book.rev = next.rev; book.updated = next.updated; }
  return result;
}
export async function removeBook(id) {
  const tx = (await db()).transaction('books', 'readwrite');
  tx.objectStore('books').delete(id); await done(tx);
}

// 그림과 음악은 원고와 따로 보관해, 글을 저장할 때마다 다시 쓰지 않습니다.
const ofBook = id => IDBKeyRange.bound([id], [id, []]);
export async function getAssets(book) { return new Map((await get((await db()).transaction('assets').objectStore('assets').getAll(ofBook(book)))).map(r => [r.id, r.data])); }
export async function putAssets(book, entries) {
  const tx = (await db()).transaction('assets', 'readwrite');
  for (const [id, data] of entries) tx.objectStore('assets').put({ book, id, data });
  await done(tx);
}
// 지운 책과 더는 쓰지 않는 그림, 음악을 치웁니다.
export async function sweep(used) {
  const tx = (await db()).transaction('assets', 'readwrite'), s = tx.objectStore('assets'), r = s.getAllKeys();
  r.onsuccess = () => r.result.forEach(k => { if (!used.has(k.join('/'))) s.delete(k); });
  await done(tx);
}

// 이전 버전. 책마다 최근 40개를 남깁니다.
export const getVersions = async book => (await get((await db()).transaction('versions').objectStore('versions').getAll(ofBook(book)))).reverse();
export const allVersions = async () => get((await db()).transaction('versions').objectStore('versions').getAll());
export async function putVersion(book, label) {
  const tx = (await db()).transaction('versions', 'readwrite'), s = tx.objectStore('versions'); s.put({ book: book.id, at: Date.now(), label, data: structuredClone(book) });
  const r = s.getAllKeys(ofBook(book.id)); r.onsuccess = () => r.result.slice(0, -40).forEach(k => s.delete(k)); await done(tx);
}
