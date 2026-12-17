/* Il portiere dell'app della redazione su Bunny (Edge Scripting, script «standalone»): 16/12/2026, giorno 5 della
   Fase 2, fine della voce T-065 del piano di adeguamento. Documento: docs/accesso-redazione.md.

   Questo file è soltanto l'involucro: riceve la richiesta, la passa alla logica del portiere (sportelli/portiere.js) e
   risponde. Lo strumento strumenti/monta-sportello.mjs ne fa un file solo (node strumenti/monta-sportello.mjs portiere),
   mettendo al posto dei segnaposto i moduli comuni (pacchetto, ingresso, logica del portiere, deposito) e le
   intestazioni di sicurezza dell'app della redazione (sorgenti/intestazioni.json): il portiere le mette su ogni
   risposta, così sulla sua zona di consegna non servono regole per le intestazioni.

   Il portiere è la sola porta verso i file dell'app della redazione: lo spazio che li contiene non ha altre zone di
   consegna, e lo script li legge con la password di sola lettura di quello spazio.

   Che cosa gli serve, nelle variabili e nei segreti dello script su Bunny (mai nel codice, mai nel repository):
     SPAZIO_APP              variabile  il nome dello spazio che contiene i file dell'app della redazione
     CHIAVE_SPAZIO_APP       segreto    la password di SOLA LETTURA di quello spazio
     SPAZIO_RISERVATO        variabile  il nome dello spazio riservato (chiavi ammesse; elenco dei dispositivi)
     CHIAVE_SPAZIO_RISERVATO segreto    la password di quello spazio
     ORIGINE                 variabile  l'indirizzo a cui risponde il portiere, cioè quello dell'app della redazione
                                        (https://…, senza barra in fondo): l'unico da cui il browser può scrivere
     SEGRETO_SESSIONI        segreto    almeno 32 caratteri a caso: con questo il portiere firma i lasciapassare.
                                        Cambiarlo fa uscire tutti: ogni dispositivo rientra da solo con la sua tessera
     RADICE_APP              variabile  facoltativa: dove sta l'app dentro lo spazio. Senza, «/» (tutto lo spazio).
                                        Per le copie di prova dei rami: /prove/ + asterisco + /redazione/
     CARTELLA_PORTIERE       variabile  facoltativa: la cartella del portiere nello spazio riservato. Senza, «portiere».
                                        Il portiere delle prove ne usa un'altra («portiere-prove»): due elenchi distinti
     CODICE_PRIMO_AVVIO      segreto    facoltativo, almeno 20 caratteri: fa entrare il primo dispositivo, che nessuno
                                        può invitare. Si mette, si entra, e SI TOGLIE. È anche la leva di emergenza
     IMPRONTE_DIREZIONE      variabile  facoltativa: le impronte delle chiavi di firma che possono gestire i dispositivi
                                        (inviti, via libera, rinnovi), separate da virgole; sono quelle che si leggono
                                        nella schermata «Chiavi» (spazi e maiuscole non contano). Senza, può farlo ogni
                                        chiave ammessa dagli sportelli
     SERVER_SPAZIO           variabile  facoltativa: il server dell'archiviazione, solo dell'Unione europea
   Se una variabile o un segreto manca, o non ha la forma attesa, il portiere risponde «configurazione» con i nomi
   (mai i valori) e non fa altro.

   Tre cose da impostare sulla zona di consegna dello script, oltre a quelle degli sportelli (docs/accesso-redazione.md):
   - una regola «Override Cache Time: 0» su tutti gli indirizzi: uno script «standalone» gira soltanto quando la zona
     non ha già la risposta in memoria, e un file tenuto in memoria dalla zona uscirebbe senza passare dal portiere.
     Il portiere, per parte sua, risponde sempre «private, no-store»;
   - i cookie non vanno tolti (opzioni «Disable Cookies» e «Strip Response Cookies» spente): il lasciapassare è un cookie;
   - «Run script before cache» non serve e non si usa.

   Il portiere non legge l'indirizzo di chi scrive e non lo conserva; non tiene un diario degli ingressi.

   Verificato sulla documentazione di Bunny letta il 16/12/2026: limiti degli script (30 secondi di calcolo, 128 MB, 50
   richieste verso l'esterno per ogni richiesta ricevuta); gli script «standalone» fanno da origine della loro zona e
   girano quando la zona non ha la risposta in memoria. La documentazione non dice se lo script riceve l'intestazione
   Cookie e se può rispondere con Set-Cookie: si verifica sul portiere di prova, e la pagina d'ingresso lo dice da sé
   se il lasciapassare non torna indietro. */
