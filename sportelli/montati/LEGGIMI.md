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
{"esito":"rifiutato","motivo":"forma","sportello":"pubblicazione","versione":"…"}
```

«rifiutato» e «forma» sono la risposta giusta: dal browser non arriva un pacchetto firmato. Se la versione è quella della prima riga del file, su Bunny c'è il file del repository.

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
{"esito":"rifiutato","motivo":"configurazione","manca":["CHIAVE_SPAZIO_RISERVATO"]}
```

Dice soltanto i nomi, mai i valori. `SERVER_SPAZIO` compare tra ciò che manca quando non è uno dei due server dell'Unione europea (`storage.bunnycdn.com`, `se.storage.bunnycdn.com`): la password di uno spazio non parte verso nessun altro nome.

## Da fare con l'allacciamento

I nomi esatti delle funzioni di Bunny (come lo script riceve le richieste e legge variabili e segreti) si verificano sulla documentazione corrente il giorno dell'allacciamento: se cambiano, si cambiano gli involucri `sportelli/bunny-*.js` e si rimonta, e la versione cambia.
