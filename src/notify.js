// Határidő-értesítések: bekapcsolás (harang), engedélykérés, a lejáró feladatok jelzése rendszerértesítéssel vagy az oldalon belül
import { flash, renderHeader } from './render.js';
import { $, LS_NOTIF, LS_NSENT, st, ui } from './state.js';
import { toast } from './status.js';
import { LEADS, pendingAlerts, pruneSent } from './notify-model.js';

const load = () => { try { const v = JSON.parse(localStorage.getItem(LS_NOTIF) || '{}'); return { on: v.on === true, lead: LEADS.includes(v.lead) ? v.lead : 60 }; } catch { return { on: false, lead: 60 }; } };
export const notif = load();
const save = () => { try { localStorage.setItem(LS_NOTIF, JSON.stringify(notif)); } catch {} };
const getSent = () => { try { return JSON.parse(localStorage.getItem(LS_NSENT) || '{}') || {}; } catch { return {}; } };
const putSent = o => { try { localStorage.setItem(LS_NSENT, JSON.stringify(o)); } catch {} };
const supported = () => typeof Notification === 'function';
const perm = () => supported() ? Notification.permission : 'unsupported';

export function renderNotif(){
  const b = $('#btnNotif'), sel = $('#notifLead'), on = notif.on, p = perm();
  b.setAttribute('aria-pressed', String(on)); b.classList.toggle('on', on);
  b.title = !on ? 'Határidő-értesítések bekapcsolása' : p === 'granted' ? `Értesítés a határidő előtt ${notif.lead} perccel (rendszerértesítés) – kikapcsolás` : `Jelzés az oldalon belül (a rendszerértesítés nincs engedélyezve) – kikapcsolás`;
  b.setAttribute('aria-label', b.title);
  sel.hidden = !on; sel.value = String(notif.lead);
}

export async function toggleNotif(){
  if (notif.on) { notif.on = false; save(); renderNotif(); toast('A határidő-értesítések kikapcsolva.'); return; }
  let p = perm();
  if (p === 'default') { try { p = await Notification.requestPermission(); } catch { p = 'denied'; } }
  notif.on = true; save(); renderNotif();
  if (p === 'granted') toast(`Értesítek a határidő előtt ${notif.lead} perccel (a lapnak nyitva kell lennie).`);
  else toast('Rendszerértesítés nincs engedélyezve (' + (p === 'unsupported' ? 'ez a böngésző nem támogatja' : 'a böngésző vagy a fájl:// cím letiltja') + '), ezért az oldalon belül és a lap címében jelzek. Rendszerértesítéshez használd az https-es (pl. GitHub Pages) címet.');
  setTimeout(() => checkDeadlines(), 4800);                                          // a bekapcsolást megerősítő üzenet elolvasható marad, mielőtt az első jelzés jönne
}

export function setLead(v){ if (!LEADS.includes(v)) return; notif.lead = v; save(); renderNotif(); checkDeadlines(); }

function show(items){
  const first = items[0], many = items.length > 3;
  const title = many ? `Feladatnapló · ${items.length} határidő` : first.stage === 'over' || first.stage === 'overday' ? 'Feladatnapló · lejárt határidő' : 'Feladatnapló · közeledő határidő';
  const body = many ? items.slice(0, 3).map(i => i.text).join('\n') + `\n… és még ${items.length - 3}` : items.map(i => i.text).join('\n');
  let sys = false;
  if (perm() === 'granted') {
    try { const n = new Notification(title, { body, tag: many ? 'feladatnaplo-sok' : first.key });
      n.onclick = () => { try { window.focus(); } catch {} flash(first.id); n.close(); }; sys = true; } catch {}
  }
  if (!sys || document.visibilityState === 'visible') toast(body.split('\n')[0] + (items.length > 1 ? ` (+${items.length - 1})` : ''), 'Mutasd', () => flash(first.id));
  if (document.visibilityState !== 'visible') { ui.alertFlag = true; renderHeader(); }       // a lap címe jelzi, ha közben máshol voltál
}

// Percenként hívjuk (clock.js). Visszatér a jelzések számával.
export function checkDeadlines(now = Date.now()){
  if (!notif.on) return 0;
  const sent = pruneSent(getSent(), now), items = pendingAlerts(st.tasks, now, notif.lead, sent);
  if (!items.length) { putSent(sent); return 0; }
  for (const i of items) sent[i.key] = now;
  putSent(sent);                                                                     // előbb rögzítjük, hogy egy másik fül ne jelezzen ugyanarról
  show(items);
  return items.length;
}

window.addEventListener('focus', () => { if (ui.alertFlag) { ui.alertFlag = false; renderHeader(); } });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && ui.alertFlag) { ui.alertFlag = false; renderHeader(); } });
