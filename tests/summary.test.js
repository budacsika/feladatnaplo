// Összefoglaló modell, szöveg és CSV (src/summary.js) – DOM nélkül
import assert from 'node:assert';
import { summaryCSV, summaryModel, summaryText } from '../src/summary.js';
import { monthDays } from '../src/util.js';

const T = (id, o) => ({ id, datum: '2026-11-09', feladat: 'F ' + id, megbizo: '', hatarido: '', statusz: 'nyitott', letrehozva: '', modositva: '', lezarva: '', tarolo: '', ...o });
const tasks = [
  T('t1', { feladat: 'Havi riport #havi', megbizo: 'Kiss Anna', statusz: 'kesz', lezarva: '2026-11-10T10:00:00', kategoria: 'Rendszeres' }),
  T('t2', { feladat: 'Adatkérés', megbizo: 'kiss  anna', statusz: 'kesz', lezarva: '2026-11-20T09:00:00', kategoria: 'Hibakeresés' }),
  T('t3', { feladat: 'KSH jelentés', megbizo: 'Nagy Béla', statusz: 'kesz', lezarva: '2026-11-12T12:00:00', kategoria: 'Új fejlesztés' }),
  T('t4', { feladat: 'Belső teendő', statusz: 'kesz', lezarva: '2026-11-12T13:00:00' }),
  T('t5', { feladat: 'Függő ügy', megbizo: 'Kiss Anna', datum: '2026-11-15', hatarido: '2026-11-27T16:30', kategoria: 'Hibakeresés' }),
  T('t6', { feladat: 'Később zárult', megbizo: 'Nagy Béla', datum: '2026-11-20', statusz: 'kesz', lezarva: '2026-12-02T10:00:00' }),
  T('t7', { feladat: 'Októberi', megbizo: 'Kiss Anna', datum: '2026-10-05', statusz: 'kesz', lezarva: '2026-10-06T10:00:00' }),
  T('t8', { feladat: 'Tárolt', tarolo: 'igen' }),
  T('t9', { feladat: 'Decemberi', datum: '2026-12-03' }),
  T('t10', { feladat: '=SUM(A1:A2) képlet', megbizo: 'Nagy Béla', statusz: 'kesz', lezarva: '2026-11-13T11:00:00' }),
  T('t11', { feladat: 'Régebbről nyitva', megbizo: 'Nagy Béla', datum: '2026-09-01' })
];
const S = (id, task, a, b) => ({ id, feladat_id: task, kezdet: a, veg: b, idotartam_mp: (Date.parse(b) - Date.parse(a)) / 1000, ok: 'szunet' });
const sessions = [S('s1', 't1', '2026-11-10T09:00:00', '2026-11-10T10:00:00'), S('s2', 't1', '2026-11-10T11:00:00', '2026-11-10T11:30:00'), S('s3', 't5', '2026-11-16T09:00:00', '2026-11-16T09:20:00'), S('s4', 't3', '2026-11-12T09:00:00', '2026-11-12T09:45:00')];
const days = monthDays(0, new Date(2026, 10, 15)).days, NOW = new Date(2026, 11, 3, 8).getTime();

const m = summaryModel(tasks, sessions, days, NOW);
assert.strictEqual(m.from, '2026-11-01'); assert.strictEqual(m.to, '2026-11-30');
assert.strictEqual(m.doneN, 5, 'kész az időszakban: t1,t2,t3,t4,t10 (az októberi, a decemberben lezárt és a tárolt kimarad)');
assert.deepStrictEqual(m.groups.map(g => [g.name, g.done.length, g.open.length]), [['Nagy Béla', 2, 2], ['Kiss Anna', 2, 1], ['', 1, 0]], 'csoportok: több kész elöl, megbízó nélküli a végén; kisbetű/szóköz egy megbízó');
assert.strictEqual(m.openN, 3, 'nyitva maradt: t5, a később lezárt t6 és a régebbi t11 (t9 már az időszak után van)');
assert(m.groups.find(g => g.name === 'Nagy Béla').open.map(r => r.id).sort().join() === 't11,t6', 'a később lezárt feladat az időszak végén még nyitott volt');
assert.strictEqual(m.totalMs, (60 + 30 + 20 + 45) * 60e3, 'összes mért idő');
assert.strictEqual(m.groups.find(g => g.name === 'Kiss Anna').ms, (60 + 30 + 20) * 60e3, 'a csoport ideje a megbízó összes mért ideje (a nyitott feladaton mérttel együtt)');
assert.strictEqual(m.groups.find(g => g.name === 'Kiss Anna').done.find(r => r.id === 't1').ms, 90 * 60e3, 'a sor ideje a feladat mért ideje');
assert.deepStrictEqual(m.groups[1].done.map(r => r.day), ['2026-11-10', '2026-11-20'], 'a kész sorok lezárás szerint rendezve');
assert.strictEqual(summaryModel(tasks, sessions, days, NOW, Infinity, { open: false }).openN, 0, 'nyitottak nélkül');
assert.strictEqual(summaryModel([], [], days, NOW).groups.length, 0);

