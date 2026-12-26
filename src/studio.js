// 그림과 음악 작업실
import { GENRES, W, H, paint, toPng, cleanStrokes } from './sketch.js';
import { compose } from './scene.js';
import { MOODS, INSTRUMENTS, readMood, scoreFor, cleanScore, render, toMp3 } from './music.js';
import { IMAGE_MODELS, SONG_MODEL, suggestGenres, drawStrokes, drawImage, makeSong, scoreMusic } from './ai.js';

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const seed = () => Math.floor(Math.random() * 2 ** 31);
const FIT = { 고풍: ['수묵화', '소묘'], 쓸쓸함: ['수묵화', '크로키'], 슬픔: ['소묘', '수묵화'], 그리움: ['채색화', '소묘'], 기쁨: ['채색화', '크로키'], 평온: ['채색화', '수묵화'], 긴장: ['펜화', '추상화'], 신비: ['추상화', '채색화'], 웅장함: ['펜화', '수묵화'] };

/* ── 음악 소리 ── */
const urls = new Map(), blobs = new Map();
export function mp3Of(id, asset) {
  if (!blobs.has(id)) blobs.set(id, (asset.src ? fetch(asset.src).then(r => r.blob()) : render(asset).then(toMp3)).catch(e => { blobs.delete(id); throw e; }));
  return blobs.get(id);
}
export async function urlOf(id, asset) { if (!urls.has(id)) urls.set(id, URL.createObjectURL(await mp3Of(id, asset))); return urls.get(id); }
let playing = null;
export function stopSong() { playing?.audio?.pause(); const p = playing; playing = null; p?.done(); }
export async function toggleSong(id, asset, onState) {
  const same = playing?.id === id; stopSong(); if (same) return;
  const me = playing = { id, done: () => onState('off') }; onState('wait');
  try { const u = await urlOf(id, asset); if (playing !== me) return; me.audio = new Audio(u); me.audio.onended = () => playing === me && stopSong(); await me.audio.play(); if (playing === me) onState('on'); }
  catch (e) { if (playing === me) stopSong(); throw e; }
}

