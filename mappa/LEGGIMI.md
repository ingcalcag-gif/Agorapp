# La mappa

La mappa di Particity è un file proprio, costruito con Protomaps dai dati di OpenStreetMap (libro mastro, § 2.4, «La mappa»; piano di adeguamento, blocco 3). Il telefono ne legge i soli tasselli che servono e li disegna con MapLibre, senza contattare altri servizi di mappe.

## Che cosa sta dove

| Parte | Dove sta nel repository | Dove la prende il telefono |
| --- | --- | --- |
| Stili «tinta carta», chiaro e scuro | `sorgenti/vendor/protomaps-basemaps-5.7.2/`, generati da `strumenti/genera-stili.mjs` | Con l'app, in `lib/` |
| Icone degli oggetti della mappa | `sorgenti/vendor/protomaps-icone-v4/` | Con l'app, in `lib/` |
| Glifi di DM Sans per le scritte | `sorgenti/vendor/caratteri-mappa/dm-sans-v17/`, generati da `strumenti/genera-caratteri.mjs` | Con l'app, in `lib/` |
| Lettore del file unico (PMTiles) | `sorgenti/vendor/pmtiles-4.5.0/` | Con l'app, in `lib/` |
| Strato delle correzioni e delle aggiunte | `correzioni.geojson` (T-018) | Con l'app |
| File della mappa e indice `mappa.json` | Solo la prova di Torino, in `prova/` | All'indirizzo `indirizzi.mappa` della configurazione (Bunny, `https://mappa.particity.it`, T-065); sul banco di prova, cioè con l'app aperta dal repository (githack, prove automatiche), si usa sempre `prova/` (`sorgenti/moduli/banco.js`) |

## L'indice `mappa.json`

Accanto al file della mappa sta un piccolo file che dice all'app quale mappa usare (T-019): `versione`, `file` (il file unico `.pmtiles`), `tasselli` (la cartella di riserva con i tasselli separati), `zoom_max`, `riquadro` (ovest, sud, est, nord) e `dati` (provenienza e licenza). L'app legge il file unico a pezzi; se il server non lo consente, passa da sé alla cartella di tasselli.

## La mappa sul telefono

Dal blocco 7 (T-029) ogni tassello disegnato si conserva sul telefono, fino a 50 MB, con accanto la copia di `mappa.json`: così la mappa delle zone già guardate si vede anche senza rete. I tasselli passano dal protocollo «agrmappa» dell'app, che guarda prima sul telefono e poi scarica, dal file unico o dalla cartella. Quando `versione` cambia in `mappa.json`, i tasselli della versione di prima si cancellano. Dettagli in `docs/senza-rete.md`.

## La prova di Torino

`prova/torino.pmtiles` e `prova/torino/` vengono dalla mappa del mondo di Protomaps del 12/10/2026, ritagliata su Torino (ramo `mappa-protomaps`): 22 MB, 1.513 tasselli, zoom da 0 a 15. Servono solo alle prove sul telefono (githack) e alle prove automatiche. githack non garantisce le richieste a pezzi: di solito l'app passa alla cartella di tasselli.

## Le categorie visibili e i numeri civici

