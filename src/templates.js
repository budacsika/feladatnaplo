// Sablonok (ismétlődő feladatok): a sablonokból esedékes feladatok létrehozása és a Sablonok panel
import { resolveWho } from './autocomplete.js';
import { catOptions, catTip } from './categories.js';
import { findCat } from './categories-model.js';
import { render } from './render.js';
import { $, LS_TPL, esc, ov, st, ui } from './state.js';
import { toast } from './status.js';
import { queueSave } from './storage.js';
import { MAX_AHEAD, RULES, addDays, describeRule, nextDue, normTemplate, planGeneration } from './templates-model.js';
import { dayLabel, newId, stamp, todayStr } from './util.js';

const WD = ['Hétfő', 'Kedd', 'Szerda', 'Csütörtök', 'Péntek', 'Szombat', 'Vasárnap'];

/* ---------- generálás ---------- */
// Az esedékes feladatok létrehozása (indításkor, mappa-megnyitáskor, percenként, sablon mentésekor). Visszatér: hány feladat jött létre.
export function generateDue(){
  if (!st.booted || !st.templates.length) return 0;
  const ids = new Set(st.tasks.map(t => t.id)); st.deleted.forEach(id => ids.add(id));        // a törölt feladat nem támad fel
  const { items, upto } = planGeneration(st.templates, todayStr(), ids, stamp());
  if (!items.length && !upto.size) return 0;
  for (const it of items) st.tasks.push(it.task);
  for (const t of st.templates) if (upto.has(t.id)) t.utolso = upto.get(t.id);
  if (items.length) queueSave();
  queueSave('t'); render();
  if (items.length) toast(items.length === 1 ? 'Ismétlődő feladat létrehozva: ' + items[0].task.feladat.slice(0, 80) : `${items.length} ismétlődő feladat létrehozva.`);
  return items.length;
}

// A következő esedékesség azonnali létrehozása (a „Most" gomb): a kiválasztott sablonból, a szokásos azonosítóval, így később nem duplázódik
export function createNow(id){
  const t = st.templates.find(x => x.id === id); if (!t) return;
  const due = nextDue(t, todayStr()); if (!due) { toast('Egy éven belül nincs esedékesség.'); return; }
  const tid = `s_${t.id}_${due}`;
  if (st.tasks.some(x => x.id === tid)) { toast('Ez az esedékesség már létre van hozva.'); return; }
  const now = stamp();
  st.tasks.push({ id: tid, datum: todayStr(), feladat: t.szoveg, megbizo: t.megbizo || '', kategoria: t.kategoria || '', hatarido: t.ido ? `${due}T${t.ido}` : due, statusz: 'nyitott', letrehozva: now, modositva: now, lezarva: '', tarolo: '' });
  queueSave(); render(); toast(`Létrehozva: ${t.szoveg.slice(0, 60)} (határidő ${due.slice(5).replace('-', '.')}.)`);
}