export function makeStudio(app) {
  const { cfg, toast, guard } = app, opt = signal => ({ key: cfg().key, model: cfg().model, signal });
  let task = null;
  // 한 번에 하나씩, 멈출 수 있는 작업
  async function work(box, text, fn, retry) {
    task?.abort(); const ctl = task = new AbortController(), mine = () => task === ctl;
    box.replaceChildren(el('section', { className: 'job' }, el('p', { className: 'busy', textContent: text }), el('button', { textContent: '멈추기', onclick: () => { ctl.abort(); task = null; box.replaceChildren(); } })));
    try { const r = await fn(ctl.signal); if (mine()) { task = null; return r; } }
    catch (e) { if (e.name !== 'AbortError' && mine()) { task = null; box.replaceChildren(el('section', { className: 'job' }, el('p', { textContent: e.message }), el('div', { className: 'row' }, el('button', { textContent: '다시 시도', onclick: retry }), el('button', { textContent: '닫기', onclick: () => box.replaceChildren() })))); } }
  }

  /* ── 그림 ── */
  const draw = { genre: null, scene: '', fine: false };
  const drawBox = el('div', { className: 'result' }), tips = el('div', { className: 'tips' }), chips = el('div', { className: 'chips' });
  const scene = el('textarea', { rows: 3, ariaLabel: '그릴 장면', placeholder: '비워 두면 AI가 페이지에서 장면을 고릅니다', oninput: e => draw.scene = e.target.value });
  const drawPane = el('div', {}, el('p', { id: 'drawMood' }), chips, tips, el('button', { textContent: 'AI에게 장르와 장면 제안받기', onclick: suggest }), el('label', { className: 'stack' }, '그릴 장면', scene),
    el('div', { className: 'seg' }, ...[['획으로 그리기', false, '그리는 과정이 재생되고 손으로 고칠 수 있습니다. 무료 등급에서도 됩니다.'], ['정밀 그림', true, '그림 전용 AI를 씁니다. 장당 요금이 듭니다.']].map(([t, v, tip]) => el('button', { textContent: t, title: tip, onclick: () => { draw.fine = v; sync(); } }))), el('p', { className: 'small', id: 'fineNote' }), el('p', { className: 'small', id: 'keyNote' }),
    el('div', { className: 'row' }, el('button', { className: 'main', textContent: '이 자리에 그리기', title: '커서가 있는 자리에 그림 상자를 넣고 바로 그립니다', onclick: () => sketch() }), el('button', { textContent: '직접 그리기', onclick: () => easel({ kind: 'sketch', style: draw.genre, seed: seed(), strokes: [] }) }), el('button', { textContent: '그림 파일 넣기', onclick: () => pickImage() })), drawBox);
  Object.keys(GENRES).forEach(g => chips.append(el('button', { textContent: g, title: GENRES[g].hint, onclick: () => { draw.genre = g; draw.touched = true; sync(); } })));

  async function suggest() {
    if (!guard(suggest)) return; const { text } = app.page(); if (!text.trim()) return toast('이 장에 아직 글이 없습니다. 글을 쓰거나 ‘그릴 장면’에 적어 주세요.');
    const r = await work(tips, 'AI가 페이지를 읽고 있습니다', s => suggestGenres(opt(s), app.context(), text, Object.keys(GENRES)), suggest);
    if (r) tips.replaceChildren(...r.map(x => el('button', { className: 'tip', onclick: () => { draw.genre = x.genre; draw.touched = true; draw.scene = scene.value = x.scene; sync(); } }, el('b', { textContent: x.genre }), el('span', { textContent: x.reason }))));
  }
  // 그림 상자. 상자마다 따로 그리고, 끝나면 그 자리에 바로 들어갑니다.
  const boxes = new Map(), redraw = id => document.querySelectorAll(`#editor [data-box="${id}"]`).forEach(d => d.redraw?.());
  const autoGenre = text => FIT[readMood(text).name][0];
  async function make({ genre, scene, text, around, fine, rough }, signal) {
    const ask = { genre, hint: GENRES[genre].hint, scene, page: around?.after && around.before ? `${around.before}\n[그림이 들어갈 자리]\n${around.after}` : text.slice(0, 5000), rough }, base = { kind: 'sketch', style: genre, seed: seed() };
    if (!cfg().key) return { ...base, strokes: cleanStrokes(compose(scene || (around?.before ? around.before.slice(-260) : text.slice(0, 260)), genre, base.seed)), by: '내장 그리기' };
    if (fine) return { ...base, strokes: [], img: await drawImage({ ...opt(signal), model: cfg().imageModel }, app.context(), ask), by: '정밀 그림, AI 생성' };
    const strokes = cleanStrokes(await drawStrokes(opt(signal), app.context(), ask)); if (strokes.length < 4) throw new Error('AI가 그림을 완성하지 못했습니다. 다시 누르거나 장면을 더 짧게 적어 보세요.');
    return { ...base, strokes, by: '획, AI 생성' };
  }
  async function run(id, { genre, scene = '', rough } = {}) {
    const around = app.around(id); if (!around) return; const c = app.chapter(), ctl = new AbortController(), me = { abort: ctl, state: 'busy' }; boxes.get(id)?.abort?.abort(); boxes.set(id, me); redraw(id);
    try {
      const { by, ...sk } = await make({ genre: genre || autoGenre(scene || around.text), scene: scene.trim(), text: around.text, around, fine: draw.fine, rough }, ctl.signal); if (boxes.get(id) !== me) return;
      boxes.delete(id); const asset = app.uid(); if (!app.inBook(c)) return; app.addAsset(asset, sk);
      if (app.setBox(c, id, { asset })) app.log(`${sk.style} 그림을 넣음 (${by})`); else toast('그림 상자가 지워져 그림을 넣지 않았습니다.');
      redraw(id);
    } catch (e) { if (boxes.get(id) !== me) return; if (e.name === 'AbortError') boxes.delete(id); else boxes.set(id, { state: 'error', error: e.message, open: true }); redraw(id); }
  }
  const stopAll = () => { boxes.forEach(b => b.abort?.abort()); boxes.clear(); task?.abort(); task = null; drawBox.replaceChildren(); songBox.replaceChildren(); };
  // 비어 있거나 다시 그리는 상자의 모습. 다 그린 상자면 false를 돌려줍니다.
  function box(dom, at, set, remove) {
    const st = boxes.get(at.box), old = app.asset(at.asset); if (!at.box || (at.asset && !st)) return false;
    const key = [st?.state, st?.error, at.asset, !!cfg().key, app.phone()].join('|'), was = dom.querySelector('.picbox');
    // 적는 중인 칸은 건드리지 않고, 되돌리기 등으로 바뀐 값만 맞춥니다.
    if (was?.dataset.key === key) { for (const [q, v] of [['textarea', at.scene || ''], ['[aria-label=장르]', at.genre || ''], ['[aria-label=크기]', at.size]]) { const i = was.querySelector(q); if (i && i !== document.activeElement) i.value = v; } return true; }
    const id = at.box, stop = () => { boxes.get(id)?.abort?.abort(); boxes.delete(id); redraw(id); }; let body;
    if (st?.state === 'busy') body = [el('p', { className: 'busy', textContent: '계속 글을 쓰셔도 됩니다. 그리는 중' }), el('button', { textContent: '멈추기', onclick: stop })];
    else {
      const what = el('textarea', { value: at.scene || '', ariaLabel: '그릴 장면', placeholder: '비워 두면 앞뒤 글을 읽고 그립니다. 예: 비 오는 부두의 노인', onchange: e => set({ scene: e.target.value.trim() || null }) });
      const kind = el('select', { ariaLabel: '장르', onchange: e => set({ genre: e.target.value || null }) }, el('option', { value: '', textContent: '장르 자동' }), ...Object.keys(GENRES).map(g => el('option', { value: g, textContent: g, selected: g === at.genre })));
      const size = el('select', { ariaLabel: '크기', onchange: e => set({ size: e.target.value }) }, ...[['small', '작게'], ['medium', '보통'], ['large', '크게']].map(([v, t]) => el('option', { value: v, textContent: t, selected: v === at.size })));
      const start = rough => { app.close(); run(id, { genre: kind.value, scene: what.value, rough }); };
      const form = [el('div', { className: 'row' }, kind, size, el('button', { textContent: old ? '취소' : '지우기', onclick: () => { app.close(); old ? stop() : remove(); } })), what, st?.error ? el('p', { className: 'err', textContent: st.error }) : '',
        el('div', { className: 'row' }, el('button', { className: 'main', textContent: cfg().key ? 'AI로 그리기' : '그리기', title: cfg().key ? '앞뒤 글을 AI가 읽고 이 자리에 그립니다' : 'AI 키가 없어, 글의 낱말을 읽어 앱이 직접 그립니다', onclick: () => start() }), el('button', { textContent: '직접', title: '화판에서 손으로 그리기', onclick: () => { const g = kind.value || autoGenre(app.around(id)?.text || ''); easel({ kind: 'sketch', style: g, seed: seed(), strokes: [] }, null, sk => put(id, sk), id); } }), el('button', { textContent: '파일', title: '내 그림 파일 넣기', onclick: () => pickImage(sk => put(id, sk)) }), cfg().key ? '' : el('button', { textContent: 'AI 연결', title: 'AI 키를 넣으면 글을 더 깊이 읽고 그립니다', onclick: () => app.guard(() => start()) }))];
      // 휴대폰에서는 상자가 작으므로 누르면 큰 창에서 고릅니다.
      body = app.phone() ? [el('button', { className: 'tap', onclick: () => app.show('그림 상자', el('div', { className: 'boxform' }, ...form)) }, el('b', { textContent: '그림 상자' }), el('span', { textContent: st?.error || '눌러서 그리기' }))] : form;
    }
    const form = el('div', { className: 'picbox' }, ...body); form.dataset.key = key; dom.replaceChildren(form); return true;
  }
  const put = (id, sk) => { const a = app.uid(); app.addAsset(a, sk); boxes.delete(id); app.setBox(app.chapter(), id, { asset: a }); redraw(id); };
  const reopen = id => boxes.set(id, { state: 'open' });

  // 옆 창의 'AI로 그리기': 커서 자리에 상자를 만들고 바로 그립니다. 표지와 마지막 장에서는 그 그림을 바꿉니다.
  async function sketch(rough) {
    if (!app.inMatter()) { const b = app.addBox({ genre: draw.genre, scene: draw.scene.trim() || null }); return run(b, { genre: draw.genre, scene: draw.scene, rough }); }
    const { text, spot } = app.page(), genre = draw.genre, r = await work(drawBox, '그리고 있습니다. 1분쯤 걸릴 수 있습니다', s => make({ genre, scene: draw.scene.trim(), text, fine: draw.fine, rough }, s), () => sketch(rough));
    if (r) { const { by, ...sk } = r; if (app.insertSketch(sk, spot)) app.log(`${sk.style} 그림을 넣음 (${by})`); drawBox.replaceChildren(); }
  }
  function pickImage(done) {
    const f = el('input', { type: 'file', accept: 'image/*' });
    f.onchange = async () => { try { const b = await createImageBitmap(f.files[0]), k = Math.min(1, 1400 / Math.max(b.width, b.height)), c = el('canvas', { width: b.width * k, height: b.height * k }), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); { const sk = { kind: 'sketch', style: draw.genre || '소묘', seed: 1, strokes: [], img: c.toDataURL('image/jpeg', .88) }; done ? done(sk) : app.insertSketch(sk); } app.log('그림 파일을 넣음'); } catch { toast('이 파일은 그림으로 열 수 없습니다. JPG나 PNG 파일을 고르세요.'); } };
    f.click();
  }

  // 화판: AI가 그린 획도, 손으로 그린 획도 하나씩 지우고 덧그릴 수 있습니다.
  function easel(sk, spot, save, id) {
    const work = structuredClone(sk), past = []; let tool = 'pen', color = GENRES[sk.style].ink, width = 5, cur = null, dirty = false;
    const c = el('canvas', { className: 'easel' }), redraw = () => paint(c, work).catch(e => toast(e.message)), keep = () => { past.push(structuredClone(work.strokes)); dirty = true; }; redraw();
    const at = e => { const r = c.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * W), Math.round((e.clientY - r.top) / r.height * H)]; };
    const rub = p => { const i = work.strokes.findLastIndex(s => { const q = s.p; for (let k = 0; k < q.length - 1; k++) { const [a, b] = [q[k], q[k + 1]], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]) < 14 + s.w) return true; } return false; }); if (i >= 0) { keep(); work.strokes.splice(i, 1); redraw(); } };
    c.onpointerdown = e => { c.setPointerCapture(e.pointerId); if (tool === 'rub') return rub(at(e)); keep(); cur = { p: [at(e)], w: width, t: 1, c: color, hand: 1 }; };
    c.onpointermove = e => { if (!c.hasPointerCapture(e.pointerId)) return; if (tool === 'rub') return rub(at(e)); if (!cur) return; const p = at(e), l = cur.p.at(-1); if (Math.hypot(p[0] - l[0], p[1] - l[1]) < 5) return; cur.p.push(p); const g = c.getContext('2d'); g.globalAlpha = .9; g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round'; g.beginPath(); g.moveTo(...l); g.lineTo(...p); g.stroke(); };
    c.onpointerup = c.onpointercancel = () => { if (!cur) return; if (cur.p.length < 2) cur.p.push([cur.p[0][0] + 2, cur.p[0][1] + 1]); work.strokes.push(cur); cur = null; redraw(); };
    const tools = el('div', { className: 'row easel-tools' }), colors = [GENRES[sk.style].ink, '#a8433c', '#c9922e', '#4f7d5c', '#2f5d87', '#7a5a86', '#ffffff'];
    const refresh = () => tools.replaceChildren(...colors.map(k => { const b = el('button', { className: 'dot', ariaLabel: `색 ${k}`, onclick: () => { color = k; tool = 'pen'; refresh(); } }); b.style.background = k; b.setAttribute('aria-pressed', tool === 'pen' && color === k); return b; }),
      ...[[3, '가늘게'], [7, '보통'], [16, '굵게']].map(([w, t]) => { const b = el('button', { textContent: t, onclick: () => { width = w; tool = 'pen'; refresh(); } }); b.setAttribute('aria-pressed', tool === 'pen' && width === w); return b; }),
      (() => { const b = el('button', { textContent: '획 지우기', title: '지울 획 위를 문지르세요', onclick: () => { tool = 'rub'; refresh(); } }); b.setAttribute('aria-pressed', tool === 'rub'); return b; })(),
      el('button', { textContent: '되돌리기', onclick: () => { if (past.length) { work.strokes = past.pop(); redraw(); } } }));
    refresh(); const empty = () => !work.strokes.length && !work.img;
    app.show(`화판, ${sk.style}`, tools, c, el('div', { className: 'row' },
      el('button', { className: 'main', textContent: save && sk.strokes.length + !!sk.img ? '고친 그림 저장' : '페이지에 넣기', onclick: () => { if (empty()) return toast('아직 그린 것이 없습니다.'); if (save ? (save(work), true) : app.insertSketch(work, spot)) { app.log(`${sk.style} 그림을 ${save || sk.strokes.length || sk.img ? '손으로 고침' : '직접 그림'}${dirty ? '' : ' (바꾼 획 없음)'}`); drawBox.replaceChildren(); app.close(); } } }),
      el('button', { textContent: 'AI가 완성하기', title: '지금 그림을 밑그림으로 삼아 고른 장르로 다시 그립니다', onclick: async () => { if (empty()) return toast('먼저 밑그림을 그려 주세요.'); const png = document.createElement('canvas'); await paint(png, work); const o = el('canvas', { width: W, height: H }), g = o.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(png, 0, 0); app.close(); const go = () => { const u = o.toDataURL('image/png'); if (id && app.around(id)) return run(id, { genre: sk.style, rough: u }); draw.genre = sk.style; sketch(u); }; if (app.guard(go)) go(); } })));
  }

  /* ── 음악 ── */
  const tune = { ...scoreFor('평온', 1), touched: false }, songBox = el('div', { className: 'result' }), moods = el('div', { className: 'chips' });
  const slider = (label, k, min, max, step) => { const i = el('input', { type: 'range', min, max, step, oninput: e => { tune[k] = +e.target.value; tune.touched = true; } }); i.dataset.k = k; return el('label', { className: 'line' }, label, i); };
  const lead = el('select', { onchange: e => { tune.lead = e.target.value; tune.touched = true; } }, ...INSTRUMENTS.map(i => el('option', { value: i, textContent: i })));
  const songPane = el('div', {}, el('p', { id: 'songMood' }), moods, slider('빠르기', 'bpm', 48, 130, 1), slider('세기', 'energy', 0, 1, .05), slider('긴장', 'tension', 0, 1, .05), el('label', { className: 'line' }, '가락 악기', lead),
    el('div', { className: 'row' }, el('button', { className: 'main', textContent: '음악 만들기', onclick: () => song() }), el('button', { textContent: 'AI에게 설계 맡기기', onclick: design })),
    el('details', {}, el('summary', { textContent: '다른 방법' }), el('div', { className: 'row' }, el('button', { textContent: '정밀 음악 (30초, 약 $0.04)', onclick: fineSong }), el('button', { textContent: '음악 파일 넣기', onclick: pickSong }))),
    songBox, el('div', { id: 'pageSong', className: 'small' }));
  Object.keys(MOODS).forEach(m => moods.append(el('button', { textContent: m, onclick: () => { Object.assign(tune, scoreFor(m, tune.seed), { touched: true }); sync(); } })));

  async function song(score = cleanScore({ ...tune, title: tune.touched ? tune.title : app.page().mood }, seed()), title) {
    const { spot } = app.page(), id = app.uid(); if (title) score.title = title;
    const url = await work(songBox, '작곡하고 있습니다. 노트북에서는 20초쯤 걸립니다', () => urlOf(id, score), () => song(score)); if (url) songPreview(id, score, url, spot);
  }
  function songPreview(id, asset, url, spot) {
    stopSong(); const a = el('audio', { controls: true, loop: true, src: url }), name = el('input', { value: asset.title, ariaLabel: '곡 제목', oninput: e => asset.title = e.target.value || '제목 없는 곡' });
    songBox.replaceChildren(el('section', { className: 'job' }, name, a, el('div', { className: 'row' }, el('button', { className: 'main', textContent: '이 페이지부터 흐르게', onclick: () => { if (app.setSong(id, asset, spot)) { app.log(`음악 ‘${asset.title}’을 넣음 (${asset.kind === 'score' ? '내장 작곡기' : asset.from})`); songBox.replaceChildren(); sync(); } } }), asset.kind === 'score' ? el('button', { textContent: '다른 가락', onclick: () => song({ ...asset, seed: seed() }) }) : '', el('button', { textContent: '버리기', onclick: () => songBox.replaceChildren() }))));
    a.play().catch(() => {}); songBox.scrollIntoView({ block: 'nearest' });
  }
  async function design() {
    if (!guard(design)) return; const { text } = app.page(); if (!text.trim()) return toast('이 장에 아직 글이 없습니다. 먼저 글을 쓰세요.');
    const r = await work(songBox, 'AI가 장면을 읽고 있습니다', s => scoreMusic(opt(s), app.context(), text, Object.keys(MOODS), INSTRUMENTS), design); if (!r) return;
    const sc = cleanScore(r, seed()); Object.assign(tune, sc, { touched: true }); sync(); song(sc);
  }
  async function fineSong() {
    if (!guard(fineSong)) return; const { text, spot, mood } = app.page(), m = tune.touched ? tune.mood : mood;
    const src = await work(songBox, '정밀 음악을 만들고 있습니다', s => makeSong({ ...opt(s), model: SONG_MODEL }, `Instrumental only, no vocals. Original 30-second film underscore for a book scene, unobtrusive while reading. Mood: ${m} (Korean). Tempo about ${tune.bpm} BPM. Lead instrument: ${tune.lead} (Korean name). Do not imitate any existing artist or song.\nScene:\n${text.slice(0, 1500)}`), fineSong); if (!src) return;
    const id = app.uid(), asset = { kind: 'audio', title: m, src, from: 'Lyria, AI 생성' }; songPreview(id, asset, await urlOf(id, asset), spot);
  }
  function pickSong() {
    const f = el('input', { type: 'file', accept: 'audio/mpeg,audio/mp4,.mp3,.m4a' });
    f.onchange = () => { const file = f.files[0]; if (!/\.(mp3|m4a)$/i.test(file.name) || file.size > 2e7) return toast('20MB 이하의 MP3나 M4A 파일을 고르세요.'); const r = new FileReader(); r.onload = async () => { const id = app.uid(), a = { kind: 'audio', title: file.name.replace(/\.\w+$/, ''), src: `data:${/mp3$/i.test(file.name) ? 'audio/mpeg' : 'audio/mp4'};base64,${r.result.split(',')[1]}`, from: '내 파일' }; songPreview(id, a, await urlOf(id, a), app.page().spot); }; r.readAsDataURL(file); };
    f.click();
  }

  function sync() {
    const p = app.page(), m = p.mood = p.read.name, why = p.read.found.slice(0, 4).join(', ');
    if (!draw.touched) draw.genre = FIT[m][0];
    drawPane.querySelector('#drawMood').textContent = why ? `${p.other ? '이 쪽이 비어 있어 가까운 쪽을 읽었습니다. ' : ''}이 페이지는 ‘${m}’으로 읽힙니다 (${why}). ${FIT[m].join('나 ')}를 권합니다.` : '장르를 고르거나 AI의 제안을 받아 보세요.';
    [...chips.children].forEach(b => { b.setAttribute('aria-pressed', b.textContent === draw.genre); b.classList.toggle('fit', !!why && FIT[m].includes(b.textContent)); });
    drawPane.querySelectorAll('.seg button').forEach((b, i) => b.setAttribute('aria-pressed', !!i === draw.fine));
    drawPane.querySelector('#fineNote').textContent = draw.fine ? `그림 전용 AI를 씁니다. ${IMAGE_MODELS.find(x => x[0] === cfg().imageModel)[1]}` : '그려지는 과정이 재생되고, 획마다 손으로 고칠 수 있습니다.';
    drawPane.querySelector('#keyNote').textContent = cfg().key ? '' : 'AI 키가 없어, 글의 낱말을 읽는 내장 그리기로 그립니다. 키를 넣으면 AI가 글을 읽고 그립니다.';
    if (!tune.touched) Object.assign(tune, scoreFor(m, tune.seed));
    songPane.querySelector('#songMood').textContent = why ? `이 페이지는 ‘${m}’으로 읽힙니다 (${why}).` : '분위기를 고르면 그에 맞춰 작곡합니다.';
    [...moods.children].forEach(b => { b.setAttribute('aria-pressed', b.textContent === tune.mood); b.classList.toggle('fit', !!why && b.textContent === m); });
    songPane.querySelectorAll('[data-k]').forEach(i => i.value = tune[i.dataset.k]); lead.value = tune.lead;
    const cur = p.music; songPane.querySelector('#pageSong').replaceChildren(el('p', { textContent: cur === 'stop' ? '이 페이지에서 음악이 멈춥니다.' : cur ? `이 페이지부터 ‘${app.asset(cur)?.title || '음악'}’이 흐릅니다.` : p.carry ? `앞에서 시작한 ‘${app.asset(p.carry)?.title || '음악'}’이 이어지는 페이지입니다.` : '이 페이지에는 아직 음악이 없습니다.' }),
      el('div', { className: 'row' }, cur ? el('button', { textContent: '이 표시 지우기', onclick: () => { app.markSong(null); sync(); } }) : '', !cur && p.carry ? el('button', { textContent: '여기서 멈추기', onclick: () => { app.markSong('stop'); sync(); } }) : ''));
  }
  // 장면이 바뀌면 새 페이지의 분위기를 다시 읽습니다.
  const reset = () => { draw.touched = tune.touched = false; draw.scene = scene.value = ''; tips.replaceChildren(); };
  return { drawPane, songPane, sync, reset, easel, box, reopen, stopAll, busy: () => !!task };
}
