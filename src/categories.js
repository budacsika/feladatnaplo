// Kategóriák (DOM): színes címke a soron, választó-menü, új kategória, szűrő, űrlap-választó és a Kategóriák panel
import { PALETTE, catCounts, ckey, colorOf, findCat, nextColor, normCat, normDesc, seedDesc } from './categories-model.js';
import { render } from './render.js';
import { $, LS_CATP, esc, ov, st, ui } from './state.js';
import { toast } from './status.js';
import { queueSave } from './storage.js';
import { stamp } from './util.js';

/* ---------- műveletek ---------- */
export const activeCats = () => st.cats.filter(c => c.aktiv !== 'nem');

// egérfölé-szöveg: a kategória neve és a definíciója
export const catTip = c => c ? (c.leiras ? `${c.nev}: ${c.leiras}` : c.nev) : '';

// új kategória (ha már van ilyen név, azt adja vissza)
export function createCategory(name, color, desc){
  const n = normCat(name); if (!n) return null;
  const have = findCat(n, st.cats); if (have) { if (have.aktiv === 'nem') { have.aktiv = 'igen'; queueSave('c'); } return have; }
  const c = { nev: n, szin: PALETTE.includes(color) ? color : nextColor(st.cats), aktiv: 'igen', leiras: normDesc(desc) || seedDesc(n) };
  st.cats.push(c); st.deletedC.delete(ckey(n)); queueSave('c');
  return c;
}

export function setCategory(id, name){
  const t = st.tasks.find(x => x.id === id); if (!t) return;
  const n = normCat(name); if ((t.kategoria || '') === n) return;
  t.kategoria = n; t.modositva = stamp();
  queueSave(); render();
}

// átnevezés: a feladatok és a sablonok is követik; igaz, ha megtörtént
export function renameCategory(oldName, newName){
  const n = normCat(newName), c = findCat(oldName, st.cats); if (!c || !n || n === c.nev) return false;
  const other = findCat(n, st.cats);
  if (other && other !== c) { toast('Ilyen nevű kategória már van.'); return false; }
  const old = c.nev, ts = stamp(); let np = 0;
  for (const t of st.tasks) if (ckey(t.kategoria) === ckey(old)) { t.kategoria = n; t.modositva = ts; }
  for (const t of st.templates) if (ckey(t.kategoria) === ckey(old)) { t.kategoria = n; t.modositva = ts; np++; }
  c.nev = n;
  if (ui.cat === ckey(old)) ui.cat = ckey(n);
  queueSave(); queueSave('c'); if (np) queueSave('t'); render();
  return true;
}

export function setCategoryDesc(name, text){
  const c = findCat(name, st.cats); if (!c) return;
  const d = normDesc(text); if ((c.leiras || '') === d) return;
  c.leiras = d; queueSave('c'); render();
}

export function recolorCategory(name, color){
  const c = findCat(name, st.cats); if (!c || !PALETTE.includes(color) || c.szin === color) return;
  c.szin = color; queueSave('c'); render();
}

export function toggleCategory(name){
  const c = findCat(name, st.cats); if (!c) return;
  c.aktiv = c.aktiv === 'nem' ? 'igen' : 'nem'; queueSave('c'); render();
}

export function deleteCategory(name){
  const c = findCat(name, st.cats); if (!c) return;
  const used = st.tasks.some(t => ckey(t.kategoria) === ckey(c.nev)) || st.templates.some(t => ckey(t.kategoria) === ckey(c.nev));
  if (used) { toast('Használatban lévő kategória nem törölhető – elrejtheted.'); return; }
  st.cats = st.cats.filter(x => x !== c); st.deletedC.add(ckey(c.nev)); if (ui.cat === ckey(c.nev)) ui.cat = 'all';
  queueSave('c'); render();
}

