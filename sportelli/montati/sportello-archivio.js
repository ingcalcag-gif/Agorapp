/* Particity · sportello dell'archivio dei registri · script di Bunny «sportello-archivio» (https://sportello-archivio.particity.it)
   FILE MONTATO, NON MODIFICARE A MANO: lo scrive strumenti/monta-sportello.mjs dai sorgenti del repository
   (sportelli/bunny-archivio.js, sorgenti/moduli/pacchetto.js, sorgenti/moduli/file-cifrati.js, sportelli/viaggi.js, sportelli/archivio.js, sportelli/deposito-bunny.js).
   Si incolla così com'è nello script di Bunny. Versione 6eba6d962c63: è l'impronta di questo file, e lo sportello la
   ripete a chi apre il suo indirizzo dal browser.
   Qui dentro non ci sono password né chiavi: stanno nelle variabili e nei segreti dello script, sul pannello di Bunny. */
/* Lo sportello dell'archivio dei registri su Bunny (Edge Scripting, script «standalone»): scritto e spento (voce T-053).
   Si accende con l'allacciamento (T-065), quando esistono l'account e le zone di Bunny (T-063, T-064), con l'indirizzo
   in indirizzi.archivio della configurazione.

   Questo file è soltanto l'involucro: riceve la richiesta, passa il testo alla logica dello sportello
   (sportelli/archivio.js, la stessa che in Fase 1 gira nello sportello di prova) e risponde. Lo strumento
   strumenti/monta-sportello.mjs ne fa un file solo (node strumenti/monta-sportello.mjs archivio), mettendo al posto dei
   segnaposto i moduli comuni (pacchetto, controllo dei file cifrati, logica dello sportello) e il nome del servizio della
   configurazione, con cui cominciano i nomi dei registri (§ 18.4).

   Che cosa gli serve, nelle variabili e nei segreti dello script su Bunny (mai nel codice, mai nel repository). I nomi
   sono quelli del fattorino: «spazio» è lo spazio di archiviazione (dall'11/12/2026; prima ZONA_… e STORAGE_HOST).
     SPAZIO_RISERVATO     variabile   il nome dello spazio riservato (chiavi ammesse, archivio dei registri, buste del
                                      registro delle fonti)
     CHIAVE_SPAZIO_RISERVATO segreto  la password di quello spazio
     ORIGINE_REDAZIONE    variabile   l'indirizzo da cui si apre l'app della redazione, l'unico da cui il browser può scrivere
     SERVER_SPAZIO        variabile   facoltativa: il server dell'archiviazione, solo dell'Unione europea; senza, Francoforte
   Se una variabile o un segreto manca, lo sportello risponde «configurazione» con i nomi mancanti e non fa altro.
   Le chiavi pubbliche ammesse stanno in riservato/chiavi.json, lo stesso file degli altri due sportelli
   (docs/sportello-pubblicazione.md).

   Lo sportello non legge l'indirizzo di chi scrive e non lo conserva; non apre mai i file: li conserva cifrati come
   arrivano (docs/archivio.md).

   Verificato sulla documentazione di Bunny letta il 13/12/2026: lo script riceve le richieste con
   BunnySDK.net.http.serve, legge variabili e segreti con process.env, sa dove gira con «bunny.net:functions». Da
   verificare sul servizio vero (T-065): la dimensione massima di una richiesta che Bunny accetta (la documentazione
   non la dice; un file di 10 MB viaggia come circa 14 milioni di caratteri, e lo script ha 128 MB di memoria); due
   richieste nello stesso istante su due nodi (il contatore dei codici FS e NP). */
/* la riga d'importazione è quella dell'esempio di Bunny (pannello, 14/12/2026), con la versione fissata */
import * as BunnySDK from "npm:@bunny.net/edgescript-sdk@0.13.0";
import process from "node:process";

/* Il pacchetto firmato della Redazione (voce T-038 del piano di adeguamento; documento: docs/sportello-pubblicazione.md).

   Libro mastro, § 2.4 («La pubblicazione firmata»): gli eventi si scrivono nell'archivio da una sola porta, lo sportello,
   che accetta un pacchetto soltanto se porta la firma crittografica della Redazione; la firma comprende data e ora,
   sicché un pacchetto intercettato non può essere rispedito più tardi. § 3.11: pubblicazione solo con la firma.

   Questo modulo è scritto una volta sola e lo usano tutti e due i lati: l'app della redazione forma il pacchetto, lo
   sportello (sportelli/pubblicazione.js) lo legge e ne verifica la firma. Un pacchetto è fatto così:

     { tipo, v, quando, numero, dispositivo: { nome, impronta }, contenuto, firma }

   - quando: data e ora in cui è stato firmato (tempo universale);
   - numero: un numero unico, a caso, che lo sportello accetta una volta sola;
   - dispositivo: il nome del dispositivo della redazione e l'impronta della sua chiave di firma;
   - contenuto: che cosa si chiede allo sportello, scritto come testo (JSON): così ciò che si firma è esattamente ciò
     che viaggia, lettera per lettera;
   - firma: la firma di tutto il resto, fatta con la chiave di firma del dispositivo (ECDSA P-256 con SHA-256).

   Il modulo non contiene chiavi e non ne conserva: chi forma il pacchetto gli passa la funzione che firma.
   Nel browser si trova in window.AGR_MODULI.pacchetto; in Node (prove, sportello) con require(). */
