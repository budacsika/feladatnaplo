# Feladatnapló

*A single-file personal task log (Hungarian UI) that runs in the browser and keeps its data in local CSV files. No server, no dependencies.*

Személyes feladatnapló egyetlen HTML fájlban. Edge-ben vagy Chrome-ban fut, telepítés és szerver nélkül, az adatok a saját gépeden, CSV fájlokban vannak. Semmi nem hagyja el a gépet, nincs külső betűtípus, szkript vagy hálózati hívás.

## Kipróbálás

Élő változat (GitHub Pages): <https://budacsika.github.io/feladatnaplo/>

- Mappa kiválasztása nélkül is kipróbálható: ilyenkor az adatok csak ebben a böngészőben maradnak (helyi tár), és nem mennek sehova.
- Ha fájlokba szeretnéd menteni, Edge-ben vagy Chrome-ban válassz egy mappát a jobb felső állapotjelzőn. Az oldal ekkor sem tölt fel semmit: az adatok a saját gépeden lévő CSV-be kerülnek.
- A feladatok pár másodperc alatt felvihetők: írd be a szöveget (a `#címke` a szövegben címkévé válik), állíts határidőt, és nyomj Entert.

## Gyors kezdés

1. Másold a `feladatnaplo.html` fájlt abba a mappába, ahol az adatokat tárolni szeretnéd (pl. `00_MUNKA\mytask`).
2. Nyisd meg Edge-ben vagy Chrome-ban, és az első indításkor a jobb felső állapotjelzőre kattintva válaszd ki ugyanazt a mappát. A böngésző megjegyzi, később egy kattintás elég az újracsatlakozáshoz.
3. A program ebbe a mappába írja a `feladatnaplo.csv`, a `megbizok.csv` és a `tortenet.csv` fájlt. A napi biztonsági másolatok a `mentesek` almappába kerülnek (az utolsó 60-at tartja meg).

Frissítéskor elég a `feladatnaplo.html` fájlt lecserélni, az adatok a CSV-kben maradnak.

> A mappa-hozzáférés a File System Access API-n alapul, ezért Chromium-alapú böngésző kell (Edge, Chrome). Mappa nélkül is működik, ilyenkor az adatok a böngésző helyi tárában vannak, és a mappa kiválasztásakor összefésülődnek a fájlokkal.

## Funkciók

**Felvitel és szerkesztés**
- Gyors felvitel az oldal tetején: szöveg, megbízó, határidő (gyorsgombok: +2 ó, Ma 16:30 – a munkaidő vége, Holnap 9:00), dátum (alapból a mai nap, a rögzítés időpontja a háttérben mentődik)
- `#címke` a szövegben; a leggyakoribb címkék gombként is beszúrhatók
- Szerkesztés, törlés, visszavonás; kész jelölés (a lezárás ideje is mentődik)
- A kész feladatok a nap aljára kerülnek, a nyitottak a rögzítés ideje szerint rendezettek

**Hosszú lista kezelése**
- A lista hónap › hét › nap csoportokban jelenik meg (a hónap a hét hétfőjének hónapja szerint; a jelenlegi hónapnak nincs külön fejléce). Minden fejlécen látszik: hány nap, hány feladat kész, zárva a nyitottak száma
- Alapból nyitva: a jelenlegi hét és minden hónap/hét/nap, amelyikben megoldatlan feladat van; a csupa kész, régebbi csoportok zárva. Keresés/szűrés közben minden találat látszik; a „Mind kinyit" és az „Alapnézet" gombok a csoportokra is hatnak; nyomtatásban minden kinyílik
- **Adatgyűjtés hőtérkép-sáv** a lista fölött: egy négyzet egy nap (oszlop egy hét, hétfőtől vasárnapig), színe a napi feladatok számát mutatja, arany pont = van nyitott feladat, arany keret = ma. Az összegző sor: mióta, hány nap, hány munkanap, hány feladat. A négyzetre kattintva a lista az adott naphoz ugrik (kinyitja a hetét és a hónapját is)

**Témák**
- A fejléc jobb oldalán a „Téma" választóval kapcsolható a megjelenés (jelenleg: *Sötét HUD* – az alap, és *Világos*). A választás a böngészőben marad meg, nem kerül a CSV-fájlokba, és a nyomtatást nem érinti.
- Minden téma egy külön CSS-fájl a `src/themes/` mappában, amely csak változókat (színeket) tartalmaz; a `npm run build` mindet beleépíti az egyetlen HTML-be. Új téma készítése: lásd `src/themes/README.md`.
- A kategóriák színei a kategóriáké (`kategoriak.csv`), nem a témáé.

