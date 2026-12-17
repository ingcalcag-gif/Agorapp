/* Prova: il fattorino della mappa (voci T-019 e T-073 del piano di adeguamento; libro mastro, § 2.4, «La mappa» e
   «Le chiavi»; documento: mappa/LEGGIMI.md, «Il fattorino della mappa» e «Il foglio d'ordine»).

   1. Che cosa fare (mappa/strumenti/ordine.mjs): dal calendario l'Italia; a comando l'area chiesta, e si carica
      soltanto l'Italia; da un invio la sola prova di Torino senza caricare nulla, salvo quando l'invio ha cambiato il
      foglio d'ordine, sul ramo che il foglio nomina, e quel ramo non è main. Un foglio fuori forma è un errore; la
      cartella di tasselli per l'Italia è rifiutata. Il foglio che sta nel repository è in forma.
   2. Il lavoro (.github/workflows/mappa.yml): parte anche dal foglio d'ordine; la password dello spazio sta in un
      passo solo, quello del caricamento, che parte soltanto quando c'è da caricare; caricamenti soltanto con
      mappa/strumenti/carica-mappa.mjs; nessun valore di GitHub scritto dentro un comando.
   3. Il caricamento (mappa/strumenti/carica-mappa.mjs) con un'archiviazione e una zona finte, che rispondono come
      quelle di Bunny (nessuna rete): spazio vuoto e contrassegno; prima il file, poi la prova delle richieste a pezzi
      dall'indirizzo pubblico, per ultimo l'indice; un file già presente e uguale non si ricarica; uno con lo stesso
      nome e un contenuto diverso ferma tutto; zona che ignora le richieste a pezzi, o senza l'intestazione per l'app,
      o che dà un pezzo sbagliato: l'indice resta quello di prima; zona che dà ancora l'indice vecchio: lo dice, con la
      regola da mettere; una prova non prende il posto dell'Italia; spazio di un altro lasciato intatto; password
      sbagliata; rifiuto passeggero ritentato; cartella di tasselli, e il suo tetto; mai la password nei messaggi né
      verso l'indirizzo pubblico; server fuori dall'Unione e argomenti sbagliati rifiutati prima di ogni richiesta.
   4. L'invio vero del file (mandaFile), contro un piccolo server sul computer della prova: il file arriva intero, con
      la lunghezza dichiarata e non a blocchi; una richiesta senza risposta si interrompe allo scadere del tempo; un
      invio che resta fermo (il server non legge più) si interrompe presto; l'avanzamento dice a che punto è.
   5. Tutto il caricamento con richieste vere (fetch e mandaFile) verso lo stesso piccolo server, che fa da
      archiviazione e da zona: le risposte sono quelle vere di Node, a flusso. Con una zona che manda il file intero
      al posto del pezzo, la lettura si interrompe subito e l'indice non si tocca. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { RADICE, esito, eseguiDaSola } = require('./comune.js');

const sha = b => crypto.createHash('sha256').update(b).digest('hex').toUpperCase();
const NOME_ZONA = 'mappa.example', SERVER = 'storage.bunnycdn.com';

/* Un'archiviazione e una zona finte. L'archiviazione risponde come quella di Bunny (PUT 201, 400 se l'impronta non
   torna, elenco con ObjectName, IsDirectory, Length e Checksum, 401 con la password sbagliata); la zona serve gli
   stessi file all'indirizzo pubblico, a pezzi (206 con Content-Range) e con l'intestazione per le altre provenienze.
   «guasti» cambia il comportamento; «diario» tiene ogni richiesta. */
