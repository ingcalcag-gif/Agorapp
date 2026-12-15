/* Prova: l'archiviazione di Bunny vista dagli sportelli (sportelli/deposito-bunny.js; 15/12/2026, giorno 4 della Fase 2:
   voce T-065; libro mastro, § 2.4 e § 3.11). Con un'archiviazione finta che risponde come quella di Bunny, senza rete.

   1. Ogni gesto fa la richiesta giusta: l'indirizzo è «https://<server>/<nome dello spazio>/<percorso senza prefisso>», la
      password è quella dello spazio a cui il percorso appartiene e parte soltanto verso quello spazio; un percorso fuori
      dagli spazi o con «..» non fa partire nulla; senza una variabile o un segreto (pronto() falso) non parte nulla.
   2. Un file che non c'è si legge come «non c'è» e si toglie senza errore; una cartella che non c'è è vuota; l'elenco di
      una cartella non comprende le sottocartelle.
   3. La password respinta (401, 403) non si ritenta, e l'errore dice quale spazio, che cosa si stava facendo e il codice:
      mai la password, mai il nome dello spazio.
   4. I rifiuti passeggeri si ritentano, tre volte in tutto: il «400» di Bunny a chi scrive, le risposte 429 e 5xx,
      l'archiviazione che non risponde. Un «400» a chi legge non si ritenta. Se il rifiuto dura, l'errore porta l'ultimo
      codice (0 = nessuna risposta).
   5. Il deposito conta le richieste che fa davvero, ritentativi compresi. */
'use strict';
const fs = require('fs');
const path = require('path');
const { RADICE, esito, eseguiDaSola } = require('./comune.js');
const D = require('../sportelli/deposito-bunny.js');

const SEGRETI = { eventi: 'password-inventata-degli-eventi', riservato: 'password-inventata-del-riservato' };
const NOMI = { eventi: 'spazio-eventi-inventato', riservato: 'spazio-riservato-inventato' };

