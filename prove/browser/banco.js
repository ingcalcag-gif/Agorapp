/* Prova nel browser: il banco di prova, dentro e fuori (11/12/2026, giorno 3 della Fase 2: voci T-064 e T-074;
   sorgenti/moduli/banco.js; la regola senza browser è in prove/banco.js).

   Dall'11/12/2026 la configurazione porta gli indirizzi veri del servizio. Questa prova apre le due app in due posti.

   A. Fuori dal banco: le app servite come le porta il fattorino nello spazio delle prove, in /prove/<ramo>/<app>/,
      senza la cartella dist. Lì l'app pubblica chiede gli eventi e la mappa agli indirizzi veri della configurazione
      (le richieste sono bloccate: nessun servizio riceve nulla) e non tocca le cose finte del repository, anche se il
      server le offre; non mostra nessun evento inventato; non c'è nessuno sportello di prova; non chiede la cassetta
      del banco (dist/banco/cassetta.js, 15/12/2026: il codice dello sportello di prova uscito dall'app pubblica,
      difetto C-11), che il server offre come farebbe githack. L'app della redazione
      dice «Pacchetti firmati allo sportello» e non offre lo sportello di prova, né in Pubblicazione né in Archivio.
      Con i servizi veri irraggiungibili l'app non si rompe: nessun errore nella pagina.
   B. Sul banco: le stesse app servite dal repository, in /dist/<app>/. Lì l'app pubblica legge gli eventi inventati e la
      mappa di prova del repository e non chiede nulla a nessun indirizzo del servizio; l'app della redazione ha lo
      sportello di prova. Nemmeno qui un telefono nuovo chiede la cassetta: l'app pubblica la chiede soltanto quando in
      quel browser lo sportello di prova ha già un archivio finto (lo prova prove/browser/sportello.js), e l'app della
      redazione non la chiede mai, perché quel codice ce l'ha nel montaggio.
   Tutto è inventato; nessuna richiesta esce dal computer della prova. */
'use strict';
const { esito, eseguiDaSola, config } = require('../comune.js');
const { playwright, server, apri, pausa, eventiCaricati, ZONA_ARCHIVIO } = require('./comune.js');

const F = '#foglio-slot ';
const FUORI = '/prove/ramo-inventato/';

