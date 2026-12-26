// 실제 브라우저로 주요 흐름을 확인합니다. AI 응답은 흉내 낸 것을 씁니다. SHOTS=폴더 를 주면 화면을 저장합니다.
import { chromium } from 'playwright-core';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';

const SHOTS = process.env.SHOTS, tmp = mkdtempSync(join(tmpdir(), 'mybook-')), file = 'file://' + process.cwd() + '/dist/my-book.html';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await b.newContext({ viewport: { width: 1366, height: 768 }, acceptDownloads: true }), p = await ctx.newPage(), errors = [];
p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
let fail = 0; const calls = [];
await ctx.route('https://generativelanguage.googleapis.com/**', async r => {
  const q = r.request().postDataJSON(), t = q.contents[0].parts[0].text, sys = q.systemInstruction?.parts[0].text || ''; calls.push(q);
  if (fail) { fail--; return r.fulfill({ status: 429, json: { error: { message: 'quota' } } }); }
  let out;
  if (sys.includes('편집자')) out = JSON.stringify(JSON.parse(t.slice(t.indexOf('문단:\n') + 4)).map(x => x.replace('됬다', '됐다').replace('안갔다', '안 갔다')));
  else if (sys.includes('공동 집필자')) out = '새벽이 왔다.\n\n배는 돌아오지 않았다.';
  else if (sys.includes('미술 감독')) out = JSON.stringify([{ genre: '수묵화', reason: '여백이 어울립니다.', scene: '빈 부두와 달' }, { genre: '펜화', reason: '선이 또렷합니다.', scene: '등대 계단' }]);
  else if (sys.includes('화가')) out = JSON.stringify([...Array(12)].map((_, i) => ({ p: [100, 80 + i * 45, 400, 60 + i * 45, 900, 90 + i * 45], w: 4, t: .7, f: i === 3 })));
  else if (sys.includes('영화 음악 감독')) out = JSON.stringify({ title: '부두의 밤', mood: '쓸쓸함', root: 9, mode: 'minor', bpm: 60, energy: .2, tension: .3, lead: '대금', bass: '첼로' });
  await r.fulfill({ json: { candidates: [{ content: { parts: [{ text: out }] }, finishReason: 'STOP' }] } });
});
const shot = async n => { if (SHOTS) await p.screenshot({ path: join(SHOTS, n + '.png') }); };
// ONLY=낱말 을 주면 이름에 그 낱말이 든 단계와 첫 두 단계만 실행합니다.
let nth = 0;
const step = async (name, f) => { if (process.env.ONLY && ++nth > 2 && !new RegExp(process.env.ONLY).test(name)) return; try { await f(); console.log('통과', name); } catch (e) { console.log('실패', name, '\n   ', e.message.split('\n').slice(0, 6).join('\n    ')); process.exitCode = 1; await shot('실패-' + name.replaceAll(' ', '_')); } };
const tool = t => p.click(`#tools button:text-is("${t}")`), pages = () => p.locator('#editor .ProseMirror .page').count(), text = () => p.locator('#editor .ProseMirror').innerText();
p.setDefaultTimeout(8000);
await p.goto(file);

