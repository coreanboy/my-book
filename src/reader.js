// 읽기 화면. 앱 안에서도 쓰고, 웹 책으로 내보낼 때도 그대로 들어갑니다.
import { paint, loadImg } from './sketch.js';
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

export function mountReader(root, data, { audioUrl, onClose, onError } = {}) {
  let at = -1, song = null, sound = true, players = [], gone = false; const drawn = new Set();
  const wide = () => innerWidth > innerHeight * 1.15 && innerWidth > 900;
  const book = el('div', { className: 'r-book' }), now = el('span', { className: 'r-now' });
  const prev = el('button', { textContent: '이전', onclick: () => go(-1) }), next = el('button', { textContent: '다음', onclick: () => go(1) });
  const mute = el('button', { textContent: '음악 끄기', onclick: () => { sound = !sound; mute.textContent = sound ? '음악 끄기' : '음악 켜기'; sound ? play(songAt()) : play(null); } });
  const place = el('input', { type: 'range', min: 0, max: data.pages.length, value: 0, ariaLabel: '페이지 이동', oninput: e => show(+e.target.value) });
  const bar = el('div', { className: 'r-bar' }, prev, place, next, mute, now, ...(onClose ? [el('button', { textContent: '읽기 마치기', onclick: close })] : []));
  root.className = 'reader'; root.replaceChildren(book, bar); root.tabIndex = -1;

  // iPhone은 화면을 누른 순간에 켠 소리만 허락합니다. 처음 누를 때 소리통을 미리 열어 두고 곡만 갈아 끼웁니다.
  let pool = null; const SILENT = 'data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAACAgICAgICAgA==';
  const unlock = () => { pool ??= [0, 1, 2].map(() => { const a = new Audio(SILENT); a.play().catch(() => {}); return a; }); }; root.addEventListener('click', unlock, { capture: true });
  const voice = url => { const a = pool?.find(x => !players.includes(x)) || new Audio(); a.src = url; return a; };
  let entry = 1;
  const span = () => wide() ? 2 : 1;
  const pad = k => parseFloat(getComputedStyle(root)['padding' + k]) || 0;
  const fit = () => root.style.setProperty('--k', Math.max(.2, Math.min((root.clientHeight - pad('Top') - pad('Bottom') - bar.offsetHeight - 36) / 918, (root.clientWidth - pad('Left') - pad('Right') - 42) / (620 * span()))));
  function slot(p) { const s = el('section', { className: p.cls }); s.style.cssText = p.style || ''; s.innerHTML = p.html; s.querySelectorAll('a[data-no]').forEach(a => a.onclick = e => { e.preventDefault(); show(data.pages.findIndex(x => x.no === +a.dataset.no) + 1); }); return el('div', { className: 'r-slot' }, s); }
  function go(d) { show(at === 0 ? (d > 0 ? 1 : 0) : at + d * span()); }
  function show(n) {
    n = Math.max(0, Math.min(data.pages.length, n)); if (n && span() === 2 && n % 2 === 0) n--;
    if (n === at) return; const forward = n > at; at = n; place.value = n;
    if (!n) { const s = slot(data.cover); s.classList.add('r-cover'); s.tabIndex = 0; s.setAttribute('role', 'button'); s.append(el('span', { className: 'r-start', textContent: '읽기 시작' })); s.onclick = () => show(entry); s.onkeydown = e => { if (e.key === 'Enter') show(entry); }; book.replaceChildren(s); }
    else {
      const pages = data.pages.slice(n - 1, n - 1 + span()).map((p, i) => { const s = slot(p); hydrate(s, n + i); return s; });
      if (span() === 2 && pages.length === 1) pages.push(el('div', { className: 'r-slot' }));
      book.replaceChildren(...pages); book.classList.remove('r-f', 'r-b'); void book.offsetWidth; book.classList.add(forward ? 'r-f' : 'r-b');
    }
    prev.disabled = !n; next.disabled = n + span() > data.pages.length; play(songAt());
  }
  function hydrate(s, no) {
    s.querySelectorAll('figure.sketch').forEach((f, i) => {
      const sk = data.sketches[f.dataset.asset]; if (!sk) return f.remove();
      const c = el('canvas'), cap = f.querySelector('figcaption'); c.setAttribute('role', 'img'); c.setAttribute('aria-label', cap?.textContent || '스케치'); f.prepend(c);
      const key = no + ':' + i, first = !drawn.has(key); drawn.add(key); setTimeout(() => paint(c, sk, first), first ? 350 : 0); c.onclick = () => paint(c, sk, true);
    });
  }
  function songAt() { if (!at) return null; let m = null; for (const p of data.pages.slice(0, Math.min(data.pages.length, at - 1 + span()))) if (p.music) m = p.music; return m === 'stop' ? null : m; }
  // 곡이 바뀌면 이전 곡을 서서히 줄이고 새 곡을 키웁니다.
  async function play(id) {
    if (!sound) id = null; if (id === song) return; song = id;
    for (const p of players) fade(p, 0);
    now.textContent = id ? `♪ ${data.audio[id]?.title || '음악'}` : '';
    if (!id) return;
    try {
      now.textContent += ' 준비 중'; const url = data.audio[id].src || await audioUrl(id); if (gone || song !== id) return;
      now.textContent = `♪ ${data.audio[id].title}`;
      const a = voice(url); a.loop = true; a.volume = 0; players.push(a); await a.play(); fade(a, song === id ? .7 : 0);
      // 다음 곡을 미리 준비해 장면이 바뀔 때 바로 이어지게 합니다.
      const n = data.pages.slice(at).map(p => p.music).find(m => m && m !== 'stop' && m !== id); if (n && !data.audio[n].src) audioUrl(n).catch(() => {});
    } catch (e) { if (!gone && song === id) { song = null; now.textContent = ''; onError?.(e); } }
  }
  function fade(a, to) {
    clearInterval(a._f); const from = a.volume, t0 = performance.now();
    a._f = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / 1600); a.volume = from + (to - from) * k; if (k === 1) { clearInterval(a._f); if (!to) { a.pause(); players = players.filter(x => x !== a); } } }, 50);
  }
  function key(e) {
    if (['ArrowRight', 'PageDown', ' '].includes(e.key) && !(e.key === ' ' && e.target.tagName === 'BUTTON')) { e.preventDefault(); go(1); }
    else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); go(-1); } else if (e.key === 'Escape' && onClose) close();
  }
  let x0; const down = e => x0 = e.clientX, up = e => { const d = e.clientX - x0; if (Math.abs(d) > 60 && e.pointerType === 'touch') go(d < 0 ? 1 : -1); };
  const size = () => { const n = at; at = -1; show(n); };
  let w = wide(); const resize = () => { fit(); if (wide() !== w) { w = wide(); size(); } };
  function close() { gone = true; players.forEach(a => { clearInterval(a._f); a.pause(); }); root.removeEventListener('click', unlock, { capture: true }); removeEventListener('keydown', key); removeEventListener('resize', resize); root.replaceChildren(); root.className = ''; onClose(); }
  addEventListener('keydown', key); addEventListener('resize', resize); book.onpointerdown = down; book.onpointerup = up;
  const hash = +(/#p=(\d+)/.exec(location.hash)?.[1] || 0); fit(); if (!onClose && hash) entry = Math.max(1, data.pages.findIndex(p => p.no === hash) + 1); show(0);
  root.focus(); return { show, close };
}
if (globalThis.MY_BOOK) mountReader(document.getElementById('reader'), globalThis.MY_BOOK);
export { loadImg };
