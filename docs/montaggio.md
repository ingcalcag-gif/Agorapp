# Montaggio sicuro e fattorino

Voci T-060 e T-061 del piano di adeguamento (blocco 17). Libro mastro: § 2.4, «Il codice» (codice dell'app sotto controllo, pubblicazione da un processo automatico che parte dalla versione approvata, chiave di caricamento nello spazio riservato della piattaforma del codice); § 3.11 (sicurezza del trattamento); § 6.6, regola 3 (avvisi di licenza); § 2.6.

## Compattazione (T-060)

`npm run build` monta le due app e compatta `app.js`, `moduli.js` e `sezioni.js` con terser 5.51.4 (versione fissata in `sorgenti/package.json`; prima volta: `npm ci` in `sorgenti/`). La compattazione toglie commenti e spazi e accorcia i nomi interni alle funzioni; i nomi globali restano, perché i file dell'app si parlano attraverso quelli; restano anche i commenti di licenza (`/*!`, `@license`, `@preserve`). `app.css` perde commenti, spazi in testa e righe vuote. `sw.js` resta leggibile (17 KB): le sue prime righe dicono versione e copia e servono a capire un aggiornamento. Le librerie di terzi in `lib/` arrivano già compattate dai loro autori, con i loro avvisi, e non si toccano.

Effetto (27/11/2026): `app.js` dell'app pubblica da 238 a 168 KB, dell'app della redazione da 752 a 552 KB.

Per cercare un errore: `node sorgenti/build.js --leggibile` monta senza compattare (le prove vogliono le uscite compattate: prima di inviare si rimonta con `npm run build`). Le prove che cercano nomi del codice usano la forma leggibile, che il montaggio produce dagli stessi sorgenti (`uscita(cfg, app, { leggibile: true })`).

## Controllo finale (T-060)

Prima di scrivere le uscite, `sorgenti/controllo-uscita.js` (`controlloFinale`) ferma il montaggio se un file di testo dell'app contiene:

- un indirizzo esterno che `sorgenti/config.js` non ammette (`indirizzi` e `collegamenti`; nella pagina delle licenze contano solo i collegamenti; fanno eccezione i nomi di formato dei file Excel nel modulo della redazione);
- una chiave privata (anche nella forma JWK), un gettone di un servizio noto o una chiave di caricamento di Bunny.

Non si controllano le librerie di terzi in `lib/` (impronte fisse, `prove/componenti.js`) né i testi delle licenze. Le stesse regole, più ampie, le applicano le prove sui sorgenti (`prove/indirizzi.js`, `prove/chiavi.js`).

## Intestazioni di sicurezza (T-060)

Modello in `sorgenti/intestazioni.json`, una voce per app; i segnaposto `{indirizzi.<nome>}` prendono l'origine dalla configurazione (vuoto = tolto), il dominio dell'app è `'self'`. Si attivano sulla zona di Bunny con T-075 (regole della zona o script del bordo).

Dal 16/12/2026 l'app della redazione non passa più da una zona con le sue regole: la consegna il portiere (`docs/accesso-redazione.md`), che mette le intestazioni del modello su ogni risposta. Le prende dallo stesso modello quando si monta il file dello script (`node strumenti/monta-sportello.mjs --scrivi`): chi cambia il modello rimonta anche quello, e `prove/portiere.js` controlla che siano le stesse.

Dall'11/12/2026 la configurazione porta i nomi veri del dominio (T-064, T-074), quindi il modello si riempie con quelli: l'app pubblica può connettersi a sé stessa, a Photon, a `eventi.particity.it`, a `mappa.particity.it` e a `sportello-segnalazioni.particity.it`; l'app della redazione anche a `sportello-eventi.particity.it` e a `sportello-archivio.particity.it`, che l'app pubblica non nomina. `node strumenti/intestazioni.mjs` stampa le intestazioni delle due app con i nomi già al loro posto, da copiare nelle regole delle zone. Poiché il dominio dell'app è `'self'`, lo stesso modello vale per l'app sul suo nome e per le copie di prova dei rami su `prove.particity.it`.

| Intestazione | Valore | Perché |
| --- | --- | --- |
| Content-Security-Policy | `default-src 'none'`; script, stili, caratteri, manifest solo dallo stesso indirizzo; immagini anche `data:` e `blob:`; lavoratori dallo stesso indirizzo e da `blob:` (la mappa); connessioni allo stesso indirizzo, a Photon e agli indirizzi Bunny della configurazione (per la redazione anche sportelli e archivio); nessuna cornice, nessun oggetto, `base-uri` e `form-action` chiusi; `upgrade-insecure-requests` | Elenco chiuso delle fonti; nessun codice scritto nella pagina (niente `'unsafe-inline'` per gli script, niente `'unsafe-eval'`); gli stili scritti negli attributi sono ammessi (`style-src-attr`), perché l'app li usa per i colori degli strati |
| Strict-Transport-Security | `max-age=31536000; includeSubDomains` | Connessione cifrata obbligatoria |
| Referrer-Policy | `no-referrer` | Nessun invio della pagina di provenienza |
| X-Content-Type-Options, X-Frame-Options, Cross-Origin-Opener-Policy | `nosniff`, `DENY`, `same-origin` | Nessuna lettura del tipo, nessuna cornice, finestra separata |
| Permissions-Policy | posizione solo dallo stesso indirizzo (QB-4); fotocamera, microfono, pagamenti e gli altri permessi negati | Permessi del browser limitati |
| tdm-reservation (pubblica) | `1` | Riserva dell'estrazione nell'intestazione (T-056) |
| X-Robots-Tag (redazione) | `noindex, nofollow` | L'app della redazione non si indicizza |

Il service worker è ammesso dallo stesso indirizzo (`script-src 'self'`). Una pagina che il telefono riapre dalla copia dell'app non passa dal server, e quindi non riceverebbe le intestazioni che il server aggiunge: per questo il montaggio scrive le intestazioni del modello anche dentro `sw.js`, e il service worker le mette su ogni file che consegna dalla copia (pagina dell'app, pagine dei testi, licenze). Su Bunny il modello va attivato lo stesso (T-075): vale per la prima apertura e per tutto ciò che non passa dalla copia. Chi cambia il modello rimonta: le due sedi restano uguali, e `prove/senza-rete.js` lo controlla (controllo del 30/11/2026, difetto C-1: prima di questa correzione, dalla seconda apertura la pagina arrivava senza nessuna intestazione di sicurezza). La prova nel browser `prove/browser/intestazioni.js` serve le due app compattate con queste intestazioni (tolta solo `upgrade-insecure-requests`, perché il server di prova è http) e usa le schermate principali, il PDF del calendario e gli strumenti della redazione: nessuna violazione.

