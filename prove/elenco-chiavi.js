/* Prova: il file per gli sportelli, «chiavi.json» (15/12/2026, giorno 4 della Fase 2: voce T-065; libro mastro, § 2.4,
   «Le chiavi» e «La pubblicazione firmata»; documenti: docs/chiavi-redazione.md, docs/sportello-pubblicazione.md).

   Gli sportelli accettano soltanto i dispositivi scritti in riservato/chiavi.json, che su Bunny si mette a mano nello
   spazio riservato. Dal 15/12/2026 la schermata «Chiavi» lo prepara con sorgenti/moduli/elenco-chiavi.js, al posto di
   chi lo scriveva a mano. Con chiavi fatte al momento e frasi inventate:

   1. Da un elenco vuoto, le parti pubbliche di un dispositivo danno un file con quel dispositivo, la sua impronta, la
      parte pubblica di firma, la data e il lucchetto delle segnalazioni; il file è lo stesso che scrive lo sportello
      quando ammette quel dispositivo («ammetti», nello sportello di prova).
   2. Lo stesso dispositivo aggiunto due volte resta una volta sola, con la data di prima; un secondo dispositivo si
      aggiunge all'elenco in uso, che si rilegge dal testo del file.
   3. L'avviso di revoca toglie il dispositivo dagli ammessi e lo mette tra i revocati, come fa lo sportello («revoca»);
      una firma revocata non si riammette.
   4. I file sbagliati sono rifiutati con il motivo: parti pubbliche con una lettera cambiata, senza lucchetto, la copia
      di riserva al posto delle parti pubbliche, un elenco che è un altro file o che ha una voce fuori forma, un avviso
      che non è un avviso.
   5. Nel file ci sono soltanto parti pubbliche; il modulo non salva e non scarica nulla.
   6. Il file prodotto funziona con i tre sportelli montati per Bunny (sportelli/montati/), allacciati a un magazzino
      finto: lo sportello degli eventi e quello dell'archivio accettano il dispositivo ammesso e rifiutano quello
      revocato e quello sconosciuto; lo sportello delle segnalazioni dà il lucchetto. */
'use strict';
const fs = require('fs');
const path = require('path');
const { RADICE, esito, eseguiDaSola, magazzinoFinto, sportelloMontato } = require('./comune.js');
const C = require('../sorgenti/moduli/chiavi.js');
const P = require('../sorgenti/moduli/pacchetto.js');
const EL = require('../sorgenti/moduli/elenco-chiavi.js');
const S = require('../sportelli/pubblicazione.js');

const FRASE = 'cavallo batteria graffetta corretta';
function depositoChiavi() { const m = new Map(); return { leggi: async k => m.get(k), scrivi: async (k, v) => { m.set(k, v); }, togli: async k => { m.delete(k); } }; }
function deposito() {
  const m = new Map();
  return { m, leggi: async p => (m.has(p) ? m.get(p) : null), scrivi: async (p, t) => { m.set(p, String(t)); }, togli: async p => { m.delete(p); }, elenca: async pre => [...m.keys()].filter(k => k.startsWith(pre)) };
}

