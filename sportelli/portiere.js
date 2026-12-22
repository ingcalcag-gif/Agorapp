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