**Kategóriák**
- Minden feladat besorolható egy kategóriába: alapból *Hibakeresés*, *Új fejlesztés*, *Rendszeres*; saját kategória bármikor felvehető. Minden kategóriának saját színe van, a feladat sorában színes címkeként látszik.
- Új feladatnál az űrlap „Kategória” sorában egy kattintással kijelölhető (újabb kattintás törli; a „megtart” pipa a kategóriát is megtartja). Meglévő feladatnál a soron lévő címkére (kategória nélkül: halvány „+ kategória”) kattintva nyílik a választó, ahonnan új kategória is felvehető; a szerkesztő sorban és a sablon-űrlapon is van választó.
- Visszamenőleges besoroláshoz: a „Minden kategória” szűrő „Kategória nélkül (n)” értéke csak a besorolatlan feladatokat mutatja, és besoroláskor a sor kikerül a listából.
- Minden kategóriának lehet **definíciója**: a címkére, a besorolás-gombokra, a választó menüre, a szűrő listájára és a munkaidő-térkép kategória-sávjaira víve megjelenik. A „Kategóriák” panelen a név alatti mezőben szerkeszthető (új kategóriánál is megadható). A gyakori nevekhez (support, Napi teendők, Hibakeresés, Meeting, Új fejlesztés) javasolt definíció kerül be, de csak akkor, ha a `kategoriak.csv`-ben még nincs `leiras` oszlop, vagy új kategória jön létre; a mentett (akár üresre törölt) definíciót soha nem írja felül.
- A „Kategóriák” panelen átnevezhető (a feladatok és sablonok követik), átszínezhető (8 színből), elrejthető (az új besoroláshoz nem kínálja fel, a meglévők megmaradnak) és – ha nincs használatban – törölhető.
- A sablonból generált feladat örökli a sablon kategóriáját.
- Munkaidő-térkép: „Mennyi időt vitt el egy-egy kategória?” kártya (és táblázat), a kategória színével; a „Mit látunk” rész jelzi, ha a mért idő jelentős része még kategória nélküli. Széles kijelzőn (900 px felett) a kategória- és a megbízó-kártya egymás mellett áll.

**Megbízók**
- Külön lista (`megbizok.csv`), elgépelés-védő automatikus kiegészítéssel: ismeretlen név nem rögzíthető véletlenül, a hasonló nevet felajánlja
- Megbízói panel: kitől hány feladat jött, átnevezés (a feladatok követik), inaktiválás

**Ismétlődő feladatok (Sablonok)**
- A „Sablonok" gombbal nyíló panelen sablont készíthetsz a rendszeres feladatokhoz (havi riport a számvitelnek, KSH-jelentés, heti ellenőrzés). Egy meglévő feladat sorában a ↻ gombbal is indítható: a szöveg és a megbízó előtöltődik.
- Ismétlődés: **havi, adott napon** (a 31. a rövidebb hónapok végére csúszik), **havi N. munkanapon**, **havi utolsó munkanapon**, **hetente** egy adott napon, **minden munkanapon**. A munkanap = hétköznap, a törvényes ünnepek (húsvét, pünkösdhétfő, nagypéntek és a fix ünnepek) kihagyásával; az áthelyezett munkanapokat/pihenőnapokat nem ismeri.
- **Megjelenik (nappal előtte)**: 0–14 nappal az esedékesség előtt létrejön a feladat (a mai dátummal), a határideje viszont az esedékes nap (a megadott idővel, üresen a nap vége). Így a havi 5. munkanapi riport már hetekkel előtte látszik a listán, de a határidő pontos.
- Létrehozás: induláskor, mappa-megnyitáskor és minden új napon automatikusan. Szabadság után a kis pótlási ablakon belüli (napi: 0, heti: 3, havi: 14 nap) esedékesség még létrejön, a régebbi nem. Az azonosító a sablonból és az esedékes napból képződik, így két gépen / két fülön sem keletkezik dupla, és a törölt feladat nem támad fel.
- Soronként: ▶ most (a következő esedékesség azonnali létrehozása), ✎ szerkesztés, ⏸ szüneteltetés, ✕ törlés (a már létrehozott feladatok megmaradnak). Szerkesztés közben élő előnézet mutatja a szabály szövegét és a következő esedékességet.
- A sablonok a `sablonok.csv`-ben vannak (napi mentés is készül róla), több gép között azonosító szerint egyesülnek.

