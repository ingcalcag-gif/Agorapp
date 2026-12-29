/* Prova: lo strumento che prova il limite dello sportello delle segnalazioni (strumenti/prova-limite.mjs; 29/12/2026,
   voce T-071; libro mastro, § 7.5, misura 3; documento: docs/segnalazioni.md, «La prova del limite»), senza rete.

   Lo strumento contatta il servizio vero e parte soltanto su ordine. Qui gli si mette davanti lo sportello delle
   segnalazioni montato, vero, con un magazzino finto e un orologio finto: il tempo passa soltanto quando lo strumento
   aspetta.
   1. Con tutto a posto: due buste nello stesso istante, poi una ogni quindici secondi; venti accettate, la ventunesima
      rifiutata con «troppe», e lì si ferma. Il giro bussa soltanto allo sportello, non manda password né cookie, fa
      poche richieste; le buste nel magazzino non si leggono, e con la chiave della Redazione si aprono e dicono di
      essere una prova.
   2. Gli scarti messi apposta, uno alla volta: il limite che non scatta, il limite più basso, due buste insieme contate
      per una (scarto ammesso e detto), segnalazioni già arrivate nell'ora (dette nel foglio, oppure no), lo sportello
      senza chiavi, fuori dall'Unione, senza una variabile, un altro servizio a quell'indirizzo, la rete che cade a
      metà (la consegna non si ripete), un'altra origine e un'altra versione (avvisi).
   3. Il foglio d'ordine: vale soltanto se l'invio lo ha cambiato, sul ramo che nomina, mai su main; «gia_mandate» è un
      numero piccolo. Il foglio del repository non ordina nulla ad «adeguamento» né a main.
   4. Il lavoro di GitHub (.github/workflows/limite.yml): spento senza la variabile, senza segreti, mai da main; passo e
      tetto delle consegne stanno nello strumento e non si cambiano dal comando; le prove automatiche e gli altri lavori
      non lanciano lo strumento. */
'use strict';
const fs = require('fs'), path = require('path');
const { RADICE, config, esito, eseguiDaSola, magazzinoFinto, sportelloMontato } = require('./comune.js');
const C = require('../sorgenti/moduli/chiavi.js');
const EL = require('../sorgenti/moduli/elenco-chiavi.js');
const S = require('../sorgenti/moduli/segnalazione.js');
const SS = require('../sportelli/segnalazioni.js');

const cfg = config(), SPORTELLO = new URL(cfg.indirizzi.sportello_segnalazioni).hostname;
const PROVE = 'https://prove.' + new URL(cfg.indirizzi.app_pubblica).hostname;
const FRASE = 'cavallo batteria graffetta corretta';
const depositoChiavi = () => { const m = new Map(); return { leggi: async k => m.get(k), scrivi: async (k, v) => { m.set(k, v); }, togli: async k => { m.delete(k); } }; };

/* Le chiavi della Redazione, fatte al momento una volta sola, e il file chiavi.json che le ammette. */
let redazioneFatta = null;
async function redazione() {
  if (redazioneFatta) return redazioneFatta;
  const k = C.crea({ deposito: depositoChiavi() }); await k.genera(FRASE, FRASE, 'Portatile di prova');
  return (redazioneFatta = { k, chiavi: EL.testo((await EL.ammetti(null, await k.pubbliche())).elenco) });
}
/* Nei giri con uno scarto il compito è leggero, per non far durare la prova: il primo giro lo risolve com'è davvero. */
const LEGGERO = c => c.replace('const LIMITI = { ora: 20, giorno: 100, attesa: 300, bit: 16 };', 'const LIMITI = { ora: 20, giorno: 100, attesa: 300, bit: 4 };');
const conLimite = n => c => LEGGERO(c).replace('{ ora: 20, giorno: 100,', '{ ora: ' + n + ', giorno: 100000,');

/* Lo sportello montato davanti al suo magazzino, la rete finta e l'orologio finto.
   opzioni: cambia (il codice montato con uno scarto), amb (variabili cambiate), senzaChiavi, gia (segnalazioni già
   arrivate nell'ultima ora), rete(url, o, n) (una risposta al posto di quella dello sportello, o un errore), prima. */
