// A munkamenet-modell (src/worktime.js) tesztje Node-ban, rögzített időzónában és vezérelt órával
process.env.TZ = 'Europe/Budapest';
import assert from 'node:assert';
import { workStats, periodStats, timeMapModel } from '../src/stats.js';
import { startWork, pauseWork, stopForTask, closeSession, activeOf, isActive, durMs, workMsOfTask, workMsOn, spanOf, normalizeActive,
         gapCheck, capOf, workTotals, sessionsToCSV, parseSessions, mergeSessions, fmtHMS, fmtWork, fmtLead, SESS_HEADER, SLEEP_MS } from '../src/worktime.js';

assert.strictEqual(new Date(2026, 9, 25, 3, 30).getTimezoneOffset(), -60, 'a teszt Europe/Budapest zónában fut');
const T = s => new Date(s).getTime();                    // helyi idő, zóna nélküli bélyegből
const MIN = 60e3;

// 1) indítás: a munkamenet aktív, a kezdet rögzül, a futó idő a `now`-ból számolódik
let L = [];
let r = startWork(L, 't1', T('2026-11-09T09:00:00'));
assert(r.started && !r.closed && !r.same);
assert.deepStrictEqual({ ...r.started, id: '' }, { id: '', feladat_id: 't1', kezdet: '2026-11-09T09:00:00', veg: '', idotartam_mp: '', ok: '' });
assert.strictEqual(activeOf(L), r.started);
assert.strictEqual(durMs(r.started, T('2026-11-09T09:23:41')), (23 * 60 + 41) * 1000, 'futó idő = most − kezdet');
assert.strictEqual(startWork(L, 't1', T('2026-11-09T09:05:00')).same, r.started, 'ugyanarra a feladatra nem indul új munkamenet');
assert.strictEqual(L.length, 1);

// 2) szüneteltetés: lezárul, az idő megőrződik, az időmérés megáll
const p = pauseWork(L, T('2026-11-09T09:35:00'));
assert.strictEqual(p.ok, 'szunet'); assert.strictEqual(p.idotartam_mp, '2100'); assert.strictEqual(p.veg, '2026-11-09T09:35:00');
assert.strictEqual(activeOf(L), null);
assert.strictEqual(durMs(p, T('2026-11-09T18:00:00')), 35 * MIN, 'lezárt munkamenet ideje nem nő tovább');
assert.strictEqual(pauseWork(L, T('2026-11-09T09:40:00')), null, 'nincs mit szüneteltetni');

// 3) folytatás + 7) több munkamenet összege (a specifikáció példája: 35 + 30 + 20 = 85 perc)
startWork(L, 't1', T('2026-11-09T10:10:00')); pauseWork(L, T('2026-11-09T10:40:00'));
startWork(L, 't1', T('2026-11-09T13:00:00')); pauseWork(L, T('2026-11-09T13:20:00'));
assert.strictEqual(L.length, 3);
assert.strictEqual(workMsOfTask(L, 't1', T('2026-11-09T18:00:00')), 85 * MIN);
assert.strictEqual(fmtWork(85 * MIN), '1 ó 25 p');
assert.strictEqual(workMsOn(L, '2026-11-09', T('2026-11-09T18:00:00')), 85 * MIN);
assert.strictEqual(workMsOn(L, '2026-11-10', T('2026-11-10T18:00:00')), 0);
assert.strictEqual(workMsOfTask(L, 'másik', T('2026-11-09T18:00:00')), 0);

// 4) feladatváltás: a régi lezárul (valtas), nyitva marad, az új ugyanabban a pillanatban indul; egyszerre egy aktív
L = []; startWork(L, 'a', T('2026-11-09T09:00:00'));
r = startWork(L, 'b', T('2026-11-09T09:20:00'));
assert.strictEqual(r.closed.feladat_id, 'a'); assert.strictEqual(r.closed.ok, 'valtas'); assert.strictEqual(r.closed.veg, r.started.kezdet);
assert.strictEqual(L.filter(isActive).length, 1); assert.strictEqual(activeOf(L).feladat_id, 'b');
assert.strictEqual(workMsOfTask(L, 'a', T('2026-11-09T12:00:00')), 20 * MIN);

