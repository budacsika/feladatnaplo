// Kategóriák pure tesztjei (modell, CSV, egyeztetés, feladat- és sablon-CSV)
import assert from 'node:assert/strict';
import { MAX_DESC, PALETTE, catCounts, catsToCSV, ckey, colorOf, defaultCats, findCat, mergeCatsInto, nextColor, normCat, normDesc, parseCats, reconcileCats, seedDesc } from '../src/categories-model.js';
import { parseCSV, rowsToTasks, toCSV } from '../src/csv.js';
import { planGeneration, parseTemplates, templatesToCSV } from '../src/templates-model.js';

// alapértelmezett lista: a 3 kategória, mind különböző színnel
const d = defaultCats();
assert.deepStrictEqual(d.map(c => c.nev), ['Hibakeresés', 'Új fejlesztés', 'Rendszeres']);
assert.strictEqual(new Set(d.map(c => c.szin)).size, 3, 'különböző színek');
assert(d.every(c => c.aktiv === 'igen'));

// név-normalizálás és kulcs
assert.strictEqual(normCat('  Hiba   keresés '), 'Hiba keresés'); assert.strictEqual(normCat('x'.repeat(80)).length, 40);
assert.strictEqual(ckey(' ÚJ  Fejlesztés'), ckey('új fejlesztés'), 'kisbetű / ékezet / szóköz-független');

