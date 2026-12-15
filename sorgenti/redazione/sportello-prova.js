/* ======================= Lo sportello: l'invio dei pacchetti e lo sportello di prova (T-038) =======================
   Da qui l'app della redazione parla con lo sportello di pubblicazione: forma il pacchetto, lo firma con la chiave del
   dispositivo (sorgenti/moduli/pacchetto.js, sorgenti/moduli/chiavi.js) e lo consegna.

   Dove lo consegna. Fuori dal banco di prova il pacchetto parte per l'indirizzo dello sportello nella configurazione
   (Bunny, T-065). Sul banco di prova, cioè con l'app aperta dal repository (sorgenti/moduli/banco.js), c'è sempre lo
   «sportello di prova»: la stessa logica dello sportello vero (sportelli/pubblicazione.js) gira qui, dentro il browser,
   con un archivio finto tenuto nella memoria del browser per i file. Lì l'app pubblica sta allo stesso indirizzo e
   legge quell'archivio (app2.js): così il giro intero si prova senza Bunny, con soli eventi inventati, e nulla esce dal
   dispositivo.

   Le chiavi ammesse dallo sportello non viaggiano mai in un pacchetto: allo sportello vero le consegna il Responsabile
   infrastruttura con i file della schermata «Chiavi»; allo sportello di prova le consegna il comando qui sotto. */
const SPORTELLO = (() => {
  const vero = indirizzoVero('sportello_pubblicazione');
  const base = SPORTELLO_PROVA_DOVE;
  const diProva = () => !vero && !!base && !!MEM.file && !!MODULI.sportello;
  let logica = null;
  /* il deposito dello sportello di prova (app2.js): lo stesso dello sportello delle segnalazioni di prova (T-051) */
  const deposito = depositoProva();
  const sportello = () => logica || (logica = MODULI.sportello.crea({deposito, regioni:MODULI.regioni, vocabolario:FORMATO.vocabolario(LAYERS, TEMI_VOC)}));
  function errore(motivo, corpo, stato){ const e = new Error('sportello: '+motivo); e.motivo = motivo; e.corpo = corpo||null; e.stato = stato||0; return e; }

  async function consegna(testo){
    if(vero){
      let r; try{ r = await fetch(vero, {method:'POST', body:testo, headers:{'content-type':'application/json'}, credentials:'omit', cache:'no-store', redirect:'error', referrerPolicy:'no-referrer'}); }catch(e){ throw errore('rete'); }
      let corpo = null; try{ corpo = await r.json(); }catch(e){ corpo = null; }
      return {stato:r.status, corpo:corpo||{}};
    }
    if(!diProva()) throw errore('assente');
    return sportello().ricevi(testo);
  }
  async function firmato(contenuto){
    let s; try{ s = await CHIAVI.stato(); }catch(e){ throw errore('chiavi'); }
    if(!s.ci_sono) throw errore('chiavi');
    return MODULI.pacchetto.forma(contenuto, {firma:CHIAVI.firma, dispositivo:{nome:s.dispositivo, impronta:s.firma.impronta}});
  }
  /* chiedi(contenuto) → ciò che lo sportello risponde. Un rifiuto diventa un errore con il motivo dello sportello.
     chiediFile(contenuto, file) manda accanto al pacchetto i file di una parte della copia di sicurezza, di cui il
     pacchetto porta le impronte («ricostruisci», T-054). */
  /* «occupato» (15/12/2026): lo sportello sta ancora portando nei file pubblici un'altra pubblicazione, e ne fa una alla
     volta; dice tra quanti secondi riprovare. Si aspetta e si riprova con un pacchetto nuovo, al più tre volte: non ha
     scritto nulla. seAspetta(f): f(true) quando comincia un'attesa, f(false) quando la richiesta è finita. */
  let aspetto = null;
  async function chiedi(contenuto){
    let atteso = false;
    try{
      for(let giri = 0; ; giri++){
        try{ return risposta(await consegna(JSON.stringify(await firmato(contenuto)))); }
        catch(e){
          if(e.motivo!=='occupato' || giri >= 3) throw e;
          atteso = true; if(aspetto) aspetto(true);
          await new Promise(r => setTimeout(r, Math.min(25, Math.max(1, Number(e.corpo && e.corpo.tra) || 5)) * 1000 + 500));
        }
      }
    }finally{ if(atteso && aspetto) aspetto(false); }
  }
  async function chiediFile(contenuto, file){ return risposta(await consegna(JSON.stringify({pacchetto:await firmato(contenuto), file}))); }
  function risposta(r){
    if(r.stato!==200 || !r.corpo || r.corpo.esito!=='fatto') throw errore((r.corpo && r.corpo.motivo) || 'guasto', r.corpo, r.stato);
    return r.corpo;
  }
  /* La sistemazione dei file pubblici (15/12/2026, T-065). Lo sportello fa pochi viaggi nell'archiviazione per ogni
     richiesta (Bunny ne ammette 50: sportelli/viaggi.js). Quando una pubblicazione cambia più file pubblici di quanti ne
     possa scrivere in una richiesta, lo sportello la registra subito nei suoi file riservati e risponde «allineato:
     false» con quanti file restano; il resto si chiede con «allinea», un pacchetto firmato per volta, finché non ha
     finito. Finché non ha finito, i telefoni vedono per intero la pubblicazione di prima.
     allinea(avanza) → la risposta dell'ultimo passo; avanza(restano) a ogni passo. Se per cinque passi di fila il
     lavoro non diminuisce, si ferma con il motivo «allineamento».
     finisci(r, avanza): dopo una risposta r di «scrivi», «ripristina» o «ricostruisci», porta a termine la sistemazione
     se serve. Se non ci riesce, l'errore ha il motivo «sistemazione»: l'operazione è registrata nello sportello, ma i
     file pubblici non sono ancora tutti a posto (e.causa dice perché). */
  async function allinea(avanza){
    let meno = Infinity, fermi = 0;
    for(let giri = 0; giri < 1000; giri++){
      const r = await chiedi({operazione:'allinea'});
      if(r.allineato!==false) return r;
      if(avanza) avanza(r.restano);
      if(r.restano < meno){ meno = r.restano; fermi = 0; } else if(++fermi >= 5) break;
    }
    throw errore('allineamento');
  }
  async function finisci(r, avanza){
    if(!r || r.allineato!==false) return r;
    if(avanza) avanza(r.restano);
    try{ return await allinea(avanza); }
    catch(e){ const x = errore('sistemazione'); x.causa = e; x.registrato = r; throw x; }
  }

  /* ---------- Solo per lo sportello di prova ---------- */
  const prova = {
    /* questo dispositivo è tra quelli ammessi? e quanti sono */
    async stato(){
      const k = await sportello().chiavi(); let s = null; try{ s = await CHIAVI.stato(); }catch(e){ s = null; }
      const mia = s && s.ci_sono ? s.firma.impronta : '';
      return {ammessi:k.ammesse.length, revocati:k.revocate.length, chiavi:!!mia, ammesso:!!mia && k.ammesse.some(x => x.impronta===mia), revocato:!!mia && k.revocate.some(x => x.impronta===mia)};
    },
    async consegnaChiavi(){ return sportello().ammetti(await CHIAVI.pubbliche()); },
    revoca: avviso => sportello().revoca(avviso),
    /* un pacchetto cambiato dopo la firma: lo sportello lo deve rifiutare */
    async firmaSbagliata(){
      const p = await firmato({operazione:'stato'}); p.contenuto = JSON.stringify({operazione:'storico'});
      return consegna(JSON.stringify(p));
    },
    /* gli eventi inventati dell'archivio di prova del repository, letti dalla rete */
    async eventiDelRepository(){
      const A = MODULI.archivio.crea({dove:ARCHIVIO_DOVE, vocabolario:FORMATO.vocabolario(LAYERS, TEMI_VOC), fetch:window.fetch.bind(window)});
      await A.controllaNovita(); if(!A.pronto()) throw errore('rete');
      await A.carica(A.quadranti());
      return A.eventi().map(x => x.ev);
    },
    async svuota(){ logica = null; await MEM.file.delete('prova_sportello'); }
  };
  return {chiedi, chiediFile, allinea, finisci, seAspetta:f => { aspetto = f; }, diProva, vero:() => vero, prova};
})();
/* I rifiuti che parlano dello sportello e non del pacchetto (15/12/2026, T-065: emersi con l'allacciamento a Bunny).
   Valgono per tutti e tre gli sportelli; '' se il motivo non è uno di questi, e allora risponde la schermata.
   - «sconosciuto» con lo sportello vero: il dispositivo non è nel file «chiavi.json» dello spazio riservato (prima la
     frase diceva soltanto «vanno consegnate le sue chiavi pubbliche», e in Archivio e Segnalazioni rimandava allo
     sportello di prova, che fuori dal banco non c'è);
   - «luogo» e «configurazione»: lo sportello non lavora, e dice perché (sportelli/montati/LEGGIMI.md);
   - «deposito»: l'archiviazione ha respinto lo sportello; la risposta dice in quale spazio e con quale codice
     (sportelli/deposito-bunny.js). Con 401 o 403 è la password dello spazio, o il suo nome, consegnati allo script;
   - «guasto»: lo sportello non ha finito, e non sa dire perché; il numero è il codice della risposta, che serve a chi
     deve capire che cosa è successo. Prima la frase era «Non è riuscito: riprova». */
