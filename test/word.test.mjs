// 워드 수준의 편집 기능을 실제 브라우저로 확인합니다.
import { chromium } from 'playwright-core';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
const SHOTS = process.env.SHOTS, tmp = mkdtempSync(join(tmpdir(), 'mybook-'));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1366, height: 768 }, acceptDownloads: true }), p = await ctx.newPage(), errors = []; p.setDefaultTimeout(6000);
p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
const shot = async n => { if (SHOTS) await p.screenshot({ path: join(SHOTS, n + '.png') }); }, wait = ms => p.waitForTimeout(ms);
const step = async (name, f) => { try { await f(); console.log('통과', name); } catch (e) { console.log('실패', name, '\n   ', e.message.split('\n').slice(0, 7).join('\n    ')); process.exitCode = 1; await shot('실패-' + name.replaceAll(' ', '_')); await p.keyboard.press('Escape'); } };
const paras = () => p.$$eval('#editor .page p', x => x.map(e => e.textContent)), pages = () => p.$$eval('#editor .page', x => x.map(e => e.offsetHeight)), html = () => p.locator('#editor .ProseMirror').innerHTML(), tool = t => p.click(`#tools button:text-is("${t}")`), tip = t => p.click(`#tools [title^="${t}"]`);
const chapter = async t => { await p.click('#addChapter'); await p.fill('#chapterTitle', t); await p.press('#chapterTitle', 'Enter'); };
await p.goto('file://' + process.cwd() + '/dist/my-book.html'); await p.click('text=새 책 쓰기');

