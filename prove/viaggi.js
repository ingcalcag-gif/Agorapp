/* Prova: il tetto dei cinquanta viaggi (15/12/2026, giorno 4 della Fase 2; voce T-065 del piano di adeguamento;
   documenti: sportelli/montati/LEGGIMI.md, docs/sportello-pubblicazione.md; codice: sportelli/viaggi.js).

   Bunny ammette al più 50 richieste verso l'esterno per ogni richiesta ricevuta da uno script. Qui i tre sportelli
   montati, cioè i file che si incollano su Bunny, lavorano contro un magazzino finto che fa come Bunny: conta le
   richieste e respinge la cinquantunesima (prove/comune.js). L'orologio è finto, così si può far passare il tempo.

   0. Il contatore (sportelli/viaggi.js) conta i gesti, oppure prende il conto vero del deposito; azzera() riparte.
   1. Una pubblicazione che deve scrivere più file di quanti viaggi ci sono (120 eventi in 120 quadranti) viene
      accettata e registrata subito; i file pubblici arrivano a passi, con «allinea». Finché non ha finito, lo sportello
      lo dice (allineato: false, restano; stato.allineamento); alla fine i file pubblici sono esattamente quelli
      dell'indice, con tutti gli eventi, e il segno non c'è più.
   2. Una correzione di tutti e 120 gli eventi (120 file nuovi, 120 da togliere): in ogni momento l'indice che i
      telefoni leggono nomina soltanto file che ci sono; prima dello scambio dell'indice c'è per intero la pubblicazione
      di prima, dopo c'è per intero la nuova.
   2 bis. Una pubblicazione alla volta: mentre un'altra sta ancora arrivando nei file pubblici, «scrivi» e «ripristina»
      sono rifiutati («occupato») senza scrivere nulla; quando l'allineamento di prima è fermo da più di venti secondi,
      la pubblicazione nuova entra e lo porta a termine. Un evento ritirato non resta in nessun file pubblico.
   3. Il caso che fermerebbe la Redazione: decine di eventi finiscono, e il giorno dopo basta pubblicare un solo evento
      per dover riscrivere decine di quadranti. La pubblicazione entra, e gli eventi finiti escono da tutti i file.
   4. Eventi nascosti: con 35 nascosti in archivio, pubblicare un evento costa gli stessi viaggi di sempre (prima: uno
      in più per ogni nascosto); una correzione riscrive il file; un nascosto sospeso esce dai file pubblici alla prima
      richiesta, anche quando il resto dell'allineamento deve ancora cominciare.
   5. Interruzioni: l'archiviazione smette di rispondere a metà dell'allineamento, oppure subito dopo il segno. Resta il
      segno; l'indice continua a nominare soltanto file che ci sono; «allinea» rimette a posto.
   6. Intoppi passeggeri (una risposta 503 ogni quattro): i ritentativi si contano, e nessuna richiesta supera il tetto.
   7. Il registro delle fonti («registro»), la copia di sicurezza («immagine») e la ricostruzione («ricostruisci») a
      pagine: tutto arriva, nulla due volte; una parte con troppi file è rifiutata intera («troppo») senza toccare
      nulla; i resti di una ricostruzione interrotta si sgombrano a passi.
   8. Lo sportello delle segnalazioni (130 in attesa: lettura a pagine; «presa» di cento nomi a passi) e quello
      dell'archivio (le buste del registro a pagine).
   9. Il giro della prova di ripristino sul magazzino (T-072, 29/12/2026; docs/archivio.md): tre eventi inventati, uno
      con un nome; la copia di sicurezza; la rimozione del nome; il ritorno a una copia dello storico con la rimozione
      ripetuta; poi la parte degli eventi svuotata a mano, come dal pannello di Bunny (restano le chiavi ammesse, i
      numeri ricevuti e i file degli altri sportelli), e la ricostruzione dalla copia con la rimozione ripetuta: gli
      eventi tornano senza il nome, lo storico è quello della copia più una copia nuova, il resto non è stato toccato.
   In nessun punto il magazzino ha dovuto respingere una richiesta oltre il tetto. */
'use strict';
const { esito, eseguiDaSola, magazzinoFinto, sportelloMontato, puntiNeiQuadranti } = require('./comune.js');
const C = require('../sorgenti/moduli/chiavi.js'), P = require('../sorgenti/moduli/pacchetto.js'), EL = require('../sorgenti/moduli/elenco-chiavi.js');
const Q = require('../sorgenti/moduli/quadranti.js'), N = require('../sorgenti/moduli/nascosti.js'), S = require('../sorgenti/moduli/segnalazione.js');
const CE = require('../sorgenti/moduli/copia-eventi.js'), V = require('../sportelli/viaggi.js'), SP = require('../sportelli/pubblicazione.js');

const lettere = n => { let s = ''; do { s = String.fromCharCode(97 + n % 26) + s; n = Math.floor(n / 26); } while (n); return s; };
const ID = k => (k + '2222222222222222').slice(0, 16) + '-provaaaa';   // il 2 non è tra le lettere dei nomi: due nomi diversi non danno lo stesso identificativo
/* il centro di 120 quadranti diversi, tutti dentro una regione */
const PUNTI = puntiNeiQuadranti(120);

