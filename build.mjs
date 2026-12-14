// Egyetlen, önállóan megnyitható feladatnaplo.html összeállítása a src/ forrásból.
//   npm run build          – egyszeri build
//   npm run build -- --watch – újraépít, ha a src/ változik
import { build } from 'esbuild';
import { readFileSync, readdirSync, writeFileSync, watch } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const OUT = join(root, 'feladatnaplo.html');

// Témák: src/themes/<azonosito>.css, az első sorban `/* @theme Megjelenített név */`. Az alapértelmezett a hud.css (mindig az első).
export function loadThemes(dir = join(root, 'src/themes')) {
  const files = readdirSync(dir).filter(f => f.endsWith('.css')).sort((a, b) => (a === 'hud.css' ? -1 : b === 'hud.css' ? 1 : a.localeCompare(b)));
  return files.map(f => {
    const id = f.slice(0, -4), css = readFileSync(join(dir, f), 'utf8'), m = css.match(/\/\*\s*@theme\s+(.+?)\s*\*\//);
    if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`Téma: érvénytelen fájlnév (${f}); kisbetű, szám és kötőjel lehet`);
    if (!m) throw new Error(`Téma: hiányzik a „/* @theme Név */" sor a ${f} elején`);
    if (!css.includes(`html[data-theme="${id}"]`)) throw new Error(`Téma: a ${f}-ben nincs html[data-theme="${id}"] szelektor`);
    return { id, name: m[1], css };
  });
}

async function run() {
  const themes = loadThemes();
  const js = (await build({
    entryPoints: [join(root, 'src/app.js')],
    bundle: true, write: false, format: 'iife', target: 'es2022',
    banner: { js: "'use strict';" },
    define: { __VERSION__: JSON.stringify(pkg.version), __THEMES__: JSON.stringify(themes.map(t => ({ id: t.id, name: t.name }))) },
    legalComments: 'none', logLevel: 'warning',
  })).outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const css = themes.map(t => t.css.trimEnd()).join('\n') + '\n' + readFileSync(join(root, 'src/style.css'), 'utf8');
  const tpl = readFileSync(join(root, 'src/index.template.html'), 'utf8');
  const html = tpl
    .replace('@@STYLE@@', () => '<style>\n' + css.trimEnd() + '\n</style>')
    .replace('@@SCRIPT@@', () => '<script>\n' + js.trimEnd() + '\n</script>');
  writeFileSync(OUT, html);
  console.log(`feladatnaplo.html kész (v${pkg.version}, ${(html.length / 1024).toFixed(0)} KB)`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
await run();
if (process.argv.includes('--watch')) {
  let t = 0;
  watch(join(root, 'src'), { recursive: true }, () => { clearTimeout(t); t = setTimeout(() => run().catch(e => console.error(e.message)), 80); });
  console.log('Figyelem a src/ mappát… (Ctrl+C a kilépéshez)');
}
}
