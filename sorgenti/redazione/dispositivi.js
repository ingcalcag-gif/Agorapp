/* ======================= Dispositivi: chi può aprire l'app della redazione (16/12/2026, fine di T-065) =======================
   Libro mastro, § 2.4: l'app della redazione sta a un indirizzo separato, protetto da un accesso richiesto da Bunny e
   dalla firma per pubblicare. Decisione della Direzione del 16/12/2026: l'accesso non è una parola fissa, che potrebbe
   finire salvata in un gestore di password, ma il riconoscimento del dispositivo. Documento: docs/accesso-redazione.md.

   Davanti ai file dell'app sta il portiere (sportelli/portiere.js, uno script di Bunny): li consegna soltanto ai
   dispositivi che hanno il via libera. Qui ci sono le due cose che l'app della redazione fa con lui.

   1. La schermata «Dispositivi» (Strumenti della redazione). Chi gestisce i dispositivi crea un invito: scrive di chi è
      il dispositivo e per quanto vale il via libera, e l'app gli mostra una parola d'invito di tre parole, da dire a
      voce: vale 48 ore e una volta sola, e l'app non la conserva. La persona la scrive nella pagina d'ingresso
      (sorgenti/ingresso/), che crea la tessera del dispositivo e mostra un codice di controllo. La richiesta compare
      qui con lo stesso codice: se è quello che la persona legge a voce, si dà il via libera. Da qui si rinnova, si
      cambia il nome, si toglie. Ogni comando parte come pacchetto firmato con la chiave di questo dispositivo, come
      per gli sportelli.
      I nomi («Compagna, telefono») partono cifrati con la chiave del registro della Redazione: il portiere li conserva
      senza poterli leggere, e li rilegge soltanto un dispositivo che ha quella chiave.

   2. L'ingresso di questo dispositivo. All'apertura l'app chiede al portiere, con la tessera, se questo dispositivo ha
      ancora il via libera: così rinnova da sé il lasciapassare, che vale dodici ore. Se il portiere risponde che il via
      libera è scaduto o è stato tolto, l'app si ferma e lo dice; un dispositivo tolto cancella anche la copia dell'app.
      Senza rete, o se il portiere non risponde, l'app continua: non può saperlo. Dove il portiere non c'è (l'app
      aperta dal repository, cioè il banco di prova) il dispositivo non ha una tessera e non si chiede nulla.

   Sul banco di prova la schermata parla con un portiere di prova che gira nel browser, con la stessa logica di quello
   vero e un elenco finto: così il giro si prova senza Bunny. Lì un tasto in più finge la richiesta di un dispositivo.

   Che cosa resta sul dispositivo: la tessera (voce «red_ingresso», memoria.js) e, nello storico, il tipo di comando
   con il codice di controllo del dispositivo, mai il nome. Testi come testo (T-024): i nomi entrano nella pagina solo
   con esc(). */
const DV = {elenco:null, lavoro:'', errore:'', msg:'', conferma:'', modulo:{chi:'', giorni:365}, invito:null, nomi:{}, codici:{}, mio:null, rinomina:null, segreti:null, copiato:''};
OP_STORICO['dispositivo-invita'] = ['accessi', 'Invito creato per un dispositivo'];
OP_STORICO['dispositivo-ammetti'] = ['accessi', 'Via libera dato a un dispositivo'];
OP_STORICO['dispositivo-rinnova'] = ['accessi', 'Via libera di un dispositivo rinnovato'];
OP_STORICO['dispositivo-togli'] = ['accessi', 'Dispositivo tolto'];
const DURATE_DV = [[365, '1 anno'], [180, '6 mesi'], [30, '1 mese'], [7, '1 settimana']];
const NOME_DV_MAX = 60;