// 5) az aktív feladat lezárása (kész / tárolóba / törlés): csak ha éppen ő az aktív
assert.strictEqual(stopForTask(L, 'a', T('2026-11-09T09:30:00'), 'kesz'), null, 'nem aktív feladat lezárása nem érinti a mérést');
assert(activeOf(L));
const fin = stopForTask(L, 'b', T('2026-11-09T09:50:00'), 'kesz');
assert.strictEqual(fin.ok, 'kesz'); assert.strictEqual(fin.idotartam_mp, String(30 * 60)); assert.strictEqual(activeOf(L), null);
for (const ok of ['tarolo', 'torles']) { const q = []; startWork(q, 'x', T('2026-11-09T09:00:00')); assert.strictEqual(stopForTask(q, 'x', T('2026-11-09T09:01:00'), ok).ok, ok); }

// 6) újranyitás: a korábban mért idő megmarad, az új munka hozzáadódik
startWork(L, 'b', T('2026-11-09T11:00:00')); pauseWork(L, T('2026-11-09T11:10:00'));
assert.strictEqual(workMsOfTask(L, 'b', T('2026-11-09T12:00:00')), 40 * MIN);

// éjfélen átnyúló munkamenet: napokra bontva
L = []; startWork(L, 'n', T('2026-11-09T23:30:00')); pauseWork(L, T('2026-11-10T00:45:00'));
assert.strictEqual(workMsOn(L, '2026-11-09', T('2026-11-10T12:00:00')), 30 * MIN);
assert.strictEqual(workMsOn(L, '2026-11-10', T('2026-11-10T12:00:00')), 45 * MIN);
// a futó munkamenet a mai napra számít (most-ig)
L = []; startWork(L, 'n', T('2026-11-09T13:00:00'));
assert.strictEqual(workMsOn(L, '2026-11-09', T('2026-11-09T13:44:00')), 44 * MIN);

// időzóna: az idotartam_mp a valós időből készül → nyári/téli időszámítás-váltás nem torzít
let s = { id: 'd1', feladat_id: 'x', kezdet: '2026-10-25T01:30:00', veg: '', idotartam_mp: '', ok: '' };
closeSession(s, Date.UTC(2026, 9, 25, 2, 30), 'szunet');       // 01:30 CEST → 03:30 CET (a 2 és 3 óra közötti óra kétszer van)
assert.strictEqual(s.veg, '2026-10-25T03:30:00'); assert.strictEqual(s.idotartam_mp, '10800', '3 valós óra, nem 2');
let parsed = parseSessions(sessionsToCSV([s])).sessions;
assert.strictEqual(parsed[0].idotartam_mp, '10800', 'betöltéskor az idotartam_mp a mérvadó');
assert.strictEqual(durMs(parsed[0], 0), 3 * 3600e3);
s = { id: 'd2', feladat_id: 'x', kezdet: '2026-03-29T01:30:00', veg: '', idotartam_mp: '', ok: '' };
closeSession(s, Date.UTC(2026, 2, 29, 2, 30), 'szunet');       // 01:30 CET → 04:30 CEST
assert.strictEqual(s.veg, '2026-03-29T04:30:00'); assert.strictEqual(s.idotartam_mp, '7200', '2 valós óra, nem 3');

// 13) alvás és óraváltozás
const act = { id: 'a', feladat_id: 'x', kezdet: '2026-11-09T09:00:00', veg: '', idotartam_mp: '', ok: '' };
assert.strictEqual(gapCheck(null, T('2026-11-09T10:00:00'), T('2026-11-09T12:00:00')), null, 'nincs aktív → nincs mit ellenőrizni');
assert.strictEqual(gapCheck(act, T('2026-11-09T09:59:30'), T('2026-11-09T10:00:00')), null, 'normál működés');
assert.strictEqual(gapCheck(act, T('2026-11-09T10:00:00'), T('2026-11-09T10:00:00') + SLEEP_MS), null, 'a küszöbön még rendben');
let gap = gapCheck(act, T('2026-11-09T10:00:00'), T('2026-11-09T12:30:00'));
assert.deepStrictEqual(gap, { kind: 'sleep', fromMs: T('2026-11-09T10:00:00'), toMs: T('2026-11-09T12:30:00') });
assert.strictEqual(capOf(gap), T('2026-11-09T10:00:00'), 'ellenőrzésig csak a biztosan ismert időt számoljuk');
assert.strictEqual(durMs(act, T('2026-11-09T12:30:00'), capOf(gap)), 60 * MIN);
assert.strictEqual(durMs(act, T('2026-11-09T12:30:00'), capOf(null)), 210 * MIN);
assert.strictEqual(gapCheck(act, undefined, T('2026-11-09T09:03:00')), null, 'nincs szívverés: a kezdet az alap');
assert.strictEqual(gapCheck(act, 0, T('2026-11-09T12:00:00')).kind, 'sleep', 'böngészőújraindítás szívverés nélkül, hosszú idő után: ellenőrzés');
gap = gapCheck(act, T('2026-11-09T11:00:00'), T('2026-11-09T10:00:00'));
assert.strictEqual(gap.kind, 'clock', 'az óra visszaugrott'); assert.strictEqual(capOf(gap), T('2026-11-09T10:00:00'));
assert.strictEqual(durMs(act, T('2026-11-09T08:00:00')), 0, 'az idő sosem negatív');
assert.strictEqual(gapCheck(act, T('2026-11-09T09:00:00'), T('2026-11-09T08:00:00')).kind, 'clock', 'a kezdet a jövőben');
// a szívverés korábbi napról → nem a kezdet előtti időt számoljuk
assert.strictEqual(gapCheck(act, T('2026-11-08T17:00:00'), T('2026-11-09T09:02:00')), null);

