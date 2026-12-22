/* Strumenti comuni alle prove automatiche (voce T-005 del piano di adeguamento).
   Le prove usano soltanto i file del repository e dati inventati: nessuna prova contatta servizi esterni. */
'use strict';
const fs = require('fs');
const path = require('path');

const RADICE = path.resolve(__dirname, '..');
const DIST = path.join(RADICE, 'dist');
const USCITE = ['pubblica', 'redazione'];

/* Tutti i file di una cartella, con il percorso relativo alla cartella (barre «/»); salta node_modules. */
function elencaFile(cartella, base = cartella) {
  if (!fs.existsSync(cartella)) return [];
  return fs.readdirSync(cartella, { withFileTypes: true }).filter(d => d.name !== 'node_modules').flatMap(d => {
    const p = path.join(cartella, d.name);
    return d.isDirectory() ? elencaFile(p, base) : [path.relative(base, p).split(path.sep).join('/')];
  });
}

/* I file di un'uscita montata, come {percorso: testo}; i file binari (caratteri) come Buffer. */
const TESTO = /\.(html|js|css|txt|json|geojson|md|webmanifest)$/;
function leggiUscita(nome = 'pubblica') {
  const c = path.join(DIST, nome);
  return Object.fromEntries(elencaFile(c).map(f => [f, TESTO.test(f) ? fs.readFileSync(path.join(c, f), 'utf8') : fs.readFileSync(path.join(c, f))]));
}

/* La configurazione, letta come la legge il montaggio. */
const config = () => JSON.parse(JSON.stringify(require(path.join(RADICE, 'sorgenti', 'config.js'))));

/* Numero di riga di una posizione in un testo. */
const riga = (testo, i) => testo.slice(0, i).split('\n').length;

/* Un esito di prova: errori (la prova fallisce), scarti noti (eccezioni con la voce che le chiude), note. */
function esito(nome) {
  return { nome, errori: [], scarti: [], note: [] };
}

/* Esecuzione diretta di un file di prova: stampa l'esito ed esce con 1 se ci sono errori. */
function eseguiDaSola(modulo, prova) {
  if (require.main !== modulo) return;
  /* una prova rimasta in attesa di qualcosa che non arriva mai farebbe finire il programma in silenzio, come se fosse
     riuscita: finché l'esito non è stampato, l'uscita è «non riuscita» (11/12/2026) */
  let finita = false;
  process.on('exit', () => { if (!finita) { console.log('✗ La prova si è interrotta prima della fine: è rimasta in attesa di qualcosa che non è arrivato.'); process.exitCode = 1; } });
  Promise.resolve(prova()).then(e => {
    stampa(e);
    finita = true;
    process.exit(e.errori.length ? 1 : 0);
  }).catch(err => { console.error(err); finita = true; process.exit(1); });
}

function stampa(e) {
  for (const k of ['errori', 'scarti', 'note']) e[k] = [...new Set(e[k])];
  const stato = e.errori.length ? 'NON SUPERATA' : 'superata';
  console.log(`${e.errori.length ? '✗' : '✓'} ${e.nome}: ${stato}` + (e.scarti.length ? ` (${e.scarti.length} scarti noti)` : ''));
  for (const x of e.errori) console.log('    errore: ' + x);
  if (process.argv.includes('--dettagli') || require.main && require.main.filename === __filename) for (const x of e.scarti) console.log('    scarto noto: ' + x);
  for (const x of e.note) console.log('    nota: ' + x);
}

/* Confronta ciò che una prova ha trovato con gli scarti noti (prove/scarti-noti.js).
   trovati: [{chiave, dove, dettaglio}]; uscita: «pubblica» o «redazione» per le prove sulle uscite
   (uno scarto può valere per una sola uscita con uscite: ['pubblica']). Ogni gruppo chiave+dove deve avere uno scarto noto con lo stesso numero
   di casi; uno scarto noto che non trova più nulla è chiuso e va tolto dall'elenco, così l'elenco resta vero. */