/* ---------- Il portiere: vero (lo stesso indirizzo dell'app) o, sul banco di prova, di prova (nel browser) ---------- */
const PORT = (() => {
  const I = MODULI.ingresso;
  const dove = new URL(I.PORTA, new URL('./', location.href)).href;
  let logica = null, guasto = false;
  function errore(motivo, corpo, stato){ const e = new Error('portiere: '+motivo); e.motivo = motivo; e.corpo = corpo||null; e.stato = stato||0; return e; }
  /* sul banco di prova il «segreto» del portiere finto è questa frase: non protegge nulla, serve soltanto a farlo girare */
  function diProva(){
    if(!BANCO || !MEM.file || !MODULI.portiere || guasto) return null;
    if(!logica){
      try{ logica = MODULI.portiere.crea({deposito:Object.assign({prendi:async () => null}, depositoProva()), pacchetto:MODULI.pacchetto, ingresso:I, origine:location.origin, radice:'/', cartella:'portiere',
        segreto:() => 'banco di prova: una frase qualunque, lunga abbastanza', primoAvvio:() => ''}); }
      catch(e){ guasto = true; return null; }
    }
    return logica;
  }
  async function consegna(testo){
    const p = diProva();
    if(p){ const r = await p.ricevi({metodo:'POST', percorso:'/'+I.PORTA, cookie:'', origine:location.origin, destinazione:'empty', lunghezza:testo.length, testo:async () => testo}); return {stato:r.stato, corpo:JSON.parse(r.corpo)}; }
    if(BANCO) throw errore('assente');
    let r; try{ r = await fetch(dove, {method:'POST', body:testo, headers:{'content-type':'application/json'}, credentials:'same-origin', cache:'no-store', redirect:'error', referrerPolicy:'no-referrer'}); }catch(e){ throw errore('rete'); }
    let corpo = null; try{ corpo = await r.json(); }catch(e){ corpo = null; }
    if(!corpo || typeof corpo!=='object' || corpo.sportello!=='portiere') throw errore('assente', null, r.status);
    return {stato:r.status, corpo};
  }
  /* chiedi(contenuto) → ciò che il portiere risponde a un comando firmato; un rifiuto diventa un errore con il suo motivo */
  async function chiedi(contenuto){
    let s; try{ s = await CHIAVI.stato(); }catch(e){ throw errore('chiavi'); }
    if(!s.ci_sono) throw errore('chiavi');
    const r = await consegna(JSON.stringify(await MODULI.pacchetto.forma(contenuto, {firma:CHIAVI.firma, dispositivo:{nome:s.dispositivo, impronta:s.firma.impronta}})));
    if(r.stato!==200 || r.corpo.esito!=='fatto') throw errore(r.corpo.motivo || 'guasto', r.corpo, r.stato);
    return r.corpo;
  }
  /* la tessera di questo dispositivo: c'è soltanto se è passato dalla pagina d'ingresso di un portiere */
  const mio = MEM.base ? I.crea({deposito:MEM.base, porta:dove, origine:location.origin}) : null;
  /* solo sul banco: un dispositivo finto, con una tessera che vive in questa pagina, chiede di entrare con la parola data */
  async function fingi(parola){
    const p = diProva(); if(!p) throw errore('assente');
    const m = new Map(), finto = I.crea({deposito:{leggi:async k => m.get(k), scrivi:async (k, v) => { m.set(k, v); }, togli:async k => { m.delete(k); }}, porta:dove, origine:location.origin,
      fetch:async (u, o) => { const r = await p.ricevi({metodo:'POST', percorso:'/'+I.PORTA, cookie:'', origine:location.origin, destinazione:'empty', lunghezza:o.body.length, testo:async () => o.body}); return new Response(r.corpo, {status:r.stato}); }});
    await finto.richiedi(parola);
    return finto.codice();
  }
  return {chiedi, mio, fingi, diProva:() => !!diProva(), dove};
})();

/* ---------- Pezzi ---------- */
const ridisegnaDv = () => { if(st.foglio==='rd-dispositivi') disegnaFoglio(); };
const giornoDv = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(dloc(), {day:'numeric', month:'long', year:'numeric'}); };
const giorniA = iso => Math.ceil((Date.parse(iso) - Date.now()) / 864e5);
function erroreDv(e){
  const m = e && e.motivo, c = (e && e.corpo) || {};
  const T = {
    chiavi:() => tr('Per gestire i dispositivi servono le chiavi della Redazione: Strumenti della redazione → Chiavi.'),
    assente:() => tr('A questo indirizzo non c’è un portiere: qui l’app si apre senza chiedere l’ingresso.'),
    rete:() => tr('Il portiere non risponde: controlla la connessione e riprova.'),
    sconosciuto:() => PORT.diProva() ? tr('Il portiere di prova non conosce ancora questo dispositivo: Pubblicazione → «Consegna le chiavi allo sportello di prova».')
      : tr('Il portiere non conosce le chiavi di questo dispositivo: vanno aggiunte al file «chiavi.json» dello spazio riservato (Strumenti della redazione → Chiavi → «Prepara chiavi.json»).'),
    ruolo:() => tr('Le chiavi di questo dispositivo non possono gestire i dispositivi: lo fa soltanto chi è nell’elenco della Direzione.'),
    revocata:() => tr('La firma di questo dispositivo è revocata: il portiere non la accetta più.'),
    firma:() => tr('Il portiere ha rifiutato la firma.'),
    fermo:() => tr('Troppe firme sbagliate: il portiere non risponde a questo dispositivo fino alle {o}.',{o:oraPb(c.fino)}),
    tempo:() => tr('Il portiere ha rifiutato il comando perché l’ora non corrisponde: controlla data e ora di questo dispositivo.'),
    ripetuto:() => tr('Il portiere aveva già ricevuto questo comando: riprova.'),
    troppi:() => tr('Ci sono già {n} voci, il massimo: ritira un invito o togli un dispositivo.',{n:nf(c.massimo||0)}),
    manca:() => tr('Questa voce non c’è più: aggiorna l’elenco.'),
    stato:() => tr('Nel frattempo questa voce è cambiata: aggiorna l’elenco.'),
    configurazione:() => tr('Il portiere non lavora: gli manca una variabile o un segreto ({l}).',{l:(Array.isArray(c.manca) ? c.manca : []).map(x => String(x).slice(0, 40)).join(', ')}),
    luogo:() => tr('Il portiere non lavora perché sta girando fuori dall’Unione europea, o non sa dove gira.'),
    illeggibile:() => tr('Il portiere non riesce a leggere il suo elenco dei dispositivi e si è fermato. Non riprovare: avvisa il Responsabile infrastruttura.'),
    deposito:() => tr('Il portiere non riesce a lavorare nel suo spazio di archiviazione (risposta {n}). Se si ripete, avvisa il Responsabile infrastruttura.',{n:Number(c.codice) || '—'})
  };
  return (T[m] || (() => tr('Il portiere ha rifiutato il comando (motivo: {m}).',{m:m||'guasto'})))();
}
/* i nomi tornano leggibili con la chiave del registro; i codici di controllo si ricavano dalla tessera */
async function leggiVociDv(E){
  const voci = (E.dispositivi||[]).concat(E.inviti||[]);
  for(const x of voci){
    if(x.etichetta && DV.nomi[x.id]===undefined){ try{ DV.nomi[x.id] = String(await CHIAVI.registro.decifra(x.etichetta)).slice(0, NOME_DV_MAX); }catch(e){ DV.nomi[x.id] = null; } }
    if(x.pubblica && !DV.codici[x.id]){ try{ DV.codici[x.id] = await MODULI.ingresso.codiceDi(x.pubblica); }catch(e){ DV.codici[x.id] = ''; } }
  }
}
const nomeDv = x => x.etichetta ? (DV.nomi[x.id] ? esc(DV.nomi[x.id]) : `<i>${tr('nome non leggibile su questo dispositivo')}</i>`) : x.avvio ? tr('Primo dispositivo, entrato con il codice di primo avvio') : `<i>${tr('senza nome')}</i>`;
async function bustaNomeDv(testo){ const t = String(testo||'').trim().slice(0, NOME_DV_MAX); return t ? CHIAVI.registro.cifra(t) : null; }