function bunnyFinto(spazio, chiave) {
  const file = new Map(), diario = [];
  const guasti = { senzaPezzi: false, senzaCors: false, pezzoSbagliato: false, indiceVecchio: null, file400: 0, piccoli400: 0 };
  const risposta = (status, corpo = '', intestazioni = {}) => {
    const b = Buffer.isBuffer(corpo) ? corpo : Buffer.from(String(corpo));
    return { status, ok: status < 300, headers: { get: n => intestazioni[String(n).toLowerCase()] || null }, text: async () => b.toString('utf8'), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) };
  };
  const scrivi = (p, corpo, impronta) => { if (impronta && impronta !== sha(corpo)) return 400; file.set(p, corpo); return 201; };
  async function richiesta(url, o = {}) {
    const u = new URL(url), metodo = o.method || 'GET', h = o.headers || {};
    if (u.host === NOME_ZONA) {
      const p = decodeURIComponent(u.pathname.slice(1));
      diario.push({ dove: 'zona', metodo, p, chiave: Object.keys(h).some(k => /accesskey/i.test(k)) || JSON.stringify(h).includes(chiave), pezzo: h.Range || '', provenienza: h.Origin || '' });
      if (u.protocol !== 'https:' || metodo !== 'GET') return risposta(405);
      let corpo = p === 'mappa.json' && guasti.indiceVecchio !== null ? Buffer.from(guasti.indiceVecchio) : file.get(p);
      if (!corpo) return risposta(404, 'Not Found');
      const cors = guasti.senzaCors ? {} : { 'access-control-allow-origin': '*' };
      const m = /^bytes=(\d+)-(\d+)$/.exec(h.Range || '');
      if (!m || guasti.senzaPezzi) return risposta(200, corpo, Object.assign({ 'cdn-cache': 'MISS' }, cors));
      const da = +m[1], a = Math.min(+m[2], corpo.length - 1);
      let pezzo = corpo.subarray(da, a + 1);
      if (guasti.pezzoSbagliato) { pezzo = Buffer.from(pezzo); pezzo[pezzo.length - 1] ^= 1; }
      return risposta(206, pezzo, Object.assign({ 'content-range': `bytes ${da}-${a}/${corpo.length}`, 'cdn-cache': 'MISS' }, cors));
    }
    const pezzi = u.pathname.split('/').map(decodeURIComponent), p = pezzi.slice(2).join('/');
    diario.push({ dove: 'spazio', metodo, p, host: u.host });
    if (u.protocol !== 'https:' || u.host !== SERVER || pezzi[1] !== spazio || h.AccessKey !== chiave) return risposta(401, '{"HttpCode":401,"Message":"Unauthorized"}');
    if (metodo === 'PUT') {
      if (guasti.piccoli400 > 0) { guasti.piccoli400--; return risposta(400, '{"HttpCode":400,"Message":"Unable to upload file: ' + chiave + '"}'); }
      return risposta(scrivi(p, Buffer.from(o.body), h.Checksum));
    }
    if (metodo === 'DELETE') { diario.push({ dove: 'spazio', metodo: 'CANCELLAZIONE', p }); return risposta(400); }
    if (p === '') {
      const nomi = new Map();
      for (const [k, v] of file) { const i = k.indexOf('/'); if (i < 0) nomi.set(k, { ObjectName: k, IsDirectory: false, Length: v.length, Checksum: sha(v) }); else nomi.set(k.slice(0, i), { ObjectName: k.slice(0, i), IsDirectory: true, Length: 0, Checksum: null }); }
      return risposta(200, JSON.stringify([...nomi.values()]));
    }
    return file.has(p) ? risposta(200, file.get(p)) : risposta(404);
  }
  /* l'invio del file unico: come mandaFile, ma dentro la prova */
  async function manda(url, o) {
    const u = new URL(url), pezzi = u.pathname.split('/').map(decodeURIComponent), p = pezzi.slice(2).join('/');
    diario.push({ dove: 'spazio', metodo: 'PUT-FILE', p, host: u.host });
    if (u.host !== SERVER || pezzi[1] !== spazio || o.headers.AccessKey !== chiave) return { status: 401, corpo: '{"HttpCode":401,"Message":"Unauthorized"}' };
    if (guasti.file400 > 0) { guasti.file400--; return { status: 400, corpo: '{"HttpCode":400,"Message":"Unable to upload file:"}' }; }
    return { status: scrivi(p, fs.readFileSync(o.file), o.headers.Checksum), corpo: '' };
  }
  return { richiesta, manda, file, diario, guasti };
}

