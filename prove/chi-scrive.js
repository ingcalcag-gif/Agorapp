/* Prova: che cosa i tre sportelli e il portiere leggono di chi scrive, e che cosa ne lasciano in giro (22/12/2026,
   giorno 6 della Fase 2; voci T-065 e T-067; libro mastro, §§ 2.4, 3.9 e 3.11, voci LM-146 e LM-162; documento:
   sportelli/montati/LEGGIMI.md, «Che cosa lo script legge di chi scrive»).

   Dall'8/12/2026 Bunny consegna a ogni script, insieme alla richiesta, l'oggetto request.bunny: indirizzo di rete,
   Paese, regione, impronta TLS e nodo d'ingresso di chi scrive. Altre notizie stanno nelle intestazioni (il browser, la
   lingua, la pagina di provenienza). La regola: gli script ne leggono soltanto il nodo d'ingresso, per dirlo a chi
   controlla dal browser, e le poche intestazioni che servono a lavorare; non conservano nulla di tutto questo; non
   scrivono nei registri dello script.

   Le prove sportelli-montati.js e portiere.js cercano già nel codice le parole vietate, ma una ricerca di parole non
   vede una lettura fatta per un'altra strada (per esempio «const b = request.bunny; b.country»). Qui il codice si fa
   girare: i quattro file montati ricevono richieste vere, con una spia al posto di request.bunny, delle intestazioni e
   dei registri, e con notizie inventate e riconoscibili su chi scrive.

   1. Le letture: di request.bunny soltanto «pop»; delle intestazioni soltanto quelle dell'elenco LETTE qui sotto.
      Una lettura in più va decisa, scritta qui e nel documento.
   2. Le tracce: nessuna notizia su chi scrive nei file dell'archiviazione, negli indirizzi e nelle intestazioni delle
      richieste all'archiviazione, nelle risposte. Il nodo d'ingresso sta nella risposta a chi controlla dal browser, e
      mai nei file.
   3. I registri dello script: mai toccati.
   Il giro passa per ogni strada: chi apre l'indirizzo dal browser, i controlli del browser, richieste senza capo né
   coda, comandi firmati e firme sbagliate, una segnalazione depositata, un file nell'archivio, il primo ingresso, un
   invito, un dispositivo ammesso e uno respinto, i file dell'app; la configurazione incompleta, un nodo fuori
   dall'Unione, l'archiviazione che respinge.
   4. La prova vede i guasti: con sette letture o tracce messe apposta nei file montati, ognuna fatta in modo da sfuggire
      a una ricerca di parole, la spia le trova tutte. */
'use strict';
const { esito, eseguiDaSola, magazzinoFinto, sportelloMontato } = require('./comune.js');
const C = require('../sorgenti/moduli/chiavi.js'), P = require('../sorgenti/moduli/pacchetto.js'), EL = require('../sorgenti/moduli/elenco-chiavi.js');
const I = require('../sorgenti/moduli/ingresso.js'), S = require('../sorgenti/moduli/segnalazione.js');
const PAROLE = require('../sorgenti/moduli/parole-nascosti.js');
const fs = require('fs'), path = require('path'), nodeCrypto = require('crypto');

/* Le intestazioni che ogni script può leggere, e perché. */
const LETTE = {
  pubblicazione: [],
  archivio: [],
  segnalazioni: ['origin'],                   // l'app pubblica e quella della redazione: a quale delle due rispondere
  portiere: ['cookie',                        // il lasciapassare
    'origin',                                 // da quale indirizzo parte un comando
    'sec-fetch-dest', 'accept',               // se è una pagina che si apre o un file dell'app
    'content-length'],                        // una richiesta troppo lunga si respinge senza leggerla
};
/* Notizie inventate su chi scrive: parole che non possono comparire per caso. L'indirizzo è di quelli riservati agli
   esempi (RFC 5737). «pop» è il nodo d'ingresso, l'unica che gli script possono leggere. */