## Il fattorino (T-061, T-065)

`.github/workflows/pubblica.yml`, **scritto e spento**. A ogni invio: `npm ci` in `sorgenti/`, `npm run build` (montaggio, controllo finale, prove senza browser), controllo che `dist/` sia quello che i sorgenti producono. Poi, soltanto se la variabile `PUBBLICA_SU_BUNNY` vale `si` (dopo T-065):

- su `main` porta `dist/pubblica/` nello spazio dell'app pubblica e `dist/redazione/` nello spazio dell'app della redazione;
- su ogni altro ramo le porta nello spazio delle prove, in `prove/<ramo>/pubblica/` e `prove/<ramo>/redazione/`, al posto di githack.

### Un segreto per spazio

Su Bunny ogni spazio di archiviazione ha la propria password, e chi ha la password di uno spazio può scrivere e togliere qualunque file di quello spazio. Per questo gli spazi sono sei, separati (decisione del 03/12/2026; controllo del 30/11/2026, difetto C-2), e il fattorino dell'app ne conosce tre:

| Spazio | Segreto di GitHub | Variabile di GitHub (nome dello spazio) | Chi lo scrive |
| --- | --- | --- | --- |
| App pubblica | `BUNNY_CHIAVE_PUBBLICA` | `BUNNY_SPAZIO_PUBBLICA` | Il fattorino dell'app, solo da `main` |
| App della redazione | `BUNNY_CHIAVE_REDAZIONE` | `BUNNY_SPAZIO_REDAZIONE` | Il fattorino dell'app, solo da `main` |
| Prove dei rami | `BUNNY_CHIAVE_PROVE` | `BUNNY_SPAZIO_PROVE` | Il fattorino dell'app, da ogni altro ramo |
| Mappa | `BUNNY_CHIAVE_MAPPA` | `BUNNY_SPAZIO_MAPPA` | Il fattorino della mappa (`mappa.yml`), con il contrassegno «mappa» (`mappa/LEGGIMI.md`) |
| Eventi | nessuno su GitHub | nessuna | Solo lo sportello di pubblicazione, con la firma della Redazione |
| Archivio riservato | nessuno su GitHub | nessuna | Solo gli sportelli |

