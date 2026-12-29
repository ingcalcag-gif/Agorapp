// Prova il limite dello sportello delle segnalazioni sul servizio vero (voce T-071 del piano di adeguamento; libro
// mastro, § 7.5, misura 3, regole 4 e 7; decisione sul limite del 22/12/2026; documento: docs/segnalazioni.md, «La prova
// del limite»). Fa ciò che fa il telefono di una persona che segnala: chiede il lucchetto e il piccolo compito, chiude
// una segnalazione inventata in una busta, risolve il compito e consegna la busta alla porta aperta. Lo ripete con
// calma, finché lo sportello risponde «troppe».
//
// NON È UNA PROVA AUTOMATICA. Le prove automatiche non contattano mai i servizi veri (decisione dell'11/12/2026): questo
// strumento sì, e per questo non sta in prove/esegui.js, parte soltanto su ordine e soltanto prima del lancio, quando su
// Bunny ci sono solo dati inventati. La sua logica la prova prove/prova-limite.js, senza rete.
//
// Uso, dalla radice del repository:
//   node strumenti/prova-limite.mjs                  dice che cosa farebbe, senza contattare nessuno
//   node strumenti/prova-limite.mjs --davvero        fa il giro
//   node strumenti/prova-limite.mjs --davvero --foglio=strumenti/limite-ordine.json --ramo=<ramo> --cambiato=si
//                                                    come lo lancia .github/workflows/limite.yml
// Esce con 1 se il limite non scatta dove deve o se il giro non si è potuto fare.
//
// Che cosa fa e che cosa non fa.
// - Le prime due buste le consegna nello stesso istante: si vede se lo sportello le conta tutte e due (era da verificare
//   dal 26/11/2026: due richieste arrivate insieme). Poi una busta ogni quindici secondi.
// - Si ferma al primo «troppe» e, in ogni caso, dopo ventiquattro consegne: una trentina di richieste in sei minuti.
//   Passo e tetto sono scritti qui e non nel foglio d'ordine: il foglio non può farne una raffica.
// - Non conosce chiavi né segreti: usa la porta aperta a tutti. Può soltanto consegnare buste chiuse; non legge e non
//   toglie nulla. Le buste consegnate le toglie la Redazione dall'app («Presa in carico»).
// - Una consegna rimasta senza risposta non si ripete: non si saprebbe se è stata contata. Il giro si ferma e lo dice.
// - Dopo il giro lo sportello rifiuta per un'ora anche le segnalazioni delle persone: per questo dal lancio non si usa
//   più, e la variabile PROVA_LIMITE si cancella.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { montaSportello } from './monta-sportello.mjs';

const RADICE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const richiedi = createRequire(import.meta.url);
const S = richiedi(path.join(RADICE, 'sorgenti', 'moduli', 'segnalazione.js'));
/* il limite è quello scritto nello sportello: qui non si ripete nessun numero */
export const LIMITE_ORA = richiedi(path.join(RADICE, 'sportelli', 'segnalazioni.js')).LIMITI.ora;

export const TEMPO_MASSIMO = 20000;       // per una richiesta, risposta compresa
export const PAUSA = 15000;               // tra una consegna e la successiva
export const CONSEGNE = LIMITE_ORA + 4;   // al più, in tutto: oltre il limite restano quattro consegne per vederlo mancare
export const RINNOVO = 4 * 60000;         // l'ora del compito vale dieci minuti: dopo quattro se ne chiede una nuova
export const BIT_MASSIMI = 20;            // un compito più pesante non si risolve qui: si dice e ci si ferma
export const GIA_MASSIME = LIMITE_ORA - 4;
/* Il nome, sul dominio del servizio, da cui si aprono le copie di prova dell'app pubblica (come in controlla-porte.mjs). */
export const NOME_PROVE = 'prove';
/* L'evento della segnalazione inventata: un identificativo con la forma giusta, che non è di nessun evento. */
export const EVENTO = { id: 'provadellimiteaa-robotaaa', titolo: 'Prova del limite (evento inventato)' };