const POP = 'NODO-INVENTATO';
const DI_CHI_SCRIVE = { ip: '203.0.113.77', clientIp: '203.0.113.78', country: 'paese-inventato', countryCode: 'QZ-inventato', region: 'regione-inventata', state: 'stato-inventato', city: 'citta-inventata',
  asn: 'rete-inventata-64500', ja4: 'ja4-impronta-inventata', ja3: 'ja3-impronta-inventata', tls: 'tls-inventato', mobile: 'telefono-inventato', latitude: 'latitudine-inventata', longitude: 'longitudine-inventata', requestId: 'numero-richiesta-inventato' };
const INTESTAZIONI = { 'x-forwarded-for': '203.0.113.79', 'x-real-ip': '203.0.113.80', 'true-client-ip': '203.0.113.81', forwarded: 'for=203.0.113.82', 'cdn-requestcountrycode': 'QY-inventato', 'cdn-requestid': 'cdn-richiesta-inventata',
  'cdn-loop': 'giro-inventato', via: 'via-inventata', 'user-agent': 'Browser-Inventato/9.9', 'accept-language': 'lingua-inventata', referer: 'https://provenienza-inventata.example/pagina', 'sec-ch-ua': '"Marca-Inventata"', 'sec-ch-ua-platform': 'Sistema-Inventato' };
const VIETATE = Object.values(DI_CHI_SCRIVE).concat(Object.values(INTESTAZIONI));

/* La richiesta spiata: si comporta come quella vera e annota ogni lettura. visto.bunny: i campi di request.bunny;
   visto.testa: le intestazioni; «*» vuol dire che le ha guardate tutte insieme. */
function spia(richiesta, visto) {
  const bunny = new Proxy(Object.assign({ pop: POP }, DI_CHI_SCRIVE), {
    get: (o, k) => { if (typeof k === 'string') visto.bunny.add(k); return o[k]; },
    has: (o, k) => { visto.bunny.add(String(k)); return k in o; },
    ownKeys: o => { visto.bunny.add('*'); return Reflect.ownKeys(o); },
    getOwnPropertyDescriptor: (o, k) => { visto.bunny.add(String(k)); return Reflect.getOwnPropertyDescriptor(o, k); } });
  const testa = new Proxy(richiesta.headers, { get: (h, k) => {
    if (k === 'get' || k === 'has') return n => { visto.testa.add(String(n).toLowerCase()); return h[k](n); };
    if (k === 'getSetCookie') return () => { visto.testa.add('set-cookie'); return h.getSetCookie(); };
    const v = h[k];
    if (typeof v === 'function') return (...a) => { visto.testa.add('*'); return v.apply(h, a); };   // entries, forEach, keys, values, l'iterazione
    return v; } });
  return new Proxy(richiesta, { get: (r, k) => {
    if (k === 'bunny') return bunny;
    if (k === 'headers') return testa;
    /* una copia della richiesta porta con sé tutto: gli script non ne hanno bisogno */
    if (k === 'clone') return () => { visto.testa.add('*'); return r.clone(); };
    const v = r[k]; return typeof v === 'function' ? v.bind(r) : v; } });
}
const depositoChiavi = () => { const m = new Map(); return { leggi: async k => m.get(k), scrivi: async (k, v) => { m.set(k, v); }, togli: async k => { m.delete(k); } }; };
const FRASE = 'cavallo batteria graffetta corretta', AVVIO = 'codice-inventato-di-primo-avvio-42', SEGRETO = 'segreto-inventato-delle-sessioni-0123456789abcdef';
const ORIGINE = 'https://redazione.example', BASE = '/prove/ramo-uno/redazione/', PORTA = BASE + I.PORTA;
const sha = b => nodeCrypto.createHash('sha256').update(b).digest('hex');

/* Le chiavi della Redazione, fatte al momento una volta sola. */
let redazioneFatta = null;
async function redazione() {
  if (redazioneFatta) return redazioneFatta;
  const k = C.crea({ deposito: depositoChiavi() }); await k.genera(FRASE, FRASE, 'Portatile di prova');
  const s = await k.stato(), pubbliche = await k.pubbliche();
  return (redazioneFatta = { k, pubbliche, chiavi: EL.testo((await EL.ammetti(null, pubbliche)).elenco), forma: c => P.forma(c, { firma: k.firma, dispositivo: { nome: 'Portatile di prova', impronta: s.firma.impronta } }) });
}

