// Test lotu do plecaka, ozdób Przystani, życia na morzu i widoku rejsu.
// Uruchom: npm i playwright-core && node tests/extras.mjs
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
/* lot do plecaka i świętowanie */
await az(page, () => window.__AZ.add('wood', 3));
check('przedmioty lecą do plecaka', await az(page, () => document.querySelectorAll('.fly').length === 3));
await shot(page, 'lot'); await wait(page, 1200);
check('i znikają po dolocie', await az(page, () => !document.querySelector('.fly')));
await az(page, () => window.__AZ.add('shard', 1)); await wait(page, 600);
check('pierwszy odłamek ma swoją kartę', await az(page, () => !document.querySelector('#party').hidden && /Odłamek/.test(document.querySelector('#party').textContent)));
await shot(page, 'swietowanie'); await wait(page, 2400);
await az(page, () => window.__AZ.add('shard', 1));
check('drugi już nie', await az(page, () => document.querySelector('#party').hidden));

/* żywe morze */
await az(page, () => window.__AZ.walk(12, 29, () => {})); await wait(page, 500);
check('nad morzem latają mewy', await az(page, () => window.__AZ.sea.gulls > 0));
check('z wody wyskakują delfiny', await page.waitForFunction(() => window.__AZ.sea.pod > 0, null, { timeout: 40000 }).then(() => true, () => false));
await wait(page, 500); await shot(page, 'morze');

/* ozdoby: poza Przystanią nie da się ich postawić */
await az(page, () => { const A = window.__AZ; A.inv.dlamp = 1; A.useItem('dlamp'); });
check('ozdoby tylko na Przystani', await az(page, () => !window.__AZ.placing));

/* rejs */
await az(page, () => { window.__AZ.voyage(9, () => window.__AZ.visit(9)); }); await wait(page, 1500);
check('widok rejsu jest na ekranie', await az(page, () => !document.querySelector('#voyage').hidden));
await shot(page, 'rejs'); await wait(page, 4000);
check('po rejsie jesteśmy na Przystani', await az(page, () => window.__AZ.lv === 9 && document.querySelector('#voyage').hidden && !window.__AZ.modal));

/* Przystań po porządkach i z pomostem */
await az(page, () => { const A = window.__AZ; for (const o of A.objs.filter(o => ['junk', 'vnest'].includes(o.type))) { o.dead = true; A.objs.splice(A.objs.indexOf(o), 1); } const d = A.objs.find(o => o.type === 'camp' && o.k === 'dock'); d.lv = 1; A.flags.campOn = 1;
  Object.assign(A.inv, { wood: 20, fiber: 20, berries: 5 }); A.craftTab('Ozdoby'); });
await wait(page, 500); await shot(page, 'warsztat');
check('zakładka Ozdoby ma 4 rzeczy i kolory żagla', await az(page, () => document.querySelectorAll('#card [data-r]').length === 4 && document.querySelectorAll('#card [data-sail]').length === 6));
await page.click('#card [data-sail="3"]');
check('kolor żagla się zapisuje', await az(page, () => window.__AZ.flags.sail === 3));
await close(page);
const placed = [];
for (const k of ['dlamp', 'dflag', 'dflower', 'dbench']) {
  await az(page, k => { window.__AZ.inv[k] = 1; window.__AZ.useItem(k); }, k);
  const at = await az(page, async () => { await new Promise(r => setTimeout(r, 900)); const A = window.__AZ, s = A.placeSpots(A.placing)[0]; return s && { s, scr: A.tileScreen(s[0], s[1]) }; });
  if (at) await page.mouse.click(...at.scr);
  await wait(page, 300);
  placed.push(await az(page, k => window.__AZ.objs.some(o => o.type === k), k));
  await az(page, () => { const p = window.__AZ.p; window.__AZ.walk(Math.round(p.x) + 1, Math.round(p.y) - 1, () => {}); });
  await wait(page, 800);
}
check('wszystkie ozdoby dają się postawić', placed.every(Boolean), placed);
await wait(page, 1000); await shot(page, 'przystan');
await az(page, () => { const A = window.__AZ; A.interact(A.objs.find(o => o.type === 'dflag')); });
await page.waitForSelector('#card [data-dc]', { timeout: 30000 });
await page.click('#card [data-dc="3"]');
check('flaga zmienia kolor', await az(page, () => window.__AZ.objs.find(o => o.type === 'dflag').col === 3));
await page.click('#dTake');
check('ozdobę można zabrać', await az(page, () => !window.__AZ.objs.some(o => o.type === 'dflag') && window.__AZ.inv.dflag === 1));
await page.context().close();

page = await open({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true });
await az(page, () => { window.__AZ.voyage(1, () => window.__AZ.visit(1)); }); await wait(page, 1200);
await shot(page, 'telefon-rejs');
await page.tap('#voyage'); await wait(page, 2000);
check('stuknięcie pomija rejs', await az(page, () => window.__AZ.lv === 1 && !window.__AZ.modal));
await page.context().close();

await browser.close(); server.close();
console.log(bad ? `\nBŁĘDY: ${bad}` : '\nWSZYSTKO OK');
process.exit(bad ? 1 : 0);