async function prova() {
  const e = esito('Archiviazione di Bunny vista dagli sportelli (motivo «deposito», ritentativi, conto)');
  const err = s => e.errori.push(s);
  /* L'archiviazione finta: risposte programmate per percorso (una coda di codici; 0 = non risponde), poi quella normale. */
  function banco() {
    const file = new Map(), richieste = [], code = new Map(), pause = [];
    const fetchFinto = async (u, o = {}) => {
      const url = new URL(u), k = url.pathname, m = o.method || 'GET';
      richieste.push({ m, k, host: url.host, chiave: (o.headers || {}).AccessKey });
      const coda = code.get(m + ' ' + k);
      if (coda && coda.length) { const s = coda.shift(); if (!s) throw new TypeError('rete'); return new Response('{"HttpCode":' + s + ',"Message":"risposta di prova"}', { status: s }); }
      if (m === 'PUT') { file.set(k, String(o.body)); return new Response('', { status: 201 }); }
      if (m === 'DELETE') return new Response('', { status: file.delete(k) ? 200 : 404 });
      if (k.endsWith('/')) { const dentro = [...file.keys()].filter(x => x.startsWith(k)); if (!dentro.length) return new Response('', { status: 404 });
        const nomi = new Set(dentro.map(x => x.slice(k.length).split('/')[0]));
        return new Response(JSON.stringify([...nomi].map(n => ({ ObjectName: n, IsDirectory: !file.has(k + n) }))), { status: 200 }); }
      return file.has(k) ? new Response(file.get(k), { status: 200 }) : new Response('{"HttpCode":404,"Message":"Object Not Found"}', { status: 404 });
    };
    let pronto = true;
    const dep = D.crea({ fetch: fetchFinto, server: () => 'storage.bunnycdn.com', pronto: () => pronto, attesa: async ms => { pause.push(ms); },
      spazi: { 'pubblico/': { etichetta: 'eventi', nome: () => NOMI.eventi, chiave: () => SEGRETI.eventi }, 'riservato/': { etichetta: 'riservato', nome: () => NOMI.riservato, chiave: () => SEGRETI.riservato } } });
    return { dep, file, richieste, pause, rispondi: (m, k, codici) => code.set(m + ' ' + k, codici.slice()), spegni: () => { pronto = false; } };
  }
  const fallisce = async f => { try { await f(); return null; } catch (x) { return x; } };

  /* 1 */
  let b = banco();
  await b.dep.scrivi('pubblico/indice.json', '{"a":1}'); await b.dep.scrivi('riservato/storico/copie/uno.json', '{"b":2}');
  const r0 = b.richieste;
  if (r0.length !== 2 || r0[0].m !== 'PUT' || r0[0].host !== 'storage.bunnycdn.com' || r0[0].k !== '/' + NOMI.eventi + '/indice.json' || r0[0].chiave !== SEGRETI.eventi ||
    r0[1].k !== '/' + NOMI.riservato + '/storico/copie/uno.json' || r0[1].chiave !== SEGRETI.riservato) err('scrivi: indirizzo o password non sono quelli dello spazio del percorso: ' + JSON.stringify(r0.map(x => [x.m, x.k])));
  if (await b.dep.leggi('pubblico/indice.json') !== '{"a":1}') err('leggi: non ridà il file scritto');
  if (b.richieste.some(x => (x.k.startsWith('/' + NOMI.eventi + '/') ? SEGRETI.eventi : SEGRETI.riservato) !== x.chiave)) err('una password è partita verso uno spazio che non è il suo');
  for (const p of ['altro/file.json', 'riservato/../pubblico/indice.json', 'pubblico']) {
    const prima = b.richieste.length, x = await fallisce(() => b.dep.leggi(p));
    if (!x || b.richieste.length !== prima) err('un percorso fuori dagli spazi («' + p + '») non deve far partire nessuna richiesta');
  }
  { const c = banco(); c.spegni(); const x = await fallisce(() => c.dep.leggi('riservato/chiavi.json'));
    if (!x || c.richieste.length || x.deposito) err('senza una variabile o un segreto non deve partire nessuna richiesta, e l\'errore non è un rifiuto dell\'archiviazione'); }

  /* 2 */
  if (await b.dep.leggi('riservato/non-c-e.json') !== null) err('leggi: un file che non c\'è deve dare «non c\'è» (null)');
  if (await fallisce(() => b.dep.togli('riservato/non-c-e.json'))) err('togli: togliere un file che non c\'è non è un errore');
  if ((await b.dep.elenca('pubblico/quadranti/')).length) err('elenca: una cartella che non c\'è deve essere vuota');
  await b.dep.scrivi('riservato/storico/elenco.json', '[]');
  const el = await b.dep.elenca('riservato/storico/');
  if (el.join() !== 'riservato/storico/elenco.json') err('elenca: attesi i soli file della cartella, senza le sottocartelle: ' + el.join());
  await b.dep.togli('riservato/storico/elenco.json');
  if (b.file.has('/' + NOMI.riservato + '/storico/elenco.json')) err('togli: il file è rimasto');

  /* 3 */
  for (const codice of [401, 403]) {
    b = banco(); b.rispondi('GET', '/' + NOMI.riservato + '/chiavi.json', [codice, 200]);
    const x = await fallisce(() => b.dep.leggi('riservato/chiavi.json'));
    if (!x || !x.deposito || x.deposito.spazio !== 'riservato' || x.deposito.che !== 'letto' || x.deposito.stato !== codice) err('password respinta (' + codice + '): l\'errore deve dire spazio, gesto e codice: ' + JSON.stringify(x && x.deposito));
    if (b.richieste.length !== 1 || b.pause.length) err('password respinta (' + codice + '): non si ritenta (richieste: ' + b.richieste.length + ')');
    if (x && (x.message.includes(SEGRETI.riservato) || x.message.includes(NOMI.riservato) || JSON.stringify(x.deposito).includes(NOMI.riservato))) err('l\'errore del deposito non deve contenere la password né il nome dello spazio');
  }
  b = banco(); b.rispondi('GET', '/' + NOMI.eventi + '/quadranti/', [401]);
  let x = await fallisce(() => b.dep.elenca('pubblico/quadranti/'));
  if (!x || !x.deposito || x.deposito.spazio !== 'eventi' || x.deposito.che !== 'elencato' || x.deposito.stato !== 401) err('spazio degli eventi che respinge l\'elenco: ' + JSON.stringify(x && x.deposito));

  /* 4 */
  b = banco(); b.rispondi('PUT', '/' + NOMI.eventi + '/indice.json', [400, 400]);
  if (await fallisce(() => b.dep.scrivi('pubblico/indice.json', '{}'))) err('il «400» passeggero a chi scrive: al terzo tentativo doveva riuscire');
  if (b.richieste.length !== 3 || b.pause.length !== 2 || b.dep.fatte() !== 3 || b.file.get('/' + NOMI.eventi + '/indice.json') !== '{}') err('il «400» passeggero a chi scrive: attese 3 richieste e 2 pause, e il file scritto (richieste ' + b.richieste.length + ', pause ' + b.pause.join('/') + ')');
  b = banco(); b.rispondi('PUT', '/' + NOMI.eventi + '/indice.json', [400, 400, 400]);
  x = await fallisce(() => b.dep.scrivi('pubblico/indice.json', '{}'));
  if (!x || !x.deposito || x.deposito.stato !== 400 || x.deposito.che !== 'scritto' || b.richieste.length !== D.TENTATIVI) err('il «400» che dura: dopo ' + D.TENTATIVI + ' tentativi l\'errore porta il codice 400: ' + JSON.stringify(x && x.deposito) + ', richieste ' + b.richieste.length);
  b = banco(); b.rispondi('GET', '/' + NOMI.riservato + '/stato.json', [400]);
  x = await fallisce(() => b.dep.leggi('riservato/stato.json'));
  if (!x || !x.deposito || x.deposito.stato !== 400 || b.richieste.length !== 1) err('un «400» a chi legge non si ritenta');
  for (const codice of D.PASSEGGERI) {
    b = banco(); b.rispondi('GET', '/' + NOMI.riservato + '/stato.json', [codice]); b.file.set('/' + NOMI.riservato + '/stato.json', '{"v":1}');
    if (await b.dep.leggi('riservato/stato.json') !== '{"v":1}' || b.richieste.length !== 2) err('risposta ' + codice + ' passeggera: al secondo tentativo doveva riuscire');
  }
  b = banco(); b.rispondi('DELETE', '/' + NOMI.eventi + '/quadranti/vecchio.json', [0, 503, 0]);
  x = await fallisce(() => b.dep.togli('pubblico/quadranti/vecchio.json'));
  if (!x || !x.deposito || x.deposito.stato !== 0 || x.deposito.che !== 'tolto' || x.deposito.spazio !== 'eventi' || b.richieste.length !== 3) err('archiviazione che non risponde: dopo tre tentativi l\'errore porta il codice 0: ' + JSON.stringify(x && x.deposito));

  /* 5 */
  b = banco(); await b.dep.leggi('riservato/a.json'); await b.dep.scrivi('riservato/a.json', '1'); await b.dep.elenca('riservato/'); await b.dep.togli('riservato/a.json');
  if (b.dep.fatte() !== 4 || b.richieste.length !== 4) err('il conto delle richieste non torna: ' + b.dep.fatte() + ' contate, ' + b.richieste.length + ' fatte');

  /* il modulo non scrive nei registri e non legge nulla di chi chiama */
  const codice = fs.readFileSync(path.join(RADICE, 'sportelli', 'deposito-bunny.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  if (/console\.|x-forwarded-for|x-real-ip|remoteAddr|\.ip\b/i.test(codice)) err('sportelli/deposito-bunny.js: non deve scrivere nei registri né leggere l\'indirizzo di chi scrive');

  e.note.push('ritentativi: fino a ' + D.TENTATIVI + ' richieste per il «400» a chi scrive, per ' + D.PASSEGGERI.join(', ') + ' e per l\'archiviazione che non risponde; 401 e 403 non si ritentano');
  return e;
}

module.exports = { prova };
eseguiDaSola(module, prova);
