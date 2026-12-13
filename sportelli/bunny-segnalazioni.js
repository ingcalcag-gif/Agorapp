/* Lo sportello delle segnalazioni su Bunny (Edge Scripting, script «standalone»): scritto e spento (voce T-051).
   Si accende con l'allacciamento (T-065), quando esistono l'account e le zone di Bunny (T-063, T-064); l'app passa dal
   messaggio di posta allo sportello solo dopo la prova del limite (T-071), con segnalazioni.sportello nella configurazione.

   Questo file è soltanto l'involucro: riceve la richiesta, passa il testo alla logica dello sportello
   (sportelli/segnalazioni.js, la stessa che in Fase 1 gira nello sportello di prova) e risponde. Lo strumento
   strumenti/monta-sportello.mjs ne fa un file solo (node strumenti/monta-sportello.mjs segnalazioni), mettendo al posto
   del segnaposto i moduli comuni (segnalazione, pacchetto, logica dello sportello).

   Che cosa gli serve, nelle variabili e nei segreti dello script su Bunny (mai nel codice, mai nel repository). I nomi
   sono quelli del fattorino: «spazio» è lo spazio di archiviazione (dall'11/12/2026; prima ZONA_… e STORAGE_HOST).
     SPAZIO_RISERVATO     variabile   il nome dello spazio riservato (chiavi ammesse, segnalazioni depositate)
     CHIAVE_SPAZIO_RISERVATO segreto  la password di quello spazio
     ORIGINE_APP          variabile   l'indirizzo da cui si apre l'app pubblica (porta aperta)
     ORIGINE_REDAZIONE    variabile   l'indirizzo da cui si apre l'app della redazione (porta firmata): il browser può
                                      scrivere soltanto da uno dei due
     SERVER_SPAZIO        variabile   facoltativa: il server dell'archiviazione, solo dell'Unione europea; senza, Francoforte
   Se una variabile o un segreto manca, lo sportello risponde «configurazione» con i nomi mancanti e non fa altro.
   Il lucchetto (la parte pubblica di cifratura della Redazione) sta in riservato/chiavi.json, lo stesso file dello
   sportello di pubblicazione, scritto dal Responsabile infrastruttura con il file delle parti pubbliche della
   schermata «Chiavi» (docs/segnalazioni.md).

   Lo sportello non legge l'indirizzo di chi scrive e non lo conserva; il limite uguale per tutti e il piccolo compito
   stanno nella logica; il limite per indirizzo, se serve, è una regola della zona di Bunny (T-064, T-071).

   Verificato sulla documentazione di Bunny letta il 13/12/2026: lo script riceve le richieste con
   BunnySDK.net.http.serve, legge variabili e segreti con process.env, sa dove gira con «bunny.net:functions». Da
   verificare sul servizio vero (T-065, T-071): due richieste arrivate nello stesso istante su due nodi (il conto del
   limite); che Bunny non tenga nei suoi registri il contenuto delle richieste. */
import * as BunnySDK from "@bunny.net/edgescript-sdk";
import process from "node:process";

/*@@MODULI@@*/

/* La versione del file montato: l'impronta del suo contenuto, scritta da strumenti/monta-sportello.mjs. */
const VERSIONE_SPORTELLO = /*@@VERSIONE@@*/'';
const amb = k => process.env[k] || '';
/* Dove gira lo script (13/12/2026, T-065). Lo sportello lavora soltanto su un nodo di Bunny che sta in uno Stato
   dell'Unione europea. Il luogo lo dice Bunny stesso allo script, con il modulo «bunny.net:functions» (dall'8/12/2026:
   server.zoneCode è la sigla del nodo, placement.location.country lo Stato del nodo, due lettere). Se lo Stato non è
   dell'Unione, o se Bunny non lo dice, lo sportello rifiuta ogni consegna con il motivo «luogo» e non tocca
   l'archiviazione: la password di uno spazio non parte. È la cintura; le bretelle sono il filtro «European Union (EU)
   only» sulla zona di consegna dello script, che fa arrivare le richieste soltanto ai nodi dell'Unione. Fuori da Bunny
   (prove automatiche) il modulo non esiste, e il luogo resta sconosciuto. */
