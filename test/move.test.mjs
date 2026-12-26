// 그림 옮기기, 크기 바꾸기, PC 폴더 저장, 휴대폰 화면의 겹침을 확인합니다.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const SHOTS = process.env.SHOTS, srv = createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(readFileSync('dist/my-book.html')); }).listen(0), url = `http://localhost:${srv.address().port}/`;
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] }), errors = [];
let p; const wait = ms => p.waitForTimeout(ms), shot = async n => { if (SHOTS) await p.screenshot({ path: join(SHOTS, n + '.png') }); }, tool = t => p.click(`#tools button:text-is("${t}")`);
const step = async (name, f) => { try { await f(); console.log('통과', name); } catch (e) { console.log('실패', name, '\n   ', e.message.split('\n').slice(0, 7).join('\n    ')); process.exitCode = 1; await shot('실패-' + name.replaceAll(/[ :()×]/g, '_')).catch(() => {}); } };
const open = async o => { const c = await b.newContext({ acceptDownloads: true, ...o }); p = await c.newPage(); p.on('pageerror', e => errors.push(e.stack)); p.setDefaultTimeout(8000); return c; };
const box = s => p.locator(s).first().boundingBox(), fig = () => p.$eval('#editor .sketch', e => ({ w: e.offsetWidth, x: e.offsetLeft - 70, page: [...document.querySelectorAll('#editor .page')].indexOf(e.closest('.page')), prev: e.previousElementSibling?.textContent.slice(0, 6) || '', float: getComputedStyle(e).float, y: e.clientTop }));
const clash = () => p.evaluate(() => { const f = document.querySelector('#editor .sketch').lastElementChild.getBoundingClientRect(), g = document.createRange(); let n = 0; for (const e of document.querySelectorAll('#editor p:not(.picbox p)')) { g.selectNodeContents(e); for (const q of g.getClientRects()) if (Math.min(q.right, f.right) - Math.max(q.left, f.left) > 2 && Math.min(q.bottom, f.bottom) - Math.max(q.top, f.top) > 4) n++; } return n; });
const drag = async (from, dx, dy, steps = 12) => { await p.mouse.move(from.x, from.y); await p.mouse.down(); await p.mouse.move(from.x + dx, from.y + dy, { steps }); await p.mouse.up(); await wait(350); }, mid = r => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

