/* Prova: il portiere dell'app della redazione (16/12/2026, giorno 5 della Fase 2: fine della voce T-065; libro mastro,
   § 2.4 e § 3.11; documento: docs/accesso-redazione.md).

   La logica del portiere (sportelli/portiere.js) gira qui con un deposito finto in memoria, con il lato del browser
   vero (sorgenti/moduli/ingresso.js: è lui che crea le tessere e parla con il portiere), con le chiavi della Redazione
   di sorgenti/moduli/chiavi.js fatte al momento e con un orologio finto. Poi gira il file montato per Bunny
   (sportelli/montati/portiere-redazione.js) davanti a un magazzino finto. Tutto è inventato.

    1. Il modulo comune: identificativo e codice di controllo di una tessera; la parola d'invito (tre parole
       dell'elenco, confrontata senza maiuscole né spazi in più); le firme valgono per un solo indirizzo.
    2. I file: senza lasciapassare nessun file dell'app esce («vietato»), e chi apre l'indirizzo dal browser è mandato
       alla pagina d'ingresso; la pagina d'ingresso, le icone e il nome dell'app sono di tutti; i percorsi storti
       (salite di cartella, anche scritte in codice, file con il punto davanti, cartelle fuori dall'app) non arrivano
       mai all'archiviazione; ogni risposta dice «non tenere in memoria» e porta le intestazioni di sicurezza.
    3. Il primo avvio: senza codice tra i segreti è chiuso; un codice sbagliato è respinto, dieci chiudono la porta per
       un quarto d'ora anche a chi ha il codice giusto; con il codice giusto il dispositivo entra, e il lasciapassare è
       un cookie che la pagina non può leggere.
    4. L'invito: la Redazione lo crea con un pacchetto firmato; il portiere conserva l'impronta, mai la parola; con la
       parola sbagliata non si entra; con quella giusta il dispositivo resta in attesa, e l'invito non vale una seconda
       volta; il codice di controllo che vede chi approva è quello che vede chi chiede; dopo il via libera il
       dispositivo entra da solo con la tessera.
    5. I tentativi ostili: lasciapassare falsificati, scaduti, firmati con un altro segreto, con la scadenza allungata;
       sfide vecchie, di un altro dispositivo, inventate; firme di un'altra tessera; richieste vecchie; richieste
       firmate per un altro indirizzo; un dispositivo tolto o scaduto non rientra, e il suo lasciapassare finisce al
       più dopo dodici ore; il rinnovo lo fa rientrare.
    6. Le richieste della Redazione: un estraneo, una chiave revocata, una firma sbagliata (cinque fermano quel
       dispositivo), un pacchetto ripetuto o vecchio, le operazioni degli sportelli, un altro indirizzo di partenza,
       una richiesta troppo lunga: tutto respinto. Gli sportelli respingono le operazioni del portiere.
    7. I limiti: venti inviti aperti; gli inviti scadono dopo 48 ore; dieci parole sbagliate chiudono le richieste
       nuove, senza più letture dall'archiviazione; senza inviti aperti il portiere non rilegge l'elenco a ogni colpo.
    8. I guasti: un elenco rovinato ferma il portiere, che lo dice («illeggibile») e non riparte da un elenco vuoto;
       l'archiviazione che non risponde dà «deposito».
    9. Che cosa conserva: mai la parola d'invito, mai un indirizzo di rete; i nomi soltanto dentro la busta cifrata.
   10. Il file montato: testata, versione, nessun segreto; per ogni variabile o segreto che manca o non ha la forma
       attesa risponde «configurazione» con il nome, senza toccare l'archiviazione; fuori dall'Unione europea non
       lavora; il giro intero davanti al magazzino finto; la password di uno spazio parte soltanto verso quello
       spazio, e nello spazio dell'app il portiere non scrive mai. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { RADICE, config, esito, eseguiDaSola, magazzinoFinto, sportelloMontato, CHIEDE_LUOGO } = require('./comune.js');
const C = require('../sorgenti/moduli/chiavi.js');
const P = require('../sorgenti/moduli/pacchetto.js');
const I = require('../sorgenti/moduli/ingresso.js');
const PO = require('../sportelli/portiere.js');
const SA = require('../sportelli/archivio.js');
const PAROLE = require('../sorgenti/moduli/parole-nascosti.js');

const FRASE = 'cavallo batteria graffetta corretta';
const ORIGINE = 'https://redazione.example', BASE = '/', SEGRETO = 'segreto-inventato-delle-sessioni-0123456789abcdef', AVVIO = 'codice-inventato-di-primo-avvio-42';
const INTESTAZIONI = { 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "default-src 'none'" };
const ORE = 36e5, GIORNO = 864e5;
function depositoChiavi() { const m = new Map(); return { leggi: async k => m.get(k), scrivi: async (k, v) => { m.set(k, v); }, togli: async k => { m.delete(k); } }; }
/* il deposito finto: conta letture, scritture e file presi; «guasto» fa fallire ogni gesto in uno spazio, come farebbe
   il deposito vero quando l'archiviazione lo respinge */
function deposito() {
  const m = new Map(), conto = { letture: 0, scritture: 0, prese: 0, presi: [] }, d = { m, conto, guasto: null };
  const rotto = p => { if (d.guasto && p.startsWith(d.guasto.spazio + '/')) { const e = new Error('deposito finto'); e.deposito = d.guasto; throw e; } };
  d.leggi = async p => { conto.letture++; rotto(p); return m.has(p) ? m.get(p) : null; };
  d.scrivi = async (p, t) => { conto.scritture++; rotto(p); m.set(p, String(t)); };
  /* come l'archiviazione vera, che riceve il percorso scritto per un indirizzo (gli spazi come %20) */
  d.prendi = async p => { conto.prese++; conto.presi.push(p); rotto(p); const k = decodeURIComponent(p); return m.has(k) ? new Response(m.get(k)) : null; };
  return d;
}
const FILE_APP = { 'index.html': '<!doctype html><title>app inventata</title>', 'app.js': 'inventato();', 'sw.js': '/* sw */', 'ingresso/index.html': '<!doctype html><title>ingresso</title>',
  'ingresso/ingresso.js': 'porta();', 'ingresso/ingresso.css': 'body{}', 'manifest.webmanifest': '{}', 'robots.txt': 'User-agent: *\nDisallow: /\n', 'icone/icona-192.png': 'png',
  'lib/caratteri-mappa/dm-sans-v17/DM Sans Regular/0-255.pbf': 'pbf', 'lib/protomaps-icone-v4/light@2x.json': '{}', '.segreto': 'no', 'lib/.nascosto/x.js': 'no' };