/* ---------- La schermata ---------- */
function fDv(){
  const prova = PORT.diProva();
  const testa = `<div class="riga-titolo"><div><h2>${tr('Dispositivi')}</h2><p class="meta">${prova ? tr('Portiere di prova: elenco finto su questo dispositivo') : tr('Chi può aprire l’app della redazione')}</p></div>${chiudiBtn('admin')}</div>`;
  const E = DV.elenco, m = DV.modulo, inv = DV.invito;
  const stato = `${DV.errore ? `<p class="err" role="alert">${esc(DV.errore)}</p>` : ''}${DV.msg ? `<p class="meta" role="status" style="color:var(--testo)">${esc(DV.msg)}</p>` : ''}${DV.lavoro ? `<p class="caricamento">${tr('Firmo e consegno al portiere…')}</p>` : ''}`;
  const spento = DV.lavoro ? 'disabled' : '';
  const parola = !inv ? '' : `<div class="red-riquadro" role="group" aria-label="${tr('Parola d’invito')}"><b>${tr('Parola d’invito per {chi}',{chi:esc(inv.chi || tr('il nuovo dispositivo'))})}</b>
      <span class="dv-parola">${esc(inv.parola)}</span>
      <span class="meta">${tr('Dilla a voce: non scriverla in una chat e non mandarla per posta. Vale fino al {q} e una volta sola. La persona la scrive nella pagina d’ingresso; poi la sua richiesta compare qui sotto.',{q:esc(quandoPb(inv.scade))})}</span>
      <span class="meta">${tr('L’app non la conserva: chiuso questo riquadro non si può più rileggere.')}</span>
      <div class="tasti">${prova ? `<button class="tasto sec" data-az="dv-fingi" ${spento}>${tr('Fingi la richiesta (solo prova)')}</button>` : ''}<button class="tasto pri" data-az="dv-parola-via">${tr('Fatto, l’ho detta')}</button></div></div>`;
  const attese = E ? E.dispositivi.filter(x => x.stato==='attesa') : [], ammessi = E ? E.dispositivi.filter(x => x.stato==='ammesso') : [], tolti = E ? E.dispositivi.filter(x => x.stato==='tolto') : [];
  const mioId = DV.mio ? DV.mio.id : '';
  const rigaAttesa = x => `<div class="red-riquadro"><b>${nomeDv(x)}</b><span class="meta">${tr('Richiesta del {q}',{q:esc(quandoPb(x.creato))})}</span>
      <span class="dv-codice" aria-label="${tr('Codice di controllo')}">${esc(DV.codici[x.id]||'')}</span>
      <span class="meta">${tr('Dai il via libera soltanto se la persona ti legge a voce proprio questo codice. Varrà {g} giorni.',{g:nf(x.giorni||365)})}</span>
      <div class="tasti"><button class="tasto sec" data-az="dv-rifiuta" data-id="${esc(x.id)}" ${spento}>${tr('Rifiuta')}</button><button class="tasto pri" data-az="dv-ammetti" data-id="${esc(x.id)}" ${spento}>${tr('Dai il via libera')}</button></div></div>`;
  const scadenza = x => { const g = giorniA(x.scade); return g <= 0 ? `<span class="err">${tr('Scaduto il {d}',{d:esc(giornoDv(x.scade))})}</span>` : g <= 30 ? `<b>${g===1 ? tr('Scade domani') : tr('Scade tra {n} giorni, il {d}',{n:g, d:esc(giornoDv(x.scade))})}</b>` : tr('Fino al {d}',{d:esc(giornoDv(x.scade))}); };
  const rigaAmmesso = x => DV.rinomina && DV.rinomina.id===x.id
    ? `<div class="red-riquadro"><label class="etich" for="dv-nome">${tr('Di chi è, e che dispositivo è')}</label><div class="campo"><input id="dv-nome" data-dv="nome" maxlength="${NOME_DV_MAX}" value="${esc(DV.rinomina.testo)}" autocomplete="off"></div>
        <div class="tasti"><button class="tasto sec" data-az="dv-nome-via">${tr('Annulla')}</button><button class="tasto pri" data-az="dv-nome-salva" data-id="${esc(x.id)}" ${spento}>${tr('Salva il nome')}</button></div></div>`
    : `<div class="menu-r" style="cursor:default"><div><span class="t">${nomeDv(x)}${x.id===mioId ? ` · ${tr('questo dispositivo')}` : ''}</span>
      <span class="meta">${tr('Codice {c}',{c:esc(DV.codici[x.id]||'')})} · ${scadenza(x)}</span>
      <span class="dv-azioni"><button class="link" data-az="dv-nome" data-id="${esc(x.id)}">${tr('Cambia nome')}</button>
        <button class="link" data-az="dv-rinnova" data-id="${esc(x.id)}" ${spento}>${tr('Rinnova')}</button>
        <button class="link" data-az="dv-togli" data-id="${esc(x.id)}" ${spento}>${DV.conferma==='togli:'+x.id ? tr('Tocca ancora per toglierlo') : tr('Togli')}</button></span></div></div>`;
  const rigaInvito = x => `<div class="menu-r" style="cursor:default"><div><span class="t">${nomeDv(x)}</span><span class="meta">${tr('Vale fino al {q}',{q:esc(quandoPb(x.scade))})}</span></div>
      <button class="link" data-az="dv-ritira" data-id="${esc(x.id)}" ${spento}>${tr('Ritira')}</button></div>`;
  const rigaTolto = x => `<div class="menu-r" style="cursor:default"><div><span class="t">${nomeDv(x)}</span><span class="meta">${tr('Tolto il {d}',{d:esc(giornoDv(x.tolto))})}</span></div>
      <button class="link" data-az="dv-cancella" data-id="${esc(x.id)}" ${spento}>${tr('Cancella la riga')}</button></div>`;
  const segreti = DV.segreti ? `<div class="red-riquadro">${[['SEGRETO_SESSIONI', DV.segreti.sessioni], ['CODICE_PRIMO_AVVIO', DV.segreti.avvio]].map(([k, v]) => `<span class="meta">${esc(k)}</span><code class="red-id">${esc(v)}</code>
        <button class="link" style="min-height:32px" data-az="dv-copia" data-k="${esc(k)}">${DV.copiato===k ? tr('Copiato') : tr('Copia')}</button>`).join('')}
      <span class="meta">${tr('Copiali uno alla volta nei segreti dello script del portiere, sul pannello di Bunny, e in nessun altro posto. Chiudendo questa schermata spariscono.')}</span></div>` : '';
  let corpo;
  if(CH.stato && !CH.stato.ci_sono) corpo = `<p class="meta">${erroreDv({motivo:'chiavi'})}</p>`;
  else corpo = `${stato}${parola}
    ${E && attese.length ? `<p class="etich">${tr('Richieste in attesa')} · ${attese.length}</p>${attese.map(rigaAttesa).join('')}` : ''}
    ${E && !inv ? `<p class="etich">${tr('Nuovo invito')}</p>
      <div class="stack-s"><label class="etich" for="dv-chi">${tr('Di chi è, e che dispositivo è')}</label><div class="campo"><input id="dv-chi" data-dv="chi" maxlength="${NOME_DV_MAX}" value="${esc(m.chi)}" placeholder="${esc(tr('es. Redazione toscana, telefono'))}" autocomplete="off"></div>
        <span class="meta">${tr('Lo vedi soltanto tu, in questo elenco: parte cifrato.')}</span></div>
      <div class="stack-s"><label class="etich" for="dv-giorni">${tr('Il via libera vale')}</label><div class="campo"><select id="dv-giorni" data-dv="giorni">${DURATE_DV.map(([g, l]) => `<option value="${g}" ${m.giorni===g ? 'selected' : ''}>${tr(l)}</option>`).join('')}</select></div></div>
      <div class="tasti"><button class="tasto pri" data-az="dv-invita" ${spento}>${tr('Crea l’invito')}</button></div>` : ''}
    ${E && E.inviti.length ? `<p class="etich">${tr('Inviti aperti')} · ${E.inviti.length}</p><div class="menu-lista">${E.inviti.map(rigaInvito).join('')}</div>` : ''}
    ${E ? `<p class="etich">${tr('Con il via libera')} · ${ammessi.length}</p>${ammessi.length ? `<div class="menu-lista dv-lista">${ammessi.map(rigaAmmesso).join('')}</div>` : `<p class="meta">${tr('Nessun dispositivo, per ora.')}</p>`}` : ''}
    ${E && tolti.length ? `<p class="etich">${tr('Tolti')} · ${tolti.length}</p><div class="menu-lista">${tolti.map(rigaTolto).join('')}</div>
      <p class="meta">${tr('Un dispositivo tolto resta in elenco {n} giorni, poi la riga si cancella da sola.',{n:nf(MODULI.portiere ? MODULI.portiere.TOLTO_GIORNI : 90)})}</p>` : ''}
    ${E && E.fermo ? `<p class="err" role="alert">${tr('Qualcuno ha sbagliato la parola d’invito dieci volte: le richieste nuove sono ferme fino alle {o}. Chi ha già il via libera non è toccato.',{o:esc(oraPb(E.fermo))})}</p>` : ''}
    ${E ? `<div class="tasti"><button class="tasto sec" data-az="dv-aggiorna" ${spento}>${tr('Aggiorna l’elenco')}</button></div>
      <p class="meta">${tr('Togliere un dispositivo gli chiude l’app entro pochi minuti. Se aveva anche le chiavi della Redazione, revocale nella schermata «Chiavi»: sono due elenchi distinti, e solo la revoca ferma la firma.')}</p>
      <p class="meta">${tr('Il portiere non conserva la parola d’invito, non registra indirizzi di rete e non tiene un diario degli ingressi.')}</p>` : ''}`;
  /* i due segreti servono prima che il portiere esista: si possono generare anche senza le chiavi della Redazione */
  corpo += `<details class="meta" ${DV.segreti ? 'open' : ''}><summary>${tr('Per chi allaccia il portiere su Bunny')}</summary>
      <p>${tr('Lo script del portiere vuole due segreti fatti a caso: quello con cui firma i lasciapassare e, solo per far entrare il primo dispositivo, il codice di primo avvio. Qui si generano; l’app non li conserva e non li manda a nessuno.')}</p>
      <div class="tasti"><button class="tasto sec" data-az="dv-segreti">${DV.segreti ? tr('Generane altri due') : tr('Genera due segreti')}</button></div>${segreti}</details>`;
  return foglio('forte alto', testa, corpo);
}
Object.assign(FOGLI_RED, {'rd-dispositivi':fDv});

