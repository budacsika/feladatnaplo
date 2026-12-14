// Témák: a téma-fájlok teljesek, és a program nem tartalmaz fix színt, ami nem követné a témát
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { loadThemes } from '../build.mjs';

const root = new URL('../', import.meta.url);
const read = p => readFileSync(new URL(p, root), 'utf8');
const defs = css => new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map(m => m[1]));

const themes = loadThemes();
assert.strictEqual(themes[0].id, 'hud', 'az alapértelmezett téma (hud) az első');
assert(themes.length >= 2, 'van legalább egy további téma');
assert.strictEqual(new Set(themes.map(t => t.id)).size, themes.length, 'a téma-azonosítók egyediek');
assert(themes.every(t => t.name.length >= 2), 'minden témának van neve');

// teljesség: minden téma az összes változót megadja (nem marad „lyuk", ami a sötét téma színét örökölné), és nincs ismeretlen változó
const base = defs(themes[0].css), OPTIONAL = new Set(['--mono']);        // a betűtípus nem kötelező: a téma örökli az alapértelmezettet
assert(base.size > 60, 'a hud téma az összes változót tartalmazza: ' + base.size);
for (const t of themes.slice(1)) {
  const d = defs(t.css);
  const missing = [...base].filter(v => !d.has(v) && !OPTIONAL.has(v)), extra = [...d].filter(v => !base.has(v));
  assert.deepStrictEqual(missing, [], `${t.id}: hiányzó változók: ${missing.join(', ')}`);
  assert.deepStrictEqual(extra, [], `${t.id}: ismeretlen változók (elgépelés?): ${extra.join(', ')}`);
}

// minden használt var(--x) definiált (a kategóriák --cc változóját a program állítja soronként)
const src = [read('src/style.css'), read('src/index.template.html'), ...readdirSync(new URL('src/', root)).filter(f => f.endsWith('.js')).map(f => read('src/' + f))].join('\n');
const used = new Set([...src.matchAll(/var\((--[a-z0-9-]+)/g)].map(m => m[1]));
for (const t of themes) for (const v of defs(t.css)) used.add(v);
const undef = [...used].filter(v => !base.has(v) && v !== '--cc');
assert.deepStrictEqual(undef, [], 'nem definiált változó: ' + undef.join(', '));

// nincs fix szín a stíluslapon (a nyomtatási blokkot és a maszkot kivéve), a JS-ben és a sablonban – a kategória-paletta kivétel
const css = read('src/style.css'), pi = css.indexOf('@media print{\n');
let d = 0, pj = pi; for (; pj < css.length; pj++) { if (css[pj] === '{') d++; else if (css[pj] === '}' && --d === 0) break; }
const css2 = (css.slice(0, pi) + css.slice(pj + 1)).replace(/mask-image:[^;}]*/g, '').replace(/-webkit-mask-image:[^;}]*/g, '');
const raw = s => [...s.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d/g)].map(m => m[0]);
assert.deepStrictEqual(raw(css2), [], 'fix szín a style.css-ben (használj változót): ' + raw(css2).join(', '));
for (const f of ['src/dash.js', 'src/timemap.js']) assert.deepStrictEqual(raw(read(f)), [], `fix szín a ${f}-ben (használj változót)`);
const tplRaw = [...read('src/index.template.html').matchAll(/(?:stroke|fill|stop-color)="(?:#[0-9a-fA-F]{3,8}|rgba?\([^"]*)"/g)].map(m => m[0]);
assert.deepStrictEqual(tplRaw, [], 'fix szín az SVG-attribútumokban a sablonban (használj style="…:var(--…)"-t): ' + tplRaw.join(', '));
for (const t of themes) assert.strictEqual(t.css.includes('<'), false, `${t.id}: a téma-fájl nem tartalmazhat HTML-jelet`);

console.log('themes.test ✔');