async function prova() {
  const e = esito('Portiere dell\'app della redazione: tessere, inviti, lasciapassare');
  const err = s => e.errori.push(s);
  let t = Date.parse('2026-12-16T09:00:00Z'); const ora = () => t;

  /* ---------- 1 ---------- */
  const elencoParole = PAROLE.PAROLE || PAROLE.parole || PAROLE;
  if (!elencoParole || elencoParole.length !== 2048) { err('l\'elenco delle parole non ha 2048 voci: la prova non può creare inviti'); return e; }
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const pub = I.b64(await crypto.subtle.exportKey('raw', kp.publicKey));
  if (!I.PUBBLICA.test(pub)) err('modulo: la parte pubblica di una tessera non ha la forma attesa');
  const id = await I.idDi(pub), codice = await I.codiceDi(pub);
  if (!I.ID.test(id)) err('modulo: l\'identificativo deve avere 24 cifre esadecimali: ' + id);
  if (!/^\d{3} \d{3}$/.test(codice)) err('modulo: il codice di controllo deve avere sei cifre in due gruppi: ' + codice);
  if (await I.idDi(pub) !== id || await I.codiceDi(pub) !== codice) err('modulo: identificativo e codice devono dipendere soltanto dalla tessera');
  const inviti = new Set(); for (let i = 0; i < 50; i++) { const p = I.nuovoInvito(elencoParole); inviti.add(p); if (p.split(' ').length !== I.PAROLE_INVITO || p.split(' ').some(x => !elencoParole.includes(x))) err('modulo: un invito è fatto di tre parole dell\'elenco: ' + p); }
  if (inviti.size < 50) err('modulo: cinquanta inviti di fila non devono ripetersi');
  if (I.normaInvito('  Càsa   MELA-pera ') !== 'casa mela pera') err('modulo: la parola d\'invito si confronta senza maiuscole, accenti e spazi in più: «' + I.normaInvito('  Càsa   MELA-pera ') + '»');
  if (await I.improntaInvito('aa', 'casa mela pera') === await I.improntaInvito('bb', 'casa mela pera')) err('modulo: l\'impronta di un invito deve dipendere dal sale');
  if (await I.improntaInvito('aa', ' CASA mela  pera') !== await I.improntaInvito('aa', 'casa mela pera')) err('modulo: l\'impronta di un invito non deve dipendere da maiuscole e spazi');
  const firmaDi = async testo => I.b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, new TextEncoder().encode(testo)));
  const f1 = await firmaDi(I.testoSfida(ORIGINE, id, 'x'));
  if (!(await I.verifica(pub, I.testoSfida(ORIGINE, id, 'x'), f1))) err('modulo: una firma giusta deve essere riconosciuta');
  if (await I.verifica(pub, I.testoSfida('https://altro.example', id, 'x'), f1)) err('modulo: una firma fatta per un indirizzo non deve valere per un altro');
  if (await I.verifica(pub, I.testoRichiesta('richiesta', ORIGINE, id, 'x'), f1)) err('modulo: la firma di una sfida non deve valere come richiesta');
  if (await I.verifica('corta', 'x', f1) || await I.verifica(pub, 'x', 'corta')) err('modulo: chiavi e firme senza la forma attesa non si verificano');

  /* ---------- Il portiere e chi gli parla ---------- */
  const dep = deposito();
  for (const [f, v] of Object.entries(FILE_APP)) dep.m.set('app/' + f, v);
  let avvio = '';
  const crea = (extra) => PO.crea(Object.assign({ deposito: dep, pacchetto: P, ingresso: I, origine: ORIGINE, radice: BASE, cartella: 'portiere', segreto: () => SEGRETO, primoAvvio: () => avvio, intestazioni: INTESTAZIONI, ora }, extra || {}));
  const portiere = crea();
  /* un dispositivo: il lato del browser vero, con la sua memoria e il suo barattolo dei cookie */
  function dispositivo(p = portiere, origine = ORIGINE) {
    const d = { cookie: '', ultimo: '', risposte: [] };
    d.manda = async (corpo, extra) => {
      const testo = typeof corpo === 'string' ? corpo : JSON.stringify(corpo);
      const r = await p.ricevi(Object.assign({ metodo: 'POST', percorso: BASE + 'ingresso/porta', cookie: d.cookie, origine, destinazione: 'empty', accetta: '*/*', lunghezza: testo.length, testo: async () => testo }, extra || {}));
      const sc = r.testa['set-cookie'];
      if (sc) { d.ultimo = sc; d.cookie = /Max-Age=0/.test(sc) ? '' : sc.split(';')[0]; }
      return { stato: r.stato, corpo: JSON.parse(r.corpo), testa: r.testa };
    };
    d.c = I.crea({ deposito: depositoChiavi(), porta: origine + BASE + 'ingresso/porta', origine, ora,
      fetch: async (u, o) => { const r = await d.manda(o.body); return new Response(JSON.stringify(r.corpo), { status: r.stato }); } });
    d.file = (f, extra) => p.ricevi(Object.assign({ metodo: 'GET', percorso: BASE + f, cookie: d.cookie, origine: '', destinazione: 'script', accetta: '*/*' }, extra || {}));
    d.prova = async quale => { try { return await d.c[quale](); } catch (x) { return { rifiuto: x.motivo, stato: x.stato, corpo: x.corpo }; } };
    return d;
  }
  const testo = async r => r.corpo == null ? '' : typeof r.corpo === 'string' ? r.corpo : new TextDecoder().decode(r.corpo instanceof Uint8Array ? r.corpo : new Uint8Array(await new Response(r.corpo).arrayBuffer()));
  const corpo = r => { try { return JSON.parse(r.corpo) || {}; } catch (x) { return {}; } };
  const motivo = r => corpo(r).motivo || '';

  /* ---------- 2 ---------- */
  const fuori = dispositivo();
  for (const f of ['index.html', 'app.js', 'sw.js', 'lib/caratteri-mappa/dm-sans-v17/DM%20Sans%20Regular/0-255.pbf', '', 'icone/altro.png', 'icone/', 'ingresso/altro.js']) {
    const r = await fuori.file(f);
    if (r.stato !== 403 || motivo(r) !== 'ingresso') err('file: senza lasciapassare «' + (f || '/') + '» doveva essere vietato (403, ingresso): ' + r.stato + ' ' + String(r.corpo).slice(0, 80));
  }
  if (dep.conto.prese) err('file: una richiesta senza lasciapassare non deve arrivare all\'archiviazione (' + dep.conto.presi.join(', ') + ')');
  for (const extra of [{ destinazione: 'document' }, { destinazione: '', accetta: 'text/html,application/xhtml+xml' }]) {
    const r = await fuori.file('', extra);
    if (r.stato !== 302 || r.testa.location !== BASE + 'ingresso/') err('file: chi apre l\'indirizzo dal browser senza lasciapassare va alla pagina d\'ingresso (302): ' + r.stato + ' ' + r.testa.location);
  }
  for (const f of ['ingresso/', 'ingresso/index.html', 'ingresso/ingresso.js', 'ingresso/ingresso.css', 'manifest.webmanifest', 'robots.txt', 'icone/icona-192.png']) {
    const r = await fuori.file(f);
    if (r.stato !== 200) err('file: «' + f + '» è di tutti e doveva uscire senza lasciapassare: ' + r.stato);
    else if (await testo(r) !== FILE_APP[f.endsWith('/') ? f + 'index.html' : f]) err('file: «' + f + '» non è uscito com\'era');
    if (r.testa['cache-control'] !== 'private, no-store') err('file: «' + f + '» deve dire «private, no-store»: ' + r.testa['cache-control']);
    for (const [k, v] of Object.entries(INTESTAZIONI)) if (r.testa[k.toLowerCase()] !== v) err('file: «' + f + '» deve portare l\'intestazione di sicurezza ' + k);
    if (r.testa['x-robots-tag'] !== 'noindex, nofollow') err('file: «' + f + '» deve dire ai motori di ricerca di non indicizzare');
  }
  /* i file di tutti sono un elenco chiuso, e sono proprio quelli che il montaggio produce: le icone, il nome dell'app,
     la pagina d'ingresso */
  const DIST_RED = path.join(RADICE, 'dist', 'redazione'), iconeVere = fs.readdirSync(path.join(DIST_RED, 'icone')).map(f => 'icone/' + f).sort();
  const iconePortiere = PO.PUBBLICI.filter(f => f.startsWith('icone/')).sort();
  if (JSON.stringify(iconeVere) !== JSON.stringify(iconePortiere)) err('file di tutti: le icone del portiere (' + iconePortiere.join(', ') + ') non sono quelle del montaggio (' + iconeVere.join(', ') + ')');
  for (const f of PO.PUBBLICI) if (!fs.existsSync(path.join(DIST_RED, f))) err('file di tutti: «' + f + '» non c\'è nell\'uscita dell\'app della redazione');
  for (const i of JSON.parse(fs.readFileSync(path.join(DIST_RED, 'manifest.webmanifest'), 'utf8')).icons || []) if (!PO.PUBBLICI.includes(i.src)) err('file di tutti: l\'icona del manifest «' + i.src + '» deve essere di tutti');
  /* i file che la pagina d'ingresso carica da sé (fogli di stile, icona, codice); il collegamento all'app no: è per chi è entrato */
  for (const m of fs.readFileSync(path.join(DIST_RED, 'ingresso', 'index.html'), 'utf8').matchAll(/<(?:link\b[^>]*\bhref|script\b[^>]*\bsrc)="([^"?#]+)/g)) {
    const f = path.posix.normalize('ingresso/' + m[1]);
    if (!PO.PUBBLICI.includes(f)) err('pagina d\'ingresso: richiama «' + m[1] + '», che senza lasciapassare il portiere non consegna');
  }
  /* i file di tutti stanno un minuto in memoria: la seconda richiesta non tocca l'archiviazione */
  const presePrima = dep.conto.prese; await fuori.file('ingresso/index.html'); await fuori.file('ingresso/ingresso.js');
  if (dep.conto.prese !== presePrima) err('file: i file di tutti, appena letti, non devono far ripartire una richiesta all\'archiviazione');
  if ((await fuori.file('ingresso/index.html', { metodo: 'HEAD' })).corpo !== null) err('file: a una richiesta HEAD si risponde senza il contenuto');
  if ((await fuori.file('ingresso/index.html')).testa['content-type'] !== 'text/html; charset=utf-8' || (await fuori.file('ingresso/ingresso.js')).testa['content-type'] !== 'text/javascript; charset=utf-8'
    || (await fuori.file('manifest.webmanifest')).testa['content-type'] !== 'application/manifest+json' || (await fuori.file('icone/icona-192.png')).testa['content-type'] !== 'image/png') err('file: il tipo di un file si ricava dal suo nome');
  if ((await fuori.file('ingresso/index.html', { metodo: 'POST' })).stato !== 405 || (await fuori.file('ingresso/index.html', { metodo: 'DELETE' })).stato !== 405) err('file: un file si può soltanto leggere (405)');
  if ((await fuori.file('ingresso/porta')).stato !== 405) err('porta: a chi la apre dal browser risponde 405');
  const cartello = JSON.parse((await fuori.file('ingresso/porta', { cartello: { versione: 'abc', nodo: { sigla: 'DE' } } })).corpo);
  if (cartello.sportello !== 'portiere' || cartello.versione !== 'abc' || !cartello.nodo) err('porta: a chi la apre dal browser dice chi è e la versione: ' + JSON.stringify(cartello));

  /* ---------- 3 ---------- */
  const primo = dispositivo();
  let r = await primo.prova('stato');
  if (r.dentro !== false || r.avvio !== false) err('primo avvio: senza codice tra i segreti lo stato deve dire «chiuso»: ' + JSON.stringify(r));
  try { await primo.c.avvia(AVVIO); err('primo avvio: senza codice tra i segreti doveva essere chiuso'); } catch (x) { if (x.motivo !== 'chiuso') err('primo avvio chiuso: motivo ' + x.motivo); }
  avvio = 'corto';
  try { await primo.c.avvia('corto'); err('primo avvio: un codice più corto di venti caratteri non deve aprire nulla'); } catch (x) { if (x.motivo !== 'chiuso') err('primo avvio con codice corto: motivo ' + x.motivo); }
  avvio = AVVIO;
  if ((await primo.prova('stato')).avvio !== true) err('primo avvio: con il codice tra i segreti lo stato deve dirlo aperto');
  try { await primo.c.avvia(AVVIO + 'x'); err('primo avvio: un codice sbagliato doveva essere respinto'); } catch (x) { if (x.motivo !== 'codice' || x.stato !== 403) err('primo avvio, codice sbagliato: ' + x.motivo + ' ' + x.stato); }
  if (primo.cookie) err('primo avvio: un codice sbagliato non deve dare un lasciapassare');
  r = await primo.c.avvia(AVVIO);
  if (r.esito !== 'dentro' || !I.ID.test(r.dispositivo)) err('primo avvio: con il codice giusto il dispositivo entra: ' + JSON.stringify(r));
  const sc = primo.ultimo;
  for (const pezzo of ['__Host-ingresso=v1.', '; Path=/', '; HttpOnly', '; Secure', '; SameSite=Lax', '; Max-Age=' + (12 * 3600)]) if (!sc.includes(pezzo)) err('lasciapassare: il cookie deve avere «' + pezzo.replace(/^; /, '') + '»: ' + sc.replace(/=v1\.[^;]*/, '=…'));
  if (/Domain=/i.test(sc)) err('lasciapassare: il cookie non deve valere per altri nomi del dominio');
  if ((await primo.prova('stato')).dentro !== true) err('primo avvio: dopo l\'ingresso lo stato deve dire «dentro»');
  for (const f of ['index.html', 'app.js', 'sw.js', 'lib/caratteri-mappa/dm-sans-v17/DM%20Sans%20Regular/0-255.pbf', 'lib/protomaps-icone-v4/light@2x.json']) {
    const x = await primo.file(f);
    if (x.stato !== 200 || await testo(x) !== FILE_APP[decodeURIComponent(f)]) err('file: con il lasciapassare «' + f + '» doveva uscire com\'era: ' + x.stato);
    if (x.testa['cache-control'] !== 'private, no-store') err('file: «' + f + '» deve dire «private, no-store»');
  }
  if ((await testo(await primo.file(''))) !== FILE_APP['index.html']) err('file: la cartella dell\'app vale la sua pagina');
  r = await primo.file('non-esiste.js');
  if (r.stato !== 404 || corpo(r).motivo !== 'manca' || corpo(r).che !== 'file') err('file: un file che non c\'è dà 404 e dice che manca il file: ' + r.stato + ' ' + r.corpo);
  /* i percorsi storti: mai all'archiviazione */
  dep.conto.prese = 0; dep.conto.presi = [];
  for (const f of ['../riservato/chiavi.json', '..%2Friservato%2Fchiavi.json', '%2e%2e/riservato/chiavi.json', 'lib/%2e%2e/%2e%2e/x', 'lib/..%5c..%5cx', '.segreto', 'lib/.nascosto/x.js', 'lib//app.js', 'a/b/c/d/e/f/g/h/i/j/k/l/m/n.js',
    'app.js%00.png', 'lib/%zz/x.js', 'app.js?x', 'x'.repeat(800), 'lib\\app.js', 'ingresso/../app.js', '%2Fetc%2Fpasswd', 'app.js/', 'riservato/portiere/dispositivi.json/..']) {
    const x = await primo.file(f);
    if (x.stato !== 404) err('percorsi: «' + f.slice(0, 40) + '» doveva dare 404, dà ' + x.stato);
  }
  if (dep.conto.presi.some(p => !p.startsWith('app/') || p.includes('..') || /(^|\/)\./.test(p.slice(4)))) err('percorsi: un percorso storto è arrivato all\'archiviazione: ' + dep.conto.presi.join(', '));
  if (dep.conto.presi.filter(p => p !== 'app/app.js/index.html').length) err('percorsi: soltanto la cartella inventata «app.js/» poteva arrivare all\'archiviazione: ' + dep.conto.presi.join(', '));
  /* con l'app in una cartella dello spazio, il resto dello spazio non esce */
  const depRami = deposito();
  for (const k of ['prove/ramo-uno/redazione/index.html', 'prove/ramo-uno/redazione/ingresso/index.html', 'prove/ramo-uno/pubblica/index.html', 'altro/index.html']) depRami.m.set('app/' + k, k);
  const pRami = crea({ deposito: depRami, radice: '/prove/*/redazione/' });
  const chiedi = (p, percorso, extra) => p.ricevi(Object.assign({ metodo: 'GET', percorso, cookie: '', origine: '', destinazione: 'script', accetta: '*/*' }, extra || {}));
  if (await testo(await chiedi(pRami, '/prove/ramo-uno/redazione/ingresso/')) !== 'prove/ramo-uno/redazione/ingresso/index.html') err('radice: la pagina d\'ingresso di un ramo doveva uscire');
  for (const p of ['/', '/prove/', '/prove/ramo-uno/', '/prove/ramo-uno/pubblica/index.html', '/altro/index.html', '/prove/ramo-uno/redazione/../pubblica/index.html', '/prove/../altro/redazione/ingresso/index.html', '/prove/ramo%2Funo/redazione/ingresso/'])
    { const x = await chiedi(pRami, p); if (x.stato !== 404 || corpo(x).motivo !== 'manca' || corpo(x).che !== 'indirizzo' || corpo(x).radice !== '/prove/*/redazione/') err('radice: «' + p + '» è fuori dall\'app: doveva dare 404, dire «indirizzo» e dove sta l\'app: ' + x.stato + ' ' + x.corpo); }
  r = await chiedi(pRami, '/prove/ramo-uno/redazione');
  if (r.stato !== 308 || r.testa.location !== '/prove/ramo-uno/redazione/') err('radice: senza la barra in fondo il portiere rimanda all\'indirizzo con la barra: ' + r.stato);
  r = await chiedi(pRami, '/prove/ramo-uno/redazione/', { destinazione: 'document' });
  if (r.stato !== 302 || r.testa.location !== '/prove/ramo-uno/redazione/ingresso/') err('radice: la pagina d\'ingresso è quella dello stesso ramo: ' + r.testa.location);
  for (const storta of ['prove/', '/prove', '/a/../b/', '/a//b/', '/a b/', 'https://x/']) { let ok = false; try { crea({ radice: storta }); } catch (x) { ok = true; } if (!ok) err('radice: «' + storta + '» non doveva essere accettata'); }
  for (const [k, v] of [['origine', 'http://redazione.example'], ['origine', 'https://redazione.example/'], ['origine', 'https://a.example/b'], ['cartella', '../x'], ['cartella', 'A'], ['cartella', '']]) { let ok = false; try { crea({ [k]: v }); } catch (x) { ok = true; } if (!ok) err('configurazione: ' + k + ' «' + v + '» non doveva essere accettata'); }

  /* dieci codici sbagliati chiudono la porta del primo avvio, anche a chi ha il codice giusto */
  const ladro = dispositivo();
  let visti = [];
  t += 16 * 6e4;   // il codice sbagliato di poco fa esce dal quarto d'ora
  for (let i = 0; i < PO.SBAGLI; i++) { try { await ladro.c.avvia(AVVIO + '-' + i); visti.push('entrato'); } catch (x) { visti.push(x.motivo); } t += 1000; }
  if (visti.slice(0, -1).some(x => x !== 'codice') || visti[visti.length - 1] !== 'fermo') err('primo avvio: dieci codici sbagliati devono finire con «fermo»: ' + visti.join(' '));
  const lettureFermo = dep.conto.letture;
  try { await ladro.c.avvia(AVVIO); err('primo avvio: durante il fermo nemmeno il codice giusto deve entrare'); } catch (x) { if (x.motivo !== 'fermo' || x.stato !== 429) err('primo avvio durante il fermo: ' + x.motivo); }
  if (dep.conto.letture !== lettureFermo) err('primo avvio: durante il fermo il portiere non deve leggere dall\'archiviazione');
  if ((await primo.prova('entra')).esito !== 'dentro') err('fermo: chi ha già il via libera deve continuare a entrare');
  t += PO.FERMO_MS + 1000;
  if ((await ladro.c.avvia(AVVIO)).esito !== 'dentro') err('primo avvio: finito il fermo, il codice giusto deve entrare');
  avvio = '';

  /* ---------- 4 ---------- */
  async function redazione(nome) {
    const k = C.crea({ deposito: depositoChiavi(), ora }); await k.genera(FRASE, FRASE, nome);
    const s = await k.stato(), d = dispositivo();
    const forma = c => P.forma(c, { firma: k.firma, dispositivo: { nome, impronta: s.firma.impronta }, ora });
    return { k, pubbliche: await k.pubbliche(), forma, manda: async c => d.manda(await forma(c)) };
  }
  const D1 = await redazione('Portatile di prova'), D2 = await redazione('Revocato'), D3 = await redazione('Estraneo');
  const ammessa = d => ({ dispositivo: d.pubbliche.dispositivo, impronta: d.pubbliche.firma.impronta, pubblica: d.pubbliche.firma.pubblica });
  dep.m.set('riservato/chiavi.json', JSON.stringify({ ammesse: [ammessa(D1), ammessa(D2)], revocate: [{ impronta: D2.pubbliche.firma.impronta }] }));
  async function invita(giorni = 365, etichetta) {
    const parola = I.nuovoInvito(elencoParole), sale = I.casuale(16);
    const q = await D1.manda({ operazione: 'invita', sale, impronta: await I.improntaInvito(sale, parola), giorni, etichetta: etichetta === undefined ? await D1.k.registro.cifra('Persona inventata, telefono') : etichetta });
    return { parola, q };
  }
  let inv = await invita();
  if (inv.q.stato !== 200 || !inv.q.corpo.invito || !/^[0-9a-f]{16}$/.test(inv.q.corpo.invito.id)) err('invito: la Redazione doveva poterlo creare: ' + JSON.stringify(inv.q.corpo));
  const elencoTesto = () => dep.m.get('riservato/portiere/dispositivi.json') || '';
  if (inv.parola.split(' ').some(p => elencoTesto().includes(p)) || elencoTesto().includes('Persona inventata')) err('invito: il portiere non deve conservare la parola né il nome in chiaro');
  const nuova = dispositivo();
  try { await nuova.c.richiedi('parole del tutto sbagliate'); err('invito: una parola sbagliata doveva essere respinta'); } catch (x) { if (x.motivo !== 'invito' || x.stato !== 403) err('invito sbagliato: ' + x.motivo + ' ' + x.stato); }
  r = await nuova.c.richiedi('  ' + inv.parola.toUpperCase().replace(/ /g, '   ') + ' ');
  if (r.esito !== 'attesa') err('invito: con la parola giusta, anche scritta in maiuscolo e con spazi in più, il dispositivo resta in attesa: ' + JSON.stringify(r));
  if (nuova.cookie) err('invito: una richiesta in attesa non deve avere il lasciapassare');
  if ((await nuova.prova('entra')).esito !== 'attesa' || nuova.cookie) err('invito: finché manca il via libera, «entra» dice «attesa» e non dà il lasciapassare');
  if ((await nuova.file('app.js')).stato !== 403) err('invito: finché manca il via libera i file restano vietati');
  const seconda = dispositivo();
  try { await seconda.c.richiedi(inv.parola); err('invito: la stessa parola non deve valere una seconda volta'); } catch (x) { if (x.motivo !== 'invito') err('invito usato: ' + x.motivo); }
  t += 21000;   // senza inviti aperti il portiere, per venti secondi, respinge le richieste nuove senza rileggere l'elenco
  if ((await nuova.c.richiedi(inv.parola)).esito !== 'attesa') err('invito: lo stesso dispositivo che richiede di nuovo resta in attesa, senza un altro invito');
  r = await D1.manda({ operazione: 'dispositivi' });
  const tesseraNuova = await nuova.c.tessera(), voce = (r.corpo.dispositivi || []).find(x => x.id === tesseraNuova.id);
  if (r.stato !== 200 || !voce || voce.stato !== 'attesa' || voce.pubblica !== tesseraNuova.pubblica) err('dispositivi: la richiesta in attesa deve comparire nell\'elenco con la sua tessera: ' + JSON.stringify(r.corpo).slice(0, 300));
  else {
    if (await I.codiceDi(voce.pubblica) !== await nuova.c.codice()) err('codice di controllo: chi approva deve vedere lo stesso codice di chi chiede');
    if (await D1.k.registro.decifra(voce.etichetta) !== 'Persona inventata, telefono') err('dispositivi: il nome torna a chi ha la chiave del registro, e soltanto a lui');
    if (voce.giorni !== 365) err('dispositivi: la richiesta porta i giorni scelti con l\'invito');
  }
  if ((r.corpo.inviti || []).length) err('dispositivi: un invito usato non deve più essere tra quelli aperti');
  if (JSON.stringify(r.corpo).includes(SEGRETO)) err('dispositivi: la risposta non deve contenere il segreto delle sessioni');
  r = await D1.manda({ operazione: 'ammetti', dispositivo: tesseraNuova.id });
  if (r.stato !== 200 || r.corpo.dispositivo.stato !== 'ammesso' || Date.parse(r.corpo.dispositivo.scade) !== t + 365 * GIORNO) err('ammetti: il via libera vale i giorni scelti: ' + JSON.stringify(r.corpo));
  if ((await D1.manda({ operazione: 'ammetti', dispositivo: tesseraNuova.id })).corpo.motivo !== 'stato') err('ammetti: un dispositivo già ammesso non si ammette due volte');
  r = await nuova.prova('entra');
  if (r.esito !== 'dentro' || !nuova.cookie) err('dopo il via libera il dispositivo entra da solo con la tessera: ' + JSON.stringify(r));
  if ((await nuova.file('app.js')).stato !== 200) err('dopo il via libera i file escono');
  if (!(await nuova.c.tessera()).privata || (await nuova.c.tessera()).privata.extractable !== false) err('tessera: la parte segreta deve essere non estraibile');

  /* ---------- 5 ---------- */
  const buono = nuova.cookie, [, idC, finoC, sigC] = buono.match(/=v1\.([0-9a-f]{24})\.([0-9a-z]+)\.([A-Za-z0-9_-]{43})$/) || [];
  if (!idC) err('lasciapassare: forma inattesa');
  const conCookie = async (c, p = portiere) => (await p.ricevi({ metodo: 'GET', percorso: BASE + 'app.js', cookie: c, origine: '', destinazione: 'script', accetta: '*/*' })).stato;
  const altroSegreto = crea({ segreto: () => SEGRETO + '-altro' }), altraTessera = (await primo.c.tessera()).id;
  const falsi = { 'senza cookie': '', 'un valore qualunque': '__Host-ingresso=ciao', 'la firma cambiata': buono.slice(0, -2) + (buono.slice(-2) === 'AA' ? 'BB' : 'AA'),
    'la scadenza allungata': '__Host-ingresso=v1.' + idC + '.' + (parseInt(finoC, 36) + 1000).toString(36) + '.' + sigC, 'la scadenza tra un anno': '__Host-ingresso=v1.' + idC + '.' + (t + 365 * GIORNO).toString(36) + '.' + sigC,
    'il dispositivo cambiato': '__Host-ingresso=v1.' + altraTessera + '.' + finoC + '.' + sigC, 'il nome senza prefisso': buono.replace('__Host-ingresso=', 'ingresso='), 'la versione cambiata': buono.replace('=v1.', '=v2.'),
    'lunghissimo': '__Host-ingresso=' + 'a'.repeat(5000), 'la firma vuota': '__Host-ingresso=v1.' + idC + '.' + finoC + '.' };
  for (const [nome, c] of Object.entries(falsi)) if (await conCookie(c) !== 403) err('lasciapassare falsificato (' + nome + '): doveva essere respinto');
  if (await conCookie(buono, altroSegreto) !== 403) err('lasciapassare: firmato con un altro segreto non deve valere');
  if (await conCookie('altro=1; ' + buono + '; x=y') !== 200) err('lasciapassare: quello vero deve valere anche in mezzo ad altri cookie');
  /* la sfida */
  const tn = tesseraNuova, firmaNuova = async testo => I.b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, tn.privata, new TextEncoder().encode(testo)));
  const sfida = async d => (await nuova.manda({ operazione: 'sfida', dispositivo: d })).corpo.sfida;
  const entra = async (d, s, f) => { const x = dispositivo(); const q = await x.manda({ operazione: 'entra', dispositivo: d, sfida: s, firma: f }); return { stato: q.stato, motivo: q.corpo.motivo, esito: q.corpo.esito, cookie: x.cookie }; };
  let s1 = await sfida(tn.id);
  r = await entra(tn.id, s1, await firmaNuova(I.testoSfida(ORIGINE, tn.id, s1)));
  if (r.esito !== 'dentro' || !r.cookie) err('sfida: firmata dalla tessera giusta deve far entrare: ' + JSON.stringify(r));
  r = await entra(tn.id, s1, await firmaDi(I.testoSfida(ORIGINE, tn.id, s1)));
  if (r.motivo !== 'firma' || r.cookie) err('sfida: firmata da un\'altra tessera deve essere respinta: ' + JSON.stringify(r));
  r = await entra(tn.id, s1, await firmaNuova(I.testoSfida('https://altro.example', tn.id, s1)));
  if (r.motivo !== 'firma') err('sfida: una firma fatta per un altro indirizzo deve essere respinta: ' + JSON.stringify(r));
  const sAltro = await sfida(altraTessera);
  r = await entra(tn.id, sAltro, await firmaNuova(I.testoSfida(ORIGINE, tn.id, sAltro)));
  if (r.motivo !== 'sfida') err('sfida: quella chiesta per un altro dispositivo non deve valere: ' + JSON.stringify(r));
  r = await entra(tn.id, s1.slice(0, -3) + 'AAA', await firmaNuova(I.testoSfida(ORIGINE, tn.id, s1.slice(0, -3) + 'AAA')));
  if (r.motivo !== 'sfida') err('sfida: una sfida inventata deve essere respinta: ' + JSON.stringify(r));
  t += PO.SFIDA_MS + 1000;
  r = await entra(tn.id, s1, await firmaNuova(I.testoSfida(ORIGINE, tn.id, s1)));
  if (r.motivo !== 'sfida') err('sfida: dopo due minuti non deve più valere: ' + JSON.stringify(r));
  r = await entra('0'.repeat(24), await sfida('0'.repeat(24)), await firmaNuova('x'));
  if (r.motivo !== 'sconosciuto') err('sfida: un dispositivo che il portiere non conosce è «sconosciuto»: ' + JSON.stringify(r));
  /* richieste vecchie o firmate male */
  const richiesta = async (quando, firmaCon, extra) => { const x = dispositivo(); return (await x.manda(Object.assign({ operazione: 'richiedi', invito: 'una parola qualunque', pubblica: tn.pubblica, quando, firma: await firmaCon(I.testoRichiesta('richiesta', ORIGINE, tn.id, quando)) }, extra || {}))).corpo.motivo; };
  if (await richiesta(new Date(t - PO.FINESTRA_MS - 5000).toISOString(), firmaNuova) !== 'tempo') err('richiesta: una richiesta di più di cinque minuti fa deve essere respinta («tempo»)');
  if (await richiesta(new Date(t).toISOString(), firmaDi) !== 'firma') err('richiesta: firmata da un\'altra tessera deve essere respinta («firma»)');
  if (await richiesta(new Date(t).toISOString(), async () => 'A'.repeat(86)) !== 'firma') err('richiesta: con una firma inventata deve essere respinta');
  if (await richiesta('ieri', firmaNuova) !== 'forma' || await richiesta(new Date(t).toISOString(), firmaNuova, { pubblica: 'corta' }) !== 'forma') err('richiesta: senza la forma attesa deve essere respinta («forma»)');
  /* un dispositivo tolto: fuori subito sul nodo che riceve l'ordine, entro cinque minuti sugli altri */
  const cookieNuova = nuova.cookie, altroNodo5 = crea();
  if (await conCookie(cookieNuova, altroNodo5) !== 200) err('tolto: prima dell\'ordine il lasciapassare doveva valere anche su un altro nodo');
  r = await D1.manda({ operazione: 'escludi', dispositivo: tn.id });
  if (r.stato !== 200) err('escludi: la Redazione doveva poter togliere un dispositivo: ' + JSON.stringify(r.corpo));
  r = await nuova.prova('entra');
  if (r.rifiuto !== 'tolto') err('tolto: un dispositivo tolto non deve rientrare: ' + JSON.stringify(r));
  if (await conCookie(cookieNuova) !== 403) err('tolto: sul nodo che ha ricevuto l\'ordine il lasciapassare non deve più valere, anche se non è scaduto');
  if ((await nuova.prova('stato')).dentro !== false) err('tolto: lo stato deve dire «fuori»');
  t += PO.CONTROLLO_MS - 5000;
  if (await conCookie(cookieNuova, altroNodo5) === 200) e.note.push('un dispositivo tolto può ancora ricevere i file da un altro nodo per meno di cinque minuti: è il comportamento atteso (docs/accesso-redazione.md)');
  t += 6000;
  if (await conCookie(cookieNuova, altroNodo5) !== 403) err('tolto: dopo cinque minuti il lasciapassare non deve più valere su nessun nodo');
  /* se l'archiviazione non risponde, vale l'ultima lettura: chi era dentro resta dentro, chi era fuori resta fuori */
  const cookiePrimo = primo.cookie || (await primo.prova('entra'), primo.cookie);
  if (await conCookie(cookiePrimo, altroNodo5) !== 200) err('controllo: chi ha il via libera deve ricevere i file');
  dep.guasto = { spazio: 'riservato', che: 'letto', stato: 503 }; t += PO.CONTROLLO_MS + 1000;
  if (await conCookie(cookiePrimo, altroNodo5) !== 200 || await conCookie(cookieNuova, altroNodo5) !== 403) err('controllo: con l\'archiviazione ferma vale l\'ultima lettura');
  const maiLetto = crea(), rG = await maiLetto.ricevi({ metodo: 'GET', percorso: BASE + 'app.js', cookie: cookiePrimo, origine: '', destinazione: 'script', accetta: '*/*' });
  if (rG.stato !== 502 || motivo(rG) !== 'deposito') err('controllo: un nodo che non ha mai letto l\'elenco, con l\'archiviazione ferma, non consegna file («deposito»): ' + rG.stato);
  dep.guasto = null;
  /* una pagina che chiede molti file insieme fa una sola lettura dell'elenco */
  const tanti = crea(); dep.conto.letture = 0;
  await Promise.all(Array.from({ length: 30 }, () => conCookie(cookiePrimo, tanti)));
  if (dep.conto.letture !== 1) err('controllo: trenta file chiesti insieme devono costare una sola lettura dell\'elenco (letture: ' + dep.conto.letture + ')');
  for (let i = 0; i < 30; i++) await conCookie(cookiePrimo, tanti);
  if (dep.conto.letture !== 1) err('controllo: nei cinque minuti seguenti nessun\'altra lettura dell\'elenco (letture: ' + dep.conto.letture + ')');
  t += PO.SESSIONE_MS + 1000;
  if (await conCookie(cookieNuova) !== 403) err('tolto: dopo dodici ore il lasciapassare non vale in nessun caso');
  if ((await nuova.prova('entra')).rifiuto !== 'tolto') err('tolto: dopo dodici ore non rientra');
  if ((await D1.manda({ operazione: 'rinnova', dispositivo: tn.id, giorni: 30 })).corpo.motivo !== 'stato') err('tolto: un dispositivo tolto non si rinnova; deve chiedere un nuovo invito');
  if (!(await D1.manda({ operazione: 'dispositivi' })).corpo.dispositivi.some(x => x.id === tn.id && x.stato === 'tolto' && x.tolto)) err('tolto: il dispositivo resta nell\'elenco come «tolto», con il giorno');
  /* torna con un invito nuovo: stessa tessera */
  inv = await invita(2);
  if ((await nuova.c.richiedi(inv.parola)).esito !== 'attesa') err('tolto: con un invito nuovo lo stesso dispositivo torna in attesa');
  await D1.manda({ operazione: 'ammetti', dispositivo: tn.id });
  if ((await nuova.prova('entra')).esito !== 'dentro') err('tolto e riammesso: doveva rientrare');
  /* la scadenza: due giorni */
  const scadeTra = 2 * GIORNO;
  t += scadeTra - 3 * ORE;
  r = await nuova.prova('entra');
  const fino = Date.parse(r.fino || 0) - t;
  if (r.esito !== 'dentro' || fino > 3 * ORE || fino < 3 * ORE - 5000) err('scadenza: il lasciapassare non deve durare oltre la scadenza del dispositivo: ' + JSON.stringify(r));
  if (!/Max-Age=10[78]\d\d;/.test(nuova.ultimo)) err('scadenza: anche il cookie finisce con la scadenza del dispositivo: ' + nuova.ultimo.replace(/=v1\.[^;]*/, '=…'));
  const quasiScaduto = nuova.cookie;
  t += 3 * ORE + 1000;
  if (await conCookie(quasiScaduto) !== 403) err('scadenza: passata la scadenza del dispositivo il lasciapassare non vale più');
  r = await nuova.prova('entra');
  if (r.rifiuto !== 'scaduto') err('scadenza: un dispositivo scaduto non rientra («scaduto»): ' + JSON.stringify(r));
  r = await D1.manda({ operazione: 'rinnova', dispositivo: tn.id, giorni: 365 });
  if (r.stato !== 200 || Date.parse(r.corpo.dispositivo.scade) !== t + 365 * GIORNO) err('rinnova: il rinnovo sposta la scadenza: ' + JSON.stringify(r.corpo));
  if ((await nuova.prova('entra')).esito !== 'dentro') err('rinnova: dopo il rinnovo il dispositivo rientra');
  /* il nome si cambia senza toccare la scadenza */
  const scadePrima = (await D1.manda({ operazione: 'dispositivi' })).corpo.dispositivi.find(x => x.id === tn.id).scade;
  r = await D1.manda({ operazione: 'nomina', dispositivo: tn.id, etichetta: await D1.k.registro.cifra('Altro nome inventato') });
  if (r.stato !== 200 || r.corpo.dispositivo.scade !== scadePrima || await D1.k.registro.decifra(r.corpo.dispositivo.etichetta) !== 'Altro nome inventato') err('nomina: il nome si cambia senza toccare la scadenza: ' + JSON.stringify(r.corpo).slice(0, 200));
  if ((await D1.manda({ operazione: 'nomina', dispositivo: tn.id, etichetta: 'Nome in chiaro' })).corpo.motivo !== 'forma' || (await D1.manda({ operazione: 'nomina', dispositivo: tn.id })).corpo.motivo !== 'forma') err('nomina: un nome in chiaro, o nessun nome, deve essere respinto');
  for (const g of [0, -1, 367, 1.5, '365', null]) if ((await D1.manda({ operazione: 'rinnova', dispositivo: tn.id, giorni: g })).corpo.motivo !== 'forma') err('rinnova: ' + JSON.stringify(g) + ' giorni non è un numero ammesso');
  if ((await nuova.c.esci()).esito !== 'fuori' || nuova.cookie || (await nuova.file('app.js')).stato !== 403) err('esci: il lasciapassare si deve poter restituire');

  /* ---------- 6 ---------- */
  if ((await D3.manda({ operazione: 'dispositivi' })).corpo.motivo !== 'sconosciuto') err('Redazione: un estraneo deve essere respinto («sconosciuto»)');
  if ((await D2.manda({ operazione: 'dispositivi' })).corpo.motivo !== 'revocata') err('Redazione: una chiave revocata deve essere respinta («revocata»)');
  const d6 = dispositivo(), buonoP = await D1.forma({ operazione: 'dispositivi' });
  if ((await d6.manda(buonoP)).stato !== 200) err('Redazione: un pacchetto buono doveva passare');
  if ((await d6.manda(buonoP)).corpo.motivo !== 'ripetuto') err('Redazione: lo stesso pacchetto una seconda volta deve essere respinto («ripetuto»)');
  const vecchio = await D1.forma({ operazione: 'dispositivi' }); t += P.FINESTRA_MS + 5000;
  if ((await d6.manda(vecchio)).corpo.motivo !== 'tempo') err('Redazione: un pacchetto di più di cinque minuti fa deve essere respinto («tempo»)');
  for (const op of ['scrivi', 'stato', 'archivia', 'elenca', 'togli', 'codice', 'segnalazioni'])
    if ((await D1.manda({ operazione: op })).corpo.motivo !== 'operazione') err('Redazione: l\'operazione «' + op + '» è di uno sportello e il portiere la deve respingere');
  const sa = SA.crea({ deposito: Object.assign({ togli: async () => {}, elenca: async () => [] }, dep), ora, nome: config().nome });
  for (const op of PO.FIRMATE) { const q = await sa.ricevi(JSON.stringify(await D1.forma({ operazione: op }))); if (q.stato === 200) err('sportelli: lo sportello dell\'archivio deve respingere l\'operazione del portiere «' + op + '»'); }
  for (const op of PO.FIRMATE) if (!P.OPERAZIONI.includes(op)) err('pacchetto: l\'operazione del portiere «' + op + '» deve stare nell\'elenco chiuso del pacchetto');
  visti = [];
  for (let i = 0; i < 5; i++) { const p = await D1.forma({ operazione: 'dispositivi' }); p.firma = p.firma.slice(0, -4) + (p.firma.endsWith('AAAA') ? 'BBBB' : 'AAAA'); const q = await d6.manda(p); visti.push(q.corpo.motivo); t += 1000; }
  if (visti.slice(0, 4).some(x => x !== 'firma') || visti[4] !== 'fermo') err('Redazione: cinque firme sbagliate devono fermare quel dispositivo: ' + visti.join(' '));
  if ((await D1.manda({ operazione: 'dispositivi' })).stato !== 200) err('Redazione: il fermo vale per chi sbaglia la firma, non per chi firma giusto con la stessa chiave');
  t += PO.FERMO_MS + 1000;
  for (const [nome, extra, attesoStato, attesoMotivo] of [['da un altro indirizzo', { origine: 'https://altro.example' }, 403, 'origine'], ['senza indirizzo di partenza', { origine: '' }, 403, 'origine'],
    ['dall\'indirizzo senza lucchetto', { origine: ORIGINE.replace('https:', 'http:') }, 403, 'origine'], ['troppo lunga', { lunghezza: 50000 }, 413, 'forma']]) {
    const q = await d6.manda(await D1.forma({ operazione: 'dispositivi' }), extra);
    if (q.stato !== attesoStato || q.corpo.motivo !== attesoMotivo) err('porta: una richiesta ' + nome + ' doveva dare ' + attesoStato + ' «' + attesoMotivo + '»: ' + q.stato + ' ' + q.corpo.motivo);
  }
  for (const [nome, corpo, attesoMotivo] of [['non JSON', 'ciao', 'forma'], ['una lista', '[]', 'forma'], ['un\'operazione sconosciuta', '{"operazione":"apriti"}', 'operazione'], ['un\'operazione della Redazione senza pacchetto', '{"operazione":"invita"}', 'operazione'],
    ['un testo lunghissimo', '{"x":"' + 'a'.repeat(30000) + '"}', 'forma'], ['un pacchetto senza forma', '{"tipo":"' + P.TIPO + '"}', 'forma']]) {
    const q = await d6.manda(corpo, { lunghezza: 0 });
    if (q.stato < 400 || q.corpo.motivo !== attesoMotivo) err('porta: ' + nome + ' doveva essere respinto («' + attesoMotivo + '»): ' + q.stato + ' ' + q.corpo.motivo);
  }
  for (const [nome, c] of [['un sale corto', { sale: 'ab', impronta: 'a'.repeat(64), giorni: 365 }], ['un\'impronta corta', { sale: 'a'.repeat(32), impronta: 'abc', giorni: 365 }], ['giorni fuori misura', { sale: 'a'.repeat(32), impronta: 'a'.repeat(64), giorni: 5000 }],
    ['un nome in chiaro', { sale: 'a'.repeat(32), impronta: 'a'.repeat(64), giorni: 365, etichetta: 'Nome Cognome' }], ['una busta troppo grande', { sale: 'a'.repeat(32), impronta: 'a'.repeat(64), giorni: 365, etichetta: { tipo: 'x', v: 1, iv: 'a', dati: 'a'.repeat(900) } }],
    ['una busta con campi in più', { sale: 'a'.repeat(32), impronta: 'a'.repeat(64), giorni: 365, etichetta: { tipo: 'x', v: 1, iv: 'a', dati: 'a', nome: 'Nome Cognome' } }]])
    if ((await D1.manda(Object.assign({ operazione: 'invita' }, c))).corpo.motivo !== 'forma') err('invita: ' + nome + ' doveva essere respinto («forma»)');
  for (const op of ['ammetti', 'rinnova', 'nomina', 'escludi']) {
    if ((await D1.manda({ operazione: op, dispositivo: 'f'.repeat(24), giorni: 30, etichetta: null })).corpo.motivo !== 'manca') err(op + ': un dispositivo che non c\'è deve dare «manca»');
    if ((await D1.manda({ operazione: op, dispositivo: '../x', giorni: 30, etichetta: null })).corpo.motivo !== 'forma') err(op + ': un identificativo senza forma deve dare «forma»');
  }
  /* chi può gestire i dispositivi: con l'elenco delle impronte della Direzione, soltanto quelle chiavi */
  const D4 = await redazione('Redazione senza ruolo');
  dep.m.set('riservato/chiavi.json', JSON.stringify({ ammesse: [ammessa(D1), ammessa(D2), ammessa(D4)], revocate: [{ impronta: D2.pubbliche.firma.impronta }] }));
  if ((await D4.manda({ operazione: 'dispositivi' })).stato !== 200) err('ruolo: senza elenco della Direzione ogni chiave ammessa gestisce i dispositivi');
  const conRuolo = crea({ direzione: () => [D1.pubbliche.firma.impronta] }), d1r = dispositivo(conRuolo), d4r = dispositivo(conRuolo);
  if ((await d1r.manda(await D1.forma({ operazione: 'dispositivi' }))).stato !== 200) err('ruolo: la chiave della Direzione deve poter gestire i dispositivi');
  for (const op of PO.FIRMATE) { const q = await d4r.manda(await D4.forma({ operazione: op, dispositivo: tn.id, giorni: 30 })); if (q.stato !== 403 || q.corpo.motivo !== 'ruolo') err('ruolo: una chiave ammessa che non è della Direzione non deve poter fare «' + op + '»: ' + q.stato + ' ' + q.corpo.motivo); }
  const falsoD4 = await D4.forma({ operazione: 'dispositivi' }); falsoD4.firma = falsoD4.firma.slice(0, -4) + (falsoD4.firma.endsWith('AAAA') ? 'BBBB' : 'AAAA');
  if ((await d4r.manda(falsoD4)).corpo.motivo !== 'firma') err('ruolo: chi non sa firmare riceve «firma», non «ruolo»: non deve scoprire quali chiavi sono della Direzione');
  if ((await d4r.manda(await D3.forma({ operazione: 'dispositivi' }))).corpo.motivo !== 'sconosciuto') err('ruolo: un estraneo resta «sconosciuto»');

  /* ---------- 7 ---------- */
  const aperti = async () => (await D1.manda({ operazione: 'dispositivi' })).corpo;
  for (let i = 0; i < PO.MAX_INVITI; i++) { const q = (await invita(30, null)).q; if (q.stato !== 200) { err('limiti: il ' + (i + 1) + '° invito doveva essere accettato: ' + JSON.stringify(q.corpo)); break; } }
  if ((await invita(30, null)).q.corpo.motivo !== 'troppi') err('limiti: oltre venti inviti aperti il portiere deve dire «troppi»');
  let a = await aperti();
  if (a.inviti.length !== PO.MAX_INVITI) err('limiti: gli inviti aperti dovevano essere venti: ' + a.inviti.length);
  if ((await D1.manda({ operazione: 'ritira', invito: a.inviti[0].id })).stato !== 200 || (await aperti()).inviti.length !== PO.MAX_INVITI - 1) err('ritira: un invito si deve poter ritirare');
  if ((await D1.manda({ operazione: 'ritira', invito: a.inviti[0].id })).corpo.motivo !== 'manca') err('ritira: un invito già ritirato «manca»');
  /* dieci parole sbagliate: fermo, e poi nessuna lettura */
  const elencoPrimaDeiColpi = elencoTesto();
  const martello = dispositivo(); visti = [];
  for (let i = 0; i < PO.SBAGLI; i++) { try { await martello.c.richiedi('parola sbagliata numero ' + i); visti.push('attesa'); } catch (x) { visti.push(x.motivo); } t += 500; }
  if (elencoTesto() !== elencoPrimaDeiColpi) err('limiti: le parole sbagliate non devono far riscrivere l\'elenco dei dispositivi');
  if (!/"fermo":\{[^}]*"invito":\d+/.test(dep.m.get('riservato/portiere/porta.json') || '')) err('limiti: il fermo delle richieste nuove deve stare nel file della porta');
  if (visti.slice(0, -1).some(x => x !== 'invito') || visti[visti.length - 1] !== 'fermo') err('limiti: dieci parole sbagliate devono chiudere le richieste nuove: ' + visti.join(' '));
  const buonoInFermo = await invita(30, null);
  let letture = dep.conto.letture;
  const onesta = dispositivo();
  try { await onesta.c.richiedi(buonoInFermo.parola); err('limiti: durante il fermo nemmeno una parola giusta deve passare'); } catch (x) { if (x.motivo !== 'fermo') err('limiti, durante il fermo: ' + x.motivo); }
  for (let i = 0; i < 30; i++) { try { await martello.c.richiedi('ancora ' + i); } catch (x) { /* atteso */ } }
  if (dep.conto.letture !== letture) err('limiti: durante il fermo le richieste nuove non devono far leggere nulla dall\'archiviazione (letture: ' + (dep.conto.letture - letture) + ')');
  if ((await aperti()).fermo === null) err('limiti: l\'elenco deve dire alla Redazione che le richieste nuove sono ferme');
  /* un altro nodo di Bunny, che non ha visto i colpi, impara il fermo dall'elenco */
  const altroNodo = crea(), daAltroNodo = dispositivo(altroNodo);
  try { await daAltroNodo.c.richiedi(buonoInFermo.parola); err('limiti: il fermo deve valere anche su un altro nodo'); } catch (x) { if (x.motivo !== 'fermo') err('limiti, altro nodo: ' + x.motivo); }
  t += PO.FERMO_MS + 1000;
  if ((await onesta.c.richiedi(buonoInFermo.parola)).esito !== 'attesa') err('limiti: finito il fermo la parola giusta deve passare');
  r = await D1.manda({ operazione: 'escludi', dispositivo: (await onesta.c.tessera()).id });
  if (r.stato !== 200 || (await aperti()).dispositivi.some(x => x.stato === 'attesa')) err('escludi: una richiesta in attesa rifiutata esce dall\'elenco');
  if ((await onesta.prova('entra')).rifiuto !== 'sconosciuto') err('escludi: dopo il rifiuto il dispositivo è «sconosciuto»');
  /* gli inviti scadono */
  t += PO.INVITO_MS + 1000;
  if ((await aperti()).inviti.length) err('limiti: dopo 48 ore gli inviti non devono più essere aperti');
  /* le voci che non servono più escono da sole: una richiesta senza risposta dopo sette giorni, un dispositivo tolto dopo novanta */
  const inv7 = await invita(30, null), abbandonata = dispositivo();
  await abbandonata.c.richiedi(inv7.parola);
  const idAbb = (await abbandonata.c.tessera()).id, inv90 = await invita(30, null), daTogliere = dispositivo();
  await daTogliere.c.richiedi(inv90.parola);
  const idTolto = (await daTogliere.c.tessera()).id;
  await D1.manda({ operazione: 'ammetti', dispositivo: idTolto }); await D1.manda({ operazione: 'escludi', dispositivo: idTolto });
  t += (PO.ATTESA_GIORNI + 1) * GIORNO;
  if ((await abbandonata.prova('entra')).rifiuto !== 'sconosciuto') err('pulizia: una richiesta rimasta senza risposta per più di sette giorni non vale più («sconosciuto»)');
  await invita(30, null);   // una scrittura qualunque fa la pulizia
  a = await aperti();
  if (a.dispositivi.some(x => x.id === idAbb)) err('pulizia: una richiesta rimasta senza risposta per più di sette giorni deve uscire dall\'elenco');
  if (!a.dispositivi.some(x => x.id === idTolto && x.stato === 'tolto')) err('pulizia: un dispositivo tolto da otto giorni deve essere ancora nell\'elenco');
  t += PO.TOLTO_GIORNI * GIORNO;
  await invita(30, null);
  a = await aperti();
  if (a.dispositivi.some(x => x.id === idTolto)) err('pulizia: un dispositivo tolto da più di novanta giorni deve uscire dall\'elenco');
  if (!a.dispositivi.some(x => x.stato === 'ammesso')) err('pulizia: i dispositivi con il via libera non si toccano');
  /* un dispositivo già tolto si può cancellare subito dall'elenco */
  const invC = await invita(30, null), daCancellare = dispositivo();
  await daCancellare.c.richiedi(invC.parola);
  const idCanc = (await daCancellare.c.tessera()).id;
  await D1.manda({ operazione: 'ammetti', dispositivo: idCanc });
  r = await D1.manda({ operazione: 'escludi', dispositivo: idCanc });
  if (r.corpo.cancellato !== false) err('escludi: la prima volta il dispositivo resta come «tolto»');
  r = await D1.manda({ operazione: 'escludi', dispositivo: idCanc });
  if (r.stato !== 200 || r.corpo.cancellato !== true || (await aperti()).dispositivi.some(x => x.id === idCanc)) err('escludi: la seconda volta la riga si cancella');
  t += PO.INVITO_MS + 1000;   // gli inviti di queste prove scadono
  /* senza inviti aperti il portiere non rilegge l'elenco a ogni colpo */
  const pChiuso = crea(), colpi = dispositivo(pChiuso); letture = dep.conto.letture;
  for (let i = 0; i < 40; i++) { try { await colpi.c.richiedi('colpo ' + i); } catch (x) { if (x.motivo !== 'invito') err('senza inviti: motivo ' + x.motivo); } }
  if (dep.conto.letture - letture > 1) err('limiti: senza inviti aperti, quaranta richieste di fila devono costare una sola lettura dall\'archiviazione (letture: ' + (dep.conto.letture - letture) + ')');
  const dopo = await invita(30, null);   // creato su un altro nodo: quello chiuso lo vede passati venti secondi
  t += 21000;
  if ((await colpi.c.richiedi(dopo.parola)).esito !== 'attesa') err('limiti: un invito nuovo deve valere, al più venti secondi dopo, anche sul nodo che non rileggeva');
  await D1.manda({ operazione: 'escludi', dispositivo: (await colpi.c.tessera()).id });

  /* ---------- 8 ---------- */
  const elencoBuono = elencoTesto();
  for (const rotto of [elencoBuono.slice(0, 40), '[]', '"ciao"', '{"v":1,"inviti":{}}']) {
    dep.m.set('riservato/portiere/dispositivi.json', rotto);
    r = await primo.prova('entra');
    if (r.rifiuto !== 'illeggibile' || r.stato !== 500) err('guasti: con l\'elenco rovinato il portiere deve dire «illeggibile»: ' + JSON.stringify(r));
    if ((await D1.manda({ operazione: 'dispositivi' })).corpo.motivo !== 'illeggibile') err('guasti: con l\'elenco rovinato nemmeno la Redazione riceve un elenco vuoto');
    if (dep.m.get('riservato/portiere/dispositivi.json') !== rotto) err('guasti: un elenco rovinato non deve essere sovrascritto');
  }
  dep.m.set('riservato/portiere/dispositivi.json', elencoBuono);
  if ((await primo.prova('entra')).esito !== 'dentro') err('guasti: rimesso l\'elenco, chi aveva il via libera rientra');
  dep.guasto = { spazio: 'riservato', che: 'letto', stato: 401 };
  r = await primo.prova('entra');
  if (r.rifiuto !== 'deposito' || r.stato !== 502 || r.corpo.spazio !== 'riservato' || r.corpo.codice !== 401) err('guasti: se l\'archiviazione respinge il portiere, il portiere lo dice («deposito», spazio e codice): ' + JSON.stringify(r));
  dep.guasto = null;
  const senzaSegreto = crea({ segreto: () => 'corto' });
  if ((await senzaSegreto.ricevi({ metodo: 'GET', percorso: '/app.js', cookie: buono, origine: '', destinazione: 'script' })).stato === 200) err('guasti: senza un segreto delle sessioni abbastanza lungo nessun lasciapassare vale');
  const dSenza = dispositivo(senzaSegreto); avvio = AVVIO;
  try { await dSenza.c.avvia(AVVIO); err('guasti: senza un segreto delle sessioni abbastanza lungo il portiere non deve dare lasciapassare'); } catch (x) { if (x.motivo !== 'guasto' || dSenza.cookie) err('guasti, segreto corto: ' + x.motivo); }
  avvio = '';

  /* ---------- 9 ---------- */
  const finale = elencoTesto(), registro = JSON.parse(finale);
  if (/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/.test(finale) || /indirizzo|"ip"|agente|user-agent/i.test(finale)) err('conserva: l\'elenco non deve contenere indirizzi di rete né il nome del browser');
  if (finale.includes('Persona inventata') || finale.includes(SEGRETO) || finale.includes(AVVIO)) err('conserva: l\'elenco non deve contenere nomi in chiaro, il segreto o il codice di primo avvio');
  const campi = new Set(registro.dispositivi.flatMap(d => Object.keys(d)));
  for (const k of campi) if (!['id', 'pubblica', 'stato', 'creato', 'ammesso', 'scade', 'giorni', 'etichetta', 'invito', 'da', 'tolto', 'rinnovato', 'avvio'].includes(k)) err('conserva: campo inatteso di un dispositivo: ' + k);
  if (Object.keys(registro).some(k => !['v', 'inviti', 'dispositivi'].includes(k))) err('conserva: campo inatteso nell\'elenco: ' + Object.keys(registro).join(', '));
  for (const k of dep.m.keys()) if (!k.startsWith('app/') && !['riservato/chiavi.json', 'riservato/portiere/dispositivi.json', 'riservato/portiere/visti.json', 'riservato/portiere/tentativi.json', 'riservato/portiere/porta.json'].includes(k)) err('conserva: file inatteso scritto dal portiere: ' + k);
  if ([...dep.m.keys()].filter(k => k.startsWith('app/')).length !== Object.keys(FILE_APP).length + 0) err('conserva: il portiere non deve scrivere nello spazio dell\'app');

  /* ---------- 10 ---------- */
  const M = await import('../strumenti/monta-sportello.mjs');
  const cfg = config(), montato = M.montaSportello('portiere'), qui = M.PORTIERE.file + ': ';
  const testa = montato.slice(0, montato.indexOf('*/')), v = (testa.match(/Versione ([0-9a-f]{12}):/) || [])[1] || '';
  if (!testa.startsWith('/* ' + cfg.nome + ' · ') || !testa.includes('«portiere-redazione»') || !testa.includes('(' + cfg.indirizzi.app_redazione + ')')) err(qui + 'la testata deve dire servizio, script e indirizzo dell\'app della redazione');
  const corpoM = montato.slice(montato.indexOf('*/') + 3);
  const conSegnaposto = corpoM.replace('const VERSIONE_SPORTELLO = ' + JSON.stringify(v) + ';', 'const VERSIONE_SPORTELLO = ' + M.SEGNAPOSTO_VERSIONE + ';');
  if (!v || conSegnaposto === corpoM || M.versioneDi(conSegnaposto) !== v) err(qui + 'la versione non è l\'impronta del contenuto');
  if (/\/\*@@[A-Z]+@@\*\//.test(montato)) err(qui + 'resta un segnaposto');
  if (fs.readFileSync(path.join(RADICE, M.CARTELLA_MONTATI, M.PORTIERE.file), 'utf8') !== montato) err(qui + 'il file in ' + M.CARTELLA_MONTATI + ' non è quello che i sorgenti producono; node strumenti/monta-sportello.mjs --scrivi');
  const codiceM = montato.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  for (const [nome, re] of [['chiave privata', /-----BEGIN [A-Z ]*PRIVATE KEY-----/], ['chiave privata JWK', /"d"\s*:\s*"[A-Za-z0-9_-]{40,}"/], ['password di uno spazio di Bunny', /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12,}\b/i],
    ['valore scritto per una variabile dello script', /\b(?:CHIAVE_SPAZIO_[A-Z]+|SPAZIO_[A-Z]+|ORIGINE|SEGRETO_SESSIONI|CODICE_PRIMO_AVVIO|SERVER_SPAZIO)\b\s*[:=]\s*["'`][^"'`]+["'`]/]]) if (re.test(montato)) err(qui + 'contiene qualcosa con la forma di un segreto (' + nome + ')');
  if (/x-forwarded-for|x-real-ip|remoteAddr|remote_addr|\.ip\b|user-agent/i.test(codiceM)) err(qui + 'il portiere non deve leggere l\'indirizzo né il browser di chi scrive');
  if (/console\./.test(codiceM)) err(qui + 'il portiere non deve scrivere nel diario di Bunny');
  const bunnyLetti = [...codiceM.matchAll(/request\.bunny\b(\.[a-zA-Z]+)?/g)].map(m => m[0]);
  if (bunnyLetti.some(x => x !== 'request.bunny' && x !== 'request.bunny.pop')) err(qui + 'di ciò che Bunny dice della richiesta il portiere legge soltanto il nodo d\'entrata: ' + bunnyLetti.join(', '));
  for (const [k, val] of Object.entries(require('../sorgenti/controllo-uscita.js').intestazioni(cfg, 'redazione'))) if (!montato.includes(JSON.stringify(k) + ':' + JSON.stringify(val))) err(qui + 'deve portare l\'intestazione di sicurezza dell\'app della redazione ' + k);
  if (montato.split(CHIEDE_LUOGO).length !== 2) err(qui + 'deve chiedere a Bunny dove gira, una volta sola');

  /* il file montato davanti al magazzino finto */
  const AMB_P = { ORIGINE, SEGRETO_SESSIONI: SEGRETO, RADICE_APP: '/prove/*/redazione/', CARTELLA_PORTIERE: 'portiere-prove', CODICE_PRIMO_AVVIO: AVVIO };
  const mag = magazzinoFinto(AMB_P), A = mag.amb;
  const scritture = [];
  mag.prima = (k, m) => { if (m !== 'GET') scritture.push(m + ' ' + k); return null; };
  for (const [f, val] of Object.entries(FILE_APP)) mag.file.set('/' + A.SPAZIO_APP + '/prove/ramo-uno/redazione/' + f, val);
  mag.file.set('/' + A.SPAZIO_APP + '/prove/ramo-uno/pubblica/index.html', 'pubblica');
  mag.file.set('/' + A.SPAZIO_RISERVATO + '/chiavi.json', JSON.stringify({ ammesse: [ammessa(D1)], revocate: [] }));
  const sm = await sportelloMontato('portiere', mag, { orologio: ora, senzaPause: true });
  const BASE_M = '/prove/ramo-uno/redazione/';
  const aBunny = async (metodo, percorso, o = {}) => {
    const x = await sm.chiedi(new Request(ORIGINE + percorso, Object.assign({ method: metodo, headers: Object.assign({ 'sec-fetch-dest': o.dest || 'script' }, o.cookie ? { cookie: o.cookie } : {}, metodo === 'POST' ? { origin: o.origine || ORIGINE, 'content-type': 'application/json' } : {}) }, o.corpo ? { body: o.corpo } : {})));
    const txt = await x.risposta.text(); let j = null; try { j = JSON.parse(txt); } catch (z) { j = null; }
    return { stato: x.risposta.status, testo: txt, corpo: j, testa: x.risposta.headers, richieste: x.richieste };
  };
  r = await aBunny('GET', BASE_M + 'ingresso/porta');
  if (r.stato !== 405 || !r.corpo || r.corpo.sportello !== 'portiere' || r.corpo.versione !== v || JSON.stringify(r.corpo.nodo) !== JSON.stringify({ sigla: 'DE', stato: 'DE', unione: true }) || r.richieste) err(qui + 'a chi apre l\'indirizzo della porta deve dire chi è, la versione e il nodo, senza toccare l\'archiviazione: ' + r.testo.slice(0, 200));
  r = await aBunny('GET', BASE_M + 'app.js');
  if (r.stato !== 403 || r.corpo.motivo !== 'ingresso' || r.richieste) err(qui + 'senza lasciapassare un file è vietato e l\'archiviazione non si tocca: ' + r.stato + ' ' + r.testo.slice(0, 100));
  r = await aBunny('GET', BASE_M, { dest: 'document' });
  if (r.stato !== 302 || r.testa.get('location') !== BASE_M + 'ingresso/') err(qui + 'chi apre l\'app senza lasciapassare va alla pagina d\'ingresso: ' + r.stato);
  r = await aBunny('GET', BASE_M + 'ingresso/');
  if (r.stato !== 200 || r.testo !== FILE_APP['ingresso/index.html'] || r.testa.get('cache-control') !== 'private, no-store' || !/frame-ancestors 'none'/.test(r.testa.get('content-security-policy') || '') || r.testa.get('x-frame-options') !== 'DENY') err(qui + 'la pagina d\'ingresso esce con «private, no-store» e le intestazioni di sicurezza: ' + r.stato);
  if ((await aBunny('GET', '/prove/ramo-uno/pubblica/index.html')).stato !== 404) err(qui + 'il portiere consegna soltanto l\'app della redazione');
  /* un indirizzo sbagliato si riconosce dalla risposta (22/12/2026): che cosa manca, dove sta l'app, versione e nodo; e
     nulla di ciò che sta tra le variabili e i segreti */
  for (const [percorso, che, tocca] of [['/', 'indirizzo', 0], ['/prove/ramo-uno/', 'indirizzo', 0], ['/prove/ramo-che-non-esiste/redazione/ingresso/', 'file', 1]]) {
    r = await aBunny('GET', percorso, { dest: 'document' });
    if (r.stato !== 404 || !r.corpo || r.corpo.motivo !== 'manca' || r.corpo.che !== che || r.corpo.radice !== AMB_P.RADICE_APP || r.corpo.versione !== v || !r.corpo.nodo || r.corpo.nodo.sigla !== 'DE' || r.richieste !== tocca) err(qui + '«' + percorso + '» deve dire che manca (' + che + '), la radice, la versione e il nodo: ' + r.stato + ' ' + r.testo.slice(0, 240));
    for (const k of ['SPAZIO_APP', 'CHIAVE_SPAZIO_APP', 'SPAZIO_RISERVATO', 'CHIAVE_SPAZIO_RISERVATO', 'SEGRETO_SESSIONI', 'CODICE_PRIMO_AVVIO', 'CARTELLA_PORTIERE']) if (r.testo.includes(A[k])) err(qui + '«' + percorso + '»: la risposta non deve contenere il valore di ' + k);
  }
  /* un dispositivo vero davanti al file montato */
  const dm = { cookie: '' };
  dm.c = I.crea({ deposito: depositoChiavi(), porta: ORIGINE + BASE_M + 'ingresso/porta', origine: ORIGINE, ora, fetch: async (u, o) => {
    const x = await aBunny('POST', new URL(u).pathname, { corpo: o.body, cookie: dm.cookie }); const scM = x.testa.get('set-cookie'); if (scM) dm.cookie = /Max-Age=0/.test(scM) ? '' : scM.split(';')[0];
    return new Response(x.testo, { status: x.stato }); } });
  r = await dm.c.avvia(AVVIO).catch(x => ({ rifiuto: x.motivo, corpo: x.corpo }));
  if (r.esito !== 'dentro' || !dm.cookie.startsWith('__Host-ingresso=v1.')) err(qui + 'il primo avvio davanti al magazzino finto doveva far entrare: ' + JSON.stringify(r));
  r = await aBunny('GET', BASE_M + 'lib/caratteri-mappa/dm-sans-v17/DM%20Sans%20Regular/0-255.pbf', { cookie: dm.cookie });
  if (r.stato !== 200 || r.testo !== 'pbf' || r.testa.get('content-type') !== 'application/x-protobuf' || r.richieste > 2) err(qui + 'con il lasciapassare il primo file esce con due richieste all\'archiviazione al più (l\'elenco e il file): ' + r.stato + ' richieste ' + r.richieste);
  r = await aBunny('GET', BASE_M + 'app.js', { cookie: dm.cookie });
  if (r.stato !== 200 || r.testo !== FILE_APP['app.js'] || r.richieste !== 1) err(qui + 'i file seguenti escono con una sola richiesta all\'archiviazione: ' + r.stato + ' richieste ' + r.richieste);
  /* si cambia una lettera a metà del sigillo, non l'ultima: l'ultima lettera di 32 byte in base64 porta due bit che non
     contano, e una volta su sedici cambiarla lasciava lo stesso sigillo (riscontro del 22/12/2026: la prova cadeva da
     sola, il portiere faceva bene) */
  { const n = dm.cookie.length - 20, falso = dm.cookie.slice(0, n) + (dm.cookie[n] === 'A' ? 'B' : 'A') + dm.cookie.slice(n + 1);
    if ((await aBunny('GET', BASE_M + 'app.js', { cookie: falso })).stato !== 403) err(qui + 'un lasciapassare falsificato deve essere respinto'); }
  if ((await dm.c.entra()).esito !== 'dentro') err(qui + 'il dispositivo deve rientrare da solo con la tessera');
  if (!mag.file.has('/' + A.SPAZIO_RISERVATO + '/portiere-prove/dispositivi.json') || mag.file.has('/' + A.SPAZIO_RISERVATO + '/portiere/dispositivi.json')) err(qui + 'l\'elenco sta nella cartella indicata da CARTELLA_PORTIERE');
  const packM = await D1.forma({ operazione: 'dispositivi' });
  r = await aBunny('POST', BASE_M + 'ingresso/porta', { corpo: JSON.stringify(packM), cookie: dm.cookie });
  if (r.stato !== 200 || (r.corpo.dispositivi || []).length !== 1 || r.corpo.dispositivi[0].avvio !== true) err(qui + 'la Redazione deve leggere l\'elenco dal file montato: ' + r.testo.slice(0, 200));
  if ((await aBunny('POST', BASE_M + 'ingresso/porta', { corpo: JSON.stringify(await D1.forma({ operazione: 'dispositivi' })), origine: 'https://altro.example' })).corpo.motivo !== 'origine') err(qui + 'da un altro indirizzo la porta non si apre');
  r = await aBunny('POST', BASE_M + 'ingresso/porta', { corpo: '{"x":"' + 'a'.repeat(PO.MAX_CORPO * 5) + '"}' });
  if (r.stato !== 413) err(qui + 'una richiesta lunghissima, senza lunghezza dichiarata, deve dare 413: ' + r.stato);
  r = await aBunny('POST', BASE_M + 'ingresso/porta', { corpo: '{"x":"' + 'a'.repeat(PO.MAX_CORPO + 10) + '"}' });
  if (r.stato !== 413) err(qui + 'una richiesta di poco più lunga del tetto deve dare 413: ' + r.stato);
  /* l'elenco delle chiavi della Direzione, scritto come lo si copia dalla schermata «Chiavi» (spazi e maiuscole non contano) */
  for (const [scritta, attesoStato, nome] of [[' ' + D1.pubbliche.firma.impronta.toUpperCase().replace(/ /g, '') + ' , ', 200, 'con la chiave nell\'elenco'], [D3.pubbliche.firma.impronta, 403, 'con un\'altra chiave nell\'elenco']]) {
    const mag2 = magazzinoFinto(Object.assign({}, AMB_P, { IMPRONTE_DIREZIONE: scritta }));
    mag2.file.set('/' + mag2.amb.SPAZIO_RISERVATO + '/chiavi.json', JSON.stringify({ ammesse: [ammessa(D1)], revocate: [] }));
    const sm2 = await sportelloMontato('portiere', mag2, { orologio: ora, senzaPause: true });
    const x = await sm2.chiedi(new Request(ORIGINE + BASE_M + 'ingresso/porta', { method: 'POST', headers: { origin: ORIGINE, 'content-type': 'application/json' }, body: JSON.stringify(await D1.forma({ operazione: 'dispositivi' })) }));
    let j = {}; try { j = JSON.parse(await x.risposta.text()); } catch (z) { j = {}; }
    if (x.risposta.status !== attesoStato || (attesoStato === 403 && j.motivo !== 'ruolo')) err(qui + 'IMPRONTE_DIREZIONE ' + nome + ': atteso ' + attesoStato + ', avuto ' + x.risposta.status + ' ' + (j.motivo || ''));
  }
  if (scritture.some(x => x.includes('/' + A.SPAZIO_APP + '/'))) err(qui + 'il portiere non deve scrivere nello spazio dell\'app: ' + scritture.filter(x => x.includes('/' + A.SPAZIO_APP + '/')).join(', '));
  if (mag.conto.oltre) err(qui + 'il portiere ha superato le 50 richieste di Bunny');
  for (const val of [SEGRETO, AVVIO, A.CHIAVE_SPAZIO_APP, A.CHIAVE_SPAZIO_RISERVATO]) for (const [k, txt] of mag.file) if (String(txt).includes(val)) err(qui + 'un segreto è finito in un file dell\'archiviazione: ' + k);

  /* variabili e segreti che mancano o non hanno la forma attesa; il luogo; le password */
  async function parte(ambiente, luogo) {
    const richieste = [];
    const archiviazione = async (u, o = {}) => { const x = new URL(u); richieste.push({ host: x.host, spazio: x.pathname.split('/')[1], chiave: (o.headers || {}).AccessKey || '', protocollo: x.protocol, metodo: o.method || 'GET' }); return new Response('', { status: 404 }); };
    let gestore = null;
    const mondo = { BunnySDK: { net: { http: { serve: f => { gestore = f; } } } }, process: { env: ambiente }, fetch: archiviazione, Response, Request, Headers, crypto: globalThis.crypto, TextEncoder, TextDecoder, atob, btoa, URL, Intl, setTimeout };
    mondo.self = mondo;
    mondo.caricaLuogo = async () => { if (luogo === undefined) throw new Error('modulo sconosciuto'); return { server: { zoneCode: luogo && luogo.sigla }, placement: { location: { country: luogo && luogo.stato } } }; };
    vm.runInNewContext(montato.replace(/^import .*$/gm, '').replace(CHIEDE_LUOGO, "await caricaLuogo('bunny.net:functions')"), mondo);
    const chiediP = async (metodo, percorso, corpo) => { const x = await gestore(new Request(ORIGINE + percorso, Object.assign({ method: metodo, headers: { origin: ORIGINE } }, corpo ? { body: corpo } : {}))); const txt = await x.text(); let j = null; try { j = JSON.parse(txt); } catch (z) { j = null; } return { stato: x.status, corpo: j, testo: txt }; };
    return { richieste, chiedi: chiediP };
  }
  const FRANCOFORTE = { sigla: 'DE', stato: 'DE' };
  const AMB_PIENO = Object.assign({}, A, { SERVER_SPAZIO: 'se.storage.bunnycdn.com' });
  const OBBLIGATORIE = ['SPAZIO_APP', 'CHIAVE_SPAZIO_APP', 'SPAZIO_RISERVATO', 'CHIAVE_SPAZIO_RISERVATO', 'ORIGINE', 'SEGRETO_SESSIONI'];
  for (const k of OBBLIGATORIE) {
    const amb = Object.assign({}, AMB_PIENO); delete amb[k];
    const p = await parte(amb, FRANCOFORTE);
    for (const [metodo, percorso] of [['GET', BASE_M + 'ingresso/'], ['GET', '/'], ['POST', BASE_M + 'ingresso/porta']]) {
      const q = await p.chiedi(metodo, percorso, metodo === 'POST' ? '{"operazione":"stato"}' : null);
      if (q.stato !== 500 || !q.corpo || q.corpo.motivo !== 'configurazione' || JSON.stringify(q.corpo.manca) !== JSON.stringify([k]) || !q.corpo.nodo || q.corpo.versione !== v) err(qui + 'senza ' + k + ' (' + metodo + ' ' + percorso + ') deve rispondere «configurazione» nominando ' + k + ': ' + q.testo.slice(0, 160));
      for (const val of Object.values(AMB_PIENO)) if (val.length > 8 && q.testo.includes(val)) err(qui + 'senza ' + k + ': la risposta non deve contenere il valore di una variabile o di un segreto');
    }
    if (p.richieste.length) err(qui + 'senza ' + k + ' non deve fare richieste all\'archiviazione');
  }
  for (const [k, val, nome] of [['SEGRETO_SESSIONI', 'troppo-corto', 'un segreto delle sessioni corto'], ['ORIGINE', 'http://redazione.example', 'un indirizzo senza lucchetto'], ['ORIGINE', 'https://redazione.example/', 'un indirizzo con la barra in fondo'],
    ['RADICE_APP', 'prove/redazione', 'una radice senza barre'], ['CARTELLA_PORTIERE', '../chiavi', 'una cartella che sale'], ['CODICE_PRIMO_AVVIO', 'corto', 'un codice di primo avvio corto'], ['SERVER_SPAZIO', 'ny.storage.bunnycdn.com', 'un server fuori dall\'Unione'],
    ['SERVER_SPAZIO', 'storage.bunnycdn.com.esempio.invalid', 'un server che non è di Bunny'], ['IMPRONTE_DIREZIONE', 'abcd, ciao', 'un\'impronta senza la forma attesa'], ['SPAZIO_APP', A.SPAZIO_RISERVATO, 'lo spazio dell\'app uguale a quello riservato']]) {
    const p = await parte(Object.assign({}, AMB_PIENO, { [k]: val }), FRANCOFORTE), q = await p.chiedi('POST', BASE_M + 'ingresso/porta', '{"operazione":"stato"}');
    if (q.stato !== 500 || !q.corpo || q.corpo.motivo !== 'configurazione' || JSON.stringify(q.corpo.manca) !== JSON.stringify([k])) err(qui + 'con ' + nome + ' deve rispondere «configurazione» nominando ' + k + ': ' + q.testo.slice(0, 160));
    if (p.richieste.length) err(qui + 'con ' + nome + ' non deve fare richieste all\'archiviazione');
  }
  for (const [nome, luogo] of [['negli Stati Uniti', { sigla: 'NY', stato: 'US' }], ['nel Regno Unito', { sigla: 'LO', stato: 'GB' }], ['in Svizzera', { sigla: 'ZH', stato: 'CH' }], ['quando Bunny non dice il luogo', null], ['quando il modulo del luogo non c\'è', undefined]]) {
    const p = await parte(AMB_PIENO, luogo);
    for (const [metodo, percorso] of [['GET', BASE_M + 'ingresso/'], ['POST', BASE_M + 'ingresso/porta']]) {
      const q = await p.chiedi(metodo, percorso, metodo === 'POST' ? '{"operazione":"avvia"}' : null);
      if (q.stato !== 503 || !q.corpo || q.corpo.motivo !== 'luogo') err(qui + nome + ' il portiere non deve lavorare («luogo»): ' + q.stato + ' ' + q.testo.slice(0, 120));
    }
    if (p.richieste.length) err(qui + nome + ' la password di uno spazio non deve partire');
  }
  for (const serverScelto of ['se.storage.bunnycdn.com', '']) {
    const amb = Object.assign({}, AMB_PIENO); if (serverScelto) amb.SERVER_SPAZIO = serverScelto; else delete amb.SERVER_SPAZIO;
    const p = await parte(amb, FRANCOFORTE);
    await p.chiedi('GET', BASE_M + 'ingresso/');
    await p.chiedi('POST', BASE_M + 'ingresso/porta', JSON.stringify(await D1.forma({ operazione: 'dispositivi' })));
    if (p.richieste.length < 2) err(qui + 'con tutto a posto doveva leggere dai due spazi');
    for (const x of p.richieste) {
      if (x.protocollo !== 'https:' || x.host !== (serverScelto || 'storage.bunnycdn.com')) err(qui + 'una richiesta è partita verso ' + x.protocollo + '//' + x.host);
      const attesa = x.spazio === A.SPAZIO_APP ? A.CHIAVE_SPAZIO_APP : x.spazio === A.SPAZIO_RISERVATO ? A.CHIAVE_SPAZIO_RISERVATO : null;
      if (!attesa || x.chiave !== attesa) err(qui + 'la password di uno spazio è partita verso un altro spazio');
      if (x.spazio === A.SPAZIO_APP && x.metodo !== 'GET') err(qui + 'nello spazio dell\'app il portiere deve soltanto leggere');
    }
  }
  e.note.push('portiere montato: versione ' + v + ' (' + Math.round(Buffer.byteLength(montato) / 1024) + ' KB)');
  return e;
}

module.exports = { prova };
eseguiDaSola(module, prova);