/* ---------- Che cosa fa ---------- */
async function caricaDv(){
  DV.lavoro = 'elenco'; ridisegnaDv();
  try{
    if(PORT.mio){ try{ DV.mio = await PORT.mio.tessera(); }catch(e){ DV.mio = null; } }
    const E = await PORT.chiedi({operazione:'dispositivi'});
    await leggiVociDv(E); DV.elenco = E;
  }catch(e){ DV.errore = erroreDv(e); if(e.motivo==='assente' || e.motivo==='chiavi') DV.elenco = null; }
  DV.lavoro = ''; ridisegnaDv();
}
/* un comando firmato e poi l'elenco aggiornato; fatto(r) dice che cosa scrivere a chi guarda */
async function comandoDv(contenuto, fatto){
  if(DV.lavoro) return;
  DV.lavoro = contenuto.operazione; DV.errore = ''; DV.msg = ''; DV.conferma = ''; ridisegnaDv();
  try{ const r = await PORT.chiedi(contenuto); if(fatto) await fatto(r); }
  catch(e){ DV.errore = erroreDv(e); }
  DV.lavoro = '';
  return caricaDv();
}
async function invitaDv(){
  if(DV.lavoro) return;
  const chi = DV.modulo.chi.trim(), giorni = DV.modulo.giorni;
  if(!chi){ DV.errore = tr('Scrivi di chi è il dispositivo: ti servirà per riconoscere la richiesta.'); ridisegnaDv(); return; }
  const I = MODULI.ingresso, parola = I.nuovoInvito(MODULI.paroleNascosti), sale = I.casuale(16);
  return comandoDv({operazione:'invita', sale, impronta:await I.improntaInvito(sale, parola), giorni, etichetta:await bustaNomeDv(chi)}, r => {
    DV.invito = {parola, chi, scade:r.invito.scade}; DV.modulo.chi = '';
    registra('dispositivo-invita', {});
  });
}
function ammettiDv(id){
  return comandoDv({operazione:'ammetti', dispositivo:id}, r => { registra('dispositivo-ammetti', {x:DV.codici[id]||''}); DV.msg = tr('Via libera dato fino al {d}. La pagina d’ingresso di quel dispositivo apre l’app da sola.',{d:giornoDv(r.dispositivo.scade)}); });
}
function rinnovaDv(id){
  const x = DV.elenco && DV.elenco.dispositivi.find(d => d.id===id); if(!x) return;
  return comandoDv({operazione:'rinnova', dispositivo:id, giorni:x.giorni||365}, r => { registra('dispositivo-rinnova', {x:DV.codici[id]||''}); DV.msg = tr('Rinnovato: vale fino al {d}.',{d:giornoDv(r.dispositivo.scade)}); });
}
function togliDv(id){
  if(DV.conferma!=='togli:'+id){ DV.conferma = 'togli:'+id; ridisegnaDv(); return; }
  return comandoDv({operazione:'escludi', dispositivo:id}, () => { registra('dispositivo-togli', {x:DV.codici[id]||''}); DV.msg = tr('Tolto: quel dispositivo non riceve più l’app, e alla prossima apertura l’app gli si chiude.'); });
}
async function salvaNomeDv(id){
  const testo = DV.rinomina ? DV.rinomina.testo : '';
  return comandoDv({operazione:'nomina', dispositivo:id, etichetta:await bustaNomeDv(testo)}, () => { delete DV.nomi[id]; DV.rinomina = null; });
}
async function fingiDv(){
  if(DV.lavoro || !DV.invito) return;
  DV.lavoro = 'fingi'; DV.errore = ''; ridisegnaDv();
  try{ const c = await PORT.fingi(DV.invito.parola); DV.invito = null; DV.msg = tr('Un dispositivo finto ha chiesto di entrare: il suo codice di controllo è {c}.',{c}); }
  catch(e){ DV.errore = erroreDv(e); }
  DV.lavoro = '';
  return caricaDv();
}
function segretiDv(){
  /* lettere e cifre senza quelle che si confondono (I, O, l, 0, 1); ogni carattere ugualmente probabile: si scartano i
     byte oltre l'ultimo multiplo intero della lunghezza dell'alfabeto */
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', lim = 256 - 256 % A.length;
  const caso = n => Array.from(crypto.getRandomValues(new Uint8Array(n * 2))).filter(b => b < lim).slice(0, n).map(b => A[b % A.length]).join('');
  const lungo = n => { let s = ''; while(s.length < n) s += caso(n); return s.slice(0, n); };
  DV.segreti = {sessioni:lungo(48), avvio:lungo(32)}; DV.copiato = ''; ridisegnaDv();
}