(function (radice, fabbrica) {
  const m = fabbrica(radice);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (radice.AGR_MODULI = radice.AGR_MODULI || {}).pacchetto = m;
})(typeof self !== 'undefined' ? self : this, function (radice) {
  'use strict';

  const TIPO = 'pacchetto-redazione', VERSIONE = 1;
  const FINESTRA_MS = 5 * 6e4;          // un pacchetto vale cinque minuti prima o dopo l'ora dello sportello (decisione del 23/11/2026)
  const MAX_CARATTERI = 2e6;            // un pacchetto più lungo non si legge nemmeno
  /* Che cosa si può chiedere: «scrivi» (pubblicare, correggere, sospendere, riattivare, ritirare), «ripristina» (una
     copia dello storico), e quattro letture riservate alla Redazione: «stato», «storico», «copia» e, dal blocco 10,
     «registro» (le buste del registro delle fonti, che lo sportello non sa aprire: T-043). Dal blocco 13 lo stesso pacchetto
     serve allo sportello delle segnalazioni (sportelli/segnalazioni.js, T-052): «segnalazioni» (le buste depositate,
     chiuse) e «presa» (togliere quelle prese in carico). Dal blocco 14 lo usa anche lo sportello dell'archivio dei
     registri (sportelli/archivio.js, T-053): «archivia», «elenca», «scarica», «togli» e «codice»; e quello di
     pubblicazione ha due operazioni per la copia di sicurezza degli eventi (T-054): «immagine» (legge, a pagine, i file
     riservati da copiare) e «ricostruisci» (riversa una copia di sicurezza in uno sportello vuoto). Dal 15/12/2026
     (T-065) lo sportello di pubblicazione ha anche «allinea»: finisce di portare nei file pubblici una pubblicazione che
     non ci è stata tutta in una richiesta (Bunny ammette 50 richieste all'archiviazione per volta). Ogni sportello
     rifiuta le operazioni degli altri. */
  const OPERAZIONI = ['scrivi', 'ripristina', 'stato', 'storico', 'copia', 'registro', 'segnalazioni', 'presa', 'archivia', 'elenca', 'scarica', 'togli', 'codice', 'immagine', 'ricostruisci', 'allinea',
    /* del portiere dell'app della redazione (16/12/2026, sportelli/portiere.js): l'elenco dei dispositivi, un invito
       e il suo ritiro, il via libera a una richiesta, il rinnovo, il nome, l'esclusione */
    'dispositivi', 'invita', 'ritira', 'ammetti', 'rinnova', 'nomina', 'escludi'];
  const IMPRONTA = /^[0-9a-f]{4}( [0-9a-f]{4}){3}$/, NUMERO = /^[0-9a-f]{32}$/, B64 = /^[A-Za-z0-9_-]+$/;
  const QUANDO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

  function errore(motivo, dettaglio) { const e = new Error('Pacchetto della Redazione, ' + motivo + (dettaglio ? ' (' + dettaglio + ')' : '')); e.motivo = motivo; return e; }
  const cripto = c => c || radice.crypto || (typeof globalThis === 'object' ? globalThis.crypto : null);
  const testoInByte = s => new TextEncoder().encode(String(s));
  function daB64(s) {
    const t = atob(s.replace(/-/g, '+').replace(/_/g, '/')), b = new Uint8Array(t.length);
    for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i);
    return b;
  }
  const esadecimale = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');

  /* L'impronta di una chiave pubblica di firma: la stessa che mostra la schermata «Chiavi» (sorgenti/moduli/chiavi.js). */
  async function impronta(pubblica, c) {
    const h = esadecimale(await cripto(c).subtle.digest('SHA-256', daB64(pubblica))).slice(0, 16);
    return h.replace(/(.{4})(?=.)/g, '$1 ');
  }

  /* Il testo che si firma: tutto il pacchetto tranne la firma, in un ordine fisso. */
  const daFirmare = p => JSON.stringify([p.tipo, p.v, p.quando, p.numero, p.dispositivo.nome, p.dispositivo.impronta, p.contenuto]);

  /* forma(contenuto, {firma, dispositivo, ora, cripto}) → il pacchetto firmato.
     contenuto: un oggetto con «operazione»; firma: funzione che firma un testo con la chiave del dispositivo (CHIAVI.firma);
     dispositivo: {nome, impronta}; ora: l'orologio (nelle prove, finto). */
  async function forma(contenuto, o) {
    if (!contenuto || !OPERAZIONI.includes(contenuto.operazione)) throw errore('operazione');
    if (!o || typeof o.firma !== 'function' || !o.dispositivo || !IMPRONTA.test(o.dispositivo.impronta || '')) throw errore('dispositivo');
    const p = { tipo: TIPO, v: VERSIONE, quando: new Date((o.ora || Date.now)()).toISOString(),
      numero: esadecimale(cripto(o.cripto).getRandomValues(new Uint8Array(16))),
      dispositivo: { nome: String(o.dispositivo.nome || ''), impronta: o.dispositivo.impronta }, contenuto: JSON.stringify(contenuto) };
    p.firma = await o.firma(daFirmare(p));
    if (JSON.stringify(p).length > MAX_CARATTERI) throw errore('lungo');
    return p;
  }

  /* leggi(testo o oggetto) → {pacchetto, contenuto}. Controlla soltanto la forma: la firma la verifica «verifica».
     Un pacchetto che non ha questa forma fa nascere un errore con motivo «forma». */
  function leggi(x) {
    let p = x;
    if (typeof x === 'string') {
      if (x.length > MAX_CARATTERI) throw errore('forma', 'troppo lungo');
      try { p = JSON.parse(x); } catch (e) { throw errore('forma', 'non è JSON'); }
    }
    const d = p && p.dispositivo;
    if (!p || typeof p !== 'object' || p.tipo !== TIPO || p.v !== VERSIONE || typeof p.quando !== 'string' || !QUANDO.test(p.quando) || !Number.isFinite(Date.parse(p.quando)) ||
      typeof p.numero !== 'string' || !NUMERO.test(p.numero) || !d || typeof d !== 'object' || typeof d.nome !== 'string' || d.nome.length > 80 ||
      typeof d.impronta !== 'string' || !IMPRONTA.test(d.impronta) || typeof p.contenuto !== 'string' || typeof p.firma !== 'string' || !B64.test(p.firma) || p.firma.length > 200 ||
      Object.keys(p).some(k => !['tipo', 'v', 'quando', 'numero', 'dispositivo', 'contenuto', 'firma'].includes(k)) || Object.keys(d).some(k => k !== 'nome' && k !== 'impronta'))
      throw errore('forma');
    let contenuto; try { contenuto = JSON.parse(p.contenuto); } catch (e) { throw errore('forma', 'contenuto'); }
    if (!contenuto || typeof contenuto !== 'object' || Array.isArray(contenuto) || !OPERAZIONI.includes(contenuto.operazione)) throw errore('forma', 'operazione');
    return { pacchetto: p, contenuto };
  }

  /* verifica(pacchetto, pubblica) → true se la firma è quella della chiave pubblica data (in base64 per indirizzi). */
  async function verifica(p, pubblica, c) {
    try {
      const k = await cripto(c).subtle.importKey('raw', daB64(pubblica), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      return await cripto(c).subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, daB64(p.firma), testoInByte(daFirmare(p)));
    } catch (e) { return false; }
  }

  return { TIPO, VERSIONE, FINESTRA_MS, MAX_CARATTERI, OPERAZIONI, IMPRONTA, forma, leggi, verifica, impronta, daFirmare };
});

/* Il controllo dei file che entrano nell'archivio dei registri (voce T-053 del piano di adeguamento; documento:
   docs/archivio.md).

   Libro mastro, § 1.1 (condizione 2: file cifrati sul dispositivo della redazione prima del caricamento, così che Bunny
   conservi soltanto contenuti illeggibili) e § 18.3 (strumento di cifratura: decisione del 17/11/2026, QB-7, strada 2,
   la password di apertura del programma dei fogli di calcolo). Decisione del 27/11/2026 (n. 1): l'archivio accetta i file
   Excel (.xlsx) e PDF chiusi con una vera password di apertura, con la cifratura AES a 128, 192 o 256 bit, e rifiuta
   tutto il resto, dicendo perché.

   Il modulo guarda soltanto il contenitore del file, senza aprirlo e senza la password: non vede nessuna riga.
   - Excel. Un file .xlsx normale è un archivio ZIP di testi leggibili. Salvato con la password di apertura, il programma
     lo chiude in un altro contenitore (il formato «Compound File» di Microsoft, MS-CFB) che ha due parti con nomi fissi:
     «EncryptionInfo», la scheda della cifratura, ed «EncryptedPackage», il file vero, illeggibile (MS-OFFCRYPTO). Il
     modulo legge la scheda: la cifratura «agile» (Excel dal 2010, versione 4.4: un testo XML con l'algoritmo, la
     lunghezza della chiave, l'impronta e i giri) o quella «standard» (versioni 2.2-4.2: AES a 128-256 bit, SHA-1,
     50.000 giri fissi; la usa per esempio LibreOffice). Un vecchio file .xls sta nello stesso contenitore ma senza
     quelle due parti: la sua password usa RC4, che si aggira, e si rifiuta.
   - PDF. Un PDF con la password di apertura ha, nel «trailer» (la coda del file), il riferimento al dizionario di
     cifratura: il modulo lo legge (filtro «Standard», versione e revisione, filtro dei contenuti) e accetta soltanto AES
     (AESV2 a 128 bit, AESV3 a 256 bit); RC4 e i contenuti lasciati in chiaro si rifiutano.

   esamina(dati, nome) → {formato, cifrato, cifratura, motivo, dettaglio}
     formato: 'xlsx', 'pdf', 'xls', 'ods', 'csv', 'zip', 'office' (un altro documento Office cifrato) o 'altro';
     cifratura: {metodo: 'AES', bit, schema: 'agile' | 'standard' | 'pdf', impronta, giri, revisione} oppure null;
     motivo: '' se il file è cifrato come si deve; altrimenti 'chiaro' (non cifrato), 'debole' (cifratura che si
     aggira, come RC4), 'formato' (un formato che l'archivio non accetta), 'rovinato' (il contenitore non torna),
     'vuoto' (nessun byte).
   Il controllo lo fanno tutti e due i lati: l'app della redazione prima di mandare il file e lo sportello dell'archivio
   (sportelli/archivio.js) prima di scriverlo.

   Nel browser si trova in window.AGR_MODULI.fileCifrati; in Node (prove, sportello) con require(). */