const STATI_UE = ['AT', 'BE', 'BG', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'HU', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK'];
let nodoNoto = null;
async function nodo() {
  if (nodoNoto) return nodoNoto;
  let sigla = null, stato = null;
  try { const f = await import('bunny.net:functions'); sigla = (f.server && f.server.zoneCode) || null; stato = (f.placement && f.placement.location && f.placement.location.country) || null; } catch (e) { sigla = null; stato = null; }
  return (nodoNoto = { sigla, stato, unione: typeof stato === 'string' && STATI_UE.includes(stato.toUpperCase()) });
}
/* Il nodo che ha ricevuto la richiesta (request.bunny.pop, dall'8/12/2026): può essere diverso da quello che fa girare
   lo script, perché non tutti i nodi fanno girare gli script. Lo sportello lo dice soltanto, per il controllo dal browser. */
const entrata = request => { try { return (request.bunny && request.bunny.pop) || null; } catch (e) { return null; } };
/* Il server dell'archiviazione: soltanto quelli dell'Unione europea (Francoforte e Stoccolma), gli stessi del fattorino
   (strumenti/consegna-bunny.mjs). Senza la variabile SERVER_SPAZIO vale Francoforte. La password di uno spazio parte
   soltanto verso uno di questi due nomi: con un altro nome lo sportello non fa nessuna richiesta. */
const SERVER_AMMESSI = ['storage.bunnycdn.com', 'se.storage.bunnycdn.com'];
const server = () => amb('SERVER_SPAZIO') || SERVER_AMMESSI[0];
/* Che cosa manca, o non va, tra le variabili e i segreti dello script: soltanto i nomi, mai i valori. Finché l'elenco
   non è vuoto lo sportello rifiuta ogni richiesta con il motivo «configurazione» e non tocca l'archiviazione. */
const OBBLIGATORIE = ['SPAZIO_RISERVATO', 'CHIAVE_SPAZIO_RISERVATO', 'ORIGINE_APP', 'ORIGINE_REDAZIONE'];
const manca = () => OBBLIGATORIE.filter(k => !amb(k)).concat(SERVER_AMMESSI.includes(server()) ? [] : ['SERVER_SPAZIO']);
/* Il deposito: l'archiviazione di Bunny, nel solo spazio riservato. */
function deposito() {
  const dove = p => {
    if (!p.startsWith('riservato/') || p.includes('..')) throw new Error('sportello: percorso fuori dallo spazio riservato');
    if (manca().length) throw new Error('sportello: configurazione incompleta');
    return { url: 'https://' + server() + '/' + amb('SPAZIO_RISERVATO') + '/' + p.slice('riservato/'.length), testa: { AccessKey: amb('CHIAVE_SPAZIO_RISERVATO') } };
  };
  const bene = (r, che) => { if (!r.ok) throw new Error('sportello: il deposito non ha ' + che + ' (' + r.status + ')'); return r; };
  return {
    async leggi(p) { const d = dove(p), r = await fetch(d.url, { headers: d.testa }); return r.status === 404 ? null : bene(r, 'letto').text(); },
    async scrivi(p, t) { const d = dove(p); bene(await fetch(d.url, { method: 'PUT', headers: Object.assign({ 'content-type': 'application/json' }, d.testa), body: t }), 'scritto'); },
    async togli(p) { const d = dove(p), r = await fetch(d.url, { method: 'DELETE', headers: d.testa }); if (r.status !== 404) bene(r, 'tolto'); },
    async elenca(pre) {
      const d = dove(pre), r = await fetch(d.url, { headers: Object.assign({ accept: 'application/json' }, d.testa) });
      if (r.status === 404) return [];
      return (await bene(r, 'elencato').json()).filter(x => !x.IsDirectory).map(x => pre + x.ObjectName);
    }
  };
}
const sportello = globalThis.AGR_MODULI.segnalazioniSportello.crea({ deposito: deposito(), pacchetto: globalThis.AGR_MODULI.pacchetto });

async function gestisci(request) {
  const origine = request.headers.get('origin') || '', ammesse = [amb('ORIGINE_APP'), amb('ORIGINE_REDAZIONE')].filter(Boolean);
  const testa = { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': ammesse.includes(origine) ? origine : (ammesse[0] || ''), vary: 'origin' };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: Object.assign({ 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600' }, testa) });
  /* prima di tutto: se manca una variabile o un segreto lo sportello lo dice, anche a chi apre il suo indirizzo dal browser */
  const m = manca(), n = await nodo();
  /* anche questa risposta dice il nodo: così, prima ancora di consegnare allo script le password, si controlla dal browser
     che giri su un nodo dell'Unione europea */
  if (m.length) return new Response(JSON.stringify({ esito: 'rifiutato', motivo: 'configurazione', manca: m, nodo: n, entrata: entrata(request) }), { status: 500, headers: testa });
  /* a chi apre l'indirizzo dal browser lo sportello dice quale sportello è e la versione del file montato: così si controlla
     che su Bunny ci sia il file del repository (sportelli/montati/); dice anche su quale nodo gira e da quale nodo
     è entrata la richiesta, così si controlla che siano nodi dell'Unione europea */
  if (request.method !== 'POST') return new Response(JSON.stringify({ esito: 'rifiutato', motivo: 'forma', sportello: 'segnalazioni', versione: VERSIONE_SPORTELLO, nodo: n, entrata: entrata(request) }), { status: 405, headers: testa });
  /* fuori dall'Unione europea, o senza sapere dove gira, lo sportello non lavora e non tocca l'archiviazione */
  if (!n.unione) return new Response(JSON.stringify({ esito: 'rifiutato', motivo: 'luogo', nodo: n, entrata: entrata(request) }), { status: 503, headers: testa });
  const r = await sportello.ricevi(await request.text());
  return new Response(JSON.stringify(r.corpo), { status: r.stato, headers: testa });
}
BunnySDK.net.http.serve(gestisci);
