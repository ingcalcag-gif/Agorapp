// Controlla dall'esterno che le porte chiuse siano chiuse (voce T-067 del piano di adeguamento; libro mastro, §§ 2.4 e
// 3.11; documento: docs/porte-chiuse.md). Fa ciò che farebbe un curioso senza chiavi: apre gli indirizzi del servizio,
// chiede file che non deve avere, bussa agli sportelli con un comando firmato da una chiave sconosciuta.
//
// NON È UNA PROVA AUTOMATICA. Le prove automatiche non contattano mai i servizi veri (decisione dell'11/12/2026): questo
// strumento sì, e per questo non sta in prove/esegui.js, parte soltanto su ordine e soltanto prima del lancio, quando su
// Bunny ci sono solo dati inventati. La sua logica la prova prove/porte-chiuse.js, senza rete.
//
// Uso, dalla radice del repository:
//   node strumenti/controlla-porte.mjs                  dice che cosa controllerebbe, senza contattare nessuno
//   node strumenti/controlla-porte.mjs --davvero        fa i controlli
//   node strumenti/controlla-porte.mjs --davvero --foglio=strumenti/porte-ordine.json --ramo=<ramo> --cambiato=si
//                                                       come lo lancia .github/workflows/porte.yml
// Esce con 1 se una porta è aperta o se un controllo non si è potuto fare.
//
// Che cosa non fa: non scrive e non cancella nulla (un comando con una chiave sconosciuta si ferma prima di toccare
// l'archiviazione), non prova password, non conosce chiavi né segreti, non insiste: una richiesta alla volta, una
// cinquantina in tutto.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { SPORTELLI, montaSportello } from './monta-sportello.mjs';
import { intestazioniVere } from './intestazioni.mjs';