/* ---------- panel ---------- */
export function setTemplatesOpen(on){
  ov.tpl = on; try { localStorage.setItem(LS_TPL, on ? '1' : '0'); } catch {}
  if (!on) { ui.tplEdit = null; ui.tplDraft = null; }
  renderTemplates(true);
  if (on) $('#tpl').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// új sablon űrlapja (a draft egy feladatból előtöltheti a szöveget, megbízót és határidő-időt)
export function openTemplateForm(id, draft){
  ui.tplEdit = id || 'new'; ui.tplDraft = draft || null;
  ov.tpl = true; try { localStorage.setItem(LS_TPL, '1'); } catch {}
  renderTemplates(true);
  $('#tpl').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  const i = document.querySelector('#tpl .tpl-form [name=szoveg]'); if (i) i.focus();
}

export function templateFromTask(id){
  const t = st.tasks.find(x => x.id === id); if (!t) return;
  openTemplateForm(null, { szoveg: t.feladat, megbizo: t.megbizo || '', kategoria: t.kategoria || '', ido: t.hatarido && t.hatarido.length > 10 ? t.hatarido.slice(11, 16) : '16:30' });
}

const blank = () => ({ id: '', szoveg: '', megbizo: '', kategoria: '', szabaly: 'havi_munkanap', param: 5, elore: 0, ido: '16:30', aktiv: 'igen', utolso: '', modositva: '' });

function formHTML(){
  const cur = ui.tplEdit === 'new' ? { ...blank(), ...(ui.tplDraft || {}) } : st.templates.find(x => x.id === ui.tplEdit);
  if (!cur) { ui.tplEdit = null; return ''; }
  const r = RULES[cur.szabaly] || RULES.havi_munkanap, pn = r.param && cur.szabaly !== 'heti' ? cur.param : RULES.havi_munkanap.param.def;
  return `<form class="tpl-form" data-id="${esc(ui.tplEdit === 'new' ? '' : cur.id)}" autocomplete="off">
    <label class="f1"><span class="cap">Feladat szövege</span><input type="text" name="szoveg" required maxlength="300" value="${esc(cur.szoveg)}" placeholder="pl. Havi számviteli riport #riport"></label>
    <label><span class="cap">Megbízó</span><input type="text" name="megbizo" class="who-input" autocomplete="off" value="${esc(cur.megbizo)}" placeholder="kezdd el gépelni a nevét…"></label>
    <label><span class="cap">Kategória</span><select name="kategoria">${catOptions(cur.kategoria)}</select></label>
    <label><span class="cap">Ismétlődés</span><select name="szabaly">${Object.entries(RULES).map(([k, v]) => `<option value="${k}"${k === cur.szabaly ? ' selected' : ''}>${esc(v.name)}</option>`).join('')}</select></label>
    <label class="tpl-p" data-p="n"><span class="cap">${cur.szabaly === 'havi_nap' ? 'A hónap hányadik napja' : 'Hányadik munkanap'}</span><input type="number" name="pn" min="1" max="${cur.szabaly === 'havi_nap' ? 31 : 23}" value="${pn}"></label>
    <label class="tpl-p" data-p="w"><span class="cap">A hét napja</span><select name="pw">${WD.map((n, i) => `<option value="${i + 1}"${cur.szabaly === 'heti' && +cur.param === i + 1 ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
    <label><span class="cap">Megjelenik (nappal előtte)</span><input type="number" name="elore" min="0" max="${MAX_AHEAD}" value="${cur.elore}"></label>
    <label><span class="cap">Határidő ideje</span><input type="time" name="ido" value="${esc(cur.ido)}" title="Üresen hagyva a nap végéig érvényes"></label>
    <div class="tpl-act"><button class="primary" type="submit">${ui.tplEdit === 'new' ? 'Sablon létrehozása' : 'Mentés'}</button><button type="button" class="mini" data-tact="cancel">Mégse</button></div>
    <p class="tpl-prev hint" aria-live="polite"></p>
  </form>`;
}

// az űrlap mezőiből sablon-objektum (érvénytelen: null)
function readForm(f){
  const fd = new FormData(f), szabaly = String(fd.get('szabaly'));
  const old = st.templates.find(x => x.id === f.dataset.id);
  return normTemplate({ id: f.dataset.id || '', szoveg: fd.get('szoveg'), megbizo: fd.get('megbizo'), kategoria: fd.get('kategoria'), szabaly, param: szabaly === 'heti' ? fd.get('pw') : fd.get('pn'), elore: fd.get('elore'), ido: fd.get('ido'),
    aktiv: old ? old.aktiv : 'igen', utolso: old ? old.utolso : '', modositva: old ? old.modositva : '' });
}

// az űrlap ismétlődés-függő mezői és az élő előnézet
export function syncTemplateForm(f){
  const rule = f.elements.szabaly.value, r = RULES[rule];
  f.querySelectorAll('.tpl-p').forEach(l => { l.hidden = !r.param || (l.dataset.p === 'w') !== (rule === 'heti'); });
  const pn = f.elements.pn; if (r.param && rule !== 'heti') { pn.max = r.param.max; if (+pn.value > r.param.max) pn.value = r.param.max; f.querySelector('[data-p=n] .cap').textContent = rule === 'havi_nap' ? 'A hónap hányadik napja' : 'Hányadik munkanap'; }
  const t = readForm(f), p = f.querySelector('.tpl-prev');
  if (!t) { p.textContent = 'Add meg a feladat szövegét és az ismétlődést.'; return; }
  const nx = nextDue(t, todayStr());
  p.textContent = describeRule(t) + (nx ? ` · következő esedékesség: ${dayLabel(nx)}${nx === todayStr() ? ' (ma)' : ''}` : '');
}

export function saveTemplateForm(f){
  const who = resolveWho(f.elements.megbizo); if (who === null) return;
  f.elements.megbizo.value = who;
  const t = readForm(f);
  if (!t) { toast('Hiányzó vagy hibás adat: a szöveg és az ismétlődés kötelező.'); return; }
  const stampNow = stamp();
  if (f.dataset.id) { const m = st.templates.find(x => x.id === f.dataset.id); if (!m) return; Object.assign(m, t, { id: m.id, utolso: m.utolso, aktiv: m.aktiv, modositva: stampNow }); }
  else { t.id = newId(); t.utolso = addDays(todayStr(), -1); t.modositva = stampNow; st.templates.push(t); st.deletedT.delete(t.id); }   // az „utolsó feldolgozott nap" tegnap: a mai esedékesség még jön, a múlt már nem
  ui.tplEdit = null; ui.tplDraft = null;
  queueSave('t'); renderTemplates(true);
  const n = generateDue();
  if (!n) toast('Sablon mentve.');
}

export function templateAction(act, id){
  const t = st.templates.find(x => x.id === id);
  if (act === 'cancel') { ui.tplEdit = null; ui.tplDraft = null; renderTemplates(true); return; }
  if (!t) return;
  if (act === 'edit') openTemplateForm(id);
  else if (act === 'now') createNow(id);
  else if (act === 'toggle') { t.aktiv = t.aktiv === 'nem' ? 'igen' : 'nem'; t.modositva = stamp(); if (t.aktiv === 'igen') t.utolso = t.utolso > addDays(todayStr(), -1) ? t.utolso : addDays(todayStr(), -1); queueSave('t'); renderTemplates(true); }
  else if (act === 'del') {
    if (!confirm('Törlöd ezt a sablont?\n\n' + t.szoveg.slice(0, 120) + '\n\nA már létrehozott feladatok megmaradnak.')) return;
    st.templates = st.templates.filter(x => x !== t); st.deletedT.add(id); queueSave('t'); renderTemplates(true);
    toast('Sablon törölve.', 'Visszavonás', () => { st.templates.push(t); st.deletedT.delete(id); queueSave('t'); renderTemplates(true); });
  }
}

let lastKey = '';
export function renderTemplates(force){
  $('#btnTpl').textContent = `Sablonok (${st.templates.length})`; $('#btnTpl').setAttribute('aria-pressed', String(ov.tpl));
  const box = $('#tpl'); box.hidden = !ov.tpl; if (!ov.tpl) { lastKey = ''; return; }
  if (!force && ui.tplEdit && box.contains(document.activeElement)) return;        // gépelés közben nem rajzoljuk újra az űrlapot
  const today = todayStr(), key = JSON.stringify([st.templates, ui.tplEdit, ui.tplDraft, today]);
  if (!force && key === lastKey) return; lastKey = key;
  $('#tplCount').textContent = st.templates.length ? `${st.templates.filter(t => t.aktiv !== 'nem').length} aktív / ${st.templates.length}` : '';
  const row = t => {
    const nx = t.aktiv === 'nem' ? '' : nextDue(t, today), off = t.aktiv === 'nem';
    return `<div class="trow${off ? ' off' : ''}" data-id="${esc(t.id)}"><div class="tmain"><b>${esc(t.szoveg)}</b>${t.megbizo ? `<small>${esc(t.megbizo)}</small>` : ''}${t.kategoria ? `<small class="tcat" title="${esc(catTip(findCat(t.kategoria, st.cats)) || t.kategoria)}" style="--cc:${esc((findCat(t.kategoria, st.cats) || { szin: '#9fb3c4' }).szin)}">${esc(t.kategoria)}</small>` : ''}${off ? '<small>szünetel</small>' : ''}<span class="dim">${esc(describeRule(t))}</span></div>
      <span class="mono tnext" title="Következő esedékesség">${off ? '—' : nx ? esc(dayLabel(nx)) : 'nincs 1 éven belül'}</span>
      <span class="tact"><button type="button" class="mini" data-tact="now" title="A következő esedékesség létrehozása most" aria-label="Létrehozás most">▶ most</button><button type="button" class="mini" data-tact="edit" title="Szerkesztés" aria-label="Szerkesztés">✎</button><button type="button" class="mini" data-tact="toggle" title="${off ? 'Újra aktív' : 'Szüneteltetés'}" aria-label="${off ? 'Újra aktív' : 'Szüneteltetés'}">${off ? '▷' : '⏸'}</button><button type="button" class="mini" data-tact="del" title="Törlés" aria-label="Törlés">✕</button></span></div>`;
  };
  const list = st.templates.slice().sort((a, b) => (a.aktiv === 'nem') - (b.aktiv === 'nem') || a.szoveg.localeCompare(b.szoveg, 'hu'));
  $('#tplBody').innerHTML = (ui.tplEdit ? formHTML() : '')
    + (list.length ? list.map(row).join('') : (ui.tplEdit ? '' : '<div class="empty sm">Még nincs sablon. Példa: „Havi számviteli riport” – minden hónap 5. munkanapján, 3 nappal előtte jelenik meg, határidő 16:30. Egy meglévő feladat sorában a ↻ gombbal is készíthetsz belőle sablont.</div>'));
  const f = $('#tplBody .tpl-form'); if (f) syncTemplateForm(f);
}
