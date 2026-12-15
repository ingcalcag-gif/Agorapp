/* Prova: i tre sportelli montati per Bunny, pronti da incollare (11/12/2026, giorno 3 della Fase 2; voci T-038, T-051,
   T-053 e T-065; libro mastro, § 2.4, «Le chiavi»; documenti: docs/sportello-pubblicazione.md, docs/segnalazioni.md,
   docs/archivio.md).

   I file montati stanno in sportelli/montati/, uno per sportello, con il nome dello script di Bunny in cui vanno
   incollati. La logica di ogni sportello la provano prove/sportello.js, prove/segnalazioni.js e prove/archivio-registri.js;
   qui si controlla ciò che vale per i file pronti.

   1. Sono quelli che i sorgenti producono oggi (come dist/: non si modificano a mano), e nella cartella non c'è altro.
   2. La testata dice il nome del servizio della configurazione, lo sportello, il suo indirizzo e la versione; la versione
      è l'impronta del contenuto; nessun segnaposto è rimasto.
   3. Nessun segreto dentro: niente che abbia la forma di una chiave o di una password, nessun valore scritto per le
      variabili dello script; nessuna lettura dell'indirizzo di chi scrive.
   4. Ogni file parte, e senza toccare l'archiviazione: con tutte le variabili, a chi apre l'indirizzo dal browser dice
      quale sportello è e la sua versione; se manca una variabile o un segreto risponde «configurazione» con il nome di
      ciò che manca (mai un valore) e non fa nessuna richiesta all'archiviazione; con un server dell'archiviazione
      fuori dall'Unione europea lo stesso; senza la variabile del server usa Francoforte.
   5. La password di uno spazio parte soltanto verso un server dell'archiviazione dell'Unione, e soltanto verso il
      proprio spazio.
   6. Lo sportello lavora soltanto su un nodo di Bunny dell'Unione europea (13/12/2026, T-065). Il luogo lo dice Bunny
      con il modulo «bunny.net:functions», che qui è finto. Su un nodo dell'Unione lo sportello lavora, e a chi apre il
      suo indirizzo dice il nodo; su un nodo fuori dall'Unione (Stati Uniti, Regno Unito, Svizzera), o quando Bunny non
      dice il luogo, o quando il modulo non c'è, rifiuta ogni consegna con il motivo «luogo» e non fa nessuna richiesta
      all'archiviazione; lo Stato dei nodi non è mai quello di chi scrive. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { RADICE, config, esito, eseguiDaSola } = require('./comune.js');

const SEGRETI = { CHIAVE_SPAZIO_EVENTI: 'parola-inventata-degli-eventi-1f3a', CHIAVE_SPAZIO_RISERVATO: 'parola-inventata-del-riservato-9c2e' };
const VARIABILI = { SPAZIO_EVENTI: 'eventi-inventati', SPAZIO_RISERVATO: 'riservato-inventato', ORIGINE_APP: 'https://app.example', ORIGINE_REDAZIONE: 'https://redazione.example' };
const ATTESE = {
  pubblicazione: ['SPAZIO_EVENTI', 'CHIAVE_SPAZIO_EVENTI', 'SPAZIO_RISERVATO', 'CHIAVE_SPAZIO_RISERVATO', 'ORIGINE_REDAZIONE'],
  segnalazioni: ['SPAZIO_RISERVATO', 'CHIAVE_SPAZIO_RISERVATO', 'ORIGINE_APP', 'ORIGINE_REDAZIONE'],
  archivio: ['SPAZIO_RISERVATO', 'CHIAVE_SPAZIO_RISERVATO', 'ORIGINE_REDAZIONE'],
};
const SERVER_UE = ['storage.bunnycdn.com', 'se.storage.bunnycdn.com'];
/* ciò che ha la forma di un segreto: le stesse forme del controllo finale delle uscite, più le password degli spazi di
   Bunny (un identificativo con i trattini) e una riga che assegna un valore a una variabile dello script */
