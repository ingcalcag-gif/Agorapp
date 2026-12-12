/* Prova: il banco di prova e gli indirizzi veri della configurazione (11/12/2026, giorno 3 della Fase 2: voci T-064 e
   T-074; libro mastro, § 2.4; documento: sorgenti/LEGGIMI.md, «Nome, recapiti e indirizzi»).

   Dall'11/12/2026 sorgenti/config.js porta gli indirizzi veri del servizio. L'app aperta dal repository (collegamento di
   prova, prove automatiche) è «sul banco di prova» e usa sempre le cose finte; aperta da ogni altro indirizzo usa gli
   indirizzi veri (sorgenti/moduli/banco.js). Questa prova controlla, senza browser:

   1. La regola (sorgenti/moduli/banco.js): il banco c'è con /dist/ nel percorso, fuori dal dominio del servizio; non
      c'è mai sul dominio del servizio e sui suoi nomi, nemmeno con /dist/ nel percorso; non c'è nello spazio delle
      prove su Bunny, dove il fattorino porta l'app senza la cartella dist; sul banco nessun indirizzo vero esce.
   2. La configurazione: ogni indirizzo è https, senza percorso; i servizi su Bunny stanno tutti sul dominio del
      servizio, ognuno a un nome suo; il montaggio rifiuta gli indirizzi fuori forma e l'assenza del dominio.
   3. Nei sorgenti dell'app nessuno legge gli indirizzi della configurazione per conto suo: passano tutti dalla regola,
      tranne la ricerca degli indirizzi (Photon), che è la stessa dentro e fuori dal banco.
   4. Le uscite: il modulo del banco c'è in tutte e due le app; l'app pubblica non nomina da nessuna parte gli indirizzi
      della sola redazione (app della redazione, sportello di pubblicazione, sportello dell'archivio); la politica dei
      contenuti di ogni app ammette soltanto indirizzi che la sua configurazione porta.
   Il comportamento nel browser, dentro e fuori dal banco, lo controlla prove/browser/banco.js. */
'use strict';
const fs = require('fs');
const path = require('path');
const { RADICE, USCITE, leggiUscita, config, riga, esito, eseguiDaSola, elencaFile } = require('./comune.js');
const BANCO = require('../sorgenti/moduli/banco.js');
const { controllaIndirizzi, INDIRIZZI_SOLO_REDAZIONE } = require('../sorgenti/build.js');
const { intestazioni } = require('../sorgenti/controllo-uscita.js');

const luogo = u => { const x = new URL(u); return { protocol: x.protocol, hostname: x.hostname, origin: x.origin, pathname: x.pathname }; };

