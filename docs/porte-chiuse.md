# Le porte chiuse: che cosa si controlla dall'esterno

Voce T-067 del piano di adeguamento (Fase 2, giorno 6); libro mastro, §§ 2.4 e 3.11. Risponde a una domanda sola: chi non ha le chiavi resta davvero fuori?

## Chi controlla che cosa

| Che cosa chiede T-067 | Dove si controlla |
| --- | --- |
| Lo spazio riservato non si raggiunge dall'esterno | `strumenti/controlla-porte.mjs` sul servizio vero |
| L'app della redazione non esce senza il via libera; il vecchio indirizzo è chiuso | `strumenti/controlla-porte.mjs`, e Lorenzo dal telefono |
| Un comando senza firma, o firmato da una chiave sconosciuta, è rifiutato | `strumenti/controlla-porte.mjs` sul servizio vero |
| Un comando firmato da un dispositivo revocato, ripetuto o fuori tempo è rifiutato; dopo cinque firme sbagliate scatta il blocco | `prove/sportello.js`, `prove/segnalazioni.js`, `prove/archivio-registri.js`, `prove/portiere.js`, sullo stesso codice che gira su Bunny. Sul servizio vero servirebbe una chiave ammessa, che uno strumento non deve avere: il controllo della versione dice che su Bunny c'è proprio quel codice |
| Nessuna zona mostra l'elenco dei suoi file | `strumenti/controlla-porte.mjs` sul servizio vero |
| La chiave di caricamento del fattorino non apre lo spazio riservato | Dal pannello di Bunny: ogni spazio ha la sua password, e quella dello spazio delle prove è diversa da quella dello spazio riservato |

## Lo strumento

`node strumenti/controlla-porte.mjs` stampa l'elenco dei controlli **senza contattare nessuno**. Con `--davvero` li fa: una cinquantina di richieste, una alla volta. Non scrive e non cancella nulla, non prova password, non conosce chiavi. Il comando firmato che manda agli sportelli porta una chiave fatta in quel momento, che nessuno ha ammesso: lo sportello lo rifiuta prima di scrivere qualunque cosa.

Ogni riga ha un esito:

- `✓` la porta è come deve essere;
- `✗` una porta è aperta, o una protezione manca: la riga dice quale e che cosa si è visto;
- `!` avviso: qualcosa è diverso dal repository ma nessuna porta è aperta (per esempio, sul portiere delle prove c'è una versione precedente);
- `?` il controllo non si è potuto fare: non vale come riuscito.

I nomi scelti sul pannello di Bunny (zone, spazio riservato, nomi delle prove) stanno in cima allo strumento, in `NOMI`; gli indirizzi del servizio vengono da `sorgenti/config.js`, le versioni e le intestazioni attese dai sorgenti.

## Perché non è una prova automatica

Le prove automatiche non contattano mai i servizi veri (decisione dell'11/12/2026: nessun evento reale deve poter passare da GitHub). Questo strumento li contatta. Per questo sta fuori da `prove/esegui.js` e ha un lavoro suo, `.github/workflows/porte.yml`, **scritto e spento**. Parte soltanto se:

1. la variabile `CONTROLLA_PORTE` di GitHub vale `si`;
2. un invio cambia il foglio d'ordine, `strumenti/porte-ordine.json`, sul ramo che il foglio nomina e con un numero maggiore di zero;
3. il ramo non è main. Dal lancio su Bunny ci sono dati veri: la variabile si toglie.

Il lavoro non riceve nessun segreto. La logica dello strumento la prova `prove/porte-chiuse.js`, senza rete, davanti a una Bunny finta: con tutto a posto ogni controllo passa; con quattordici porte aperte apposta, una alla volta, lo strumento le trova tutte.

## Il primo giro vero (26/12/2026)

Fatto il 26/12/2026 alle 12:30 UTC sul servizio di prova, con solo dati inventati, da un ramo usa e getta che portava soltanto il foglio d'ordine: **51 controlli a posto, nessuna porta aperta, 1 avviso, nessun controllo non fatto, su 52**.

- L'avviso era previsto: sul portiere di prova c'è la versione `4af6555eb8e1`, nel repository la `4784d883cce0`, che entra al lancio.
- Confermati da fuori: i tre sportelli con le versioni del repository, su nodi dell'Unione europea; lo sportello degli eventi e quello dell'archivio rispondono soltanto all'app dietro il portiere; il vecchio indirizzo dell'app della redazione è chiuso, anche sul nome `b-cdn.net` della zona; lo spazio riservato non si raggiunge e non ha una zona di consegna; nessuna zona mostra l'elenco dei suoi file; l'app pubblica di prova arriva con le sue intestazioni e non dalla memoria della zona.
- Le tre risposte che dipendevano da come risponde la zona vera sono quelle attese: una richiesta fermata da una regola «Block Request» riceve 403; la zona dice con l'intestazione `cdn-cache` se ha risposto dalla memoria; un nome `b-cdn.net` che nessuno usa non risponde.

## Quando si rifà

- Al cancello del lancio, sugli indirizzi veri (app pubblica e app della redazione con il portiere vero), prima dei primi eventi veri. Poi la variabile `CONTROLLA_PORTE` si cancella: dal lancio lo strumento non si usa più.
- Dopo il lancio: resta da decidere, nella revisione del libro mastro (§ 3.11), se riguardare le stesse porte a mano, dal telefono, a ogni cambio di zone, sportelli o portiere e a ogni riesame.
