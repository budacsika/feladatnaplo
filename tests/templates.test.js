// Ismétlődő feladatok modellje (src/templates-model.js) – DOM nélkül
import assert from 'node:assert';
import { describeRule, dueDates, holidays, isWorkday, mergeTemplatesInto, nextDue, parseTemplates, planGeneration, templatesToCSV } from '../src/templates-model.js';

const T = (o = {}) => ({ id: 'a1', szoveg: 'Havi riport', megbizo: 'Számvitel', szabaly: 'havi_munkanap', param: 5, elore: 0, ido: '16:30', aktiv: 'igen', utolso: '', modositva: '', ...o });

// munkanapok: hétvége + törvényes ünnepek (húsvét 2026: ápr. 5.)
assert(holidays(2026).has('2026-04-03') && holidays(2026).has('2026-04-06') && holidays(2026).has('2026-05-25'), 'nagypéntek, húsvéthétfő, pünkösdhétfő');
assert(!isWorkday('2026-04-06') && !isWorkday('2026-10-23') && !isWorkday('2026-11-01') && !isWorkday('2026-11-07'));
assert(isWorkday('2026-11-02') && isWorkday('2026-11-30'));

// szabályok
assert.deepStrictEqual(dueDates(T(), '2026-11-01', '2026-11-30'), ['2026-11-06'], 'nov. 5. munkanapja (nov. 1. vasárnap + ünnep)');
assert.deepStrictEqual(dueDates(T(), '2026-12-01', '2026-12-31'), ['2026-12-07'], 'dec. 5. munkanapja');
assert.deepStrictEqual(dueDates(T({ szabaly: 'havi_utolso_munkanap', param: 0 }), '2026-10-01', '2026-12-31'), ['2026-10-30', '2026-11-30', '2026-12-31']);
assert.deepStrictEqual(dueDates(T({ szabaly: 'havi_nap', param: 31 }), '2027-02-01', '2027-03-31'), ['2027-02-28', '2027-03-31'], 'a 31. február végére csúszik');
assert.deepStrictEqual(dueDates(T({ szabaly: 'heti', param: 1 }), '2026-11-23', '2026-11-29'), ['2026-11-23']);
assert.strictEqual(dueDates(T({ szabaly: 'napi_munkanap', param: 0 }), '2026-11-23', '2026-11-29').length, 5, 'hétvége kimarad');
assert.strictEqual(nextDue(T({ szabaly: 'havi_nap', param: 15 }), '2026-11-16'), '2026-12-15');

// generálás: előre-létrehozás
let p = planGeneration([T({ elore: 3 })], '2026-11-03', new Set(), '2026-11-03T08:00:00');
assert.strictEqual(p.items.length, 1); const k = p.items[0].task;
assert.strictEqual(k.id, 's_a1_2026-11-06'); assert.strictEqual(k.datum, '2026-11-03', 'a létrehozás napjára kerül'); assert.strictEqual(k.hatarido, '2026-11-06T16:30');
assert.strictEqual(k.feladat, 'Havi riport'); assert.strictEqual(k.megbizo, 'Számvitel'); assert.strictEqual(k.statusz, 'nyitott');
assert.strictEqual(p.upto.get('a1'), '2026-11-06');
assert.strictEqual(planGeneration([T({ elore: 3 })], '2026-11-02', new Set(), 'x').items.length, 0, 'még korai');
assert.strictEqual(planGeneration([T({ elore: 3, utolso: '2026-11-06' })], '2026-11-04', new Set(), 'x').items.length, 0, 'feldolgozott nap után nem jön újra');
assert.strictEqual(planGeneration([T({ elore: 3 })], '2026-11-03', new Set(['s_a1_2026-11-06']), 'x').items.length, 0, 'azonos azonosító: nem duplázódik');
// pótlás szabadság után: kis ablakon belül igen, azon túl nem
p = planGeneration([T({ utolso: '2026-10-08' })], '2026-11-12', new Set(), 'x');
assert.strictEqual(p.items.length, 1); assert.strictEqual(p.items[0].task.hatarido, '2026-11-06T16:30'); assert.strictEqual(p.items[0].task.datum, '2026-11-12', 'lejárt határidővel, mára');
assert.strictEqual(planGeneration([T({ utolso: '2026-10-08' })], '2026-11-25', new Set(), 'x').items.length, 0, 'a régi esedékesség már nem pótlódik');
// új sablon: nem hoz létre múltbeli esedékességet
assert.strictEqual(planGeneration([T({ szabaly: 'heti', param: 5 })], '2026-11-23', new Set(), 'x').items.length, 0, 'hétfőn létrehozott pénteki sablon: a múlt pénteket nem pótolja');
// napi: csak aznapra, hétvégén semmi
assert.strictEqual(planGeneration([T({ szabaly: 'napi_munkanap', param: 0 })], '2026-11-28', new Set(), 'x').items.length, 0);
assert.strictEqual(planGeneration([T({ szabaly: 'napi_munkanap', param: 0 })], '2026-11-30', new Set(), 'x').items.length, 1);
assert.strictEqual(planGeneration([T({ aktiv: 'nem', elore: 3 })], '2026-11-03', new Set(), 'x').items.length, 0, 'inaktív sablon nem generál');
assert.strictEqual(planGeneration([T({ ido: '' })], '2026-11-06', new Set(), 'x').items[0].task.hatarido, '2026-11-06', 'idő nélkül: csak dátum');

