// Összefoglaló panel: időszaki lista a kész és nyitva maradt feladatokról; másolás és CSV letöltés
import { $, ov, st, live } from './state.js';
import { summaryCSV, summaryModel, summaryText } from './summary.js';
import { toast } from './status.js';
import { monthDays, weekDays } from './util.js';
import { capOf } from './worktime.js';

ov.sm = 'm'; ov.so = 0; ov.sOpen = false; ov.sTime = true; ov.sTasks = true;            // sm: 'w' | 'm'; so: eltolás az aktuálistól

const md = ds => { const [, m, d] = ds.split('-').map(Number); return `${['jan.', 'febr.', 'márc.', 'ápr.', 'máj.', 'jún.', 'júl.', 'aug.', 'szept.', 'okt.', 'nov.', 'dec.'][m - 1]} ${d}.`; };

function period(now){
  const nd = new Date(now);
  if (ov.sm === 'w') { const d = weekDays(ov.so, nd); return { days: d, label: `${d[0].slice(0, 4)}. ${md(d[0])} – ${md(d[6])}` }; }
  const mm = monthDays(ov.so, nd); return { days: mm.days, label: mm.first.toLocaleDateString('hu-HU', { year: 'numeric', month: 'long' }) };
}

export const summaryOpts = () => ({ time: ov.sTime, open: ov.sTasks });

// a szöveg és a CSV ugyanabból a modellből készül (az éppen kiválasztott időszakra)
export function currentSummary(){
  const now = Date.now(), pr = period(now), m = summaryModel(st.tasks, st.sessions, pr.days, now, capOf(live.gap), summaryOpts());
  return { m, pr, text: summaryText(m, pr.label, summaryOpts()), csv: summaryCSV(m, summaryOpts()) };
}

export function renderSummary(){
  $('#btnSum').setAttribute('aria-pressed', String(ov.sOpen));
  const box = $('#sum'); box.hidden = !ov.sOpen; if (!ov.sOpen) return;
  const { m, pr, text } = currentSummary();
  $('#sumMode').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m === ov.sm)));
  $('#sumRange').textContent = pr.label; $('#sumTime').checked = ov.sTime; $('#sumOpenT').checked = ov.sTasks;
  $('#sumCount').textContent = `${m.doneN} kész${ov.sTasks ? ' · ' + m.openN + ' nyitva' : ''}`;
  const ta = $('#sumText'); if (ta.value !== text) { ta.value = text; ta.rows = Math.min(24, Math.max(6, text.split('\n').length + 1)); }
}

export function setSummaryOpen(on){ ov.sOpen = on; renderSummary(); if (on) $('#sum').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
export function setSummaryMode(m){ ov.sm = m; ov.so = 0; renderSummary(); }
export function shiftSummary(d){ ov.so = d === 0 ? 0 : ov.so + d; renderSummary(); }
export function setSummaryOption(k, v){ ov[k] = v; renderSummary(); }

export async function copySummary(){
  const text = currentSummary().text;
  try { await navigator.clipboard.writeText(text); toast('Az összefoglaló a vágólapra került.'); return; } catch {}
  const ta = $('#sumText'); ta.focus(); ta.select();
  try { if (document.execCommand('copy')) { toast('Az összefoglaló a vágólapra került.'); return; } } catch {}
  toast('A másolás nem sikerült – a szöveg ki van jelölve, Ctrl+C-vel másolhatod.');
}

export function downloadSummary(){
  const { m, csv } = currentSummary();
  if (!m.doneN && !(ov.sTasks && m.openN)) { toast('Ebben az időszakban nincs mit exportálni.'); return; }
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a');
  a.href = url; a.download = `feladatnaplo_osszefoglalo_${m.from}_${m.to}.csv`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast(`CSV letöltve (${m.doneN + (ov.sTasks ? m.openN : 0)} sor).`);
}