**Összefoglaló (export)**
- Az „Összefoglaló" gomb panelt nyit: hét vagy hónap (‹ ● › lapozással) szerint megbízónként csoportosítja az **elvégzett** feladatokat a lezárás napjával és a mért idővel, majd a **nyitva maradtakat** (azokat is, amelyek csak később zárultak le). Az „idők" és a „nyitottak" jelölővel kapcsolható. Ha van besorolt feladat, a szöveg elején „Kategóriák szerint" bontás is van (kész feladatok száma és az időszak mért ideje kategóriánként), a feladatsorok végén pedig a kategória neve.
- **Másolás**: egyszerű szöveg levélbe, csevegőbe, beszámolóba. **CSV letöltés**: Excel-barát (`;`, UTF-8 BOM) fájl `statusz;megbizo;kategoria;datum;lezarva;hatarido;feladat;merd_ido_perc` oszlopokkal. A képletnek látszó szöveg (`=`, `+`, `-`, `@` kezdetű) elé védő aposztróf kerül, hogy Excel ne értelmezze képletként; ez csak az exportra érvényes.

**Határidők**
- Határidő-értesítés: a fejléc 🔔 gombjával kapcsolható be, mellette választható, hány perccel a határidő előtt (15 / 30 / 60 / 120) jelezzen. Jelez a közeledő határidőről, a (legfeljebb 2 órája) lejártról, a csak dátumos határidőről pedig a nap 8:00-tól. Ugyanarról egy határidőről egyszer jelez (a határidő átírása után újra), egyszerre sok jelzés egy értesítésbe vonódik össze.
- Rendszerértesítést a böngésző csak engedéllyel és nagyjából csak `https` (pl. GitHub Pages) vagy `localhost` címről ad; `fájl://` címről megnyitva a program az oldalon belül jelez (üzenet + 🔔 a lap címében), a lapnak nyitva kell lennie.
- Kiemelés: lejárt (piros), ≤1 óra (narancs), ≤2 óra (arany); csak dátum esetén a nap végéig érvényes
- A napi sávban és a böngésző címében is látszik a sürgős feladatok száma

**Napi nézet és statisztika**
- Felül a napi státusz: gyűrű, számok (kész, nyitott, lejárt, régebbi nyitott, ma lezárva) és a közelgő határidők
- A munkaidő-térkép „Mennyi időt vitt el egy-egy megbízó?" kártyája megbízónként mutatja a mért időt, a részesedést és a feladatok számát (a táblázat nézetben mind a megbízó látszik)
- Alul a heti és havi áttekintés (mutatók, oszlopdiagram, naptár-hőtérkép, megbízói és címke-toplisták, lapozás), valamint a megbízói statisztika
- A napi szekciók összecsukhatók: alapból a mai nap és minden olyan nap nyitva van, amelyikben van még megoldatlan feladat; a csupa kész napok zártak, fejlécükön látszik a kész/összes arány. Az „alapnézet” gomb visszaállítja ezt, a „mind kinyit” mindent kinyit. Keresés, szűrés és nyomtatás közben minden nap látszik

**Tároló**
- Nem ütemezett feladatoknak (az űrlapon a „tárolóba" jelölővel). Nincs dátumuk és határidejük, nem számítanak bele a statisztikákba
- Egy kattintással (Ma / Holnap / választott nap) átkerülnek a rendes feladatok közé; a szerkesztő nézetből vissza is tehetők
- Keresés a Tárolóban is szűr

**Előzmények és napi napló**
- Minden változás naplózódik: létrehozás, lezárás / újranyitás, határidő-, megbízó-, nap- és szövegmódosítás, tárolóba tétel és kivétel, törlés és visszavonás. A napló a `tortenet.csv`-be kerül, és csak bővül: a sorok sosem módosulnak.
- Feladatonkénti idővonal: a sor végén az óra ikonra kattintva a feladat alatt kinyílik a története (pl. `11.09. 09:12 Létrehozva`, `11.09. 10:35 Határidő: … → …`, `11.09. 14:20 Lezárva`). A Tárolóban lévő tételeknél is működik.
- Napi napló: a „Napló" gombbal megnyíló panel egy nap összes eseményét mutatja időrendben (a törölt feladatokét is), ‹ › gombokkal és dátumválasztóval lapozható.
- Jegyzet a naplóból: a Napló tetején feladatot választasz (alapból az éppen mért), beírod a jegyzetet (max. 300 karakter), és Enterrel vagy a „Jegyzet" gombbal felviszed. Az időbélyeg a most; a mellette lévő időmezővel az éppen megnyitott nap tetszőleges (nem jövőbeli) időpontjára is felvehető, így utólag is pótolható. A jegyzet a feladathoz kötődik (a feladat sorában és előzményeiben is látszik), és a `tortenet.csv`-be kerül.
- „Feladatonként" összkép a Naplóban: minden feladat, amin aznap volt mért idő vagy jegyzet, a mért idővel és a feladathoz valaha írt összes jegyzet időrendi listájával (az adott napiak normál, a más napiak halványabb betűvel, dátummal; a fejlécben „2 jegyzet ma · 5 összesen”). Így egy ismétlődő gyűjtő-feladat (pl. „Emailek, Mantis check") 30 perce mellett látszik, hogy az 5 részfeladat volt.
- A naplózás előtt felvett feladatoknál a létrehozás és a lezárás ideje a feladat saját időbélyegeiből látszik (halványabban). A külső módosítások (pl. Excelből szerkesztett CSV) nem számítanak a program saját változtatásának, ezért nem kerülnek a naplóba.
- Több gép / fájl között azonosító szerinti unióval egyesül, így nem vész el esemény.
- A napló nem kerül a nyomtatásba.

