// La consegna del fattorino dell'app (voci T-061 e T-065; controllo del 30/11/2026, difetti C-2 e C-10; libro mastro,
// § 2.4: ogni chiave apre una sola porta). Porta UNA cartella montata (dist/pubblica o dist/redazione) in UNO spazio di
// archiviazione di Bunny, con la password di quello spazio soltanto, e toglie dallo spazio i file che non sono più nel
// montaggio. Lo lancia .github/workflows/pubblica.yml, una volta per ogni cartella:
//
//   BUNNY_CHIAVE=… node strumenti/consegna-bunny.mjs --cartella=dist/pubblica --server=storage.bunnycdn.com \
//       --spazio=<nome dello spazio> --contrassegno=pubblica
//   BUNNY_CHIAVE=… node strumenti/consegna-bunny.mjs --cartella=dist/pubblica --server=… --spazio=… \
//       --contrassegno=prove --prefisso=prove/<ramo>/pubblica/
//
// La password arriva soltanto dalla variabile d'ambiente BUNNY_CHIAVE (il cassetto segreto di GitHub): mai da un
// argomento, mai scritta nei messaggi. Non ha bisogno di pacchetti.
//
// Le difese, nell'ordine in cui scattano:
//  1. Il server dell'archiviazione è uno di quelli dell'Unione europea e la password va soltanto lì.
//  2. Il contrassegno. Alla radice di ogni spazio del fattorino sta il file spazio.json, che dice di chi è lo spazio
//     («pubblica», «redazione» o «prove»). Se lo spazio è vuoto il fattorino lo scrive; se lo spazio ha già dei file e
//     non ha il contrassegno, o ne ha uno diverso, il fattorino si ferma senza scrivere e senza togliere nulla. Così
//     una password incollata nel cassetto sbagliato (per esempio quella dello spazio degli eventi al posto di quella
//     dell'app) non fa danni: lo spazio degli eventi non ha il contrassegno dell'app.
//  3. Prima legge l'elenco di ciò che c'è, poi carica, per ultima cosa toglie. Se l'elenco non si legge, non tocca nulla.
//  4. Toglie soltanto dentro il proprio recinto: tutto lo spazio per le due app; per le prove la sola cartella
//     prove/<ramo>/<app>/, mai quelle degli altri rami. Non toglie mai il contrassegno né la radice dello spazio.
// Carica per ultimi i file a scadenza breve (index.html, sw.js, avvisi.json, emergenza.json), così la pagina nuova
// non chiede mai un file che non c'è ancora; non ricarica i file già uguali (impronta SHA-256 data da Bunny).
// Tempo massimo (11/12/2026): ogni richiesta, risposta compresa, ha al più un minuto; una richiesta rimasta senza
// risposta si interrompe e si ritenta, come un inciampo della rete, fino a tre volte. Senza, una connessione appesa
// terrebbe fermo il lavoro fino al limite del lavoro stesso (venti minuti), senza dire dove si è fermato.
// Nessun dato di persone o di eventi: solo il codice dell'app.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

/* I server dell'archiviazione di Bunny nell'Unione europea (documentazione di Bunny, letta il 10/12/2026):
   Francoforte e Stoccolma. Londra e gli altri sono fuori dall'Unione e non si usano. */
export const SERVER_AMMESSI = ['storage.bunnycdn.com', 'se.storage.bunnycdn.com'];
export const CONTRASSEGNI = ['pubblica', 'redazione', 'prove'];
export const FILE_CONTRASSEGNO = 'spazio.json';
/* Il tempo massimo di una richiesta all'archiviazione, risposta compresa, in millisecondi. */
export const TEMPO_MASSIMO = 60000;
/* quante volte si ritenta un file che Bunny rifiuta con 400 (oltre al primo tentativo) */
export const RITENTA_400 = 3;
const BREVI = new Set(['index.html', 'sw.js', 'avvisi.json', 'emergenza.json']);
const PREFISSO_PROVE = /^prove\/[A-Za-z0-9-]{1,100}\/(pubblica|redazione)\/$/;
const NOME_SPAZIO = /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/;

class Fermo extends Error {}
const fermo = t => new Fermo(t);

/* I file di una cartella, con il percorso relativo (barre «/»), in ordine. */
function elencaLocali(cartella, base = cartella) {
  return fs.readdirSync(cartella, { withFileTypes: true }).flatMap(d => {
    const p = path.join(cartella, d.name);
    if (d.isSymbolicLink()) throw fermo(`${p}: nel montaggio non ci sono collegamenti tra file`);
    return d.isDirectory() ? elencaLocali(p, base) : [path.relative(base, p).split(path.sep).join('/')];
  }).sort();
}
const indirizzo = (base, p) => base + p.split('/').map(encodeURIComponent).join('/');

