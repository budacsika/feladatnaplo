// Közös állapot és konstansok (st, ui, ov), DOM-segédek

export const VERSION = typeof __VERSION__ === 'string' ? __VERSION__ : 'dev';
export const THEMES = typeof __THEMES__ === 'object' ? __THEMES__ : [{ id: 'hud', name: 'Sötét HUD' }];   // a build a src/themes/*.css fájlokból tölti be
export const LS_THEME = 'feladatnaplo.theme';   // a build a package.json verziójából tölti be

/* ---------- állapot ---------- */
export const FILE_NAME = 'feladatnaplo.csv', BACKUP_DIR = 'mentesek', BACKUP_KEEP = 60;

export const DB_NAME = 'feladatnaplo-mytask', STORE = 'kv', LS = 'feladatnaplo.v1', LS_OFF = 'feladatnaplo.v1.offline', LS_DEL = 'feladatnaplo.v1.deleted', LS_DASH = 'feladatnaplo.dash', LS_P = 'feladatnaplo.v1.people', LS_PPL = 'feladatnaplo.ppl', LS_PARK = 'feladatnaplo.park', PEOPLE_FILE = 'megbizok.csv', HIST_FILE = 'tortenet.csv', LS_H = 'feladatnaplo.v1.hist', LS_JRN = 'feladatnaplo.journal', SESS_FILE = 'munkamenetek.csv', LS_S = 'feladatnaplo.v1.sessions', LS_HB = 'feladatnaplo.live.hb', LS_TM = 'feladatnaplo.tmap', TPL_FILE = 'sablonok.csv', LS_T = 'feladatnaplo.v1.templates', LS_TPL = 'feladatnaplo.tpl', LS_NOTIF = 'feladatnaplo.notif', LS_NSENT = 'feladatnaplo.notif.sent';

export const st = { tasks:[], deleted:new Set(), mode:'none', dir:null, fh:null, lastMod:0,
  dirty:false, saving:false, err:null, savedAt:null, editing:null, dateTouched:false, saveTimer:0, retryTimer:0,
  people:[], deletedP:new Set(), fhP:null, lastModP:0, dirtyP:false,
  hist:[], fhH:null, lastModH:0, dirtyH:false,   // hist: előzmény-események (tortenet.csv)
  sessions:[], fhS:null, lastModS:0, dirtyS:false, sessBlocked:false,
  templates:[], deletedT:new Set(), fhT:null, lastModT:0, dirtyT:false, booted:false,
  cats:[], deletedC:new Set(), fhC:null, lastModC:0, dirtyC:false };   // cats: feladat-kategóriák (kategoriak.csv)   // templates: ismétlődő feladatok sablonjai (sablonok.csv); booted: az indulás (mappa-megnyitás) lezajlott   // sessions: munkamenetek (munkamenetek.csv); sessBlocked: ismeretlen formátumú fájl, nem írjuk felül

export const ui = { cat:'all', catMenu:null, newCat:'', jTask:'', alertFlag:false, tplEdit:null, tplDraft:null, search:'', status:'all', period:'all', dayState:new Map(), groupState:new Map(), histOpen:new Set(), noteOpen:null, noteDraft:'' };   // dayState: nap → kézzel nyitott/zárt; alapból csak a mai nap nyitott

export const ov = { w:0, m:0, tm: (() => { try { const v = localStorage.getItem(LS_TM); return v === 'w' || v === 'all' ? v : 'm'; } catch { return 'm'; } })(), tmo:0, park: (() => { try { return localStorage.getItem(LS_PARK) !== '0'; } catch { return true; } })(), people: (() => { try { return localStorage.getItem(LS_PPL) === '1'; } catch { return false; } })(), pPeriod:'all', pEdit:null, journal: (() => { try { return localStorage.getItem(LS_JRN) === '1'; } catch { return false; } })(), jDay:'', hidden: (() => { try { return localStorage.getItem(LS_DASH) === '0'; } catch { return false; } })() };

export const CAT_FILE = 'kategoriak.csv', LS_C = 'feladatnaplo.v1.cats', LS_CATP = 'feladatnaplo.catp';

ov.cat = (() => { try { return localStorage.getItem(LS_CATP) === '1'; } catch { return false; } })();   // Kategóriák panel nyitva

ov.tpl = (() => { try { return localStorage.getItem(LS_TPL) === '1'; } catch { return false; } })();   // Sablonok panel nyitva

export const $ = s => document.querySelector(s);

export const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export const ICON_USER = '<svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="4" r="2.2"/><path d="M1.8 11c.4-2.6 2.2-3.8 4.2-3.8s3.8 1.2 4.2 3.8"/></svg>';

export const ICON_CLOCK = '<svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4.6"/><path d="M6 3.2V6l2 1.2"/></svg>';

export const isDone = t => t.statusz === 'kesz';

export const ICON_PLAY = '<svg viewBox="0 0 12 12" aria-hidden="true" class="fl"><path d="M3.4 2v8L10 6z"/></svg>';

export const ICON_PAUSE = '<svg viewBox="0 0 12 12" aria-hidden="true" class="fl"><path d="M3 2h2.1v8H3zM6.9 2H9v8H6.9z"/></svg>';

// Live Desk: gap = függő alvás/óraváltozás-ellenőrzés ({kind, fromMs, toMs}) vagy null
export const live = { gap: null, note: null };   // note: szüneteltetés utáni megjegyzés-kérdés { id, text }
