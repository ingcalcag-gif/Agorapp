/* Il banco di prova (11/12/2026, giorno 3 della Fase 2: voci T-064 e T-074 del piano di adeguamento; documento:
   sorgenti/LEGGIMI.md, «Nome, recapiti e indirizzi»).

   Dall'11/12/2026 la configurazione (sorgenti/config.js) porta gli indirizzi veri del servizio: archivio degli eventi,
   mappa, sportelli. L'app però si apre da due tipi di posto, e solo da uno dei due li deve usare.

   - Dal repository: il collegamento di prova (githack) e le prove automatiche, che servono l'app da …/dist/<uscita>/.
     Qui l'app è «sul banco di prova» e usa SEMPRE le cose finte che stanno nel repository: gli eventi inventati di
     prova/archivio/, la mappa di prova di Torino in mappa/prova/, gli sportelli di prova che girano nel browser. Non
     contatta mai l'archivio, la mappa o gli sportelli veri, nemmeno dopo il lancio: così le prove automatiche non toccano
     il servizio vero e nessun evento reale passa da GitHub (decisione di Lorenzo dell'11/12/2026).
   - Da ogni altro indirizzo (il dominio del servizio: l'app pubblica, l'app della redazione, le copie di prova dei rami
     nello spazio delle prove): l'app usa gli indirizzi della configurazione, e nessuna cosa finta.

   Come lo riconosce: dal percorso della pagina, che sul banco contiene /dist/ (il fattorino porta su Bunny il contenuto
   di dist/pubblica e dist/redazione, senza la cartella dist: lì quel tratto non c'è). In più, sul dominio del servizio
   (quello dell'app pubblica nella configurazione, con tutti i suoi nomi) il banco non c'è mai, qualunque sia il
   percorso: un indirizzo scritto a mano con /dist/ dentro non può riportare le cose finte sul sito vero.

   base(luogo, cfg) → l'indirizzo della radice del repository, con la barra in fondo, oppure '' se l'app non è sul banco.
   indirizzo(nome, luogo, cfg) → l'indirizzo vero di quel servizio, oppure '' sul banco o se la configurazione non lo ha.
   Il modulo non scarica e non salva nulla. Nel browser si trova in window.AGR_MODULI.banco; in Node con require(). */
(function (radice, fabbrica) {
  const m = fabbrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (radice.AGR_MODULI = radice.AGR_MODULI || {}).banco = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TRATTO = '/dist/';
  const nome = u => { try { return new URL(String(u)).hostname.toLowerCase(); } catch (e) { return ''; } };

  /* Il dominio del servizio: il nome dell'app pubblica nella configurazione. */
  const dominio = cfg => nome(((cfg || {}).indirizzi || {}).app_pubblica || '');
  /* Questo nome è il dominio del servizio, o uno dei suoi nomi (redazione., prove., …)? */
  function delServizio(host, cfg) {
    const d = dominio(cfg), h = String(host || '').toLowerCase().replace(/\.$/, '');
    return !!d && (h === d || h.endsWith('.' + d));
  }

  function base(luogo, cfg) {
    if (!luogo || !/^https?:$/.test(luogo.protocol || '')) return '';
    const percorso = String(luogo.pathname || ''), i = percorso.lastIndexOf(TRATTO);
    if (i < 0) return '';
    /* senza il dominio del servizio nella configurazione non si può escludere di esserci sopra: niente banco */
    if (!dominio(cfg) || delServizio(luogo.hostname, cfg)) return '';
    return luogo.origin + percorso.slice(0, i) + '/';
  }

  function indirizzo(quale, luogo, cfg) {
    if (base(luogo, cfg)) return '';
    const u = ((cfg || {}).indirizzi || {})[quale];
    return typeof u === 'string' ? u : '';
  }

  return { base, indirizzo, delServizio };
});
