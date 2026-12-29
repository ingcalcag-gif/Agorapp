/* Prova: i lavori di GitHub Actions e la consegna su Bunny (voci T-061 e T-065; controllo del 30/11/2026, difetti C-2
   e C-10; libro mastro, § 2.4, «Il codice» e «Le chiavi»: ogni chiave apre una sola porta; documento: docs/montaggio.md).

   1. Strumenti di GitHub fissati per impronta: in ogni lavoro, ogni «uses:» nomina uno degli strumenti dell'elenco
      chiuso, con l'impronta intera del commit (40 cifre) e la versione in commento. Un'etichetta («@v4», «@main»)
      si può spostare su codice diverso senza che il repository cambi; un'impronta no.
   2. Il fattorino dell'app (pubblica.yml): scritto e spento; tre segreti, uno per spazio, ciascuno in un passo solo e
      un passo ha un segreto solo; i segreti delle due app soltanto nei passi di main, quello delle prove soltanto in
      quello degli altri rami; nessun segreto a livello del lavoro; non conosce gli spazi di eventi, mappa e archivio.
      Gli altri lavori: prove.yml, porte.yml e limite.yml non hanno segreti; mappa.yml ha soltanto il suo.
   3. La consegna (strumenti/consegna-bunny.mjs) con un'archiviazione finta che risponde come quella di Bunny
      (nessuna rete): spazio vuoto e contrassegno; file a scadenza breve per ultimi; niente ricarichi inutili; file e
      cartelle tolti dal montaggio tolti anche dallo spazio; spazio di un altro (senza contrassegno o con un altro
      contrassegno) lasciato intatto; nelle prove le cartelle degli altri rami intatte; password sbagliata; elenco
      illeggibile; tempo massimo per ogni richiesta (un'archiviazione che non risponde, o una risposta che non finisce,
      si interrompe e si ritenta fino a tre volte; un solo inciampo non ferma la consegna); server fuori dall'Unione,
      recinti e nomi sbagliati rifiutati prima di ogni richiesta; mai la password nei messaggi; in tutta la prova
      nessuna cancellazione fuori dal recinto e mai quella della radice. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { RADICE, esito, eseguiDaSola } = require('./comune.js');

/* Elenco chiuso degli strumenti di GitHub ammessi nei lavori. Per aggiungerne o cambiarne uno: qui, con l'impronta
   letta alla fonte (git ls-remote --tags https://github.com/<strumento>), e nei file dei lavori. */
const STRUMENTI = ['actions/checkout', 'actions/setup-node', 'actions/setup-go', 'actions/upload-artifact'];
const CARTELLA = path.join(RADICE, '.github', 'workflows');

