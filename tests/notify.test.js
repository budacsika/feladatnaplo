// Határidő-értesítések modellje (src/notify-model.js) – DOM nélkül
import assert from 'node:assert';
import { pendingAlerts, pruneSent } from '../src/notify-model.js';

const T = (id, hatarido, o = {}) => ({ id, feladat: 'Feladat ' + id, hatarido, statusz: 'nyitott', tarolo: '', ...o });
const at = s => new Date(s).getTime();

// idővel megadott határidő
let now = at('2026-11-30T15:00:00');
let a = pendingAlerts([T('a', '2026-11-30T16:30')], now, 60);
assert.strictEqual(a.length, 0, '90 perc van hátra, a 60 perces előrejelzés még nem érte el');
a = pendingAlerts([T('a', '2026-11-30T16:30')], now, 120);
assert.strictEqual(a.length, 1); assert.strictEqual(a[0].stage, 'pre'); assert.strictEqual(a[0].text, 'Feladat a – 1 ó 30 p múlva (16:30)'); assert.strictEqual(a[0].key, 'a|2026-11-30T16:30|pre');
// már jeleztünk → nem újra; a határidő átírása új kulcs
assert.strictEqual(pendingAlerts([T('a', '2026-11-30T16:30')], now, 120, { 'a|2026-11-30T16:30|pre': 1 }).length, 0);
assert.strictEqual(pendingAlerts([T('a', '2026-11-30T16:00')], now, 120, { 'a|2026-11-30T16:30|pre': 1 }).length, 1, 'átírt határidő: újra jelez');
// lejárat: 2 órán belül jelez, régebbit nem
a = pendingAlerts([T('o', '2026-11-30T14:30'), T('old', '2026-11-30T11:00'), T('older', '2026-11-20T11:00')], now, 60);
assert.deepStrictEqual(a.map(x => [x.id, x.stage]), [['o', 'over']]); assert.strictEqual(a[0].text, 'Lejárt: Feladat o (14:30)');
// kész, tárolt, határidő nélküli: soha
assert.strictEqual(pendingAlerts([T('k', '2026-11-30T15:20', { statusz: 'kesz' }), T('p', '2026-11-30T15:20', { tarolo: 'igen' }), T('n', '')], now, 60).length, 0);
// csak dátum: a nap reggel 8-tól, korábban nem; tegnapit reggel még egyszer
assert.strictEqual(pendingAlerts([T('d', '2026-11-30')], at('2026-11-30T07:59:00'), 60).length, 0, '8 előtt nincs jelzés');
a = pendingAlerts([T('d', '2026-11-30'), T('y', '2026-11-29'), T('z', '2026-12-01')], at('2026-11-30T09:00:00'), 60);
assert.deepStrictEqual(a.map(x => [x.id, x.stage]), [['y', 'overday'], ['d', 'day']], 'tegnapi és mai dátumos határidő (sürgősség szerint); a holnapi nem');
assert(a.find(x => x.id === 'd').text === 'Ma lejár: Feladat d' && a.find(x => x.id === 'y').text === 'Tegnap lejárt: Feladat y');
// rendezés: a legsürgősebb elöl
a = pendingAlerts([T('x', '2026-11-30T15:50'), T('w', '2026-11-30T15:10')], now, 60);
assert.deepStrictEqual(a.map(x => x.id), ['w', 'x']);
// hosszú szöveg csonkolva
assert(pendingAlerts([T('l', '2026-11-30T15:10', { feladat: 'A'.repeat(200) })], now, 60)[0].text.length < 130);
// karbantartás: a régi bejegyzések kihullanak
const keep = pruneSent({ old: now - 20 * 86400e3, fresh: now - 3600e3 }, now); assert.deepStrictEqual(Object.keys(keep), ['fresh']);

console.log('Értesítés pure tesztek ✔');