async function prova() {
  const e = esito('Banco di prova: dentro e fuori (browser)');
  const pw = playwright();
  if (!pw) { e.saltata = true; e.note.push('Playwright non installato: npm ci in prove/ (su GitHub Actions gira sempre)'); return e; }
  const err = t => e.errori.push(t);
  const ind = config().indirizzi || {};
  const VERI = Object.fromEntries(Object.entries(ind).filter(([k, v]) => v && k !== 'ricerca_indirizzi').map(([k, v]) => [new URL(v).host, k]));

  /* Apre un'app e annota: le richieste verso i nomi veri del servizio, quelle verso le cose finte del repository, gli
     errori della pagina. */
  async function apriApp(uscita, base) {
    const s = await server(uscita, base ? { base } : {}), { browser, ctx } = await apri(pw, { dl_guida: '1' });
    const vere = [], finte = [], cassetta = [], errori = [];
    ctx.on('request', r => {
      const u = new URL(r.url());
      if (u.host in VERI) vere.push(VERI[u.host] + u.pathname);
      else if (/^127\.0\.0\.1(:\d+)?$/.test(u.host) && u.pathname.includes('/dist/banco/')) cassetta.push(u.pathname);
      else if (/^127\.0\.0\.1(:\d+)?$/.test(u.host) && (u.pathname.includes(ZONA_ARCHIVIO) || u.pathname.includes('/mappa/prova/') || u.pathname.includes('/prova/sportello/'))) finte.push(u.pathname);
    });
    const p = await ctx.newPage();
    p.on('pageerror', y => errori.push(y.message));
    await p.goto(s.url + 'index.html'); await p.waitForSelector('[data-az="elenco"]');
    return { s, browser, p, vere, finte, cassetta, errori, chiudi: async () => { await browser.close(); await s.chiudi(); } };
  }
  const tocca = async (p, sel, dove) => { const l = p.locator(sel).first(); if (!(await l.count())) { err(`${dove}: non trovo ${sel}`); return false; }
    try { await l.click({ timeout: 15000 }); } catch (x) { err(`${dove}: non riesco a toccare ${sel}`); return false; } await pausa(500); return true; };
  const foglio = p => p.locator(F).innerText().catch(() => '');

  /* ---------- A. fuori dal banco ---------- */
  let a = await apriApp('pubblica', FUORI + 'pubblica/');
  try {
    await pausa(3000);
    const dove = await a.p.evaluate(() => window.AGR.dove());
    const stato = await a.p.evaluate(() => window.AGR.archivio());
    if (dove.banco !== '') err('fuori dal banco: l\'app si crede sul banco di prova (' + dove.banco + ')');
    if (dove.eventi !== ind.eventi + '/') err('fuori dal banco: gli eventi si devono leggere da ' + ind.eventi + '/ (trovato «' + dove.eventi + '»)');
    if (dove.mappa !== ind.mappa + '/') err('fuori dal banco: la mappa si deve leggere da ' + ind.mappa + '/ (trovato «' + dove.mappa + '»)');
    if (dove.sportelloProva !== '') err('fuori dal banco: lo sportello di prova non deve esistere (' + dove.sportelloProva + ')');
    if (!a.vere.includes('eventi/indice.json')) err('fuori dal banco: l\'app non ha chiesto l\'indice degli eventi all\'indirizzo vero (richieste: ' + (a.vere.join(', ') || 'nessuna') + ')');
    if (!a.vere.includes('mappa/mappa.json')) err('fuori dal banco: l\'app non ha chiesto mappa.json all\'indirizzo vero (richieste: ' + (a.vere.join(', ') || 'nessuna') + ')');
    const altre = a.vere.filter(x => !/^(eventi|mappa)\//.test(x));
    if (altre.length) err('fuori dal banco: l\'app pubblica, appena aperta, ha chiesto qualcosa a un indirizzo che non è eventi né mappa: ' + [...new Set(altre)].join(', '));
    if (a.finte.length) err('fuori dal banco: l\'app ha chiesto le cose finte del repository: ' + [...new Set(a.finte)].slice(0, 4).join(', '));
    if (stato.pubblici !== 0 || stato.finto) err('fuori dal banco: l\'app mostra eventi che non vengono dall\'archivio vero: ' + JSON.stringify(stato));
    if (a.cassetta.length) err('fuori dal banco: l\'app pubblica ha chiesto la cassetta del banco: ' + a.cassetta[0]);
    if (a.errori.length) err('fuori dal banco, con i servizi irraggiungibili, la pagina dell\'app pubblica ha dato errore: ' + a.errori.slice(0, 2).join(' | '));
    e.note.push('fuori dal banco, app pubblica: richieste verso ' + [...new Set(a.vere)].join(', '));
  } finally { await a.chiudi(); }

  a = await apriApp('redazione', FUORI + 'redazione/');
  try {
    await pausa(800);
    const dove = await a.p.evaluate(() => window.AGR.dove());
    if (dove.banco !== '' || dove.sportelloProva !== '') err('fuori dal banco: l\'app della redazione si crede sul banco di prova: ' + JSON.stringify(dove));
    if (await tocca(a.p, '#badgeRed', 'redazione fuori dal banco, strumenti') && await tocca(a.p, F + '[data-az="pubblica"]', 'redazione fuori dal banco, pubblicazione')) {
      await pausa(800);
      const t = await foglio(a.p);
      if (!/Pacchetti firmati allo sportello/.test(t)) err('fuori dal banco: «Pubblicazione» deve dire «Pacchetti firmati allo sportello» (trovato: «' + t.replace(/\s+/g, ' ').slice(0, 160) + '»)');
      if (/Sportello di prova/i.test(t)) err('fuori dal banco: «Pubblicazione» offre lo sportello di prova');
    }
    await a.p.goto(a.s.url + 'index.html'); await a.p.waitForSelector('[data-az="elenco"]'); await pausa(400);
    if (await tocca(a.p, '#badgeRed', 'redazione fuori dal banco, strumenti') && await tocca(a.p, F + '[data-az="archivio"]', 'redazione fuori dal banco, archivio')) {
      await pausa(800);
      const t = await foglio(a.p);
      if (/Sportello di prova/i.test(t)) err('fuori dal banco: «Archivio» offre lo sportello di prova');
    }
    if (a.finte.length) err('fuori dal banco: l\'app della redazione ha chiesto le cose finte del repository: ' + [...new Set(a.finte)].slice(0, 4).join(', '));
    if (a.cassetta.length) err('fuori dal banco: l\'app della redazione ha chiesto la cassetta del banco: ' + a.cassetta[0]);
    if (a.errori.length) err('fuori dal banco, con i servizi irraggiungibili, la pagina dell\'app della redazione ha dato errore: ' + a.errori.slice(0, 2).join(' | '));
    e.note.push('fuori dal banco, app della redazione: richieste verso ' + ([...new Set(a.vere)].join(', ') || 'nessun indirizzo del servizio'));
  } finally { await a.chiudi(); }

  /* ---------- B. sul banco ---------- */
  a = await apriApp('pubblica');
  try {
    const arrivati = await eventiCaricati(a.p);
    await pausa(1500);
    const radice = new URL('../../', a.s.url).href;
    const dove = await a.p.evaluate(() => window.AGR.dove());
    const stato = await a.p.evaluate(() => window.AGR.archivio());
    if (dove.banco !== radice) err('sul banco: la radice del repository deve essere ' + radice + ' (trovato «' + dove.banco + '»)');
    if (dove.eventi !== radice + 'prova/archivio/' || dove.mappa !== radice + 'mappa/prova/' || dove.sportelloProva !== radice + 'prova/sportello/') err('sul banco: eventi, mappa e sportello di prova devono stare nel repository: ' + JSON.stringify(dove));
    if (!arrivati || !stato.pubblici) err('sul banco: gli eventi inventati dell\'archivio di prova non arrivano');
    if (a.vere.length) err('sul banco: l\'app pubblica ha chiesto qualcosa a un indirizzo vero del servizio: ' + [...new Set(a.vere)].join(', '));
    if (!a.finte.some(x => x.includes(ZONA_ARCHIVIO)) || !a.finte.some(x => x.includes('/mappa/prova/'))) err('sul banco: l\'app non ha letto l\'archivio di prova o la mappa di prova del repository');
    if (a.cassetta.length) err('sul banco, su un telefono nuovo: l\'app pubblica ha chiesto la cassetta del banco senza che lo sportello di prova avesse un archivio finto');
    if (a.errori.length) err('sul banco: la pagina dell\'app pubblica ha dato errore: ' + a.errori.slice(0, 2).join(' | '));
    e.note.push('sul banco, app pubblica: ' + stato.pubblici + ' eventi inventati, nessuna richiesta agli indirizzi del servizio');
  } finally { await a.chiudi(); }

  a = await apriApp('redazione');
  try {
    await pausa(800);
    if (await tocca(a.p, '#badgeRed', 'redazione sul banco, strumenti') && await tocca(a.p, F + '[data-az="pubblica"]', 'redazione sul banco, pubblicazione')) {
      await pausa(800);
      const t = await foglio(a.p);
      if (!/Sportello di prova: archivio finto su questo dispositivo/.test(t)) err('sul banco: «Pubblicazione» deve dire «Sportello di prova: archivio finto su questo dispositivo» (trovato: «' + t.replace(/\s+/g, ' ').slice(0, 160) + '»)');
    }
    await a.p.goto(a.s.url + 'index.html'); await a.p.waitForSelector('[data-az="elenco"]'); await pausa(400);
    if (await tocca(a.p, '#badgeRed', 'redazione sul banco, strumenti') && await tocca(a.p, F + '[data-az="archivio"]', 'redazione sul banco, archivio')) {
      await pausa(800);
      const t = await foglio(a.p);
      if (!/Sportello di prova/i.test(t)) err('sul banco: «Archivio» deve usare lo sportello di prova (trovato: «' + t.replace(/\s+/g, ' ').slice(0, 160) + '»)');
    }
    if (a.vere.length) err('sul banco: l\'app della redazione ha chiesto qualcosa a un indirizzo vero del servizio: ' + [...new Set(a.vere)].join(', '));
    if (a.cassetta.length) err('sul banco: l\'app della redazione ha chiesto la cassetta del banco, che ha già nel montaggio');
    if (a.errori.length) err('sul banco: la pagina dell\'app della redazione ha dato errore: ' + a.errori.slice(0, 2).join(' | '));
  } finally { await a.chiudi(); }
  return e;
}

module.exports = { prova };
eseguiDaSola(module, prova);
