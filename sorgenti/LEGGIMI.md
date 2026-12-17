# Sorgenti dell'app

L'app si monta con un solo comando, da qualunque cartella del repository:

```
npm run build
```

Il montaggio legge soltanto i file di `sorgenti/` e scrive due uscite:

- `dist/pubblica/`: l'app pubblica, la sola cartella che il sito pubblica;
- `dist/redazione/`: l'app della redazione: lo stesso codice, con in più gli strumenti di `sorgenti/redazione/` (T-033).

Accanto alle due app scrive `dist/banco/cassetta.js`, la cassetta del banco: non è un'app e non va sul sito (sezione «La cassetta del banco» qui sotto).

## Due app dallo stesso codice (T-033)

Nell'app pubblica non entra nessuna riga degli strumenti della Redazione (libro mastro, § 2.4). Funziona così:

- i file di `sorgenti/redazione/` entrano soltanto nell'app della redazione: `strumenti.js` (foglio degli strumenti, importazione ed esportazione Excel), `sportello-prova.js` (invio dei pacchetti firmati e sportello di prova, T-038), `pubblicazione.js` (schermate di «Pubblicazione»: modulo dell'evento nel formato pubblico, sospensione, ritiro, storico e ripristino, T-038–T-040), `chiavi-viste.js` (schermata «Chiavi» e «Viene dal nostro archivio?»), `misure_kpi.js`, `misure.js`, `storico.js`, e gli stili `style_redazione.css` e `style_misure.css`. Il montaggio li mette nello stesso modulo dell'app, dopo `app7` e prima di `app6`;
- nei pezzi comuni (`parti/`) i pochi punti che riguardano una sola app sono segnati con tre segni, scritti ciascuno dentro un commento di JavaScript o CSS, oppure di HTML: `@red` apre un tratto solo della redazione, `@pub` un tratto solo della pubblica, `@fine` lo chiude. Il montaggio toglie i tratti dell'altra app e i segni; i tratti non si annidano, e un tratto non chiuso ferma il montaggio;
- il modulo `moduli/chiavi.js` (chiavi, cassaforte, marcatore) entra soltanto nel `moduli.js` dell'app della redazione, come `moduli/elenco-chiavi.js` (dal 15/12/2026: il file `chiavi.json` con i dispositivi che gli sportelli accettano, preparato dalla schermata «Chiavi») e `moduli/excel.js`, che dal blocco 10 legge e scrive i file Excel al posto di SheetJS (T-042);
- le traduzioni dell'app pubblica escono senza i testi che compaiono soltanto negli strumenti della Redazione;
- l'app della redazione ha manifest e icone propri (`icone/redazione-*.png`), chiede di non essere indicizzata (`<meta name="robots">` e `robots.txt`) e non è collegata dall'app pubblica. Si apre già con gli strumenti: non c'è più una password nel codice. Chi la può aprire lo decide il portiere, che riconosce il dispositivo (dal 16/12/2026: `docs/accesso-redazione.md`); chi può pubblicare, la firma (`docs/chiavi-redazione.md`);
- dal 16/12/2026 l'uscita dell'app della redazione ha anche la **pagina d'ingresso** (`ingresso/index.html`, `ingresso.js`, `ingresso.css`, da `sorgenti/ingresso/`): la sola pagina che il portiere consegna a chi non ha il lasciapassare. Il suo codice è fatto dai moduli `moduli/memoria.js` e `moduli/ingresso.js` e da `ingresso/pagina.js`. Non entra nella copia dell'app sul telefono né nel numero di versione. `redazione/dispositivi.js` è la schermata «Dispositivi» e il controllo dell'ingresso all'apertura; `moduli/ingresso.js` (la tessera del dispositivo) entra nel `moduli.js` dell'app della redazione insieme alla logica del portiere (`sportelli/portiere.js`), che sul banco di prova gira nel browser.

La prova `prove/due-app.js` controlla tutto questo sulle uscite montate. Chi aggiunge uno strumento della Redazione lo scrive in `sorgenti/redazione/` e lo aggancia da `FOGLI_RED`, `clickRed`, `azioneRed`, `inputRed` o `cambioRed` (in `strumenti.js`), senza toccare i pezzi comuni.