function confronta(e, prova, trovati, uscita) {
  const SCARTI = require('./scarti-noti.js').filter(s => s.prova === prova && (!uscita || !s.uscite || s.uscite.includes(uscita)));
  const pre = uscita ? uscita + '/' : '';
  const gruppi = new Map();
  for (const t of trovati) {
    const k = t.chiave + ' @ ' + pre + t.dove;
    if (!gruppi.has(k)) gruppi.set(k, { chiave: t.chiave, dove: t.dove, casi: [] });
    gruppi.get(k).casi.push(t.dettaglio);
  }
  const usati = new Set();
  for (const [k, g] of gruppi) {
    const s = SCARTI.find(x => x.chiave === g.chiave && x.dove === g.dove);
    const esempi = g.casi.slice(0, 3).join(' · ') + (g.casi.length > 3 ? ' …' : '');
    if (!s) { e.errori.push(`${k}: ${g.casi.length} ${g.casi.length === 1 ? 'caso' : 'casi'} (${esempi})`); continue; }
    usati.add(s);
    if (s.volte !== g.casi.length) e.errori.push(`${k}: ${g.casi.length} casi, lo scarto noto ne prevede ${s.volte} (${s.voce}); correggi il codice o aggiorna prove/scarti-noti.js (${esempi})`);
    else e.scarti.push(`${k} ×${s.volte}: ${s.voce}, ${s.motivo}`);
  }
  for (const s of SCARTI) if (!usati.has(s)) e.errori.push(`${s.chiave} @ ${pre}${s.dove}: lo scarto noto (${s.voce}) non si trova più; se la voce l'ha chiuso, togli la riga da prove/scarti-noti.js`);
}

/* Un file montato per Bunny (sportelli/montati/), preparato per partire dentro una prova: le righe «import» escono, e al
   posto del modulo di Bunny che dice allo script dove gira («bunny.net:functions», che fuori da Bunny non esiste) c'è
   un nodo finto di Francoforte. Senza, lo sportello non saprebbe dove gira e rifiuterebbe ogni consegna con il motivo
   «luogo» (13/12/2026, T-065). Gli altri luoghi li prova prove/sportelli-montati.js. */
const CHIEDE_LUOGO = "await import('bunny.net:functions')";
function involucroInFrancoforte(montato) {
  if (montato.split(CHIEDE_LUOGO).length !== 2) throw new Error('il file montato deve chiedere a Bunny dove gira, una volta sola');
  return montato.replace(/^import .*$/gm, '').replace(CHIEDE_LUOGO, "({ server: { id: 1215, zoneCode: 'DE' }, placement: { location: { country: 'DE', latitude: 50.1, longitude: 8.7 } } })");
}

/* Un magazzino finto al posto dell'archiviazione di Bunny, e gli sportelli montati (sportelli/montati/, cioè i file che
   si incollano su Bunny) fatti partire dentro la prova e allacciati a quel magazzino (15/12/2026, T-065).
   Serve a provare il giro intero come avviene davvero: l'app chiama lo sportello montato, lo sportello legge e scrive
   nel magazzino con le richieste che farebbe a Bunny (stessi indirizzi, stessa intestazione con la password dello
   spazio, stesse risposte: 201 a chi scrive, 404 a chi legge un file che non c'è, l'elenco di una cartella senza le
   sottocartelle). Il magazzino conta le richieste: Bunny ne ammette al più 50 per ogni richiesta ricevuta da uno
   script, 10 insieme.

   magazzinoFinto(amb) → {file, amb, archiviazione, conto, azzera, rifiuta}: file è la Map «/<spazio>/<percorso>» →
   testo; rifiuta è un insieme di nomi di spazi che rispondono 401 a ogni richiesta, come fa Bunny quando la password
   dello spazio consegnata allo script è sbagliata.
   sportelloMontato(quale, magazzino) → {gestore, chiedi}: chiedi(Request) dà la risposta dello sportello e quante
   richieste al magazzino ha fatto per servirla ({risposta, richieste, insieme}). Tutto è inventato: nomi degli spazi
   e password sono parole qualunque, e nessuna richiesta esce dalla prova. */
