# Segnalazioni: il modulo «Segnala», lo sportello e la lettura nella redazione

Voci T-050, T-051 e T-052 del piano di adeguamento (blocco 13). Libro mastro: § 7.5, misura 3 (regole 1-8; strade a e b), § 4.2 (invii volontari), § 11.4 (richieste di adattamento), § 2.5 (principio 3, eccezione motivata), capp. 25 e 26, § 18.5 (codice P), § 3.13 (rimozione entro 48 ore), § 3.14 (conservazione).

Il codice sta in `sorgenti/moduli/segnalazione.js` (la segnalazione, la busta, il piccolo compito: lo usano tutti e tre i lati), `sportelli/segnalazioni.js` (la logica dello sportello), `sportelli/bunny-segnalazioni.js` (l'involucro per Bunny, su Bunny dal 15/12/2026), `sorgenti/parti/app3.js` (il modulo nell'app pubblica) e `sorgenti/redazione/segnalazioni.js` (la lettura nell'app della redazione). Le prove sono `prove/segnalazioni.js` e `prove/browser/segnalazioni.js`, più la parte delle segnalazioni in `prove/browser/ostili.js` e, per il giro fuori dal banco di prova, in `prove/browser/allacciamento.js`; lo strumento che prova il limite sul servizio vero, `strumenti/prova-limite.mjs`, ha la sua prova in `prove/prova-limite.js`.

## Le decisioni del 26/11/2026

1. La segnalazione la chiude il telefono, con la parte pubblica di cifratura della Redazione (il «lucchetto»), come dice il § 7.5 (strada a). Il lucchetto lo dà lo sportello delle segnalazioni, che lo prende dall'elenco delle chiavi ammesse: nessuna chiave, nemmeno la parte pubblica, nel codice o nel repository.
2. Il modo d'invio lo sceglie la configurazione: `segnalazioni.sportello` spento vuol dire messaggio di posta già compilato (il ponte); acceso vuol dire sportello (`indirizzi.sportello_segnalazioni`). **Acceso dal 29/12/2026** (T-071, giorno 7 della Fase 2), dopo l'allacciamento (T-065): la sezione «Dal ponte allo sportello» dice che cosa è cambiato. Sul banco di prova, cioè con l'app aperta dal repository (collegamento di prova e prove automatiche: `sorgenti/moduli/banco.js`), il modulo usa lo sportello di prova quando questo ha il lucchetto, altrimenti la posta, qualunque cosa dica la configurazione. Se lo sportello rifiuta o non risponde, il modulo propone la posta.
3. Il limite è uguale per tutti, senza sapere chi scrive: 20 segnalazioni l'ora, 100 al giorno, 300 in attesa; descrizione al più di 2.000 caratteri. In più un piccolo compito per il telefono (16 bit a zero).
4. Dopo l'invio, solo un messaggio di conferma; sul telefono non resta nulla.
5. I cinque motivi restano quelli del libro mastro. Le richieste di adattamento passano da «Altro», con la frase d'aiuto sotto la descrizione. Con «Nome o altro dato personale da togliere» la domanda «Di chi è il nome?» («Il mio», «Di un'altra persona») è obbligatoria.
6. Il codice S lo scrive la Redazione; la riga del registro si copia e si incolla; la segnalazione si toglie dallo sportello alla presa in carico, senza tracce.

## Il modulo «Segnala» (T-050)

Sta nella scheda di ogni evento pubblico, sotto il riquadro «Fonte:». Il modulo mostra il titolo e l'identificativo dell'evento (regola 1), il motivo tra i cinque (regola 2), la domanda sul nome quando serve, la dichiarazione di buona fede per i contenuti ritenuti illeciti (regola 3: proposta, non obbligatoria; nel registro la colonna è sì/no), la descrizione con l'avvertenza di non scrivere dati di altre persone (obbligatoria solo per «illecito» e «Altro»), il nome facoltativo e, con lo sportello, l'email facoltativa (regola 3). Sotto nome ed email, con lo sportello, c'è una frase: di solito «Servono solo per mandarti la conferma e l'esito.»; con il motivo «Contenuto che ritieni illecito», «Ti chiediamo nome ed email per capire meglio e dirti com'è andata. Se preferisci non lasciarli, controlliamo lo stesso.» (decisione del 22/12/2026, testo approvato il 25/12/2026: nome ed email restano facoltativi, ma per un contenuto ritenuto illecito si chiedono con più forza). Accanto: la casella per gli utenti (`caselle.contatto`, oggi il segnaposto) e l'informativa.

