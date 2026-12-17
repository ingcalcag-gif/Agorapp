// Il caricamento della mappa su Bunny (voci T-019 e T-073 del piano di adeguamento; libro mastro, § 2.4, «La mappa» e
// «Le chiavi»: ogni chiave apre una sola porta). Porta nello spazio della mappa il file unico appena costruito, la
// cartella di tasselli se c'è, e per ultimo l'indice mappa.json, che dice ai telefoni quale mappa usare. Lo lancia
// .github/workflows/mappa.yml:
//
//   BUNNY_CHIAVE=… node mappa/strumenti/carica-mappa.mjs --file=uscita/<versione>.pmtiles --indice=uscita/mappa.json \
//       [--cartella=uscita/<versione>] --server=storage.bunnycdn.com --spazio=<nome dello spazio> \
//       --pubblico=https://<nome della zona della mappa>
//
// La password arriva soltanto dalla variabile d'ambiente BUNNY_CHIAVE (il cassetto segreto di GitHub): mai da un
// argomento, mai nei messaggi, mai verso l'indirizzo pubblico. Non ha bisogno di pacchetti.
//
// Che cosa fa, nell'ordine, e dove si ferma:
//  1. Il server dell'archiviazione è uno di quelli dell'Unione europea; la password va soltanto lì.
//  2. Il contrassegno: alla radice dello spazio sta spazio.json con {"spazio":"mappa"}. In uno spazio vuoto lo scrive;
//     in uno spazio che ha già dei file e non ha il contrassegno, o ne ha un altro, si ferma senza toccare nulla
//     (una password incollata nel cassetto sbagliato non fa danni).
//  3. Una mappa di prova non prende il posto della mappa d'Italia: se l'indice che c'è già nomina una versione
//     «mappa-…» e quella nuova non lo è, si ferma.
//  4. Il file unico si carica a flusso (senza tenerlo in memoria), con la sua impronta SHA-256, che Bunny controlla.
//     Un file con lo stesso nome non si sovrascrive mai: se è uguale non si ricarica, se è diverso ci si ferma. La
//     zona tiene i file in memoria a pezzi: due file diversi con lo stesso nome darebbero pezzi mescolati.
//  5. La cartella di tasselli, se c'è (ripiego per chi non riesce a leggere il file a pezzi).
//  6. LA PROVA DELLE RICHIESTE A PEZZI, dall'indirizzo pubblico della zona, come farà il telefono: tre pezzi del file
//     (inizio, metà, fine) devono tornare con 206, con i byte giusti e con l'intestazione che permette all'app, che sta
//     su un altro nome del dominio, di leggerli. Se la prova non riesce, l'indice NON si tocca: i telefoni restano sulla
//     mappa di prima.
//  7. Per ultimo l'indice mappa.json; poi lo rilegge dall'indirizzo pubblico: se la zona dà ancora quello vecchio, lo
//     dice (la zona deve avere la regola che non tiene in memoria mappa.json).
// Le versioni vecchie restano nello spazio. Usa solo dati pubblici di OpenStreetMap: nessun dato di persone o di eventi.
import fs from 'fs';
import path from 'path';
import http from 'http';
import https from 'https';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { SERVER_AMMESSI, FILE_CONTRASSEGNO } from '../../strumenti/consegna-bunny.mjs';

export const CONTRASSEGNO = 'mappa';
/* Il tempo massimo di una richiesta piccola, risposta compresa (millisecondi). */
export const TEMPO_MASSIMO = 60000;
/* Il file unico. Il 17/12/2026 l'Italia (2,7 GB) è salita da GitHub in circa 18 minuti (2,5 MB/s), al secondo
   tentativo: il primo era stato interrotto da un tetto di 20 minuti. Ora un tentativo si interrompe se l'invio resta
   fermo (la rete non accetta altri byte) per FERMO_FILE, se dopo l'ultimo byte la risposta non arriva entro
   RISPOSTA_FILE (Bunny controlla l'impronta di tutto il file) e in ogni caso dopo TEMPO_FILE. TENTATIVI_FILE tentativi
   stanno nel tempo del lavoro (180 minuti in mappa.yml). Ogni OGNI il registro dice a che punto è l'invio. */