/* I passi di un lavoro, come testi: ogni passo comincia con «      - » (sei spazi). */
const passi = y => { const p = y.split(/\n(?= {6}- )/); return p.slice(1); };
const segretiDi = t => [...new Set(t.replace(/^\s*#.*$/gm, '').match(/secrets\.[A-Za-z_]+/g) || [])];

/* Un'archiviazione finta che risponde come quella di Bunny (documentazione letta il 10/12/2026): PUT 201, GET di un
   file, GET di una cartella con l'elenco (ObjectName, IsDirectory, Checksum), DELETE di un file o di una cartella con
   tutto ciò che contiene, 401 con la password sbagliata. Tiene il diario di ogni richiesta. */
function archiviazioneFinta(spazi) {
  const diario = [];
  const guasti = { elenco: false };
  async function richiesta(url, o) {
    const u = new URL(url), pezzi = u.pathname.split('/').map(decodeURIComponent);
    const spazio = spazi[pezzi[1]], p = pezzi.slice(2).join('/'), metodo = o.method || 'GET';
    diario.push({ metodo, spazio: pezzi[1], p, host: u.host, query: u.search });
    const risposta = (status, corpo = '') => ({ status, ok: status < 300, text: async () => String(corpo), json: async () => JSON.parse(corpo) });
    if (u.protocol !== 'https:' || !spazio || o.headers.AccessKey !== spazio.chiave) return risposta(401, '{"HttpCode":401,"Message":"Unauthorized"}');
    const f = spazio.file;
    if (metodo === 'PUT') {
      const corpo = Buffer.from(o.body);
      if (o.headers.Checksum && o.headers.Checksum !== crypto.createHash('sha256').update(corpo).digest('hex').toUpperCase()) return risposta(400);
      f.set(p, corpo); return risposta(201);
    }
    if (metodo === 'DELETE') {
      if (p === '') return risposta(400);
      if (p.endsWith('/')) { let n = 0; for (const k of [...f.keys()]) if (k.startsWith(p)) { f.delete(k); n++; } spazio.vuote = (spazio.vuote || []).filter(d => !d.startsWith(p)); return risposta(200); }
      return f.delete(p) ? risposta(200) : risposta(404);
    }
    if (p === '' || p.endsWith('/')) {
      if (guasti.elenco) return risposta(500);
      const nomi = new Map();
      for (const k of [...f.keys(), ...(spazio.vuote || [])]) if (k.startsWith(p) && k.length > p.length) {
        const resto = k.slice(p.length), i = resto.indexOf('/');
        if (i < 0) nomi.set(resto, { ObjectName: resto, IsDirectory: false, Path: '/' + pezzi[1] + '/' + p, Checksum: crypto.createHash('sha256').update(f.get(k)).digest('hex').toUpperCase() });
        else nomi.set(resto.slice(0, i), { ObjectName: resto.slice(0, i), IsDirectory: true, Path: '/' + pezzi[1] + '/' + p, Checksum: null });
      }
      if (p !== '' && !nomi.size) return risposta(404);
      return risposta(200, JSON.stringify([...nomi.values()]));
    }
    return f.has(p) ? risposta(200, f.get(p)) : risposta(404);
  }
  return { richiesta, diario, guasti };
}

async function prova() {
  const e = esito('Lavori di GitHub Actions e consegna su Bunny (impronte, un segreto per spazio, pulizia)');
  const err = x => e.errori.push(x);

  /* 1 */
  const lavori = fs.existsSync(CARTELLA) ? fs.readdirSync(CARTELLA).filter(x => /\.ya?ml$/.test(x)).sort() : [];
  if (lavori.join() !== 'limite.yml,mappa.yml,porte.yml,prove.yml,pubblica.yml') err('i lavori di GitHub Actions sono limite.yml, mappa.yml, porte.yml, prove.yml e pubblica.yml: un lavoro nuovo va aggiunto a questa prova (' + lavori.join(', ') + ')');
  if (fs.existsSync(path.join(RADICE, '.github', 'actions'))) err('.github/actions: gli strumenti scritti nel repository non sono previsti; aggiorna questa prova prima di aggiungerne');
  let usi = 0;
  const y = {};
  for (const f of lavori) {
    y[f] = fs.readFileSync(path.join(CARTELLA, f), 'utf8');
    y[f].split('\n').forEach((r, i) => {
      if (/^\s*#/.test(r) || !/(^|\s|-)uses\s*:/.test(r)) return;
      usi++;
      const m = r.match(/^\s*(?:- )?uses: ([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)@([0-9a-f]{40}) # v\d+\.\d+\.\d+$/);
      if (!m) { err(`.github/workflows/${f}, riga ${i + 1}: lo strumento va fissato per impronta, «uses: nome@<40 cifre del commit> # vX.Y.Z» (${r.trim()})`); return; }
      if (!STRUMENTI.includes(m[1])) err(`.github/workflows/${f}, riga ${i + 1}: ${m[1]} non è nell'elenco degli strumenti ammessi (prove/fattorino.js)`);
    });
    /* uno stesso strumento ha la stessa impronta in tutti i lavori */
  }
  const impronte = {};
  for (const f of lavori) for (const m of y[f].matchAll(/uses: ([\w.-]+\/[\w.-]+)@([0-9a-f]{40})/g)) (impronte[m[1]] = impronte[m[1]] || new Set()).add(m[2]);
  for (const [k, v] of Object.entries(impronte)) if (v.size > 1) err(`${k} ha impronte diverse nei lavori: una sola versione per tutti`);
  if (usi < 6) err('attesi almeno sei «uses:» nei lavori: la prova non li sta più leggendo');
  /* la prova riconosce davvero un'etichetta */
  for (const cattiva of ['      - uses: actions/checkout@v4', '      - uses: actions/checkout@main', '        uses: actions/upload-artifact@cf430e0 # v7.0.2', '      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1', '      - uses: docker://alpine:3']) {
    if (/^\s*(?:- )?uses: ([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)@([0-9a-f]{40}) # v\d+\.\d+\.\d+$/.test(cattiva)) err('la regola delle impronte accetta «' + cattiva.trim() + '»');
  }

  /* 2 */
  const pub = y['pubblica.yml'] || '';
  const ATTESI = { 'secrets.BUNNY_CHIAVE_PUBBLICA': 'pubblica', 'secrets.BUNNY_CHIAVE_REDAZIONE': 'redazione', 'secrets.BUNNY_CHIAVE_PROVE': 'prove' };
  if (segretiDi(pub).sort().join() !== Object.keys(ATTESI).sort().join()) err('pubblica.yml: i segreti sono tre, uno per spazio (' + segretiDi(pub).join(', ') + ')');
  const pp = passi(pub);
  const primaDeiPassi = pub.split(/\n {4}steps:\n/)[0];
  if (segretiDi(primaDeiPassi).length) err('pubblica.yml: nessun segreto a livello del lavoro, dove lo vedrebbero tutti i passi');
  for (const [s, quale] of Object.entries(ATTESI)) {
    const con = pp.filter(p => segretiDi(p).includes(s));
    if (con.length !== 1) { err(`pubblica.yml: ${s} deve stare in un passo solo (${con.length})`); continue; }
    const p = con[0];
    if (segretiDi(p).length !== 1) err(`pubblica.yml: il passo di ${s} riceve anche altri segreti`);
    const se = (p.match(/^\s+if: (.*)$/m) || [])[1] || '';
    if (!/steps\.stato\.outputs\.carica == 'si'/.test(se)) err(`pubblica.yml: il passo di ${s} deve partire soltanto a fattorino acceso`);
    if (quale === 'prove' ? !/env\.PRINCIPALE != 'true'/.test(se) : !/env\.PRINCIPALE == 'true'/.test(se)) err(`pubblica.yml: il passo di ${s} ${quale === 'prove' ? 'vale per i rami diversi da main' : 'vale soltanto per main'}`);
    const consegne = [...p.matchAll(/consegna-bunny\.mjs ([^\n]*)/g)].map(m => m[1]);
    if (consegne.length !== (quale === 'prove' ? 2 : 1)) err(`pubblica.yml: consegne attese nel passo di ${s}: ${quale === 'prove' ? 2 : 1}`);
    for (const c of consegne) {
      if (!c.includes('--contrassegno=' + quale + (quale === 'prove' ? ' ' : ''))) err(`pubblica.yml: la consegna di ${s} deve chiedere il contrassegno «${quale}»`);
      if (quale === 'prove' ? !/--prefisso="prove\/\$R\/(pubblica|redazione)\/"/.test(c) : /--prefisso/.test(c)) err(`pubblica.yml: recinto sbagliato nella consegna di ${s}`);
      if (quale !== 'prove' && !c.includes('--cartella=dist/' + quale + ' ')) err(`pubblica.yml: con ${s} si consegna soltanto dist/${quale}`);
    }
    if (!new RegExp('SPAZIO: \\$\\{\\{ vars\\.BUNNY_SPAZIO_' + quale.toUpperCase() + ' \\}\\}').test(p)) err(`pubblica.yml: il passo di ${s} usa lo spazio BUNNY_SPAZIO_${quale.toUpperCase()}`);
  }
  if (/EVENTI|RISERVAT|ARCHIVIO|SPAZIO_MAPPA|CHIAVE_MAPPA/.test(pub.replace(/^\s*#.*$/gm, ''))) err('pubblica.yml: il fattorino dell\'app non conosce gli spazi di eventi, mappa e archivio riservato');
  if (/curl[^\n]*AccessKey|-X (PUT|DELETE)/.test(pub)) err('pubblica.yml: caricamenti e cancellazioni passano soltanto dalla consegna (strumenti/consegna-bunny.mjs)');
  if (/secrets\./.test((pub.match(/\n {6}- name: Acceso\?[\s\S]*?(?=\n {6}- |\n {6}# )/) || [''])[0])) err('pubblica.yml: il passo «Acceso?» non riceve segreti');
  if (!/vars\.PUBBLICA_SU_BUNNY == 'si'/.test(pub)) err('pubblica.yml: il fattorino si accende soltanto con la variabile PUBBLICA_SU_BUNNY');
  if (!/npm run build/.test(pub) || !/git status --porcelain dist/.test(pub)) err('pubblica.yml: prima del caricamento servono montaggio, prove e uscite uguali al repository');
  if (pub.indexOf('git status --porcelain dist') > pub.indexOf('consegna-bunny.mjs --')) err('pubblica.yml: i controlli vengono prima della consegna');
  if (/netlify/i.test(pub.replace(/^\s*#.*$/gm, ''))) err('pubblica.yml: il fattorino non tocca Netlify');
  if (!/inputs\.versione/.test(pub)) err('pubblica.yml: manca il ripristino di una versione precedente');
  if (!/git merge-base --is-ancestor HEAD FETCH_HEAD/.test(pub) || !/if: env\.PRINCIPALE == 'true' && inputs\.versione != ''/.test(pub)) err('pubblica.yml: il ripristino sul sito vero deve controllare che la versione appartenga alla storia di main (controllo del 30/11/2026, difetto C-6)');
  if (!/^permissions:\n {2}contents: read$/m.test(pub)) err('pubblica.yml: il lavoro può soltanto leggere il repository');
  if (/pull_request/.test(pub.replace(/^\s*#.*$/gm, ''))) err('pubblica.yml: il fattorino non parte dalle richieste di unione');
  if (segretiDi(y['prove.yml'] || '').length) err('prove.yml: le prove non ricevono segreti');
  if (segretiDi(y['porte.yml'] || '').length) err('porte.yml: chi controlla le porte non riceve segreti');
  if (segretiDi(y['limite.yml'] || '').length) err('limite.yml: chi prova il limite delle segnalazioni non riceve segreti');
  if (segretiDi(y['mappa.yml'] || '').join() !== 'secrets.BUNNY_CHIAVE_MAPPA') err('mappa.yml: l\'unico segreto è la chiave dello spazio della mappa');
  for (const f of lavori) if (!/^permissions:\n {2}contents: read$/m.test(y[f])) err(f + ': permessi di sola lettura sul repository');

  /* 3 */
  const { consegna, argomenti, SERVER_AMMESSI, FILE_CONTRASSEGNO, TEMPO_MASSIMO, RITENTA_400 } = await import('../strumenti/consegna-bunny.mjs');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fattorino-'));
  const scriviCartella = (nome, file) => { const c = path.join(tmp, nome); fs.rmSync(c, { recursive: true, force: true }); for (const [f, t] of Object.entries(file)) { fs.mkdirSync(path.dirname(path.join(c, f)), { recursive: true }); fs.writeFileSync(path.join(c, f), t); } return c; };
  const APP = { 'index.html': '<!doctype html>uno', 'sw.js': '/* v1 */', 'app.js': 'a()', 'avvisi.json': '[]', 'emergenza.json': '{}', 'lib/mappa.js': 'm()', 'testi/it/note.html': 'n', '.well-known/tdmrep.json': '[]', 'vecchia/dentro/x.js': 'x', 'tolto.js': 't' };
  const CHIAVE = 'password-inventata-della-prova-0001', ALTRA = 'password-inventata-della-prova-0002';
  const spazi = { 'app-pubblica': { chiave: CHIAVE, file: new Map() }, 'spazio-eventi': { chiave: ALTRA, file: new Map([['indice.json', Buffer.from('{"eventi":1}')], ['quadranti/q1.json', Buffer.from('[]')]]) }, 'spazio-prove': { chiave: CHIAVE, file: new Map() } };
  const A = archiviazioneFinta(spazi);
  const messaggi = [];
  const base = s => 'https://storage.bunnycdn.com/' + s + '/';
  const fai = (o) => consegna(Object.assign({ richiesta: A.richiesta, scrivi: t => messaggi.push(t), attesa: 0, chiave: CHIAVE }, o));
  const fermato = async (che, o, atteso) => {
    const prima = JSON.stringify(Object.entries(spazi).map(([k, v]) => [k, [...v.file.entries()].map(([a, b]) => [a, b.toString()])])), n = A.diario.length;
    let m = null; try { await fai(o); } catch (x) { m = x.message; }
    if (m === null) err('consegna: non si ferma con ' + che);
    else if (atteso && !atteso.test(m)) err(`consegna: con ${che} il messaggio non dice che cosa non va («${m}»)`);
    if (m && (m.includes(CHIAVE) || m.includes(ALTRA))) err('consegna: la password compare in un messaggio (' + che + ')');
    const dopo = JSON.stringify(Object.entries(spazi).map(([k, v]) => [k, [...v.file.entries()].map(([a, b]) => [a, b.toString()])]));
    if (prima !== dopo) err('consegna: con ' + che + ' qualcosa è stato scritto o tolto');
    return A.diario.length - n;
  };
  try {
    /* spazio vuoto: contrassegno, tutti i file, i brevi per ultimi */
    let c = scriviCartella('pubblica', APP);
    let r = await fai({ cartella: c, base: base('app-pubblica'), contrassegno: 'pubblica' });
    const F = spazi['app-pubblica'].file;
    if (r.caricati !== Object.keys(APP).length || r.tolti !== 0) err('consegna: nel primo caricamento vanno tutti i file e non si toglie nulla');
    if ((F.get(FILE_CONTRASSEGNO) || '').toString() !== '{"spazio":"pubblica"}') err('consegna: in uno spazio vuoto scrive il contrassegno');
    for (const [f, t] of Object.entries(APP)) if ((F.get(f) || '').toString() !== t) err('consegna: ' + f + ' non è arrivato uguale');
    const ordine = A.diario.filter(d => d.metodo === 'PUT').map(d => d.p);
    const primoBreve = Math.min(...['index.html', 'sw.js', 'avvisi.json', 'emergenza.json'].map(f => ordine.indexOf(f)));
    if (ordine[0] !== FILE_CONTRASSEGNO || ordine.some((f, i) => i > primoBreve && !['index.html', 'sw.js', 'avvisi.json', 'emergenza.json'].includes(f))) err('consegna: prima il contrassegno, per ultimi i file a scadenza breve (' + ordine.join(' ') + ')');
    /* secondo giro uguale: nessun caricamento */
    let n = A.diario.length;
    r = await fai({ cartella: c, base: base('app-pubblica'), contrassegno: 'pubblica' });
    if (r.caricati !== 0 || r.uguali !== Object.keys(APP).length || r.tolti !== 0 || A.diario.slice(n).some(d => d.metodo !== 'GET')) err('consegna: senza cambiamenti non carica e non toglie nulla');
    /* un file cambiato, due tolti con la loro cartella: lo spazio torna uguale al montaggio */
    const APP2 = Object.assign({}, APP, { 'app.js': 'a2()' }); delete APP2['tolto.js']; delete APP2['vecchia/dentro/x.js'];
    spazi['app-pubblica'].vuote = [];
    c = scriviCartella('pubblica', APP2);
    r = await fai({ cartella: c, base: base('app-pubblica'), contrassegno: 'pubblica' });
    if (r.caricati !== 1 || r.tolti !== 2 || r.cartelleTolte !== 2) err(`consegna: un file cambiato e due tolti (caricati ${r.caricati}, tolti ${r.tolti}, cartelle ${r.cartelleTolte})`);
    if ([...F.keys()].sort().join() !== [...Object.keys(APP2), FILE_CONTRASSEGNO].sort().join()) err('consegna: dopo la pulizia lo spazio contiene il montaggio e il contrassegno, nient\'altro (' + [...F.keys()].sort().join(' ') + ')');
    if (F.get('app.js').toString() !== 'a2()') err('consegna: il file cambiato non è stato ricaricato');
    if (A.diario.findIndex(d => d.metodo === 'DELETE') < A.diario.map(d => d.metodo === 'PUT' && d.p === 'app.js').lastIndexOf(true)) err('consegna: si toglie dopo aver caricato');

    /* lo spazio di un altro: la password degli eventi nel cassetto dell'app. Nulla scritto, nulla tolto. */
    await fermato('lo spazio degli eventi (file senza contrassegno)', { cartella: c, base: base('spazio-eventi'), contrassegno: 'pubblica', chiave: ALTRA }, /non ha il contrassegno/);
    /* lo spazio della redazione scambiato con quello pubblico */
    await fermato('il contrassegno di un altro spazio', { cartella: c, base: base('app-pubblica'), contrassegno: 'redazione' }, /contrassegno dice «pubblica»/);
    F.set(FILE_CONTRASSEGNO, Buffer.from('non è json'));
    await fermato('un contrassegno illeggibile', { cartella: c, base: base('app-pubblica'), contrassegno: 'pubblica' }, /illeggibile/);
    F.set(FILE_CONTRASSEGNO, Buffer.from('{"spazio":"pubblica"}'));
    /* password sbagliata */
    await fermato('la password di un altro spazio', { cartella: c, base: base('app-pubblica'), contrassegno: 'pubblica', chiave: ALTRA }, /password rifiutata/);
    if (await fermato('nessuna password', { cartella: c, base: base('app-pubblica'), contrassegno: 'pubblica', chiave: '' }, /manca la password/) !== 0) err('consegna: senza password non parte nessuna richiesta');
    /* elenco illeggibile: nulla caricato, nulla tolto */
    scriviCartella('pubblica', Object.assign({}, APP2, { 'nuovo.js': 'n' })); A.guasti.elenco = true;
    await fermato('un elenco che Bunny non dà', { cartella: c, base: base('app-pubblica'), contrassegno: 'pubblica' }, /non risponde/);
    A.guasti.elenco = false; scriviCartella('pubblica', APP2);
    /* tempo massimo (11/12/2026): un'archiviazione che non risponde non tiene fermo il lavoro. Ogni richiesta porta il
       segnale che la interrompe; le archiviazioni finte qui sotto restano mute finché quel segnale non scatta. */
    const appesa = o => new Promise((ok, no) => { if (!o.signal) return; if (o.signal.aborted) return no(o.signal.reason); o.signal.addEventListener('abort', () => no(o.signal.reason)); });
    let tentativi = 0, senzaSegnale = 0, t0 = Date.now();
    const muta = (u, o) => { tentativi++; if (!o.signal) senzaSegnale++; return appesa(o); };
    if (await fermato('un\'archiviazione che non risponde', { cartella: c, base: base('app-pubblica'), contrassegno: 'pubblica', richiesta: muta, tempo: 40 }, /non risponde .*nessuna risposta entro 40 millisecondi/) !== 0) err('consegna: la prova del tempo massimo ha toccato l\'archiviazione finta');
    if (tentativi !== 3) err('consegna: una richiesta senza risposta si ritenta fino a tre volte (tentativi: ' + tentativi + ')');
    if (senzaSegnale) err('consegna: ogni richiesta deve portare il segnale del tempo massimo');
    if (Date.now() - t0 > 5000) err('consegna: con un tempo massimo di 40 millisecondi la consegna doveva fermarsi subito');
    /* la risposta comincia, ma il suo contenuto non arriva mai: vale lo stesso tempo massimo */
    tentativi = 0;
    const aMeta = async (u, o) => { tentativi++; return { status: 200, text: () => appesa(o), json: () => appesa(o) }; };
    await fermato('una risposta che non finisce', { cartella: c, base: base('app-pubblica'), contrassegno: 'pubblica', richiesta: aMeta, tempo: 40 }, /nessuna risposta entro 40 millisecondi/);
    if (tentativi !== 3) err('consegna: una risposta che non finisce si ritenta fino a tre volte (tentativi: ' + tentativi + ')');
    /* un file rifiutato da Bunny con un motivo (15/12/2026): il messaggio ripete il motivo, senza la password anche se
       Bunny la ripetesse, e senza caratteri di controllo */
    const rifiutaFile = async (u, o) => (o.method === 'PUT' && !String(u).endsWith('/spazio.json'))
      ? { status: 400, text: async () => JSON.stringify({ HttpCode: 400, Message: 'Motivo inventato\ncon la chiave ' + CHIAVE }) }
      : A.richiesta(u, o);
    const cMotivo = scriviCartella('motivo', Object.assign({}, APP2, { 'nuovo-rifiutato.js': 'r' }));
    await fermato('un file rifiutato con un motivo', { cartella: cMotivo, base: base('app-pubblica'), contrassegno: 'pubblica', richiesta: rifiutaFile }, /non si carica \(risposta 400: Motivo inventato con la chiave \*\*\*\)/);
    /* Bunny che rifiuta un file una volta con 400 e lo accetta al tentativo dopo (prima consegna del 15/12/2026): la
       consegna riesce; con un rifiuto che dura, si ferma dopo 1 + RITENTA_400 tentativi su quel file */
    const giaRifiutati = new Set(); let putRifiutati = 0;
    const unaVolta = async (u, o) => {
      if (o.method === 'PUT' && !String(u).endsWith('/spazio.json') && !giaRifiutati.has(String(u))) { giaRifiutati.add(String(u)); return { status: 400, text: async () => '{"HttpCode":400,"Message":"Unable to upload file:"}' }; }
      return A.richiesta(u, o);
    };
    const cUna = scriviCartella('una-volta', Object.assign({}, APP2, { 'nuovo-a.js': 'a', 'nuovo-b.js': 'b' }));
    r = await fai({ cartella: cUna, base: base('app-pubblica'), contrassegno: 'pubblica', richiesta: unaVolta });
    if (r.caricati !== 2 || r.ritentati !== 2) err('consegna: un file rifiutato una volta con 400 si ritenta e la consegna riesce: ' + JSON.stringify(r));
    const sempre = async (u, o) => { if (o.method === 'PUT' && String(u).endsWith('/nuovo-c.js')) { putRifiutati++; return { status: 400, text: async () => '{"HttpCode":400,"Message":"Unable to upload file:"}' }; } return A.richiesta(u, o); };
    await fermato('un file rifiutato sempre con 400', { cartella: scriviCartella('sempre', Object.assign({}, APP2, { 'nuovo-c.js': 'c' })), base: base('app-pubblica'), contrassegno: 'pubblica', richiesta: sempre }, /nuovo-c\.js non si carica \(risposta 400: Unable to upload file:\)/);
    if (putRifiutati !== 1 + RITENTA_400) err('consegna: un file rifiutato sempre si tenta ' + (1 + RITENTA_400) + ' volte, non ' + putRifiutati);
    await fai({ cartella: c, base: base('app-pubblica'), contrassegno: 'pubblica' });   // lo spazio torna com'era, per le prove che seguono
    /* un inciampo solo: la prima richiesta resta appesa, poi Bunny risponde, e la consegna riesce */
    let prima = true;
    const inciampa = (u, o) => { if (prima) { prima = false; return appesa(o); } return A.richiesta(u, o); };
    r = await fai({ cartella: c, base: base('app-pubblica'), contrassegno: 'pubblica', richiesta: inciampa, tempo: 40 });
    if (r.caricati !== 0 || r.uguali !== Object.keys(APP2).length || r.tolti !== 0) err('consegna: dopo una sola richiesta rimasta appesa la consegna doveva riuscire senza cambiare nulla: ' + JSON.stringify(r));
    for (const sbagliato of [0, -1, NaN, 'un minuto']) if (await fermato('un tempo massimo che non è un numero maggiore di zero', { cartella: c, base: base('app-pubblica'), contrassegno: 'pubblica', tempo: sbagliato }, /tempo massimo/) !== 0) err('consegna: con un tempo massimo sbagliato è partita una richiesta');
    if (TEMPO_MASSIMO !== 60000) err('consegna: il tempo massimo di una richiesta è un minuto (60000 millisecondi)');
    /* argomenti sbagliati: fermati prima di ogni richiesta */
    for (const [che, o] of [
      ['un recinto per l\'app pubblica', { cartella: c, base: base('app-pubblica'), contrassegno: 'pubblica', prefisso: 'prove/x/pubblica/' }],
      ['le prove senza recinto', { cartella: c, base: base('spazio-prove'), contrassegno: 'prove' }],
      ['un recinto che esce dalla cartella del ramo', { cartella: c, base: base('spazio-prove'), contrassegno: 'prove', prefisso: 'prove/../pubblica/' }],
      ['un recinto fuori da prove/', { cartella: c, base: base('spazio-prove'), contrassegno: 'prove', prefisso: 'eventi/x/pubblica/' }],
      ['un recinto che è tutta la cartella delle prove', { cartella: c, base: base('spazio-prove'), contrassegno: 'prove', prefisso: 'prove/' }],
      ['un contrassegno sconosciuto', { cartella: c, base: base('app-pubblica'), contrassegno: 'eventi' }],
      ['un indirizzo non cifrato', { cartella: c, base: 'http://storage.bunnycdn.com/app-pubblica/', contrassegno: 'pubblica' }],
      ['una cartella che non è un\'app', { cartella: scriviCartella('vuota', { 'a.txt': 'a' }), base: base('app-pubblica'), contrassegno: 'pubblica' }],
      ['una cartella che non c\'è', { cartella: path.join(tmp, 'manca'), base: base('app-pubblica'), contrassegno: 'pubblica' }],
      ['un file che si chiama come il contrassegno', { cartella: scriviCartella('doppio', Object.assign({ 'spazio.json': '{}' }, APP2)), base: base('app-pubblica'), contrassegno: 'pubblica' }],
    ]) if (await fermato(che, o) !== 0) err('consegna: con ' + che + ' è partita una richiesta');
    for (const [che, a] of [
      ['un server fuori dall\'Unione', ['--cartella=x', '--server=ny.storage.bunnycdn.com', '--spazio=app-pubblica', '--contrassegno=pubblica']],
      ['un server di Londra', ['--cartella=x', '--server=uk.storage.bunnycdn.com', '--spazio=app-pubblica', '--contrassegno=pubblica']],
      ['un server qualunque', ['--cartella=x', '--server=esempio.invalid', '--spazio=app-pubblica', '--contrassegno=pubblica']],
      ['un nome di spazio con una barra', ['--cartella=x', '--server=storage.bunnycdn.com', '--spazio=app/../eventi', '--contrassegno=pubblica']],
      ['la variabile del server vuota', ['--cartella=x', '--server=', '--spazio=app-pubblica', '--contrassegno=pubblica']],
      ['la password tra gli argomenti', ['--cartella=x', '--server=storage.bunnycdn.com', '--spazio=app-pubblica', '--contrassegno=pubblica', '--chiave=' + CHIAVE]],
    ]) { let m = null; try { argomenti(a); } catch (x) { m = x.message; } if (m === null) err('consegna: gli argomenti accettano ' + che); else if (m.includes(CHIAVE)) err('consegna: la password compare nel messaggio sugli argomenti'); }
    const buoni = argomenti(['--cartella=dist/pubblica', '--server=storage.bunnycdn.com', '--spazio=app-pubblica', '--contrassegno=pubblica']);
    if (buoni.base !== 'https://storage.bunnycdn.com/app-pubblica/' || buoni.prefisso !== '') err('consegna: argomenti giusti letti male');
    if (SERVER_AMMESSI.join() !== 'storage.bunnycdn.com,se.storage.bunnycdn.com') err('consegna: i server ammessi sono i due dell\'Unione europea (Francoforte e Stoccolma)');

    /* le prove: due rami nello stesso spazio, ognuno nel suo recinto */
    const P = spazi['spazio-prove'].file;
    const cr = scriviCartella('redazione', { 'index.html': 'r', 'sw.js': 's', 'red.js': 'r()' });
    await fai({ cartella: c, base: base('spazio-prove'), contrassegno: 'prove', prefisso: 'prove/ramo-a/pubblica/' });
    await fai({ cartella: cr, base: base('spazio-prove'), contrassegno: 'prove', prefisso: 'prove/ramo-a/redazione/' });
    await fai({ cartella: c, base: base('spazio-prove'), contrassegno: 'prove', prefisso: 'prove/ramo-b/pubblica/' });
    P.set('prove/ramo-a/pubblica/residuo.js', Buffer.from('z')); P.set('prove/ramo-a/pubblica/giu/residuo.js', Buffer.from('z'));
    const altri = () => JSON.stringify([...P.entries()].filter(([k]) => !k.startsWith('prove/ramo-a/pubblica/')).map(([k, v]) => [k, v.toString()]));
    const primaAltri = altri(); n = A.diario.length;
    r = await fai({ cartella: c, base: base('spazio-prove'), contrassegno: 'prove', prefisso: 'prove/ramo-a/pubblica/' });
    if (r.tolti !== 2 || r.cartelleTolte !== 1 || P.has('prove/ramo-a/pubblica/residuo.js')) err(`consegna: nelle prove toglie i file tolti dal ramo (tolti ${r.tolti}, cartelle ${r.cartelleTolte})`);
    if (altri() !== primaAltri) err('consegna: la pulizia di un ramo ha toccato la cartella di un altro ramo, dell\'altra app o la radice dello spazio delle prove');
    if (A.diario.slice(n).some(d => d.p !== FILE_CONTRASSEGNO && !d.p.startsWith('prove/ramo-a/pubblica/'))) err('consegna: nelle prove si guarda soltanto dentro il recinto del ramo');
    if ((P.get(FILE_CONTRASSEGNO) || '').toString() !== '{"spazio":"prove"}') err('consegna: lo spazio delle prove porta il contrassegno «prove»');
    await fermato('l\'app pubblica nello spazio delle prove', { cartella: c, base: base('spazio-prove'), contrassegno: 'pubblica' }, /contrassegno dice «prove»/);

    /* in tutta la prova */
    const D = A.diario.filter(d => d.metodo === 'DELETE');
    if (!D.length) err('la prova non ha visto nessuna cancellazione');
    if (D.some(d => d.p === '' || d.p === '/' || d.p === FILE_CONTRASSEGNO || d.p.includes('..') || /allowRootDelete/i.test(d.query) || d.spazio === 'spazio-eventi')) err('consegna: una cancellazione ha toccato la radice, il contrassegno o lo spazio di un altro');
    if (D.some(d => d.spazio === 'spazio-prove' && !/^prove\/ramo-a\/pubblica\/./.test(d.p))) err('consegna: una cancellazione nelle prove è uscita dal recinto');
    if (A.diario.some(d => d.host !== 'storage.bunnycdn.com')) err('consegna: una richiesta è andata a un altro server');
    if ([...spazi['spazio-eventi'].file.keys()].join() !== 'indice.json,quadranti/q1.json') err('consegna: lo spazio degli eventi è stato toccato');
    if (messaggi.join('\n').includes(CHIAVE)) err('consegna: la password compare nei messaggi');
    e.note.push(`${usi} strumenti di GitHub fissati per impronta in ${lavori.length} lavori; tre segreti, uno per spazio; consegna provata con ${A.diario.length} richieste a un'archiviazione finta (${D.length} cancellazioni, tutte nel recinto)`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return e;
}

module.exports = { prova };
eseguiDaSola(module, prova);
