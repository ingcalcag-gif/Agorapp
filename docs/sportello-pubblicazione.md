# Sportello di pubblicazione, storico e ritiro degli eventi

Questo documento descrive come gli eventi arrivano nell'archivio comune (voci T-038, T-039 e T-040 del piano di adeguamento; libro mastro, § 2.4 «La pubblicazione firmata» e «Lo storico e le copie di sicurezza», §§ 3.11, 3.13, 3.14, 5.1, 5.2 e 7.5; cap. 22).

Il codice sta in `sorgenti/moduli/pacchetto.js` (il pacchetto firmato), `sportelli/pubblicazione.js` (la logica dello sportello), `sportelli/bunny-pubblicazione.js` (l'involucro per Bunny, scritto e spento), `sorgenti/redazione/sportello-prova.js` (invio dei pacchetti e sportello di prova) e `sorgenti/redazione/pubblicazione.js` (le schermate). Le prove sono `prove/sportello.js` e `prove/browser/sportello.js`.

## La regola

Gli eventi si scrivono nell'archivio da una sola porta, lo sportello, che accetta un pacchetto soltanto se porta la firma di un dispositivo della Redazione. L'app della redazione non scrive mai nell'archivio: prepara un pacchetto, lo firma con la chiave di firma del dispositivo (`docs/chiavi-redazione.md`) e lo consegna. Anche leggere l'elenco riservato e lo storico chiede la firma.

## Il pacchetto

`{ tipo, v, quando, numero, dispositivo: { nome, impronta }, contenuto, firma }`

| Campo | Che cosa contiene |
| --- | --- |
| `quando` | Data e ora della firma, in tempo universale |
| `numero` | Un numero unico, a caso: lo sportello lo accetta una volta sola |
| `dispositivo` | Il nome del dispositivo e l'impronta della sua chiave di firma, la stessa che mostra la schermata «Chiavi» |
| `contenuto` | Che cosa si chiede, scritto come testo: ciò che si firma è esattamente ciò che viaggia |
| `firma` | La firma di tutto il resto (ECDSA P-256 con SHA-256) |

La firma copre data e ora, numero, dispositivo e contenuto: cambiare una sola lettera la rompe.

## Che cosa si può chiedere

| Operazione | Che cosa fa |
| --- | --- |
| `scrivi` | `pubblica`: eventi nuovi o corretti (un identificativo già pubblicato sostituisce l'evento); `nascosti` (dal blocco 11, T-045): eventi nascosti nuovi o corretti, già cifrati, `{id, impronta, giorno, file}` (`docs/eventi-nascosti.md`); `sospendi` e `riattiva`: identificativi, anche di eventi nascosti; `ritira`: identificativo, motivo e, se c'è, la voce del registro; `registro` (dal blocco 10): la busta cifrata con le righe del registro delle fonti di questa pubblicazione, solo insieme a `pubblica` o a `ritira`; `registroDa` (T-043): il primo numero F che lo sportello può dare, solo insieme a `registro` |
| `ripristina` | Sostituisce l'elenco con gli eventi di una copia dello storico, così come la Redazione li rimanda dopo aver ripetuto le rimozioni; gli eventi nascosti tornano così come sono, cifrati |
| `allinea` | Dal 15/12/2026 (T-065): finisce di portare nei file pubblici l'ultima pubblicazione, quando in una richiesta non ci è stata tutta («I file pubblici, a passi», più sotto). Risponde `allineato` e `restano`; senza nulla da fare risponde subito `allineato: true` |
| `stato` | Legge l'elenco riservato: eventi pubblicati e sospesi, ed eventi nascosti pubblicati e sospesi (cifrati). Dal 15/12/2026 dice anche `allineamento`: `null`, oppure di quale pubblicazione i file pubblici non sono ancora tutti a posto |
| `storico` | Legge l'elenco delle copie datate |
| `copia` | Legge una copia |
| `registro` | Dal blocco 10 (T-043): le buste del registro delle fonti conservate, chiuse (tutte, o quelle dopo la busta `dopo`), e, con `da` e `a` (giorni `aaaa-mm-gg`), gli eventi pubblicati la prima volta nel periodo secondo le copie dello storico, ciascuno con il suo codice F. Dal 15/12/2026 a pagine, perché ogni busta e ogni copia letta è un viaggio nell'archiviazione: `altre` e `seguito` (l'ultima busta guardata, da rimandare come `dopo`); `copie: {altre, dopo}` (da rimandare come `copieDopo`) |
| `immagine` | Dal blocco 14 (T-054): legge, a pagine di tre milioni di caratteri e, dal 15/12/2026, di tanti file quanti viaggi restano alla richiesta (`seguito`: l'ultimo percorso guardato, da rimandare come `dopo`), i file riservati della copia di sicurezza degli eventi: `stato.json`, l'elenco e le copie dello storico, i codici F e le buste del registro; non le chiavi ammesse, i numeri ricevuti, i tentativi errati né i file degli altri sportelli (`docs/archivio.md`) |
| `ricostruisci` | Dal blocco 14 (T-054): riversa una copia di sicurezza in uno sportello vuoto, a parti firmate; i file viaggiano accanto al pacchetto (`{pacchetto, file}`) e il pacchetto ne porta le impronte SHA-256. L'ultima parte porta l'elenco degli eventi, che si pubblica con la sua copia datata. Rifiuti propri: `pieno` (lo sportello non è vuoto), `parte` (una parte fuori ordine), `impronta`, `ricostruzione` (un percorso fuori dalla copia; e, mentre una ricostruzione non è finita, ogni `scrivi` e `ripristina`). Dal 15/12/2026 una parte porta al più 25 file (di più: `troppo`, e non si tocca nulla); se lo sportello trova i resti di una ricostruzione interrotta li sgombra a passi e risponde `parte: 0` con `sgombero` (i file che restano): la prima parte si rimanda finché non entra |

Ogni evento passa dal controllo del formato (`sorgenti/moduli/eventi.js`, lo stesso dell'app): se uno solo non lo supera, il pacchetto si rifiuta intero e non si scrive nulla. Un evento già uscito dalla mappa non si pubblica.

## Come decide lo sportello

Nell'ordine:

1. il pacchetto ha la forma giusta, altrimenti è rifiutato;
2. il dispositivo è tra quelli ammessi e non è revocato, altrimenti è rifiutato subito, senza contare nulla;
3. la firma è quella della chiave pubblica consegnata per quel dispositivo. Una firma sbagliata si conta: alla quinta in un quarto d'ora lo sportello non risponde più, per quindici minuti, ai pacchetti con la firma sbagliata a nome di quel dispositivo (motivo `fermo`). Un pacchetto con la firma giusta passa sempre, anche durante il fermo: prima il fermo veniva controllato prima della firma, e chi conosceva l'impronta di un dispositivo, che non è un segreto, poteva chiudergli la porta con cinque pacchetti finti ogni quarto d'ora (controllo del 30/11/2026, difetto C-3);
4. il pacchetto è stato firmato non più di cinque minuti prima o dopo l'ora dello sportello;
5. il numero non è già stato ricevuto.

I numeri (cinque minuti; cinque tentativi, un quarto d'ora, quindici minuti, contati per dispositivo) sono la decisione del 23/11/2026. Lo sportello riceve soltanto il testo del pacchetto: non legge e non conserva l'indirizzo di chi lo manda. Chi non è un dispositivo ammesso non può chiudere la porta agli altri.

Le risposte portano l'esito, il motivo del rifiuto (`forma`, `sconosciuto`, `revocata`, `fermo`, `firma`, `tempo`, `ripetuto`, `evento`, `passato`, `manca`, `ritiro`, `copia`, `vuoto`, `registro`; dal 15/12/2026 `deposito`, quando l'archiviazione respinge lo sportello, con lo spazio, il gesto e il codice della risposta (`sportelli/montati/LEGGIMI.md`), `occupato`, quando lo sportello sta ancora portando nei file pubblici un'altra pubblicazione (con `tra`, i secondi da aspettare), e `troppo`, una parte di `ricostruisci` con troppi file; dal blocco 11 `nascosto`, una voce nascosta fuori forma o un identificativo usato sia da un evento pubblico sia da uno nascosto, e `impronta`, una password già usata da un altro evento nascosto o diversa da quella dell'evento da correggere) e l'ora dello sportello; una pubblicazione riuscita porta l'ora di pubblicazione, che l'app della redazione mostra.

## Che cosa scrive

| Dove | Che cosa |
| --- | --- |
| `pubblico/indice.json`, `pubblico/quadranti/` | L'archivio che i telefoni leggono (`docs/formato-eventi.md`), scritto con `quadranti.costruisci` |
| `pubblico/nascosti/` | Dal blocco 11 (T-045): un file cifrato per ogni evento nascosto pubblicato, con l'impronta della password come nome; fuori dall'indice, dai quadranti e dai numeri per regione; si toglie alla prima pubblicazione dopo la mezzanotte del giorno in cui l'evento esce dalla mappa (`docs/eventi-nascosti.md`) |
| `riservato/stato.json` | L'elenco completo: eventi pubblicati ed eventi sospesi; dal blocco 11 anche gli eventi nascosti, pubblicati e sospesi, cifrati, con l'impronta e il giorno di uscita |
| `riservato/storico/copie/` | Una copia datata per ogni pubblicazione: eventi, sospesi, che cosa è cambiato, chi ha firmato e il pacchetto firmato |
| `riservato/storico/elenco.json` | L'elenco delle copie, con il riepilogo |
| `riservato/chiavi.json` | Le chiavi pubbliche ammesse e le firme revocate |
| `riservato/visti.json`, `riservato/tentativi.json` | I numeri dei pacchetti ricevuti negli ultimi dieci minuti; le firme sbagliate, per impronta del dispositivo |
| `riservato/registro/righe/` | Dal blocco 10: per ogni pubblicazione che porta la busta del registro delle fonti, un file con lo stesso nome della copia datata: la busta così come è arrivata, il dispositivo e i codici F dati agli eventi |
| `riservato/registro/codici.json` | Il codice F di ogni evento che ha una riga nel registro, e il numero del prossimo |
| `riservato/ricostruzione.json` | Dal blocco 14: soltanto mentre si riversa una copia di sicurezza (`ricostruisci`): l'identificativo della ricostruzione, le parti ricevute, il dispositivo |
| `riservato/allineamento.json` | Dal 15/12/2026: soltanto mentre i file pubblici non sono ancora quelli dell'elenco riservato: di quale pubblicazione si tratta (ora e nome della copia), se l'indice nuovo è già scritto, quali file nascosti vanno riscritti, quando è stato fatto l'ultimo passo |

## I file pubblici, a passi (15/12/2026, T-065)

Bunny ammette al più 50 richieste verso l'esterno per ogni richiesta ricevuta da uno script, e ogni lettura o scrittura nell'archiviazione è una di quelle (un «viaggio»: `sportelli/viaggi.js`, `sportelli/montati/LEGGIMI.md`). Una pubblicazione costa un viaggio per ogni file pubblico da scrivere o da togliere, e i file che cambiano non dipendono soltanto da ciò che si pubblica: cambiano anche i quadranti da cui un evento è uscito perché è finito. Per questo lo sportello non rifiuta la pubblicazione «troppo grande»: la registra subito nei file riservati (l'elenco, la copia datata, i codici F: meno di venti viaggi, sempre) e porta i file pubblici all'elenco a passi.

- Il segno `riservato/allineamento.json` si scrive prima di tutto il resto e si toglie quando i file pubblici sono a posto. Se una richiesta si interrompe in un punto qualunque, il segno resta.
- L'ordine: via i file nascosti che non devono più esserci; i file nascosti nuovi o corretti; i quadranti nuovi; l'indice; via i quadranti di prima. Prima dell'indice nuovo i telefoni vedono per intero la pubblicazione di prima; dopo, per intero la nuova. Un evento ritirato o sospeso esce dalla mappa con l'indice nuovo.
- I file nascosti non si rileggono più a ogni pubblicazione (era un viaggio per ogni evento nascosto in archivio): si scrivono quelli che mancano, quelli portati dal pacchetto e quelli che il segno dice ancora da riscrivere.
- La risposta a `scrivi`, `ripristina` e all'ultima parte di `ricostruisci` porta `allineato` (vero o falso) e `restano` (quanti file mancano). Se `allineato` è falso si chiede `allinea`, un pacchetto firmato per volta, finché diventa vero: l'app della redazione lo fa da sola, mostra quanti file restano e dice «pubblicato», «sospeso», «ritirato» soltanto alla fine (`sorgenti/redazione/sportello-prova.js`, `pubblicazione.js`). Se si interrompe, «Pubblicazione» lo dice con il tasto «Finisci la sistemazione».
- `allinea` riparte dall'elenco riservato e dall'ora di quella pubblicazione: i file che devono esserci sono gli stessi. Ripeterla non fa danni.
- Uno alla volta: finché il segno è fresco (ultimo passo da meno di venti secondi) `scrivi` e `ripristina` sono rifiutati con `occupato`, senza scrivere nulla, e l'app aspetta e riprova. Un segno più vecchio è un allineamento interrotto: la pubblicazione nuova entra e lo porta a termine con il suo elenco.

La zona di consegna degli eventi non deve tenere i file in memoria (decisione del 16/12/2026). Lo sportello non può svuotare la memoria della rete di consegna (servirebbe la chiave dell'account di Bunny), e una copia vecchia di `indice.json` farebbe vedere ai telefoni una pubblicazione superata: il 16/12/2026 l'app pubblica di prova mostrava ancora l'evento appena sospeso e non quello nuovo. Per questo la zona `particityeventi` ha una regola che porta a zero il tempo di conservazione di tutti i file (Edge rule, Override Cache Time 0, Request URL `*`). Così anche un evento ritirato o sospeso, o il file di un evento nascosto corretto, non restano leggibili nella rete di consegna. Da rivedere con T-075 (scadenze delle zone).

Prova: `prove/viaggi.js` (120 quadranti nuovi, 120 correzioni, sessanta eventi finiti, eventi nascosti, interruzioni, intoppi passeggeri, registro, copia di sicurezza e ricostruzione a pagine) e `prove/browser/allacciamento.js` (ciò che vede la Redazione).

## Il registro delle fonti (T-041, T-043)

Decisione del 24/11/2026: fino allo sportello dell'archivio (T-053) le righe del registro delle fonti arrivano insieme all'evento, nello stesso pacchetto firmato. Decisione del 27/11/2026, n. 3: anche dopo, le buste viaggiano con l'evento e restano qui; la sezione «Archivio» dell'app della redazione le conta e le fa riscaricare (`docs/archivio.md`). L'app della redazione prepara le righe della pubblicazione (colonne di fatto e colonne di giudizio della scheda), le cifra con la chiave del registro (`docs/chiavi-redazione.md`) e le mette nel campo `registro` del contenuto: `{tipo: "registro-fonti-redazione", v: 1, iv, dati}`. Nella busta ci sono soltanto le righe di quella pubblicazione e le fonti che citano, com'erano in quel momento: le copie datate conservano il pacchetto intero, e un registro intero ricopiato a ogni pubblicazione le farebbe crescere senza misura.

Lo sportello non sa aprire la busta: ne controlla soltanto la forma (tipo, versione, nessun campo in più, testi in base64 per indirizzi, al massimo 1,5 milioni di caratteri) e rifiuta il pacchetto intero, con il motivo `registro`, se la forma non va o se il pacchetto non pubblica né ritira nulla. Poi dà a ogni evento che non ce l'ha il suo codice F (`F-00001`, `F-00002`…), uno dopo l'altro: i pacchetti passano uno alla volta, quindi due dispositivi non danno mai lo stesso codice a due eventi (§ 18.4). Una correzione e un ritiro tengono il codice della riga. I codici tornano nella risposta (`registro.codici`), e l'app li scrive nella riga del suo registro solo dopo che lo sportello ha accettato: se lo sportello rifiuta, la riga non nasce. La busta non entra mai nei file pubblici.

Prima scrive ciò che è riservato, poi i file pubblici: se la scrittura si interrompe, la pubblicazione seguente ricostruisce tutto dall'elenco. Dal 15/12/2026, prima ancora di scrivere, guarda che cosa c'è nello spazio degli eventi (gli elenchi dei quadranti e dei file nascosti, che servono comunque): se quello spazio lo respinge, la pubblicazione si ferma quando nulla è stato scritto. I file dei quadranti hanno la versione nel nome; quelli che l'indice nuovo non nomina si tolgono subito, perché un evento ritirato o sospeso non resti leggibile in un file vecchio. Il telefono che non trova più un file richiede l'indice.

Gli eventi finiti da più di tre ore escono dall'elenco alla pubblicazione seguente; nel frattempo il telefono non li mostra, e i numeri per regione scendono da soli (`docs/formato-eventi.md`, «Le uscite»).

Dal blocco 10 (T-043) la busta porta anche ciò che lo sportello non ha ancora del registro di quel dispositivo: le fonti aggiunte o corrette, le righe «Non pubblicati» e le righe portate dal file del registro tenuto a mano; ognuna parte una volta sola, con la pubblicazione seguente. Il pacchetto porta in chiaro `registroDa`, il primo numero F libero dopo tutti i codici che quel dispositivo conosce, scritti a mano o dati dallo sportello: lo sportello sposta in avanti il contatore (mai indietro), così un codice già dato non va a un altro evento (§ 18.4, regola 3). Di solito lo sportello è già più avanti e non cambia nulla. Serve per le righe scritte a mano e, dal 30/12/2026, dopo un ripristino dalla copia di sicurezza, che riporta il contatore a quello della copia (`docs/archivio.md`): prima si contavano soltanto le righe scritte a mano, e i codici dati dopo la copia sarebbero stati dati due volte.

La lettura firmata `registro` restituisce le buste, chiuse, e gli eventi pubblicati la prima volta nel periodo chiesto, letti dalle copie datate dello storico. L'app della redazione le apre con la chiave del registro e ne ricava due cose (schermata «Registro delle fonti» → «Confronta con lo sportello»): il controllo della corrispondenza tra le righe del periodo e gli eventi pubblicati (cap. 22, regola 4), con gli eventi pubblicati senza riga e le righe senza evento; e, per un secondo dispositivo, le righe, le fonti e i «Non pubblicati» che mancano sul dispositivo, da riprendere. Un secondo dispositivo apre le buste perché riceve la stessa chiave del registro con la copia di riserva (`docs/chiavi-redazione.md`). Dal blocco 14 i codici FS e NP li dà lo sportello dell'archivio (decisione del 27/11/2026, n. 4; `docs/archivio.md`): due dispositivi non danno più lo stesso codice a due fonti diverse. Il confronto continua a mostrare come contrasto un codice uguale con voci diverse (per esempio da prima del blocco 14) e non sovrascrive nulla.

## Le chiavi ammesse

Le chiavi non arrivano mai con un pacchetto. `riservato/chiavi.json` ha questa forma:

`{ "ammesse": [{ "dispositivo", "impronta", "pubblica", "dal", "cifratura": { "pubblica", "impronta" } }], "revocate": [{ "dispositivo", "impronta", "quando" }] }`

Dal blocco 13 la voce tiene anche `cifratura`, la parte pubblica di cifratura del file delle parti pubbliche (con l'impronta controllata): la legge lo sportello delle segnalazioni, che la dà al telefono come lucchetto (`docs/segnalazioni.md`). Lo stesso file serve ai due sportelli, che stanno nella stessa zona riservata. Ogni sportello rifiuta, con il motivo `operazione`, i pacchetti firmati che chiedono le operazioni dell'altro.

Su Bunny lo mette nello spazio riservato il Responsabile infrastruttura, dal pannello, con l'accesso all'account: il file si chiama `chiavi.json` e sta fuori da ogni cartella (lo sportello chiama «riservato/» lo spazio riservato intero). Dal 15/12/2026 non lo scrive a mano: lo prepara la schermata «Chiavi» dell'app della redazione, «File per gli sportelli» → «Prepara chiavi.json», a partire dal file in uso, dalle parti pubbliche di un dispositivo e dagli avvisi di revoca (`docs/chiavi-redazione.md`, «Il file per gli sportelli»; `sorgenti/moduli/elenco-chiavi.js`). Una firma revocata non si può riammettere: il dispositivo se ne fa una nuova. Nello sportello di prova lo scrivono «Consegna le chiavi allo sportello di prova» e la revoca dalla schermata «Chiavi»; `prove/elenco-chiavi.js` controlla che il file preparato dall'app sia lo stesso che scrive lo sportello, e che i tre sportelli montati lo leggano.

Finché il file non c'è, o non nomina il dispositivo, lo sportello risponde «sconosciuto» e l'app dice: «Lo sportello non conosce questo dispositivo: va aggiunto al file chiavi.json dello spazio riservato». È anche il primo controllo dell'allacciamento: quella risposta arriva soltanto se lo sportello è riuscito a entrare nello spazio riservato con la sua password. Se l'archiviazione lo respinge, la risposta è «guasto», e l'app lo dice con il codice della risposta.

## Sospendere, riattivare, ritirare (T-040)

- **Correggere**: l'evento corretto si pubblica con una nuova firma e sostituisce quello di prima; la copia datata documenta che cosa era pubblicato prima e dopo (§ 5.2).
- **Sospendere**: l'evento esce dai file pubblici e resta nell'elenco riservato finché una verifica è in corso (§ 3.13, limitazione); si può correggere mentre è sospeso, e torna sulla mappa con «Riattiva».
- **Ritirare prima della fine**: chiede il motivo tra i sei del registro delle fonti (cap. 22, colonna «Ritiro prima della fine»): annullato; errore non verificabile in tempo; esclusione (X); richiesta (R); segnalazione (S); ordine di un'autorità (A). Motivo e voce del registro restano nella copia datata; al registro delle fonti li passa T-043. Anche gli ordini delle autorità si eseguono così (§ 7.5).

## Storico e ripristino (T-039)

Ogni pubblicazione lascia una copia datata. L'app della redazione mostra l'elenco delle copie, confronta due copie (eventi aggiunti, tolti, cambiati) e ripristina una copia: legge la copia, elenca le richieste di rimozione registrate dopo la sua data nel registro delle richieste di rimozione delle Misure (date, ore e, dal blocco 12, il codice R della richiesta: nessun nome), lascia correggere o togliere gli eventi della copia e non ripubblica finché ogni richiesta non è segnata come ripetuta (§ 3.13, passo 4). Dal blocco 12 una rimozione di nome si ripete con «Togli il nome da questa copia» (T-047, `docs/diritti-persone.md`): il nome si riprende dall'anagrafica con il codice della richiesta, e lo strumento corregge gli eventi della copia, nascosti compresi se la cassaforte ne ha la password. Gli eventi della copia già finiti non tornano. Il ripristino è a sua volta una pubblicazione firmata e lascia la sua copia.

Dal blocco 10 anche le Misure leggono lo storico, con le stesse letture firmate («storico» e «copia»): per ogni giorno tengono soltanto i conteggi (eventi presenti, pubblicati, corretti, sospesi, riattivati, ritirati per motivo, ripristini), da tutti i dispositivi della Redazione; delle copie non conservano nulla (§ 4.2; decisione del 23/11/2026).

Le copie contengono i testi degli eventi, compresi eventuali nomi: si conservano cinque anni (§ 3.14). Lo sportello non cancella nulla da sé: segna le copie più vecchie di cinque anni, e la cancellazione si decide nel riesame.

## Lo sportello di prova

Sul banco di prova, cioè con l'app aperta dal repository (collegamento di prova e prove automatiche: `sorgenti/moduli/banco.js`), l'app della redazione fa girare la stessa logica dentro il browser, anche se la configurazione ha l'indirizzo dello sportello vero (`indirizzi.sportello_pubblicazione`, dall'11/12/2026); aperta da ogni altro indirizzo usa lo sportello vero, e lo sportello di prova non esiste. Sul banco lavora con un archivio finto nella memoria del browser per i file (`prova_sportello`, `docs/dati-locali.md`). Sul collegamento di prova l'app pubblica sta allo stesso indirizzo e, quando lo sportello di prova ha pubblicato qualcosa, legge quell'archivio al posto di quello del repository, e la barra degli strati lo dice («archivio dello sportello di prova di questo browser»). L'archivio finto vale solo per il browser che ha pubblicato: un altro dispositivo, o un altro browser sullo stesso dispositivo, continua a leggere l'archivio del repository (o il proprio archivio finto). Nulla esce dal dispositivo; gli eventi sono solo inventati. Dal 15/12/2026 il codice con cui l'app pubblica legge quell'archivio non sta più nell'app pubblica: arriva con la cassetta del banco, `dist/banco/cassetta.js`, che l'app pubblica chiede soltanto sul banco e soltanto quando l'archivio finto c'è, e che il fattorino non porta su Bunny (difetto C-11 del controllo del 30/11/2026; `sorgenti/LEGGIMI.md`, «La cassetta del banco»). Sul collegamento di prova l'archivio finto sta sotto l'indirizzo del ramo: ogni ramo nuovo parte con uno sportello di prova vuoto, a cui vanno consegnate di nuovo le chiavi. Dal blocco 11, dopo ogni pubblicazione e dopo lo svuotamento, l'app della redazione rilegge da sé l'archivio giusto, senza ricaricare la pagina: prima restava sull'archivio con cui si era aperta, e un evento nascosto appena pubblicato non si sbloccava nella stessa pagina (riscontro del 26/11/2026). L'app pubblica aperta in un'altra scheda va invece ricaricata.

Nella schermata «Pubblicazione» lo sportello di prova ha quattro comandi in più: consegnare le chiavi di questo dispositivo, portare nell'archivio finto gli eventi inventati dell'archivio di prova del repository (quelli non ancora finiti), provare a consegnare un pacchetto con la firma sbagliata, svuotare lo sportello di prova.

## Su Bunny (Fase 2)

`sportelli/bunny-pubblicazione.js` è l'involucro per Bunny Edge Scripting: riceve la richiesta, passa il testo alla logica, risponde soltanto all'indirizzo dell'app della redazione. Le richieste all'archiviazione le fa `sportelli/deposito-bunny.js`, lo stesso per i tre sportelli (dal 15/12/2026): dice quale spazio ha respinto lo sportello, ritenta i rifiuti passeggeri, conta le richieste. `strumenti/monta-sportello.mjs` ne fa un file solo, che sta nel repository pronto da incollare: `sportelli/montati/sportello-eventi.js` (`sportelli/montati/LEGGIMI.md`). Nomi degli spazi e password stanno nelle variabili e nei segreti dello script, mai nel codice: `SPAZIO_EVENTI`, `CHIAVE_SPAZIO_EVENTI` (segreto), `SPAZIO_RISERVATO`, `CHIAVE_SPAZIO_RISERVATO` (segreto), `ORIGINE_REDAZIONE` e, facoltativa, `SERVER_SPAZIO` (dall'11/12/2026; prima `ZONA_…` e `STORAGE_HOST`). Se ne manca una lo sportello risponde «configurazione» con il nome di ciò che manca; la password di uno spazio parte soltanto verso i server dell'archiviazione dell'Unione europea. A chi apre il suo indirizzo dal browser dice quale sportello è, la versione del file montato e su quale nodo gira. Dal 13/12/2026 lavora soltanto su un nodo di uno Stato dell'Unione europea: il luogo lo dice Bunny con il modulo `bunny.net:functions`, e fuori dall'Unione, o senza sapere il luogo, lo sportello rifiuta ogni consegna con il motivo «luogo» e non tocca l'archiviazione (`sportelli/montati/LEGGIMI.md`). I nomi delle funzioni di Bunny sono verificati sulla documentazione letta il 13/12/2026 (`BunnySDK.net.http.serve`, `process.env`). Restano da verificare sul servizio vero (T-065, T-070, T-071): il tetto di Bunny di 50 richieste all'archiviazione per ogni pacchetto, 10 insieme; due pacchetti arrivati nello stesso istante su due nodi; ogni quanto la rete di consegna rilegge `indice.json` (i quadranti hanno la versione nel nome e non hanno bisogno di svuotamento); il limite di richieste per indirizzo, che è una regola della zona e non dello sportello.

## Un file riservato che non si legge

Un file riservato che c'è ma non si legge come JSON, o che non ha la forma attesa (un elenco al posto di un oggetto, o il contrario), non vale come un file che non c'è. Lo sportello si ferma, risponde con il motivo «illeggibile» e il nome del file, e non scrive nulla. Vale per l'elenco degli eventi (`riservato/stato.json`), l'elenco dello storico e le copie datate, il contatore dei codici F e le buste del registro, le chiavi ammesse, il segno della ricostruzione.

Prima di questa correzione (controllo del 30/11/2026, difetto C-4) un file rovinato valeva come vuoto: con l'elenco degli eventi troncato, la pubblicazione seguente riusciva e toglieva dall'archivio pubblico tutti gli altri eventi; con il contatore troncato, il codice F-00001 tornava a un altro evento, contro il § 18.4 del libro mastro.

Fanno eccezione due file di servizio che durano pochi minuti, i numeri dei pacchetti già ricevuti (`riservato/visti.json`) e i tentativi errati (`riservato/tentativi.json`): rovinati, ripartono da vuoti, perché fermarsi lì chiuderebbe lo sportello a tutti per un danno che passa da sé.

Come si rimette a posto. Con l'elenco degli eventi rovinato lo storico resta leggibile: il ripristino dell'ultima copia (operazione «ripristina») riscrive l'elenco. Per gli altri file il Responsabile infrastruttura toglie dallo spazio riservato il file rovinato o lo riprende dalla copia di sicurezza; dopo aver tolto il contatore dei codici, la prima pubblicazione manda `registroDa` con il primo numero F libero che il dispositivo conosce. Un file rovinato si annota nel registro delle questioni aperte e, se riguarda dati di persone, si valuta secondo il § 3.12.

## Ciò che arriva dopo

Dal blocco 10 la scheda di pubblicazione (T-041) e l'importazione dal file Excel (T-042) mandano gli eventi con le righe del registro delle fonti, e l'app della redazione esporta il registro, importa quello tenuto a mano e lo confronta con lo storico (T-043); i calendari aperti dei Comuni passano dalla stessa anteprima, con il canale «calendario», e un loro aggiornamento manda le correzioni con lo stesso identificativo (T-044). Dal blocco 11 gli eventi nascosti viaggiano cifrati in file propri (T-045, `docs/eventi-nascosti.md`). Dal blocco 12 «Togli questo nome ovunque» (T-047) ripubblica con l'operazione `scrivi` gli eventi corretti, pubblici, sospesi e nascosti, in un solo pacchetto, e le ricerche per l'accesso e la portabilità (T-048) leggono lo stato e le copie dello storico con le letture firmate (`docs/diritti-persone.md`). Dal blocco 14 lo sportello dell'archivio dei registri (T-053) deposita i registri cifrati e dà i codici FS e NP; le buste restano qui. La copia di sicurezza degli eventi fuori da Bunny (T-054) legge questo sportello con `immagine` e si ripristina con `ricostruisci` (`docs/archivio.md`).
