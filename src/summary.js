// Időszaki összefoglaló: elvégzett és nyitva maradt feladatok megbízónként, mért idővel; szöveg és CSV (DOM-mentes)
import { csvq } from './csv.js';
import { pkey } from './people-model.js';
import { workStats } from './stats.js';
import { isParked } from './tasks.js';
import { MON } from './util.js';
import { fmtWork } from './worktime.js';

const dayOf = s => String(s || '').slice(0, 10);
const md = ds => { const [, m, d] = ds.split('-').map(Number); return `${MON[m - 1]} ${d}.`; };

/**
 * days: egymást követő napok (YYYY-MM-DD). Elvégzett = az időszakban lezárt feladat; nyitva maradt = az időszak utolsó napján még nem volt kész
 * (nem kész, vagy csak később zárult le), és legkésőbb az időszak utolsó napjára volt felvéve.
 * Visszatér: { from, to, totalMs, doneN, openN, groups:[{ key, name, ms, done:[row], open:[row] }] }; row = { id, text, who, datum, day (lezárás napja), ms, due }
 * A sor ms-e a feladatra az időszakban mért munka; a csoport ms-e a megbízó összes mért ideje az időszakban (a nem listázott feladatokkal együtt).
 */
export function summaryModel(tasks, sessions, days, now = Date.now(), cap = Infinity, opts = {}){
  const from = days[0], to = days[days.length - 1], set = new Set(days), ww = workStats(sessions, tasks, days, now, cap);
  const msOf = new Map(ww.tasks.map(t => [t.id, t.ms])), groups = new Map();
  const grp = who => { const k = pkey(who); let g = groups.get(k); if (!g) { g = { key: k, name: who ? who.replace(/\s+/g, ' ').trim() : '', ms: 0, done: [], open: [] }; groups.set(k, g); } return g; };
  const row = t => ({ id: t.id, text: t.feladat, who: t.megbizo || '', datum: t.datum, day: dayOf(t.lezarva), ms: msOf.get(t.id) || 0, due: t.hatarido || '' });
  for (const t of tasks) {
    if (isParked(t)) continue;
    if (t.statusz === 'kesz') {
      const d = dayOf(t.lezarva) || t.datum;
      if (set.has(d)) grp(t.megbizo).done.push({ ...row(t), day: d });
      else if (opts.open !== false && d > to && t.datum <= to) grp(t.megbizo).open.push(row(t));          // az időszak végén még nyitott volt, később zárult
    } else if (opts.open !== false && t.datum <= to) grp(t.megbizo).open.push(row(t));
  }
  const names = new Map(ww.who.map(w => [pkey(w.none ? '' : w.name), w.ms]));
  let doneN = 0, openN = 0;
  const out = [...groups.values()].filter(g => g.done.length || g.open.length);
  for (const g of out) {
    g.ms = names.get(g.key) || 0; doneN += g.done.length; openN += g.open.length;
    g.done.sort((a, b) => a.day.localeCompare(b.day) || a.text.localeCompare(b.text, 'hu')); g.open.sort((a, b) => a.datum.localeCompare(b.datum) || a.text.localeCompare(b.text, 'hu'));
  }
  out.sort((a, b) => (a.key === '') - (b.key === '') || b.done.length - a.done.length || b.open.length - a.open.length || a.name.localeCompare(b.name, 'hu'));
  return { from, to, totalMs: ww.totalMs, doneN, openN, groups: out };
}

const NONE = 'Megbízó nélkül';
const gname = g => g.name || NONE;

// egyszerű szöveg: levélbe, csevegőbe, megbeszélés-jegyzetbe másolható
export function summaryText(m, label, opts = {}){
  const L = [`Feladatnapló összefoglaló · ${label}`, `Elvégzett: ${m.doneN} feladat · mért munkaidő: ${fmtWork(m.totalMs)}` + (opts.open !== false ? ` · nyitva maradt: ${m.openN}` : '')];
  const line = (r, kind) => `  • ${r.text} — ${kind === 'done' ? md(r.day) : 'felvéve: ' + md(r.datum) + (r.due ? ', határidő: ' + md(r.due.slice(0, 10)) : '')}${opts.time !== false && r.ms >= 30e3 ? ' · ' + fmtWork(r.ms) : ''}`;
  for (const g of m.groups) {
    if (!g.done.length) continue;
    L.push('', `${gname(g)} (${g.done.length} kész${opts.time !== false && g.ms >= 30e3 ? ' · ' + fmtWork(g.ms) + ' mérve' : ''})`);
    g.done.forEach(r => L.push(line(r, 'done')));
  }
  if (opts.open !== false && m.openN) {
    L.push('', `Nyitva maradt (${m.openN})`);
    for (const g of m.groups) g.open.forEach(r => L.push(line(r, 'open').replace('  • ', `  • [${gname(g)}] `)));
  }
  if (!m.doneN && !m.openN) L.push('', 'Ebben az időszakban nincs lezárt vagy nyitott feladat.');
  return L.join('\n');
}

// Excel-barát CSV (;, BOM): képletként értelmezhető kezdetű szöveg elé védő aposztróf kerül (ez csak az exportra érvényes, a naplófájlra nem)
const guard = v => /^[=+\-@\t\r]/.test(String(v)) ? "'" + v : String(v);
export function summaryCSV(m, opts = {}){
  const head = ['statusz', 'megbizo', 'datum', 'lezarva', 'hatarido', 'feladat', 'merd_ido_perc'], rows = [];
  for (const g of m.groups) {
    for (const r of g.done) rows.push(['kesz', gname(g) === NONE ? '' : g.name, r.datum, r.day, r.due, r.text, Math.round(r.ms / 60000)]);
    if (opts.open !== false) for (const r of g.open) rows.push(['nyitott', g.name, r.datum, '', r.due, r.text, Math.round(r.ms / 60000)]);
  }
  return '﻿' + [head.join(';'), ...rows.map(r => r.map((v, i) => i === 6 ? String(v) : csvq(guard(v))).join(';'))].join('\r\n') + '\r\n';
}
