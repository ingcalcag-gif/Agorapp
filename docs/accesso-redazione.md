# Accesso all'app della redazione: il portiere e la tessera del dispositivo

Fine della voce T-065 del piano di adeguamento (16/12/2026, giorno 5 della Fase 2). Libro mastro, § 2.4 («l'app della redazione sta a un indirizzo separato, non indicizzato, protetto da un accesso richiesto da Bunny e dalla firma per pubblicare») e § 3.11.

## La decisione

Decisione della Direzione del 16/12/2026.

- Davanti ai file dell'app della redazione sta un **portiere**: uno script di Bunny (Edge Scripting, «standalone»). È l'unica porta: lo spazio che contiene l'app della redazione non ha altre zone di consegna.
- Il portiere non riconosce una parola, ma il **dispositivo**. Una parola fissa finirebbe salvata nei gestori di password delle persone; qui non c'è nulla da salvare e nulla da ricordare.
- Chi gestisce i dispositivi invita, approva, rinnova e toglie dalla schermata «Dispositivi» dell'app della redazione.

Strade scartate: una parola comune chiesta dalle regole della zona di consegna (troppo debole: la parola è una sola per tutti, non si sa chi entra, e chi la conosce resta dentro finché non si cambia per tutti); gli indirizzi firmati di Bunny (Token Authentication: non adatti a un'app che si installa); nome utente e password (finiscono nei gestori di password); nessuna protezione oltre alla firma.

## Come funziona

Tre parole da tenere distinte.

- **Tessera.** Una coppia di chiavi di firma (ECDSA P-256) che nasce sul dispositivo. La parte segreta è tenuta dal browser come chiave *non estraibile*: la pagina la può usare, ma non la può leggere né copiare. Sta nella voce `red_ingresso` della base di dati del dispositivo (`docs/dati-locali.md`). Ogni dispositivo ha la sua.
- **Via libera.** La riga del dispositivo nell'elenco del portiere, con una scadenza. Lo dà chi gestisce i dispositivi.
- **Lasciapassare.** Un cookie firmato dal portiere, che la pagina non può leggere (`HttpOnly`), vale solo per quell'indirizzo e dura dodici ore. Il dispositivo lo rinnova da sé con la tessera, senza che la persona faccia nulla.

### Il primo ingresso di un dispositivo

1. Chi gestisce i dispositivi apre «Dispositivi» → «Nuovo invito»: scrive di chi è il dispositivo («Redazione toscana, telefono») e per quanto vale il via libera (un anno, sei mesi, un mese, una settimana). L'app mostra una **parola d'invito** di tre parole. Vale 48 ore e una volta sola. Si dice a voce.
2. La persona apre l'indirizzo dell'app della redazione. Non avendo il lasciapassare, arriva alla **pagina d'ingresso**. Scrive la parola d'invito. La pagina crea la tessera, manda la richiesta e mostra un **codice di controllo** di sei cifre, ricavato dalla tessera.
3. La persona legge il codice a voce. Chi gestisce i dispositivi vede la richiesta in «Dispositivi», con il nome che aveva scritto e con lo stesso codice. Se coincide, tocca «Dai il via libera».
4. La pagina d'ingresso, che nel frattempo riprova ogni sei secondi, riceve il lasciapassare e apre l'app.

Il codice di controllo serve a questo: se qualcuno avesse sentito la parola d'invito e l'avesse usata prima della persona giusta, la richiesta in elenco avrebbe un altro codice, e non riceverebbe il via libera.

### Gli ingressi seguenti

All'apertura, l'app chiede al portiere una sfida, la firma con la tessera e riceve un lasciapassare nuovo. La persona non vede nulla. Se il lasciapassare è scaduto e l'app non è installata sul dispositivo, il portiere rimanda alla pagina d'ingresso, che fa la stessa cosa e riapre l'app.

### Scadenza, rinnovo, esclusione

- **Scadenza.** Alla scadenza il portiere non dà più lasciapassare. L'app, all'apertura, si ferma dietro un riquadro che lo dice. Da trenta giorni prima, gli Strumenti della redazione lo ricordano.
- **Rinnovo.** «Rinnova», in «Dispositivi»: un tocco, per la stessa durata di prima, da oggi. Poi sul dispositivo basta «Riprova». Un dispositivo che ha le chiavi della Redazione e che può gestire i dispositivi si rinnova anche da solo, dal riquadro.
- **Togli.** Due tocchi. Il portiere smette subito di dare lasciapassare a quel dispositivo; quello che ha in mano smette di valere subito sul nodo di Bunny che ha ricevuto l'ordine ed entro cinque minuti sugli altri (ogni nodo rilegge l'elenco ogni cinque minuti). Alla prossima apertura l'app su quel dispositivo si ferma, e passando alla pagina d'ingresso cancella la propria copia. Per rientrare serve un invito nuovo.

### Il primo dispositivo e la leva di emergenza

Il primo dispositivo non ha nessuno che lo inviti. Entra con il **codice di primo avvio**: un segreto di almeno venti caratteri che il Responsabile infrastruttura mette tra i segreti dello script (`CODICE_PRIMO_AVVIO`). Finché c'è, la pagina d'ingresso mostra il riquadro «Primo avvio». Dopo l'ingresso **si toglie**: senza quel segreto il primo avvio è chiuso.

I due segreti dello script (`SEGRETO_SESSIONI` e `CODICE_PRIMO_AVVIO`) si generano nella schermata «Dispositivi», riquadro «Per chi allaccia il portiere su Bunny», anche da un dispositivo senza le chiavi della Redazione. L'app non li conserva e non li manda a nessuno: si copiano uno alla volta nei segreti dello script.

La stessa strada è la leva di emergenza: se chi gestisce i dispositivi resta fuori (dispositivo perso, via libera scaduto), rimette il segreto, entra, e lo toglie.

## Che cosa protegge, e che cosa no

- **Protegge i file dell'app della redazione.** Chi non ha il via libera non scarica il codice degli strumenti della Redazione e non vede la pagina. È una riduzione della superficie d'attacco, davanti a tutto il resto.
- **Non sostituisce la firma.** Pubblicare, leggere le segnalazioni, depositare nell'archivio richiedono la chiave di firma del dispositivo, ammessa nel file `chiavi.json` dello spazio riservato. Sono **due elenchi distinti**: l'elenco dei dispositivi del portiere dice chi riceve l'app; `chiavi.json` dice chi firma.
- **Togliere un dispositivo non revoca le sue chiavi.** Se il dispositivo aveva le chiavi della Redazione, vanno revocate nella schermata «Chiavi». Un dispositivo tolto conserva sul disco ciò che aveva: il riquadro che ferma l'app è una misura dell'app, non del portiere; ciò che ferma davvero la firma è la revoca.
- **Un dispositivo rubato e sbloccato entra.** La tessera sta nel browser di quel dispositivo. La difesa è il blocco dello schermo, e «Togli» appena si sa del furto.
- **Dipende da Edge Scripting**, che Bunny offre in anteprima («Preview»). Se il portiere non risponde, nessuno perde nulla: i dispositivi con l'app installata continuano a lavorare dalla loro copia e a pubblicare (gli sportelli sono altri script); non si aggiorna l'app e non entrano dispositivi nuovi finché non torna.

## Chi può gestire i dispositivi

I comandi della schermata «Dispositivi» partono come pacchetti firmati con la chiave del dispositivo, come per gli sportelli (`sorgenti/moduli/pacchetto.js`: operazioni `dispositivi`, `invita`, `ritira`, `ammetti`, `rinnova`, `nomina`, `escludi`). Il portiere li accetta soltanto da una chiave ammessa in `chiavi.json` e non revocata.

Con la variabile `IMPRONTE_DIREZIONE` dello script si restringe ancora: soltanto le chiavi di quell'elenco (le impronte che si leggono nella schermata «Chiavi», separate da virgole; spazi e maiuscole non contano) possono gestire i dispositivi. Le altre ricevono «ruolo», ma soltanto dopo aver firmato giusto: chi non sa firmare riceve «firma», e non scopre quali chiavi stanno nell'elenco. Senza la variabile, ogni chiave ammessa può farlo.

## Che cosa conserva il portiere

Nello spazio riservato, nella sua cartella (`portiere/`; il portiere delle prove `portiere-prove/`):

| File | Che cosa contiene | Per quanto |
| --- | --- | --- |
| `dispositivi.json` | Per ogni dispositivo: identificativo (dall'impronta della tessera), parte pubblica della tessera, stato (in attesa, con il via libera, tolto), giorni di creazione, del via libera, della scadenza, dell'esclusione; l'impronta della chiave che ha dato il via libera; il **nome scritto da chi gestisce i dispositivi, cifrato** con la chiave del registro della Redazione. Per ogni invito aperto: impronta della parola con un sale (mai la parola), scadenza, giorni, nome cifrato. | Inviti: 48 ore. Richieste senza risposta: 7 giorni. Dispositivi tolti: 90 giorni, o prima con «Cancella la riga». Dispositivi con il via libera: finché non si tolgono. |
| `porta.json` | Le parole d'invito e i codici di primo avvio sbagliati dell'ultimo quarto d'ora (soltanto l'ora) e, se c'è, fino a quando le richieste nuove sono chiuse | Un quarto d'ora |
| `visti.json` | I numeri dei pacchetti firmati ricevuti negli ultimi dieci minuti, per rifiutare le ripetizioni | Dieci minuti |
| `tentativi.json` | Le firme sbagliate dell'ultimo quarto d'ora, per impronta di chiave | Un quarto d'ora |

L'elenco dei dispositivi lo cambiano soltanto un comando firmato della Redazione, una parola d'invito giusta o il codice di primo avvio giusto: chi martella la porta con parole sbagliate scrive soltanto nel file della porta, e non fa mai riscrivere l'elenco.

Il portiere **non può leggere i nomi**: li cifra l'app prima di mandarli, e li rilegge soltanto un dispositivo che ha la chiave del registro. **Non legge e non conserva l'indirizzo di rete** di chi scrive, né il tipo di browser. **Non tiene un diario degli ingressi**: non sa e non scrive quando un dispositivo è entrato. I diari di Bunny sulla zona dello script sono spenti («Drop all»), come per gli sportelli.

Sul dispositivo: la tessera (`red_ingresso`) e, nello storico delle operazioni di chi gestisce i dispositivi, il tipo di comando con il codice di controllo, mai il nome. La parola d'invito sta nella pagina finché non si chiude il riquadro, e in nessun altro posto.

## I limiti contro i tentativi

- Parola d'invito: tre parole da un elenco di 2.048 (circa 8,6 miliardi di combinazioni), valida 48 ore e una volta. **Dieci parole sbagliate in un quarto d'ora chiudono le richieste nuove per quindici minuti**, per tutti; chi ha già il via libera non è toccato. Durante la chiusura il portiere non legge nulla dall'archiviazione.
- Senza inviti aperti il portiere respinge le richieste nuove senza rileggere l'elenco (lo rilegge al più ogni venti secondi).
- Codice di primo avvio: stessa regola dei dieci tentativi.
- Firme della Redazione: cinque sbagliate fermano quella chiave per quindici minuti, come negli sportelli.
- Al più 20 inviti aperti e 200 dispositivi.
- Una richiesta di scrittura vale soltanto se parte dall'indirizzo dell'app (intestazione `Origin`), ed è lunga al più 20.000 caratteri; se non dichiara la sua lunghezza, il portiere smette di leggerla oltre il tetto.
- Sfida per rientrare: firmata dal portiere, vale due minuti e per un solo dispositivo; la firma del dispositivo vale per un solo indirizzo.
- I file di tutti sono un elenco chiuso, uno per uno: la pagina d'ingresso, le tre icone, il nome dell'app (`manifest.webmanifest`), `robots.txt`, `emergenza.json`. Un nome inventato riceve «vietato» senza che il portiere tocchi l'archiviazione. Questi file il portiere li tiene in memoria un minuto: chi martella la pagina d'ingresso non fa partire una richiesta all'archiviazione per ogni colpo. `prove/portiere.js` controlla che l'elenco coincida con i file che il montaggio produce.

Ciò che il portiere non può fare da solo: limitare il numero di richieste per indirizzo di rete (non lo legge). Quello è compito dei limiti della zona di consegna su Bunny (giorno 7 della Fase 2).

## Il codice

| File | Che cosa fa |
| --- | --- |
| `sportelli/portiere.js` | La logica: file, lasciapassare, sfide, inviti, comandi firmati |
| `sportelli/bunny-portiere.js` | L'involucro per Bunny: variabili e segreti, nodo dell'Unione europea, richiesta e risposta |
| `sportelli/montati/portiere-redazione.js` | Il file montato da incollare nello script (`node strumenti/monta-sportello.mjs --scrivi`) |
| `sorgenti/moduli/ingresso.js` | La tessera, i testi da firmare, il codice di controllo, la parola d'invito: lo stesso codice per il portiere e per il browser |
| `sorgenti/ingresso/` | La pagina d'ingresso (`dist/redazione/ingresso/`): non entra nella copia dell'app sul telefono |
| `sorgenti/redazione/dispositivi.js` | La schermata «Dispositivi», il controllo dell'ingresso all'apertura, il riquadro che ferma l'app |
| `prove/portiere.js`, `prove/browser/ingresso.js`, `prove/browser/dispositivi.js` | Le prove: logica e file montato con i tentativi ostili; il giro intero nel browser con il portiere davanti; la schermata sul banco di prova |

Nell'app della redazione il service worker chiede i file dell'app con il lasciapassare (`credentials: 'same-origin'`, scritto dal montaggio); nell'app pubblica resta senza credenziali.

Sul **banco di prova** (l'app aperta dal repository) non c'è un portiere davanti all'app: il dispositivo non ha una tessera e nessuno chiede l'ingresso. La schermata «Dispositivi» parla con un portiere di prova che gira nel browser, con la stessa logica e un elenco finto; il tasto «Fingi la richiesta» fa la parte del dispositivo che chiede di entrare.

## Lo script su Bunny

Uno script per le copie di prova (`portiere-prove`) e, dal lancio, uno per l'app vera (`portiere-redazione`). Il file da incollare è lo stesso.

| Nome | Tipo | Valore |
| --- | --- | --- |
| `SPAZIO_APP` | variabile | Il nome dello spazio che contiene i file dell'app della redazione |
| `CHIAVE_SPAZIO_APP` | segreto | La password di **sola lettura** di quello spazio |
| `SPAZIO_RISERVATO` | variabile | Il nome dello spazio riservato |
| `CHIAVE_SPAZIO_RISERVATO` | segreto | La password dello spazio riservato |
| `ORIGINE` | variabile | L'indirizzo a cui risponde il portiere, `https://…`, senza barra in fondo |
| `SEGRETO_SESSIONI` | segreto | Almeno 32 caratteri a caso. Cambiarlo fa scadere tutti i lasciapassare: ogni dispositivo rientra da sé con la tessera |
| `RADICE_APP` | variabile, facoltativa | Dove sta l'app nello spazio. Senza: `/`. Per le copie di prova dei rami: `/prove/*/redazione/` |
| `CARTELLA_PORTIERE` | variabile, facoltativa | La cartella del portiere nello spazio riservato. Senza: `portiere`. Per le prove: `portiere-prove` |
| `IMPRONTE_DIREZIONE` | variabile, facoltativa | Le impronte delle chiavi che possono gestire i dispositivi, separate da virgole |
| `CODICE_PRIMO_AVVIO` | segreto, facoltativo | Almeno 20 caratteri: fa entrare il primo dispositivo. **Si toglie dopo l'uso** |
| `SERVER_SPAZIO` | variabile, facoltativa | Il server dell'archiviazione; senza, Francoforte |

Se manca qualcosa, o non ha la forma attesa, il portiere risponde a ogni indirizzo `{"esito":"rifiutato","motivo":"configurazione","manca":[…]}` con i nomi, mai i valori, e non tocca l'archiviazione. Fuori dall'Unione europea risponde «luogo», come gli sportelli (`sportelli/montati/LEGGIMI.md`).

A chi apre nel browser `…/ingresso/porta` il portiere dice chi è, la versione del file montato e il nodo: `{"esito":"rifiutato","motivo":"forma","sportello":"portiere","versione":"…","nodo":{…}}`.

A un indirizzo sbagliato risponde `{"esito":"rifiutato","motivo":"manca","che":"…","radice":"…","versione":"…","nodo":{…}}` (dal 22/12/2026; prima diceva soltanto «manca», e sembrava un guasto). `che` vale `indirizzo` quando l'indirizzo sta fuori dall'app: `radice` dice dove l'app sta. Vale `file` quando l'indirizzo è giusto ma quel file non c'è, per esempio perché il ramo non è stato consegnato. La risposta non dice mai il nome degli spazi né la cartella del portiere.

Sulla zona di consegna dello script, oltre a ciò che vale per gli sportelli (solo Europa e «European Union (EU) only», diari spenti, limiti, lucchetto obbligatorio):

- **una regola «Override Cache Time: 0» su tutti gli indirizzi.** Uno script «standalone» gira soltanto quando la zona non ha già la risposta in memoria: un file tenuto in memoria dalla zona uscirebbe senza passare dal portiere. Il portiere risponde sempre `Cache-Control: private, no-store`; la regola è la seconda sicura;
- **i cookie non si tolgono** (opzioni «Disable Cookies» e «Strip Response Cookies» spente): il lasciapassare è un cookie;
- nessuna regola per le intestazioni di sicurezza: le mette il portiere su ogni risposta, dal modello `sorgenti/intestazioni.json`.

Lo spazio dell'app della redazione non deve avere altre zone di consegna. Per le copie di prova, che stanno nello stesso spazio dell'app pubblica di prova, la zona delle prove blocca gli indirizzi `*/redazione/*` con una regola.

## Se il portiere si guasta

| Che cosa succede | Che cosa fare, dal pannello di Bunny |
| --- | --- |
| Risponde «manca» | Non è un guasto: l'indirizzo è incompleto o il ramo non c'è. Guardare `che` e `radice` nella risposta |
| Risponde «configurazione» | Rimettere la variabile o il segreto che nomina |
| Risponde «deposito» con 401 o 403 | La password di uno spazio (o il suo nome) non è giusta: rimetterla |
| Risponde «illeggibile» | Il file `dispositivi.json` è rovinato. Il portiere non lo sovrascrive. Si scarica per conservarlo, si cancella, e si rientra con il codice di primo avvio; i dispositivi chiedono un invito nuovo |
| Non risponde, o lo script dà errore | Reincollare il file montato. I dispositivi con l'app installata intanto lavorano dalla loro copia |
| Chi gestisce i dispositivi è rimasto fuori | Mettere `CODICE_PRIMO_AVVIO`, entrare dalla pagina d'ingresso, toglierlo |
| Si sospetta che un lasciapassare sia stato copiato | Cambiare `SEGRETO_SESSIONI`: tutti i lasciapassare scadono subito |
| Serve aprire l'app senza portiere, per poco | Collegare lo spazio dell'app a una zona di consegna normale. È un'apertura a tutti: si decide e si annota, e si richiude appena possibile |

## Verificato e da verificare

Verificato sulla documentazione di Bunny letta il 16/12/2026: i limiti degli script (30 secondi di calcolo, 128 MB, 50 richieste verso l'esterno per ogni richiesta ricevuta); gli script «standalone» fanno da origine della loro zona e girano quando la zona non ha la risposta in memoria.

Verificato sul portiere di prova il 22/12/2026: lo script riceve l'intestazione `Cookie` e può rispondere con `Set-Cookie` (il primo dispositivo e un telefono invitato sono entrati); la regola della memoria a zero vale per le risposte dello script (`cdn-cache: BYPASS`). Bunny riscrive però `Cache-Control` in `public, max-age=0`, anche se il portiere chiede `private, no-store`: al lancio si valuta una regola della zona (LM-167).

Da verificare: se i limiti della zona agiscono prima dello script.