/* ---------- Le interazioni ---------- */
function azioneDv(az, t){
  const id = t && t.dataset ? t.dataset.id : '';
  switch(az){
    case 'dispositivi': Object.assign(DV, {errore:'', msg:'', conferma:'', invito:null, rinomina:null, segreti:null, copiato:''}); apri('rd-dispositivi'); if(!CH.stato || CH.stato.ci_sono) caricaDv(); return true;
    case 'dv-aggiorna': DV.msg = ''; DV.errore = ''; caricaDv(); return true;
    case 'dv-invita': invitaDv(); return true;
    case 'dv-parola-via': DV.invito = null; ridisegnaDv(); caricaDv(); return true;
    case 'dv-fingi': fingiDv(); return true;
    case 'dv-ammetti': ammettiDv(id); return true;
    case 'dv-rifiuta': comandoDv({operazione:'escludi', dispositivo:id}, () => { DV.msg = tr('Richiesta rifiutata: per riprovare serve un nuovo invito.'); }); return true;
    case 'dv-ritira': comandoDv({operazione:'ritira', invito:id}, () => { DV.msg = tr('Invito ritirato: quella parola non vale più.'); }); return true;
    case 'dv-rinnova': rinnovaDv(id); return true;
    case 'dv-togli': togliDv(id); return true;
    case 'dv-cancella': comandoDv({operazione:'escludi', dispositivo:id}); return true;
    case 'dv-nome': { const x = DV.elenco && DV.elenco.dispositivi.find(d => d.id===id); DV.rinomina = {id, testo:(x && DV.nomi[id]) || ''}; ridisegnaDv(); return true; }
    case 'dv-nome-via': DV.rinomina = null; ridisegnaDv(); return true;
    case 'dv-nome-salva': salvaNomeDv(id); return true;
    case 'dv-segreti': segretiDv(); return true;
    case 'dv-copia': { const k = t.dataset.k, v = DV.segreti && (k==='SEGRETO_SESSIONI' ? DV.segreti.sessioni : DV.segreti.avvio); if(v) copiaTesto(v).then(ok => { DV.copiato = ok ? k : ''; ridisegnaDv(); }); return true; }
    case 'ingresso-riprova': controllaIngresso(true); return true;
    case 'ingresso-rinnova': rinnovaMeDv(); return true;
    case 'ingresso-porta': vaiAllaPorta(); return true;
  }
  return false;
}
function inputDv(el){
  const c = el.dataset.dv; if(!c) return false;
  if(c==='giorni') DV.modulo.giorni = Number(el.value) || 365;
  else if(c==='nome'){ if(DV.rinomina) DV.rinomina.testo = el.value; }
  else DV.modulo[c] = el.value;
  return true;
}

