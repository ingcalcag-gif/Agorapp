/* Prova nel browser: l'allacciamento (15/12/2026, giorno 4 della Fase 2: voce T-065), cioè il primo evento che parte
   dall'app della redazione, passa dagli sportelli montati per Bunny e arriva nell'app pubblica. Fuori dal banco di prova.

   È il giro che il Responsabile infrastruttura e la Redazione fanno davvero la prima volta, passo per passo, con una
   sola differenza: al posto di Bunny c'è un magazzino finto dentro la prova (prove/comune.js). Tutto il resto è ciò che
   va su Bunny: le due app come le porta il fattorino nello spazio delle prove (/prove/<ramo>/pubblica/ e
   /prove/<ramo>/redazione/, sotto lo stesso indirizzo, senza la cartella dist), che quindi usano gli indirizzi veri
   della configurazione; i tre sportelli montati (sportelli/montati/), che rispondono a quegli indirizzi e leggono e
   scrivono nel magazzino con le richieste che farebbero all'archiviazione di Bunny; la zona degli eventi, che consegna
   all'app pubblica i file che lo sportello ha scritto.

   1. Nell'app della redazione si creano le chiavi. Lo sportello non conosce ancora il dispositivo: «Pubblicazione» lo dice,
      e dice dove si rimedia. Se invece lo sportello non riesce a entrare nello spazio riservato (la password consegnata
      allo script è sbagliata), «Pubblicazione» dice quale spazio lo ha respinto, con il codice della risposta.
   2. Chiavi → «Prepara chiavi.json» → «Aggiungi questo dispositivo» → «Scarica»: il file scaricato si chiama chiavi.json.
   3. Il file va nello spazio riservato del magazzino, fuori da ogni cartella, come lo mette a mano il Responsabile
      infrastruttura. Da quel momento «Pubblicazione» mostra l'elenco vuoto, senza errori.
   4. Con lo spazio degli eventi che respinge lo sportello, «Pubblica» dice quale spazio, il modulo resta aperto e nello
      spazio riservato non resta scritto nulla della pubblicazione. Poi l'evento inventato scritto nella scheda si pubblica: la fonte nuova riceve il codice FS dallo sportello
      dell'archivio, l'evento il codice F dallo sportello degli eventi; nel magazzino ci sono l'indice e un quadrante
      nello spazio degli eventi, e l'elenco riservato, la copia datata e la busta del registro nello spazio riservato.
   5. L'app pubblica, aperta dallo stesso indirizzo, mostra l'evento, letto dalla zona degli eventi e non da cose finte.
   5-bis. La segnalazione come avviene davvero (29/12/2026, voce T-071: nella configurazione segnalazioni.sportello è
      acceso). Nell'app pubblica il modulo «Segnala» dell'evento offre «Invia la segnalazione» e non la posta; sotto
      nome ed email c'è la frase di sempre, e con il motivo «Contenuto che ritieni illecito» la frase nuova; nome ed
      email restano facoltativi. La busta arriva nello spazio riservato e non si legge; l'app della redazione la
      ritira, la apre e la mostra. Con venti arrivi nell'ultima ora lo sportello risponde «troppe»: il modulo lo dice,
      tiene ciò che si è scritto e propone la posta, e nello spazio riservato non entra nulla.
   5-ter. La copia di sicurezza sul servizio vero (30/12/2026, voce T-072): si scarica, si prova nella pagina, e il
      ripristino in uno sportello che ha ancora i suoi eventi è rifiutato senza cambiare nulla. Le frasi dicono che cosa si
      fa sul servizio vero (si svuota dal pannello di Bunny) e non nominano i tasti che ci sono soltanto sul banco.
   6. La sistemazione a passi, come la vede la Redazione (15/12/2026: Bunny ammette 50 richieste all'archiviazione per
      ogni richiesta ricevuta, e lo sportello porta nei file pubblici a passi ciò che in una richiesta non ci sta).
      Nello spazio riservato compare un elenco con altri 70 eventi inventati in 70 quadranti, con il segno che i file
      pubblici non sono ancora a posto, come dopo una pubblicazione interrotta. «Pubblicazione» lo dice, con il tasto
      «Finisci la sistemazione». Se l'archiviazione smette di rispondere, il riquadro resta, con il motivo; i telefoni
      continuano a vedere per intero la pubblicazione di prima. Riprendendo, l'app chiede «allinea» finché serve, e l'app
      pubblica legge l'indice nuovo. Poi una sospensione che deve riscrivere 70 quadranti: l'app mostra quanti file
      restano, dice «non è più sulla mappa» soltanto quando è vero, e l'app pubblica non mostra più l'evento. Se intanto
      lo sportello è occupato con la pubblicazione di un altro dispositivo, l'app aspetta e riprova da sola.
   7. Ogni richiesta arrivata a uno sportello ha fatto meno richieste al magazzino del tetto di Bunny (50, 10 insieme),
      e le risposte degli sportelli sono arrivate all'app: nessuna è stata fermata dal browser.
   Nessuna richiesta esce dal computer della prova; chiavi, frase ed eventi sono inventati. */
'use strict';
const { esito, eseguiDaSola, config, magazzinoFinto, sportelloMontato, puntiNeiQuadranti } = require('../comune.js');
const { playwright, server, apri, giorno, pausa, eventiCaricati, giudizioProva } = require('./comune.js');