export const TEMPO_FILE = 50 * 60000;
export const FERMO_FILE = 5 * 60000;
export const RISPOSTA_FILE = 10 * 60000;
export const OGNI = 5 * 60000;
export const TENTATIVI_FILE = 3;
/* La misura di un pezzo della prova: quella delle prime letture del lettore PMTiles. */
export const PEZZO = 16384;
/* Oltre questo numero la cartella di tasselli non si carica (l'Italia ne avrebbe più di 500.000). */
export const MASSIMO_TASSELLI = 20000;
/* Quanti tasselli insieme, e quante volte si ritenta un rifiuto passeggero (400 o 5xx) oltre al primo tentativo. */
export const INSIEME = 8;
export const RITENTA = 3;
const NOME_SPAZIO = /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/;
const NOME_FILE = /^[\w.-]+\.pmtiles$/;
const NOME_CARTELLA = /^[\w.-]+\/$/;
const TASSELLO = /^\d{1,2}\/\d{1,7}\/\d{1,7}\.pbf$/;

class Fermo extends Error {}
const fermo = t => new Fermo(t);
const pausa = ms => new Promise(f => setTimeout(f, ms));
const durata = ms => ms >= 1000 ? (Math.round(ms / 100) / 10 + ' s').replace('.', ',') : ms + ' ms';
const minuti = ms => { const s = Math.round(ms / 1000); return s >= 60 ? Math.floor(s / 60) + ' min' + (s % 60 ? ' ' + s % 60 + ' s' : '') : durata(ms); };
const velocita = (byte, ms) => ms > 0 ? (Math.round(byte / 1e5 / (ms / 1000)) / 10 + ' MB/s').replace('.', ',') : '';
const peso = n => n >= 1e9 ? (Math.round(n / 1e8) / 10 + ' GB').replace('.', ',') : n >= 1e6 ? (Math.round(n / 1e5) / 10 + ' MB').replace('.', ',') : n + ' byte';

/* L'impronta SHA-256 di un file, letta a flusso, in esadecimale maiuscolo (la forma che vuole Bunny). */
export function improntaFile(file) {
  return new Promise((bene, male) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(file).on('data', d => h.update(d)).on('error', male).on('end', () => bene(h.digest('hex').toUpperCase()));
  });
}

/* Manda un file con PUT, a flusso e con la sua lunghezza dichiarata: il file non sta mai intero in memoria, e si legge
   dal disco solo man mano che la rete lo accetta. Torna { status, corpo } (della risposta si tengono al più 64 KB).
   Si interrompe con un errore che ha il codice FERMO se per «fermo» millisecondi la rete non accetta altri byte,
   RISPOSTA se dopo l'ultimo byte la risposta non arriva entro «attesaRisposta», TEMPO allo scadere di «tempo». Con
   «avanzamento», ogni «ogni» millisecondi riceve (byte partiti, byte in tutto, millisecondi dall'inizio). */
