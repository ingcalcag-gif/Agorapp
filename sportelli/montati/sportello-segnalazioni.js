/* Particity · sportello delle segnalazioni · script di Bunny «sportello-segnalazioni» (https://sportello-segnalazioni.particity.it)
   FILE MONTATO, NON MODIFICARE A MANO: lo scrive strumenti/monta-sportello.mjs dai sorgenti del repository
   (sportelli/bunny-segnalazioni.js, sorgenti/moduli/segnalazione.js, sorgenti/moduli/pacchetto.js, sportelli/viaggi.js, sportelli/segnalazioni.js, sportelli/deposito-bunny.js).
   Si incolla così com'è nello script di Bunny. Versione dd10dba4badb: è l'impronta di questo file, e lo sportello la
   ripete a chi apre il suo indirizzo dal browser.
   Qui dentro non ci sono password né chiavi: stanno nelle variabili e nei segreti dello script, sul pannello di Bunny. */
/* Lo sportello delle segnalazioni su Bunny (Edge Scripting, script «standalone»): scritto e spento (voce T-051).
   Si accende con l'allacciamento (T-065), quando esistono l'account e le zone di Bunny (T-063, T-064); l'app passa dal
   messaggio di posta allo sportello solo dopo la prova del limite (T-071), con segnalazioni.sportello nella configurazione.

   Questo file è soltanto l'involucro: riceve la richiesta, passa il testo alla logica dello sportello
   (sportelli/segnalazioni.js, la stessa che in Fase 1 gira nello sportello di prova) e risponde. Lo strumento
   strumenti/monta-sportello.mjs ne fa un file solo (node strumenti/monta-sportello.mjs segnalazioni), mettendo al posto
   del segnaposto i moduli comuni (segnalazione, pacchetto, logica dello sportello).

   Che cosa gli serve, nelle variabili e nei segreti dello script su Bunny (mai nel codice, mai nel repository). I nomi
   sono quelli del fattorino: «spazio» è lo spazio di archiviazione (dall'11/12/2026; prima ZONA_… e STORAGE_HOST).
     SPAZIO_RISERVATO     variabile   il nome dello spazio riservato (chiavi ammesse, segnalazioni depositate)
     CHIAVE_SPAZIO_RISERVATO segreto  la password di quello spazio
     ORIGINE_APP          variabile   l'indirizzo da cui si apre l'app pubblica (porta aperta)
     ORIGINE_REDAZIONE    variabile   l'indirizzo da cui si apre l'app della redazione (porta firmata): il browser può
                                      scrivere soltanto da uno dei due
     SERVER_SPAZIO        variabile   facoltativa: il server dell'archiviazione, solo dell'Unione europea; senza, Francoforte
   Se una variabile o un segreto manca, lo sportello risponde «configurazione» con i nomi mancanti e non fa altro.
   Il lucchetto (la parte pubblica di cifratura della Redazione) sta in riservato/chiavi.json, lo stesso file dello
   sportello di pubblicazione, scritto dal Responsabile infrastruttura con il file delle parti pubbliche della
   schermata «Chiavi» (docs/segnalazioni.md).

   Lo sportello non legge l'indirizzo di chi scrive e non lo conserva; il limite uguale per tutti e il piccolo compito
   stanno nella logica; il limite per indirizzo, se serve, è una regola della zona di Bunny (T-064, T-071).

   Verificato sulla documentazione di Bunny letta il 13/12/2026: lo script riceve le richieste con
   BunnySDK.net.http.serve, legge variabili e segreti con process.env, sa dove gira con «bunny.net:functions». Da
   verificare sul servizio vero (T-065, T-071): due richieste arrivate nello stesso istante su due nodi (il conto del
   limite); che Bunny non tenga nei suoi registri il contenuto delle richieste. */
/* la riga d'importazione è quella dell'esempio di Bunny (pannello, 14/12/2026), con la versione fissata */
import * as BunnySDK from "npm:@bunny.net/edgescript-sdk@0.13.0";
import process from "node:process";