La variabile `BUNNY_SERVER_SPAZIO` dice il server dell'archiviazione ed è comune ai due fattorini: la consegna accetta soltanto i due server dell'Unione europea (`storage.bunnycdn.com`, Francoforte; `se.storage.bunnycdn.com`, Stoccolma). Nel lavoro ogni passo riceve una sola password, quella del proprio spazio; il passo «Acceso?» non ne riceve nessuna. Con il fattorino acceso, una password o una variabile mancante ferma il lavoro con un messaggio che dice quale manca (prima del 10/12/2026 lo lasciava spento in silenzio).

### La consegna, il contrassegno e la pulizia

Caricamenti e cancellazioni li fa un solo strumento, `strumenti/consegna-bunny.mjs`, lanciato una volta per ogni cartella. La password gli arriva dalla variabile d'ambiente `BUNNY_CHIAVE` e non compare mai nei messaggi. Nell'ordine:

1. **Contrassegno.** Alla radice di ogni spazio del fattorino sta il file `spazio.json`, che dice di chi è lo spazio (`pubblica`, `redazione` o `prove`). In uno spazio vuoto lo scrive la consegna stessa. In uno spazio che ha già dei file e non ha il contrassegno, o ne ha un altro, la consegna si ferma senza scrivere e senza togliere nulla. Esempio: se nel cassetto di GitHub finisse per errore la password dello spazio degli eventi al posto di quella dell'app pubblica, il fattorino troverebbe uno spazio con dei file e senza contrassegno, e si fermerebbe prima di toccarlo. Il primo caricamento vuole quindi uno spazio vuoto: un eventuale file di prova si toglie prima dal pannello.
2. **Elenco.** Legge l'elenco dei file che lo spazio contiene nel proprio recinto. Se l'elenco non si legge, non carica e non toglie.
3. **Caricamento.** Prima i file con il numero di versione nell'indirizzo (`?v=…`), per ultimi `index.html`, `sw.js`, `avvisi.json` ed `emergenza.json`, che vanno serviti con scadenza breve dalle regole della zona (T-075; da verificare che la cache della zona distingua l'indirizzo con `?v=`, opzione «Query String Vary»). I file già uguali (stessa impronta SHA-256) non si ricaricano.
4. **Pulizia** (difetto C-10). Toglie i file che non sono più nel montaggio, e le cartelle rimaste vuote, soltanto dentro il proprio recinto: tutto lo spazio per le due app; per le prove la sola cartella `prove/<ramo>/<app>/`. Non toglie mai il contrassegno, la radice dello spazio, né le cartelle degli altri rami.

**Tempo massimo** (11/12/2026). Ogni richiesta all'archiviazione, risposta compresa, ha al più un minuto (`TEMPO_MASSIMO`). Una richiesta rimasta senza risposta si interrompe e si ritenta come un inciampo della rete, fino a tre volte in tutto; poi la consegna si ferma e il messaggio dice quale richiesta non ha avuto risposta («nessuna risposta entro 60 secondi»). Senza, una connessione rimasta appesa terrebbe fermo il lavoro fino al suo limite di venti minuti, senza dire dove.

Che cosa la pulizia non fa. La cartella di prova di un ramo cancellato resta nello spazio delle prove finché non la si toglie dal pannello. Un file tolto dallo spazio può restare nella cache della zona di consegna fino alla sua scadenza: il fattorino non svuota la cache, perché servirebbe la chiave dell'account, che non ha.

Il ripristino («Run workflow» con `versione` = un commit di `main` già pubblicato) rimonta quella versione, la ricarica e toglie ciò che in quella versione non c'era. Lanciato da main controlla prima che il commit chiesto appartenga alla storia di main: un commit di un altro ramo, mai approvato, non si pubblica sul sito vero (libro mastro, § 2.4; controllo del 30/11/2026, difetto C-6).

Se qualcosa va storto GitHub scrive a chi ha fatto l'invio o lanciato il lavoro; il Responsabile infrastruttura riceve gli avvisi dei lavori non riusciti impostandolo nel suo profilo GitHub.

Finché è spento il lavoro si ferma prima del caricamento e lo scrive («Fattorino spento»). Netlify non è toccato: pubblica ancora `main` da `dist/pubblica/` (T-079 lo chiude).