export function mandaFile(indirizzo, { headers = {}, file, tempo = TEMPO_FILE, fermo = FERMO_FILE, attesaRisposta = RISPOSTA_FILE, avanzamento = null, ogni = OGNI }) {
  return new Promise((bene, male) => {
    const u = new URL(indirizzo), lungo = fs.statSync(file).size, inizio = Date.now();
    let finito = false, letti = 0, mosso = inizio, avvisato = inizio, tuttoLetto = 0, r = null, sveglia = null, guardia = null;
    const chiudi = (f, x) => { if (finito) return; finito = true; clearTimeout(sveglia); clearInterval(guardia); f(x); };
    const ferma = (codice, testo) => { const e = new Error(testo); e.code = codice; if (r) r.destroy(e); chiudi(male, e); };
    r = (u.protocol === 'http:' ? http : https).request(u, { method: 'PUT', headers: Object.assign({}, headers, { 'Content-Length': lungo }) }, risposta => {
      const pezzi = []; let n = 0;
      risposta.on('data', d => { if (n < 65536) { pezzi.push(d); n += d.length; } });
      risposta.on('error', e => chiudi(male, e));
      risposta.on('end', () => chiudi(bene, { status: risposta.statusCode, corpo: Buffer.concat(pezzi).toString('utf8') }));
    });
    /* timer veri, non AbortSignal.timeout: finché la richiesta è in attesa il programma non finisce in silenzio */
    sveglia = setTimeout(() => ferma('TEMPO', 'tempo scaduto'), tempo);
    guardia = setInterval(() => {
      const ora = Date.now();
      if (tuttoLetto) { if (ora - tuttoLetto > attesaRisposta) ferma('RISPOSTA', 'nessuna risposta dopo l\'invio'); return; }
      if (ora - mosso > fermo) { ferma('FERMO', 'invio fermo'); return; }
      if (avanzamento && ora - avvisato >= ogni) { avvisato = ora; try { avanzamento(letti, lungo, ora - inizio); } catch (e) { /* un avviso che non riesce non ferma l'invio */ } }
    }, Math.max(10, Math.min(15000, Math.floor(Math.min(fermo, ogni, attesaRisposta) / 4))));
    r.on('error', e => chiudi(male, e));
    const flusso = fs.createReadStream(file, { highWaterMark: 1 << 20 });
    flusso.on('error', e => { r.destroy(e); chiudi(male, e); });
    flusso.pipe(r);
    flusso.on('data', d => { letti += d.length; mosso = Date.now(); });
    flusso.on('end', () => { tuttoLetto = Date.now(); });
  });
}

/* Il corpo di una risposta, al più «massimo» byte: oltre, la lettura si interrompe (una zona che ignorasse la
   richiesta a pezzi manderebbe il file intero, e non va scaricato). Torna { dati, troppo }. */
async function corpoFinoA(r, massimo) {
  if (r.body && typeof r.body.getReader === 'function') {
    const lettore = r.body.getReader(), pezzi = []; let n = 0;
    for (;;) {
      const { done, value } = await lettore.read();
      if (done) break;
      pezzi.push(Buffer.from(value)); n += value.length;
      if (n > massimo) { try { await lettore.cancel(); } catch (e) { /* la lettura è già chiusa */ } return { dati: Buffer.concat(pezzi), troppo: true }; }
    }
    return { dati: Buffer.concat(pezzi), troppo: false };
  }
  const dati = Buffer.from(await r.arrayBuffer());
  return { dati, troppo: dati.length > massimo };
}

/* caricaMappa: il lavoro vero. base = «https://<server>/<spazio>/»; pubblico = «https://<nome della zona>/»;
   richiesta = fetch (nelle prove: archiviazione e zona finte); manda = mandaFile (nelle prove: finto). */
