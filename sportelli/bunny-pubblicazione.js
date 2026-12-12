/* Lo sportello di pubblicazione su Bunny (Edge Scripting, script «standalone»): scritto e spento (voce T-038).
   Si accende con l'allacciamento (T-065), quando esistono l'account e le zone di Bunny (T-063, T-064).

   Questo file è soltanto l'involucro: riceve la richiesta, passa il testo del pacchetto alla logica dello sportello
   (sportelli/pubblicazione.js, la stessa che in Fase 1 gira nello sportello di prova) e risponde. Lo strumento
   strumenti/monta-sportello.mjs ne fa un file solo, mettendo al posto dei segnaposto i moduli comuni
   (eventi, nascosti, quadranti, pacchetto, logica dello sportello), i confini delle regioni, gli strati e i temi dell'app
   e la versione del file. Il file montato sta in sportelli/montati/sportello-eventi.js, pronto da incollare.

   Che cosa gli serve, nelle variabili e nei segreti dello script su Bunny (mai nel codice, mai nel repository). I nomi
   sono quelli del fattorino: «spazio» è lo spazio di archiviazione (dall'11/12/2026; prima ZONA_… e STORAGE_HOST).
     SPAZIO_EVENTI        variabile   il nome dello spazio degli eventi
     CHIAVE_SPAZIO_EVENTI segreto     la password di quello spazio
     SPAZIO_RISERVATO     variabile   il nome dello spazio riservato (chiavi ammesse, elenco, storico)
     CHIAVE_SPAZIO_RISERVATO segreto  la password di quello spazio
     ORIGINE_REDAZIONE    variabile   l'indirizzo da cui si apre l'app della redazione, l'unico da cui il browser può scrivere
     SERVER_SPAZIO        variabile   facoltativa: il server dell'archiviazione, solo dell'Unione europea; senza, Francoforte
   Se una variabile o un segreto manca, lo sportello risponde «configurazione» con i nomi mancanti e non fa altro.
   Le chiavi pubbliche ammesse non stanno qui: stanno in riservato/chiavi.json, scritto dal Responsabile
   infrastruttura con i file della schermata «Chiavi» (docs/sportello-pubblicazione.md).

   Lo sportello non legge l'indirizzo di chi scrive e non lo conserva; il limite di richieste per indirizzo è una
   regola della zona di Bunny (T-064, T-071), non di questo programma.

   Da verificare con l'allacciamento (T-065, T-070): i nomi esatti delle funzioni di Bunny, due pacchetti arrivati
   nello stesso istante su due nodi, il tempo dopo il quale la rete di consegna rilegge indice.json. */
import * as BunnySDK from "@bunny.net/edgescript-sdk";
import process from "node:process";

/*@@MODULI@@*/
const REGIONI = /*@@REGIONI@@*/[];
const VOCABOLARIO = /*@@VOCABOLARIO@@*/null;

/* La versione del file montato: l'impronta del suo contenuto, scritta da strumenti/monta-sportello.mjs. */
const VERSIONE_SPORTELLO = /*@@VERSIONE@@*/'';
const amb = k => process.env[k] || '';
/* Il server dell'archiviazione: soltanto quelli dell'Unione europea (Francoforte e Stoccolma), gli stessi del fattorino
   (strumenti/consegna-bunny.mjs). Senza la variabile SERVER_SPAZIO vale Francoforte. La password di uno spazio parte
   soltanto verso uno di questi due nomi: con un altro nome lo sportello non fa nessuna richiesta. */
const SERVER_AMMESSI = ['storage.bunnycdn.com', 'se.storage.bunnycdn.com'];
const server = () => amb('SERVER_SPAZIO') || SERVER_AMMESSI[0];
/* Che cosa manca, o non va, tra le variabili e i segreti dello script: soltanto i nomi, mai i valori. Finché l'elenco
   non è vuoto lo sportello rifiuta ogni richiesta con il motivo «configurazione» e non tocca l'archiviazione. */
const OBBLIGATORIE = ['SPAZIO_EVENTI', 'CHIAVE_SPAZIO_EVENTI', 'SPAZIO_RISERVATO', 'CHIAVE_SPAZIO_RISERVATO', 'ORIGINE_REDAZIONE'];
const manca = () => OBBLIGATORIE.filter(k => !amb(k)).concat(SERVER_AMMESSI.includes(server()) ? [] : ['SERVER_SPAZIO']);
/* Il deposito: l'archiviazione di Bunny, con uno spazio per i file pubblici e uno per quelli riservati. */
function deposito() {
  const spazi = { 'pubblico/': ['SPAZIO_EVENTI', 'CHIAVE_SPAZIO_EVENTI'], 'riservato/': ['SPAZIO_RISERVATO', 'CHIAVE_SPAZIO_RISERVATO'] };
  const dove = p => {
    const pre = Object.keys(spazi).find(k => p.startsWith(k));
    if (!pre || p.includes('..')) throw new Error('sportello: percorso fuori dagli spazi');
    if (manca().length) throw new Error('sportello: configurazione incompleta');
    return { url: 'https://' + server() + '/' + amb(spazi[pre][0]) + '/' + p.slice(pre.length), testa: { AccessKey: amb(spazi[pre][1]) }, pre };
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
const sportello = globalThis.AGR_MODULI.sportello.crea({ deposito: deposito(), regioni: REGIONI, vocabolario: VOCABOLARIO });

async function gestisci(request) {
  const testa = { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': amb('ORIGINE_REDAZIONE'), vary: 'origin' };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: Object.assign({ 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600' }, testa) });
  /* prima di tutto: se manca una variabile o un segreto lo sportello lo dice, anche a chi apre il suo indirizzo dal browser */
  const m = manca();
  if (m.length) return new Response(JSON.stringify({ esito: 'rifiutato', motivo: 'configurazione', manca: m }), { status: 500, headers: testa });
  /* a chi apre l'indirizzo dal browser lo sportello dice quale sportello è e la versione del file montato: così si controlla
     che su Bunny ci sia il file del repository (sportelli/montati/) */
  if (request.method !== 'POST') return new Response(JSON.stringify({ esito: 'rifiutato', motivo: 'forma', sportello: 'pubblicazione', versione: VERSIONE_SPORTELLO }), { status: 405, headers: testa });
  const r = await sportello.ricevi(await request.text());
  return new Response(JSON.stringify(r.corpo), { status: r.stato, headers: testa });
}
BunnySDK.net.http.serve(gestisci);
