/* Prova nel browser: la schermata «Dispositivi» dell'app della redazione (16/12/2026, giorno 5 della Fase 2: fine della
   voce T-065; libro mastro, § 2.4 e § 3.11; documento: docs/accesso-redazione.md).

   L'app della redazione si apre dal repository, cioè sul banco di prova: lì non c'è un portiere davanti all'app, e la
   schermata parla con il portiere di prova che gira nel browser, con la logica di quello vero (sportelli/portiere.js) e
   un elenco finto. I nomi e i dispositivi sono inventati.

   1. Sul banco di prova nessuno chiede l'ingresso: l'app si apre, non c'è una tessera e nulla è fermo. Senza le chiavi
      della Redazione la schermata dice che servono; con le chiavi non ancora consegnate, che il portiere non conosce
      il dispositivo.
   2. Un invito: senza il nome non parte; con il nome compare la parola d'invito, tre parole, e l'invito tra quelli
      aperti. Nell'elenco del portiere non ci sono né la parola né il nome in chiaro.
   3. Un dispositivo finto chiede di entrare con quella parola: la richiesta compare con il nome e con il codice di
      controllo; «Dai il via libera» la porta tra i dispositivi con il via libera, con la scadenza.
   4. Cambia nome, rinnova; «Togli» vuole due tocchi; la riga tolta si cancella.
   5. Un invito si ritira; una richiesta si rifiuta.
   6. I due segreti per chi allaccia il portiere: fatti a caso, diversi a ogni tocco, mai salvati.
   7. Lo storico annota i comandi senza i nomi; sul dispositivo non resta la parola d'invito. */
'use strict';
const { esito, eseguiDaSola } = require('../comune.js');
const { playwright, server, apri, pausa } = require('./comune.js');

const FRASE = 'una frase inventata per la prova';
const NOME = 'Persona inventata, telefono', NOME2 = 'Persona inventata, portatile';