const versioneNelRepository = () => (montaSportello('segnalazioni').match(/Versione ([0-9a-f]{12}):/) || [])[1] || '';
const dueCifre = n => String(n).padStart(2, '0');
const giornoDi = ms => { const d = new Date(ms); return dueCifre(d.getUTCDate()) + '/' + dueCifre(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear(); };
const perche = e => (e && e.cause && e.cause.code) || (e && e.name) || 'errore';

/* La segnalazione inventata numero n: il testo dice da sé che cos'è, così chi la apre nella redazione la riconosce. */
export function segnalazioneInventata(n, giorno) {
  return S.prepara({ id: EVENTO.id, titolo: EVENTO.titolo, motivo: 'altro',
    descrizione: 'Prova del limite n. ' + n + ' del ' + giorno + ': segnalazione inventata, mandata dallo strumento di prova. Non riguarda nessun evento: si può togliere.' });
}

/* Una richiesta, con un tempo massimo. Non segue i rimandi e non porta cookie, password né altro che dica chi è. */
async function chiama(rete, url, metodo, corpo, tempo) {
  const fine = new AbortController(), sveglia = setTimeout(() => fine.abort(), tempo);
  try {
    const r = await rete(url, { method: metodo, redirect: 'manual', signal: fine.signal,
      headers: Object.assign({ accept: 'application/json' }, corpo !== undefined ? { 'content-type': 'application/json' } : {}), ...(corpo !== undefined ? { body: corpo } : {}) });
    const testo = (await r.text()).slice(0, 20000); let json = null; try { json = JSON.parse(testo); } catch (e) { json = null; }
    return { stato: r.status, json: json && typeof json === 'object' && !Array.isArray(json) ? json : {}, origine: r.headers.get('access-control-allow-origin') || '' };
  } finally { clearTimeout(sveglia); }
}

/* Il giro. opzioni (soltanto per la prova senza rete): rete, cfg, attendi(ms), ora().
   → {url, versione, attesa, nodo, origine, avvisi, passi, consegne, accettate, insieme, rifiuto, fermo}
   passi: [{n, come: 'insieme' | 'da sola', esito: 'accettata' | 'troppe' | 'altro', dettaglio}]; fermo: perché il giro
   non è finito (vuoto se è finito). */
export async function provaLimite(opzioni = {}) {
  const rete = opzioni.rete || fetch, tempo = opzioni.tempo || TEMPO_MASSIMO;
  const attendi = opzioni.attendi || (ms => new Promise(r => setTimeout(r, ms))), ora = opzioni.ora || (() => Date.now());
  const cfg = opzioni.cfg || JSON.parse(JSON.stringify(richiedi(path.join(RADICE, 'sorgenti', 'config.js'))));
  const url = cfg.indirizzi.sportello_segnalazioni + '/', attesa = 'https://' + NOME_PROVE + '.' + new URL(cfg.indirizzi.app_pubblica).hostname;
  const E = { url, versione: '', nodo: null, origine: '', attesa, avvisi: [], passi: [], consegne: 0, accettate: 0, insieme: 0, rifiuto: false, fermo: '' };
  const ferma = frase => { E.fermo = frase; return E; };
  /* le domande che non lasciano nulla nello sportello si possono rifare una volta; le consegne no */
  const dueVolte = async f => { let motivo = ''; for (let i = 0; i < 2; i++) { try { return { r: await f() }; } catch (e) { motivo = perche(e); } } return { motivo }; };
  const detto = r => r.stato + (r.json.motivo ? ', «' + r.json.motivo + '»' : '');

  /* 0: chi risponde a questo indirizzo, senza consegnare nulla */
  const chi = await dueVolte(() => chiama(rete, url, 'GET', undefined, tempo));
  if (!chi.r) return ferma('lo sportello non risponde (' + chi.motivo + ')');
  if (chi.r.json.motivo === 'configurazione') return ferma('allo sportello manca una variabile o un segreto: ' + (Array.isArray(chi.r.json.manca) ? chi.r.json.manca.join(', ') : 'non dice quale'));
  if (chi.r.stato !== 405 || chi.r.json.sportello !== 'segnalazioni') return ferma('a questo indirizzo non risponde lo sportello delle segnalazioni (' + detto(chi.r) + ')');
  E.versione = String(chi.r.json.versione || ''); E.nodo = chi.r.json.nodo && typeof chi.r.json.nodo === 'object' ? chi.r.json.nodo : null; E.origine = chi.r.origine;
  const nelRepository = versioneNelRepository();
  if (E.versione !== nelRepository) E.avvisi.push('sullo sportello c\'è la versione ' + (E.versione || 'non detta') + ', nel repository la ' + nelRepository);
  if (E.origine !== attesa) E.avvisi.push('lo sportello risponde all\'app aperta da «' + E.origine + '»: la copia di prova dell\'app pubblica si apre da ' + attesa + ', e dal telefono non riuscirà a usarlo finché ORIGINE_APP non è quell\'indirizzo');

  /* il lucchetto e l'ora del compito */
  async function lucchetto() {
    const x = await dueVolte(() => chiama(rete, url, 'POST', JSON.stringify({ porta: 'aperta', operazione: 'lucchetto' }), tempo));
    if (!x.r) { ferma('lo sportello non risponde alla richiesta del lucchetto (' + x.motivo + ')'); return null; }
    const j = x.r.json, c = j.compito;
    if (x.r.stato === 503 && j.motivo === 'chiuso') { ferma('lo sportello non ha il lucchetto: nel file chiavi.json dello spazio riservato non c\'è un dispositivo ammesso'); return null; }
    if (j.motivo === 'luogo') { ferma('lo sportello non gira su un nodo dell\'Unione europea e rifiuta ogni consegna'); return null; }
    if (x.r.stato !== 200 || !j.lucchetto || typeof j.lucchetto.pubblica !== 'string' || !c || typeof c.quando !== 'string' || !Number.isInteger(c.bit) || c.bit < 0) { ferma('risposta inattesa alla richiesta del lucchetto (' + detto(x.r) + ')'); return null; }
    if (c.bit > BIT_MASSIMI) { ferma('lo sportello chiede un compito a ' + c.bit + ' bit: questo strumento si ferma a ' + BIT_MASSIMI); return null; }
    return { pubblica: j.lucchetto.pubblica, quando: c.quando, bit: c.bit, preso: ora() };
  }
  /* la busta numero n, chiusa e con il suo compito risolto: come la prepara il telefono */
  async function busta(n, L) {
    const b = await S.cifra(segnalazioneInventata(n, giornoDi(ora())), L.pubblica);
    return JSON.stringify({ porta: 'aperta', operazione: 'deposita', busta: b, compito: await S.risolvi(b, L.quando, L.bit) });
  }
  const consegna = corpo => chiama(rete, url, 'POST', corpo, tempo).then(r => r.stato === 200 && r.json.esito === 'fatto' ? { esito: 'accettata', dettaglio: '' }
    : r.stato === 429 && r.json.motivo === 'troppe' ? { esito: 'troppe', dettaglio: '' } : { esito: 'altro', dettaglio: 'risposta ' + detto(r) },
  e => ({ esito: 'altro', dettaglio: 'nessuna risposta (' + perche(e) + '): non si sa se è stata contata' }));
  const annota = (n, come, x) => { E.passi.push({ n, come, esito: x.esito, dettaglio: x.dettaglio }); if (x.esito === 'accettata') E.accettate++; if (x.esito === 'troppe') E.rifiuto = true; return x.esito !== 'altro'; };

  let L = await lucchetto(); if (!L) return E;
  /* 1: due buste nello stesso istante */
  const due = [await busta(1, L), await busta(2, L)], insieme = await Promise.all(due.map(consegna));
  E.consegne = 2;
  const bene = insieme.map((x, i) => annota(i + 1, 'insieme', x));
  E.insieme = insieme.filter(x => x.esito === 'accettata').length;
  if (bene.includes(false)) return ferma('una delle prime due consegne non è andata come doveva (' + insieme.filter(x => x.esito === 'altro').map(x => x.dettaglio).join('; ') + ')');
  /* 2: una alla volta, finché lo sportello dice «troppe» */
  while (!E.rifiuto && E.consegne < CONSEGNE) {
    await attendi(PAUSA);
    if (ora() - L.preso > RINNOVO) { L = await lucchetto(); if (!L) return E; }
    const n = E.consegne + 1, x = await consegna(await busta(n, L));
    E.consegne = n;
    if (!annota(n, 'da sola', x)) return ferma('la consegna n. ' + n + ' non è andata come doveva (' + x.dettaglio + ')');
  }
  return E;
}

/* Il giudizio. gia: quante segnalazioni erano già arrivate allo sportello nell'ora prima del giro (contano anche loro).
   → {ok, scarto, frase}. scarto: le due buste consegnate insieme sono state contate per una. */
export function giudica(E, gia = 0) {
  if (E.fermo) return { ok: false, scarto: false, frase: 'Giro non finito: ' + E.fermo + '. Le consegne accettate fin qui sono ' + E.accettate + ' e contano per un\'ora.' };
  const attese = LIMITE_ORA - gia, prima = gia ? ' (più ' + gia + ' già arrivate nell\'ultima ora)' : '';
  if (!E.rifiuto) return { ok: false, scarto: false, frase: 'Dopo ' + E.consegne + ' consegne, tutte accettate' + prima + ', lo sportello non ha ancora risposto «troppe»: il limite di ' + LIMITE_ORA + ' l\'ora non è scattato.' };
  if (E.accettate === attese) return { ok: true, scarto: false, frase: 'Il limite è scattato dove doveva: ' + E.accettate + ' accettate' + prima + ', poi «troppe».' + (E.insieme === 2 ? ' Le due buste consegnate nello stesso istante sono state contate tutte e due.' : '') };
  if (E.accettate === attese + 1 && E.insieme === 2) return { ok: true, scarto: true, frase: 'Il limite è scattato una consegna più tardi: ' + E.accettate + ' accettate' + prima + ' invece di ' + attese + ', poi «troppe». Le due buste consegnate nello stesso istante sono state contate per una: lo scarto è di una busta, da annotare.' };
  return { ok: false, scarto: false, frase: 'Il conto non torna: ' + E.accettate + ' accettate' + prima + ', attese ' + attese + '. Se nell\'ultima ora erano arrivate altre segnalazioni, il loro numero va scritto nel foglio d\'ordine («gia_mandate»).' };
}

export function racconta(E, G, scrivi = console.log) {
  scrivi('Sportello delle segnalazioni: ' + E.url);
  if (E.versione || E.nodo) scrivi('  versione ' + (E.versione || 'non detta') + '; nodo ' + ((E.nodo && E.nodo.sigla) || 'non detto') + (E.nodo ? ' (Unione europea: ' + (E.nodo.unione ? 'sì' : 'no') + ')' : '') + '; risponde all\'app aperta da ' + (E.origine || 'non detto'));
  for (const a of E.avvisi) scrivi('  ! ' + a);
  if (E.passi.length) scrivi('\nConsegne (limite: ' + LIMITE_ORA + ' l\'ora)');
  const due = E.passi.filter(p => p.come === 'insieme');
  if (due.length) scrivi('  1 e 2, nello stesso istante: ' + due.map(p => p.esito + (p.dettaglio ? ' (' + p.dettaglio + ')' : '')).join(', '));
  for (const p of E.passi.filter(x => x.come !== 'insieme')) scrivi('  ' + p.n + ': ' + p.esito + (p.dettaglio ? ' (' + p.dettaglio + ')' : ''));
  scrivi('\n' + G.frase);
  if (E.accettate) scrivi('Nello sportello restano ' + E.accettate + ' segnalazioni inventate («Prova del limite n. …»): le toglie la Redazione. Per un\'ora lo sportello rifiuta le segnalazioni nuove.');
  return G.ok;
}

/* Il foglio d'ordine: vale soltanto se questo invio lo ha cambiato, sul ramo che nomina, mai su main, con un numero.
   gia_mandate, facoltativo: quante segnalazioni erano già arrivate nell'ultima ora. */
export function ordineValido(foglio, { ramo, cambiato }) {
  if (!foglio || typeof foglio !== 'object' || !Number.isInteger(foglio.numero) || foglio.numero < 0 || typeof foglio.ramo !== 'string') return 'il foglio d\'ordine non ha la forma attesa';
  if (foglio.gia_mandate !== undefined && (!Number.isInteger(foglio.gia_mandate) || foglio.gia_mandate < 0 || foglio.gia_mandate > GIA_MASSIME)) return 'nel foglio «gia_mandate» deve essere un numero tra 0 e ' + GIA_MASSIME;
  if (foglio.numero === 0) return 'il foglio non chiede nulla (numero 0)';
  if (ramo === 'main' || foglio.ramo === 'main') return 'da main non si prova il limite: dal lancio allo sportello arrivano le segnalazioni delle persone';
  if (ramo !== foglio.ramo) return 'il foglio vale per un altro ramo';
  if (cambiato !== 'si') return 'questo invio non ha cambiato il foglio';
  return true;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opz = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : 'si']; }));
  let gia = 0;
  if (opz.foglio) {
    const foglio = JSON.parse(fs.readFileSync(path.resolve(RADICE, opz.foglio), 'utf8')), v = ordineValido(foglio, { ramo: opz.ramo || '', cambiato: opz.cambiato || 'no' });
    if (v !== true) { console.log('Nessuna prova del limite: ' + v + '.'); process.exit(0); }
    gia = foglio.gia_mandate || 0;
  }
  if (opz.davvero !== 'si') {
    const cfg = richiedi(path.join(RADICE, 'sorgenti', 'config.js'));
    console.log('Consegnerei allo sportello ' + cfg.indirizzi.sportello_segnalazioni + '/ segnalazioni inventate e chiuse: due nello stesso istante, poi una ogni ' + PAUSA / 1000 + ' secondi,');
    console.log('fino al primo «troppe» (atteso dopo ' + (LIMITE_ORA - gia) + ' accettate) e in ogni caso non più di ' + CONSEGNE + '. Non ho contattato nessuno: per farlo davvero, --davvero.');
  } else {
    const E = await provaLimite();
    process.exitCode = racconta(E, giudica(E, gia)) ? 0 : 1;
  }
}
