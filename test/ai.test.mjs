// AI가 어떤 글을 읽는지, 그림 상자가 제자리에 채워지는지 확인합니다. AI 응답은 흉내 낸 것입니다.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { join } from 'node:path';
const SHOTS = process.env.SHOTS, b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1366, height: 768 }, acceptDownloads: true }), p = await ctx.newPage(), errors = [], calls = []; p.on('pageerror', e => errors.push(e.stack)); p.setDefaultTimeout(8000);
let badKey = false, hold = 0, dead = [];
await ctx.route('https://generativelanguage.googleapis.com/**', async r => {
  const q = r.request().postDataJSON(), sys = q.systemInstruction?.parts[0].text || '', t = q.contents[0].parts[0].text, model = r.request().url().match(/models\/([^:]+)/)[1]; calls.push({ sys, t, model });
  if (badKey) return r.fulfill({ status: 400, json: { error: { message: 'API key not valid. Please pass a valid API key.' } } });
  if (dead.includes(model)) return r.fulfill({ status: 404, json: { error: { message: 'not found' } } });
  if (hold) await new Promise(f => setTimeout(f, hold));
  const out = sys.includes('편집자') ? JSON.stringify(JSON.parse(t.slice(t.indexOf('문단:\n') + 4)).map(x => x + ' 고침')) : sys.includes('공동 집필자') ? '새로 쓴 문단.' : sys.includes('화가') ? JSON.stringify([...Array(12)].map((_, i) => ({ p: [100, 80 + i * 45, 400, 60 + i * 45, 900, 90 + i * 45], w: 4, t: .7, f: false }))) : '네';
  await r.fulfill({ json: { candidates: [{ content: { parts: [{ text: out }] }, finishReason: 'STOP' }] } }).catch(() => {});
});
const wait = ms => p.waitForTimeout(ms), shot = async n => { if (SHOTS) await p.screenshot({ path: join(SHOTS, n + '.png') }); }, tool = t => p.click(`#tools button:text-is("${t}")`), last = () => calls.at(-1).t, body = () => p.$$eval('#editor .page', x => x.map(e => [...e.querySelectorAll('p:not(.picbox p)')].map(q => q.textContent).join('|')));
const step = async (name, f) => { try { await f(); console.log('통과', name); } catch (e) { console.log('실패', name, '\n   ', e.message.split('\n').slice(0, 7).join('\n    ')); process.exitCode = 1; await shot('실패-' + name.replaceAll(' ', '_')); } };
const chapter = async t => { await p.click('#addChapter'); await p.fill('#chapterTitle', t); await p.press('#chapterTitle', 'Enter'); };
await p.goto('file://' + process.cwd() + '/dist/my-book.html'); await p.click('text=새 책 쓰기');

