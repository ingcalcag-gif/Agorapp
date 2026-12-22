/* Prova: lo strumento che controlla le porte chiuse (strumenti/controlla-porte.mjs; 22/12/2026, voce T-067; libro
   mastro, §§ 2.4 e 3.11; documento: docs/porte-chiuse.md), senza rete.

   Lo strumento contatta i servizi veri e parte soltanto su ordine. Qui gli si mette davanti una Bunny finta: i tre
   sportelli e il portiere montati, veri, con il loro magazzino finto, e le zone di consegna con le regole del pannello.
   1. Con tutto a posto ogni controllo passa, e il giro non scrive nulla nell'archiviazione, non manda nessuna password e
      non chiede mai un indirizzo fuori da quelli del servizio e di Bunny.
   2. Con una porta aperta apposta, una alla volta, lo strumento la trova e dice quale: è la parte che conta.
   3. Il foglio d'ordine: vale soltanto se l'invio lo ha cambiato, sul ramo che nomina, mai su main. Nel repository il
      foglio che arriva in «adeguamento» non ordina nulla.
   4. Il lavoro di GitHub (.github/workflows/porte.yml): spento senza la variabile, senza segreti, mai da main; e la
      prova automatica (prove.yml) non lancia lo strumento. */
'use strict';
const fs = require('fs'), path = require('path');
const { RADICE, config, esito, eseguiDaSola, magazzinoFinto, sportelloMontato } = require('./comune.js');

const cfg = config(), PORTIERE = 'https://redazione-prove.particity.it', PROVE = 'prove.particity.it', RAMO = 'adeguamento';
const DAVANTI = '/prove/' + RAMO + '/';

/* Bunny finta. guasto: che cosa è stato lasciato aperto (vuoto = tutto a posto). */
async function bunnyFinta(guasto = '') {
  const I = await import('../strumenti/intestazioni.mjs'), H = { pubblica: I.intestazioniVere('pubblica'), redazione: I.intestazioniVere('redazione') };
  const mag = magazzinoFinto({ ORIGINE_REDAZIONE: guasto === 'origine vecchia' ? 'https://' + PROVE : PORTIERE, ORIGINE_APP: 'https://' + PROVE,
    ORIGINE: PORTIERE, SEGRETO_SESSIONI: 'segreto-inventato-delle-sessioni-0123456789abcdef', RADICE_APP: '/prove/*/redazione/', CARTELLA_PORTIERE: 'portiere-prove' });
  const A = mag.amb, scritture = [];
  mag.file.set('/' + A.SPAZIO_RISERVATO + '/chiavi.json', '{"ammesse":[],"revocate":[]}');
  for (const f of ['index.html', 'app.js', 'moduli.js', 'sw.js', 'ingresso/index.html']) mag.file.set('/' + A.SPAZIO_APP + DAVANTI + 'redazione/' + f, 'file inventato');
  mag.prima = (k, m) => { if (m !== 'GET') scritture.push(m + ' ' + k); return null; };
  const cambia = c => guasto === 'sportello fuori dall\'Unione' ? c.replace("country: 'DE'", "country: 'US'") : guasto === 'sportello vecchio' ? c.replace(/(const VERSIONE_SPORTELLO = ")[0-9a-f]{12}"/, '$1000000000000"') : c;
  const sp = {};
  for (const [quale, host] of [['pubblicazione', 'sportello-eventi'], ['segnalazioni', 'sportello-segnalazioni'], ['archivio', 'sportello-archivio'], ['portiere', 'redazione-prove']])
    sp[host + '.particity.it'] = await sportelloMontato(quale, mag, { senzaPause: true, cambia: quale === 'archivio' ? cambia : guasto === 'portiere vecchio' && quale === 'portiere' ? c => c.replace(/(const VERSIONE_SPORTELLO = ")[0-9a-f]{12}"/, '$1000000000000"') : undefined });
  const chieste = [];
  const r = (stato, testo = '', testa = {}) => new Response(testo, { status: stato, headers: testa });
  const eventi = p => {
    const h = { 'tdm-reservation': '1', 'x-content-type-options': 'nosniff', 'strict-transport-security': 'max-age=31536000; includeSubDomains' };
    if (guasto === 'intestazione persa') delete h['x-content-type-options'];
    if (guasto === 'chiavi tra gli eventi' && p === '/chiavi.json') return r(200, '{"ammesse":[]}', h);
    if (guasto === 'elenco dei file' && p === '/quadranti/') return r(200, '<html><head><title>Index of /quadranti/</title></head></html>', h);
    return p === '/indice.json' ? r(200, '{}', h) : r(404, '', h);
  };
  const prove = p => {
    if (/\/redazione\//.test(p) && guasto !== 'regola mancante') return r(403);
    const quale = p.startsWith(DAVANTI + 'redazione/') ? 'redazione' : p.startsWith(DAVANTI + 'pubblica/') ? 'pubblica' : '';
    return quale && /\.(html|js)$/.test(p) ? r(200, 'file inventato', Object.assign({}, H[quale], { 'X-Robots-Tag': 'noindex, nofollow', 'cdn-cache': guasto === 'zona con la memoria' ? 'HIT' : 'BYPASS' })) : r(404);
  };
  async function rete(u, o) {
    const url = new URL(u), testa = new Headers(o.headers);
    chieste.push({ host: url.hostname, url: String(u), metodo: o.method, password: testa.has('accesskey') || testa.has('authorization') || testa.has('cookie') });
    if (guasto === 'rete ferma' && url.hostname === 'mappa.particity.it') throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNRESET' } });
    if (url.protocol === 'http:') return guasto === 'senza lucchetto' ? r(200, 'in chiaro') : r(301, '', { location: 'https:' + String(u).slice(5) });
    if (url.hostname === 'storage.bunnycdn.com') return guasto === 'spazio riservato aperto' ? r(200, '[{"ObjectName":"chiavi.json"}]') : r(401, '{"HttpCode":401}');
    if (url.hostname === 'eventi.particity.it' || url.hostname === 'particityeventi.b-cdn.net') return eventi(url.pathname);
    if (url.hostname === PROVE || url.hostname === 'particityprove.b-cdn.net') return prove(url.pathname);
    if (url.hostname === 'mappa.particity.it') return r(404);
    if (guasto === 'zona sul riservato' && url.hostname === 'particityriservato.b-cdn.net') return r(200, '{"ammesse":[]}');
    if (guasto === 'portiere scavalcato' && url.hostname === 'redazione-prove.particity.it' && url.pathname.endsWith('/app.js')) return r(200, 'codice della redazione');
    if (sp[url.hostname]) return (await sp[url.hostname].chiedi(new Request(u, { method: o.method, headers: o.headers, body: o.body }))).risposta;
    throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } });
  }
  return { rete, chieste, scritture, mag };
}