(function (radice, fabbrica) {
  const m = fabbrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (radice.AGR_MODULI = radice.AGR_MODULI || {}).fileCifrati = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const CFB = [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1];
  const FINE = 0xFFFFFFFA;                 // i numeri di settore da qui in su chiudono una catena (MS-CFB, § 2.1)
  const MAX_VOCI = 4096, MAX_SETTORI = 1 << 22;
  const AES = { 0x660E: 128, 0x660F: 192, 0x6610: 256 }, RC4 = 0x6801;

  const byte = d => d instanceof Uint8Array ? d : d instanceof ArrayBuffer ? new Uint8Array(d) : ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : null;
  const u16 = (b, i) => b[i] | (b[i + 1] << 8), u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
  function guasto(dettaglio) { const e = new Error('file rovinato: ' + dettaglio); e.rovinato = true; return e; }
  const esito = (formato, motivo, dettaglio, cifratura) => ({ formato, cifrato: !!cifratura, cifratura: cifratura || null, motivo, dettaglio: dettaglio || '' });
  const estensione = nome => (String(nome || '').match(/\.([A-Za-z0-9]{1,8})$/) || ['', ''])[1].toLowerCase();

  /* ---------- Il contenitore di Office (MS-CFB) ---------- */
  function contenitore(b) {
    if (b.length < 512) throw guasto('intestazione corta');
    const sh = u16(b, 0x1E);
    if (u16(b, 0x1C) !== 0xFFFE || (sh !== 9 && sh !== 12)) throw guasto('intestazione');
    const ss = 1 << sh, ms = 1 << u16(b, 0x20), nFat = u32(b, 0x2C), dir0 = u32(b, 0x30), taglio = u32(b, 0x38), mf0 = u32(b, 0x3C), difat0 = u32(b, 0x44);
    if (ms !== 64 || nFat > MAX_SETTORI / (ss / 4) || taglio !== 4096) throw guasto('intestazione');
    const settore = n => { const o = (n + 1) * ss; if (n >= FINE || o >= b.length) throw guasto('settore fuori dal file'); return o; };
    const quattro = (o, n) => { const v = []; for (let i = 0; i < n; i++) v.push(o + i * 4 + 4 <= b.length ? u32(b, o + i * 4) : FINE + 4); return v; };
    /* la tabella dei settori (FAT): i primi 109 settori nell'intestazione, gli altri nella catena DIFAT */
    const fs = quattro(0x4C, 109).slice(0, nFat);
    for (let d = difat0, giri = 0; fs.length < nFat && d < FINE; giri++) {
      if (giri > MAX_SETTORI) throw guasto('catena DIFAT');
      const o = settore(d), v = quattro(o, ss / 4); fs.push(...v.slice(0, ss / 4 - 1).slice(0, nFat - fs.length)); d = v[ss / 4 - 1];
    }
    if (fs.length < nFat) throw guasto('tabella dei settori incompleta');
    const fat = []; for (const s of fs) fat.push(...quattro(settore(s), ss / 4));
    function catena(inizio, tab) {
      const l = [], visti = new Set();
      for (let s = inizio; s < FINE; s = tab[s]) {
        if (s >= tab.length || visti.has(s) || l.length > MAX_SETTORI) throw guasto('catena di settori');
        visti.add(s); l.push(s);
      }
      return l;
    }
    /* la cartella: voci di 128 byte con nome, tipo, figli e primo settore */
    const voci = [];
    for (const s of catena(dir0, fat)) {
      const o = settore(s);
      for (let k = 0; k + 128 <= ss && voci.length < MAX_VOCI; k += 128) {
        const q = o + k, ln = u16(b, q + 64), n = [];
        for (let i = 0; i + 1 < Math.min(ln, 64) - 1; i += 2) n.push(u16(b, q + i));
        voci.push({ nome: String.fromCharCode(...n), tipo: b[q + 66], sx: u32(b, q + 68), dx: u32(b, q + 72), figlio: u32(b, q + 76), inizio: u32(b, q + 116), dim: u32(b, q + 120), alto: u32(b, q + 124) });
      }
    }
    if (!voci.length || voci[0].tipo !== 5) throw guasto('manca la radice');
    /* i figli della radice: un albero di voci (sinistra, destra) */
    const figli = new Map(), pila = [voci[0].figlio], visti = new Set();
    while (pila.length) {
      const i = pila.pop();
      if (i >= FINE || i === 0xFFFFFFFF) continue;
      if (i >= voci.length || visti.has(i)) throw guasto('albero della cartella');
      visti.add(i); const v = voci[i]; figli.set(v.nome, v); pila.push(v.sx, v.dx);
    }
    function leggi(v, max) {
      if (v.alto || v.dim > max) throw guasto('parte troppo grande');
      const out = new Uint8Array(v.dim);
      if (v.dim < taglio) {
        /* le parti piccole stanno nel «mini stream», a pezzi di 64 byte */
        const mini = catena(voci[0].inizio, fat), mfat = [];
        for (const s of catena(mf0, fat)) mfat.push(...quattro(settore(s), ss / 4));
        let p = 0;
        for (const m of catena(v.inizio, mfat)) {
          if (p >= v.dim) break;
          const pos = m * ms, s = mini[Math.floor(pos / ss)];
          if (s === undefined) throw guasto('mini stream');
          const o = settore(s) + (pos % ss), n = Math.min(ms, v.dim - p);
          if (o + n > b.length) throw guasto('mini stream');
          out.set(b.subarray(o, o + n), p); p += n;
        }
        if (p < v.dim) throw guasto('parte tagliata');
      } else {
        let p = 0;
        for (const s of catena(v.inizio, fat)) {
          if (p >= v.dim) break;
          const o = settore(s), n = Math.min(ss, v.dim - p, b.length - o);
          out.set(b.subarray(o, o + n), p); p += n;
        }
        if (p < v.dim) throw guasto('parte tagliata');
      }
      return out;
    }
    return { figli, leggi };
  }
  /* la scheda della cifratura di Office (MS-OFFCRYPTO, § 2.3.4.10 «agile» e § 2.3.4.5 «standard») */
  function schedaOffice(info) {
    if (info.length < 8) throw guasto('scheda della cifratura');
    const mag = u16(info, 0), min = u16(info, 2);
    if (mag === 4 && min === 4) {
      const xml = new TextDecoder().decode(info.subarray(8));
      const attr = t => { const o = {}; for (const m of String(t || '').matchAll(/([A-Za-z]+)="([^"]*)"/g)) o[m[1]] = m[2]; return o; };
      const dati = attr((xml.match(/<keyData\b([^>]*)>/) || [])[1]);
      const chiave = attr((xml.match(/<(?:\w+:)?encryptedKey\b([^>]*)>/) || [])[1]);
      if (!/<keyEncryptor\b[^>]*\buri="[^"]*keyEncryptor\/password"/.test(xml) || !chiave.cipherAlgorithm) return { motivo: 'formato', dettaglio: 'cifratura senza password (con un certificato)' };
      if (dati.cipherAlgorithm !== 'AES' || chiave.cipherAlgorithm !== 'AES') return { motivo: 'debole', dettaglio: 'algoritmo ' + (dati.cipherAlgorithm || chiave.cipherAlgorithm || '?') };
      const bit = +chiave.keyBits, giri = +chiave.spinCount;
      if (![128, 192, 256].includes(bit) || +dati.keyBits !== bit) throw guasto('lunghezza della chiave');
      return { cifratura: { metodo: 'AES', bit, schema: 'agile', impronta: (chiave.hashAlgorithm || '').replace(/^SHA(\d)/, 'SHA-$1'), giri: Number.isFinite(giri) ? giri : 0 } };
    }
    if ([2, 3, 4].includes(mag) && min === 2) {
      if (info.length < 32) throw guasto('scheda della cifratura');
      const flag = u32(info, 4), alg = u32(info, 20), aes = !!(flag & 0x20);
      if (alg === RC4 || (!aes && alg === 0)) return { motivo: 'debole', dettaglio: 'RC4' };
      const bit = alg === 0 ? 128 : AES[alg];
      if (!aes || !bit) throw guasto('algoritmo');
      return { cifratura: { metodo: 'AES', bit, schema: 'standard', impronta: 'SHA-1', giri: 50000 } };
    }
    if ((mag === 3 || mag === 4) && min === 3) return { motivo: 'formato', dettaglio: 'cifratura «estensibile», non usata dai programmi di oggi' };
    throw guasto('versione della scheda ' + mag + '.' + min);
  }
  function office(b, ext) {
    const c = contenitore(b);
    const info = c.figli.get('EncryptionInfo'), pacco = c.figli.get('EncryptedPackage');
    if (!info || !pacco) {
      if (c.figli.has('Workbook') || c.figli.has('Book')) return esito('xls', 'formato', 'formato Excel 97-2003 (.xls)');
      return esito('altro', 'formato', 'documento Office di un altro tipo');
    }
    if (info.tipo !== 2 || pacco.tipo !== 2 || pacco.dim < 8 + 16) throw guasto('parti della cifratura');
    const s = schedaOffice(c.leggi(info, 65536)), formato = ext === 'xlsx' ? 'xlsx' : 'office';
    return s.cifratura ? esito(formato, '', '', s.cifratura) : esito(formato, s.motivo, s.dettaglio);
  }

  /* ---------- PDF ---------- */
  /* toglie dal testo le stringhe letterali (con le parentesi annidate e i caratteri preceduti da «\») e quelle
     esadecimali, lasciando i dizionari «<< >>»: così un byte qualunque dentro le stringhe della cifratura non si
     scambia per una chiave del dizionario */
  function senzaStringhe(t) {
    let o = '', i = 0;
    while (i < t.length) {
      const c = t[i];
      if (c === '(') {
        let liv = 1; i++;
        while (i < t.length && liv) { const d = t[i]; if (d === '\\') i += 2; else { if (d === '(') liv++; else if (d === ')') liv--; i++; } }
        o += '()';
      } else if (c === '<' && t[i + 1] !== '<') { const j = t.indexOf('>', i); i = j < 0 ? t.length : j + 1; o += '<>'; }
      else if (c === '<') { o += '<<'; i += 2; } else { o += c; i++; }
    }
    return o;
  }
  /* il dizionario che comincia in t alla posizione i («<<…>>», con quelli annidati) */
  function dizionario(t, i) {
    const a = t.indexOf('<<', i); if (a < 0) return null;
    let liv = 0;
    for (let k = a; k < t.length - 1; k++) {
      if (t[k] === '<' && t[k + 1] === '<') { liv++; k++; } else if (t[k] === '>' && t[k + 1] === '>') { liv--; k++; if (!liv) return t.slice(a, k + 1); }
    }
    return null;
  }
  function pdf(b) {
    let t = ''; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
    const coda = t.slice(-2048), m = coda.match(/startxref\s+(\d+)\s+%%EOF\s*$/) || [...coda.matchAll(/startxref\s+(\d+)/g)].pop();
    if (!m) throw guasto('manca startxref');
    const off = +m[1]; if (off >= t.length) throw guasto('startxref fuori dal file');
    /* la coda: dopo la tabella «xref» c'è il «trailer»; nei PDF più nuovi la tabella è un oggetto XRef con il suo dizionario */
    let trailer = null;
    if (/^\s*xref\b/.test(t.slice(off, off + 20))) { const k = t.indexOf('trailer', off); trailer = k < 0 ? null : dizionario(t, k); }
    else if (/^\s*\d+\s+\d+\s+obj\b/.test(t.slice(off, off + 40))) trailer = dizionario(t, off);
    if (!trailer) throw guasto('manca il trailer');
    const tr = senzaStringhe(trailer), rif = tr.match(/\/Encrypt\s+(\d+)\s+(\d+)\s+R\b/);
    let diz = null;
    if (rif) {
      const re = new RegExp('(^|[^0-9])' + rif[1] + '\\s+' + rif[2] + '\\s+obj\\b', 'g'); let ultimo = -1;
      for (const x of t.matchAll(re)) ultimo = x.index;
      if (ultimo < 0) throw guasto('manca il dizionario di cifratura');
      diz = dizionario(t, ultimo);
    } else if (/\/Encrypt\s*<</.test(tr)) diz = dizionario(tr, tr.indexOf('/Encrypt'));
    if (!diz) return esito('pdf', 'chiaro', 'il PDF non ha una password di apertura');
    const d = senzaStringhe(diz), nome = re => (d.match(re) || [])[1];
    if (nome(/\/Filter\s*\/(\w+)/) !== 'Standard') return esito('pdf', 'formato', 'cifratura senza password (con un certificato)');
    const v = +nome(/\/V\s+(\d+)/), r = +nome(/\/R\s+(\d+)/);
    if (v === 1 || v === 2 || v === 3) return esito('pdf', 'debole', 'RC4');
    if (v !== 4 && v !== 5) throw guasto('versione della cifratura');
    const filtro = nome(/\/StmF\s*\/(\w+)/) || 'Identity';
    if (filtro === 'Identity') return esito('pdf', 'chiaro', 'i contenuti del PDF non sono cifrati');
    const cf = d.match(new RegExp('/' + filtro + '\\s*<<([^>]*)>>')), metodo = cf && (cf[1].match(/\/CFM\s*\/(\w+)/) || [])[1];
    if (metodo === 'V2') return esito('pdf', 'debole', 'RC4');
    if (metodo === 'None') return esito('pdf', 'chiaro', 'i contenuti del PDF non sono cifrati');
    if (metodo === 'AESV2' && v === 4) return esito('pdf', '', '', { metodo: 'AES', bit: 128, schema: 'pdf', revisione: r });
    if (metodo === 'AESV3' && v === 5) return esito('pdf', '', '', { metodo: 'AES', bit: 256, schema: 'pdf', revisione: r });
    throw guasto('filtro di cifratura');
  }

  function esamina(dati, nome) {
    const b = byte(dati), ext = estensione(nome);
    if (!b) throw new Error('file cifrati: servono i byte del file');
    if (!b.length) return esito('altro', 'vuoto', 'il file è vuoto');
    try {
      if (CFB.every((x, i) => b[i] === x)) return office(b, ext);
      if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2D) return pdf(b);
      if (b[0] === 0x50 && b[1] === 0x4B && b[2] === 0x03 && b[3] === 0x04) {
        if (ext === 'xlsx') return esito('xlsx', 'chiaro', 'il file Excel non ha una password di apertura');
        if (ext === 'ods') return esito('ods', 'formato', 'formato di LibreOffice (.ods)');
        return esito('zip', 'formato', 'archivio compresso');
      }
      if (ext === 'csv') return esito('csv', 'formato', 'un CSV è testo semplice e non si può cifrare');
      return esito('altro', 'formato', 'formato non riconosciuto');
    } catch (e) {
      if (e && e.rovinato) return esito(ext === 'pdf' ? 'pdf' : ext === 'xlsx' ? 'xlsx' : 'altro', 'rovinato', e.message);
      throw e;
    }
  }
  /* come si dice a una persona: «AES a 256 bit · SHA-512 · 100.000 giri» */
  function descrivi(c) {
    if (!c) return '';
    const p = ['AES a ' + c.bit + ' bit'];
    if (c.schema === 'pdf') p.push('PDF' + (c.revisione ? ', revisione ' + c.revisione : ''));
    else { if (c.impronta) p.push(c.impronta); if (c.giri) p.push(String(c.giri).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' giri'); p.push(c.schema === 'agile' ? 'cifratura «agile» di Office' : 'cifratura «standard» di Office'); }
    return p.join(' · ');
  }

  return { esamina, descrivi };
});

