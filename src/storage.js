// Mentés/betöltés: mappa (File System Access), IndexedDB, böngészős másolat, mentések, külső változás
import { logChanges, resetSnap } from './audit.js';
import { detectDelimiter, parseCSV, rowsToTasks, toCSV } from './csv.js';
import { histToCSV, mergeHistory, parseHistory } from './history.js';
import { mergeSessions, parseSessions, sessionsToCSV } from './worktime.js';
import { mergeTemplatesInto, parseTemplates, templatesToCSV } from './templates-model.js';
import { catsToCSV, defaultCats, mergeCatsInto, parseCats, reconcileCats } from './categories-model.js';
import { generateDue } from './templates.js';
import { mergePeopleInto, parsePeople, peopleToCSV, reconcilePeople, seedPeople } from './people-model.js';
import { render } from './render.js';
import { BACKUP_DIR, BACKUP_KEEP, CAT_FILE, DB_NAME, FILE_NAME, HIST_FILE, LS, LS_H, LS_C, LS_DEL, LS_OFF, LS_P, LS_S, LS_T, PEOPLE_FILE, SESS_FILE, STORE, TPL_FILE, ov, st } from './state.js';
import { renderStatus, toast } from './status.js';
import { mergeInto } from './tasks.js';
import { pad, todayStr } from './util.js';