const txt = summaryText(m, '2026. november');
assert(txt.startsWith('Feladatnapló összefoglaló · 2026. november\nElvégzett: 5 feladat · mért munkaidő: 2 ó 35 p · nyitva maradt: 3'), txt);
assert(txt.includes('Kiss Anna (2 kész · 1 ó 50 p mérve)') && txt.includes('  • Havi riport #havi — nov. 10. · 1 ó 30 p · Rendszeres'), txt);
assert(txt.includes('Megbízó nélkül (1 kész)') && txt.includes('Nyitva maradt (3)') && txt.includes('[Kiss Anna] Függő ügy — felvéve: nov. 15., határidő: nov. 27.'), txt);
assert(!summaryText(m, 'x', { time: false }).includes(' · 1 ó 30 p'), 'idők nélkül');
assert(!summaryText(m, 'x', { open: false }).includes('Nyitva maradt'), 'nyitottak nélkül');
assert(summaryText(summaryModel([], [], days, NOW), 'x').includes('nincs lezárt vagy nyitott feladat'));

// kategóriák szerinti bontás: kész feladatok száma + az időszak mért ideje (a nyitott feladaton mért is számít, mint a megbízóknál)
assert.deepStrictEqual(m.cats.map(c => [c.name, c.done, c.ms / 60e3]), [['Rendszeres', 1, 90], ['Új fejlesztés', 1, 45], ['Hibakeresés', 1, 20], ['', 2, 0]], 'kategóriák: mért idő szerint, a kategória nélküli a végén');
assert(txt.includes('\nKategóriák szerint\n  Rendszeres: 1 kész · 1 ó 30 p mérve\n  Új fejlesztés: 1 kész · 45 p mérve\n  Hibakeresés: 1 kész · 20 p mérve\n  Kategória nélkül: 2 kész\n'), txt);
assert(!summaryText(m, 'x', { time: false }).includes('Rendszeres: 1 kész ·'), 'idők nélkül a kategóriasor is idő nélküli');
assert(!summaryText(summaryModel(tasks.map(t => ({ ...t, kategoria: '' })), sessions, days, NOW), 'x').includes('Kategóriák szerint'), 'besorolt feladat nélkül nincs kategória-szakasz');
const csv = summaryCSV(m);
assert(csv.startsWith('﻿statusz;megbizo;kategoria;datum;lezarva;hatarido;feladat;merd_ido_perc\r\n'));
assert(csv.includes('"kesz";"Kiss Anna";"Rendszeres";"2026-11-09";"2026-11-10";"";"Havi riport #havi";90\r\n'), csv);
assert(csv.includes('"nyitott";"Kiss Anna";"Hibakeresés";"2026-11-15";"";"2026-11-27T16:30";"Függő ügy";20'), 'a nyitott sor idővel');
assert(csv.includes(`"'=SUM(A1:A2) képlet"`) && !csv.includes(';"=SUM'), 'képletnek látszó szöveg elé védő aposztróf kerül');
assert(csv.includes('"kesz";"";"";"2026-11-09";"2026-11-12";"";"Belső teendő";0'), 'megbízó nélkül: üres megbízó-mező');
assert.strictEqual((summaryCSV(m, { open: false }).match(/\r\n/g) || []).length, 6, 'nyitottak nélkül: fejléc + 5 kész sor');

console.log('Összefoglaló pure tesztek ✔');