/* la riga d'importazione è quella dell'esempio di Bunny (pannello, 14/12/2026), con la versione fissata */
import * as BunnySDK from "npm:@bunny.net/edgescript-sdk@0.13.0";
import process from "node:process";

/*@@MODULI@@*/
/* Le intestazioni di sicurezza dell'app della redazione, dal modello del repository. */
const INTESTAZIONI = /*@@INTESTAZIONI@@*/{};

/* La versione del file montato: l'impronta del suo contenuto, scritta da strumenti/monta-sportello.mjs. */
const VERSIONE_SPORTELLO = /*@@VERSIONE@@*/'';
const amb = k => process.env[k] || '';
/* Dove gira lo script: come gli sportelli, il portiere lavora soltanto su un nodo di Bunny che sta in uno Stato
   dell'Unione europea (sportelli/bunny-archivio.js). Altrove, o senza saperlo, rifiuta con il motivo «luogo» e non
   tocca l'archiviazione: la password di uno spazio non parte. */
const STATI_UE = ['AT', 'BE', 'BG', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'HU', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK'];
let nodoNoto = null;
async function nodo() {
  if (nodoNoto) return nodoNoto;
  let sigla = null, stato = null;
  try { const f = await import('bunny.net:functions'); sigla = (f.server && f.server.zoneCode) || null; stato = (f.placement && f.placement.location && f.placement.location.country) || null; } catch (e) { sigla = null; stato = null; }
  return (nodoNoto = { sigla, stato, unione: typeof stato === 'string' && STATI_UE.includes(stato.toUpperCase()) });
}
/* Il nodo che ha ricevuto la richiesta: il portiere lo dice soltanto, per il controllo dal browser. */
const entrata = request => { try { return (request.bunny && request.bunny.pop) || null; } catch (e) { return null; } };
const SERVER_AMMESSI = ['storage.bunnycdn.com', 'se.storage.bunnycdn.com'];
const server = () => amb('SERVER_SPAZIO') || SERVER_AMMESSI[0];

const M = globalThis.AGR_MODULI, P = M.portiere;
const radiceApp = () => amb('RADICE_APP') || '/';
const cartella = () => amb('CARTELLA_PORTIERE') || 'portiere';
/* Le impronte si scrivono come nella schermata «Chiavi»: quattro gruppi di quattro cifre. Gli spazi e le maiuscole non
   contano: il portiere le rimette nella forma attesa prima di confrontarle. */
const direzione = () => amb('IMPRONTE_DIREZIONE').split(',').map(x => x.replace(/\s+/g, '').toLowerCase().replace(/(.{4})(?=.)/g, '$1 ')).filter(Boolean);
/* Che cosa manca, o non va, tra le variabili e i segreti dello script: soltanto i nomi, mai i valori. */
const OBBLIGATORIE = ['SPAZIO_APP', 'CHIAVE_SPAZIO_APP', 'SPAZIO_RISERVATO', 'CHIAVE_SPAZIO_RISERVATO', 'ORIGINE', 'SEGRETO_SESSIONI'];
function manca() {
  const m = OBBLIGATORIE.filter(k => !amb(k));
  if (!SERVER_AMMESSI.includes(server())) m.push('SERVER_SPAZIO');
  /* su Bunny l'indirizzo dell'app ha sempre il lucchetto */
  if (amb('ORIGINE') && !(amb('ORIGINE').startsWith('https://') && P.ORIGINE.test(amb('ORIGINE')))) m.push('ORIGINE');
  if (amb('SEGRETO_SESSIONI') && amb('SEGRETO_SESSIONI').length < P.SEGRETO_MIN) m.push('SEGRETO_SESSIONI');
  if (!P.RADICE.test(radiceApp())) m.push('RADICE_APP');
  if (!P.CARTELLA.test(cartella())) m.push('CARTELLA_PORTIERE');
  if (amb('CODICE_PRIMO_AVVIO') && amb('CODICE_PRIMO_AVVIO').length < P.AVVIO_MIN) m.push('CODICE_PRIMO_AVVIO');
  if (direzione().some(x => !M.pacchetto.IMPRONTA.test(x))) m.push('IMPRONTE_DIREZIONE');
  if (amb('SPAZIO_APP') && amb('SPAZIO_APP') === amb('SPAZIO_RISERVATO')) m.push('SPAZIO_APP');   // i file dell'app non stanno nello spazio riservato
  return m;
}
/* Il deposito: lo spazio dell'app (soltanto letto) e lo spazio riservato. */
const deposito = M.depositoBunny.crea({ fetch: (u, o) => fetch(u, o), server, pronto: () => !manca().length,
  spazi: { 'app/': { etichetta: 'app', nome: () => amb('SPAZIO_APP'), chiave: () => amb('CHIAVE_SPAZIO_APP') },
    'riservato/': { etichetta: 'riservato', nome: () => amb('SPAZIO_RISERVATO'), chiave: () => amb('CHIAVE_SPAZIO_RISERVATO') } } });
let portiere = null;
const ilPortiere = () => portiere || (portiere = P.crea({ deposito, pacchetto: M.pacchetto, ingresso: M.ingresso, origine: amb('ORIGINE'), radice: radiceApp(), cartella: cartella(),
  segreto: () => amb('SEGRETO_SESSIONI'), primoAvvio: () => amb('CODICE_PRIMO_AVVIO'), direzione, intestazioni: INTESTAZIONI }));

/* Il corpo di una richiesta, letto con un tetto: chi manda un corpo lunghissimo senza dichiararne la lunghezza non fa
   leggere al portiere tutto il resto. Il tetto è in byte, quattro volte quello in caratteri della logica (un carattere
   pesa al più quattro byte): la logica poi ricontrolla i caratteri. */
async function testoCorto(request) {
  if (!request.body) return '';
  const lettore = request.body.getReader(), pezzi = [], tetto = 4 * P.MAX_CORPO;
  let n = 0;
  for (;;) {
    const { done, value } = await lettore.read();
    if (done) break;
    n += value.byteLength;
    if (n > tetto) {
      try { await lettore.cancel(); } catch (e) { /* niente da fare */ }
      const x = new Error('portiere: richiesta troppo lunga'); x.lungo = true; throw x;
    }
    pezzi.push(value);
  }
  const tutto = new Uint8Array(n);
  let i = 0;
  for (const p of pezzi) { tutto.set(p, i); i += p.byteLength; }
  return new TextDecoder().decode(tutto);
}

const JSON_TESTA = { 'content-type': 'application/json', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow' };
async function gestisci(request) {
  /* prima di tutto: se manca una variabile o un segreto il portiere lo dice, a qualunque indirizzo lo si chiami */
  const m = manca(), n = await nodo();
  if (m.length) return new Response(JSON.stringify({ esito: 'rifiutato', motivo: 'configurazione', manca: m, sportello: 'portiere', versione: VERSIONE_SPORTELLO, nodo: n, entrata: entrata(request) }), { status: 500, headers: JSON_TESTA });
  /* fuori dall'Unione europea, o senza sapere dove gira, il portiere non lavora e non tocca l'archiviazione */
  if (!n.unione) return new Response(JSON.stringify({ esito: 'rifiutato', motivo: 'luogo', sportello: 'portiere', versione: VERSIONE_SPORTELLO, nodo: n, entrata: entrata(request) }), { status: 503, headers: JSON_TESTA });
  const h = k => request.headers.get(k) || '';
  let percorso = '';
  try { percorso = new URL(request.url).pathname; } catch (e) { percorso = ''; }
  const r = await ilPortiere().ricevi({ metodo: request.method, percorso, cookie: h('cookie'), origine: h('origin'), destinazione: h('sec-fetch-dest'), accetta: h('accept'),
    lunghezza: Number(h('content-length')) || 0, testo: () => testoCorto(request),
    cartello: { versione: VERSIONE_SPORTELLO, nodo: n, entrata: entrata(request) } });
  return new Response(r.corpo, { status: r.stato, headers: r.testa });
}
BunnySDK.net.http.serve(gestisci);