/* ======================= L'ingresso di questo dispositivo =======================
   IG.stato: '' (non si sa, o il portiere non c'è), «dentro», oppure il motivo per cui il portiere non fa entrare:
   «scaduto», «tolto», «sconosciuto», «attesa». Con uno di questi quattro l'app si ferma dietro un riquadro che copre
   tutto: il resto della pagina non si può usare finché il riquadro c'è. */
const IG = {stato:'', scade:'', scaduto:'', ultimo:0, lavoro:false, errore:''};
const INGRESSO_OGNI = 36e5;      // con l'app aperta, il via libera si ricontrolla dopo un'ora
const INGRESSO_AVVISA = 30;      // giorni prima della scadenza da cui l'app lo ricorda
function chiudiBlocco(){
  const b = document.getElementById('blocco-ingresso'); if(!b) return;
  b.remove(); $('app').inert = false;
}
/* Il riquadro si costruisce pezzo per pezzo, con soli testi: nessun codice scritto nella pagina. */
function mostraBlocco(){
  chiudiBlocco();
  const fermo = ['scaduto', 'tolto', 'sconosciuto', 'attesa'].includes(IG.stato); if(!fermo) return;
  const b = document.createElement('div'); b.id = 'blocco-ingresso'; b.className = 'blocco-ingresso'; b.setAttribute('role', 'alertdialog'); b.setAttribute('aria-modal', 'true'); b.setAttribute('aria-labelledby', 'blocco-titolo');
  const scatola = document.createElement('div'); scatola.className = 'blocco-scatola';
  const metti = (tag, testo, classe) => { const x = document.createElement(tag); x.textContent = testo; if(classe) x.className = classe; scatola.appendChild(x); return x; };
  const tasto = (testo, az, classe) => { const x = metti('button', testo, 'tasto pieno '+classe); x.type = 'button'; x.dataset.az = az; x.disabled = IG.lavoro; return x; };
  const T = {
    scaduto:[tr('Il via libera di questo dispositivo è scaduto'), IG.scaduto ? tr('È scaduto il {d}. Chiedi a chi gestisce i dispositivi di rinnovarlo, poi tocca «Riprova». I dati su questo dispositivo non sono toccati.',{d:giornoDv(IG.scaduto)}) : tr('Chiedi a chi gestisce i dispositivi di rinnovarlo, poi tocca «Riprova». I dati su questo dispositivo non sono toccati.')],
    tolto:[tr('Questo dispositivo non ha più il via libera'), tr('Chi gestisce i dispositivi lo ha tolto dall’elenco. Per rientrare serve una nuova parola d’invito, dalla pagina d’ingresso.')],
    sconosciuto:[tr('Il portiere non conosce questo dispositivo'), tr('Il suo via libera non c’è più nell’elenco. Per rientrare serve una nuova parola d’invito, dalla pagina d’ingresso.')],
    attesa:[tr('Questo dispositivo aspetta il via libera'), tr('La richiesta è partita, ma chi gestisce i dispositivi non ha ancora risposto. Quando lo fa, tocca «Riprova».')]
  }[IG.stato];
  metti('h2', T[0]).id = 'blocco-titolo'; metti('p', T[1]);
  if(IG.errore) metti('p', IG.errore, 'err').setAttribute('role', 'alert');
  const primo = tasto(tr('Riprova'), 'ingresso-riprova', 'pri');
  if(IG.stato==='scaduto' && CH.stato && CH.stato.ci_sono) tasto(tr('Rinnova questo dispositivo'), 'ingresso-rinnova', 'sec');
  if(IG.stato!=='scaduto') tasto(tr('Vai alla pagina d’ingresso'), 'ingresso-porta', 'sec');
  b.appendChild(scatola); document.body.appendChild(b);
  b.addEventListener('click', ev => { const t = ev.target.closest && ev.target.closest('[data-az]'); if(t && !t.disabled) azioneDv(t.dataset.az, t); });
  /* il tasto di tabulazione resta dentro il riquadro */
  b.addEventListener('keydown', ev => { if(ev.key!=='Tab') return; const l = [...b.querySelectorAll('button:not([disabled])')]; if(!l.length) return;
    const i = l.indexOf(document.activeElement); ev.preventDefault(); l[(i + (ev.shiftKey ? l.length - 1 : 1) + l.length) % l.length].focus(); });
  $('app').inert = true;
  try{ primo.focus(); }catch(e){}
}
/* controllaIngresso(forza): chiede al portiere, con la tessera, se questo dispositivo ha ancora il via libera. */
async function controllaIngresso(forza){
  if(BANCO || !PORT.mio || IG.lavoro) return;
  if(!forza && Date.now() - IG.ultimo < INGRESSO_OGNI) return;
  let t = null; try{ t = await PORT.mio.tessera(); }catch(e){ return; }
  if(!t) return;   /* questa copia dell'app non sta dietro un portiere */
  IG.lavoro = true; IG.errore = ''; if(document.getElementById('blocco-ingresso')) mostraBlocco();
  let prima = IG.stato;
  try{
    const r = await PORT.mio.entra();
    IG.ultimo = Date.now();
    if(r.esito==='dentro'){ IG.stato = 'dentro'; IG.scade = r.scade || ''; }
    else IG.stato = r.esito==='attesa' ? 'attesa' : 'sconosciuto';
  }catch(e){
    if(['scaduto', 'tolto', 'sconosciuto'].includes(e.motivo)){ IG.stato = e.motivo; IG.scaduto = (e.corpo && e.corpo.scaduto) || ''; IG.ultimo = Date.now(); }
    /* senza rete, senza portiere o con il portiere guasto l'app continua: resta ciò che si sapeva */
    else if(document.getElementById('blocco-ingresso')) IG.errore = e.motivo==='rete' ? tr('Il portiere non risponde: controlla la connessione e riprova.') : erroreDv(e);
  }
  IG.lavoro = false;
  mostraBlocco();
  if(IG.stato==='dentro' && prima!=='dentro') dopoIngresso();
  if(st.foglio==='admin') disegnaFoglio();
}
/* rientrati: il service worker riprova a cercare la versione nuova, e gli avvisi si rileggono (prima il portiere li negava) */
function dopoIngresso(){
  try{ if(registrazione) registrazione.update().catch(() => {}); }catch(e){}
  if(!NOVITA.file) cercaNovita();
}
/* un dispositivo con le chiavi della Redazione può rinnovare sé stesso, se il portiere glielo lascia fare */
async function rinnovaMeDv(){
  if(IG.lavoro || !PORT.mio) return;
  IG.lavoro = true; IG.errore = ''; mostraBlocco();
  try{ const t = await PORT.mio.tessera(); await PORT.chiedi({operazione:'rinnova', dispositivo:t.id, giorni:365}); registra('dispositivo-rinnova', {}); IG.lavoro = false; return controllaIngresso(true); }
  catch(e){ IG.errore = e.motivo==='ruolo' || e.motivo==='sconosciuto' ? tr('Questo dispositivo non può rinnovarsi da solo: chiedi a chi gestisce i dispositivi.') : erroreDv(e); }
  IG.lavoro = false; mostraBlocco();
}
/* verso la pagina d'ingresso: prima si toglie la copia dell'app da questo dispositivo, che senza via libera non serve */
async function vaiAllaPorta(){
  try{ const r = await navigator.serviceWorker.getRegistration(); if(r) await r.unregister(); }catch(e){}
  try{
    const c = MEM.file ? await MEM.file.open('dl_app') : null, base = new URL('./', location.href).href;
    if(c) for(const k of await c.keys()) if(k.url.startsWith(base)) await c.delete(k);
  }catch(e){}
  location.href = new URL('ingresso/', new URL('./', location.href)).href;
}
/* All'avvio (app6.js): prima si controlla l'ingresso, poi parte il resto che ha bisogno della rete (avvisi, copia
   dell'app); se il portiere tarda più di quattro secondi il resto parte lo stesso. */