/* La segnalazione di un evento (voci T-050, T-051 e T-052 del piano di adeguamento; documento: docs/segnalazioni.md).

   Libro mastro, § 7.5, misura 3 (regole 1-8, strade a e b): il modulo «Segnala» nella scheda dell'evento indica l'evento
   con il suo identificativo, chiede il motivo tra cinque e una descrizione libera; email e nome sono facoltativi e servono
   solo a ricevere conferma ed esito; per i contenuti illeciti propone la dichiarazione di buona fede. Nessun
   identificativo del telefono; nulla resta sul telefono dopo l'invio. § 4.2 (invii volontari); § 11.4 (le richieste di
   adattamento arrivano anche dal modulo, con «Altro»).

   Questo modulo è scritto una volta sola e lo usano tutti e tre i lati:
   - l'app pubblica controlla la segnalazione, la chiude nella busta e risolve il piccolo compito prima dell'invio;
   - lo sportello delle segnalazioni (sportelli/segnalazioni.js) controlla la forma della busta e il compito;
   - l'app della redazione apre la busta con la chiave di cifratura del dispositivo (sorgenti/moduli/chiavi.js).

   La busta (strada a, decisione del 26/11/2026: chiude il telefono, il lucchetto lo dà lo sportello). Il telefono crea
   una coppia di chiavi usa e getta (ECDH P-256), ricava con la parte pubblica di cifratura della Redazione un segreto
   comune e, da quello, una chiave AES-GCM a 256 bit (HKDF-SHA-256); chiude il testo e butta la sua parte segreta. Nella
   busta viaggiano soltanto la sua parte pubblica usa e getta, il vettore iniziale e il testo chiuso: la riapre solo chi
   ha la parte segreta di cifratura della Redazione. Lo sportello e Bunny conservano un file illeggibile.

   Il piccolo compito (decisione del 26/11/2026, dubbio 4): prima dell'invio il telefono cerca un numero che, insieme
   all'ora data dallo sportello e all'impronta della busta, dia un'impronta SHA-256 che comincia con un certo numero di
   bit a zero. Per una persona è un'attesa breve; per chi volesse mandare migliaia di segnalazioni diventa lento. Il
   compito non dice nulla di chi scrive: lega soltanto la busta all'ora.

   Nel browser si trova in window.AGR_MODULI.segnalazione; in Node (prove, sportello) con require(). */