/* consegna: il lavoro vero. base = «https://<server>/<spazio>/»; richiesta = fetch (nelle prove: un'archiviazione finta). */
export async function consegna({ cartella, base, chiave, contrassegno, prefisso = '', richiesta = fetch, scrivi = console.log, attesa = 1000, tempo = TEMPO_MASSIMO }) {
  if (!chiave) throw fermo('manca la password dello spazio (segreto di GitHub non impostato)');
  if (!Number.isFinite(tempo) || tempo <= 0) throw fermo('il tempo massimo di una richiesta deve essere un numero di millisecondi maggiore di zero');
  if (!CONTRASSEGNI.includes(contrassegno)) throw fermo('contrassegno sconosciuto');
  if (!/^https:\/\/[^/]+\/[^/]+\/$/.test(base)) throw fermo('indirizzo dello spazio fuori forma');
  if (contrassegno === 'prove' ? !PREFISSO_PROVE.test(prefisso) : prefisso !== '') throw fermo('il recinto non è quello di questo spazio: le due app stanno alla radice del proprio spazio, le prove in prove/<ramo>/<app>/');
  if (!fs.existsSync(cartella) || !fs.statSync(cartella).isDirectory()) throw fermo(`la cartella ${cartella} non c'è`);
  const locali = elencaLocali(cartella);
  if (!locali.includes('index.html') || !locali.includes('sw.js')) throw fermo(`${cartella} non è un'app montata (mancano index.html o sw.js)`);
  if (locali.some(f => f === FILE_CONTRASSEGNO || f.includes('..') || f.startsWith('/'))) throw fermo('nel montaggio c\'è un file con un nome non ammesso');

  const testa = { AccessKey: chiave };
  /* Una richiesta, ritentata se la rete o il server inciampano (mai su un rifiuto: 4xx). Ha un tempo massimo, che
     comprende la lettura della risposta: se scade, la richiesta si interrompe e conta come un inciampo. La risposta
     torna già letta ({status, text(), json()}), così nessuna lettura resta appesa dopo. */
  async function chiedi(metodo, p, extra = {}) {
    let ultimo;
    for (let giro = 0; giro < 3; giro++) {
      /* la sveglia è un timer vero (non AbortSignal.timeout, che non tiene sveglio il programma): finché una richiesta
         è in attesa il programma non può finire in silenzio, e allo scadere la richiesta si interrompe */
      const interruttore = new AbortController(), orologio = interruttore.signal;
      const sveglia = setTimeout(() => interruttore.abort(new Error('tempo scaduto')), tempo);
      try {
        const r = await richiesta(indirizzo(base, p), Object.assign({ method: metodo }, extra, { headers: Object.assign({}, testa, extra.headers), signal: orologio }));
        if (r.status < 500) {
          const corpo = await r.text();
          return { status: r.status, corpo, text: async () => corpo, json: async () => JSON.parse(corpo) };
        }
        ultimo = 'risposta ' + r.status;
        try { await r.text(); } catch (e) { /* la risposta di un guasto non serve: si legge solo per chiudere la connessione */ }
      } catch (e) {
        ultimo = orologio.aborted ? 'nessuna risposta entro ' + (tempo >= 1000 ? Math.round(tempo / 1000) + ' secondi' : tempo + ' millisecondi') : 'rete: ' + (e && e.code || e && e.name || 'errore');
      } finally { clearTimeout(sveglia); }
      await new Promise(f => setTimeout(f, attesa * (giro + 1)));
    }
    throw fermo(`Bunny non risponde (${metodo} ${p || '/'}: ${ultimo})`);
  }
  /* Il motivo che Bunny scrive nella risposta (per esempio {"HttpCode":400,"Message":"…"}), corto e ripulito: senza
     la password, se mai Bunny la ripetesse, e senza caratteri di controllo. Senza, «risposta 400» non dice che cosa
     correggere (prima consegna del 15/12/2026). */
  const motivo = r => {
    let m = typeof r.corpo === 'string' ? r.corpo : '';
    try { const j = JSON.parse(m); if (j && typeof j.Message === 'string') m = j.Message; } catch (e) { /* non è JSON: si tiene il testo */ }
    if (chiave) m = m.split(chiave).join('***');
    m = m.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 200);
    return m ? ': ' + m : '';
  };
  const rifiuto = r => r.status === 401 || r.status === 403 ? 'password rifiutata: non è quella di questo spazio, o il nome dello spazio o il server sono sbagliati' : 'risposta ' + r.status + motivo(r);

  /* L'elenco di una cartella dello spazio: file e sottocartelle, tutte. 404 = la cartella non c'è ancora. */
  async function elenca(dir, file = new Map(), cartelle = []) {
    const r = await chiedi('GET', dir, { headers: { accept: 'application/json' } });
    if (r.status === 404) return { file, cartelle };
    if (r.status !== 200) throw fermo(`l'elenco di ${dir || '/'} non si legge (${rifiuto(r)})`);
    let voci; try { voci = await r.json(); } catch (e) { voci = null; }
    if (!Array.isArray(voci)) throw fermo(`l'elenco di ${dir || '/'} non è un elenco`);
    for (const v of voci) {
      if (!v || typeof v.ObjectName !== 'string' || !v.ObjectName || v.ObjectName.includes('/') || v.ObjectName === '..' || v.ObjectName === '.') throw fermo(`l'elenco di ${dir || '/'} ha una voce fuori forma`);
      if (v.IsDirectory) { cartelle.push(dir + v.ObjectName + '/'); await elenca(dir + v.ObjectName + '/', file, cartelle); }
      else file.set(dir + v.ObjectName, typeof v.Checksum === 'string' ? v.Checksum.toUpperCase() : '');
    }
    return { file, cartelle };
  }

  /* 2. il contrassegno */
  const atteso = JSON.stringify({ spazio: contrassegno });
  const c = await chiedi('GET', FILE_CONTRASSEGNO);
  if (c.status === 200) {
    let di = null; try { di = JSON.parse(await c.text()).spazio; } catch (e) { /* illeggibile: di resta null */ }
    if (di !== contrassegno) throw fermo(`questo spazio non è quello giusto: il suo contrassegno dice «${CONTRASSEGNI.includes(di) ? di : 'illeggibile'}» e qui serve «${contrassegno}». Nulla è stato toccato: controlla nome dello spazio e password nel cassetto di GitHub`);
  } else if (c.status === 404) {
    const radice = await chiedi('GET', '', { headers: { accept: 'application/json' } });
    if (radice.status !== 200) throw fermo(`l'elenco dello spazio non si legge (${rifiuto(radice)})`);
    let voci; try { voci = await radice.json(); } catch (e) { voci = null; }
    if (!Array.isArray(voci)) throw fermo('l\'elenco dello spazio non è un elenco');
    if (voci.length) throw fermo(`questo spazio contiene già ${voci.length === 1 ? 'un file o una cartella' : voci.length + ' file o cartelle'} e non ha il contrassegno del fattorino (${FILE_CONTRASSEGNO}): potrebbe essere lo spazio di qualcos'altro. Nulla è stato toccato. Se è lo spazio giusto, svuotalo dal pannello di Bunny (per esempio il file di prova) e rilancia`);
    const w = await chiedi('PUT', FILE_CONTRASSEGNO, { headers: { 'Content-Type': 'application/octet-stream' }, body: Buffer.from(atteso) });
    if (w.status < 200 || w.status > 299) throw fermo(`il contrassegno non si scrive (${rifiuto(w)})`);
    scrivi(`Spazio vuoto: scritto il contrassegno «${contrassegno}».`);
  } else throw fermo(`il contrassegno non si legge (${rifiuto(c)})`);

  /* 3. che cosa c'è già nel recinto */
  const remoto = await elenca(prefisso);

  /* carica: prima i file a lunga scadenza, per ultimi quelli a scadenza breve; salta quelli già uguali */
  let caricati = 0, uguali = 0, ritentati = 0;
  for (const passo of ['lunghi', 'brevi']) for (const f of locali) {
    if (BREVI.has(f) !== (passo === 'brevi')) continue;
    const corpo = fs.readFileSync(path.join(cartella, f));
    const impronta = crypto.createHash('sha256').update(corpo).digest('hex').toUpperCase();
    if (remoto.file.get(prefisso + f) === impronta) { uguali++; continue; }
    /* Bunny a volte rifiuta un file con «400 Unable to upload file» e lo accetta al tentativo dopo (prima consegna del
       15/12/2026: due giri, due file diversi rifiutati, gli altri caricati). Scrivere lo stesso file con la stessa impronta
       è un'operazione che si può ripetere senza danni: un 400 si ritenta fino a tre volte, con pause crescenti. */
    let r;
    for (let giro = 0; ; giro++) {
      r = await chiedi('PUT', prefisso + f, { headers: { 'Content-Type': 'application/octet-stream', Checksum: impronta }, body: corpo });
      if (r.status !== 400 || giro >= RITENTA_400) break;
      ritentati++;
      await new Promise(fatto => setTimeout(fatto, attesa * 2 * (giro + 1)));
    }
    if (r.status < 200 || r.status > 299) throw fermo(`${f} non si carica (${rifiuto(r)})`);
    caricati++;
  }

  /* 4. toglie ciò che non è più nel montaggio, soltanto dentro il recinto */
  const tieni = new Set(locali.map(f => prefisso + f));
  const dentro = p => p.startsWith(prefisso) && p.length > prefisso.length && !p.includes('..') && !p.includes('//') && p !== FILE_CONTRASSEGNO;
  const daTogliere = [...remoto.file.keys()].filter(p => !tieni.has(p) && p !== FILE_CONTRASSEGNO).sort();
  /* nello spazio delle prove, alla radice, stanno le cartelle di tutti i rami: fuori dal recinto non si guarda nemmeno */
  let tolti = 0;
  for (const p of daTogliere) {
    if (!dentro(p)) throw fermo('un file da togliere è fuori dal recinto: mi fermo');
    const r = await chiedi('DELETE', p);
    if (r.status !== 404 && (r.status < 200 || r.status > 299)) throw fermo(`${p.slice(prefisso.length)} non si toglie (${rifiuto(r)})`);
    tolti++;
  }
  /* le cartelle rimaste vuote: quelle dove il montaggio non ha più nessun file, dalla più profonda */
  const cartelleVive = new Set(); for (const p of tieni) { const pezzi = p.split('/'); for (let i = 1; i < pezzi.length; i++) cartelleVive.add(pezzi.slice(0, i).join('/') + '/'); }
  let cartelleTolte = 0;
  for (const d of remoto.cartelle.filter(d => !cartelleVive.has(d)).sort((a, b) => b.length - a.length)) {
    if (!dentro(d) || !d.endsWith('/')) throw fermo('una cartella da togliere è fuori dal recinto: mi fermo');
    const r = await chiedi('DELETE', d);
    if (r.status !== 404 && (r.status < 200 || r.status > 299)) throw fermo(`la cartella ${d.slice(prefisso.length)} non si toglie (${rifiuto(r)})`);
    cartelleTolte++;
  }
  scrivi(`${cartella} → ${prefisso || 'radice dello spazio'}: ${caricati} file caricati, ${uguali} già uguali, ${tolti} tolti` + (cartelleTolte ? `, ${cartelleTolte} cartelle vuote tolte` : '') + (ritentati ? `, ${ritentati} tentativi ripetuti dopo un rifiuto di Bunny` : '') + '.');
  return { caricati, uguali, tolti, cartelleTolte, ritentati };
}