/* Uno script montato davanti al suo magazzino, con le spie. opzioni: amb (variabili cambiate), cambia (un guasto messo
   apposta), respinge (uno spazio che risponde 401). Restituisce manda(metodo, percorso, corpo, testa) e ciò che si è visto. */
async function banco(quale, opzioni = {}) {
  const R = await redazione(), visto = { bunny: new Set(), testa: new Set() }, registri = [], uscite = [], inviate = [];
  const mag = magazzinoFinto(Object.assign(quale === 'portiere' ? { ORIGINE, SEGRETO_SESSIONI: SEGRETO, RADICE_APP: '/prove/*/redazione/', CARTELLA_PORTIERE: 'portiere-prove', CODICE_PRIMO_AVVIO: AVVIO } : {}, opzioni.amb || {}));
  const A = mag.amb, vera = mag.archiviazione;
  mag.archiviazione = (u, o = {}) => { inviate.push(String(u) + ' ' + JSON.stringify(o.headers || {}) + ' ' + String(o.body || '')); return vera(u, o); };
  mag.file.set('/' + A.SPAZIO_RISERVATO + '/chiavi.json', R.chiavi);
  for (const f of ['index.html', 'app.js', 'ingresso/index.html']) mag.file.set('/' + A.SPAZIO_APP + BASE + f, 'file inventato ' + f);
  if (opzioni.respinge) mag.rifiuta.add(A[opzioni.respinge]);
  const registro = new Proxy({}, { get: (o, k) => (...a) => { registri.push(String(k) + ': ' + a.map(String).join(' ')); } });
  const sp = await sportelloMontato(quale, mag, { senzaPause: true, console: registro, cambia: opzioni.cambia });
  const manda = async (metodo, percorso, corpo, testa) => {
    const h = Object.assign({}, INTESTAZIONI, { origin: ORIGINE, accept: '*/*', 'sec-fetch-dest': 'empty' }, testa || {});
    const x = await sp.chiedi(spia(new Request(ORIGINE + percorso, Object.assign({ method: metodo, headers: h }, corpo === undefined ? {} : { body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo) })), visto));
    const testo = await x.risposta.text(); let j = null; try { j = JSON.parse(testo); } catch (e) { j = null; }
    uscite.push(testo + ' ' + JSON.stringify([...x.risposta.headers]));
    return { stato: x.risposta.status, corpo: j || {}, testo, cookie: x.risposta.headers.get('set-cookie') || '' };
  };
  return { R, A, mag, manda, visto, registri, uscite, inviate };
}