const LONG = Array.from({ length: 90 }, (_, i) => `${i + 1}번 문장입니다. 엔터를 치지 않고 계속 씁니다.`).join(' ');
await step('긴 장 제목이 여러 줄로 넘어간다', async () => { await p.fill('#chapterTitle', '아주 긴 장 제목을 쓰면 줄이 저절로 넘어가야 합니다 '.repeat(3)); assert.ok(await p.$eval('#chapterTitle', e => e.scrollWidth <= e.clientWidth && e.offsetHeight > 60)); await p.press('#chapterTitle', 'Enter'); });
await step('엔터 없이 쓴 긴 문단이 줄 단위로 다음 쪽에 이어진다', async () => {
  await p.keyboard.insertText(LONG); await wait(500); const h = await pages(); assert.ok(h.length >= 3 && h.every(x => x === 918), String(h)); assert.equal((await paras()).join(''), LONG); await shot('w1-긴문단');
  const a = await p.$eval('#editor .page p', e => getComputedStyle(e).textAlign); assert.equal(a, 'justify');
});
await step('앞을 지우면 뒤 쪽의 글이 당겨 오고, 되돌리면 돌아간다', async () => {
  const n = (await pages()).length; await p.locator('#editor p').first().click({ position: { x: 100, y: 10 } }); for (let i = 0; i < 18; i++) await p.keyboard.press('Shift+ArrowDown'); await p.keyboard.press('Delete'); await wait(500); assert.ok((await pages()).length < n); await p.keyboard.press('Control+z'); await wait(500); assert.equal((await paras()).join(''), LONG); assert.equal((await pages()).length, n);
});
await step('쪽 경계에서 지우기와 엔터가 자연스럽다', async () => {
  const s = p.locator('#editor .page').nth(1).locator('p').first(); await s.click({ position: { x: 1, y: 8 } }); await wait(300); await p.keyboard.press('Home'); await wait(80); await p.keyboard.press('Backspace'); await wait(400); assert.equal((await paras()).join('').length, LONG.length - 1);
  await p.keyboard.press('Control+z'); await wait(400); assert.equal((await paras()).join(''), LONG);
});
await step('글꼴, 크기, 색, 형광펜, 첨자를 바꾸고 다시 열어도 남는다', async () => {
  await chapter('서식'); await p.keyboard.type('첫째 문단입니다.'); await p.keyboard.press('Enter'); await p.keyboard.type('둘째 문단입니다.'); await p.keyboard.press('Shift+Home'); await wait(250);
  await p.selectOption('#tools select[aria-label="글꼴"]', { label: '맑은 고딕' }); await p.selectOption('#tools select[aria-label^="글자 크기"]', '18'); await tip('글자 색'); await p.click('#pop button[title="#1f6d80"]'); await tip('형광펜'); await p.click('#pop button[title="#c9e2fa"]'); await tip('굵게'); await wait(150); await shot('w2-서식');
  assert.equal(await p.$eval('#tools select[aria-label^="글자 크기"]', e => e.value), '18'); await wait(900); await p.reload(); await wait(700); await p.click('#chapters li >> nth=1 >> .go'); await wait(300);
  const h = await html(); for (const x of ['Malgun Gothic', 'rgb(31, 109, 128)', 'rgb(201, 226, 250)', '<strong>']) assert.ok(h.includes(x), x + '\n' + h.slice(0, 500)); const px = await p.$eval('#editor strong', e => parseFloat(getComputedStyle(e).fontSize)); assert.ok(Math.abs(px - 25.9) < .2, px);
});
await step('서식 복사와 서식 지우기', async () => {
  const second = p.locator('#editor p').nth(1), first = p.locator('#editor p').first(); await second.click({ position: { x: 60, y: 12 } }); await wait(200); await tool('서식 복사'); const r = await first.boundingBox(); await p.mouse.move(r.x + 22, r.y + 16); await p.mouse.down(); await p.mouse.move(r.x + 130, r.y + 16, { steps: 6 }); await p.mouse.up(); await wait(200);
  assert.match(await first.innerHTML(), /Malgun/); await p.keyboard.press('Control+a'); await tool('서식 지우기'); await wait(150); assert.doesNotMatch(await html(), /Malgun|<strong>/);
});
await step('정렬, 줄 간격, 들여쓰기, 목록', async () => {
  await p.locator('#editor p').first().click(); await wait(200); await tip('가운데 맞춤'); await p.selectOption('#tools select[aria-label="줄 간격"]', '2.6'); await tip('들여쓰기'); const f = await p.locator('#editor p').first().getAttribute('style'); assert.match(f, /center/); assert.match(f, /2\.6/); assert.match(f, /margin-left/);
  await p.locator('#editor p').nth(1).click(); await wait(100); await p.keyboard.press('End'); await p.keyboard.press('Enter'); await p.keyboard.type('- 하나'); await p.keyboard.press('Enter'); await p.keyboard.press('Tab'); await p.keyboard.type('안쪽'); await wait(200); assert.equal(await p.locator('#editor ul ul li').count(), 1); await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); 
});
await step('"/" 메뉴로 표와 장면 구분을 넣고 표 도구를 쓴다', async () => {
  await p.keyboard.type('/표'); await wait(200); await shot('w3-슬래시'); await p.keyboard.press('Enter'); await wait(200); assert.equal(await p.locator('#editor table').count(), 1); await p.keyboard.type('이름'); await p.keyboard.press('Tab'); await p.keyboard.type('나이'); await wait(200); await p.click('#bubble >> text=행 추가'); assert.equal(await p.locator('#editor tr').count(), 4); await shot('w4-표');
});
await step('선택하면 도구가 뜨고 메모를 붙인다', async () => { await p.locator('#editor p').first().dblclick(); await wait(300); assert.ok(await p.isVisible('#bubble')); await p.click('#bubble >> text=메모'); await p.fill('#pop textarea', '이 낱말 다시 보기'); await shot('w5-메모'); await p.click('text=메모 저장'); assert.equal(await p.locator('#editor .memo').count(), 1); });
await step('번호 목록과 인용이 쪽을 넘어도 번호가 이어진다', async () => {
  await chapter('목록'); await p.keyboard.type('1. 첫 항목'); for (let i = 2; i < 45; i++) { await p.keyboard.press('Enter'); await p.keyboard.insertText(`${i}째 항목`); } await wait(600); const o = await p.$$eval('#editor ol', x => x.map(e => [e.start, e.children.length])); assert.ok(o.length >= 2, JSON.stringify(o)); assert.equal(o[1][0], o[0][1] + 1); assert.equal(o.reduce((n, x) => n + x[1], 0), 44); assert.ok((await pages()).every(x => x <= 920), String(await pages()));
});
await step('표지, 차례, 마지막 장을 더하고 꾸민다', async () => {
  await p.fill('#bookTitle', '바람이 머무는 집'); await p.click('text=표지 추가'); await p.fill('#paneMatter label:has-text("부제") input', '네 계절의 기록'); await p.fill('#paneMatter label:has-text("지은이") input', '김하늘');
  for (const l of ['제목 먼저', '가운데', '그림 가득', '아래 띠', '세로쓰기', '원고지']) { await p.click(`#paneMatter .chips >> text="${l}"`); await wait(80); assert.match((await p.locator('#matter .cover').innerText()).replace(/\s/g, ''), /바람이머무는집/); assert.ok(await p.evaluate(() => { const r = document.querySelector('#matter .cover').getBoundingClientRect(), a = document.querySelector('#matter .a').getBoundingClientRect(); return a.top > r.top + r.height * .75 && a.bottom < r.bottom; }), `${l}: 지은이는 표지 아래쪽`); if (SHOTS) await p.locator('#matter .cover').screenshot({ path: join(SHOTS, `c-${l}.png`) }); }
  await p.click('text=차례 추가'); await wait(200); assert.equal(await p.locator('#matter .toc li').count(), 3); await shot('w6-차례'); await p.click('text=마지막 장 추가'); await p.fill('#paneMatter label:has-text("글") textarea', '읽어 주셔서 고맙습니다.'); await wait(150); assert.match(await p.locator('#matter').innerText(), /김하늘/); await shot('w7-마지막장'); await p.click('#chapters .go >> nth=0'); assert.ok(await p.isVisible('#editor'));
});
let docx;
await step('워드 파일로 내보내고 다시 가져온다', async () => {
  await tool('내보내기'); const [d] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.click('.exports >> text="워드"')]); docx = join(tmp, 'a.docx'); await d.saveAs(docx); if (SHOTS) await d.saveAs(join(SHOTS, 'book.docx')); const x = strFromU8(unzipSync(readFileSync(docx))['word/document.xml']); assert.match(x, /바람이 머무는 집|네 계절|첫째 문단/); assert.doesNotMatch(x, /다시 보기/); assert.match(x, /w:tbl>/); await p.click('dialog >> text=닫기');
  await tool('책'); const [c] = await Promise.all([p.waitForEvent('filechooser'), p.click('dialog >> text=파일에서 열기')]); await c.setFiles(docx); await wait(1800); const t = await p.locator('#chapters li').allInnerTexts(); assert.ok(t.some(x => x.includes('서식')), t.join('|')); await p.click('#chapters .go:text-is("서식")'); assert.equal(await p.locator('#editor table').count(), 1);
});
await step('이전 버전을 남기고 되돌린다', async () => { await p.click('#chapters .go >> nth=1'); await p.locator('#editor p').first().click(); await tool('책'); await p.click('text=이전 버전'); await p.click('text=지금 상태 남기기'); await wait(200); await p.click('dialog >> text=닫기'); await p.locator('#editor p').first().click(); await p.keyboard.type('지울글'); await wait(700); await tool('책'); await p.click('text=이전 버전'); await shot('w8-버전'); await p.click('dialog >> text=이 버전으로 >> nth=0'); await wait(500); assert.doesNotMatch((await paras()).join(''), /지울글/); });
await step('배율과 좁은 창에서도 줄바꿈이 같다', async () => { await p.click('#chapters .go >> nth=0'); await wait(300); const a = await pages(), t = await paras(); await p.setViewportSize({ width: 820, height: 700 }); await wait(400); assert.ok(await p.$eval('#paper', e => +e.style.zoom < 1)); await p.locator('#editor p').first().click({ position: { x: 40, y: 8 } }); await p.keyboard.type('가'); await wait(400); await p.keyboard.press('Backspace'); await wait(400); assert.deepEqual(await paras(), t); assert.equal((await pages()).length, a.length); await shot('w9-좁은창'); });
await step('오류 없이 끝난다', async () => assert.deepEqual(errors, []));
await b.close();
