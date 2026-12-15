# Sportelli montati, pronti da incollare su Bunny

Qui stanno i tre sportelli in un file ciascuno, come vanno incollati negli script di Bunny (Edge Scripting, script «standalone») con l'allacciamento (voce T-065 del piano di adeguamento; piano della Fase 2, giorno 4). Il nome di ogni file è il nome dello script e del suo indirizzo.

| File | Sportello | Indirizzo (da `sorgenti/config.js`) | Chi lo chiama |
| --- | --- | --- | --- |
| `sportello-eventi.js` | Pubblicazione degli eventi | `https://sportello-eventi.particity.it` | Solo l'app della redazione |
| `sportello-segnalazioni.js` | Segnalazioni | `https://sportello-segnalazioni.particity.it` | L'app pubblica (modulo «Segnala») e l'app della redazione |
| `sportello-archivio.js` | Archivio dei registri | `https://sportello-archivio.particity.it` | Solo l'app della redazione |

## Regole

- **Non si modificano a mano.** Li scrive `node strumenti/monta-sportello.mjs --scrivi` dai sorgenti (`sportelli/bunny-*.js`, la logica in `sportelli/` e i moduli comuni di `sorgenti/moduli/`). Si cambiano i sorgenti e si rimonta; la prova `prove/sportelli-montati.js` fallisce se un file non è quello che i sorgenti producono.
- **Nessun segreto dentro.** Password e nomi degli spazi stanno nelle variabili e nei segreti di ogni script, sul pannello di Bunny. La prova controlla che nei file non ci sia nulla con la forma di una chiave o di una password.
- **Si incollano interi**, dalla prima all'ultima riga, al posto di tutto ciò che lo script contiene.
- **Nelle uscite dell'app non entrano**: il fattorino dell'app non li conosce.

## La versione

La prima riga di ogni file dice il nome del servizio, lo sportello e la **versione**: dodici cifre, l'impronta del contenuto. Lo sportello pubblicato la ripete a chi apre il suo indirizzo dal browser, con una risposta di questa forma:

```
{"esito":"rifiutato","motivo":"forma","sportello":"pubblicazione","versione":"…","nodo":{"sigla":"DE","stato":"DE","unione":true},"entrata":"DE"}
```

«rifiutato» e «forma» sono la risposta giusta: dal browser non arriva un pacchetto firmato. Se la versione è quella della prima riga del file, su Bunny c'è il file del repository.

## Dove gira lo sportello

Lo sportello lavora soltanto su un nodo di Bunny che sta in uno Stato dell'Unione europea (dal 13/12/2026). Il luogo lo dice Bunny allo script, con il modulo `bunny.net:functions`: `nodo.sigla` è la sigla del nodo che fa girare lo script, `nodo.stato` il suo Stato (due lettere), `nodo.unione` dice se è uno Stato dell'Unione. `entrata` è la sigla del nodo che ha ricevuto la richiesta: può essere un altro, perché non tutti i nodi di Bunny fanno girare gli script.

- Con `"unione":true` lo sportello lavora.
- Con `"unione":false`, cioè fuori dall'Unione oppure quando Bunny non dice il luogo (`"stato":null`), lo sportello rifiuta ogni consegna, non tocca l'archiviazione e risponde:

```
{"esito":"rifiutato","motivo":"luogo","nodo":{"sigla":"ASB","stato":"US","unione":false},"entrata":"ASB"}
```

È la cintura. Le bretelle sono il filtro «European Union (EU) only» nella zona di consegna dello script (Pricing & routing), che fa arrivare le richieste soltanto ai nodi dell'Unione: va acceso su ognuna delle tre zone. Le sigle dei nodi che fanno girare gli script sono nella pagina «Edge Scripting Regions» della documentazione di Bunny.

## Variabili e segreti di ogni script

I nomi sono quelli del fattorino: «spazio» è lo spazio di archiviazione di Bunny. Fino all'11/12/2026 si chiamavano `ZONA_…` e `STORAGE_HOST`.