await step('처음 화면에서 새 책을 시작한다', async () => { await shot('01-시작'); await p.click('text=새 책 쓰기'); await p.fill('#bookTitle', '시험 책'); await p.fill('#chapterTitle', '첫 장'); await p.press('#chapterTitle', 'Enter'); });
await step('글을 쓰고, 페이지를 나누고, 되돌린다', async () => {
  await p.keyboard.type('비가 왔다. 그는 안갔다.'); await p.keyboard.press('Enter'); await p.keyboard.type('일이 그렇게 됬다.');
  await p.keyboard.press('Control+Enter'); await p.keyboard.type('둘째 쪽'); assert.equal(await pages(), 2);
  await p.keyboard.press('Home'); await p.keyboard.press('Backspace'); assert.equal(await pages(), 1); await p.keyboard.press('Control+z'); assert.equal(await pages(), 2);
});
await step('쪽이 넘치면 다음 페이지로 넘어가고 커서가 따라간다', async () => {
  await p.keyboard.press('Control+End'); await p.evaluate(() => {}); 
  for (let i = 0; i < 26; i++) { await p.keyboard.press('Enter'); await p.keyboard.insertText(`${i}번째 문단입니다. 바람이 불고 물결이 일었다. 아무도 그 이유를 묻지 않았다. 저녁이 되자 불이 켜졌다.`); }
  await p.waitForTimeout(700); assert.ok(await pages() >= 3, 'pages ' + await pages()); await p.keyboard.type('끝!'); await p.waitForTimeout(500);
  assert.match(await p.locator('#editor .ProseMirror .page').last().innerText(), /25번째.*끝!/s);
  for (const h of await p.locator('#editor .ProseMirror .page').evaluateAll(x => x.map(e => e.offsetHeight))) assert.ok(h <= 919, 'height ' + h);
});
await step('키가 없으면 설정을 열어 안내한다', async () => { await p.locator('#editor .ProseMirror p').first().click(); await p.click('#quick >> text=오류 고치기'); await p.fill('dialog input[type=password]', 'k'); await shot('02-설정'); await p.click('dialog >> text=닫기'); });
await step('오류 고치기는 바뀐 낱말만 고치고 서식을 지킨다', async () => {
  await p.locator('#editor .ProseMirror p').first().click(); await p.waitForTimeout(400); await p.keyboard.press('Home'); await p.waitForTimeout(150); await p.keyboard.press('Shift+ArrowRight'); await p.keyboard.press('Shift+ArrowRight'); await p.keyboard.press('Control+b'); await p.keyboard.press('ArrowRight');
  await p.click('#quick >> text=오류 고치기'); await p.waitForSelector('.job ins'); await shot('03-오류고치기');
  await p.locator('#editor .ProseMirror p').first().click(); await p.keyboard.press('Home'); await p.keyboard.type('밤, ');
  await p.click('text=모두 반영'); const t = await text(); assert.match(t, /안 갔다/); assert.match(t, /못|됐다/); await p.waitForTimeout(100);
  // 제안 뒤에 고친 문단은 건드리지 않는 것이 원칙이지만, 앞에 덧붙인 글은 자리를 따라갑니다.
  assert.match(await p.locator('#editor .ProseMirror p').first().innerHTML(), /<strong>/);
});
await step('이어 쓰기는 오류 뒤 다시 시도할 수 있고, 커서가 있던 문단 뒤에 들어간다', async () => {
  fail = 3; await p.locator('#editor .ProseMirror p').nth(1).click(); await p.click('#quick >> text=이어 쓰기'); await p.click('.job >> text="다시 시도"'); await p.click('text=원고에 넣기');
  assert.match((await p.locator('#editor .ProseMirror p').allInnerTexts()).slice(0, 4).join('|'), /됐다\.\|새벽이 왔다\.\|배는 돌아오지/);
});
await step('그림: 제안을 받고, 그리고, 넣고, 손본다', async () => {
  await tool('그림'); await p.click('text=AI에게 장르와 장면 제안받기'); await p.click('.tip >> text=펜화'); assert.equal(await p.locator('#paneDraw textarea').inputValue(), '등대 계단');
  await p.click('text=이 자리에 그리기'); await p.waitForSelector('#editor .sketch canvas'); await p.waitForTimeout(600); await shot('04-그림'); assert.equal(await p.locator('#editor .ProseMirror .sketch').count(), 1);
  await p.click('#editor .ProseMirror .sketch canvas'); await p.selectOption('.sk-tools select[aria-label=크기]', 'large'); assert.equal(await p.getAttribute('#editor .ProseMirror .sketch', 'data-size'), 'large');
  await p.click('#editor .ProseMirror .sketch canvas'); await p.click('.sk-tools >> text=손보기'); const e = await p.locator('.easel').boundingBox(); await p.mouse.move(e.x + 100, e.y + 100); await p.mouse.down(); await p.mouse.move(e.x + 300, e.y + 200, { steps: 8 }); await p.mouse.up(); await shot('05-화판'); await p.click('text=고친 그림 저장');
});
await step('음악: AI 없이 분위기를 읽고 작곡해 페이지에 붙인다', async () => {
  await tool('음악'); await p.click('#paneSong .chips >> text=긴장'); await p.click('#paneSong >> text="음악 만들기"'); await p.waitForSelector('#paneSong audio', { timeout: 60000 }); await shot('06-음악'); await p.click('text=이 페이지부터 흐르게');
  assert.match(await p.locator('.chip').first().innerText(), /♪ 긴장/);
});
await step('새로 고쳐도 원고와 그림, 음악이 남는다', async () => { await p.waitForTimeout(900); const before = await text(); await p.reload(); await p.waitForSelector('#editor .ProseMirror .sketch canvas'); await p.waitForTimeout(500); assert.equal((await text()).replace(/작게.*?삭제/gs, '').replace(/\s+/g, ''), before.replace(/작게.*?삭제/gs, '').replace(/\s+/g, '')); assert.match(await p.locator('.chip').first().innerText(), /♪ 긴장/); });
await step('도구 막대를 끌어 왼쪽으로 옮기고 색을 바꾼다', async () => {
  const g = await p.locator('#grip').boundingBox(); await p.mouse.move(g.x + 9, g.y + 9); await p.mouse.down(); await p.mouse.move(8, 400, { steps: 5 }); await p.mouse.up(); assert.equal(await p.getAttribute('#app', 'data-tools'), 'left');
  await tool('설정'); await p.click('.themes >> text=쪽빛'); await p.click('dialog >> text=닫기'); await p.waitForTimeout(300); await shot('07-왼쪽도구-쪽빛'); await tool('설정'); await p.click('.themes >> text=먹'); await p.click('dialog >> text=닫기'); await shot('08-먹');
  await tool('설정'); await p.click('.themes >> text=옥색'); await p.selectOption('dialog select >> nth=0', 'top'); await p.click('dialog >> text=닫기');
});
let saved;
await step('책 전체에서 찾아 바꾸고 되돌린다', async () => {
  await p.locator('#editor .ProseMirror p').first().click(); await p.keyboard.press('Control+f'); await p.fill('dialog input[aria-label="찾을 말"]', '물결'); assert.match(await p.locator('dialog p[role=status]').innerText(), /26곳/); await p.fill('dialog input[aria-label="바꿀 말"]', '파도'); await shot('17-찾기'); await p.click('dialog >> text=모두 바꾸기');
  assert.doesNotMatch(await text(), /물결/); await p.click('#toast button'); assert.match(await text(), /물결/);
});
await step('책 파일로 저장하고 다시 연다', async () => {
  await tool('책'); let [d] = await Promise.all([p.waitForEvent('download'), p.click('dialog >> text=파일로 저장')]); saved = join(tmp, 'a.mybook'); await d.saveAs(saved); const j = JSON.parse(readFileSync(saved)); assert.equal(j.assets.length, 2); assert.ok(!readFileSync(saved, 'utf8').includes('"key"'));
  const [c] = await Promise.all([p.waitForEvent('filechooser'), p.click('dialog >> text=파일에서 열기')]); await c.setFiles(saved); await p.waitForTimeout(700); assert.equal(await p.locator('#editor .ProseMirror .sketch').count(), 1);
  writeFileSync(join(tmp, 'b.txt'), '1장 시작\n첫 문단\n둘째 문단\n2장 끝\n마지막'); await tool('책'); const [c2] = await Promise.all([p.waitForEvent('filechooser'), p.click('dialog >> text=파일에서 열기')]); await c2.setFiles(join(tmp, 'b.txt')); await p.waitForTimeout(500); assert.equal(await p.locator('#chapters li').count(), 2);
});
await step('장을 지우고 되돌린다', async () => { await p.hover('#chapters li >> nth=0'); await p.click('#chapters li >> nth=0 >> text=삭제'); assert.equal(await p.locator('#chapters li').count(), 1); await p.click('#toast button'); assert.equal(await p.locator('#chapters li').count(), 2); assert.match(await text(), /첫 문단/); });
await step('예시 책을 읽기 화면에서 음악과 함께 읽는다', async () => {
  await tool('책'); await p.click('dialog >> text=예시 책'); await p.waitForTimeout(900); assert.equal(await p.locator('.sketch.sel').count(), 0); await p.waitForTimeout(2800); await tool('그림'); await p.waitForTimeout(300); await shot('09-예시책'); await tool('읽기'); await shot('10-표지'); await p.click('.r-cover'); await p.waitForTimeout(3600); await shot('11-읽기'); await p.waitForFunction(() => /♪ 빈 부두$/.test(document.querySelector('.r-now').textContent), null, { timeout: 60000 });
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(3500); await shot('12-읽기2'); await p.waitForFunction(() => /♪ 안개의 노래$/.test(document.querySelector('.r-now').textContent), null, { timeout: 60000 }); await p.keyboard.press('Escape'); assert.equal(await p.locator('.r-book').count(), 0);
});
await step('흐름에서 책 전체에 음악을 입힌다', async () => {
  await tool('흐름'); assert.equal(await p.locator('.cells button').count(), 4); await shot('18-흐름'); await p.click('dialog >> text=닫기');
  await p.click('#editor .ProseMirror p >> nth=0', { position: { x: 30, y: 12 } }); await tool('음악'); await p.click('text=이 표시 지우기'); await tool('흐름'); await p.click('text=책 전체에 음악 입히기'); await p.waitForTimeout(300); assert.equal(await p.locator('.cells .sung').count(), 4); await p.click('dialog >> text=닫기'); assert.match(await p.locator('.chip').first().innerText(), /♪ 쓸쓸함의 주제/); await p.click('#toast button'); await p.waitForTimeout(200); assert.equal(await p.locator('.chip button').count(), 0); await tool('책'); await p.click('dialog >> text=예시 책'); await p.waitForTimeout(500);
});
const exp = async (label) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 90000 }), p.click(`.exports >> text="${label}"`)]); const f = join(tmp, label); await d.saveAs(f); if (SHOTS) await d.saveAs(join(SHOTS, d.suggestedFilename())); return f; };
await step('웹 책으로 내보내고 따로 연다', async () => {
  await tool('내보내기'); await shot('13-내보내기'); const f = await exp('웹 책'), h = join(tmp, 'web.html'); writeFileSync(h, readFileSync(f)); console.log('    크기', (readFileSync(h).length / 1e6).toFixed(1), 'MB');
  const q = await ctx.newPage(); q.on('pageerror', e => errors.push('web ' + e.message)); await q.goto('file://' + h); await q.click('.r-cover'); await q.waitForFunction(() => /♪ 빈 부두$/.test(document.querySelector('.r-now').textContent)); await q.waitForTimeout(3200); if (SHOTS) await q.screenshot({ path: join(SHOTS, '14-웹책.png') }); await q.setViewportSize({ width: 390, height: 780 }); await q.waitForTimeout(600); if (SHOTS) await q.screenshot({ path: join(SHOTS, '15-웹책-휴대폰.png') }); await q.close();
});
await step('전자책의 구성과 XML이 올바르다', async () => {
  const f = await exp('전자책'), raw = readFileSync(f); assert.equal(raw.subarray(30, 38).toString(), 'mimetype'); const z = unzipSync(raw); assert.ok(Object.keys(z).some(k => k.endsWith('.mp3')));
  for (const [k, v] of Object.entries(z)) if (/xhtml|opf|xml$/.test(k)) assert.equal(await p.evaluate(s => new DOMParser().parseFromString(s, 'application/xml').querySelector('parsererror')?.textContent || '', strFromU8(v)), '', k);
});
await step('PDF 판면과 QR 코드', async () => {
  await p.fill('dialog input >> nth=1', 'https://example.com/book.html'); await p.evaluate(() => { const o = HTMLIFrameElement.prototype; window._p = 0; new MutationObserver(() => { const f = document.getElementById('printer'); if (f) f.addEventListener('load', () => { f.contentWindow.print = () => window._p++; }); }).observe(document.body, { childList: true }); });
  await p.click('.exports >> text="PDF, 인쇄"'); await p.waitForFunction(() => window._p > 0); const h = await p.evaluate(() => document.getElementById('printer').srcdoc); const q = await ctx.newPage(); await q.setContent(h); await q.waitForTimeout(500); const pdf = await q.pdf({ preferCSSPageSize: true, printBackground: true }); writeFileSync(join(SHOTS || tmp, 'book.pdf'), pdf); assert.equal(await q.locator('.qr svg').count(), 2); await q.close();
});
await step('좁은 화면에서 가로로 넘치지 않는다', async () => { await p.click('dialog >> text=닫기'); await p.setViewportSize({ width: 390, height: 800 }); await p.waitForTimeout(300); await shot('16-휴대폰'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); });
await step('오류 없이 끝난다', async () => { const e = errors.filter(x => !/429/.test(x)); assert.deepEqual(e, []); });
await b.close();
