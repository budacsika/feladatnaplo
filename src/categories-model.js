// Feladat-kategóriák modellje: lista (név + szín), CSV, egyeztetés a feladatokkal (DOM-mentes)
import { csvf, detectDelimiter, parseCSV } from './csv.js';
import { fold } from './util.js';

export const normCat = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 40);
export const ckey = s => fold(normCat(s));

export const CAT_HEADER = ['nev', 'szin', 'aktiv'];

// választható színek (sötét HUD-háttéren jól elkülönülnek; a lejárt-piros és a határidő-sárga jelzéstől is eltérnek)
export const PALETTE = ['#ff7a59', '#3ddc97', '#6aa8ff', '#a88bff', '#ffc233', '#ff7ac6', '#35e0ff', '#9fb3c4'];
export const FALLBACK = '#9fb3c4';

export const defaultCats = () => [
  { nev: 'Hibakeresés', szin: PALETTE[0], aktiv: 'igen' },
  { nev: 'Új fejlesztés', szin: PALETTE[1], aktiv: 'igen' },
  { nev: 'Rendszeres', szin: PALETTE[2], aktiv: 'igen' },
];

export const isColor = s => /^#[0-9a-f]{6}$/i.test(String(s || '').trim());

// az első még nem használt paletta-szín (ha elfogyott: körbe)
export const nextColor = cats => PALETTE.find(c => !cats.some(x => String(x.szin).toLowerCase() === c)) || PALETTE[cats.length % PALETTE.length];

// kategoriak.csv: nev;szin;aktiv (a fejléc nélküli, csak neveket tartalmazó lista is jó)
export function parseCats(raw){
  const text = String(raw || '').replace(/^﻿/, ''); if (!text.trim()) return [];
  const rows = parseCSV(text, detectDelimiter(text)); if (!rows.length) return [];
  const first = rows[0].map(s => fold(s.trim())), idx = {}; let body = rows;
  if (first.includes('nev')) { first.forEach((h, i) => { if (!(h in idx)) idx[h] = i; }); body = rows.slice(1); } else idx.nev = 0;
  const out = [], seen = new Set();
  for (const r of body) {
    const nev = normCat(r[idx.nev]), k = ckey(nev); if (!k || seen.has(k)) continue; seen.add(k);
    const sz = idx.szin !== undefined ? String(r[idx.szin] || '').trim().toLowerCase() : '';
    const a = fold(idx.aktiv !== undefined ? r[idx.aktiv] || '' : '').trim();
    out.push({ nev, szin: isColor(sz) ? sz : nextColor(out), aktiv: ['nem', '0', 'false', 'no', 'n'].includes(a) ? 'nem' : 'igen' });
  }
  return out;
}

export const catsToCSV = list => '﻿' + [CAT_HEADER.join(';'), ...list.map(c => [csvf(c.nev), c.szin, c.aktiv === 'nem' ? 'nem' : 'igen'].join(';'))].join('\r\n') + '\r\n';

export const findCat = (name, cats) => { const k = ckey(name); return k ? (cats.find(c => ckey(c.nev) === k) || null) : null; };

// a megjelenítendő szín: a lista szerint (ismeretlen névre semleges szürke)
export const colorOf = (name, cats) => (findCat(name, cats) || {}).szin || FALLBACK;

// a feladatok (vagy sablonok) kategória-mezője a lista írásmódjára igazodik; a listából hiányzó nevek felkerülnek rá
export function reconcileCats(items, cats){
  const map = new Map(cats.map(c => [ckey(c.nev), c])); let renamed = 0; const added = [];
  for (const t of items) {
    const n = normCat(t.kategoria);
    if (!n) { if (t.kategoria) t.kategoria = ''; continue; }
    const k = ckey(n); let c = map.get(k);
    if (!c) { c = { nev: n, szin: nextColor(cats), aktiv: 'igen' }; cats.push(c); map.set(k, c); added.push(n); }
    if (t.kategoria !== c.nev) { t.kategoria = c.nev; renamed++; }
  }
  return { renamed, added };
}

// azonosító (a név) szerinti unió; a már meglévő sor (szín, aktív) marad
export function mergeCatsInto(target, incoming, deleted){
  const have = new Set(target.map(c => ckey(c.nev))); let n = 0;
  for (const d of incoming) { const k = ckey(d.nev); if (k && !have.has(k) && !(deleted && deleted.has(k))) { target.push(d); have.add(k); n++; } }
  return n;
}

// kategóriánként: hány feladat (a Tárolóban lévők nélkül)
export function catCounts(tasks){
  const m = new Map();
  for (const t of tasks) { if (t.tarolo === 'igen') continue; const k = ckey(t.kategoria); m.set(k, (m.get(k) || 0) + 1); }
  return m;
}
