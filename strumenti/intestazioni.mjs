// Stampa le intestazioni di sicurezza delle due app con gli indirizzi veri della configurazione al loro posto
// (modello: sorgenti/intestazioni.json, voce T-060; si attivano sulle zone di Bunny con T-075; documento:
// docs/montaggio.md). Serve a copiarle nelle regole delle zone, senza riscrivere a mano i nomi del dominio.
// Uso, dalla radice del repository:
//   node strumenti/intestazioni.mjs              tutte e due le app
//   node strumenti/intestazioni.mjs pubblica     una sola (pubblica o redazione)
// Stampa soltanto: non scrive file e non contatta nessuno. Le stesse intestazioni il montaggio le scrive in sw.js, per i
// file che il telefono riapre dalla copia dell'app.
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const RADICE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const richiedi = createRequire(import.meta.url);
const APP = { pubblica: 'App pubblica', redazione: 'App della redazione' };

/* Le intestazioni di un'app, come {nome: valore}, con gli indirizzi della configurazione. */
export function intestazioniVere(quale) {
  if (!(quale in APP)) throw new Error('intestazioni: app sconosciuta «' + quale + '» (pubblica o redazione)');
  const cfg = JSON.parse(JSON.stringify(richiedi(path.join(RADICE, 'sorgenti', 'config.js'))));
  return richiedi(path.join(RADICE, 'sorgenti', 'controllo-uscita.js')).intestazioni(cfg, quale);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const quali = process.argv[2] ? [process.argv[2]] : Object.keys(APP);
  try {
    for (const q of quali) {
      const h = intestazioniVere(q);
      console.log(APP[q] + '\n' + Object.entries(h).map(([k, v]) => '  ' + k + ': ' + v).join('\n') + '\n');
    }
  } catch (e) { console.error(e.message); process.exit(1); }
}
