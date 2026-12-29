#!/usr/bin/env node
/* Esegue le prove automatiche (voce T-005 del piano di adeguamento). Vedi prove/LEGGIMI.md.

     node prove/esegui.js              tutte le prove; quelle nel browser si saltano se Playwright manca
     node prove/esegui.js --statiche   solo le prove senza browser (le lancia npm run build a ogni montaggio)
     node prove/esegui.js --tutte      tutte, e fallisce se le prove nel browser non si possono eseguire
                                       (così le lancia GitHub Actions)
   Esce con 1 se una prova non è superata. */
'use strict';
const { stampa } = require('./comune.js');

const STATICHE = ['./sintassi.js', './uscite.js', './due-app.js', './chiavi-redazione.js', './elenco-chiavi.js', './sportello.js', './segnalazioni.js', './archivio-registri.js', './sportelli-montati.js', './portiere.js', './chi-scrive.js', './deposito-bunny.js', './viaggi.js', './copia-sicurezza.js', './nascosti.js', './nomi.js', './excel.js', './componenti.js', './nome.js', './indirizzi.js', './banco.js', './collegamenti.js', './chiavi.js', './parole.js', './anteprime.js', './eventi.js', './quadranti.js', './archivio.js', './testi.js', './testi-pubblicati.js', './linguaggio.js', './contrasti.js', './montaggio.js', './fattorino.js', './porte-chiuse.js', './prova-limite.js', './mappa-carico.js', './memoria.js', './senza-rete.js'];
const BROWSER = ['./browser/ostili.js', './browser/redazione.js', './browser/dispositivi.js', './browser/ingresso.js', './browser/sportello.js', './browser/segnalazioni.js', './browser/archivio-copie.js', './browser/nascosti.js', './browser/diritti.js', './browser/assistenza.js', './browser/scheda-pubblicazione.js', './browser/importa-excel.js', './browser/registro-fonti.js', './browser/calendari.js', './browser/richieste.js', './browser/banco.js', './browser/allacciamento.js', './browser/tolte.js', './browser/anteprime.js', './browser/accessibilita.js', './browser/mappa.js', './browser/archivio.js', './browser/scheda.js', './browser/agenda.js', './browser/memoria.js', './browser/offgrid.js', './browser/senza-rete.js', './browser/avvisi.js', './browser/testi-pubblicati.js', './browser/accessibilita-uso.js', './browser/intestazioni.js'];

/* Se una prova resta in attesa di qualcosa che non arriva mai, Node non ha più nulla da fare e chiude il programma da
   sé, senza errori: le prove successive non girerebbero e il comando sembrerebbe riuscito. Per questo l'esito è «non
   riuscito» finché l'ultima riga non è stata scritta (11/12/2026). */
let finito = false;
process.on('exit', () => { if (!finito) { console.log('\n✗ Le prove si sono interrotte prima della fine: una prova è rimasta in attesa di qualcosa che non è arrivato.'); process.exitCode = 1; } });

async function main() {
  const opz = new Set(process.argv.slice(2));
  const elenco = opz.has('--statiche') ? STATICHE : STATICHE.concat(BROWSER);
  let falliti = 0, saltate = 0;
  for (const f of elenco) {
    let e;
    try { e = await require(f).prova(); }
    catch (err) { e = { nome: f, errori: ['la prova si è interrotta: ' + (err && err.stack || err)], scarti: [], note: [] }; }
    if (e.saltata) {
      saltate++;
      if (opz.has('--tutte')) e.errori.push('prova nel browser non eseguita: con --tutte deve girare');
    }
    stampa(e);
    if (e.errori.length) falliti++;
  }
  console.log(falliti ? `\n${falliti} prove su ${elenco.length} non superate.` : `\nProve superate: ${elenco.length - saltate} su ${elenco.length}` + (saltate ? ` (${saltate} saltate: manca Playwright)` : '') + '.');
  finito = true;
  process.exit(falliti ? 1 : 0);
}
main();
