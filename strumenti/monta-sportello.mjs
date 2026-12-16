// Monta per Bunny, in un file solo, lo sportello di pubblicazione (voce T-038), quello delle segnalazioni (voce T-051) e
// quello dell'archivio dei registri (voce T-053); si usa con l'allacciamento (T-065). Uso, dalla radice del repository:
//   node strumenti/monta-sportello.mjs --scrivi        scrive i tre file in sportelli/montati/
//   node strumenti/monta-sportello.mjs                 stampa lo sportello di pubblicazione
//   node strumenti/monta-sportello.mjs segnalazioni    stampa quello delle segnalazioni
//   node strumenti/monta-sportello.mjs archivio        stampa quello dell'archivio
//   node strumenti/monta-sportello.mjs portiere        stampa il portiere dell'app della redazione
// I tre file montati stanno nel repository, in sportelli/montati/, con il nome dello script di Bunny in cui vanno
// incollati così come sono (dall'11/12/2026; piano della Fase 2, giorni 3 e 4):
//   sportello-eventi.js          lo sportello di pubblicazione
//   sportello-segnalazioni.js    lo sportello delle segnalazioni
//   sportello-archivio.js        lo sportello dell'archivio dei registri
//   portiere-redazione.js        il portiere dell'app della redazione (dal 16/12/2026, giorno 5: fine di T-065). Lo stesso
//                                file va nello script «portiere-redazione» e, per le copie di prova, in «portiere-prove»
// Come dist/, non si modificano a mano: si cambiano i sorgenti e si rimonta. La prova prove/sportelli-montati.js fallisce
// se non sono quelli che i sorgenti producono. Non contengono password né chiavi: quelle stanno nelle variabili e nei
// segreti di ogni script, sul pannello di Bunny. Nelle uscite dell'app non entrano.
// Ogni file comincia con una testata che dice il nome del servizio, lo sportello e la versione: la versione è l'impronta
// del contenuto, e lo sportello la ripete a chi apre il suo indirizzo dal browser, così si controlla che su Bunny ci sia
// proprio il file del repository.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { vocabolarioApp } from './genera-archivio-prova.mjs';
import { intestazioniVere } from './intestazioni.mjs';

const RADICE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const leggi = (...p) => fs.readFileSync(path.join(RADICE, ...p), 'utf8');
const config = () => createRequire(import.meta.url)(path.join(RADICE, 'sorgenti', 'config.js'));

export const CARTELLA_MONTATI = 'sportelli/montati';
// Per ogni sportello: il nome del file montato (e dello script su Bunny), come si chiama, quale indirizzo della
// configurazione è il suo, l'involucro e i sorgenti che entrano nel file.
export const SPORTELLI = {
  pubblicazione: { file: 'sportello-eventi.js', titolo: 'sportello di pubblicazione degli eventi', indirizzo: 'sportello_pubblicazione', involucro: 'bunny-pubblicazione.js',
    sorgenti: ['sorgenti/moduli/eventi.js', 'sorgenti/moduli/nascosti.js', 'sorgenti/moduli/quadranti.js', 'sorgenti/moduli/pacchetto.js', 'sportelli/viaggi.js', 'sportelli/pubblicazione.js', 'sportelli/deposito-bunny.js'] },
  segnalazioni: { file: 'sportello-segnalazioni.js', titolo: 'sportello delle segnalazioni', indirizzo: 'sportello_segnalazioni', involucro: 'bunny-segnalazioni.js',
    sorgenti: ['sorgenti/moduli/segnalazione.js', 'sorgenti/moduli/pacchetto.js', 'sportelli/viaggi.js', 'sportelli/segnalazioni.js', 'sportelli/deposito-bunny.js'] },
  archivio: { file: 'sportello-archivio.js', titolo: 'sportello dell\'archivio dei registri', indirizzo: 'archivio', involucro: 'bunny-archivio.js',
    sorgenti: ['sorgenti/moduli/pacchetto.js', 'sorgenti/moduli/file-cifrati.js', 'sportelli/viaggi.js', 'sportelli/archivio.js', 'sportelli/deposito-bunny.js'] },
};

/* Il portiere dell'app della redazione (sportelli/portiere.js): non è uno sportello, ma si monta allo stesso modo e sta
   nella stessa cartella. Il suo indirizzo è quello dell'app della redazione: è lui che ne consegna i file. */
export const PORTIERE = { file: 'portiere-redazione.js', titolo: 'portiere dell\'app della redazione', indirizzo: 'app_redazione', involucro: 'bunny-portiere.js',
  sorgenti: ['sorgenti/moduli/pacchetto.js', 'sorgenti/moduli/ingresso.js', 'sportelli/portiere.js', 'sportelli/deposito-bunny.js'] };