const AMBIENTE_FINTO = { SPAZIO_EVENTI: 'eventi-inventati', CHIAVE_SPAZIO_EVENTI: 'inventata-uno', SPAZIO_RISERVATO: 'riservata-inventata', CHIAVE_SPAZIO_RISERVATO: 'inventata-due',
  ORIGINE_REDAZIONE: 'https://redazione.example', ORIGINE_APP: 'https://app.example',
  /* lo spazio dei file dell'app della redazione, che legge soltanto il portiere (16/12/2026, sportelli/portiere.js) */
  SPAZIO_APP: 'app-inventata', CHIAVE_SPAZIO_APP: 'inventata-tre' };
/* I centri di n quadranti diversi della griglia degli eventi, tutti dentro una regione ([lat, lng]): servono alle prove
   che devono far cambiare molti file pubblici insieme. Un punto in mare o all'estero farebbe cercare allo sportello la
   costa più vicina a ogni pubblicazione, e la prova durerebbe di più senza provare nulla di più. */
function puntiNeiQuadranti(n) {
  const Q = require('../sorgenti/moduli/quadranti.js'), G = Q.GRIGLIA;
  const regioni = JSON.parse(fs.readFileSync(path.join(RADICE, 'sorgenti', 'dati', 'regioni.json'), 'utf8')).regioni;
  const dentro = (lng, lat, anelli) => { let d = false; for (const a of anelli) for (let i = 0, j = a.length - 1; i < a.length; j = i++) { const [xi, yi] = a[i], [xj, yj] = a[j]; if ((yi > lat) !== (yj > lat) && lng < (xj - xi) * (lat - yi) / (yj - yi) + xi) d = !d; } return d; };
  const punti = [];
  for (let r = 0; r < G.righe && punti.length < n; r++) for (let c = 0; c < G.colonne && punti.length < n; c++) {
    const lat = +(G.sud + (r + 0.5) * G.passo_lat).toFixed(4), lng = +(G.ovest + (c + 0.5) * G.passo_lng).toFixed(4);
    if (regioni.some(x => x.poligoni.some(pol => dentro(lng, lat, pol)))) punti.push([lat, lng]);
  }
  if (punti.length < n) throw new Error('puntiNeiQuadranti: la griglia ha soltanto ' + punti.length + ' quadranti con il centro dentro una regione');
  return punti;
}

/* Il magazzino finto fa come Bunny anche per il tetto (15/12/2026): uno script può fare al più 50 richieste verso
   l'esterno per ogni richiesta che riceve, e la cinquantunesima è respinta. conto.richieste: le richieste fatte per la
   richiesta in corso (le azzera sportelloMontato a ogni consegna); conto.picco: il massimo visto; conto.oltre: quante
   richieste sono state respinte perché oltre il tetto (in una prova che riesce, zero). opzioni.tetto: 0 per non
   averlo. M.prima(percorso, metodo, n): se c'è, viene chiamata prima di rispondere; può restituire una risposta al
   posto di quella vera (un intoppo passeggero: 503) o lanciare un errore (l'archiviazione che non risponde). */