function prova() {
  const e = esito('Banco di prova e indirizzi veri');
  const err = t => e.errori.push(t);
  const cfg = config(), ind = cfg.indirizzi || {};
  let dominio = ''; try { dominio = new URL(ind.app_pubblica).hostname; } catch (x) { err('config.js: indirizzi.app_pubblica non è un indirizzo'); return e; }

  /* 1. la regola */
  const SUL_BANCO = [
    ['https://raw.githack.com/esempio/Repository/un-ramo/dist/pubblica/index.html', 'https://raw.githack.com/esempio/Repository/un-ramo/'],
    ['https://raw.githack.com/esempio/Repository/un-ramo/dist/redazione/index.html', 'https://raw.githack.com/esempio/Repository/un-ramo/'],
    ['http://127.0.0.1:4321/dist/pubblica/index.html', 'http://127.0.0.1:4321/'],
    ['http://127.0.0.1:4321/dist/prova-nome/pubblica/', 'http://127.0.0.1:4321/'],
    ['https://finto' + dominio + '/dist/pubblica/', 'https://finto' + dominio + '/'],   // un altro dominio che finisce allo stesso modo non è il servizio
  ];
  const FUORI = [
    'https://' + dominio + '/', 'https://' + dominio + '/index.html', 'https://' + dominio + '/testi/it/informativa.html',
    'https://redazione.' + dominio + '/', 'https://prove.' + dominio + '/prove/un-ramo/pubblica/index.html', 'https://prove.' + dominio + '/prove/un-ramo/redazione/',
    /* sul dominio del servizio il banco non c'è mai, nemmeno con /dist/ scritto nell'indirizzo */
    'https://' + dominio + '/dist/pubblica/index.html', 'https://prove.' + dominio + '/prove/un-ramo/dist/pubblica/', 'https://' + dominio.toUpperCase() + '/dist/pubblica/',
    'https://qualcosa.prove.' + dominio + '/dist/redazione/',
    /* altrove senza /dist/: per esempio l'indirizzo di servizio di una zona di consegna */
    'https://zonainventata.esempio.invalid/prove/un-ramo/pubblica/', 'https://esempio.invalid/', 'https://esempio.invalid/distribuzione/pubblica/',
    'file:///home/esempio/dist/pubblica/index.html',
  ];
  for (const [u, atteso] of SUL_BANCO) {
    const b = BANCO.base(luogo(u), cfg);
    if (b !== atteso) err(`regola: ${u} deve essere sul banco di prova con radice ${atteso} (trovato «${b}»)`);
    for (const k of Object.keys(ind)) if (BANCO.indirizzo(k, luogo(u), cfg) !== '') err(`regola: sul banco di prova (${u}) l'indirizzo vero di «${k}» non deve uscire`);
  }
  for (const u of FUORI) {
    const b = BANCO.base(luogo(u), cfg);
    if (b !== '') err(`regola: ${u} non è sul banco di prova (trovato «${b}»)`);
    for (const [k, v] of Object.entries(ind)) if (BANCO.indirizzo(k, luogo(u), cfg) !== v) err(`regola: fuori dal banco (${u}) l'indirizzo di «${k}» deve essere quello della configurazione`);
  }
  if (BANCO.indirizzo('inesistente', luogo('https://' + dominio + '/'), cfg) !== '') err('regola: un servizio che la configurazione non ha deve dare un indirizzo vuoto');
  /* senza il dominio del servizio non si può escludere di essere sul servizio: niente banco, e nessun errore */
  for (const guasta of [{}, { indirizzi: {} }, { indirizzi: { app_pubblica: 'non un indirizzo' } }, null]) {
    let b = 'errore'; try { b = BANCO.base(luogo('http://127.0.0.1:4321/dist/pubblica/'), guasta); } catch (x) { b = 'errore'; }
    if (b !== '') err('regola: con una configurazione senza dominio del servizio il banco non deve esserci (trovato «' + b + '»)');
  }
  for (const l of [null, undefined, {}]) { let b = 'errore'; try { b = BANCO.base(l, cfg); } catch (x) { b = 'errore'; } if (b !== '') err('regola: senza un luogo il banco non deve esserci'); }

  /* 2. la configurazione */
  try { controllaIndirizzi(cfg); } catch (x) { err('configurazione: ' + x.message); }
  const SU_BUNNY = Object.keys(ind).filter(k => k !== 'ricerca_indirizzi');
  const nomi = new Map();
  for (const k of SU_BUNNY) {
    if (!ind[k]) continue;
    let h = ''; try { h = new URL(ind[k]).hostname; } catch (x) { h = ''; }
    if (!BANCO.delServizio(h, cfg)) err(`configurazione: indirizzi.${k} (${ind[k]}) non sta sul dominio del servizio (${dominio})`);
    if (nomi.has(h)) err(`configurazione: indirizzi.${k} e indirizzi.${nomi.get(h)} hanno lo stesso nome (${h}): ogni servizio ha il suo`);
    nomi.set(h, k);
  }
  if (ind.ricerca_indirizzi && BANCO.delServizio(new URL(ind.ricerca_indirizzi).hostname, cfg)) err('configurazione: la ricerca degli indirizzi non sta sul dominio del servizio');
  const RIFIUTATI = [['http://eventi.esempio.invalid', 'senza cifratura'], ['https://eventi.esempio.invalid/cartella', 'con un percorso'], ['https://utente:parola@eventi.esempio.invalid', 'con credenziali'],
    ['https://eventi.esempio.invalid/?a=1', 'con una domanda'], ['https://eventi.esempio.invalid:8443', 'con una porta'], ['eventi.esempio.invalid', 'senza https://'], [' https://eventi.esempio.invalid', 'con uno spazio']];
  for (const [u, come] of RIFIUTATI) {
    let fermato = false; try { controllaIndirizzi({ indirizzi: Object.assign({}, ind, { eventi: u }) }); } catch (x) { fermato = true; }
    if (!fermato) err(`montaggio: un indirizzo ${come} (${u.trim()}) doveva fermare il montaggio`);
  }
  { let fermato = false; try { controllaIndirizzi({ indirizzi: Object.assign({}, ind, { app_pubblica: '' }) }); } catch (x) { fermato = true; }
    if (!fermato) err('montaggio: senza indirizzi.app_pubblica (il dominio del servizio) il montaggio doveva fermarsi'); }
  { let fermato = false; try { controllaIndirizzi({ indirizzi: Object.assign({}, ind, { mappa: '' }) }); } catch (x) { fermato = true; }
    if (fermato) err('montaggio: un indirizzo vuoto (servizio che non esiste ancora) non deve fermare il montaggio'); }

  /* 3. nei sorgenti dell'app gli indirizzi della configurazione si leggono soltanto dalla regola */
  let letture = 0;
  for (const cartella of ['parti', 'redazione', 'moduli']) for (const f of elencaFile(path.join(RADICE, 'sorgenti', cartella))) {
    if (!f.endsWith('.js') || (cartella === 'moduli' && f === 'banco.js') || f === 'traduzioni.js') continue;
    const testo = fs.readFileSync(path.join(RADICE, 'sorgenti', cartella, f), 'utf8');
    for (const m of testo.matchAll(/\.indirizzi\b[^\n]*/g)) {
      letture++;
      if (cartella === 'parti' && f === 'app4.js' && /ricerca_indirizzi/.test(m[0])) continue;
      err(`sorgenti/${cartella}/${f}, riga ${riga(testo, m.index)}: legge gli indirizzi della configurazione per conto suo; deve passare da indirizzoVero() (sorgenti/moduli/banco.js)`);
    }
  }
  if (!letture) err('sorgenti: non trovo più la lettura della ricerca degli indirizzi in app4.js: la prova va aggiornata');

  /* 4. le uscite */
  const soloRed = INDIRIZZI_SOLO_REDAZIONE.map(k => [k, ind[k]]).filter(([, v]) => v);
  if (INDIRIZZI_SOLO_REDAZIONE.join() !== 'app_redazione,sportello_pubblicazione,archivio') err('montaggio: l\'elenco degli indirizzi della sola redazione è cambiato: aggiorna questa prova e sorgenti/intestazioni.json');
  for (const u of USCITE) {
    const file = leggiUscita(u);
    if (!/\.banco\s*=/.test(file['moduli.js'] || '')) err(`${u}/moduli.js: manca il modulo del banco di prova`);
    let scritta = null; try { scritta = JSON.parse((file['config.js'] || '').replace(/^[\s\S]*?window\.AGR_CONFIG = /, '').replace(/;\s*$/, '')); } catch (x) { scritta = null; }
    if (!scritta || !scritta.indirizzi) { err(`${u}/config.js: non si legge`); continue; }
    const attese = Object.keys(ind).filter(k => u === 'redazione' || !INDIRIZZI_SOLO_REDAZIONE.includes(k));
    if (Object.keys(scritta.indirizzi).join() !== attese.join()) err(`${u}/config.js: gli indirizzi scritti devono essere ${attese.join(', ')} (trovati: ${Object.keys(scritta.indirizzi).join(', ')})`);
    for (const k of attese) if (scritta.indirizzi[k] !== ind[k]) err(`${u}/config.js: indirizzi.${k} non è quello di sorgenti/config.js: rimonta`);
    if (u === 'pubblica') for (const [f, testo] of Object.entries(file)) {
      if (typeof testo !== 'string') continue;
      for (const [k, v] of soloRed) if (testo.includes(new URL(v).hostname)) err(`pubblica/${f}: nomina ${new URL(v).hostname} (indirizzi.${k}), che serve soltanto all'app della redazione`);
    }
    /* la politica dei contenuti ammette soltanto ciò che la configurazione di questa app porta */
    let h = null; try { h = intestazioni(cfg, u); } catch (x) { err(`${u}: ${x.message}`); }
    const connessioni = h ? ((h['Content-Security-Policy'].split(';').map(x => x.trim()).find(x => x.startsWith('connect-src ')) || '').split(/\s+/).slice(1)) : [];
    const portati = Object.values(scritta.indirizzi).filter(Boolean).map(a => new URL(a).origin);
    for (const x of connessioni) if (x !== "'self'" && !portati.includes(x)) err(`${u}: la politica dei contenuti ammette ${x}, che la configurazione di questa app non porta`);
    if (u === 'pubblica') for (const [k, v] of soloRed) if (connessioni.includes(new URL(v).origin)) err(`pubblica: la politica dei contenuti ammette indirizzi.${k}, che serve soltanto alla redazione`);
    for (const k of ['eventi', 'mappa']) if (ind[k] && !connessioni.includes(new URL(ind[k]).origin)) err(`${u}: la politica dei contenuti deve ammettere indirizzi.${k} (${ind[k]})`);
  }
  e.note.push('dominio del servizio: ' + dominio + '; indirizzi su Bunny: ' + SU_BUNNY.filter(k => ind[k]).map(k => new URL(ind[k]).hostname).join(', '));
  e.note.push(`regola provata su ${SUL_BANCO.length} indirizzi sul banco e ${FUORI.length} fuori; ${RIFIUTATI.length + 1} configurazioni sbagliate fermate dal montaggio`);
  return e;
}

module.exports = { prova };
eseguiDaSola(module, prova);