// CSV: körút, fejléc, BOM, CRLF, aktív sor üres mezőkkel
L = []; startWork(L, 't1', T('2026-11-09T09:00:00')); pauseWork(L, T('2026-11-09T09:35:00')); startWork(L, 't"2;x', T('2026-11-09T10:00:00'));
const csv = sessionsToCSV(L);
assert(csv.startsWith('﻿' + SESS_HEADER.join(';') + '\r\n') && csv.endsWith('\r\n'));
assert(/;2026-11-09T10:00:00;;;\r\n/.test(csv), 'az aktív sor végén üres veg, idotartam_mp, ok');
let q = parseSessions(csv);
assert.deepStrictEqual(q.sessions, [...L].sort((a, b) => (a.kezdet < b.kezdet ? -1 : 1)));
assert.deepStrictEqual([q.bad, q.fixed, q.blocked], [0, 0, false]);
assert.strictEqual(sessionsToCSV(q.sessions), csv, 'stabil körút');
assert.strictEqual(activeOf(q.sessions).feladat_id, 't"2;x', 'idézőjeles / pontosvesszős azonosító épségben');

// 9) hiányzó / üres fájl
assert.deepStrictEqual(parseSessions(''), { sessions: [], bad: 0, fixed: 0, blocked: false });
assert.deepStrictEqual(parseSessions('﻿id;feladat_id;kezdet;veg;idotartam_mp;ok\r\n').sessions, []);

// 10) hibás / sérült adat: az érvénytelen sor kimarad (bad), a javíthatót helyrehozzuk (fixed), semmi sem omlik össze
q = parseSessions([
  'id;feladat_id;kezdet;veg;idotartam_mp;ok',
  'ok1;t1;2026-11-09T09:00:00;2026-11-09T09:30:00;1800;szunet',
  ';t1;2026-11-09T09:00:00;2026-11-09T09:30:00;1800;szunet',          // nincs azonosító
  'b2;t1;nem idő;;;',                                                  // hibás kezdet
  'b3;t1;2026-11-09T10:00:00;2026-11-09T09:00:00;;szunet',             // a vég a kezdet előtt
  'b4;t1;2026-02-31T10:00:00;;;',                                      // lehetetlen dátum
  'b5;;2026-11-09T10:00:00;;;',                                        // nincs feladat
  'f1;t2;2026-11-09T11:00:00;2026-11-09T11:10:00;99999;szunet',        // hamis időtartam → a bélyegekből
  'f2;t2;2026-11-09T12:00:00;2026-11-09T12:10:00;600;furcsa',          // ismeretlen ok
  'f3;t2;2026-11-09T13:00:00;2026-11-09T13:10:00;;kesz',               // hiányzó időtartam → származtatott (nem hiba)
  'ok1;t9;2026-11-09T14:00:00;2026-11-09T14:10:00;600;szunet',         // ismétlődő azonosító
  '',
].join('\n'));
assert.deepStrictEqual(q.sessions.map(x => x.id), ['ok1', 'f1', 'f2', 'f3']);
assert.deepStrictEqual(q.sessions.map(x => x.idotartam_mp), ['1800', '600', '600', '600']);
assert.deepStrictEqual(q.sessions.map(x => x.ok), ['szunet', 'szunet', 'szunet', 'kesz']);
assert.deepStrictEqual([q.bad, q.fixed], [6, 2]);
// két nyitott munkamenet → a későbbi marad aktív, a korábbi „valtas" a másik kezdetével
q = parseSessions('id;feladat_id;kezdet;veg;idotartam_mp;ok\nx1;a;2026-11-09T09:00:00;;;\nx2;b;2026-11-09T09:40:00;;;\n');
assert.deepStrictEqual(q.sessions.map(x => [x.id, x.veg, x.ok]), [['x1', '2026-11-09T09:40:00', 'valtas'], ['x2', '', '']]); assert.strictEqual(q.fixed, 1);
// ismeretlen fejléc (pl. a feladatok CSV-je) → blocked, nem értelmezzük és nem írjuk felül
q = parseSessions('id;datum;feladat;megbizo\nx;2026-11-09;valami;\n');
assert.deepStrictEqual([q.blocked, q.sessions.length], [true, 0]);
// oszlopsorrend és Excel-dátumformátum
q = parseSessions('ok;veg;kezdet;feladat_id;idotartam_mp;id\nszunet;2026.11.09 09:35;2026.11.09 09:00;t1;2100;z1\n');
assert.deepStrictEqual(q.sessions, [{ id: 'z1', feladat_id: 't1', kezdet: '2026-11-09T09:00', veg: '2026-11-09T09:35', idotartam_mp: '2100', ok: 'szunet' }]);

