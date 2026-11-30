// Óra és percenkénti frissítés
import { updateLive } from './livedesk.js';
import { render } from './render.js';
import { generateDue } from './templates.js';
import { checkDeadlines } from './notify.js';
import { liveWatch } from './work.js';
import { $, live, ov, st } from './state.js';
import { pad } from './util.js';

/* ---------- óra, percenkénti frissítés ---------- */
let lastMinute = 0;

export function tick(){
  const n = new Date();
  $('#clock').textContent = `${pad(n.getHours())}:${pad(n.getMinutes())}:${pad(n.getSeconds())}`;
  liveWatch(n.getTime());                                                   // alvás / óraugrás észlelése, szívverés
  updateLive(n.getTime());                                                  // a mért idő számlálói (a kezdetből számolva, nem növelt számláló)
  const mk = Math.floor(n.getTime() / 60000);
  if (mk !== lastMinute) {
    lastMinute = mk;
    generateDue(); checkDeadlines();                                                          // új nap: az esedékes sablonos feladatok létrehozása (a legtöbbször nem csinál semmit)
    $('#dateLine').textContent = n.toLocaleDateString('hu-HU', { year:'numeric', month:'long', day:'numeric', weekday:'long' });
    if (!st.editing && ov.pEdit == null && document.visibilityState === 'visible' && !(live.gap && document.activeElement && document.activeElement.closest && document.activeElement.closest('.ld-gap')) && !(document.activeElement && document.activeElement.closest && document.activeElement.closest('.ld-note, .note-add'))) render();   // határidő-számlálók frissítése
  }
}