const descrizione = quale => quale === 'portiere' ? PORTIERE : SPORTELLI[quale];

/* La versione di un file montato: le prime 12 cifre dell'impronta SHA-256 del corpo, calcolata quando il segnaposto
   della versione è ancora al suo posto (così la versione non dipende da sé stessa). */
export const SEGNAPOSTO_VERSIONE = "/*@@VERSIONE@@*/''";
export const versioneDi = corpoConSegnaposto => crypto.createHash('sha256').update(corpoConSegnaposto).digest('hex').slice(0, 12);

function testata(quale, versione) {
  const s = descrizione(quale), cfg = config(), dove = (cfg.indirizzi || {})[s.indirizzo] || '';
  const script = s.file.replace(/\.js$/, '');
  return `/* ${cfg.nome} · ${s.titolo} · script di Bunny «${script}»` + (dove ? ` (${dove})` : '') + `
   FILE MONTATO, NON MODIFICARE A MANO: lo scrive strumenti/monta-sportello.mjs dai sorgenti del repository
   (sportelli/${s.involucro}, ${s.sorgenti.join(', ')}).
   Si incolla così com'è nello script di Bunny. Versione ${versione}: è l'impronta di questo file, e lo sportello la
   ripete a chi apre il suo indirizzo dal browser.
   Qui dentro non ci sono password né chiavi: stanno nelle variabili e nei segreti dello script, sul pannello di Bunny. */
`;
}

export function montaSportello(quale = 'pubblicazione') {
  const s = descrizione(quale);
  if (!s) throw new Error('monta-sportello: sportello sconosciuto «' + quale + '»');
  const moduli = s.sorgenti.map(f => leggi(f)).join('\n');
  let t = leggi('sportelli', s.involucro);
  const attesi = { pubblicazione: ['MODULI', 'REGIONI', 'VOCABOLARIO', 'VERSIONE'], segnalazioni: ['MODULI', 'VERSIONE'], archivio: ['MODULI', 'NOME', 'VERSIONE'], portiere: ['MODULI', 'INTESTAZIONI', 'VERSIONE'] }[quale];
  for (const k of attesi) if (t.split('/*@@' + k + '@@*/').length !== 2) throw new Error('sportelli/' + s.involucro + ': il segnaposto ' + k + ' deve esserci una volta sola');
  t = t.replace('/*@@MODULI@@*/', () => moduli);
  if (quale === 'pubblicazione') t = t
    .replace('/*@@REGIONI@@*/[]', () => JSON.stringify(JSON.parse(leggi('sorgenti', 'dati', 'regioni.json')).regioni))
    .replace('/*@@VOCABOLARIO@@*/null', () => JSON.stringify(vocabolarioApp()));
  /* il nome del servizio, con cui cominciano i nomi dei registri (§ 18.4): dalla configurazione, come per l'app */
  if (quale === 'archivio') t = t.replace("/*@@NOME@@*/''", () => JSON.stringify(config().nome));
  /* le intestazioni di sicurezza dell'app della redazione, con gli indirizzi della configurazione: il portiere le mette
     su ogni risposta (le stesse che il montaggio scrive nel service worker dell'app, sorgenti/intestazioni.json) */
  if (quale === 'portiere') t = t.replace('/*@@INTESTAZIONI@@*/{}', () => JSON.stringify(intestazioniVere('redazione')));
  if (t.split(SEGNAPOSTO_VERSIONE).length !== 2) throw new Error('sportelli/' + s.involucro + ': il segnaposto della versione non è nella forma attesa');
  const versione = versioneDi(t);
  return testata(quale, versione) + t.replace(SEGNAPOSTO_VERSIONE, () => JSON.stringify(versione));
}

/* I file montati (i tre sportelli e il portiere), come {nome del file: testo}. */
export const fileMontati = () => Object.fromEntries(Object.entries(SPORTELLI).map(([quale, s]) => [s.file, montaSportello(quale)]).concat([[PORTIERE.file, montaSportello('portiere')]]));

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = process.argv[2] || 'pubblicazione';
  if (arg === '--scrivi') {
    const c = path.join(RADICE, CARTELLA_MONTATI);
    fs.mkdirSync(c, { recursive: true });
    const file = fileMontati();
    for (const f of fs.readdirSync(c)) if (!(f in file) && f !== 'LEGGIMI.md') fs.unlinkSync(path.join(c, f));
    for (const [f, t] of Object.entries(file)) { fs.writeFileSync(path.join(c, f), t); console.log(`${CARTELLA_MONTATI}/${f}: ${Math.round(Buffer.byteLength(t) / 1024)} KB, ${t.match(/Versione ([0-9a-f]{12})/)[1]}`); }
  } else process.stdout.write(montaSportello(arg));
}
