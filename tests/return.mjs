// Test powrotów: ekran tytułowy nie nadpisuje zapisu, obóz rośnie pod nieobecność, seria dni i link Wyspy dnia.
// Uruchom: npm i playwright-core && node tests/return.mjs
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
const ctx = await browser.newContext();
let bad = 0;
const check = (name, ok, info) => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'BŁĄD'} ${name}${ok ? '' : '  ' + JSON.stringify(info)}`); };

/* open a tab; `save` is put into localStorage before the game boots */
async function open(url = '#pl', save) {
  const page = await ctx.newPage();
  page.on('pageerror', e => { bad++; console.log('BŁĄD strony: ' + e); });
  if (save) await page.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('wyspa-run-v2', s); } }, save);
  await page.goto(base + url);
  await page.waitForFunction(() => window.__AZ);
  await page.waitForTimeout(700);
  return page;
}
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('wyspa-run-v2')));
const hide = page => page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); });

let page = await open();
const fresh = await stored(page);
await page.close();
fresh.inv.wood = 99;
const marked = JSON.stringify(fresh);

page = await open('#pl', marked);
await hide(page);
check('ukrycie karty na ekranie tytułowym nie kasuje zapisu', (await stored(page)).inv.wood === 99, (await stored(page)).inv);
await page.click('#tDaily'); await page.waitForTimeout(800);
check('Wyspa dnia z menu nie kasuje zapisu', (await stored(page)).inv.wood === 99, (await stored(page)).inv);
await page.close();

page = await open('?daily#pl', marked);
check('link ?daily nie kasuje zapisu', (await stored(page)).inv.wood === 99, (await stored(page)).inv);
check('link ?daily otwiera Wyspę dnia', await page.evaluate(() => !!window.__AZ.RUN));
await page.close();

/* camp with a garden, saved 16 hours ago */
page = await open('#pl', marked);
await page.click('#tCont');
await page.waitForTimeout(500);
await page.evaluate(() => window.__AZ.visit(9));
await page.waitForTimeout(1500);
await page.evaluate(() => { const g = window.__AZ.objs.find(o => o.type === 'camp' && o.k === 'garden'); g.lv = 1; });
await hide(page);
const camp = await stored(page);
await page.close();
camp.at = Date.now() - 16 * 3600e3;
page = await open('#pl', JSON.stringify(camp));
await page.click('#tCont'); await page.waitForTimeout(800);
const welcome = await page.evaluate(() => document.querySelector('#card').textContent);
check('ekran powrotu pokazuje plony z ogródka', /Witaj z powrotem/.test(welcome) && /Jagody \+6/.test(welcome), welcome.slice(0, 300));
await page.close();

/* streak: two earlier days in a row, then finishing today gives 3 and unlocks the wreath */
page = await open('#pl', marked);
await page.evaluate(() => { const k = n => window.__AZ.dayKey(new Date(Date.now() - n * 864e5));
  localStorage.setItem('az_streak', JSON.stringify({ last: k(1), n: 2, best: 2, log: { [k(2)]: 900, [k(1)]: 950 } })); });
await page.click('#tDaily'); await page.waitForTimeout(800);
await page.evaluate(() => window.__AZ.finishDaily());
await page.waitForTimeout(800);
const done = await page.evaluate(() => document.querySelector('#card').textContent);
check('seria 3 dni i nagroda', /Seria: 3 dni/.test(done) && /Nagroda odblokowana: Wieniec/.test(done), done.slice(0, 300));
await page.click('#dWear'); await page.waitForTimeout(500);
const after = await stored(page);
check('nagroda założona, postęp zachowany', after.look.hat === 'wreath' && after.inv.wood === 99, { hat: after.look.hat, wood: after.inv.wood });

await browser.close(); server.close();
console.log(bad ? `\nNIEZALICZONE: ${bad}` : '\nWSZYSTKO OK');
process.exit(bad ? 1 : 0);
