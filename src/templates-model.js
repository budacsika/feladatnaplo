// Ismétlődő feladatok sablonjai: szabályok, következő esedékesség, generálás, CSV (DOM-mentes)
import { csvf, detectDelimiter, parseCSV } from './csv.js';
import { dstr, fold, normDate, normStamp } from './util.js';

export const TPL_HEADER = ['id', 'szoveg', 'megbizo', 'szabaly', 'param', 'elore', 'ido', 'aktiv', 'utolso', 'modositva', 'kategoria'];

// szabály → { name, param: { min, max } | null }
export const RULES = {
  havi_nap: { name: 'Havi: adott napon', param: { min: 1, max: 31, def: 15, label: 'nap' } },
  havi_munkanap: { name: 'Havi: N. munkanapon', param: { min: 1, max: 23, def: 5, label: 'munkanap' } },
  havi_utolso_munkanap: { name: 'Havi: utolsó munkanapon', param: null },
  heti: { name: 'Hetente', param: { min: 1, max: 7, def: 1, label: 'hétfő = 1 … vasárnap = 7' } },
  napi_munkanap: { name: 'Minden munkanapon', param: null }
};
export const MAX_AHEAD = 14;                                     // legfeljebb ennyi nappal az esedékesség előtt jelenhet meg
const CATCHUP = { napi_munkanap: 0, heti: 3, havi_nap: 14, havi_munkanap: 14, havi_utolso_munkanap: 14 };   // ennyi napot visszamenőleg még pótol (pl. szabadság után)
const WD_LOC = ['', 'hétfőn', 'kedden', 'szerdán', 'csütörtökön', 'pénteken', 'szombaton', 'vasárnap'];

/* ---------- naptár: munkanapok (hétvége + törvényes ünnepek; az áthelyezett munkanapokat nem ismeri) ---------- */
const pad2 = n => String(n).padStart(2, '0');
const parseD = ds => { const [y, m, d] = ds.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (ds, n) => { const d = parseD(ds); d.setDate(d.getDate() + n); return dstr(d); };

function easter(y){                                              // Meeus/Jones/Butcher
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, mo - 1, da);
}
const hol = new Map();
export function holidays(y){
  if (hol.has(y)) return hol.get(y);
  const s = new Set(['01-01', '03-15', '05-01', '08-20', '10-23', '11-01', '12-25', '12-26'].map(x => `${y}-${x}`)), e = easter(y);
  for (const off of [-2, 1, 50]) { const d = new Date(e.getFullYear(), e.getMonth(), e.getDate() + off); s.add(dstr(d)); }   // nagypéntek, húsvéthétfő, pünkösdhétfő
  hol.set(y, s); return s;
}
export const isWorkday = ds => { const d = parseD(ds), w = d.getDay(); return w !== 0 && w !== 6 && !holidays(d.getFullYear()).has(ds); };

const daysInMonth = (y, m) => new Date(y, m, 0).getDate();
function workdayIndex(ds){                                       // hányadik munkanapja a hónapnak (0, ha nem munkanap)
  if (!isWorkday(ds)) return 0;
  const [y, m, d] = ds.split('-').map(Number); let n = 0;
  for (let i = 1; i <= d; i++) if (isWorkday(`${y}-${pad2(m)}-${pad2(i)}`)) n++;
  return n;
}
function isLastWorkday(ds){
  if (!isWorkday(ds)) return false;
  const [y, m, d] = ds.split('-').map(Number);
  for (let i = d + 1; i <= daysInMonth(y, m); i++) if (isWorkday(`${y}-${pad2(m)}-${pad2(i)}`)) return false;
  return true;
}

/* ---------- esedékesség ---------- */
export function isDue(t, ds){
  const [y, m, d] = ds.split('-').map(Number), p = +t.param;
  switch (t.szabaly) {
    case 'napi_munkanap': return isWorkday(ds);
    case 'heti': return ((parseD(ds).getDay() + 6) % 7) + 1 === p;
    case 'havi_nap': return d === Math.min(p, daysInMonth(y, m));
    case 'havi_munkanap': return workdayIndex(ds) === p;
    case 'havi_utolso_munkanap': return isLastWorkday(ds);
    default: return false;
  }
}

// az esedékességi napok [from, to] között (mindkettő beleértve)
export function dueDates(t, from, to){
  const out = []; if (from > to) return out;
  for (let ds = from, n = 0; ds <= to && n < 800; ds = addDays(ds, 1), n++) if (isDue(t, ds)) out.push(ds);
  return out;
}

// a következő esedékesség a megadott naptól (azt is beleértve); '' ha egy éven belül nincs
export function nextDue(t, from){ return dueDates(t, from, addDays(from, 400))[0] || ''; }