| Nome | Tipo | Valore | Eventi | Segnalazioni | Archivio |
| --- | --- | --- | --- | --- | --- |
| `SPAZIO_EVENTI` | variabile | Il nome dello spazio degli eventi | sì | | |
| `CHIAVE_SPAZIO_EVENTI` | segreto | La password dello spazio degli eventi | sì | | |
| `SPAZIO_RISERVATO` | variabile | Il nome dello spazio riservato | sì | sì | sì |
| `CHIAVE_SPAZIO_RISERVATO` | segreto | La password dello spazio riservato | sì | sì | sì |
| `ORIGINE_REDAZIONE` | variabile | L'indirizzo da cui si apre l'app della redazione, senza barra finale | sì | sì | sì |
| `ORIGINE_APP` | variabile | L'indirizzo da cui si apre l'app pubblica, senza barra finale | | sì | |
| `SERVER_SPAZIO` | variabile, facoltativa | Il server dell'archiviazione; senza, Francoforte (`storage.bunnycdn.com`) | | | |

Fino al lancio le due app si aprono soltanto dalle copie di prova, quindi `ORIGINE_REDAZIONE` e `ORIGINE_APP` valgono `https://prove.particity.it`; dal lancio `https://redazione.particity.it` e `https://particity.it`.

Se manca una variabile o un segreto, lo sportello non tocca l'archiviazione e risponde, anche a chi apre il suo indirizzo dal browser:

```
{"esito":"rifiutato","motivo":"configurazione","manca":["CHIAVE_SPAZIO_RISERVATO"],"nodo":{"sigla":"DE","stato":"DE","unione":true},"entrata":"DE"}
```

Anche questa risposta dice il nodo: così, appena incollato il file e prima di consegnare allo script le password, si controlla dal browser che giri su un nodo dell'Unione europea.

Dice soltanto i nomi, mai i valori. `SERVER_SPAZIO` compare tra ciò che manca quando non è uno dei due server dell'Unione europea (`storage.bunnycdn.com`, `se.storage.bunnycdn.com`): la password di uno spazio non parte verso nessun altro nome.

## Il file delle chiavi ammesse

Uno sportello appena allacciato non accetta nessuno: a ogni pacchetto firmato risponde «sconosciuto». Accetta i dispositivi scritti in `chiavi.json`, un file che sta nello spazio riservato, fuori da ogni cartella, e che i tre sportelli leggono. Lo prepara l'app della redazione (Strumenti della redazione → Chiavi → «Prepara chiavi.json») e lo carica il Responsabile infrastruttura dal pannello di Bunny, nello spazio riservato, con quel nome esatto. Contiene soltanto parti pubbliche. Descrizione: `docs/chiavi-redazione.md`, «Il file per gli sportelli».

La risposta «sconosciuto» è anche una buona notizia: vuol dire che lo sportello è entrato nello spazio riservato con la sua password e non ha trovato il dispositivo. Con la password sbagliata la risposta sarebbe «guasto».

## Verificato e da verificare

Verificato sulla documentazione di Bunny letta il 13/12/2026: lo script riceve le richieste con `BunnySDK.net.http.serve`, legge variabili e segreti con `process.env`, sa dove gira con `bunny.net:functions`. Limiti di uno script: 10 MB di codice, 500 ms per partire, 30 secondi di calcolo e 128 MB di memoria per richiesta, al più 50 richieste verso l'esterno per ogni richiesta ricevuta e 10 insieme, 128 variabili di 2 KB al più. La documentazione non dà un limite per la dimensione di una richiesta.

Da verificare sul servizio vero: che il filtro «European Union (EU) only» si possa accendere sulla zona di uno script; il tetto delle 50 richieste con una pubblicazione di molti eventi e con la copia di sicurezza; la dimensione massima di una richiesta (archivio dei registri).
