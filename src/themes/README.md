# Témák

Minden téma egy külön CSS-fájl ebben a mappában. A `npm run build` mindet beleépíti az egyetlen `feladatnaplo.html`-be, és a fejléc jobb oldalán megjelenő **téma-választóból** kapcsolható. A kiválasztott téma a böngészőben marad meg (`localStorage`, `feladatnaplo.theme`), a CSV-fájlokba nem kerül.

## Új téma készítése

1. Másold le a `light.css`-t (vagy a `hud.css`-t) `uj-nev.css` néven. A fájlnév az azonosító: kisbetű, szám, kötőjel.
2. Az első sor: `/* @theme Megjelenített név */` – ez látszik a választóban.
3. A szelektor: `html[data-theme="uj-nev"]{ … }` (az azonosítóval egyezően).
4. Írd át a változók értékét. Minden változót meg kell adni, ez a teszt (`npm run test:pure`) ellenőrzi; a `--mono` (betűtípus) kivétel, az nem kötelező.
5. `npm run build`, majd nyisd meg a `feladatnaplo.html`-t, és válaszd ki a témát.

Ha egy téma nem csak színt változtat, a változók blokkja után tehet külön felülírásokat is, pl.:

```css
html[data-theme="uj-nev"] body::before{display:none}   /* a háttérrács kikapcsolása */
```

## A változók csoportjai

| Csoport | Változók | Mire való |
|---|---|---|
| Felületek | `--bg0`, `--bg1`, `--panel`, `--panel2`, `--pop`, `--tab-*`, `--today-*`, `--field-bg`, `--park-a`, `--pk-bg`, `--pcmd-*` | háttér, panelek, felugró ablakok, a beviteli sáv, a Mai sáv és a Tároló háttere |
| Vonalak, szöveg | `--line`, `--line2`, `--ink`, `--ink2`, `--muted`, `--dim`, `--big` | keretek, elsődleges / másodlagos / halvány szöveg, nagy számok |
| Hangsúlyszínek | `--cyan`, `--cyan2`, `--btn-a`, `--gold`, `--gold2`, `--orange`, `--red`, `--vio`, `--ok`, `--pri-*`, `--vio-ink` | fő hangsúly, megbízó, figyelmeztetések, Tároló |
| Szöveg színes alapon | `--on-cyan`, `--on-vio`, `--on-red`, `--on-cat`, `--mark-ink`, `--mk-check`, `--hm-ink` | olvasható szöveg a színes felületeken (gombok, jelvények, kiemelés) |
| Csatornák | `--cyan-rgb`, `--gold-rgb`, `--vio-rgb`, `--red-rgb`, `--orange-rgb`, `--line-rgb`, `--deep-rgb`, `--shadow-rgb`, `--muted-rgb`, `--bg0-rgb`, `--glow-rgb`, `--hi-rgb` | az átlátszó árnyalatok (`rgba(var(--cyan-rgb), .2)`) – az értéke három szám vesszővel, zárójel nélkül, pl. `53,224,255` |
| Hőtérkép, görgetősáv | `--hm0`, `--hm-we`, `--hm1`…`--hm4`, `--scroll` | az adatgyűjtés-sáv és a görgetősáv |
| Logó, gyűrű, oszlopok | `--ring-*`, `--bar-done-*`, `--bar-open-a` | színátmenetek az SVG-kben |
| Munkaidő-térkép | `--tm-*` | sávok, tengely, rács, „most" jel |

Fontos: a csatorna-változók (`--*-rgb`) és a hozzájuk tartozó fő színek (`--cyan` ↔ `--cyan-rgb`, `--gold` ↔ `--gold-rgb` stb.) ugyanazt a színt jelentik, ezért együtt állítsd őket. Ha a `--deep-rgb` világos, a gombok és mezők áttetsző háttere is világos lesz (a sötét témában ez a sötét árnyalat).

A `color-scheme` (`dark` / `light`) a böngésző saját elemeit (dátumválasztó, görgetősáv, beviteli mezők) igazítja a témához – mindig állítsd be.

## Amit a téma nem érint

- A **kategóriák színei**: azok a `kategoriak.csv`-ből jönnek, mert a kategóriához tartoznak. A téma legfeljebb az olvashatóságukat javíthatja felülírással (lásd `light.css` alja).
- A **nyomtatás**: a nyomtatási nézet mindig fehér alapú, a téma nem számít.
- Az adatok: a téma kizárólag megjelenés.

## Fix szín tilos

A `style.css`-ben, a `dash.js`-ben, a `timemap.js`-ben és a sablonban nem lehet közvetlen `#hex` vagy `rgba(1,2,3,…)` szín; mindig változót használj (`var(--cyan)`, `rgba(var(--cyan-rgb), .2)`). SVG-nél a prezentációs attribútum (`stroke="…"`) helyett `style="stroke:var(--cyan)"` kell, mert az attribútumban a `var()` nem megbízható. A `tests/themes.test.js` ezt ellenőrzi.
