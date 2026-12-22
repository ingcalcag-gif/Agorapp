/* Particity · portiere dell'app della redazione · script di Bunny «portiere-redazione» (https://redazione.particity.it)
   FILE MONTATO, NON MODIFICARE A MANO: lo scrive strumenti/monta-sportello.mjs dai sorgenti del repository
   (sportelli/bunny-portiere.js, sorgenti/moduli/pacchetto.js, sorgenti/moduli/ingresso.js, sportelli/portiere.js, sportelli/deposito-bunny.js).
   Si incolla così com'è nello script di Bunny. Versione 4784d883cce0: è l'impronta di questo file, e lo sportello la
   ripete a chi apre il suo indirizzo dal browser.
   Qui dentro non ci sono password né chiavi: stanno nelle variabili e nei segreti dello script, sul pannello di Bunny. */
/* Il portiere dell'app della redazione su Bunny (Edge Scripting, script «standalone»): 16/12/2026, giorno 5 della
   Fase 2, fine della voce T-065 del piano di adeguamento. Documento: docs/accesso-redazione.md.

   Questo file è soltanto l'involucro: riceve la richiesta, la passa alla logica del portiere (sportelli/portiere.js) e
   risponde. Lo strumento strumenti/monta-sportello.mjs ne fa un file solo (node strumenti/monta-sportello.mjs portiere),
   mettendo al posto dei segnaposto i moduli comuni (pacchetto, ingresso, logica del portiere, deposito) e le
   intestazioni di sicurezza dell'app della redazione (sorgenti/intestazioni.json): il portiere le mette su ogni
   risposta, così sulla sua zona di consegna non servono regole per le intestazioni.

   Il portiere è la sola porta verso i file dell'app della redazione: lo spazio che li contiene non ha altre zone di
   consegna, e lo script li legge con la password di sola lettura di quello spazio.

   Che cosa gli serve, nelle variabili e nei segreti dello script su Bunny (mai nel codice, mai nel repository):
     SPAZIO_APP              variabile  il nome dello spazio che contiene i file dell'app della redazione
     CHIAVE_SPAZIO_APP       segreto    la password di SOLA LETTURA di quello spazio
     SPAZIO_RISERVATO        variabile  il nome dello spazio riservato (chiavi ammesse; elenco dei dispositivi)
     CHIAVE_SPAZIO_RISERVATO segreto    la password di quello spazio
     ORIGINE                 variabile  l'indirizzo a cui risponde il portiere, cioè quello dell'app della redazione
                                        (https://…, senza barra in fondo): l'unico da cui il browser può scrivere
     SEGRETO_SESSIONI        segreto    almeno 32 caratteri a caso: con questo il portiere firma i lasciapassare.
                                        Cambiarlo fa uscire tutti: ogni dispositivo rientra da solo con la sua tessera
     RADICE_APP              variabile  facoltativa: dove sta l'app dentro lo spazio. Senza, «/» (tutto lo spazio).
                                        Per le copie di prova dei rami: /prove/ + asterisco + /redazione/
     CARTELLA_PORTIERE       variabile  facoltativa: la cartella del portiere nello spazio riservato. Senza, «portiere».
                                        Il portiere delle prove ne usa un'altra («portiere-prove»): due elenchi distinti
     CODICE_PRIMO_AVVIO      segreto    facoltativo, almeno 20 caratteri: fa entrare il primo dispositivo, che nessuno
                                        può invitare. Si mette, si entra, e SI TOGLIE. È anche la leva di emergenza
     IMPRONTE_DIREZIONE      variabile  facoltativa: le impronte delle chiavi di firma che possono gestire i dispositivi
                                        (inviti, via libera, rinnovi), separate da virgole; sono quelle che si leggono
                                        nella schermata «Chiavi» (spazi e maiuscole non contano). Senza, può farlo ogni
                                        chiave ammessa dagli sportelli
     SERVER_SPAZIO           variabile  facoltativa: il server dell'archiviazione, solo dell'Unione europea
   Se una variabile o un segreto manca, o non ha la forma attesa, il portiere risponde «configurazione» con i nomi
   (mai i valori) e non fa altro.

   Tre cose da impostare sulla zona di consegna dello script, oltre a quelle degli sportelli (docs/accesso-redazione.md):
   - una regola «Override Cache Time: 0» su tutti gli indirizzi: uno script «standalone» gira soltanto quando la zona
     non ha già la risposta in memoria, e un file tenuto in memoria dalla zona uscirebbe senza passare dal portiere.
     Il portiere, per parte sua, risponde sempre «private, no-store»;
   - i cookie non vanno tolti (opzioni «Disable Cookies» e «Strip Response Cookies» spente): il lasciapassare è un cookie;
   - «Run script before cache» non serve e non si usa.

   Il portiere non legge l'indirizzo di chi scrive e non lo conserva; non tiene un diario degli ingressi.

   Verificato sulla documentazione di Bunny letta il 16/12/2026: limiti degli script (30 secondi di calcolo, 128 MB, 50
   richieste verso l'esterno per ogni richiesta ricevuta); gli script «standalone» fanno da origine della loro zona e
   girano quando la zona non ha la risposta in memoria. La documentazione non dice se lo script riceve l'intestazione
   Cookie e se può rispondere con Set-Cookie: si verifica sul portiere di prova, e la pagina d'ingresso lo dice da sé
   se il lasciapassare non torna indietro. */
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

/* L'ingresso nell'app della redazione: la tessera del dispositivo (16/12/2026, giorno 5 della Fase 2: fine della voce
   T-065 del piano di adeguamento; documento: docs/accesso-redazione.md). Entra soltanto nell'app della redazione, nella
   sua pagina d'ingresso e nello script del portiere.

   Libro mastro, § 2.4: l'app della redazione sta a un indirizzo separato, non indicizzato, protetto da un accesso
   richiesto da Bunny e dalla firma per pubblicare. Decisione della Direzione del 16/12/2026: nessuna parola fissa, che
   potrebbe finire salvata in un gestore di password; si riconosce il dispositivo.

   Come funziona.
   - Davanti ai file dell'app della redazione sta il portiere, uno script di Bunny (sportelli/portiere.js): consegna i
     file soltanto ai dispositivi che hanno il via libera.
   - Un dispositivo si presenta con la sua TESSERA: una coppia di chiavi di firma (ECDSA P-256) che nasce sul
     dispositivo. La parte segreta è tenuta dal browser come chiave non estraibile: la pagina la può usare, ma non la
     può leggere né copiare. Sta nella voce «red_ingresso» della base di dati (modulo memoria.js).
   - La prima volta il dispositivo manda al portiere una RICHIESTA, accompagnata da una parola d'invito usa e getta che
     la Direzione ha creato poco prima nella schermata «Dispositivi» e ha detto a voce. La richiesta porta la parte
     pubblica della tessera. La pagina mostra un CODICE DI CONTROLLO, ricavato dalla parte pubblica: la persona lo legge
     a voce, chi approva vede lo stesso codice accanto alla richiesta e dà il via libera soltanto se coincide.
   - Da lì in poi il dispositivo entra da solo: chiede al portiere una sfida, la firma con la tessera, e riceve il
     lasciapassare (un cookie che la pagina non può leggere, valido alcune ore). Nessuna password da ricordare.
   - Il primo dispositivo, che nessuno può invitare, entra con il «codice di primo avvio»: un segreto che il
     Responsabile infrastruttura mette tra i segreti dello script e toglie subito dopo.

   Questo modulo è scritto una volta sola per i due lati: le funzioni senza stato (identificativo, codice di controllo,
   testi da firmare, impronta dell'invito, verifica di una firma) le usano il portiere e il browser; crea() è il lato
   del browser, con la tessera e le richieste al portiere.

   Non contiene chiavi né segreti. Nel browser e dentro Bunny si trova in AGR_MODULI.ingresso; in Node con require(). */