Per ora sulla mappa si vedono tutte le categorie di oggetti dei dati, attività commerciali comprese, ciascuna dal suo zoom minimo (decisione di Lorenzo del 20/11/2026: da sfoltire prima della pubblicazione). Le categorie senza icona tra quelle di Protomaps si vedono con il solo nome. Perché i nomi dei negozi non coprano quelli delle vie, nello stile gli oggetti stanno sotto i nomi delle vie: le vie hanno la precedenza, gli oggetti riempiono lo spazio che resta. L'elenco definitivo è «decisione aperta» della Direzione (§ 2.4): per sfoltire si scrive l'elenco in `OGGETTI_VISIBILI` (`strumenti/genera-stili.mjs`, dove resta annotato l'elenco in uso fino al 20/11/2026, senza attività commerciali), si rigenera, si aggiornano le impronte in `sorgenti/vendor/elenco.js` e si rimonta; con un elenco, ogni categoria nuova che comparisse nei dati resta nascosta. I numeri civici sono spenti nello stile e l'app li accende solo mentre si sceglie un punto sulla mappa (decisione di Lorenzo del 19/11/2026). I nomi sono quelli locali di OpenStreetMap.

## Lo strato delle correzioni e delle aggiunte

I dati di OpenStreetMap non si modificano nel file della mappa (libro mastro, § 6.6): correzioni e aggiunte stanno in `correzioni.geojson` (T-018), una raccolta GeoJSON che viaggia con l'app e che oggi è vuota. Ogni voce è una `Feature` con queste proprietà:

| Proprietà | Valori |
| --- | --- |
| `correzione` | `nascondi` (un oggetto sbagliato della mappa non si disegna) oppure `aggiunta` (un punto con il nome, disegnato sopra la mappa in corsivo) |
| `livello` | Solo per `nascondi`: il livello del file della mappa (`earth`, `landcover`, `landuse`, `water`, `roads`, `transit`, `buildings`, `pois`, `places`, `boundaries`) |
| `id_mappa` | Solo per `nascondi`: il numero dell'oggetto nel file della mappa (ricavato da OpenStreetMap e stabile tra le ricostruzioni); la geometria può essere `null` |
| `nome` | Solo per `aggiunta`: il nome da scrivere; la geometria è un punto (`Point`, longitudine e latitudine) |
| `data`, `motivo` | Sempre: quando e perché (AAAA-MM-GG; una frase) |

Il montaggio rifiuta un file con voci incomplete. Quando c'è almeno una voce, l'avviso di provenienza aggiunge «correzioni di» con il nome del servizio, preso dalla configurazione: i contenuti del servizio restano distinti da quelli di OpenStreetMap. Lo strato contiene solo dati propri, creati senza estrarli da OpenStreetMap; se un giorno si copiassero dati da OpenStreetMap, varrebbe la licenza ODbL (§ 6.6, «da verificare»). La prova `prove/browser/mappa.js` lo controlla con correzioni inventate.

## Rigenerare stili e glifi

Dalla cartella `strumenti/`: `npm ci`, poi `node genera-stili.mjs`; per i glifi serve anche fontTools (`pip install fonttools==4.67.0 brotli`), poi `node genera-caratteri.mjs`. La rigenerazione dà file identici; se un file cambia, la prova dei componenti lo segnala finché non si aggiorna la sua impronta. Licenze: `LICENZE.md`.

## Il fattorino della mappa

`.github/workflows/mappa.yml` (T-019, T-073) costruisce il file della mappa dalla mappa del mondo di Protomaps, con un nome che porta il giorno di quella mappa del mondo: `mappa-AAAAMMGG` per l'Italia, `prova-<area>-AAAAMMGG` per le prove. Lo controlla con `strumenti/controlla-mappa.mjs` (attribuzione e licenza di OpenStreetMap, nessuna fonte nuova oltre a Natural Earth, schema 4, zoom fino a 15, area coperta, avviso «© OpenStreetMap» nell'app: § 6.6, regola 5), scrive `mappa.json` e, per la sola prova di Torino, la cartella di tasselli con `strumenti/cartella-tasselli.mjs`. Che cosa fare a ogni giro lo decide `strumenti/ordine.mjs`:

| Come parte | Che cosa costruisce | Carica su Bunny |
| --- | --- | --- |
| Calendario, il 2 gennaio e il 2 luglio | L'Italia | Sì, a fattorino acceso |
| A comando (`area`: `italia` o `torino`) | L'area chiesta | Soltanto l'Italia, a fattorino acceso |
| Invio che cambia il lavoro, gli strumenti, le aree o il foglio d'ordine | La prova di Torino, lasciata per sette giorni tra i file del lavoro | No |
| Invio che cambia il foglio d'ordine, sul ramo che il foglio nomina | L'area chiesta dal foglio | Sì, a fattorino acceso |

Calendario e comando valgono soltanto quando il file del lavoro sta sul ramo principale (`main`), cioè dal lancio: fino ad allora c'è il foglio d'ordine. A fattorino spento, con `italia` il lavoro misura soltanto, senza scaricare i 2,7 GB.

### Il foglio d'ordine

`ordine.json` serve a far costruire e caricare una mappa da un ramo di lavoro, senza toccare `main`:

```json
{ "ramo": "ade-18-mappa", "area": "italia", "cartella": false, "numero": 2, "nota": "perché" }
```

Un invio esegue l'ordine soltanto se ha cambiato il foglio, se il ramo dell'invio è quello scritto in `ramo` e se quel ramo non è `main`. Per questo l'unione del ramo in un altro non ripete l'ordine, e un ramo che eredita il foglio non carica nulla. `numero` 0 vuol dire «nessun ordine»; per ripetere un ordine uguale si aumenta il numero. La cartella di tasselli per l'Italia non è prevista: sarebbero oltre 500.000 file. Dal lancio conviene che la password dello spazio della mappa stia in un ambiente di GitHub limitato a `main`, come quelle delle due app: da quel momento il foglio d'ordine non può più caricare nulla, e restano calendario e comando.

