/* Configurazione dell'app: l'unico punto in cui stanno il nome del servizio, il titolare,
   le caselle di posta, gli indirizzi e le versioni dei testi pubblicati.

   Il montaggio (sorgenti/build.js) la legge e:
   - la scrive in ogni uscita come config.js (window.AGR_CONFIG), caricato prima del resto dell'app;
   - ne inserisce i valori nella pagina e nei testi pubblicati al posto dei segnaposto {nome}, {titolare},
     {casella_contatto}, {casella_autorita} e {licenze} (sorgenti/testi-pubblicati.js).
   Nel codice il nome si usa con la costante NOME; nelle traduzioni con la variabile {nome},
   che tr() riempie da sé. Per cambiare nome o recapiti basta cambiare questo file e rimontare.
   Una prova automatica fallisce se il nome compare scritto altrove nei sorgenti.

   Le chiavi della memoria del telefono non contengono il nome (sorgenti/moduli/memoria.js, T-026).
   I valori tra parentesi quadre sono segnaposto: l'app li mostra come testo, senza collegamento. */
'use strict';

module.exports = {
  // Nome del servizio, come compare ovunque nell'app (§ 2.1; § 13.8). Particity dal 09/12/2026 (T-078; prima Agorapp).
  nome: 'Particity',

  // Riga di descrizione dell'app pubblica installata (manifest, «description»): la mostra il telefono quando propone
  // di installarla. Decisa il 09/12/2026 (piano della Fase 2, domanda A5); la prende dai testi pubblicati del 18/11/2026.
  descrizione: 'Mappa degli eventi pubblici della città',

  // Colori con cui il telefono presenta l'app installata (manifest, T-028): barra in alto e schermata d'avvio.
  aspetto: { colore_tema: '#FFFDF8', colore_sfondo: '#F5F0E8' },

  // Chi risponde del servizio: compare sempre accanto al nome nei testi pubblici (§ 2.1).
  titolare: 'Lorenzo Calcagno',

  // Caselle presso Proton, sul dominio del servizio (§§ 2.6, 7.5): nascono con T-076. contatto è la casella per gli
  // utenti (note legali, informativa, condizioni d'uso, accanto al modulo «Segnala»); autorita compare soltanto nelle
  // note legali, nella parte scritta anche in inglese (T-055).
  caselle: {
    contatto: '[casella di contatto]',
    autorita: '[casella per le autorità]',
  },

  // Indirizzi base: i nomi del dominio del servizio su Bunny, dall'11/12/2026 (T-064, T-074; piano della Fase 2, R4;
  // documento «Particity — Giorno 3: spazi, zone di consegna e nomi su Bunny»). Sempre https, senza percorso.
  // Chi li usa. L'app aperta dal dominio del servizio (o da qualunque indirizzo che non sia il repository) usa questi
  // indirizzi. L'app aperta dal repository, cioè il collegamento di prova (githack) e le prove automatiche, è «sul
  // banco di prova» e usa SEMPRE le cose finte del repository (eventi inventati di prova/archivio/, mappa di prova di
  // Torino, sportelli di prova nel browser), anche con questi indirizzi scritti: sorgenti/moduli/banco.js. Per questo
  // scrivere un indirizzo qui non «accende» nulla sul banco di prova, e le prove non contattano mai il servizio vero.
  // Il dominio del servizio è quello di app_pubblica: su quel dominio, e su tutti i suoi nomi, il banco non c'è mai.
  // Le copie di prova dei rami stanno su https://prove.particity.it/prove/<ramo>/ (spazio delle prove, le porta il
  // fattorino): l'app non contatta quel nome, quindi non sta in questo elenco.
  // Vuoto = non ancora esistente.
  indirizzi: {
    app_pubblica: 'https://particity.it',               // l'app pubblica, dal giorno del lancio (decisione A6; T-074, T-081)
    app_redazione: 'https://redazione.particity.it',    // l'app della redazione, non indicizzata e con accesso protetto (T-033, T-065)
    eventi: 'https://eventi.particity.it',              // archivio pubblico degli eventi (T-021, T-065)
    mappa: 'https://mappa.particity.it',                // file della mappa e mappa.json (T-065, T-073)
    sportello_pubblicazione: 'https://sportello-eventi.particity.it',       // T-038, T-065
    sportello_segnalazioni: 'https://sportello-segnalazioni.particity.it', // T-051, T-065; l'app pubblica lo usa solo con segnalazioni.sportello (T-071)
    archivio: 'https://sportello-archivio.particity.it',                    // sportello dell'archivio dei registri: T-053, T-065
    ricerca_indirizzi: 'https://photon.komoot.io', // Photon (komoot, Germania), § 2.4
  },

  // Pagine esterne che l'app apre soltanto al tocco della persona: il telefono non le contatta da sé.
  // La prova degli indirizzi (prove/indirizzi.js) ammette nell'app solo questi e gli indirizzi qui sopra.
  collegamenti: [
    'https://www.openstreetmap.org/copyright', // avviso di provenienza della mappa (§ 6.6; § 31.1)
    'https://www.garanteprivacy.it',           // autorità di controllo, nell'informativa (reclamo)
  ],

  // Il modulo «Segnala» (T-050, T-051; § 7.5, misura 3). sportello: false = la segnalazione parte con il messaggio di
  // posta già compilato verso la casella per gli utenti (la soluzione ponte, usata fino al 29/12/2026); true = parte,
  // chiusa, per lo sportello delle segnalazioni (indirizzi.sportello_segnalazioni). Acceso il 29/12/2026 (T-071, giorno 7
  // della Fase 2), dopo l'allacciamento (T-065). Se lo sportello rifiuta, per esempio perché il limite è raggiunto, o
  // non risponde, il modulo propone la posta. Per tornare alla posta basta rimettere false e rimontare.
  // Sul banco di prova (l'app aperta dal repository) il modulo usa lo sportello di prova quando questo ha il lucchetto
  // (decisione del 26/11/2026), qualunque cosa dica questo interruttore.
  segnalazioni: { sportello: true },

  // Strumenti che aspettano una decisione prima dell'uso. false = spento con lo sportello vero (con lo sportello di prova,
  // cioè sul banco di prova, funziona sugli eventi inventati). esporta_assistenza: «Esporta per assistenza» (T-049; § 2.6), si accende soltanto
  // dopo il sì nella revisione finale del libro mastro (sezione 6 del piano).
  funzioni: { esporta_assistenza: false },

  // Versioni dei quattro testi pubblicati (Parte VI del libro mastro; T-055, docs/testi-pubblicati.md). Ogni testo sta in
  // sorgenti/testi/<lingua>/<testo>.html. null = in preparazione: il file è un segnaposto e la pagina lo dice. Quando
  // arriva il testo (T-080): { versione: '1.0', data: 'AAAA-MM-GG' }, il giorno della pubblicazione.
  testi: {
    informativa: null,
    dati_locali: null,
    note_legali: null,
    condizioni_uso: null,
  },
};