/* I viaggi nell'archiviazione: il conto che ogni sportello tiene per ogni richiesta che riceve (15/12/2026, giorno 4
   della Fase 2: voce T-065 del piano di adeguamento; documenti: sportelli/montati/LEGGIMI.md, «Il tetto dei cinquanta
   viaggi», e docs/sportello-pubblicazione.md).

   Bunny ammette al più 50 richieste verso l'esterno per ogni richiesta ricevuta da uno script: la cinquantunesima è
   respinta, e lo script si ferma dove si trova, magari a metà di un lavoro. Ogni lettura, scrittura, cancellazione o
   elenco nell'archiviazione è una di quelle richieste: qui si chiama «viaggio». Misura del 14/12/2026 con lo sportello
   degli eventi: una pubblicazione che deve riscrivere quaranta quadranti chiedeva novantuno viaggi; leggere il registro
   delle fonti ne chiedeva uno per busta, la copia di sicurezza uno per file.

   Per questo ogni sportello conta i viaggi che fa per ogni richiesta ricevuta e non comincia un lavoro che non potrebbe
   finire: i lavori che possono essere lunghi si fanno a passi, e ogni risposta dice a chi chiede che cosa resta.

   conta(deposito, tetto) → {deposito, spesi(), liberi(), azzera(), tetto}
     deposito: lo stesso deposito ({leggi, scrivi, togli, elenca}), con i quattro gesti contati;
     azzera(): da chiamare all'arrivo di ogni richiesta, prima di toccare l'archiviazione;
     spesi(): i viaggi fatti da azzera() in poi. Se il deposito conta da sé le richieste vere, ritentativi compresi
       (sportelli/deposito-bunny.js: fatte()), vale il suo conto; altrimenti si contano i gesti;
     liberi(): quanti viaggi restano a questa richiesta, tolta la RISERVA;
     tetto: il limite di chi fa girare lo sportello (Bunny: 50). Lo sportello di prova nel browser usa lo stesso, così
       si comporta allo stesso modo; le prove possono darne uno più basso, mai sotto MINIMO.

   La RISERVA sono i viaggi lasciati da parte per i ritentativi: un rifiuto passeggero dell'archiviazione costa fino a
   due viaggi in più per gesto (tre tentativi in tutto). Chi lavora a passi comincia un gesto soltanto se liberi() dice
   che ne restano; nel caso peggiore l'ultimo gesto e quello che chiude il lavoro vengono ritentati tutti e due fino in
   fondo: quattro viaggi in più del previsto, che stanno nella riserva.

   Nel browser e dentro Bunny si trova in AGR_MODULI.viaggi (prima dei file degli sportelli); in Node con require(). */
(function (radice, fabbrica) {
  const m = fabbrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (radice.AGR_MODULI = radice.AGR_MODULI || {}).viaggi = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TETTO = 50;      // il limite di Bunny Edge Scripting per ogni richiesta ricevuta (documentazione letta il 14/12/2026)
  const RISERVA = 6;     // viaggi tenuti da parte per i ritentativi
  const MINIMO = 30;     // sotto questo tetto la parte fissa di una pubblicazione non ci starebbe

  function conta(base, tetto) {
    if (!base) throw new Error('sportello: manca il deposito');
    const limite = Number.isInteger(tetto) && tetto >= MINIMO ? tetto : TETTO, bilancio = limite - RISERVA;
    let gesti = 0, partenza = 0;
    const suoConto = typeof base.fatte === 'function';
    const contato = gesto => (...a) => { gesti++; return base[gesto](...a); };
    const spesi = () => (suoConto ? base.fatte() - partenza : gesti);
    return {
      deposito: { leggi: contato('leggi'), scrivi: contato('scrivi'), togli: contato('togli'), elenca: contato('elenca') },
      spesi, liberi: () => bilancio - spesi(),
      azzera() { gesti = 0; partenza = suoConto ? base.fatte() : 0; },
      tetto: limite
    };
  }

  return { TETTO, RISERVA, MINIMO, conta };
});