(function (radice, fabbrica) {
  const m = fabbrica(radice);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (radice.AGR_MODULI = radice.AGR_MODULI || {}).segnalazione = m;
})(typeof self !== 'undefined' ? self : this, function (radice) {
  'use strict';
  const VERSIONE = 1, TIPO_BUSTA = 'segnalazione-redazione';
  /* I cinque motivi del § 7.5, regola 2 (e della colonna «Motivo» del cap. 25), nell'ordine del modulo. */
  const MOTIVI = ['dati', 'annullato', 'nome', 'illecito', 'altro'];
  /* Con il motivo «nome» la domanda «Di chi è il nome?» è obbligatoria (decisione del 26/11/2026): il proprio nome è
     una richiesta sui propri dati, da evadere entro 48 ore (§ 3.13; cap. 26). */
  const CHI = ['mio', 'altro'];
  const MAX_DESCRIZIONE = 2000, MAX_EMAIL = 254, MAX_NOME = 100, MAX_TITOLO = 200;
  const MAX_DATI = 24000;                 // il testo chiuso, in base64 per indirizzi
  const INFO = 'segnalazione-redazione-v1';
  const ID = /^[a-z2-7]{16}-[a-z2-7]{8}$/;
  const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]+$/;
  const B64 = /^[A-Za-z0-9_-]+$/;
  const QUANDO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
  const cripto = c => c || radice.crypto || (typeof globalThis === 'object' ? globalThis.crypto : null);

  function b64(b) { b = new Uint8Array(b); let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function daB64(s) { const t = atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b; }
  /* testi: senza caratteri di controllo, tranne l'a capo; a capo sempre \n */
  const pulisci = (x, max) => String(x == null ? '' : x).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u2028\u2029]/g, ' ').trim().slice(0, max);
  const lunghezza = x => Array.from(String(x == null ? '' : x)).length;

  /* ---------- La segnalazione: forma e controllo ---------- */
  /* prepara(campi) → la segnalazione nella forma che viaggia: soltanto ciò che la persona ha scritto e l'evento. */
  function prepara(c) {
    c = c || {};
    const s = { v: VERSIONE, evento: { id: String(c.id || ''), titolo: pulisci(c.titolo, MAX_TITOLO) }, motivo: String(c.motivo || ''), descrizione: pulisci(c.descrizione, MAX_DESCRIZIONE) };
    if (s.motivo === 'nome') s.chi = String(c.chi || '');
    if (s.motivo === 'illecito') s.buonaFede = !!c.buonaFede;
    const email = pulisci(c.email, MAX_EMAIL).replace(/\s+/g, ''), nome = pulisci(c.nome, MAX_NOME).replace(/\s+/g, ' ');
    if (email) s.email = email;
    if (nome) s.nome = nome;
    return s;
  }
  /* controlla(segnalazione) → l'elenco dei campi da sistemare: evento, motivo, chi, descrizione, email, nome, forma. */
  function controlla(s) {
    const e = [];
    if (!s || typeof s !== 'object' || Array.isArray(s) || s.v !== VERSIONE) return ['forma'];
    const ammessi = ['v', 'evento', 'motivo', 'chi', 'buonaFede', 'descrizione', 'email', 'nome'];
    if (Object.keys(s).some(k => !ammessi.includes(k))) e.push('forma');
    const ev = s.evento;
    if (!ev || typeof ev !== 'object' || typeof ev.id !== 'string' || !ID.test(ev.id) || typeof ev.titolo !== 'string' || lunghezza(ev.titolo) > MAX_TITOLO || Object.keys(ev).some(k => k !== 'id' && k !== 'titolo')) e.push('evento');
    if (!MOTIVI.includes(s.motivo)) e.push('motivo');
    if (s.motivo === 'nome' ? !CHI.includes(s.chi) : s.chi !== undefined) e.push('chi');
    if (s.motivo === 'illecito' ? typeof s.buonaFede !== 'boolean' : s.buonaFede !== undefined) e.push('forma');
    if (typeof s.descrizione !== 'string' || lunghezza(s.descrizione) > MAX_DESCRIZIONE || ((s.motivo === 'illecito' || s.motivo === 'altro') && !s.descrizione.trim())) e.push('descrizione');
    if (s.email !== undefined && (typeof s.email !== 'string' || s.email.length > MAX_EMAIL || !EMAIL.test(s.email))) e.push('email');
    if (s.nome !== undefined && (typeof s.nome !== 'string' || !s.nome.trim() || lunghezza(s.nome) > MAX_NOME)) e.push('nome');
    return Array.from(new Set(e));
  }

  /* ---------- La busta ---------- */
  const ec = { name: 'ECDH', namedCurve: 'P-256' };
  async function chiaveDaSegreto(segreto, effimera, c) {
    const sub = cripto(c).subtle;
    const base = await sub.importKey('raw', segreto, 'HKDF', false, ['deriveKey']);
    return sub.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: effimera, info: new TextEncoder().encode(INFO) }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  /* cifra(segnalazione, lucchetto, cripto) → la busta {tipo, v, effimera, iv, dati}. lucchetto: la parte pubblica di
     cifratura della Redazione (65 byte, in base64 per indirizzi), data dallo sportello. */
  async function cifra(s, lucchetto, c) {
    const errori = controlla(s); if (errori.length) throw Object.assign(new Error('segnalazione: ' + errori.join(', ')), { motivo: 'forma', campi: errori });
    if (typeof lucchetto !== 'string' || !B64.test(lucchetto)) throw Object.assign(new Error('segnalazione: lucchetto'), { motivo: 'lucchetto' });
    const k = cripto(c), sub = k.subtle;
    const redazione = await sub.importKey('raw', daB64(lucchetto), ec, false, []);
    const mia = await sub.generateKey(ec, false, ['deriveBits']);
    const effimera = new Uint8Array(await sub.exportKey('raw', mia.publicKey));
    const segreto = await sub.deriveBits({ name: 'ECDH', public: redazione }, mia.privateKey, 256);
    const chiave = await chiaveDaSegreto(segreto, effimera, c), iv = k.getRandomValues(new Uint8Array(12));
    const dati = await sub.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(TIPO_BUSTA) }, chiave, new TextEncoder().encode(JSON.stringify(s)));
    const busta = { tipo: TIPO_BUSTA, v: VERSIONE, effimera: b64(effimera), iv: b64(iv), dati: b64(dati) };
    if (busta.dati.length > MAX_DATI) throw Object.assign(new Error('segnalazione: troppo lunga'), { motivo: 'lunga' });
    return busta;
  }
  function bustaValida(b) {
    return !!b && typeof b === 'object' && !Array.isArray(b) && b.tipo === TIPO_BUSTA && b.v === VERSIONE && Object.keys(b).every(k => ['tipo', 'v', 'effimera', 'iv', 'dati'].includes(k)) &&
      typeof b.effimera === 'string' && /^[A-Za-z0-9_-]{87}$/.test(b.effimera) && typeof b.iv === 'string' && /^[A-Za-z0-9_-]{16}$/.test(b.iv) &&
      typeof b.dati === 'string' && B64.test(b.dati) && b.dati.length >= 24 && b.dati.length <= MAX_DATI;
  }
  /* apri(busta, segreto, cripto) → la segnalazione. segreto(effimera in byte) → il segreto comune (256 bit), ricavato
     dalla parte segreta di cifratura del dispositivo della Redazione (segretoSegnalazione del modulo delle chiavi). Una busta rovinata,
     scritta per un'altra chiave o con un contenuto fuori forma dà l'errore con motivo «busta». */
  async function apri(busta, segreto, c) {
    const no = () => Object.assign(new Error('segnalazione: busta'), { motivo: 'busta' });
    if (!bustaValida(busta)) throw no();
    let s;
    try {
      const effimera = daB64(busta.effimera), chiave = await chiaveDaSegreto(await segreto(effimera), effimera, c);
      const testo = await cripto(c).subtle.decrypt({ name: 'AES-GCM', iv: daB64(busta.iv), additionalData: new TextEncoder().encode(TIPO_BUSTA) }, chiave, daB64(busta.dati));
      s = JSON.parse(new TextDecoder().decode(testo));
    } catch (e) { throw no(); }
    if (controlla(s).length) throw no();
    return s;
  }

  /* ---------- Il piccolo compito ---------- */
  /* SHA-256 scritto qui, senza attese: il compito ne calcola decine di migliaia di fila (FIPS 180-4). */
  const K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d,
    0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
    0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
  const W = new Uint32Array(64);
  function sha256(byte) {
    const n = byte.length, righe = ((n + 9 + 63) >> 6) << 6, m = new Uint8Array(righe);
    m.set(byte); m[n] = 0x80;
    const bit = n * 8; m[righe - 4] = bit >>> 24; m[righe - 3] = (bit >>> 16) & 255; m[righe - 2] = (bit >>> 8) & 255; m[righe - 1] = bit & 255;
    m[righe - 5] = Math.floor(n / 0x20000000) & 255;
    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a, h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    for (let o = 0; o < righe; o += 64) {
      for (let i = 0; i < 16; i++) W[i] = (m[o + 4 * i] << 24) | (m[o + 4 * i + 1] << 16) | (m[o + 4 * i + 2] << 8) | m[o + 4 * i + 3];
      for (let i = 16; i < 64; i++) {
        const a = W[i - 15], b = W[i - 2];
        const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3), s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7)), ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + W[i]) | 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10)), maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
    }
    const r = new Uint8Array(32), hs = [h0, h1, h2, h3, h4, h5, h6, h7];
    for (let i = 0; i < 8; i++) { r[4 * i] = hs[i] >>> 24; r[4 * i + 1] = (hs[i] >>> 16) & 255; r[4 * i + 2] = (hs[i] >>> 8) & 255; r[4 * i + 3] = hs[i] & 255; }
    return r;
  }
  const byte = t => new TextEncoder().encode(t);
  /* l'impronta della busta: i primi 32 caratteri (192 bit) dell'impronta SHA-256 dei suoi tre campi */
  const improntaBusta = b => b64(sha256(byte(b.effimera + '.' + b.iv + '.' + b.dati))).slice(0, 32);
  const zeri = h => { let n = 0; for (let i = 0; i < h.length; i++) { if (h[i] === 0) { n += 8; continue; } let x = h[i]; while (!(x & 0x80)) { n++; x <<= 1; } break; } return n; };
  const testoCompito = (quando, imp, n) => quando + '.' + imp + '.' + n.toString(36);
  /* verificaCompito(busta, {quando, n}, bit) → vero se il numero risolve il compito per quella busta e quell'ora */
  function verificaCompito(busta, compito, bit) {
    if (!compito || typeof compito !== 'object' || typeof compito.quando !== 'string' || !QUANDO.test(compito.quando) || !Number.isSafeInteger(compito.n) || compito.n < 0) return false;
    return zeri(sha256(byte(testoCompito(compito.quando, improntaBusta(busta), compito.n)))) >= bit;
  }
  /* risolvi(busta, quando, bit, fermo) → {quando, n}. Lavora a pezzi e lascia respirare la pagina tra un pezzo e
     l'altro; fermo() vero interrompe (il modulo è stato chiuso). */
  async function risolvi(busta, quando, bit, fermo) {
    const imp = improntaBusta(busta), pausa = () => new Promise(r => setTimeout(r, 0));
    for (let n = 0; n < Number.MAX_SAFE_INTEGER; n++) {
      if (zeri(sha256(byte(testoCompito(quando, imp, n)))) >= bit) return { quando, n };
      if ((n & 2047) === 2047) { await pausa(); if (fermo && fermo()) throw Object.assign(new Error('segnalazione: fermata'), { motivo: 'fermata' }); }
    }
    throw new Error('segnalazione: compito');
  }

  return { VERSIONE, TIPO_BUSTA, MOTIVI, CHI, MAX_DESCRIZIONE, MAX_EMAIL, MAX_NOME, MAX_DATI, ID, EMAIL, prepara, controlla, cifra, apri, bustaValida,
    sha256, improntaBusta, zeri, verificaCompito, risolvi };
});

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