await open({ viewport: { width: 1366, height: 900 } });
await p.addInitScript(() => { window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('내 책', { create: true }); });
await p.goto(url); await p.click('text=새 책 쓰기'); await p.fill('#bookTitle', '바다'); await p.fill('#chapterTitle', '첫 장'); await p.press('#chapterTitle', 'Enter');
for (let i = 1; i < 9; i++) { await p.keyboard.insertText(`${i}번 문단. ` + '바람이 불고 물결이 일었다. 아무도 그 이유를 묻지 않았다. '.repeat(4)); await p.keyboard.press('Enter'); }
await p.locator('#editor p').first().click(); await tool('그림 상자'); await wait(300);
await step('빈 상자를 손잡이로 옮기면 글이 옆으로 흐른다', async () => { await shot('m1'); const f0 = await fig(); await drag(mid(await box('.sk-grip')), -200, 150); const f = await fig(); assert.equal(f.x, 0); assert.equal(f.w, f0.w); assert.ok(f.y > 20, 'y ' + f.y); assert.equal(await clash(), 0); await shot('m2'); });
await step('모서리를 끌어 크기를 바꾼다', async () => { const w = (await fig()).w; await drag(mid(await box('.sk-h.se')), -110, 0); const f = await fig(); assert.ok(Math.abs(f.w - (w - 110)) < 8, `${w} → ${f.w}`); assert.equal(f.float, 'left'); await shot('m3'); });
await step('그림을 그린 뒤 그림을 직접 끌어 옮긴다', async () => { await p.click('.picbox .main'); await p.waitForSelector('#editor .sketch canvas'); await wait(2800); await drag(mid(await box('#editor .sketch canvas')), 400, 120); const f = await fig(); await shot('m4'); assert.equal(Math.round(f.x + f.w), 480); assert.equal(f.float, 'right'); assert.equal(await clash(), 0); await shot('m4'); });
await step('되돌리기 한 번으로 제자리에 돌아간다', async () => { const now = await fig(); await p.click('#tools button[aria-label^="되돌리기"]'); await wait(400); assert.notDeepEqual(await fig(), now); await p.click('#tools button[aria-label^="다시"]'); await wait(400); assert.deepEqual(await fig(), now); });
await step('다음 쪽으로 옮긴다', async () => { const text = () => p.$$eval('#editor p', x => x.map(e => e.textContent).join('').length), n = await text(); await p.locator('#desk').evaluate(d => d.scrollTop = 500); await wait(100); const c = mid(await box('#editor .sketch canvas')), q = await p.locator('#editor .page').nth(1).boundingBox(); await drag(c, -130, q.y + 200 - c.y, 20); assert.equal((await fig()).page, 1); assert.equal(await text(), n); for (const h of await p.$$eval('#editor .page', x => x.map(e => e.offsetHeight))) assert.ok(h <= 919, 'h ' + h); await shot('m5'); });
await step('읽기 화면과 저장에 같은 자리로 남는다', async () => { await wait(900); const f = await fig(); await p.reload(); await wait(900); assert.deepEqual(await fig(), f); await tool('읽기'); await p.click('.r-cover'); await wait(700); assert.equal(await p.$eval('#reader .sketch', e => e.offsetLeft - 70), f.x); await p.keyboard.press('Escape'); });
await step('고른 PC 폴더에 책과 그림을 저절로 저장한다', async () => {
  await p.click('#folder'); await wait(600); await p.locator('#editor p').first().click(); await p.keyboard.type('새글 '); await wait(4500);
  const list = await p.evaluate(async () => { const out = {}; const walk = async (d, at) => { for await (const [n, h] of d.entries()) h.kind === 'directory' ? await walk(h, at + n + '/') : out[at + n] = n.endsWith('.png') ? (await h.getFile()).size : await (await h.getFile()).text(); }; await walk(await (await navigator.storage.getDirectory()).getDirectoryHandle('내 책'), ''); return out; }), k = Object.keys(list);
  assert.equal(k.length, 3, k.join()); assert.match(k.join(), /바다 \(....\)\/책\.mybook/); assert.match(list[k.find(x => /원고/.test(x))], /새글/); assert.ok(list[k.find(x => /png/.test(x))] > 5000); assert.match(await p.innerText('#folder'), /저장됨/);
});
await step('다크 모드와 다른 바탕색을 고르고, 다시 열어도 남는다', async () => {
  const cfg = k => p.evaluate(k => JSON.parse(localStorage['my-book:settings'])[k], k), pick = t => p.click(`dialog button:has-text("${t}")`), bg = () => p.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await tool('화면 색'); await shot('d1'); await pick('다크 모드'); assert.equal(await cfg('desk'), '#2b2d2f'); await shot('d2'); await p.click('dialog >> text=닫기'); await shot('d3'); await tool('화면 색'); await pick('깊은밤'); assert.equal(await bg(), 'rgb(23, 25, 28)'); await pick('밝게'); assert.equal(await cfg('desk'), '#c5d8d3'); await pick('다크 모드'); assert.equal(await cfg('desk'), '#17191c');
  await pick('기기 설정대로'); await p.emulateMedia({ colorScheme: 'light' }); await wait(100); assert.equal(await cfg('desk'), '#c5d8d3'); await p.emulateMedia({ colorScheme: 'dark' }); await wait(100); assert.equal(await cfg('desk'), '#17191c'); await pick('보라'); await pick('미색'); await p.reload(); await wait(700); assert.equal(await bg(), 'rgb(217, 210, 232)'); assert.equal(await cfg('paper'), '#f8f1e0'); await shot('d4');
  // 모든 바탕색에서 글자와 단추가 읽히는지(명암비 4.5 이상) 봅니다.
  await tool('화면 색'); const n = await p.locator('.look').count(); for (let i = 0; i < n; i++) { await p.locator('.look').nth(i).click(); const low = await p.evaluate(() => { const v = k => document.documentElement.style.getPropertyValue(k), L = h => { const c = [1, 3, 5].map(i => { const x = parseInt(h.slice(i, i + 2), 16) / 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }, R = (a, b) => { const [x, y] = [L(v(a)), L(v(b))].sort((p, q) => q - p); return (x + .05) / (y + .05); }; return [['--ui-ink', '--desk'], ['--ink', '--paper'], ['--on-accent', '--accent']].filter(x => R(...x) < 4.5).join('|'); }); assert.equal(low, '', (await p.locator('.look').nth(i).innerText()) + low); } await p.click('dialog >> text=닫기');
});
await p.context().close();

// 화면에 보이는 큰 덩어리와 단추가 서로 겹치거나 화면 밖으로 나가지 않는지 봅니다.
const overlap = () => p.evaluate(() => {
  const vis = e => e?.checkVisibility({ visibilityProperty: true }), R = e => e.getBoundingClientRect(), bad = [];
  const parts = ['#tools', '#stage', '#toc', '#ai', '#tabbar'].map(s => document.querySelector(s)).filter(vis);
  const hit = (a, b) => { const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); return x > 1.5 && y > 1.5; };
  for (let i = 0; i < parts.length; i++) { const r = R(parts[i]); if (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.top < -1) bad.push('밖 ' + parts[i].id); for (let j = i + 1; j < parts.length; j++) if (hit(r, R(parts[j]))) bad.push(parts[i].id + '×' + parts[j].id); }
  for (const box of [document.querySelector('dialog[open]'), document.querySelector('#toc'), document.querySelector('#ai'), document.querySelector('#tabbar'), document.querySelector('.r-bar'), document.querySelector('#picbar')].filter(vis)) {
    const k = [...box.querySelectorAll('button,input,select,textarea,h2,h3,p,label')].filter(e => vis(e) && ![...box.querySelectorAll('button,label,p')].some(q => q !== e && (q.contains(e) || e.contains(q)))); const wide = box.id === 'picbar' ? 1e9 : innerWidth + 1;
    k.forEach((e, i) => { const r = R(e); if (r.right > wide || r.left < -1) bad.push(`밖 ${e.textContent.slice(0, 12) || e.ariaLabel}`); k.slice(i + 1).forEach(f => hit(r, R(f)) && bad.push(`${(e.textContent || e.ariaLabel || e.id).slice(0, 14)}×${(f.textContent || f.ariaLabel || f.id).slice(0, 14)}`)); });
  }
  if (document.documentElement.scrollWidth > innerWidth) bad.push('가로 넘침'); return bad;
});
const PHONES = [['iPhone SE', 375, 667], ['iPhone 16', 393, 852], ['iPhone 16 Pro Max', 440, 956], ['가로', 852, 393]];
for (const [name, width, height] of PHONES) await step(`${name} (${width}×${height}): 모든 화면에서 겹치지 않는다`, async () => {
  const c = await open({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), key = `p-${width}-`, seen = [], look = async n => { await wait(350); const o = await overlap(); if (o.length) seen.push(`${n}: ${o.join(', ')}`); await shot(key + n); }, tab = t => p.tap(`#tabbar >> text="${t}"`);
  await p.goto(url); await look('시작'); await p.tap('text=예시 책 둘러보기'); await wait(900); await look('읽기표지'); await p.tap('.r-cover'); await wait(1200); await look('읽기'); await p.tap('text=읽기 마치기'); await look('원고');
  for (const t of ['차례', '글 AI', '그림', '음악']) { await tab(t); await look(t.replace(' ', '')); } await tab('음악'); await tab('차례'); await p.tap('#front >> text=표지'); await wait(300); await look('표지'); await tab('차례'); await p.tap('#chapters .go >> nth=0'); await wait(400); assert.equal(await p.getAttribute('#app', 'data-toc'), 'off');
  for (const t of ['책', '설정', '화면 색', '내보내기', '흐름', '찾기']) { await tool(t); await look(t); await p.tap('dialog >> text=닫기'); }
  // 손가락으로 그림을 고르고, 끌고, 도구를 씁니다.
  await p.locator('#editor .sketch canvas').first().tap(); await look('그림고름'); assert.ok(await p.isVisible('#picbar .sk-tools')); await p.tap('#picbar >> text=다시 그리기'); await wait(200); await p.tap('.picbox .tap'); await look('상자창'); await p.tap('dialog .main'); await p.waitForSelector('#editor .sketch canvas'); await wait(400);
  const size = await p.$eval('#editor p', e => e.getBoundingClientRect().width / 480 * 17); assert.ok(size >= 12, '글자 ' + size); assert.deepEqual(seen, []); await c.close();
});
await step('오류 없이 끝난다', async () => assert.deepEqual(errors, []));
await b.close(); srv.close();