/* Lo sportello dell'archivio dei registri (voce T-053 del piano di adeguamento; documento: docs/archivio.md).

   Libro mastro, § 1.1 (le tre condizioni dell'archivio: uno spazio riservato, separato e non raggiungibile dal pubblico;
   file cifrati sul dispositivo della redazione prima del caricamento; una copia fuori da Bunny), § 18.3 (QB-7, strada 2,
   decisione del 17/11/2026: i registri si cifrano con la password di apertura del programma dei fogli di calcolo e si
   depositano dalla sezione «Archivio» dell'app della redazione, con la firma, che rifiuta i file in chiaro e non apre
   mai i registri; fino al lancio la sola copia corrente, strada a), § 18.4 (i nomi dei file), § 18.2 (gli allegati),
   cap. 22 (il registro delle fonti scritto dall'app usa lo stesso deposito), § 2.4 («Le chiavi»: la password
   dell'account Bunny non serve a depositare).

   Una sola porta, firmata: risponde soltanto ai pacchetti firmati da un dispositivo della Redazione, con il pacchetto e
   le regole dello sportello di pubblicazione (sorgenti/moduli/pacchetto.js; decisione del 23/11/2026: cinque minuti;
   cinque firme sbagliate in un quarto d'ora fermano quel dispositivo per quindici minuti; gli estranei sono rifiutati
   subito, senza contare nulla). Le operazioni (decisioni del 27/11/2026, nn. 2-5):
   - «archivia»: deposita un file già cifrato. Il file viaggia accanto al pacchetto, nella stessa richiesta
     ({pacchetto, dati}): il pacchetto firmato porta nome, dimensione e impronta SHA-256 del file, così la firma copre
     anche il file senza che il file debba stare dentro il pacchetto (che ha un limite di 2 milioni di caratteri). Lo
     sportello controlla il nome (§ 18.4), la dimensione (al più 10 MB) e il numero dei file (al più 1.000), l'impronta e
     la cifratura (sorgenti/moduli/file-cifrati.js: Excel e PDF con AES, decisione n. 1); un file con lo stesso nome di
     uno già depositato lo sostituisce soltanto se il pacchetto lo chiede («sostituisci»), perché fino al lancio
     nell'archivio c'è la sola copia corrente (§ 18.3, strada a);
   - «elenca»: l'elenco dei file con dimensione, impronta, cifratura, ora e dispositivo, e il numero delle buste del
     registro delle fonti scritte dall'app (decisione n. 3: le buste viaggiano con la pubblicazione e restano nel
     riservato dello sportello di pubblicazione, nella stessa zona; qui si mostrano e si riscaricano);
   - «scarica»: un file, così com'è (cifrato), oppure le buste del registro delle fonti, a pagine;
   - «togli»: toglie un file (un allegato scaduto con la sua voce, § 18.6; un file depositato per errore);
   - «codice»: il prossimo codice FS (fonti) o NP (richieste non pubblicate) del registro delle fonti (decisione n. 4):
     due dispositivi non danno mai lo stesso codice (§ 18.4: i codici non si riusano). Il dispositivo manda il primo
     numero che conosce come libero («almeno»): il contatore va avanti, mai indietro, così un codice scritto a mano o
     dato prima non torna.
   Lo sportello non apre mai i file: li conserva così come arrivano, in base64 dentro un piccolo file JSON con le sue
   informazioni, nella zona riservata, sotto riservato/archivio/.

   Qui c'è soltanto la logica, uguale dovunque giri: su Bunny la avvolge sportelli/bunny-archivio.js (Fase 2, T-065); in
   Fase 1 gira dentro il browser dell'app della redazione, nello sportello di prova, con lo stesso archivio finto degli
   altri sportelli. Chi la avvolge le dà deposito {leggi, scrivi, togli, elenca}, ora, cripto, pacchetto, file (il
   modulo dei file cifrati) e nome (il nome del servizio, con cui cominciano i nomi dei registri).

   Nel browser si trova in window.AGR_MODULI.archivioSportello (dopo pacchetto.js, file-cifrati.js e
   sportelli/viaggi.js); in Node con require(). */