/* ---------- címke a soron ---------- */
export function catChip(t){
  const c = findCat(t.kategoria, st.cats);
  if (!c) return t.kategoria
    ? `<button type="button" class="chip cat" data-act="cat" style="--cc:${colorOf('', [])}" title="Kategória módosítása (nincs a listán)">${esc(t.kategoria)}</button>`
    : '<button type="button" class="chip cat none" data-act="cat" title="Kategória megadása">+ kategória</button>';
  return `<button type="button" class="chip cat" data-act="cat" style="--cc:${esc(c.szin)}" title="${esc(catTip(c))}\n(kattints a módosításhoz)">${esc(c.nev)}</button>`;
}

// <option>-ök egy választóhoz (szerkesztő sor, sablon-űrlap); a kiválasztott akkor is szerepel, ha el van rejtve
export function catOptions(cur){
  const k = ckey(cur), list = st.cats.filter(c => c.aktiv !== 'nem' || ckey(c.nev) === k);
  return `<option value="">– nincs –</option>` + list.map(c => `<option value="${esc(c.nev)}" title="${esc(catTip(c))}"${ckey(c.nev) === k ? ' selected' : ''}>${esc(c.nev)}</option>`).join('');
}

/* ---------- választó-menü ---------- */
let menu = null;
export function closeCatMenu(){ if (menu) { menu.remove(); menu = null; } ui.catMenu = null; }

function menuHTML(target, startNew){
  const cur = target.id ? (st.tasks.find(x => x.id === target.id) || {}).kategoria : ui.newCat;
  const k = ckey(cur), items = activeCats().concat(st.cats.filter(c => c.aktiv === 'nem' && ckey(c.nev) === k));
  const sw = col => `<label class="cm-sw" style="--cc:${col}"><input type="radio" name="szin" value="${col}"${col === nextColor(st.cats) ? ' checked' : ''}><i></i></label>`;
  return (startNew ? '' : items.map(c => `<button type="button" class="cm-item${ckey(c.nev) === k ? ' on' : ''}" data-cm="pick" data-name="${esc(c.nev)}" title="${esc(catTip(c))}" style="--cc:${esc(c.szin)}"><i></i>${esc(c.nev)}</button>`).join('')
      + (k ? '<button type="button" class="cm-item none" data-cm="pick" data-name="">Kategória nélkül</button>' : '')
      + '<button type="button" class="cm-item add" data-cm="new">+ Új kategória…</button>')
    + `<form class="cm-new" data-cm="form"${startNew ? '' : ' hidden'}><input type="text" name="nev" maxlength="40" placeholder="Új kategória neve" autocomplete="off" aria-label="Új kategória neve"><div class="cm-sws">${PALETTE.map(sw).join('')}</div><button type="submit" class="mini ok">Létrehozás</button></form>`;
}

export function openCatMenu(anchor, target, startNew){
  const same = menu && menu.dataset.for === (target.id || '#new'); closeCatMenu(); if (same && !startNew) return;
  menu = document.createElement('div'); menu.id = 'catMenu'; menu.className = 'catmenu'; menu.dataset.for = target.id || '#new'; menu.setAttribute('role', 'menu');
  menu.innerHTML = menuHTML(target, startNew); document.body.appendChild(menu); ui.catMenu = target;
  const r = anchor.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
  const sx = scrollX, sy = scrollY;                                        // a menü a dokumentumhoz horgonyzott: görgetéskor / billentyűzet megjelenésekor nem kell bezárni
  menu.style.left = sx + Math.max(6, Math.min(r.left, innerWidth - w - 6)) + 'px';
  menu.style.top = sy + (r.bottom + h + 8 > innerHeight && r.top - h - 4 > 0 ? r.top - h - 4 : r.bottom + 4) + 'px';
  const inp = menu.querySelector('.cm-new:not([hidden]) input'); if (inp) inp.focus();
}

function applyPick(target, name){
  if (target.id) setCategory(target.id, name); else { ui.newCat = normCat(name); renderCatPick(); }
}