Nulla resta sul telefono (regola 4): il modulo vive soltanto nella pagina aperta (`st.segn`), i campi non si completano da soli, nessuna voce della memoria si scrive, e dopo l'invio restano solo evento e titolo per il messaggio di conferma. Nessun identificativo del telefono: la richiesta allo sportello non porta cookie, credenziali né referrer.

Con la posta il comando «Prepara il messaggio di posta» è un collegamento `mailto:` verso la casella per gli utenti, con oggetto («Segnalazione: titolo») e testo (app, evento, identificativo, motivo, risposta sul nome, buona fede, descrizione, nome), nella lingua dell'app. Non si apre se manca il motivo o la risposta sul nome. L'email non si chiede: è quella da cui la persona scrive.

## La busta e il piccolo compito

Il telefono crea una coppia di chiavi usa e getta (ECDH P-256), ricava con il lucchetto un segreto comune e da lì, con HKDF-SHA-256, una chiave AES-GCM a 256 bit; chiude la segnalazione e butta la sua parte segreta. La busta è `{tipo: "segnalazione-redazione", v, effimera, iv, dati}`: la parte pubblica usa e getta, il vettore iniziale, il testo chiuso. La apre soltanto la parte segreta di cifratura della Redazione (`CHIAVI.segretoSegnalazione`), che è la stessa su tutti i dispositivi della Redazione (arriva con la copia di riserva). Una busta rovinata, o chiusa per un'altra chiave, non si apre; una segnalazione aperta passa di nuovo da `controlla()`.

Il compito: il telefono cerca un numero che, con l'ora data dallo sportello e l'impronta della busta, dia un'impronta SHA-256 che comincia con 16 bit a zero (circa 65.000 tentativi: una frazione di secondo su un computer, uno o due secondi su un telefono). Il compito non dice nulla di chi scrive; lega la busta all'ora, che vale dieci minuti, e si usa una volta sola.

## Lo sportello delle segnalazioni (T-051)

Due porte, nello stesso indirizzo.

| Porta | Richiesta | Che cosa fa |
| --- | --- | --- |
| Aperta | `{porta: "aperta", operazione: "lucchetto"}` | Dà il lucchetto (la parte pubblica di cifratura delle chiavi ammesse non revocate) e il compito `{quando, bit}`; senza chiavi ammesse risponde `chiuso` |
| Aperta | `{porta: "aperta", operazione: "deposita", busta, compito: {quando, n}}` | Controlla forma, ora del compito, compito, ripetizione e limite; poi scrive la busta in `riservato/segnalazioni/arrivate/` con la sola ora di arrivo |
| Firmata | pacchetto con `operazione: "segnalazioni"` | Restituisce le buste depositate, chiuse, dalla più vecchia. Dal 15/12/2026 a pagine, perché ogni busta letta è un viaggio nell'archiviazione e una richiesta ne ha pochi (`sportelli/viaggi.js`): `altre` dice che ne restano, `seguito` è l'ultima guardata, da rimandare come `dopo`; `attesa` è quante ce ne sono in tutto |
| Firmata | pacchetto con `operazione: "presa", nomi` | Toglie le segnalazioni prese in carico. Dal 15/12/2026 a passi: `tolte` e, se i viaggi non bastano, `restano`, i nomi da rimandare |