function ingressoPoi(poi){
  let partito = false; const vai = () => { if(!partito){ partito = true; poi(); } };
  /* il segno lasciato nell'indirizzo dalla pagina d'ingresso non serve più */
  if(location.hash==='#ingresso'){ try{ history.replaceState(null, '', location.pathname + location.search); }catch(e){} }
  controllaIngresso(true).then(vai, vai); setTimeout(vai, 4000);
  document.addEventListener('visibilitychange', () => { if(document.visibilityState==='visible') controllaIngresso(false); });
}
/* la riga in «Strumenti della redazione» e il promemoria quando la scadenza è vicina */
function statoIngressoDv(){
  if(IG.stato!=='dentro' || !IG.scade) return tr('Inviti, via libera, rinnovi');
  return tr('Questo dispositivo: via libera fino al {d}',{d:esc(giornoDv(IG.scade))});
}
function promemoriaIngresso(){
  if(IG.stato!=='dentro' || !IG.scade) return '';
  const g = giorniA(IG.scade); if(g > INGRESSO_AVVISA) return '';
  return `<div class="red-riquadro" role="note"><b>${tr('Via libera in scadenza')}</b><span class="meta">${esc(g <= 1 ? tr('Il via libera di questo dispositivo scade domani.') : tr('Il via libera di questo dispositivo scade tra {n} giorni, il {d}.',{n:g, d:giornoDv(IG.scade)}))}
    <button class="link" style="min-height:32px" data-az="dispositivi">${tr('Apri')}</button></span></div>`;
}