async function prova() {
  const e = esito('File per gli sportelli: l\'elenco delle chiavi ammesse (chiavi.json)');
  const err = s => e.errori.push(s);
  let t = Date.parse('2026-12-15T09:00:00Z'); const ora = () => t;
  async function dispositivo(nome) {
    const k = C.crea({ deposito: depositoChiavi(), ora }); await k.genera(FRASE, FRASE, nome);
    const s = await k.stato();
    return { k, nome, pubbliche: await k.pubbliche(), copia: (await k.copia()).testo, avviso: k.avvisoRevoca(nome, s.firma.impronta),
      forma: c => P.forma(c, { firma: k.firma, dispositivo: { nome, impronta: s.firma.impronta } }) };
  }
  const D1 = await dispositivo('Telefono di prova'), D2 = await dispositivo('Portatile di prova'), D3 = await dispositivo('Estraneo');
  const motivo = async f => { try { await f(); return ''; } catch (x) { return (x && x.motivo) || 'errore senza motivo: ' + (x && x.message); } };
  const uguali = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  /* 1 */
  let r = await EL.ammetti(null, D1.pubbliche, t);
  const v1 = r.elenco.ammesse[0];
  if (!r.nuovo || r.elenco.ammesse.length !== 1 || r.elenco.revocate.length !== 0) err('da un elenco vuoto, un dispositivo: atteso un ammesso e nessun revocato');
  else {
    if (v1.dispositivo !== 'Telefono di prova' || v1.impronta !== D1.pubbliche.firma.impronta || v1.pubblica !== D1.pubbliche.firma.pubblica || v1.dal !== new Date(t).toISOString()) err('la voce del dispositivo non porta nome, impronta, parte pubblica di firma e data: ' + JSON.stringify(v1).slice(0, 200));
    if (!v1.cifratura || v1.cifratura.pubblica !== D1.pubbliche.cifratura.pubblica || v1.cifratura.impronta !== D1.pubbliche.cifratura.impronta) err('la voce del dispositivo non porta il lucchetto delle segnalazioni (la parte pubblica di cifratura)');
    if (Object.keys(v1).join() !== 'dispositivo,impronta,pubblica,dal,cifratura') err('la voce del dispositivo ha campi diversi da quelli che gli sportelli leggono: ' + Object.keys(v1).join());
  }
  if (EL.NOME_FILE !== 'chiavi.json' || !S.RIS || !fs.readFileSync(path.join(RADICE, 'sportelli', 'pubblicazione.js'), 'utf8').includes("RIS + '" + EL.NOME_FILE + "'")) err('il nome del file non è quello che lo sportello cerca nello spazio riservato');
  /* lo stesso file che scrive lo sportello quando ammette quel dispositivo */
  const dep = deposito(), sp = S.crea({ deposito: dep, ora });
  await sp.ammetti(D1.pubbliche);
  const delloSportello = JSON.parse(dep.m.get(S.RIS + 'chiavi.json'));
  if (!uguali(JSON.parse(EL.testo(r.elenco)), delloSportello)) err('il file preparato dall\'app non è quello che scrive lo sportello per lo stesso dispositivo:\n      app: ' + EL.testo(r.elenco).replace(/\s+/g, ' ').slice(0, 300) + '\n      sportello: ' + JSON.stringify(delloSportello).slice(0, 300));
  /* le parti pubbliche arrivano anche come testo del file scaricato */
  const comeTesto = await EL.ammetti(null, JSON.stringify(D1.pubbliche, null, 1) + '\n', t);
  if (!uguali(comeTesto.elenco, r.elenco)) err('le parti pubbliche date come testo del file devono dare lo stesso elenco');

  /* 2 */
  const testo1 = EL.testo(r.elenco);
  if (!testo1.endsWith('\n') || !uguali(await EL.leggi(testo1), r.elenco)) err('il testo del file, riletto, non ridà lo stesso elenco');
  t += 3600e3;
  let r2 = await EL.ammetti(testo1, D1.pubbliche, t);
  if (r2.nuovo || !uguali(r2.elenco, r.elenco)) err('lo stesso dispositivo aggiunto due volte deve restare una volta sola, con la data di prima');
  r2 = await EL.ammetti(testo1, D2.pubbliche, t);
  if (!r2.nuovo || r2.elenco.ammesse.length !== 2 || r2.elenco.ammesse[0].impronta !== D1.pubbliche.firma.impronta || r2.elenco.ammesse[1].dal !== new Date(t).toISOString()) err('il secondo dispositivo si deve aggiungere all\'elenco in uso, dopo il primo: ' + JSON.stringify(r2.elenco.ammesse.map(x => x.dispositivo)));
  await sp.ammetti(D2.pubbliche);
  if (!uguali(r2.elenco, JSON.parse(dep.m.get(S.RIS + 'chiavi.json')))) err('con due dispositivi il file dell\'app non è quello dello sportello');
  /* il file scritto dallo sportello si rilegge così com'è */
  if (!uguali(await EL.leggi(dep.m.get(S.RIS + 'chiavi.json')), r2.elenco)) err('il file scritto dallo sportello, aperto come elenco di partenza, non ridà lo stesso elenco');

  /* 3 */
  t += 3600e3;
  let r3 = await EL.revoca(EL.testo(r2.elenco), D1.avviso, t);
  if (!r3.nuovo || !r3.tolto || r3.elenco.ammesse.length !== 1 || r3.elenco.ammesse[0].impronta !== D2.pubbliche.firma.impronta || r3.elenco.revocate.length !== 1 || r3.elenco.revocate[0].impronta !== D1.pubbliche.firma.impronta ||
    r3.elenco.revocate[0].dispositivo !== 'Telefono di prova' || r3.elenco.revocate[0].quando !== new Date(t).toISOString()) err('la revoca deve togliere il dispositivo dagli ammessi e metterlo tra i revocati, con nome e data: ' + JSON.stringify(r3.elenco).slice(0, 300));
  await sp.revoca(D1.avviso);
  if (!uguali(r3.elenco, JSON.parse(dep.m.get(S.RIS + 'chiavi.json')))) err('dopo la revoca il file dell\'app non è quello dello sportello');
  const ancora = await EL.revoca(r3.elenco, JSON.stringify(D1.avviso), t + 5);
  if (ancora.nuovo || !uguali(ancora.elenco, r3.elenco)) err('la stessa revoca due volte deve restare una volta sola');
  if (await motivo(() => EL.ammetti(r3.elenco, D1.pubbliche, t)) !== 'revocata') err('una firma revocata non si deve poter riammettere');
  /* la revoca di un dispositivo che non era tra gli ammessi (per esempio perso prima di essere ammesso) entra lo stesso */
  const r4 = await EL.revoca(r3.elenco, D3.avviso, t);
  if (!r4.nuovo || r4.tolto || r4.elenco.revocate.length !== 2 || r4.elenco.ammesse.length !== 1) err('la revoca di un dispositivo non ammesso deve entrare tra i revocati senza toccare gli ammessi');

  /* 4 */
  const cambia = (o, f) => { const x = JSON.parse(JSON.stringify(o)); f(x); return x; };
  const altra = c => c === 'A' ? 'B' : 'A';
  const sbagliati = [
    ['parti pubbliche con una lettera della firma cambiata', () => EL.ammetti(null, cambia(D2.pubbliche, x => { x.firma.pubblica = altra(x.firma.pubblica[0]) + x.firma.pubblica.slice(1); })), 'pubbliche'],
    ['parti pubbliche con l\'impronta di un altro dispositivo', () => EL.ammetti(null, cambia(D2.pubbliche, x => { x.firma.impronta = D1.pubbliche.firma.impronta; })), 'pubbliche'],
    ['parti pubbliche con il lucchetto cambiato', () => EL.ammetti(null, cambia(D2.pubbliche, x => { x.cifratura.pubblica = altra(x.cifratura.pubblica[0]) + x.cifratura.pubblica.slice(1); })), 'pubbliche'],
    ['parti pubbliche senza il lucchetto', () => EL.ammetti(null, cambia(D2.pubbliche, x => { delete x.cifratura; })), 'pubbliche'],
    ['la copia di riserva al posto delle parti pubbliche', () => EL.ammetti(null, D2.copia), 'pubbliche'],
    ['un avviso di revoca al posto delle parti pubbliche', () => EL.ammetti(null, D2.avviso), 'pubbliche'],
    ['un testo qualunque al posto delle parti pubbliche', () => EL.ammetti(null, 'ciao'), 'pubbliche'],
    ['le parti pubbliche al posto dell\'elenco in uso', () => EL.leggi(JSON.stringify(D2.pubbliche)), 'elenco'],
    ['la copia di riserva al posto dell\'elenco in uso', () => EL.leggi(D2.copia), 'elenco'],
    ['un testo qualunque al posto dell\'elenco in uso', () => EL.leggi('{"ammesse":'), 'elenco'],
    ['un elenco che è una lista', () => EL.leggi('[]'), 'elenco'],
    ['un elenco con gli ammessi fuori forma', () => EL.leggi('{"ammesse":{},"revocate":[]}'), 'elenco'],
    ['un elenco con una voce dall\'impronta sbagliata', () => EL.leggi(cambia(r2.elenco, x => { x.ammesse[1].impronta = x.ammesse[0].impronta; })), 'elenco'],
    ['un elenco con una parte pubblica cambiata', () => EL.leggi(cambia(r2.elenco, x => { x.ammesse[0].pubblica = altra(x.ammesse[0].pubblica[0]) + x.ammesse[0].pubblica.slice(1); })), 'elenco'],
    ['un elenco con un lucchetto cambiato', () => EL.leggi(cambia(r2.elenco, x => { x.ammesse[0].cifratura.impronta = x.ammesse[1].cifratura.impronta === x.ammesse[0].cifratura.impronta ? '0000 0000 0000 0000' : x.ammesse[0].impronta; })), 'elenco'],
    ['un elenco con una revoca senza impronta', () => EL.leggi({ ammesse: [], revocate: [{ dispositivo: 'x' }] }), 'elenco'],
    ['un elenco fuori forma come punto di partenza', () => EL.ammetti('{"tipo":"copia-chiavi-redazione"}', D2.pubbliche), 'elenco'],
    ['le parti pubbliche al posto dell\'avviso di revoca', () => EL.revoca(null, D2.pubbliche), 'avviso'],
    ['un avviso con l\'impronta fuori forma', () => EL.revoca(null, cambia(D2.avviso, x => { x.impronta = 'abcd'; })), 'avviso'],
    ['un testo qualunque al posto dell\'avviso', () => EL.revoca(null, 'ciao'), 'avviso'],
  ];
  for (const [nome, f, atteso] of sbagliati) { const m = await motivo(f); if (m !== atteso) err('«' + nome + '»: atteso il rifiuto «' + atteso + '», trovato «' + (m || 'accettato') + '»'); }
  /* un elenco scritto a mano con qualche disordine si rimette in forma senza perdere nessuno: una voce ripetuta resta
     una volta, un dispositivo ammesso e insieme revocato esce dagli ammessi, i campi sconosciuti spariscono */
  const disordine = { nota: 'scritto a mano', ammesse: [r2.elenco.ammesse[0], r2.elenco.ammesse[1], Object.assign({ altro: 1 }, r2.elenco.ammesse[1])], revocate: [{ dispositivo: 'Telefono di prova', impronta: D1.pubbliche.firma.impronta }] };
  const ordinato = await EL.leggi(disordine);
  if (ordinato.ammesse.length !== 1 || ordinato.ammesse[0].impronta !== D2.pubbliche.firma.impronta || 'altro' in ordinato.ammesse[0] || 'nota' in ordinato || ordinato.revocate.length !== 1) err('un elenco in disordine non si rimette in forma: ' + JSON.stringify(ordinato).slice(0, 300));
  /* le voci senza data e senza lucchetto (come quelle di prima del blocco 13) restano come sono */
  const vecchia = await EL.leggi({ ammesse: [{ dispositivo: 'Vecchio', impronta: D3.pubbliche.firma.impronta, pubblica: D3.pubbliche.firma.pubblica }] });
  if (vecchia.ammesse.length !== 1 || 'dal' in vecchia.ammesse[0] || 'cifratura' in vecchia.ammesse[0] || vecchia.revocate.length !== 0) err('una voce senza data e senza lucchetto, già nell\'elenco in uso, deve restare com\'è');

  /* 5 */
  const finale = EL.testo(r3.elenco), campi = new Set();
  JSON.parse(finale, (k, v) => { if (k && !/^\d+$/.test(k)) campi.add(k); return v; });
  if ([...campi].sort().join() !== 'ammesse,cifratura,dal,dispositivo,impronta,pubblica,quando,revocate') err('nel file ci sono campi inattesi: ' + [...campi].sort().join());
  /* le parti segrete non si possono leggere dal dispositivo; ciò che di leggibile lo descrive (la copia di riserva cifrata)
     non deve finire nel file nemmeno a pezzi */
  const copia = JSON.parse(D2.copia);
  for (const pezzo of [copia.dati, copia.kdf.sale, copia.cifra.iv]) if (finale.includes(pezzo.slice(0, 24))) err('nel file c\'è un pezzo della copia di riserva');
  const codice = fs.readFileSync(path.join(RADICE, 'sorgenti', 'moduli', 'elenco-chiavi.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  if (/\bfetch\b|XMLHttpRequest|localStorage|sessionStorage|indexedDB|document\.cookie|\bcaches\b/.test(codice)) err('sorgenti/moduli/elenco-chiavi.js: il modulo non deve scaricare né salvare nulla');
  if (/["'`][A-Za-z0-9+/_-]{60,}["'`]/.test(codice)) err('sorgenti/moduli/elenco-chiavi.js: sembra contenere una chiave');

  /* 6 */
  const magazzino = magazzinoFinto(), nomeFile = '/' + magazzino.amb.SPAZIO_RISERVATO + '/' + EL.NOME_FILE;
  const eventi = await sportelloMontato('pubblicazione', magazzino), archivio = await sportelloMontato('archivio', magazzino), segnalazioni = await sportelloMontato('segnalazioni', magazzino);
  const chiedi = async (sportello, corpo) => { const x = await sportello.chiedi(new Request('https://sportello.example/', { method: 'POST', body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo) })); return { stato: x.risposta.status, corpo: await x.risposta.json(), richieste: x.richieste }; };
  let q = await chiedi(eventi, await D2.forma({ operazione: 'stato' }));
  if (q.stato !== 403 || q.corpo.motivo !== 'sconosciuto') err('sportello degli eventi montato, senza il file: atteso il rifiuto «sconosciuto»: ' + JSON.stringify(q.corpo).slice(0, 200));
  q = await chiedi(segnalazioni, { porta: 'aperta', operazione: 'lucchetto' });
  if (q.stato !== 503 || q.corpo.motivo !== 'chiuso') err('sportello delle segnalazioni montato, senza il file: atteso «chiuso»: ' + JSON.stringify(q.corpo).slice(0, 200));
  /* il Responsabile infrastruttura mette il file nello spazio riservato, fuori da ogni cartella, con il suo nome */
  magazzino.file.set(nomeFile, finale);
  q = await chiedi(eventi, await D2.forma({ operazione: 'stato' }));
  if (q.stato !== 200 || q.corpo.esito !== 'fatto' || !Array.isArray(q.corpo.eventi)) err('sportello degli eventi montato: con il file dell\'app il dispositivo ammesso doveva essere accettato: ' + JSON.stringify(q.corpo).slice(0, 200));
  const perStato = q.richieste;
  q = await chiedi(eventi, await D1.forma({ operazione: 'stato' }));
  if (q.stato !== 403 || q.corpo.motivo !== 'revocata') err('sportello degli eventi montato: il dispositivo revocato doveva essere rifiutato con «revocata»: ' + JSON.stringify(q.corpo).slice(0, 200));
  q = await chiedi(eventi, await D3.forma({ operazione: 'stato' }));
  if (q.stato !== 403 || q.corpo.motivo !== 'sconosciuto') err('sportello degli eventi montato: un dispositivo che non è nel file doveva essere rifiutato con «sconosciuto»: ' + JSON.stringify(q.corpo).slice(0, 200));
  q = await chiedi(archivio, await D2.forma({ operazione: 'elenca' }));
  if (q.stato !== 200 || q.corpo.esito !== 'fatto') err('sportello dell\'archivio montato: con il file dell\'app il dispositivo ammesso doveva essere accettato: ' + JSON.stringify(q.corpo).slice(0, 200));
  q = await chiedi(archivio, await D1.forma({ operazione: 'elenca' }));
  if (q.stato !== 403 || q.corpo.motivo !== 'revocata') err('sportello dell\'archivio montato: il dispositivo revocato doveva essere rifiutato: ' + JSON.stringify(q.corpo).slice(0, 200));
  q = await chiedi(segnalazioni, { porta: 'aperta', operazione: 'lucchetto' });
  if (q.stato !== 200 || !q.corpo.lucchetto || q.corpo.lucchetto.pubblica !== D2.pubbliche.cifratura.pubblica) err('sportello delle segnalazioni montato: con il file dell\'app doveva dare il lucchetto del dispositivo ammesso: ' + JSON.stringify(q.corpo).slice(0, 200));

  e.note.push('file identico a quello che scrive lo sportello per uno e due dispositivi e dopo una revoca; ' + sbagliati.length + ' file sbagliati rifiutati con il motivo');
  e.note.push('i tre sportelli montati leggono il file dell\'app da un magazzino finto: ammesso accettato, revocato e sconosciuto rifiutati, lucchetto dato; lettura dello stato: ' + perStato + ' richieste al magazzino');
  return e;
}

module.exports = { prova };
eseguiDaSola(module, prova);