export async function caricaMappa({ file, indice, cartella = '', base, pubblico, chiave, provenienza = 'https://app.example', richiesta = fetch, manda = mandaFile,
  scrivi = console.log, segui = console.log, attesa = 1000, tempo = TEMPO_MASSIMO, tempoFile = TEMPO_FILE, fermoFile = FERMO_FILE, rispostaFile = RISPOSTA_FILE,
  ogniFile = OGNI, massimoTasselli = MASSIMO_TASSELLI }) {
  if (!chiave) throw fermo('manca la password dello spazio della mappa (segreto di GitHub non impostato)');
  if (!/^https:\/\/[^/]+\/[^/]+\/$/.test(base || '')) throw fermo('indirizzo dello spazio fuori forma');
  if (!/^https:\/\/[a-z0-9.-]+\/$/.test(pubblico || '')) throw fermo('indirizzo pubblico della mappa fuori forma');
  if (new URL(pubblico).host === new URL(base).host) throw fermo('l\'indirizzo pubblico della mappa è quello della zona, non quello dell\'archiviazione');
  if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) throw fermo(`il file della mappa ${file || ''} non c'è`);
  const nome = path.basename(file), lungo = fs.statSync(file).size;
  if (!NOME_FILE.test(nome)) throw fermo('il nome del file della mappa è fuori forma');
  if (lungo < 127) throw fermo('il file della mappa è troppo corto per essere una mappa');
  const leggiLocale = (da, quanti) => { const b = Buffer.alloc(quanti), fd = fs.openSync(file, 'r'); try { return b.subarray(0, fs.readSync(fd, b, 0, quanti, da)); } finally { fs.closeSync(fd); } };
  if (leggiLocale(0, 8).subarray(0, 7).toString('latin1') !== 'PMTiles') throw fermo('il file della mappa non è un file PMTiles');
  let testoIndice, j;
  try { testoIndice = fs.readFileSync(indice, 'utf8'); j = JSON.parse(testoIndice); } catch (e) { throw fermo('l\'indice mappa.json non si legge'); }
  if (!j || j.file !== nome || typeof j.versione !== 'string' || !/^[\w.-]+$/.test(j.versione) || !NOME_CARTELLA.test(j.tasselli || '')) throw fermo('l\'indice mappa.json non è quello di questo file');
  const versione = j.versione, prova = !/^mappa-/.test(versione);
  let tasselli = [];
  if (cartella) {
    if (!fs.existsSync(cartella) || !fs.statSync(cartella).isDirectory()) throw fermo(`la cartella di tasselli ${cartella} non c'è`);
    if (path.basename(path.resolve(cartella)) + '/' !== j.tasselli) throw fermo('la cartella di tasselli non è quella nominata dall\'indice');
    const giro = (d, rel) => fs.readdirSync(d, { withFileTypes: true }).flatMap(x => x.isDirectory() ? giro(path.join(d, x.name), rel + x.name + '/') : [rel + x.name]);
    tasselli = giro(cartella, '').sort();
    if (!tasselli.length || tasselli.some(t => !TASSELLO.test(t))) throw fermo('la cartella di tasselli contiene file che non sono tasselli (<z>/<x>/<y>.pbf)');
    if (tasselli.length > massimoTasselli) throw fermo(`la cartella di tasselli ha ${tasselli.length} file: oltre ${massimoTasselli} non si carica (per l'Italia il ripiego a tasselli non è previsto)`);
  }

  const testa = { AccessKey: chiave };
  const indirizzo = p => base + p.split('/').map(encodeURIComponent).join('/');
  const pulito = t => { let m = String(t || ''); if (chiave) m = m.split(chiave).join('***'); return m.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 200); };
  const motivo = corpo => { let m = typeof corpo === 'string' ? corpo : ''; try { const o = JSON.parse(m); if (o && typeof o.Message === 'string') m = o.Message; } catch (e) { /* non è JSON */ } m = pulito(m); return m ? ': ' + m : ''; };
  const rifiuto = r => r.status === 401 || r.status === 403 ? 'password rifiutata: non è quella di questo spazio, o il nome dello spazio o il server sono sbagliati' : 'risposta ' + r.status + motivo(r.corpo);
  const guasto = (e, orologio, t) => orologio && orologio.aborted || e && e.code === 'TEMPO' ? 'nessuna risposta entro ' + durata(t) : 'rete: ' + (e && e.code || e && e.name || 'errore');

  /* Una richiesta all'archiviazione, con la password: ritentata se la rete o il server inciampano, mai su un rifiuto. */
  async function chiedi(metodo, p, extra = {}) {
    let ultimo;
    for (let giro = 0; giro < 3; giro++) {
      const interruttore = new AbortController(), sveglia = setTimeout(() => interruttore.abort(new Error('tempo scaduto')), tempo);
      try {
        const r = await richiesta(indirizzo(p), Object.assign({ method: metodo }, extra, { headers: Object.assign({}, testa, extra.headers), signal: interruttore.signal }));
        if (r.status < 500) { const corpo = await r.text(); return { status: r.status, corpo }; }
        ultimo = 'risposta ' + r.status;
        try { await r.text(); } catch (e) { /* la risposta di un guasto si legge solo per chiudere la connessione */ }
      } catch (e) { ultimo = guasto(e, interruttore.signal, tempo); } finally { clearTimeout(sveglia); }
      await pausa(attesa * (giro + 1));
    }
    throw fermo(`Bunny non risponde (${metodo} ${p || '/'}: ${ultimo})`);
  }
  /* Scrive un file piccolo, con l'impronta; un 400 (rifiuto passeggero di Bunny, visto il 15/12/2026) si ritenta. */
  async function scriviPiccolo(p, corpo) {
    const impronta = crypto.createHash('sha256').update(corpo).digest('hex').toUpperCase();
    let r;
    for (let giro = 0; ; giro++) {
      r = await chiedi('PUT', p, { headers: { 'Content-Type': 'application/octet-stream', Checksum: impronta }, body: corpo });
      if (r.status !== 400 || giro >= RITENTA) break;
      await pausa(attesa * 2 * (giro + 1));
    }
    if (r.status < 200 || r.status > 299) throw fermo(`${p} non si carica (${rifiuto(r)})`);
  }
  async function radice() {
    const r = await chiedi('GET', '', { headers: { accept: 'application/json' } });
    if (r.status !== 200) throw fermo(`l'elenco dello spazio non si legge (${rifiuto(r)})`);
    let voci; try { voci = JSON.parse(r.corpo); } catch (e) { voci = null; }
    if (!Array.isArray(voci)) throw fermo('l\'elenco dello spazio non è un elenco');
    return voci.filter(v => v && typeof v.ObjectName === 'string');
  }
  /* Una lettura dall'indirizzo pubblico della zona, come la fa il telefono: senza password, con la provenienza
     dell'app. Torna { status, intestazione(nome), dati, troppo, ms }. */
  async function leggiPubblico(p, { da = null, a = null, massimo = 65536 } = {}) {
    const interruttore = new AbortController(), sveglia = setTimeout(() => interruttore.abort(new Error('tempo scaduto')), tempo), inizio = Date.now();
    try {
      const headers = { Origin: provenienza };
      if (da !== null) headers.Range = `bytes=${da}-${a}`;
      const r = await richiesta(pubblico + p, { method: 'GET', headers, signal: interruttore.signal });
      const intestazione = n => r.headers && typeof r.headers.get === 'function' ? r.headers.get(n) || '' : '';
      const voluto = da !== null ? r.status === 206 : r.status === 200;
      let dati = Buffer.alloc(0), troppo = false;
      if (voluto) ({ dati, troppo } = await corpoFinoA(r, massimo));
      else { try { if (r.body && typeof r.body.cancel === 'function') await r.body.cancel(); } catch (e) { /* già chiusa */ } }
      return { status: r.status, intestazione, dati, troppo, ms: Date.now() - inizio };
    } catch (e) { return { status: 0, intestazione: () => '', dati: Buffer.alloc(0), troppo: false, ms: Date.now() - inizio, guasto: guasto(e, interruttore.signal, tempo) }; }
    finally { clearTimeout(sveglia); }
  }

  /* 2. il contrassegno */
  const c = await chiedi('GET', FILE_CONTRASSEGNO);
  let presenti;
  if (c.status === 200) {
    let di = null; try { di = JSON.parse(c.corpo).spazio; } catch (e) { /* illeggibile */ }
    if (di !== CONTRASSEGNO) throw fermo(`questo spazio non è quello della mappa: il suo contrassegno dice «${typeof di === 'string' ? pulito(di).slice(0, 30) : 'illeggibile'}». Nulla è stato toccato: controlla nome dello spazio e password`);
    presenti = await radice();
  } else if (c.status === 404) {
    presenti = await radice();
    if (presenti.length) throw fermo(`questo spazio contiene già ${presenti.length === 1 ? 'un file o una cartella' : presenti.length + ' file o cartelle'} e non ha il contrassegno della mappa (${FILE_CONTRASSEGNO}): potrebbe essere lo spazio di qualcun altro. Nulla è stato toccato`);
    await scriviPiccolo(FILE_CONTRASSEGNO, Buffer.from(JSON.stringify({ spazio: CONTRASSEGNO })));
    scrivi(`Spazio vuoto: scritto il contrassegno «${CONTRASSEGNO}».`);
  } else throw fermo(`il contrassegno non si legge (${rifiuto(c)})`);

  /* 3. una mappa di prova non prende il posto della mappa d'Italia */
  const vecchio = await chiedi('GET', 'mappa.json');
  let versionePrima = '';
  if (vecchio.status === 200) { try { versionePrima = String(JSON.parse(vecchio.corpo).versione || ''); } catch (e) { versionePrima = ''; } }
  else if (vecchio.status !== 404) throw fermo(`l'indice che c'è già non si legge (${rifiuto(vecchio)})`);
  if (prova && /^mappa-/.test(versionePrima)) throw fermo(`nello spazio c'è già la mappa d'Italia (${pulito(versionePrima)}): una mappa di prova (${versione}) non prende il suo posto. Nulla è stato toccato`);

  /* 4. il file unico */
  const impronta = await improntaFile(file);
  const uguale = v => typeof v.Checksum === 'string' && v.Checksum ? v.Checksum.toUpperCase() === impronta : Number(v.Length) === lungo;
  const gia = presenti.find(v => v.ObjectName === nome && !v.IsDirectory);
  let caricato = false, tentativi = 0;
  if (gia) {
    if (!uguale(gia)) throw fermo(`nello spazio c'è già un file ${nome} con un contenuto diverso: un file della mappa non si sovrascrive mai. Nulla è stato toccato`);
    scrivi(`${nome} (${peso(lungo)}) è già nello spazio, uguale: non si ricarica.`);
  } else {
    const motivi = [];
    let msRiuscito = 0;
    for (let giro = 0; giro < TENTATIVI_FILE; giro++) {
      tentativi++;
      let r = null, ultimo = '';
      const t0 = Date.now();
      try {
        r = await manda(indirizzo(nome), { headers: Object.assign({}, testa, { 'Content-Type': 'application/octet-stream', Checksum: impronta }), file,
          tempo: tempoFile, fermo: fermoFile, attesaRisposta: rispostaFile, ogni: ogniFile,
          avanzamento: (n, tot, ms) => segui(`… ${nome}: partiti ${peso(n)} su ${peso(tot)} in ${minuti(ms)}`) });
      } catch (e) {
        ultimo = e && e.code === 'FERMO' ? `invio fermo per ${minuti(fermoFile)}` : e && e.code === 'RISPOSTA' ? `nessuna risposta entro ${minuti(rispostaFile)} dall'ultimo byte`
          : e && e.code === 'TEMPO' ? `superato il tempo massimo di ${minuti(tempoFile)}` : guasto(e, null, tempoFile);
      }
      if (r) {
        if (r.status >= 200 && r.status <= 299) { caricato = true; msRiuscito = Date.now() - t0; break; }
        if (r.status !== 400 && r.status < 500) throw fermo(`${nome} non si carica (${rifiuto(r)})`);
        ultimo = rifiuto(r);
      }
      motivi.push(ultimo);
      if (giro < TENTATIVI_FILE - 1) { segui(`${nome}: tentativo n. ${tentativi} non riuscito (${ultimo}); riprovo.`); await pausa(attesa * 5 * (giro + 1)); }
    }
    if (!caricato) throw fermo(`${nome} non si carica dopo ${tentativi} tentativi (${motivi.join('; ')})`);
    const dopo = (await radice()).find(v => v.ObjectName === nome && !v.IsDirectory);
    if (!dopo || !uguale(dopo)) throw fermo(`${nome} è stato mandato, ma nello spazio non risulta uguale: l'indice non è stato toccato`);
    scrivi(`${nome} caricato: ${peso(lungo)} in ${minuti(msRiuscito)} (${velocita(lungo, msRiuscito)})` + (motivi.length ? `, al tentativo n. ${tentativi} (prima: ${motivi.join('; ')})` : '') + '.');
  }

  /* 5. la cartella di tasselli */
  if (tasselli.length) {
    let prossimo = 0;
    const operaio = async () => { for (;;) { const i = prossimo++; if (i >= tasselli.length) return; await scriviPiccolo(j.tasselli + tasselli[i], fs.readFileSync(path.join(cartella, tasselli[i]))); } };
    await Promise.all(Array.from({ length: Math.min(INSIEME, tasselli.length) }, operaio));
    scrivi(`Cartella di tasselli ${j.tasselli}: ${tasselli.length} file caricati.`);
  }

  /* 6. la prova delle richieste a pezzi, dall'indirizzo pubblico */
  const inizi = [...new Set([0, Math.max(0, Math.floor(lungo / 2 / PEZZO) * PEZZO), Math.max(0, lungo - PEZZO)])];
  const righe = [];
  for (const da of inizi) {
    const a = Math.min(lungo, da + PEZZO) - 1, atteso = leggiLocale(da, a - da + 1);
    let r, difetto = '';
    for (let giro = 0; giro < 3; giro++) {
      r = await leggiPubblico(nome, { da, a, massimo: PEZZO });
      difetto = r.guasto ? r.guasto
        : r.status === 200 ? 'la zona ha risposto con il file intero (200) invece del pezzo chiesto (206): le richieste a pezzi non funzionano'
        : r.status !== 206 ? 'risposta ' + r.status
        : r.troppo || !r.dati.equals(atteso) ? 'il pezzo arrivato non è quello del file caricato'
        : r.intestazione('content-range').replace(/\s+/g, ' ').trim() !== `bytes ${da}-${a}/${lungo}` ? 'intestazione Content-Range inattesa (' + pulito(r.intestazione('content-range')) + ')'
        : !r.intestazione('access-control-allow-origin') ? 'manca l\'intestazione Access-Control-Allow-Origin: l\'app, che sta su un altro nome del dominio, non potrebbe leggere la mappa (CORS della zona: estensione pmtiles)'
        : '';
      /* si ritenta soltanto ciò che può passare da sé: rete, file non ancora visibile dalla zona, guasto del server */
      if (!difetto || !(r.guasto || r.status === 404 || r.status >= 500)) break;
      await pausa(attesa * 5 * (giro + 1));
    }
    if (difetto) throw fermo(`prova delle richieste a pezzi non riuscita (${nome}, byte ${da}-${a}): ${difetto}. L'indice non è stato toccato: i telefoni restano sulla mappa di prima`);
    righe.push(`byte ${da}-${a}: 206 in ${durata(r.ms)}` + (r.intestazione('cdn-cache') ? ' (' + pulito(r.intestazione('cdn-cache')).slice(0, 12) + ')' : ''));
  }
  scrivi(`Richieste a pezzi dalla zona (${new URL(pubblico).host}): riuscite. ${righe.join('; ')}.`);
  if (tasselli.length) {
    const t = tasselli[Math.floor(tasselli.length / 2)], atteso = fs.readFileSync(path.join(cartella, t));
    const r = await leggiPubblico(j.tasselli + t, { massimo: Math.max(65536, atteso.length) });
    if (r.status !== 200 || !r.dati.equals(atteso)) throw fermo(`il tassello di prova ${j.tasselli + t} non torna dalla zona (${r.guasto || 'risposta ' + r.status}). L'indice non è stato toccato`);
    if (!r.intestazione('access-control-allow-origin')) throw fermo('il tassello di prova torna senza Access-Control-Allow-Origin (CORS della zona: estensione pbf). L\'indice non è stato toccato');
    scrivi(`Tassello di prova dalla cartella: riuscito in ${durata(r.ms)}.`);
  }

  /* 7. per ultimo l'indice, poi la rilettura dall'indirizzo pubblico */
  await scriviPiccolo('mappa.json', Buffer.from(testoIndice));
  let fresco = false, cache = '', ultimo = '';
  for (let giro = 0; giro < 4 && !fresco; giro++) {
    if (giro) await pausa(attesa * 10);
    const r = await leggiPubblico('mappa.json');
    cache = r.intestazione('cdn-cache');
    ultimo = r.guasto || (r.status !== 200 ? 'risposta ' + r.status : '');
    if (r.status === 200) {
      if (r.dati.toString('utf8').trim() === testoIndice.trim()) { fresco = !!r.intestazione('access-control-allow-origin'); if (!fresco) ultimo = 'manca Access-Control-Allow-Origin (CORS della zona: estensione json)'; }
      else ultimo = 'la zona dà ancora un indice diverso da quello appena caricato';
    }
  }
  if (!fresco) throw fermo(`l'indice mappa.json è nello spazio, ma dall'indirizzo pubblico non arriva giusto: ${ultimo}. Sulla zona serve la regola che non tiene in memoria mappa.json (Edge rule «Override Cache Time» 0 su */mappa.json) e poi «Purge Cache»`);
  scrivi(`Indice mappa.json caricato e riletto dalla zona: versione ${versione}` + (cache ? ' (' + pulito(cache).slice(0, 12) + ')' : '') + (versionePrima && versionePrima !== versione ? `; prima c'era ${pulito(versionePrima)}` : '') + '.');
  return { versione, versionePrima, caricato, tentativi, tasselli: tasselli.length, pezzi: righe };
}