/* Lo sportello delle segnalazioni (voce T-051 del piano di adeguamento; documento: docs/segnalazioni.md).

   Libro mastro, § 7.5, misura 3, strada a (scelta il 12/11/2026): il modulo «Segnala» chiude la segnalazione sul
   telefono con la chiave pubblica di cifratura della Redazione e la manda a questo piccolo programma, che la deposita
   nello spazio riservato; il programma limita gli invii senza conservare gli indirizzi e non aggiunge identificativi.
   Regola 4: nessun identificativo del telefono, nessun indirizzo IP registrato. Strada b (il messaggio di posta già
   compilato) resta il ponte finché lo sportello non è allacciato e provato (T-065, T-071).

   Lo sportello ha due porte.
   - La porta aperta, per chiunque, senza firma: «lucchetto» dà la parte pubblica di cifratura della Redazione e il
     piccolo compito; «deposita» riceve la busta chiusa con il compito risolto. Il lucchetto lo prende dall'elenco delle
     chiavi ammesse (riservato/chiavi.json), lo stesso dello sportello di pubblicazione: lo scrive il Responsabile
     infrastruttura con il file delle parti pubbliche della schermata «Chiavi», che contiene già la parte di cifratura
     (decisione del 26/11/2026, dubbio 1). Nel codice e nel repository non c'è nessuna chiave.
   - La porta firmata, per i soli dispositivi della Redazione, con il pacchetto firmato di sorgenti/moduli/pacchetto.js
     e le stesse regole dello sportello di pubblicazione (decisione del 23/11/2026: cinque minuti; cinque firme sbagliate
     in un quarto d'ora fermano quel dispositivo per quindici minuti; gli estranei sono rifiutati subito):
     «segnalazioni» restituisce le buste depositate, chiuse; «presa» toglie quelle prese in carico (decisione del
     26/11/2026, dubbio 8: dopo la presa in carico nello sportello non resta traccia).

   Il limite (decisione del 26/11/2026, dubbio 4): uguale per tutti, contato su tutte le segnalazioni insieme, senza sapere
   chi le manda: al più 20 in un'ora e 100 in un giorno, al più 300 in attesa di essere lette; ogni busta al più di
   24.000 caratteri (la descrizione al più di 2.000). In più il piccolo compito (sorgenti/moduli/segnalazione.js) con
   16 bit a zero: circa sessantamila tentativi, una frazione di secondo su un computer, uno o due secondi su un telefono.
   L'ora del compito la dà lo sportello con il lucchetto e vale dieci minuti; un compito già usato si rifiuta. Il limite
   per indirizzo, se serve, è una regola della zona di Bunny (T-064, T-071), che gli indirizzi li tratta già come
   responsabile: questo programma non li legge e non li conserva.

   Qui c'è soltanto la logica, uguale dovunque giri: su Bunny la avvolge sportelli/bunny-segnalazioni.js (Fase 2,
   T-065); in Fase 1 gira dentro il browser, nello sportello di prova (sul collegamento di prova l'app pubblica deposita,
   l'app della redazione legge), con lo stesso archivio finto dello sportello di pubblicazione. Chi la avvolge le dà
   deposito {leggi, scrivi, togli, elenca}, ora, cripto e, per la porta firmata, pacchetto (nell'app pubblica manca:
   lì serve solo la porta aperta).

   Nel browser si trova in window.AGR_MODULI.segnalazioniSportello (dopo segnalazione.js e sportelli/viaggi.js); in Node
   con require(). */