// leírás
assert.strictEqual(describeRule(T({ elore: 3 })), 'minden hónap 5. munkanapján, 3 nappal előtte jelenik meg, határidő 16:30');
assert.strictEqual(describeRule(T({ szabaly: 'heti', param: 5, ido: '' })), 'hetente pénteken, határidő a nap vége');

// CSV kör: pontosvessző, idézőjel; hibás sorok kimaradnak
const list = [T({ szoveg: 'KSH; "havi" jelentés', param: 3 }), T({ id: 'b2', szabaly: 'heti', param: 2, aktiv: 'nem', utolso: '2026-11-24', modositva: '2026-11-20T10:00:00' })];
const csv = templatesToCSV(list); assert(csv.startsWith('﻿id;szoveg;megbizo;szabaly;param;elore;ido;aktiv;utolso;modositva;kategoria\r\n'));
assert.deepStrictEqual(parseTemplates(csv), list.map(t => ({ kategoria: '', ...t })), 'oda-vissza azonos');
assert.strictEqual(parseTemplates(csv + 'x9;;;havi_nap;99;0;;igen;;\r\nx8;Jó;;ismeretlen;1;0;;igen;;\r\nx7;Idő;;napi_munkanap;;0;25:99;igen;;\r\n').length, 3, 'hibás sorok kimaradnak, a rossz idő üres lesz');
assert.strictEqual(parseTemplates(csv + 'x7;Idő;;napi_munkanap;;0;25:99;igen;;\r\n')[2].ido, '');
assert.deepStrictEqual(parseTemplates(''), []);

// összefésülés: újabb módosítás nyer, az utolsó feldolgozott nap a későbbi; törölt nem tér vissza
const mine = [T({ utolso: '2026-11-06', modositva: '2026-11-01T09:00:00' })];
let n = mergeTemplatesInto(mine, [T({ szoveg: 'Átírt', utolso: '2026-10-01', modositva: '2026-11-10T09:00:00' })], new Set());
assert.strictEqual(n, 1); assert.strictEqual(mine[0].szoveg, 'Átírt'); assert.strictEqual(mine[0].utolso, '2026-11-06', 'az utolsó feldolgozott nap nem megy vissza');
n = mergeTemplatesInto(mine, [T({ szoveg: 'Régebbi', utolso: '2026-12-07', modositva: '2026-11-02T09:00:00' })], new Set());
assert.strictEqual(mine[0].szoveg, 'Átírt', 'a régebbi módosítás nem írja felül'); assert.strictEqual(mine[0].utolso, '2026-12-07', 'de a későbbi feldolgozott nap átvehető');
assert.strictEqual(mergeTemplatesInto(mine, [T({ id: 'zz' })], new Set(['zz'])), 0); assert.strictEqual(mine.length, 1);
assert.strictEqual(mergeTemplatesInto(mine, [T({ id: 'new1' })], new Set()), 1); assert.strictEqual(mine.length, 2);

console.log('Sablon pure tesztek ✔');