**Megjegyzések**
- Egy feladathoz bármikor fűzhetsz szabad szöveges megjegyzést (legfeljebb 300 karakter, egy sorba tömörítve): a sor végén a 💬 gombbal nyílik a mező, az Enter ment, az Esc vagy a Mégse elvet. Üres szöveget a program nem ment.
- **Szünetnél**: a Szünet után a Mai sáv alatt opcionális kérdés jelenik meg: *Miért állsz meg, mire vársz?* Az Enter ment, az Esc, a Kihagyás vagy egy új munka indítása elveti. Ezek az „Szünet oka" megjegyzések.
- A feladat szövege mellett jelvény mutatja, hány megjegyzés van rajta (pl. `💬 3`), kész feladaton is. A jelvényre vagy a 💬 gombra kattintva megnyílik a feladat **összes** megjegyzése időbélyeggel, időrendben (a szünet okai jelölve), alatta új megjegyzés is írható.
- Az utolsó megjegyzés sárgán látszik a nyitott feladat sorában, és a Mai sávban az aktív feladat alatt, illetve a „Folytatás" gomb alatt, így visszatéréskor azonnal látod, mire vártál. Kész feladat sorában nem látszik. Az összes megjegyzés az Előzmények idővonalán és a napi naplóban időrendben szerepel (`Megjegyzés: …`, `Szünet oka: …`).
- A megjegyzések a `tortenet.csv`-ben tárolódnak (`mezo = megjegyzes`, `uj` = a szöveg, `regi` = `szunet`, ha szüneteltetéskor íródott), ezért a többi előzményhez hasonlóan csak bővülnek, és gépek között azonosító szerint egyesülnek. A Tárolóban lévő feladatnál a megjegyzés mező nem érhető el.
- **Fontos**: a 2.12.0-nál régebbi verzió az ismeretlen `megjegyzes` sorokat eldobja, és a következő mentésnél kiírja a fájlból. Ha több gépen használod (munkahely, otthon), mindenhol a frissített fájlt használd.