/* ---------- IndexedDB (mappa-hivatkozás megőrzése) ---------- */
export const idb = () => new Promise((res, rej) => { const r = indexedDB.open(DB_NAME, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export const idbGet = async k => { const db = await idb(); return new Promise((res, rej) => { const q = db.transaction(STORE).objectStore(STORE).get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); };

export const idbSet = async (k, v) => { const db = await idb(); return new Promise((res, rej) => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(v, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); };

/* ---------- helyi másolat (böngésző) ---------- */
export const persistLocal = () => {
  try { localStorage.setItem(LS, toCSV(st.tasks)); localStorage.setItem(LS_P, peopleToCSV(st.people)); } catch {}
  try { localStorage.setItem(LS_H, histToCSV(st.hist)); } catch {}   // külön: ha a napló miatt betelne a tár, a feladatok ettől még mentődnek
  try { localStorage.setItem(LS_T, templatesToCSV(st.templates)); localStorage.setItem(LS_C, catsToCSV(st.cats)); } catch {}
  try { st.deleted.size && getOffline() ? localStorage.setItem(LS_DEL, JSON.stringify([...st.deleted].slice(-2000))) : localStorage.removeItem(LS_DEL); } catch {}   // a törlések jelzése is: ha a lemezre mentés nem sikerül, újranyitáskor sem támad fel a törölt feladat
  try { localStorage.setItem(LS_S, sessionsToCSV(st.sessions)); } catch {}   // a futó munkamenet is: oldalfrissítés / összeomlás után innen áll helyre
};

export const loadMirror = () => {
  try {
    const raw = localStorage.getItem(LS); if (raw) st.tasks = rowsToTasks(parseCSV(raw, ';')).tasks;
    const rp = localStorage.getItem(LS_P); st.people = rp ? parsePeople(rp) : seedPeople(st.tasks);
    reconcilePeople(st.tasks, st.people);
    const rh = localStorage.getItem(LS_H); st.hist = rh ? parseHistory(rh) : [];
    const rt = localStorage.getItem(LS_T); st.templates = rt ? parseTemplates(rt) : [];
    const rc = localStorage.getItem(LS_C); st.cats = rc ? parseCats(rc) : defaultCats();
    reconcileCats(st.tasks, st.cats); reconcileCats(st.templates, st.cats);
    try { for (const id of JSON.parse(localStorage.getItem(LS_DEL) || '[]')) if (typeof id === 'string') st.deleted.add(id); } catch {}
    const rs = localStorage.getItem(LS_S); st.sessions = rs ? parseSessions(rs).sessions : [];
  } catch {}
  resetSnap();
};

export const getOffline = () => { try { return localStorage.getItem(LS_OFF) === '1'; } catch { return false; } };

export const setOffline = b => { try { if (b) localStorage.setItem(LS_OFF, '1'); else { localStorage.removeItem(LS_OFF); localStorage.removeItem(LS_DEL); } } catch {} };   // sikeres mentés után a helyi tükör és a lemez egyezik: a törlés-jelzések sem kellenek tovább

/* ---------- fájlműveletek ---------- */
export async function decodeFile(file){
  const buf = await file.arrayBuffer();
  let t = new TextDecoder('utf-8').decode(buf);
  if (t.includes('�')) { try { t = new TextDecoder('windows-1250').decode(buf); } catch {} }  // régi, ANSI-ként mentett Excel CSV
  return t.replace(/^﻿/, '');
}

export const parseText = raw => { const d = detectDelimiter(raw); return rowsToTasks(parseCSV(raw, d), d); };

export async function writeTo(dir, name, text){
  const fh = await dir.getFileHandle(name, { create:true });
  const w = await fh.createWritable();           // csere-fájlba ír, bezáráskor cseréli le az eredetit → nem sérülhet félbe
  await w.write(text); await w.close();
}

export async function backupDir(){ return st.dir.getDirectoryHandle(BACKUP_DIR, { create:true }); }

export async function dailyBackup(raw, prefix = 'feladatnaplo'){
  try {
    const dir = await backupDir(), name = `${prefix}_${todayStr()}.csv`;
    try { await dir.getFileHandle(name); return; } catch (e) { if (e.name !== 'NotFoundError') throw e; }
    await writeTo(dir, name, '﻿' + raw);     // a nap első megnyitásakori állapot
    const re = new RegExp('^' + prefix + '_\\d{4}-\\d{2}-\\d{2}\\.csv$'), names = [];
    for await (const [n, h] of dir.entries()) if (h.kind === 'file' && re.test(n)) names.push(n);
    names.sort();
    for (let i = 0; i < names.length - BACKUP_KEEP; i++) await dir.removeEntry(names[i]);
  } catch (e) { console.warn('Napi mentés nem sikerült:', e); }
}

// szerkezet-átalakítás előtt külön másolat az éppen aktuális fájlról (a napi mentés lehet, hogy régebbi állapotot őriz)
export async function schemaBackup(raw, prefix = 'feladatnaplo', tag = 'atalakitas-elott'){
  const n = new Date(), name = `${prefix}_${todayStr()}_${pad(n.getHours())}${pad(n.getMinutes())}${pad(n.getSeconds())}_${tag}.csv`;
  await writeTo(await backupDir(), name, '﻿' + raw);
}

export async function openFolder(){
  st.err = null;
  try {
    st.fh = await st.dir.getFileHandle(FILE_NAME, { create:true });
    st.fhP = await st.dir.getFileHandle(PEOPLE_FILE, { create:true });
    st.fhH = await st.dir.getFileHandle(HIST_FILE, { create:true });
    st.fhS = await st.dir.getFileHandle(SESS_FILE, { create:true });
    st.fhT = await st.dir.getFileHandle(TPL_FILE, { create:true });
    st.fhC = await st.dir.getFileHandle(CAT_FILE, { create:true });
    const file = await st.fh.getFile();
    st.lastMod = file.lastModified;
    const raw = await decodeFile(file);
    let disk = [], kind = 'empty';
    if (raw.trim()) {
      ({ tasks: disk, kind } = parseText(raw));
      if (!disk.length) { st.mode = 'blocked'; renderStatus(); return; }   // ismeretlen tartalom: nem nyúlunk hozzá
      await dailyBackup(raw);
      if (kind !== 'v2') await schemaBackup(raw);                          // átalakítás előtt: biztonsági másolat az eredetiről
    }
    const fileP = await st.fhP.getFile();
    st.lastModP = fileP.lastModified;
    const rawP = await decodeFile(fileP), diskP = rawP.trim() ? parsePeople(rawP) : null;
    if (rawP.trim()) await dailyBackup(rawP, 'megbizok');
    const fileH = await st.fhH.getFile();
    st.lastModH = fileH.lastModified;
    const rawH = await decodeFile(fileH);
    if (rawH.trim()) await dailyBackup(rawH, 'tortenet');
    mergeHistory(st.hist, parseHistory(rawH));                            // az előzmények sosem vesznek el: lemezen lévő + helyi események uniója
    const fileS = await st.fhS.getFile();
    st.lastModS = fileS.lastModified;
    const rawS = await decodeFile(fileS), pS = parseSessions(rawS);
    st.sessBlocked = pS.blocked;                                           // ismeretlen tartalom: nem nyúlunk hozzá (az időmérés a böngészőben megy tovább)
    if (!pS.blocked) {
      if (rawS.trim()) await dailyBackup(rawS, 'munkamenetek');
      if (pS.bad || pS.fixed) await schemaBackup(rawS, 'munkamenetek', 'javitas-elott');   // hibás sor sosem vész el: javítás előtt külön másolat
      mergeSessions(st.sessions, pS.sessions);                              // a munkamenetek is unióval egyesülnek (helyi tükör + lemez)
    }
    const fileT = await st.fhT.getFile();
    st.lastModT = fileT.lastModified;
    const rawT = await decodeFile(fileT);
    if (rawT.trim()) await dailyBackup(rawT, 'sablonok');
    mergeTemplatesInto(st.templates, parseTemplates(rawT), st.deletedT);     // a sablonok is unióval egyesülnek (azonosító szerint)
    const fileC = await st.fhC.getFile();
    st.lastModC = fileC.lastModified;
    const rawC = await decodeFile(fileC), diskC = rawC.trim() ? parseCats(rawC) : null;
    if (rawC.trim()) await dailyBackup(rawC, 'kategoriak');
    const off = getOffline();
    if (off) { mergeInto(st.tasks, disk, st.deleted); mergePeopleInto(st.people, diskP || [], st.deletedP); }
    else { st.tasks = disk; st.people = diskP || seedPeople(disk); }
    const rec = reconcilePeople(st.tasks, st.people);                      // írásmód-egységesítés, hiányzó nevek felvétele
    if (off) mergeCatsInto(st.cats, diskC || [], st.deletedC); else st.cats = diskC || defaultCats();
    const recC = reconcileCats(st.tasks, st.cats), recCT = reconcileCats(st.templates, st.cats);   // a kategóriák írásmódja egységes, a hiányzó nevek felkerülnek a listára
    st.mode = 'folder';
    resetSnap();                                                           // a betöltött állapot az új alapállapot (nem módosítás)
    render(); persistLocal();
    const needT = off || !raw.trim() || rec.renamed > 0 || recC.renamed > 0 || raw !== toCSV(st.tasks).slice(1);
    const needP = off || !diskP || rec.added.length > 0 || rawP !== peopleToCSV(st.people).slice(1);
    const needC = off || !diskC || recC.added.length > 0 || recCT.added.length > 0 || rawC !== catsToCSV(st.cats).slice(1);
    if (needC) st.dirtyC = true;
    if (needT) st.dirty = true;
    if (needP) st.dirtyP = true;
    if (rawH !== histToCSV(st.hist).slice(1)) st.dirtyH = true;
    if (!st.sessBlocked && rawS !== sessionsToCSV(st.sessions).slice(1)) st.dirtyS = true;
    if ((rawT.trim() || st.templates.length) && (recCT.renamed > 0 || rawT !== templatesToCSV(st.templates).slice(1))) st.dirtyT = true;
    if (needT || needP || st.dirtyH || st.dirtyS || st.dirtyT || st.dirtyC) await flush(); else st.savedAt = new Date();
    const msg = [];
    if (kind === 'v1' || kind === 'v0') msg.push('A CSV átalakítva az új szerkezetre. Az eredeti a „mentesek” mappában van.');
    if (st.sessBlocked) msg.push('A munkamenetek.csv ismeretlen formátumú, nem írom felül. Az időmérés addig csak a böngészőben tárolódik.');
    else if (pS.bad || pS.fixed) msg.push(`A munkamenetek.csv ${pS.bad + pS.fixed} sorát javítani kellett; az eredeti a „mentesek” mappában van.`);
    if (!diskP && st.people.length) msg.push(`Megbízók lista létrehozva a feladatokból: ${st.people.length} név (megbizok.csv).`);
    else if (rec.added.length) msg.push(`${rec.added.length} új megbízó felkerült a listára.`);
    if (msg.length) toast(msg.join(' '));
    if (st.booted) generateDue();                                           // a sablonokból esedékes feladatok (az induláskor az app.js hívja, miután minden betöltődött)
  } catch (e) { st.mode = 'needperm'; st.err = e; }
  renderStatus();
}

export async function pickFolder(){
  if (!window.showDirectoryPicker) { st.mode = 'unsupported'; renderStatus(); return; }
  try {
    const h = await window.showDirectoryPicker({ id:'mytask', mode:'readwrite' });
    st.dir = h; try { await idbSet('dir', h); } catch {}
    await openFolder();
    if (st.mode === 'folder') toast('Csatlakoztatva: ' + h.name);
  } catch (e) { if (e.name !== 'AbortError') { st.err = e; renderStatus(); } }
}

export async function reconnect(){
  try {
    const p = await st.dir.requestPermission({ mode:'readwrite' });
    if (p === 'granted') await openFolder(); else toast('Az engedély nélkül nem tudok a mappába menteni.');
  } catch (e) { st.err = e; renderStatus(); }
}

export function queueSave(kind){                                              // kind: 'p' = csak a megbízók listája, 's' = csak a munkamenetek, 'h' = csak az előzmények, 't' = csak a sablonok
  logChanges();                                                               // mi változott a feladatokban → előzmény-események
  if (kind === 'p') st.dirtyP = true; else if (kind === 's') { if (!st.sessBlocked) st.dirtyS = true; } else if (kind === 'h') st.dirtyH = true; else if (kind === 't') st.dirtyT = true; else if (kind === 'c') st.dirtyC = true; else st.dirty = true;
  setOffline(true);                                                           // amíg a lemezre írás nem sikerült, a helyi tükör az újabb: bezárás / hiba után újranyitáskor egyesül, nem veszik el (a sikeres mentés törli)
  persistLocal();
  renderStatus();
  clearTimeout(st.saveTimer); st.saveTimer = setTimeout(flush, 300);
}

// Segéd-fájlok (megbízók P, előzmények H) közös mentése: ha közben kívülről módosult, előbb egyesít, aztán ír (a fájl atomi cseréjével)
async function flushAux(k, mergeRaw, serialize){
  st['dirty' + k] = false;
  const fh = st['fh' + k], f = await fh.getFile();
  if (f.lastModified !== st['lastMod' + k]) { const raw = await decodeFile(f); if (raw.trim()) mergeRaw(raw); }
  const w = await fh.createWritable(); await w.write(serialize()); await w.close();
  st['lastMod' + k] = (await fh.getFile()).lastModified;
}

export async function flush(){
  clearTimeout(st.saveTimer); clearTimeout(st.retryTimer);
  if (st.mode !== 'folder' || st.saving) { renderStatus(); return; }
  st.saving = true; st.err = null; renderStatus();
  try {
    while (st.dirty || st.dirtyP || st.dirtyH || st.dirtyS || st.dirtyT || st.dirtyC) {
      if (st.dirtyP) await flushAux('P', raw => mergePeopleInto(st.people, parsePeople(raw), st.deletedP), () => peopleToCSV(st.people));   // előbb a megbízók,
      if (st.dirtyH) await flushAux('H', raw => mergeHistory(st.hist, parseHistory(raw)), () => histToCSV(st.hist));                         // az előzmények (csak bővülnek),
      if (st.dirtyS) {                                                      // munkamenetek: lezárt sor erősebb a nyitottnál; két nyitott közül a későbbi marad aktív
        let changed = false;
        await flushAux('S', raw => { const p = parseSessions(raw); if (!p.blocked && mergeSessions(st.sessions, p.sessions)) changed = true; }, () => sessionsToCSV(st.sessions));
        announceSessions();                                                 // a többi fül azonnal átveszi (BroadcastChannel; hiánya nem baj, fókuszkor úgyis egyesít)
        if (changed) render();
      }
      if (st.dirtyC) await flushAux('C', raw => mergeCatsInto(st.cats, parseCats(raw), st.deletedC), () => catsToCSV(st.cats));
      if (st.dirtyT) await flushAux('T', raw => mergeTemplatesInto(st.templates, parseTemplates(raw), st.deletedT), () => templatesToCSV(st.templates));
      if (st.dirty) {
        st.dirty = false;
        const f = await st.fh.getFile();
        if (f.lastModified !== st.lastMod) {                                // közben kívülről módosult → összefésülés, nem felülírás
          const raw = await decodeFile(f), p = raw.trim() ? parseText(raw) : { tasks:[] };
          if (raw.trim() && !p.tasks.length) { st.mode = 'blocked'; return; }
          mergeInto(st.tasks, p.tasks, st.deleted); resetSnap(); render();
        }
        const w = await st.fh.createWritable();
        await w.write(toCSV(st.tasks)); await w.close();
        st.lastMod = (await st.fh.getFile()).lastModified;
      }
    }
    st.savedAt = new Date(); setOffline(false);
  } catch (e) {
    st.dirty = true; st.dirtyP = true; st.dirtyH = true; st.dirtyS = !st.sessBlocked; st.dirtyT = true; st.dirtyC = true; st.err = e;
    setOffline(true); persistLocal();                                       // sikertelen mentés: a törlés-jelzések és a tükör megmaradnak a következő indításig
    if (e && e.name === 'NotAllowedError') st.mode = 'needperm';
    else st.retryTimer = setTimeout(flush, 15000);
  } finally { st.saving = false; renderStatus(); }
}

// több fül: ha az egyik fül munkamenetet írt a fájlba, a többi egyesít és újrarajzol (hogy két fülön ne fusson két aktív munka)
let bc = null;
try {
  bc = typeof BroadcastChannel === 'function' ? new BroadcastChannel('feladatnaplo-live') : null;
  if (bc) bc.onmessage = async () => { if (await syncSessions()) render(); };
} catch { bc = null; }
function announceSessions(){ try { if (bc) bc.postMessage(Date.now()); } catch {} }

// Munkamenet-művelet előtt: ha egy másik fül/gép közben írt a fájlba, előbb egyesítünk (hogy ne régi nézetből dolgozzunk)
export async function syncSessions(){
  if (st.mode !== 'folder' || !st.fhS || st.sessBlocked || st.dirtyS || st.saving) return false;
  try {
    const f = await st.fhS.getFile();
    if (f.lastModified === st.lastModS) return false;
    st.lastModS = f.lastModified;
    const rawS = await decodeFile(f), p = parseSessions(rawS);
    if (p.blocked) return false;
    const n = mergeSessions(st.sessions, p.sessions);
    if (rawS !== sessionsToCSV(st.sessions).slice(1)) queueSave('s'); else if (n) persistLocal();
    return n > 0;
  } catch { return false; }
}

export async function checkExternal(){
  if (st.mode !== 'folder' || st.dirty || st.dirtyP || st.dirtyH || st.dirtyS || st.dirtyT || st.dirtyC || st.saving || st.editing || ov.pEdit != null || !st.fh) return;
  try {
    let changed = false;
    const f = await st.fh.getFile();
    if (f.lastModified !== st.lastMod) {
      const raw = await decodeFile(f), p = raw.trim() ? parseText(raw) : { tasks:[], kind:'empty' };
      st.lastMod = f.lastModified;
      if (!p.tasks.length) { if (raw.trim()) { st.mode = 'blocked'; renderStatus(); return; } queueSave(); }
      else { if (p.kind !== 'v2') { await schemaBackup(raw); st.dirty = true; } st.tasks = p.tasks; st.deleted.clear(); changed = true; }
    }
    const fp = await st.fhP.getFile();
    if (fp.lastModified !== st.lastModP) {
      const rawP = await decodeFile(fp); st.lastModP = fp.lastModified;
      if (rawP.trim()) { st.people = parsePeople(rawP); st.deletedP.clear(); changed = true; }
    }
    const fhh = await st.fhH.getFile();
    if (fhh.lastModified !== st.lastModH) {
      st.lastModH = fhh.lastModified;
      if (mergeHistory(st.hist, parseHistory(await decodeFile(fhh)))) changed = true;
    }
    if (st.fhS) {
      const fS = await st.fhS.getFile();
      if (fS.lastModified !== st.lastModS) {
        st.lastModS = fS.lastModified;
        const rawS = await decodeFile(fS), pS = parseSessions(rawS);
        if (!pS.blocked && mergeSessions(st.sessions, pS.sessions)) {
          changed = true;
          if (rawS !== sessionsToCSV(st.sessions).slice(1)) st.dirtyS = true;   // az egyesítés (pl. két aktív) kiírandó
        }
      }
    }
    if (st.fhT) {
      const fT = await st.fhT.getFile();
      if (fT.lastModified !== st.lastModT) {
        st.lastModT = fT.lastModified;
        const rawT = await decodeFile(fT);
        if (mergeTemplatesInto(st.templates, parseTemplates(rawT), st.deletedT)) { changed = true; if (rawT !== templatesToCSV(st.templates).slice(1)) st.dirtyT = true; }
      }
    }
    if (st.fhC) {
      const fC = await st.fhC.getFile();
      if (fC.lastModified !== st.lastModC) {
        st.lastModC = fC.lastModified;
        const rawC = await decodeFile(fC);
        if (rawC.trim()) { st.cats = parseCats(rawC); st.deletedC.clear(); changed = true; }
      }
    }
    if (!changed) return;
    const rec = reconcilePeople(st.tasks, st.people);
    const recC = reconcileCats(st.tasks, st.cats), recCT = reconcileCats(st.templates, st.cats);
    if (recC.added.length || recCT.added.length) st.dirtyC = true;
    if (recCT.renamed) st.dirtyT = true;
    resetSnap();
    if (rec.added.length) st.dirtyP = true;
    if (rec.renamed || recC.renamed) st.dirty = true;
    render(); persistLocal();
    toast('A fájl időközben változott – frissítettem.');
    if (st.dirty || st.dirtyP || st.dirtyS || st.dirtyT || st.dirtyC) { renderStatus(); st.saveTimer = setTimeout(flush, 300); }
  } catch {}
}
