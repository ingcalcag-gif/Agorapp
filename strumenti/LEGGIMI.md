# Strumenti

Strumenti per preparare i dati dell'archivio (voce T-021 del piano di adeguamento), montare gli sportelli e consegnare l'app su Bunny. Non vanno nell'app; il formato dei file è descritto in `docs/formato-eventi.md`.

| File | Che cosa fa |
| --- | --- |
| `genera-archivio-prova.mjs` | Scrive l'archivio di prova in `prova/archivio/` (indice e quadranti) dagli eventi inventati di `archivio-prova.json`. Uso: `node strumenti/genera-archivio-prova.mjs [--da=AAAA-MM-GG]`; i giorni degli eventi contano da quella data (senza `--da`: oggi). Non ha bisogno di pacchetti. |
| `archivio-prova.json` | Gli eventi inventati: 14 a Torino e 6 a Milano; nomi, enti, sale, vie e collegamenti inventati, città e quartieri veri (come per la Demo, QB-9). Approvati da Lorenzo il 20/11/2026: un testo nuovo si propone prima. |
| `genera-icone.mjs` | Disegna l'icona provvisoria dell'app (T-028) in tre misure, in `sorgenti/icone/`: un quadrato del verde dell'app con un anello chiaro, senza marchio. Uso: `node strumenti/genera-icone.mjs`. Nessuna libreria esterna |
| `genera-regioni.mjs` | Scrive `sorgenti/dati/regioni.json`: i confini semplificati delle venti regioni, con un punto interno per ciascuna, da Natural Earth 5.1.2 (pubblico dominio), scaricato da GitHub. Uso: `npm ci` in `strumenti/`, poi `node genera-regioni.mjs`. Serve `mapshaper` (MPL 2.0), solo qui. |
| `controlla-porte.mjs` | Controlla dall'esterno, senza chiavi, che le porte chiuse siano chiuse (T-067, `docs/porte-chiuse.md`). Senza opzioni stampa i controlli e non contatta nessuno; con `--davvero` li fa sul servizio vero. Non è una prova automatica: parte soltanto su ordine e prima del lancio |
| `porte-ordine.json` | Il foglio d'ordine del lavoro «Porte» (`.github/workflows/porte.yml`, spento). Numero 0: nessun ordine |
| `monta-sportello.mjs` | Monta per Bunny, in un file solo ciascuno, i tre sportelli (pubblicazione, segnalazioni, archivio); si usa con l'allacciamento (T-065). `node strumenti/monta-sportello.mjs --scrivi` scrive i tre file in `sportelli/montati/`, pronti da incollare negli script di Bunny, con il nome del servizio, lo sportello e la versione nella testata. Gli altri usi nelle prime righe del file. |
| `intestazioni.mjs` | Stampa le intestazioni di sicurezza delle due app con gli indirizzi veri della configurazione al loro posto (modello: `sorgenti/intestazioni.json`), per copiarle nelle regole delle zone di Bunny (T-075). Uso: `node strumenti/intestazioni.mjs [pubblica|redazione]`. Stampa soltanto. |
| `consegna-bunny.mjs` | La consegna del fattorino dell'app (T-061, T-065): porta una cartella montata in uno spazio di archiviazione di Bunny con la password di quello spazio soltanto, controlla il contrassegno dello spazio e toglie i file che non sono più nel montaggio, solo nel proprio recinto. Lo lancia `.github/workflows/pubblica.yml`; la password arriva dal cassetto segreto di GitHub. Descrizione in `docs/montaggio.md`. Non ha bisogno di pacchetti. |

L'archivio di prova dura circa sei settimane dalla data con cui è stato generato: poi gli eventi sono passati e la mappa torna vuota. Si rigenera con lo strumento; la prova `prove/quadranti.js` controlla che i file nel repository siano esattamente quelli che lo strumento produce per la data scritta nell'indice, e avvisa quando l'archivio sta per finire.

Nessun evento reale passa da qui: gli eventi veri si pubblicano dall'app della redazione allacciata a Bunny (libro mastro § 2.6; piano, T-036 e T-081).
