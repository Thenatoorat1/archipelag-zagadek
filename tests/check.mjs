// Automatyczna kontrola rozwiązywalności Archipelagu Zagadek.
// Uruchom: npm i playwright-core && node tests/check.mjs [liczba_dni]
// 1) każda wyspa 0–16: czy z punktu startu da się dojść do wszystkich kluczowych obiektów
//    (NPC, skrzynie, elementy zagadek, łódź, portale), zakładając rozwiązane mosty/lód;
// 2) generator Wyspy dnia: N kolejnych dni, każda wyspa musi przejść kontrolę;
// 3) bot przechodzi dzisiejszą Wyspę dnia prawdziwymi ruchami (BFS + interakcje).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DAYS = +(process.argv[2] || 60);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
const server = http.createServer((q, r) => {
  const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0);
const port = server.address().port;
const exe = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::/.test(m.text())) errors.push(m.text()); });
await page.goto(`http://localhost:${port}/index.html#pl`);
await page.waitForFunction(() => window.__AZ);
let bad = 0;

console.log('— Wyspy 0–16 —');
const lv = await page.evaluate(() => window.__AZ.checkAll());
for (const r of lv) {
  const tag = r.ok ? 'OK ' : 'BŁĄD';
  if (!r.ok) bad++;
  console.log(`${tag} ${String(r.id).padStart(2)} ${r.name.padEnd(22)} cele ${String(r.targets).padStart(3)}  dostępny ląd ${r.reach}%` +
    (r.fail.length ? `  nieosiągalne: ${r.fail.join(' ')}` : '') + (r.chop.length ? `  po wycince lub kładkach: ${r.chop.join(' ')}` : ''));
}

console.log(`— Generator Wyspy dnia: ${DAYS} dni —`);
const gen = await page.evaluate(n => {
  const out = []; const d0 = Date.parse('2026-12-19T00:00:00Z');
  for (let k = 0; k < n; k++) { const key = window.__AZ.dayKey(new Date(d0 + k * 864e5)); const g = window.__AZ.genDaily(key); out.push({ key, ok: g.ok, tries: g.tries, W: g.W, H: g.H, n: g.n, biome: g.biome }); }
  return out;
}, DAYS);
const gBad = gen.filter(g => !g.ok);
bad += gBad.length;
const tries = gen.map(g => g.tries);
console.log(`${gen.length - gBad.length}/${gen.length} wysp rozwiązywalnych; próby ziarna: średnio ${(tries.reduce((a, b) => a + b, 0) / tries.length).toFixed(2)}, max ${Math.max(...tries)}`);
for (const g of gBad) console.log(`BŁĄD ${g.key}: brak rozwiązywalnego wariantu`);
const again = await page.evaluate(() => { const k = window.__AZ.dayKey(); const a = window.__AZ.genDaily(k), b = window.__AZ.genDaily(k); return a.k === b.k && a.W === b.W && a.seed === b.seed; });
if (!again) { bad++; console.log('BŁĄD: to samo ziarno daje różne wyspy'); } else console.log('OK  to samo ziarno = ta sama wyspa');

console.log('— Bot: dzisiejsza Wyspa dnia —');
await page.evaluate(() => window.__AZ.startDaily());
await page.waitForTimeout(500);
const walkTo = async (type, i) => page.evaluate(([type, i]) => new Promise(res => {
  const A = window.__AZ, o = A.objs.filter(q => q.type === type)[i]; if (!o) return res('brak');
  const ok = A.walk(o.x, o.y, () => { A.interact(o); res('ok'); }); if (!ok) res('nie da się dojść');
  setTimeout(() => res('timeout'), 90000);
}), [type, i]);
const nSh = await page.evaluate(() => window.__AZ.RUN.need);
for (let k = 0; k < nSh; k++) {
  const r = await walkTo('shard', 0);
  await page.waitForTimeout(1200);
  await page.evaluate(() => { const A = window.__AZ; if (A.hp < 60) A.p.hp = 100; });
  if (r !== 'ok') { bad++; console.log('BŁĄD odłamek', k, r); }
}
const r2 = await walkTo('socket', 0); await page.waitForTimeout(2500);
const run = await page.evaluate(() => { const R = window.__AZ.RUN; return R && { sh: R.sh, need: R.need, done: R.done, el: Math.round(R.el), faints: R.faints }; });
console.log('oprawa:', r2, JSON.stringify(run));
if (!run || !run.done) { bad++; console.log('BŁĄD: bot nie ukończył Wyspy dnia'); }
const card = await page.evaluate(() => !!document.querySelector('#card img') && document.querySelector('#card img').naturalWidth);
console.log(card ? `OK  karta wyniku ${card}px` : 'BŁĄD: brak karty wyniku'); if (!card) bad++;

if (errors.length) { bad++; console.log('Błędy strony:\n' + errors.slice(0, 10).join('\n')); }
await browser.close(); server.close();
console.log(bad ? `\nNIEZALICZONE: ${bad}` : '\nWSZYSTKO OK');
process.exit(bad ? 1 : 0);