async function prova() {
  const e = esito('Fattorino della mappa (foglio d\'ordine, caricamento, prova delle richieste a pezzi)');
  const err = x => e.errori.push(x);

  /* 1 */
  const { decidi, leggiOrdine, AREE } = await import('../mappa/strumenti/ordine.mjs');
  const O = { ramo: 'ade-99-prova', area: 'italia', cartella: false, numero: 3 };
  const uguale = (che, avuto, atteso) => { for (const k of Object.keys(atteso)) if (avuto[k] !== atteso[k]) err(`ordine, ${che}: ${k} = ${avuto[k]}, atteso ${atteso[k]}`); };
  uguale('calendario acceso', decidi({ evento: 'schedule', ramo: 'main', acceso: true }), { area: 'italia', cartella: false, carica: true });
  uguale('calendario spento', decidi({ evento: 'schedule', ramo: 'main', acceso: false }), { area: 'italia', carica: false });
  uguale('comando, Italia', decidi({ evento: 'workflow_dispatch', ramo: 'main', acceso: true, ingressi: { area: 'italia', cartella: 'false' } }), { area: 'italia', cartella: false, carica: true });
  uguale('comando, Torino: non si carica', decidi({ evento: 'workflow_dispatch', ramo: 'main', acceso: true, ingressi: { area: 'torino', cartella: 'true' } }), { area: 'torino', cartella: true, carica: false });
  uguale('invio con il foglio cambiato, sul suo ramo', decidi({ evento: 'push', ramo: 'ade-99-prova', acceso: true, ordine: O, cambiato: true }), { area: 'italia', cartella: false, carica: true });
  uguale('invio con il foglio cambiato, fattorino spento', decidi({ evento: 'push', ramo: 'ade-99-prova', acceso: false, ordine: O, cambiato: true }), { area: 'italia', carica: false });
  const SOLO_PROVA = { area: 'torino', cartella: true, carica: false };
  uguale('invio senza cambiare il foglio', decidi({ evento: 'push', ramo: 'ade-99-prova', acceso: true, ordine: O, cambiato: false }), SOLO_PROVA);
  uguale('invio su un altro ramo (l\'unione non ripete l\'ordine)', decidi({ evento: 'push', ramo: 'adeguamento', acceso: true, ordine: O, cambiato: true }), SOLO_PROVA);
  uguale('invio su main', decidi({ evento: 'push', ramo: 'main', acceso: true, ordine: Object.assign({}, O, { ramo: 'main' }), cambiato: true }), SOLO_PROVA);
  uguale('foglio con numero 0', decidi({ evento: 'push', ramo: 'ade-99-prova', acceso: true, ordine: Object.assign({}, O, { numero: 0 }), cambiato: true }), SOLO_PROVA);
  uguale('invio senza foglio', decidi({ evento: 'push', ramo: 'ade-99-prova', acceso: true, ordine: null, cambiato: false }), SOLO_PROVA);
  for (const [che, f] of [['comando: cartella per l\'Italia', () => decidi({ evento: 'workflow_dispatch', acceso: true, ingressi: { area: 'italia', cartella: 'true' } })], ['evento sconosciuto', () => decidi({ evento: 'pull_request' })]]) {
    let fermato = false; try { f(); } catch (x) { fermato = true; } if (!fermato) err('ordine: non si ferma con ' + che);
  }
  for (const [che, t] of [['testo che non è JSON', '{'], ['un elenco', '[]'], ['area sconosciuta', '{"ramo":"a","area":"europa","cartella":false,"numero":1}'], ['ramo fuori forma', '{"ramo":"../x","area":"torino","cartella":false,"numero":1}'],
    ['cartella che non è sì o no', '{"ramo":"a","area":"torino","cartella":"si","numero":1}'], ['numero mancante', '{"ramo":"a","area":"torino","cartella":false}'], ['cartella per l\'Italia', '{"ramo":"a","area":"italia","cartella":true,"numero":1}'],
    ['voce sconosciuta', '{"ramo":"a","area":"torino","cartella":false,"numero":1,"carica":true}']]) {
    let fermato = false; try { leggiOrdine(t); } catch (x) { fermato = true; } if (!fermato) err('foglio d\'ordine: accettato con ' + che);
  }
  if (AREE.join() !== 'italia,torino') err('ordine: le aree sono italia e torino');
  let foglio = null;
  try { foglio = leggiOrdine(fs.readFileSync(path.join(RADICE, 'mappa', 'ordine.json'), 'utf8')); } catch (x) { err('mappa/ordine.json: ' + x.message); }
  if (foglio && foglio.ramo === 'main') err('mappa/ordine.json: il foglio d\'ordine non nomina mai main');

  /* 2 */
  const y = fs.readFileSync(path.join(RADICE, '.github', 'workflows', 'mappa.yml'), 'utf8'), senzaCommenti = y.replace(/^\s*#.*$/gm, '');
  const passi = y.split(/\n(?= {6}- )/).slice(1);
  if (!/paths: \[[^\]]*'mappa\/ordine\.json'[^\]]*\]/.test(y)) err('mappa.yml: il lavoro deve partire anche quando cambia il foglio d\'ordine');
  for (const p of ['.github/workflows/mappa.yml', 'mappa/strumenti/**', 'mappa/aree/**']) if (!y.includes(`'${p}'`)) err('mappa.yml: tra i percorsi manca ' + p);
  if (!/timeout-minutes: \d+/.test(y)) err('mappa.yml: il lavoro deve avere un tempo massimo');
  const conChiave = passi.filter(p => /secrets\./.test(p.replace(/^\s*#.*$/gm, '')));
  if (conChiave.length !== 1) err('mappa.yml: la password dello spazio sta in un passo solo (' + conChiave.length + ')');
  else {
    const p = conChiave[0];
    if (!/^\s+if: env\.CARICA == 'true'$/m.test(p)) err('mappa.yml: il passo del caricamento parte soltanto quando c\'è da caricare (env.CARICA)');
    if (!/BUNNY_CHIAVE: \$\{\{ secrets\.BUNNY_CHIAVE_MAPPA \}\}/.test(p) || !/SPAZIO: \$\{\{ vars\.BUNNY_SPAZIO_MAPPA \}\}/.test(p) || !/SERVER: \$\{\{ vars\.BUNNY_SERVER_SPAZIO \}\}/.test(p)) err('mappa.yml: il passo del caricamento riceve la chiave, lo spazio e il server della mappa');
    if (!/node mappa\/strumenti\/carica-mappa\.mjs [^\n]*--pubblico="\$PUBBLICO"/.test(p)) err('mappa.yml: il caricamento passa da mappa/strumenti/carica-mappa.mjs, con l\'indirizzo pubblico per la prova delle richieste a pezzi');
  }
  if (/secrets\./.test(senzaCommenti.split(/\n {4}steps:\n/)[0])) err('mappa.yml: nessun segreto a livello del lavoro');
  if (/curl[^\n]*AccessKey|-X (PUT|DELETE)|--data-binary/.test(senzaCommenti)) err('mappa.yml: caricamenti e cancellazioni passano soltanto da mappa/strumenti/carica-mappa.mjs');
  if (!/vars\.MAPPA_CARICA_SU_BUNNY == 'si'/.test(y)) err('mappa.yml: il fattorino della mappa si accende soltanto con la variabile MAPPA_CARICA_SU_BUNNY');
  if (!/node mappa\/strumenti\/ordine\.mjs/.test(y) || !/git diff --quiet "\$PRIMA" HEAD -- mappa\/ordine\.json/.test(y)) err('mappa.yml: che cosa fare lo decide mappa/strumenti/ordine.mjs, guardando se l\'invio ha cambiato il foglio d\'ordine');
  /* un valore di GitHub scritto dentro un comando potrebbe eseguire ciò che contiene: nei comandi entrano come variabili */
  let dentro = false, rientro = 0;
  y.split('\n').forEach((r, i) => {
    const m = r.match(/^(\s*)(?:- )?run: \|/);
    if (m) { dentro = true; rientro = m[1].length; return; }
    if (dentro && r.trim() && r.match(/^\s*/)[0].length <= rientro) dentro = false;
    if (dentro && /\$\{\{/.test(r)) err(`mappa.yml, riga ${i + 1}: un valore di GitHub scritto dentro un comando; va passato come variabile d'ambiente`);
  });
  if (/pull_request/.test(senzaCommenti)) err('mappa.yml: il fattorino della mappa non parte dalle richieste di unione');

  /* 3 */
  const M = await import('../mappa/strumenti/carica-mappa.mjs');
  const { caricaMappa, argomenti, mandaFile, improntaFile, CONTRASSEGNO, PEZZO, TENTATIVI_FILE } = M;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mappa-'));
  const CHIAVE = 'password-inventata-della-mappa-0001', SPAZIO = 'spazio-mappa';
  /* un file di mappa inventato: l'inizio di un file PMTiles e poi byte a caso */
  const fabbrica = (versione, lungo, seme) => {
    const d = path.join(tmp, versione + '-' + seme); fs.mkdirSync(d, { recursive: true });
    const corpo = Buffer.concat([Buffer.from('PMTiles\u0003', 'latin1'), crypto.createHash('sha512').update(seme).digest(), crypto.randomBytes(lungo)]);
    fs.writeFileSync(path.join(d, versione + '.pmtiles'), corpo);
    const indice = JSON.stringify({ versione, file: versione + '.pmtiles', tasselli: versione + '/', zoom_max: 15, riquadro: [7.5, 44.95, 7.85, 45.2], dati: 'dati inventati' }, null, 2) + '\n';
    fs.writeFileSync(path.join(d, 'mappa.json'), indice);
    return { d, file: path.join(d, versione + '.pmtiles'), indice: path.join(d, 'mappa.json'), corpo, testo: indice, nome: versione + '.pmtiles' };
  };
  const messaggi = [];
  const base = 'https://' + SERVER + '/' + SPAZIO + '/', pubblico = 'https://' + NOME_ZONA + '/';
  const fai = (B, m, extra = {}) => caricaMappa(Object.assign({ file: m.file, indice: m.indice, base, pubblico, chiave: CHIAVE, richiesta: B.richiesta, manda: B.manda, scrivi: t => messaggi.push(t), segui: t => messaggi.push(t), attesa: 0 }, extra));
  const fermato = async (che, B, m, atteso, extra) => {
    let t = null; try { await fai(B, m, extra); } catch (x) { t = x.message; }
    if (t === null) err('caricamento: non si ferma con ' + che);
    else if (atteso && !atteso.test(t)) err(`caricamento: con ${che} il messaggio non dice che cosa non va («${t}»)`);
    if (t && t.includes(CHIAVE)) err('caricamento: la password compare in un messaggio (' + che + ')');
    return t;
  };

  /* spazio vuoto: contrassegno, file, pezzi, indice per ultimo */
  const torino = fabbrica('prova-torino-20261215', 3 * PEZZO + 1234, 'uno');
  let B = bunnyFinto(SPAZIO, CHIAVE);
  let r = await fai(B, torino);
  if (!B.file.has('spazio.json') || JSON.parse(B.file.get('spazio.json')).spazio !== CONTRASSEGNO) err('caricamento: in uno spazio vuoto va scritto il contrassegno «mappa»');
  if (!B.file.has(torino.nome) || !B.file.get(torino.nome).equals(torino.corpo)) err('caricamento: il file della mappa non è arrivato uguale');
  if (!B.file.has('mappa.json') || B.file.get('mappa.json').toString() !== torino.testo) err('caricamento: l\'indice non è arrivato uguale');
  if (!r.caricato || r.versione !== 'prova-torino-20261215' || r.pezzi.length !== 3) err('caricamento: esito inatteso (' + JSON.stringify(r) + ')');
  const ordine = B.diario.map(x => x.dove + ' ' + x.metodo + ' ' + x.p);
  const iFile = ordine.indexOf('spazio PUT-FILE ' + torino.nome), iPezzi = ordine.findIndex(x => x === 'zona GET ' + torino.nome), iIndice = ordine.indexOf('spazio PUT mappa.json'), iRiletto = ordine.lastIndexOf('zona GET mappa.json');
  if (!(iFile >= 0 && iFile < iPezzi && iPezzi < iIndice && iIndice < iRiletto)) err('caricamento: l\'ordine è file, prova delle richieste a pezzi, indice, rilettura dell\'indice (' + [iFile, iPezzi, iIndice, iRiletto].join(', ') + ')');
  const pezzi = B.diario.filter(x => x.dove === 'zona' && x.p === torino.nome).map(x => x.pezzo);
  const L = torino.corpo.length;
  if (pezzi.join() !== [`bytes=0-${PEZZO - 1}`, `bytes=${Math.floor(L / 2 / PEZZO) * PEZZO}-${Math.floor(L / 2 / PEZZO) * PEZZO + PEZZO - 1}`, `bytes=${L - PEZZO}-${L - 1}`].join()) err('caricamento: i pezzi chiesti sono inizio, metà e fine (' + pezzi.join(' · ') + ')');
  if (B.diario.some(x => x.dove === 'zona' && (x.chiave || !x.provenienza))) err('caricamento: all\'indirizzo pubblico non va mai la password, e la richiesta dichiara la provenienza dell\'app');
  if (B.diario.some(x => x.dove === 'spazio' && x.host !== SERVER)) err('caricamento: la password è andata a un server diverso dall\'archiviazione');
  if (await improntaFile(torino.file) !== sha(torino.corpo)) err('caricamento: l\'impronta letta a flusso non è quella del file');

  /* di nuovo lo stesso file: non si ricarica */
  let n = B.diario.length;
  r = await fai(B, torino);
  if (r.caricato || B.diario.slice(n).some(x => x.metodo === 'PUT-FILE')) err('caricamento: un file già presente e uguale non si ricarica');
  /* stesso nome, contenuto diverso: fermo, nulla cambia */
  const torinoDiverso = fabbrica('prova-torino-20261215', 3 * PEZZO + 1234, 'due');
  n = B.diario.length;
  await fermato('un file con lo stesso nome e un contenuto diverso', B, torinoDiverso, /non si sovrascrive mai/);
  if (B.diario.slice(n).some(x => /^PUT/.test(x.metodo)) || !B.file.get(torino.nome).equals(torino.corpo)) err('caricamento: con lo stesso nome e un contenuto diverso non si scrive nulla');

  /* la zona non dà i pezzi, o li dà sbagliati, o senza l'intestazione per l'app: l'indice resta quello di prima */
  const torino2 = fabbrica('prova-torino-20261216', 2 * PEZZO + 77, 'tre');
  for (const [che, guasto, atteso] of [['una zona che ignora le richieste a pezzi', 'senzaPezzi', /file intero \(200\)/], ['una zona che dà un pezzo sbagliato', 'pezzoSbagliato', /non è quello del file caricato/], ['una zona senza l\'intestazione per l\'app', 'senzaCors', /Access-Control-Allow-Origin/]]) {
    B.guasti[guasto] = true;
    const t = await fermato(che, B, torino2, atteso);
    B.guasti[guasto] = false;
    if (t && !/L'indice non è stato toccato/.test(t)) err('caricamento: con ' + che + ' il messaggio dice che l\'indice non è stato toccato');
    if (B.file.get('mappa.json').toString() !== torino.testo) err('caricamento: con ' + che + ' l\'indice deve restare quello di prima');
  }
  /* la zona dà ancora l'indice vecchio: lo dice, con la regola da mettere */
  B.guasti.indiceVecchio = torino.testo;
  await fermato('una zona che tiene in memoria l\'indice vecchio', B, torino2, /Override Cache Time.*Purge Cache/);
  B.guasti.indiceVecchio = null;
  r = await fai(B, torino2);
  /* il file era già arrivato al giro di prima: non si ricarica; la versione vecchia resta nello spazio */
  if (r.caricato || B.file.get('mappa.json').toString() !== torino2.testo || !B.file.has(torino.nome) || !B.file.has(torino2.nome)) err('caricamento: la versione nuova prende il posto nell\'indice e la vecchia resta nello spazio');

  /* l'Italia, con un rifiuto passeggero; poi una prova non prende più il suo posto */
  const italia = fabbrica('mappa-20261216', 5 * PEZZO, 'quattro');
  B.guasti.file400 = TENTATIVI_FILE - 1;
  r = await fai(B, italia);
  if (r.versionePrima !== 'prova-torino-20261216') err('caricamento: l\'esito dice quale versione c\'era prima (' + r.versionePrima + ')');
  if (!messaggi.some(m => m.startsWith(italia.nome + ' caricato:') && m.includes('al tentativo n. ' + TENTATIVI_FILE + ' (prima: risposta 400'))) err('caricamento: il messaggio dice dopo quanti tentativi e perché i primi non sono riusciti');
  if (!r.caricato || r.tentativi !== TENTATIVI_FILE || B.file.get('mappa.json').toString() !== italia.testo) err('caricamento: un rifiuto passeggero del file si ritenta (' + JSON.stringify(r) + ')');
  n = B.diario.length;
  await fermato('una mappa di prova quando c\'è già l\'Italia', B, fabbrica('prova-torino-20261217', 2 * PEZZO, 'cinque'), /non prende il suo posto/);
  if (B.diario.slice(n).some(x => /^PUT/.test(x.metodo))) err('caricamento: una prova rifiutata non scrive nulla');
  B.guasti.file400 = TENTATIVI_FILE;
  await fermato('un file rifiutato a ogni tentativo', B, fabbrica('mappa-20261217', 2 * PEZZO, 'sei'), /non si carica dopo/);
  B.guasti.file400 = 0;
  if (B.file.get('mappa.json').toString() !== italia.testo) err('caricamento: dopo un caricamento non riuscito l\'indice è quello di prima');

  /* cartella di tasselli */
  B = bunnyFinto(SPAZIO, CHIAVE);
  const conCartella = fabbrica('prova-torino-20261218', 2 * PEZZO, 'sette'), dc = path.join(conCartella.d, 'prova-torino-20261218');
  for (const t of ['0/0/0.pbf', '15/17070/11740.pbf', '15/17070/11741.pbf', '15/17071/11740.pbf', '9/266/183.pbf']) { fs.mkdirSync(path.dirname(path.join(dc, t)), { recursive: true }); fs.writeFileSync(path.join(dc, t), crypto.randomBytes(200)); }
  B.guasti.piccoli400 = 2;
  r = await fai(B, conCartella, { cartella: dc });
  if (r.tasselli !== 5 || [...B.file.keys()].filter(k => k.startsWith('prova-torino-20261218/')).length !== 5) err('caricamento: i tasselli della cartella arrivano tutti (' + r.tasselli + ')');
  if (!B.diario.some(x => x.dove === 'zona' && /^prova-torino-20261218\/\d+\/\d+\/\d+\.pbf$/.test(x.p))) err('caricamento: con la cartella si prova anche un tassello dall\'indirizzo pubblico');
  await fermato('una cartella oltre il tetto', bunnyFinto(SPAZIO, CHIAVE), conCartella, /non si carica/, { cartella: dc, massimoTasselli: 4 });
  fs.writeFileSync(path.join(dc, 'estraneo.txt'), 'x');
  await fermato('una cartella con un file che non è un tassello', bunnyFinto(SPAZIO, CHIAVE), conCartella, /non sono tasselli/, { cartella: dc });

  /* spazio di un altro, password sbagliata, file che non è una mappa, indice di un altro file */
  B = bunnyFinto(SPAZIO, CHIAVE); B.file.set('indice.json', Buffer.from('{"eventi":1}'));
  await fermato('uno spazio con dei file e senza contrassegno', B, torino, /non ha il contrassegno della mappa/);
  B = bunnyFinto(SPAZIO, CHIAVE); B.file.set('spazio.json', Buffer.from('{"spazio":"prove"}'));
  await fermato('lo spazio di un altro', B, torino, /non è quello della mappa/);
  if (B.diario.some(x => /^PUT/.test(x.metodo))) err('caricamento: nello spazio di un altro non si scrive nulla');
  B = bunnyFinto(SPAZIO, CHIAVE);
  await fermato('la password sbagliata', B, torino, /password rifiutata/, { chiave: 'un-altra-password-inventata' });
  await fermato('nessuna password', B, torino, /manca la password/, { chiave: '' });
  const finta = path.join(tmp, 'finta-1.pmtiles'); fs.writeFileSync(finta, Buffer.alloc(4000, 65));
  await fermato('un file che non è una mappa', B, { file: finta, indice: torino.indice }, /non è un file PMTiles/);
  await fermato('l\'indice di un altro file', B, { file: torino2.file, indice: torino.indice }, /non è quello di questo file/);
  await fermato('l\'archiviazione come indirizzo pubblico', B, torino, /indirizzo pubblico/, { pubblico: 'https://' + SERVER + '/' });
  if (B.diario.some(x => /^PUT/.test(x.metodo) || x.metodo === 'CANCELLAZIONE')) err('caricamento: un caricamento rifiutato in partenza non scrive nulla');
  if (messaggi.some(m => m.includes(CHIAVE))) err('caricamento: la password compare in un messaggio');

  for (const [che, a] of [['un server fuori dall\'Unione', ['--file=a.pmtiles', '--indice=mappa.json', '--server=uk.storage.bunnycdn.com', '--spazio=spazio-mappa', '--pubblico=https://mappa.example']],
    ['un indirizzo pubblico con un percorso', ['--file=a.pmtiles', '--indice=mappa.json', '--server=' + SERVER, '--spazio=spazio-mappa', '--pubblico=https://mappa.example/prova/']],
    ['un indirizzo pubblico senza https', ['--file=a.pmtiles', '--indice=mappa.json', '--server=' + SERVER, '--spazio=spazio-mappa', '--pubblico=http://mappa.example']],
    ['uno spazio fuori forma', ['--file=a.pmtiles', '--indice=mappa.json', '--server=' + SERVER, '--spazio=Spazio Mappa', '--pubblico=https://mappa.example']],
    ['un argomento sconosciuto', ['--file=a.pmtiles', '--indice=mappa.json', '--server=' + SERVER, '--spazio=spazio-mappa', '--pubblico=https://mappa.example', '--chiave=x']],
    ['un argomento mancante', ['--file=a.pmtiles', '--server=' + SERVER, '--spazio=spazio-mappa', '--pubblico=https://mappa.example']]]) {
    let fermo = false; try { argomenti(a); } catch (x) { fermo = true; } if (!fermo) err('caricamento: gli argomenti passano con ' + che);
  }
  const buoni = argomenti(['--file=a.pmtiles', '--indice=mappa.json', '--server=' + SERVER, '--spazio=spazio-mappa', '--pubblico=https://mappa.example']);
  if (buoni.base !== base || buoni.pubblico !== pubblico) err('caricamento: argomenti letti male (' + JSON.stringify(buoni) + ')');

  /* 4 */
  const grande = path.join(tmp, 'grande.bin'), dati = crypto.randomBytes(3 * 1024 * 1024 + 5); fs.writeFileSync(grande, dati);
  let visto = null;
  /* per il punto 5: lo stesso server fa da archiviazione (/vera/<spazio>/…, con la password) e da zona (/zona/…) */
  const veri = new Map(), vera = { intero: false, letti: 0, chiaveAllaZona: false };
  const server = http.createServer((q, s) => {
    if (q.url === '/muto') return;   /* non legge e non risponde mai */
    if (q.url === '/lento') {   /* legge piano: l'invio dura un poco, e l'avanzamento si vede */
      q.on('data', () => { q.pause(); setTimeout(() => q.resume(), 2); });
      q.on('end', () => { s.statusCode = 201; s.end('{"HttpCode":201,"Message":"File uploaded."}'); });
      return;
    }
    if (q.url.startsWith('/zona/')) {
      if (q.headers.accesskey) vera.chiaveAllaZona = true;
      const corpo = veri.get(decodeURIComponent(q.url.slice(6)));
      if (!corpo) { s.statusCode = 404; return s.end('Not Found'); }
      s.setHeader('Access-Control-Allow-Origin', '*');
      const m = /^bytes=(\d+)-(\d+)$/.exec(q.headers.range || '');
      if (!m || vera.intero) {
        /* il file intero, a blocchi di 256 KB con una piccola pausa: si conta quanto ne parte prima che chi legge chiuda */
        s.statusCode = 200; s.setHeader('Content-Length', corpo.length);
        let da = 0, chiuso = false; vera.letti = 0;
        s.on('close', () => { chiuso = true; });
        const avanti = () => { if (chiuso || da >= corpo.length) { if (!chiuso) s.end(); return; } const blocco = corpo.subarray(da, da + 262144); da += blocco.length; vera.letti = da; s.write(blocco); setTimeout(avanti, 5); };
        return avanti();
      }
      const da = +m[1], a = Math.min(+m[2], corpo.length - 1);
      s.statusCode = 206; s.setHeader('Content-Range', `bytes ${da}-${a}/${corpo.length}`);
      return s.end(corpo.subarray(da, a + 1));
    }
    if (q.url.startsWith('/vera/')) {
      const k = decodeURIComponent(q.url.slice('/vera/spazio-mappa/'.length)), pezzi = [];
      if (!q.url.startsWith('/vera/spazio-mappa/') || q.headers.accesskey !== 'password-inventata-della-mappa-0001') { s.statusCode = 401; q.resume(); return s.end('{"HttpCode":401,"Message":"Unauthorized"}'); }
      q.on('data', d => pezzi.push(d));
      q.on('end', () => {
        if (q.method === 'PUT') { const corpo = Buffer.concat(pezzi); if (q.headers.checksum && q.headers.checksum !== sha(corpo)) { s.statusCode = 400; return s.end('{"HttpCode":400,"Message":"Checksum"}'); } veri.set(k, corpo); s.statusCode = 201; return s.end('{"HttpCode":201,"Message":"File uploaded."}'); }
        if (k === '') { s.statusCode = 200; return s.end(JSON.stringify([...veri].filter(([n]) => !n.includes('/')).map(([n, v]) => ({ ObjectName: n, IsDirectory: false, Length: v.length, Checksum: sha(v) })))); }
        if (!veri.has(k)) { s.statusCode = 404; return s.end('{"HttpCode":404,"Message":"Object Not Found"}'); }
        s.statusCode = 200; s.end(veri.get(k));
      });
      return;
    }
    const h = crypto.createHash('sha256'); let lungo = 0;
    q.on('data', d => { h.update(d); lungo += d.length; });
    q.on('end', () => { visto = { metodo: q.method, impronta: h.digest('hex').toUpperCase(), lungo, dichiarato: q.headers['content-length'], blocchi: q.headers['transfer-encoding'] || '', chiave: q.headers.accesskey, somma: q.headers.checksum }; s.statusCode = 201; s.end('{"HttpCode":201,"Message":"File uploaded."}'); });
  });
  await new Promise(f => server.listen(0, '127.0.0.1', f));
  const porta = server.address().port;
  try {
    const x = await mandaFile(`http://127.0.0.1:${porta}/spazio/grande.bin`, { headers: { AccessKey: 'inventata', Checksum: sha(dati) }, file: grande, tempo: 20000 });
    if (x.status !== 201 || !/File uploaded/.test(x.corpo)) err('invio del file: risposta inattesa (' + x.status + ')');
    if (!visto || visto.metodo !== 'PUT' || visto.impronta !== sha(dati) || visto.lungo !== dati.length) err('invio del file: il file non è arrivato intero');
    if (visto && (visto.dichiarato !== String(dati.length) || visto.blocchi)) err('invio del file: la lunghezza va dichiarata, e il file non va mandato a blocchi (' + JSON.stringify(visto) + ')');
    if (visto && (visto.chiave !== 'inventata' || visto.somma !== sha(dati))) err('invio del file: le intestazioni non sono arrivate');
    const inizio = Date.now(); let scaduto = null;
    try { await mandaFile(`http://127.0.0.1:${porta}/muto`, { file: grande, tempo: 300 }); } catch (x2) { scaduto = x2; }
    if (!scaduto || scaduto.code !== 'TEMPO' || Date.now() - inizio > 5000) err('invio del file: una richiesta senza risposta si interrompe allo scadere del tempo');
    /* un invio che resta fermo (il server non legge più) si interrompe presto, senza aspettare il tempo massimo: 40 MB,
       più di quanti ne tengono i depositi della rete del computer */
    const enorme = path.join(tmp, 'enorme.bin'); fs.writeFileSync(enorme, Buffer.alloc(40 * 1024 * 1024, 7));
    const t1 = Date.now(); let fermo1 = null;
    try { await mandaFile(`http://127.0.0.1:${porta}/muto`, { file: enorme, tempo: 30000, fermo: 400, attesaRisposta: 30000 }); } catch (x2) { fermo1 = x2; }
    if (!fermo1 || fermo1.code !== 'FERMO' || Date.now() - t1 > 15000) err('invio del file: un invio che resta fermo si interrompe presto (' + (fermo1 && fermo1.code) + ', ' + (Date.now() - t1) + ' ms)');
    /* l'avanzamento: chi aspetta sa a che punto è */
    const avanzi = [];
    const x3 = await mandaFile(`http://127.0.0.1:${porta}/lento`, { file: enorme, tempo: 60000, ogni: 1, avanzamento: (n, tot, ms) => avanzi.push([n, tot, ms]) });
    if (x3.status !== 201) err('invio del file: l\'invio lento non è arrivato (' + x3.status + ')');
    if (!avanzi.length || avanzi.some(([n, tot], i) => tot !== 40 * 1024 * 1024 || n > tot || (i && n < avanzi[i - 1][0]))) err('invio del file: l\'avanzamento non dice a che punto è (' + avanzi.length + ' avvisi)');

    /* 5 */
    const qui = u => u.replace('https://' + SERVER + '/', `http://127.0.0.1:${porta}/vera/`).replace(pubblico, `http://127.0.0.1:${porta}/zona/`);
    const davvero = { richiesta: (u, o) => fetch(qui(u), o), manda: (u, o) => mandaFile(qui(u), o) };
    const veraMappa = fabbrica('prova-torino-20261219', 40 * PEZZO + 321, 'otto');
    r = await fai(davvero, veraMappa);
    if (!r.caricato || r.pezzi.length !== 3 || !veri.get(veraMappa.nome) || !veri.get(veraMappa.nome).equals(veraMappa.corpo) || veri.get('mappa.json').toString() !== veraMappa.testo) err('caricamento con richieste vere: file e indice non sono arrivati uguali (' + JSON.stringify(r) + ')');
    if (JSON.parse(veri.get('spazio.json').toString()).spazio !== CONTRASSEGNO) err('caricamento con richieste vere: manca il contrassegno');
    r = await fai(davvero, veraMappa);
    if (r.caricato) err('caricamento con richieste vere: un file già presente e uguale non si ricarica');
    /* la zona manda il file intero al posto del pezzo: la lettura si interrompe e l'indice resta quello di prima */
    const veraGrande = fabbrica('prova-torino-20261220', 24 * 1024 * 1024, 'nove');
    vera.intero = true;
    const t5 = await fermato('una zona vera che manda il file intero', davvero, veraGrande, /file intero \(200\)/);
    vera.intero = false;
    if (t5 && veri.get('mappa.json').toString() !== veraMappa.testo) err('caricamento con richieste vere: con il file intero l\'indice deve restare quello di prima');
    await new Promise(f => setTimeout(f, 200));
    if (vera.letti <= 0 || vera.letti > 8 * 1024 * 1024) err('caricamento con richieste vere: il file intero mandato dalla zona è stato scaricato quasi tutto (' + vera.letti + ' byte) invece di interrompere la lettura');
    if (vera.chiaveAllaZona) err('caricamento con richieste vere: la password è arrivata all\'indirizzo pubblico');
  } finally { server.closeAllConnections(); await new Promise(f => server.close(f)); fs.rmSync(tmp, { recursive: true, force: true }); }

  e.note.push('foglio d\'ordine nel repository: ' + (foglio ? `ramo ${foglio.ramo}, area ${foglio.area}, numero ${foglio.numero}` : 'illeggibile') + '; invio vero di ' + Math.round(dati.length / 1024) + ' KB a flusso verso un server della prova');
  return e;
}

module.exports = { prova };
eseguiDaSola(module, prova);
