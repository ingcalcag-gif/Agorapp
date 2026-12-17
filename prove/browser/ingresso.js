/* Prova nel browser: l'ingresso nell'app della redazione con il portiere davanti (16/12/2026, giorno 5 della Fase 2:
   fine della voce T-065; libro mastro, § 2.4 e § 3.11; documento: docs/accesso-redazione.md).

   Un server locale fa ciò che fa Bunny: riceve ogni richiesta e la passa alla logica vera del portiere
   (sportelli/portiere.js), che consegna i file di dist/redazione/ soltanto a chi ha il lasciapassare. L'elenco dei
   dispositivi sta in un deposito finto in memoria. Chi gestisce i dispositivi è questa prova, con chiavi della Redazione
   fatte al momento: manda al portiere gli stessi pacchetti firmati della schermata «Dispositivi». Tutto è inventato, e
   nessuna richiesta esce dal computer.

   1. Senza lasciapassare: chi apre l'app arriva alla pagina d'ingresso; nessun file dell'app esce; il primo avvio non
      si vede finché il codice non sta tra i segreti.
   2. Primo avvio: codice sbagliato respinto; con quello giusto l'app si apre. Il lasciapassare è un cookie che la
      pagina non può leggere. La tessera sta sul dispositivo e la sua parte segreta non si può esportare.
   3. La copia dell'app (service worker) si prepara passando dal portiere con il lasciapassare: nessun file respinto.
   4. Lasciapassare perso, con la copia dell'app: l'app si apre dalla copia e rientra da sola con la tessera.
   5. Un secondo dispositivo: parola d'invito sbagliata respinta; con quella giusta compare il codice di controllo, lo
      stesso che vede chi approva; dopo il via libera la pagina apre l'app da sola.
   6. Lasciapassare perso, senza la copia dell'app: il portiere rimanda alla pagina d'ingresso, che rientra da sola.
   7. Via libera scaduto: l'app si ferma e lo dice; dopo il rinnovo «Riprova» la riapre.
   8. Dispositivo tolto: l'app si ferma, toglie la sua copia e porta alla pagina d'ingresso, che chiede un nuovo
      invito. Senza la copia dell'app, il portiere rimanda subito alla pagina d'ingresso.
   9. Ogni risposta del portiere dice «non tenere in memoria» e porta le intestazioni di sicurezza. */
'use strict';
const fs = require('fs');
const http = require('http');
const path = require('path');
const { esito, eseguiDaSola, DIST, config } = require('../comune.js');
const { playwright, apri, pausa } = require('./comune.js');
const C = require('../../sorgenti/moduli/chiavi.js');
const P = require('../../sorgenti/moduli/pacchetto.js');
const I = require('../../sorgenti/moduli/ingresso.js');
const PO = require('../../sportelli/portiere.js');
const PAROLE = require('../../sorgenti/moduli/parole-nascosti.js');
const { intestazioni } = require('../../sorgenti/controllo-uscita.js');
const { PAGINA_INGRESSO } = require('../../sorgenti/build.js');

const FRASE = 'una frase inventata per la prova', AVVIO = 'codice-inventato-di-primo-avvio-42';
const APP = path.join(DIST, 'redazione');