document.addEventListener('click', e => {
  if (!menu) return;
  const b = e.target.closest('#catMenu [data-cm]');
  if (!b) { if (!e.target.closest('[data-act="cat"], [data-catpick="more"]')) closeCatMenu(); return; }
  const target = ui.catMenu;
  if (b.dataset.cm === 'pick') { closeCatMenu(); applyPick(target, b.dataset.name); }
  else if (b.dataset.cm === 'new') { menu.querySelector('.cm-new').hidden = false; menu.querySelectorAll('.cm-item').forEach(x => { x.hidden = true; }); menu.querySelector('.cm-new input').focus(); }
});
document.addEventListener('submit', e => {
  const f = e.target.closest && e.target.closest('#catMenu .cm-new'); if (!f) return;
  e.preventDefault();
  const fd = new FormData(f), c = createCategory(fd.get('nev'), fd.get('szin')); if (!c) { f.querySelector('input').focus(); return; }
  const target = ui.catMenu; closeCatMenu(); applyPick(target, c.nev); render();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && menu) closeCatMenu(); });

/* ---------- új feladat űrlapja: gyors választó ---------- */
export function renderCatPick(){
  const host = $('#catPick'); if (!host) return;
  const k = ckey(ui.newCat), cs = activeCats();
  if (k && !findCat(ui.newCat, st.cats)) ui.newCat = '';
  host.innerHTML = cs.map(c => `<button type="button" class="cpill${ckey(c.nev) === k ? ' on' : ''}" data-catpick="${esc(c.nev)}" title="${esc(catTip(c))}" style="--cc:${esc(c.szin)}" aria-pressed="${ckey(c.nev) === k}">${esc(c.nev)}</button>`).join('')
    + '<button type="button" class="cpill more" data-catpick="more" title="Új kategória felvétele" aria-label="Új kategória">+</button>';
}

export function pickClick(btn){
  if (btn.dataset.catpick === 'more') { openCatMenu(btn, { id: '' }, true); return; }
  ui.newCat = ckey(ui.newCat) === ckey(btn.dataset.catpick) ? '' : btn.dataset.catpick;   // újabb kattintás: kijelölés törlése
  renderCatPick();
}

/* ---------- szűrő ---------- */
export function renderCatFilter(){
  const sel = $('#catFilter'); if (!sel) return;
  const counts = catCounts(st.tasks), used = c => c.aktiv !== 'nem' || counts.get(ckey(c.nev));
  const opts = [['all', 'Minden kategória', ''], ['none', `Kategória nélkül (${counts.get('') || 0})`, ''], ...st.cats.filter(used).map(c => [ckey(c.nev), `${c.nev} (${counts.get(ckey(c.nev)) || 0})`, c.leiras || ''])];
  const key = JSON.stringify(opts);
  if (sel.dataset.key !== key && document.activeElement !== sel) { sel.dataset.key = key; sel.innerHTML = opts.map(([v, l, d]) => `<option value="${esc(v)}"${d ? ` title="${esc(d)}"` : ''}>${esc(l)}</option>`).join(''); }
  if (![...sel.options].some(o => o.value === ui.cat)) ui.cat = 'all';
  if (sel.value !== ui.cat) sel.value = ui.cat;
}

/* ---------- Kategóriák panel ---------- */
export function setCatPanel(on){ ov.cat = on; try { localStorage.setItem(LS_CATP, on ? '1' : '0'); } catch {} renderCategories(true); if (on) $('#catp').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }

let lastKey = '';
function renderPanel(force){
  $('#btnCat').textContent = `Kategóriák (${activeCats().length})`; $('#btnCat').setAttribute('aria-pressed', String(ov.cat));
  const box = $('#catp'); box.hidden = !ov.cat; if (!ov.cat) { lastKey = ''; return; }
  if (!force && box.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
  const counts = catCounts(st.tasks), key = JSON.stringify([st.cats, [...counts], st.templates.map(t => t.kategoria)]);
  if (!force && key === lastKey) return; lastKey = key;
  const tplN = k => st.templates.filter(t => ckey(t.kategoria) === k).length;
  $('#catpBody').innerHTML = st.cats.map(c => {
    const k = ckey(c.nev), n = counts.get(k) || 0, off = c.aktiv === 'nem';
    return `<div class="crow${off ? ' off' : ''}" data-name="${esc(c.nev)}">
      <span class="cr-sws" role="radiogroup" aria-label="Szín">${PALETTE.map(col => `<button type="button" class="cr-sw${col === c.szin ? ' on' : ''}" data-ca="color" data-color="${col}" style="--cc:${col}" title="Szín" aria-label="Szín: ${col}" aria-pressed="${col === c.szin}"></button>`).join('')}</span>
      <input type="text" class="cr-name" value="${esc(c.nev)}" maxlength="40" data-ca="name" aria-label="Kategória neve" title="${esc(catTip(c))}" style="--cc:${esc(c.szin)}">
      <span class="mono cr-n" title="Feladatok száma (a Tároló nélkül)">${n} feladat${tplN(k) ? ` · ${tplN(k)} sablon` : ''}</span>
      <span class="cr-act"><button type="button" class="mini" data-ca="toggle" title="${off ? 'Újra felkínálja a választóban' : 'Nem kínálja fel új besoroláshoz; a meglévők megmaradnak'}">${off ? 'megjelenít' : 'elrejt'}</button><button type="button" class="mini danger" data-ca="del" ${n || tplN(k) ? 'disabled' : ''} title="${n || tplN(k) ? 'Használatban van – nem törölhető' : 'Törlés'}">×</button></span>
      <input type="text" class="cr-desc" value="${esc(c.leiras || '')}" maxlength="240" data-ca="desc" placeholder="Definíció – egérfölé a címkén és a diagramon is megjelenik" aria-label="Definíció: ${esc(c.nev)}"></div>`;
  }).join('') + `<form class="crow cnew" data-ca="newform"><span class="cr-sws">${PALETTE.map(col => `<label class="cm-sw" style="--cc:${col}"><input type="radio" name="szin" value="${col}"${col === nextColor(st.cats) ? ' checked' : ''}><i></i></label>`).join('')}</span><input type="text" name="nev" class="cr-name" maxlength="40" placeholder="+ Új kategória neve" autocomplete="off" aria-label="Új kategória neve"><span class="mono cr-n"></span><span class="cr-act"><button type="submit" class="mini ok">Felvétel</button></span><input type="text" name="leiras" class="cr-desc" maxlength="240" placeholder="Definíció (nem kötelező)" autocomplete="off" aria-label="Az új kategória definíciója"></form>`;
}

export function panelClick(e){
  const b = e.target.closest('[data-ca]'); if (!b) return;
  const row = b.closest('.crow'), name = row && row.dataset.name;
  if (b.dataset.ca === 'color') recolorCategory(name, b.dataset.color);
  else if (b.dataset.ca === 'toggle') toggleCategory(name);
  else if (b.dataset.ca === 'del') deleteCategory(name);
}
export function panelChange(e){
  const d = e.target.closest('[data-ca="desc"]');
  if (d) { setCategoryDesc(d.closest('.crow').dataset.name, d.value); return; }
  const i = e.target.closest('[data-ca="name"]'); if (!i) return;
  const name = i.closest('.crow').dataset.name;
  if (!renameCategory(name, i.value)) i.value = name;
}
export function panelSubmit(e){
  const f = e.target.closest('[data-ca="newform"]'); if (!f) return;
  e.preventDefault();
  const fd = new FormData(f), c = createCategory(fd.get('nev'), fd.get('szin'), fd.get('leiras'));
  if (c) { render(); renderCategories(true); f.querySelector('input[name=nev]') && $('#catpBody input[name=nev]').focus(); } else f.querySelector('input[name=nev]').focus();
}

export function renderCategories(force){ renderCatFilter(); renderCatPick(); renderPanel(force); }