(function (radice, fabbrica) {
  const nodo = typeof module === 'object' && module.exports && typeof require === 'function';
  const M = nodo ? { segnalazione: require('../sorgenti/moduli/segnalazione.js'), pacchetto: require('../sorgenti/moduli/pacchetto.js'), viaggi: require('./viaggi.js') } : (radice.AGR_MODULI || {});
  const m = fabbrica(M.segnalazione, M.pacchetto, M.viaggi, radice);
  if (nodo) module.exports = m;
  else (radice.AGR_MODULI = radice.AGR_MODULI || {}).segnalazioniSportello = m;
})(typeof self !== 'undefined' ? self : this, function (S, P0, V, radice) {
  'use strict';
  if (!S || !V) throw new Error('sportello delle segnalazioni: servono prima segnalazione.js e viaggi.js');

  const VERSIONE = 1;
  const LIMITI = { ora: 20, giorno: 100, attesa: 300, bit: 16 };
  const ORA_MS = 36e5, GIORNO_MS = 864e5;
  const COMPITO_MS = 10 * 6e4;            // l'ora del compito vale dieci minuti
  const TENTATIVI = 5, QUARTO_MS = 15 * 6e4, FERMO_MS = 15 * 6e4;   // come lo sportello di pubblicazione
  const MAX_APERTA = 32000;               // una richiesta alla porta aperta più lunga non si legge nemmeno
  const PRE = 'riservato/segnalazioni/';
  const F = { chiavi: 'riservato/chiavi.json', arrivate: PRE + 'arrivate/', conti: PRE + 'conti.json', compiti: PRE + 'compiti.json', visti: PRE + 'visti.json', tentativi: PRE + 'tentativi.json' };
  const TIPO_ARRIVATA = 'segnalazione-arrivata';
  const NOME = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-[0-9a-f]{8}$/;
  const PUBBLICA = /^[A-Za-z0-9_-]{80,100}$/;
  const iso = ms => new Date(ms).toISOString();

  function crea(o) {
    const ora = o.ora || (() => Date.now()), P = o.pacchetto || P0 || null;
    const cripto = o.cripto || radice.crypto || (typeof globalThis === 'object' ? globalThis.crypto : null);
    const L = Object.assign({}, LIMITI, o.limiti || {});
    if (!o.deposito) throw new Error('sportello delle segnalazioni: manca il deposito');
    /* il deposito con i viaggi contati (sportelli/viaggi.js, 15/12/2026): leggere le segnalazioni in attesa costa un
       viaggio per segnalazione, e una richiesta ne ha pochi */
    const conto = V.conta(o.deposito, o.tetto), dep = conto.deposito, liberi = conto.liberi;
    /* Un file riservato che c'è ma non si legge, o che non ha la forma attesa (scrittura interrotta, guasto
       dell'archiviazione), non vale come un file che non c'è: lo sportello si ferma e dice quale file, invece di ripartire
       da vuoto. Prima, con l'elenco degli eventi rovinato, la pubblicazione seguente toglieva dall'archivio tutti gli altri
       eventi, e con il contatore rovinato un codice già dato tornava a un altro evento (controllo del 30/11/2026, difetto
       C-4). «tollera» vale soltanto per i file di servizio che durano poco (gli istanti di arrivo dell'ultimo giorno, i compiti già usati, i numeri dei pacchetti già ricevuti e i tentativi errati):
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
    const risposta = (stato, corpo) => ({ stato, corpo: Object.assign({ sportello: 'segnalazioni', v: VERSIONE, ora: iso(ora()) }, corpo) });
    const no = (stato, motivo, extra) => risposta(stato, Object.assign({ esito: 'rifiutato', motivo }, extra || {}));

    /* il lucchetto: la parte pubblica di cifratura delle chiavi ammesse (è la stessa per tutti i dispositivi; si prende la
       più recente), mai di una firma revocata */
    async function lucchetto() {
      const k = await leggiJson(F.chiavi, {}), revocate = new Set((k.revocate || []).map(x => x.impronta));
      const ok = (k.ammesse || []).filter(x => !revocate.has(x.impronta) && x.cifratura && typeof x.cifratura.pubblica === 'string' && PUBBLICA.test(x.cifratura.pubblica));
      ok.sort((a, b) => String(a.dal || '').localeCompare(String(b.dal || '')));
      const u = ok[ok.length - 1];
      return u ? { pubblica: u.cifratura.pubblica, impronta: u.cifratura.impronta || '' } : null;
    }

    /* ---------- La porta aperta ---------- */
    async function aperta(r, t) {
      if (r.operazione === 'lucchetto') {
        const l = await lucchetto();
        if (!l) return no(503, 'chiuso');
        return risposta(200, { esito: 'fatto', lucchetto: l, compito: { quando: iso(t), bit: L.bit } });
      }
      if (r.operazione !== 'deposita' || Object.keys(r).some(k => !['porta', 'operazione', 'busta', 'compito'].includes(k))) return no(400, 'forma');
      const b = r.busta, c = r.compito;
      if (!S.bustaValida(b) || !c || typeof c !== 'object' || Object.keys(c).some(k => k !== 'quando' && k !== 'n')) return no(400, 'forma');
      const q = Date.parse(c.quando);
      if (typeof c.quando !== 'string' || !Number.isFinite(q) || Math.abs(t - q) > COMPITO_MS) return no(400, 'tempo');
      if (!S.verificaCompito(b, c, L.bit)) return no(400, 'compito');
      /* un compito risolto vale una volta sola: si tiene l'impronta della busta per il tempo in cui l'ora del compito vale */
      const compiti = await leggiJson(F.compiti, {}, true), imp = S.improntaBusta(b);
      for (const x of Object.keys(compiti)) if (!(compiti[x] > t - 2 * COMPITO_MS)) delete compiti[x];
      if (compiti[imp]) return no(409, 'ripetuto');
      /* il limite uguale per tutti: soltanto gli istanti di arrivo dell'ultimo giorno, di nessuno in particolare */
      const conti = await leggiJson(F.conti, {}, true), arrivi = (Array.isArray(conti.arrivi) ? conti.arrivi : []).filter(x => typeof x === 'number' && x > t - GIORNO_MS);
      if (arrivi.filter(x => x > t - ORA_MS).length >= L.ora || arrivi.length >= L.giorno) return no(429, 'troppe');
      if ((await dep.elenca(F.arrivate)).length >= L.attesa) return no(429, 'troppe');
      const casuale = Array.from(cripto.getRandomValues(new Uint8Array(4)), x => x.toString(16).padStart(2, '0')).join('');
      const nome = iso(t).replace(/[:.]/g, '-') + '-' + casuale;
      await scriviJson(F.arrivate + nome + '.json', { tipo: TIPO_ARRIVATA, v: VERSIONE, nome, arrivo: iso(t), busta: b });
      compiti[imp] = t; await scriviJson(F.compiti, compiti);
      arrivi.push(t); await scriviJson(F.conti, { arrivi });
      return risposta(200, { esito: 'fatto' });
    }

    /* ---------- La porta firmata: solo i dispositivi della Redazione ---------- */
    const OPERA = {
      /* Le segnalazioni in attesa, dalla più vecchia, a pagine (15/12/2026): tante quanti viaggi restano a questa
         richiesta. «altre» dice che ne restano; «seguito» è l'ultima guardata, da rimandare come «dopo». */
      async segnalazioni(c) {
        if (c.dopo !== undefined && (typeof c.dopo !== 'string' || !NOME.test(c.dopo))) throw Object.assign(new Error('segnalazioni'), { rifiuto: { motivo: 'forma' } });
        const tutte = (await dep.elenca(F.arrivate)).map(x => x.slice(F.arrivate.length).replace(/\.json$/, '')).filter(n => NOME.test(n)).sort();
        const nomi = tutte.filter(n => !c.dopo || n > c.dopo).slice(0, L.attesa), lista = [];
        let seguito = null, altre = false;
        for (const n of nomi) {
          if (seguito !== null && liberi() < 1) { altre = true; break; }
          const x = await leggiJson(F.arrivate + n + '.json', null, true);   // una busta rovinata non ferma la lettura delle altre
          seguito = n;
          if (x && x.tipo === TIPO_ARRIVATA && x.nome === n && S.bustaValida(x.busta)) lista.push({ nome: n, arrivo: x.arrivo, busta: x.busta });
        }
        return { segnalazioni: lista, altre, seguito: altre ? seguito : null, attesa: tutte.length };
      },
      /* Togliere le segnalazioni prese in carico. Un solo elenco dice quali ci sono ancora; poi un viaggio per ognuna,
         finché ce ne sono (15/12/2026): «restano» sono i nomi non ancora toccati, da rimandare. */
      async presa(c) {
        if (!Array.isArray(c.nomi) || !c.nomi.length || c.nomi.length > L.attesa || c.nomi.some(n => typeof n !== 'string' || !NOME.test(n))) throw Object.assign(new Error('presa'), { rifiuto: { motivo: 'presa' } });
        const presenti = new Set(await dep.elenca(F.arrivate)), tolte = [], restano = [];
        for (const n of [...new Set(c.nomi)]) {
          const f = F.arrivate + n + '.json';
          if (!presenti.has(f)) continue;
          if (tolte.length && liberi() < 1) { restano.push(n); continue; }
          await dep.togli(f); tolte.push(n);
        }
        return { tolte, restano };
      }
    };
    async function firmata(testo, t) {
      if (!P) return no(400, 'forma');
      let letto; try { letto = P.leggi(testo); } catch (e) { return no(400, 'forma'); }
      const p = letto.pacchetto, c = letto.contenuto, imp = p.dispositivo.impronta;
      if (!OPERA[c.operazione]) return no(400, 'operazione');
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
      try { return risposta(200, Object.assign({ esito: 'fatto', operazione: c.operazione }, await OPERA[c.operazione](c))); }
      catch (e) { if (e && e.rifiuto) return risposta(422, Object.assign({ esito: 'rifiutato' }, e.rifiuto)); throw e; }
    }

    /* ---------- Una richiesta alla volta ---------- */
    async function tratta(testo) {
      conto.azzera();   // il conto dei viaggi nell'archiviazione riparte a ogni richiesta
      const t = ora();
      if (typeof testo !== 'string') return no(400, 'forma');
      let r = null;
      if (testo.length <= MAX_APERTA) { try { r = JSON.parse(testo); } catch (e) { return no(400, 'forma'); } }
      if (r && typeof r === 'object' && !Array.isArray(r) && r.porta === 'aperta') return aperta(r, t);
      return firmata(testo, t);
    }
    let coda = Promise.resolve();
    /* ricevi(testo della richiesta) → {stato, corpo}, come lo sportello di pubblicazione */
    function ricevi(testo) {
      const r = coda.then(() => tratta(testo));
      coda = r.catch(() => {});
      /* un file riservato illeggibile; l'archiviazione che respinge lo sportello (15/12/2026: quale spazio, che cosa si stava
         facendo, il codice della risposta; mai la password); ogni altro errore è un guasto */
      return r.catch(e => e && e.illeggibile ? risposta(500, { esito: 'rifiutato', motivo: 'illeggibile', file: e.illeggibile })
        : e && e.deposito ? risposta(502, { esito: 'rifiutato', motivo: 'deposito', spazio: e.deposito.spazio, che: e.deposito.che, codice: e.deposito.stato })
        : risposta(500, { esito: 'rifiutato', motivo: 'guasto' }));
    }
    return { ricevi, lucchetto };
  }

  return { VERSIONE, LIMITI, COMPITO_MS, PRE, NOME, crea };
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


/* La versione del file montato: l'impronta del suo contenuto, scritta da strumenti/monta-sportello.mjs. */
const VERSIONE_SPORTELLO = "dd10dba4badb";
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
const OBBLIGATORIE = ['SPAZIO_RISERVATO', 'CHIAVE_SPAZIO_RISERVATO', 'ORIGINE_APP', 'ORIGINE_REDAZIONE'];
const manca = () => OBBLIGATORIE.filter(k => !amb(k)).concat(SERVER_AMMESSI.includes(server()) ? [] : ['SERVER_SPAZIO']);
/* Il deposito: l'archiviazione di Bunny, nel solo spazio riservato. */
/* Il codice che fa le richieste all'archiviazione è lo stesso per i tre sportelli (sportelli/deposito-bunny.js): dice
   quale spazio ha respinto lo sportello, ritenta i rifiuti passeggeri e conta le richieste. */
const deposito = globalThis.AGR_MODULI.depositoBunny.crea({ fetch: (u, o) => fetch(u, o), server, pronto: () => !manca().length,
  spazi: { 'riservato/': { etichetta: 'riservato', nome: () => amb('SPAZIO_RISERVATO'), chiave: () => amb('CHIAVE_SPAZIO_RISERVATO') } } });
const sportello = globalThis.AGR_MODULI.segnalazioniSportello.crea({ deposito, pacchetto: globalThis.AGR_MODULI.pacchetto });

async function gestisci(request) {
  const origine = request.headers.get('origin') || '', ammesse = [amb('ORIGINE_APP'), amb('ORIGINE_REDAZIONE')].filter(Boolean);
  const testa = { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': ammesse.includes(origine) ? origine : (ammesse[0] || ''), vary: 'origin' };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: Object.assign({ 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600' }, testa) });
  /* prima di tutto: se manca una variabile o un segreto lo sportello lo dice, anche a chi apre il suo indirizzo dal browser */
  const m = manca(), n = await nodo();
  /* anche questa risposta dice il nodo: così, prima ancora di consegnare allo script le password, si controlla dal browser
     che giri su un nodo dell'Unione europea */
  if (m.length) return new Response(JSON.stringify({ esito: 'rifiutato', motivo: 'configurazione', manca: m, nodo: n, entrata: entrata(request) }), { status: 500, headers: testa });
  /* a chi apre l'indirizzo dal browser lo sportello dice quale sportello è e la versione del file montato: così si controlla
     che su Bunny ci sia il file del repository (sportelli/montati/); dice anche su quale nodo gira e da quale nodo
     è entrata la richiesta, così si controlla che siano nodi dell'Unione europea */
  if (request.method !== 'POST') return new Response(JSON.stringify({ esito: 'rifiutato', motivo: 'forma', sportello: 'segnalazioni', versione: VERSIONE_SPORTELLO, nodo: n, entrata: entrata(request) }), { status: 405, headers: testa });
  /* fuori dall'Unione europea, o senza sapere dove gira, lo sportello non lavora e non tocca l'archiviazione */
  if (!n.unione) return new Response(JSON.stringify({ esito: 'rifiutato', motivo: 'luogo', nodo: n, entrata: entrata(request) }), { status: 503, headers: testa });
  const r = await sportello.ricevi(await request.text());
  return new Response(JSON.stringify(r.corpo), { status: r.stato, headers: testa });
}
BunnySDK.net.http.serve(gestisci);
