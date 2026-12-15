/* Lo sportello di pubblicazione (voci T-038, T-039 e T-040 del piano di adeguamento; documento:
   docs/sportello-pubblicazione.md).

   Libro mastro, § 2.4 («La pubblicazione firmata», «Lo storico e le copie di sicurezza»): gli eventi si scrivono
   nell'archivio da una sola porta, questo programma, che accetta un pacchetto soltanto se porta la firma della
   Redazione; rifiuta i pacchetti fuori dalla finestra di tempo o già ricevuti; dopo pochi tentativi errati smette di
   rispondere per un tempo; se la firma è valida scrive gli eventi (quadranti e indice), salva una copia datata nello
   storico e fa aggiornare la rete di consegna. § 3.11; § 3.13 (rettifica, limitazione); § 5.2; § 7.5.

   Qui c'è soltanto la logica, uguale dovunque giri: su Bunny la avvolge sportelli/bunny-pubblicazione.js (Fase 2,
   T-065); in Fase 1 la stessa logica gira dentro il browser, nello «sportello di prova» dell'app della redazione
   (sorgenti/redazione/sportello-prova.js), con un archivio finto. Chi la avvolge le dà:

   - deposito: {leggi(percorso) → testo o null, scrivi(percorso, testo), togli(percorso), elenca(prefisso) → percorsi}.
     I percorsi che cominciano con «pubblico/» sono l'archivio che i telefoni leggono (indice.json e quadranti/); quelli
     che cominciano con «riservato/» non sono pubblici: le chiavi autorizzate, l'elenco completo degli eventi con quelli
     sospesi, lo storico, i numeri già ricevuti e i tentativi errati;
   - ora: l'orologio; cripto: gli strumenti di cifratura; regioni: i confini per i numeri per regione; vocabolario:
     strati e temi dell'app; svuota(percorsi): fa aggiornare la rete di consegna (facoltativa).

   Lo sportello riceve soltanto il testo del pacchetto: non vede e non conserva l'indirizzo di chi lo manda. I tentativi
   errati si contano per dispositivo della Redazione (decisione del 23/11/2026): chi non è un dispositivo autorizzato è
   rifiutato subito, sempre, e non può chiudere la porta agli altri.

   Le chiavi autorizzate non arrivano mai con un pacchetto: stanno in riservato/chiavi.json, che su Bunny scrive il
   Responsabile infrastruttura con i file della schermata «Chiavi» (le parti pubbliche, l'avviso di revoca); nello
   sportello di prova lo scrivono i comandi «ammetti» e «revoca» qui sotto.

   Gli eventi nascosti (T-045; § 2.3; docs/eventi-nascosti.md) arrivano già cifrati: lo sportello non sa aprirli. Di
   ognuno conosce l'identificativo, l'impronta della password (il nome del file), il giorno in cui esce dalla mappa
   (decisione del 25/11/2026: soltanto il giorno, non l'ora) e il file illeggibile, che scrive in pubblico/nascosti/
   con l'impronta come nome. Due eventi nascosti non possono avere la stessa impronta, cioè la stessa password.

   Nel browser si trova in window.AGR_MODULI.sportello (dopo eventi.js, nascosti.js, quadranti.js, pacchetto.js e
   sportelli/viaggi.js); in Node con require(). */