function magazzinoFinto(amb = {}, opzioni = {}) {
  const AMB = Object.assign({}, AMBIENTE_FINTO, amb), file = new Map(), rifiuta = new Set();
  const TETTO = opzioni.tetto === undefined ? 50 : opzioni.tetto;
  const conto = { richieste: 0, insieme: 0, massimoInsieme: 0, picco: 0, oltre: 0 };
  const azzera = () => { conto.richieste = 0; conto.massimoInsieme = 0; };
  const password = k => k.startsWith('/' + AMB.SPAZIO_EVENTI + '/') ? AMB.CHIAVE_SPAZIO_EVENTI : k.startsWith('/' + AMB.SPAZIO_RISERVATO + '/') ? AMB.CHIAVE_SPAZIO_RISERVATO
    : k.startsWith('/' + AMB.SPAZIO_APP + '/') ? AMB.CHIAVE_SPAZIO_APP : null;
  const M = { file, amb: AMB, conto, azzera, rifiuta, prima: null, tetto: TETTO };
  async function archiviazione(u, o = {}) {
    conto.richieste++; conto.insieme++; conto.massimoInsieme = Math.max(conto.massimoInsieme, conto.insieme);
    try {
      await new Promise(r => setTimeout(r, 0));   // come una richiesta vera, la risposta non arriva nello stesso istante
      if (TETTO && conto.richieste > TETTO) { conto.oltre++; throw new Error('fetch limit reached'); }
      conto.picco = Math.max(conto.picco, conto.richieste);
      const url = new URL(u), k = decodeURIComponent(url.pathname), m = (o.method || 'GET').toUpperCase();
      if (url.protocol !== 'https:' || url.hostname !== (AMB.SERVER_SPAZIO || 'storage.bunnycdn.com') || !password(k) || (o.headers || {}).AccessKey !== password(k) || rifiuta.has(k.split('/')[1])) return new Response('{"HttpCode":401,"Message":"Unauthorized"}', { status: 401 });
      if (M.prima) { const x = await M.prima(k, m, conto.richieste); if (x) return x; }
      if (m === 'PUT') { file.set(k, String(o.body)); return new Response('{"HttpCode":201,"Message":"File uploaded."}', { status: 201 }); }
      if (m === 'DELETE') return file.delete(k) ? new Response('{"HttpCode":200,"Message":"File deleted successfully."}', { status: 200 }) : new Response('{"HttpCode":404,"Message":"Object Not Found"}', { status: 404 });
      if (k.endsWith('/')) return new Response(JSON.stringify([...file.keys()].filter(x => x.startsWith(k) && !x.slice(k.length).includes('/')).map(x => ({ ObjectName: x.slice(k.length), IsDirectory: false }))), { status: 200 });
      return file.has(k) ? new Response(file.get(k), { status: 200 }) : new Response('{"HttpCode":404,"Message":"Object Not Found"}', { status: 404 });
    } finally { conto.insieme--; }
  }
  M.archiviazione = archiviazione;
  return M;
}
/* opzioni.orologio: una funzione che dà l'ora in millisecondi; lo sportello montato la vede come il suo orologio.
   opzioni.senzaPause: le pause prima di ritentare una richiesta respinta (sportelli/deposito-bunny.js) non si aspettano.
   opzioni.console: i registri dello script al posto di quelli della prova (prove/chi-scrive.js li spia).
   opzioni.cambia: una funzione che riceve il codice montato e lo restituisce cambiato, per mettere apposta un guasto. */
async function sportelloMontato(quale, magazzino, opzioni = {}) {
  const vm = require('vm');
  const { montaSportello } = await import('../strumenti/monta-sportello.mjs');
  let gestore = null;
  const mondo = { BunnySDK: { net: { http: { serve: f => { gestore = f; } } } }, process: { env: magazzino.amb }, fetch: magazzino.archiviazione, Response, Request, Headers, crypto: globalThis.crypto, TextEncoder, TextDecoder, atob, btoa, URL, Intl, console: opzioni.console || console, setTimeout };
  mondo.self = mondo;
  if (opzioni.senzaPause) mondo.setTimeout = f => setTimeout(f, 0);
  if (opzioni.orologio) { const o = opzioni.orologio; mondo.Date = class extends Date { constructor(...a) { if (a.length) super(...a); else super(o()); } static now() { return o(); } }; }
  const codice = involucroInFrancoforte(montaSportello(quale));
  vm.runInNewContext(opzioni.cambia ? opzioni.cambia(codice) : codice, mondo);
  if (typeof gestore !== 'function') throw new Error('lo sportello montato «' + quale + '» non consegna a Bunny la funzione che riceve le richieste');
  /* una richiesta alla volta: così le richieste al magazzino contate sono quelle di questa richiesta */
  let coda = Promise.resolve();
  const chiedi = richiesta => { const r = coda.then(async () => { magazzino.azzera(); const risposta = await gestore(richiesta); return { risposta, richieste: magazzino.conto.richieste, insieme: magazzino.conto.massimoInsieme }; }); coda = r.catch(() => {}); return r; };
  return { gestore, chiedi };
}

module.exports = { involucroInFrancoforte, CHIEDE_LUOGO, RADICE, DIST, USCITE, elencaFile, leggiUscita, config, riga, esito, eseguiDaSola, stampa, confronta, AMBIENTE_FINTO, magazzinoFinto, sportelloMontato, puntiNeiQuadranti };
