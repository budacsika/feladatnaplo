// Feladatműveletek és szűrő-visszaállítás
import { renderList } from './list.js';
import { pkey } from './people-model.js';
import { render } from './render.js';
import { $, st, ui } from './state.js';
import { toast } from './status.js';
import { queueSave } from './storage.js';
import { dstr, groupKeys, pad, stampAt } from './util.js';
import { stopForTask } from './worktime.js';

/* ---------- műveletek ---------- */
export function updateTask(id, patch){
  const t = st.tasks.find(x => x.id === id); if (!t) return;
  const nowMs = Date.now(), ts = stampAt(nowMs);
  if (patch.statusz === 'kesz') { if (!ui.dayState.has(t.datum)) ui.dayState.set(t.datum, true); for (const k of groupKeys(t.datum)) if (!ui.groupState.has(k)) ui.groupState.set(k, true); }     // az utolsó feladat kipipálásakor a nap ne csukódjon be a kéz alatt
  Object.assign(t, patch, { modositva: ts });
  if (patch.statusz !== undefined) t.lezarva = patch.statusz === 'kesz' ? ts : '';
  // az éppen mért feladat lezárása / Tárolóba tétele: a munkamenet szabályosan lezárul (a lezárás ideje = a lezarva időbélyeg)
  const ended = (patch.statusz === 'kesz' || patch.tarolo === 'igen') && stopForTask(st.sessions, id, nowMs, patch.statusz === 'kesz' ? 'kesz' : 'tarolo');
  queueSave(); if (ended) queueSave('s'); render();
}

export function startEdit(id){
  st.editing = id; renderList();
  const ta = document.querySelector('.edit textarea'); if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
}

export function deleteTask(id){
  const t = st.tasks.find(x => x.id === id); if (!t) return;
  if (!confirm('Biztosan törlöd ezt a tételt?\n\n' + t.feladat.slice(0, 140))) return;
  st.tasks = st.tasks.filter(x => x !== t); st.deleted.add(id); st.editing = null;
  const ended = stopForTask(st.sessions, id, Date.now(), 'torles');
  queueSave(); if (ended) queueSave('s'); render();
  toast('Törölve.', 'Visszavonás', () => { st.tasks.push(t); st.deleted.delete(id); queueSave(); render(); });
}

export function resetFilters(){
  ui.search = ''; ui.status = 'all'; ui.period = 'all'; ui.cat = 'all';
  $('#q').value = ''; $('#period').value = 'all'; $('#catFilter').value = 'all'; syncSeg();
}

export const syncSeg = () => document.querySelectorAll('#segStatus button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.s === ui.status)));

export function setSearch(q){ ui.search = q; $('#q').value = q; renderList(); $('#list').scrollIntoView({ block:'start', behavior:'smooth' }); }

export const dtValue = d => `${dstr(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

/* ---------- megbízók: lista-műveletek ---------- */
export const countsByKey = () => { const m = new Map(); for (const t of st.tasks) { const k = pkey(t.megbizo); if (k) m.set(k, (m.get(k) || 0) + 1); } return m; };