La porta firmata usa il pacchetto e le regole dello sportello di pubblicazione (`docs/sportello-pubblicazione.md`): cinque minuti, cinque firme sbagliate in un quarto d'ora fermano quel dispositivo per quindici minuti (soltanto i pacchetti con la firma sbagliata: la firma giusta passa sempre), gli estranei sono rifiutati subito. Ognuno dei due sportelli rifiuta le operazioni dell'altro (`operazione`).

I motivi di rifiuto: `chiuso`, `forma`, `tempo`, `compito`, `ripetuto`, `troppe` (limite o sportello pieno), `presa`; alla porta firmata anche `operazione`, `sconosciuto`, `revocata`, `fermo`, `firma`.

Che cosa tiene lo sportello, tutto in `riservato/segnalazioni/`: le buste arrivate (`arrivate/`, con ora di arrivo e nient'altro), gli istanti di arrivo dell'ultimo giorno per il limite (`conti.json`), le impronte dei compiti usati negli ultimi venti minuti (`compiti.json`), i numeri dei pacchetti firmati e i tentativi errati per dispositivo. Nessun indirizzo, nessun identificativo. Dopo la presa in carico la busta si toglie e non ne resta traccia: le date stanno nel registro.

Sul collegamento di prova la stessa logica gira nel browser, sullo stesso archivio finto dello sportello di pubblicazione (`prova_sportello`, `docs/dati-locali.md`): l'app pubblica deposita, l'app della redazione legge. Dal 15/12/2026 l'app pubblica non porta più con sé quella logica: sul banco la riceve con la cassetta del banco (`dist/banco/cassetta.js`), che il sito non ha (difetto C-11 del controllo del 30/11/2026; `sorgenti/LEGGIMI.md`, «La cassetta del banco»). Il lucchetto c'è dopo «Consegna le chiavi allo sportello di prova» (Pubblicazione), che dal blocco 13 mette nell'elenco anche la parte pubblica di cifratura.

Su Bunny (Fase 2): `node strumenti/monta-sportello.mjs segnalazioni` fa il file solo, che sta nel repository pronto da incollare (`sportelli/montati/sportello-segnalazioni.js`). Variabili e segreti dello script: `SPAZIO_RISERVATO`, `CHIAVE_SPAZIO_RISERVATO` (segreto), `ORIGINE_APP`, `ORIGINE_REDAZIONE` e, facoltativa, `SERVER_SPAZIO` (dall'11/12/2026; prima `ZONA_RISERVATA`, `CHIAVE_ZONA_RISERVATA`, `STORAGE_HOST`); se ne manca una lo sportello risponde «configurazione» con il nome di ciò che manca. Il lucchetto è nel file delle chiavi ammesse che il Responsabile infrastruttura scrive già per lo sportello di pubblicazione. Da verificare con la prova del limite (T-071, sezione «La prova del limite»): due richieste nello stesso istante (il conto del limite); che Bunny non tenga nei suoi registri il contenuto delle richieste. Il limite per indirizzo non c'è e non si aggiunge (decisione del 22/12/2026: nessun indirizzo si conta o si legge; la protezione a pagamento del fornitore resta spenta, e si accenderebbe soltanto durante un attacco in corso).

## Dal ponte allo sportello (T-071, 29/12/2026)

Nella configurazione `segnalazioni.sportello` vale `true`. Fuori dal banco di prova, quindi nelle copie di prova dei rami e, dal lancio, sul sito, il modulo:

1. chiede allo sportello il lucchetto e il piccolo compito (`{porta: "aperta", operazione: "lucchetto"}`);
2. chiude la segnalazione nella busta, risolve il compito e la deposita;
3. dice «Segnalazione inviata. Se hai lasciato un indirizzo email, riceverai una conferma.» e non tiene nulla di ciò che si è scritto.

Se lo sportello risponde «troppe» (limite dell'ora o del giorno raggiunto, oppure 300 segnalazioni in attesa) il modulo dice «In questo momento arrivano troppe segnalazioni. Riprova più tardi, oppure mandala per posta.», tiene ciò che si è scritto e mostra, sotto «Invia la segnalazione», «Prepara il messaggio di posta». Lo stesso con ogni altro rifiuto e quando lo sportello non risponde, con la frase «Non riesco a inviare la segnalazione…». La posta resta quindi la strada di riserva: la casella per gli utenti deve esistere prima del lancio (T-076; oggi `caselle.contatto` è ancora il segnaposto).

Per tornare al ponte basta rimettere `false` e rimontare: è anche ciò che prevede la procedura per un dispositivo perso nel caso peggiore (`docs/dispositivo-perso.md`).

Che cosa deve essere vero su Bunny perché funzioni: nello script dello sportello `ORIGINE_APP` è l'indirizzo da cui si apre l'app pubblica (per le copie di prova quello dello spazio delle prove, dal lancio quello del servizio), altrimenti il browser ferma la risposta e il modulo propone la posta; nel file `chiavi.json` dello spazio riservato c'è almeno un dispositivo ammesso, altrimenti lo sportello non ha il lucchetto e risponde `chiuso`.

La prova del giro intero, senza rete, è in `prove/browser/allacciamento.js` (passo 5-bis): app pubblica fuori dal banco, sportello montato, magazzino finto, app della redazione che ritira e apre la busta, limite raggiunto.

## La prova del limite (T-071)

Il limite lo provano a ogni montaggio le prove automatiche, sullo stesso codice che gira su Bunny e con un'archiviazione finta (`prove/segnalazioni.js`: la ventunesima segnalazione dell'ora rifiutata, lo sportello pieno, il conto che riparte dopo un'ora). Sul servizio vero restava da vedere che il conto regga davvero tra una richiesta e l'altra, e che cosa succede con due richieste arrivate nello stesso istante.

Lo fa `strumenti/prova-limite.mjs`, su ordine (scelta della Direzione del 29/12/2026: non venti invii a mano, non un limite abbassato nello script dello sportello). Lo strumento fa ciò che fa il telefono: chiede il lucchetto e il compito, chiude una segnalazione inventata («Prova del limite n. …», motivo «Altro», un evento che non esiste), risolve il compito e consegna la busta alla porta aperta.

- Le prime due buste partono nello stesso istante; poi una ogni quindici secondi.
- Si ferma al primo «troppe» e, in ogni caso, dopo ventiquattro consegne: una trentina di richieste in sei minuti. Passo e tetto sono costanti dello strumento: né il comando né il foglio d'ordine li cambiano.
- Non conosce chiavi né segreti e non manda nulla che dica chi è. Non legge e non toglie nulla: le buste consegnate le toglie la Redazione dall'app («Presa in carico»).
- Una consegna rimasta senza risposta non si ripete, perché non si saprebbe se è stata contata: il giro si ferma e lo dice.
- Prima di consegnare dice che cosa ha trovato a quell'indirizzo: versione dello sportello (confrontata con quella del repository), nodo, e l'origine a cui lo sportello risponde. Se non è quella delle copie di prova, avvisa: dal telefono il modulo non riuscirebbe a usare lo sportello.

Il giudizio: con venti accettate e poi «troppe» il limite è scattato dove doveva. Con ventuno, se le prime due sono state accettate tutte e due, le due buste consegnate insieme sono state contate per una: lo sportello legge il conto, aggiunge un arrivo e lo riscrive, e due richieste che leggono insieme scrivono lo stesso numero. Lo scarto è di una busta e lo strumento lo dichiara. Ogni altro numero è un conto che non torna. Le segnalazioni arrivate allo sportello nell'ora prima del giro contano anche loro: si scrivono nel foglio d'ordine (`gia_mandate`).

Che cosa non si prova sul servizio vero, perché a volumi moderati non si può: le 100 al giorno (ne passano venti l'ora: servirebbero più di cinque ore) e le 300 in attesa (tre giorni); restano alle prove automatiche. Il limite generale delle zone di Bunny, cento richieste al secondo per indirizzo, non si fa scattare: servirebbe una raffica, e le verifiche sul servizio si fanno a volumi moderati, non come un attacco simulato, per rispettare la politica d'uso del fornitore (letta il 10/12/2026). Di quel limite si guarda soltanto l'impostazione, sul pannello.

Come il controllo delle porte (`docs/porte-chiuse.md`), lo strumento contatta il servizio vero e quindi non è una prova automatica. Ha un lavoro suo, `.github/workflows/limite.yml`, **scritto e spento**, che parte soltanto se:

1. la variabile `PROVA_LIMITE` di GitHub vale `si`;
2. un invio cambia il foglio d'ordine, `strumenti/limite-ordine.json`, sul ramo che il foglio nomina e con un numero maggiore di zero;
3. il ramo non è main.

Dopo un giro lo sportello rifiuta per un'ora anche le segnalazioni delle persone: dal lancio lo strumento non si usa più e la variabile si cancella. La logica dello strumento la prova `prove/prova-limite.js`, senza rete, davanti allo sportello montato con un magazzino e un orologio finti: il giro buono, dieci scarti messi apposta, il foglio d'ordine, il lavoro spento.

## La lettura nella redazione (T-052)

Strumenti della redazione → «Segnalazioni». L'app chiede le buste con il pacchetto firmato, le apre sul dispositivo e le mostra; le segnalazioni aperte vivono soltanto nella pagina. Ogni segnalazione mostra evento, motivo, risposta sul nome, buona fede, descrizione e recapito; con «Il mio», la scadenza delle 48 ore dall'arrivo.

Per il registro la Redazione scrive il codice S (la numerazione è una sola anche per le segnalazioni arrivate per posta, dalla casella o dagli avvisi del fornitore), il codice P dell'anagrafica (solo se c'è un recapito), sceglie «Chi segnala» e scrive la descrizione per il registro (una sintesi senza dati di altre persone). Poi:

- «Copia la riga del registro delle segnalazioni»: 30 colonne, nell'ordine del cap. 25 tra le colonne comuni del § 18.4 (codice, data di registrazione, funzione che annota … rettifiche, note), separate da tabulazioni, pronte da incollare nel foglio «Segnalazioni»; canale «Modulo con lo sportello»; nessun recapito;
- con «Il mio», anche «Copia la riga del registro delle richieste» (25 colonne del cap. 26: codice R, richiedente P, «Sé stesso», «Cancellazione (art. 17)», evento, scadenza delle 48 ore e di un mese) e «Togli questo nome ovunque», che si apre con la richiesta nuova già pronta (ora di arrivo e codice R) e annota la richiesta nel registro delle richieste di rimozione delle Misure;
- «Copia il recapito», per l'anagrafica e per la conferma dalla casella per gli utenti: il recapito non entra mai nei registri (§ 18.5);
- «Presa in carico», con due tocchi: la segnalazione esce dallo sportello e si conta nelle Misure, nel giorno dell'arrivo.

## Un file riservato che non si legge

Con l'elenco delle chiavi ammesse rovinato lo sportello delle segnalazioni risponde «illeggibile» con il nome del file, alla porta aperta e a quella firmata (prima rispondeva «chiuso», come se le chiavi non fossero mai state consegnate: controllo del 30/11/2026, difetto C-4). L'app pubblica, che riceve un rifiuto, propone la posta come per ogni altro rifiuto. I file di servizio che durano poco (istanti di arrivo dell'ultimo giorno, compiti già usati, numeri dei pacchetti già ricevuti, tentativi errati), rovinati, ripartono da vuoti: lo sportello resta aperto e per quel giorno il limite si conta da capo. Una busta depositata che non si legge più non ferma la lettura delle altre.

## Che cosa resta da fare fuori dal codice

- L'eccezione motivata al principio 3 del § 2.5 nel registro delle decisioni, con l'armonizzazione del principio 3 con il § 4.2, prima che il modulo vada al pubblico (sezione 8 del piano).
- I testi pubblicati: informativa (sezione 6, la segnalazione arriva chiusa a uno sportello su Bunny), condizioni d'uso (sezione 6), note legali (sezione 2), con T-055 e T-080.
- La casella per gli utenti vera (T-076), al posto del segnaposto.