/* I guasti: che cosa si lascia aperto, e la riga (o le righe) che lo deve dire. */
const GUASTI = [
  ['regola mancante', /^vecchio indirizzo chiuso, .*: app\.js$/, 'aperta', /chiudiredazione/],
  ['origine vecchia', /^sportello-(eventi|archivio): risponde soltanto/, 'aperta', /ORIGINE_REDAZIONE/],
  ['sportello vecchio', /^sportello-archivio: versione/, 'aperta', /versione 000000000000/],
  ['sportello fuori dall\'Unione', /^sportello-archivio: versione/, 'aperta', /Unione/],
  ['portiere vecchio', /^portiere: la versione/, 'avviso', /000000000000/],
  ['portiere scavalcato', /^portiere, senza via libera: app\.js$/, 'aperta', /ingresso/],
  ['spazio riservato aperto', /^l'archiviazione, senza password/, 'aperta', /password/],
  ['zona sul riservato', /^non ha una zona di consegna: particityriservato$/, 'aperta', /chiavi\.json/],
  ['chiavi tra gli eventi', /^non esce da eventi\.particity\.it: \/chiavi\.json$/, 'aperta', /esce/],
  ['elenco dei file', /^eventi\.particity\.it\/quadranti\/$/, 'aperta', /elenco/],
  ['intestazione persa', /^l'indice degli eventi/, 'aperta', /X-Content-Type-Options/],
  ['zona con la memoria', /^l'app pubblica non arriva in una versione vecchia/, 'aperta', /memoria/],
  ['senza lucchetto', /^senza lucchetto/, 'aperta', /https/],
  ['rete ferma', /^mappa\.particity\.it\/$/, 'non fatto', /ECONNRESET/],
];

async function prova() {
  const e = esito('Controllo delle porte chiuse: lo strumento, il foglio d\'ordine, il lavoro spento');
  const err = t => e.errori.push(t);
  const Z = await import('../strumenti/controlla-porte.mjs');
  const di = x => x.gruppo + ' · ' + x.nome + ' [' + x.esito + '] ' + x.dettaglio;

  /* 1 */
  const B = await bunnyFinta(), buoni = await Z.controlla({ rete: B.rete, cfg });
  for (const x of buoni) if (x.esito !== 'ok') err('con tutto a posto un controllo non passa: ' + di(x));
  if (buoni.length < 40) err('i controlli sono soltanto ' + buoni.length);
  if (B.scritture.length) err('il giro ha scritto nell\'archiviazione: ' + B.scritture.join(', '));
  if (B.chieste.some(x => x.password)) err('il giro ha mandato una password o un lasciapassare');
  const fuori = [...new Set(B.chieste.map(x => x.host))].filter(h => !/(^|\.)particity\.it$/.test(h) && !/^particity-?[a-z]+\.b-cdn\.net$/.test(h) && h !== 'storage.bunnycdn.com');
  if (fuori.length) err('il giro ha contattato indirizzi che non sono del servizio: ' + fuori.join(', '));
  if (B.chieste.some(x => !['GET', 'POST'].includes(x.metodo))) err('il giro deve soltanto leggere e bussare (GET e POST)');
  if (B.chieste.length > 60) err('il giro fa troppe richieste: ' + B.chieste.length);
  const righe = []; if (Z.racconta(buoni, t => righe.push(t)) !== true) err('con tutto a posto l\'esito doveva essere buono');

  /* 2 */
  let visti = 0;
  for (const [guasto, nome, atteso, frase] of GUASTI) {
    const F = await bunnyFinta(guasto), x = await Z.controlla({ rete: F.rete, cfg }), colpite = x.filter(y => nome.test(y.nome));
    if (colpite.length && colpite.every(y => y.esito === atteso && frase.test(y.dettaglio))) visti++;
    else err('porta aperta apposta non riconosciuta, «' + guasto + '»: ' + (colpite.map(di).join(' | ') || 'nessun controllo con questo nome'));
    const ok = Z.racconta(x, () => {}); if (ok !== (atteso === 'avviso')) err('«' + guasto + '»: l\'esito del giro doveva essere ' + (atteso === 'avviso' ? 'buono, con un avviso' : 'cattivo'));
  }
  e.note.push(buoni.length + ' controlli (' + B.chieste.length + ' richieste, nessuna scrittura); porte aperte apposta e viste: ' + visti + ' su ' + GUASTI.length);

  /* 3 */
  const foglio = { ramo: 'ramo-uno', numero: 1 };
  if (Z.ordineValido(foglio, { ramo: 'ramo-uno', cambiato: 'si' }) !== true) err('foglio: un ordine giusto deve valere');
  for (const [nome, f, dove] of [['numero 0', { ramo: 'ramo-uno', numero: 0 }, {}], ['un altro ramo', foglio, { ramo: 'ramo-due' }], ['foglio non cambiato', foglio, { cambiato: 'no' }], ['main', { ramo: 'main', numero: 1 }, { ramo: 'main' }], ['da main con un foglio per un ramo', foglio, { ramo: 'main' }],
    ['numero scritto come testo', { ramo: 'ramo-uno', numero: '1' }, {}], ['foglio vuoto', null, {}]]) if (Z.ordineValido(f, Object.assign({ ramo: 'ramo-uno', cambiato: 'si' }, dove)) === true) err('foglio: «' + nome + '» non deve far partire i controlli');
  const vero = JSON.parse(fs.readFileSync(path.join(RADICE, 'strumenti', 'porte-ordine.json'), 'utf8'));
  if (Z.ordineValido(vero, { ramo: 'adeguamento', cambiato: 'si' }) === true) err('strumenti/porte-ordine.json: il foglio non deve ordinare nulla ad «adeguamento»');

  /* 4 */
  const y = fs.readFileSync(path.join(RADICE, '.github', 'workflows', 'porte.yml'), 'utf8').replace(/^\s*#.*$/gm, '');
  if (!/^ {4}if: vars\.CONTROLLA_PORTE == 'si'$/m.test(y)) err('porte.yml: senza la variabile CONTROLLA_PORTE il lavoro deve restare spento');
  if (/secrets\./.test(y)) err('porte.yml: chi controlla le porte non deve avere segreti');
  if (!/branches-ignore: \[main\]/.test(y) || !/paths: \['strumenti\/porte-ordine\.json'\]/.test(y) || /schedule|workflow_dispatch|pull_request/.test(y)) err('porte.yml: parte soltanto quando un invio cambia il foglio d\'ordine, mai da main');
  if (!/^permissions:\n {2}contents: read$/m.test(y)) err('porte.yml: il lavoro può soltanto leggere il repository');
  if (/run:[^\n]*\$\{\{|^ {10}[^\n]*\$\{\{/m.test(y.slice(y.indexOf('run: |')))) err('porte.yml: nessun valore di GitHub scritto dentro il comando');
  for (const f of ['prove.yml', 'pubblica.yml', 'mappa.yml']) if (/controlla-porte/.test(fs.readFileSync(path.join(RADICE, '.github', 'workflows', f), 'utf8'))) err(f + ': non deve lanciare i controlli sui servizi veri');
  return e;
}

module.exports = { prova };
eseguiDaSola(module, prova);