// CSV körút + hibás szín javítása + duplikátum + fejléc nélküli lista
const custom = { nev: 'Saját; "idézett"', szin: PALETTE[3], aktiv: 'nem', leiras: 'Leírás; pontosvesszővel és "idézettel"' };
const csv = catsToCSV([...d, custom]);
assert(csv.startsWith('﻿nev;szin;aktiv;leiras\r\n'));
const back = parseCats(csv);
assert.deepStrictEqual(back, [...d, custom], 'CSV-körút (a leírással együtt)');
const odd = parseCats('nev;szin;aktiv\r\nHiba;nem-szin;igen\r\nhiba;#ff0000;igen\r\nMásik;#00FF00;0\r\n');
assert.strictEqual(odd.length, 2, 'a kisbetűs duplikátum kimarad');
assert(/^#[0-9a-f]{6}$/.test(odd[0].szin), 'hibás szín helyett paletta-szín'); assert.strictEqual(odd[1].szin, '#00ff00'); assert.strictEqual(odd[1].aktiv, 'nem');
assert.deepStrictEqual(parseCats('Egy\r\nKettő\r\n').map(c => c.nev), ['Egy', 'Kettő'], 'fejléc nélküli lista is jó');
assert.deepStrictEqual(parseCats(''), []);

// színválasztás: az első még nem használt, elfogyás után körbe
assert.strictEqual(nextColor(d), PALETTE[3]); assert.strictEqual(nextColor([]), PALETTE[0]);
assert.strictEqual(nextColor(PALETTE.map(szin => ({ szin }))), PALETTE[0], 'ha minden szín foglalt: körbe');
assert.strictEqual(colorOf('hibakeresés', d), PALETTE[0]); assert.strictEqual(colorOf('ismeretlen', d), '#9fb3c4', 'ismeretlen névre semleges szín'); assert.strictEqual(colorOf('', d), '#9fb3c4');
assert.strictEqual(findCat('  rendszeres', d).nev, 'Rendszeres'); assert.strictEqual(findCat('', d), null);

// egyeztetés: írásmód a listához igazodik, ismeretlen név felkerül, üres marad üres
{
  const cats = defaultCats();
  const items = [{ kategoria: 'hibakeresés ' }, { kategoria: 'Új fejlesztés' }, { kategoria: 'Egyéb  munka' }, { kategoria: '' }, { kategoria: 'egyéb munka' }, {}];
  const r = reconcileCats(items, cats);
  assert.deepStrictEqual(items.map(t => t.kategoria), ['Hibakeresés', 'Új fejlesztés', 'Egyéb munka', '', 'Egyéb munka', undefined]);
  assert.strictEqual(r.renamed, 3); assert.deepStrictEqual(r.added, ['Egyéb munka']);
  assert.strictEqual(cats.length, 4); assert.strictEqual(cats[3].szin, PALETTE[3], 'az új név a következő szabad színt kapja');
  assert.deepStrictEqual(reconcileCats(items, cats), { renamed: 0, added: [] }, 'második futásra nincs változás');
}

// egyesítés: unió, a meglévő sor marad, a törölt nem támad fel
{
  const t = defaultCats(), n = mergeCatsInto(t, [{ nev: 'hibakeresés', szin: '#000000', aktiv: 'nem' }, { nev: 'Új', szin: PALETTE[5], aktiv: 'igen' }, { nev: 'Törölt', szin: PALETTE[6], aktiv: 'igen' }], new Set([ckey('Törölt')]));
  assert.strictEqual(n, 1); assert.deepStrictEqual(t.map(c => c.nev), ['Hibakeresés', 'Új fejlesztés', 'Rendszeres', 'Új']); assert.strictEqual(t[0].szin, PALETTE[0]);
}

// darabszám kategóriánként (a Tároló nélkül)
{
  const m = catCounts([{ kategoria: 'Hibakeresés' }, { kategoria: 'hibakeresés' }, { kategoria: '' }, { kategoria: 'Rendszeres', tarolo: 'igen' }, {}]);
  assert.strictEqual(m.get(ckey('Hibakeresés')), 2); assert.strictEqual(m.get(''), 2); assert.strictEqual(m.get(ckey('Rendszeres')), undefined);
}

// feladat-CSV: a kategória-oszlop körbejár; a régi (oszlop nélküli) fájl üres kategóriával olvasódik; a szóközök egységesednek
{
  const T = (id, kategoria) => ({ id, datum: '2026-11-09', feladat: 'F ' + id, megbizo: '', hatarido: '', statusz: 'nyitott', letrehozva: '2026-11-09T09:00:00', modositva: '2026-11-09T09:00:00', lezarva: '', tarolo: '', kategoria });
  const out = toCSV([T('a', 'Új fejlesztés'), T('b', '')]);
  const r = rowsToTasks(parseCSV(out.replace(/^﻿/, ''), ';'), ';');
  assert.strictEqual(r.kind, 'v2'); assert.deepStrictEqual(r.tasks.map(t => t.kategoria), ['Új fejlesztés', '']);
  const old = 'id;datum;feladat;megbizo;hatarido;statusz;letrehozva;modositva;lezarva;tarolo\r\nx1;2026-11-09;"Régi";;;nyitott;2026-11-09T09:00:00;2026-11-09T09:00:00;;\r\n';
  const ro = rowsToTasks(parseCSV(old, ';'), ';');
  assert.strictEqual(ro.kind, 'v2'); assert.strictEqual(ro.tasks[0].kategoria, '', 'régi fájl: nincs kategória');
  const ws = 'id;datum;feladat;kategoria\r\ny1;2026-11-09;"Sima";"  Új   fejlesztés "\r\n';
  assert.strictEqual(rowsToTasks(parseCSV(ws, ';'), ';').tasks[0].kategoria, 'Új fejlesztés');
}

// sablon: a kategória a CSV-ben megmarad, és a generált feladat örökli
{
  const tpl = { id: 't1', szoveg: 'Havi riport', megbizo: 'Lara', kategoria: 'Rendszeres', szabaly: 'havi_nap', param: 5, elore: 0, ido: '16:30', aktiv: 'igen', utolso: '2026-10-31', modositva: '' };
  const csv = templatesToCSV([tpl]);
  assert(csv.includes(';kategoria'), 'új oszlop a sablon-CSV-ben');
  assert.strictEqual(parseTemplates(csv)[0].kategoria, 'Rendszeres');
  const g = planGeneration([tpl], '2026-11-05', new Set(), '2026-11-05T08:00:00');
  assert.strictEqual(g.items.length, 1); assert.strictEqual(g.items[0].task.kategoria, 'Rendszeres', 'a generált feladat öröklő kategóriát');
  const oldTpl = 'id;szoveg;megbizo;szabaly;param;elore;ido;aktiv;utolso;modositva\r\nt2;Régi;;havi_nap;5;0;16:30;igen;;\r\n';
  assert.strictEqual(parseTemplates(oldTpl)[0].kategoria, '', 'régi sablon-fájl: nincs kategória');
}
// definíciók (leiras): javasolt szöveg a szokásos nevekhez, a régi (leiras oszlop nélküli) fájl betöltésekor; mentett leírást sosem ír felül
{
  assert.strictEqual(seedDesc('Support'), 'Pénztári területen dolgozóknak eseti segítségnyújtás.'); assert.strictEqual(seedDesc(' napi  TEENDŐK'), seedDesc('Napi teendők'));
  assert.strictEqual(seedDesc('Új fejlesztések'), seedDesc('Új fejlesztés')); assert.strictEqual(seedDesc('Valami más'), '');
  assert(d.every(c => c.leiras), 'az alap kategóriáknak van definíciójuk');
  const legacy = parseCats('nev;szin;aktiv\r\nHibakeresés;#ff7a59;igen\r\nNapi teendők;#6aa8ff;igen\r\nsupport;#ff7ac6;igen\r\nmeeting;#ffc233;igen\r\nÉgi csillag;#35e0ff;igen\r\n');
  assert.deepStrictEqual(legacy.map(c => c.leiras), ['Konkrét hibák felderítése.', 'Napi feladatok, jelentések, e-mail és feladatok rendezése, dokumentálás, eseti IT kérések/feladatok elvégzése.', 'Pénztári területen dolgozóknak eseti segítségnyújtás.', 'Megbeszélések, egyeztetések.', ''], 'régi fájl: a szokásos nevek megkapják a javasolt definíciót');
  const withCol = parseCats('nev;szin;aktiv;leiras\r\nHibakeresés;#ff7a59;igen;\r\nmeeting;#ffc233;igen;"Saját  szöveg"\r\n');
  assert.deepStrictEqual(withCol.map(c => c.leiras), ['', 'Saját szöveg'], 'leiras oszlopos fájl: az üres marad üres, a mentett szöveg nem íródik felül');
  assert.strictEqual(normDesc('  sok   szóköz \n'), 'sok szóköz'); assert.strictEqual(normDesc('x'.repeat(500)).length, MAX_DESC);
  const cats = [], it = [{ kategoria: 'Meeting' }, { kategoria: 'Egyéb' }]; reconcileCats(it, cats);
  assert.deepStrictEqual(cats.map(c => c.leiras), ['Megbeszélések, egyeztetések.', ''], 'új név felvételekor a szokásos nevek javasolt definíciót kapnak');
}
console.log('Kategória pure tesztek ✔');