(function (radice, fabbrica) {
  const nodo = typeof module === 'object' && module.exports && typeof require === 'function';
  const M = nodo ? { pacchetto: require('../sorgenti/moduli/pacchetto.js'), file: require('../sorgenti/moduli/file-cifrati.js'), viaggi: require('./viaggi.js') } : (radice.AGR_MODULI || {});
  const m = fabbrica(M.pacchetto, M.file || M.fileCifrati, M.viaggi, radice);
  if (nodo) module.exports = m;
  else (radice.AGR_MODULI = radice.AGR_MODULI || {}).archivioSportello = m;
})(typeof self !== 'undefined' ? self : this, function (P0, F0, V, radice) {
  'use strict';
  if (!V) throw new Error('sportello dell\'archivio: serve prima viaggi.js');

  const VERSIONE = 1;
  const LIMITI = { dimensione: 10 * 1024 * 1024, numero: 1000 };   // decisione del 27/11/2026, n. 5
  const TENTATIVI = 5, QUARTO_MS = 15 * 6e4, FERMO_MS = 15 * 6e4;    // come lo sportello di pubblicazione
  const MAX_PAGINA = 3e6;                  // caratteri di buste in una risposta di «scarica»
  const PRE = 'riservato/archivio/', RIGHE = 'riservato/registro/righe/';
  const F = { chiavi: 'riservato/chiavi.json', elenco: PRE + 'elenco.json', file: PRE + 'file/', codici: PRE + 'codici.json', visti: PRE + 'visti.json', tentativi: PRE + 'tentativi.json' };
  const TIPO_FILE = 'file-archivio';
  const NOME_COPIA = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-[0-9a-f]{8}$/;
  const IMPRONTA = /^[0-9a-f]{64}$/, B64 = /^[A-Za-z0-9_-]*$/;

  /* I nomi dei file (§ 18.4: «Agorapp_RegNN_Nome.xlsx», con il nome del servizio davanti; §§ 18.5 e 18.9: anagrafica ed
     elenchi; cap. 25: la sezione riservata delle segnalazioni ha un file suo). Gli allegati (§ 18.2) portano davanti il
     codice della voce a cui appartengono, per esempio «C-0007_risposta.pdf». I file di gestione delle attività (§ 2.6;
     piano, sezione 8: «depositabili, se cifrati, con lo strumento di T-053»), che il libro mastro non nomina, si chiamano
     «<nome>_Gestione_<descrizione>.xlsx» (scelta del 27/11/2026, da annotare nel libro mastro). */
  const REGISTRI = [
    ['Reg19_Decisioni', 'Registro delle decisioni (cap. 19)'], ['Reg20_Questioni_aperte', 'Registro delle questioni aperte (cap. 20)'], ['Reg21_Trattamenti', 'Registro dei trattamenti (cap. 21)'],
    ['Reg22_Fonti', 'Registro delle fonti (cap. 22)'], ['Reg23_Consensi', 'Registro dei consensi (cap. 23)'], ['Reg24_Esclusioni', 'Registro delle esclusioni editoriali (cap. 24)'],
    ['Reg25_Segnalazioni', 'Registro delle segnalazioni (cap. 25)'], ['Reg25_Sezione_riservata', 'Sezione riservata delle segnalazioni (cap. 25)'], ['Reg26_Richieste', 'Registro delle richieste (cap. 26)'],
    ['Reg27_Violazioni', 'Registro delle violazioni (cap. 27)'], ['Reg28_Servizi_esterni', 'Registro dei servizi esterni (cap. 28)'], ['Reg28bis_Accessibilita', 'Registro dell’accessibilità (cap. 28-bis)']];
  const COLLEGATI = [['Anagrafica_registri', 'Anagrafica dei registri (§ 18.5)'], ['Elenco_contatti', 'Elenco dei contatti della Direzione (§ 18.9)'], ['Elenco_beta_tester', 'Elenco dei beta-tester (§ 18.9)']];
  const PREFISSI = ['D', 'RI', 'CI', 'E', 'Q', 'VD', 'T', 'DES', 'FS', 'F', 'NP', 'C', 'X', 'CR', 'PR', 'S', 'A', 'AV', 'R', 'V', 'SE', 'ACC-S', 'ACC-G', 'ACC-V', 'ACC-O', 'P', 'K', 'BT'];
  const ALLEGATO = new RegExp('^(?:' + PREFISSI.join('|') + ')-\\d{4,5}_[A-Za-z0-9][A-Za-z0-9_-]{0,80}\\.(pdf|xlsx)$');
  const DESCRIZIONE = '[A-Za-z0-9][A-Za-z0-9_-]{0,60}';
  const escRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  /* tipoNome(nome, servizio) → {tipo: 'registro' | 'collegato' | 'gestione' | 'allegato', nome, etichetta, estensioni} o
     null. Un registro scritto con maiuscole diverse si riconosce e torna con il nome giusto. */
  function tipoNome(nome, servizio) {
    nome = String(nome || ''); const s = String(servizio || '');
    if (!s || nome.length > 120 || /[\/\\\u0000-\u001F\u007F]/.test(nome)) return null;
    for (const [tipo, l] of [['registro', REGISTRI], ['collegato', COLLEGATI]])
      for (const [n, etichetta] of l) { const giusto = s + '_' + n + '.xlsx'; if (nome.toLowerCase() === giusto.toLowerCase()) return { tipo, nome: giusto, etichetta, estensioni: ['xlsx'] }; }
    if (new RegExp('^' + escRe(s) + '_Gestione_' + DESCRIZIONE + '\\.xlsx$').test(nome)) return { tipo: 'gestione', nome, etichetta: 'File di gestione delle attività (§ 2.6)', estensioni: ['xlsx'] };
    const a = nome.match(ALLEGATO);
    if (a) return { tipo: 'allegato', nome, etichetta: 'Allegato della voce ' + nome.split('_')[0] + ' (§ 18.2)', estensioni: [a[1]] };
    return null;
  }
  const nomiFissi = servizio => REGISTRI.concat(COLLEGATI).map(([n, etichetta]) => ({ nome: servizio + '_' + n + '.xlsx', etichetta }));

  const iso = ms => new Date(ms).toISOString();
  function rifiuto(motivo, extra) { const e = new Error('archivio: ' + motivo); e.rifiuto = Object.assign({ motivo }, extra || {}); return e; }
  function daB64(s) {
    const t = atob(s.replace(/-/g, '+').replace(/_/g, '/')), b = new Uint8Array(t.length);
    for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i);
    return b;
  }
  const esadecimale = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');

  function crea(o) {
    const ora = o.ora || (() => Date.now()), P = o.pacchetto || P0, FC = o.file || F0, servizio = String(o.nome || '');
    const cripto = o.cripto || radice.crypto || (typeof globalThis === 'object' ? globalThis.crypto : null);
    const L = Object.assign({}, LIMITI, o.limiti || {});
    if (!o.deposito || !P || !FC || !servizio) throw new Error('sportello dell\'archivio: mancano deposito, pacchetto, modulo dei file o nome');
    /* il deposito con i viaggi contati (sportelli/viaggi.js, 15/12/2026): scaricare le buste del registro costa un viaggio
       per busta, e una richiesta ne ha pochi */
    const conto = V.conta(o.deposito, o.tetto), dep = conto.deposito, liberi = conto.liberi;
    const MAX_RICHIESTA = P.MAX_CARATTERI + Math.ceil(L.dimensione * 4 / 3) + 1000;
    /* Un file riservato che c'è ma non si legge, o che non ha la forma attesa (scrittura interrotta, guasto
       dell'archiviazione), non vale come un file che non c'è: lo sportello si ferma e dice quale file, invece di ripartire
       da vuoto. Prima, con l'elenco degli eventi rovinato, la pubblicazione seguente toglieva dall'archivio tutti gli altri
       eventi, e con il contatore rovinato un codice già dato tornava a un altro evento (controllo del 30/11/2026, difetto
       C-4). «tollera» vale soltanto per i file di servizio che durano poco (i numeri dei pacchetti già ricevuti e i tentativi errati):
       rovinati, ripartono da vuoti, perché fermarsi lì chiuderebbe lo sportello a tutti per un danno che passa da sé. */
    function illeggibile(p) { const e = new Error('sportello: file riservato illeggibile ' + p); e.illeggibile = p; return e; }
    async function leggiJson(p, d, tollera) {
      const t = await dep.leggi(p); if (t == null) return d;
      let v; try { v = JSON.parse(t); } catch (e) { if (tollera) return d; throw illeggibile(p); }
      const oggetto = !!v && typeof v === 'object', giusta = Array.isArray(d) ? Array.isArray(v) : oggetto && !Array.isArray(v);
      if (!giusta) { if (tollera) return d; throw illeggibile(p); }
      return v;
    }
    const scriviJson = (p, v) => dep.scrivi(p, JSON.stringify(v));
    const risposta = (stato, corpo) => ({ stato, corpo: Object.assign({ sportello: 'archivio', v: VERSIONE, ora: iso(ora()) }, corpo) });
    const no = (stato, motivo, extra) => risposta(stato, Object.assign({ esito: 'rifiutato', motivo }, extra || {}));
    const elenco = async () => { const e = await leggiJson(F.elenco, null); if (e == null) return { v: VERSIONE, file: {} }; if (!e.file || typeof e.file !== 'object' || Array.isArray(e.file)) throw illeggibile(F.elenco); return e; };
    const buste = async () => (await dep.elenca(RIGHE)).map(x => x.slice(RIGHE.length).replace(/\.json$/, '')).filter(n => NOME_COPIA.test(n)).sort();

    const OPERA = {
      async archivia(c, p, t, dati) {
        const tn = tipoNome(c.nome, servizio);
        if (!tn || tn.nome !== c.nome) throw rifiuto('nome');
        if (!Number.isInteger(c.dimensione) || c.dimensione < 1) throw rifiuto('forma');
        if (c.dimensione > L.dimensione) throw rifiuto('grande', { massimo: L.dimensione });
        if (typeof c.impronta !== 'string' || !IMPRONTA.test(c.impronta) || (c.sostituisci !== undefined && typeof c.sostituisci !== 'boolean')) throw rifiuto('forma');
        if (typeof dati !== 'string' || !B64.test(dati)) throw rifiuto('forma');
        const b = daB64(dati);
        if (b.length !== c.dimensione) throw rifiuto('forma');
        if (esadecimale(await cripto.subtle.digest('SHA-256', b)) !== c.impronta) throw rifiuto('impronta');
        const es = FC.esamina(b, c.nome), ext = c.nome.split('.').pop().toLowerCase();
        if (es.motivo) throw rifiuto('cifratura', { file: es.motivo, dettaglio: es.dettaglio });
        if (!tn.estensioni.includes(ext) || es.formato !== ext) throw rifiuto('cifratura', { file: 'formato', dettaglio: 'il contenuto non è un file .' + ext });
        const e = await elenco(), prima = e.file[c.nome];
        if (prima && !c.sostituisci) throw rifiuto('esiste', { quando: prima.quando, dispositivo: prima.dispositivo });
        if (!prima && Object.keys(e.file).length >= L.numero) throw rifiuto('troppi', { massimo: L.numero });
        const quando = iso(t), meta = { nome: c.nome, categoria: tn.tipo, dimensione: c.dimensione, impronta: c.impronta, cifratura: es.cifratura, quando, dispositivo: p.dispositivo };
        await scriviJson(F.file + c.nome + '.json', Object.assign({ tipo: TIPO_FILE, v: VERSIONE }, meta, { dati }));
        e.file[c.nome] = meta; await scriviJson(F.elenco, e);
        return { file: meta, sostituito: !!prima };
      },
      async elenca(c) {
        const e = await elenco(), n = await buste(), cod = await leggiJson(F.codici, {});
        return { file: Object.values(e.file).sort((a, b) => a.nome < b.nome ? -1 : 1), buste: { numero: n.length, ultima: n.length ? n[n.length - 1] : null },
          limiti: { dimensione: L.dimensione, numero: L.numero }, codici: { FS: cod.FS || 1, NP: cod.NP || 1 } };
      },
      async scarica(c) {
        if (c.buste === true) {
          if (c.dopo !== undefined && (typeof c.dopo !== 'string' || !NOME_COPIA.test(c.dopo))) throw rifiuto('forma');
          const tutte = await buste(), via = tutte.filter(n => !c.dopo || n > c.dopo), fuori = [];
          let n = 0;
          /* a pagine di al più tre milioni di caratteri e di tante buste quanti viaggi restano a questa richiesta
             (15/12/2026); «seguito» è l'ultima busta guardata, da rimandare come «dopo» */
          let seguito = null, altre = false;
          for (const nome of via) {
            if (seguito !== null && liberi() < 1) { altre = true; break; }
            const testo = await dep.leggi(RIGHE + nome + '.json');
            if (testo != null) {
              if (fuori.length && n + testo.length > MAX_PAGINA) { altre = true; break; }
              fuori.push({ nome, testo }); n += testo.length;
            }
            seguito = nome;
          }
          return { buste: fuori, altre, seguito: altre ? seguito : null };
        }
        if (!tipoNome(c.nome, servizio) || !(await elenco()).file[c.nome]) throw rifiuto('manca');
        const x = await leggiJson(F.file + c.nome + '.json', null);
        if (!x || x.tipo !== TIPO_FILE || x.nome !== c.nome) throw rifiuto('manca');
        return { file: { nome: x.nome, categoria: x.categoria, dimensione: x.dimensione, impronta: x.impronta, cifratura: x.cifratura, quando: x.quando, dispositivo: x.dispositivo }, dati: x.dati };
      },
      async togli(c) {
        const e = await elenco();
        if (!tipoNome(c.nome, servizio) || !e.file[c.nome]) throw rifiuto('manca');
        await dep.togli(F.file + c.nome + '.json'); delete e.file[c.nome]; await scriviJson(F.elenco, e);
        return { tolto: c.nome };
      },
      async codice(c) {
        if (!['FS', 'NP'].includes(c.serie) || (c.almeno !== undefined && (!Number.isInteger(c.almeno) || c.almeno < 1 || c.almeno > 9999))) throw rifiuto('forma');
        const cod = await leggiJson(F.codici, {}), n = Math.max(cod[c.serie] || 1, c.almeno || 1);
        if (n > 9999) throw rifiuto('codici');
        cod[c.serie] = n + 1; await scriviJson(F.codici, cod);
        return { codice: c.serie + '-' + String(n).padStart(4, '0') };
      }
    };

    /* ---------- La porta: una richiesta alla volta ---------- */
    async function tratta(testo) {
      conto.azzera();   // il conto dei viaggi nell'archiviazione riparte a ogni richiesta
      const t = ora();
      if (typeof testo !== 'string' || testo.length > MAX_RICHIESTA) return no(400, 'forma');
      let r; try { r = JSON.parse(testo); } catch (e) { return no(400, 'forma'); }
      /* la richiesta è il pacchetto, oppure {pacchetto, dati} quando porta un file */
      let pacchetto = r, dati;
      if (r && typeof r === 'object' && !Array.isArray(r) && 'pacchetto' in r) {
        if (Object.keys(r).some(k => k !== 'pacchetto' && k !== 'dati')) return no(400, 'forma');
        pacchetto = r.pacchetto; dati = r.dati;
      }
      let letto; try { letto = P.leggi(pacchetto); } catch (e) { return no(400, 'forma'); }
      const p = letto.pacchetto, c = letto.contenuto, imp = p.dispositivo.impronta;
      if (!Object.prototype.hasOwnProperty.call(OPERA, c.operazione)) return no(400, 'operazione');   // le operazioni degli altri sportelli
      if ((dati !== undefined) !== (c.operazione === 'archivia')) return no(400, 'forma');
      const chiavi = await leggiJson(F.chiavi, {});
      if ((chiavi.revocate || []).some(k => k.impronta === imp)) return no(403, 'revocata');
      const nota = (chiavi.ammesse || []).find(k => k.impronta === imp);
      if (!nota) return no(403, 'sconosciuto');
      /* Prima la firma, poi il fermo (controllo del 30/11/2026, difetto C-3): un pacchetto con la firma giusta passa
         sempre, e il fermo vale soltanto per i pacchetti con la firma sbagliata. Prima il fermo fermava anche la firma
         giusta: chi conosceva l'impronta di un dispositivo, che non è un segreto, poteva chiudergli la porta con cinque
         pacchetti finti ogni quarto d'ora. */
      if (!(await P.verifica(p, nota.pubblica, cripto))) {
        const tentativi = await leggiJson(F.tentativi, {}, true), mio = tentativi[imp] || { errori: [] };
        if (mio.fermo_fino > t) return no(429, 'fermo', { fino: iso(mio.fermo_fino) });
        mio.errori = (mio.errori || []).filter(x => x > t - QUARTO_MS).concat([t]);
        const fermo = mio.errori.length >= TENTATIVI;
        if (fermo) { mio.fermo_fino = t + FERMO_MS; mio.errori = []; }
        tentativi[imp] = mio; await scriviJson(F.tentativi, tentativi);
        return fermo ? no(429, 'fermo', { fino: iso(mio.fermo_fino) }) : no(401, 'firma');
      }
      if (Math.abs(t - Date.parse(p.quando)) > P.FINESTRA_MS) return no(400, 'tempo');
      const visti = await leggiJson(F.visti, {}, true);
      for (const k of Object.keys(visti)) if (!(visti[k] > t - 2 * P.FINESTRA_MS)) delete visti[k];
      if (visti[p.numero]) return no(409, 'ripetuto');
      visti[p.numero] = t; await scriviJson(F.visti, visti);
      try { return risposta(200, Object.assign({ esito: 'fatto', operazione: c.operazione }, await OPERA[c.operazione](c, p, t, dati))); }
      catch (e) { if (e && e.rifiuto) return risposta(422, Object.assign({ esito: 'rifiutato' }, e.rifiuto)); throw e; }
    }
    let coda = Promise.resolve();
    /* ricevi(testo della richiesta) → {stato, corpo}, come gli altri sportelli */
    function ricevi(testo) {
      const r = coda.then(() => tratta(testo));
      coda = r.catch(() => {});
      /* un file riservato illeggibile; l'archiviazione che respinge lo sportello (15/12/2026: quale spazio, che cosa si stava
         facendo, il codice della risposta; mai la password); ogni altro errore è un guasto */
      return r.catch(e => e && e.illeggibile ? risposta(500, { esito: 'rifiutato', motivo: 'illeggibile', file: e.illeggibile })
        : e && e.deposito ? risposta(502, { esito: 'rifiutato', motivo: 'deposito', spazio: e.deposito.spazio, che: e.deposito.che, codice: e.deposito.stato })
        : risposta(500, { esito: 'rifiutato', motivo: 'guasto' }));
    }
    return { ricevi };
  }

  return { VERSIONE, LIMITI, PRE, REGISTRI, COLLEGATI, PREFISSI, tipoNome, nomiFissi, crea };
});