async function prova() {
  const e = esito('Il tetto dei cinquanta viaggi: gli sportelli lavorano a passi');
  const err = t => { if (e.errori.length < 40) e.errori.push(t); };
  try { await passi(e, err); } catch (x) { err('la prova si è fermata: ' + ((x && x.stack) || x).toString().split('\n').slice(0, 3).join(' | ')); }
  return e;
}
async function passi(e, err) {

  /* 0 */
  {
    const fatti = [], base = { leggi: async p => { fatti.push(p); return null; }, scrivi: async () => {}, togli: async () => {}, elenca: async () => [] };
    const c = V.conta(base);
    if (c.tetto !== 50 || c.liberi() !== 50 - V.RISERVA) err('contatore: con il tetto di Bunny i viaggi liberi all\'inizio devono essere ' + (50 - V.RISERVA));
    await c.deposito.leggi('a'); await c.deposito.scrivi('a', 'x'); await c.deposito.togli('a'); await c.deposito.elenca('a');
    if (c.spesi() !== 4 || c.liberi() !== 50 - V.RISERVA - 4) err('contatore: quattro gesti devono contare quattro viaggi');
    c.azzera(); if (c.spesi() !== 0) err('contatore: azzera() deve far ripartire il conto');
    let vere = 7; const c2 = V.conta(Object.assign({}, base, { fatte: () => vere }));
    c2.azzera(); await c2.deposito.leggi('a'); vere += 3;   // un gesto che il deposito ha dovuto fare tre volte
    if (c2.spesi() !== 3) err('contatore: se il deposito conta le richieste vere, vale il suo conto (ritentativi compresi)');
    if (V.conta(base, 10).tetto !== 50 || V.conta(base, 30).tetto !== 30) err('contatore: un tetto sotto il minimo non si accetta');
  }

  /* ---------- il banco: chiavi, magazzino con il tetto, i tre sportelli montati, l'orologio finto ---------- */
  let adesso = Date.UTC(2026, 11, 15, 9, 0, 0);
  const orologio = () => adesso;
  const dk = new Map(), k = C.crea({ deposito: { leggi: async x => dk.get(x), scrivi: async (x, v) => { dk.set(x, v); }, togli: async x => { dk.delete(x); } } });
  await k.genera('cavallo batteria graffetta corretta', 'cavallo batteria graffetta corretta', 'Portatile di prova');
  const st = await k.stato(), forma = c => P.forma(c, { firma: k.firma, dispositivo: { nome: 'Portatile di prova', impronta: st.firma.impronta }, ora: orologio });
  const chiavi = EL.testo((await EL.ammetti(null, await k.pubbliche())).elenco);
  const banco = async () => {
    const m = magazzinoFinto(); m.file.set('/' + m.amb.SPAZIO_RISERVATO + '/chiavi.json', chiavi);
    const sp = {}; for (const q of ['pubblicazione', 'segnalazioni', 'archivio']) sp[q] = await sportelloMontato(q, m, { orologio, senzaPause: true });
    return { m, sp, RIS: '/' + m.amb.SPAZIO_RISERVATO + '/', EVE: '/' + m.amb.SPAZIO_EVENTI + '/' };
  };
  const B = await banco(), { m: mag, RIS, EVE } = B;
  const massimi = {};
  const consegna = async (b, quale, corpo, nome) => {
    const x = await b.sp[quale].chiedi(new Request('https://sportello.example/', { method: 'POST', body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo) }));
    const t = await x.risposta.text(); let j = {}; try { j = JSON.parse(t); } catch (y) { j = {}; }
    adesso += 1000;   // ogni consegna un secondo dopo: le copie dello storico hanno nomi diversi e in ordine
    if (x.richieste > b.m.tetto) err(nome + ': ' + x.richieste + ' richieste all\'archiviazione, più del tetto');
    massimi[nome] = Math.max(massimi[nome] || 0, x.richieste);
    return { stato: x.risposta.status, corpo: j, testo: t, richieste: x.richieste };
  };
  const manda = async (c, b) => consegna(b || B, 'pubblicazione', await forma(c), c.operazione);

  /* un file del magazzino letto come JSON; {} se non c'è (così un difetto diventa un errore della prova, non un arresto) */
  const json = (b, f) => { try { return JSON.parse(b.m.file.get(f)) || {}; } catch (x) { return {}; } };
  /* che cosa vedono i telefoni: l'indice e i quadranti che nomina */
  const pubblico = b => {
    const eve = '/' + b.m.amb.SPAZIO_EVENTI + '/', t = b.m.file.get(eve + 'indice.json');
    const quadranti = [...b.m.file.keys()].filter(x => x.startsWith(eve + 'quadranti/')), nascosti = [...b.m.file.keys()].filter(x => x.startsWith(eve + 'nascosti/'));
    if (!t) return { indice: null, nominati: [], mancano: [], orfani: quadranti, ids: new Set(), quadranti, nascosti };
    const indice = JSON.parse(t), nominati = Object.values(indice.quadranti).map(q => eve + q.file);
    const ids = new Set(); for (const f of nominati) if (b.m.file.has(f)) for (const ev of JSON.parse(b.m.file.get(f)).eventi || []) ids.add(ev.id);
    return { indice, generato: indice.generato, nominati, mancano: nominati.filter(f => !b.m.file.has(f)), orfani: quadranti.filter(f => !nominati.includes(f)), ids, quadranti, nascosti };
  };
  const intero = (dove, b) => { const p = pubblico(b || B); if (p.mancano.length) err(dove + ': l\'indice nomina ' + p.mancano.length + ' file che non ci sono (i telefoni vedrebbero una pubblicazione a metà)'); return p; };
  /* finisce l'allineamento come fa l'app della redazione: «allinea» finché serve; a ogni passo guarda */
  const finisci = async (dove, r, b, aOgniPasso) => {
    let giri = 0, restano = r.corpo.restano;
    while (r.corpo.allineato === false) {
      if (++giri > 60) { err(dove + ': l\'allineamento non finisce'); break; }
      r = await manda({ operazione: 'allinea' }, b);
      if (r.stato !== 200) { err(dove + ': «allinea» rifiutata: ' + r.testo.slice(0, 200)); break; }
      if (!(r.corpo.restano < restano)) { err(dove + ': un passo di «allinea» non ha fatto avanzare il lavoro (' + restano + ' → ' + r.corpo.restano + ')'); break; }
      restano = r.corpo.restano; intero(dove + ', passo ' + giri, b); if (aOgniPasso) aOgniPasso(giri);
    }
    return giri;
  };
  const aPosto = (dove, attesi, b) => {
    b = b || B; const p = intero(dove, b), ris = '/' + b.m.amb.SPAZIO_RISERVATO + '/';
    if (p.orfani.length) err(dove + ': restano ' + p.orfani.length + ' quadranti che l\'indice non nomina');
    if (b.m.file.has(ris + 'allineamento.json')) err(dove + ': ad allineamento finito il segno deve sparire');
    const mancanti = attesi.filter(id => !p.ids.has(id)), inPiu = [...p.ids].filter(id => !attesi.includes(id));
    if (mancanti.length || inPiu.length) err(dove + ': nei file pubblici mancano ' + mancanti.length + ' eventi e ce ne sono ' + inPiu.length + ' in più');
    return p;
  };

  const giorno = ms => new Date(ms).toISOString().slice(0, 10);
  const ev = (nome, punto, quando, titolo) => ({ id: ID(nome), titolo: titolo || 'Evento inventato ' + nome, strato: 'musica', inizio: quando + 'T18:00', fine: quando + 'T20:00', luogo: 'Sala inventata', indirizzo: 'Via Inventata 1',
    collocazione: 'indirizzo', lat: punto[0], lng: punto[1], descrizione: 'Evento inventato per la prova dei viaggi.', fonte: { testo: 'Fonte inventata' }, modificato: new Date(adesso).toISOString().slice(0, 19) + 'Z' });
  if (new Set(PUNTI.map(p => Q.quadrante(p[0], p[1]))).size !== 120) err('la prova ha bisogno di 120 quadranti diversi');
  const lontano = giorno(adesso + 30 * 864e5), lunghi = PUNTI.map((p, i) => ev('l' + lettere(i), p, lontano));
  const idLunghi = lunghi.map(x => x.id);

  /* 1 */
  let r = await manda({ operazione: 'stato' });
  if (r.stato !== 200 || r.corpo.allineamento !== null) err('stato, archivio vuoto: atteso «allineamento: null»: ' + r.testo.slice(0, 200));
  r = await manda({ operazione: 'scrivi', pubblica: lunghi });
  if (r.stato !== 200 || r.corpo.allineato !== false || !(r.corpo.restano > 0) || r.corpo.eventi !== 120) err('120 eventi in 120 quadranti: la pubblicazione deve entrare e dire che i file pubblici non sono ancora tutti a posto: ' + r.testo.slice(0, 240));
  if (pubblico(B).indice) err('120 quadranti nuovi: l\'indice non si scrive finché i quadranti che nomina non ci sono tutti');
  let s = await manda({ operazione: 'stato' });
  if ((s.corpo.eventi || []).length !== 120 || !s.corpo.allineamento || s.corpo.allineamento.copia !== r.corpo.copia) err('stato durante l\'allineamento: gli eventi ci sono già tutti, e «allineamento» dice di quale pubblicazione: ' + JSON.stringify(s.corpo.allineamento));
  const giri1 = await finisci('prima pubblicazione', r);
  aPosto('prima pubblicazione', idLunghi);
  s = await manda({ operazione: 'stato' }); if (s.corpo.allineamento !== null) err('stato ad allineamento finito: atteso «allineamento: null»');
  r = await manda({ operazione: 'allinea' }); if (r.stato !== 200 || r.corpo.allineato !== true || r.corpo.restano !== 0 || r.richieste > 6) err('«allinea» senza nulla da fare: risponde subito «allineato» (' + r.richieste + ' richieste): ' + r.testo.slice(0, 160));

  /* 2 */
  const prima2 = pubblico(B), corretti = lunghi.map(x => Object.assign({}, x, { titolo: x.titolo + ' (corretto)' }));
  r = await manda({ operazione: 'scrivi', pubblica: corretti });
  if (r.stato !== 200 || r.corpo.allineato !== false || r.corpo.riepilogo.corretti.length !== 120) err('120 correzioni: la pubblicazione deve entrare e proseguire a passi: ' + r.testo.slice(0, 200));
  let scambio = 0;
  const guarda = dove => {
    const p = intero(dove);
    if (p.generato === prima2.generato) { if (scambio) err(dove + ': l\'indice è tornato a quello di prima'); if (prima2.nominati.some(f => !mag.file.has(f))) err(dove + ': prima dello scambio dell\'indice i quadranti di prima devono esserci tutti'); }
    else { scambio = scambio || 1; if (p.nominati.length !== 120 || [...p.ids].length !== 120) err(dove + ': dopo lo scambio dell\'indice la pubblicazione nuova deve esserci per intero'); }
  };
  guarda('120 correzioni, prima richiesta');
  const giri2 = await finisci('120 correzioni', r, B, n => guarda('120 correzioni, passo ' + n));
  const dopo2 = aPosto('120 correzioni', idLunghi);
  if (dopo2.generato === prima2.generato || prima2.nominati.some(f => mag.file.has(f))) err('120 correzioni: alla fine l\'indice è quello nuovo e i quadranti di prima sono stati tolti');
  for (const f of dopo2.nominati) if (!(json(B, f).eventi || []).every(x => / \(corretto\)$/.test(x.titolo))) { err('120 correzioni: nei quadranti nuovi ci devono essere gli eventi corretti'); break; }

  /* 2 bis: una pubblicazione alla volta */
  const altra = ev('altra', PUNTI[3], lontano);
  r = await manda({ operazione: 'scrivi', pubblica: lunghi });   // 120 quadranti da riscrivere: l'allineamento resta a metà
  if (r.stato !== 200 || r.corpo.allineato !== false) err('una alla volta: la pubblicazione di partenza doveva restare a metà: ' + r.testo.slice(0, 160));
  const fermo = mag.file.get(RIS + 'stato.json'), copiaDiPrima = r.corpo.copia;
  let r2 = await manda({ operazione: 'scrivi', pubblica: [altra] });
  if (r2.stato !== 422 || r2.corpo.motivo !== 'occupato' || !(r2.corpo.tra > 0 && r2.corpo.tra <= SP.OCCUPATO_MS / 1000) || mag.file.get(RIS + 'stato.json') !== fermo) err('una alla volta: mentre un\'altra pubblicazione sta arrivando nei file pubblici, «scrivi» deve essere rifiutato («occupato», con i secondi da aspettare) senza scrivere nulla: ' + r2.testo.slice(0, 200));
  r2 = await manda({ operazione: 'ripristina', da: copiaDiPrima, eventi: lunghi });
  if (r2.stato !== 422 || r2.corpo.motivo !== 'occupato' || mag.file.get(RIS + 'stato.json') !== fermo) err('una alla volta: anche «ripristina» deve essere rifiutato («occupato»): ' + r2.testo.slice(0, 200));
  intero('una alla volta, dopo i rifiuti');
  adesso += SP.OCCUPATO_MS + 5000;   // il segno è vecchio: l'allineamento di prima è fermo, e la pubblicazione nuova subentra
  r2 = await manda({ operazione: 'scrivi', pubblica: [altra] });
  if (r2.stato !== 200 || r2.corpo.riepilogo.pubblicati.length !== 1) err('una alla volta: con il segno vecchio la pubblicazione nuova deve entrare: ' + r2.testo.slice(0, 200));
  await finisci('pubblicazione che subentra', r2); aPosto('pubblicazione che subentra', idLunghi.concat([altra.id]));
  r2 = await manda({ operazione: 'scrivi', ritira: [{ id: altra.id, motivo: 'errore' }] }); await finisci('ritiro', r2);
  if (r2.stato !== 200 || [...mag.file.entries()].some(([f, t]) => f.startsWith(EVE) && t.includes(altra.id))) err('un evento ritirato non deve restare in nessun file pubblico: ' + r2.testo.slice(0, 160));
  aPosto('ritiro', idLunghi);

  /* 3 */
  const oggi = giorno(adesso), brevi = PUNTI.slice(0, 60).map((p, i) => ev('b' + lettere(i), p, oggi));
  r = await manda({ operazione: 'scrivi', pubblica: brevi }); await finisci('60 eventi di oggi', r);
  aPosto('60 eventi di oggi', idLunghi.concat(brevi.map(x => x.id)));
  adesso += 3 * 864e5;   // tre giorni dopo: i sessanta eventi sono finiti
  const nuovo = ev('nuovo', PUNTI[119], lontano);
  r = await manda({ operazione: 'scrivi', pubblica: [nuovo] });
  if (r.stato !== 200 || r.corpo.allineato !== false || r.corpo.riepilogo.pubblicati.length !== 1) err('un solo evento dopo che sessanta sono finiti: la pubblicazione deve entrare (prima chiedeva più viaggi di quanti Bunny ne conceda, e non sarebbe più passato nulla): ' + r.testo.slice(0, 240));
  const giri3 = await finisci('un evento dopo sessanta uscite', r);
  const dopo3 = aPosto('un evento dopo sessanta uscite', idLunghi.concat([nuovo.id]));
  if ([...mag.file.entries()].some(([f, t]) => f.startsWith(EVE) && brevi.some(x => t.includes(x.id)))) err('gli eventi finiti non devono restare in nessun file pubblico');
  const tutti = idLunghi.concat([nuovo.id]);

  /* 4 */
  const fileNascosto = n => ({ formato: N.TIPO, versione: N.VERSIONE, 'tdm-reservation': 1, kdf: { nome: 'PBKDF2', hash: 'SHA-256', giri: N.GIRI, sale: 'A'.repeat(22) }, cifra: { nome: 'AES-GCM', iv: 'B'.repeat(16) }, dati: 'C'.repeat(40) + n });
  const impronta = i => (i.toString(16).padStart(4, '0')).repeat(16);
  const voce = (i, n) => ({ id: ID('n' + lettere(i)), impronta: impronta(i + 1), giorno: lontano, file: fileNascosto(n || '') });
  const nascosti = []; for (let i = 0; i < 35; i++) nascosti.push(voce(i));
  r = await manda({ operazione: 'scrivi', nascosti }); await finisci('35 nascosti', r);
  if (pubblico(B).nascosti.length !== 35) err('35 nascosti: dovevano esserci 35 file in nascosti/ (ce ne sono ' + pubblico(B).nascosti.length + ')');
  r = await manda({ operazione: 'scrivi', pubblica: [Object.assign({}, nuovo, { titolo: 'Evento nuovo, corretto' })] });
  if (r.stato !== 200 || r.corpo.allineato !== true || r.richieste > 20) err('un evento con 35 nascosti in archivio: deve bastare una richiesta, senza rileggere i nascosti (' + r.richieste + ' richieste al magazzino; prima erano 24 più una per nascosto)');
  const unEvento = r.richieste;
  r = await manda({ operazione: 'scrivi', nascosti: [voce(3, 'corretto')] });
  if (r.stato !== 200 || r.corpo.allineato !== true || json(B, EVE + 'nascosti/' + impronta(4) + '.json').dati !== 'C'.repeat(40) + 'corretto') err('la correzione di un nascosto deve riscrivere il suo file: ' + r.testo.slice(0, 200));
  r = await manda({ operazione: 'scrivi', sospendi: [voce(7).id], pubblica: corretti });   // un nascosto sospeso, insieme a 120 quadranti da riscrivere
  if (r.stato !== 200 || r.corpo.allineato !== false) err('nascosto sospeso con 120 quadranti da riscrivere: atteso un allineamento a passi: ' + r.testo.slice(0, 200));
  if (mag.file.has(EVE + 'nascosti/' + impronta(8) + '.json')) err('un nascosto sospeso deve uscire dai file pubblici alla prima richiesta, prima di tutto il resto');
  await finisci('nascosto sospeso', r); aPosto('nascosto sospeso', tutti);
  if (pubblico(B).nascosti.length !== 34) err('dopo la sospensione dovevano restare 34 file nascosti');

  /* 5a: l'archiviazione smette di rispondere dopo trenta richieste, a metà dell'allineamento */
  const prima5 = pubblico(B);
  mag.prima = (percorso, metodo, n) => { if (n > 30) throw new Error('archiviazione ferma'); return null; };
  r = await manda({ operazione: 'scrivi', pubblica: lunghi });   // nell'elenco ci sono gli eventi corretti: tornano com'erano, e cambiano 120 quadranti
  mag.prima = null;
  if (r.stato !== 502 || r.corpo.motivo !== 'deposito') err('archiviazione che si ferma a metà: atteso il rifiuto «deposito»: ' + r.stato + ' ' + r.testo.slice(0, 200));
  if (!mag.file.has(RIS + 'allineamento.json')) err('archiviazione che si ferma a metà: il segno deve restare');
  let p5 = intero('archiviazione ferma a metà');
  if (p5.generato !== prima5.generato) err('archiviazione ferma a metà: l\'indice deve essere ancora quello di prima');
  s = await manda({ operazione: 'stato' });
  if (!s.corpo.allineamento || ((s.corpo.eventi || []).find(x => x.id === idLunghi[0]) || {}).titolo !== lunghi[0].titolo) err('dopo l\'interruzione: l\'elenco riservato ha già le correzioni e «stato» dice che l\'allineamento non è finito');
  r = await manda({ operazione: 'allinea' });
  if (r.stato !== 200) err('«allinea» dopo l\'interruzione: ' + r.testo.slice(0, 200));
  await finisci('dopo l\'interruzione', r); p5 = aPosto('dopo l\'interruzione', tutti);
  if (!p5.nominati.length || p5.nominati.some(f => (json(B, f).eventi || []).some(x => / \(corretto\)$/.test(x.titolo)))) err('dopo l\'interruzione: «allinea» deve portare nei file pubblici le correzioni registrate');
  /* 5b: l'archiviazione rifiuta l'elenco riservato, subito dopo il segno */
  const prima5b = pubblico(B);
  mag.prima = (percorso, metodo) => (metodo === 'PUT' && percorso.endsWith('/stato.json') ? new Response('', { status: 503 }) : null);
  r = await manda({ operazione: 'scrivi', pubblica: corretti });
  mag.prima = null;
  if (r.stato !== 502 || r.corpo.motivo !== 'deposito' || r.corpo.spazio !== 'riservato' || r.corpo.codice !== 503) err('elenco riservato rifiutato: atteso «deposito» per lo spazio riservato con il codice 503: ' + r.testo.slice(0, 200));
  s = await manda({ operazione: 'stato' });
  if (!s.corpo.allineamento || ((s.corpo.eventi || []).find(x => x.id === idLunghi[0]) || {}).titolo !== lunghi[0].titolo) err('elenco riservato rifiutato: l\'elenco resta quello di prima e il segno c\'è');
  r = await manda({ operazione: 'allinea' }); await finisci('segno senza elenco', r);
  const dopo5b = aPosto('segno senza elenco', tutti);
  if (dopo5b.nominati.join() !== prima5b.nominati.join()) err('segno senza elenco: «allinea» non deve cambiare i file pubblici, che erano già quelli dell\'elenco');

  /* 6 */
  mag.prima = (percorso, metodo, n) => (n % 4 === 0 ? new Response('', { status: 503 }) : null);
  r = await manda({ operazione: 'scrivi', pubblica: corretti });
  if (r.stato !== 200 || r.corpo.allineato !== false) err('con un intoppo ogni quattro richieste la pubblicazione deve entrare lo stesso, e proseguire a passi: ' + r.testo.slice(0, 200));
  const giri6 = await finisci('intoppi passeggeri', r);
  mag.prima = null;
  aPosto('intoppi passeggeri', tutti);

  /* 7: il registro, la copia di sicurezza, la ricostruzione */
  const busta = n => ({ tipo: 'registro-fonti-redazione', v: 1, iv: 'A'.repeat(16), dati: 'AAAA' + n });
  const conBusta = [];
  for (let i = 0; i < 45; i++) { const x = ev('r' + lettere(i), PUNTI[i % 3], lontano); conBusta.push(x.id); r = await manda({ operazione: 'scrivi', pubblica: [x], registro: busta(i) }); if (r.stato !== 200 || r.corpo.allineato !== true) { err('pubblicazione con la busta del registro n. ' + i + ': ' + r.testo.slice(0, 200)); break; } }
  const conRegistro = r.richieste;
  const righe = [...mag.file.keys()].filter(x => x.startsWith(RIS + 'registro/righe/')).length;
  {
    const buste = [], pubblicati = []; let dopo, copieDopo, busteFinite = false, copieFinite = false, giri = 0;
    while (!(busteFinite && copieFinite)) {
      if (++giri > 80) { err('registro: la lettura a pagine non finisce'); break; }
      const c = { operazione: 'registro' }; if (dopo) c.dopo = dopo;
      if (!copieFinite) { c.da = giorno(adesso - 9 * 864e5); c.a = giorno(adesso + 864e5); if (copieDopo) c.copieDopo = copieDopo; }
      r = await manda(c); if (r.stato !== 200) { err('registro: ' + r.testo.slice(0, 200)); break; }
      buste.push(...r.corpo.buste); pubblicati.push(...r.corpo.pubblicati);
      if (r.corpo.altre) dopo = r.corpo.seguito; else { busteFinite = true; if (r.corpo.buste.length) dopo = r.corpo.buste[r.corpo.buste.length - 1].nome; }
      if (!c.da || !r.corpo.copie.altre) copieFinite = true; else copieDopo = r.corpo.copie.dopo;
    }
    if (buste.length !== righe || righe !== 45 || new Set(buste.map(x => x.nome)).size !== righe) err('registro a pagine: attese 45 buste, ognuna una volta (arrivate ' + buste.length + ', file ' + righe + ')');
    const attesi = new Set(tutti.concat([altra.id], brevi.map(x => x.id), nascosti.map(x => x.id), conBusta)), avuti = new Set(pubblicati.map(x => x.id));
    if (avuti.size !== attesi.size || pubblicati.length !== avuti.size || [...attesi].some(id => !avuti.has(id))) err('registro a pagine: gli eventi pubblicati per la prima volta nel periodo devono arrivare tutti, una volta (attesi ' + attesi.size + ', arrivati ' + pubblicati.length + ', diversi ' + avuti.size + ')');
    if (giri < 3) err('registro a pagine: con 45 buste e decine di copie servono più richieste (fatte ' + giri + ')');
    if ((pubblicati.find(x => x.id === conBusta[0]) || {}).codice !== 'F-00001') err('registro: il primo evento con la busta ha il codice F-00001');
    e.note.push('registro delle fonti: ' + buste.length + ' buste e ' + pubblicati.length + ' eventi pubblicati letti in ' + giri + ' richieste');
  }
  const copia = []; let totale = 0;
  {
    let dopo, giri = 0;
    for (;;) {
      if (++giri > 80) { err('immagine: la lettura a pagine non finisce'); break; }
      r = await manda(Object.assign({ operazione: 'immagine' }, dopo ? { dopo } : {})); if (r.stato !== 200) { err('immagine: ' + r.testo.slice(0, 200)); break; }
      copia.push(...r.corpo.file); totale = r.corpo.totale;
      if (!r.corpo.seguito) break; dopo = r.corpo.seguito;
    }
    const veri = [...mag.file.keys()].filter(x => x.startsWith(RIS) && SP.nellImmagine('riservato/' + x.slice(RIS.length))).sort();
    if (copia.length !== veri.length || totale !== veri.length || copia.some((x, i) => RIS + x.percorso.slice('riservato/'.length) !== veri[i] || x.testo !== mag.file.get(veri[i]))) err('immagine a pagine: devono arrivare tutti i file della copia, in ordine e identici (arrivati ' + copia.length + ', nel magazzino ' + veri.length + ')');
    if (giri < 3) err('immagine a pagine: con ' + veri.length + ' file servono più richieste (fatte ' + giri + ')');
    e.note.push('copia di sicurezza: ' + copia.length + ' file letti in ' + giri + ' richieste');
  }
  {
    const B2 = await banco(), statoCopia = JSON.parse((copia.find(x => x.percorso === CE.STATO) || { testo: '{"eventi":[]}' }).testo);
    const gruppi = CE.parti(copia, statoCopia, undefined, SP.MAX_FILE_PARTE), id = '0123456789abcdef';
    const parte = async (i, g, comeId) => consegna(B2, 'pubblicazione', { pacchetto: await forma({ operazione: 'ricostruisci', id: comeId || id, parte: i + 1, di: gruppi.length, file: await CE.impronte(g), da: 'prova' }), file: g }, 'ricostruisci');
    if (gruppi.some(g => g.length > SP.MAX_FILE_PARTE) || gruppi.length < 5) err('le parti della ricostruzione devono avere al più ' + SP.MAX_FILE_PARTE + ' file (parti: ' + gruppi.map(g => g.length).join(', ') + ')');
    /* una parte con troppi file: rifiutata intera, e non resta nulla */
    const troppi = copia.filter(x => x.percorso !== CE.STATO).slice(0, SP.MAX_FILE_PARTE + 1);
    r = await consegna(B2, 'pubblicazione', { pacchetto: await forma({ operazione: 'ricostruisci', id, parte: 1, di: 9, file: await CE.impronte(troppi) }), file: troppi }, 'ricostruisci');
    if (r.stato !== 422 || r.corpo.motivo !== 'troppo' || r.corpo.massimo !== SP.MAX_FILE_PARTE) err('una parte con ' + troppi.length + ' file deve essere rifiutata («troppo»): ' + r.testo.slice(0, 200));
    if ([...B2.m.file.keys()].some(x => !/\/(chiavi|visti)\.json$/.test(x))) err('la parte rifiutata non deve lasciare file: ' + [...B2.m.file.keys()].join(', '));
    /* una ricostruzione interrotta dopo quattro parti, poi da capo con un altro numero: prima lo sgombero, a passi */
    for (let i = 0; i < 4; i++) { r = await parte(i, gruppi[i]); if (r.stato !== 200 || r.corpo.parte !== i + 1) { err('ricostruzione, parte ' + (i + 1) + ': ' + r.testo.slice(0, 200)); break; } }
    r = await manda({ operazione: 'scrivi', pubblica: [nuovo] }, B2); if (r.corpo.motivo !== 'ricostruzione') err('durante una ricostruzione non si pubblica: ' + r.testo.slice(0, 160));
    let sgomberi = 0;
    for (;;) { r = await parte(0, gruppi[0], 'fedcba9876543210'); if (r.stato !== 200 || r.corpo.parte !== 0 || ++sgomberi > 20) break; }
    if (r.stato !== 200 || r.corpo.parte !== 1 || sgomberi < 3) err('ricostruzione ricominciata: i resti (' + 4 * SP.MAX_FILE_PARTE + ' file) si sgombrano in più richieste, poi la prima parte entra (sgomberi: ' + sgomberi + '): ' + r.testo.slice(0, 200));
    for (let i = 1; i < gruppi.length; i++) { r = await parte(i, gruppi[i], 'fedcba9876543210'); if (r.stato !== 200 || r.corpo.parte !== i + 1) { err('ricostruzione, parte ' + (i + 1) + ' di ' + gruppi.length + ': ' + r.testo.slice(0, 200)); break; } }
    if (r.corpo.allineato !== false || r.corpo.eventi !== statoCopia.eventi.length) err('ultima parte della ricostruzione: gli eventi tornano tutti e i file pubblici arrivano a passi: ' + r.testo.slice(0, 200));
    if (B2.m.file.has('/' + B2.m.amb.SPAZIO_RISERVATO + '/ricostruzione.json')) err('a ricostruzione finita il suo segno deve sparire');
    await finisci('ricostruzione', r, B2);
    aPosto('ricostruzione', statoCopia.eventi.map(x => x.id), B2);
    if (pubblico(B2).nascosti.length !== 34) err('ricostruzione: i file nascosti dovevano tornare (34)');
    for (const f of copia) if (f.percorso !== CE.STATO && f.percorso !== CE.ELENCO && B2.m.file.get('/' + B2.m.amb.SPAZIO_RISERVATO + '/' + f.percorso.slice('riservato/'.length)) !== f.testo) { err('ricostruzione: il file ' + f.percorso + ' non è tornato identico'); break; }
    if (B2.m.conto.oltre) err('ricostruzione: il magazzino ha respinto ' + B2.m.conto.oltre + ' richieste oltre il tetto');
    e.note.push('ricostruzione: ' + copia.length + ' file in ' + gruppi.length + ' parti, dopo ' + sgomberi + ' richieste di sgombero di una ricostruzione interrotta');
  }

  /* 8: segnalazioni e archivio */
  {
    const nomi = [];
    for (let i = 0; i < 130; i++) {
      const nome = new Date(adesso + i * 1000).toISOString().replace(/[:.]/g, '-') + '-' + i.toString(16).padStart(8, '0'); nomi.push(nome);
      mag.file.set(RIS + 'segnalazioni/arrivate/' + nome + '.json', JSON.stringify({ tipo: 'segnalazione-arrivata', v: 1, nome, arrivo: new Date(adesso + i * 1000).toISOString(),
        busta: { tipo: S.TIPO_BUSTA, v: S.VERSIONE, effimera: 'E'.repeat(87), iv: 'I'.repeat(16), dati: 'D'.repeat(30) } }));
    }
    const lette = []; let dopo, giri = 0;
    for (;;) {
      if (++giri > 40) { err('segnalazioni: la lettura a pagine non finisce'); break; }
      r = await consegna(B, 'segnalazioni', await forma(Object.assign({ operazione: 'segnalazioni' }, dopo ? { dopo } : {})), 'segnalazioni');
      if (r.stato !== 200) { err('segnalazioni: ' + r.testo.slice(0, 200)); break; }
      lette.push(...r.corpo.segnalazioni.map(x => x.nome)); if (r.corpo.attesa !== 130) err('segnalazioni: «attesa» deve dire quante ce ne sono in tutto (130): ' + r.corpo.attesa);
      if (!r.corpo.altre) break; dopo = r.corpo.seguito;
    }
    if (lette.join() !== nomi.join() || giri < 3) err('segnalazioni a pagine: devono arrivare tutte e 130, dalla più vecchia, una volta (arrivate ' + lette.length + ' in ' + giri + ' richieste)');
    let daTogliere = nomi.slice(0, 100), tolte = 0, prese = 0;
    while (daTogliere.length) {
      if (++prese > 20) { err('presa: non finisce'); break; }
      r = await consegna(B, 'segnalazioni', await forma({ operazione: 'presa', nomi: daTogliere }), 'presa');
      if (r.stato !== 200 || !r.corpo.tolte.length) { err('presa: ' + r.testo.slice(0, 200)); break; }
      tolte += r.corpo.tolte.length; daTogliere = r.corpo.restano;
    }
    const rimaste = [...mag.file.keys()].filter(x => x.startsWith(RIS + 'segnalazioni/arrivate/')).length;
    if (tolte !== 100 || rimaste !== 30 || prese < 2) err('presa di cento segnalazioni: a passi, e alla fine ne restano trenta (tolte ' + tolte + ', rimaste ' + rimaste + ', richieste ' + prese + ')');
    r = await consegna(B, 'segnalazioni', { porta: 'aperta', operazione: 'lucchetto' }, 'lucchetto'); if (r.stato !== 200) err('la porta aperta delle segnalazioni deve continuare a rispondere: ' + r.testo.slice(0, 160));

    const buste = []; dopo = undefined; giri = 0;
    for (;;) {
      if (++giri > 40) { err('archivio: lo scarico delle buste non finisce'); break; }
      r = await consegna(B, 'archivio', await forma(Object.assign({ operazione: 'scarica', buste: true }, dopo ? { dopo } : {})), 'scarica le buste');
      if (r.stato !== 200) { err('archivio, buste: ' + r.testo.slice(0, 200)); break; }
      buste.push(...r.corpo.buste.map(x => x.nome)); if (!r.corpo.altre || !r.corpo.buste.length) break; dopo = r.corpo.buste[r.corpo.buste.length - 1].nome;
    }
    if (buste.length !== righe || new Set(buste).size !== righe || giri < 2) err('archivio: le buste del registro a pagine, tutte e una volta (arrivate ' + buste.length + ' su ' + righe + ' in ' + giri + ' richieste)');
    r = await consegna(B, 'archivio', await forma({ operazione: 'elenca' }), 'elenca'); if (r.stato !== 200 || r.corpo.buste.numero !== righe) err('archivio, elenco: ' + r.testo.slice(0, 160));
  }

  /* 9: il giro della prova di ripristino (T-072): come nella guida del giorno 7, parte 4 */
  {
    const B3 = await banco(), ris = '/' + B3.m.amb.SPAZIO_RISERVATO + '/', eve = '/' + B3.m.amb.SPAZIO_EVENTI + '/';
    const NOMI = require('../sorgenti/moduli/nomi.js'), forme = NOMI.forme('Tizio Inventato');
    /* come fa «Togli questo nome ovunque»: ogni punto trovato diventa il ruolo */
    const senzaNome = x => { const pp = NOMI.puntiEvento(x, forme); let y = x; for (const campo of [...new Set(pp.map(p => p.campo))]) y = NOMI.conCampo(y, campo, NOMI.sostituisci(NOMI.leggiCampo(x, campo), pp.filter(p => p.campo === campo), '[persona]')); return Object.assign({}, y, { modificato: new Date(adesso).toISOString().slice(0, 19) + 'Z' }); };
    const cheVedono = () => { const p = pubblico(B3), evs = []; for (const f of p.nominati) if (B3.m.file.has(f)) evs.push(...(JSON.parse(B3.m.file.get(f)).eventi || [])); return { p, evs, testo: JSON.stringify(evs) }; };
    const A = Object.assign(ev('ra', [45.0712, 7.6850], lontano, 'Prova ripristino A (evento inventato)'), { descrizione: 'Evento inventato per provare il ripristino. Presenta Tizio Inventato. Non esiste.' });
    const Bv = ev('rb', [45.0712, 7.6850], lontano, 'Prova ripristino B (evento inventato)'), Cv = ev('rc', [44.4938, 11.3430], lontano, 'Prova ripristino C (evento inventato)');
    /* i file degli altri sportelli e del portiere, che lo svuotamento non deve toccare */
    const altrui = { 'segnalazioni/conti.json': '{"arrivi":[]}', 'segnalazioni/arrivate/una.json': '{"tipo":"segnalazione-arrivata"}', 'archivio/elenco.json': '{"file":{}}', 'portiere-prove/dispositivi.json': '{"dispositivi":[]}' };
    for (const [f, t] of Object.entries(altrui)) B3.m.file.set(ris + f, t);

    /* tre pubblicazioni, in ordine: A, B, C */
    r = await manda({ operazione: 'scrivi', pubblica: [A] }, B3); await finisci('ripristino, A', r, B3); const copiaA = r.corpo.copia;
    if (r.stato !== 200 || !copiaA) err('ripristino: la pubblicazione di A: ' + r.testo.slice(0, 200));
    r = await manda({ operazione: 'scrivi', pubblica: [Bv] }, B3); await finisci('ripristino, B', r, B3);
    r = await manda({ operazione: 'scrivi', pubblica: [Cv] }, B3); await finisci('ripristino, C', r, B3);
    aPosto('ripristino, tre eventi', [A.id, Bv.id, Cv.id], B3);

    /* la copia di sicurezza, composta e cifrata come fa l'app: fuori non si legge nulla */
    const immagine = []; { let dopo; for (let g = 0; g < 40; g++) { r = await manda(Object.assign({ operazione: 'immagine' }, dopo ? { dopo } : {}), B3); if (r.stato !== 200) { err('ripristino, immagine: ' + r.testo.slice(0, 200)); break; } immagine.push(...r.corpo.file); if (!r.corpo.seguito) break; dopo = r.corpo.seguito; } }
    const cifrata = await CE.cifra(await CE.componi(immagine, { ora: adesso, dispositivo: 'Portatile di prova' }), 'una frase inventata per la copia degli eventi');
    if (/Prova ripristino|Tizio|Sala inventata/.test(Buffer.from(cifrata).toString('latin1'))) err('ripristino: nel file della copia di sicurezza si leggono parole degli eventi');
    const aperta = await CE.decifra(cifrata, 'una frase inventata per la copia degli eventi'), v = await CE.verifica(aperta, {});
    if (v.problemi.length || v.conti.eventi !== 3 || v.conti.copie !== 3) err('ripristino: la copia deve essere integra, con tre eventi e tre copie dello storico: ' + JSON.stringify(v.conti) + ' ' + v.problemi.join(' · '));
    const statoCopia = JSON.parse((v.file.find(x => x.percorso === CE.STATO) || { testo: '{"eventi":[]}' }).testo);

    /* dopo la copia: la rimozione del nome (una correzione ripubblicata), poi il ritorno alla copia di A con la rimozione ripetuta */
    r = await manda({ operazione: 'scrivi', pubblica: [senzaNome(A)] }, B3); await finisci('ripristino, nome tolto', r, B3);
    if (r.stato !== 200 || /Tizio/.test(cheVedono().testo)) err('ripristino: dopo la rimozione il nome non deve più stare nei file pubblici');
    r = await manda({ operazione: 'copia', nome: copiaA }, B3);
    const nellaCopia = r.stato === 200 && r.corpo.copia ? r.corpo.copia.eventi : [];
    if (nellaCopia.length !== 1 || !/Tizio Inventato/.test(nellaCopia[0].descrizione)) err('ripristino: la copia dello storico di A deve avere il solo evento A, ancora con il nome: ' + r.testo.slice(0, 200));
    r = await manda({ operazione: 'ripristina', da: copiaA, eventi: nellaCopia.map(senzaNome), sospesi: [], nascosti: [], nascostiSospesi: [] }, B3); await finisci('ripristino, storico', r, B3);
    { const c = cheVedono(); aPosto('ripristino, ritorno allo storico', [A.id], B3); if (r.stato !== 200 || /Tizio/.test(c.testo) || !/\[persona\]/.test(c.testo)) err('ripristino: tornati alla copia di A, sulla mappa c\'è il solo A, con il ruolo al posto del nome: ' + r.testo.slice(0, 160)); }
    r = await manda({ operazione: 'storico' }, B3); const primaDelloSvuotamento = (r.corpo.copie || []).length;
    if (primaDelloSvuotamento !== 5) err('ripristino: prima dello svuotamento lo storico ha cinque copie (A, B, C, nome tolto, ritorno): ' + primaDelloSvuotamento);

    /* lo svuotamento a mano, come dal pannello: via l'elenco degli eventi, lo storico e il registro; via indice, quadranti e nascosti */
    for (const f of [...B3.m.file.keys()]) {
      if (f.startsWith(ris)) { const q = f.slice(ris.length); if (q === 'stato.json' || q.startsWith('storico/') || q.startsWith('registro/')) B3.m.file.delete(f); }
      if (f.startsWith(eve)) { const q = f.slice(eve.length); if (q === 'indice.json' || q.startsWith('quadranti/') || q.startsWith('nascosti/')) B3.m.file.delete(f); }
    }
    const rimasti = [...B3.m.file.keys()].filter(f => f.startsWith(ris)).map(f => f.slice(ris.length)).sort();
    if (!rimasti.includes('chiavi.json') || rimasti.some(f => SP.nellImmagine('riservato/' + f) || f === 'stato.json')) err('ripristino: dopo lo svuotamento restano le chiavi ammesse e nessun file della copia: ' + rimasti.join(', '));
    r = await manda({ operazione: 'stato' }, B3);
    if (r.stato !== 200 || (r.corpo.eventi || []).length || r.corpo.allineamento !== null) err('ripristino: lo sportello svuotato risponde «stato» senza eventi: ' + r.testo.slice(0, 200));
    r = await manda({ operazione: 'storico' }, B3);
    if (r.stato !== 200 || (r.corpo.copie || []).length) err('ripristino: lo sportello svuotato non ha copie nello storico: ' + r.testo.slice(0, 200));
    if (pubblico(B3).indice) err('ripristino: dopo lo svuotamento i telefoni nuovi non trovano l\'indice');

    /* la ricostruzione dalla copia, con la rimozione ripetuta: nella copia il nome c'è ancora */
    if (!statoCopia.eventi.some(x => /Tizio Inventato/.test(x.descrizione))) err('ripristino: nella copia di sicurezza, fatta prima della rimozione, A ha ancora il nome');
    const gruppi = CE.parti(v.file, { eventi: statoCopia.eventi.map(senzaNome), sospesi: [], nascosti: [], nascostiSospesi: [] }, undefined, SP.MAX_FILE_PARTE), id = 'abcdef0123456789';
    for (let i = 0; i < gruppi.length; i++) {
      r = await consegna(B3, 'pubblicazione', { pacchetto: await forma({ operazione: 'ricostruisci', id, parte: i + 1, di: gruppi.length, file: await CE.impronte(gruppi[i]), da: aperta.creata }), file: gruppi[i] }, 'ricostruisci');
      if (r.stato !== 200 || r.corpo.parte !== i + 1) { err('ripristino: lo sportello svuotato a mano deve accettare la ricostruzione, parte ' + (i + 1) + ': ' + r.testo.slice(0, 200)); break; }
    }
    if (r.corpo.eventi !== 3) err('ripristino: con la ricostruzione tornano tre eventi: ' + r.testo.slice(0, 200));
    await finisci('ripristino, ricostruzione', r, B3);
    { const c = cheVedono(); aPosto('ripristino, ricostruzione', [A.id, Bv.id, Cv.id], B3);
      if (/Tizio/.test(c.testo) || !c.evs.some(x => x.id === A.id && /Presenta \[persona\]\./.test(x.descrizione))) err('ripristino: dopo la ricostruzione A torna con il ruolo al posto del nome, e il nome non sta in nessun file pubblico'); }
    r = await manda({ operazione: 'storico' }, B3);
    { const k = r.corpo.copie || [], op = k.map(x => x.operazione).sort().join(',');
      if (k.length !== 4 || op !== 'ricostruisci,scrivi,scrivi,scrivi') err('ripristino: lo storico è quello della copia di sicurezza (A, B, C) più la copia della ricostruzione; le due fatte dopo la copia non ci sono più: ' + k.map(x => x.operazione + ' ' + x.eventi).join(', ')); }
    for (const [f, t] of Object.entries(altrui)) if (B3.m.file.get(ris + f) !== t) err('ripristino: il file ' + f + ', di un altro sportello, non doveva cambiare');
    if (B3.m.file.has(ris + 'ricostruzione.json') || B3.m.file.has(ris + 'allineamento.json')) err('ripristino: a lavoro finito non restano segni nello spazio riservato');
    if (B3.m.conto.oltre) err('ripristino: il magazzino ha respinto ' + B3.m.conto.oltre + ' richieste oltre il tetto');
    e.note.push('prova di ripristino: tre eventi, copia di ' + cifrata.length + ' byte, storico di ' + primaDelloSvuotamento + ' copie svuotato a mano, ricostruzione in ' + gruppi.length + ' parti; nome tolto e ripetuto due volte');
  }

  if (mag.conto.oltre) err('il magazzino ha respinto ' + mag.conto.oltre + ' richieste oltre il tetto di ' + mag.tetto);
  const bilancio = 50 - V.RISERVA;
  for (const [nome, n] of Object.entries(massimi)) if (n > bilancio && !/^(scrivi|allinea|ricostruisci)$/.test(nome)) err('«' + nome + '»: ' + n + ' richieste al magazzino, più delle ' + bilancio + ' che uno sportello si concede senza intoppi');
  e.note.push('passi di «allinea»: ' + giri1 + ' dopo 120 quadranti nuovi, ' + giri2 + ' dopo 120 correzioni, ' + giri3 + ' dopo sessanta uscite, ' + giri6 + ' con un intoppo ogni quattro richieste');
  e.note.push('un evento con 35 nascosti in archivio: ' + unEvento + ' richieste; un evento con la busta del registro: ' + conRegistro);
  e.note.push('richieste al magazzino, il massimo per operazione: ' + Object.entries(massimi).map(([nome, n]) => nome + ' ' + n).join(', ') + ' (tetto ' + mag.tetto + ')');
}

module.exports = { prova };
eseguiDaSola(module, prova);