### Strumenti di GitHub fissati per impronta

I lavori di GitHub Actions usano quattro strumenti di GitHub (difetto C-10 del controllo del 30/11/2026). Ognuno è fissato all'impronta intera del commit, con la versione in commento: un'etichetta come `@v4` si può spostare su codice diverso senza che il repository cambi, un'impronta no. Tutti e quattro girano su Node 24 (le versioni `@v4` giravano su Node 20, deprecato).

| Strumento | Versione (data del commit) | Impronta | Dove |
| --- | --- | --- | --- |
| `actions/checkout` | v7.0.1 (17/07/2026) | `3d3c42e5aac5ba805825da76410c181273ba90b1` | tutti i lavori |
| `actions/setup-node` | v7.2.0 (01/12/2026) | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` | tutti i lavori |
| `actions/setup-go` | v7.1.0 (16/11/2026) | `d8cbb8045d7f43706b9177cceb36c1f91a6644d5` | `mappa.yml` |
| `actions/upload-artifact` | v7.0.2 (07/10/2026) | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` | `mappa.yml` |

Impronte lette alla fonte il 10/12/2026 (`git ls-remote --tags https://github.com/actions/<strumento>`). Dalla versione 5 `setup-node` può tenere da parte i pacchetti scaricati: qui è spento in modo esplicito (`package-manager-cache: false`), come prima. Per aggiornare uno strumento: si legge l'impronta nuova alla fonte, si cambia nei lavori e si aggiorna questa tabella; uno strumento nuovo va aggiunto anche all'elenco chiuso di `prove/fattorino.js`.

## Prove

- `prove/montaggio.js`: uscite compattate con gli avvisi di licenza, controllo finale (sei casi fermati), modello delle intestazioni, pagina senza codice scritto dentro, nomi e descrizioni dei lavori di GitHub Actions che GitHub sa leggere (senza apici niente «: » né « #»: il 27/11/2026 il nome di un passo di `prove.yml` con «compattare: T-060» ha fatto rifiutare il file intero, e il lavoro «Prove» non partiva).
- `prove/banco.js` e `prove/browser/banco.js`: gli indirizzi veri della configurazione e la regola del banco di prova (`sorgenti/LEGGIMI.md`); l'app pubblica non porta gli indirizzi della sola redazione; la politica dei contenuti di ogni app ammette soltanto indirizzi che la sua configurazione porta.
- `prove/fattorino.js`: ogni strumento di GitHub nei lavori è nell'elenco chiuso, fissato per impronta intera con la versione in commento, e con la stessa impronta ovunque; il fattorino è spento e ha tre segreti, uno per spazio, ciascuno in un passo solo (quelli delle due app soltanto da main, quello delle prove soltanto dagli altri rami), nessuno a livello del lavoro, e non conosce gli spazi di eventi, mappa e archivio; le prove non ricevono segreti; la consegna, con un'archiviazione finta che risponde come quella di Bunny: contrassegno, ordine dei caricamenti, nessun ricarico inutile, pulizia di file e cartelle, spazio di un altro lasciato intatto, cartelle degli altri rami intatte, password sbagliata, elenco illeggibile, tempo massimo per ogni richiesta (archiviazione che non risponde, risposta che non finisce, un solo inciampo), server fuori dall'Unione e recinti sbagliati rifiutati prima di ogni richiesta, password mai nei messaggi, nessuna cancellazione fuori dal recinto.
- `prove/mappa-carico.js`: il fattorino della mappa (`mappa.yml`, `mappa/strumenti/ordine.mjs`, `mappa/strumenti/carica-mappa.mjs`): foglio d'ordine, password in un passo solo, caricamento con il contrassegno «mappa», prova delle richieste a pezzi prima di cambiare l'indice (`mappa/LEGGIMI.md`).
- `prove/browser/intestazioni.js`: le due app compattate funzionano con le intestazioni del modello.
- `prove/senza-rete.js` e `prove/browser/senza-rete.js`: le intestazioni scritte in `sw.js` sono quelle del modello; la pagina dell'app, una pagina di testo e la pagina delle licenze consegnate dalla copia le portano, uno script scritto nella pagina resta bloccato e in tutta la prova senza rete nulla dell'app resta bloccato dalla politica dei contenuti.
- Tutte le altre prove nel browser girano sulle uscite compattate.