/* Il server che fa da Bunny: la logica del portiere davanti ai file di dist/redazione/. */
function serverPortiere() {
  const m = new Map(), diario = [], stato = { avvio: '' };
  const dep = {
    m,
    leggi: async p => (m.has(p) ? m.get(p) : null),
    scrivi: async (p, t) => { m.set(p, String(t)); },
    prendi: async p => {
      if (!p.startsWith('app/')) return null;
      const f = path.normalize(path.join(APP, decodeURIComponent(p.slice(4))));
      if (!f.startsWith(APP) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return null;
      return new Response(fs.readFileSync(f));
    }
  };
  /* su un indirizzo senza lucchetto (succede solo qui) si tolgono le due intestazioni che porterebbero su https */
  const sicure = intestazioni(config(), 'redazione');
  delete sicure['Strict-Transport-Security'];
  sicure['Content-Security-Policy'] = sicure['Content-Security-Policy'].replace(/;\s*upgrade-insecure-requests/, '');
  let portiere = null;
  const s = http.createServer(async (req, res) => {
    const pezzi = []; for await (const x of req) pezzi.push(x);
    const corpo = Buffer.concat(pezzi).toString('utf8'), percorso = new URL(req.url, 'http://x').pathname;
    const r = await portiere.ricevi({ metodo: req.method, percorso, cookie: req.headers.cookie || '', origine: req.headers.origin || '', destinazione: req.headers['sec-fetch-dest'] || '', accetta: req.headers.accept || '',
      lunghezza: Number(req.headers['content-length']) || 0, testo: async () => corpo });
    diario.push({ metodo: req.method, percorso, stato: r.stato, lasciapassare: /(^|;\s*)ingresso=/.test(req.headers.cookie || ''), testa: r.testa });
    res.writeHead(r.stato, r.testa);
    if (r.corpo == null) return res.end();
    if (typeof r.corpo === 'string' || r.corpo instanceof Uint8Array) return res.end(r.corpo);
    res.end(Buffer.from(await new Response(r.corpo).arrayBuffer()));
  });
  return new Promise(ok => s.listen(0, '127.0.0.1', () => {
    const origine = 'http://127.0.0.1:' + s.address().port;
    portiere = PO.crea({ deposito: dep, pacchetto: P, ingresso: I, origine, radice: '/', cartella: 'portiere', segreto: () => 'segreto-inventato-delle-sessioni-0123456789abcdef', primoAvvio: () => stato.avvio, intestazioni: sicure });
    ok({ url: origine + '/', origine, dep, diario, stato, portiere: () => portiere, chiudi: () => new Promise(r => s.close(r)) });
  }));
}

async function prova() {
  const e = esito('Ingresso nell\'app della redazione: portiere, pagina d\'ingresso, tessera (browser)');
  const pw = playwright();
  if (!pw) { e.saltata = true; e.note.push('Playwright non installato: npm ci in prove/ (su GitHub Actions gira sempre)'); return e; }
  const err = x => e.errori.push(x);
  const s = await serverPortiere();
  /* chi gestisce i dispositivi: chiavi della Redazione fatte al momento, ammesse nel file delle chiavi */
  const mk = new Map(), k = C.crea({ deposito: { leggi: async x => mk.get(x), scrivi: async (x, v) => { mk.set(x, v); }, togli: async x => { mk.delete(x); } } });
  await k.genera(FRASE, FRASE, 'Direzione di prova');
  const ks = await k.stato(), pubbliche = await k.pubbliche();
  s.dep.m.set('riservato/chiavi.json', JSON.stringify({ ammesse: [{ dispositivo: 'Direzione di prova', impronta: pubbliche.firma.impronta, pubblica: pubbliche.firma.pubblica }], revocate: [] }));
  const comando = async c => {
    const testo = JSON.stringify(await P.forma(c, { firma: k.firma, dispositivo: { nome: 'Direzione di prova', impronta: ks.firma.impronta } }));
    const r = await s.portiere().ricevi({ metodo: 'POST', percorso: '/ingresso/porta', cookie: '', origine: s.origine, lunghezza: testo.length, testo: async () => testo });
    const j = JSON.parse(r.corpo); if (r.stato !== 200) err('comando «' + c.operazione + '» respinto: ' + r.corpo.slice(0, 200));
    return j;
  };
  const invita = async giorni => { const parola = I.nuovoInvito(PAROLE), sale = I.casuale(16); await comando({ operazione: 'invita', sale, impronta: await I.improntaInvito(sale, parola), giorni, etichetta: await k.registro.cifra('Persona inventata, telefono') }); return parola; };
  const elenco = async () => (await comando({ operazione: 'dispositivi' })).dispositivi;

  const A = await apri(pw, { dl_guida: '1' }, { serviceWorkers: 'allow' }), B = await apri(pw, { dl_guida: '1' });
  /* Qui l'app non è sul banco di prova (il portiere la consegna dalla radice, come su Bunny), quindi conosce gli
     indirizzi veri del servizio. La prova non li deve mai contattare: le richieste della pagina verso altri indirizzi si
     fermano qui; quelle del service worker le ferma il browser, che non risolve nessun nome (prove/browser/comune.js). */
  await A.ctx.route(r => !/^https?:\/\/127\.0\.0\.1(:\d+)?\//.test(r.href), r => r.abort());
  try {
    const pA = await A.ctx.newPage(), pB = await B.ctx.newPage();
    for (const [n, p] of [['primo dispositivo', pA], ['secondo dispositivo', pB]]) p.on('pageerror', y => err(n + ': errore nella pagina: ' + y.message));
    const visibile = async (p, sel, dove, ms = 20000) => { try { await p.waitForSelector(sel, { state: 'visible', timeout: ms }); return true; } catch (x) { err(dove + ': non vedo ' + sel + ' (' + p.url() + ')'); return false; } };
    const appAperta = async (p, dove, ms = 40000) => { try { await p.waitForURL(u => u.pathname === '/' && u.hash === '', { timeout: ms }); await p.waitForSelector('[data-az="elenco"]', { timeout: ms }); return true; } catch (x) { err(dove + ': l\'app non si è aperta (' + p.url() + ')'); return false; } };
    const allaPorta = async (p, dove, ms = 20000) => { try { await p.waitForURL(u => u.pathname === '/ingresso/', { timeout: ms }); return true; } catch (x) { err(dove + ': doveva arrivare alla pagina d\'ingresso (' + p.url() + ')'); return false; } };
    const lasciapassare = async ctx => (await ctx.cookies()).find(c => c.name === 'ingresso');
    const testoDi = (p, sel) => p.locator(sel).innerText().catch(() => '');

    /* 1 */
    await pA.goto(s.url);
    if (!(await allaPorta(pA, 'senza lasciapassare')) || !(await visibile(pA, '#s-invito', 'pagina d\'ingresso'))) return e;
    if (await pA.locator('#s-avvio').isVisible()) err('pagina d\'ingresso: il primo avvio non si deve vedere finché il codice non sta tra i segreti');
    const vietati = await pA.evaluate(async () => { const r = {}; for (const f of ['../app.js', '../moduli.js', '../index.html', '../sw.js', '../config.js', '../avvisi.json', '../lib/caratteri/caratteri.css']) r[f] = (await fetch(f, { cache: 'no-store' })).status; return r; });
    for (const [f, n] of Object.entries(vietati)) if (n !== 403) err('senza lasciapassare «' + f + '» doveva essere vietato: ' + n);
    const diTutti = await pA.evaluate(async () => { const r = {}; for (const f of ['../manifest.webmanifest', '../icone/icona-192.png', '../robots.txt', '../emergenza.json', 'ingresso.css']) r[f] = (await fetch(f, { cache: 'no-store' })).status; return r; });
    for (const [f, n] of Object.entries(diTutti)) if (n !== 200) err('«' + f + '» è di tutti e doveva uscire: ' + n);
    if (await pA.evaluate(() => document.querySelectorAll('input[type="password"]').length)) err('pagina d\'ingresso: nessun campo deve avere la forma di una password (un gestore di password proporrebbe di salvarla)');

    /* 2 */
    s.stato.avvio = AVVIO; await pA.reload();
    if (!(await visibile(pA, '#s-avvio', 'primo avvio aperto'))) return e;
    await pA.fill('#avvio', AVVIO + '-sbagliato'); await pA.click('#b-avvia');
    if (!(await visibile(pA, '#errore', 'codice sbagliato')) || !/non è giusto/.test(await testoDi(pA, '#errore'))) err('primo avvio: un codice sbagliato deve dirlo: «' + (await testoDi(pA, '#errore')) + '»');
    if (await lasciapassare(A.ctx)) err('primo avvio: un codice sbagliato non deve dare il lasciapassare');
    await pA.fill('#avvio', AVVIO); await pA.click('#b-avvia');
    if (!(await appAperta(pA, 'primo avvio'))) return e;
    s.stato.avvio = '';
    const c1 = await lasciapassare(A.ctx);
    if (!c1 || !c1.httpOnly || c1.sameSite !== 'Lax' || c1.path !== '/') err('lasciapassare: deve essere un cookie che la pagina non legge, per questo solo indirizzo: ' + JSON.stringify(c1 && { httpOnly: c1.httpOnly, sameSite: c1.sameSite, path: c1.path }));
    if (await pA.evaluate(() => document.cookie)) err('lasciapassare: la pagina non deve poterlo leggere');
    const tessera = await pA.evaluate(() => new Promise((ok, no) => { const r = indexedDB.open('red_strumenti', 1); r.onerror = () => no(r.error); r.onsuccess = () => { const q = r.result.transaction('voci').objectStore('voci').get('red_ingresso');
      q.onsuccess = async () => { const t = q.result; if (!t) return ok(null); let esportata = false; try { await crypto.subtle.exportKey('pkcs8', t.privata); esportata = true; } catch (x) { esportata = false; }
        ok({ id: t.id, campi: Object.keys(t).sort(), estraibile: t.privata.extractable, esportata, usi: t.privata.usages }); }; }; }));
    if (!tessera) err('tessera: dopo l\'ingresso deve stare sul dispositivo');
    else {
      if (tessera.estraibile !== false || tessera.esportata) err('tessera: la parte segreta non si deve poter esportare');
      if (tessera.campi.join(',') !== 'creato,id,privata,pubblica,v') err('tessera: contiene altro oltre alla chiave, alla sua parte pubblica e al giorno: ' + tessera.campi.join(','));
    }
    const d1 = await elenco();
    if (d1.length !== 1 || d1[0].stato !== 'ammesso' || !d1[0].avvio || (tessera && d1[0].id !== tessera.id)) err('elenco: il primo dispositivo deve comparire con il via libera: ' + JSON.stringify(d1).slice(0, 200));

    /* 3 */
    let pronta = false;
    for (let i = 0; i < 360 && !pronta; i++) { pronta = await pA.evaluate(() => navigator.serviceWorker.getRegistration().then(r => !!(r && r.active && navigator.serviceWorker.controller))).catch(() => false); if (!pronta) await pausa(500); }
    if (!pronta) err('copia dell\'app: il service worker non si è preparato passando dal portiere');
    const copia = Object.keys(JSON.parse((fs.readFileSync(path.join(APP, 'sw.js'), 'utf8').match(/const COPIA = (\{[^;]*\});/) || [])[1] || '{}'));
    if (pronta) {
      const chiesti = new Set(s.diario.filter(x => x.metodo === 'GET' && x.stato === 200).map(x => decodeURIComponent(x.percorso.slice(1)) || 'index.html'));
      const mancanti = copia.filter(f => !chiesti.has(f));
      if (mancanti.length) err('copia dell\'app: ' + mancanti.length + ' file non sono passati dal portiere: ' + mancanti.slice(0, 4).join(', '));
      const respinti = s.diario.filter(x => x.lasciapassare && x.stato === 403);
      if (respinti.length) err('copia dell\'app: con il lasciapassare nessun file doveva essere respinto: ' + respinti.slice(0, 4).map(x => x.percorso).join(', '));
      const nellaCopia = await pA.evaluate(async () => { const c = await caches.open('dl_app'); return (await c.keys()).map(r => new URL(r.url).pathname); });
      for (const f of PAGINA_INGRESSO) if (nellaCopia.includes('/' + f)) err('copia dell\'app: la pagina d\'ingresso («' + f + '») non deve entrare nella copia');
      e.note.push('copia dell\'app preparata dietro il portiere: ' + nellaCopia.length + ' file');
    }

    /* 4 */
    if (pronta) {
      await A.ctx.clearCookies(); await pA.reload();
      if (await appAperta(pA, 'lasciapassare perso, con la copia')) {
        let tornato = null; for (let i = 0; i < 40 && !tornato; i++) { await pausa(250); tornato = await lasciapassare(A.ctx); }
        if (!tornato) err('con la copia dell\'app: l\'app doveva rientrare da sola con la tessera e riavere il lasciapassare');
        if (await pA.locator('#blocco-ingresso').count()) err('con la copia dell\'app: chi ha il via libera non deve essere fermato');
      }
    }

    /* 5 */
    await pB.goto(s.url);
    if (!(await allaPorta(pB, 'secondo dispositivo')) || !(await visibile(pB, '#s-invito', 'secondo dispositivo'))) return e;
    await pB.fill('#invito', 'una'); await pB.click('#b-richiedi');
    if (!/tre parole/.test(await testoDi(pB, '#errore'))) err('invito: una parola sola deve essere fermata dalla pagina');
    await pB.fill('#invito', 'parole del tutto sbagliate'); await pB.click('#b-richiedi');
    if (!(await visibile(pB, '#errore', 'invito sbagliato')) || !/non è giusta/.test(await testoDi(pB, '#errore'))) err('invito: una parola sbagliata deve dirlo: «' + (await testoDi(pB, '#errore')) + '»');
    const parola = await invita(30);
    await pB.fill('#invito', '  ' + parola.toUpperCase() + ' '); await pB.keyboard.press('Enter');
    if (!(await visibile(pB, '#s-attesa', 'richiesta inviata'))) return e;
    const codicePagina = (await testoDi(pB, '#codice')).trim();
    if (!/^\d{3} \d{3}$/.test(codicePagina)) err('codice di controllo: la pagina deve mostrare sei cifre: «' + codicePagina + '»');
    const attesa = (await elenco()).find(x => x.stato === 'attesa');
    if (!attesa) { err('elenco: la richiesta in attesa non compare'); return e; }
    if (await I.codiceDi(attesa.pubblica) !== codicePagina) err('codice di controllo: chi approva vede «' + (await I.codiceDi(attesa.pubblica)) + '», la persona «' + codicePagina + '»');
    if (await k.registro.decifra(attesa.etichetta) !== 'Persona inventata, telefono') err('elenco: il nome della richiesta è quello dell\'invito');
    if (await lasciapassare(B.ctx)) err('in attesa: nessun lasciapassare prima del via libera');
    if ((await pB.evaluate(() => fetch('../app.js', { cache: 'no-store' }).then(r => r.status))) !== 403) err('in attesa: i file restano vietati');
    await comando({ operazione: 'ammetti', dispositivo: attesa.id });
    if (!(await appAperta(pB, 'dopo il via libera la pagina apre l\'app da sola'))) return e;
    if (await pB.locator('#blocco-ingresso').count()) err('dopo il via libera: l\'app non deve essere ferma');
    if (JSON.stringify([...s.dep.m.values()]).includes(parola.split(' ')[0] + ' ' + parola.split(' ')[1])) err('il portiere non deve conservare la parola d\'invito');

    /* 6 */
    await B.ctx.clearCookies(); await pB.goto(s.url);
    if (await appAperta(pB, 'lasciapassare perso, senza la copia')) { if (!(await lasciapassare(B.ctx))) err('senza la copia dell\'app: la pagina d\'ingresso doveva rientrare da sola con la tessera'); }

    /* 7: il via libera del primo dispositivo scade (la data si cambia nel deposito finto; un comando qualunque fa
       rileggere l'elenco al portiere) */
    if (pronta && tessera) {
      const reg = JSON.parse(s.dep.m.get('riservato/portiere/dispositivi.json')); reg.dispositivi.find(x => x.id === tessera.id).scade = Date.now() - 60000;
      s.dep.m.set('riservato/portiere/dispositivi.json', JSON.stringify(reg)); await comando({ operazione: 'nomina', dispositivo: attesa.id, etichetta: null });
      await pA.reload();
      if (await visibile(pA, '#blocco-ingresso', 'via libera scaduto')) {
        if (!/scaduto/.test(await testoDi(pA, '#blocco-ingresso'))) err('scaduto: il riquadro deve dirlo: «' + (await testoDi(pA, '#blocco-ingresso')).slice(0, 160) + '»');
        if (!(await pA.evaluate(() => document.getElementById('app').inert))) err('scaduto: il resto dell\'app non si deve poter usare');
        if (await pA.locator('#blocco-ingresso [data-az="ingresso-rinnova"]').count()) err('scaduto: senza le chiavi della Redazione il dispositivo non può proporsi di rinnovarsi da solo');
        await pA.click('#blocco-ingresso [data-az="ingresso-riprova"]'); await pausa(1500);
        if (!(await pA.locator('#blocco-ingresso').count())) err('scaduto: senza rinnovo «Riprova» non deve riaprire l\'app');
        await comando({ operazione: 'rinnova', dispositivo: tessera.id, giorni: 365 });
        await pA.click('#blocco-ingresso [data-az="ingresso-riprova"]');
        try { await pA.waitForSelector('#blocco-ingresso', { state: 'detached', timeout: 15000 }); } catch (x) { err('scaduto: dopo il rinnovo «Riprova» deve riaprire l\'app'); }
        if (await pA.evaluate(() => document.getElementById('app').inert)) err('scaduto: dopo il rinnovo l\'app si deve poter usare');
      }
    }

    /* 8 */
    await comando({ operazione: 'escludi', dispositivo: attesa.id });
    await pB.goto(s.url);
    if ((await allaPorta(pB, 'tolto, senza la copia')) && (await visibile(pB, '#s-invito', 'tolto, senza la copia'))) {
      if (!/non ha più il via libera/.test(await testoDi(pB, '#stato'))) err('tolto: la pagina d\'ingresso deve dire che serve un nuovo invito: «' + (await testoDi(pB, '#stato')) + '»');
      if ((await pB.evaluate(() => fetch('../app.js', { cache: 'no-store' }).then(r => r.status))) !== 403) err('tolto: i file sono vietati subito');
    }
    if (pronta && tessera) {
      await comando({ operazione: 'escludi', dispositivo: tessera.id });
      await pA.reload();
      if (await visibile(pA, '#blocco-ingresso', 'tolto, con la copia')) {
        if (!/non ha più il via libera/.test(await testoDi(pA, '#blocco-ingresso'))) err('tolto: il riquadro deve dirlo: «' + (await testoDi(pA, '#blocco-ingresso')).slice(0, 160) + '»');
        await pA.click('#blocco-ingresso [data-az="ingresso-porta"]');
        if ((await allaPorta(pA, 'tolto: verso la pagina d\'ingresso')) && (await visibile(pA, '#s-invito', 'tolto: pagina d\'ingresso'))) {
          const resto = await pA.evaluate(async () => ({ sw: !!(await navigator.serviceWorker.getRegistration('../')), file: (await (await caches.open('dl_app')).keys()).length }));
          if (resto.sw || resto.file) err('tolto: la copia dell\'app deve sparire dal dispositivo (service worker: ' + resto.sw + ', file: ' + resto.file + ')');
        }
      }
    }

    /* 9 */
    const senza = s.diario.filter(x => x.testa['cache-control'] !== 'private, no-store'), sicurezza = s.diario.filter(x => !x.testa['content-security-policy'] || x.testa['x-frame-options'] !== 'DENY' || x.testa['x-robots-tag'] !== 'noindex, nofollow');
    if (senza.length) err('risposte senza «private, no-store»: ' + senza.slice(0, 3).map(x => x.percorso).join(', '));
    if (sicurezza.length) err('risposte senza le intestazioni di sicurezza: ' + sicurezza.slice(0, 3).map(x => x.percorso).join(', '));
    e.note.push('richieste passate dal portiere: ' + s.diario.length + '; respinte senza lasciapassare: ' + s.diario.filter(x => x.stato === 403).length);
  } finally { await A.browser.close(); await B.browser.close(); await s.chiudi(); }
  return e;
}

module.exports = { prova };
eseguiDaSola(module, prova);