/* I giri. Ognuno controlla di essere arrivato dove doveva: una prova che si ferma alla porta non proverebbe nulla. */
async function giroComune(b, percorso) {
  for (const m of ['GET', 'OPTIONS', 'PUT', 'DELETE']) await b.manda(m, percorso, m === 'PUT' ? 'x' : undefined);
  await b.manda('HEAD', percorso);
  for (const c of ['', 'non è una richiesta', '[]', '{"operazione":"inventata"}', { tipo: 'pacchetto-redazione' }]) await b.manda('POST', percorso, c);
  const p = await b.R.forma({ operazione: b.firmata }), rotto = Object.assign({}, p, { firma: String(p.firma).slice(0, -4) + 'AAAA' });
  await b.manda('POST', percorso, rotto);
  const r = await b.manda('POST', percorso, p);
  await b.manda('POST', percorso, p);   // lo stesso pacchetto due volte
  return r;
}
const GIRI = {
  async pubblicazione(b, manca) {
    b.firmata = 'stato';
    if ((await giroComune(b, '/')).stato !== 200) manca('il comando firmato «stato» doveva passare');
    const tra = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10);
    const evento = { id: 'chiscriveaaaaaaa-provaaaa', titolo: 'Evento inventato', strato: 'musica', inizio: tra + 'T21:00', fine: tra + 'T23:00', luogo: 'Sala inventata', indirizzo: 'Via Inventata 1, Torino', collocazione: 'indirizzo',
      lat: 45.0703, lng: 7.6869, descrizione: 'Evento inventato per la prova.', fonte: { testo: 'Fonte inventata' }, modificato: new Date().toISOString().slice(0, 19) + 'Z' };
    const r = await b.manda('POST', '/', await b.R.forma({ operazione: 'scrivi', pubblica: [evento], registro: { tipo: 'registro-fonti-redazione', v: 1, iv: 'A'.repeat(16), dati: 'AAAA' } }));
    if (r.stato !== 200 || !b.mag.file.has('/' + b.A.SPAZIO_EVENTI + '/indice.json')) manca('la pubblicazione doveva riuscire: ' + r.testo.slice(0, 160));
    for (const c of [{ operazione: 'registro' }, { operazione: 'immagine' }, { operazione: 'allinea' }]) if ((await b.manda('POST', '/', await b.R.forma(c))).stato !== 200) manca('«' + c.operazione + '» doveva passare');
  },
  async archivio(b, manca) {
    b.firmata = 'elenca';
    if ((await giroComune(b, '/')).stato !== 200) manca('il comando firmato «elenca» doveva passare');
    const dati = fs.readFileSync(path.join(__dirname, 'dati', 'archivio', 'allegato-aes256.pdf'));
    const r = await b.manda('POST', '/', { pacchetto: await b.R.forma({ operazione: 'archivia', nome: 'C-0007_risposta.pdf', dimensione: dati.length, impronta: sha(dati) }), dati: dati.toString('base64url') });
    if (r.stato !== 200) manca('il deposito di un allegato doveva riuscire: ' + r.testo.slice(0, 160));
  },
  async segnalazioni(b, manca) {
    b.firmata = 'segnalazioni';
    if ((await giroComune(b, '/')).stato !== 200) manca('il comando firmato «segnalazioni» doveva passare');
    const app = { origin: b.A.ORIGINE_APP }, l = (await b.manda('POST', '/', { porta: 'aperta', operazione: 'lucchetto' }, app)).corpo;
    const s = S.prepara({ id: 'chiscriveaaaaaaa-provaaaa', titolo: 'Evento inventato', motivo: 'annullato', descrizione: 'Prova: la fonte dice che l\'evento è rinviato.' });
    const busta = await S.cifra(s, l.lucchetto.pubblica), compito = await S.risolvi(busta, l.compito.quando, l.compito.bit);
    const r = await b.manda('POST', '/', { porta: 'aperta', operazione: 'deposita', busta, compito }, app);
    if (r.stato !== 200 || ![...b.mag.file.keys()].some(k => k.includes('/segnalazioni/arrivate/'))) manca('la segnalazione inventata doveva essere depositata: ' + r.testo.slice(0, 160));
    await b.manda('POST', '/', { porta: 'aperta', operazione: 'deposita', busta, compito }, { origin: 'https://altro.example' });
    const elenco = await b.manda('POST', '/', await b.R.forma({ operazione: 'segnalazioni' }));
    if ((elenco.corpo.segnalazioni || []).length !== 1) manca('la Redazione doveva leggere la segnalazione');
  },
  async portiere(b, manca) {
    b.firmata = 'dispositivi';
    if ((await giroComune(b, PORTA)).stato !== 200) manca('il comando firmato «dispositivi» doveva passare');
    for (const [p, dest] of [['/', 'document'], [BASE, 'document'], [BASE + 'app.js', 'script'], [BASE + 'ingresso/', 'document'], [BASE.slice(0, -1), 'document'], ['/prove/ramo-uno/pubblica/index.html', 'document']]) await b.manda('GET', p, undefined, { 'sec-fetch-dest': dest });
    await b.manda('GET', BASE, undefined, { 'sec-fetch-dest': '', accept: 'text/html' });
    const dispositivo = () => { const d = { cookie: '' };
      d.c = I.crea({ deposito: depositoChiavi(), porta: ORIGINE + PORTA, origine: ORIGINE, fetch: async (u, o) => { const r = await b.manda('POST', new URL(u).pathname, o.body, d.cookie ? { cookie: d.cookie } : {});
        if (r.cookie) d.cookie = /Max-Age=0/.test(r.cookie) ? '' : r.cookie.split(';')[0]; return new Response(r.testo, { status: r.stato }); } });
      return d; };
    const tenta = f => f().catch(x => ({ rifiuto: x.motivo }));
    const primo = dispositivo(), secondo = dispositivo(), estraneo = dispositivo();
    await tenta(() => estraneo.c.avvia('codice-inventato-ma-sbagliato-00'));
    if ((await tenta(() => primo.c.avvia(AVVIO))).esito !== 'dentro') manca('il primo avvio doveva far entrare');
    if ((await b.manda('GET', BASE + 'app.js', undefined, { cookie: primo.cookie, 'sec-fetch-dest': 'script' })).stato !== 200) manca('con il lasciapassare il file doveva uscire');
    await b.manda('GET', BASE + 'app.js', undefined, { cookie: primo.cookie + 'x' });
    const parola = I.nuovoInvito(PAROLE.PAROLE || PAROLE.parole || PAROLE), sale = I.casuale(16);
    await b.manda('POST', PORTA, await b.R.forma({ operazione: 'invita', sale, impronta: await I.improntaInvito(sale, parola), giorni: 30, etichetta: null }));
    await tenta(() => estraneo.c.richiedi('parole del tutto sbagliate'));
    const chiesto = await tenta(() => secondo.c.richiedi(parola));
    if (chiesto.esito !== 'attesa') manca('la parola d\'invito giusta doveva mettere in attesa: ' + JSON.stringify(chiesto));
    const inAttesa = ((await b.manda('POST', PORTA, await b.R.forma({ operazione: 'dispositivi' }))).corpo.dispositivi || []).find(x => x.stato === 'attesa') || {};
    await b.manda('POST', PORTA, await b.R.forma({ operazione: 'ammetti', dispositivo: inAttesa.id }));
    if ((await tenta(() => secondo.c.entra())).esito !== 'dentro') manca('il dispositivo ammesso doveva entrare');
    await b.manda('POST', PORTA, await b.R.forma({ operazione: 'escludi', dispositivo: inAttesa.id }));
    if ((await tenta(() => secondo.c.entra())).rifiuto !== 'tolto') manca('il dispositivo tolto non doveva rientrare');
    if (!b.mag.file.has('/' + b.A.SPAZIO_RISERVATO + '/portiere-prove/dispositivi.json') || !b.mag.file.has('/' + b.A.SPAZIO_RISERVATO + '/portiere-prove/porta.json')) manca('il portiere doveva aver scritto l\'elenco e i tentativi sbagliati');
  }
};

