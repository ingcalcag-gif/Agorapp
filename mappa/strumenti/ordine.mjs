// Che cosa deve fare il fattorino della mappa a questo giro (voci T-019 e T-073 del piano di adeguamento).
//
// Il lavoro .github/workflows/mappa.yml parte in tre modi, e ognuno chiede una cosa diversa:
// - dal calendario (2 gennaio e 2 luglio): costruisce l'Italia e, a fattorino acceso, la carica su Bunny;
// - a comando (area «italia» o «torino»): costruisce l'area chiesta; carica soltanto l'Italia;
// - da un invio: di regola costruisce la prova di Torino e la lascia tra i file del lavoro, senza caricare nulla.
//
// Calendario e comando valgono soltanto quando il file del lavoro sta sul ramo principale (main), cioè dal lancio.
// Fino ad allora, per costruire e caricare una mappa da un ramo c'è il FOGLIO D'ORDINE, mappa/ordine.json:
//   { "ramo": "<ramo che ordina>", "area": "italia" | "torino", "cartella": true | false, "numero": <intero>, "nota": "…" }
// Un invio esegue l'ordine soltanto se tutte e tre le cose sono vere: l'invio ha cambiato il foglio; il ramo
// dell'invio è quello scritto nel foglio; quel ramo non è main (su main si usano calendario e comando). Così
// l'unione del ramo in un altro ramo non ripete l'ordine, e un ramo che eredita il foglio non carica nulla. Per
// ripetere un ordine uguale si aumenta «numero».
// La cartella di tasselli per l'Italia non è prevista: sarebbero oltre 500.000 file, caricati uno per uno.
//
// Uso nel lavoro:  node mappa/strumenti/ordine.mjs   (legge l'ambiente di GitHub e scrive AREA, CARTELLA, CARICA)
// Non ha bisogno di pacchetti. Nessun segreto passa da qui.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

export const AREE = ['italia', 'torino'];
const RAMO = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$/;

/* Legge il foglio d'ordine (testo JSON) e lo controlla; un foglio fuori forma è un errore che dice che cosa non va. */
export function leggiOrdine(testo) {
  let j;
  try { j = JSON.parse(testo); } catch (e) { throw new Error('il foglio d\'ordine (mappa/ordine.json) non è JSON valido'); }
  if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('il foglio d\'ordine deve essere un oggetto');
  for (const k of Object.keys(j)) if (!['ramo', 'area', 'cartella', 'numero', 'nota'].includes(k)) throw new Error('il foglio d\'ordine ha una voce sconosciuta: ' + k);
  if (typeof j.ramo !== 'string' || !RAMO.test(j.ramo) || j.ramo.includes('..')) throw new Error('foglio d\'ordine: «ramo» non è il nome di un ramo');
  if (!AREE.includes(j.area)) throw new Error('foglio d\'ordine: «area» deve essere una tra ' + AREE.join(', '));
  if (typeof j.cartella !== 'boolean') throw new Error('foglio d\'ordine: «cartella» deve essere true o false');
  if (!Number.isSafeInteger(j.numero) || j.numero < 0) throw new Error('foglio d\'ordine: «numero» deve essere un intero, da 0 in su');
  if (j.area === 'italia' && j.cartella) throw new Error('foglio d\'ordine: la cartella di tasselli per l\'Italia non è prevista (oltre 500.000 file)');
  return { ramo: j.ramo, area: j.area, cartella: j.cartella, numero: j.numero };
}

/* decidi: che cosa fare a questo giro.
   evento: 'schedule' | 'workflow_dispatch' | 'push'; ramo: il ramo del giro; acceso: il fattorino è acceso
   (variabile MAPPA_CARICA_SU_BUNNY = si); ingressi: le scelte del comando a mano; ordine: il foglio già letto
   (o null); cambiato: l'invio ha cambiato il foglio. Torna { area, cartella, carica, perche }. */
export function decidi({ evento, ramo = '', acceso = false, ingressi = {}, ordine = null, cambiato = false }) {
  if (evento === 'schedule') return { area: 'italia', cartella: false, carica: !!acceso, perche: 'calendario semestrale' };
  if (evento === 'workflow_dispatch') {
    const area = AREE.includes(ingressi.area) ? ingressi.area : 'italia';
    const cartella = ingressi.cartella === true || ingressi.cartella === 'true';
    if (area === 'italia' && cartella) throw new Error('la cartella di tasselli per l\'Italia non è prevista (oltre 500.000 file)');
    return { area, cartella, carica: !!acceso && area === 'italia', perche: 'comando a mano' };
  }
  if (evento === 'push') {
    if (ordine && cambiato && ordine.numero > 0 && ordine.ramo === ramo && ramo !== 'main')
      return { area: ordine.area, cartella: ordine.cartella, carica: !!acceso, perche: 'foglio d\'ordine n. ' + ordine.numero + ' del ramo ' + ramo };
    const motivo = !ordine ? 'nessun foglio d\'ordine' : !cambiato ? 'l\'invio non ha cambiato il foglio d\'ordine' : ordine.numero === 0 ? 'il foglio non ordina nulla (numero 0)'
      : ramo === 'main' ? 'su main il foglio d\'ordine non vale: calendario o comando a mano' : 'il foglio d\'ordine è del ramo ' + ordine.ramo + ', non di questo';
    return { area: 'torino', cartella: true, carica: false, perche: 'prova di Torino senza caricamento (' + motivo + ')' };
  }
  throw new Error('evento non previsto: ' + evento);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const A = process.env, evento = A.GITHUB_EVENT_NAME || '';
    const foglio = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../ordine.json');
    const ordine = evento === 'push' && fs.existsSync(foglio) ? leggiOrdine(fs.readFileSync(foglio, 'utf8')) : null;
    const d = decidi({ evento, ramo: A.GITHUB_REF_NAME || '', acceso: A.ACCESO === 'true', ingressi: { area: A.INGRESSO_AREA, cartella: A.INGRESSO_CARTELLA }, ordine, cambiato: A.CAMBIATO === 'si' });
    const righe = `AREA=${d.area}\nCARTELLA=${d.cartella}\nCARICA=${d.carica}\n`;
    if (A.GITHUB_ENV) fs.appendFileSync(A.GITHUB_ENV, righe);
    const frase = `Area: ${d.area}; cartella di tasselli: ${d.cartella ? 'sì' : 'no'}; caricamento su Bunny: ${d.carica ? 'sì' : 'no'}. Perché: ${d.perche}.`;
    if (A.GITHUB_STEP_SUMMARY) fs.appendFileSync(A.GITHUB_STEP_SUMMARY, frase + '\n\n');
    console.log(frase);
  } catch (e) {
    console.log('::error::Fattorino della mappa: ' + (e && e.message || 'errore'));
    process.exit(1);
  }
}