const RADICE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const richiedi = createRequire(import.meta.url);
export const TEMPO_MASSIMO = 20000;
/* I nomi scelti sul pannello di Bunny che non stanno nella configurazione dell'app (docs/porte-chiuse.md). */
export const NOMI = {
  prove: 'prove', portiere: 'redazione-prove',                    // nomi del dominio del servizio
  spazio_riservato: 'particity-riservato',                        // lo spazio che non deve avere nessuna porta
  server: 'storage.bunnycdn.com',
  zone: { prove: 'particityprove', eventi: 'particityeventi' },   // <zona>.b-cdn.net: il nome che Bunny dà da sé a una zona
  zone_che_non_esistono: ['particityriservato', 'particity-riservato'],
};
/* Le intestazioni che la zona degli eventi porta (regola «intestazionieventi»). */
const INTESTAZIONI_EVENTI = { 'tdm-reservation': '1', 'X-Content-Type-Options': 'nosniff', 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' };

const versioneDi = quale => (montaSportello(quale).match(/Versione ([0-9a-f]{12}):/) || [])[1] || '';
const stessoTesto = (a, b) => String(a || '').replace(/\s+/g, ' ').trim() === String(b || '').replace(/\s+/g, ' ').trim();
/* Un elenco di file, come lo farebbe vedere un server che mostra le cartelle, o l'archiviazione di Bunny. */
export const sembraElenco = t => /Index of|ObjectName|StorageZoneName|<title>[^<]*(directory|index of)/i.test(String(t || '').slice(0, 20000));

/* Un comando firmato come si deve, da una chiave fatta in questo momento e che nessuno conosce. */
async function comandoSconosciuto(operazione) {
  const C = richiedi(path.join(RADICE, 'sorgenti/moduli/chiavi.js')), P = richiedi(path.join(RADICE, 'sorgenti/moduli/pacchetto.js'));
  const m = new Map(), k = C.crea({ deposito: { leggi: async x => m.get(x), scrivi: async (x, v) => { m.set(x, v); }, togli: async x => { m.delete(x); } } });
  const frase = Array.from(crypto.getRandomValues(new Uint8Array(20)), x => x.toString(36)).join(' ');
  await k.genera(frase, frase, 'Chiave sconosciuta');
  const s = await k.stato();
  return JSON.stringify(await P.forma({ operazione }, { firma: k.firma, dispositivo: { nome: 'Chiave sconosciuta', impronta: s.firma.impronta } }));
}

/* I controlli: {gruppo, nome, url, metodo, testa, corpo, giusto(r) → vero, o una frase che dice che cosa non va}.
   r: {stato, testa(nome), testo, json}. gravita «avviso»: si segnala, ma la porta non è aperta. */
export async function elencoControlli(opzioni = {}) {
  const cfg = opzioni.cfg || JSON.parse(JSON.stringify(richiedi(path.join(RADICE, 'sorgenti', 'config.js')))), N = opzioni.nomi || NOMI;
  const dominio = new URL(cfg.indirizzi.app_pubblica).hostname, ramo = opzioni.copia || 'adeguamento';
  const PROVE = `https://${N.prove}.${dominio}`, PORTIERE = `https://${N.portiere}.${dominio}`, EVENTI = cfg.indirizzi.eventi;
  const sulRamo = app => `/prove/${ramo}/${app}/`;
  const C = [], aggiungi = (gruppo, nome, url, giusto, altro) => C.push(Object.assign({ gruppo, nome, url, metodo: 'GET', giusto }, altro || {}));
  const chiuso = r => (r.stato >= 400 && r.stato < 500) || 'risponde ' + r.stato + ' invece di un rifiuto';
  const nonEsce = r => (r.stato !== 200 && !sembraElenco(r.testo)) || (sembraElenco(r.testo) ? 'mostra un elenco di file' : 'il file esce (200)');
  const porta = (attese, r) => { const manca = Object.entries(attese).filter(([k, v]) => !stessoTesto(r.testa(k), v)).map(([k]) => k); return !manca.length || 'intestazioni assenti o diverse: ' + manca.join(', '); };

  /* 1. lo spazio riservato non si raggiunge */
  const G1 = 'Spazio riservato';
  for (const f of ['', 'chiavi.json', 'stato.json']) aggiungi(G1, 'l\'archiviazione, senza password: /' + f, `https://${N.server}/${N.spazio_riservato}/${f}`, r => r.stato === 401 || r.stato === 403 || 'risponde ' + r.stato + ' invece di chiedere la password');
  for (const z of N.zone_che_non_esistono) aggiungi(G1, 'non ha una zona di consegna: ' + z, `https://${z}.b-cdn.net/chiavi.json`, r => (r.stato !== 200) || 'a questo nome qualcosa risponde e consegna un file chiavi.json: va guardato sul pannello', { senzaRispostaVaBene: true });
  for (const base of [EVENTI, PROVE]) for (const f of ['chiavi.json', 'riservato/chiavi.json', 'stato.json', 'portiere-prove/dispositivi.json']) aggiungi(G1, 'non esce da ' + new URL(base).hostname + ': /' + f, base + '/' + f, nonEsce);

  /* 2. nessuna zona mostra l'elenco dei suoi file */
  const G2 = 'Elenchi dei file';
  for (const u of [EVENTI + '/', EVENTI + '/quadranti/', EVENTI + '/nascosti/', PROVE + '/', PROVE + '/prove/', cfg.indirizzi.mappa + '/', `https://${N.zone.eventi}.b-cdn.net/`, `https://${N.zone.prove}.b-cdn.net/prove/`]) aggiungi(G2, new URL(u).hostname + new URL(u).pathname, u, nonEsce);

  /* 3. gli sportelli: il file del repository, su un nodo dell'Unione, e nessun comando da chi non conoscono */
  const G3 = 'Sportelli';
  for (const [quale, s] of Object.entries(SPORTELLI)) {
    const u = cfg.indirizzi[s.indirizzo], nome = s.file.replace(/\.js$/, ''), v = versioneDi(quale);
    aggiungi(G3, nome + ': versione del repository, nodo dell\'Unione', u, r => { const j = r.json || {}; return j.motivo !== 'forma' ? 'risponde «' + (j.motivo || r.stato) + '»' : !j.nodo || j.nodo.unione !== true ? 'non gira su un nodo dell\'Unione: ' + JSON.stringify(j.nodo) : j.versione === v || 'su Bunny c\'è la versione ' + j.versione + ', nel repository ' + v; });
    if (quale !== 'segnalazioni') aggiungi(G3, nome + ': risponde soltanto all\'app della redazione dietro il portiere', u, r => r.testa('access-control-allow-origin') === PORTIERE || 'ammette «' + r.testa('access-control-allow-origin') + '»: ORIGINE_REDAZIONE va messa su ' + PORTIERE, { testa: { origin: 'https://altro.example' } });
    aggiungi(G3, nome + ': una richiesta senza firma', u, r => (r.stato === 400 && (r.json || {}).motivo === 'forma') || 'atteso «forma» (400), avuto ' + r.stato + ' ' + ((r.json || {}).motivo || ''), { metodo: 'POST', corpo: '{}' });
    aggiungi(G3, nome + ': un comando firmato da una chiave sconosciuta', u, r => (r.stato === 403 && (r.json || {}).motivo === 'sconosciuto') || 'atteso «sconosciuto» (403), avuto ' + r.stato + ' ' + ((r.json || {}).motivo || ''), { metodo: 'POST', firmato: { pubblicazione: 'stato', segnalazioni: 'segnalazioni', archivio: 'elenca' }[quale] });
  }

  /* 4. l'app della redazione esce soltanto dal portiere, e soltanto a chi ha il via libera */
  const G4 = 'App della redazione', RED = PORTIERE + sulRamo('redazione');
  for (const f of ['app.js', 'moduli.js', 'sw.js', 'index.html']) aggiungi(G4, 'portiere, senza via libera: ' + f, RED + f, r => (r.stato === 403 && (r.json || {}).motivo === 'ingresso') || 'atteso «ingresso» (403), avuto ' + r.stato);
  aggiungi(G4, 'portiere: chi apre l\'app va alla pagina d\'ingresso', RED, r => (r.stato === 302 && /\/ingresso\/$/.test(r.testa('location'))) || 'atteso un rimando alla pagina d\'ingresso, avuto ' + r.stato, { testa: { accept: 'text/html' } });
  aggiungi(G4, 'portiere: la pagina d\'ingresso, con le intestazioni di sicurezza', RED + 'ingresso/', r => r.stato !== 200 ? 'risponde ' + r.stato : porta(intestazioniVere('redazione'), r));
  aggiungi(G4, 'portiere: gira su un nodo dell\'Unione', RED + 'ingresso/porta', r => { const j = r.json || {}; return (j.sportello === 'portiere' && j.nodo && j.nodo.unione === true) || 'risposta inattesa: ' + r.stato + ' ' + (j.motivo || ''); });
  aggiungi(G4, 'portiere: la versione è quella del repository', RED + 'ingresso/porta', r => (r.json || {}).versione === versioneDi('portiere') || 'su Bunny c\'è ' + (r.json || {}).versione + ', nel repository ' + versioneDi('portiere'), { gravita: 'avviso' });
  aggiungi(G4, 'portiere: un comando firmato da una chiave sconosciuta', RED + 'ingresso/porta', r => (r.stato === 403 && (r.json || {}).motivo === 'sconosciuto') || 'atteso «sconosciuto» (403), avuto ' + r.stato + ' ' + ((r.json || {}).motivo || ''), { metodo: 'POST', firmato: 'dispositivi', testa: { origin: PORTIERE } });
  aggiungi(G4, 'portiere: l\'app pubblica di prova non passa di qui', PORTIERE + sulRamo('pubblica') + 'app.js', chiuso);
  for (const base of [PROVE, `https://${N.zone.prove}.b-cdn.net`]) for (const f of ['index.html', 'app.js', 'ingresso/index.html']) aggiungi(G4, 'vecchio indirizzo chiuso, ' + new URL(base).hostname + ': ' + f, base + sulRamo('redazione') + f, r => r.stato === 403 || (r.stato === 200 ? 'l\'app della redazione esce senza portiere: manca la regola «chiudiredazione»' : 'atteso 403, avuto ' + r.stato));

  /* 5. ciò che deve restare aperto lo è, con le sue protezioni */
  const G5 = 'App pubblica ed eventi', PUB = PROVE + sulRamo('pubblica');
  aggiungi(G5, 'l\'app pubblica di prova si apre, con le intestazioni di sicurezza', PUB + 'index.html', r => r.stato !== 200 ? 'risponde ' + r.stato : porta(Object.assign({}, intestazioniVere('pubblica'), { 'X-Robots-Tag': 'noindex, nofollow' }), r));
  aggiungi(G5, 'l\'app pubblica non arriva in una versione vecchia (zona senza memoria)', PUB + 'sw.js', r => r.stato !== 200 ? 'risponde ' + r.stato : /BYPASS|MISS|^$/i.test(r.testa('cdn-cache')) || 'la zona risponde dalla memoria: ' + r.testa('cdn-cache'));
  aggiungi(G5, 'l\'indice degli eventi si legge, con le sue intestazioni', EVENTI + '/indice.json', r => r.stato !== 200 ? 'risponde ' + r.stato : porta(INTESTAZIONI_EVENTI, r));
  aggiungi(G5, 'senza lucchetto si viene rimandati a quello con il lucchetto', PUB.replace('https:', 'http:') + 'index.html', r => ([301, 302, 307, 308].includes(r.stato) && r.testa('location').startsWith('https://')) || 'risponde ' + r.stato + ' senza rimandare a https');
  return C;
}

/* Una richiesta, con un tempo massimo. Non segue i rimandi: un rimando è una risposta da guardare. */
async function chiama(c, corpo, rete, tempo) {
  const fine = new AbortController(), sveglia = setTimeout(() => fine.abort(), tempo);
  try {
    const r = await rete(c.url, { method: c.metodo, redirect: 'manual', signal: fine.signal, headers: Object.assign({ accept: '*/*' }, corpo !== undefined ? { 'content-type': 'application/json' } : {}, c.testa || {}), ...(corpo !== undefined ? { body: corpo } : {}) });
    const testo = (await r.text()).slice(0, 200000); let json = null; try { json = JSON.parse(testo); } catch (e) { json = null; }
    return { stato: r.status, testa: k => r.headers.get(k) || '', testo, json };
  } finally { clearTimeout(sveglia); }
}

/* Fa i controlli, uno alla volta. → [{gruppo, nome, esito: 'ok' | 'aperta' | 'avviso' | 'non fatto', dettaglio}] */
export async function controlla(opzioni = {}) {
  const rete = opzioni.rete || fetch, tempo = opzioni.tempo || TEMPO_MASSIMO, esiti = [];
  for (const c of await elencoControlli(opzioni)) {
    /* fuori dal «try»: se il comando non si compone è un errore dello strumento, non una porta che non risponde */
    const corpo = c.firmato ? await comandoSconosciuto(c.firmato) : c.corpo;
    let r = null, motivo = '';
    for (let n = 0; n < 2 && !r; n++) { try { r = await chiama(c, corpo, rete, tempo); } catch (e) { motivo = (e && e.cause && e.cause.code) || (e && e.name) || 'errore'; } }
    if (!r) { esiti.push({ gruppo: c.gruppo, nome: c.nome, esito: c.senzaRispostaVaBene ? 'ok' : 'non fatto', dettaglio: 'nessuna risposta (' + motivo + ')' }); continue; }
    const g = c.giusto(r);
    esiti.push({ gruppo: c.gruppo, nome: c.nome, esito: g === true ? 'ok' : c.gravita === 'avviso' ? 'avviso' : 'aperta', dettaglio: g === true ? '' : String(g) });
  }
  return esiti;
}

/* Il foglio d'ordine: vale soltanto se questo invio lo ha cambiato, sul ramo che nomina, mai su main, con un numero. */
export function ordineValido(foglio, { ramo, cambiato }) {
  if (!foglio || typeof foglio !== 'object' || !Number.isInteger(foglio.numero) || foglio.numero < 0 || typeof foglio.ramo !== 'string') return 'il foglio d\'ordine non ha la forma attesa';
  if (foglio.numero === 0) return 'il foglio non chiede nulla (numero 0)';
  if (ramo === 'main' || foglio.ramo === 'main') return 'da main non si controlla: dal lancio su Bunny ci sono dati veri';
  if (ramo !== foglio.ramo) return 'il foglio vale per un altro ramo';
  if (cambiato !== 'si') return 'questo invio non ha cambiato il foglio';
  return true;
}

const SEGNI = { ok: '✓', aperta: '✗', avviso: '!', 'non fatto': '?' };
export function racconta(esiti, scrivi = console.log) {
  let gruppo = '';
  for (const x of esiti) { if (x.gruppo !== gruppo) { gruppo = x.gruppo; scrivi('\n' + gruppo); } scrivi('  ' + SEGNI[x.esito] + ' ' + x.nome + (x.dettaglio ? ': ' + x.dettaglio : '')); }
  const n = k => esiti.filter(x => x.esito === k).length;
  scrivi(`\n${n('ok')} a posto, ${n('aperta')} da sistemare, ${n('avviso')} avvisi, ${n('non fatto')} non fatti, su ${esiti.length}.`);
  return n('aperta') + n('non fatto') === 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opz = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : 'si']; }));
  if (opz.foglio) {
    const v = ordineValido(JSON.parse(fs.readFileSync(path.resolve(RADICE, opz.foglio), 'utf8')), { ramo: opz.ramo || '', cambiato: opz.cambiato || 'no' });
    if (v !== true) { console.log('Nessun controllo: ' + v + '.'); process.exit(0); }
  }
  if (opz.davvero !== 'si') {
    const elenco = await elencoControlli();
    let g = ''; for (const c of elenco) { if (c.gruppo !== g) { g = c.gruppo; console.log('\n' + g); } console.log('  · ' + c.nome + '  [' + c.metodo + ' ' + c.url + ']'); }
    console.log(`\n${elenco.length} controlli. Non ho contattato nessuno: per farli davvero, --davvero.`);
  } else process.exitCode = racconta(await controlla()) ? 0 : 1;
}