**Live Desk: munkaidő-mérés**
- Egy feladaton egyszerre egy munka futhat. A ▶ gombbal indítod a listában vagy a „Következő feladatok" között; a Mai sáv alatt az aktív feladat, az aktuális munkamenet ideje és a feladatra összesen fordított idő látszik.
- **Szünet** lezárja a munkamenetet, a feladat nyitott marad (a „Folytatás" új munkamenetet indít). **Kész** lezárja a munkamenetet és késszé teszi a feladatot. A lista pipája az aktív feladaton ugyanígy leállítja az időmérést. Újranyitáskor a korábban mért idő megmarad.
- **Váltás**: másik feladat indítása megerősítés nélkül lezárja a futót; a határidők és napok nem változnak. A visszajelzésben (toast) a váltás visszavonható.
- Az idő mindig a kezdő időpontból számolódik, nem számlálóból, ezért háttérfül, oldalfrissítés és újraindítás után is helyes.
- **Alvás és óraváltozás**: ha a program 5 percnél hosszabb ideig nem „élt" (alvó gép, zárolás, bezárt fül), vagy az óra elugrott, a mért idő megáll, és a sáv alatt kérdés jelenik meg: *Végig dolgoztam* / *Szünet volt – folytatom most* / *Leállítás itt: …* (időpont megadható). Amíg a kérdés függőben van, csak az ismert idő számít. Rövid kihagyás (pl. oldalfrissítés) nem kérdez.
- Több fül: ha az egyik fül munkamenetet ír, a többi egyesít; két nyitott munkamenet közül a később indult marad aktív.
- **Statisztika**: a heti és havi panelen mért idő (összes, napi a heti diagramon), feladatonkénti és megbízónkénti toplista, és a kész feladatok átlagos tényleges ráfordítása. Az **átfutási idő** (létrehozástól lezárásig) külön fogalom, nem keveredik a mért munkaidővel. A Tárolóban lévő feladat ideje beleszámít az időösszegekbe, de a feladat-statisztikába nem.
- Kész feladaton a sorban látszik a ráfordított idő (az összes munkamenet összege, ha legalább fél perc); az egér fölé víve a munkamenetek száma is.
- Nyitott feladaton is látszik a már ledolgozott idő: ha a feladat szüneteltetve van (nem fut), `⏸ 45 p` jelzés mutatja az eddigi összeget; ha éppen fut, a futó munkamenet órája mellett `korábban 45 p` látszik a korábbi munkamenetek összegével. Fél percnél kevesebbet nem jelez.
- Nem kötelező: időmérés nélkül a program a korábbiak szerint működik; régi CSV-k változtatás nélkül használhatók.

**Munkaidő-térkép (az Áttekintés alján)**
- A mért munka összesítve, saját időszak-választóval: **Hónap** (alapnézet, ‹ ● › gombokkal lapozható), **Hét** és **Összes** (az első mért naptól mostanáig). Az utolsó választott nézet megmarad. Négy mutató: mért idő, átlagos munkamenet, feladatok, ráfordítás kész feladatonként.
- **Hónap és Összes**: napi mért idő oszlopdiagramon (62 napnál hosszabb időszaknál heti összegek), a mért idő a nap óráira elosztva („mikor dolgozom"), az átfutási idő és a ráfordítás egymás mellett, és néhány, az adatból számolt megállapítás.
- **Hét**: napi idővonal. Egy sor egy feladat, egy sáv egy munkamenet, 08:00–17:00 tengelyen; jelölve a létrehozás, a lezárás, az újranyitás, a „most" és a 16:30. Az éjfélen átnyúló munkamenet a két napra oszlik. Az egér fölé víve (vagy billentyűvel ráfókuszálva) a pontos idők és a lezárás oka látszik.
- **Átfutási idő és ráfordítás**: a két érték külön sáv, jobb szélen a ráfordítás aránya. Az átfutási idő a létrehozástól az utolsó lezárásig (nyitott feladatnál a mostig) tart, a ráfordítás csak a mért munka; kettőt sosem keverünk. A hosszú átfutás napban látszik. Egy diagramon legfeljebb a 8 leghosszabb átfutású feladat jelenik meg, a táblázat nézetben mind.
- **Táblázat nézet** gombbal ugyanezek az adatok táblázatként (akadálymentes párja a diagramnak). A térkép az Áttekintés elrejtésekor eltűnik; nyomtatásba nem kerül.
- A mért idő számítása azonos a Hét és Hónap panelével (`workStats`), a térkép csak a megjelenítést adja hozzá (`timeMapModel` a `src/stats.js`-ben, rajzolás a `src/timemap.js`-ben).

**Keresés és szűrés**
- Élő, ékezet- és kisbetű-független keresés; `#címke` és `@megbízó` is használható
- Állapot- és időszakszűrő; nyomtatás / PDF az aktuális szűrés szerint

**Biztonságos mentés**
- Atomi írás, minden változtatás után; napi biztonsági másolat
- Külső módosítás (pl. Excelből) felismerése és összefésülése; zárolt fájl esetén 15 másodperces újrapróbálkozás
- Ismeretlen formátumú fájlt a program nem ír felül

## Billentyűk

| Billentyű | Hatás |
|---|---|
| `n` | ugrás az új feladat mezőre |
| `/` | ugrás a keresőre |
| `Esc` a keresőben | szűrők törlése |
| `Esc` szerkesztés közben | szerkesztés megszakítása |
| `Enter` a szerkesztő szövegmezőjében | mentés (`Shift+Enter`: új sor) |

## CSV formátum

- `feladatnaplo.csv`: `id;datum;feladat;megbizo;hatarido;statusz;letrehozva;modositva;lezarva;tarolo;kategoria`
  - `statusz`: `nyitott` vagy `kesz`; `tarolo`: `igen`, ha a feladat a Tárolóban van (üres egyébként)
  - a `hatarido` dátum vagy dátum+idő (`2026-11-12T16:00`)
- `kategoriak.csv`: `nev;szin;aktiv;leiras`. `szin`: `#rrggbb`; `aktiv`: `igen` / `nem` (elrejtett); `leiras`: a kategória definíciója (legfeljebb 240 karakter). A feladatok és sablonok `kategoria` oszlopa a kategória nevét tartalmazza (kis- és nagybetű, ékezet nélkül egyezik; a lista írásmódjára igazodik, a hiányzó név felkerül a listára). A kategóriaváltozás nem kerül a `tortenet.csv`-be.
- `megbizok.csv`: `nev;megjegyzes;aktiv` (`igen` / `nem`)
- `tortenet.csv`: `id;feladat;idopont;mezo;regi;uj`, egy sor egy esemény (`feladat` = a feladat azonosítója). `mezo`: `letrehozva`, `torolve`, `visszaallitva`, vagy a változott oszlop neve (`statusz`, `hatarido`, `megbizo`, `datum`, `feladat`, `tarolo`); `regi` / `uj` a régi és az új érték. `megjegyzes`: szabad szöveges megjegyzés (`uj` = a szöveg, `regi` = `szunet`, ha szüneteltetéskor íródott). Ne szerkeszd kézzel: a sorok azonosító szerint egyesülnek, az érvénytelen sorokat a program eldobja.
- `sablonok.csv`: `id;szoveg;megbizo;szabaly;param;elore;ido;aktiv;utolso;modositva;kategoria`. `szabaly`: `havi_nap`, `havi_munkanap`, `havi_utolso_munkanap`, `heti` (`param` = 1 hétfő … 7 vasárnap), `napi_munkanap`; `elore` = hány nappal korábban jelenik meg; `ido` = a határidő órája (`16:30`, üres: a nap vége); `utolso` = az utolsó feldolgozott esedékesség napja (ne szerkeszd). A sablonból létrejött feladat azonosítója `s_<sablon-azonosító>_<esedékes nap>`.
- `munkamenetek.csv`: `id;feladat_id;kezdet;veg;idotartam_mp;ok`, egy sor egy munkamenet. A futó munkamenet sorában a `veg`, az `idotartam_mp` és az `ok` üres. `ok`: `szunet`, `valtas`, `kesz`, `tarolo` (a feladat Tárolóba tétele zárta le), `torles` (a feladat törlése zárta le). Az időtartam a valós eltelt időből készül lezáráskor.
  - A `kezdet` és a `veg` helyi, időzóna nélküli időbélyeg (mint a többi fájlban), ezért az óraállítás (nyári/téli idő) a rögzített időtartamot nem torzítja; éjfélen átnyúló munkamenet a statisztikában kettéosztódik a napok között.
  - Hibás vagy hiányzó sor beolvasáskor javítódik / eldobódik (előtte `…_javitas-elott.csv` másolat készül); ismeretlen fejlécű fájlt a program nem ír felül. Ne szerkeszd kézzel futó munka közben.
- UTF-8 BOM, `;` elválasztó, CRLF sorvég. Excelben szerkeszthető; a beolvasás oszlopsorrend-független, felismeri a `,`/tabulátor elválasztót és az Excel-es dátumformátumokat (`2026.11.09`).
- Régebbi formátumok (fejléc nélküli `datum;feladat`, `cimke` oszlopos) betöltéskor automatikusan átalakulnak, előtte külön `…_atalakitas-elott.csv` másolat készül a `mentesek` mappában.

## Fejlesztés és tesztek

A forrás moduláris (`src/`), a kiadás viszont továbbra is **egyetlen, önállóan megnyitható fájl**: a `feladatnaplo.html` a `src/` tartalmából épül (esbuild), és a repóban is benne van, így használathoz semmit nem kell építeni, elég letölteni. (Böngészőben `file://`-ról a külön modulfájlok nem töltődnek be, ezért kell az egyfájlos build.)

```
src/
  index.template.html   oldalváz (a stílus és a script ide kerül be)
  style.css             a teljes stílus
  app.js                belépési pont (indítás, óra)
  events.js             eseménykötések
  state.js              közös állapot: st (adatok), ui (szűrők), ov (nézetek)
  util.js tasks.js csv.js people-model.js stats.js history.js worktime.js templates-model.js summary.js notify-model.js     DOM-mentes logika (ezt tesztelik a Node-tesztek)
  filter.js list.js park.js dash.js journal.js render.js status.js people.js autocomplete.js livedesk.js timemap.js heat.js templates.js sumpanel.js notify.js     megjelenítés
  storage.js            mentés/betöltés: mappa, IndexedDB, mentések, külső változás
  audit.js              változás-észlelés: a mentés előtt az eltérésekből előzmény-események lesznek
  actions.js clock.js   feladatműveletek, óra
  work.js               munkamenet-műveletek (indítás, szünet, kész, alvás/óraugrás feloldása)
```

A DOM-mentes modulok (`util`, `tasks`, `csv`, `people-model`, `stats`, `history`, `worktime`) nem importálnak a `state.js`-ből, ezért Node-ban közvetlenül tesztelhetők. A verziószámot a `package.json` adja, a build beleteszi a felületbe.

```
npm install
npm run build     # src/ → feladatnaplo.html
npm run dev       # build + újraépítés mentéskor
npm test          # build + a logikai és a böngészős teszt
npm run test:pure # csak a logika
npm run test:ui   # csak a böngészős teszt
```

- `tests/pure.test.js`: CSV beolvasás/kiírás és migráció, dátum- és időellenőrzés, határidő-állapotok, heti/havi statisztika, rendezés, megbízók (egyezés, javaslat, összefésülés), Tároló, előzmények (változás-észlelés, CSV, egyesítés, leírások, idővonal, napi napló, napi feladatonkénti összkép).
- `tests/worktime.test.js`: a munkamenet-modell (indítás, szünet, váltás, kész, újranyitás, több munkamenet összege, éjfél, nyári/téli időszámítás-váltás, alvás- és óraugrás-észlelés, CSV, hibás/hiányzó/két aktív sor, egyesítés) és a mért idő statisztika, rögzített időzónában és vezérelt órával.
- `tests/templates.test.js`: a sablonok szabályai (munkanapok és ünnepek, havi N. / utolsó munkanap, heti, napi), az esedékes feladatok generálása (előre-létrehozás, pótlás, duplázás elleni védelem), CSV és összefésülés
- `tests/summary.test.js`: az összefoglaló modellje, szövege és CSV-je (köztük a képlet-védelem)
- `tests/notify.test.js`: mikor kell határidő-jelzést adni (szakaszok, kulcsok, karbantartás)
- `tests/categories.test.js`: kategóriák (lista, CSV, szín, egyeztetés, egyesítés), a `kategoria` oszlop a feladat- és sablon-CSV-ben, öröklés a sablonból
- `tests/themes.test.js`: a téma-fájlok teljessége (minden változó megvan, nincs elgépelés), nincs fix szín a stíluslapon, a JS-ben és a sablonban.
- `tests/ui.test.js`: headless Chrome memóriabeli mappa-szimulációval. Lefedi a csatlakozást és migrációt, felvitelt, szűrést, szerkesztést, autocomplete-et, megbízói panelt, dashboardot, Tárolót, összecsukható napokat, előzményeket és a napi naplót, a Live Desket (indítás, váltás, szünet, kész, frissítés utáni helyreállás, alvás és óraugrás vezérelt órával, statisztika, munkaidő-térkép, megjegyzések), nyomtatást, telefonos nézetet, külső módosítást, billentyűket. A „ma" fix (2026-11-09), így a teszt bármikor ugyanúgy fut. A képernyőképek a `tests/out` mappába kerülnek.
- A UI-teszt Chrome-ot keres a szokásos helyeken; ha máshol van, add meg a `CHROME_PATH` környezeti változóval.

Az adatfájlok (`*.csv`, `mentesek/`) a `.gitignore` miatt nem kerülnek verziókezelésbe.

## Verziók

| Verzió | Újdonság |
|---|---|
| 2.21.0 | Témák: a színek változókba kerültek (a fix színek is), a kinézet témafájlokból épül (`src/themes/*.css`), téma-választó a fejlécben, mintatéma: Világos; a Sötét HUD kinézete változatlan |
| 2.22.0 | Javítás: a Tárolóból (és bárhonnan) törölt feladat nem támad fel másnap. Ha a törlés után a CSV-mentés nem sikerült (zárolt fájl, lejárt engedély, bezárt böngésző), a törlés jelzése elveszett, és újranyitáskor a lemezről visszajött a feladat. Mostantól a függő mentés jelzője és a törlés-jelzések a helyi tükörben maradnak a sikeres mentésig, újranyitáskor az egyesítés figyelembe veszi őket |
| 2.20.0 | Szüneteltetett nyitott feladaton `⏸` jelzés és az eddig ráfordított idő; futó feladaton a korábbi munkamenetek összege (`korábban …`) |
| 2.19.0 | Megjegyzések: a feladat szövege mellett jelvény mutatja a megjegyzések számát (💬 3), kész feladaton is; a jelvényre (vagy a 💬 gombra) kattintva a feladat összes megjegyzése időbélyeggel, időrendben megnyílik, alatta új is írható |
| 2.18.0 | Kategória-definíciók: a címkére, a besorolás-gombokra, a menüre, a szűrőre és a munkaidő-térkép sávjaira víve megjelenik a definíció; a Kategóriák panelen szerkeszthető (új kategóriánál is megadható); a gyakori nevekhez (support, Napi teendők, Hibakeresés, Meeting, Új fejlesztés) javasolt definíció kerül be, ha a fájlban még nincs `leiras` oszlop; új `leiras` oszlop a `kategoriak.csv`-ben |
| 2.17.1 | Munkaidő-térkép: a kategória- és a megbízó-kártya széles kijelzőn egymás mellett (két oszlop), keskenyen egymás alatt |
| 2.17.0 | Összefoglaló: kategóriák szerinti bontás a szövegben, a sorokon a kategória neve, új `kategoria` oszlop a CSV-ben |
| 2.16.0 | Kategóriák: hibakeresés / új fejlesztés / rendszeres + saját, színes címke a soron, gyors besorolás, szűrő (kategória nélkül is), Kategóriák panel, kategória a sablonokon, ráfordítás kategóriánként a munkaidő-térképen; új fájl: `kategoriak.csv`, új `kategoria` oszlop |
| 2.15.1 | Napló: a feladatonkénti összképben a feladat összes jegyzete látszik (a más napiak halványan, dátummal); a kiválasztott feladat napváltáskor és lezárva is választható marad |
| 2.15.0 | Napló: jegyzet felvétele a feladathoz időbélyeggel (utólagos időponttal is), feladatonkénti napi összkép mért idővel és jegyzetekkel |
| 2.14.0 | Sablonok (ismétlődő feladatok: havi / heti / napi szabályok, munkanap-számítás, előre-létrehozás, `sablonok.csv`); ráfordítás megbízónként a munkaidő-térképen; Összefoglaló export (szöveg, vágólap, Excel-barát CSV); határidő-értesítések (🔔) |
| 2.13.1 | Hőtérkép-sáv: a hónapcímke már nem szélesíti az oszlopot, az oszlopközök egyformák |
| 2.13.0 | A lista hónap › hét › nap csoportokban, összecsukható fejlécekkel; adatgyűjtés hőtérkép-sáv a lista fölött (kattintásra a naphoz ugrik) |
| 2.12.0 | Megjegyzések: szünetnél opcionális „miért állsz meg, mire vársz", és bármikor a 💬 gombbal; a `tortenet.csv`-ben tárolva, a sorban, a Mai sávban, az előzményekben és a napi naplóban látszik |
| 2.11.0 | A munkaidő-térkép összesített nézetei: Hónap (lapozható), Hét és Összes; napi mért idő és óránkénti eloszlás |
| 2.10.0 | Munkaidő-térkép az Áttekintés alján: idővonal, átfutási idő és ráfordítás egymás mellett, megállapítások, táblázat nézet |
| 2.9.4 | Az élő munka sávjában a határidő- és megbízó-chip függőlegesen középre igazítva |
| 2.9.3 | Kész feladatokon látszik a ráfordított (mért) idő, ha van adat |
| 2.9.2 | Alapból nyitva marad minden nap, amelyben van megoldatlan feladat; „Ma 16:30” gyorsgomb; kompakt heti/havi áttekintő (egysoros mutatósáv, 2×2 toplista) |
| 2.9.1 | Következő feladatok sáv: a határidő-címke a szöveg fölött, hosszú szöveg két sorra vágva (teljes szöveg a súgóban) |
| 2.9.0 | Live Desk: munkaidő-mérés (`munkamenetek.csv`), élő sáv, alvás/óraugrás-ellenőrzés, mért idő a statisztikában |
| 2.8.0 | Előzmények: `tortenet.csv`, feladatonkénti idővonal és napi napló |
| 2.7.0 | Moduláris forrás (`src/`), egyfájlos build (esbuild); a működés változatlan |
| 2.6.1 | Szigorúbb dátum- és időellenőrzés (feb. 31., szökőév, óra/perc tartomány) |
| 2.6 | Összecsukható napok (akkor alapból csak a mai nyitott; 2.9.2 óta a megoldatlan feladatos napok is) |
| 2.5 | Tároló: nem ütemezett feladatok, `tarolo` oszlop |
| 2.4 | Heti és havi áttekintés újratervezve, többsoros határidő-lista |
| 2.3 | Napi státusz lapos sávban felül, heti/havi/megbízói blokk alul, kiemelt felviteli űrlap |
| 2.2 | Megbízók külön listával és elgépelés-védelemmel, megbízói statisztika |
| 2.1 és korábbi | Alapok: CSV-tárolás mappába, biztonsági mentések, szerkesztés, keresés, megbízó mező, `#címke`, határidő, dashboard, HUD-stílus, nyomtatás |