export function describeRule(t){
  const p = +t.param;
  const when = { napi_munkanap: 'minden munkanapon', heti: 'hetente ' + (WD_LOC[p] || '?'), havi_nap: `minden hónap ${p}. napján`, havi_munkanap: `minden hónap ${p}. munkanapján`, havi_utolso_munkanap: 'minden hónap utolsó munkanapján' }[t.szabaly] || '?';
  const ahead = +t.elore > 0 ? `, ${t.elore} nappal előtte jelenik meg` : '';
  return when + ahead + (t.ido ? `, határidő ${t.ido}` : ', határidő a nap vége');
}

/* ---------- generálás ---------- */
// Mely feladatokat kell ma létrehozni? Esedékes nap = (utolsó feldolgozott nap, ma + előre] közt, de legfeljebb a pótlási ablakig visszamenőleg.
// Az azonosító az esedékes napból képződik, így két gépen / két fülön ugyanaz a sor jön létre (az összefésülés kiszűri a duplát).
export function planGeneration(templates, today, existingIds, nowStamp){
  const items = [], upto = new Map();
  for (const t of templates) {
    if (t.aktiv === 'nem') continue;
    const to = addDays(today, Math.min(MAX_AHEAD, Math.max(0, +t.elore || 0)));
    const lo = [t.utolso ? addDays(t.utolso, 1) : today, addDays(today, -(CATCHUP[t.szabaly] ?? 0))].reduce((a, b) => a > b ? a : b);
    let any = false;
    for (const d of dueDates(t, lo, to).slice(-5)) {
      any = true;
      const id = `s_${t.id}_${d}`; if (existingIds.has(id)) continue;
      items.push({ tpl: t, due: d, task: { id, datum: today, feladat: t.szoveg, megbizo: t.megbizo || '', kategoria: t.kategoria || '', hatarido: t.ido ? `${d}T${t.ido}` : d,
        statusz: 'nyitott', letrehozva: nowStamp, modositva: nowStamp, lezarva: '', tarolo: '' } });
    }
    if (any && to > (t.utolso || '')) upto.set(t.id, to);       // az „utolsó feldolgozott nap" csak akkor lép előre, ha volt esedékesség (nincs felesleges fájlírás)
  }
  return { items, upto };
}

/* ---------- CSV ---------- */
const okTime = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export function normTemplate(r){
  const rule = RULES[r.szabaly]; if (!rule) return null;
  const szoveg = String(r.szoveg || '').replace(/\s+/g, ' ').trim(); if (!szoveg) return null;
  let param = 0;
  if (rule.param) { param = parseInt(r.param, 10); if (!(param >= rule.param.min && param <= rule.param.max)) return null; }
  const elore = Math.min(MAX_AHEAD, Math.max(0, parseInt(r.elore, 10) || 0)), ido = String(r.ido || '').trim();
  const utolso = normDate(r.utolso || ''), mod = normStamp(r.modositva || '');
  return { id: String(r.id || '').trim(), szoveg, megbizo: String(r.megbizo || '').replace(/\s+/g, ' ').trim(), kategoria: String(r.kategoria || '').replace(/\s+/g, ' ').trim().slice(0, 40), szabaly: r.szabaly, param, elore,
    ido: okTime(ido) ? ido : '', aktiv: ['nem', '0', 'false', 'no', 'n'].includes(fold(r.aktiv || '').trim()) ? 'nem' : 'igen', utolso, modositva: mod };
}

export function parseTemplates(raw){
  const d = detectDelimiter(raw), rows = parseCSV(raw, d); if (!rows.length) return [];
  const head = rows[0].map(s => fold(s.trim())), idx = {}; head.forEach((h, i) => { if (!(h in idx)) idx[h] = i; });
  const body = 'szabaly' in idx ? rows.slice(1) : [], out = [], seen = new Set();
  for (const r of body) {
    const o = {}; TPL_HEADER.forEach(k => { o[k] = idx[k] !== undefined ? r[idx[k]] : ''; });
    const t = normTemplate(o); if (!t || !t.id || seen.has(t.id)) continue; seen.add(t.id); out.push(t);
  }
  return out;
}

export const templatesToCSV = list => '﻿' + [TPL_HEADER.join(';'), ...list.map(t => TPL_HEADER.map(k => csvf(t[k])).join(';'))].join('\r\n') + '\r\n';

// összefésülés azonosító szerint: a újabb módosítás nyer, az „utolsó feldolgozott nap" mindig a későbbi (hogy egyik gép se hozzon létre kétszer)
export function mergeTemplatesInto(target, incoming, deleted){
  const map = new Map(target.map(t => [t.id, t])); let changed = 0;
  for (const d of incoming) {
    if (deleted && deleted.has(d.id)) continue;
    const m = map.get(d.id);
    if (!m) { target.push({ ...d }); map.set(d.id, target[target.length - 1]); changed++; continue; }
    const utolso = (m.utolso || '') >= (d.utolso || '') ? m.utolso : d.utolso;
    if ((d.modositva || '') > (m.modositva || '')) { Object.assign(m, d, { utolso }); changed++; }
    else if (utolso !== m.utolso) { m.utolso = utolso; changed++; }
  }
  return changed;
}
