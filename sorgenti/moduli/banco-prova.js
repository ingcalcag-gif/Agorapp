/* La cassetta del banco: ciò che serve soltanto allo sportello di prova (15/12/2026, giorno 4 della Fase 2: voce T-065;
   difetto C-11 del controllo del 30/11/2026; decisione di Lorenzo del 14/12/2026, strada A; documenti:
   sorgenti/LEGGIMI.md, «La cassetta del banco»; docs/sportello-pubblicazione.md, «Lo sportello di prova»).

   Sul banco di prova, cioè con l'app aperta dal repository (sorgenti/moduli/banco.js), lo sportello di prova tiene un
   archivio finto nella memoria del browser per i file: lo scrive l'app della redazione, e l'app pubblica aperta dallo
   stesso indirizzo lo legge e ci deposita le segnalazioni inventate. Fuori dal banco tutto questo non esiste.

   Fino al 15/12/2026 il codice che lo fa stava nei pezzi comuni, quindi anche nell'app pubblica che va sul sito, dove
   non serve mai (difetto C-11). Ora sta qui, e arriva alle due app per due strade:
   - nell'app della redazione entra nel montaggio, con la logica degli sportelli che lo sportello di prova fa girare;
   - nell'app pubblica NON entra: il montaggio lo scrive, con la logica dello sportello delle segnalazioni, in un file a
     parte, dist/banco/cassetta.js, che l'app pubblica chiede soltanto quando è sul banco di prova e in questo browser
     c'è già un archivio finto. Il file sta nel repository (lo legge il collegamento di prova) e il fattorino non lo
     conosce: porta su Bunny soltanto dist/pubblica e dist/redazione.

   deposito(base, cassa) → il deposito dello sportello di prova: {leggi, scrivi, togli, elenca}, come lo vuole la logica
     di ogni sportello. I percorsi diventano indirizzi finti sotto «base» (…/prova/sportello/), tenuti nella memoria del
     browser per i file e mai chiesti alla rete. cassa() dà quella memoria: la apre chi chiama, a ogni passo, con la
     chiave dell'elenco chiuso (sorgenti/moduli/memoria.js, voce prova_sportello), così dopo «Svuota lo sportello di
     prova» non resta in mano una memoria cancellata.
   sorgente(base, cassa) → da dove leggere gli eventi quando lo sportello di prova ha pubblicato qualcosa:
     {dove, finto: true, fetch}, oppure null se nell'archivio finto non c'è un indice.
   Il modulo non nomina nessuna memoria del browser e non contatta la rete.
   Nel browser si trova in window.AGR_MODULI.bancoProva; in Node (prove) con require(). */
(function (radice, fabbrica) {
  const m = fabbrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (radice.AGR_MODULI = radice.AGR_MODULI || {}).bancoProva = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function deposito(base, cassa) {
    return {
      leggi: async p => { const r = await (await cassa()).match(base + p); return r ? r.text() : null; },
      scrivi: async (p, t) => { await (await cassa()).put(base + p, new Response(t, { headers: { 'content-type': 'application/json' } })); },
      togli: async p => { await (await cassa()).delete(base + p); },
      elenca: async pre => (await (await cassa()).keys()).map(r => r.url).filter(u => u.startsWith(base + pre)).map(u => u.slice(base.length))
    };
  }

  async function sorgente(base, cassa) {
    const c = await cassa(), dove = base + 'pubblico/';
    if (!(await c.match(dove + 'indice.json'))) return null;
    return { dove, finto: true, fetch: async u => (await c.match(String(u))) || new Response('', { status: 404 }) };
  }

  return { deposito, sorgente };
});