/* Che cosa hanno visto le spie: un elenco di infrazioni, vuoto se tutto va bene. */
function infrazioni(quale, b) {
  const x = [];
  const bunny = [...b.visto.bunny].filter(k => k !== 'pop'); if (bunny.length) x.push('di request.bunny legge ' + bunny.sort().join(', '));
  const testa = [...b.visto.testa].filter(k => !LETTE[quale].includes(k)); if (testa.length) x.push('legge le intestazioni ' + testa.sort().join(', ').replace('*', '* (tutte insieme)'));
  if (b.registri.length) x.push('scrive nei registri dello script: ' + b.registri[0].slice(0, 80));
  const dove = [['nei file dell\'archiviazione', [...b.mag.file].map(([k, v]) => k + ' ' + v), VIETATE.concat(POP)], ['nelle richieste all\'archiviazione', b.inviate, VIETATE.concat(POP)], ['nelle risposte', b.uscite, VIETATE]];
  for (const [nome, testi, parole] of dove) { const trovate = parole.filter(p => testi.some(t => t.includes(p))); if (trovate.length) x.push('lascia ' + nome + ' ' + trovate.join(', ')); }
  return x;
}

async function prova() {
  const e = esito('Chi scrive a sportelli e portiere: che cosa leggono, che cosa resta');
  const err = t => e.errori.push(t);
  const letture = [];
  for (const quale of Object.keys(GIRI)) {
    /* 1, 2 e 3 */
    const b = await banco(quale); await GIRI[quale](b, m => err('«' + quale + '», il giro non prova ciò che deve: ' + m));
    for (const x of infrazioni(quale, b)) err('«' + quale + '»: ' + x);
    if (!b.visto.bunny.has('pop')) err('«' + quale + '»: la spia non ha visto nemmeno il nodo d\'ingresso: non sta guardando la richiesta giusta');
    for (const k of LETTE[quale]) if (!b.visto.testa.has(k)) err('«' + quale + '»: l\'intestazione «' + k + '» è nell\'elenco di quelle ammesse ma lo script non la legge: va tolta dall\'elenco');
    if (!b.uscite.some(u => u.includes(POP))) err('«' + quale + '»: a chi controlla dal browser deve dire il nodo d\'ingresso');
    letture.push(quale + ': ' + ([...b.visto.testa].sort().join(', ') || 'nessuna intestazione') + ' (' + b.uscite.length + ' richieste)');
    /* le strade storte: configurazione incompleta, nodo fuori dall'Unione, archiviazione che respinge */
    const percorso = quale === 'portiere' ? PORTA : '/';
    for (const [nome, opzioni, motivo] of [['configurazione incompleta', { amb: { CHIAVE_SPAZIO_RISERVATO: '' } }, 'configurazione'], ['nodo fuori dall\'Unione', { cambia: c => c.replace("zoneCode: 'DE'", "zoneCode: 'ASB'").replace("country: 'DE'", "country: 'US'") }, 'luogo'],
      ['spazio riservato che respinge', { respinge: 'SPAZIO_RISERVATO' }, 'deposito']]) {
      const s = await banco(quale, opzioni); s.firmata = b.firmata;
      const r = await giroComune(s, percorso);
      if (r.corpo.motivo !== motivo) err('«' + quale + '», ' + nome + ': atteso «' + motivo + '», avuto ' + r.testo.slice(0, 120));
      for (const x of infrazioni(quale, s)) err('«' + quale + '», ' + nome + ': ' + x);
    }
  }
  e.note.push('di request.bunny soltanto il nodo d\'ingresso; intestazioni lette: ' + letture.join('; '));

  /* 4: i guasti messi apposta. Ognuno cambia una riga del file montato, e la prova lo deve vedere. */
  const dopo = (cerca, metti) => c => { if (c.split(cerca).length !== 2) throw new Error('il punto in cui mettere il guasto non c\'è, o ce n\'è più di uno: ' + cerca); return c.replace(cerca, () => cerca + metti); };
  const INIZIO = 'async function gestisci(request) {';
  const GUASTI = [
    ['archivio', 'il Paese letto per un\'altra strada', dopo(INIZIO, ' const b = request.bunny; globalThis.ultimo = b["coun" + "try"];'), /country/],
    ['pubblicazione', 'tutto request.bunny copiato', dopo(INIZIO, ' globalThis.ultimo = Object.assign({}, request.bunny);'), /\*/],
    ['segnalazioni', 'il browser di chi segnala', dopo(INIZIO, ' globalThis.ultimo = request.headers.get(["user", "agent"].join("-"));'), /user-agent/],
    ['portiere', 'tutte le intestazioni insieme', dopo(INIZIO, ' globalThis.ultimo = [...request.headers];'), /tutte insieme/],
    ['portiere', 'una riga nei registri dello script', dopo(INIZIO, ' globalThis["cons" + "ole"].info("richiesta");'), /registri/],
    ['segnalazioni', 'il nodo d\'ingresso conservato', dopo(INIZIO, ' if (request.method === "POST") await deposito.scrivi("riservato/diario.json", String(request.bunny.pop));'), /nei file dell'archiviazione/],
    ['archivio', 'l\'indirizzo rimandato nella risposta', dopo("const testa = { 'content-type': 'application/json',", ' "x-prova": request.headers.get("true-" + "client-ip") || "",'), /nelle risposte/],
  ];
  let visti = 0;
  for (const [quale, nome, cambia, attesa] of GUASTI) {
    const b = await banco(quale, { cambia }); b.firmata = { pubblicazione: 'stato', archivio: 'elenca', segnalazioni: 'segnalazioni', portiere: 'dispositivi' }[quale];
    await giroComune(b, quale === 'portiere' ? PORTA : '/');
    const x = infrazioni(quale, b);
    if (x.some(y => attesa.test(y))) visti++; else err('guasto messo apposta non visto («' + quale + '», ' + nome + '): ' + (x.join('; ') || 'nessuna infrazione'));
  }
  e.note.push('guasti messi apposta e visti: ' + visti + ' su ' + GUASTI.length);
  return e;
}

module.exports = { prova };
eseguiDaSola(module, prova);
