// Határidő-értesítések: mikor és miről kell jelezni (DOM-mentes)
import { dueInfo, isParked } from './tasks.js';
import { fmtLeft, pad } from './util.js';

export const LEADS = [15, 30, 60, 120];                 // „ennyi perccel a határidő előtt" választható értékek
export const OVER_WINDOW = 2 * 3600e3;                  // a lejárat után még ennyi ideig jelzünk (a régen lejártakat nem zúdítjuk újra)
export const MORNING = 8;                               // a csak dátumos határidőről a nap 8:00-tól jelzünk
export const SENT_KEEP = 14 * 86400e3;

const hm = ms => { const d = new Date(ms); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const clip = (s, n = 90) => String(s).length > n ? String(s).slice(0, n - 1) + '…' : String(s);

/**
 * Melyik nyitott feladatról kell most jelezni? sent: { kulcs: időbélyeg } – amiről már jeleztünk.
 * Szakaszok: pre (a határidő előtt `lead` percen belül), over (lejárt, de legfeljebb 2 órája), day (csak dátum: a határidő napján 8:00-tól),
 * overday (csak dátum: tegnapi határidő, ma reggel 8:00-tól). A kulcs a feladat azonosítójából, a határidőből és a szakaszból áll,
 * így a határidő átírása után újra jelez, de ugyanarról kétszer nem.
 */
export function pendingAlerts(tasks, now, lead, sent = {}){
  const out = [], nd = new Date(now), today = `${nd.getFullYear()}-${pad(nd.getMonth() + 1)}-${pad(nd.getDate())}`, morning = nd.getHours() >= MORNING;
  const yd = new Date(nd.getFullYear(), nd.getMonth(), nd.getDate() - 1), yday = `${yd.getFullYear()}-${pad(yd.getMonth() + 1)}-${pad(yd.getDate())}`;
  for (const t of tasks) {
    if (t.statusz === 'kesz' || isParked(t) || !t.hatarido) continue;
    const di = dueInfo(t, now); if (!di) continue;
    let stage = '', text = '';
    if (di.hasTime) {
      if (di.diff > 0 && di.diff <= lead * 60e3) { stage = 'pre'; text = `${clip(t.feladat)} – ${fmtLeft(di.diff)} múlva (${hm(di.due)})`; }
      else if (di.diff <= 0 && di.diff > -OVER_WINDOW) { stage = 'over'; text = `Lejárt: ${clip(t.feladat)} (${hm(di.due)})`; }
    } else if (morning) {
      if (t.hatarido === today) { stage = 'day'; text = `Ma lejár: ${clip(t.feladat)}`; }
      else if (t.hatarido === yday) { stage = 'overday'; text = `Tegnap lejárt: ${clip(t.feladat)}`; }
    }
    if (!stage) continue;
    const key = `${t.id}|${t.hatarido}|${stage}`; if (sent[key]) continue;
    out.push({ key, id: t.id, stage, text, due: di.due });
  }
  return out.sort((a, b) => a.due - b.due);
}

export function pruneSent(sent, now){
  const o = {}; for (const k in sent) if (now - sent[k] < SENT_KEEP) o[k] = sent[k]; return o;
}
