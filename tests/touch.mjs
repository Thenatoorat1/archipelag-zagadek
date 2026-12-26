// Test sterowania: dotyk (tap = ruch, przeciągnięcie = widok, dwa palce = zoom), mysz i klawisz C.
// Uruchom: npm i playwright-core && node tests/touch.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const types = { '.html': 'text/html', '.mp3': 'audio/mpeg' };
const server = http.createServer((q, r) => {
  const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0);
const url = `http://localhost:${server.address().port}/index.html#pl`;
const exe = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe });
let bad = 0;
const check = (name, ok, info) => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'BŁĄD'} ${name}${ok ? '' : '  ' + JSON.stringify(info)}`); };
const near = (a, b, tol = 3) => Math.abs(a - b) <= tol;

async function open(opts) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.on('pageerror', e => { bad++; console.log('BŁĄD strony: ' + e); });
  await page.goto(url);
  await page.waitForFunction(() => window.__AZ && !window.__AZ.title && !window.__AZ.modal);
  await page.waitForTimeout(1200);
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const state = () => page.evaluate(() => { const A = window.__AZ; return { x: A.p.x, y: A.p.y, pan: A.pan, zoom: A.zoom, marks: A.marks, at: A.toScreen(A.p.x, A.p.y) }; });
  // Punkt na ekranie nad kaflem obok postaci, na który da się wejść.
  const freeTile = () => page.evaluate(() => {
    const A = window.__AZ, X = Math.round(A.p.x), Y = Math.round(A.p.y);
    for (const [dx, dy] of [[2, 0], [0, 2], [-2, 0], [0, -2], [2, 2], [-2, -2], [2, -2], [-2, 2], [3, 0], [0, 3], [-3, 0], [0, -3]]) {
      if (A.objs.some(o => Math.abs(o.x - X - dx) < 1 && Math.abs(o.y - Y - dy) < 1)) continue;
      const [x, y] = A.toScreen(X + dx, Y + dy);
      if (document.elementFromPoint(x, y)?.id === 'c' && A.walkable(X + dx, Y + dy)) return [x, y];
    }
    return null;
  });
  return { ctx, page, touch, state, freeTile };
}
async function drag(t, from, to) {
  await t.touch('touchStart', from);
  for (let i = 1; i <= 8; i++) await t.touch('touchMove', [from[0] + (to[0] - from[0]) * i / 8, from[1] + (to[1] - from[1]) * i / 8]);
}

console.log('— Dotyk —');
{
  const t = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const a = await t.state();
  await drag(t, [200, 400], [120, 340]); await t.touch('touchEnd'); await t.page.waitForTimeout(500);
  const b = await t.state();
  check('przeciągnięcie przesuwa widok', b.pan.x > 40 && b.pan.y > 25, b);
  check('świat jedzie za palcem', near(b.at[0] - a.at[0], -80) && near(b.at[1] - a.at[1], -60), { a: a.at, b: b.at });
  check('przeciągnięcie nie rusza postaci', b.x === a.x && b.y === a.y, { a, b });
  check('pojawia się przycisk powrotu do postaci', await t.page.locator('#ctrBtn').isVisible());

  await t.touch('touchStart', [200, 400]); await t.touch('touchMove', [260, 400]); await t.touch('touchMove', [201, 400]); await t.touch('touchEnd');
  await t.page.waitForTimeout(400);
  const c = await t.state();
  check('przeciągnięcie tam i z powrotem to nie tapnięcie', c.x === b.x && c.y === b.y && c.marks === 0, c);

  const spot = await t.freeTile();
  check('jest wolny kafel do testu', !!spot);
  await t.touch('touchStart', spot); await t.touch('touchMove', [spot[0] + 5, spot[1] + 4]); await t.touch('touchEnd');
  await t.page.waitForTimeout(1800);
  const d = await t.state();
  check('tapnięcie z drżeniem palca prowadzi postać', Math.hypot(d.x - c.x, d.y - c.y) > .5, { c, d });
  check('po tapnięciu kamera wraca do postaci', d.pan.x === 0 && d.pan.y === 0, d.pan);

  await t.touch('touchStart', [150, 400], [250, 400]);
  for (let i = 1; i <= 5; i++) await t.touch('touchMove', [150 - i * 6, 400], [250 + i * 6, 400]);
  const e = await t.state();
  check('dwa palce przybliżają', e.zoom > d.zoom * 1.3, e.zoom);
  await t.touch('touchEnd', [120, 400]);
  const f0 = await t.state();
  for (let i = 1; i <= 6; i++) await t.touch('touchMove', [120 + i * 10, 400]);
  const f = await t.state();
  check('po puszczeniu jednego palca drugi dalej przesuwa, bez skoku', f.pan.x < f0.pan.x - 15 && f.pan.x > f0.pan.x - 90, { f0: f0.pan, f: f.pan });
  await t.touch('touchEnd'); await t.page.waitForTimeout(400);
  const g = await t.state();
  check('koniec gestu dwoma palcami nie rusza postaci', g.x === d.x && g.y === d.y, g);

  await t.touch('touchStart', [200, 400]); await t.touch('touchCancel');
  await t.touch('touchStart', [200, 400]); await t.touch('touchMove', [240, 400]);
  const h = await t.state();
  check('przesuwanie działa po przerwanym dotyku', h.pan.x < g.pan.x - 10, { g: g.pan, h: h.pan });
  await t.touch('touchEnd');
  await t.ctx.close();
}

console.log('— Mysz i klawiatura —');
{
  const t = await open({ viewport: { width: 1280, height: 720 } });
  const m = t.page.mouse, a = await t.state();
  const a0 = a.at;
  await m.move(700, 400); await m.down(); await m.move(600, 340, { steps: 6 }); await t.page.waitForTimeout(100);
  check('kursor pokazuje chwytanie', await t.page.evaluate(() => document.querySelector('#c').style.cursor === 'grabbing'));
  await m.up(); await t.page.waitForTimeout(400);
  const b = await t.state();
  check('przeciągnięcie lewym przyciskiem przesuwa widok za kursorem', near(b.at[0] - a0[0], -100) && near(b.at[1] - a0[1], -60), { a: a0, b: b.at });
  check('przeciągnięcie lewym przyciskiem nie rusza postaci', b.x === a.x && b.y === a.y && b.marks === 0, b);
  await m.move(800, 500, { steps: 4 });
  check('ruch myszy bez przycisku nie przesuwa widoku', (await t.state()).pan.x === b.pan.x);
  const hud = await t.page.locator('.avatar').boundingBox();
  await m.move(300, 300); await m.down(); await m.move(hud.x + 20, hud.y + 20, { steps: 6 }); await m.up();
  const b2 = await t.state(); await m.move(500, 500, { steps: 4 });
  const b3 = await t.state();
  check('puszczenie przycisku nad panelem kończy przesuwanie', b2.pan.x !== b.pan.x && b3.pan.x === b2.pan.x && !(await t.page.evaluate(() => window.__AZ.modal)), { b2: b2.pan, b3: b3.pan });
  await t.page.keyboard.press('c'); await t.page.waitForTimeout(900);
  await m.move(700, 400); await m.down({ button: 'middle' }); await m.move(600, 340, { steps: 6 }); await m.up({ button: 'middle' });
  const c = await t.state();
  check('wciśnięta rolka przesuwa widok', c.pan.x > 40, c.pan);
  await t.page.keyboard.press('c');
  const d = await t.state();
  check('klawisz C wraca do postaci', d.pan.x === 0 && d.pan.y === 0, d.pan);
  await t.page.waitForTimeout(900);
  await m.move(700, 400); await m.down(); await m.move(660, 380, { steps: 4 }); await m.up(); await t.page.waitForTimeout(100);
  const spot = await t.freeTile();
  await m.move(...spot); await m.down(); await m.move(spot[0] + 4, spot[1] + 3); await m.up(); await t.page.waitForTimeout(1500);
  const e = await t.state();
  check('po kliknięciu kamera wraca do postaci', e.pan.x === 0 && e.pan.y === 0, e.pan);
  check('klik prowadzi postać', Math.hypot(e.x - d.x, e.y - d.y) > .5, e);
  await m.wheel(0, -300);
  check('rolka przybliża', (await t.state()).zoom > e.zoom);

  // Chodzenie klawiszami: kierunki względem ekranu, po puszczeniu postać staje.
  const kb = t.page.keyboard;
  for (const rot of [0, 1]) {
    if (rot) { await kb.press('e'); await t.page.waitForTimeout(500); }
    const moved = [];
    for (const [key, sx, sy] of [['w', 0, -1], ['s', 0, 1], ['a', -1, 0], ['d', 1, 0], ['ArrowUp', 0, -1], ['ArrowDown', 0, 1], ['ArrowLeft', -1, 0], ['ArrowRight', 1, 0]]) {
      // Start w tym samym, otwartym miejscu na plaży.
      await t.page.evaluate(() => { const p = window.__AZ.p; p.path = []; p.x = 15; p.y = 26; }); await t.page.waitForTimeout(700);
      const s0 = await t.page.evaluate(() => { const A = window.__AZ; return A.toScreen(A.p.x, A.p.y).map((v, i) => v - A.toScreen(15, 26)[i]); });
      await kb.down(key); await t.page.waitForTimeout(450); await kb.up(key); await t.page.waitForTimeout(700);
      const s1 = await t.page.evaluate(() => { const A = window.__AZ; return { d: A.toScreen(A.p.x, A.p.y).map((v, i) => v - A.toScreen(15, 26)[i]), still: !A.p.path.length, pos: [A.p.x, A.p.y] }; });
      const dx = s1.d[0] - s0[0], dy = s1.d[1] - s0[1], along = dx * sx + dy * sy;
      moved.push({ key, ok: along > 15 && s1.still, dx: Math.round(dx), dy: Math.round(dy), still: s1.still, pos: s1.pos });
    }
    check(`WSAD i strzałki prowadzą w stronę klawisza (obrót ${rot})`, moved.every(m => m.ok), moved.filter(m => !m.ok));
  }
  await kb.press('r'); await t.page.waitForTimeout(300);
  check('klawisz R otwiera warsztat', await t.page.evaluate(() => window.__AZ.modal));
  const w0 = await t.state(); await kb.down('w'); await t.page.waitForTimeout(400); await kb.up('w');
  const w1 = await t.state();
  check('przy otwartym oknie klawisze nie ruszają postaci', w0.x === w1.x && w0.y === w1.y, { w0, w1 });
  await kb.press('Escape');
  await t.ctx.close();
}
await browser.close(); server.close();
console.log(bad ? `\nNIEZALICZONE: ${bad}` : '\nWSZYSTKO OK');
process.exit(bad ? 1 : 0);