/* L'archiviazione di Bunny vista dagli sportelli: il «deposito» dei tre involucri (15/12/2026, giorno 4 della Fase 2:
   voce T-065 del piano di adeguamento; documenti: sportelli/montati/LEGGIMI.md, docs/sportello-pubblicazione.md).

   Ogni sportello legge e scrive i suoi file nell'archiviazione di Bunny con quattro gesti: leggi, scrivi, togli, elenca.
   Fino al 15/12/2026 ognuno dei tre involucri (bunny-pubblicazione.js, bunny-segnalazioni.js, bunny-archivio.js) aveva
   la sua copia di questo codice. Ora è scritto una volta sola, qui, perché con l'allacciamento a Bunny sono emerse tre
   cose che devono valere per tutti allo stesso modo:

   1. Quando l'archiviazione respinge lo sportello, lo sportello lo deve dire. Prima usciva un «guasto» senza altro, e
      chi allacciava non poteva sapere se era sbagliata la password di uno spazio, il suo nome, o se l'archiviazione
      non rispondeva. Ora l'errore dice quale spazio («eventi» o «riservato»), che cosa lo sportello stava facendo e il
      codice della risposta; lo sportello lo riporta con il motivo «deposito». Mai la password, mai il nome dello spazio.
   2. Bunny a volte rifiuta un file per un momento («400 Unable to upload file», visto due volte il 15/12/2026 dal
      fattorino, su file diversi), e ogni servizio in rete ogni tanto risponde con un errore passeggero. Una richiesta
      respinta così si ritenta, fino a tre volte in tutto, con una breve pausa: scrivere lo stesso file con lo stesso
      contenuto, toglierlo o leggerlo si può ripetere senza danni. Un rifiuto della password (401, 403) non si ritenta.
   3. Bunny ammette al più 50 richieste verso l'esterno per ogni richiesta ricevuta da uno script. Il deposito conta
      quelle che fa davvero, ritentativi compresi (fatte()), così la logica dello sportello sa quante ne ha spese.

   crea({fetch, server, spazi, pronto, attesa}) → {leggi, prendi, scrivi, togli, elenca, fatte}
     fetch: la funzione che fa le richieste; server(): il nome del server dell'archiviazione;
     spazi: per ogni prefisso dei percorsi («pubblico/», «riservato/») {etichetta, nome(), chiave()}: come lo sportello
       chiama lo spazio nei messaggi, e il nome e la password dello spazio (letti al momento, dalle variabili e dai
       segreti dello script);
     pronto(): falso se manca una variabile o un segreto, e allora nessuna richiesta parte;
     attesa(ms): la pausa prima di ritentare (nelle prove, finta).
   La password di uno spazio parte soltanto verso «https://<server>/<nome di quello spazio>/…»: i controlli sul server
   (soltanto quelli dell'Unione europea) li fa l'involucro, con pronto().
   Dentro Bunny si trova in globalThis.AGR_MODULI.depositoBunny; in Node (prove) con require(). */
