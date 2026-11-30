// Napló: egy nap eseményei időrendben, feladatonkénti összkép (mért idő + jegyzetek) és gyors jegyzet-felvitel időbélyeggel
import { clip, fmtWhen, journalDay, taskRollup } from './history.js';
import { addComment } from './notes.js';
import { $, LS_JRN, esc, isDone, live, ov, st, ui } from './state.js';
import { workStats } from './stats.js';
import { toast } from './status.js';
import { isParked } from './tasks.js';
import { dstr, pad, todayStr, toMs } from './util.js';
import { activeOf, capOf, fmtWork } from './worktime.js';

// a jegyzet-választó feladatai: akin aznap dolgoztál / ami aznap érintett volt / a nyitottak (legfrissebb elöl)
function taskGroups(day, ev, msBy){
  const byId = new Map(st.tasks.map(t => [t.id, t])), seen = new Set(), groups = [];
  const add = (title, ids) => {
    const items = [];
    for (const id of ids) { const t = byId.get(id); if (!t || seen.has(id)) continue; seen.add(id); items.push({ id, label: clip(t.feladat, 80) + (isDone(t) ? ' ✓' : '') }); }
    if (items.length) groups.push({ title, items });
  };
  add('Ezen a napon dolgoztál rajta', [...msBy].filter(([, ms]) => ms >= 30e3).sort((a, b) => b[1] - a[1]).map(([id]) => id));
  add('Ezen a napon érintett', ev.map(x => x.id));
  add('Nyitott feladatok', st.tasks.filter(t => !isDone(t) && !isParked(t)).sort((a, b) => (b.letrehozva || b.datum).localeCompare(a.letrehozva || a.datum)).slice(0, 80).map(t => t.id));
  add('Legutóbb választott', [ui.jTask]);                                   // a kiválasztott feladat napot váltva (és lezárva is) elérhető marad
  return groups;
}

let lastGroups = '';
function renderTaskSelect(groups){
  const sel = $('#jTask'), key = JSON.stringify(groups);
  if (key !== lastGroups && document.activeElement !== sel) {
    lastGroups = key;
    sel.innerHTML = groups.length ? groups.map(g => `<optgroup label="${esc(g.title)}">${g.items.map(i => `<option value="${esc(i.id)}">${esc(i.label)}</option>`).join('')}</optgroup>`).join('') : '<option value="">(nincs feladat)</option>';
  }
  const ids = [...sel.options].map(o => o.value), act = activeOf(st.sessions);
  const want = ids.includes(ui.jTask) ? ui.jTask : (act && ids.includes(act.feladat_id) ? act.feladat_id : ids[0] || '');   // alapból az éppen mért, különben az első feladat
  if (sel.value !== want) sel.value = want;
}

export function renderJournal(){
  $('#journal').hidden = !ov.journal;
  $('#btnJournal').setAttribute('aria-pressed', String(ov.journal));
  if (!ov.journal) return;
  const day = ov.jDay || todayStr(), inp = $('#jDay'), now = Date.now();
  if (document.activeElement !== inp) inp.value = day;
  const ev = journalDay(st.tasks, st.hist, day);
  const ww = workStats(st.sessions, st.tasks, [day], now, capOf(live.gap)), msBy = new Map(ww.tasks.map(t => [t.id, t.ms]));
  renderTaskSelect(taskGroups(day, ev, msBy));
  const roll = taskRollup(st.tasks, st.hist, msBy, day);
  $('#jCount').textContent = ev.length ? `${ev.length} esemény` : '';
  const rollHTML = roll.length ? `<div class="jsum"><div class="cap">Feladatonként</div>${roll.map(r => `<div class="jtask${r.gone ? ' gone' : ''}">
      <div class="jth"><b>${esc(clip(r.name, 120))}</b><span class="mono">${[r.ms >= 30e3 ? fmtWork(r.ms) + ' mérve' : '', r.notes.length ? r.notes.length + ' jegyzet ma' : '', r.all.length > r.notes.length ? r.all.length + ' összesen' : ''].filter(Boolean).join(' · ')}</span></div>
      ${r.all.length ? `<ol class="jnotes">${r.all.map(n => `<li${n.day ? '' : ' class="oth"'}><time>${esc(n.day ? n.at.slice(11, 16) : fmtWhen(n.at))}</time><span>${n.pause ? '<small>szünet oka</small> ' : ''}${esc(n.text)}</span></li>`).join('')}</ol>` : ''}</div>`).join('')}</div>` : '';
  $('#journalBody').innerHTML = rollHTML + (ev.length
    ? `<div class="cap jlh">Időrend</div><ol class="jl">${ev.map(x => `<li${x.old || x.gone ? ` class="${x.old ? 'old' : ''}${x.gone ? ' gone' : ''}"` : ''}><time>${esc(x.at.slice(11, 16))}</time><span class="jt">${esc(x.text)}</span><span class="jx">${esc(clip(x.task, 90))}</span></li>`).join('')}</ol>`
    : `<div class="empty sm">${day === todayStr() ? 'Ma még nincs rögzített esemény.' : 'Ezen a napon nincs rögzített esemény.'}</div>`);
}

// Jegyzet felvétele a kiválasztott feladathoz. Az időbélyeg: a megjelenített nap + a megadott idő (üresen: a mostani óra:perc).
export function addJournalNote(){
  const id = $('#jTask').value, text = $('#jText').value, tm = $('#jTime').value, day = ov.jDay || todayStr(), n = new Date();
  if (!id) { toast('Válassz feladatot a jegyzethez.'); return; }
  if (!text.trim()) { $('#jText').focus(); return; }
  const at = `${day}T${tm || `${pad(n.getHours())}:${pad(n.getMinutes())}`}:${tm ? '00' : pad(n.getSeconds())}`;
  if (toMs(at) > Date.now() + 60e3) { toast('Jövőbeli időpontra nem vehető fel jegyzet.'); return; }
  ui.jTask = id;
  if (addComment(id, text, '', at)) { $('#jText').value = ''; $('#jTime').value = ''; $('#jText').focus(); }
}

export function setJournal(on){
  ov.journal = on; try { localStorage.setItem(LS_JRN, on ? '1' : '0'); } catch {}
  renderJournal();
  if (on) $('#journal').scrollIntoView({ behavior:'smooth', block:'nearest' });
}

export function setJournalDay(ds){ if (ds && ds >= '2000-01-01') { ov.jDay = ds; renderJournal(); } }

export function shiftJournal(n){
  const d = new Date((ov.jDay || todayStr()) + 'T12:00:00'); d.setDate(d.getDate() + n);
  setJournalDay(dstr(d));
}
