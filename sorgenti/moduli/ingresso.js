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