Il sito pubblica soltanto `dist/pubblica/` (lo dice `netlify.toml`). Versioni archiviate (`versioni/`), sorgenti e strumenti restano nel repository ma non vanno sul sito: un file che l'app deve scaricare dal sito va montato dentro `dist/pubblica/`.

Ogni uscita contiene anche ciò che rende l'app installabile e usabile senza rete (T-028–T-031; `docs/senza-rete.md`): `manifest.webmanifest` e `icone/`; `sw.js`, il service worker, che il montaggio scrive da `moduli/memoria.js` e `sw.js` con l'elenco dei file dell'app, le loro impronte e il numero di versione; `emergenza.json`, l'interruttore d'emergenza (da `emergenza.json`); `avvisi.json`, gli avvisi delle novità (da `testi/avvisi.json`, controllato dal montaggio). Il numero di versione, sette caratteri ricavati dal contenuto di tutti i file, sta anche nella pagina (`data-versione`).

In ogni uscita la pagina `index.html` richiama file propri: `config.js`, `app.css`, `traduzioni.js`, `moduli.js` (i moduli di `moduli/`), `app.js`, `sezioni.js`. Nessun codice JavaScript e nessun foglio di stile stanno dentro la pagina, così le intestazioni di sicurezza potranno accettare soltanto file dello stesso indirizzo. Ogni collegamento porta un numero di versione ricavato dal contenuto (`app.js?v=…`), perché il telefono non tenga copie vecchie.

Alla fine il montaggio controlla la sintassi di ogni file JavaScript prodotto (`node --check`): se un file ha un errore, il comando si ferma e lo dice. `npm run build` monta anche la copia «Nomeprova» e lancia le prove statiche (`prove/`, vedi `prove/LEGGIMI.md`): se una prova non è superata, il comando finisce con un errore.

**Le uscite non si modificano a mano**: si cambiano i sorgenti e si rimonta. Le uscite stanno nel repository perché il collegamento di prova (githack) e il sito le leggono così come sono.

## Componenti di terzi e licenze

`COMPONENTI_DI_TERZI.md`, alla radice del repository, elenca i componenti di terzi con versione, licenza e obblighi; `licenze/` contiene i testi integrali delle licenze. Il montaggio (`sorgenti/licenze.js`) legge la tabella «Componenti nell'app» e scrive in ogni uscita la cartella `licenze/`: la pagina `index.html` con titolari, licenze e testi, il suo foglio di stile e i file di testo. L'app la apre da Impostazioni → Documenti → «Licenze dei componenti». Chi aggiunge o aggiorna un componente aggiorna la riga e il testo; la prova `prove/componenti.js` controlla che ogni componente dell'app abbia la sua riga.

## Nome, recapiti e indirizzi: `config.js`

`sorgenti/config.js` è l'unico punto in cui stanno il nome del servizio, il titolare, le caselle di posta, gli indirizzi base e le versioni dei testi pubblicati. Per cambiare nome basta cambiare `nome` e rimontare. Dal 09/12/2026 il nome è «Particity» (T-078; prima «Agorapp»). `descrizione` è la riga che il telefono mostra quando propone di installare l'app pubblica (campo `description` del manifest; l'app della redazione non ce l'ha).

- Nel codice il nome si usa con la costante `NOME`, la casella di contatto con `CASELLA` o `casellaHtml()`, i nomi dei file scaricati con `nomeFile()`.
- Nelle traduzioni e nei testi passati a `tr()` il nome è la variabile `{nome}`, che `tr()` riempie da sé.
- Nella pagina il montaggio sostituisce `{nome}`, `{titolare}` e `{casella_contatto}`; nei testi pubblicati anche `{casella_autorita}` e `{licenze}` (sezione «Testi pubblicati» qui sotto).
- I valori tra parentesi quadre (per esempio `[casella di contatto]`) sono segnaposto: l'app li mostra come testo, senza collegamento.
- Le chiavi della memoria del telefono non contengono il nome (`dl_…`, `red_…`): stanno nell'elenco chiuso di `moduli/memoria.js` (T-026; `docs/dati-locali.md`), che all'avvio trasloca i dati salvati con i nomi di prima (`agorapp_…`).