(function (radice, fabbrica) {
  const m = fabbrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (radice.AGR_MODULI = radice.AGR_MODULI || {}).depositoBunny = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TENTATIVI = 3;                        // quante volte in tutto si prova una richiesta respinta in modo passeggero
  const PAUSE_MS = [150, 450];                // le pause prima del secondo e del terzo tentativo
  const PASSEGGERI = [429, 500, 502, 503, 504];   // risposte che possono cambiare riprovando
  const dormi = ms => new Promise(r => { if (typeof setTimeout === 'function') setTimeout(r, ms); else r(); });

  /* L'errore del deposito: dice quale spazio, che cosa si stava facendo e il codice della risposta (0 = l'archiviazione
     non ha risposto). Non contiene mai la password né il nome dello spazio. */
  function errore(che, spazio, stato) {
    const e = new Error('sportello: il deposito non ha ' + che + ' nello spazio «' + spazio + '» (' + (stato || 'nessuna risposta') + ')');
    e.deposito = { spazio, che, stato: stato || 0 };
    return e;
  }

  function crea(o) {
    const spazi = o.spazi || {}, attesa = o.attesa || dormi;
    let fatte = 0;
    function dove(p) {
      const pre = Object.keys(spazi).find(k => String(p).startsWith(k));
      if (!pre || String(p).includes('..')) throw new Error('sportello: percorso fuori dagli spazi');
      if (o.pronto && !o.pronto()) throw new Error('sportello: configurazione incompleta');
      const s = spazi[pre];
      return { url: 'https://' + o.server() + '/' + s.nome() + '/' + p.slice(pre.length), chiave: s.chiave(), spazio: s.etichetta };
    }
    /* Una richiesta all'archiviazione, ritentata se il rifiuto è passeggero. accetta: i codici, oltre a quelli riusciti,
       che per questo gesto sono una risposta valida (404: il file, o la cartella, non c'è). */
    async function chiedi(p, che, opzioni, accetta) {
      const d = dove(p), metodo = (opzioni && opzioni.method) || 'GET';
      let stato = 0;
      for (let n = 0; n < TENTATIVI; n++) {
        if (n) await attesa(PAUSE_MS[n - 1] || PAUSE_MS[PAUSE_MS.length - 1]);
        fatte++;
        let r = null;
        try { r = await o.fetch(d.url, Object.assign({}, opzioni, { headers: Object.assign({}, (opzioni && opzioni.headers) || {}, { AccessKey: d.chiave }) })); }
        catch (e) { stato = 0; continue; }   // l'archiviazione non ha risposto: si ritenta
        if (r.ok || (accetta || []).includes(r.status)) return r;
        stato = r.status;
        /* 400 a chi scrive: il rifiuto passeggero di Bunny («Unable to upload file») */
        if (!(PASSEGGERI.includes(stato) || (stato === 400 && metodo === 'PUT'))) break;
      }
      throw errore(che, d.spazio, stato);
    }
    return {
      async leggi(p) { const r = await chiedi(p, 'letto', {}, [404]); return r.status === 404 ? null : r.text(); },
      /* un file così com'è, anche non di testo: la risposta dell'archiviazione, o null se il file non c'è (16/12/2026:
         il portiere dell'app della redazione consegna i file dell'app, sportelli/portiere.js) */
      async prendi(p) { const r = await chiedi(p, 'letto', {}, [404]); return r.status === 404 ? null : r; },
      async scrivi(p, t) { await chiedi(p, 'scritto', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: t }); },
      async togli(p) { await chiedi(p, 'tolto', { method: 'DELETE' }, [404]); },
      /* i file di una cartella, senza le sottocartelle: su Bunny l'elenco di una cartella non le comprende */
      async elenca(pre) {
        const r = await chiedi(pre, 'elencato', { headers: { accept: 'application/json' } }, [404]);
        if (r.status === 404) return [];
        return (await r.json()).filter(x => !x.IsDirectory).map(x => pre + x.ObjectName);
      },
      /* quante richieste all'archiviazione sono partite da quando lo script gira, ritentativi compresi */
      fatte: () => fatte
    };
  }

  return { TENTATIVI, PASSEGGERI, errore, crea };
});

const NOME = "Particity";

/* La versione del file montato: l'impronta del suo contenuto, scritta da strumenti/monta-sportello.mjs. */
const VERSIONE_SPORTELLO = "6eba6d962c63";
const amb = k => process.env[k] || '';
/* Dove gira lo script (13/12/2026, T-065). Lo sportello lavora soltanto su un nodo di Bunny che sta in uno Stato
   dell'Unione europea. Il luogo lo dice Bunny stesso allo script, con il modulo «bunny.net:functions» (dall'8/12/2026:
   server.zoneCode è la sigla del nodo, placement.location.country lo Stato del nodo, due lettere). Se lo Stato non è
   dell'Unione, o se Bunny non lo dice, lo sportello rifiuta ogni consegna con il motivo «luogo» e non tocca
   l'archiviazione: la password di uno spazio non parte. È la cintura; le bretelle sono il filtro «European Union (EU)
   only» sulla zona di consegna dello script, che fa arrivare le richieste soltanto ai nodi dell'Unione. Fuori da Bunny
   (prove automatiche) il modulo non esiste, e il luogo resta sconosciuto. */
const STATI_UE = ['AT', 'BE', 'BG', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'HU', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK'];
let nodoNoto = null;
async function nodo() {
  if (nodoNoto) return nodoNoto;
  let sigla = null, stato = null;
  try { const f = await import('bunny.net:functions'); sigla = (f.server && f.server.zoneCode) || null; stato = (f.placement && f.placement.location && f.placement.location.country) || null; } catch (e) { sigla = null; stato = null; }
  return (nodoNoto = { sigla, stato, unione: typeof stato === 'string' && STATI_UE.includes(stato.toUpperCase()) });
}
/* Il nodo che ha ricevuto la richiesta (request.bunny.pop, dall'8/12/2026): può essere diverso da quello che fa girare
   lo script, perché non tutti i nodi fanno girare gli script. Lo sportello lo dice soltanto, per il controllo dal browser. */
const entrata = request => { try { return (request.bunny && request.bunny.pop) || null; } catch (e) { return null; } };
/* Il server dell'archiviazione: soltanto quelli dell'Unione europea (Francoforte e Stoccolma), gli stessi del fattorino
   (strumenti/consegna-bunny.mjs). Senza la variabile SERVER_SPAZIO vale Francoforte. La password di uno spazio parte
   soltanto verso uno di questi due nomi: con un altro nome lo sportello non fa nessuna richiesta. */
const SERVER_AMMESSI = ['storage.bunnycdn.com', 'se.storage.bunnycdn.com'];
const server = () => amb('SERVER_SPAZIO') || SERVER_AMMESSI[0];
/* Che cosa manca, o non va, tra le variabili e i segreti dello script: soltanto i nomi, mai i valori. Finché l'elenco
   non è vuoto lo sportello rifiuta ogni richiesta con il motivo «configurazione» e non tocca l'archiviazione. */
const OBBLIGATORIE = ['SPAZIO_RISERVATO', 'CHIAVE_SPAZIO_RISERVATO', 'ORIGINE_REDAZIONE'];
const manca = () => OBBLIGATORIE.filter(k => !amb(k)).concat(SERVER_AMMESSI.includes(server()) ? [] : ['SERVER_SPAZIO']);
/* Il deposito: l'archiviazione di Bunny, nel solo spazio riservato. */
/* Il codice che fa le richieste all'archiviazione è lo stesso per i tre sportelli (sportelli/deposito-bunny.js): dice
   quale spazio ha respinto lo sportello, ritenta i rifiuti passeggeri e conta le richieste. */
const deposito = globalThis.AGR_MODULI.depositoBunny.crea({ fetch: (u, o) => fetch(u, o), server, pronto: () => !manca().length,
  spazi: { 'riservato/': { etichetta: 'riservato', nome: () => amb('SPAZIO_RISERVATO'), chiave: () => amb('CHIAVE_SPAZIO_RISERVATO') } } });
const M = globalThis.AGR_MODULI;
const sportello = M.archivioSportello.crea({ deposito, pacchetto: M.pacchetto, file: M.fileCifrati, nome: NOME });

async function gestisci(request) {
  const testa = { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': amb('ORIGINE_REDAZIONE'), vary: 'origin' };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: Object.assign({ 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600' }, testa) });
  /* prima di tutto: se manca una variabile o un segreto lo sportello lo dice, anche a chi apre il suo indirizzo dal browser */
  const m = manca(), n = await nodo();
  /* anche questa risposta dice il nodo: così, prima ancora di consegnare allo script le password, si controlla dal browser
     che giri su un nodo dell'Unione europea */
  if (m.length) return new Response(JSON.stringify({ esito: 'rifiutato', motivo: 'configurazione', manca: m, nodo: n, entrata: entrata(request) }), { status: 500, headers: testa });
  /* a chi apre l'indirizzo dal browser lo sportello dice quale sportello è e la versione del file montato: così si controlla
     che su Bunny ci sia il file del repository (sportelli/montati/); dice anche su quale nodo gira e da quale nodo
     è entrata la richiesta, così si controlla che siano nodi dell'Unione europea */
  if (request.method !== 'POST') return new Response(JSON.stringify({ esito: 'rifiutato', motivo: 'forma', sportello: 'archivio', versione: VERSIONE_SPORTELLO, nodo: n, entrata: entrata(request) }), { status: 405, headers: testa });
  /* fuori dall'Unione europea, o senza sapere dove gira, lo sportello non lavora e non tocca l'archiviazione */
  if (!n.unione) return new Response(JSON.stringify({ esito: 'rifiutato', motivo: 'luogo', nodo: n, entrata: entrata(request) }), { status: 503, headers: testa });
  const r = await sportello.ricevi(await request.text());
  return new Response(JSON.stringify(r.corpo), { status: r.stato, headers: testa });
}
BunnySDK.net.http.serve(gestisci);