await step('키 없이도 그림 상자를 넣고 바로 그린다', async () => {
  await p.fill('#chapterTitle', '부두'); await p.press('#chapterTitle', 'Enter'); await p.keyboard.type('비가 왔다. 노인은 부두에서 배를 기다렸다.'); await p.keyboard.press('Enter'); await p.keyboard.type('밤이 깊었다.'); await p.locator('#editor p').first().click(); await tool('그림 상자');
  assert.equal(await p.locator('#editor .picbox').count(), 1); await wait(300); assert.deepEqual(await p.$$eval('#editor .page>div:last-child>*', x => x.map(e => e.tagName)), ['P', 'FIGURE', 'P']); await shot('a1-상자');
  await p.click('.picbox .main'); await p.waitForSelector('#editor .sketch canvas'); await wait(3000); assert.equal(await p.locator('#editor .picbox').count(), 0); assert.equal(calls.length, 0); await shot('a2-내장그림');
});
await step('키를 확인하고, 연결되면 하려던 일을 이어서 한다', async () => {
  await tool('글 도우미').catch(() => {}); if (!await p.isVisible('#quick')) await tool('글 도우미'); await p.locator('#editor p').first().click(); await p.click('#quick >> text=오류 고치기'); await shot('a3-연결'); badKey = true; await p.fill('dialog input', ' "ab c\u200bd"\n'); assert.equal(await p.evaluate(() => JSON.parse(localStorage['my-book:settings']).key), 'abcd');
  await p.click('dialog button:text-is("연결하고 계속하기")'); await p.waitForFunction(() => /맞지 않거나/.test(document.querySelector('.keysay').textContent)); badKey = false; await p.click('dialog button:text-is("연결하고 계속하기")'); await p.waitForSelector('.job ins'); assert.match(last(), /노인은 부두에서/); await p.click('text=모두 반영'); assert.match((await body())[0], /기다렸다\. 고침/);
});
await step('빈 쪽에서도 앞쪽 글을 읽는다', async () => {
  await p.click('#addPage'); await wait(300); assert.match(await p.innerText('#target'), /1번째 쪽의 글/); await p.click('#quick >> text=오류 고치기'); await p.waitForSelector('.job ins'); assert.match(last(), /노인은/); await p.click('text=모두 버리기');
  await p.click('#quick >> text=이어 쓰기'); await p.click('text=원고에 넣기'); assert.match(last(), /<앞글>[^]*노인은/); assert.equal((await body())[1], '새로 쓴 문단.');
});
await step('커서가 화면 밖이면 보고 있는 쪽을 읽는다', async () => { await p.locator('#editor p').first().click(); await p.locator('#desk').evaluate(d => d.scrollTo(0, d.scrollHeight)); await wait(400); assert.match(await p.innerText('#target'), /2번째 쪽.*새로 쓴/s); });
await step('제목 칸에 쓴 긴 글을 본문으로 옮겨 읽는다', async () => {
  await p.click('#addChapter'); const long = '달이 뜬 바닷가에서 소년은 오래도록 파도 소리를 들었다. 그리고 아무에게도 말하지 않은 비밀을 하나 떠올렸다.'; await p.fill('#chapterTitle', long); assert.ok(await p.isVisible('#titleHint')); await shot('a4-제목'); await p.click('#quick >> text=오류 고치기'); await p.waitForSelector('.job ins'); assert.ok(last().includes(long)); assert.equal(await p.inputValue('#chapterTitle'), ''); assert.equal((await body())[0], long); assert.ok(!await p.isVisible('#titleHint')); await p.click('text=모두 버리기');
});
await step('빈 장은 앞 장을 읽고 이어 쓴다', async () => { await chapter('새벽'); await p.click('#quick >> text=이어 쓰기'); await p.waitForSelector('.job .draft'); assert.match(last(), /파도 소리/); await p.click('.job >> text=버리기'); });
await step('상자는 앞뒤 글을 AI에 보내고, 그리는 동안 고쳐 써도 제자리에 채운다', async () => {
  await p.locator('#editor p').first().click(); await p.keyboard.type('첫 줄. 등대가 보였다.'); await p.keyboard.press('Enter'); await p.keyboard.type('/그림'); await wait(250); await p.keyboard.press('Enter'); await wait(200); assert.equal(await p.locator('.picbox').count(), 1); await p.keyboard.type('뒷줄. 안개가 걷혔다.'); await wait(400);
  await p.fill('.picbox textarea', '등대 앞의 소년'); await p.selectOption('.picbox select[aria-label=장르]', '수묵화'); hold = 1500; await p.click('.picbox >> text=AI로 그리기'); await p.waitForSelector('.picbox .busy'); await p.locator('#editor p:not(.picbox p)').first().click(); await p.keyboard.press('Home'); await p.keyboard.type('덧붙임. '); await wait(500); await shot('a5-그리는중'); await p.waitForSelector('#editor .sketch canvas'); hold = 0;
  assert.match(last(), /등대 앞의 소년/); assert.match(last(), /등대가 보였다[^]*\[그림이 들어갈 자리\][^]*안개가 걷혔다/); assert.deepEqual(await p.$$eval('#editor .page>div:last-child>*', x => x.slice(0, 3).map(e => e.tagName)), ['P', 'FIGURE', 'P']); assert.match((await body())[0], /^덧붙임/);
});
await step('다른 장을 열어도 그림이 제자리에 들어간다', async () => {
  await p.locator('#editor p:not(.picbox p)').last().click(); await tool('그림 상자'); hold = 1200; await p.click('.picbox >> text=AI로 그리기'); await wait(200); await p.click('#chapters .go >> nth=0'); await wait(1800); hold = 0; await p.click('#chapters .go >> nth=2'); await wait(400); assert.equal(await p.locator('#editor .sketch canvas').count(), 2); assert.equal(await p.locator('.picbox').count(), 0);
});
await step('다시 그리기, 취소, 멈추기, 상자 지우기', async () => {
  await p.click('#editor .sketch canvas >> nth=0'); await p.click('.sel .sk-tools >> text=다시 그리기'); assert.equal(await p.locator('.picbox').count(), 1); await p.click('.picbox >> text=취소'); assert.equal(await p.locator('#editor .sketch canvas').count(), 2);
  await p.click('#editor .sketch canvas >> nth=0'); await p.click('.sel .sk-tools >> text=다시 그리기'); const n = calls.length; await p.click('.picbox >> text=AI로 그리기'); await p.waitForFunction(() => !document.querySelector('.picbox')); assert.equal(calls.length, n + 1);
  await p.locator('#editor p').last().click(); await tool('그림 상자'); hold = 3000; await p.click('.picbox >> text=AI로 그리기'); await p.click('.picbox >> text=멈추기'); hold = 0; await p.click('.picbox >> text=지우기'); assert.equal(await p.locator('.sketch').count(), 2);
});
await step('직접 그리기가 상자에 들어간다', async () => {
  await p.locator('#editor p').last().click(); await tool('그림 상자'); await p.click('.picbox >> text=직접'); const e = await p.locator('.easel').boundingBox(); await p.mouse.move(e.x + 100, e.y + 100); await p.mouse.down(); await p.mouse.move(e.x + 300, e.y + 200, { steps: 8 }); await p.mouse.up(); await p.click('dialog >> text=페이지에 넣기'); assert.equal(await p.locator('#editor .sketch canvas').count(), 3);
});
await step('모델 하나가 막히면 다른 모델로 이어 간다', async () => { dead = ['gemini-3.8-flash']; await p.locator('#editor p').first().click(); await p.click('#quick >> text=오류 고치기'); await p.waitForSelector('.job ins'); assert.equal(calls.at(-1).model, 'gemini-3.6-flash'); dead = []; await p.click('text=모두 버리기'); });
await step('빈 상자는 저장되고, 내보낼 때는 빠진다', async () => {
  await p.locator('#editor p').last().click(); await tool('그림 상자'); await p.fill('.picbox textarea', '남겨 둔 장면'); await p.locator('#editor p:not(.picbox p)').first().click(); await wait(1000); await p.reload(); await wait(800); await p.click('#chapters .go >> nth=2'); await wait(500); assert.equal(await p.inputValue('.picbox textarea'), '남겨 둔 장면');
  for (const t of ['워드', '전자책']) { await tool('내보내기'); await Promise.all([p.waitForEvent('download', { timeout: 40000 }), p.click(`.exports >> text="${t}"`)]); await p.click('dialog >> text=닫기'); }
  await tool('읽기'); await p.click('.r-cover'); await wait(500); assert.equal(await p.locator('#reader .picbox').count(), 0); await p.keyboard.press('Escape');
});
await step('표지에서 그리면 표지 그림이 된다', async () => { await p.click('text=표지 추가'); await p.click('#tabs >> text=그림'); const was = await p.getAttribute('#matter .pic', 'src'); await p.click('text=이 자리에 그리기'); await p.waitForFunction(w => { const i = document.querySelector('#matter .pic'); return i && i.src !== w; }, was); await wait(300); assert.equal(await p.locator('#paneDraw .job').count(), 0); await shot('a6-표지'); });
await step('오류 없이 끝난다', async () => assert.deepEqual(errors, []));
await step('PC의 QR을 아이폰에서 찍어 키를 옮긴다', async () => {
  const KEY = 'AQ.Ab8RN6' + 'kQ7_x-Zt'.repeat(6); let answer = null; const c2 = await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }), m = await c2.newPage(); m.setDefaultTimeout(8000); m.on('pageerror', e => errors.push(e.stack));
  await c2.route('https://generativelanguage.googleapis.com/**', r => { assert.equal(r.request().headers()['x-goog-api-key'], KEY); return answer ? r.fulfill(answer) : r.fulfill({ json: { candidates: [{ content: { parts: [{ text: '네' }] } }] } }); });
  await p.evaluate(() => document.querySelector('dialog').close()); await tool('설정'); await p.fill('dialog input.key', `키: ${KEY}\n`); await p.click('dialog >> text=아이폰으로 키 옮기기'); await shot('q1'); const qr = await p.screenshot(); await p.click('dialog >> text=닫기');
  // 화면을 비스듬히, 흔들리고 물결지게 찍은 사진을 흉내 냅니다.
  const pic = await m.evaluateHandle(() => 0).then(() => p.evaluate(async src => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = 3024; c.height = 4032; const g = c.getContext('2d'); g.fillStyle = '#555'; g.fillRect(0, 0, 3024, 4032); g.translate(1512, 2016); g.transform(1, .06, -.09, 1, 0, 0); g.rotate(.12); g.filter = 'blur(3px)'; g.drawImage(i, -i.width * 1.6, -i.height * 1.8, i.width * 3.2, i.height * 3.2); g.setTransform(1, 0, 0, 1, 0, 0); g.filter = 'none'; g.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < 4032; y += 7) g.fillRect(0, y, 3024, 3); return c.toDataURL('image/jpeg', .85).split(',')[1]; }, 'data:image/png;base64,' + qr.toString('base64')));
  await m.goto('file://' + process.cwd() + '/dist/my-book.html'); await m.click('text=새 책 쓰기'); await m.click('#tools button:text-is("설정")'); const say = re => m.waitForFunction(r => new RegExp(r).test(document.querySelector('.keysay').textContent), re);
  await m.setInputFiles('dialog input[type=file]', { name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(pic, 'base64') }); await say('연결되었습니다'); assert.equal(await m.evaluate(() => JSON.parse(localStorage['my-book:settings']).key), KEY); await m.locator('.keysay').scrollIntoViewIfNeeded(); if (SHOTS) await m.screenshot({ path: join(SHOTS, 'q2.png') });
  const check = () => m.click('dialog button:text-is("연결 확인")');
  answer = { status: 429, json: { error: { message: 'quota' } } }; await check(); await say('키는 맞습니다.*한도'); answer = { status: 403, json: { error: { message: 'x', details: [{ reason: 'API_KEY_IP_ADDRESS_BLOCKED' }] } } }; await check(); await say('IP');
  // 아이폰에서 첫 요청이 'Load failed'로 끊겨도 다시 보내 연결하고, 끝내 안 되면 까닭을 말합니다.
  answer = null; const sent = []; let cut = n => n === 1; await c2.unroute('https://generativelanguage.googleapis.com/**'); await c2.route('https://generativelanguage.googleapis.com/**', r => { const q = r.request(); if (q.method() !== 'POST') return r.abort(); sent.push([new URL(q.url()).searchParams.get('key'), q.headers()['content-type'], q.headers()['x-goog-api-key']]); return cut(sent.length) ? r.abort() : r.fulfill({ json: { candidates: [{ content: { parts: [{ text: '네' }] } }] } }); });
  await check(); await say('연결되었습니다'); assert.deepEqual(sent, [[null, 'application/json', KEY], [KEY, 'text/plain', undefined]]); cut = () => true; await check(); await say('미리보기로 열려'); assert.equal(sent.length, 5);
  await m.fill('dialog input.key', 'AQ.A…x9Zt'); await check(); await say('가려진 키'); await m.setInputFiles('dialog input[type=file]', { name: 'b.png', mimeType: 'image/png', buffer: await m.screenshot() }); await say('QR을 찾지 못했습니다'); await c2.close();
});
await b.close();