/* Gli argomenti della riga di comando: --nome=valore. */
export function argomenti(argv) {
  const a = {};
  for (const x of argv) { const m = x.match(/^--(file|indice|cartella|server|spazio|pubblico)=(.*)$/); if (!m) throw fermo('argomento sconosciuto: ' + x.replace(/=.*/, '')); a[m[1]] = m[2]; }
  for (const k of ['file', 'indice', 'server', 'spazio', 'pubblico']) if (!a[k]) throw fermo('manca --' + k + (k === 'server' || k === 'spazio' ? ' (variabile di GitHub non impostata)' : ''));
  if (!SERVER_AMMESSI.includes(a.server)) throw fermo('il server dell\'archiviazione non è uno di quelli dell\'Unione europea (' + SERVER_AMMESSI.join(', ') + ')');
  if (!NOME_SPAZIO.test(a.spazio)) throw fermo('il nome dello spazio è fuori forma');
  if (!/^https:\/\/[a-z0-9.-]+\/?$/.test(a.pubblico)) throw fermo('l\'indirizzo pubblico della mappa deve essere https://<nome>, senza percorso');
  return { file: a.file, indice: a.indice, cartella: a.cartella || '', base: 'https://' + a.server + '/' + a.spazio + '/', pubblico: a.pubblico.replace(/\/?$/, '/') };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  (async () => {
    const riepilogo = process.env.GITHUB_STEP_SUMMARY;
    const scrivi = t => { console.log(t); if (riepilogo) { try { fs.appendFileSync(riepilogo, '- ' + t + '\n'); } catch (e) { /* il riepilogo è un di più */ } } };
    try {
      /* la provenienza che l'app dichiarerà dal lancio: il suo indirizzo nella configurazione, unico posto dove sta */
      const provenienza = String(createRequire(import.meta.url)('../../sorgenti/config.js').indirizzi.app_pubblica || '').replace(/\/+$/, '');
      await caricaMappa(Object.assign(argomenti(process.argv.slice(2)), { chiave: process.env.BUNNY_CHIAVE || '', scrivi }, /^https:\/\/[a-z0-9.-]+$/.test(provenienza) ? { provenienza } : {}));
    }
    catch (e) {
      /* mai la password nei messaggi: di un errore imprevisto si scrive soltanto il nome */
      const t = 'Fattorino della mappa: ' + (e instanceof Fermo ? e.message : 'errore imprevisto (' + (e && e.name || 'sconosciuto') + ')');
      if (riepilogo) { try { fs.appendFileSync(riepilogo, '\n**' + t + '**\n'); } catch (x) { /* come sopra */ } }
      console.log('::error::' + t);
      process.exit(1);
    }
  })();
}
