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