async function prova() {
  const e = esito('Dispositivi: inviti, via libera, rinnovi (browser)');
  const pw = playwright();
  if (!pw) { e.saltata = true; e.note.push('Playwright non installato: npm ci in prove/ (su GitHub Actions gira sempre)'); return e; }
  const err = x => e.errori.push(x);
  const F = '#foglio-slot ';
  const s = await server('redazione'), { browser, ctx } = await apri(pw, { dl_guida: '1' });
  try {
    const p = await ctx.newPage();
    p.on('pageerror', y => err('errore nella pagina: ' + y.message));
    const tocca = async (sel, dove) => { const l = p.locator(sel).first();
      try { await l.waitFor({ timeout: 20000 }); } catch (x) { err(`${dove}: non trovo ${sel}`); return false; }
      try { await l.click({ timeout: 15000 }); } catch (x) { err(`${dove}: non riesco a toccare ${sel}`); return false; } await pausa(350); return true; };
    const testo = () => p.locator(F).innerText().catch(() => '');
    const aspetta = async (re, dove, ms = 30000) => { try { await p.waitForFunction(r => new RegExp(r, 'i').test((document.querySelector('#foglio-slot') || {}).innerText || ''), re.source, { timeout: ms }); return true; }
      catch (x) { err(dove + ': atteso «' + re.source + '», letto «' + ((await testo()) || '').replace(/\s+/g, ' ').slice(-600) + '»'); return false; } };
    const fermo = async () => { for (let i = 0; i < 80; i++) { if (!(await p.locator(F + '.caricamento').count())) return; await pausa(150); } };
    const strumenti = async () => { await p.evaluate(() => window.AGR.chiudi()); await pausa(250); return tocca('#badgeRed', 'strumenti'); };
    const dispositivi = async () => (await strumenti()) && (await tocca(F + '[data-az="dispositivi"]', 'dispositivi')) && (await fermo(), true);
    const elencoPortiere = () => p.evaluate(async () => { const c = await caches.open('prova_sportello'); const k = (await c.keys()).find(r => r.url.endsWith('riservato/portiere/dispositivi.json')); return k ? (await c.match(k)).text() : ''; });

    /* 1 */
    await p.goto(s.url + 'index.html'); await p.waitForSelector('[data-az="elenco"]'); await pausa(600);
    if (await p.locator('#blocco-ingresso').count()) err('banco di prova: l\'app non deve essere ferma');
    const tessera = await p.evaluate(() => new Promise(ok => { const r = indexedDB.open('red_strumenti', 1); r.onupgradeneeded = () => r.result.createObjectStore('voci'); r.onerror = () => ok('errore');
      r.onsuccess = () => { const q = r.result.transaction('voci').objectStore('voci').get('red_ingresso'); q.onsuccess = () => ok(q.result ? 'c\'è' : ''); q.onerror = () => ok('errore'); }; }));
    if (tessera) err('banco di prova: il dispositivo non deve avere una tessera (' + tessera + ')');
    if (!(await dispositivi())) return e;
    await aspetta(/servono le chiavi della Redazione/, 'senza chiavi');
    if (!(await strumenti()) || !(await tocca(F + '[data-az="chiavi"]', 'chiavi'))) return e;
    await pausa(400); await p.fill('#ch-nome', 'Portatile di prova'); await p.fill('#ch-frase', FRASE); await p.fill('#ch-ripeti', FRASE);
    await tocca(F + '[data-az="chiavi-crea"]', 'chiavi, crea');
    try { await p.waitForSelector(F + '[data-az="chiavi-copia"]', { timeout: 20000 }); } catch (x) { err('le chiavi non si creano'); return e; }
    if (!(await dispositivi())) return e;
    await aspetta(/portiere di prova non conosce ancora questo dispositivo/, 'chiavi non consegnate');
    await strumenti(); await tocca(F + '[data-az="pubblica"]', 'pubblicazione');
    await tocca(F + '[data-az="pb-consegna"]', 'consegna delle chiavi'); await aspetta(/accetta la firma di questo dispositivo/, 'chiavi consegnate');
    if (!(await dispositivi())) return e;
    await aspetta(/Portiere di prova[\s\S]*Nuovo invito[\s\S]*Con il via libera · 0[\s\S]*Nessun dispositivo, per ora/, 'elenco vuoto');

    /* 2 */
    await tocca(F + '[data-az="dv-invita"]', 'invito senza nome'); await aspetta(/Scrivi di chi è il dispositivo/, 'invito senza nome');
    await p.fill('#dv-chi', NOME); await p.selectOption('#dv-giorni', '30');
    await tocca(F + '[data-az="dv-invita"]', 'invito'); await fermo();
    if (!(await aspetta(/Parola d’invito per Persona inventata, telefono[\s\S]*Dilla a voce[\s\S]*Inviti aperti · 1/, 'invito creato'))) return e;
    const parola = (await p.locator(F + '.dv-parola').innerText()).trim();
    if (!/^[a-zà-ù]+ [a-zà-ù]+ [a-zà-ù]+$/.test(parola)) err('invito: la parola d\'invito deve essere di tre parole: «' + parola + '»');
    let reg = await elencoPortiere();
    if (!reg) err('portiere di prova: l\'elenco non è stato scritto');
    if (parola.split(' ').some(x => reg.includes(x)) || reg.includes('Persona inventata')) err('portiere di prova: nell\'elenco non devono esserci né la parola d\'invito né il nome in chiaro');

    /* 3 */
    await tocca(F + '[data-az="dv-fingi"]', 'richiesta finta'); await fermo();
    if (!(await aspetta(/dispositivo finto ha chiesto di entrare[\s\S]*Richieste in attesa · 1[\s\S]*Persona inventata, telefono/, 'richiesta in attesa'))) return e;
    const codice = (await p.locator(F + '.dv-codice').first().innerText()).trim();
    if (!/^\d{3} \d{3}$/.test(codice)) err('richiesta: il codice di controllo deve avere sei cifre: «' + codice + '»');
    if (!(await testo()).includes('codice di controllo è ' + codice)) err('richiesta: il codice della richiesta deve essere quello che il dispositivo finto ha mostrato');
    if (/Inviti aperti/i.test(await testo())) err('richiesta: l\'invito usato non deve più essere tra quelli aperti');
    if (/Parola d’invito per/i.test(await testo())) err('richiesta: la parola d\'invito non deve più stare nella pagina');
    await tocca(F + '[data-az="dv-ammetti"]', 'via libera'); await fermo();
    if (!(await aspetta(/Via libera dato fino al[\s\S]*Con il via libera · 1[\s\S]*Persona inventata, telefono[\s\S]*Scade tra 30 giorni/, 'via libera dato'))) return e;
    if (!(await testo()).includes('Codice ' + codice)) err('via libera: la riga del dispositivo deve portare il suo codice di controllo');
    if (/Richieste in attesa/i.test(await testo())) err('via libera: la richiesta non deve più essere in attesa');

    /* 4 */
    await tocca(F + '[data-az="dv-nome"]', 'cambia nome');
    if ((await p.inputValue('#dv-nome').catch(() => '')) !== NOME) err('cambia nome: il campo deve partire dal nome di prima');
    await p.fill('#dv-nome', NOME2); await tocca(F + '[data-az="dv-nome-salva"]', 'salva il nome'); await fermo();
    await aspetta(/Persona inventata, portatile/, 'nome cambiato');
    await tocca(F + '[data-az="dv-rinnova"]', 'rinnova'); await fermo(); await aspetta(/Rinnovato: vale fino al/, 'rinnovato');
    await tocca(F + '[data-az="dv-togli"]', 'togli, primo tocco'); await aspetta(/Tocca ancora per toglierlo/, 'togli, primo tocco');
    if (!/Con il via libera · 1/i.test(await testo())) err('togli: il primo tocco non deve togliere nulla');
    await tocca(F + '[data-az="dv-togli"]', 'togli, secondo tocco'); await fermo();
    await aspetta(/Tolto: quel dispositivo[\s\S]*Con il via libera · 0[\s\S]*Tolti · 1[\s\S]*Persona inventata, portatile/, 'tolto');
    await tocca(F + '[data-az="dv-cancella"]', 'cancella la riga'); await fermo();
    if (/Tolti ·/i.test(await testo())) err('cancella: la riga tolta deve sparire');

    /* 5 */
    await p.fill('#dv-chi', NOME); await tocca(F + '[data-az="dv-invita"]', 'secondo invito'); await fermo(); await aspetta(/Inviti aperti · 1/, 'secondo invito');
    await tocca(F + '[data-az="dv-parola-via"]', 'parola detta'); await fermo();
    if (/Parola d’invito per/i.test(await testo())) err('«Fatto, l\'ho detta»: la parola d\'invito deve sparire dalla pagina');
    await tocca(F + '[data-az="dv-ritira"]', 'ritira'); await fermo(); await aspetta(/Invito ritirato/, 'invito ritirato');
    if (/Inviti aperti/i.test(await testo())) err('ritira: l\'invito non deve più essere aperto');
    await p.fill('#dv-chi', NOME); await tocca(F + '[data-az="dv-invita"]', 'terzo invito'); await fermo();
    await tocca(F + '[data-az="dv-fingi"]', 'seconda richiesta finta'); await fermo(); await aspetta(/Richieste in attesa · 1/, 'seconda richiesta');
    await tocca(F + '[data-az="dv-rifiuta"]', 'rifiuta'); await fermo(); await aspetta(/Richiesta rifiutata/, 'richiesta rifiutata');
    if (/Richieste in attesa/i.test(await testo())) err('rifiuta: la richiesta non deve restare in attesa');

    /* 6 */
    await tocca(F + 'details summary', 'per chi allaccia il portiere'); await tocca(F + '[data-az="dv-segreti"]', 'genera due segreti');
    const segreti = async () => p.locator(F + 'details code.red-id').allInnerTexts();
    const s1 = await segreti(); await tocca(F + '[data-az="dv-segreti"]', 'genera altri due'); const s2 = await segreti();
    if (s1.length !== 2 || s1[0].length !== 48 || s1[1].length !== 32 || !s1.every(x => /^[A-Za-z0-9]+$/.test(x))) err('segreti: devono essere due, di 48 e 32 lettere e cifre: ' + s1.map(x => x.length).join(', '));
    if (s1[0] === s1[1] || s1[0] === s2[0] || s1[1] === s2[1]) err('segreti: devono essere diversi tra loro e a ogni tocco');

    /* 7 */
    const resta = await p.evaluate(async () => {
      const cassa = await caches.open('prova_sportello'); let file = '';
      for (const k of await cassa.keys()) file += await (await cassa.match(k)).text();
      return { memoria: JSON.stringify(Object.assign({}, localStorage)), file };
    });
    reg = await elencoPortiere();
    const ops = JSON.parse(JSON.parse(resta.memoria).red_storico || '[]').map(x => x.op);
    for (const op of ['dispositivo-invita', 'dispositivo-ammetti', 'dispositivo-rinnova', 'dispositivo-togli']) if (!ops.includes(op)) err('storico: manca l\'operazione «' + op + '»');
    if (resta.memoria.includes('Persona inventata')) err('storico: nella memoria del dispositivo non deve restare il nome');
    for (const x of parola.split(' ')) if (resta.memoria.includes('"' + x) || resta.file.includes(x + ' ')) err('sul dispositivo non deve restare la parola d\'invito («' + x + '»)');
    for (const x of s1.concat(s2)) if (resta.memoria.includes(x) || resta.file.includes(x)) err('i segreti generati non devono essere salvati');
    if (/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/.test(reg.replace(/127\.0\.0\.1/g, ''))) err('portiere di prova: l\'elenco non deve contenere indirizzi di rete');
    if (await p.locator('#blocco-ingresso').count()) err('banco di prova: alla fine l\'app non deve essere ferma');
  } finally { await browser.close(); await s.chiudi(); }
  return e;
}

module.exports = { prova };
eseguiDaSola(module, prova);
