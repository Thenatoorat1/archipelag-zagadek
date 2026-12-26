// Test dzikiej Przystani: porządki i pomost przed dalszymi rejsami, stare zapisy bez zmian.
// Uruchom: npm i playwright-core && node tests/home.mjs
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
let bad = 0;
const check = (name, ok, info) => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'BŁĄD'} ${name}${ok ? '' : '  ' + JSON.stringify(info)}`); };
async function open(save, hash = '#pl') {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => { bad++; console.log('BŁĄD strony: ' + e); });
  if (save) await page.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('wyspa-run-v2', s); } }, save);
  await page.goto(base + hash);
  await page.waitForFunction(() => window.__AZ);
  await page.waitForTimeout(700);
  return page;
}
const wait = (page, ms) => page.waitForTimeout(ms);
const card = page => page.evaluate(() => document.querySelector('#card').textContent);
const close = page => page.evaluate(() => { const b = document.querySelector('#mOk') || document.querySelector('#mClose'); if (b) b.click(); });
const dests = page => page.evaluate(() => [...document.querySelectorAll('#card [data-go]')].map(b => +b.dataset.go));
/* walk next to an object and use it */
const use = (page, pick) => page.evaluate(pick => new Promise(res => {
  const A = window.__AZ, o = A.objs.find(q => q.type === pick.type && (!pick.k || q.k === pick.k)); if (!o) return res('brak');
  A.p.target = null; A.interact(o); setTimeout(() => res('ok'), 100);
}), pick);
const gone = (page, type, n) => page.waitForFunction(([t, n]) => window.__AZ.objs.filter(o => o.type === t).length === n, [type, n], { timeout: 30000 }).then(() => true, () => false);
const count = (page, type) => page.evaluate(t => window.__AZ.objs.filter(o => o.type === t).length, type);

let page = await open();
const fresh = await page.evaluate(() => JSON.parse(localStorage.getItem('wyspa-run-v2')));
await page.context().close();
fresh.beacon = { dep: 3, lit: true };
fresh.tools.axe = 1;

/* from the lighthouse a new game can only sail to the Haven */
page = await open(JSON.stringify(fresh));
await page.click('#tCont'); await wait(page, 500); await close(page);
await use(page, { type: 'boat' });
await page.waitForSelector('#card [data-go]', { timeout: 30000 });
check('przed pomostem z latarni płynie się tylko na Przystań', JSON.stringify(await dests(page)) === '[9]', await dests(page));
await close(page);
await page.evaluate(() => window.__AZ.visit(9)); await wait(page, 1500);
const start = await page.evaluate(() => ({ camp: window.__AZ.objs.filter(o => o.type === 'camp').map(o => o.lv), fire: window.__AZ.objs.filter(o => o.type === 'campfire').length, junk: window.__AZ.objs.filter(o => o.type === 'junk').length, nests: window.__AZ.objs.filter(o => o.type === 'vnest').length }));
check('dzika wyspa: nic nie zbudowane, są rzeczy i 4 gniazda', start.camp.every(l => l === 0) && !start.fire && start.junk >= 10 && start.nests === 4, start);
const reach = await page.evaluate(() => window.__AZ.checkLevel ? window.__AZ.objs.filter(o => ['junk', 'vnest', 'camp', 'boat'].includes(o.type)).filter(o => !window.__AZ.walk(o.x, o.y, () => {})).map(o => o.type + ':' + o.k) : []);
check('do każdej rzeczy, gniazda i placu da się dojść', !reach.length, reach);
await wait(page, 4500);
await page.screenshot({ path: process.env.SHOTS ? process.env.SHOTS + '/dzika.png' : '/tmp/az-dzika.png' });
await use(page, { type: 'camp', k: 'dock' });
await page.waitForFunction(() => window.__AZ.modal, null, { timeout: 30000 });
check('na zaśmieconej wyspie nie da się budować', /Najpierw porządki/.test(await card(page)), await card(page));
await close(page);
await use(page, { type: 'boat' });
await page.waitForFunction(() => window.__AZ.modal, null, { timeout: 30000 });
check('łódź bez pomostu nie płynie', (await dests(page)).length === 0 && /Bez pomostu/.test(await card(page)), await card(page));
await close(page);

for (const type of ['junk', 'vnest']) {
  let n = await count(page, type);
  while (n > 0) {
    await page.evaluate(() => { window.__AZ.p.stun = 0; });
    await use(page, { type });
    if (!await gone(page, type, n - 1)) { check(`sprzątanie: ${type}`, false, { left: n }); break; }
    n--; if (await page.evaluate(() => window.__AZ.modal)) await close(page);
  }
}
const inv = await page.evaluate(() => ({ ...window.__AZ.inv }));
check('z porządków starcza na pomost', inv.wood >= 12 && inv.fiber >= 10, inv);
await use(page, { type: 'camp', k: 'shelter' });
await page.waitForFunction(() => window.__AZ.modal, null, { timeout: 30000 });
check('namiot dopiero po pomoście', /Najpierw pomost/.test(await card(page)), await card(page));
await close(page);
await use(page, { type: 'camp', k: 'dock' });
await page.waitForSelector('#cUp:not([disabled])', { timeout: 30000 });
await page.click('#cUp'); await wait(page, 600);
await close(page); await wait(page, 1500);
await page.screenshot({ path: process.env.SHOTS ? process.env.SHOTS + '/pomost.png' : '/tmp/az-pomost.png' });
await use(page, { type: 'boat' });
await page.waitForSelector('#card [data-go]', { timeout: 30000 });
check('po zbudowaniu pomostu można płynąć dalej', (await dests(page)).includes(1), await dests(page));
await page.context().close();

/* a save that already sailed farther is never held back */
const far = JSON.parse(JSON.stringify(fresh)); far.flags.vis3 = 1;
page = await open(JSON.stringify(far));
await page.click('#tCont'); await wait(page, 500); await close(page);
await use(page, { type: 'boat' });
await page.waitForSelector('#card [data-go]', { timeout: 30000 });
check('kto popłynął dalej, pływa jak dawniej', (await dests(page)).includes(1), await dests(page));
await page.context().close();

/* a save with the old camp (made by the previous version of the game) keeps it */
if (process.env.OLDSAVE) {
  page = await open(fs.readFileSync(process.env.OLDSAVE, 'utf8'));
  await page.click('#tCont'); await wait(page, 500); await close(page);
  await page.evaluate(() => window.__AZ.visit(9)); await wait(page, 1500);
  const old = await page.evaluate(() => ({ camp: Object.fromEntries(window.__AZ.objs.filter(o => o.type === 'camp').map(o => [o.k, o.lv])), junk: window.__AZ.objs.filter(o => o.type === 'junk' || o.type === 'vnest').length }));
  check('stary obóz zostaje bez śmieci', old.camp.hearth === 1 && old.camp.dock === 1 && !old.junk, old);
  await use(page, { type: 'boat' });
  await page.waitForSelector('#card [data-go]', { timeout: 30000 });
  check('ze starej Przystani łódź płynie', (await dests(page)).length > 0, await dests(page));
  await page.context().close();
}

/* English */
page = await open(JSON.stringify(fresh), '#en');
await page.click('#tCont'); await wait(page, 500); await close(page);
await page.evaluate(() => window.__AZ.visit(9)); await wait(page, 5600);
await use(page, { type: 'camp', k: 'dock' });
await page.waitForFunction(() => window.__AZ.modal, null, { timeout: 30000 });
const en = await card(page);
check('angielskie teksty', /Clean up first/.test(en) && !/[ąćęłńśźż]/i.test(en), en);
await page.context().close();

await browser.close(); server.close();
console.log(bad ? `\nNIEZALICZONE: ${bad}` : '\nWSZYSTKO OK');
process.exit(bad ? 1 : 0);