function rifiutoSportello(e){
  const m = e && e.motivo, c = (e && e.corpo) || {};
  if(m==='sconosciuto' && !SPORTELLO.diProva()) return tr('Lo sportello non conosce questo dispositivo: va aggiunto al file «chiavi.json» dello spazio riservato (Strumenti della redazione → Chiavi → «Prepara chiavi.json»).');
  if(m==='luogo') return tr('Lo sportello non lavora perché sta girando fuori dall’Unione europea, o non sa dove gira. Non ha toccato l’archivio.');
  if(m==='configurazione') return tr('Lo sportello non lavora: gli manca una variabile o un segreto ({l}).',{l:(Array.isArray(c.manca) ? c.manca : []).map(x => String(x).slice(0, 40)).join(', ')});
  if(m==='deposito'){
    const spazio = c.spazio==='eventi' ? tr('degli eventi') : tr('riservato'), n = Number(c.codice) || 0;
    return n===401 || n===403 ? tr('Lo sportello non riesce a entrare nello spazio {s}: l’archiviazione non accetta la password di quello spazio, o il suo nome, consegnati allo sportello (risposta {n}). Non riprovare: avvisa il Responsabile infrastruttura.',{s:spazio, n})
      : tr('Lo sportello non è riuscito a lavorare nello spazio {s}: {p}, anche riprovando. Aspetta qualche minuto e riprova; se si ripete, avvisa il Responsabile infrastruttura.',{s:spazio, p:n ? tr('l’archiviazione ha risposto {n}',{n}) : tr('l’archiviazione non ha risposto')});
  }
  if(m==='guasto') return tr('Lo sportello ha avuto un guasto e non ha finito il lavoro (risposta {n}). Non riprovare subito: guarda che cosa risulta fatto e, se si ripete, avvisa il Responsabile infrastruttura.',{n:(e && e.stato) || '—'});
  return '';
}