(function (radice, fabbrica) {
  const nodo = typeof module === 'object' && module.exports && typeof require === 'function';
  const M = nodo ? { eventi: require('../sorgenti/moduli/eventi.js'), quadranti: require('../sorgenti/moduli/quadranti.js'), pacchetto: require('../sorgenti/moduli/pacchetto.js'),
    nascosti: require('../sorgenti/moduli/nascosti.js'), viaggi: require('./viaggi.js') } : (radice.AGR_MODULI || {});
  const m = fabbrica(M.eventi, M.quadranti, M.pacchetto, M.nascosti, M.viaggi, radice);
  if (nodo) module.exports = m;
  else (radice.AGR_MODULI = radice.AGR_MODULI || {}).sportello = m;
})(typeof self !== 'undefined' ? self : this, function (E, Q, P, N, V, radice) {
  'use strict';
  if (!E || !Q || !P || !N || !V) throw new Error('sportello: servono prima eventi.js, nascosti.js, quadranti.js, pacchetto.js e viaggi.js');

  const VERSIONE = 1;
  const TENTATIVI = 5;                    // firme sbagliate, a nome dello stesso dispositivo…
  const QUARTO_MS = 15 * 6e4;             // …in un quarto d'ora…
  const FERMO_MS = 15 * 6e4;              // …e lo sportello non risponde a quel dispositivo per un quarto d'ora
  const MAX_EVENTI = 2000;                // eventi in un solo pacchetto
  const CINQUE_ANNI_MS = 5 * 365.25 * 864e5;   // § 3.14: lo storico si conserva cinque anni (si controlla nel riesame)
  /* I motivi del ritiro prima della fine (cap. 22, colonna «Ritiro prima della fine»; §§ 5.2 e 7.5). */
  const MOTIVI = ['annullato', 'errore', 'esclusione', 'richiesta', 'segnalazione', 'ordine'];
  const PUB = 'pubblico/', RIS = 'riservato/', NASC = PUB + 'nascosti/';
  const F = { chiavi: RIS + 'chiavi.json', stato: RIS + 'stato.json', visti: RIS + 'visti.json', tentativi: RIS + 'tentativi.json',
    elenco: RIS + 'storico/elenco.json', copie: RIS + 'storico/copie/', codici: RIS + 'registro/codici.json', righe: RIS + 'registro/righe/',
    allinea: RIS + 'allineamento.json' };
  /* I viaggi nell'archiviazione (15/12/2026, T-065; sportelli/viaggi.js). Bunny ammette al più 50 richieste verso
     l'esterno per ogni richiesta ricevuta da uno script: lo sportello tiene il conto dei viaggi che fa per ogni
     pacchetto e non comincia un lavoro che non potrebbe finire. Una pubblicazione ha una parte fissa (i file riservati:
     meno di venti viaggi) e una parte che dipende da quanti file pubblici cambiano: questa si fa a passi, e ciò che una
     richiesta non riesce a fare resta scritto in un segno, riservato/allineamento.json, e lo finisce la richiesta
     seguente («allinea»). Le letture lunghe (registro, copia di sicurezza) si fermano quando i viaggi finiscono e dicono
     da dove riprendere. MAX_FILE_PARTE: quanti file può portare una parte di «ricostruisci» (un viaggio per file). */
  const MAX_FILE_PARTE = 25;
  /* Una pubblicazione alla volta. Con l'allineamento a passi una pubblicazione può durare più richieste: se intanto ne
     arrivasse un'altra, da un altro dispositivo, le due lavorerebbero insieme agli stessi file pubblici con due elenchi
     diversi, e una potrebbe togliere i file che l'altra ha appena scritto. Per questo il segno porta l'ora dell'ultimo
     passo: finché è fresco (meno di OCCUPATO_MS), «scrivi» e «ripristina» sono rifiutati con il motivo «occupato» e con
     i secondi da aspettare, senza scrivere nulla. Un segno più vecchio è di un allineamento interrotto: la
     pubblicazione nuova entra e lo porta a termine con il suo elenco. */
  const OCCUPATO_MS = 20000;
  /* Il registro delle fonti (cap. 22; T-041, T-043): con una pubblicazione può arrivare, nello stesso pacchetto firmato,
     la busta cifrata con le sue righe. Lo sportello non la sa aprire (la chiave del registro sta solo sui dispositivi
     della Redazione): ne controlla la forma, la conserva in riservato/registro/righe/ accanto alla copia datata e dà a
     ogni evento nuovo il suo codice F, uno dopo l'altro, così due dispositivi non danno mai lo stesso codice a due
     eventi (§ 18.4: i codici non si riusano e non si rinumerano). La busta non entra mai nei file pubblici.
     Decisione del 24/11/2026: fino allo sportello dell'archivio (T-053) il registro arriva insieme all'evento.
     Con la busta può arrivare registroDa, il primo numero F che lo sportello può dare: le righe scritte a mano prima
     dell'app hanno già i loro codici, e il contatore passa oltre (T-043). La lettura firmata «registro» restituisce le
     buste conservate e gli eventi pubblicati nel periodo, per il controllo della corrispondenza (cap. 22, regola 4) e
     per un secondo dispositivo, che le apre con la stessa chiave del registro. */
  const TIPO_BUSTA = 'registro-fonti-redazione', TIPO_RIGHE = 'registro-righe', MAX_BUSTA = 1500000;
  const TIPO_COPIA = 'copia-pubblicazione', TIPO_PUBBLICHE = 'chiavi-pubbliche-redazione', TIPO_REVOCA = 'revoca-chiave-redazione';
  const NOME_COPIA = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-[0-9a-f]{8}$/;
  const MAX_BUSTE = 500, MAX_F = 99999;
  /* La copia di sicurezza degli eventi fuori da Bunny (T-054; § 2.4, «Lo storico e le copie di sicurezza»; decisioni del
     27/11/2026, nn. 6 e 8). «immagine» legge, a pagine, i file riservati che la copia deve contenere: l'elenco degli
     eventi (stato.json), lo storico (elenco e copie datate) e il registro delle fonti (codici F e buste); non le chiavi
     ammesse, i numeri ricevuti, i tentativi errati né i file degli altri sportelli. «ricostruisci» li riversa in uno
     sportello vuoto (oggi lo sportello di prova svuotato; con T-072 la cartella di prova su Bunny, o lo spazio nuovo dopo
     la perdita dell'account), a parti, ciascuna con il suo pacchetto firmato: i file viaggiano accanto al pacchetto
     ({pacchetto, file}) e il pacchetto ne porta le impronte SHA-256, così la firma li copre tutti. Lo sportello accetta la
     prima parte soltanto se è vuoto, così non si può cancellare per errore l'archivio vero; finché la ricostruzione non è
     finita (il segno riservato/ricostruzione.json) non pubblica nient'altro. L'ultima parte porta l'elenco degli eventi
     come la Redazione lo rimanda dopo aver ripetuto le rimozioni chieste dopo la data della copia (§ 3.13, passo 4): lo
     sportello lo pubblica come ogni pubblicazione, con la sua copia datata. */
  const MARCA = RIS + 'ricostruzione.json', MAX_PAGINA = 3e6, MAX_INVOLUCRO = 12e6, MAX_PARTI = 100000;
  const IMMAGINE = [/^riservato\/stato\.json$/, /^riservato\/storico\/elenco\.json$/, /^riservato\/storico\/copie\/\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-[0-9a-f]{8}\.json$/,
    /^riservato\/registro\/codici\.json$/, /^riservato\/registro\/righe\/\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-[0-9a-f]{8}\.json$/];
  const nellImmagine = x => IMMAGINE.some(re => re.test(x));
  /* le cartelle da elencare una per una: su Bunny l'elenco di una cartella non comprende le sottocartelle */
  const CARTELLE_IMMAGINE = [RIS + 'storico/', RIS + 'storico/copie/', RIS + 'registro/', RIS + 'registro/righe/'];
  const RIGA = /^[^\u0000-\u001F\u007F-\u009F]*$/;

  const iso = ms => new Date(ms).toISOString();
  function rifiuto(motivo, extra) { const e = new Error('sportello: ' + motivo); e.rifiuto = Object.assign({ motivo }, extra || {}); return e; }
  const corto = x => (typeof x === 'string' ? x : String(x)).slice(0, 40);

  function crea(o) {
    const ora = o.ora || (() => Date.now()), cripto = o.cripto || radice.crypto || (typeof globalThis === 'object' ? globalThis.crypto : null);
    const regioni = o.regioni || [], opzEv = o.vocabolario ? { vocabolario: o.vocabolario } : undefined;
    const pagina = o.pagina || MAX_PAGINA;   // i caratteri di una pagina di «immagine» (nelle prove, più piccola)
    /* il deposito con i viaggi contati (sportelli/viaggi.js); o.tetto: il limite di chi fa girare lo sportello */
    const conto = V.conta(o.deposito, o.tetto), dep = conto.deposito, liberi = conto.liberi;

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
    const risposta = (stato, corpo) => ({ stato, corpo: Object.assign({ sportello: 'pubblicazione', v: VERSIONE, ora: iso(ora()) }, corpo) });

    /* ---------- L'elenco completo degli eventi (riservato): pubblicati e sospesi, senza quelli già usciti ---------- */
    async function statoVivo(t) {
      const s = await leggiJson(F.stato, null) || {};
      const vivo = ev => E.uscitaMs(ev) > t, tutti = (s.eventi || []).concat(s.sospesi || []);
      const eventi = (s.eventi || []).filter(vivo), sospesi = (s.sospesi || []).filter(vivo);
      /* gli eventi nascosti restano fino alla fine del giorno in cui escono dalla mappa (ora italiana) */
      const vivoN = x => !!x && N.vivo(x.giorno, t), nascosti = (s.nascosti || []).filter(vivoN), nascostiSospesi = (s.nascostiSospesi || []).filter(vivoN);
      return { eventi, sospesi, nascosti, nascostiSospesi, usciti: tutti.length - eventi.length - sospesi.length, aggiornato: s.aggiornato || null };
    }
    /* Ogni evento passa dallo stesso controllo dell'app (sorgenti/moduli/eventi.js): se uno solo non lo supera, il
       pacchetto si rifiuta intero e non si scrive nulla. */
    function controllaEventi(lista) {
      const dettagli = [], visti = new Set();
      for (const ev of lista) {
        const err = E.controlla(ev, opzEv);
        if (!err.length && !Q.quadrante(ev.lat, ev.lng)) err.push('fuori dalla griglia');
        if (!err.length && visti.has(ev.id)) err.push('identificativo ripetuto');
        if (!err.length) visti.add(ev.id);
        else dettagli.push({ id: ev && typeof ev.id === 'string' ? corto(ev.id) : null, errori: err.slice(0, 5).map(x => String(x).slice(0, 200)) });
      }
      if (dettagli.length) throw rifiuto('evento', { dettagli: dettagli.slice(0, 20) });
    }
    /* Un evento nascosto arriva come {id, impronta, giorno, file}: lo sportello ne controlla soltanto la forma (il
       contenuto non lo sa leggere). Due voci dello stesso pacchetto con lo stesso identificativo o la stessa impronta
       fanno rifiutare il pacchetto intero. */
    function controllaNascosti(lista) {
      const dettagli = [], ids = new Set(), impronte = new Set();
      for (const x of lista) {
        const err = [];
        if (!x || typeof x !== 'object' || Array.isArray(x) || Object.keys(x).sort().join() !== 'file,giorno,id,impronta') err.push('campi diversi da id, impronta, giorno, file');
        else {
          if (typeof x.id !== 'string' || !E.ID.test(x.id)) err.push('id');
          if (typeof x.impronta !== 'string' || !N.IMPRONTA.test(x.impronta)) err.push('impronta');
          if (!N.giornoValido(x.giorno)) err.push('giorno');
          err.push(...N.controllaFile(x.file));
        }
        if (!err.length && (ids.has(x.id) || impronte.has(x.impronta))) throw rifiuto('impronta', { id: corto(x.id) });
        if (!err.length) { ids.add(x.id); impronte.add(x.impronta); }
        else dettagli.push({ id: x && typeof x.id === 'string' ? corto(x.id) : null, errori: err.slice(0, 5) });
      }
      if (dettagli.length) throw rifiuto('nascosto', { dettagli: dettagli.slice(0, 20) });
    }
    const lista = (c, k) => { const v = c[k]; if (v === undefined) return []; if (!Array.isArray(v) || v.length > MAX_EVENTI) throw rifiuto('contenuto'); return v; };

    /* ---------- Scrivere: l'elenco riservato, la copia datata nello storico, poi l'archivio pubblico ----------
       Prima ciò che è riservato, poi i file pubblici: se la scrittura si interrompe a metà, la pubblicazione seguente
       ricostruisce tutto dall'elenco. I file dei quadranti hanno la versione nel nome: si scrivono quelli nuovi, poi
       l'indice, e si tolgono subito tutti quelli che l'indice nuovo non nomina: un evento ritirato o sospeso non deve
       restare leggibile in un file vecchio. Il telefono che ha ancora l'indice di prima e non trova più un file
       richiede l'indice (sorgenti/moduli/archivio.js). */
    async function pubblica(p, t, operazione, riepilogo, eventi, sospesi, registro, nascosti, nascostiSospesi, posto, toccati, tieni) {
      nascosti = nascosti || []; nascostiSospesi = nascostiSospesi || [];
      /* se un evento non si può scrivere nei quadranti, ci si ferma qui, prima di scrivere qualunque cosa */
      const { file } = Q.costruisci(eventi, Object.assign({ adesso: t, regioni }, opzEv || {}));
      const quando = iso(t), nome = quando.replace(/[:.]/g, '-') + '-' + p.numero.slice(0, 8);
      /* I file nascosti da riscrivere comunque: quelli che questo pacchetto ha portato, più quelli che una pubblicazione
         precedente non aveva finito di riscrivere (tutti, se il segno di prima era rovinato). */
      const m = posto.marca, ci = new Set(nascosti.map(x => x.impronta));
      const riscrivi = m && m.tutti ? [...ci] : [...new Set((m ? m.riscrivi : []).concat(toccati || []))].filter(i => ci.has(i));
      /* Il segno si lascia prima di tutto: se questa richiesta si interrompe in un punto qualunque, resta scritto che i
         file pubblici possono non essere quelli dell'elenco riservato, e «allinea» li rimette a posto. */
      await scriviJson(F.allinea, { v: VERSIONE, quando, copia: nome, indice: false, riscrivi, passo: quando });
      await scriviJson(F.stato, { v: VERSIONE, aggiornato: quando, eventi, sospesi, nascosti, nascostiSospesi });
      if (registro) {
        await scriviJson(F.codici, registro.tutti);
        await scriviJson(F.righe + nome + '.json', { tipo: TIPO_RIGHE, v: VERSIONE, nome, quando, dispositivo: p.dispositivo, codici: registro.codici, busta: registro.busta });
      }
      await scriviJson(F.copie + nome + '.json', { tipo: TIPO_COPIA, v: VERSIONE, nome, quando, dispositivo: p.dispositivo, operazione, riepilogo, eventi, sospesi, nascosti, nascostiSospesi, pacchetto: p });
      const elenco = await leggiJson(F.elenco, []);
      const conti = Object.fromEntries(Object.entries(riepilogo).map(([k, v]) => [k, Array.isArray(v) ? v.length : v]));
      elenco.push({ nome, quando, dispositivo: p.dispositivo, operazione, riepilogo: conti, eventi: eventi.length, sospesi: sospesi.length, nascosti: nascosti.length, nascostiSospesi: nascostiSospesi.length });
      await scriviJson(F.elenco, elenco);

      /* Ciò che è riservato è scritto: ora i file pubblici, per quanti viaggi restano a questa richiesta. */
      const a = await allineaPubblico({ file, nascosti, quando, copia: nome, presenti: posto.presenti, nascPresenti: posto.nascPresenti, indice: false, riscrivi, tieni });
      return Object.assign({ quando, copia: nome, eventi: eventi.length, sospesi: sospesi.length, nascosti: nascosti.length, nascostiSospesi: nascostiSospesi.length, riepilogo, allineato: a.allineato, restano: a.restano },
        registro ? { registro: { codici: registro.codici } } : {});
    }

    /* ---------- I file pubblici, a passi (15/12/2026, T-065) ----------
       Portare una pubblicazione nei file pubblici costa un viaggio per ogni file da scrivere o da togliere, e i file che
       cambiano non dipendono soltanto da ciò che si pubblica: a ogni pubblicazione cambiano anche i quadranti da cui un
       evento è uscito perché è finito. Con eventi in molte zone d'Italia, la prima pubblicazione del mattino può dover
       riscrivere decine di quadranti: più viaggi di quanti Bunny ne conceda a una richiesta (misura del 14/12/2026:
       quaranta quadranti, novantuno viaggi). Rifiutare il pacchetto che «non ci sta» non basterebbe: non ci starebbe
       nemmeno il successivo, e la Redazione non potrebbe più pubblicare nulla. Per questo i file pubblici si
       allineano a passi:

       1. prima di scrivere qualunque cosa lo sportello lascia un segno, riservato/allineamento.json: finché c'è, i file
          pubblici possono non essere ancora quelli dell'elenco riservato;
       2. lavora in un ordine che non mostra mai uno stato a metà e toglie per primo ciò che non deve restare leggibile:
          via i file nascosti che non devono più esserci; scritti i file nascosti nuovi o corretti; scritti i quadranti
          nuovi (hanno la versione nel nome: quelli di prima restano al loro posto, e i telefoni continuano a leggerli);
          poi l'indice, che è il momento in cui i telefoni passano tutti insieme alla pubblicazione nuova; infine via i
          quadranti di prima, che l'indice nuovo non nomina più;
       3. si ferma quando ai viaggi di questa richiesta ne resta uno solo, che serve a chiudere: se ha finito toglie il
          segno, altrimenti lo riscrive con ciò che manca, e risponde quanti file restano («allineato», «restano»);
       4. il resto lo fa la richiesta firmata «allinea», quante volte serve: ricalcola dall'elenco riservato che cosa deve
          esserci, guarda che cosa c'è e continua. Ripeterla non fa danni; una pubblicazione nuova riparte dal suo elenco.

       Finché l'indice nuovo non è scritto i telefoni vedono per intero la pubblicazione di prima: un evento ritirato o
       sospeso esce dalla mappa con l'indice nuovo, e il suo quadrante di prima si toglie subito dopo. Per questo chi
       ritira o sospende deve vedere se l'allineamento è finito (l'app della redazione lo aspetta e lo dice).
       I file nascosti hanno come nome l'impronta della password, che con una correzione non cambia: dal nome non si
       vede se il contenuto è quello giusto. Prima lo sportello li rileggeva tutti a ogni pubblicazione, un viaggio per
       ogni evento nascosto in archivio. Ora si scrivono quelli che mancano e quelli «da riscrivere»: i file portati dal
       pacchetto (un file mandato si scrive sempre, anche se uguale: così ripetere una correzione rimedia a una scrittura
       interrotta) e quelli rimasti nel segno. */
    const improntaDelFile = f => f.slice(NASC.length, -'.json'.length);
    async function leggiMarcaAllinea() {
      const t = await dep.leggi(F.allinea); if (t == null) return null;
      let m = null; try { m = JSON.parse(t); } catch (e) { m = null; }
      const buona = !!m && typeof m === 'object' && !Array.isArray(m) && Array.isArray(m.riscrivi) && m.riscrivi.every(x => typeof x === 'string' && N.IMPRONTA.test(x));
      /* un segno rovinato non ferma lo sportello: vale come «tutti i file nascosti sono da riscrivere» */
      return buona ? { quando: typeof m.quando === 'string' ? m.quando.slice(0, 40) : '', copia: typeof m.copia === 'string' ? m.copia.slice(0, 60) : '', riscrivi: m.riscrivi, indice: m.indice === true, tutti: false,
        passo: typeof m.passo === 'string' && Number.isFinite(Date.parse(m.passo)) ? Date.parse(m.passo) : 0 }
        : { quando: '', copia: '', riscrivi: [], indice: false, tutti: true, passo: 0 };
    }
    /* un'altra pubblicazione sta ancora arrivando nei file pubblici? (il segno è fresco) */
    function occupato(m, t) {
      if (m && m.passo && Math.abs(t - m.passo) < OCCUPATO_MS) throw rifiuto('occupato', { tra: Math.ceil((OCCUPATO_MS - Math.abs(t - m.passo)) / 1000) });
    }
    /* Prima di scrivere qualunque cosa si guarda che cosa c'è nello spazio degli eventi: gli elenchi servono comunque, e
       così uno spazio degli eventi che respinge lo sportello (password o nome sbagliati) ferma la pubblicazione quando
       nulla è ancora stato scritto. Si legge anche il segno di un allineamento non finito. */
    async function sulPosto() {
      return { presenti: await dep.elenca(PUB + 'quadranti/'), nascPresenti: await dep.elenca(NASC), marca: await leggiMarcaAllinea() };
    }
    /* x: file (indice e quadranti che devono esserci), nascosti (le voci che devono esserci), presenti e nascPresenti (ciò
       che c'è), indice (l'indice di questa pubblicazione è già scritto), riscrivi (le impronte dei file nascosti da
       riscrivere comunque), quando e copia (per il segno), tieni (viaggi da lasciare a chi chiama). Il segno c'è già. */
    async function allineaPubblico(x) {
      const file = x.file, presenti = new Set(x.presenti), nascPresenti = new Set(x.nascPresenti);
      const voluti = new Map(x.nascosti.map(n => [NASC + n.impronta + '.json', JSON.stringify(n.file)]));
      const forzati = new Set(x.riscrivi.map(i => NASC + i + '.json').filter(f => voluti.has(f)));
      const L = { togliNasc: [...nascPresenti].filter(f => !voluti.has(f)).sort(), scriviNasc: [...voluti.keys()].filter(f => !nascPresenti.has(f) || forzati.has(f)).sort(),
        scriviQuad: Object.keys(file).filter(f => f !== 'indice.json' && !presenti.has(PUB + f)).map(f => PUB + f).sort(), togliQuad: [...presenti].filter(f => !(f.slice(PUB.length) in file)).sort() };
      let indice = !!x.indice;
      const cambiati = [];
      const segno = () => ({ v: VERSIONE, quando: x.quando, copia: x.copia, indice, riscrivi: L.scriviNasc.filter(f => forzati.has(f)).map(improntaDelFile), passo: iso(ora()) });
      const daFare = () => L.togliNasc.length + L.scriviNasc.length + L.scriviQuad.length + (indice ? 0 : 1) + L.togliQuad.length;
      /* un viaggio resta da parte per chiudere (togliere il segno, o riscriverlo), più quelli che servono a chi chiama */
      const daParte = 1 + (x.tieni || 0), posso = () => liberi() > daParte;
      const fai = async (lista, gesto) => { while (lista.length && posso()) { await gesto(lista[0]); lista.shift(); } };
      await fai(L.togliNasc, async f => { await dep.togli(f); cambiati.push(f.slice(PUB.length)); });
      await fai(L.scriviNasc, async f => { await dep.scrivi(f, voluti.get(f)); cambiati.push(f.slice(PUB.length)); });
      await fai(L.scriviQuad, f => dep.scrivi(f, file[f.slice(PUB.length)]));
      if (!L.togliNasc.length && !L.scriviNasc.length && !L.scriviQuad.length && !indice && posso()) { await dep.scrivi(PUB + 'indice.json', file['indice.json']); indice = true; cambiati.push('indice.json'); }
      if (indice) await fai(L.togliQuad, f => dep.togli(f));
      const restano = daFare();
      if (restano) await scriviJson(F.allinea, segno()); else await dep.togli(F.allinea);
      if (o.svuota && cambiati.length) { try { await o.svuota(cambiati); } catch (e) { /* la rete di consegna si aggiorna da sé alla scadenza */ } }
      return { allineato: !restano, restano };
    }
    /* La busta del registro: solo la forma, senza aprirla. Ai codici: un codice F per ogni evento che ancora non ne ha
       uno (pubblicato, corretto o ritirato), lo stesso di prima per quelli che l'hanno già. */
    function bustaValida(b) {
      return !!b && typeof b === 'object' && !Array.isArray(b) && b.tipo === TIPO_BUSTA && b.v === 1 && Object.keys(b).every(k => ['tipo', 'v', 'iv', 'dati'].includes(k)) &&
        typeof b.iv === 'string' && /^[A-Za-z0-9_-]{16}$/.test(b.iv) && typeof b.dati === 'string' && /^[A-Za-z0-9_-]+$/.test(b.dati) && b.dati.length <= MAX_BUSTA;
    }
    async function codiciRegistro(ids, da) {
      const tutti = await leggiJson(F.codici, null) || { prossimo: 1, codici: {} }, codici = {};
      if (da) tutti.prossimo = Math.max(tutti.prossimo, da);
      for (const id of ids) {
        if (!tutti.codici[id]) tutti.codici[id] = 'F-' + String(tutti.prossimo++).padStart(5, '0');
        codici[id] = tutti.codici[id];
      }
      return { tutti, codici };
    }

    /* i file riservati della copia di sicurezza che lo sportello ha, in ordine di percorso (T-054) */
    async function fileImmagine() {
      const tutti = new Set();
      for (const pre of CARTELLE_IMMAGINE) for (const x of await dep.elenca(pre)) if (nellImmagine(x)) tutti.add(x);
      if ((await dep.leggi(F.stato)) != null) tutti.add(F.stato);
      return [...tutti].sort();
    }
    const OPERA = {
      /* Pubblicare o correggere (un evento con un identificativo già pubblicato lo sostituisce), sospendere (l'evento
         esce dall'archivio pubblico e resta nell'elenco riservato: § 3.13, limitazione), riattivare, ritirare prima
         della fine con il motivo (cap. 22). */
      async scrivi(c, p, t) {
        const pub = lista(c, 'pubblica'), nas = lista(c, 'nascosti'), sos = lista(c, 'sospendi'), ria = lista(c, 'riattiva'), rit = lista(c, 'ritira');
        if (!(pub.length + nas.length + sos.length + ria.length + rit.length)) throw rifiuto('vuoto');
        if (c.registro !== undefined && (!bustaValida(c.registro) || !(pub.length + nas.length + rit.length))) throw rifiuto('registro');
        if (c.registroDa !== undefined && (c.registro === undefined || !Number.isInteger(c.registroDa) || c.registroDa < 1 || c.registroDa > MAX_F)) throw rifiuto('registro');
        controllaEventi(pub); controllaNascosti(nas);
        const posto = await sulPosto(); occupato(posto.marca, t);
        const s = await statoVivo(t), eventi = new Map(s.eventi.map(e => [e.id, e])), sospesi = new Map(s.sospesi.map(e => [e.id, e]));
        const nascosti = new Map(s.nascosti.map(x => [x.id, x])), nascSos = new Map(s.nascostiSospesi.map(x => [x.id, x]));
        const nascosto = id => nascosti.has(id) || nascSos.has(id), pubblico = id => eventi.has(id) || sospesi.has(id);
        const r = { pubblicati: [], corretti: [], sospesi: [], riattivati: [], ritirati: [] };
        for (const ev of pub) {
          if (E.uscitaMs(ev) <= t) throw rifiuto('passato', { id: corto(ev.id) });
          if (nascosto(ev.id)) throw rifiuto('nascosto', { id: corto(ev.id) });   // un evento nascosto non diventa pubblico
          if (sospesi.has(ev.id)) { sospesi.set(ev.id, ev); r.corretti.push(ev.id); }   // un evento sospeso si corregge e resta sospeso
          else { (eventi.has(ev.id) ? r.corretti : r.pubblicati).push(ev.id); eventi.set(ev.id, ev); }
        }
        /* Gli eventi nascosti: nuovi o corretti. Una correzione ha la stessa impronta (la stessa password); un'impronta
           che appartiene a un altro evento nascosto vuol dire una password già usata, e il pacchetto si rifiuta. */
        for (const x of nas) {
          if (!N.vivo(x.giorno, t)) throw rifiuto('passato', { id: corto(x.id) });
          if (pubblico(x.id)) throw rifiuto('nascosto', { id: corto(x.id) });
          const prima = nascosti.get(x.id) || nascSos.get(x.id);
          if ((prima && prima.impronta !== x.impronta) || [...nascosti.values(), ...nascSos.values()].some(y => y.impronta === x.impronta && y.id !== x.id)) throw rifiuto('impronta', { id: corto(x.id) });
          if (nascSos.has(x.id)) { nascSos.set(x.id, x); r.corretti.push(x.id); }
          else { (nascosti.has(x.id) ? r.corretti : r.pubblicati).push(x.id); nascosti.set(x.id, x); }
        }
        const sposta = (da, a, id) => { a.set(id, da.get(id)); da.delete(id); };
        for (const id of sos) { if (eventi.has(id)) sposta(eventi, sospesi, id); else if (nascosti.has(id)) sposta(nascosti, nascSos, id); else throw rifiuto('manca', { id: corto(id) }); r.sospesi.push(id); }
        for (const id of ria) { if (sospesi.has(id)) sposta(sospesi, eventi, id); else if (nascSos.has(id)) sposta(nascSos, nascosti, id); else throw rifiuto('manca', { id: corto(id) }); r.riattivati.push(id); }
        for (const x of rit) {
          if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !MOTIVI.includes(x.motivo) ||
            (x.riferimento !== undefined && (typeof x.riferimento !== 'string' || x.riferimento.length > 40 || !RIGA.test(x.riferimento)))) throw rifiuto('ritiro');
          if (!pubblico(x.id) && !nascosto(x.id)) throw rifiuto('manca', { id: corto(x.id) });
          eventi.delete(x.id); sospesi.delete(x.id); nascosti.delete(x.id); nascSos.delete(x.id);
          r.ritirati.push(Object.assign({ id: x.id, motivo: x.motivo }, x.riferimento ? { riferimento: x.riferimento } : {}));
        }
        const reg = c.registro === undefined ? null : Object.assign(await codiciRegistro(r.pubblicati.concat(r.corretti, r.ritirati.map(x => x.id)), c.registroDa), { busta: c.registro });
        return pubblica(p, t, 'scrivi', r, [...eventi.values()], [...sospesi.values()], reg, [...nascosti.values()], [...nascSos.values()], posto, nas.map(x => x.impronta));
      },
      /* Ripristinare una copia dello storico: la Redazione la legge, ripete le rimozioni di nomi chieste dopo la sua
         data (§ 3.13, passo 4) e rimanda gli eventi firmati; l'elenco di prima viene sostituito. */
      async ripristina(c, p, t) {
        if (typeof c.da !== 'string' || !NOME_COPIA.test(c.da) || !(await leggiJson(F.elenco, [])).some(x => x.nome === c.da)) throw rifiuto('copia');
        const ev = lista(c, 'eventi'), sos = lista(c, 'sospesi'), nas = lista(c, 'nascosti'), nsos = lista(c, 'nascostiSospesi');
        controllaEventi(ev.concat(sos)); controllaNascosti(nas.concat(nsos));
        const ids = new Set(ev.concat(sos).map(e => e.id)), doppio = nas.concat(nsos).find(x => ids.has(x.id));
        if (doppio) throw rifiuto('nascosto', { id: corto(doppio.id) });
        /* gli eventi nascosti della copia tornano così come sono, cifrati: la Redazione può soltanto toglierli */
        const vivo = e => E.uscitaMs(e) > t, vivoN = x => N.vivo(x.giorno, t);
        /* i file nascosti della copia si riscrivono tutti: una correzione fatta dopo la copia ha lasciato, con lo stesso
           nome, un contenuto diverso */
        const posto = await sulPosto(); occupato(posto.marca, t);
        return pubblica(p, t, 'ripristina', { da: c.da }, ev.filter(vivo), sos.filter(vivo), null, nas.filter(vivoN), nsos.filter(vivoN), posto, nas.map(x => x.impronta));
      },
      /* Finire di portare nei file pubblici l'ultima pubblicazione (15/12/2026): si riparte dall'elenco riservato, così
         com'è stato scritto, e dall'ora di quella pubblicazione: i file che devono esserci sono gli stessi di allora.
         Senza un segno non c'è nulla da fare. Se il segno è di una pubblicazione che non è arrivata a scrivere l'elenco
         (si è interrotta subito), l'elenco è quello di prima, e l'indice si riscrive comunque. */
      async allinea() {
        const m = await leggiMarcaAllinea(); if (!m) return { allineato: true, restano: 0 };
        const s = await leggiJson(F.stato, null) || {}, quando = typeof s.aggiornato === 'string' ? s.aggiornato : '', t0 = Date.parse(quando);
        if (!Number.isFinite(t0)) { await dep.togli(F.allinea); return { allineato: true, restano: 0 }; }   // non è mai stato pubblicato nulla
        const nascosti = s.nascosti || [], { file } = Q.costruisci(s.eventi || [], Object.assign({ adesso: t0, regioni }, opzEv || {}));
        const sua = m.quando === quando;   // il segno è della pubblicazione che ha scritto questo elenco
        const a = await allineaPubblico({ file, nascosti, quando, copia: sua ? m.copia : '', presenti: await dep.elenca(PUB + 'quadranti/'), nascPresenti: await dep.elenca(NASC),
          indice: sua && m.indice, riscrivi: m.tutti ? nascosti.map(x => x.impronta) : m.riscrivi });
        return Object.assign({ quando }, a);
      },
      /* Letture riservate alla Redazione: anche queste chiedono la firma. */
      async stato(c, p, t) {
        const s = await statoVivo(t), m = await leggiMarcaAllinea();
        /* allineamento: c'è una pubblicazione che non è ancora tutta nei file pubblici (la finisce «allinea») */
        return { eventi: s.eventi, sospesi: s.sospesi, nascosti: s.nascosti, nascostiSospesi: s.nascostiSospesi, aggiornato: s.aggiornato, copie: (await leggiJson(F.elenco, [])).length,
          allineamento: m ? { quando: m.quando, copia: m.copia } : null };
      },
      async storico(c, p, t) {
        const elenco = await leggiJson(F.elenco, []);
        return { copie: elenco.slice().reverse().map(x => Object.assign({}, x, Date.parse(x.quando) < t - CINQUE_ANNI_MS ? { scaduta: true } : {})) };
      },
      /* Il registro delle fonti come lo conserva lo sportello (T-043): le buste arrivate dopo la busta «dopo» (tutte, se
         manca) e gli eventi pubblicati per la prima volta tra «da» e «a» (date gg: aaaa-mm-gg, comprese), letti dalle
         copie dello storico. Le buste restano chiuse: le apre solo la Redazione.
         Dal 15/12/2026 a pagine: ogni busta e ogni copia letta è un viaggio nell'archiviazione, e una richiesta ne ha
         pochi (sportelli/viaggi.js). La risposta dice se restano buste («altre», e «seguito»: l'ultima busta guardata, da
         rimandare come «dopo») e se restano copie da leggere («copie»: {altre, dopo}, da rimandare come «copieDopo»).
         Prima le buste, poi le copie: ogni richiesta legge almeno un file, così chi ripete arriva in fondo. */
      async registro(c, p, t) {
        const nomeCopia = x => x === undefined || (typeof x === 'string' && NOME_COPIA.test(x));
        if (!nomeCopia(c.dopo) || !nomeCopia(c.copieDopo)) throw rifiuto('registro');
        const giorno = x => x === undefined || (typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x));
        if (!giorno(c.da) || !giorno(c.a)) throw rifiuto('registro');
        const elenco = await leggiJson(F.elenco, []), tutti = await leggiJson(F.codici, null) || { prossimo: 1, codici: {} };
        const nomi = (await dep.elenca(F.righe)).map(x => x.slice(F.righe.length).replace(/\.json$/, '')).filter(n => NOME_COPIA.test(n) && (!c.dopo || n > c.dopo)).sort();
        const buste = []; let letti = 0, seguito = null, altre = false;
        for (const n of nomi) {
          if (letti >= MAX_BUSTE || (letti && liberi() < 1)) { altre = true; break; }
          const x = await leggiJson(F.righe + n + '.json', null); letti++; seguito = n;
          if (x && x.tipo === TIPO_RIGHE && bustaValida(x.busta)) buste.push({ nome: x.nome, quando: x.quando, dispositivo: x.dispositivo, codici: x.codici || {}, busta: x.busta });
        }
        const pubblicati = [], copie = { altre: false, dopo: c.copieDopo || null };
        if (c.da || c.a) {
          const nelPeriodo = elenco.filter(x => { const g = String(x.quando || '').slice(0, 10);
            return x.operazione === 'scrivi' && !!(x.riepilogo && x.riepilogo.pubblicati) && !(c.da && g < c.da) && !(c.a && g > c.a) && typeof x.nome === 'string' && (!c.copieDopo || x.nome > c.copieDopo); })
            .sort((x, y) => (x.nome < y.nome ? -1 : 1));
          for (const x of nelPeriodo) {
            if (letti && liberi() < 1) { copie.altre = true; break; }
            const k = await leggiJson(F.copie + x.nome + '.json', null); letti++; copie.dopo = x.nome;
            if (k && k.tipo === TIPO_COPIA) for (const id of (k.riepilogo && k.riepilogo.pubblicati) || []) pubblicati.push({ id, quando: k.quando, copia: k.nome, codice: tutti.codici[id] || '' });
          }
        }
        return { buste, altre, seguito: altre ? seguito : null, pubblicati, copie, prossimo: tutti.prossimo };
      },
      /* La copia di sicurezza: i file riservati, in ordine di percorso, a pagine di al più tre milioni di caratteri e di
         tanti file quanti viaggi restano a questa richiesta (15/12/2026). «seguito» è l'ultimo percorso guardato, da
         rimandare come «dopo»; null quando non resta nulla. */
      async immagine(c) {
        if (c.dopo !== undefined && (typeof c.dopo !== 'string' || !nellImmagine(c.dopo))) throw rifiuto('immagine');
        const tutti = await fileImmagine();
        const via = tutti.filter(x => !c.dopo || x > c.dopo), file = []; let n = 0, ultimo = null, finito = true;
        for (const percorso of via) {
          if (ultimo !== null && liberi() < 1) { finito = false; break; }
          const testo = await dep.leggi(percorso);
          if (testo != null) {
            if (file.length && n + testo.length > pagina) { finito = false; break; }
            file.push({ percorso, testo }); n += testo.length;
          }
          ultimo = percorso;
        }
        return { file, totale: tutti.length, seguito: finito ? null : ultimo };
      },
      async ricostruisci(c, p, t, file) {
        if (typeof c.id !== 'string' || !/^[0-9a-f]{16}$/.test(c.id) || !Number.isInteger(c.parte) || !Number.isInteger(c.di) || c.parte < 1 || c.parte > c.di || c.di > MAX_PARTI ||
          !Array.isArray(c.file) || !Array.isArray(file) || c.file.length !== file.length) throw rifiuto('ricostruzione');
        /* ogni file della parte è un viaggio: una parte che ne porta troppi si rifiuta intera, prima di toccare qualunque
           cosa (15/12/2026). L'app della redazione fa le parti di questa misura (sorgenti/moduli/copia-eventi.js). */
        if (file.length > MAX_FILE_PARTE) throw rifiuto('troppo', { massimo: MAX_FILE_PARTE });
        /* i file: percorsi della copia, testi JSON, impronte uguali a quelle firmate; l'elenco degli eventi solo nell'ultima parte */
        for (let i = 0; i < file.length; i++) {
          const x = file[i], f = c.file[i];
          if (!x || typeof x.testo !== 'string' || !f || f.percorso !== x.percorso || !nellImmagine(x.percorso) || typeof f.impronta !== 'string' ||
            (x.percorso === F.stato && c.parte !== c.di)) throw rifiuto('ricostruzione', { percorso: corto(x && x.percorso) });
          const h = Array.from(new Uint8Array(await cripto.subtle.digest('SHA-256', new TextEncoder().encode(x.testo))), y => y.toString(16).padStart(2, '0')).join('');
          if (h !== f.impronta) throw rifiuto('impronta', { percorso: corto(x.percorso) });
          try { JSON.parse(x.testo); } catch (e) { throw rifiuto('ricostruzione', { percorso: corto(x.percorso) }); }
        }
        const marca = await leggiJson(MARCA, null);
        if (c.parte === 1) {
          /* la prima parte: lo sportello è vuoto, oppure c'è una ricostruzione interrotta, che si ricomincia da capo.
             Sgombrare i resti costa un viaggio per file: si fa a passi (15/12/2026). Finché c'è qualcosa da togliere
             questa richiesta toglie soltanto, e risponde «parte 0» con quanti file restano: chi manda rimanda la prima
             parte, con un pacchetto nuovo, finché lo sportello non la prende. */
          const presenti = await fileImmagine();
          if (presenti.length && !marca) throw rifiuto('pieno');
          if (presenti.length) {
            let tolti = 0;
            for (const x of presenti) { if (tolti && liberi() < 1) break; await dep.togli(x); tolti++; }
            return { parte: 0, di: c.di, sgombero: presenti.length - tolti };
          }
        } else if (!marca || marca.id !== c.id || marca.parte !== c.parte - 1 || marca.di !== c.di) throw rifiuto('parte', { attesa: marca && marca.id === c.id ? marca.parte + 1 : 1 });
        await scriviJson(MARCA, { id: c.id, di: c.di, parte: c.parte, dispositivo: p.dispositivo, inizio: marca && c.parte > 1 ? marca.inizio : iso(t) });
        let stato = null;
        for (const x of file) { if (x.percorso === F.stato) stato = JSON.parse(x.testo); else await dep.scrivi(x.percorso, x.testo); }
        if (c.parte < c.di) return { parte: c.parte, di: c.di };
        /* l'ultima parte: si pubblica l'elenco degli eventi, come un ripristino, con la sua copia datata */
        if (!stato || typeof stato !== 'object') throw rifiuto('ricostruzione', { percorso: F.stato });
        const ev = lista(stato, 'eventi'), sos = lista(stato, 'sospesi'), nas = lista(stato, 'nascosti'), nsos = lista(stato, 'nascostiSospesi');
        controllaEventi(ev.concat(sos)); controllaNascosti(nas.concat(nsos));
        const ids = new Set(ev.concat(sos).map(e => e.id)), doppio = nas.concat(nsos).find(x => ids.has(x.id));
        if (doppio) throw rifiuto('nascosto', { id: corto(doppio.id) });
        const vivo = e => E.uscitaMs(e) > t, vivoN = x => N.vivo(x.giorno, t);
        /* un viaggio resta da parte per togliere, alla fine, il segno della ricostruzione */
        const r = await pubblica(p, t, 'ricostruisci', { da: typeof c.da === 'string' ? c.da.slice(0, 40) : '' }, ev.filter(vivo), sos.filter(vivo), null, nas.filter(vivoN), nsos.filter(vivoN), await sulPosto(), nas.map(x => x.impronta), 1);
        await dep.togli(MARCA);
        return Object.assign(r, { parte: c.parte, di: c.di });
      },
      async copia(c) {
        if (typeof c.nome !== 'string' || !NOME_COPIA.test(c.nome)) throw rifiuto('copia');
        const k = await leggiJson(F.copie + c.nome + '.json', null);
        if (!k || k.tipo !== TIPO_COPIA) throw rifiuto('copia');
        return { copia: { nome: k.nome, quando: k.quando, dispositivo: k.dispositivo, operazione: k.operazione, riepilogo: k.riepilogo, eventi: k.eventi, sospesi: k.sospesi,
          nascosti: k.nascosti || [], nascostiSospesi: k.nascostiSospesi || [] } };
      }
    };

    /* ---------- La porta: un pacchetto alla volta ---------- */
    async function tratta(testo) {
      conto.azzera();   // il conto dei viaggi nell'archiviazione riparte a ogni pacchetto
      const no = (stato, motivo, extra) => risposta(stato, Object.assign({ esito: 'rifiutato', motivo }, extra || {}));
      /* la richiesta è il pacchetto, oppure, per «ricostruisci», {pacchetto, file}: i file accanto al pacchetto (T-054) */
      let pacchetto = testo, file;
      if (typeof testo === 'string' && testo.length <= MAX_INVOLUCRO && /^\s*\{\s*"pacchetto"/.test(testo)) {
        let r; try { r = JSON.parse(testo); } catch (e) { return no(400, 'forma'); }
        if (!r || typeof r !== 'object' || Array.isArray(r) || Object.keys(r).some(k => k !== 'pacchetto' && k !== 'file') || !Array.isArray(r.file)) return no(400, 'forma');
        pacchetto = r.pacchetto; file = r.file;
      }
      let letto; try { letto = P.leggi(pacchetto); } catch (e) { return no(400, 'forma'); }
      const p = letto.pacchetto, c = letto.contenuto, t = ora(), imp = p.dispositivo.impronta;
      if (!Object.prototype.hasOwnProperty.call(OPERA, c.operazione)) return no(400, 'operazione');   // un'operazione di un altro sportello (T-052, T-053)
      if ((file !== undefined) !== (c.operazione === 'ricostruisci')) return no(400, 'forma');
      const chiavi = await leggiJson(F.chiavi, {});
      if ((chiavi.revocate || []).some(k => k.impronta === imp)) return no(403, 'revocata');
      const nota = (chiavi.ammesse || []).find(k => k.impronta === imp);
      if (!nota) return no(403, 'sconosciuto');   // non è un dispositivo della Redazione: rifiutato subito, senza contare nulla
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
      /* durante una ricostruzione non si pubblica e non si ripristina (T-054) */
      if ((c.operazione === 'scrivi' || c.operazione === 'ripristina') && (await dep.leggi(MARCA)) != null) return no(409, 'ricostruzione');
      try { return risposta(200, Object.assign({ esito: 'fatto', operazione: c.operazione }, await OPERA[c.operazione](c, p, t, file))); }
      catch (e) { if (e && e.rifiuto) return risposta(422, Object.assign({ esito: 'rifiutato' }, e.rifiuto)); throw e; }
    }
    let coda = Promise.resolve();
    /* ricevi(testo del pacchetto) → {stato, corpo}: stato è il codice della risposta (200 se è andata), corpo ciò che
       lo sportello risponde, con la sua ora. */
    function ricevi(testo) {
      const r = coda.then(() => tratta(testo));
      coda = r.catch(() => {});
      /* un file riservato illeggibile; l'archiviazione che respinge lo sportello (15/12/2026: quale spazio, che cosa si stava
         facendo, il codice della risposta; mai la password); ogni altro errore è un guasto */
      return r.catch(e => e && e.illeggibile ? risposta(500, { esito: 'rifiutato', motivo: 'illeggibile', file: e.illeggibile })
        : e && e.deposito ? risposta(502, { esito: 'rifiutato', motivo: 'deposito', spazio: e.deposito.spazio, che: e.deposito.che, codice: e.deposito.stato })
        : risposta(500, { esito: 'rifiutato', motivo: 'guasto' }));
    }

    /* ---------- Le chiavi autorizzate: non passano dalla porta ---------- */
    async function ammetti(pubbliche) {
      const f = pubbliche && pubbliche.firma;
      if (!pubbliche || pubbliche.tipo !== TIPO_PUBBLICHE || !f || typeof f.pubblica !== 'string' || !/^[A-Za-z0-9_-]{80,100}$/.test(f.pubblica)) throw rifiuto('chiavi');
      const imp = await P.impronta(f.pubblica, cripto);
      if (imp !== f.impronta) throw rifiuto('chiavi');
      const k = await leggiJson(F.chiavi, {}); k.ammesse = k.ammesse || []; k.revocate = k.revocate || [];
      if (k.revocate.some(x => x.impronta === imp)) throw rifiuto('revocata');   // una firma revocata non torna: il dispositivo se ne fa una nuova
      /* dal blocco 13 la voce tiene anche la parte pubblica di cifratura, che lo sportello delle segnalazioni dà come
         lucchetto (sportelli/segnalazioni.js; decisione del 26/11/2026) */
      const ci = pubbliche.cifratura, cifratura = ci && typeof ci.pubblica === 'string' && /^[A-Za-z0-9_-]{80,100}$/.test(ci.pubblica) && ci.impronta === await P.impronta(ci.pubblica, cripto)
        ? { pubblica: ci.pubblica, impronta: ci.impronta } : null;
      k.ammesse = k.ammesse.filter(x => x.impronta !== imp).concat([Object.assign({ dispositivo: String(pubbliche.dispositivo || '').slice(0, 80), impronta: imp, pubblica: f.pubblica, dal: iso(ora()) }, cifratura ? { cifratura } : {})]);
      await scriviJson(F.chiavi, k);
      return imp;
    }
    async function revoca(avviso) {
      if (!avviso || avviso.tipo !== TIPO_REVOCA || typeof avviso.impronta !== 'string' || !P.IMPRONTA.test(avviso.impronta)) throw rifiuto('chiavi');
      const k = await leggiJson(F.chiavi, {}); k.ammesse = (k.ammesse || []).filter(x => x.impronta !== avviso.impronta);
      k.revocate = (k.revocate || []).filter(x => x.impronta !== avviso.impronta).concat([{ dispositivo: String(avviso.dispositivo || '').slice(0, 80), impronta: avviso.impronta, quando: iso(ora()) }]);
      await scriviJson(F.chiavi, k);
      return avviso.impronta;
    }
    /* Chi è autorizzato e chi è revocato, senza le chiavi. */
    async function chiavi() {
      const k = await leggiJson(F.chiavi, {});
      return { ammesse: (k.ammesse || []).map(x => ({ dispositivo: x.dispositivo, impronta: x.impronta, dal: x.dal })), revocate: k.revocate || [] };
    }

    return { ricevi, ammetti, revoca, chiavi };
  }

  return { VERSIONE, TENTATIVI, QUARTO_MS, FERMO_MS, MAX_EVENTI, CINQUE_ANNI_MS, MOTIVI, PUB, RIS, NASC, TIPO_COPIA, NOME_COPIA, MAX_BUSTE, MARCA, MAX_PAGINA, MAX_INVOLUCRO, MAX_FILE_PARTE, OCCUPATO_MS, ALLINEAMENTO: F.allinea, nellImmagine, crea };
});