// 12) párhuzamos fülek: egyesítés
const A = [{ id: 'm1', feladat_id: 'x', kezdet: '2026-11-09T09:00:00', veg: '', idotartam_mp: '', ok: '' }];
const closed = { id: 'm1', feladat_id: 'x', kezdet: '2026-11-09T09:00:00', veg: '2026-11-09T09:30:00', idotartam_mp: '1800', ok: 'szunet' };
assert.strictEqual(mergeSessions(A, [closed]), 1); assert.strictEqual(A[0].veg, '2026-11-09T09:30:00', 'a lezárt sor erősebb a nyitottnál');
assert.strictEqual(mergeSessions(A, [closed]), 0, 'idempotens');
// régi (nyitott) állapot nem írja felül a lezártat
assert.strictEqual(mergeSessions(A, [{ ...closed, veg: '', idotartam_mp: '', ok: '' }]), 0); assert.strictEqual(A[0].ok, 'szunet');
// két különböző nyitott: determinisztikus feloldás, mindkét irányban ugyanaz
const mk = (id, f, k) => ({ id, feladat_id: f, kezdet: k, veg: '', idotartam_mp: '', ok: '' });
const left = [mk('p', 'a', '2026-11-09T09:00:00')], right = [mk('q', 'b', '2026-11-09T09:10:00')];
const l2 = left.map(x => ({ ...x })), r2 = right.map(x => ({ ...x }));
mergeSessions(left, right); mergeSessions(r2, l2);
assert.deepStrictEqual(left, r2);
assert.deepStrictEqual(left.map(x => [x.id, x.ok, x.veg]), [['p', 'valtas', '2026-11-09T09:10:00'], ['q', '', '']]);
// két lezárt eltérő véggel: a későbbi nyer (szimmetrikus)
const c1 = [{ ...closed, id: 'k', veg: '2026-11-09T09:30:00', idotartam_mp: '1800' }], c2 = [{ ...closed, id: 'k', veg: '2026-11-09T09:31:00', idotartam_mp: '1860' }];
const c1b = c1.map(x => ({ ...x })), c2b = c2.map(x => ({ ...x }));
mergeSessions(c1, c2); mergeSessions(c2b, c1b);
assert.deepStrictEqual(c1, c2b); assert.strictEqual(c1[0].idotartam_mp, '1860');
// a bemenetet nem módosítja (másolat kerül be)
const inc = [mk('z', 'a', '2026-11-09T08:00:00')], dst = []; mergeSessions(dst, inc); dst[0].ok = 'szunet'; assert.strictEqual(inc[0].ok, '');

// formázás
assert.strictEqual(fmtHMS(23 * 60e3 + 41e3), '00:23:41'); assert.strictEqual(fmtHMS(-5), '00:00:00'); assert.strictEqual(fmtHMS(3661e3), '01:01:01');
assert.strictEqual(fmtWork(35 * MIN), '35 p'); assert.strictEqual(fmtWork(125 * MIN), '2 ó 05 p'); assert.strictEqual(fmtWork(0), '0 p');
assert.strictEqual(spanOf({ kezdet: 'rossz', veg: '' }, 1), null);
assert.strictEqual(normalizeActive([mk('1', 'a', '2026-11-09T09:00:00')]), 0);

