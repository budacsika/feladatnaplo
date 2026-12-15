// Headless Chrome + memóriabeli File System Access mock (v2)
import puppeteer from 'puppeteer-core';
import assert from 'node:assert';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HTML = 'file://' + path.resolve(__dirname, '../feladatnaplo.html');
const OUT = path.resolve(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const MOCK = () => {
  const enc = new TextEncoder();
  class FileNode { constructor(){ this.bytes = new Uint8Array(); this.mtime = Date.now(); } }
  class Dir {
    constructor(name){ this.name = name; this.kind = 'directory'; this.children = new Map(); }
    async queryPermission(){ return 'granted'; } async requestPermission(){ return 'granted'; }
    async getFileHandle(n, o = {}) { let c = this.children.get(n);
      if (!c) { if (!o.create) { const e = new Error('nf'); e.name = 'NotFoundError'; throw e; } c = new FileNode(); this.children.set(n, c); } return new FH(n, c); }
    async getDirectoryHandle(n, o = {}) { let c = this.children.get(n);
      if (!c) { if (!o.create) { const e = new Error('nf'); e.name = 'NotFoundError'; throw e; } c = new Dir(n); this.children.set(n, c); } return c; }
    async removeEntry(n){ this.children.delete(n); }
    async *entries(){ for (const [n, c] of this.children) yield [n, c instanceof Dir ? c : new FH(n, c)]; }
  }
  class FH {
    constructor(n, node){ this.name = n; this.kind = 'file'; this.node = node; }
    async getFile(){ const node = this.node, bytes = node.bytes;
      return { lastModified: node.mtime, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }; }
    async createWritable(){ const node = this.node; let buf = [];
      return { write: async s => { buf.push(typeof s === 'string' ? enc.encode(s) : s); },
               close: async () => { const n = buf.reduce((a, b) => a + b.length, 0); const out = new Uint8Array(n); let o = 0; for (const b of buf) { out.set(b, o); o += b.length; } node.bytes = out; node.mtime = Date.now() + 1; } }; }
  }
  const root = new Dir('mytask');
  window.__root = root;
  window.__text = name => { const c = root.children.get(name); return c ? new TextDecoder('utf-8', { ignoreBOM: true }).decode(c.bytes) : null; };
  window.__put = (name, text) => { const c = root.children.get(name) || new FileNode(); c.bytes = enc.encode(text); c.mtime = Date.now(); root.children.set(name, c); };
  window.__list = d => [...(d || root).children.keys()];
  window.showDirectoryPicker = async () => root;
};

const PASTED = `id;datum;feladat;statusz;cimke;letrehozva;modositva
tmw95rxd30coo;2026.11.09;Belépés tesztelése;nyitott;felület;2026-11-09T12:09:01;2026-11-09T12:09:01
tmw95sh5a1x9i;2026.11.09;Teszt felhasználók felvitele (3 db);kesz;felület;2026-11-09T12:09:27;2026-11-09T12:11:58
tmw95t1gn2zxa;2026.11.09;Tömeges import utánanézése - kézikönyv, 11-es pont.;nyitott;import;2026-11-09T12:09:53;2026-11-09T12:09:53
tmw95tky03tge;2026.11.09;Évzáró levél kiküldése, a leírás dokumentálása;nyitott;evzaro_level;2026-11-09T12:10:18;2026-11-09T12:10:18
tmw95uf9l46mr;2026.11.09;Havi ütemterv átnézése, Larával egyeztetés;kesz;zárás;2026-11-09T12:10:57;2026-11-09T12:31:53
tmw95uoua5yta;2026.11.09;Havi ütemterv és kapcsolódó dokumentumok átnézése;nyitott;zárás;2026-11-09T12:11:10;2026-11-09T12:11:10
tmw95vg6q6y5g;2026.11.09;Riportgenerátor tesztelése - szerdán: előkészület, naptárfoglalás, Ádámmal egyeztetés.;nyitott;riport;2026-11-09T12:11:45;2026-11-09T12:11:45
tmw95vmnn709k;2026.11.09;Admin felhasználót létre kell hozni magamnak.;nyitott;felület;2026-11-09T12:11:54;2026-11-09T12:11:54
`;

(async () => {
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || ['/usr/bin/google-chrome','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].find(p => fs.existsSync(p)), args: ['--no-sandbox'], headless: 'new' });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 1000 });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', d => d.accept());
  await page.evaluateOnNewDocument(MOCK);
  // rögzített "ma": a tesztadatok 2026-11-09-re szólnak, az óra innen halad tovább
  const OFFSET = new Date('2026-11-09T13:44:00').getTime() - Date.now();
  await page.evaluateOnNewDocument(off => { const R = Date; class D extends R { constructor(...a){ if (a.length) super(...a); else super(R.now() + off + (window.__skew || 0)); } static now(){ return R.now() + off + (window.__skew || 0); } } window.Date = D; }, OFFSET);
  await page.goto(HTML);
  await page.evaluate(l => window.__put('feladatnaplo.csv', l), PASTED);

  // 1) csatlakozás + átalakítás
  await page.click('#pill');
  await page.waitForFunction(() => document.querySelector('#pill').className.includes('ok'), { timeout: 4000 });
  let csv = await page.evaluate(() => window.__text('feladatnaplo.csv'));
  assert(csv.startsWith('\uFEFFid;datum;feladat;megbizo;hatarido;statusz;letrehozva;modositva;lezarva;tarolo;kategoria'), 'új fejléc');
  assert(csv.includes('"Belépés tesztelése #felület";;;nyitott;'), 'cimke → #címke, üres megbízó/határidő');
  assert(csv.includes('tmw95sh5a1x9i;2026-11-09;'), 'dátum ISO-ra, id megmaradt');
  const backups = await page.evaluate(() => window.__list(window.__root.children.get('mentesek')));
  assert(backups.some(n => /_atalakitas-elott\.csv$/.test(n)), 'átalakítás előtti külön mentés: ' + backups);
  const orig = await page.evaluate(n => new TextDecoder().decode(window.__root.children.get('mentesek').children.get(n).bytes), backups.find(n => /atalakitas/.test(n)));
  assert(orig.includes('tmw95rxd30coo;2026.11.09;Belépés tesztelése;nyitott;felület'), 'az eredeti változatlanul megvan');
  assert.strictEqual(await page.$$eval('#list .task', e => e.length), 8);
  assert.strictEqual(await page.$$eval('#list .tag', e => e.length) >= 8, true, '#címkék gombként');
  assert.strictEqual(await page.evaluate(() => window.__text('megbizok.csv')), '\uFEFFnev;megjegyzes;aktiv\r\n', 'üres megbízó-lista fejléccel létrejött');

  // 2) rögzítés megbízóval, határidővel (+2 ó preset), #címkével
  await page.type('#fText', 'Határidős teszt #riport');
  await page.type('#fWho', 'Lara');
  await page.waitForSelector('#ac .ac-i.new');
  assert((await page.$eval('#ac', e => e.textContent)).includes('Új megbízó: „Lara”'), 'ismeretlen név → + Új megbízó');
  await page.keyboard.press('Enter');
  assert.strictEqual(await page.$eval('#fWho', e => e.value), 'Lara');
  await page.click('[data-due="+2h"]');
  await page.click('#addForm .primary');
  await page.waitForFunction(() => document.querySelectorAll('#list .task').length === 9);
  await sleep(600);
  csv = await page.evaluate(() => window.__text('feladatnaplo.csv'));
  assert(/"Határidős teszt #riport";Lara;\d{4}-\d\d-\d\dT\d\d:\d\d;nyitott;\d{4}/.test(csv), 'új sor megbízóval és határidővel');
  assert.strictEqual(await page.$eval('#fWho', e => e.value), '', 'megbízó törlődik, ha nincs "megtart"');
  assert.strictEqual(await page.$$eval('#list .task.st-h2, #list .task.st-h1', e => e.length), 1, '+2 ó határidő kiemelve');

  // 3) megtart pipa + sürgős és lejárt határidők
  const iso = ms => page.evaluate(m => { const d = new Date(Date.now() + m); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; }, ms);
  await page.click('#fKeep');
  for (const [txt, ms] of [['Lejárt valami #zárás', -35*60e3], ['Fél óra múlva #felület', 30*60e3], ['Másfél óra múlva', 90*60e3]]) {
    await page.type('#fText', txt);
    await page.$eval('#fDue', (e, v) => { e.value = v; }, await iso(ms));
    await page.type('#fWho', ''); // megtartott megbízó
    await page.click('#addForm .primary');
    await sleep(80);
  }
  assert.strictEqual(await page.$eval('#fWho', e => e.value), '', 'a megtartott érték üres maradt (nem írtunk újat)');
  assert.strictEqual(await page.$$eval('#list .task.st-over', e => e.length), 1);
  assert.strictEqual(await page.$$eval('#list .task.st-h1', e => e.length), 1);
  assert(await page.$$eval('#list .task.st-h2', e => e.length) >= 1);
  const badges = await page.$eval('#alertBadge', e => e.textContent);
  assert(/LEJÁRT 1/.test(badges) && /≤1 Ó/.test(badges) && /≤2 Ó/.test(badges), 'fejléc-jelzők: ' + badges);
  assert(/^\(\d+\)/.test(await page.title()), 'cím mutatja a sürgősek számát');
  assert((await page.$eval('#today .tf-r', e => e.textContent)).includes('lejárt'));

  // 4) szűrés @megbízó és #címke szerint
  await page.$eval('#q', e => { e.value = '@lara'; e.dispatchEvent(new Event('input')); });
  assert.strictEqual(await page.$$eval('#list .task', e => e.length), 1);
  await page.$eval('#q', e => { e.value = '#felulet'; e.dispatchEvent(new Event('input')); });
  assert.strictEqual(await page.$$eval('#list .task', e => e.length), 4, '#felulet ékezet nélkül is: 3 régi + 1 új');
  await page.$eval('#q', e => { e.value = ''; e.dispatchEvent(new Event('input')); });

  // 5) szerkesztés: megbízó + határidő törlése
  await page.click('#pplToggle');
  await page.type('#pplNew', 'Ádám'); await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#pplBody').textContent.includes('Ádám'));
  await page.evaluate(() => [...document.querySelectorAll('#list .task')].find(li => li.textContent.includes('Admin felhasználót')).querySelector('[data-act=edit]').click());   // megbízó nélküli, régi sor
  await page.waitForSelector('#list textarea');
  await page.click('#list [name=megbizo]');
  await page.keyboard.type('ad');
  await page.waitForSelector('#ac .ac-i');
  await page.keyboard.press('Enter');
  assert.strictEqual(await page.$eval('#list [name=megbizo]', e => e.value), 'Ádám', 'gépelt "ad" → Ádám');
  await page.$eval('#list textarea', e => e.focus());
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !document.querySelector('#list textarea'));
  await sleep(600);
  csv = await page.evaluate(() => window.__text('feladatnaplo.csv'));
  assert(csv.includes(';Ádám;'), 'szerkesztett megbízó mentve');

  // 5b) elgépelés ellen: ismeretlen név blokkolja a rögzítést, a "Lary" a Lara-t ajánlja, Tab elfogadja
  const nBefore = await page.$$eval('#list .task', e => e.length);
  await page.type('#fText', 'Blokkolt teszt'); await page.type('#fWho', 'Zsolt');
  await page.click('#addForm .primary');
  await sleep(200);
  assert((await page.$eval('#toast', e => e.textContent)).includes('nincs a listában'), 'figyelmeztetés ismeretlen megbízóra');
  assert.strictEqual(await page.$$eval('#list .task', e => e.length), nBefore, 'a feladat nem került rögzítésre');
  await page.$eval('#fWho', e => { e.value = ''; }); await page.focus('#fWho'); await page.keyboard.type('Lary');
  await page.waitForSelector('#ac .ac-h');
  assert.strictEqual(await page.$eval('#ac .ac-h', e => e.textContent), 'Erre gondoltál?');
  assert((await page.$eval('#ac .ac-i', e => e.textContent)).startsWith('Lara'), 'első javaslat: Lara');
  await page.screenshot({ path: path.resolve(OUT, 'shot-autocomplete.png') });
  await page.keyboard.press('Tab');
  assert.strictEqual(await page.$eval('#fWho', e => e.value), 'Lara', 'Tab elfogadja a javaslatot');
  await page.click('#addForm .primary');
  await page.waitForFunction(n => document.querySelectorAll('#list .task').length === n + 1, {}, nBefore);
  await page.$eval('#fText', e => e.focus());
  // új név explicit felvétele, majd rögzítés
  assert.strictEqual(await page.$eval('#fWho', e => e.value), 'Lara', '"megtart": a megbízó a rögzítés után is megmaradt');
  await page.click('#fKeep'); await page.$eval('#fWho', e => { e.value = ''; });
  await page.type('#fText', 'Zsolt kérése'); await page.type('#fWho', 'Zsolt');
  await page.keyboard.press('ArrowDown'); // már a "+ Új" az egyetlen elem → marad
  await page.keyboard.press('Enter');
  assert.strictEqual(await page.$eval('#fWho', e => e.value), 'Zsolt');
  await page.click('#addForm .primary');
  await page.waitForFunction(n => document.querySelectorAll('#list .task').length === n + 2, {}, nBefore);
  await sleep(600);
  const ppl = await page.evaluate(() => window.__text('megbizok.csv'));
  assert(/Lara;;igen/.test(ppl) && /Ádám;;igen/.test(ppl) && /Zsolt;;igen/.test(ppl), 'megbizok.csv: ' + ppl);

  // 5c) megbízók panel: statisztika, átnevezés (a feladatok követik), törlés tiltása, inaktiválás
  const rowTxt = key => page.$eval(`#pplBody [data-key="${key}"]`, e => e.textContent.replace(/\s+/g, ' '));
  assert(/Lara/.test(await rowTxt('lara')));
  const laraTotal = await page.$eval('#pplBody [data-key="lara"] b', e => +e.textContent);
  assert(laraTotal >= 2, 'Lara feladatszáma: ' + laraTotal);
  assert.strictEqual(await page.$eval('#pplBody [data-key="lara"] [data-pact="del"]', e => e.disabled), true, 'feladattal rendelkező nem törölhető');
  await page.screenshot({ path: path.resolve(OUT, 'shot-people.png') });
  await page.click('#pplBody [data-key="zsolt"] [data-pact="edit"]');
  await page.$eval('#pplBody input[name=nev]', e => { e.value = 'Csaba'; });
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#pplBody').textContent.includes('Csaba'));
  await sleep(600);
  const csvR = await page.evaluate(() => window.__text('feladatnaplo.csv')), pplR = await page.evaluate(() => window.__text('megbizok.csv'));
  assert(csvR.includes(';Csaba;') && !csvR.includes(';Zsolt;'), 'átnevezés a feladatokban is');
  assert(pplR.includes('Csaba;;igen') && !/Zsolt;;/.test(pplR), 'átnevezés a listában');
  await page.click('#pplBody [data-key="adam"] [data-pact="toggle"]');
  await page.focus('#fWho'); await page.keyboard.type('ad');
  await sleep(100);
  assert.strictEqual(await page.$$eval('#ac .ac-i', e => e.length), 0 + 1, 'inaktív már nem kerül javaslatba (csak a "+ Új" marad)');
  await page.$eval('#fWho', e => { e.value = ''; e.blur(); });
  await page.click('#pplBody [data-key="adam"] [data-pact="toggle"]');       // vissza aktívra
  await page.click('#pplPeriod [data-p="w"]');
  assert((await page.$eval('#pplRange', e => e.textContent)).includes('–'), 'heti nézet');
  await page.click('#pplPeriod [data-p="all"]');

  // 6) kész jelölés: lezarva kitöltődik
  await page.click('#list .task:not(.done) .chk');
  await sleep(600);
  csv = await page.evaluate(() => window.__text('feladatnaplo.csv'));
  assert(/kesz;[^;\n]*;[^;\n]*;\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d;;\r?\n/.test(csv), 'lezarva időbélyeg (utána üres tarolo)');

  // 6b) rendezés: a kész feladatok a napjukon belül alul, a nyitottak rögzítési idő szerint
  const dayRows = await page.$$eval('#list .day:first-child .task', els => els.map(e => ({ done: e.classList.contains('done'), txt: e.querySelector('.txt').textContent })));
  const firstDone = dayRows.findIndex(r => r.done);
  assert(firstDone > 0 && dayRows.slice(firstDone).every(r => r.done), 'kész sorok a nap alján: ' + JSON.stringify(dayRows.map(r => r.done)));
  const openTxt = dayRows.filter(r => !r.done).map(r => r.txt);
  assert(openTxt.indexOf('Tömeges import utánanézése - kézikönyv, 11-es pont. #import') < openTxt.indexOf('Évzáró levél kiküldése, a leírás dokumentálása #evzaro_level'), 'nyitottak rögzítési idő szerint');

  // 6c) előzmények: tortenet.csv, feladatonkénti idővonal, napi napló
  let hist = await page.evaluate(() => window.__text('tortenet.csv'));
  assert(hist && hist.startsWith('\uFEFFid;feladat;idopont;mezo;regi;uj'), 'tortenet.csv létrejött fejléccel: ' + String(hist).slice(0, 60));
  assert(/;letrehozva;;/.test(hist), 'létrehozás naplózva');
  assert(/;statusz;nyitott;kesz\r?\n/.test(hist), 'lezárás naplózva');
  assert(/;megbizo;Zsolt;Csaba\r?\n/.test(hist), 'megbízó-átnevezés feladatonként naplózva');
  await page.click('#list .task.done [data-act=hist]');
  await page.waitForSelector('#list .hist');
  const tl = await page.$eval('#list .hist', e => e.textContent);
  assert(tl.includes('Lezárva'), 'idővonal: ' + tl);
  assert(await page.$eval('#list .task.done [data-act=hist]', e => e.getAttribute('aria-expanded') === 'true'), 'gomb nyitott állapotú');
  await (await page.$('#list .hist')).screenshot({ path: path.resolve(OUT, 'shot-history.png') });
  await page.click('#list .task.done [data-act=hist]');
  assert.strictEqual(await page.$$eval('#list .hist', e => e.length), 0, 'idővonal bezárva');
  await page.click('#btnJournal');
  await page.waitForSelector('#journal:not([hidden])');
  assert.strictEqual(await page.$eval('#jDay', e => e.value), '2026-11-09', 'napló: a mai nap');
  const jl = await page.$eval('#journalBody', e => e.textContent);
  assert(jl.includes('Lezárva') && jl.includes('Létrehozva'), 'napló tartalma: ' + jl.slice(0, 200));
  await (await page.$('#journal')).screenshot({ path: path.resolve(OUT, 'shot-journal.png') });
  await page.click('#jPrev');
  assert.strictEqual(await page.$eval('#jDay', e => e.value), '2026-11-08', 'előző nap');
  await page.click('#jNext'); await page.click('#jNext');
  assert.strictEqual(await page.$eval('#jDay', e => e.value), '2026-11-10', 'következő nap');
  assert((await page.$eval('#journalBody', e => e.textContent)).includes('nincs rögzített esemény'), 'üres nap');
  await page.click('#jToday');
  assert.strictEqual(await page.$eval('#jDay', e => e.value), '2026-11-09');
  // kívülről érkező előzmény-esemény egyesül (nem írja felül a helyieket)
  await page.evaluate(() => { const t = window.__text('tortenet.csv'); window.__put('tortenet.csv', t + 'ext1;gone1;2026-11-09T07:30:00;torolve;Kívül törölt feladat;\r\n'); window.__root.children.get('tortenet.csv').mtime = Date.now() + 5000; window.dispatchEvent(new Event('focus')); });
  await page.waitForFunction(() => document.querySelector('#journalBody').textContent.includes('Kívül törölt feladat'), { timeout: 3000 });
  assert(await page.$eval('#journalBody li.gone', e => e.textContent.includes('Törölve')), 'törölt feladat jelölve');

  // 7) dashboard: panelek, lapozás, elrejtés
  assert.strictEqual(await page.$$eval('#dash .panel', e => e.length), 2);
  assert((await page.$eval('#today .ring-svg', e => e.textContent)).includes('/'));
  assert.strictEqual(await page.$$eval('#today .num', e => e.length), 6, 'hat napi szám (az utolsó a mért idő)');
  assert(await page.evaluate(() => document.querySelector('#overview').compareDocumentPosition(document.querySelector('#list')) & Node.DOCUMENT_POSITION_PRECEDING), 'áttekintés a lista alatt');
  assert(await page.evaluate(() => document.querySelector('#today').compareDocumentPosition(document.querySelector('#list')) & Node.DOCUMENT_POSITION_FOLLOWING), 'napi sáv a lista felett');
  const wk = await page.$eval('#dash .panel:nth-child(1) .rng', e => e.textContent);
  await page.click('[data-nav="w"][data-d="-1"]');
  assert.notStrictEqual(await page.$eval('#dash .panel:nth-child(1) .rng', e => e.textContent), wk, 'előző hét');
  await page.click('[data-nav="w"][data-d="0"]');
  assert.strictEqual(await page.$eval('#dash .panel:nth-child(1) .rng', e => e.textContent), wk);
  assert((await page.$eval('#dash .panel:nth-child(2)', e => e.innerHTML)).includes('<svg'), 'havi hőtérkép');
  await page.click('#dash [data-search]');
  assert((await page.$eval('#q', e => e.value)).length > 1, 'top-lista kattintásra szűr');
  await page.$eval('#q', e => { e.value = ''; e.dispatchEvent(new Event('input')); });

  // 7b) Tároló: nem ütemezett feladatok
  const numsBefore = await page.$$eval('#today .num b', e => e.map(x => x.textContent));
  const wkTotal = await page.$eval('#dash .panel:nth-child(1) .kv', e => e.textContent);
  const nList = await page.$$eval('#list .task', e => e.length);
  assert.strictEqual(await page.$$eval('#parkBody .pkrow', e => e.length), 0, 'a tároló üres');
  assert((await page.$eval('#parkBody', e => e.textContent)).includes('A Tároló üres'));
  await page.click('#fPark');
  assert(await page.$eval('#fDue', e => e.disabled) && await page.$eval('#fDate', e => e.disabled), 'tárolónál dátum/határidő letiltva');
  assert.strictEqual(await page.$eval('#addForm .primary', e => e.textContent), 'Tárolóba');
  assert(await page.$eval('#addForm', e => e.classList.contains('parking')));
  await page.type('#fText', 'Táblakapcsolatok felderítése #db');
  await page.$eval('#fWho', e => { e.value = ''; }); await page.type('#fWho', 'Ádám'); await page.keyboard.press('Escape');
  await page.click('#addForm .primary');
  await page.waitForFunction(() => document.querySelectorAll('#parkBody .pkrow').length === 1);
  assert.strictEqual(await page.$$eval('#list .task', e => e.length), nList, 'a tárolt nincs a napi listában');
  assert.deepStrictEqual(await page.$$eval('#today .num b', e => e.map(x => x.textContent)), numsBefore, 'napi számok változatlanok');
  assert.strictEqual(await page.$eval('#dash .panel:nth-child(1) .kv', e => e.textContent), wkTotal, 'heti statisztika változatlan');
  assert.strictEqual(await page.$eval('#fPark', e => e.checked), false, 'jelölő visszaáll');
  assert(await page.$eval('#fDue', e => !e.disabled) && await page.$eval('#addForm .primary', e => e.textContent === 'Rögzít'));
  assert.strictEqual(await page.$eval('#btnPark', e => e.textContent), 'Tároló (1)');
  assert((await page.$eval('#today .tf-rh', e => e.textContent)).includes('Tároló (1)'), 'napi sávban is látszik');
  await sleep(600);
  csv = await page.evaluate(() => window.__text('feladatnaplo.csv'));
  assert(/"Táblakapcsolatok felderítése #db";Ádám;;nyitott;[^;]*;[^;]*;;igen;\r\n/.test(csv), 'tarolo=igen, nincs határidő: ' + csv.split('\r\n').find(l => l.includes('Táblakapcsolatok')));
  // keresés a tárolóban is szűr
  await page.type('#q', 'zzzz'); assert((await page.$eval('#parkBody', e => e.textContent)).includes('Nincs találat'));
  await page.$eval('#q', e => { e.value = ''; e.dispatchEvent(new Event('input')); });
  await page.type('#q', '#db'); assert.strictEqual(await page.$$eval('#parkBody .pkrow', e => e.length), 1);
  await page.$eval('#q', e => { e.value = ''; e.dispatchEvent(new Event('input')); });
  // szerkesztés: nincs dátum/határidő mező
  await page.click('#parkBody [data-act="edit"]');
  assert.strictEqual(await page.$('#parkBody form.edit [name=datum]'), null); assert.strictEqual(await page.$('#parkBody form.edit [name=hatarido]'), null);
  assert((await page.$eval('#parkBody form.edit', e => e.textContent)).includes('Törlés'));
  await page.click('#parkBody [data-act="cancel"]');
  // összecsukás
  await page.click('#parkToggle'); assert.strictEqual(await page.$eval('#parkBody', e => e.hidden), true);
  await page.click('#parkToggle'); assert.strictEqual(await page.$eval('#parkBody', e => e.hidden), false);
  // áthelyezés mára → rendes feladat lesz, statisztikába kerül
  await page.click('#parkBody [data-act="pkmove"][data-to="today"]');
  await page.waitForFunction(() => document.querySelectorAll('#parkBody .pkrow').length === 0);
  assert.strictEqual(await page.$$eval('#list .task', e => e.length), nList + 1, 'a napi listában van');
  const numsAfter = await page.$$eval('#today .num b', e => e.map(x => x.textContent));
  assert.strictEqual(+numsAfter[1], +numsBefore[1] + 1, 'nyitott ma +1');
  await sleep(600);
  csv = await page.evaluate(() => window.__text('feladatnaplo.csv'));
  assert(/"Táblakapcsolatok felderítése #db";Ádám;;nyitott;[^;]*;[^;]*;;;\r\n/.test(csv), 'tarolo üres lett');
  // visszavonás
  await page.click('#toast button'); await page.waitForFunction(() => document.querySelectorAll('#parkBody .pkrow').length === 1);
  assert.strictEqual(await page.$$eval('#list .task', e => e.length), nList);
  // áthelyezés kiválasztott napra (érvénytelen dátum nem megy át)
  await page.click('#parkBody [data-act="pkgo"]'); assert.strictEqual(await page.$$eval('#parkBody .pkrow', e => e.length), 1, 'üres dátum: marad');
  await page.$eval('#parkBody .pk-date', e => { e.value = '2026-11-15'; });
  await page.click('#parkBody [data-act="pkgo"]');
  await page.waitForFunction(() => document.querySelectorAll('#parkBody .pkrow').length === 0);
  assert((await page.$$eval('#list .day h2', e => e.map(x => x.textContent))).some(t => /november 15/.test(t)), 'a kiválasztott nap alatt');
  // vissza a tárolóba a szerkesztőből
  const myId = await page.evaluate(() => [...document.querySelectorAll('#list .task')].find(li => li.textContent.includes('Táblakapcsolatok')).dataset.id);
  await page.evaluate(id => document.querySelector(`#list [data-id="${id}"] [data-act="edit"]`).click(), myId);
  await page.click('#list .task.editing [data-act="topark"]');
  await page.waitForFunction(() => document.querySelectorAll('#parkBody .pkrow').length === 1);
  assert.strictEqual(await page.$$eval('#list .task', e => e.length), nList);
  assert.deepStrictEqual(await page.$$eval('#today .num b', e => e.map(x => x.textContent)), numsBefore, 'visszatárolás után a számok az eredetiek');
  await sleep(600);
  const h2 = await page.evaluate(() => window.__text('tortenet.csv'));
  assert(/;tarolo;;igen\r?\n/.test(h2) && /;tarolo;igen;\r?\n/.test(h2), 'tárolóba tétel / kivétel naplózva');
  assert(/;datum;[\d-]+;[\d-]+\r?\n/.test(h2), 'Tárolóból áthelyezéskor a nap is naplózva');

  await page.screenshot({ path: path.resolve(OUT, 'shot-desktop.png') });
  await page.screenshot({ path: path.resolve(OUT, 'shot-desktop-full.png'), fullPage: true });

  // 8) nyomtatás
  await page.emulateMediaType('print');
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  assert((await page.$eval('#printMeta', e => e.textContent)).includes('tétel'));
  assert.strictEqual(await page.$eval('.cmd', e => getComputedStyle(e).display), 'none', 'nyomtatásban nincs űrlap');
  assert.strictEqual(await page.$eval('#dash', e => getComputedStyle(e).display), 'none');
  assert.strictEqual(await page.$eval('#today', e => getComputedStyle(e).display), 'none', 'nyomtatásban nincs napi sáv');
  assert.strictEqual(await page.$eval('#park', e => getComputedStyle(e).display), 'none', 'nyomtatásban nincs tároló');
  assert.strictEqual(await page.$eval('#overview', e => getComputedStyle(e).display), 'none');
  await page.screenshot({ path: path.resolve(OUT, 'shot-print.png'), fullPage: true });
  await page.pdf({ path: path.resolve(OUT, 'print.pdf'), format: 'A4' });
  await page.emulateMediaType('screen');

  // 9) telefonos nézet
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await sleep(200);
  await page.screenshot({ path: path.resolve(OUT, 'shot-mobile.png'), fullPage: false });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'telefonon nincs vízszintes görgetés: ' + await page.evaluate(() => document.documentElement.scrollWidth));
  assert(await page.$eval('#addForm', e => e.scrollWidth <= e.clientWidth + 1), 'az űrlap telefonon nem lóg ki');
  assert(await page.$eval('#today', e => e.scrollWidth <= e.clientWidth + 1), 'a napi sáv telefonon nem lóg ki');

  // 10) külső (v1) módosítás futás közben → átalakítja, mentést készít
  await page.setViewport({ width: 1280, height: 1000 });
  await sleep(400);
  const nBackupsBefore = (await page.evaluate(() => window.__list(window.__root.children.get('mentesek')))).length;
  await page.evaluate(() => { window.__put('feladatnaplo.csv', 'id;datum;feladat;statusz;cimke\nz1;2026.11.09;Kívülről érkezett;nyitott;excel\n'); window.__root.children.get('feladatnaplo.csv').mtime = Date.now() + 9000; window.dispatchEvent(new Event('focus')); });
  await page.waitForFunction(() => document.body.innerText.includes('Kívülről érkezett'), { timeout: 3000 });
  await sleep(700);
  csv = await page.evaluate(() => window.__text('feladatnaplo.csv'));
  assert(csv.includes('Kívülről érkezett #excel'), 'külső v1 sor átalakítva és kiírva');
  assert((await page.evaluate(() => window.__list(window.__root.children.get('mentesek')))).length > nBackupsBefore, 'külső v1 módosítás előtt is készült mentés');
  hist = await page.evaluate(() => window.__text('tortenet.csv'));
  assert(!/;torolve;[^;]*Admin/.test(hist) && (hist.match(/;torolve;/g) || []).length === 1, 'a külső csere nem naplózódik törlésként (csak a kívülről jött 1 esemény van)');
  assert(hist.includes('ext1;gone1;'), 'a külső esemény megmaradt a fájlban');

  // 11) napok összecsukása: alapból a mai nap és a megoldatlan feladatot tartalmazó napok nyitottak
  await page.$eval('#fDate', e => { e.value = '2026-11-06'; e.dispatchEvent(new Event('change')); });
  await page.type('#fText', 'Múltbeli feladat'); await page.click('#addForm .primary');
  await page.waitForFunction(() => document.body.innerText.includes('Múltbeli feladat'));
  const dayCls = d => page.$eval(`.day:has(.dtoggle[data-day="${d}"])`, e => e.className);
  assert(!/collapsed/.test(await dayCls('2026-11-06')), 'a megoldatlan feladatot tartalmazó nap alapból nyitva van');
  await page.click('.dtoggle[data-day="2026-11-06"]');
  assert(/collapsed/.test(await dayCls('2026-11-06')), 'fejlécre kattintva összecsukódik');
  assert.strictEqual(await page.$eval('.day.collapsed ul', e => getComputedStyle(e).display), 'none');
  assert((await page.$eval('.day.collapsed h2 small', e => e.textContent)).includes('1 nyitott'), 'összecsukva is látszik a nyitottak száma');
  assert(!/collapsed/.test(await dayCls('2026-11-09')), 'a mai nap nyitva marad');
  await page.type('#q', 'Múltbeli'); assert(!/collapsed/.test(await dayCls('2026-11-06')), 'keresés kinyitja a találatot');
  await page.$eval('#q', e => { e.value = ''; e.dispatchEvent(new Event('input')); });
  assert(/collapsed/.test(await dayCls('2026-11-06')), 'keresés törlése után a kézzel zárt nap újra zárt');
  await page.click('#daysAll'); assert.strictEqual(await page.$$eval('.day.collapsed', e => e.length), 0, 'mind kinyit');
  await page.click('#daysToday'); assert(!/collapsed/.test(await dayCls('2026-11-06')) && !/collapsed/.test(await dayCls('2026-11-09')), 'alapnézet: a nyitott feladatos nap nyitva marad');
  // az utolsó megoldatlan feladat kipipálásakor a nap nem csukódik be a kéz alatt; alapnézetben viszont a csupa kész nap zárt
  const tickOld = () => page.evaluate(() => [...document.querySelectorAll('#list .task')].find(li => li.textContent.includes('Múltbeli feladat')).querySelector('.chk').click());
  await tickOld(); await sleep(300);
  assert(!/collapsed/.test(await dayCls('2026-11-06')), 'kipipáláskor a nap nyitva marad');
  await page.click('#daysToday');
  assert(/collapsed/.test(await dayCls('2026-11-06')) && !/collapsed/.test(await dayCls('2026-11-09')), 'alapnézet: a csupa kész nap zárt, a mai nyitott');
  await page.click('#daysAll'); await tickOld(); await sleep(300);                         // újra megoldatlan (a későbbi lépések az eredeti állapotot várják)
  await page.click('#daysToday');
  assert(!/collapsed/.test(await dayCls('2026-11-06')), 'újranyitás után a nap megint nyitva');
  await page.click('.dtoggle[data-day="2026-11-06"]');                                       // a nyomtatási próba zárt napot kíván
  await page.emulateMediaType('print');
  assert.strictEqual(await page.$eval('.day.collapsed ul', e => getComputedStyle(e).display), 'block', 'nyomtatásban minden nap látszik');
  await page.emulateMediaType('screen');
  await sleep(700);
  await page.reload();
  await page.waitForFunction(() => document.querySelectorAll('#list .day').length > 1, { timeout: 4000 });
  assert(!/collapsed/.test(await dayCls('2026-11-06')) && !/collapsed/.test(await dayCls('2026-11-09')), 'újratöltés után is nyitva: a megoldatlan feladatos nap és a mai');

  // 12) hosszú határidős szöveg sortörése, visszavonás, billentyűk (újratöltés után, a böngésző helyi tárából)
  await page.setViewport({ width: 1280, height: 1000 });
  await page.type('#fText', 'Extra DB jogok igénylése minden sémához, amelyet a havi folyamat és a riportok futtatásához használunk, egyeztetés a DBA-val és a pénzügyi csapattal');
  await page.$eval('#fDue', (e, v) => { e.value = v; }, await iso(45*60e3));
  await page.click('#addForm .primary');
  await page.waitForFunction(() => document.querySelectorAll('#today .al').length >= 1);
  assert(await page.$eval('#today .tf-r', e => e.scrollWidth <= e.clientWidth + 1), 'hosszú határidős szöveg nem lóg ki a napi sávból');
  assert.strictEqual(await page.$eval('#today .al .at', e => getComputedStyle(e).whiteSpace), 'normal', 'a határidő-sor többsoros');
  // törlés + visszavonás
  const nTasks = await page.$$eval('#list .task', e => e.length);
  const delId = await page.evaluate(() => [...document.querySelectorAll('#list .task')].find(li => li.textContent.includes('Extra DB jogok')).dataset.id);
  await page.evaluate(id => document.querySelector(`#list [data-id="${id}"] [data-act="edit"]`).click(), delId);
  await page.click('#list .task.editing [data-act="del"]');
  await page.waitForFunction(n => document.querySelectorAll('#list .task').length === n - 1, {}, nTasks);
  await page.click('#toast button');
  await page.waitForFunction(n => document.querySelectorAll('#list .task').length === n, {}, nTasks);
  // billentyűk: n = új feladat, / = keresés, Esc = szűrők törlése
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('n'); assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'fText', 'n → új feladat mező');
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('/'); assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'q', '/ → kereső');
  await page.keyboard.type('Extra'); assert.strictEqual(await page.$$eval('#list .task', e => e.length), 1);
  await page.keyboard.press('Escape'); assert.strictEqual(await page.$eval('#q', e => e.value), '', 'Esc törli a keresést');
  assert.strictEqual(await page.$$eval('#list .task', e => e.length), nTasks);

  // 13) Live Desk: munka indítása, váltás, szünet, folytatás, befejezés (a végén, hogy a korábbi lépések számait ne érintse)
  // az újratöltés óta a mappa nincs csatlakoztatva: a helyi adatokat megőrizve (offline jelző) csatlakozunk újra
  await page.evaluate(() => localStorage.setItem('feladatnaplo.v1.offline', '1'));
  await page.click('#btnFolder');
  await page.waitForFunction(() => document.querySelector('#pill').className.includes('ok'), { timeout: 4000 });
  await sleep(500);
  assert((await page.evaluate(() => window.__text('munkamenetek.csv'))).startsWith('\uFEFFid;feladat_id;kezdet;veg;idotartam_mp;ok'), 'a munkamenetek.csv létrejött fejléccel');
  const sessCsv = () => page.evaluate(() => window.__text('munkamenetek.csv'));
  for (const [txt, due] of [['LD teszt A', 3*3600e3], ['LD teszt B', 0]]) {
    await page.type('#fText', txt);
    if (due) await page.$eval('#fDue', (e, v) => { e.value = v; }, await iso(due));
    await page.click('#addForm .primary'); await sleep(150);
  }
  assert.strictEqual(await page.$eval('#today .ld', e => e.classList.contains('off')), true, 'nincs aktív feladat: egyértelmű jelzés');
  assert((await page.$eval('#today .ld', e => e.textContent)).includes('Nincs aktív feladat'));
  const idOf = txt => page.evaluate(t => [...document.querySelectorAll('#list .task')].find(li => li.textContent.includes(t)).dataset.id, txt);
  const idA = await idOf('LD teszt A'), idB = await idOf('LD teszt B');
  await page.evaluate(id => document.querySelector(`#list [data-id="${id}"] [data-act="start"]`).click(), idA);
  await page.waitForSelector('#today .ld.on');
  assert((await page.$eval('#today .ld', e => e.textContent)).includes('LD teszt A'), 'az aktív feladat a Live Desken');
  assert.strictEqual(await page.$$eval('#list .task.working', e => e.length), 1, 'az aktív sor kiemelve');
  assert.strictEqual(await page.$eval(`#list [data-id="${idA}"] .go-b`, e => e.dataset.act), 'pause', 'az aktív soron szünet gomb');
  assert.strictEqual(await page.$eval(`#list [data-id="${idA}"] .dl, #list [data-id="${idA}"] .chip.dl`, e => !!e), true, 'a határidő a helyén marad');
  await page.waitForFunction(() => document.querySelector('#ldSess').textContent !== '00:00:00', { timeout: 4000 });   // a számláló halad (a kezdetből számolva)
  await sleep(500);
  let sc = await sessCsv();
  assert(new RegExp(idA + ';\\d{4}-\\d\\d-\\d\\dT[\\d:]+;;;\\r?\\n').test(sc), 'a futó munkamenet tartósan mentve (üres veg): ' + sc);
  const ctr = sel => page.$eval(sel, e => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; });
  const cs = [await ctr('#today .ld .chip.dl'), await ctr('#today .ld-sum'), await ctr('#ldSess'), await ctr('#today .ld-name')];
  assert(Math.max(...cs) - Math.min(...cs) < 3, 'az élő sáv elemei függőlegesen egy vonalban vannak: ' + cs.map(x => x.toFixed(1)));
  await (await page.$('#today')).screenshot({ path: path.resolve(OUT, 'shot-livedesk.png') });
  // váltás: megerősítés nélkül, a régi lezárul (valtas), az új indul
  await page.evaluate(id => document.querySelector(`#list [data-id="${id}"] [data-act="start"]`).click(), idB);
  await page.waitForFunction(id => document.querySelector(`#list [data-id="${id}"]`).classList.contains('working'), {}, idB);
  assert.strictEqual(await page.$$eval('#list .task.working', e => e.length), 1, 'egyszerre egy aktív');
  assert((await page.$eval('#toast', e => e.textContent)).includes('Váltás'), 'váltás visszajelzése');
  await sleep(600);
  sc = await sessCsv();
  assert(new RegExp(idA + ';[^;]+;[^;]+;\\d+;valtas').test(sc), 'a régi munkamenet valtas okkal lezárva: ' + sc);
  assert.strictEqual((sc.match(/;;;\r?\n/g) || []).length, 1, 'pontosan egy nyitott sor');
  // szünet a Live Deskről: a feladat nyitott marad
  await page.click('#today [data-live="pause"]');
  await page.waitForSelector('#today .ld.off');
  assert.strictEqual(await page.$eval(`#list [data-id="${idB}"]`, e => e.classList.contains('done')), false, 'szünet után a feladat nyitott');
  assert((await page.$eval('#toast', e => e.textContent)).includes('Szüneteltetve'));
  await sleep(600);
  assert(new RegExp(idB + ';[^;]+;[^;]+;\\d+;szunet').test(await sessCsv()), 'szunet ok');
  // folytatás: ugyanazon a feladaton új munkamenet
  await page.click('#today .ld-go');
  await page.waitForSelector('#today .ld.on');
  assert.strictEqual(await page.$eval(`#list [data-id="${idB}"]`, e => e.classList.contains('working')), true);
  // befejezés a Live Deskről: kész, lezarva, a munkamenet ok=kesz, a korábbiak megmaradnak
  await page.click('#today [data-live="finish"]');
  await page.waitForSelector('#today .ld.off');
  assert.strictEqual(await page.$eval(`#list [data-id="${idB}"]`, e => e.classList.contains('done')), true, 'a feladat kész');
  await sleep(700);
  sc = await sessCsv();
  assert(new RegExp(idB + ';[^;]+;[^;]+;\\d+;kesz').test(sc) && (sc.match(new RegExp(idB + ';', 'g')) || []).length === 2, 'két munkamenet ugyanahhoz a feladathoz, az utolsó kesz: ' + sc);
  assert(new RegExp(idB + ';[^\\n]*?;\\d{4}-\\d\\d-\\d\\dT[\\d:]+;\\d{4}-\\d\\d-\\d\\dT[\\d:]+;[^\\n]*;nyitott').test(await page.evaluate(() => window.__text('feladatnaplo.csv'))) === false, 'a feladat már nem nyitott a CSV-ben');
  // a hagyományos listában kész-re jelölt aktív feladat: az időmérés szabályosan leáll
  await page.evaluate(id => document.querySelector(`#list [data-id="${id}"] [data-act="start"]`).click(), idA);
  await page.waitForSelector('#today .ld.on');
  await page.evaluate(id => document.querySelector(`#list [data-id="${id}"] .chk`).click(), idA);
  await page.waitForSelector('#today .ld.off');
  await sleep(700);
  sc = await sessCsv();
  assert((sc.match(new RegExp(idA + ';[^;]+;[^;]+;\\d+;kesz', 'g')) || []).length === 1, 'listabeli pipa lezárta az aktív munkamenetet: ' + sc);
  assert.strictEqual((sc.match(/;;;\r?\n/g) || []).length, 0, 'nincs nyitva maradt munkamenet');
  // újranyitás: a korábbi munkamenetek megmaradnak
  const before = (await sessCsv()).split('\n').length;
  await page.evaluate(id => document.querySelector(`#list [data-id="${id}"] .chk`).click(), idA);
  await sleep(500);
  assert.strictEqual((await sessCsv()).split('\n').length, before, 'újranyitás nem töröl munkamenetet');
  // oldalfrissítés: a futó munkamenet helyreáll (helyi tükörből)
  await page.evaluate(id => document.querySelector(`#list [data-id="${id}"] [data-act="start"]`).click(), idA);
  await page.waitForSelector('#today .ld.on');
  await sleep(300);
  await page.reload();
  await page.waitForSelector('#today .ld.on', { timeout: 4000 });
  assert((await page.$eval('#today .ld', e => e.textContent)).includes('LD teszt A'), 'frissítés után is az aktív feladat látszik');
  assert.strictEqual(await page.$$eval('#list .task.working', e => e.length), 1);

  // 14) Alvás és óraváltozás: a mért idő nem nő hamisan, a felhasználó dönt (a vezérelt órával: window.__skew)
  const lsSess = () => page.evaluate(() => localStorage.getItem('feladatnaplo.v1.sessions') || '');
  const jump = ms => page.evaluate(d => { window.__skew = (window.__skew || 0) + d; }, ms);
  await jump(40 * 60e3);                                                         // 40 perc „alvás"
  await page.waitForSelector('#today .ld-gap', { timeout: 4000 });
  assert((await page.$eval('#today .ld-gap', e => e.textContent)).includes('Nem érkezett jel'), 'alvás után ellenőrző kérdés');
  assert(/^00:0\d:/.test(await page.$eval('#ldSess', e => e.textContent)), 'a kihagyott 40 perc nem számít bele: ' + await page.$eval('#ldSess', e => e.textContent));
  await sleep(1300);
  assert(/^00:0\d:/.test(await page.$eval('#ldSess', e => e.textContent)), 'a kérdés alatt a számláló áll (nem szalad tovább)');
  assert.strictEqual(await page.$$eval('#today .ld-gap', e => e.length), 1, 'egyetlen ellenőrző panel');
  await (await page.$('#today')).screenshot({ path: path.resolve(OUT, 'shot-livedesk-gap.png') });
  await page.click('#today [data-live="gap-resume"]');                           // „Szünet volt – folytatom most"
  await page.waitForFunction(() => !document.querySelector('#today .ld-gap'));
  let ls = await lsSess();
  assert(/;szunet/.test(ls), 'a kihagyás előtti rész szunet okkal lezárva: ' + ls);
  assert.strictEqual((ls.match(/;;;\r?\n/g) || []).length, 1, 'a folytatás új nyitott munkamenet');
  assert(/^00:00:/.test(await page.$eval('#ldSess', e => e.textContent)), 'az új munkamenet nulláról indul');
  await sleep(1200);
  await jump(30 * 60e3);                                                         // újabb 30 perc: ezúttal végig dolgozott
  await page.waitForSelector('#today .ld-gap', { timeout: 4000 });
  await page.click('#today [data-live="gap-keep"]');
  await page.waitForFunction(() => !document.querySelector('#today .ld-gap'));
  await sleep(1200);
  assert(/^00:(29|3\d):/.test(await page.$eval('#ldSess', e => e.textContent)), '„Végig dolgoztam": az idő megmarad: ' + await page.$eval('#ldSess', e => e.textContent));
  await jump(90 * 60e3);                                                         // 90 perc: leállítás a kihagyás elején
  await page.waitForSelector('#today .ld-gap', { timeout: 4000 });
  await page.click('#today [data-live="gap-stop"]');                             // az alapérték az utolsó ismert pillanat
  await page.waitForSelector('#today .ld.off');
  ls = await lsSess();
  const rows = ls.trim().split(/\r?\n/).slice(1).map(r => r.split(';')), last = rows.filter(r => r[1] === idA && r[3]).pop();
  assert(last && last[5] === 'szunet' && Number(last[4]) > 29 * 60 && Number(last[4]) < 32 * 60, 'leállítás az ismert pillanatnál (~30 perc, nem 2 óra): ' + JSON.stringify(last));
  assert.strictEqual((ls.match(/;;;\r?\n/g) || []).length, 0, 'nincs nyitott munkamenet');
  // az óra visszaugrik: „clock" kérdés, nincs „Végig dolgoztam"
  await page.evaluate(id => document.querySelector(`#list [data-id="${id}"] [data-act="start"]`).click(), idA);
  await page.waitForSelector('#today .ld.on');
  await sleep(1200);
  await jump(-3 * 3600e3);
  await page.waitForSelector('#today .ld-gap', { timeout: 4000 });
  assert((await page.$eval('#today .ld-gap', e => e.textContent)).includes('Az óra megváltozott'), 'óraváltozás kérdés');
  assert.strictEqual(await page.$('#today [data-live="gap-keep"]'), null, 'óraugrásnál nincs „Végig dolgoztam"');
  await page.click('#today [data-live="gap-resume"]');
  await page.waitForFunction(() => !document.querySelector('#today .ld-gap'));
  assert.strictEqual(await page.$$eval('#today .ld.on', e => e.length), 1, 'a munka az óraugrás után is egy aktív munkamenet');
  assert((await lsSess()).split(/\r?\n/).every(r => !/;-\d/.test(r)), 'nincs negatív időtartam');
  // az újratöltés a vezérelt óra eltolását is nullázza: előbb rendezzük (ez maga is egy óraugrás)
  await page.evaluate(() => { window.__skew = 0; });
  await page.waitForSelector('#today .ld-gap', { timeout: 4000 });
  await page.click('#today [data-live="gap-resume"]');
  await page.waitForFunction(() => !document.querySelector('#today .ld-gap'));
  // frissítés: rövid kihagyás nem kérdez, a hosszú igen
  await sleep(1200);
  await page.reload();
  await page.waitForSelector('#today .ld.on', { timeout: 4000 });
  assert.strictEqual(await page.$('#today .ld-gap'), null, 'rövid kihagyás (frissítés) nem kérdez');
  await jump(60 * 60e3);
  await page.waitForSelector('#today .ld-gap', { timeout: 4000 });
  await page.click('#today [data-live="finish"]');                               // a kérdés mellett is lehet befejezni: csak az ismert idő számít
  await page.waitForSelector('#today .ld.off');
  assert.strictEqual(await page.$('#today .ld-gap'), null, 'befejezés után nincs ellenőrző panel');
  ls = await lsSess();
  const k = ls.trim().split(/\r?\n/).slice(1).map(r => r.split(';')).filter(r => r[5] === 'kesz').pop();
  assert(k && Number(k[4]) < 60, 'befejezés a kérdés mellett: a kihagyott óra nem számít: ' + JSON.stringify(k));

  // 15) Statisztika: mért idő a heti/havi panelen, az „átfutási idő" külön megnevezve
  const dash = await page.evaluate(() => ({ cap: [...document.querySelectorAll('#dash .kpi .cap')].map(e => e.textContent), val: [...document.querySelectorAll('#dash .kpi')].map(e => e.querySelector('.kv').textContent),
                                            wt: document.querySelectorAll('#dash .chart text.wt').length, lists: [...document.querySelectorAll('#dash .tops .cap')].map(e => e.textContent) }));
  assert(dash.cap.includes('átfutási idő') && !dash.cap.includes('átfutás'), 'az átfutási idő pontosan van elnevezve: ' + dash.cap);
  assert(dash.cap.filter(c => c === 'mért idő').length === 2 && dash.cap.filter(c => c === 'átl. ráfordítás').length === 2, 'hét és hónap: mért idő és ráfordítás');
  assert(dash.val[dash.cap.indexOf('mért idő')] !== '0 p', 'a mért idő megjelenik a héten: ' + dash.val);
  assert(dash.wt >= 1, 'a heti diagram a napi mért időt mutatja');
  assert(dash.lists.includes('Mért idő · feladatok') && dash.lists.includes('Mért idő · megbízók'), 'feladatonkénti és megbízónkénti mért idő');
  await (await page.$('#dash')).screenshot({ path: path.resolve(OUT, 'shot-stats.png') });

  // 15b) kész feladaton a ráfordított idő (ha van adat)
  const tm = id => page.evaluate(i => { const e = document.querySelector(`#list [data-id="${i}"] .chip.tm`); return e ? e.textContent : null; }, id);
  assert(/^\d+( ó \d\d)? p$|^\d+ p$|^\d+ ó \d\d p$/.test(await tm(idA) || ''), 'a kész, mért feladaton látszik a ráfordított idő: ' + await tm(idA));
  assert.strictEqual(await tm(idB), null, 'fél percnél rövidebb mért idő nem jelenik meg');
  assert.strictEqual(await page.evaluate(() => document.querySelectorAll('#list .task:not(.done) .chip.tm:not(.pz)').length), 0, 'nyitott feladaton nincs „kész" ráfordítás-jelzés');
  // szüneteltetett (nyitott, már mért) feladaton: ⏸ + az eddigi idő; újra lezárva a szokásos jelzés
  const pz = id => page.evaluate(i => { const e = document.querySelector(`#list [data-id="${i}"] .chip.tm.pz`); return e ? { t: e.textContent.trim(), svg: !!e.querySelector('svg'), title: e.title } : null; }, id);
  const doneT = await tm(idA);
  await page.evaluate(id => document.querySelector(`#list [data-id="${id}"] [data-act="toggle"]`).click(), idA); await sleep(300);
  const pzA = await pz(idA);
  assert(pzA && pzA.t === doneT && pzA.svg && /^Szüneteltetve – eddig ráfordított idő: /.test(pzA.title), 'a nyitott, már mért feladaton látszik az eddigi idő szüneteltetve-jelzéssel: ' + JSON.stringify(pzA));
  assert.strictEqual(await pz(idB), null, 'fél percnél rövidebb idő nem jelenik meg');
  await (await page.$(`#list [data-id="${idA}"]`)).screenshot({ path: path.resolve(OUT, 'shot-paused.png') });
  await page.evaluate(id => document.querySelector(`#list [data-id="${id}"] [data-act="toggle"]`).click(), idA); await sleep(300);
  assert.strictEqual(await pz(idA), null, 'lezárva nincs szüneteltetve-jelzés'); assert.strictEqual(await tm(idA), doneT, 'lezárva a szokásos ráfordítás-jelzés');
  await (await page.$(`#list [data-id="${idA}"]`)).screenshot({ path: path.resolve(OUT, 'shot-spent.png') });
  for (const [w, name] of [[900, 'shot-stats-900.png'], [390, 'shot-stats-390.png']]) {          // közepes és telefonos szélesség: nincs vízszintes görgetés, a KPI-értékek nem törnek
    await page.setViewport({ width: w, height: 1000 }); await sleep(250);
    assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, `${w}px: nincs vízszintes görgetés`);
    assert.strictEqual(await page.$$eval('#dash .kv', els => els.every(e => e.getBoundingClientRect().height < 30)), true, `${w}px: a mutatók értéke egy sorban marad`);
    await (await page.$('#dash')).screenshot({ path: path.resolve(OUT, name) });
    assert.strictEqual(await page.evaluate(() => { const r = document.querySelector('#tmap').getBoundingClientRect(); return [...document.querySelectorAll('#tmBody svg')].every(s => s.getBoundingClientRect().right <= r.right + 1); }), true, `${w}px: a térkép diagramjai nem lógnak ki`);
    await (await page.$('#tmap')).screenshot({ path: path.resolve(OUT, 'shot-tmap-' + w + '.png') });
  }
  await page.setViewport({ width: 1280, height: 1000 }); await sleep(250);

  // 15c) munkaidő-térkép az Áttekintés alján: alapból havi nézet; Hét / Hónap / Összes között váltható, saját lapozással
  const tmTitles = () => page.$$eval('#tmBody .tm-card h3', e => e.map(x => x.textContent));
  const tmKpi = which => page.$$eval('#dash .kpi', (ks, w) => { const k = ks.filter(x => /mért idő/i.test(x.querySelector('.cap').textContent)); const x = w === 'last' ? k[k.length - 1] : k[0]; return x ? x.querySelector('.kv').textContent.trim() : null; }, which);
  assert.strictEqual(await page.$eval('#tmap', e => !e.hidden), true, 'a térkép látszik');
  assert.strictEqual(await page.$eval('#tmMode [aria-pressed=true]', e => e.dataset.m), 'm', 'alapnézet: hónap');
  assert.strictEqual(await page.$eval('#tmRange', e => e.textContent), '2026. november', 'a havi nézet a hónapot mutatja');
  assert.strictEqual(await page.$$eval('#tmBody .tm-tile', e => e.length), 4, 'négy mutató');
  assert((await tmTitles()).includes('Átfutási idő és tényleges ráfordítás'), 'az átfutási kártya továbbra is megvan');
  assert((await page.$$eval('#tmBody .tm-card', cs => cs.find(c => c.querySelector('h3').textContent.includes('megbízó')).querySelectorAll('rect.m').length)) >= 1, 'a megbízói kártyán van sáv');
  assert.deepStrictEqual((await tmTitles()).slice(0, 3), ['Mennyit dolgoztam naponta?', 'Mikor dolgozom a nap folyamán?', 'Mennyi időt vitt el egy-egy megbízó?'], 'havi nézet: napi sávok, óránkénti eloszlás, megbízónkénti ráfordítás');
  assert(await page.$$eval('#tmBody rect.tm-bar.m', e => e.length) >= 2, 'a napi és az órás sávok látszanak');
  assert.strictEqual(await page.$eval('#tmBody .tm-tile .v', e => e.textContent), await tmKpi('last'), 'a havi térkép és a Hónap panel ugyanazt a mért időt mutatja');
  await page.hover('#tmBody rect.tm-bar.m'); await sleep(150);
  assert.strictEqual(await page.$eval('#tmTip', e => e.classList.contains('on') && e.textContent.length > 5), true, 'a sáv fölött tooltip jelenik meg');
  await page.mouse.move(2, 2); await sleep(100);
  await (await page.$('#tmap')).screenshot({ path: path.resolve(OUT, 'shot-tmap-month.png') });
  await page.click('#tmNav [data-d="-1"]'); await sleep(100);
  assert.strictEqual(await page.$eval('#tmRange', e => e.textContent), '2026. október', 'hónaplapozás');
  assert(/nincs mért munkamenet/.test(await page.$eval('#tmBody', e => e.textContent)), 'üres hónap: magyarázó szöveg');
  await page.click('#tmNav [data-d="0"]'); await sleep(100);
  assert.strictEqual(await page.$eval('#tmRange', e => e.textContent), '2026. november', 'a ● az aktuális hónapra ugrik');
  await page.click('#tmTv'); await sleep(100);
  assert.deepStrictEqual(await page.evaluate(() => [document.querySelectorAll('#tmBody table').length, document.querySelectorAll('#tmBody svg').length]), [4, 0], 'havi táblázat nézet: négy táblázat (a megbízói is), diagram nélkül');
  await page.click('#tmTv'); await sleep(100);
  await page.click('#tmMode [data-m="all"]'); await sleep(100);
  assert.strictEqual(await page.$eval('#tmNav', e => e.hidden), true, 'összesített nézetben nincs lapozás');
  assert(/^2026\.11\.\d\d\. – 2026\.11\.\d\d\.$/.test(await page.$eval('#tmRange', e => e.textContent)), 'összesítés: az első mért naptól mostanáig');
  assert.strictEqual((await tmTitles())[0], 'Mennyit dolgoztam naponta?');
  await page.click('#tmMode [data-m="w"]'); await sleep(100);
  assert.strictEqual(await page.$eval('#tmNav', e => e.hidden), false);
  assert.strictEqual(await page.$eval('#tmRange', e => e.textContent), '11.09. – 11.15.', 'heti nézet a hetet mutatja');
  assert.strictEqual((await tmTitles())[0], 'Mikor és mire ment el a munkaidő?', 'heti nézet: napi idővonal');
  assert(await page.$$eval('#tmBody rect.tm-bar.m', e => e.length) >= 2, 'a munkamenetek sávként látszanak');
  assert.strictEqual(await page.$eval('#tmBody .tm-tile .v', e => e.textContent), await tmKpi('first'), 'a heti térkép és a Hét panel ugyanazt a mért időt mutatja');
  await page.click('#tmTv'); await sleep(100);
  assert.deepStrictEqual(await page.evaluate(() => [document.querySelectorAll('#tmBody table').length, document.querySelectorAll('#tmBody svg').length]), [4, 0], 'heti táblázat nézet');
  await page.click('#tmTv'); await sleep(100);
  await page.click('#tmNav [data-d="1"]'); await sleep(100);
  assert.strictEqual(await page.$eval('#tmRange', e => e.textContent), '11.16. – 11.22.', 'hétlapozás');
  assert(/nincs mért munkamenet/.test(await page.$eval('#tmBody', e => e.textContent)), 'üres hét: magyarázó szöveg');
  await page.click('#tmNav [data-d="0"]'); await sleep(100);
  await (await page.$('#tmap')).screenshot({ path: path.resolve(OUT, 'shot-tmap.png') });
  assert.strictEqual(await page.evaluate(() => localStorage.getItem('feladatnaplo.tmap')), 'w', 'az utolsó nézet megmarad');
  await page.click('#dashToggle'); assert.strictEqual(await page.$eval('#tmap', e => e.hidden), true, 'az áttekintés elrejtésével a térkép is eltűnik');
  await page.click('#dashToggle'); assert.strictEqual(await page.$eval('#tmap', e => !e.hidden), true); assert(await page.$$eval('#tmBody svg', e => e.length) >= 2, 'újra látszik, diagrammal');
  await page.click('#tmMode [data-m="m"]'); await sleep(100);

  // 16) Sérült munkamenet-fájl és külső írás: a program javít, másolatot készít, és egyesít
  await page.click('#today [data-live="pause"]').catch(() => {});
  await page.reload();
  await page.waitForSelector('#today');
  await page.evaluate(id => window.__put('munkamenetek.csv', ['id;feladat_id;kezdet;veg;idotartam_mp;ok', `ext1;${id};2026-11-09T07:00:00;2026-11-09T07:20:00;1200;szunet`, 'bad1;;;;;', `ext2;${id};2026-11-09T08:00:00;2026-11-09T07:00:00;60;szunet`, 'csak egy oszlop'].join('\r\n') + '\r\n'), idB);
  await page.evaluate(() => localStorage.setItem('feladatnaplo.v1.offline', '1'));
  await page.click('#btnFolder');
  await page.waitForFunction(() => document.querySelector('#pill').className.includes('ok'), { timeout: 4000 });
  await sleep(800);
  const fixedCopy = await page.evaluate(() => window.__list(window.__root.children.get('mentesek')));
  assert(fixedCopy.some(n => /munkamenetek.*javitas-elott/.test(n)), 'a sérült munkamenet-fájlról másolat készült: ' + fixedCopy);
  const fixedTxt = await page.evaluate(() => window.__text('munkamenetek.csv'));
  assert(fixedTxt.includes('ext1') && !fixedTxt.includes('bad1') && !fixedTxt.includes('csak egy oszlop'), 'a javított fájl érvényes sorokat tartalmaz: ' + fixedTxt);
  // külső írás (másik gép / fül): új lezárt munkamenet a fájlban → fókuszkor egyesül
  await page.evaluate(id => { const t = window.__text('munkamenetek.csv'); window.__put('munkamenetek.csv', t.replace(/\r?\n$/, '') + `\r\next3;${id};2026-11-09T06:00:00;2026-11-09T06:30:00;1800;szunet\r\n`); window.__root.children.get('munkamenetek.csv').mtime = Date.now() + 20000; window.dispatchEvent(new Event('focus')); }, idB);
  await sleep(1200);
  assert((await page.evaluate(() => localStorage.getItem('feladatnaplo.v1.sessions'))).includes('ext3'), 'a külső munkamenet átvéve');
  assert((await page.evaluate(() => window.__text('munkamenetek.csv'))).includes('ext3'), 'és megmarad a fájlban');

  const todayStr0 = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; });
  // 17) gyorsgomb: „Ma 16:30" (a munkaidő vége)
  await page.click('#addForm [data-due="today1630"]');
  assert.strictEqual(await page.$eval('#fDue', e => e.value), todayStr0 + 'T16:30', 'a gyorsgomb ma 16:30-ra állítja a határidőt');
  assert.strictEqual(await page.$eval('#addForm [data-due="today1630"]', e => e.textContent.trim()), 'Ma 16:30');

  // 18) megjegyzések: szünetnél és bármikor; a tortenet.csv-be kerülnek
  await page.type('#fText', 'Komment teszt'); await page.click('#addForm .primary');
  const idK = await idOf('Komment teszt'), nCmt = () => page.evaluate(() => (window.__text('tortenet.csv').match(/;megjegyzes;/g) || []).length);
  await page.evaluate(id => document.querySelector(`#list [data-id="${id}"] [data-act="start"]`).click(), idK);
  await page.waitForSelector('#today .ld.on');
  await page.click('#today [data-live="pause"]');
  await page.waitForSelector('#today .ld-note input');
  assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.id), 'ldNote', 'szünet után a megjegyzés mezőn áll a fókusz');
  assert((await page.$eval('#today .ld-note', e => e.textContent)).includes('Miért állsz meg, mire vársz?'));
  await page.type('#ldNote', 'válaszra várok; "Kiss Anna" jóváhagyására'); await (await page.$('#today')).screenshot({ path: path.resolve(OUT, 'shot-pause-note.png') });
  await page.$eval('#ldNote', e => { e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.type('#ldNote', 'válaszra várok; "Kiss Anna" jóváhagyására'); await page.keyboard.press('Enter'); await sleep(900);
  assert.strictEqual(await page.$('#today .ld-note'), null, 'mentés után a kérdés eltűnik');
  const htCsv = await page.evaluate(() => window.__text('tortenet.csv'));
  assert(/;megjegyzes;szunet;"?válaszra várok; ""Kiss Anna"" jóváhagyására"?/.test(htCsv), 'a komment a tortenet.csv-ben, szünet jelöléssel: ' + htCsv.split('\n').filter(l => l.includes('megjegyzes')).join(' | '));
  assert((await page.$eval('#today .ld-cmt', e => e.textContent)).includes('válaszra várok'), 'a „Folytatás" sáv alatt látszik, mire vársz');
  assert((await page.$eval(`#list [data-id="${idK}"] .cmt`, e => e.textContent)).includes('válaszra várok'), 'a sorban is látszik');
  // Esc / Kihagyás: nem keletkezik esemény
  const cmtN = await nCmt();
  await page.evaluate(id => document.querySelector(`#list [data-id="${id}"] [data-act="start"]`).click(), idK); await page.waitForSelector('#today .ld.on');
  await page.click('#today [data-live="pause"]'); await page.waitForSelector('#today .ld-note input');
  await page.keyboard.press('Escape'); await sleep(200);
  assert.strictEqual(await page.$('#today .ld-note'), null, 'Esc elveti a kérdést'); assert.strictEqual(await nCmt(), cmtN, 'Esc nem ment kommentet');
  await page.evaluate(id => document.querySelector(`#list [data-id="${id}"] [data-act="start"]`).click(), idK); await page.waitForSelector('#today .ld.on');
  await page.click('#today [data-live="pause"]'); await page.waitForSelector('#today .ld-note input');
  await page.click('#today [data-live="note-skip"]'); await sleep(200);
  assert.strictEqual(await page.$('#today .ld-note'), null, 'a Kihagyás elveti a kérdést');
  await page.evaluate(id => document.querySelector(`#list [data-id="${id}"] [data-act="start"]`).click(), idK); await page.waitForSelector('#today .ld.on');
  await page.click('#today [data-live="pause"]'); await page.waitForSelector('#today .ld-note input');
  await page.evaluate(id => document.querySelector(`#list [data-id="${id}"] [data-act="start"]`).click(), idK); await page.waitForSelector('#today .ld.on');
  assert.strictEqual(await page.$('#today .ld-note'), null, 'új munka indítása elveti a függő kérdést');
  await page.click('#today [data-live="pause"]'); await page.waitForSelector('#today .ld-note input'); await page.keyboard.press('Escape');
  // 💬 gomb: bármikor hozzáfűzhető, üres szöveg nem ment
  await page.click(`#list [data-id="${idK}"] [data-act="note"]`);
  await page.waitForSelector('#list .note-add input');
  assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.closest('.note-add') !== null), true, 'a mezőn áll a fókusz');
  await page.keyboard.press('Enter'); await sleep(300);
  assert.strictEqual(await page.$('#list .note-add'), null); assert.strictEqual(await nCmt(), cmtN, 'üres komment nem ment');
  await page.click(`#list [data-id="${idK}"] [data-act="note"]`); await page.waitForSelector('#list .note-add input');
  await page.type('#list .note-add input', 'elvetett'); await page.keyboard.press('Escape'); await sleep(200);
  assert.strictEqual(await page.$('#list .note-add'), null, 'Esc bezárja'); assert.strictEqual(await nCmt(), cmtN);
  await page.click(`#list [data-id="${idK}"] [data-act="note"]`); await page.waitForSelector('#list .note-add input');
  await page.type('#list .note-add input', 'második komment'); await page.keyboard.press('Enter'); await sleep(900);
  assert.strictEqual(await nCmt(), cmtN + 1, 'a komment a fájlban');
  assert((await page.$eval(`#list [data-id="${idK}"] .cmt`, e => e.textContent)).includes('második komment'), 'a sorban a legutóbbi komment látszik');
  // darabszám-jelvény a szöveg mellett, kattintásra az összes komment időbélyeggel
  const nOwn = await page.evaluate(id => window.__text('tortenet.csv').split('\n').filter(l => l.includes(';megjegyzes;') && l.includes(id)).length, idK);
  assert(nOwn >= 2, 'legalább két komment van a feladaton: ' + nOwn);
  assert.strictEqual(await page.$eval(`#list [data-id="${idK}"] .chip.cn`, e => e.textContent.trim()), '💬 ' + nOwn, 'a jelvény a komment-darabszámot mutatja');
  await page.click(`#list [data-id="${idK}"] .chip.cn`); await page.waitForSelector(`#list [data-for="${idK}"].notef .clist li`);
  const cl = await page.$$eval(`#list [data-for="${idK}"].notef .clist li`, els => els.map(e => e.textContent));
  assert.strictEqual(cl.length, nOwn, 'az összes komment látszik a megnyitott panelen: ' + cl.join(' | '));
  assert(cl.some(x => x.includes('válaszra várok') && x.includes('szünet oka')) && cl[cl.length - 1].includes('második komment'), 'időrendben, a legutóbbi alul: ' + cl.join(' | '));
  assert(/\d\d\.\d\d\. \d\d:\d\d/.test(cl[0]), 'időbélyeggel');
  assert.notStrictEqual(await page.$(`#list [data-for="${idK}"].notef .note-add`), null, 'a lista alatt új komment is írható');
  await (await page.evaluateHandle(id => document.querySelector(`#list [data-id="${id}"]`).closest('ul'), idK)).asElement().screenshot({ path: path.resolve(OUT, 'shot-comment-count.png') });
  await page.click(`#list [data-id="${idK}"] .chip.cn`); await sleep(200);
  assert.strictEqual(await page.$(`#list [data-for="${idK}"].notef`), null, 'újabb kattintás bezárja');
  await page.click(`#list [data-id="${idK}"] [data-act="hist"]`);
  const histTxt = await page.$eval(`#list [data-for="${idK}"].hist`, e => e.textContent);
  assert(histTxt.includes('Szünet oka: válaszra várok') && histTxt.includes('Megjegyzés: második komment'), 'az előzmények között időrendben mindkettő: ' + histTxt);
  await page.click('#btnJournal'); await sleep(200);
  const jTxt = await page.$eval('#journalBody', e => e.textContent);
  assert(jTxt.includes('Szünet oka: válaszra várok') && jTxt.includes('Megjegyzés: második komment'), 'a napi naplóban is: ' + jTxt.slice(0, 200));
  await page.click('#btnJournal');
  await (await page.$(`#list [data-id="${idK}"]`)).screenshot({ path: path.resolve(OUT, 'shot-comment.png') });
  // frissítés után is megvan; kész feladaton a komment nem zavar a sorban
  await page.reload(); await page.waitForSelector('#list .task');
  await sleep(500);
  assert((await page.$eval(`#list [data-id="${idK}"] .cmt`, e => e.textContent)).includes('második komment'), 'újratöltés után is megvan');
  await page.evaluate(id => document.querySelector(`#list [data-id="${id}"] [data-act="toggle"]`).click(), idK); await sleep(300);
  assert.strictEqual(await page.$eval(`#list [data-id="${idK}"] .cmt`, e => getComputedStyle(e).display).catch(() => 'none'), 'none', 'kész feladaton a komment nem látszik a sorban');
  assert.strictEqual(await page.$eval(`#list [data-id="${idK}"] .chip.cn`, e => e.textContent.trim()), '💬 ' + nOwn, 'kész feladaton is látszik a darabszám');
  assert.strictEqual(await page.evaluate(() => document.querySelectorAll('#list .task.editing').length), 0);

  // 19) hónap › hét › nap csoportok a listában + adatgyűjtés hőtérkép-sáv
  await page.$eval('#fDate', e => { e.value = '2026-10-14'; e.dispatchEvent(new Event('change')); });
  await page.type('#fText', 'Októberi feladat'); await page.click('#addForm .primary');
  await page.waitForFunction(() => document.body.innerText.includes('Októberi feladat'));
  await page.evaluate(() => [...document.querySelectorAll('#list .task')].find(r => r.textContent.includes('Októberi feladat')).querySelector('[data-act="toggle"]').click());
  await sleep(900); await page.reload(); await page.waitForSelector('#list .task'); await sleep(500);
  const cls = sel => page.$eval(sel, e => e.className);
  const octDay = '#list .dtoggle[data-day="2026-10-14"]', novDay = '#list .dtoggle[data-day="2026-11-09"]';
  const up = (sel, anc) => page.$eval(sel, (e, a) => { const x = e.closest(a); return x ? { cls: x.className, head: x.querySelector(':scope > h3') ? x.querySelector(':scope > h3').textContent : '' } : null; }, anc);
  let mo = await up(octDay, '.grp.mo'), wkO = await up(octDay, '.grp.wk');
  assert(mo && /collapsed/.test(mo.cls) && mo.head.includes('2026. október') && mo.head.includes('1/1 kész'), 'az október hónap fejléce zárt és összesít: ' + JSON.stringify(mo));
  assert(wkO && /collapsed/.test(wkO.cls) && wkO.head.includes('okt. 12–18.'), 'a hét fejléce zárt: ' + JSON.stringify(wkO));
  const nowWk = await up(novDay, '.grp.wk');
  assert(!/collapsed/.test(nowWk.cls) && nowWk.head.includes('e hét') && nowWk.head.includes('nov. 9–15.'), 'a jelenlegi hét nyitva: ' + JSON.stringify(nowWk));
  assert.strictEqual(await up(novDay, '.grp.mo'), null, 'a jelenlegi hónapnak nincs külön fejléce');
  assert.strictEqual(await page.$eval(octDay, e => getComputedStyle(e.closest('.day')).display === 'none' || e.offsetParent === null), true, 'zárt hónapban a nap nem látszik');
  // kinyitás: hónap → hét → nap
  await page.click('#list .grp.mo > h3 .gtoggle'); mo = await up(octDay, '.grp.mo');
  assert(!/collapsed/.test(mo.cls) && /collapsed/.test((await up(octDay, '.grp.wk')).cls), 'a hónap nyitva, a hét még zárt');
  await page.click('#list .grp.mo .grp.wk > h3 .gtoggle'); assert(!/collapsed/.test((await up(octDay, '.grp.wk')).cls), 'a hét is nyitva');
  assert(/collapsed/.test(await cls(`.day:has(${octDay.replace('#list ', '')})`)), 'a csupa kész nap alapból zárt maradt');
  await page.click(octDay); assert(!/collapsed/.test(await cls(`.day:has(${octDay.replace('#list ', '')})`)), 'a nap kinyílik');
  // alapnézet / mind kinyit
  await page.click('#daysToday'); assert(/collapsed/.test((await up(octDay, '.grp.mo')).cls), 'alapnézet: a csupa kész hónap újra zárt');
  await page.click('#daysAll'); assert.strictEqual(await page.$$eval('#list .grp.collapsed, #list .day.collapsed', e => e.length), 0, 'mind kinyit: hónap, hét, nap is');
  await page.click('#daysToday');
  // keresés kinyitja a találatot, törlés után visszaáll
  await page.type('#q', 'Októberi'); assert(!/collapsed/.test((await up(octDay, '.grp.mo')).cls) && !/collapsed/.test((await up(octDay, '.grp.wk')).cls), 'keresés kinyitja a hónapot és a hetet');
  await page.$eval('#q', e => { e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(200);
  assert(/collapsed/.test((await up(octDay, '.grp.mo')).cls), 'keresés törlése után a hónap újra zárt');
  // hőtérkép
  assert.strictEqual(await page.$eval('#heat', e => e.hidden), false, 'a hőtérkép látszik');
  const firstDay = await page.$$eval('#heat [data-day]', bs => bs.map(b => b.dataset.day).sort()[0]);
  assert(firstDay <= '2026-10-14', 'a hőtérkép a legkorábbi naptól indul: ' + firstDay);
  const hsum = await page.$eval('#heatSum', e => e.textContent);
  assert(hsum.startsWith(firstDay.replace(/-/g, '.') + '. óta') && /\d+ nap · \d+ munkanap · \d+ feladat/.test(hsum), 'összegző sor: ' + hsum);
  const pitch = await page.$$eval('#heatBody .hm-col', cs => cs.map(c => Math.round(c.getBoundingClientRect().width * 10) / 10));
  assert(pitch.length >= 2 && pitch.every(w => w === pitch[0]), 'a hőtérkép oszlopai egyforma szélesek (a hónapcímke nem szélesít): ' + pitch);
  const xs = await page.$$eval('#heatBody .hm-col', cs => cs.map(c => Math.round(c.getBoundingClientRect().left * 10) / 10));
  assert(new Set(xs.slice(1).map((x, i) => Math.round((x - xs[i]) * 10) / 10)).size === 1, 'az oszlopközök egyformák: ' + xs);
  assert.strictEqual(await page.$$eval('#heatBody .hm-grid .hm-c.td', e => e.length), 1, 'a mai nap jelölt');
  const tip = await page.$eval('#heat [data-day="2026-10-14"]', e => e.title);
  assert(tip.includes('okt. 14.') && tip.includes('1 feladat, mind kész'), 'a négyzet súgója: ' + tip);
  assert.strictEqual(await page.$eval('#heat [data-day="2026-10-14"]', e => e.tabIndex), -1, 'a négyzetek nem szaporítják a Tab-megállókat');
  // kattintás: a lista a naphoz ugrik és kinyitja a hónapját / hetét
  await page.click('#heat [data-day="2026-10-14"]'); await sleep(500);
  assert(!/collapsed/.test((await up(octDay, '.grp.mo')).cls) && !/collapsed/.test((await up(octDay, '.grp.wk')).cls) && !/collapsed/.test(await cls(`.day:has(${octDay.replace('#list ', '')})`)), 'a hőtérkép-kattintás kinyitja a napot, a hetét és a hónapját');
  assert.strictEqual(await page.$eval(octDay, e => { const r = e.getBoundingClientRect(); return r.top >= -2 && r.top < innerHeight; }), true, 'a nap a képernyőn van');
  await (await page.$('#heat')).screenshot({ path: path.resolve(OUT, 'shot-heat.png') });
  await page.click('#daysToday'); await sleep(200);
  await (await page.$('#list')).screenshot({ path: path.resolve(OUT, 'shot-groups.png') });
  // keskeny képernyő: nincs vízszintes túlcsúszás, a sáv saját görgetésű
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 }); await sleep(300);
  assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, '390px: nincs oldalirányú túlcsúszás');
  await (await page.$('#heat')).screenshot({ path: path.resolve(OUT, 'shot-heat-390.png') });
  await page.setViewport({ width: 1280, height: 1000 });

  // 20) beszúrás-védelem: a feladat szövegében lévő HTML nem fut le, nem rajzolódik ki elemként
  await page.type('#fText', '<img src=x onerror="window.__xss=1"> "idézet" & <b>félkövér</b>'); await page.click('#addForm .primary');
  await page.waitForFunction(() => document.body.innerText.includes('félkövér')); await sleep(300);
  assert.strictEqual(await page.evaluate(() => window.__xss), undefined, 'a szövegbe írt HTML nem hajtódik végre');
  assert.strictEqual(await page.$$eval('#list img, #list task b, #list .task b', e => e.length), 0, 'a szöveg nem alakul elemmé a listában');
  assert.strictEqual(await page.evaluate(() => document.querySelectorAll('#journalBody img, #tmBody img, #today img').length), 0, 'sem a naplóban, sem a Mai sávban, sem a térképen');

  // 21) sablonok: ismétlődő feladatok
  const tplRows = () => page.$$eval('#tplBody .trow', r => r.map(x => x.textContent));
  const nTask = txt => page.evaluate(t => [...document.querySelectorAll('#list .task')].filter(r => r.querySelector('.txt') && r.querySelector('.txt').textContent.includes(t)).length, txt);
  const connect = async () => { if (!(await page.$eval('#pill', e => e.className.includes('ok')))) { await page.click('#btnFolder'); await page.waitForFunction(() => document.querySelector('#pill').className.includes('ok'), { timeout: 4000 }); await sleep(600); } };   // újratöltés után a mock mappa-hivatkozás nem él túl (az IndexedDB nem őrzi az osztálypéldányt): új kiválasztás
  await connect();                                                           // az előző újratöltések után a (mock) mappa újracsatlakoztatása
  assert.strictEqual(await page.$eval('#tpl', e => e.hidden), true, 'a Sablonok panel alapból zárt');
  await page.click('#btnTpl'); assert.strictEqual(await page.$eval('#tpl', e => e.hidden), false);
  assert((await page.$eval('#tplBody', e => e.textContent)).includes('Még nincs sablon'), 'üres állapot magyarázattal');
  await page.click('#tplNew'); await page.waitForSelector('#tpl .tpl-form');
  assert.strictEqual(await page.$eval('#tpl .tpl-form [data-p=w]', e => e.hidden), true, 'havi szabálynál nincs hét-napja mező');
  assert((await page.$eval('#tpl .tpl-prev', e => e.textContent)).includes('Add meg'), 'szöveg nélkül nincs előnézet');
  await page.type('#tpl .tpl-form [name=szoveg]', 'Heti riport #riport');
  await page.select('#tpl .tpl-form [name=szabaly]', 'heti');
  assert.strictEqual(await page.$eval('#tpl .tpl-form [data-p=w]', e => e.hidden), false, 'heti szabálynál megjelenik a hét napja');
  assert.strictEqual(await page.$eval('#tpl .tpl-form [data-p=n]', e => e.hidden), true);
  const prev = await page.$eval('#tpl .tpl-prev', e => e.textContent);
  assert(prev.includes('hetente hétfőn') && prev.includes('hétfő · nov. 9.') && prev.includes('(ma)'), 'élő előnézet: ' + prev);
  await page.click('#tpl .tpl-form .primary'); await sleep(1200);
  assert.strictEqual(await page.$('#tpl .tpl-form'), null, 'mentés után az űrlap bezárul');
  assert.strictEqual((await tplRows()).length, 1);
  assert.strictEqual(await nTask('Heti riport'), 1, 'az esedékes feladat azonnal létrejött');
  let tcsv = await page.evaluate(() => window.__text('sablonok.csv'));
  assert(/Heti riport #riport;;heti;1;0;16:30;igen;2026-11-09;/.test(tcsv), 'a sablonok.csv-ben: ' + tcsv);
  csv = await page.evaluate(() => window.__text('feladatnaplo.csv'));
  assert(/\ns_[^;]+_2026-11-09;2026-11-09;"Heti riport #riport";;2026-11-09T16:30;nyitott;/.test(csv), 'a feladat határidővel a feladatnaplo.csv-ben');
  assert(await page.$eval('#btnTpl', e => e.textContent) === 'Sablonok (1)');
  // újratöltés: nem duplázódik; a „most" gomb jelzi, hogy már létezik
  const files = await page.evaluate(() => Object.fromEntries([...window.__root.children].filter(([, c]) => c.bytes).map(([n]) => [n, window.__text(n)])));   // a mock mappa tartalma átvészeli az újratöltést (valódi mappánál a fájlok maguktól megmaradnak)
  await page.reload(); await page.waitForSelector('#list .task'); await sleep(500);
  await page.evaluate(f => { for (const n in f) window.__put(n, f[n]); }, files); await connect();
  assert.strictEqual(await nTask('Heti riport'), 1, 'újratöltés után sem duplázódik');
  assert.strictEqual((await tplRows()).length, 1, 'a sablon a fájlból visszajött');
  await page.click('#tplBody [data-tact=now]'); await sleep(200);
  assert((await page.$eval('#toast', e => e.textContent)).includes('már létre van hozva'), 'a „most" nem hoz létre másodikat');
  assert.strictEqual(await nTask('Heti riport'), 1);
  // előre létrehozás: a 20-ai határidejű feladat 14 nappal előtte jelenik meg
  await page.click('#tplNew'); await page.waitForSelector('#tpl .tpl-form');
  await page.type('#tpl .tpl-form [name=szoveg]', 'Hónap közepi jelentés');
  await page.select('#tpl .tpl-form [name=szabaly]', 'havi_nap');
  await page.$eval('#tpl .tpl-form [name=pn]', e => { e.value = '20'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.$eval('#tpl .tpl-form [name=elore]', e => { e.value = '14'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await (await page.$('#tpl')).screenshot({ path: path.resolve(OUT, 'shot-tpl-form.png') });
  await page.click('#tpl .tpl-form .primary'); await sleep(1200);
  assert.strictEqual(await nTask('Hónap közepi jelentés'), 1, 'az előre létrehozott feladat már most megjelent');
  csv = await page.evaluate(() => window.__text('feladatnaplo.csv'));
  assert(/"Hónap közepi jelentés";;2026-11-20T16:30;/.test(csv) && /s_[^;]+_2026-11-20;2026-11-09;/.test(csv), 'napja: ma, határideje: 20. 16:30');
  // feladatból sablon
  const srcTxt = await page.evaluate(() => { const r = [...document.querySelectorAll('#list .task:not(.done):not(.editing)')].find(x => x.querySelector('.txt') && x.querySelector('[data-act=mktpl]')); r.querySelector('[data-act=mktpl]').click(); return r.querySelector('.txt').textContent; });
  await page.waitForSelector('#tpl .tpl-form');
  assert((await page.$eval('#tpl .tpl-form [name=szoveg]', e => e.value)).startsWith(srcTxt.slice(0, 12)), 'a feladat szövege előtöltve');
  await page.click('#tpl .tpl-form [data-tact=cancel]'); assert.strictEqual(await page.$('#tpl .tpl-form'), null, 'Mégse bezárja');
  // szüneteltetés, szerkesztés, törlés
  await page.click('#tplBody .trow:last-child [data-tact=toggle]'); await sleep(300);
  assert.strictEqual(await page.$$eval('#tplBody .trow.off', e => e.length), 1, 'szüneteltetett sablon halványítva');
  assert.strictEqual((await tplRows()).length, 2);
  await (await page.$('#tpl')).screenshot({ path: path.resolve(OUT, 'shot-tpl.png') });
  await page.click('#tplBody .trow.off [data-tact=toggle]'); await sleep(200);
  await page.click('#tplBody .trow [data-tact=edit]'); await page.waitForSelector('#tpl .tpl-form');
  await page.$eval('#tpl .tpl-form [name=szoveg]', e => { e.value = 'Átnevezett riport'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.click('#tpl .tpl-form .primary'); await sleep(900);
  assert((await tplRows()).some(r => r.includes('Átnevezett riport')), 'a szerkesztés mentődött');
  assert.strictEqual(await nTask('Átnevezett'), 0, 'a már létrehozott feladat nem íródik át');
  await page.evaluate(() => { document.querySelector('#tplBody .trow [data-tact=del]').click(); }); await sleep(900);
  assert.strictEqual((await tplRows()).length, 1, 'törlés után 1 sablon');
  tcsv = await page.evaluate(() => window.__text('sablonok.csv'));
  assert.strictEqual((tcsv.match(/\r\n/g) || []).length, 2, 'a törölt sablon a fájlból is eltűnt (fejléc + 1 sor)');
  // külső módosítás (másik gép): új sor a sablonok.csv-ben → fókuszkor megjelenik
  await page.evaluate(() => { const t = window.__text('sablonok.csv'); window.__put('sablonok.csv', t + 'ext9;Külső sablon;;havi_nap;3;0;;igen;;2026-11-01T08:00:00\r\n'); window.__root.children.get('sablonok.csv').mtime = Date.now() + 5000; window.dispatchEvent(new Event('focus')); });
  await sleep(1500);
  assert((await tplRows()).some(r => r.includes('Külső sablon')), 'a másik gépen felvett sablon megjelent');
  // új nap: a napi sablon másnap létrehozza a maga feladatát
  await page.click('#tplNew'); await page.waitForSelector('#tpl .tpl-form');
  await page.type('#tpl .tpl-form [name=szoveg]', 'Napi teendő'); await page.select('#tpl .tpl-form [name=szabaly]', 'napi_munkanap');
  await page.click('#tpl .tpl-form .primary'); await sleep(1200);
  assert.strictEqual(await nTask('Napi teendő'), 1, 'hétfőn a napi sablon létrehozza a mait');
  await page.evaluate(() => { window.__skew = 86400000; }); await sleep(2300);
  assert.strictEqual(await nTask('Napi teendő'), 2, 'másnap (kedd) a percváltáskor létrejön az új napi feladat');
  const dly = await page.evaluate(() => window.__text('feladatnaplo.csv'));
  assert(/s_[^;]+_2026-11-10;2026-11-10;"Napi teendő"/.test(dly), 'a kedd napi feladata kedd dátummal');
  await page.evaluate(() => { window.__skew = 0; });

  // 22) összefoglaló: szöveg, másolás, CSV
  await page.evaluate(() => { window.__skew = 0; });
  assert.strictEqual(await page.$eval('#sum', e => e.hidden), true, 'az Összefoglaló alapból zárt');
  await page.click('#btnSum'); assert.strictEqual(await page.$eval('#sum', e => e.hidden), false);
  const sumTxt = () => page.$eval('#sumText', e => e.value);
  let st1 = await sumTxt();
  assert(st1.startsWith('Feladatnapló összefoglaló · 2026. november\nElvégzett: '), 'fejléc a hónappal: ' + st1.slice(0, 80));
  assert(/Elvégzett: \d+ feladat · mért munkaidő: .* · nyitva maradt: \d+/.test(st1), 'összegző sor');
  assert(st1.includes('Napi teendő') || st1.includes('Heti riport'), 'a nyitott (sablonos) feladatok is felkerülnek');
  assert(await page.$eval('#sumCount', e => /\d+ kész · \d+ nyitva/.test(e.textContent)), 'darabszám a fejlécben');
  await page.click('#sumOpenT'); st1 = await sumTxt(); assert(!st1.includes('Nyitva maradt') && !/nyitva maradt: /.test(st1), 'nyitottak nélkül');
  await page.click('#sumOpenT');
  await page.click('#sumTime'); const noTime = await sumTxt(); assert(!/ mérve\)/.test(noTime), 'idők nélkül'); await page.click('#sumTime');
  await page.click('#sumMode button[data-m=w]'); assert((await sumTxt()).startsWith('Feladatnapló összefoglaló · 2026. nov. 9. – nov. 15.'), 'heti időszak: ' + (await sumTxt()).slice(0, 80));
  await page.click('#sumNav button[data-d="-1"]'); assert((await sumTxt()).includes('nov. 2. – nov. 8.'), 'előző hét');
  await page.click('#sumNav button[data-d="0"]'); await page.click('#sumMode button[data-m=m]');
  // másolás (a vágólap-API-t kiváltjuk)
  await page.evaluate(() => { window.__clip = null; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.__clip = t; } }, configurable: true }); });
  await page.click('#sumCopy'); await sleep(150);
  assert.strictEqual(await page.evaluate(() => window.__clip), await sumTxt(), 'a vágólapra pontosan az előnézet került');
  // CSV: a letöltés blobját elkapjuk
  await page.evaluate(() => { const o = URL.createObjectURL.bind(URL); URL.createObjectURL = b => { window.__blob = b; return o(b); }; HTMLAnchorElement.prototype.click = function () { window.__dlName = this.download; }; });
  await page.click('#sumCsv'); await sleep(200);
  const dl = await page.evaluate(async () => ({ name: window.__dlName, text: await window.__blob.text(), bom: Array.from(new Uint8Array(await window.__blob.arrayBuffer()).slice(0, 3)) }));   // a Blob.text() levágja a BOM-ot, ezért a bájtokat külön nézzük
  assert(/^feladatnaplo_osszefoglalo_2026-11-01_2026-11-30\.csv$/.test(dl.name), 'fájlnév: ' + dl.name);
  assert.deepStrictEqual(dl.bom, [239, 187, 191], 'UTF-8 BOM az Excel miatt');
  assert(dl.text.startsWith('statusz;megbizo;kategoria;datum;lezarva;hatarido;feladat;merd_ido_perc\r\n') && dl.text.includes('"kesz";'), 'CSV fejléc és kész sorok');
  assert(dl.text.includes('"nyitott";'), 'nyitott sorok is');
  await page.type('#fText', '=1+1 képletnek látszó'); await page.click('#addForm .primary'); await sleep(300);
  await page.click('#sumCsv'); await sleep(200);
  assert((await page.evaluate(async () => window.__blob.text())).includes(`"'=1+1 képletnek látszó"`), 'képletnek látszó szöveg védve');
  await (await page.$('#sum')).screenshot({ path: path.resolve(OUT, 'shot-sum.png') });
  await page.click('#sumClose'); assert.strictEqual(await page.$eval('#sum', e => e.hidden), true);

  // 23) határidő-értesítések
  await page.evaluate(() => {
    window.__notes = []; window.__toasts = [];
    class FN { constructor(t, o) { window.__notes.push({ t, o }); this.close = () => {}; } }
    FN.permission = 'granted'; FN.requestPermission = async () => FN.permission; window.Notification = FN;
    new MutationObserver(() => window.__toasts.push(document.querySelector('#toast').textContent)).observe(document.querySelector('#toast'), { childList: true, characterData: true, subtree: true });
  });
  assert.strictEqual(await page.$eval('#btnNotif', e => e.getAttribute('aria-pressed')), 'false', 'a harang alapból ki van kapcsolva');
  assert.strictEqual(await page.$eval('#notifLead', e => e.hidden), true, 'kikapcsolva nincs időválasztó');
  await page.type('#fText', 'Határidős próba'); await page.click('[data-due="+2h"]'); await page.click('#addForm .primary'); await sleep(300);
  assert.strictEqual(await page.evaluate(() => window.__notes.length), 0, 'kikapcsolt állapotban nem jelez');
  await page.click('#btnNotif'); await sleep(300);
  assert.strictEqual(await page.$eval('#btnNotif', e => e.getAttribute('aria-pressed')), 'true'); assert.strictEqual(await page.$eval('#notifLead', e => e.hidden), false, 'bekapcsolva megjelenik az időválasztó');
  assert(!(await page.evaluate(() => window.__notes.some(n => n.o.body.includes('Határidős próba')))), '60 percnél a 2 órás határidő még nem esedékes (más, már esedékes határidőkről viszont jelezhet)');
  await page.select('#notifLead', '120'); await sleep(300);
  const noteList = await page.evaluate(() => window.__notes.map(n => [n.t, n.o.body]));
  assert(noteList.length >= 1 && noteList.some(n => n[1].includes('Határidős próba') && /múlva \(/.test(n[1])), 'a 120 perces előrejelzésnél jelez a közeledő határidőről: ' + JSON.stringify(noteList));
  const nNotes0 = await page.evaluate(() => window.__notes.length);
  await page.evaluate(() => { window.__skew = 61000; }); await sleep(2300);
  assert.strictEqual(await page.evaluate(() => window.__notes.length), nNotes0, 'ugyanarról nem jelez kétszer (a következő percben sem)');
  assert.strictEqual(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('feladatnaplo.notif.sent'))).some(k => k.endsWith('|pre'))), true, 'a jelzett kulcsok a localStorage-ban (több fül között is védenek)');
  await page.evaluate(() => { window.__skew = 0; });
  await page.click('#btnNotif'); await sleep(200);
  assert.strictEqual(await page.$eval('#notifLead', e => e.hidden), true, 'kikapcsolás: az időválasztó eltűnik');
  // nincs rendszerengedély (pl. fájl:// cím): az oldalon belüli jelzés
  await page.evaluate(() => { Notification.permission = 'denied'; window.__toasts.length = 0; });
  await page.$eval('#fDue', e => { const d = new Date(Date.now() + 25 * 60e3), p = n => String(n).padStart(2, '0'); e.value = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; });
  await page.type('#fText', 'Második határidős'); await page.click('#addForm .primary'); await sleep(300);
  const nSys = await page.evaluate(() => window.__notes.length);
  await page.click('#btnNotif'); await sleep(5600);                              // a bekapcsolás üzenete után ~5 mp-cel jön az első ellenőrzés
  const tt = await page.evaluate(() => window.__toasts.join(' || '));
  assert(tt.includes('oldalon belül'), 'engedély nélkül elmagyarázza, mit tesz: ' + tt);
  assert(tt.includes('Második határidős'), 'és az oldalon belül jelez: ' + tt);
  assert.strictEqual(await page.evaluate(() => window.__notes.length), nSys, 'engedély nélkül nem próbál rendszerértesítést');
  assert.strictEqual(await page.$eval('#toast button', e => e.textContent), 'Mutasd', 'a jelzésből a feladathoz lehet ugrani');
  await (await page.$('.hud-right')).screenshot({ path: path.resolve(OUT, 'shot-bell.png') });
  await page.click('#btnNotif');                                                  // vissza kikapcsolt állapotba

  // 25) Napló: jegyzet felvitele időbélyeggel, feladathoz kötve; feladatonkénti összkép; visszamenőleges nap
  if (await page.$eval('#journal', e => e.hidden)) await page.click('#btnJournal');
  await page.waitForSelector('#journal:not([hidden])'); await sleep(200);
  const jOpts = await page.$$eval('#jTask option', o => o.map(x => [x.value, x.textContent]));
  assert(jOpts.length >= 2, 'a feladat-választó tele van: ' + jOpts.length);
  const jId = jOpts[0][0], jName = jOpts[0][1].replace(/ ✓$/, '');
  const nJ0 = (await page.$$('#journalBody .jnotes li')).length;                    // a korábbi tesztek is hagytak ma jegyzeteket
  await page.type('#jText', ' '); await page.click('#jNote button[type=submit]'); await sleep(200);
  assert.strictEqual((await page.$$('#journalBody .jnotes li')).length, nJ0, 'üres jegyzetből nem lesz bejegyzés');
  await page.$eval('#jText', e => { e.value = ''; });
  await page.select('#jTask', jId);
  await page.type('#jText', 'részfeladat egy'); await page.$eval('#jTime', e => { e.value = '09:15'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.click('#jNote button[type=submit]'); await sleep(250);
  await page.type('#jText', 'részfeladat kettő'); await page.keyboard.press('Enter'); await sleep(250);          // Enter is felvisz; az idő: most
  const jn = await page.$$eval('#journalBody .jtask', rs => rs.map(r => ({ head: r.querySelector('.jth').textContent, notes: [...r.querySelectorAll('.jnotes li')].map(l => [l.querySelector('time').textContent, l.textContent.slice(5)]) })));
  const mine = jn.find(r => r.head.includes(jName.slice(0, 20)));
  assert(mine, 'a feladat megjelenik az összképben: ' + JSON.stringify(jn).slice(0, 300));
  assert.strictEqual(mine.notes.find(n => n[1].includes('részfeladat egy'))[0], '09:15', 'a megadott időpont megmarad');
  assert(mine.notes.length >= 2 && mine.notes[0][1].includes('részfeladat egy') && mine.notes[mine.notes.length - 1][1].includes('részfeladat kettő'), 'időrendben: ' + JSON.stringify(mine.notes));
  assert(new RegExp(`${mine.notes.length} jegyzet`).test(mine.head), 'a fejlécben a jegyzetek száma: ' + mine.head);
  assert.strictEqual(await page.$eval('#jText', e => e.value), '', 'felvitel után kiürül a szövegmező'); assert.strictEqual(await page.$eval('#jTask', e => e.value), jId, 'a feladat kiválasztva marad');
  assert((await page.$eval('#journalBody .jl', e => e.textContent)).includes('Megjegyzés: részfeladat kettő'), 'az időrendi listában is megvan');
  await page.type('#jText', 'késő'); await page.$eval('#jTime', e => { e.value = '23:59'; }); await page.click('#jNote button[type=submit]'); await sleep(250);
  assert(!(await page.$eval('#journalBody', e => e.textContent)).includes('késő'), 'jövőbeli időpontra nem vesz fel jegyzetet');
  assert((await page.evaluate(() => window.__toasts.join('|'))).includes('Jövőbeli'), 'és szól miért');
  await page.$eval('#jText', e => { e.value = ''; }); await page.$eval('#jTime', e => { e.value = ''; });
  // tartós: a mentett előzményfájlban (tortenet.csv) is ott van, az időbélyeg a megjelenített nap + megadott idő
  const histCsv = await page.evaluate(() => window.__text && window.__text('tortenet.csv'));
  if (histCsv) assert(/;2026-11-\d\dT09:15:00;megjegyzes;;részfeladat egy/.test(histCsv), 'a fájlban időbélyeggel: ' + histCsv.slice(-300));
  // visszamenőleges nap: előző napra jegyzet, ami ma nem látszik
  await page.click('#jPrev'); await sleep(200);
  await page.type('#jText', 'tegnapi pótlás'); await page.$eval('#jTime', e => { e.value = '16:40'; }); await page.click('#jNote button[type=submit]'); await sleep(250);
  const prevTxt = await page.$eval('#journalBody', e => e.textContent);
  assert(prevTxt.includes('tegnapi pótlás') && prevTxt.includes('16:40'), 'előző napon látszik: ' + prevTxt.slice(0, 200));
  await page.click('#jNext'); await sleep(200);
  assert(!(await page.$eval('#journalBody .jl', e => e.textContent)).includes('tegnapi pótlás'), 'a mai nap időrendjében nem szerepel');
  const oth = await page.$$eval('#journalBody .jnotes li.oth', ls => ls.map(l => l.textContent));
  assert(oth.some(t => t.includes('tegnapi pótlás') && /\d\d\.\d\d\. 16:40/.test(t)), 'a feladat összes jegyzete látszik: a másik napi halványan, dátummal: ' + JSON.stringify(oth));
  assert(await page.$$eval('#journalBody .jth .mono', hs => hs.some(h => /\d+ jegyzet ma · \d+ összesen/.test(h.textContent))), 'a fejlécben: ma / összesen');
  await (await page.$('#journal')).screenshot({ path: path.resolve(OUT, 'shot-journal-notes.png') });
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 }); await sleep(300);
  const jw = await page.evaluate(() => { const W = innerWidth + 1; return { bad: [...document.querySelectorAll('#journal, #jNote, #jNote > *, #journalBody, .jtask')].filter(e => e.getBoundingClientRect().right > W).map(e => e.id || e.tagName), sw: document.documentElement.scrollWidth, iw: innerWidth }; });
  assert.deepStrictEqual(jw.bad, [], '390px: a Napló nem lóg ki: ' + JSON.stringify(jw)); assert(jw.sw <= jw.iw + 1, '390px: nincs oldalirányú görgetés');
  await (await page.$('#journal')).screenshot({ path: path.resolve(OUT, 'shot-journal-390.png') });
  await page.setViewport({ width: 1280, height: 1000 }); await page.click('#btnJournal');

  // 26) kategóriák: választó az űrlapon, címke a soron, menü, új kategória, szűrő, szerkesztés, panel, térkép
  await page.setViewport({ width: 1280, height: 1000 });
  const c_catsFile = () => page.evaluate(() => (window.__text('kategoriak.csv') || '').replace(/^\uFEFF/, ''));
  const c_taskCsv = () => page.evaluate(() => window.__text('feladatnaplo.csv'));
  const c_rowOf = txt => page.evaluate(t => { const r = [...document.querySelectorAll('#list .task')].find(x => x.querySelector('.txt') && x.querySelector('.txt').textContent.includes(t)); return r ? r.dataset.id : null; }, txt);
  const c_chipOf = id => page.$eval(`#list [data-id="${id}"] .chip.cat`, e => ({ txt: e.textContent, none: e.classList.contains('none'), cc: e.style.getPropertyValue('--cc') }));
  const c_clickIn = (sel, extra) => page.evaluate((s, x) => { const e = document.querySelector(s); if (!e) throw new Error('nincs: ' + s); e.click(); }, sel);
  await sleep(600);
  let c_cf = await c_catsFile();
  assert(c_cf && c_cf.startsWith('nev;szin;aktiv') && c_cf.includes('Hibakeresés;') && c_cf.includes('Új fejlesztés;') && c_cf.includes('Rendszeres;'), 'kategoriak.csv létrejött az alap 3 kategóriával: ' + c_cf);
  const c_pills = await page.$$eval('#catPick .cpill', ps => ps.map(p => p.textContent));
  assert.deepStrictEqual(c_pills, ['Hibakeresés', 'Új fejlesztés', 'Rendszeres', '+'], 'az űrlapon 3 kategória + új');
  const c_colors = await page.$$eval('#catPick .cpill:not(.more)', ps => ps.map(p => p.style.getPropertyValue('--cc')));
  assert.strictEqual(new Set(c_colors).size, 3, 'különböző színek: ' + c_colors);
  // új feladat kategóriával
  await page.type('#fText', 'Kategóriás próba'); await page.click('#catPick [data-catpick="Új fejlesztés"]');
  assert.strictEqual(await page.$eval('#catPick .cpill.on', e => e.textContent), 'Új fejlesztés', 'kijelölt pill');
  await (await page.$('#addForm')).screenshot({ path: path.resolve(OUT, 'shot-cat-form.png') });
  await page.click('#addForm .primary'); await sleep(500);
  const idKc = await c_rowOf('Kategóriás próba');
  assert.strictEqual((await c_chipOf(idKc)).txt, 'Új fejlesztés', 'a soron látszik a kategória'); assert(!(await c_chipOf(idKc)).none);
  assert.strictEqual(await page.$('#catPick .cpill.on'), null, 'felvitel után a kijelölés törlődik (megtart nélkül)');
  assert(/"Kategóriás próba";[^\n]*;Új fejlesztés\r?\n/.test(await c_taskCsv()), 'a fájlban a kategoria oszlop: ' + (await c_taskCsv()).split('\r\n').find(l => l.includes('Kategóriás')));
  // kategória nélküli sor: halvány, szaggatott „+ kategória" címke
  await page.type('#fText', 'Besorolatlan próba'); await page.click('#addForm .primary'); await sleep(400);
  const idBc = await c_rowOf('Besorolatlan próba');
  assert.deepStrictEqual([(await c_chipOf(idBc)).txt, (await c_chipOf(idBc)).none], ['+ kategória', true]);
  // átállítás a címkéből nyíló menüvel
  await c_clickIn(`#list [data-id="${idBc}"] .chip.cat`); await page.waitForSelector('#catMenu');
  const c_items = await page.$$eval('#catMenu .cm-item', es => es.map(e => e.textContent.trim()));
  assert.strictEqual(await page.$eval('#catMenu .cm-new', e => e.getBoundingClientRect().height), 0, 'az új kategória űrlapja alapból rejtett');
  assert.deepStrictEqual(c_items, ['Hibakeresés', 'Új fejlesztés', 'Rendszeres', '+ Új kategória…'], 'a menü: 3 kategória + új: ' + c_items);
  { const bb = await (await page.$('#catMenu')).boundingBox(); await page.screenshot({ path: path.resolve(OUT, 'shot-cat-menu.png'), clip: { x: Math.max(0, bb.x - 60), y: Math.max(0, bb.y - 40), width: bb.width + 120, height: bb.height + 70 } }); }
  await c_clickIn('#catMenu [data-name="Hibakeresés"]'); await sleep(400);
  assert.strictEqual(await page.$('#catMenu'), null, 'választás után bezárul');
  assert.strictEqual((await c_chipOf(idBc)).txt, 'Hibakeresés'); assert((await c_chipOf(idBc)).cc.includes('#'), 'színes: ' + (await c_chipOf(idBc)).cc);
  assert(/"Besorolatlan próba";[^\n]*;Hibakeresés\r?\n/.test(await c_taskCsv()), 'mentve a fájlba');
  assert((await page.$eval(`#list [data-id="${idBc}"] .chip.cat`, e => e.title)).includes('Hibakeresés: Konkrét hibák felderítése.'), 'egérfölé: a kategória definíciója');
  assert.strictEqual(await page.$eval('#catPick [data-catpick="Hibakeresés"]', e => e.title), 'Hibakeresés: Konkrét hibák felderítése.', 'az űrlap pillje is mutatja');
  assert(/Hibakeresés;#ff7a59;igen;Konkrét hibák felderítése\./.test(await c_catsFile()), 'a leiras oszlop a kategóriafájlban: ' + await c_catsFile());
  // újabb kattintás a menüben jelzi a jelenlegit, törölhető
  await c_clickIn(`#list [data-id="${idBc}"] .chip.cat`); await page.waitForSelector('#catMenu');
  assert.strictEqual(await page.$eval('#catMenu .cm-item.on', e => e.dataset.name), 'Hibakeresés', 'a jelenlegi jelölt');
  await page.keyboard.press('Escape'); assert.strictEqual(await page.$('#catMenu'), null, 'Esc bezárja');
  // új kategória a menüből
  await c_clickIn(`#list [data-id="${idBc}"] .chip.cat`); await page.waitForSelector('#catMenu');
  await c_clickIn('#catMenu [data-cm=new]'); await page.type('#catMenu .cm-new input[name=nev]', 'Támogatás'); await page.keyboard.press('Enter'); await sleep(600);
  assert.strictEqual((await c_chipOf(idBc)).txt, 'Támogatás', 'az új kategória rögtön a feladatra kerül');
  c_cf = await c_catsFile(); assert(/Támogatás;#[0-9a-f]{6};igen/.test(c_cf), 'az új kategória a fájlban színnel: ' + c_cf);
  assert.strictEqual(await page.$$eval('#catPick .cpill:not(.more)', p => p.length), 4, 'az űrlap pillje is megkapta');
  assert((await page.$$eval('#catFilter option', o => o.map(x => x.textContent))).some(t => t.startsWith('Támogatás (1)')), 'a szűrőben darabszámmal');
  // szűrés: kategória nélkül / adott kategória
  await page.select('#catFilter', 'none'); await sleep(300);
  const c_noneN = await page.$$eval('#list .task', es => es.length), c_noneChips = await page.$$eval('#list .task .chip.cat', es => es.every(e => e.classList.contains('none')));
  assert(c_noneN >= 5 && c_noneChips, 'csak a kategória nélküliek: ' + c_noneN);
  assert.strictEqual(await c_rowOf('Besorolatlan próba'), null, 'a besorolt eltűnt a „kategória nélkül" nézetből');
  await c_clickIn(`#list .task .chip.cat.none`); await page.waitForSelector('#catMenu'); await c_clickIn('#catMenu [data-name="Rendszeres"]'); await sleep(300);
  assert.strictEqual(await page.$$eval('#list .task', es => es.length), c_noneN - 1, 'besorolás után a sor kikerül a szűrt listából (gyors visszamenőleges besorolás)');
  await page.select('#catFilter', 'tamogatas'); await sleep(300);
  assert.deepStrictEqual(await page.$$eval('#list .task .txt', es => es.map(e => e.textContent)), ['Besorolatlan próba'], 'adott kategória szerint');
  assert(await page.$eval('#meta', e => /1 \/ \d+ tétel/.test(e.textContent)), 'a számláló követi');
  await page.select('#catFilter', 'all'); await sleep(300);
  // szerkesztő sor: választó, mentés
  await page.evaluate(id => document.querySelector(`#list [data-id="${id}"] .txt`).dispatchEvent(new MouseEvent('dblclick', { bubbles: true })), idKc);
  await page.waitForSelector('#list .edit select[name=kategoria]');
  assert.strictEqual(await page.$eval('#list .edit select[name=kategoria]', e => e.value), 'Új fejlesztés', 'a jelenlegi előválasztva');
  await page.select('#list .edit select[name=kategoria]', 'Rendszeres'); await page.click('#list .edit .primary'); await sleep(400);
  assert.strictEqual((await c_chipOf(idKc)).txt, 'Rendszeres', 'szerkesztéssel is átállítható');
  // Kategóriák panel
  await page.click('#btnCat'); await page.waitForSelector('#catp:not([hidden])');
  assert.strictEqual(await page.$$eval('#catp .crow:not(.cnew)', r => r.length), 4, 'a panelben 4 sor');
  assert(await page.$eval('#catp .crow[data-name="Rendszeres"] .cr-n', e => /\d+ feladat/.test(e.textContent)), 'darabszám');
  assert.strictEqual(await page.$eval('#catp .crow[data-name="Rendszeres"] [data-ca=del]', e => e.disabled), true, 'használatban lévő nem törölhető');
  await c_clickIn('#catp .crow[data-name="Támogatás"] .cr-sw:nth-child(5)'); await sleep(300);
  assert(/Támogatás;#ffc233;igen/.test(await c_catsFile()), 'átszínezve: ' + await c_catsFile());
  assert.strictEqual((await c_chipOf(idBc)).cc.trim(), '#ffc233', 'a sor címkéje követi a színt');
  await page.$eval('#catp .crow[data-name="Támogatás"] .cr-name', e => { e.value = 'Support'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(500);
  assert.strictEqual((await c_chipOf(idBc)).txt, 'Support', 'az átnevezés a feladatokon is megjelenik'); assert(/Support;#ffc233/.test(await c_catsFile()) && !/Támogatás/.test(await c_catsFile()));
  assert((await c_taskCsv()).includes('"Besorolatlan próba";') && /"Besorolatlan próba";[^\n]*;Support\r?\n/.test(await c_taskCsv()), 'a feladat-CSV-ben is az új név');
  await page.$eval('#catp .crow[data-name="Support"] .cr-desc', e => { e.value = 'Eseti segítség a pénztári területnek.'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(500);
  assert(/Support;#ffc233;igen;Eseti segítség a pénztári területnek\./.test(await c_catsFile()), 'a szerkesztett definíció mentve: ' + await c_catsFile());
  assert((await page.$eval(`#list [data-id="${idBc}"] .chip.cat`, e => e.title)).includes('Support: Eseti segítség a pénztári területnek.'), 'a címke egérfölé-szövege követi a definíciót');
  assert.strictEqual(await page.$eval('#catp .crow[data-name="Support"] .cr-desc', e => e.value), 'Eseti segítség a pénztári területnek.', 'a panelben látszik');
  await page.type('#catp .cnew input[name=nev]', 'Ideiglenes'); await page.keyboard.press('Enter'); await sleep(400);
  assert.strictEqual(await page.$$eval('#catp .crow:not(.cnew)', r => r.length), 5, 'új sor a panelből');
  assert.strictEqual(await page.$eval('#catp .crow[data-name="Ideiglenes"] [data-ca=del]', e => e.disabled), false, 'használaton kívüli törölhető');
  await c_clickIn('#catp .crow[data-name="Ideiglenes"] [data-ca=toggle]'); await sleep(300);
  assert(/Ideiglenes;#[0-9a-f]{6};nem/.test(await c_catsFile()), 'elrejtve: ' + await c_catsFile());
  assert(!(await page.$$eval('#catPick .cpill', p => p.map(x => x.textContent))).includes('Ideiglenes'), 'az elrejtett nem kerül az űrlapra');
  await c_clickIn('#catp .crow[data-name="Ideiglenes"] [data-ca=del]'); await sleep(300);
  assert(!(await c_catsFile()).includes('Ideiglenes'), 'törölve a fájlból');
  await (await page.$('#catp')).screenshot({ path: path.resolve(OUT, 'shot-cat-panel.png') });
  await page.click('#catpClose');
  // sablon: kategória-választó, a sablonból készült feladat örökli
  await page.click('#btnTpl'); if (await page.$eval('#tpl', e => e.hidden)) await page.click('#btnTpl');
  await page.click('#tplNew'); await page.waitForSelector('#tpl .tpl-form select[name=kategoria]');
  await page.type('#tpl .tpl-form [name=szoveg]', 'Kategóriás sablon'); await page.select('#tpl .tpl-form select[name=kategoria]', 'Rendszeres');
  await page.select('#tpl .tpl-form select[name=szabaly]', 'napi_munkanap'); await page.click('#tpl .tpl-form [type=submit]'); await sleep(700);
  assert((await page.$eval('#tplBody', e => e.innerHTML)).includes('tcat'), 'a sablon során a kategória');
  const idTc = await c_rowOf('Kategóriás sablon');
  if (idTc) assert.strictEqual((await c_chipOf(idTc)).txt, 'Rendszeres', 'a sablonból generált feladat örökli a kategóriát');
  assert((await page.evaluate(() => window.__text('sablonok.csv'))).includes(';Rendszeres'), 'a sablonfájlban');
  await page.click('#btnTpl');
  // térkép: kategória szerinti ráfordítás (a mért idejű feladatok besorolása után)
  const idMc = await c_rowOf('LD teszt B');
  if (idMc) { await c_clickIn(`#list [data-id="${idMc}"] .chip.cat`); await page.waitForSelector('#catMenu'); await c_clickIn('#catMenu [data-name="Hibakeresés"]'); await sleep(500); }
  const c_tmT = await page.$$eval('#tmBody .tm-card h3', e => e.map(x => x.textContent));
  assert(c_tmT.includes('Mennyi időt vitt el egy-egy kategória?'), 'a térképen kategória-kártya: ' + c_tmT.join(' | '));
  const c_lay = () => page.evaluate(() => { const cs = [...document.querySelectorAll('#tmBody .tm-card')].filter(c => /kategória\?|megbízó\?/.test(c.querySelector('h3').textContent)).map(c => c.getBoundingClientRect()); const svgW = [...document.querySelectorAll('#tmBody .tm-pair svg')].map(v => v.getBoundingClientRect().right); return { n: cs.length, sameRow: cs.length === 2 && Math.abs(cs[0].top - cs[1].top) < 2, side: cs.length === 2 && cs[1].left > cs[0].right - 2, pair: !!document.querySelector('#tmBody .tm-pair'), cardRight: cs.map(c => c.right), svgW }; });
  const lay = await c_lay();
  assert(lay.n === 2 && lay.sameRow && lay.side && lay.pair, 'széles képernyőn a kategória- és a megbízó-kártya egymás mellett áll: ' + JSON.stringify(lay));
  assert(lay.svgW.every((r, i) => r <= lay.cardRight[i] + 1), 'a diagramok nem lógnak ki a kártyából: ' + JSON.stringify(lay));
  await page.evaluate(() => document.querySelector('#tmBody .tm-pair').scrollIntoView()); await (await page.$('#tmBody .tm-pair')).screenshot({ path: path.resolve(OUT, 'shot-cat-pair.png') });
  const c_bar = await page.$eval('#tmBody .tm-card:nth-of-type(n) rect.m[style*="fill"]', e => e.getAttribute('style')).catch(() => null);
  assert(c_bar && /#[0-9a-f]{6}/i.test(c_bar), 'a sáv a kategória színével: ' + c_bar);
  await (await page.$('#list [data-id="' + idBc + '"]')).screenshot({ path: path.resolve(OUT, 'shot-cat-row.png') });
  await page.evaluate(() => document.querySelector('#tmBody .tm-card:has(rect.m[style*="fill"])').scrollIntoView());
  await (await page.$('#tmBody .tm-card:has(rect.m[style*="fill"])')).screenshot({ path: path.resolve(OUT, 'shot-cat-tmap.png') });
  // 390 px: nincs kilógás (űrlap-választó, panel, menü)
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 }); await sleep(300);
  { const l2 = await c_lay(); assert(l2.n === 2 && !l2.pair && !l2.sameRow, '390px: a két kártya egymás alatt: ' + JSON.stringify(l2)); }
  await page.click('#btnCat'); await sleep(300);
  await c_clickIn(`#list [data-id="${idBc}"] .chip.cat`); await page.waitForSelector('#catMenu'); await sleep(200);
  const c_w2 = await page.evaluate(() => { const W = innerWidth + 1; return { bad: [...document.querySelectorAll('#catp, #catpBody, .crow, .crow input, .crow button, #catMenu, .cmd-cat, #catPick, #catFilter')].filter(e => e.getBoundingClientRect().right > W || e.getBoundingClientRect().left < -1).map(e => e.id || e.className), sw: document.documentElement.scrollWidth, iw: innerWidth }; });
  assert.deepStrictEqual(c_w2.bad, [], '390px: nincs kilógó elem: ' + JSON.stringify(c_w2)); assert(c_w2.sw <= c_w2.iw + 1, '390px: nincs oldalirányú görgetés: ' + JSON.stringify(c_w2));
  await (await page.$('#catp')).screenshot({ path: path.resolve(OUT, 'shot-cat-panel-390.png') });
  await page.keyboard.press('Escape'); await page.click('#btnCat');
  await page.setViewport({ width: 1280, height: 1000 });

  // 24) keskeny képernyő: az új panelek és a harang nem lógnak ki az oldalból
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 }); await sleep(300);
  await page.click('#btnTpl'); if (await page.$eval('#tpl', e => e.hidden)) await page.click('#btnTpl');
  await page.click('#tplNew'); await page.waitForSelector('#tpl .tpl-form'); await page.click('#btnSum'); await sleep(400);
  const wide = await page.evaluate(() => { const W = innerWidth + 1, bad = [...document.querySelectorAll('#tpl, #sum, .hud-right, #tplBody, .tpl-form, #sumText')].filter(e => e.getBoundingClientRect().right > W).map(e => e.id || e.className); return { bad, sw: document.documentElement.scrollWidth, iw: innerWidth }; });
  assert.deepStrictEqual(wide.bad, [], '390px: nincs kilógó elem: ' + JSON.stringify(wide)); assert(wide.sw <= wide.iw + 1, '390px: nincs oldalirányú görgetés: ' + JSON.stringify(wide));
  await (await page.$('#tpl')).screenshot({ path: path.resolve(OUT, 'shot-tpl-390.png') });
  await page.click('#tpl .tpl-form [data-tact=cancel]'); await page.click('#sumClose'); await page.click('#btnTpl');
  await page.setViewport({ width: 1280, height: 1000 });

  // 27) témák: választó, megjegyzett választás, a diagramok és az űrlapmezők is követik
  assert.strictEqual(await page.$eval('#themeSel', e => !e.hidden), true, 'több témánál látszik a téma-választó');
  const thIds = await page.$$eval('#themeSel option', os => os.map(o => o.value));
  assert(thIds[0] === 'hud' && thIds.includes('light'), 'a Sötét HUD az első, van világos téma: ' + thIds);
  assert.strictEqual(await page.evaluate(() => document.documentElement.dataset.theme), 'hud', 'alapból a Sötét HUD');
  const thProbe = () => page.evaluate(() => { const cs = e => getComputedStyle(e), h = document.querySelector('#dash svg rect[style], #dash svg circle[style], #dash svg line[style]'), f = document.querySelector('#fText');
    return { panel: cs(document.querySelector('.day ul')).backgroundColor, scheme: cs(document.documentElement).colorScheme, cyan: cs(document.documentElement).getPropertyValue('--cyan').trim(), heat: h ? [cs(h).fill, cs(h).stroke].join() : null, hm: (e => e ? cs(e).backgroundColor : null)(document.querySelector('.hm-c.l1, .hm-c.l2, .hm-c.l3, .hm-c.l4')), field: cs(f).backgroundColor, ink: cs(document.querySelector('.task .txt')).color }; });
  const thDark = await thProbe();
  await page.select('#themeSel', 'light'); await sleep(250);
  const thLight = await thProbe();
  assert.strictEqual(await page.evaluate(() => document.documentElement.dataset.theme), 'light'); assert.strictEqual(await page.evaluate(() => localStorage.getItem('feladatnaplo.theme')), 'light', 'a választás megmarad a böngészőben');
  assert(thDark.panel !== thLight.panel && thDark.cyan !== thLight.cyan && thDark.field !== thLight.field && thDark.ink !== thLight.ink, 'a felületek és a színek változnak: ' + JSON.stringify([thDark, thLight]));
  assert(/light/.test(thLight.scheme) && /dark/.test(thDark.scheme), 'a beépített elemek (naptár, görgetősáv) is a témához igazodnak');
  assert(thDark.heat, 'van JS-ből rajzolt SVG-elem, amit ellenőrizni lehet'); assert.notStrictEqual(thDark.heat, thLight.heat, 'a JS-ből rajzolt SVG is követi a témát: ' + thDark.heat + ' / ' + thLight.heat);
  if (thDark.hm) assert.notStrictEqual(thDark.hm, thLight.hm, 'a hőtérkép-sáv is követi a témát');
  await page.evaluate(() => scrollTo(0, 0)); await sleep(200);
  await page.screenshot({ path: path.resolve(OUT, 'shot-theme-light.png') });
  await (await page.$('.wrap')).screenshot({ path: path.resolve(OUT, 'shot-theme-light-full.png') });
  await page.reload(); await page.waitForSelector('#list .task'); await sleep(300);
  assert.strictEqual(await page.evaluate(() => [document.documentElement.dataset.theme, document.querySelector('#themeSel').value]).then(x => x.join()), 'light,light', 'újratöltés után is a világos téma');
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 }); await sleep(300);
  assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, '390px: a téma-választó nem okoz oldalirányú görgetést');
  await page.screenshot({ path: path.resolve(OUT, 'shot-theme-light-390.png') });
  await page.setViewport({ width: 1280, height: 1000 });
  await page.evaluate(() => localStorage.setItem('feladatnaplo.theme', 'nincs-ilyen')); await page.reload(); await page.waitForSelector('#list .task');
  assert.strictEqual(await page.evaluate(() => document.documentElement.dataset.theme), 'hud', 'ismeretlen téma helyett az alapértelmezett');
  await page.select('#themeSel', 'hud'); await sleep(150);
  assert.strictEqual(await page.evaluate(() => localStorage.getItem('feladatnaplo.theme')), 'hud');

  // 28) törlés a Tárolóból: ha a lemezre mentés nem sikerül, a törlés a következő indításkor sem vész el (tombstone-ok a helyi tükörben)
  {
    const ctx = await browser.createBrowserContext(), pg = await ctx.newPage();
    pg.on('dialog', d => d.accept()); await pg.evaluateOnNewDocument(MOCK); await pg.evaluateOnNewDocument(() => { window.__fail = false; });
    const H = 'id;datum;feladat;megbizo;hatarido;statusz;letrehozva;modositva;lezarva;tarolo;kategoria';
    const SEED = '﻿' + H + '\r\nt1;2026-11-09;"Normál";;;nyitott;2026-11-09T09:00:00;2026-11-09T09:00:00;;;\r\np1;;"Tárolós A";;;nyitott;2026-11-09T09:01:00;2026-11-09T09:01:00;;igen;\r\np2;;"Tárolós B";;;nyitott;2026-11-09T09:02:00;2026-11-09T09:02:00;;igen;\r\n';
    const conn = async () => { await pg.click('#pill'); await pg.waitForFunction(() => /ok|err|warn/.test(document.querySelector('#pill').className), { timeout: 4000 }); await sleep(500); };
    const park = () => pg.$$eval('.pkrow .txt', e => e.map(x => x.textContent.trim()));
    const snap = () => pg.evaluate(() => Object.fromEntries(window.__list().filter(n => n.endsWith('.csv')).map(n => [n, window.__text(n)])));
    const dropH = () => pg.evaluate(() => new Promise(r => { const q = indexedDB.deleteDatabase('feladatnaplo-mytask'); q.onsuccess = q.onerror = q.onblocked = () => r(); }));
    const failOn = () => pg.evaluate(async () => { const fh = await window.__root.getFileHandle('feladatnaplo.csv'); const P = Object.getPrototypeOf(fh); if (!P.__orig) { P.__orig = P.createWritable; P.createWritable = async function(){ if (window.__fail) { const e = new Error('locked'); e.name = 'NoModificationAllowedError'; throw e; } return P.__orig.call(this); }; } });
    const delP = async id => { await pg.evaluate(() => { if (document.querySelector('#parkToggle').textContent.includes('kinyit')) document.querySelector('#parkToggle').click(); }); await sleep(150);
      await pg.click(`.pkrow[data-id="${id}"] [data-act="edit"]`); await pg.waitForSelector('[data-act="del"]'); await pg.click('[data-act="del"]'); await sleep(900); };
    const nextDay = async files => { await dropH(); await pg.reload(); await pg.evaluate(f => { for (const [n, t] of Object.entries(f)) window.__put(n, t); }, files); await conn(); };
    await pg.goto(HTML); await pg.evaluate(x => window.__put('feladatnaplo.csv', x), SEED); await conn(); await failOn();
    assert.deepStrictEqual(await park(), ['Tárolós A', 'Tárolós B']);
    await delP('p1');                                                         // normál törlés: a lemezre is kikerül
    assert.strictEqual((await snap())['feladatnaplo.csv'].includes('Tárolós A'), false, 'sikeres mentés után a lemezről is eltűnik');
    assert.strictEqual(await pg.evaluate(() => [localStorage.getItem('feladatnaplo.v1.offline'), localStorage.getItem('feladatnaplo.v1.deleted')].join()), ',', 'sikeres mentés után nincs függő jelző');
    await pg.evaluate(() => { window.__fail = true; }); await delP('p2');     // a fájl zárolt: a mentés hibás
    assert.deepStrictEqual(await park(), [], 'a felületen eltűnt');
    let f2 = await snap(); assert(f2['feladatnaplo.csv'].includes('Tárolós B'), 'a lemezen még ott van (a mentés nem sikerült)');
    assert.strictEqual(await pg.evaluate(() => localStorage.getItem('feladatnaplo.v1.offline')), '1', 'függő mentés jelzése');
    assert(await pg.evaluate(() => localStorage.getItem('feladatnaplo.v1.deleted')), 'a törlés-jelzés is megmarad');
    await nextDay(f2);                                                       // „másnap": a böngészőt újraindítják, a fájl változatlan
    assert.deepStrictEqual(await park(), [], 'másnap sem támad fel a törölt Tárolós feladat');
    assert.strictEqual((await snap())['feladatnaplo.csv'].includes('Tárolós B'), false, 'az újrakapcsolódáskor a lemezről is kikerül');
    assert.strictEqual(await pg.evaluate(() => [localStorage.getItem('feladatnaplo.v1.offline'), localStorage.getItem('feladatnaplo.v1.deleted')].join()), ',', 'a sikeres mentés után a jelzők törlődnek');
    await ctx.close();
  }

  assert.deepStrictEqual(errors, [], 'nincs JS hiba: ' + errors.join(' | '));
  console.log('UI teszt rendben ✔');
  await browser.close();
})().catch(e => { console.error('HIBA:', e); process.exit(1); });
