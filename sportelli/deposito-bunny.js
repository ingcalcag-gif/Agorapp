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