const FORME = [
  ['chiave privata', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['chiave privata JWK', /"d"\s*:\s*"[A-Za-z0-9_-]{40,}"/],
  ['gettone di un servizio', /\b(?:sk-(?:ant-|proj-|live_|test_)?[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|xox[abprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{35})\b/],
  ['password di uno spazio di Bunny', /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12,}(?:-[0-9a-f]{4}-[0-9a-f]{4})?\b/i],
  ['valore scritto per una variabile dello script', /\b(?:CHIAVE_SPAZIO_[A-Z]+|SPAZIO_[A-Z]+|ORIGINE_[A-Z]+|SERVER_SPAZIO)\b\s*[:=]\s*["'`][^"'`]+["'`]/],
];

/* Il modulo «bunny.net:functions» finto: dice allo script su quale nodo gira. Con null al posto dello Stato è il caso in
   cui Bunny non dice il luogo; senza modulo (luogo === undefined) è il caso in cui il modulo non esiste. */
const moduloLuogo = luogo => import('data:text/javascript,' + encodeURIComponent(
  'export const server = ' + JSON.stringify(luogo ? { id: 1215, zoneCode: luogo.sigla } : { id: null, zoneCode: null }) + ';' +
  'export const placement = { location: ' + JSON.stringify(luogo ? { country: luogo.stato, latitude: 50.1, longitude: 8.7 } : { country: null, latitude: null, longitude: null }) + ' };'));
const caricaLuogo = luogo => async quale => { if (quale !== 'bunny.net:functions' || luogo === undefined) throw new Error('modulo sconosciuto: ' + quale); return moduloLuogo(luogo); };
const FRANCOFORTE = { sigla: 'DE', stato: 'DE' };

async function prova() {
  const e = esito('Sportelli montati per Bunny, pronti da incollare');
  const err = t => e.errori.push(t);
  const M = await import('../strumenti/monta-sportello.mjs');
  const cfg = config(), cartella = path.join(RADICE, M.CARTELLA_MONTATI);
  const attesi = M.fileMontati();

  /* 1 */
  const presenti = fs.existsSync(cartella) ? fs.readdirSync(cartella).sort() : [];
  for (const f of presenti) if (!(f in attesi) && f !== 'LEGGIMI.md') err(`${M.CARTELLA_MONTATI}/${f}: file in più; nella cartella stanno soltanto i tre sportelli montati e il loro LEGGIMI`);
  for (const [f, testo] of Object.entries(attesi)) {
    if (!presenti.includes(f)) { err(`${M.CARTELLA_MONTATI}/${f}: manca; node strumenti/monta-sportello.mjs --scrivi`); continue; }
    if (fs.readFileSync(path.join(cartella, f), 'utf8') !== testo) err(`${M.CARTELLA_MONTATI}/${f}: non è quello che i sorgenti producono; node strumenti/monta-sportello.mjs --scrivi`);
  }

  const versioni = [];
  for (const [quale, s] of Object.entries(M.SPORTELLI)) {
    const testo = attesi[s.file], qui = s.file + ': ';
    /* 2 */
    const testa = testo.slice(0, testo.indexOf('*/'));
    const v = (testa.match(/Versione ([0-9a-f]{12}):/) || [])[1] || '';
    if (!testa.startsWith('/* ' + cfg.nome + ' · ')) err(qui + 'la testata deve cominciare con il nome del servizio della configurazione');
    if (!testa.includes('«' + s.file.replace(/\.js$/, '') + '»')) err(qui + 'la testata deve dire il nome dello script di Bunny');
    if (cfg.indirizzi[s.indirizzo] && !testa.includes('(' + cfg.indirizzi[s.indirizzo] + ')')) err(qui + 'la testata deve dire l\'indirizzo dello sportello della configurazione');
    if (cfg.indirizzi[s.indirizzo] && new URL(cfg.indirizzi[s.indirizzo]).hostname.split('.')[0] !== s.file.replace(/\.js$/, '')) err(qui + 'il nome del file deve essere il nome dello sportello nel dominio (' + cfg.indirizzi[s.indirizzo] + ')');
    if (!v) err(qui + 'la testata non dice la versione');
    const corpo = testo.slice(testo.indexOf('*/') + 3);
    const conSegnaposto = corpo.replace('const VERSIONE_SPORTELLO = ' + JSON.stringify(v) + ';', 'const VERSIONE_SPORTELLO = ' + M.SEGNAPOSTO_VERSIONE + ';');
    if (conSegnaposto === corpo || M.versioneDi(conSegnaposto) !== v) err(qui + 'la versione non è l\'impronta del contenuto');
    if (/\/\*@@[A-Z]+@@\*\//.test(testo)) err(qui + 'resta un segnaposto');
    if (quale === 'archivio' && !testo.includes('const NOME = ' + JSON.stringify(cfg.nome) + ';')) err(qui + 'lo sportello dell\'archivio deve portare il nome del servizio della configurazione');
    versioni.push(s.file.replace(/\.js$/, '') + ' ' + v + ' (' + Math.round(Buffer.byteLength(testo) / 1024) + ' KB)');

    /* 3 */
    const codice = testo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const [nome, re] of FORME) if (re.test(testo)) err(qui + 'contiene qualcosa con la forma di un segreto (' + nome + ')');
    if (/x-forwarded-for|x-real-ip|remoteAddr|remote_addr|\.ip\b/i.test(codice)) err(qui + 'lo sportello non deve leggere l\'indirizzo di chi scrive');
    for (const k of ATTESE[quale]) if (!new RegExp("amb\\('" + k + "'\\)|'" + k + "'").test(codice)) err(qui + 'non legge la variabile ' + k);
    for (const vecchio of ['ZONA_EVENTI', 'ZONA_RISERVATA', 'CHIAVE_ZONA_', 'STORAGE_HOST']) if (codice.includes(vecchio)) err(qui + 'usa ancora il nome di prima ' + vecchio);

    /* 4 e 5: il file parte in un mondo finto, con un'archiviazione che annota ogni richiesta */
    const richieste = [];
    const archiviazione = async (u, o = {}) => { const x = new URL(u); richieste.push({ host: x.host, spazio: x.pathname.split('/')[1], chiave: (o.headers || {}).AccessKey || '', protocollo: x.protocol }); return new Response('', { status: 404 }); };
    const AMB = Object.assign({}, VARIABILI, SEGRETI, { SERVER_SPAZIO: 'se.storage.bunnycdn.com' });
    let gestore = null;
    const mondo = { BunnySDK: { net: { http: { serve: f => { gestore = f; } } } }, process: { env: AMB }, fetch: archiviazione, Response, Request, crypto: globalThis.crypto, TextEncoder, TextDecoder, atob, btoa, URL, Intl, console, setTimeout };
    mondo.self = mondo;
    /* le righe «import» escono, e la richiesta del modulo del luogo passa da quello finto di questa prova */
    const CHIEDE_LUOGO = "await import('bunny.net:functions')";
    if (testo.split(CHIEDE_LUOGO).length !== 2) { err(qui + 'deve chiedere a Bunny dove gira, una volta sola, con ' + CHIEDE_LUOGO); continue; }
    const sorgente = testo.replace(/^import .*$/gm, '').replace(CHIEDE_LUOGO, "await caricaLuogo('bunny.net:functions')");
    mondo.caricaLuogo = caricaLuogo(FRANCOFORTE);
    try { vm.runInNewContext(sorgente, mondo); } catch (x) { err(qui + 'il file montato non parte: ' + x.message); continue; }
    if (typeof gestore !== 'function') { err(qui + 'non consegna a Bunny la funzione che riceve le richieste'); continue; }
    if (richieste.length) err(qui + 'all\'avvio fa richieste all\'archiviazione');
    const chiedi = async (metodo, corpo) => { const x = await gestore(new Request('https://sportello.example/', Object.assign({ method: metodo, headers: { origin: 'https://redazione.example' } }, corpo ? { body: corpo } : {}))); const t = await x.text(); let j = null; try { j = JSON.parse(t); } catch (y) { j = null; } return { stato: x.status, testo: t, corpo: j || {} }; };
    const senzaSegreti = (r, dove) => { for (const [k, val] of Object.entries(Object.assign({}, SEGRETI, { SPAZIO_EVENTI: VARIABILI.SPAZIO_EVENTI, SPAZIO_RISERVATO: VARIABILI.SPAZIO_RISERVATO }))) if (r.testo.includes(val)) err(qui + dove + ': la risposta contiene il valore di ' + k); };

    let r = await chiedi('GET');
    if (r.stato !== 405 || r.corpo.motivo !== 'forma' || r.corpo.sportello !== quale || r.corpo.versione !== v) err(qui + 'a chi apre l\'indirizzo dal browser deve dire sportello e versione (405): ' + r.testo.slice(0, 160));
    if (JSON.stringify(r.corpo.nodo) !== JSON.stringify({ sigla: 'DE', stato: 'DE', unione: true })) err(qui + 'a chi apre l\'indirizzo dal browser deve dire su quale nodo gira: ' + r.testo.slice(0, 200));
    if (richieste.length) err(qui + 'una richiesta dal browser non deve toccare l\'archiviazione');
    senzaSegreti(r, 'richiesta dal browser');

    for (const k of ATTESE[quale]) {
      const tolto = AMB[k]; delete AMB[k]; richieste.length = 0;
      for (const metodo of ['GET', 'POST']) {
        r = await chiedi(metodo, metodo === 'POST' ? '{"porta":"aperta","operazione":"lucchetto"}' : null);
        if (r.stato !== 500 || r.corpo.motivo !== 'configurazione' || JSON.stringify(r.corpo.manca) !== JSON.stringify([k])) err(qui + `senza ${k} (${metodo}) deve rispondere «configurazione» nominando ${k}: ` + r.testo.slice(0, 160));
        senzaSegreti(r, 'senza ' + k);
        if (!r.corpo.nodo || r.corpo.nodo.unione !== true) err(qui + `senza ${k} (${metodo}) la risposta «configurazione» deve dire anche il nodo: ` + r.testo.slice(0, 200));
      }
      if (richieste.length) err(qui + `senza ${k} non deve fare richieste all'archiviazione (ne ha fatte ${richieste.length})`);
      AMB[k] = tolto;
    }
    for (const fuori of ['uk.storage.bunnycdn.com', 'ny.storage.bunnycdn.com', 'storage.bunnycdn.com.esempio.invalid', 'esempio.invalid']) {
      AMB.SERVER_SPAZIO = fuori; richieste.length = 0;
      r = await chiedi('POST', '{"porta":"aperta","operazione":"lucchetto"}');
      if (r.stato !== 500 || r.corpo.motivo !== 'configurazione' || JSON.stringify(r.corpo.manca) !== JSON.stringify(['SERVER_SPAZIO'])) err(qui + `con il server ${fuori} deve rispondere «configurazione» nominando SERVER_SPAZIO: ` + r.testo.slice(0, 160));
      if (richieste.length) err(qui + `con il server ${fuori} la password non deve partire (richieste: ${richieste.length})`);
    }
    /* con tutto a posto una consegna tocca l'archiviazione: solo server dell'Unione, solo lo spazio della propria password */
    for (const serverScelto of ['se.storage.bunnycdn.com', '']) {
      if (serverScelto) AMB.SERVER_SPAZIO = serverScelto; else delete AMB.SERVER_SPAZIO;
      richieste.length = 0;
      r = await chiedi('POST', quale === 'segnalazioni' ? '{"porta":"aperta","operazione":"lucchetto"}' : '{"tipo":"pacchetto-redazione"}');
      senzaSegreti(r, 'consegna');
      const attesoHost = serverScelto || 'storage.bunnycdn.com';
      for (const x of richieste) {
        if (x.protocollo !== 'https:' || x.host !== attesoHost || !SERVER_UE.includes(x.host)) err(qui + 'una richiesta all\'archiviazione è partita verso ' + x.host + ' invece che verso ' + attesoHost);
        const giusta = x.spazio === VARIABILI.SPAZIO_EVENTI ? SEGRETI.CHIAVE_SPAZIO_EVENTI : x.spazio === VARIABILI.SPAZIO_RISERVATO ? SEGRETI.CHIAVE_SPAZIO_RISERVATO : null;
        if (!giusta || x.chiave !== giusta) err(qui + 'una richiesta porta la password sbagliata per lo spazio «' + x.spazio + '»');
        if (quale !== 'pubblicazione' && x.spazio !== VARIABILI.SPAZIO_RISERVATO) err(qui + 'questo sportello deve toccare soltanto lo spazio riservato');
      }
      if (quale === 'segnalazioni' && !richieste.length) err(qui + 'con tutte le variabili la richiesta del lucchetto deve arrivare all\'archiviazione' + (serverScelto ? '' : ' (senza SERVER_SPAZIO: Francoforte)'));
    }

    /* 6: lo stesso file su altri nodi, ogni volta in un mondo nuovo (lo script chiede il luogo una volta sola) */
    const consegna = quale === 'segnalazioni' ? '{"porta":"aperta","operazione":"lucchetto"}' : '{"tipo":"pacchetto-redazione"}';
    const casi = [['Milano', { sigla: 'IT', stato: 'IT' }, true], ['Lubiana, con lo Stato in minuscolo', { sigla: 'LJ', stato: 'si' }, true],
      ['Ashburn (Stati Uniti)', { sigla: 'ASB', stato: 'US' }, false], ['Londra (Regno Unito)', { sigla: 'UK', stato: 'GB' }, false], ['Zurigo (Svizzera)', { sigla: 'CH', stato: 'CH' }, false],
      ['un nodo di cui Bunny non dice il luogo', null, false], ['un ambiente senza il modulo del luogo', undefined, false]];
    for (const [nome, luogo, lavora] of casi) {
      const viste = []; let g = null;
      const m2 = { BunnySDK: { net: { http: { serve: f => { g = f; } } } }, process: { env: Object.assign({}, VARIABILI, SEGRETI) }, fetch: async u => { viste.push(String(u)); return new Response('', { status: 404 }); }, Response, Request, crypto: globalThis.crypto, TextEncoder, TextDecoder, atob, btoa, URL, Intl, console, setTimeout };
      m2.self = m2; m2.caricaLuogo = caricaLuogo(luogo);
      try { vm.runInNewContext(sorgente, m2); } catch (x) { err(qui + nome + ': il file montato non parte: ' + x.message); continue; }
      const fai = async (metodo, corpo) => { const x = await g(new Request('https://sportello.example/', Object.assign({ method: metodo, headers: { origin: 'https://redazione.example' } }, corpo ? { body: corpo } : {}))); const t2 = await x.text(); let j = {}; try { j = JSON.parse(t2) || {}; } catch (y) { j = {}; } return { stato: x.status, testo: t2, corpo: j }; };
      let q = await fai('GET');
      if (q.stato !== 405 || q.corpo.versione !== v || !q.corpo.nodo || q.corpo.nodo.unione !== lavora) err(qui + nome + ': a chi apre l\'indirizzo dal browser deve dire versione e nodo, con «unione» ' + lavora + ': ' + q.testo.slice(0, 200));
      if (viste.length) err(qui + nome + ': una richiesta dal browser non deve toccare l\'archiviazione');
      q = await fai('POST', consegna);
      if (lavora) { if (q.corpo.motivo === 'luogo') err(qui + nome + ': su un nodo dell\'Unione lo sportello deve lavorare'); }
      else {
        if (q.stato !== 503 || q.corpo.motivo !== 'luogo') err(qui + nome + ': fuori dall\'Unione, o senza sapere il luogo, deve rifiutare con il motivo «luogo» (503): ' + q.testo.slice(0, 200));
        if (viste.length) err(qui + nome + ': fuori dall\'Unione non deve fare richieste all\'archiviazione (ne ha fatte ' + viste.length + ')');
      }
      for (const val of Object.values(SEGRETI)) if (q.testo.includes(val)) err(qui + nome + ': la risposta contiene una password');
    }

    /* 7: che cosa lo script legge di chi scrive, e che cosa lascia nei registri di Bunny. Dall'8/12/2026 ogni richiesta
       porta l'oggetto request.bunny con Paese, regione, indirizzo IP, impronta TLS e nodo d'ingresso: lo sportello ne
       legge soltanto il nodo d'ingresso (pop), per dirlo a chi controlla dal browser. E non scrive nulla nei registri
       dello script: nessun console. */
    const soloCodice = testo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const letti = [...new Set([...soloCodice.matchAll(/request\.bunny\s*\.\s*([A-Za-z_$][\w$]*)/g)].map(m => m[1]))];
    if (letti.join() !== 'pop') err(qui + 'di request.bunny lo script deve leggere soltanto il nodo d\'ingresso (pop): legge ' + (letti.join(', ') || 'nulla'));
    if (/request\.bunny\s*\[|\{[^}]*\}\s*=\s*request\.bunny|clientIp|remoteAddr|x-forwarded-for|x-real-ip|\bja4\b/i.test(soloCodice)) err(qui + 'lo script non deve leggere l\'indirizzo né l\'impronta di chi scrive');
    if (/\bconsole\s*\./.test(soloCodice)) err(qui + 'lo script non deve scrivere nei registri (console)');
    if (!testo.includes('import * as BunnySDK from "npm:@bunny.net/edgescript-sdk@0.13.0";')) err(qui + 'la riga d\'importazione deve essere quella dell\'esempio di Bunny, con la versione fissata');
  }

  /* 8: l'archiviazione che respinge lo sportello (15/12/2026). Con un magazzino finto al posto di Bunny: lo spazio riservato
     che risponde 401 (password sbagliata tra i segreti dello script) fa dire a tutti e tre gli sportelli «deposito», con lo
     spazio e il codice, senza ritentare e senza password nella risposta. Lo spazio degli eventi che risponde 401 ferma la
     prima pubblicazione quando nulla è ancora stato scritto: nello spazio riservato restano soltanto il file delle chiavi
     e i numeri dei pacchetti ricevuti, e la pubblicazione seguente dà all'evento il codice F-00001. */
  {
    const { magazzinoFinto, sportelloMontato } = require('./comune.js');
    const C = require('../sorgenti/moduli/chiavi.js'), P = require('../sorgenti/moduli/pacchetto.js'), EL = require('../sorgenti/moduli/elenco-chiavi.js');
    const dk = new Map(), k = C.crea({ deposito: { leggi: async x => dk.get(x), scrivi: async (x, v) => { dk.set(x, v); }, togli: async x => { dk.delete(x); } } });
    await k.genera('cavallo batteria graffetta corretta', 'cavallo batteria graffetta corretta', 'Portatile di prova');
    const st = await k.stato(), forma = c => P.forma(c, { firma: k.firma, dispositivo: { nome: 'Portatile di prova', impronta: st.firma.impronta } });
    const magazzino = magazzinoFinto(), RIS = '/' + magazzino.amb.SPAZIO_RISERVATO + '/', EVE = '/' + magazzino.amb.SPAZIO_EVENTI + '/';
    magazzino.file.set(RIS + 'chiavi.json', EL.testo((await EL.ammetti(null, await k.pubbliche())).elenco));
    const sp = { pubblicazione: await sportelloMontato('pubblicazione', magazzino), segnalazioni: await sportelloMontato('segnalazioni', magazzino), archivio: await sportelloMontato('archivio', magazzino) };
    const chiedi = async (quale, corpo) => { const x = await sp[quale].chiedi(new Request('https://sportello.example/', { method: 'POST', body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo) })); const t = await x.risposta.text(); return { stato: x.risposta.status, corpo: JSON.parse(t), testo: t, richieste: x.richieste }; };
    const segreti = [magazzino.amb.CHIAVE_SPAZIO_EVENTI, magazzino.amb.CHIAVE_SPAZIO_RISERVATO, magazzino.amb.SPAZIO_EVENTI, magazzino.amb.SPAZIO_RISERVATO];
    const tra = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10);
    const evento = { id: 'depositoaaaaaaaa-provaaaa', titolo: 'Evento inventato del deposito', strato: 'musica', inizio: tra + 'T21:00', fine: tra + 'T23:00', luogo: 'Sala inventata', indirizzo: 'Via Inventata 1, Torino',
      collocazione: 'indirizzo', lat: 45.0703, lng: 7.6869, descrizione: 'Evento inventato per la prova.', fonte: { testo: 'Fonte inventata' }, modificato: new Date().toISOString().slice(0, 19) + 'Z' };
    const busta = { tipo: 'registro-fonti-redazione', v: 1, iv: 'A'.repeat(16), dati: 'AAAA' };

    magazzino.rifiuta.add(magazzino.amb.SPAZIO_RISERVATO);
    for (const [quale, corpo] of [['pubblicazione', await forma({ operazione: 'stato' })], ['archivio', await forma({ operazione: 'elenca' })], ['segnalazioni', { porta: 'aperta', operazione: 'lucchetto' }]]) {
      const r = await chiedi(quale, corpo);
      if (r.stato !== 502 || r.corpo.esito !== 'rifiutato' || r.corpo.motivo !== 'deposito' || r.corpo.spazio !== 'riservato' || r.corpo.codice !== 401 || r.corpo.che !== 'letto') err(`sportello «${quale}», spazio riservato che respinge (401): atteso il rifiuto «deposito» con lo spazio e il codice: ` + r.testo.slice(0, 200));
      if (r.richieste !== 1) err(`sportello «${quale}», spazio riservato che respinge: una password respinta non si ritenta (richieste: ${r.richieste})`);
      if (segreti.some(x => r.testo.includes(x))) err(`sportello «${quale}»: la risposta «deposito» contiene una password o il nome di uno spazio`);
    }
    magazzino.rifiuta.clear(); magazzino.rifiuta.add(magazzino.amb.SPAZIO_EVENTI);
    let r = await chiedi('pubblicazione', await forma({ operazione: 'stato' }));
    if (r.stato !== 200) err('con il solo spazio degli eventi che respinge, la lettura dello stato (spazio riservato) deve riuscire: ' + r.testo.slice(0, 160));
    r = await chiedi('pubblicazione', await forma({ operazione: 'scrivi', pubblica: [evento], registro: busta }));
    if (r.stato !== 502 || r.corpo.motivo !== 'deposito' || r.corpo.spazio !== 'eventi' || r.corpo.codice !== 401 || r.corpo.che !== 'elencato') err('spazio degli eventi che respinge (401) alla prima pubblicazione: atteso «deposito» con lo spazio «eventi»: ' + r.testo.slice(0, 200));
    const rimasti = [...magazzino.file.keys()].sort().join(' ');
    if (rimasti !== RIS + 'chiavi.json ' + RIS + 'visti.json') err('spazio degli eventi che respinge: la pubblicazione si deve fermare prima di scrivere (restano solo chiavi e numeri dei pacchetti): ' + rimasti);
    magazzino.rifiuta.clear();
    r = await chiedi('pubblicazione', await forma({ operazione: 'scrivi', pubblica: [evento], registro: busta }));
    if (r.stato !== 200 || !r.corpo.registro || r.corpo.registro.codici[evento.id] !== 'F-00001') err('dopo il rifiuto dello spazio degli eventi, la pubblicazione seguente deve riuscire e dare il codice F-00001: ' + r.testo.slice(0, 240));
    if (!magazzino.file.has(EVE + 'indice.json')) err('la pubblicazione riuscita non ha scritto l\'indice nello spazio degli eventi');
    e.note.push('archiviazione che respinge: «deposito» con spazio e codice dai tre sportelli, senza ritentativi; con lo spazio degli eventi respinto nulla resta scritto, e la pubblicazione seguente ha il codice F-00001 (' + r.richieste + ' richieste al magazzino)');
  }
  e.note.push('versioni: ' + versioni.join('; '));
  return e;
}

module.exports = { prova };
eseguiDaSola(module, prova);
