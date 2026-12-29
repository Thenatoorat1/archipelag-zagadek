// Test lisa, łowienia, albumu i zwiniętych przycisków na telefonie.
// Uruchom: npm i playwright-core && node tests/fox.mjs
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
const base = `http://localhost:${server.address().port}/index.html`;
const exe = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe });
const shots = process.env.SHOTS;
let bad = 0;
const check = (name, ok, info) => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'BŁĄD'} ${name}${ok ? '' : '  ' + JSON.stringify(info)}`); };
async function open(opts) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.on('pageerror', e => { bad++; console.log('BŁĄD strony: ' + e.stack); });
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load|ERR_/.test(m.text())) { bad++; console.log('BŁĄD konsoli: ' + m.text()); } });
  await page.goto(base + '#pl');
  await page.waitForFunction(() => window.__AZ);
  await page.waitForTimeout(800);
  const b = await page.$('#tNew'); if (b && await b.isVisible()) await b.click();
  await page.waitForTimeout(1200);
  return page;
}
const wait = (page, ms) => page.waitForTimeout(ms);
const az = (page, f, a) => page.evaluate(f, a);
const shot = async (page, name) => { if (shots) await page.screenshot({ path: path.join(shots, name + '.png') }); };
const close = page => az(page, () => { const b = document.querySelector('#mOk') || document.querySelector('#mClose'); if (b) b.click(); });

let page = await open({ viewport: { width: 1280, height: 720 } });
check('na pierwszej wyspie czeka głodny lis', await az(page, () => !!window.__AZ.pet.box && !window.__AZ.flags.pet));
await shot(page, 'lis-glodny');
await az(page, () => { window.__AZ.inv.berries = 2; window.__AZ.petTap(); });
check('jagody oswajają lisa', await page.waitForFunction(() => window.__AZ.flags.pet === 1, null, { timeout: 20000 }).then(() => true, () => false));
check('jedna porcja zjedzona', await az(page, () => window.__AZ.inv.berries === 1));
const dist = () => az(page, () => Math.hypot(window.__AZ.pet.x - window.__AZ.p.x, window.__AZ.pet.y - window.__AZ.p.y));
await az(page, () => window.__AZ.walk(20, 22, () => {})); await wait(page, 4500);
/* lis może akurat stać przy wywęszonej pamiątce */
check('lis idzie za postacią', await dist() < 2.5 || await az(page, () => !!window.__AZ.pet.at), await dist());
await shot(page, 'lis-idzie');

/* pamiątka: podejdź w pobliże miejsca, lis biegnie i siada */
const found = await az(page, async () => {
  const A = window.__AZ;
  for (let i = 0; i < 60 && !A.flags.album?.ks?.[0]; i++) await new Promise(r => setTimeout(r, 100));
  const k = A.flags.album.ks[0]; if (!k) return 'brak miejsca';
  A.walk(k[0], k[1], () => {});
  for (let i = 0; i < 300 && !A.pet.at; i++) await new Promise(r => setTimeout(r, 100));
  return A.pet.at ? 'ok' : 'lis nie doszedł';
});
check('lis wywęsza pamiątkę i przy niej siada', found === 'ok', found);
await wait(page, 700); await shot(page, 'lis-weszy');
await az(page, () => window.__AZ.petTap());
check('pamiątkę da się wykopać', await page.waitForFunction(() => window.__AZ.flags.album.keep[0] === 1, null, { timeout: 30000 }).then(() => true, () => false));

/* łowienie */
await az(page, () => { const A = window.__AZ; A.tools().rod = 1; });
const water = await az(page, () => {
  const A = window.__AZ, p = A.p, px = Math.round(p.x), py = Math.round(p.y);
  const lv = A.LVDEF[0];
  for (let r = 1; r < 34; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
    const x = px + dx, y = py + dy; if (x < 0 || y < 0 || x >= lv.W || y >= lv.H || A.walkable(x, y)) continue;
    if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => A.walkable(x + a, y + b))) continue;
    A.fishAt(x, y); if (A.fishing || A.p.path.length) return [x, y];
  }
  return null;
});
check('jest gdzie zarzucić wędkę', !!water, water);
const phase = want => page.waitForFunction(w => window.__AZ.fishing === w, want, { timeout: 30000 }).then(() => true, () => false);
check('najpierw czekanie', await phase('wait'));
check('zacięcie za wcześnie nie daje ryby', await az(page, () => { window.__AZ.hook(); return window.__AZ.fishing === 'wait'; }));
check('spławik w końcu nurkuje', await phase('bite'));
await shot(page, 'branie');
await page.click('#fishBtn');
check('zacięcie w porę łowi i zapisuje w albumie', await az(page, () => !window.__AZ.fishing && Object.keys(window.__AZ.flags.album.fish).length === 1), await az(page, () => window.__AZ.flags.album.fish));
await az(page, w => window.__AZ.fishAt(w[0], w[1]), water);
await phase('bite');
check('przegapione branie kończy łowienie', await page.waitForFunction(() => !window.__AZ.fishing, null, { timeout: 10000 }).then(() => true, () => false));
await wait(page, 200);
check('przycisk łowienia znika', await az(page, () => document.querySelector('#fishBtn').hidden));

await page.keyboard.press('b'); await wait(page, 300);
check('album pokazuje wyspy', await az(page, () => /Wyspa Latarni/.test(document.querySelector('#card').textContent) && /Mosiężny guzik/.test(document.querySelector('#card').textContent)));
await shot(page, 'album-wyspy');
await az(page, () => { const a = window.__AZ.flags.album; for (const k of ['herring', 'gold', 'ray', 'eel']) a.fish[k] = a.fish[k] || { n: 1, max: 30, at: {} }; for (const k of ['rabbit', 'boar', 'crab', 'mara', 'wolf', 'skitter']) a.seen[k] = 1; window.__AZ.openAlbum('fish'); });
await wait(page, 300); await shot(page, 'album-ryby');
await az(page, () => window.__AZ.openAlbum('beast')); await wait(page, 300); await shot(page, 'album-stworzenia');
await close(page);
await az(page, () => window.__AZ.visit(2)); await wait(page, 2000);
check('oswojony lis schodzi też do jaskini', await az(page, () => !!window.__AZ.pet.box));
await az(page, () => window.__AZ.visit(7)); await wait(page, 2000);
check('na Księżyc lis nie leci', await az(page, () => !window.__AZ.pet.box));
await page.context().close();

/* telefon */
page = await open({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true });
const shown = () => az(page, () => [...document.querySelectorAll('.zoom button')].filter(b => b.offsetParent || getComputedStyle(b).display !== 'none').map(b => b.id));
check('na telefonie z boku jest jeden przycisk', (await shown()).join() === 'moreBtn', await shown());
await shot(page, 'telefon-start');
await page.tap('#moreBtn'); await wait(page, 300);
check('⋯ rozwija resztę', (await shown()).length >= 8, await shown());
await shot(page, 'telefon-rozwiniete');
await page.tap('#albBtn'); await wait(page, 300);
check('album otwiera się z telefonu i zwija przyciski', await az(page, () => !document.querySelector('#modal').hidden && !document.querySelector('.zoom').classList.contains('open')));
await shot(page, 'telefon-album');
await close(page); await wait(page, 9000);
check('cel zwija się po kilku sekundach', await az(page, () => document.querySelector('#goal').classList.contains('mini')));
await shot(page, 'telefon-cel-zwiniety');
await page.tap('#goal');
check('stuknięcie rozwija cel', await az(page, () => !document.querySelector('#goal').classList.contains('mini')));
await az(page, () => window.__AZ.visit(1)); await wait(page, 1900); await shot(page, 'telefon-wyspa');
await page.context().close();

await browser.close(); server.close();
console.log(bad ? `\nBŁĘDY: ${bad}` : '\nWSZYSTKO OK');
process.exit(bad ? 1 : 0);