async function banco(opzioni = {}) {
  let adesso = Date.parse('2026-12-29T10:00:00.000Z');
  const orologio = () => adesso;
  const mag = magazzinoFinto(Object.assign({ ORIGINE_APP: PROVE, ORIGINE_REDAZIONE: 'https://redazione-prove.particity.it' }, opzioni.amb || {}));
  const RIS = '/' + mag.amb.SPAZIO_RISERVATO + '/', R = await redazione();
  if (!opzioni.senzaChiavi) mag.file.set(RIS + 'chiavi.json', R.chiavi);
  if (opzioni.gia) mag.file.set(RIS + 'segnalazioni/conti.json', JSON.stringify({ arrivi: Array.from({ length: opzioni.gia }, (x, i) => adesso - (i + 1) * 60000) }));
  if (opzioni.prima) mag.prima = opzioni.prima(mag);
  const cambia = opzioni.cambia;
  if (cambia && cambia(montato()) === montato()) throw new Error('lo scarto messo apposta non cambia il codice montato: la prova non proverebbe nulla');
  const sp = await sportelloMontato('segnalazioni', mag, { orologio, senzaPause: true, cambia });
  const chieste = [], attese = [];
  let inViaggio = 0;
  async function rete(u, o = {}) {
    const url = new URL(u), testa = new Headers(o.headers), corpo = String(o.body || '');
    /* insieme: quante richieste erano in viaggio quando questa è partita, lei compresa (lo aggiorna anche chi parte dopo) */
    const questa = { host: url.hostname, metodo: o.method, quando: adesso, consegna: /"operazione":"deposita"/.test(corpo), lucchetto: /"operazione":"lucchetto"/.test(corpo),
      segreti: ['accesskey', 'authorization', 'cookie', 'origin', 'referer'].filter(k => testa.has(k)), segue: o.redirect !== 'manual', insieme: 0 };
    chieste.push(questa); inViaggio++;
    for (const c of chieste.slice(-inViaggio)) c.insieme = Math.max(c.insieme, inViaggio);
    try {
      if (opzioni.rete) { const x = await opzioni.rete(url, o, chieste.filter(c => c.consegna).length); if (x) return x; }
      if (url.protocol !== 'https:' || url.hostname !== SPORTELLO) throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } });
      return (await sp.chiedi(new Request(u, { method: o.method, headers: o.headers, body: o.body }))).risposta;
    } finally { inViaggio--; }
  }
  const attendi = async ms => { attese.push(ms); adesso += ms; };
  const arrivate = () => [...mag.file.entries()].filter(([k]) => k.startsWith(RIS + 'segnalazioni/arrivate/'));
  return { mag, RIS, R, rete, attendi, ora: orologio, chieste, attese, arrivate };
}
let montatoFatto = null;
function montato() { return montatoFatto; }