/* Gli argomenti della riga di comando: --nome=valore. */
export function argomenti(argv) {
  const a = {};
  for (const x of argv) { const m = x.match(/^--(cartella|server|spazio|contrassegno|prefisso)=(.*)$/); if (!m) throw fermo('argomento sconosciuto: ' + x.replace(/=.*/, '')); a[m[1]] = m[2]; }
  for (const k of ['cartella', 'server', 'spazio', 'contrassegno']) if (!a[k]) throw fermo('manca --' + k + (k === 'server' || k === 'spazio' ? ' (variabile di GitHub non impostata)' : ''));
  if (!SERVER_AMMESSI.includes(a.server)) throw fermo('il server dell\'archiviazione non è uno di quelli dell\'Unione europea (' + SERVER_AMMESSI.join(', ') + ')');
  if (!NOME_SPAZIO.test(a.spazio)) throw fermo('il nome dello spazio è fuori forma');
  return { cartella: a.cartella, base: 'https://' + a.server + '/' + a.spazio + '/', contrassegno: a.contrassegno, prefisso: a.prefisso || '' };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  (async () => {
    try { await consegna(Object.assign(argomenti(process.argv.slice(2)), { chiave: process.env.BUNNY_CHIAVE || '' })); }
    catch (e) {
      /* mai la password nei messaggi: di un errore imprevisto si scrive soltanto il nome */
      console.log('::error::Fattorino: ' + (e instanceof Fermo ? e.message : 'errore imprevisto (' + (e && e.name || 'sconosciuto') + ')'));
      process.exit(1);
    }
  })();
}
