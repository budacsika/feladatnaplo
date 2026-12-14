// Téma-választó: a témák a src/themes/*.css fájlokból jönnek (build), a kiválasztott azonosító a böngészőben marad meg (nem a CSV-kben)
import { $, LS_THEME, THEMES } from './state.js';

const DEFAULT = THEMES[0].id;
const known = id => THEMES.some(t => t.id === id);

export function currentTheme(){
  let id = ''; try { id = localStorage.getItem(LS_THEME) || ''; } catch {}
  return known(id) ? id : DEFAULT;
}

export function applyTheme(id){
  if (!known(id)) id = DEFAULT;
  document.documentElement.setAttribute('data-theme', id);
  try { localStorage.setItem(LS_THEME, id); } catch {}
  const sel = $('#themeSel'); if (sel && sel.value !== id) sel.value = id;
}

export function initTheme(){
  const sel = $('#themeSel');
  document.documentElement.setAttribute('data-theme', currentTheme());
  if (!sel) return;
  sel.hidden = THEMES.length < 2;                                           // egyetlen témánál nincs mit választani
  sel.innerHTML = THEMES.map(t => `<option value="${t.id}">${t.name}</option>`).join('');
  sel.value = currentTheme();
  sel.addEventListener('change', () => applyTheme(sel.value));
}