const FRASE = 'una frase inventata per la prova';
const RAMO = '/prove/ramo-inventato/';
const TETTO = 50, INSIEME = 10;   // i limiti di Bunny per uno script: richieste verso l'esterno per ogni richiesta ricevuta, e quante insieme
const RICERCA = { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [7.6869, 45.0703] },
  properties: { country: 'Italia', city: 'Torino', postcode: '10100', street: 'Via Inventata', housenumber: '5', type: 'house' } }] };
const TUTTI = Object.fromEntries(['musica', 'arte', 'sport', 'sociale', 'cibo', 'teatro', 'cinema', 'conferenze', 'laboratori', 'manifestazioni', 'mercati', 'benessere', 'volontariato'].map(k => [k, { on: true }]));
const F = '#foglio-slot ';

async function prova() {
  const e = esito('Allacciamento: il primo evento dalla redazione agli sportelli montati e all\'app pubblica (browser)');
  const pw = playwright();
  if (!pw) { e.saltata = true; e.note.push('Playwright non installato: npm ci in prove/ (su GitHub Actions gira sempre)'); return e; }
  const err = x => e.errori.push(x);
  const ind = config().indirizzi || {}, nome = u => new URL(u).host;

  const s = await server('redazione', { base: RAMO + 'redazione/', insieme: true }), origine = new URL(s.url).origin;
  /* gli sportelli rispondono soltanto all'indirizzo da cui si aprono le app: qui, quello del server della prova */
  const magazzino = magazzinoFinto({ ORIGINE_REDAZIONE: origine, ORIGINE_APP: origine });
  const sportelli = { [nome(ind.sportello_pubblicazione)]: ['eventi', await sportelloMontato('pubblicazione', magazzino)], [nome(ind.archivio)]: ['archivio', await sportelloMontato('archivio', magazzino)],
    [nome(ind.sportello_segnalazioni)]: ['segnalazioni', await sportelloMontato('segnalazioni', magazzino)] };
  const riservato = '/' + magazzino.amb.SPAZIO_RISERVATO + '/', eventi = '/' + magazzino.amb.SPAZIO_EVENTI + '/';
  const { browser, ctx } = await apri(pw, { dl_guida: '1', dl_strati: TUTTI });
  const viaggi = [], finte = [], fermate = [];
  try {
    /* gli sportelli montati, ai loro indirizzi veri */
    await ctx.route(u => u.host in sportelli, async rotta => {
      const rq = rotta.request(), [quale, sp] = sportelli[new URL(rq.url()).host], h = await rq.allHeaders(), metodo = rq.method();
      const x = await sp.chiedi(new Request(rq.url(), Object.assign({ method: metodo, headers: { origin: h.origin || origine } }, metodo === 'POST' ? { body: rq.postData() || '' } : {})));
      const corpo = await x.risposta.text();
      viaggi.push({ quale, metodo, stato: x.risposta.status, richieste: x.richieste, insieme: x.insieme });
      await rotta.fulfill({ status: x.risposta.status, headers: Object.fromEntries(x.risposta.headers.entries()), body: corpo });
    });
    /* la zona degli eventi: consegna i file dello spazio degli eventi, con l'intestazione che la zona di Bunny aggiunge ai file .json */
    await ctx.route(u => u.host === nome(ind.eventi), rotta => {
      const k = eventi.slice(0, -1) + new URL(rotta.request().url()).pathname, testa = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
      return magazzino.file.has(k) ? rotta.fulfill({ status: 200, headers: testa, body: magazzino.file.get(k) }) : rotta.fulfill({ status: 404, headers: testa, body: '' });
    });
    /* la zona della mappa: il file della mappa non c'è ancora (T-073) */
    await ctx.route(u => u.host === nome(ind.mappa), rotta => rotta.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, body: '' }));
    await ctx.route(u => u.hostname === 'photon.komoot.io', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(RICERCA) }));
    ctx.on('request', r => { const u = new URL(r.url()); if (/^127\.0\.0\.1(:\d+)?$/.test(u.host) && /\/prova\/archivio\/|\/mappa\/prova\/|\/prova\/sportello\//.test(u.pathname)) finte.push(u.pathname); });
    /* Le richieste fermate dal browser. Una richiesta ancora in viaggio quando la prova ricarica la pagina viene annullata
       (net::ERR_ABORTED): non è un rifiuto, e su GitHub Actions, più lento, capita (15/12/2026). Un rifiuto vero, per
       esempio una risposta dello sportello destinata a un altro indirizzo, ha un altro nome (net::ERR_FAILED). */
    ctx.on('requestfailed', r => { const u = new URL(r.url()), perche = (r.failure() || {}).errorText || '';
      if ((u.host in sportelli || u.host === nome(ind.eventi)) && !/ERR_ABORTED/.test(perche)) fermate.push(u.host + ' ' + r.method() + ': ' + perche); });

    const p = await ctx.newPage(), pp = await ctx.newPage();
    for (const [x, n] of [[p, 'redazione'], [pp, 'pubblica']]) x.on('pageerror', y => err('errore nella pagina (' + n + '): ' + y.message));
    const tocca = async (sel, dove) => { const l = p.locator(sel).first(); if (!(await l.count())) { err(`${dove}: non trovo ${sel}`); return false; }
      try { await l.click({ timeout: 15000 }); } catch (x) { err(`${dove}: non riesco a toccare ${sel}`); return false; } await pausa(350); return true; };
    const testo = () => p.locator(F).innerText().catch(() => '');
    const aspetta = async (re, dove) => { try { await p.waitForFunction(r => new RegExp(r, 'i').test((document.querySelector('#foglio-slot') || {}).innerText || ''), re.source, { timeout: 20000 }); return true; } catch (x) { err(dove + ': atteso «' + re.source + '», trovato «' + (await testo()).replace(/\s+/g, ' ').slice(0, 300) + '»'); return false; } };
    const strumenti = async () => { await p.goto(s.url + 'index.html'); await p.waitForSelector('[data-az="elenco"]'); await pausa(300); return tocca('#badgeRed', 'strumenti'); };

    /* 1 */
    if (!(await strumenti()) || !(await tocca(F + '[data-az="chiavi"]', 'chiavi'))) return e;
    if (await p.evaluate(() => window.AGR.dove().banco) !== '') err('la prova deve girare fuori dal banco di prova');
    await pausa(400); await p.fill('#ch-nome', 'Telefono di prova'); await p.fill('#ch-frase', FRASE); await p.fill('#ch-ripeti', FRASE);
    await tocca(F + '[data-az="chiavi-crea"]', 'chiavi, crea');
    try { await p.waitForSelector(F + '[data-az="chiavi-copia"]', { timeout: 20000 }); } catch (x) { err('le chiavi non si creano'); return e; }
    if (!(await strumenti()) || !(await tocca(F + '[data-az="pubblica"]', 'pubblicazione'))) return e;
    /* se questa risposta non arriva, lo sportello non parla con l'app (per esempio risponde a un altro indirizzo e il
       browser la ferma): il resto della prova non avrebbe senso */
    if (!(await aspetta(/Lo sportello non conosce questo dispositivo: va aggiunto al file «chiavi\.json» dello spazio riservato \(Strumenti della redazione → Chiavi → «Prepara chiavi\.json»\)/, 'prima del file, pubblicazione'))) return e;
    /* la password dello spazio riservato sbagliata: l'archiviazione respinge lo sportello, e l'app lo dice con il codice della risposta */
    magazzino.rifiuta.add(magazzino.amb.SPAZIO_RISERVATO);
    await tocca(F + '[data-az="pb-aggiorna"]', 'aggiorna l\'elenco');
    await aspetta(/Lo sportello non riesce a entrare nello spazio riservato: l.archiviazione non accetta la password[\s\S]*\(risposta 401\)/, 'spazio riservato che respinge lo sportello');
    magazzino.rifiuta.clear();
    if (/Sportello di prova/i.test(await testo())) err('fuori dal banco non deve esserci lo sportello di prova');

    /* 2 */
    if (!(await strumenti()) || !(await tocca(F + '[data-az="chiavi"]', 'chiavi')) || !(await tocca(F + '[data-az="chiavi-elenco"]', 'prepara chiavi.json'))) return e;
    await aspetta(/L.elenco è vuoto/, 'file per gli sportelli, all\'inizio');
    if (!(await p.locator(F + '[data-az="el-scarica"]').isDisabled().catch(() => false))) err('con l\'elenco vuoto «Scarica» deve restare spento');
    await tocca(F + '[data-az="el-questo"]', 'aggiungi questo dispositivo');
    await aspetta(/Aggiunto questo dispositivo[\s\S]*|Ammessi · 1/, 'file per gli sportelli, dispositivo aggiunto');
    await aspetta(/Ammessi · 1[\s\S]*Telefono di prova · questo dispositivo/, 'file per gli sportelli, elenco');
    const [scaricato] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }).catch(() => null), tocca(F + '[data-az="el-scarica"]', 'scarica chiavi.json')]);
    if (!scaricato) { err('«Scarica chiavi.json» non fa scaricare nulla'); return e; }
    if (scaricato.suggestedFilename() !== 'chiavi.json') err('il file scaricato si deve chiamare chiavi.json, non «' + scaricato.suggestedFilename() + '»');
    const file = require('fs').readFileSync(await scaricato.path(), 'utf8');
    let elenco = null; try { elenco = JSON.parse(file); } catch (x) { err('il file scaricato non è JSON'); return e; }
    if (!elenco.ammesse || elenco.ammesse.length !== 1 || elenco.ammesse[0].dispositivo !== 'Telefono di prova' || !elenco.ammesse[0].cifratura || elenco.revocate.length !== 0) err('il file scaricato non ha il dispositivo con il suo lucchetto: ' + file.replace(/\s+/g, ' ').slice(0, 200));

    /* 3: il Responsabile infrastruttura lo mette nello spazio riservato, fuori da ogni cartella */
    magazzino.file.set(riservato + 'chiavi.json', file);
    if (!(await strumenti()) || !(await tocca(F + '[data-az="pubblica"]', 'pubblicazione'))) return e;
    if (!(await aspetta(/Pubblicati · 0[\s\S]*Non è ancora stato pubblicato nulla/, 'dopo il file, pubblicazione'))) return e;
    if (await p.locator(F + '.err').count()) err('dopo il file «Pubblicazione» non deve mostrare errori: «' + (await p.locator(F + '.err').first().innerText().catch(() => '')) + '»');

    /* 4 */
    if (await tocca(F + '[data-az="pb-nuovo"]', 'nuovo evento')) {
      await p.fill('#a-titolo', 'Primo evento inventato'); await p.selectOption('#a-strato', 'musica'); await pausa(300);
      await p.fill('#a-inizio', giorno(3) + 'T18:00'); await p.fill('#a-fine', giorno(3) + 'T20:00'); await p.fill('#a-luogo', 'Sala inventata'); await p.fill('#a-desc', 'Una descrizione inventata, lunga quanto serve per la prova.');
      await p.fill('#a-indirizzo', 'Via Inventata 5, Torino'); await pausa(1300); await tocca('#a-sugg [data-si="0"]', 'modulo, suggerimento');
      /* la fonte nuova chiede il suo codice FS allo sportello dell'archivio */
      try { await giudizioProva(p); } catch (x) { err('scheda di pubblicazione: la fonte nuova non entra nel registro (lo sportello dell\'archivio dà il codice FS): «' + (await testo()).replace(/\s+/g, ' ').slice(0, 300) + '»'); return e; }
      await pausa(300);
      if (await p.locator(F + '[data-az="a-pubblica"]').isDisabled().catch(() => true)) err('scheda compilata: «Pubblica» è rimasto spento: «' + (await p.locator(F + '#g-spia').innerText().catch(() => '')) + '»');
      /* lo spazio degli eventi respinge lo sportello: la pubblicazione si ferma prima di scrivere, e l'app dice quale spazio */
      magazzino.rifiuta.add(magazzino.amb.SPAZIO_EVENTI);
      await tocca(F + '[data-az="a-pubblica"]', 'pubblica, con lo spazio degli eventi che respinge');
      await aspetta(/Lo sportello non riesce a entrare nello spazio degli eventi[\s\S]*\(risposta 401\)/, 'spazio degli eventi che respinge lo sportello');
      if (!(await p.locator(F + '#a-titolo').count())) err('dopo il rifiuto dello spazio degli eventi il modulo dell\'evento deve restare aperto');
      const scritti = [...magazzino.file.keys()].filter(k => /\/stato\.json$|\/storico\/|\/registro\//.test(k));
      if (scritti.length) err('dopo il rifiuto dello spazio degli eventi nello spazio riservato non deve restare nulla della pubblicazione: ' + scritti.join(', '));
      magazzino.rifiuta.clear();
      await tocca(F + '[data-az="a-pubblica"]', 'pubblica');
      await aspetta(/Pubblicato alle \d\d[:.]\d\d \(ora dello sportello\)\. Riga F-00001 nel registro delle fonti[\s\S]*Pubblicati · 1/, 'pubblicazione');
    }
    const nomi = [...magazzino.file.keys()].sort();
    const pubblici = nomi.filter(k => k.startsWith(eventi)), riservati = nomi.filter(k => k.startsWith(riservato));
    if (pubblici.length !== 2 || pubblici[0] !== eventi + 'indice.json' || !/\/quadranti\/q[0-9-]+-[0-9a-f]{16}\.json$/.test(pubblici[1])) err('nello spazio degli eventi dovevano esserci l\'indice e un quadrante: ' + pubblici.join(', '));
    for (const [che, re] of [['l\'elenco riservato', /\/stato\.json$/], ['la copia datata dello storico', /\/storico\/copie\/[^/]+\.json$/], ['l\'elenco dello storico', /\/storico\/elenco\.json$/], ['la busta del registro delle fonti', /\/registro\/righe\/[^/]+\.json$/],
      ['il contatore dei codici F', /\/registro\/codici\.json$/], ['il contatore dei codici FS e NP', /\/archivio\/codici\.json$/]]) if (!riservati.some(k => re.test(k))) err('nello spazio riservato manca ' + che + ': ' + riservati.join(', '));
    if (nomi.some(k => !k.startsWith(eventi) && !k.startsWith(riservato))) err('gli sportelli hanno scritto fuori dai due spazi: ' + nomi.filter(k => !k.startsWith(eventi) && !k.startsWith(riservato)).join(', '));
    if (/Primo evento inventato/.test(riservati.filter(k => /registro\/righe/.test(k)).map(k => magazzino.file.get(k)).join(''))) err('la busta del registro delle fonti nello spazio riservato non deve leggersi in chiaro');
    if (!/Primo evento inventato/.test(magazzino.file.get(pubblici[1]) || '')) err('il quadrante pubblico non contiene l\'evento pubblicato');

    /* 5 */
    await pp.goto(origine + RAMO + 'pubblica/index.html'); await pp.waitForSelector('[data-az="elenco"]');
    const arrivato = await eventiCaricati(pp, 1);
    const stato = await pp.evaluate(() => Object.assign(window.AGR.archivio(), { dove: window.AGR.dove() }));
    if (!arrivato || stato.pubblici !== 1 || stato.finto) err('l\'app pubblica non mostra l\'evento pubblicato, letto dalla zona degli eventi: ' + JSON.stringify(stato));
    if (stato.dove.banco !== '' || stato.dove.eventi !== ind.eventi + '/') err('l\'app pubblica doveva leggere gli eventi da ' + ind.eventi + '/: ' + JSON.stringify(stato.dove));
    await pp.click('[data-az="elenco"]'); await pausa(600);
    const titoli = await pp.evaluate(() => [...document.querySelectorAll('#foglio-slot [data-ev]')].map(x => x.textContent).join(' | '));
    if (!/Primo evento inventato/.test(titoli)) err('l\'elenco dell\'app pubblica non ha l\'evento pubblicato: «' + titoli.slice(0, 200) + '»');

    /* 5-bis: la segnalazione, dal modulo dell'app pubblica allo sportello montato e all'app della redazione */
    {
      const DESC = 'Prova: segnalazione inventata per la prova dell’allacciamento.', DESC_LIMITE = 'Prova: la fonte dice che l’evento è rinviato.';
      const FRASE_SOLITA = 'Servono solo per mandarti la conferma e l’esito.', FRASE_ILLECITO = 'Ti chiediamo nome ed email per capire meglio e dirti com’è andata. Se preferisci non lasciarli, controlliamo lo stesso.';
      const toccaP = async (sel, dove) => { const l = pp.locator(sel).first(); try { await l.waitFor({ timeout: 15000 }); await l.click({ timeout: 15000 }); } catch (x) { err(`${dove}: non riesco a toccare ${sel}`); return false; } await pausa(300); return true; };
      const aspettaP = async (re, dove) => { try { await pp.waitForFunction(r => new RegExp(r, 'i').test((document.querySelector('#foglio-slot') || {}).innerText || ''), re.source, { timeout: 25000 }); return true; }
        catch (x) { err(dove + ': atteso «' + re.source + '», trovato «' + ((await pp.locator(F).innerText().catch(() => '')) || '').replace(/\s+/g, ' ').slice(0, 300) + '»'); return false; } };
      const motivo = v => toccaP(F + `label:has([data-segn-scelta="motivo"][value="${v}"])`, 'motivo ' + v);
      const sottoIlNome = async () => ((await pp.locator(F + '#s-recapito-aiuto').innerText().catch(() => '')) || '').trim();
      const arrivate = () => [...magazzino.file.keys()].filter(k => k.startsWith(riservato + 'segnalazioni/arrivate/'));
      const apriSegnala = async () => {
        await pp.goto(origine + RAMO + 'pubblica/index.html'); await pp.waitForSelector('[data-az="elenco"]');
        if (!(await eventiCaricati(pp, 1))) { err('segnalazione: l\'app pubblica non ha l\'evento da segnalare'); return false; }
        if (!(await toccaP('[data-az="elenco"]', 'elenco') && await toccaP(F + '[data-ev]', 'il primo evento') && await toccaP(F + '[data-az="segnala"]', '«Segnala»'))) return false;
        try { await pp.waitForSelector(F + '[data-az="segnala-invia"]', { timeout: 15000 }); } catch (x) { err('fuori dal banco, con segnalazioni.sportello acceso, il modulo «Segnala» deve offrire «Invia la segnalazione»'); return false; }
        return true;
      };
      if (!(config().segnalazioni || {}).sportello) err('nella configurazione segnalazioni.sportello deve essere acceso (T-071)');
      if (await apriSegnala()) {
        if (await pp.locator(F + '#s-posta').count()) err('con lo sportello che risponde il modulo non deve proporre la posta');
        if (!(await pp.locator(F + '#s-email').count())) err('con lo sportello il modulo chiede anche l\'email, facoltativa');
        await motivo('annullato');
        if ((await sottoIlNome()) !== FRASE_SOLITA) err('sotto nome ed email, con un motivo qualunque, resta la frase di sempre: «' + (await sottoIlNome()) + '»');
        await motivo('illecito');
        if ((await sottoIlNome()) !== FRASE_ILLECITO) err('sotto nome ed email, con «Contenuto che ritieni illecito», va la frase nuova: «' + (await sottoIlNome()) + '»');
        /* nome ed email restano facoltativi anche qui: la segnalazione parte senza */
        await pp.fill('#s-desc', DESC);
        await toccaP(F + '[data-az="segnala-invia"]', 'invia la segnalazione');
        await aspettaP(/Segnalazione inviata\. Se hai lasciato un indirizzo email, riceverai una conferma\./, 'invio allo sportello vero');
        const buste = arrivate();
        if (buste.length !== 1) err('nello spazio riservato doveva arrivare una busta: ' + buste.length);
        else if (/Prova: segnalazione|Primo evento inventato|illecito/.test(magazzino.file.get(buste[0]))) err('la busta nello spazio riservato non deve leggersi in chiaro');
        /* la redazione la ritira e la apre */
        if (await strumenti() && await tocca(F + '[data-az="segnalazioni"]', 'segnalazioni')) {
          if (await aspetta(/Primo evento inventato[\s\S]*Contenuto ritenuto illecito/, 'redazione: elenco delle segnalazioni') && await tocca(F + '[data-az="sg-apri"]', 'apri la segnalazione'))
            await aspetta(/Dichiarazione di buona fede\s*No[\s\S]*Prova: segnalazione inventata per la prova dell.allacciamento\.[\s\S]*Nessun recapito: niente conferma né esito da mandare\./, 'redazione: la segnalazione aperta');
        }
      }
      /* il limite raggiunto: venti arrivi nell'ultima ora, scritti nel conto dello sportello */
      magazzino.file.set(riservato + 'segnalazioni/conti.json', JSON.stringify({ arrivi: Array.from({ length: 20 }, (x, i) => Date.now() - (i + 1) * 1000) }));
      if (await apriSegnala()) {
        await motivo('annullato'); await pp.fill('#s-desc', DESC_LIMITE);
        await toccaP(F + '[data-az="segnala-invia"]', 'invia con il limite raggiunto');
        await aspettaP(/In questo momento arrivano troppe segnalazioni\. Riprova più tardi, oppure mandala per posta\./, 'limite raggiunto');
        if (!(await pp.locator(F + '[data-az="segnala-invia"]').count())) err('limite raggiunto: «Invia la segnalazione» deve restare, per riprovare');
        const href = (await pp.getAttribute(F + '#s-posta', 'href').catch(() => '')) || '';
        if (!href.startsWith('mailto:' + encodeURIComponent((config().caselle || {}).contatto || '') + '?') || !decodeURIComponent(href).includes(DESC_LIMITE)) err('limite raggiunto: il modulo deve proporre la posta, con ciò che si è scritto: ' + href.slice(0, 160));
        if ((await pp.inputValue('#s-desc').catch(() => '')) !== DESC_LIMITE) err('limite raggiunto: ciò che si è scritto deve restare nel modulo');
        if (arrivate().length !== 1) err('limite raggiunto: lo sportello non deve depositare la busta rifiutata (buste: ' + arrivate().length + ')');
        if (!viaggi.some(v => v.quale === 'segnalazioni' && v.stato === 429)) err('limite raggiunto: lo sportello doveva rispondere «troppe» (429)');
      }
      magazzino.file.delete(riservato + 'segnalazioni/conti.json');
      e.note.push('segnalazione dal modulo allo sportello montato e alla redazione; limite raggiunto: «troppe», con la posta proposta');
    }

    /* 5-ter: la copia di sicurezza, e il rifiuto dello sportello che ha ancora i suoi eventi */
    if (await strumenti() && await tocca(F + '[data-az="copia-sicurezza"]', 'copia di sicurezza')) {
      const FRASE_COPIA = 'una frase inventata per la copia degli eventi', degliEventi = () => JSON.stringify([...magazzino.file.entries()].filter(([k]) => k.startsWith(eventi) || /\/stato\.json$|\/storico\/|\/registro\/|\/ricostruzione\.json$/.test(k)).sort());
      const prima = degliEventi(), banco = /sportello di prova|collegamento di prova|Svuota lo sportello|Consegna le chiavi/i;
      await p.fill('#cs-frase', FRASE_COPIA); await p.fill('#cs-ripeti', FRASE_COPIA);
      const [d] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }).catch(() => null), tocca(F + '[data-az="cs-scarica"]', 'scarica la copia di sicurezza')]);
      if (!d) err('copia di sicurezza: non si scarica dal servizio vero: «' + (await testo()).replace(/\s+/g, ' ').slice(0, 300) + '»');
      else {
        await aspetta(/Scaricata «copia-eventi-/, 'copia di sicurezza scaricata');
        await p.setInputFiles('#fileCopia', { name: d.suggestedFilename(), mimeType: 'application/octet-stream', buffer: require('fs').readFileSync(await d.path()) }); await pausa(500);
        await p.fill('#cs-frase-prova', FRASE_COPIA); await tocca(F + '[data-az="cs-prova"]', 'prova il ripristino');
        await aspetta(/Copia integra: il ripristino funziona\.[\s\S]*Serve dopo la perdita dell.archivio, in uno sportello senza eventi/, 'copia provata, con la spiegazione del servizio vero');
        if (banco.test(await testo())) err('copia di sicurezza sul servizio vero: la schermata nomina i tasti del banco di prova: «' + (await testo()).replace(/\s+/g, ' ').slice(-500) + '»');
        await tocca(F + '[data-az="cs-ripristina"]', 'ripristina in uno sportello vuoto'); await tocca(F + '[data-az="pb-ripr-ok"]', 'ripristina in questo sportello');
        await aspetta(/Lo sportello non è vuoto: gli eventi ci sono ancora[\s\S]*dal pannello di Bunny/, 'ripristino rifiutato, con ciò che si fa sul servizio vero');
        if (banco.test(await testo())) err('ripristino rifiutato sul servizio vero: il messaggio nomina i tasti del banco di prova: «' + (await testo()).replace(/\s+/g, ' ').slice(0, 500) + '»');
        if (degliEventi() !== prima) err('il ripristino rifiutato non deve cambiare nulla nel magazzino');
        e.note.push('copia di sicurezza scaricata e provata sul servizio vero; ripristino rifiutato perché gli eventi ci sono ancora, magazzino invariato');
      }
    }

    /* 6: la sistemazione a passi */
    {
      const lettere = n => { let x = ''; do { x = String.fromCharCode(97 + n % 26) + x; n = Math.floor(n / 26); } while (n); return x; };
      const leggi = k => { try { return JSON.parse(magazzino.file.get(k)); } catch (x) { return null; } };
      /* ciò che i telefoni vedono: l'indice e i quadranti che nomina */
      const visto = () => { const i = leggi(eventi + 'indice.json'), nominati = i ? Object.values(i.quadranti).map(q => eventi + q.file) : [];
        return { nominati, mancano: nominati.filter(f => !magazzino.file.has(f)), testo: nominati.map(f => magazzino.file.get(f) || '').join('\n') }; };
      const elencoRis = leggi(riservato + 'stato.json'), primo = elencoRis && elencoRis.eventi[0];
      if (!primo) { err('sistemazione: manca l\'elenco riservato con il primo evento'); return e; }
      const altri = puntiNeiQuadranti(71).filter(q => Math.abs(q[0] - primo.lat) > 0.3 || Math.abs(q[1] - primo.lng) > 0.4).slice(0, 70)
        .map((q, i) => Object.assign({}, primo, { id: ('s' + lettere(i) + '2222222222222222').slice(0, 16) + '-provaaaa', titolo: 'Evento inventato della sistemazione ' + (i + 1), lat: q[0], lng: q[1] }));
      magazzino.file.set(riservato + 'stato.json', JSON.stringify(Object.assign({}, elencoRis, { eventi: elencoRis.eventi.concat(altri) })));
      magazzino.file.set(riservato + 'allineamento.json', JSON.stringify({ v: 1, quando: elencoRis.aggiornato, copia: 'pubblicazione-interrotta', indice: false, riscrivi: [] }));
      if (!(await strumenti()) || !(await tocca(F + '[data-az="pubblica"]', 'pubblicazione'))) return e;
      await aspetta(/I file pubblici non sono ancora tutti a posto[\s\S]*Finisci la sistemazione[\s\S]*Pubblicati · 71/, 'sistemazione: il riquadro in «Pubblicazione»');
      /* l'archiviazione smette di rispondere dopo venti richieste */
      const prima = viaggi.length;
      magazzino.prima = (k, m, n) => { if (n > 20) throw new Error('archiviazione ferma'); return null; };
      await tocca(F + '[data-az="pb-sistema"]', 'finisci la sistemazione, con l\'archiviazione che si ferma');
      await aspetta(/I file pubblici non sono ancora tutti a posto[\s\S]*Lo sportello non è riuscito a lavorare nello spazio degli eventi: l.archiviazione non ha risposto, anche riprovando[\s\S]*Finisci la sistemazione/, 'sistemazione interrotta: il riquadro con il motivo');
      magazzino.prima = null;
      let v = visto();
      if (v.mancano.length || v.nominati.length !== 1) err('sistemazione interrotta: i telefoni devono vedere ancora per intero la pubblicazione di prima (indice con ' + v.nominati.length + ' quadranti, ' + v.mancano.length + ' mancanti)');
      if (!magazzino.file.has(riservato + 'allineamento.json')) err('sistemazione interrotta: il segno deve restare');
      await tocca(F + '[data-az="pb-sistema"]', 'finisci la sistemazione');
      await aspetta(/I file pubblici sono a posto: la mappa mostra l.ultima pubblicazione/, 'sistemazione finita');
      if (/I file pubblici non sono ancora tutti a posto/.test(await testo())) err('a sistemazione finita il riquadro deve sparire');
      v = visto();
      if (v.mancano.length || v.nominati.length !== 71 || magazzino.file.has(riservato + 'allineamento.json')) err('sistemazione finita: l\'indice deve nominare 71 quadranti che ci sono, e il segno deve sparire (' + v.nominati.length + ' nominati, ' + v.mancano.length + ' mancanti)');
      const passi = viaggi.slice(prima).filter(x => x.quale === 'eventi' && x.metodo === 'POST' && x.richieste > 10).length;
      if (passi < 3) err('sistemazione: con 71 file da scrivere servono più richieste «allinea» (viste ' + passi + ')');
      await pp.reload(); await pp.waitForSelector('[data-az="elenco"]');
      /* l'app pubblica carica i quadranti della zona che guarda (Torino): lì c'è sempre il primo evento, e l'indice nuovo si legge senza errori */
      if (!(await eventiCaricati(pp, 1)) || (await pp.evaluate(() => window.AGR.archivio().pubblici)) !== 1) err('sistemazione finita: l\'app pubblica deve continuare a mostrare l\'evento della sua zona: ' + JSON.stringify(await pp.evaluate(() => window.AGR.archivio())));

      /* una sospensione che deve riscrivere 70 quadranti: gli altri eventi risultano corretti (nell'elenco riservato) */
      const ora2 = leggi(riservato + 'stato.json');
      magazzino.file.set(riservato + 'stato.json', JSON.stringify(Object.assign({}, ora2, { eventi: ora2.eventi.map(x => (x.id === primo.id ? x : Object.assign({}, x, { titolo: x.titolo + ' (corretto)' }))) })));
      magazzino.prima = async () => { await pausa(12); return null; };   // un magazzino lento quanto basta per vedere l'avanzamento
      await tocca(F + '[data-az="pb-aggiorna"]', 'aggiorna l\'elenco'); await pausa(600);
      /* un altro dispositivo ha appena pubblicato, e i suoi file pubblici stanno ancora arrivando (il segno è fresco: ultimo
         passo dodici secondi fa): lo sportello risponde «occupato», e l'app aspetta e riprova da sola */
      const primaDiSospendere = viaggi.length;
      /* il segno si mette quando la scheda dell'evento è già aperta, un attimo prima del tocco: su una macchina lenta
         il tempo tra una schermata e l'altra non deve farlo invecchiare prima che il pacchetto parta */
      const occupa = () => magazzino.file.set(riservato + 'allineamento.json', JSON.stringify({ v: 1, quando: ora2.aggiornato, copia: 'di-un-altro-dispositivo', indice: true, riscrivi: [], passo: new Date(Date.now() - 12000).toISOString() }));
      if (await tocca(F + '[data-pbev="' + primo.id + '"]', 'il primo evento') && (occupa(), await tocca(F + '[data-az="pb-sospendi"]', 'sospendi'))) {
        await aspetta(/Lo sportello sta finendo un.altra pubblicazione, e ne fa una alla volta: aspetto qualche secondo e riprovo/, 'sospensione con lo sportello occupato: l\'attesa');
        if (!viaggi.slice(primaDiSospendere).some(x => x.quale === 'eventi' && x.stato === 422)) err('sospensione con lo sportello occupato: lo sportello doveva rispondere «occupato» (422)');
        await aspetta(/Sistemo i file pubblici: restano \d+ file/, 'sospensione a passi: l\'avanzamento');
        if (/non è più sulla mappa/.test(await testo())) err('sospensione a passi: «non è più sulla mappa» non si dice finché la sistemazione non è finita');
        await aspetta(/Sospeso alle \d\d[:.]\d\d: non è più sulla mappa[\s\S]*Pubblicati · 70[\s\S]*Sospesi · 1/, 'sospensione a passi: la fine');
      }
      magazzino.prima = null;
      v = visto();
      if (v.mancano.length || v.nominati.length !== 70 || /Primo evento inventato/.test(v.testo) || magazzino.file.has(riservato + 'allineamento.json')) err('sospensione a passi: alla fine l\'indice nomina 70 quadranti che ci sono, e l\'evento sospeso non è in nessuno (' + v.nominati.length + ' nominati, ' + v.mancano.length + ' mancanti)');
      if ([...magazzino.file.entries()].some(([k, t]) => k.startsWith(eventi) && /Primo evento inventato/.test(t))) err('sospensione a passi: l\'evento sospeso non deve restare in nessun file dello spazio degli eventi');
      if ([...magazzino.file.keys()].filter(k => k.startsWith(eventi + 'quadranti/')).length !== 70) err('sospensione a passi: i quadranti di prima devono essere stati tolti');
      await pp.reload(); await pp.waitForSelector('[data-az="elenco"]');
      await pausa(1500);
      try { await pp.waitForFunction(() => window.AGR && window.AGR.archivio && window.AGR.archivio().pubblici === 0 && !window.AGR.archivio().conservati.length, null, { timeout: 15000 }); }
      catch (x) { err('sospensione a passi: l\'app pubblica non deve più mostrare l\'evento sospeso: ' + JSON.stringify(await pp.evaluate(() => window.AGR.archivio()))); }
      e.note.push('sistemazione a passi: ' + passi + ' richieste «allinea» per 71 file; sospensione con 70 quadranti da riscrivere finita con «non è più sulla mappa»');
    }

    /* 7 */
    if (finte.length) err('fuori dal banco le app hanno chiesto le cose finte del repository: ' + [...new Set(finte)].slice(0, 4).join(', '));
    if (fermate.length) err('il browser ha fermato richieste verso gli sportelli o la zona degli eventi: ' + [...new Set(fermate)].slice(0, 4).join(' · '));
    const troppi = viaggi.filter(v => v.richieste > TETTO || v.insieme > INSIEME);
    if (troppi.length) err('richieste che superano il tetto di Bunny (' + TETTO + ' al magazzino per richiesta, ' + INSIEME + ' insieme): ' + JSON.stringify(troppi.slice(0, 4)));
    for (const quale of ['eventi', 'archivio', 'segnalazioni']) if (!viaggi.some(v => v.quale === quale && v.metodo === 'POST' && v.stato === 200)) err('lo sportello «' + quale + '» non ha mai risposto 200 a un pacchetto: ' + JSON.stringify(viaggi.filter(v => v.quale === quale).slice(0, 4)));
    const massimo = quale => Math.max(0, ...viaggi.filter(v => v.quale === quale).map(v => v.richieste));
    e.note.push('richieste arrivate agli sportelli: ' + viaggi.length + ' (eventi ' + viaggi.filter(v => v.quale === 'eventi').length + ', archivio ' + viaggi.filter(v => v.quale === 'archivio').length + ', segnalazioni ' + viaggi.filter(v => v.quale === 'segnalazioni').length + ')');
    e.note.push('richieste al magazzino per una richiesta, al più: eventi ' + massimo('eventi') + ', archivio ' + massimo('archivio') + ', segnalazioni ' + massimo('segnalazioni') + ' (tetto di Bunny: ' + TETTO + ')');
    e.note.push('file nel magazzino dopo il primo evento: ' + pubblici.length + ' nello spazio degli eventi, ' + riservati.length + ' nello spazio riservato');
  } finally { await browser.close(); await s.chiudi(); }
  return e;
}

module.exports = { prova };
eseguiDaSola(module, prova);