// statisztika: napokra vágott, feladatonkénti és megbízónkénti mért idő; az átlag csak a kész, mért feladatokra; nem keveredik az átfutási idővel
{
  const mkS = (id, tid, a, b) => ({ id, feladat_id: tid, kezdet: a, veg: b, idotartam_mp: String((T(b) - T(a)) / 1000), ok: 'szunet' });
  const task = (id, f, o) => ({ id, feladat: f, datum: '2026-11-09', letrehozva: '2026-11-09T08:00:00', megbizo: '', statusz: 'nyitott', lezarva: '', hatarido: '', ...o });
  const tasks = [
    task('a', 'Riport', { megbizo: 'Kiss Anna', kategoria: 'Hibakeresés', statusz: 'kesz', lezarva: '2026-11-10T09:00:00' }),
    task('b', 'KSH adat', { megbizo: 'kiss  anna', kategoria: 'hibakeresés ' }),
    task('c', 'Tárolt feladat', { megbizo: 'Nagy Béla', kategoria: 'Új fejlesztés', tarolo: 'igen' }),
    task('d', 'Kész, de nem mért', { statusz: 'kesz', lezarva: '2026-11-10T10:00:00' }),
    task('e', 'Kész másik héten', { statusz: 'kesz', lezarva: '2026-12-01T10:00:00' }),
  ];
  const S = [
    mkS('1', 'a', '2026-11-09T09:00:00', '2026-11-09T10:00:00'),            // 60 p, hétfő
    mkS('2', 'a', '2026-11-09T23:30:00', '2026-11-10T00:30:00'),            // 30 p hétfő + 30 p kedd (éjfélen átnyúlik)
    mkS('3', 'b', '2026-11-10T10:00:00', '2026-11-10T10:20:00'),            // 20 p
    mkS('4', 'c', '2026-11-10T11:00:00', '2026-11-10T11:10:00'),            // 10 p – tárolt feladat, de a mért idő számít
    mkS('5', 'törölt', '2026-11-11T08:00:00', '2026-11-11T08:05:00'),       // 5 p – törölt feladat
    mkS('6', 'e', '2026-12-01T09:00:00', '2026-12-01T12:00:00'),            // másik időszak
  ];
  const days = ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15'];
  const w = workStats(S, tasks, days, T('2026-11-15T20:00:00'));
  assert.strictEqual(w.totalMs, (60 + 60 + 20 + 10 + 5) * MIN, 'összes mért idő (a másik időszak nélkül)');
  assert.strictEqual(w.per['2026-11-09'], 90 * MIN); assert.strictEqual(w.per['2026-11-10'], (30 + 20 + 10) * MIN); assert.strictEqual(w.per['2026-11-11'], 5 * MIN);
  assert.strictEqual(w.per['2026-11-12'], 0);
  assert.deepStrictEqual(w.tasks.map(x => [x.id, x.ms / MIN]), [['a', 120], ['b', 20], ['c', 10], ['törölt', 5]], 'feladatonként, csökkenő sorrend');
  assert.strictEqual(w.tasks[3].name, '(törölt feladat)');
  assert.deepStrictEqual(w.who.map(x => [x.name, x.ms / MIN]), [['Kiss Anna', 140], ['Nagy Béla', 10], ['(nincs megbízó)', 5]], 'megbízónként (kisbetű/szóköz-független)');
  assert.deepStrictEqual(w.who.map(x => x.tasks), [2, 1, 1], 'megbízónként a mért feladatok száma'); assert(w.who[0].done >= 1 && w.who.every(x => x.done <= x.tasks), 'a kész feladatok száma nem több a feladatokénál');
  assert.deepStrictEqual(w.who.map(x => !!x.none), [false, false, true], 'a megbízó nélküli sor jelölt');
  assert.deepStrictEqual(w.cats.map(x => [x.name, x.ms / MIN]), [['Hibakeresés', 140], ['Új fejlesztés', 10], ['(nincs kategória)', 5]], 'kategóriánként (kisbetű/szóköz-független), a kategória nélküli külön sor');
  assert.deepStrictEqual(w.cats.map(x => !!x.none), [false, false, true]); assert.deepStrictEqual(w.cats.map(x => x.tasks), [2, 1, 1]);
  const tmc = timeMapModel(S, tasks, [], days, T('2026-11-15T20:00:00'), Infinity, false);
  assert.deepStrictEqual(tmc.clients.map(c => [c.name, Math.round(c.share * 100)]), [['Kiss Anna', 90], ['Nagy Béla', 6], ['(nincs megbízó)', 3]], 'a térkép megbízói részesedése a mért időből');
  assert(Math.abs(tmc.clients.reduce((a, c) => a + c.share, 0) - 1) < 1e-9, 'a részesedések összege 100%');
  assert.deepStrictEqual(tmc.cats.map(c => [c.name, Math.round(c.share * 100)]), [['Hibakeresés', 90], ['Új fejlesztés', 6], ['(nincs kategória)', 3]], 'a térkép kategória-részesedése');
  assert(Math.abs(tmc.cats.reduce((a, c) => a + c.share, 0) - 1) < 1e-9, 'a kategória-részesedések összege 100%');
  assert.strictEqual(w.avgN, 1); assert.strictEqual(w.avgTaskMs, 120 * MIN, 'átlag: csak a kész és mért feladat (a nem mért kész és a más időszaki kimarad)');
  // az átfutási idő külön fogalom: a feladat 25 órája volt nyitva, de csak 120 percet dolgoztak rajta
  const ps = periodStats(tasks, days, T('2026-11-15T20:00:00'));
  assert.strictEqual(ps.leadMs, (25 + 26 + 530) / 3 * 60 * MIN, 'átfutási idő: létrehozástól lezárásig, a feladat napja szerint (periodStats)');
  assert.notStrictEqual(Math.round(ps.leadMs), w.avgTaskMs, 'az átfutási idő és a munkaidő nem keveredik');
  // futó munkamenet az időszak végén; a függő ellenőrzés (cap) csak az ismert időt számolja
  const run = [{ id: 'r', feladat_id: 'b', kezdet: '2026-11-12T09:00:00', veg: '', idotartam_mp: '', ok: '' }];
  assert.strictEqual(workStats(run, tasks, days, T('2026-11-12T09:45:00')).totalMs, 45 * MIN);
  assert.strictEqual(workStats(run, tasks, days, T('2026-11-12T12:00:00'), T('2026-11-12T09:30:00')).totalMs, 30 * MIN);
  assert.strictEqual(workStats([], tasks, days, 0).avgTaskMs, null); assert.strictEqual(workStats([], tasks, days, 0).totalMs, 0);
  // a Tárolóban lévő feladat nem számít a feladat-statisztikába (periodStats), de az ideje igen (workStats) – lásd fent
  assert.strictEqual(ps.total, 4, 'a tárolt feladat nincs a napi feladat-statisztikában');
}
{
  const W = [mk('1', 'a', '2026-11-09T09:00:00'), mk('2', 'a', '2026-11-09T10:00:00'), mk('3', 'b', '2026-11-09T11:00:00')];
  closeSession(W[0], T('2026-11-09T09:30:00'), 'szunet'); closeSession(W[1], T('2026-11-09T10:15:00'), 'szunet');
  const wt = workTotals(W, T('2026-11-09T11:20:00'));
  assert.deepStrictEqual([wt.get('a').ms / MIN, wt.get('a').n, wt.get('b').ms / MIN, wt.get('b').n], [45, 2, 20, 1], 'feladatonkénti összeg: lezárt + futó');
  assert.strictEqual(wt.get('c'), undefined);
}
// 18) munkaidő-térkép modellje: napokra és feladatokra bontva, az éjfélen átnyúló munkamenet megosztva, jelek, átfutási idő ≠ ráfordítás
{
  const S = [mk('1', 'a', '2026-11-09T09:00:00'), mk('2', 'b', '2026-11-09T09:30:00'), mk('3', 'a', '2026-11-09T10:40:00'), mk('4', 'b', '2026-11-10T23:30:00')];
  closeSession(S[0], T('2026-11-09T09:30:00'), 'valtas'); closeSession(S[1], T('2026-11-09T10:30:00'), 'szunet'); closeSession(S[2], T('2026-11-09T10:50:00'), 'kesz'); closeSession(S[3], T('2026-11-11T00:30:00'), 'szunet');
  const tasks = [
    { id: 'a', feladat: 'Feladat A', megbizo: '', statusz: 'kesz', letrehozva: '2026-11-09T08:00:00', lezarva: '2026-11-09T11:20:00', datum: '2026-11-09' },
    { id: 'b', feladat: 'Feladat B', megbizo: '', statusz: 'nyitott', letrehozva: '2026-11-09T09:00:00', lezarva: '', datum: '2026-11-09' }
  ];
  const hist = [
    { feladat: 'a', idopont: '2026-11-09T11:00:00', mezo: 'statusz', regi: 'nyitott', uj: 'kesz' },
    { feladat: 'a', idopont: '2026-11-09T11:10:00', mezo: 'statusz', regi: 'kesz', uj: 'nyitott' },
    { feladat: 'a', idopont: '2026-11-09T11:20:00', mezo: 'statusz', regi: 'nyitott', uj: 'kesz' },
    { feladat: 'a', idopont: '2026-11-09T11:25:00', mezo: 'megbizo', regi: '', uj: 'X' }
  ];
  const days = ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15'], now = T('2026-11-15T20:00:00');
  const m = timeMapModel(S, tasks, hist, days, now);
  assert.deepStrictEqual(m.days.map(d => d.day), ['2026-11-09', '2026-11-10', '2026-11-11'], 'csak a mért napok szerepelnek');
  assert.deepStrictEqual(m.days.map(d => d.w / MIN), [100, 30, 30], 'az éjfélen átnyúló munkamenet két napra oszlik');
  assert.strictEqual(m.tiles.totalMs, 160 * MIN); assert.strictEqual(m.tiles.totalMs, workStats(S, tasks, days, now).totalMs, 'ugyanaz a mért idő, mint a statisztikában');
  assert.deepStrictEqual([m.tiles.n, m.tiles.avgMs / MIN, m.tiles.longestMs / MIN, m.tiles.days, m.tiles.tasks, m.tiles.done], [4, 40, 60, 3, 2, 1]);
  assert.strictEqual(m.tiles.avgN, 1); assert.strictEqual(m.tiles.avgTaskMs, 40 * MIN, 'átlagos ráfordítás: a kész és mért feladatra');
  const d0 = m.days[0];
  assert(Math.abs(d0.share - 100 / 110) < 1e-9, 'a mért arány az első indítás és az utolsó leállítás közötti időhöz képest');
  assert.deepStrictEqual(d0.rows.map(r => [r.id, r.name, r.ms / MIN]), [['a', 'Feladat A', 40], ['b', 'Feladat B', 60]], 'sor = feladat, az első indítás sorrendjében');
  assert.strictEqual(d0.rows[0].segs.length, 2); assert.strictEqual(d0.rows[0].created, T('2026-11-09T08:00:00'));
  assert.deepStrictEqual(d0.rows[0].done, [T('2026-11-09T11:00:00'), T('2026-11-09T11:20:00')], 'lezárás-jelek a naplóból');
  assert.deepStrictEqual(d0.rows[0].reopen, [T('2026-11-09T11:10:00')]); assert.strictEqual(d0.rows[1].created, T('2026-11-09T09:00:00'));
  assert.strictEqual(m.days[1].rows[0].created, null, 'a létrehozás jele csak a létrehozás napján'); assert.strictEqual(m.days[2].rows[0].segs[0].s0, T('2026-11-10T23:30:00'), 'a tooltip az eredeti kezdetet ismeri');
  // átfutási idő ≠ ráfordítás: B nyitva volt 6 napot, de 2 órát dolgoztak rajta
  assert.deepStrictEqual(m.lead.map(r => [r.id, r.lead / MIN, r.work / MIN, r.done, r.reopened]), [['b', 6 * 1440 + 11 * 60, 120, false, false], ['a', 200, 40, true, true]]);
  assert.strictEqual(m.findings.length, 3);
  const text = m.findings.map(f => f.map(p => typeof p === 'string' ? p : p.b).join('')).join('\n');
  assert(text.includes('75%-a') && text.includes('2 darab, legalább 45 perces') && text.includes('4 munkamenetből 0 rövidebb'), text);
  assert(text.includes('Feladat B') && text.includes('6 n 11 ó') && text.includes('telt el eddig') && text.includes('2 ó 00 p (1%)'), text);
  assert(text.includes('hétfő 91%, kedd 100%, szerda 100%'), text);
  // futó munkamenet: folyamatban jelölés; a nem mért időszak üres modell
  const run = [mk('r', 'b', '2026-11-12T09:00:00')], mr = timeMapModel(run, tasks, hist, days, T('2026-11-12T09:45:00'));
  assert.strictEqual(mr.days[0].rows[0].segs[0].run, true); assert.strictEqual(mr.tiles.totalMs, 45 * MIN); assert(mr.findings.join('').includes('a mai nap még fut'));
  const sh = timeMapModel([Object.assign(mk('s', 'b', '2026-11-09T09:00:00'), { veg: '2026-11-09T09:05:00', idotartam_mp: '300', ok: 'szunet' })], tasks, hist, days, now);
  assert(sh.findings[0].map(p => typeof p === 'string' ? p : p.b).join('') === 'Egyik munkamenet sem érte el a 45 percet; a 1 munkamenetből 1 rövidebb 10 percnél.', 'nincs hosszú blokk: nem írunk 0%-ot');
  // összesített (nem részletes) nézet: nincs sor-bontás, de van napi sávsor, óránkénti eloszlás és saját megállapítások
  const ag = timeMapModel(S, tasks, hist, days, now, Infinity, false);
  assert.deepStrictEqual(ag.days.map(d => [d.day, d.w / MIN, d.nTasks, d.rows.length]), [['2026-11-09', 100, 2, 0], ['2026-11-10', 30, 1, 0], ['2026-11-11', 30, 1, 0]]);
  assert.deepStrictEqual(ag.bars.map(b => [b.ms / MIN, b.mdays, b.tasks]), [[100, 1, 2], [30, 1, 1], [30, 1, 1], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], 'napi sávok, a mérés nélküli napok is');
  assert.strictEqual(ag.hours.length, 24); assert.deepStrictEqual([ag.hours[9] / MIN, ag.hours[10] / MIN, ag.hours[23] / MIN, ag.hours[0] / MIN], [60, 40, 30, 30], 'óránkénti eloszlás (az óra határán szétvágva)');
  assert.strictEqual(ag.hours.reduce((x, v) => x + v, 0), ag.tiles.totalMs, 'az óránkénti eloszlás összege a mért idő');
  const agText = ag.findings.map(f => f.map(p => typeof p === 'string' ? p : p.b).join('')).join('\n');
  assert(agText.includes('A legtöbb mért munka hétfő · nov. 9. napra esett (1 ó 40 p); a 3 mért napon átlagosan 53 p / nap.') && agText.includes('09:00–10:00 között esik (a mért idő 38%-a)') && !agText.includes('hétfő 91%'), agText);
  // hosszú időszak: heti összegek hétfőtől (a sávok száma nem nő a végtelenségig)
  const long = []; for (let i = 0; i < 70; i++) { const d = new Date(2026, 8, 7 + i); long.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`); }
  const lg = timeMapModel([Object.assign(mk('w1', 'a', '2026-09-08T09:00:00'), { veg: '2026-09-08T10:00:00', idotartam_mp: '3600', ok: 'szunet' }), Object.assign(mk('w2', 'a', '2026-09-20T09:00:00'), { veg: '2026-09-20T09:30:00', idotartam_mp: '1800', ok: 'szunet' })], tasks, [], long, now, Infinity, false);
  assert.strictEqual(lg.bars.length, 10, '70 nap = 10 heti sáv'); assert.deepStrictEqual([lg.bars[0].from, lg.bars[0].to, lg.bars[0].ms / MIN, lg.bars[0].mdays, lg.bars[1].ms / MIN], ['2026-09-07', '2026-09-13', 60, 1, 30]);
  const empty = timeMapModel([], tasks, hist, days, now);
  assert.deepStrictEqual([empty.days.length, empty.lead.length, empty.findings.length, empty.tiles.totalMs, empty.tiles.avgTaskMs], [0, 0, 0, 0, null]);
  // törölt feladat és hiányzó létrehozási idő: nem omlik össze, az átfutási sorból kimarad
  const orphan = timeMapModel([mk('o', 'gone', '2026-11-09T09:00:00')], [{ id: 'q', feladat: 'Q', statusz: 'nyitott', letrehozva: '', lezarva: '' }], [], days, T('2026-11-09T09:20:00'));
  assert.strictEqual(orphan.days[0].rows[0].name, '(törölt feladat)'); assert.strictEqual(orphan.lead.length, 0);
}
assert.deepStrictEqual([fmtLead(46 * 60 * MIN), fmtLead(48 * 60 * MIN), fmtLead(155 * 60 * MIN), fmtLead(25 * MIN)], ['46 ó 00 p', '2 n 0 ó', '6 n 11 ó', '25 p'], 'átfutási idő formátuma');
console.log('Munkamenet pure tesztek ✔');