async function prova() {
  const e = esito('Prova del limite delle segnalazioni: lo strumento, il foglio d\'ordine, il lavoro spento');
  const err = t => e.errori.push(t);
  const Z = await import('../strumenti/prova-limite.mjs');
  montatoFatto = (await import('../strumenti/monta-sportello.mjs')).montaSportello('segnalazioni');
  const giro = async opzioni => { const B = await banco(opzioni); return Object.assign(B, { E: await Z.provaLimite({ rete: B.rete, cfg, attendi: B.attendi, ora: B.ora }) }); };
  const L = Z.LIMITE_ORA;
  if (L !== SS.LIMITI.ora || L !== 20) err('il limite dell\'ora deve essere quello dello sportello (20): ' + L);

  /* 1 */
  const t0 = Date.now(), B = await giro(), E = B.E, G = Z.giudica(E, 0);
  if (E.fermo) err('con tutto a posto il giro non finisce: ' + E.fermo);
  if (!E.rifiuto || E.accettate !== L || E.insieme !== 2 || E.consegne !== L + 1) err('con tutto a posto: attese ' + L + ' accettate (le prime due insieme) e la ' + (L + 1) + 'ª rifiutata; viste ' + E.accettate + ' accettate su ' + E.consegne + ' consegne, insieme ' + E.insieme + ', rifiuto ' + E.rifiuto);
  if (E.passi.length !== L + 1 || E.passi[L].esito !== 'troppe' || E.passi.slice(0, L).some(p => p.esito !== 'accettata') || E.passi.filter(p => p.come === 'insieme').length !== 2) err('con tutto a posto: l\'elenco dei passi non è quello atteso: ' + JSON.stringify(E.passi.map(p => p.esito)));
  if (!G.ok || G.scarto || !/scattato dove doveva/.test(G.frase) || !/contate tutte e due/.test(G.frase)) err('con tutto a posto il giudizio doveva essere buono, senza scarto: ' + G.frase);
  if (E.avvisi.length) err('con tutto a posto non devono esserci avvisi: ' + E.avvisi.join(' | '));
  if (E.versione !== (montato().match(/Versione ([0-9a-f]{12}):/) || [])[1] || !E.nodo || E.nodo.unione !== true || E.origine !== PROVE) err('il giro deve dire versione, nodo e origine dello sportello: ' + JSON.stringify([E.versione, E.nodo, E.origine]));
  /* che cosa ha chiesto, e a chi */
  const fuori = [...new Set(B.chieste.map(x => x.host))].filter(h => h !== SPORTELLO);
  if (fuori.length) err('il giro ha contattato altri indirizzi: ' + fuori.join(', '));
  if (B.chieste.some(x => x.segreti.length)) err('il giro manda password, cookie o altro che dice chi è: ' + [...new Set(B.chieste.flatMap(x => x.segreti))].join(', '));
  if (B.chieste.some(x => !['GET', 'POST'].includes(x.metodo) || x.segue)) err('il giro deve soltanto chiedere e consegnare (GET e POST), senza seguire rimandi');
  const consegne = B.chieste.filter(x => x.consegna), lucchetti = B.chieste.filter(x => x.lucchetto);
  if (consegne.length !== L + 1 || B.chieste.length > Z.CONSEGNE + 6) err('richieste: ' + B.chieste.length + ', di cui ' + consegne.length + ' consegne (attese ' + (L + 1) + ' consegne e poche altre)');
  if (lucchetti.length < 2) err('in un giro di quasi cinque minuti l\'ora del compito va richiesta almeno una seconda volta (richieste del lucchetto: ' + lucchetti.length + ')');
  /* il passo: le prime due insieme, poi mai più vicine di quindici secondi */
  if (consegne[0].quando !== consegne[1].quando || consegne[0].insieme !== 2 || consegne[1].insieme !== 2) err('le prime due consegne devono partire nello stesso istante, senza che la seconda aspetti la risposta della prima');
  if (B.chieste.some(x => x.insieme > 2) || consegne.slice(2).some(x => x.insieme !== 1) || B.chieste.filter(x => !x.consegna).some(x => x.insieme !== 1)) err('dopo le prime due, una richiesta alla volta');
  for (let i = 2; i < consegne.length; i++) if (consegne[i].quando - consegne[i - 1].quando < Z.PAUSA) err('tra la consegna ' + i + ' e la ' + (i + 1) + ' passano meno di ' + Z.PAUSA / 1000 + ' secondi');
  if (B.attese.length !== L - 1 || B.attese.some(ms => ms !== Z.PAUSA)) err('le attese devono essere ' + (L - 1) + ', tutte di ' + Z.PAUSA + ' ms: ' + JSON.stringify(B.attese));
  /* che cosa resta nel magazzino */
  const arrivate = B.arrivate();
  if (arrivate.length !== L) err('nel magazzino dovevano restare ' + L + ' buste: ' + arrivate.length);
  if (arrivate.some(([, t]) => /Prova del limite|inventat|strumento di prova/i.test(t))) err('una busta nel magazzino si legge in chiaro');
  const conti = JSON.parse(B.mag.file.get(B.RIS + 'segnalazioni/conti.json') || '{}');
  if (!Array.isArray(conti.arrivi) || conti.arrivi.length !== L) err('il conto dello sportello doveva avere ' + L + ' arrivi: ' + JSON.stringify(conti).slice(0, 120));
  const numeri = [];
  for (const [, t] of arrivate) {
    let s = null; try { s = await S.apri(JSON.parse(t).busta, B.R.k.segretoSegnalazione); } catch (x) { s = null; }
    const m = s && /^Prova del limite n\. (\d+) del 29\/12\/2026: segnalazione inventata, mandata dallo strumento di prova\. Non riguarda nessun evento: si può togliere\.$/.exec(s.descrizione);
    if (!s || !m || s.motivo !== 'altro' || s.evento.id !== Z.EVENTO.id || s.email !== undefined || s.nome !== undefined) { err('una busta, aperta con la chiave della Redazione, non è la segnalazione inventata attesa: ' + JSON.stringify(s).slice(0, 200)); break; }
    numeri.push(+m[1]);
  }
  if (numeri.sort((a, b) => a - b).join() !== Array.from({ length: L }, (x, i) => i + 1).join()) err('le buste aperte dovevano portare i numeri da 1 a ' + L + ': ' + numeri.join());
  const righe = []; if (Z.racconta(E, G, t => righe.push(t)) !== true) err('con tutto a posto il racconto doveva finire bene');
  if (!righe.some(r => /1 e 2, nello stesso istante: accettata, accettata/.test(r)) || !righe.some(r => new RegExp('^  ' + (L + 1) + ': troppe$').test(r)) || !righe.some(r => /restano 20 segnalazioni inventate/.test(r))) err('il racconto non dice ciò che è successo: ' + righe.join(' / ').slice(0, 400));
  e.note.push('giro buono: ' + B.chieste.length + ' richieste (' + consegne.length + ' consegne, ' + lucchetti.length + ' richieste del lucchetto), ' + E.accettate + ' accettate e poi «troppe»; compiti a 16 bit, ' + (Date.now() - t0) + ' ms');

  /* 2 */
  const contiPersi = mag => { let letture = 0, vecchio = null; return (k, m) => {
    if (m !== 'GET' || !k.endsWith('/segnalazioni/conti.json')) return null;
    letture++;
    if (letture === 1) { vecchio = mag.file.has(k) ? mag.file.get(k) : null; return null; }
    /* la seconda busta legge il conto com'era prima della prima: come due richieste arrivate insieme su due nodi */
    return letture === 2 ? (vecchio === null ? new Response('{"HttpCode":404,"Message":"Object Not Found"}', { status: 404 }) : new Response(vecchio, { status: 200 })) : null;
  }; };
  const SCARTI = [
    ['il limite che non scatta', { cambia: conLimite(2000) }, 0, x => !x.E.fermo && !x.E.rifiuto && x.E.consegne === Z.CONSEGNE && x.E.accettate === Z.CONSEGNE, false, /non è scattato/],
    ['il limite più basso', { cambia: conLimite(5) }, 0, x => x.E.rifiuto && x.E.accettate === 5, false, /non torna: 5 accettate, attese 20/],
    ['due buste insieme contate per una', { cambia: LEGGERO, prima: contiPersi }, 0, x => x.E.rifiuto && x.E.accettate === L + 1 && x.E.insieme === 2 && x.arrivate().length === L + 1, true, /contate per una/],
    ['tre già arrivate, dette nel foglio', { cambia: LEGGERO, gia: 3 }, 3, x => x.E.rifiuto && x.E.accettate === L - 3, true, /17 accettate \(più 3 già arrivate/],
    ['tre già arrivate, non dette', { cambia: LEGGERO, gia: 3 }, 0, x => x.E.rifiuto && x.E.accettate === L - 3, false, /gia_mandate/],
    ['lo sportello senza chiavi', { cambia: LEGGERO, senzaChiavi: true }, 0, x => /non ha il lucchetto/.test(x.E.fermo) && !x.chieste.some(c => c.consegna), false, /Giro non finito/],
    ['lo sportello fuori dall\'Unione', { cambia: c => LEGGERO(c).replace("country: 'DE'", "country: 'US'") }, 0, x => /Unione europea/.test(x.E.fermo) && !x.chieste.some(c => c.consegna) && !x.arrivate().length, false, /Giro non finito/],
    ['lo sportello senza una variabile', { amb: { CHIAVE_SPAZIO_RISERVATO: '' } }, 0, x => /manca una variabile o un segreto: CHIAVE_SPAZIO_RISERVATO$/.test(x.E.fermo) && x.chieste.length === 1, false, /Giro non finito/],
    ['un altro servizio a quell\'indirizzo', { rete: () => new Response('<html>benvenuti</html>', { status: 200 }) }, 0, x => /non risponde lo sportello delle segnalazioni \(200\)/.test(x.E.fermo) && x.chieste.every(c => c.metodo === 'GET'), false, /Giro non finito/],
    ['la rete che cade alla decima consegna', { cambia: LEGGERO, rete: (u, o, n) => { if (n === 10 && /"deposita"/.test(String(o.body || ''))) throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNRESET' } }); return null; } }, 0,
      x => /consegna n\. 10 .*ECONNRESET.*non si sa se è stata contata/.test(x.E.fermo) && x.chieste.filter(c => c.consegna).length === 10 && x.E.accettate === 9, false, /Le consegne accettate fin qui sono 9/],
  ];
  let visti = 0;
  for (const [nome, opzioni, gia, come, buono, frase] of SCARTI) {
    const x = await giro(opzioni), g = Z.giudica(x.E, gia);
    /* lo scarto di una busta si dichiara soltanto quando c'è */
    if (come(x) && g.ok === buono && frase.test(g.frase) && g.scarto === (nome === 'due buste insieme contate per una')) visti++;
    else err('scarto «' + nome + '»: non riconosciuto come atteso (fermo: «' + x.E.fermo + '»; accettate ' + x.E.accettate + ' su ' + x.E.consegne + '; giudizio ' + g.ok + ': ' + g.frase + ')');
    if (x.chieste.some(c => c.segreti.length || c.host !== SPORTELLO)) err('scarto «' + nome + '»: il giro ha bussato altrove o ha mandato qualcosa che dice chi è');
    if (Z.racconta(x.E, g, () => {}) !== buono) err('scarto «' + nome + '»: l\'esito del racconto doveva essere ' + (buono ? 'buono' : 'cattivo'));
  }
  /* gli avvisi: il giro riesce, ma lo dice */
  const altraOrigine = await giro({ cambia: LEGGERO, amb: { ORIGINE_APP: cfg.indirizzi.app_pubblica } });
  if (!Z.giudica(altraOrigine.E, 0).ok || !altraOrigine.E.avvisi.some(a => a.includes('ORIGINE_APP') && a.includes(PROVE) && a.includes(cfg.indirizzi.app_pubblica))) err('con un\'altra origine il giro deve riuscire e avvisare: ' + altraOrigine.E.avvisi.join(' | '));
  const altraVersione = await giro({ cambia: c => LEGGERO(c).replace(/(const VERSIONE_SPORTELLO = ")[0-9a-f]{12}"/, '$1000000000000"') });
  if (!Z.giudica(altraVersione.E, 0).ok || !altraVersione.E.avvisi.some(a => /versione 000000000000, nel repository la [0-9a-f]{12}/.test(a))) err('con un\'altra versione sullo sportello il giro deve riuscire e avvisare: ' + altraVersione.E.avvisi.join(' | '));
  e.note.push('scarti messi apposta e visti: ' + visti + ' su ' + SCARTI.length + '; avvisi per un\'altra origine e un\'altra versione');

  /* 3 */
  const foglio = { ramo: 'ramo-uno', numero: 1 };
  if (Z.ordineValido(foglio, { ramo: 'ramo-uno', cambiato: 'si' }) !== true || Z.ordineValido(Object.assign({ gia_mandate: 4 }, foglio), { ramo: 'ramo-uno', cambiato: 'si' }) !== true) err('foglio: un ordine giusto deve valere');
  for (const [nome, f, dove] of [['numero 0', { ramo: 'ramo-uno', numero: 0 }, {}], ['un altro ramo', foglio, { ramo: 'ramo-due' }], ['foglio non cambiato', foglio, { cambiato: 'no' }], ['main', { ramo: 'main', numero: 1 }, { ramo: 'main' }], ['da main con un foglio per un ramo', foglio, { ramo: 'main' }],
    ['numero scritto come testo', { ramo: 'ramo-uno', numero: '1' }, {}], ['foglio vuoto', null, {}], ['già mandate negative', Object.assign({ gia_mandate: -1 }, foglio), {}], ['già mandate troppe', Object.assign({ gia_mandate: Z.GIA_MASSIME + 1 }, foglio), {}], ['già mandate scritte come testo', Object.assign({ gia_mandate: '2' }, foglio), {}]])
    if (Z.ordineValido(f, Object.assign({ ramo: 'ramo-uno', cambiato: 'si' }, dove)) === true) err('foglio: «' + nome + '» non deve far partire la prova del limite');
  const vero = JSON.parse(fs.readFileSync(path.join(RADICE, 'strumenti', 'limite-ordine.json'), 'utf8'));
  for (const ramo of ['adeguamento', 'main']) if (Z.ordineValido(vero, { ramo, cambiato: 'si' }) === true) err('strumenti/limite-ordine.json: il foglio non deve ordinare nulla a «' + ramo + '»');
  if (vero.ramo === 'adeguamento' || vero.ramo === 'main') err('strumenti/limite-ordine.json: il foglio nomina un ramo di lavoro, mai «adeguamento» o main');

  /* 4 */
  if (Z.PAUSA < 10000 || Z.CONSEGNE > L + 5 || Z.CONSEGNE <= L + 1) err('passo e tetto delle consegne: almeno dieci secondi tra una consegna e l\'altra, e non più di ' + (L + 5) + ' consegne (ora ' + Z.PAUSA + ' ms e ' + Z.CONSEGNE + ')');
  const sorgente = fs.readFileSync(path.join(RADICE, 'strumenti', 'prova-limite.mjs'), 'utf8'), comando = sorgente.slice(sorgente.lastIndexOf('if (process.argv[1]'));
  if (!/await provaLimite\(\);/.test(comando) || /opz\.(pausa|consegne|attendi|rete|tempo)/.test(comando)) err('prova-limite.mjs: dal comando non si cambiano passo, tetto né indirizzo: il giro parte senza opzioni');
  if (/AccessKey|secrets?\b|process\.env/i.test(sorgente.replace(/^\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, ''))) err('prova-limite.mjs: lo strumento non deve conoscere chiavi né leggere l\'ambiente');
  const y = fs.readFileSync(path.join(RADICE, '.github', 'workflows', 'limite.yml'), 'utf8').replace(/^\s*#.*$/gm, '');
  if (!/^ {4}if: vars\.PROVA_LIMITE == 'si'$/m.test(y)) err('limite.yml: senza la variabile PROVA_LIMITE il lavoro deve restare spento');
  if (/secrets\./.test(y)) err('limite.yml: chi prova il limite non deve avere segreti');
  if (!/branches-ignore: \[main\]/.test(y) || !/paths: \['strumenti\/limite-ordine\.json'\]/.test(y) || /schedule|workflow_dispatch|pull_request/.test(y)) err('limite.yml: parte soltanto quando un invio cambia il foglio d\'ordine, mai da main');
  if (!/^permissions:\n {2}contents: read$/m.test(y)) err('limite.yml: il lavoro può soltanto leggere il repository');
  if (!/^concurrency: limite$/m.test(y)) err('limite.yml: un giro alla volta');
  if (/run:[^\n]*\$\{\{|^ {10}[^\n]*\$\{\{/m.test(y.slice(y.indexOf('run: |')))) err('limite.yml: nessun valore di GitHub scritto dentro il comando');
  if (!/node strumenti\/prova-limite\.mjs --davvero --foglio=strumenti\/limite-ordine\.json --ramo="\$RAMO" --cambiato="\$CAMBIATO"$/m.test(y)) err('limite.yml: lo strumento parte soltanto con il foglio d\'ordine, il ramo e il segno del cambiamento');
  for (const f of fs.readdirSync(path.join(RADICE, '.github', 'workflows')).filter(f => f !== 'limite.yml')) if (/prova-limite/.test(fs.readFileSync(path.join(RADICE, '.github', 'workflows', f), 'utf8'))) err(f + ': non deve lanciare la prova del limite sul servizio vero');
  if (/prova-limite\.mjs/.test(fs.readFileSync(path.join(RADICE, 'prove', 'esegui.js'), 'utf8'))) err('prove/esegui.js: lo strumento non è una prova automatica');
  return e;
}

module.exports = { prova };
eseguiDaSola(module, prova);