Copia di prova con un altro nome: `npm run build` (o da sola `npm run build:prova-nome`) scrive `dist/prova-nome/pubblica/` con il nome «Nomeprova». Serve solo a provare che il nome cambia ovunque; il sito non la pubblica. La prova `prove/nome.js` fallisce se il nome compare scritto fuori da `config.js`.

`config.js` contiene anche gli indirizzi che l'app può nominare: `indirizzi` (servizi che il telefono contatta) e `collegamenti` (pagine che apre solo al tocco). La prova `prove/indirizzi.js` fallisce se nell'app compare un altro indirizzo esterno.

### Gli indirizzi veri e il banco di prova

Dall'11/12/2026 (T-064, T-074) `indirizzi` porta i nomi veri del dominio del servizio su Bunny:

| Voce | Indirizzo | Che cosa c'è |
| --- | --- | --- |
| `app_pubblica` | `https://particity.it` | L'app pubblica, dal giorno del lancio; è anche «il dominio del servizio» |
| `app_redazione` | `https://redazione.particity.it` | L'app della redazione |
| `eventi` | `https://eventi.particity.it` | L'archivio pubblico degli eventi |
| `mappa` | `https://mappa.particity.it` | Il file della mappa e `mappa.json` |
| `sportello_pubblicazione` | `https://sportello-eventi.particity.it` | Lo sportello di pubblicazione |
| `sportello_segnalazioni` | `https://sportello-segnalazioni.particity.it` | Lo sportello delle segnalazioni |
| `archivio` | `https://sportello-archivio.particity.it` | Lo sportello dell'archivio dei registri |
| `ricerca_indirizzi` | `https://photon.komoot.io` | La ricerca degli indirizzi (Photon) |

Le copie di prova dei rami stanno su `https://prove.particity.it/prove/<ramo>/pubblica/` e `…/redazione/`: le porta il fattorino nello spazio delle prove. L'app non contatta quel nome, quindi non è tra gli `indirizzi`.

Chi usa questi indirizzi lo decide una regola sola, `sorgenti/moduli/banco.js`:

- **sul banco di prova**, cioè con l'app aperta dal repository (il collegamento di prova di githack e le prove automatiche, che la servono da `…/dist/<uscita>/`), l'app usa sempre le cose finte del repository: gli eventi inventati di `prova/archivio/`, la mappa di prova di Torino in `mappa/prova/`, gli sportelli di prova che girano nel browser. Non contatta mai archivio, mappa e sportelli veri, nemmeno dopo il lancio: le prove automatiche non toccano il servizio vero e nessun evento reale passa da GitHub;
- **da ogni altro indirizzo** (l'app sul suo nome, le copie di prova dei rami su Bunny) l'app usa gli indirizzi della configurazione, e nessuna cosa finta.

Il banco si riconosce dal tratto `/dist/` nel percorso della pagina: il fattorino porta su Bunny il contenuto di `dist/pubblica` e `dist/redazione`, senza la cartella `dist`. Sul dominio del servizio (quello di `app_pubblica`, con tutti i suoi nomi) il banco non c'è mai, qualunque sia il percorso. Quindi scrivere un indirizzo nella configurazione non «accende» nulla sul banco di prova; lo accende per chi apre l'app da Bunny.

### La cassetta del banco

Lo sportello di prova serve soltanto sul banco. Fino al 15/12/2026 il suo codice stava nei pezzi comuni, quindi anche dentro l'app pubblica che va sul sito: la logica dello sportello delle segnalazioni e il codice che tiene e legge l'archivio finto (difetto C-11 del controllo del 30/11/2026). Dal 15/12/2026 (decisione di Lorenzo del 14/12/2026) quel codice è uscito dall'app pubblica:

- sta in `moduli/banco-prova.js` (deposito e archivio finto), in `sportelli/segnalazioni.js` (la logica dello sportello) e in `sportelli/viaggi.js` (il conto dei viaggi nell'archiviazione, che la logica degli sportelli usa dal 15/12/2026);
- nell'app della redazione entra nel montaggio, come prima;
- per l'app pubblica il montaggio lo scrive in un file a parte, `dist/banco/cassetta.js`. L'app pubblica lo chiede soltanto sul banco di prova, e soltanto quando in quel browser lo sportello di prova ha già un archivio finto; se il file non arriva, va avanti come se lo sportello di prova non ci fosse;
- il file sta nel repository, accanto alle due app, perché il collegamento di prova lo legge da lì. Il fattorino porta su Bunny soltanto `dist/pubblica` e `dist/redazione`: sul sito la cassetta non c'è, e l'app non la chiede.

Nell'app pubblica restano le poche righe che chiedono la cassetta e la usano (`parti/app2.js`, `parti/app3.js`). Prove: `prove/due-app.js` (che cosa sta dove; il fattorino non la conosce), `prove/uscite.js` (il file è quello che i sorgenti producono), `prove/browser/banco.js` (nessuno la chiede fuori dal banco, né un telefono nuovo sul banco) e `prove/browser/sportello.js` (l'app pubblica la chiede quando l'archivio finto c'è).

Nel codice dell'app nessuno legge `indirizzi` per conto suo: si usa `indirizzoVero('<voce>')` (vuoto sul banco) e, per sapere se si è sul banco, `BANCO` (`sorgenti/parti/app1.js`). Fa eccezione la ricerca degli indirizzi, che è la stessa dentro e fuori dal banco. La ricerca degli indirizzi resta l'unico servizio esterno che le prove «chiamano», e ogni richiesta delle prove verso l'esterno è bloccata.

Il montaggio controlla che ogni indirizzo sia `https`, senza percorso, e che `app_pubblica` ci sia. Nell'app pubblica la configurazione arriva senza gli indirizzi che servono soltanto alla redazione (`app_redazione`, `sportello_pubblicazione`, `archivio`): l'app pubblica non nomina l'app della redazione né i suoi sportelli. Prove: `prove/banco.js` (la regola, la configurazione, le uscite) e `prove/browser/banco.js` (le due app dentro e fuori dal banco); `prove/browser/richieste.js` controlla che sul banco nessun indirizzo vero venga chiesto.

## I pezzi

- `build.js`: il programma di montaggio; `package.json`: terser, lo strumento che compatta il codice (prima volta: `npm ci` qui); `controllo-uscita.js`: compattazione e controllo finale delle uscite; `intestazioni.json`: il modello delle intestazioni di sicurezza (T-060, `docs/montaggio.md`).
- `ingresso/`: la pagina d'ingresso dell'app della redazione (`pagina.html`, `pagina.css`, `pagina.js`; `docs/accesso-redazione.md`).
- `sw.js`: il service worker (T-029); `emergenza.json`: l'interruttore d'emergenza; `testi/avvisi.json`: gli avvisi delle novità; `icone/`: l'icona provvisoria dell'app, disegnata da `strumenti/genera-icone.mjs`.
- `licenze.js`: la pagina delle licenze, da `COMPONENTI_DI_TERZI.md` e `licenze/`.
- `vendor/`: librerie e caratteri di terzi a versione fissa, con `elenco.js` (impronte) e `caratteri.css`.
- `parti/body.html`: struttura della pagina.
- `testi-pubblicati.js` e `testi/<lingua>/`: i quattro testi pubblicati (sezione «Testi pubblicati» qui sotto).
- `robots.txt` e `.well-known/tdmrep.json`: la riserva dell'estrazione di testo e di dati leggibile dalle macchine, nell'app pubblica (T-056; `docs/testi-pubblicati.md`).
- `parti/style*.css`: stile, montato in `app.css` in questo ordine: `style`, `style2`, `style_temi`, `style_sezioni`; nell'app della redazione seguono `redazione/style_redazione.css` e `redazione/style_misure.css`. `parti/css_mock.css` non entra nel montaggio.
- `parti/app1.js`…`app7.js` e gli altri pezzi JavaScript: un solo modulo, montato in `app.js` in questo ordine: `app1`, `app2`, `app3`, `app4`, `app5`, `app7`, poi (solo nell'app della redazione) i file di `redazione/`, infine `app6` (app1 apre, app6 chiude).
  - app1: dati (con `MEM`, la memoria del telefono), stato, filtri, lingue (`tr()`);
  - app2: icone, mappa MapLibre, segnaposto;
  - app3: fogli (Strati, Elenco, schede, Calendario, PDF);
  - app4: Cerca, Scegli i giorni, Off-Grid, conferme;
  - app5: impostazioni, guida, avvisi, sezioni, tema e lingua;
  - app7: Temi;
  - `redazione/`: strumenti, chiavi, Misure e storico dell'app della redazione;
  - app6: tocchi (`data-az`), tastiera, avvio.
- `parti/sezioni.js`: Agorà e Progetti in forma dimostrativa, montato a parte in `sezioni.js`; i contenuti d'esempio arrivano da `anteprime/` (sezione qui sotto).
- `parti/traduzioni.js`: testi in EN ES FR AR (`window.AGR_TR`, chiave = testo italiano, una riga di JSON).
- `moduli/`: le parti nuove, scritte come moduli separati con le loro prove (piano di adeguamento, QB-1). Ogni modulo funziona nel browser (in `window.AGR_MODULI`) e in Node (`require`), così lo usano allo stesso modo l'app, gli strumenti e, più avanti, lo sportello. `testo.js`: l'unica funzione che protegge i caratteri speciali, `esc()`, e il controllo dei collegamenti, solo https (T-024; `docs/testi-come-testo.md`); `memoria.js`: tutto ciò che l'app salva sul telefono, con l'elenco chiuso delle chiavi, il trasloco dei nomi di prima e la pulizia delle chiavi delle funzioni tolte (T-026; `docs/dati-locali.md`): nessun altro file usa la memoria del browser; `mappa-locale.js`: i tasselli della mappa conservati sul telefono, fino a 50 MB (T-029); `avvisi.js`: gli avvisi delle novità (T-031); `banco.js`: la regola del banco di prova, cioè quando l'app usa le cose finte del repository e quando gli indirizzi veri della configurazione (11/12/2026); `eventi.js`: formato pubblico degli eventi e unica funzione di controllo (T-020); `quadranti.js`: griglia dei quadranti, regioni, scrittura e lettura dell'archivio (T-021); `archivio.js`: lettura dell'archivio nell'app pubblica, con la copia sul telefono degli eventi delle zone consultate (T-022). Descritti in `docs/formato-eventi.md`; il montaggio li mette in `moduli.js`, caricato prima dell'app.
- `dati/regioni.json`: confini semplificati delle venti regioni, da Natural Earth (pubblico dominio; `strumenti/genera-regioni.mjs`). Non vanno nell'app: servono a chi scrive l'indice dell'archivio.
- `dati/strati.js`: strati della mappa e loro icone (`LAYER_ICONS`, `LAYERS`), inseriti al posto del segnaposto `/*@@LAYERS@@*/` di `app1.js`.

## Testi pubblicati: `testi/`

Dalla voce T-055 informativa, scheda «Dati locali», note legali e condizioni d'uso stanno in `testi/<lingua>/<testo>.html` (`informativa`, `dati-locali`, `note-legali`, `condizioni-uso`): pezzi di HTML di solo testo, con un insieme chiuso di elementi e di attributi. L'italiano c'è sempre; una lingua si aggiunge mettendo i file nella sua cartella, senza toccare il codice. Versione e data stanno in `config.js` (`testi`): `null` finché il testo è un segnaposto. Il montaggio (`testi-pubblicati.js`) controlla i file e le regole di posto (caselle, riquadro dell'opposizione, «Dove stanno i dati», nessun indirizzo postale), mette i testi come modelli nella pagina dell'app (foglio «Informazioni legali») e scrive le pagine di solo testo `testi/<lingua>/<testo>.html`. Descrizione completa: `docs/testi-pubblicati.md`; prove: `prove/testi-pubblicati.js` e `prove/browser/testi-pubblicati.js`.

## Contenuti d'esempio di Agorà e Progetti: `anteprime/`

Dalla voce T-015 Agorà e Progetti sono sempre piene di contenuti d'esempio, con la striscia «Demo · contenuti d'esempio» in ogni schermata, foglio e PDF. Niente va sulla mappa, nel Calendario o nella memoria del telefono, e niente parte: «Vedi sulla mappa» apre la mappa disegnata, «Salva in calendario» e «Vorrei venire anch'io» valgono finché l'app resta aperta, i messaggi e i moduli «Proponi» si provano ma non inviano.

- `anteprime/agora.json` e `anteprime/progetti.json`: i contenuti, in italiano, come approvati il 18/11/2026 (nomi, luoghi ed enti inventati; città e quartieri veri). `ancora` è il giorno attorno a cui sono scritte le date.
- `anteprime/lingue/en.json`, `es.json`, `fr.json`, `ar.json`: testo italiano → traduzione, come `traduzioni.js`. Nomi di progetti, soggetti, quartieri e luoghi restano in italiano. In spagnolo, francese e arabo gli aggettivi e i verbi delle bacheche seguono il genere della persona a cui il testo appartiene; in arabo le righe dei soggetti collettivi e quelle che valgono per più persone sono scritte senza verbo («تنظيم البطولة», «organizzare il torneo»). Se un testo passa a un'altra persona, va rivista anche la sua traduzione.
- `contenuti_esempio.js`: dice quali testi si traducono e scrive in ogni uscita `anteprime/<lingua>.json`, con il nome del servizio al posto di `{nome}`. Un testo senza traduzione resta in italiano.

L'app scarica il file della sua lingua solo quando si apre Agorà, Progetti o «Nelle sezioni» di Temi, e sposta tutte le date di settimane intere, perché l'àncora cada tra oggi e sei giorni da oggi: gli appuntamenti non sono mai passati e gli incontri passati restano passati. Nei testi i mesi si scrivono con i segnaposto `{mese:AAAA-MM-GG}`, `{data:AAAA-MM-GG}` e `{mesi:AAAA-MM-GG/AAAA-MM-GG}`, che si spostano con le date. La prova `prove/anteprime.js` controlla forma, date, nomi reali, segnaposto e traduzioni.

## Librerie e caratteri di terzi: `vendor/`

Dal blocco 2 (T-007) l'app non chiede più nulla a Google Fonts, unpkg o cdnjs. I caratteri DM Sans e DM Serif Display, MapLibre GL 5.24.0, jsPDF 2.5.1 (e fino al blocco 10 SheetJS 0.18.5, poi sostituita da codice nostro) stanno in `sorgenti/vendor/`, a versione fissa, e il montaggio li copia in `lib/` di ogni uscita con accanto il testo della licenza; jsPDF si carica solo quando serve. `vendor/elenco.js` annota le impronte dei file: il montaggio si ferma se un file non corrisponde. Provenienza e aggiornamento in `vendor/LEGGIMI.md`.

Dal blocco 3 (T-017) la mappa di base non è più quella di CARTO: è la mappa propria, costruita con Protomaps dai dati di OpenStreetMap. Lettore del file unico (PMTiles), stili «tinta carta», icone e glifi di DM Sans per le scritte stanno anch'essi in `vendor/` e viaggiano con l'app; il file della mappa sta all'indirizzo `indirizzi.mappa` della configurazione; sul banco di prova, cioè con l'app aperta dal repository, si usa sempre la prova di Torino in `mappa/prova/` (sezione «Gli indirizzi veri e il banco di prova»). Come si rigenerano stili e glifi, e che cosa sta dove: `mappa/LEGGIMI.md`. Il segnaposto `/*@@MAPPA_LIB@@*/` di `app2.js` diventa, al montaggio, l'elenco dei percorsi di stili, icone e glifi ricavato da `vendor/elenco.js`.