(function (radice, fabbrica) {
  const m = fabbrica(radice);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (radice.AGR_MODULI = radice.AGR_MODULI || {}).ingresso = m;
})(typeof self !== 'undefined' ? self : this, function (radice) {
  'use strict';

  const VERSIONE = 1;
  const VOCE = 'red_ingresso';                 // la voce della base di dati del dispositivo (memoria.js); nel codice sta scritta per esteso, così la prova della memoria la riconosce
  const PORTA = 'ingresso/porta';              // l'indirizzo del portiere, dentro l'app
  const PAROLE_INVITO = 3;                     // parole di un invito (2048 alla terza: circa 33 bit; vale 48 ore, una volta)
  const PUBBLICA = /^[A-Za-z0-9_-]{87}$/;      // 65 byte in base64 per indirizzi: una chiave pubblica P-256
  const FIRMA = /^[A-Za-z0-9_-]{86}$/;         // 64 byte: una firma ECDSA P-256
  const ID = /^[0-9a-f]{24}$/;
  const QUANDO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

  function errore(motivo, corpo, stato) { const e = new Error('ingresso: ' + motivo); e.motivo = motivo; e.corpo = corpo || null; e.stato = stato || 0; return e; }
  const cripto = c => c || radice.crypto || (typeof globalThis === 'object' ? globalThis.crypto : null);
  const testoInByte = s => new TextEncoder().encode(String(s));
  function b64(b) { b = new Uint8Array(b); let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function daB64(s) {
    const t = atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), b = new Uint8Array(t.length);
    for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i);
    return b;
  }
  const esadecimale = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
  const sha = async (dati, c) => new Uint8Array(await cripto(c).subtle.digest('SHA-256', dati));

  /* L'identificativo di un dispositivo: le prime 24 cifre dell'impronta della parte pubblica della sua tessera. */
  async function idDi(pubblica, c) { return esadecimale(await sha(daB64(pubblica), c)).slice(0, 24); }
  /* Il codice di controllo: sei cifre ricavate dalla stessa impronta, da un tratto diverso; si legge a voce. */
  async function codiceDi(pubblica, c) {
    const h = await sha(daB64(pubblica), c), n = ((h[16] << 24 | h[17] << 16 | h[18] << 8 | h[19]) >>> 0) % 1000000;
    const s = String(n).padStart(6, '0');
    return s.slice(0, 3) + ' ' + s.slice(3);
  }
  /* I testi che la tessera firma: dicono sempre per quale indirizzo e per quale dispositivo, così una firma fatta per
     un portiere non vale per un altro. */
  const testoRichiesta = (tipo, origine, id, quando) => ['particity-ingresso', VERSIONE, tipo, origine, id, quando].join('|');
  const testoSfida = (origine, id, sfida) => ['particity-ingresso', VERSIONE, 'sfida', origine, id, sfida].join('|');

  /* La parola d'invito come la confrontano i due lati: minuscole, un solo spazio tra le parole, niente segni. */
  const normaInvito = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  /* Il portiere non conserva la parola, ma la sua impronta con un sale. */
  async function improntaInvito(sale, parola, c) { return esadecimale(await sha(testoInByte('particity-invito|' + sale + '|' + normaInvito(parola)), c)); }
  /* Una parola d'invito nuova: tre parole a caso dell'elenco dato (2048 parole: undici bit ciascuna, senza scarti). */
  function nuovoInvito(parole, c) {
    if (!parole || parole.length !== 2048) throw errore('parole');
    const n = cripto(c).getRandomValues(new Uint16Array(PAROLE_INVITO));
    return Array.from(n, x => parole[x & 2047]).join(' ');
  }
  const casuale = (byte, c) => esadecimale(cripto(c).getRandomValues(new Uint8Array(byte)));

  /* verifica(pubblica, testo, firma) → true se la firma è della tessera con quella parte pubblica. */
  async function verifica(pubblica, testo, firma, c) {
    try {
      if (!PUBBLICA.test(pubblica) || !FIRMA.test(firma)) return false;
      const k = await cripto(c).subtle.importKey('raw', daB64(pubblica), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      return await cripto(c).subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, daB64(firma), testoInByte(testo));
    } catch (e) { return false; }
  }

  /* ---------- Il lato del browser ----------
     crea({deposito, porta, origine, fetch, cripto, ora}) → la tessera di questo dispositivo e le richieste al portiere.
     deposito: la base di dati del dispositivo (MEM.base: leggi, scrivi, togli); porta: l'indirizzo del portiere;
     origine: l'indirizzo dell'app (location.origin), che entra nei testi firmati. */
  function crea(o) {
    const dep = o.deposito, sub = () => cripto(o.cripto).subtle, ora = o.ora || (() => Date.now());
    const chiama = o.fetch || ((u, x) => radice.fetch(u, x));
    const pronto = () => { if (!dep) throw errore('memoria'); };

    async function tessera() {
      pronto();
      const v = await dep.leggi('red_ingresso');
      return v && v.v === VERSIONE && v.privata && typeof v.pubblica === 'string' && PUBBLICA.test(v.pubblica) && ID.test(v.id || '') ? v : null;
    }
    /* la tessera nasce qui e non esce: la parte segreta è creata non estraibile */
    async function nuova() {
      pronto();
      const k = await sub().generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
      const pubblica = b64(await sub().exportKey('raw', k.publicKey));
      const t = { v: VERSIONE, id: await idDi(pubblica, o.cripto), pubblica, privata: k.privateKey, creato: new Date(ora()).toISOString() };
      await dep.scrivi('red_ingresso', t);
      return t;
    }
    const firma = async (t, testo) => b64(await sub().sign({ name: 'ECDSA', hash: 'SHA-256' }, t.privata, testoInByte(testo)));
    async function dimentica() { pronto(); await dep.togli('red_ingresso'); }

    /* Una richiesta al portiere. Risponde {stato, corpo}. «rete»: non si arriva al portiere; «assente»: a quell'indirizzo
       non c'è un portiere (banco di prova, copia dell'app senza portiere). */
    async function porta(corpo) {
      let r;
      try { r = await chiama(o.porta, { method: 'POST', body: JSON.stringify(corpo), headers: { 'content-type': 'application/json' }, credentials: 'same-origin', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer' }); }
      catch (e) { throw errore('rete'); }
      let j = null; try { j = await r.json(); } catch (e) { j = null; }
      if (!j || typeof j !== 'object' || j.sportello !== 'portiere') throw errore('assente', null, r.status);
      return { stato: r.status, corpo: j };
    }
    const fatto = r => { if (r.stato !== 200) throw errore(r.corpo.motivo || 'guasto', r.corpo, r.stato); return r.corpo; };

    /* stato() → {dentro, fino}: questo dispositivo ha il lasciapassare? */
    const stato = async () => fatto(await porta({ operazione: 'stato' }));
    /* entra() → {esito: 'dentro' | 'attesa' | 'senza'}; un rifiuto diventa un errore con il motivo del portiere
       («tolto», «scaduto», «sconosciuto»). */
    async function entra() {
      const t = await tessera();
      if (!t) return { esito: 'senza' };
      const s = fatto(await porta({ operazione: 'sfida', dispositivo: t.id }));
      return fatto(await porta({ operazione: 'entra', dispositivo: t.id, sfida: s.sfida, firma: await firma(t, testoSfida(o.origine, t.id, s.sfida)) }));
    }
    async function presenta(operazione, tipo, extra) {
      const t = (await tessera()) || (await nuova()), quando = new Date(ora()).toISOString();
      return fatto(await porta(Object.assign({ operazione, pubblica: t.pubblica, quando, firma: await firma(t, testoRichiesta(tipo, o.origine, t.id, quando)) }, extra)));
    }
    /* richiedi(parola d'invito) → {esito: 'attesa'}; avvia(codice di primo avvio) → {esito: 'dentro'} */
    const richiedi = invito => presenta('richiedi', 'richiesta', { invito: normaInvito(invito) });
    const avvia = codice => presenta('avvia', 'avvio', { codice: String(codice) });
    const esci = async () => fatto(await porta({ operazione: 'esci' }));
    /* il codice di controllo di questo dispositivo, o '' se non ha ancora la tessera */
    async function codice() { const t = await tessera(); return t ? codiceDi(t.pubblica, o.cripto) : ''; }

    return { tessera, dimentica, stato, entra, richiedi, avvia, esci, codice, porta };
  }

  return { VERSIONE, VOCE, PORTA, PAROLE_INVITO, PUBBLICA, FIRMA, ID, QUANDO, idDi, codiceDi, testoRichiesta, testoSfida, normaInvito, improntaInvito, nuovoInvito, casuale, verifica, b64, daB64, crea };
});

/* Il portiere dell'app della redazione (16/12/2026, giorno 5 della Fase 2: fine della voce T-065 del piano di
   adeguamento; documento: docs/accesso-redazione.md).

   Libro mastro, § 2.4: l'app della redazione sta a un indirizzo separato, protetto da un accesso richiesto da Bunny e
   dalla firma per pubblicare; § 3.11. Decisione della Direzione del 16/12/2026: il portiere è uno script di Bunny, è
   l'unica porta verso i file dell'app della redazione (lo spazio che li contiene non ha altre zone di consegna), e non
   riconosce una parola ma il dispositivo: ogni dispositivo ha una tessera che non si può copiare, chiede il via libera
   con un invito usa e getta, e lo riceve da un dispositivo che ha già le chiavi della Redazione.

   Che cosa fa.
   - Consegna i file dell'app (letti dallo spazio con una password di sola lettura) soltanto a chi ha il lasciapassare:
     un cookie firmato dal portiere, che la pagina non può leggere, valido dodici ore. Senza lasciapassare risponde
     «vietato»; a chi apre l'indirizzo dal browser mostra la pagina d'ingresso. Sono di tutti soltanto la pagina
     d'ingresso, l'icona e il nome dell'app (PUBBLICI).
   - Una porta, «ingresso/porta», con due tipi di richieste.
     Senza firma della Redazione, per i dispositivi che si presentano: «stato»; «richiedi» (prima richiesta, con la parola
     d'invito e la parte pubblica della tessera); «sfida» ed «entra» (il dispositivo firma la sfida con la tessera e
     riceve il lasciapassare, se ha il via libera e non è scaduto); «avvia» (il primo dispositivo, con il codice di primo
     avvio che sta tra i segreti dello script); «esci».
     Con il pacchetto firmato della Redazione (sorgenti/moduli/pacchetto.js, le stesse regole degli sportelli: chiavi
     ammesse in riservato/chiavi.json, cinque minuti, una volta sola, cinque firme sbagliate fermano quel dispositivo):
     «dispositivi» (l'elenco), «invita», «ritira» (un invito), «ammetti» (il via libera a una richiesta), «rinnova»,
     «nomina» (il nome di un dispositivo), «escludi». Se chi avvolge la logica le dà un elenco di impronte
     (direzione()), soltanto quelle chiavi possono fare queste richieste («ruolo»).
   - Ogni cinque minuti rilegge chi ha ancora il via libera: un dispositivo tolto perde i file entro cinque minuti,
     anche se il suo lasciapassare non è ancora scaduto.
   - Dieci parole d'invito sbagliate in un quarto d'ora chiudono le richieste nuove per quindici minuti; lo stesso per
     il codice di primo avvio. Chi è già dentro continua a entrare.

   Che cosa conserva, nello spazio riservato, sotto la sua cartella: l'elenco dei dispositivi (identificativo, parte
   pubblica della tessera, stato, date) e degli inviti aperti (impronta della parola, mai la parola), in un file che
   cambia soltanto chi ne ha titolo; in file a parte, i tentativi sbagliati alla porta (soltanto l'ora), i numeri dei
   pacchetti già visti e le firme sbagliate. I nomi delle persone arrivano cifrati dall'app con la chiave del registro
   della Redazione: il portiere li conserva così, senza poterli leggere. Non legge e non conserva l'indirizzo di chi
   scrive, e non tiene un diario degli ingressi.

   Qui c'è soltanto la logica: su Bunny la avvolge sportelli/bunny-portiere.js. Chi la avvolge le dà deposito {leggi,
   scrivi, prendi}, pacchetto, ingresso (sorgenti/moduli/ingresso.js), origine, segreto() e primoAvvio() (letti al
   momento dai segreti dello script), radice (dove sta l'app nello spazio), cartella, intestazioni (di sicurezza, le
   stesse dell'app della redazione).

   Dentro Bunny si trova in AGR_MODULI.portiere; in Node (prove) con require(). */
(function (radice, fabbrica) {
  const nodo = typeof module === 'object' && module.exports && typeof require === 'function';
  const M = nodo ? { pacchetto: require('../sorgenti/moduli/pacchetto.js'), ingresso: require('../sorgenti/moduli/ingresso.js') } : (radice.AGR_MODULI || {});
  const m = fabbrica(M.pacchetto, M.ingresso, radice);
  if (nodo) module.exports = m;
  else (radice.AGR_MODULI = radice.AGR_MODULI || {}).portiere = m;
})(typeof self !== 'undefined' ? self : this, function (P0, I0, radice) {
  'use strict';

  const VERSIONE = 1;
  const SESSIONE_MS = 12 * 36e5;          // quanto vale un lasciapassare: poi il dispositivo lo rinnova da solo con la tessera
  const SFIDA_MS = 2 * 6e4;               // quanto vale una sfida
  const FINESTRA_MS = 5 * 6e4;            // una richiesta firmata dalla tessera vale cinque minuti prima o dopo l'ora del portiere
  const INVITO_MS = 48 * 36e5;            // quanto vale un invito
  const GIORNI = { minimo: 1, massimo: 366, serie: 365 };   // per quanti giorni vale un via libera
  const SBAGLI = 10, QUARTO_MS = 15 * 6e4, FERMO_MS = 15 * 6e4;   // parole d'invito o codici di avvio sbagliati
  const TENTATIVI = 5;                    // firme della Redazione sbagliate, come negli sportelli
  const MAX_INVITI = 20, MAX_DISPOSITIVI = 200, MAX_CORPO = 20000, MAX_ETICHETTA = 700;
  const AVVIO_MIN = 20;                   // un codice di primo avvio più corto non apre nulla
  const SEGRETO_MIN = 32;                 // il segreto con cui il portiere firma lasciapassare e sfide
  const CHIUSO_MS = 20000;                // senza inviti aperti, per venti secondi il portiere non rilegge l'elenco
  const COPIA_MS = 60000, COPIA_MAX = 300000, COPIE_MAX = 60;   // la copia in memoria dei file di tutti
  const CONTROLLO_MS = 5 * 6e4;           // ogni quanto il portiere rilegge chi ha ancora il via libera
  const ATTESA_GIORNI = 7;                // una richiesta rimasta senza risposta esce dall'elenco dopo sette giorni
  const TOLTO_GIORNI = 90;                // un dispositivo tolto esce dall'elenco dopo novanta giorni
  /* I file di tutti, uno per uno: la pagina d'ingresso; il nome e le icone dell'app, che il browser chiede senza
     credenziali; il file per i motori di ricerca; l'interruttore d'emergenza, che deve funzionare anche per chi ha il
     lasciapassare scaduto (dice soltanto quali versioni dell'app scartare). Un elenco chiuso: un nome inventato non fa
     partire una richiesta all'archiviazione. Le icone sono quelle che il montaggio produce (sorgenti/build.js, ICONE);
     prove/portiere.js controlla che i due elenchi coincidano. */
  const PUBBLICI = ['ingresso/index.html', 'ingresso/ingresso.js', 'ingresso/ingresso.css', 'manifest.webmanifest', 'robots.txt', 'emergenza.json',
    'icone/icona-180.png', 'icone/icona-192.png', 'icone/icona-512.png'];
  const PORTA = 'ingresso/porta', INGRESSO = 'ingresso/';
  const SENZA_FIRMA = ['stato', 'richiedi', 'sfida', 'entra', 'avvia', 'esci'];
  const FIRMATE = ['dispositivi', 'invita', 'ritira', 'ammetti', 'rinnova', 'nomina', 'escludi'];
  const TIPI = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', webmanifest: 'application/manifest+json',
    geojson: 'application/geo+json', txt: 'text/plain; charset=utf-8', png: 'image/png', svg: 'image/svg+xml', pbf: 'application/x-protobuf', woff2: 'font/woff2' };
  const SEGMENTO = /^[A-Za-z0-9 _@+,()-][A-Za-z0-9 ._@+,()-]{0,119}$/;   // un nome di file o di cartella: mai un punto all'inizio
  const RAMO = /^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$/;
  const RADICE = /^\/(?:(?:[A-Za-z0-9][A-Za-z0-9._-]{0,80}|\*)\/)*$/;
  const CARTELLA = /^[a-z0-9][a-z0-9-]{0,39}$/;
  const ORIGINE = /^(?:https:\/\/[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?|http:\/\/(?:127\.0\.0\.1|localhost)(?::\d{1,5})?)$/;
  const ESA = n => new RegExp('^[0-9a-f]{' + n + '}$');
  const SALE = /^[0-9a-f]{16,64}$/, IMPRONTA = ESA(64), ID_INVITO = ESA(16);
  const SFIDA = /^([0-9a-f]{32})\.([0-9a-z]{1,12})\.([A-Za-z0-9_-]{43})$/;
  const SESSIONE = /^v1\.([0-9a-f]{24})\.([0-9a-z]{1,12})\.([A-Za-z0-9_-]{43})$/;

  const iso = ms => new Date(ms).toISOString();
  function rifiuto(motivo, extra, stato) { const e = new Error('portiere: ' + motivo); e.rifiuto = Object.assign({ motivo }, extra || {}); e.stato = stato || 422; return e; }
  const testoInByte = s => new TextEncoder().encode(String(s));
  function b64(b) { b = new Uint8Array(b); let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function daB64(s) {
    const t = atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), b = new Uint8Array(t.length);
    for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i);
    return b;
  }

  /* Dove sta l'app nello spazio: «/» (tutto lo spazio) oppure un percorso con «*» al posto di una cartella qualunque,
     per esempio «/prove/» + «*» + «/redazione/» per le copie di prova dei rami. */
  function percorsi(modello) {
    if (typeof modello !== 'string' || !RADICE.test(modello)) throw new Error('portiere: la radice dell\'app non ha la forma attesa');
    const pezzi = modello.split('/').slice(1, -1);
    /* dentro(percorso dell'indirizzo) → null se è fuori dall'app; {base} se manca la barra dopo la cartella dell'app;
       {base, file, spazio} per un file: «file» è il percorso dentro l'app, «spazio» quello nello spazio di archiviazione */
    return function dentro(percorso) {
      if (typeof percorso !== 'string' || percorso[0] !== '/' || percorso.length > 700) return null;
      const s = percorso.split('/');
      for (let i = 0; i < pezzi.length; i++) { const x = s[i + 1]; if (x === undefined || (pezzi[i] === '*' ? !RAMO.test(x) : x !== pezzi[i])) return null; }
      const base = '/' + s.slice(1, pezzi.length + 1).map(x => x + '/').join('');
      if (s.length === pezzi.length + 1) return { base };
      const nomi = [];
      for (const grezzo of s.slice(pezzi.length + 1)) {
        let x; try { x = decodeURIComponent(grezzo); } catch (e) { return null; }
        nomi.push(x);
      }
      if (nomi[nomi.length - 1] === '') nomi[nomi.length - 1] = 'index.html';   // una cartella vale la sua pagina
      if (nomi.length > 12 || nomi.some(x => !SEGMENTO.test(x) || x.includes('..'))) return null;
      return { base, file: nomi.join('/'), spazio: base.slice(1) + nomi.map(encodeURIComponent).join('/') };
    };
  }
  const tipo = f => TIPI[f.slice(f.lastIndexOf('.') + 1).toLowerCase()] || 'application/octet-stream';
  const pubblico = f => PUBBLICI.includes(f);

  function crea(o) {
    const ora = o.ora || (() => Date.now()), P = o.pacchetto || P0, I = o.ingresso || I0;
    const cripto = o.cripto || radice.crypto || (typeof globalThis === 'object' ? globalThis.crypto : null);
    if (!o.deposito || !P || !I || !cripto) throw new Error('portiere: mancano deposito, pacchetto, modulo dell\'ingresso o strumenti di cifratura');
    if (typeof o.origine !== 'string' || !ORIGINE.test(o.origine)) throw new Error('portiere: l\'indirizzo dell\'app non ha la forma attesa');
    if (!CARTELLA.test(o.cartella || '')) throw new Error('portiere: il nome della cartella non ha la forma attesa');
    const dep = o.deposito, origine = o.origine, dentro = percorsi(o.radice || '/');
    const sicuro = origine.startsWith('https://');
    /* Con il lucchetto il cookie porta il prefisso «__Host-»: il browser lo accetta solo da questo indirizzo, solo
       cifrato, e nessun altro nome del dominio lo può scrivere. Senza lucchetto si gira soltanto nelle prove. */
    const COOKIE = sicuro ? '__Host-ingresso' : 'ingresso';
    const PRE = 'riservato/' + o.cartella + '/';
    /* L'elenco dei dispositivi lo cambia soltanto chi ne ha titolo: un comando firmato della Redazione, una richiesta con
       la parola d'invito giusta, il primo avvio con il codice giusto. I tentativi sbagliati stanno in un file a parte
       (porta.json): chi martella la porta non fa mai riscrivere l'elenco. */
    const F = { chiavi: 'riservato/chiavi.json', elenco: PRE + 'dispositivi.json', porta: PRE + 'porta.json', visti: PRE + 'visti.json', tentativi: PRE + 'tentativi.json' };
    /* le intestazioni di sicurezza, con i nomi in minuscolo: così una stessa intestazione non esce due volte */
    const SICUREZZA = Object.fromEntries(Object.entries(o.intestazioni || {}).map(([k, v]) => [String(k).toLowerCase(), String(v)]));

    /* ---------- Le risposte ---------- */
    const testa = extra => Object.assign({}, SICUREZZA, { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow' }, extra || {});
    const json = (stato, corpo, extra) => ({ stato, testa: testa(Object.assign({ 'content-type': 'application/json' }, extra || {})),
      corpo: JSON.stringify(Object.assign({ sportello: 'portiere', v: VERSIONE, ora: iso(ora()) }, corpo)) });
    const no = (stato, motivo, extra, intestazioni) => json(stato, Object.assign({ esito: 'rifiutato', motivo }, extra || {}), intestazioni);
    /* Qui non c'è nulla. La risposta dice perché: «indirizzo», l'indirizzo sta fuori dall'app (la radice dice dove l'app
       sta); «file», l'indirizzo è giusto ma quel file nell'app non c'è. Dice anche versione e nodo, se l'involucro li ha
       dati: il 22/12/2026 un indirizzo aperto senza la sua parte finale ha risposto soltanto «manca», e sembrava un
       guasto. Non dice mai il nome degli spazi né la cartella del portiere. */
    const niente = (che, cartello) => no(404, 'manca', Object.assign({}, cartello || {}, { che, radice: o.radice || '/' }));

    /* ---------- I file riservati del portiere ---------- */
    function illeggibile(p) { const e = new Error('portiere: file riservato illeggibile ' + p); e.illeggibile = p; return e; }
    async function leggiJson(p, d, tollera) {
      const t = await dep.leggi(p); if (t == null) return d;
      let v; try { v = JSON.parse(t); } catch (e) { if (tollera) return d; throw illeggibile(p); }
      if (!v || typeof v !== 'object' || Array.isArray(v)) { if (tollera) return d; throw illeggibile(p); }
      return v;
    }
    /* A ogni scrittura dell'elenco escono le voci che non servono più: gli inviti scaduti, le richieste rimaste senza
       risposta da più di sette giorni, i dispositivi tolti da più di novanta. */
    function pulisci(e, t) {
      e.inviti = e.inviti.filter(x => x.scade > t);
      e.dispositivi = e.dispositivi.filter(d => d.stato === 'ammesso' || (d.stato === 'attesa' && !(Date.parse(d.creato) < t - ATTESA_GIORNI * 864e5)) || (d.stato === 'tolto' && !(Date.parse(d.tolto) < t - TOLTO_GIORNI * 864e5)));
      return e;
    }
    const scriviJson = async (p, v) => { await dep.scrivi(p, JSON.stringify(p === F.elenco ? pulisci(v, ora()) : v)); if (p === F.elenco) dimentica(); };
    /* L'elenco: se c'è ma non si legge, il portiere si ferma e lo dice, invece di ripartire da un elenco vuoto. */
    async function elenco() {
      const e = await leggiJson(F.elenco, null);
      if (e == null) return { v: VERSIONE, inviti: [], dispositivi: [] };
      if (!Array.isArray(e.inviti) || !Array.isArray(e.dispositivi)) throw illeggibile(F.elenco);
      return pulisci({ v: VERSIONE, inviti: e.inviti, dispositivi: e.dispositivi }, ora());   // chi legge l'elenco non vede le voci che alla prossima scrittura usciranno
    }
    const aperti = (e, t) => e.inviti.filter(x => x.scade > t);

    /* ---------- Il lasciapassare e la sfida: firmati dal portiere, senza nulla da conservare ---------- */
    let chiaveNota = null;
    async function chiave() {
      const s = String(o.segreto() || '');
      if (s.length < SEGRETO_MIN) throw new Error('portiere: manca il segreto delle sessioni');
      if (chiaveNota && chiaveNota.di === s) return chiaveNota.k;
      const k = await cripto.subtle.importKey('raw', testoInByte(s), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
      chiaveNota = { di: s, k };
      return k;
    }
    const sigillo = async testo => b64(await cripto.subtle.sign('HMAC', await chiave(), testoInByte(testo)));
    async function sigilloGiusto(testo, s) { try { return await cripto.subtle.verify('HMAC', await chiave(), daB64(s), testoInByte(testo)); } catch (e) { return false; } }
    async function lasciapassare(id, scade, t) {
      const fino = Math.min(t + SESSIONE_MS, scade), valore = 'v1.' + id + '.' + fino.toString(36) + '.' + await sigillo('sessione|v1|' + id + '|' + fino);
      return { fino, cookie: COOKIE + '=' + valore + '; Path=/; Max-Age=' + Math.max(1, Math.floor((fino - t) / 1000)) + '; HttpOnly; SameSite=Lax' + (sicuro ? '; Secure' : '') };
    }
    const cookieVuoto = () => COOKIE + '=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax' + (sicuro ? '; Secure' : '');
    /* sessione(intestazione Cookie) → {id, fino} se il lasciapassare è del portiere e non è scaduto, altrimenti null */
    async function sessione(cookie, t) {
      if (typeof cookie !== 'string' || cookie.length > 4000) return null;
      for (const pezzo of cookie.split(';')) {
        const i = pezzo.indexOf('='); if (i < 0 || pezzo.slice(0, i).trim() !== COOKIE) continue;
        const m = pezzo.slice(i + 1).trim().match(SESSIONE); if (!m) continue;
        const fino = parseInt(m[2], 36);
        if (!(fino > t) || fino > t + SESSIONE_MS + 1000) continue;
        if (await sigilloGiusto('sessione|v1|' + m[1] + '|' + fino, m[3])) return { id: m[1], fino };
      }
      return null;
    }

    /* Chi ha ancora il via libera. Il lasciapassare da solo varrebbe fino alla sua scadenza anche per un dispositivo
       tolto nel frattempo: per questo il portiere tiene in memoria chi ha il via libera e fino a quando, e lo rilegge
       dall'elenco ogni cinque minuti (una lettura, non una per file). Un dispositivo tolto resta fuori subito sul nodo
       che ha ricevuto l'ordine, entro cinque minuti sugli altri. Se l'archiviazione non risponde vale l'ultima lettura. */
    const vivi = { quando: -Infinity, fino: new Map(), incorso: null };
    function rileggi(t) {
      if (!vivi.incorso) vivi.incorso = elenco().then(e => {
        vivi.fino = new Map(e.dispositivi.filter(d => d.stato === 'ammesso').map(d => [d.id, d.scade]));
        vivi.quando = t;
      }).finally(() => { vivi.incorso = null; });
      return vivi.incorso;
    }
    const dimentica = () => { vivi.quando = -Infinity; };
    /* dentro(intestazione Cookie) → il lasciapassare, se è buono e se il dispositivo ha ancora il via libera */
    async function dentroCon(cookie, t) {
      const s = await sessione(cookie, t);
      if (!s) return null;
      if (t - vivi.quando > CONTROLLO_MS) { try { await rileggi(t); } catch (e) { if (vivi.quando === -Infinity) throw e; } }
      return (vivi.fino.get(s.id) || 0) > t ? s : null;
    }

    /* ---------- I file dell'app ---------- */
    /* I file di tutti (pagina d'ingresso, icone) il portiere li tiene in memoria per un minuto: chi martella la pagina
       d'ingresso non fa partire una richiesta all'archiviazione per ogni colpo. Gli altri file passano così come sono. */
    const copie = new Map();
    async function consegna(d, metodo, diTutti, cartello) {
      const t = ora(), nota = diTutti ? copie.get(d.spazio) : null;
      if (nota && nota.fino > t) return { stato: 200, testa: testa({ 'content-type': tipo(d.file), 'content-length': String(nota.dati.byteLength) }), corpo: metodo === 'HEAD' ? null : nota.dati };
      const r = await dep.prendi('app/' + d.spazio);
      if (!r) return niente('file', cartello);
      const h = { 'content-type': tipo(d.file) };
      if (diTutti) {
        const dati = new Uint8Array(await r.arrayBuffer());
        if (dati.byteLength <= COPIA_MAX) { if (copie.size >= COPIE_MAX) copie.clear(); copie.set(d.spazio, { fino: t + COPIA_MS, dati }); }
        h['content-length'] = String(dati.byteLength);
        return { stato: 200, testa: testa(h), corpo: metodo === 'HEAD' ? null : dati };
      }
      const lungo = r.headers && r.headers.get && r.headers.get('content-length');
      if (lungo && /^\d+$/.test(lungo)) h['content-length'] = lungo;
      if (metodo === 'HEAD') { try { if (r.body && r.body.cancel) await r.body.cancel(); } catch (e) { /* niente da fare */ } }
      return { stato: 200, testa: testa(h), corpo: metodo === 'HEAD' ? null : r.body };
    }

    /* ---------- Le parole e i codici sbagliati ---------- */
    let chiusoFino = 0;                       // senza inviti aperti: fino a quando non si rilegge l'elenco
    const fermoNoto = { invito: 0, avvio: 0 };  // la porta è chiusa: fino a quando, senza leggere nulla dall'archiviazione
    /* i tentativi sbagliati e le chiusure: {sbagli: {invito: [ore], avvio: [ore]}, fermo: {invito: fino, avvio: fino}} */
    async function statoPorta() {
      const p = await leggiJson(F.porta, {}, true);
      return { sbagli: p.sbagli && typeof p.sbagli === 'object' ? p.sbagli : {}, fermo: p.fermo && typeof p.fermo === 'object' ? p.fermo : {} };
    }
    function chiusa(porta, fino) { fermoNoto[porta] = fino; return rifiuto('fermo', { fino: iso(fino) }, 429); }
    /* la chiusura che questo nodo conosce già: senza toccare l'archiviazione */
    function seFermoNoto(porta, t) { if (fermoNoto[porta] > t) throw chiusa(porta, fermoNoto[porta]); }
    /* la chiusura decisa da un altro nodo: si legge prima di accettare una parola o un codice giusti */
    async function seFermo(porta, t) { const fino = Number((await statoPorta()).fermo[porta]) || 0; if (fino > t) throw chiusa(porta, fino); }
    async function sbaglio(porta, t, motivo) {
      const p = await statoPorta(), gia = Number(p.fermo[porta]) || 0;
      if (gia > t) throw chiusa(porta, gia);
      const s = (Array.isArray(p.sbagli[porta]) ? p.sbagli[porta] : []).filter(x => x > t - QUARTO_MS).concat([t]);
      const fermo = s.length >= SBAGLI;
      p.sbagli[porta] = fermo ? [] : s;
      if (fermo) p.fermo[porta] = t + FERMO_MS;
      await scriviJson(F.porta, p);
      throw fermo ? chiusa(porta, t + FERMO_MS) : rifiuto(motivo, null, 403);
    }
    /* Su questo nodo, ciò che può cambiare l'elenco passa uno alla volta: due richieste insieme leggerebbero lo stesso
       elenco e la seconda cancellerebbe ciò che ha scritto la prima. (Tra due nodi diversi può ancora succedere, come
       negli sportelli: l'archiviazione non offre di meglio. Lo vede chi gestisce i dispositivi, che ripete il comando.) */
    let coda = Promise.resolve();
    function inFila(lavoro) { const r = coda.then(lavoro, lavoro); coda = r.catch(() => {}); return r; }
    /* la tessera che si presenta: forma, ora e firma; restituisce il suo identificativo */
    async function presentata(c, tipoRichiesta, t) {
      if (typeof c.pubblica !== 'string' || !I.PUBBLICA.test(c.pubblica) || typeof c.firma !== 'string' || !I.FIRMA.test(c.firma) || typeof c.quando !== 'string' || !I.QUANDO.test(c.quando)) throw rifiuto('forma', null, 400);
      if (!(Math.abs(t - Date.parse(c.quando)) <= FINESTRA_MS)) throw rifiuto('tempo', null, 400);
      const id = await I.idDi(c.pubblica, cripto);
      if (!(await I.verifica(c.pubblica, I.testoRichiesta(tipoRichiesta, origine, id, c.quando), c.firma, cripto))) throw rifiuto('firma', null, 401);
      return id;
    }

    /* Il codice di primo avvio: c'è soltanto finché sta tra i segreti dello script. */
    const codiceAvvio = () => String(o.primoAvvio ? o.primoAvvio() || '' : '');
    const avvioAperto = () => codiceAvvio().length >= AVVIO_MIN;

    /* ---------- Le richieste senza firma della Redazione ---------- */
    const APERTE = {
      async stato(c, t, richiesta) {
        const s = await dentroCon(richiesta.cookie, t), avvio = avvioAperto();
        return { corpo: s ? { dentro: true, fino: iso(s.fino), avvio } : { dentro: false, avvio } };
      },
      async esci() { return { corpo: { esito: 'fuori' }, cookie: cookieVuoto() }; },
      async richiedi(c, t) {
        if (typeof c.invito !== 'string' || !c.invito || c.invito.length > 120) throw rifiuto('forma', null, 400);
        const id = await presentata(c, 'richiesta', t);
        seFermoNoto('invito', t);
        if (chiusoFino > t) throw rifiuto('invito', null, 403);
        return inFila(() => APERTE.conInvito(c, t, id));
      },
      async conInvito(c, t, id) {
        const e = await elenco();
        const mio = e.dispositivi.find(x => x.id === id);
        if (mio && mio.stato === 'ammesso' && mio.scade > t) return { corpo: { esito: 'ammesso', dispositivo: id } };
        if (mio && mio.stato === 'attesa' && !(Date.parse(mio.creato) < t - ATTESA_GIORNI * 864e5)) return { corpo: { esito: 'attesa', dispositivo: id } };
        const vivi = aperti(e, t);
        if (!vivi.length) { chiusoFino = t + CHIUSO_MS; throw rifiuto('invito', null, 403); }
        let invito = null;
        for (const x of vivi) if (await I.improntaInvito(x.sale, c.invito, cripto) === x.impronta) invito = x;
        if (!invito) await sbaglio('invito', t, 'invito');
        await seFermo('invito', t);
        if (!mio && e.dispositivi.filter(x => x.stato !== 'tolto').length >= MAX_DISPOSITIVI) throw rifiuto('troppi', { massimo: MAX_DISPOSITIVI });
        /* l'invito vale una volta: esce dall'elenco insieme a quelli scaduti */
        e.inviti = vivi.filter(x => x !== invito);
        const nuovo = { id, pubblica: c.pubblica, stato: 'attesa', creato: iso(t), giorni: invito.giorni, etichetta: invito.etichetta || null, invito: invito.id };
        e.dispositivi = e.dispositivi.filter(x => x.id !== id).concat([nuovo]);
        await scriviJson(F.elenco, e);
        return { corpo: { esito: 'attesa', dispositivo: id } };
      },
      async avvia(c, t) {
        const codice = codiceAvvio();
        if (typeof c.codice !== 'string' || !c.codice || c.codice.length > 200) throw rifiuto('forma', null, 400);
        const id = await presentata(c, 'avvio', t);
        if (codice.length < AVVIO_MIN) throw rifiuto('chiuso', null, 403);
        seFermoNoto('avvio', t);
        /* il confronto passa dal sigillo del portiere: non dice a che punto due testi cominciano a differire */
        if (await sigillo('avvio|' + c.codice) !== await sigillo('avvio|' + codice)) await sbaglio('avvio', t, 'codice');
        await seFermo('avvio', t);
        return inFila(() => APERTE.conCodice(c, t, id));
      },
      async conCodice(c, t, id) {
        const e = await elenco();
        const scade = t + GIORNI.serie * 864e5;
        e.dispositivi = e.dispositivi.filter(x => x.id !== id).concat([{ id, pubblica: c.pubblica, stato: 'ammesso', creato: iso(t), ammesso: iso(t), scade, giorni: GIORNI.serie, etichetta: null, avvio: true }]);
        await scriviJson(F.elenco, e);
        const l = await lasciapassare(id, scade, t);
        return { corpo: { esito: 'dentro', dispositivo: id, fino: iso(l.fino), scade: iso(scade) }, cookie: l.cookie };
      },
      async sfida(c, t) {
        if (typeof c.dispositivo !== 'string' || !I.ID.test(c.dispositivo)) throw rifiuto('forma', null, 400);
        const caso = I.casuale(16, cripto), fino = t + SFIDA_MS;
        return { corpo: { sfida: caso + '.' + fino.toString(36) + '.' + await sigillo('sfida|' + c.dispositivo + '|' + caso + '|' + fino) } };
      },
      async entra(c, t) {
        const m = typeof c.sfida === 'string' ? c.sfida.match(SFIDA) : null;
        if (typeof c.dispositivo !== 'string' || !I.ID.test(c.dispositivo) || !m || typeof c.firma !== 'string' || !I.FIRMA.test(c.firma)) throw rifiuto('forma', null, 400);
        const fino = parseInt(m[2], 36);
        if (!(fino > t) || fino > t + SFIDA_MS + 1000 || !(await sigilloGiusto('sfida|' + c.dispositivo + '|' + m[1] + '|' + fino, m[3]))) throw rifiuto('sfida', null, 400);
        const d = (await elenco()).dispositivi.find(x => x.id === c.dispositivo);
        if (!d) throw rifiuto('sconosciuto', null, 403);
        if (!(await I.verifica(d.pubblica, I.testoSfida(origine, d.id, c.sfida), c.firma, cripto))) throw rifiuto('firma', null, 401);
        if (d.stato === 'attesa') return { corpo: { esito: 'attesa', dispositivo: d.id } };
        if (d.stato !== 'ammesso') throw rifiuto('tolto', null, 403);
        if (!(d.scade > t)) throw rifiuto('scaduto', { scaduto: iso(d.scade) }, 403);
        const l = await lasciapassare(d.id, d.scade, t);
        return { corpo: { esito: 'dentro', dispositivo: d.id, fino: iso(l.fino), scade: iso(d.scade) }, cookie: l.cookie };
      }
    };

    /* ---------- Le richieste firmate dalla Redazione ---------- */
    const giorniGiusti = g => Number.isInteger(g) && g >= GIORNI.minimo && g <= GIORNI.massimo;
    const etichettaGiusta = x => x === null || x === undefined || (typeof x === 'object' && !Array.isArray(x) && JSON.stringify(x).length <= MAX_ETICHETTA &&
      Object.keys(x).every(k => ['tipo', 'v', 'iv', 'dati'].includes(k)) && typeof x.iv === 'string' && typeof x.dati === 'string');
    const vista = d => ({ id: d.id, pubblica: d.pubblica, stato: d.stato, creato: d.creato, ammesso: d.ammesso || null, scade: d.scade ? iso(d.scade) : null, giorni: d.giorni || null,
      etichetta: d.etichetta || null, tolto: d.tolto || null, avvio: !!d.avvio });
    function trova(e, id) {
      if (typeof id !== 'string' || !I.ID.test(id)) throw rifiuto('forma');
      const d = e.dispositivi.find(x => x.id === id);
      if (!d) throw rifiuto('manca');
      return d;
    }
    const FIRMATA = {
      async dispositivi(c, p, t) {
        const e = await elenco(), fermo = Number((await statoPorta()).fermo.invito) || 0;
        return { inviti: aperti(e, t).map(x => ({ id: x.id, creato: x.creato, scade: iso(x.scade), giorni: x.giorni, etichetta: x.etichetta || null })),
          dispositivi: e.dispositivi.map(vista), fermo: fermo > t ? iso(fermo) : null,
          limiti: { inviti: MAX_INVITI, dispositivi: MAX_DISPOSITIVI, ore_invito: INVITO_MS / 36e5, ore_lasciapassare: SESSIONE_MS / 36e5, giorni: GIORNI } };
      },
      async invita(c, p, t) {
        if (typeof c.sale !== 'string' || !SALE.test(c.sale) || typeof c.impronta !== 'string' || !IMPRONTA.test(c.impronta) || !giorniGiusti(c.giorni) || !etichettaGiusta(c.etichetta)) throw rifiuto('forma');
        const e = await elenco(), vivi = aperti(e, t);
        if (vivi.length >= MAX_INVITI) throw rifiuto('troppi', { massimo: MAX_INVITI });
        const invito = { id: I.casuale(8, cripto), sale: c.sale, impronta: c.impronta, creato: iso(t), scade: t + INVITO_MS, giorni: c.giorni, etichetta: c.etichetta || null };
        e.inviti = vivi.concat([invito]);
        await scriviJson(F.elenco, e);
        chiusoFino = 0;
        return { invito: { id: invito.id, scade: iso(invito.scade), giorni: invito.giorni } };
      },
      async ritira(c, p, t) {
        if (typeof c.invito !== 'string' || !ID_INVITO.test(c.invito)) throw rifiuto('forma');
        const e = await elenco(), vivi = aperti(e, t);
        if (!vivi.some(x => x.id === c.invito)) throw rifiuto('manca');
        e.inviti = vivi.filter(x => x.id !== c.invito);
        await scriviJson(F.elenco, e);
        return { ritirato: c.invito };
      },
      async ammetti(c, p, t) {
        const e = await elenco(), d = trova(e, c.dispositivo);
        if (d.stato !== 'attesa') throw rifiuto('stato', { stato: d.stato });
        if (c.giorni !== undefined && !giorniGiusti(c.giorni)) throw rifiuto('forma');
        if (c.etichetta !== undefined && !etichettaGiusta(c.etichetta)) throw rifiuto('forma');
        const giorni = c.giorni || d.giorni || GIORNI.serie;
        Object.assign(d, { stato: 'ammesso', ammesso: iso(t), scade: t + giorni * 864e5, giorni, da: p.dispositivo.impronta });
        if (c.etichetta) d.etichetta = c.etichetta;
        await scriviJson(F.elenco, e);
        return { dispositivo: vista(d) };
      },
      async rinnova(c, p, t) {
        const e = await elenco(), d = trova(e, c.dispositivo);
        if (d.stato !== 'ammesso') throw rifiuto('stato', { stato: d.stato });
        if (!giorniGiusti(c.giorni)) throw rifiuto('forma');
        if (c.etichetta !== undefined && !etichettaGiusta(c.etichetta)) throw rifiuto('forma');
        Object.assign(d, { scade: t + c.giorni * 864e5, giorni: c.giorni, rinnovato: iso(t) });
        if (c.etichetta) d.etichetta = c.etichetta;
        await scriviJson(F.elenco, e);
        return { dispositivo: vista(d) };
      },
      /* il nome di un dispositivo (la busta cifrata dall'app): si può cambiare senza toccare la scadenza */
      async nomina(c, p, t) {
        const e = await elenco(), d = trova(e, c.dispositivo);
        if (c.etichetta === undefined || !etichettaGiusta(c.etichetta)) throw rifiuto('forma');
        d.etichetta = c.etichetta || null;
        await scriviJson(F.elenco, e);
        return { dispositivo: vista(d) };
      },
      async escludi(c, p, t) {
        const e = await elenco(), d = trova(e, c.dispositivo);
        /* una richiesta rifiutata esce dall'elenco, e così un dispositivo già tolto (si cancella la sua riga); un
           dispositivo che aveva il via libera resta, come «tolto», per novanta giorni: finché c'è, il portiere gli
           risponde «tolto» e l'app su quel dispositivo si chiude da sé */
        const aveva = d.stato === 'ammesso';
        if (aveva) Object.assign(d, { stato: 'tolto', tolto: iso(t) });
        else e.dispositivi = e.dispositivi.filter(x => x !== d);
        await scriviJson(F.elenco, e);
        return { escluso: c.dispositivo, cancellato: !aveva };
      }
    };
    async function firmata(pacchetto, t) {
      let letto; try { letto = P.leggi(pacchetto); } catch (e) { return no(400, 'forma'); }
      const p = letto.pacchetto, c = letto.contenuto, imp = p.dispositivo.impronta;
      if (!FIRMATE.includes(c.operazione)) return no(400, 'operazione');   // le operazioni degli sportelli
      const chiavi = await leggiJson(F.chiavi, {});
      if ((chiavi.revocate || []).some(k => k.impronta === imp)) return no(403, 'revocata');
      const nota = (chiavi.ammesse || []).find(k => k.impronta === imp);
      if (!nota) return no(403, 'sconosciuto');
      /* prima la firma, poi il fermo: come negli sportelli (controllo del 30/11/2026, difetto C-3) */
      if (!(await P.verifica(p, nota.pubblica, cripto))) {
        const tentativi = await leggiJson(F.tentativi, {}, true), mio = tentativi[imp] || { errori: [] };
        if (mio.fermo_fino > t) return no(429, 'fermo', { fino: iso(mio.fermo_fino) });
        mio.errori = (mio.errori || []).filter(x => x > t - QUARTO_MS).concat([t]);
        const fermo = mio.errori.length >= TENTATIVI;
        if (fermo) { mio.fermo_fino = t + FERMO_MS; mio.errori = []; }
        tentativi[imp] = mio; await scriviJson(F.tentativi, tentativi);
        return fermo ? no(429, 'fermo', { fino: iso(mio.fermo_fino) }) : no(401, 'firma');
      }
      /* Chi può gestire i dispositivi. Senza un elenco (o.direzione), ogni chiave ammessa; con l'elenco, soltanto le
         chiavi che vi compaiono: così il via libera lo dà la Direzione, anche quando le redazioni avranno le loro chiavi.
         Si guarda dopo la firma: chi non sa firmare non scopre quali chiavi stanno nell'elenco. */
      const direzione = o.direzione ? o.direzione() : [];
      if (direzione.length && !direzione.includes(imp)) return no(403, 'ruolo');
      if (Math.abs(t - Date.parse(p.quando)) > P.FINESTRA_MS) return no(400, 'tempo');
      const visti = await leggiJson(F.visti, {}, true);
      for (const k of Object.keys(visti)) if (!(visti[k] > t - 2 * P.FINESTRA_MS)) delete visti[k];
      if (visti[p.numero]) return no(409, 'ripetuto');
      visti[p.numero] = t; await scriviJson(F.visti, visti);
      /* i controlli qui sopra non aspettano nessuno; il lavoro sull'elenco passa uno alla volta (inFila) */
      return json(200, Object.assign({ esito: 'fatto', operazione: c.operazione }, await inFila(() => FIRMATA[c.operazione](c, p, t))));
    }

    /* ---------- La porta ---------- */
    async function porta(richiesta, t) {
      /* il browser dice da quale indirizzo parte una richiesta che scrive: vale soltanto quello dell'app */
      if (richiesta.origine !== origine) return no(403, 'origine');
      /* chi avvolge la logica legge il corpo con un tetto: oltre, segna l'errore come «lungo» */
      let testo; try { testo = await richiesta.testo(); } catch (e) { return e && e.lungo ? no(413, 'forma') : no(400, 'forma'); }
      if (typeof testo !== 'string' || testo.length > MAX_CORPO) return no(413, 'forma');
      let c; try { c = JSON.parse(testo); } catch (e) { return no(400, 'forma'); }
      if (!c || typeof c !== 'object' || Array.isArray(c)) return no(400, 'forma');
      if (c.tipo === P.TIPO) return firmata(c, t);
      if (!SENZA_FIRMA.includes(c.operazione)) return no(400, 'operazione');
      const r = await APERTE[c.operazione](c, t, richiesta);
      return json(200, Object.assign({ esito: 'fatto', operazione: c.operazione }, r.corpo), r.cookie ? { 'set-cookie': r.cookie } : null);
    }

    /* ricevi({metodo, percorso, cookie, origine, destinazione, accetta, testo()}) → {stato, testa, corpo}
       percorso: quello dell'indirizzo, così come arriva; destinazione e accetta: le intestazioni Sec-Fetch-Dest e Accept,
       per capire se è una persona che apre l'indirizzo dal browser. */
    async function tratta(richiesta) {
      const t = ora(), metodo = String(richiesta.metodo || '').toUpperCase();
      const d = dentro(richiesta.percorso);
      if (!d) return niente('indirizzo', richiesta.cartello);
      if (!d.file) return { stato: 308, testa: testa({ location: d.base }), corpo: null };
      if (d.file === PORTA) {
        /* a chi apre l'indirizzo della porta dal browser il portiere dice chi è, e ciò che l'involucro gli ha dato da
           dire (versione del file montato, nodo): così si controlla che su Bunny ci sia il file del repository */
        if (metodo !== 'POST') return no(405, 'forma', richiesta.cartello || null, { allow: 'POST' });
        if (richiesta.lunghezza > MAX_CORPO) return no(413, 'forma');
        return porta(richiesta, t);
      }
      if (metodo !== 'GET' && metodo !== 'HEAD') return no(405, 'forma', null, { allow: 'GET, HEAD' });
      if (pubblico(d.file)) return consegna(d, metodo, true, richiesta.cartello);
      if (await dentroCon(richiesta.cookie, t)) return consegna(d, metodo, false, richiesta.cartello);
      /* senza lasciapassare: a chi apre una pagina, la pagina d'ingresso; a ogni altra richiesta, «vietato» */
      const pagina = richiesta.destinazione ? richiesta.destinazione === 'document' : /\btext\/html\b/.test(String(richiesta.accetta || ''));
      if (pagina) return { stato: 302, testa: testa({ location: d.base + INGRESSO }), corpo: null };
      return no(403, 'ingresso');
    }
    function ricevi(richiesta) {
      return tratta(richiesta).catch(e => e && e.rifiuto ? no(e.stato || 422, e.rifiuto.motivo, e.rifiuto)
        : e && e.illeggibile ? no(500, 'illeggibile', { file: e.illeggibile })
        : e && e.deposito ? no(502, 'deposito', { spazio: e.deposito.spazio, che: e.deposito.che, codice: e.deposito.stato })
        : no(500, 'guasto'));
    }
    return { ricevi, cookie: COOKIE };
  }

  return { VERSIONE, SESSIONE_MS, CONTROLLO_MS, ATTESA_GIORNI, TOLTO_GIORNI, SFIDA_MS, INVITO_MS, FINESTRA_MS, GIORNI, SBAGLI, FERMO_MS, MAX_INVITI, MAX_DISPOSITIVI, AVVIO_MIN, SEGRETO_MIN, MAX_CORPO, PUBBLICI, PORTA, SENZA_FIRMA, FIRMATE, TIPI, RADICE, CARTELLA, ORIGINE, percorsi, crea };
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

/* Le intestazioni di sicurezza dell'app della redazione, dal modello del repository. */
const INTESTAZIONI = {"Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://photon.komoot.io https://eventi.particity.it https://mappa.particity.it https://sportello-eventi.particity.it https://sportello-segnalazioni.particity.it https://sportello-archivio.particity.it; worker-src 'self' blob:; child-src 'self' blob:; manifest-src 'self'; frame-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'; upgrade-insecure-requests","Strict-Transport-Security":"max-age=31536000; includeSubDomains","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Cross-Origin-Opener-Policy":"same-origin","Permissions-Policy":"geolocation=(self), camera=(), microphone=(), payment=(), usb=(), serial=(), bluetooth=(), hid=(), midi=(), display-capture=(), browsing-topics=()","X-Robots-Tag":"noindex, nofollow"};

/* La versione del file montato: l'impronta del suo contenuto, scritta da strumenti/monta-sportello.mjs. */
const VERSIONE_SPORTELLO = "4784d883cce0";
const amb = k => process.env[k] || '';
/* Dove gira lo script: come gli sportelli, il portiere lavora soltanto su un nodo di Bunny che sta in uno Stato
   dell'Unione europea (sportelli/bunny-archivio.js). Altrove, o senza saperlo, rifiuta con il motivo «luogo» e non
   tocca l'archiviazione: la password di uno spazio non parte. */
const STATI_UE = ['AT', 'BE', 'BG', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'HU', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK'];
let nodoNoto = null;
async function nodo() {
  if (nodoNoto) return nodoNoto;
  let sigla = null, stato = null;
  try { const f = await import('bunny.net:functions'); sigla = (f.server && f.server.zoneCode) || null; stato = (f.placement && f.placement.location && f.placement.location.country) || null; } catch (e) { sigla = null; stato = null; }
  return (nodoNoto = { sigla, stato, unione: typeof stato === 'string' && STATI_UE.includes(stato.toUpperCase()) });
}
/* Il nodo che ha ricevuto la richiesta: il portiere lo dice soltanto, per il controllo dal browser. */
const entrata = request => { try { return (request.bunny && request.bunny.pop) || null; } catch (e) { return null; } };
const SERVER_AMMESSI = ['storage.bunnycdn.com', 'se.storage.bunnycdn.com'];
const server = () => amb('SERVER_SPAZIO') || SERVER_AMMESSI[0];

const M = globalThis.AGR_MODULI, P = M.portiere;
const radiceApp = () => amb('RADICE_APP') || '/';
const cartella = () => amb('CARTELLA_PORTIERE') || 'portiere';
/* Le impronte si scrivono come nella schermata «Chiavi»: quattro gruppi di quattro cifre. Gli spazi e le maiuscole non
   contano: il portiere le rimette nella forma attesa prima di confrontarle. */
const direzione = () => amb('IMPRONTE_DIREZIONE').split(',').map(x => x.replace(/\s+/g, '').toLowerCase().replace(/(.{4})(?=.)/g, '$1 ')).filter(Boolean);
/* Che cosa manca, o non va, tra le variabili e i segreti dello script: soltanto i nomi, mai i valori. */
const OBBLIGATORIE = ['SPAZIO_APP', 'CHIAVE_SPAZIO_APP', 'SPAZIO_RISERVATO', 'CHIAVE_SPAZIO_RISERVATO', 'ORIGINE', 'SEGRETO_SESSIONI'];
function manca() {
  const m = OBBLIGATORIE.filter(k => !amb(k));
  if (!SERVER_AMMESSI.includes(server())) m.push('SERVER_SPAZIO');
  /* su Bunny l'indirizzo dell'app ha sempre il lucchetto */
  if (amb('ORIGINE') && !(amb('ORIGINE').startsWith('https://') && P.ORIGINE.test(amb('ORIGINE')))) m.push('ORIGINE');
  if (amb('SEGRETO_SESSIONI') && amb('SEGRETO_SESSIONI').length < P.SEGRETO_MIN) m.push('SEGRETO_SESSIONI');
  if (!P.RADICE.test(radiceApp())) m.push('RADICE_APP');
  if (!P.CARTELLA.test(cartella())) m.push('CARTELLA_PORTIERE');
  if (amb('CODICE_PRIMO_AVVIO') && amb('CODICE_PRIMO_AVVIO').length < P.AVVIO_MIN) m.push('CODICE_PRIMO_AVVIO');
  if (direzione().some(x => !M.pacchetto.IMPRONTA.test(x))) m.push('IMPRONTE_DIREZIONE');
  if (amb('SPAZIO_APP') && amb('SPAZIO_APP') === amb('SPAZIO_RISERVATO')) m.push('SPAZIO_APP');   // i file dell'app non stanno nello spazio riservato
  return m;
}
/* Il deposito: lo spazio dell'app (soltanto letto) e lo spazio riservato. */
const deposito = M.depositoBunny.crea({ fetch: (u, o) => fetch(u, o), server, pronto: () => !manca().length,
  spazi: { 'app/': { etichetta: 'app', nome: () => amb('SPAZIO_APP'), chiave: () => amb('CHIAVE_SPAZIO_APP') },
    'riservato/': { etichetta: 'riservato', nome: () => amb('SPAZIO_RISERVATO'), chiave: () => amb('CHIAVE_SPAZIO_RISERVATO') } } });
let portiere = null;
const ilPortiere = () => portiere || (portiere = P.crea({ deposito, pacchetto: M.pacchetto, ingresso: M.ingresso, origine: amb('ORIGINE'), radice: radiceApp(), cartella: cartella(),
  segreto: () => amb('SEGRETO_SESSIONI'), primoAvvio: () => amb('CODICE_PRIMO_AVVIO'), direzione, intestazioni: INTESTAZIONI }));

/* Il corpo di una richiesta, letto con un tetto: chi manda un corpo lunghissimo senza dichiararne la lunghezza non fa
   leggere al portiere tutto il resto. Il tetto è in byte, quattro volte quello in caratteri della logica (un carattere
   pesa al più quattro byte): la logica poi ricontrolla i caratteri. */
async function testoCorto(request) {
  if (!request.body) return '';
  const lettore = request.body.getReader(), pezzi = [], tetto = 4 * P.MAX_CORPO;
  let n = 0;
  for (;;) {
    const { done, value } = await lettore.read();
    if (done) break;
    n += value.byteLength;
    if (n > tetto) {
      try { await lettore.cancel(); } catch (e) { /* niente da fare */ }
      const x = new Error('portiere: richiesta troppo lunga'); x.lungo = true; throw x;
    }
    pezzi.push(value);
  }
  const tutto = new Uint8Array(n);
  let i = 0;
  for (const p of pezzi) { tutto.set(p, i); i += p.byteLength; }
  return new TextDecoder().decode(tutto);
}

const JSON_TESTA = { 'content-type': 'application/json', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow' };
async function gestisci(request) {
  /* prima di tutto: se manca una variabile o un segreto il portiere lo dice, a qualunque indirizzo lo si chiami */
  const m = manca(), n = await nodo();
  if (m.length) return new Response(JSON.stringify({ esito: 'rifiutato', motivo: 'configurazione', manca: m, sportello: 'portiere', versione: VERSIONE_SPORTELLO, nodo: n, entrata: entrata(request) }), { status: 500, headers: JSON_TESTA });
  /* fuori dall'Unione europea, o senza sapere dove gira, il portiere non lavora e non tocca l'archiviazione */
  if (!n.unione) return new Response(JSON.stringify({ esito: 'rifiutato', motivo: 'luogo', sportello: 'portiere', versione: VERSIONE_SPORTELLO, nodo: n, entrata: entrata(request) }), { status: 503, headers: JSON_TESTA });
  const h = k => request.headers.get(k) || '';
  let percorso = '';
  try { percorso = new URL(request.url).pathname; } catch (e) { percorso = ''; }
  const r = await ilPortiere().ricevi({ metodo: request.method, percorso, cookie: h('cookie'), origine: h('origin'), destinazione: h('sec-fetch-dest'), accetta: h('accept'),
    lunghezza: Number(h('content-length')) || 0, testo: () => testoCorto(request),
    cartello: { versione: VERSIONE_SPORTELLO, nodo: n, entrata: entrata(request) } });
  return new Response(r.corpo, { status: r.stato, headers: r.testa });
}
BunnySDK.net.http.serve(gestisci);