### Il caricamento e la prova delle richieste a pezzi

Il caricamento parte solo con la variabile del repository `MAPPA_CARICA_SU_BUNNY` = `si`, il segreto `BUNNY_CHIAVE_MAPPA` (la password dello spazio della mappa, e di nessun altro) e le variabili `BUNNY_SPAZIO_MAPPA` e `BUNNY_SERVER_SPAZIO`. Lo fa `strumenti/carica-mappa.mjs`, nell'ordine:

1. il contrassegno `spazio.json` (`{"spazio":"mappa"}`): in uno spazio vuoto lo scrive; in uno spazio con dei file e senza contrassegno, o con un altro, si ferma senza toccare nulla;
2. una mappa di prova non prende il posto della mappa d'Italia;
3. il file unico, a flusso e con l'impronta SHA-256 che Bunny controlla. Un file con lo stesso nome non si sovrascrive mai: uguale, non si ricarica; diverso, ci si ferma (la zona tiene i file in memoria a pezzi, e due file diversi con lo stesso nome darebbero pezzi mescolati). Il 17/12/2026 l'Italia (2,7 GB) è salita in circa 18 minuti: un tentativo si interrompe se l'invio resta fermo per cinque minuti, se la risposta non arriva entro dieci minuti dall'ultimo byte o dopo cinquanta minuti in tutto, e si ritenta fino a tre volte; ogni cinque minuti il registro dice a che punto è;
4. la cartella di tasselli, se c'è;
5. la prova delle richieste a pezzi: dall'indirizzo pubblico della zona (`indirizzi.mappa` della configurazione), come farà il telefono, chiede tre pezzi del file (inizio, metà, fine) e vuole 206, i byte giusti e l'intestazione `Access-Control-Allow-Origin`. Se non riesce, l'indice non si tocca e i telefoni restano sulla mappa di prima;
6. per ultimo `mappa.json`, riletto subito dall'indirizzo pubblico: se la zona dà ancora quello vecchio, il lavoro fallisce e lo dice.

Le versioni vecchie restano nello spazio, tutte (decisione del 17/12/2026): servono a confrontare la città nel tempo, e costano centesimi al mese. L'esito, con i tempi dei tre pezzi, sta nel riepilogo del lavoro.

### Che cosa deve avere la zona della mappa su Bunny

- «Optimize for large object delivery» acceso (pagina Caching): senza, un file non ancora in memoria non si legge a pezzi.
- Una Edge rule «Override Cache Time» con valore 0 e condizione Request URL `*/mappa.json`: il file unico ha la versione nel nome e può restare in memoria a lungo, l'indice deve arrivare sempre fresco, altrimenti i telefoni non vedono la versione nuova. Né il fattorino né gli sportelli possono svuotare la memoria della zona.
- Le intestazioni CORS per le estensioni `pmtiles`, `json` e `pbf`, perché l'app sta su un altro nome del dominio; «Block Direct URL File Access» spento, perché l'app manda le richieste senza provenienza (`Referrer-Policy: no-referrer`).
- Una Edge rule «Set Response Header» (Request URL `*`) con `X-Content-Type-Options: nosniff` e `Strict-Transport-Security: max-age=31536000; includeSubDomains`; non la riserva dell'estrazione (`tdm-reservation`), per la licenza ODbL (art. 4.7 a; `LICENZE.md`).

Sulla zona `particitymappa` tutto questo c'è dal 17/12/2026 (regole `nocachemappajson` e `intestazionimappa`), con la memoria dei file a un mese. La prima volta che un nodo di Bunny consegna un pezzo lo prende dall'archivio di Francoforte (circa mezzo secondo); per renderla più svelta si è valutato lo scudo di Bunny (Origin Shield, incluso nel prezzo) con un «riscaldamento» della mappa dopo ogni carico: per ora non serve (Lorenzo, 18/12/2026).

## Altre cartelle

- `aree/`: contorni di Italia, Nord, tre regioni e Piemonte, per ritagliare la mappa del mondo (T-019).
- `misure/`: pesi del file della mappa per ciascuna area, misurati il 12/10/2026 (Italia: 2,7 GB).
