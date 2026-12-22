
/* ======================= Interazioni ======================= */
$('app').addEventListener('click', ev => {
  const t = ev.target.closest('button,[data-az]');
  if(!t || t.disabled) return;
  if(t.tagName==='A') return;
  if(t.closest('.sez-temi') && clickTemi(t)) return;
  if(t.closest('.sez-agora,.sez-progetti,.sez-proposta')) return;
  /*@red*/if(clickRed(t)) return;   /* strumenti della Redazione (sorgenti/redazione/) *//*@fine*/
  const d = t.dataset;
  if(d.tema){ apriTemi(['t:'+d.tema]); return; }
  if(d.regione){ const [lng, lat] = d.regione.split(',').map(Number); if(map && isFinite(lng) && isFinite(lat)) map.flyTo({center:[lng, lat], zoom:12, duration:800}); return; }
  if(d.sez){ vaiSezione(d.sez, true); return; }
  if(d.ev){ if(st.foglio==='calendario' && !modoGiornata()) st.foglio = null; selezionaEv(d.ev); return; }
  if(d.gruppo){ st.sel = null; apri('gruppo', {gruppo:d.gruppo.split(',')}); const e = byId(st.gruppo[0]); if(e) requestAnimationFrame(() => inquadra(e.lat, e.lng)); return; }
  if(d.tempo){ st.tempo = d.tempo; if(['scheda','gruppo'].includes(st.foglio)){ st.foglio = null; st.sel = null; } tutto(); disegnaFoglio(); return; }
  if(d.tipo){ st.tipi[d.tipo] = !st.tipi[d.tipo]; tutto(); return; }
  if(d.prezzo){ st.prezzo = d.prezzo; tutto(); return; }
  if(d.strato){ st.strati.has(d.strato) ? st.strati.delete(d.strato) : st.strati.add(d.strato); st.preset = -1; salvaStrati(); tutto(); return; }
  if(d.espandi){ st.aperto = st.aperto===d.espandi ? null : d.espandi; disegnaFoglio(); return; }
  if(d.sub){ st.subOff.has(d.sub) ? st.subOff.delete(d.sub) : st.subOff.add(d.sub); salvaStrati(); tutto(); return; }
  if(d.preset){ const i = +d.preset; st.preset = i; applicaIstantanea(strategiaPreset(i)); salvaStrati(); tutto(); return; }
  if(d.salva){ if(inCal(d.salva)) delete calEvents[d.salva]; else calEvents[d.salva] = true; saveCal(); tutto(); if(st.foglio==='scheda') disegnaFoglio(); return; }
  if(d.si!=null){ const i = +d.si;
    if(sugg.dove==='cerca') return scegliLuogo(i);
    /* pre: «f» per il modulo Off-Grid; nell'app della redazione anche «a» per il modulo degli eventi */
    const pre = /*@red*/sugg.dove==='a' ? 'a' : /*@fine*/'f', r = sugg.lista[i], f = /*@red*/pre==='a' ? st.aform : /*@fine*/st.form; if(!r || !f) return;
    f.indirizzo = testoRisultato(r); f.addrFull = f.indirizzo; f.precision = r.precision||'exact'; f.hn = r.hn||''; f.pos = {lat:r.lat, lng:r.lng}; if(f.err) f.err.indirizzo = 0;
    const inp = $(pre+'-indirizzo'); if(inp) inp.value = f.indirizzo;
    const box = $(pre+'-sugg'); if(box) box.innerHTML = ''; sugg.lista = [];
    const pb = $(pre+'-punto'); if(pb) pb.innerHTML = boxPunto(f);
    return; }
  if(d.copiaIndirizzo){ copiaIndirizzo(d.copiaIndirizzo); return; }
  if(d.giorno){ if(!st.da || st.a){ st.da = d.giorno; st.a = null; } else if(d.giorno < st.da){ st.da = d.giorno; } else { st.a = d.giorno; } disegnaFoglio(); return; }
  if(d.vista){ st.cal.vista = d.vista; disegnaFoglio(); disegnaPins(); posizioni(); if(modoGiornata()) requestAnimationFrame(() => inquadraTutti(giornata(st.cal.giorno).vive)); return; }
  if(d.giornoCal){ st.cal.giorno = d.giornoCal; st.cal.vista = 'giornata'; const g = dIso(d.giornoCal); st.cal.y = g.getFullYear(); st.cal.m = g.getMonth(); disegnaFoglio(); disegnaPins(); posizioni(); requestAnimationFrame(() => inquadraTutti(giornata(st.cal.giorno).vive)); return; }
  if(d.mese){ const [y,m] = d.mese.split('-').map(Number); st.cal.y = y; st.cal.m = m; disegnaFoglio(); return; }
  if(d.mezzo){ st.cal.mezzo = d.mezzo; MEM.scrivi('dl_mezzo', d.mezzo); disegnaFoglio(); disegnaPins(); return; }
  if(d.giornata){ apriCalendario('giornata', d.giornata); return; }
  if(d.aggiungi){ const [g,o] = d.aggiungi.split('|'); apriForm(null, o ? {giorno:g, inizio:o, fine:autoFine(o)} : {giorno:g}); return; }
  if(d.pdf){ st.pdf.tolti.has(d.pdf) ? st.pdf.tolti.delete(d.pdf) : st.pdf.tolti.add(d.pdf); disegnaFoglio(); return; }
  if(d.modifica){ const r = rawById(d.modifica); if(r) apriForm(r); return; }
  if(d.elimina){ st.conferma = {id:d.elimina}; st.foglio = 'conferma'; disegnaFoglio(); return; }
  if(d.eliminaOk){ elimina(st.conferma.id, d.eliminaOk); return; }
  if(d.salvaForm){ salvaForm(d.salvaForm); return; }
  if(d.fgiorno){ st.form.giorno = d.fgiorno; if(st.form.fino < d.fgiorno) st.form.fino = piuMesi(d.fgiorno,3); disegnaFoglio(); return; }
  if(d.togliLink!=null){ st.form.links.splice(+d.togliLink,1); if(!st.form.links.length) st.form.links = ['']; disegnaFoglio(); return; }
  if(d.legale){ apriLegale(d.legale); return; }
  if(d.temaSet){ applicaTema(d.temaSet); disegnaFoglio(); return; }
  if(d.lingua){ applicaLingua(d.lingua); return; }
  if(d.citta){ applicaCitta(d.citta, true); chiudi(); return; }
  switch(d.az){
    case 'strati': st.sel = null; apri('strati'); break;
    case 'elenco': st.sel = null; apri('elenco'); break;
    case 'copia-punto': copiaPunto(); break;
    case 'cerca': st.sel = null; sugg.lista = []; apri('cerca'); break;
    case 'date': if(!st.da){ st.da = oggi(); st.a = null; } apri('date'); break;
    case 'mostra-date': if(st.da){ st.tempo = 'date'; chiudi(); tutto(); } break;
    case 'chiudi': chiudi(); break;
    case 'salvati': st.salvatiSolo = !st.salvatiSolo; tutto(); break;
    case 'tutti-strati': st.strati = new Set(LAYERS.map(s => s.id)); st.subOff.clear(); st.preset = 0; salvaStrati(); tutto(); break;
    case 'nessuno-strato': st.strati.clear(); st.preset = -1; salvaStrati(); tutto(); break;
    case 'finiti': st.finiti = !st.finiti; tutto(); break;
    case 'vuoti': st.vuoti = !st.vuoti; tutto(); break;
    case 'nascosti-on': st.nascostiOn = !st.nascostiOn; tutto(); break;
    case 'salva-preset': { const i = st.preset>=0 ? st.preset : 0; presets[i] = istantanea(); st.preset = i; salvaPresets(); tutto(); break; }
    case 'leggi': st.descAperta = !st.descAperta; disegnaFoglio(); break;
    case 'posizione':
      if(!navigator.geolocation){ avviso(tr('Posizione non disponibile su questo dispositivo.'), null, true); break; }
      $('btnGps').setAttribute('aria-busy','true');
      navigator.geolocation.getCurrentPosition(p => { $('btnGps').removeAttribute('aria-busy'); st.tuQui = {lat:p.coords.latitude, lng:p.coords.longitude}; disegnaPins(); if(map) map.flyTo({center:[st.tuQui.lng, st.tuQui.lat], zoom:Math.max(map.getZoom(),16), padding:{top:0,bottom:0,left:0,right:0}, duration:800}); },
        () => { $('btnGps').removeAttribute('aria-busy'); avviso(tr('Non riesco a trovare la tua posizione. Controlla i permessi del browser.'), null, true); }, {enableHighAccuracy:true, timeout:12000, maximumAge:60000});
      break;
    case 'pieno': st.pieno = !st.pieno; $('app').classList.toggle('pieno', st.pieno); disegnaChips(); posizioni(); if(map) requestAnimationFrame(() => map.resize()); break;
    case 'togli-lente': st.lente = null; tutto(); break;
    case 'zoom-piu': if(map) map.zoomIn({duration:250}); break;
    case 'zoom-meno': if(map) map.zoomOut({duration:250}); break;
    case 'home': vaiSezione('mappa'); st.foglio = null; st.sel = null; st.cercaQui = null; disegnaFoglio(); tutto(); vaiCitta(true); break;
    case 'nuovo': apriForm(null); break;
    case 'scegli-mappa': iniziaPosa('form'); break;
    case 'posa-annulla': finePosa(false); break;
    case 'posa-ok': finePosa(true); break;
    case 'aiuto': st.form.aiuto = !st.form.aiuto; disegnaFoglio(); break;
    case 'aggiungi-link': if(st.form.links.length<5){ st.form.links.push(''); disegnaFoglio(); const ins = document.querySelectorAll('[data-link]'); if(ins.length) ins[ins.length-1].focus(); } break;
    case 'annulla-conferma': { const id = st.conferma.id; st.conferma = null; selezionaEv(id); break; }
    case 'calendario': apriCalendario(); break;
    case 'pdf': st.pdf = {giornata: st.cal.vista==='giornata' ? st.cal.giorno : null, tolti:new Set()}; apri('pdf'); preparaPdf().catch(() => {}); break;
    case 'espandi-foglio': if(Date.now() - presa.quando > 400) espandiFoglio(); break;
    case 'chips-avanti': { const c = $('chips'), dir = lang==='ar' ? -1 : 1; c.scrollBy({left:dir*c.clientWidth*0.7, behavior:'smooth'}); break; }
    case 'indietro-cal': st.pdf = null; apriCalendario(); break;
    case 'scarica-pdf': condividiPdf(); break;
    case 'stampa-pdf': stampaPdf(); break;
    case 'sblocca': { if(st.sblocco==='lavoro') break;
      const testo = $('pw') ? $('pw').value : ''; st.sblocco = 'lavoro'; mostraSblocco();
      sbloccaNascosto(testo).then(r => {
        if(r.esito!=='fatto'){ st.sblocco = r.esito; mostraSblocco(); return; }
        st.sblocco = null; st.nascostiOn = true; selezionaEv(r.id);
      }, () => { st.sblocco = 'manca'; mostraSblocco(); }); break; }
    case 'togli-nascosto': if(st.togliNasc===d.id){ st.togliNasc = null; togliNascosto(d.id); }
      else { st.togliNasc = d.id; disegnaFoglio(); } break;
    case 'segnala': apriSegnala(d.id); break;
    case 'segnala-invia': inviaSegnalazione(); break;
    case 'citta': apri('citta'); break;
    case 'impostazioni': st.sel = null; /*@red*/st.msgAdmin = null; /*@fine*/AGG.avviso = ''; apri('impostazioni'); break;
    case 'aggiorna-ora': aggiornaOra(); break;
    case 'indietro-impostazioni': apri('impostazioni'); break;
    case 'indietro-legale': indietroLegale(); break;
    case 'semplice': st.semplice = !st.semplice; MEM.scrivi('dl_semplice', st.semplice ? '1' : '0'); $('app').classList.toggle('semplice', st.semplice); disegnaFoglio(); tutto(); break;
    case 'guida': chiudi(); vaiSezione('mappa'); st.guida = 0; disegnaGuida(); posizioni(); break;
    case 'guida-avanti': st.guida++; disegnaGuida(); break;
    case 'guida-salta': st.guida = null; disegnaGuida(); MEM.scrivi('dl_guida','1'); posizioni(); mostraNovita(); break;
    case 'senza-rete': apri('senzarete'); break;
    case 'installa': if(invitoInstalla){ const inv = invitoInstalla; invitoInstalla = null; try{ inv.prompt(); }catch(e){} disegnaFoglio(); } break;
    case 'novita-ok': novitaVista(false); break;
    case 'novita-leggi': novitaVista(true); break;
    case 'aiuto-og': apriForm(null, {aiuto:true}); break;
    /*@red*/default: azioneRed(d.az, t);/*@fine*/
  }
});
/* il trattino si trascina: il pannello segue il dito */
$('app').addEventListener('pointerdown', presaGiu);
window.addEventListener('pointermove', presaMuovi, {passive:true});
window.addEventListener('pointerup', presaSu);
window.addEventListener('pointercancel', presaSu);
/* tempi: un ovale o si vede tutto o non si vede (Lorenzo, 4 ottobre). Si aggancia all'inizio e sfuma quello tagliato */
let chipsRaf = 0;
function bordiChips(){
  chipsRaf = 0; const c = $('chips'), av = $('chipsAvanti'); if(!c) return;
  const rtl = lang==='ar', resto = c.scrollWidth - Math.abs(c.scrollLeft) - c.clientWidth > 2;
  if(av) av.hidden = !resto;
  const r = c.getBoundingClientRect(); let sx = r.left, dx = r.right;
  /* la freccina occupa il suo posto: un ovale sotto di lei conta come tagliato */
  if(resto && av){ const a = av.getBoundingClientRect(); if(rtl) sx = a.right + 4; else dx = a.left - 4; }
  [...c.children].forEach(x => { const q = x.getBoundingClientRect(); x.classList.toggle('fuori', q.left < sx - 1 || q.right > dx + 1); });
}
$('chips').addEventListener('scroll', () => { if(!chipsRaf) chipsRaf = requestAnimationFrame(bordiChips); }, {passive:true});
window.addEventListener('resize', () => { if(!chipsRaf) chipsRaf = requestAnimationFrame(bordiChips); });
/* campi: aggiornano lo stato senza ridisegnare il foglio (il cursore resta dov'è) */
$('foglio-slot').addEventListener('input', ev => {
  const el = ev.target;
  if(el.id==='tz-q'){ TM.q = el.value; const d = $('tz-lente'); if(d) d.innerHTML = lenteDentro(); return; }
  if(el.id==='q'){ st.q = el.value; $('risultati').innerHTML = risultatiEventi(); chiediSuggerimenti(el.value, 'cerca', 'risultati-luoghi'); return; }
  /* il modulo «Segnala» (T-050): il messaggio di posta si tiene sempre al passo con ciò che si scrive */
  if(el.dataset.segn && st.segn){ st.segn[el.dataset.segn] = el.value; const a = $('s-posta'); if(a) a.href = mailtoSegn(st.segn); return; }
  /*@red*/if(inputRed(el)) return;/*@fine*/
  if(!st.form) return;
  if(el.dataset.link!=null){ st.form.links[+el.dataset.link] = el.value; return; }
  const c = el.dataset.campo; if(!c) return;
  st.form[c] = el.value;
  if(c==='indirizzo'){ st.form.pos = null; st.form.precision = ''; st.form.addrFull = ''; $('f-punto').innerHTML = ''; chiediSuggerimenti(el.value, 'f', 'f-sugg'); }
  if(c==='fine') st.form.fineToccata = true;
  if(c==='inizio' && !st.form.fineToccata && el.value){ st.form.fine = autoFine(el.value); const fi = $('f-fine'); if(fi) fi.value = st.form.fine; }
  if(c==='inizio' || c==='fine'){ $('f-fine-nota').innerHTML = notaFine(st.form); }
  if(c==='titolo' && st.form.err.titolo && el.value.trim()){ st.form.err.titolo = 0; el.parentNode.classList.remove('errore'); }
});
$('foglio-slot').addEventListener('change', ev => {
  const el = ev.target;
  /* «Segnala»: motivo, «Di chi è il nome?» e buona fede ridisegnano il modulo; il fuoco torna sulla scelta fatta */
  if(el.dataset.segnScelta && st.segn){
    const s = st.segn, k = el.dataset.segnScelta;
    if(k==='buona') s.buona = el.checked;
    else { s[k] = el.value; if(k==='motivo' && el.value!=='nome') s.chi = ''; if(s.err) s.err[k] = 0; }
    disegnaFoglio();
    const x = document.querySelector(k==='buona' ? '#foglio-slot [data-segn-scelta="buona"]' : `#foglio-slot [data-segn-scelta="${k}"][value="${el.value}"]`); if(x) x.focus();
    return;
  }
  /*@red*/if(cambioRed(el)) return;/*@fine*/
  if(!st.form) return;
  const c = el.dataset.campo;
  if(c==='rep' || c==='giorno' || c==='fino'){ st.form[c] = el.value; if(c==='giorno' && el.value && (!st.form.fino || st.form.fino < el.value)) st.form.fino = piuMesi(el.value,3); disegnaFoglio(); }
});
/* «Prepara il messaggio di posta» è un collegamento vero (mailto): se il modulo non è completo non si apre; se lo è,
   parte il messaggio aggiornato e il modulo dice che cosa succede, senza tenere nulla di ciò che si è scritto */
$('foglio-slot').addEventListener('click', ev => {
  const a = ev.target.closest && ev.target.closest('[data-segn-posta]'); if(!a || !st.segn) return;
  const s = st.segn; s.err = erroriSegn(s, true);
  if(Object.keys(s.err).length){ ev.preventDefault(); disegnaFoglio(); fuocoErrore(); return; }
  a.href = mailtoSegn(s);
  setTimeout(() => { if(st.segn===s){ st.segn = {id:s.id, titolo:s.titolo, fase:'posta', err:{}}; if(st.foglio==='segnala') disegnaFoglio(); } }, 0);
});
$('foglio-slot').addEventListener('keydown', ev => {
  if(ev.key!=='Enter') return;
  if(ev.target.id==='tz-nome'){ ev.preventDefault(); const b = document.querySelector('[data-tz="salva-ok"]'); if(b) b.click(); return; }
  if(ev.target.id==='pw'){ ev.preventDefault(); document.querySelector('[data-az="sblocca"]').click(); }
  else if(ev.target.id==='q'){ ev.preventDefault(); clearTimeout(sugg.t); cercaInvio(); }
  else if(ev.target.id==='f-indirizzo'/*@red*/ || ev.target.id==='a-indirizzo'/*@fine*/){ ev.preventDefault(); const b = document.querySelector('#'+ev.target.id.charAt(0)+'-sugg [data-si]'); if(b) b.click(); }
});
/* Esc chiude ciò che sta davanti come la sua croce (T-057): la guida, la scelta del punto, il foglio (con il suo ritorno,
   per esempio dalle note legali al foglio di partenza). Tab resta dentro la guida o il foglio aperto (trattieniFuoco). */
const FOCALIZZABILI = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
function trattieniFuoco(ev){
  const box = st.guida!=null ? document.querySelector('#guida-slot .guida') : (st.foglio && !st.posa ? document.querySelector('#foglio-slot .foglio') : null);
  if(!box) return;
  const el = [...box.querySelectorAll(FOCALIZZABILI)].filter(x => x.offsetParent || x.getClientRects().length);
  if(!el.length){ ev.preventDefault(); box.setAttribute('tabindex','-1'); box.focus(); return; }
  const primo = el[0], ultimo = el[el.length-1], att = document.activeElement;
  if(!box.contains(att)){ ev.preventDefault(); (ev.shiftKey ? ultimo : primo).focus(); return; }
  if(ev.shiftKey && (att===primo || att===box || !el.includes(att) && att.compareDocumentPosition(primo) & Node.DOCUMENT_POSITION_FOLLOWING)){ ev.preventDefault(); ultimo.focus(); }
  else if(!ev.shiftKey && att===ultimo){ ev.preventDefault(); primo.focus(); }
}
document.addEventListener('keydown', ev => {
  if(ev.key==='Tab'){ trattieniFuoco(ev); return; }
  if(ev.key!=='Escape') return;
  if(st.pieno && !st.foglio){ $('btnPieno').click(); return; }
  if(st.guida!=null){ st.guida = null; disegnaGuida(); return; }
  if(st.posa){ finePosa(false); return; }
  if(st.foglio){ const x = document.querySelector('#foglio-slot .foglio .testa-f .chiudi'); if(x) x.click(); else chiudi(); }
});
window.addEventListener('resize', () => { if(map) map.resize(); });

/* ======================= La copia dell'app per l'uso senza rete (T-029) =======================
   Il service worker (sorgenti/sw.js) conserva la copia dell'app e la consegna anche senza rete. Prima di avviarlo si legge
   il piccolo file d'emergenza: se dice di scartare questa versione, il service worker non parte e quello che c'è si toglie.
   Il service worker si avvia solo dopo aver letto davvero il file: se la lettura non riesce (senza rete, o perché la pagina
   si sta ricaricando proprio per l'interruttore d'emergenza) non si fa nulla, e quello che c'era resta com'è. */
/* Una versione nuova si prepara in silenzio e aspetta. Entra in uso quando l'app viene chiusa e riaperta; oppure prima, se
   c'è un momento in cui non disturba: l'app non è in vista da qualche secondo e la persona non ha nulla di aperto (un
   foglio, un modulo, la guida). Allora la pagina dice alla versione nuova di entrare in uso e si ricarica. Mentre la
   persona usa l'app non cambia nulla. */
let registrazione = null, paginaInUscita = false;
/* Una pagina che si sta chiudendo o che sta andando altrove diventa «non in vista» per un attimo: non è il momento di
   ricaricarla. Per questo si aspetta qualche secondo e si ricontrolla: se la pagina se n'è andata, non succede nulla. */
window.addEventListener('pagehide', () => { paginaInUscita = true; });
window.addEventListener('pageshow', () => { paginaInUscita = false; });
const versioneInAttesa = () => registrazione && registrazione.waiting && navigator.serviceWorker.controller ? registrazione.waiting : null;
const nonDisturba = () => !paginaInUscita && document.visibilityState==='hidden' && !st.foglio && !st.form && /*@red*/!st.aform && /*@fine*/!st.posa && st.guida==null && st.sezione==='mappa';
/* C'è qualcosa che un ricaricamento farebbe perdere? Un modulo non chiuso (evento personale, segnalazione), un punto da
   posare sulla mappa e, nell'app della redazione, un modulo o un lavoro in corso (redazioneAlLavoro, strumenti.js). */
const occupata = () => !!(st.form || st.posa || st.segn /*@red*/|| st.aform || (typeof redazioneAlLavoro==='function' && redazioneAlLavoro())/*@fine*/);
/* Un'altra scheda della stessa app ha messo in uso la versione nuova: questa pagina si ricarica appena non c'è nulla da
   perdere (15/12/2026: prima si ricaricava subito, anche con un modulo a metà). */
let ricaricaInAttesa = false;
function passaAllaVersioneNuova(){
  if(ricaricaInAttesa){ if(!occupata() && nonDisturba()) location.reload(); return; }
  if(versioneInAttesa() && nonDisturba()) setTimeout(() => { const w = versioneInAttesa(); if(w && nonDisturba()){ try{ w.postMessage('attiva'); }catch(e){} } }, 3000);
}
/* «Aggiorna ora» (15/12/2026, deciso da Lorenzo): in Impostazioni, accanto alla versione, quando una versione nuova è
   pronta. Mette in uso subito la versione nuova e ricarica la pagina, ma soltanto se non c'è nulla di non finito: in quel
   caso lo dice e non fa nulla. Le altre schede della stessa app si ricaricano appena possono (ricaricaInAttesa). */
let AGG = {lavoro:false, avviso:''};
function aggiornaHtml(){
  if(!versioneInAttesa() && !AGG.lavoro) return '';
  return `<div class="stack-s" id="aggiorna-app"><p class="meta">${tr('È pronta una versione nuova dell’app. Entra in uso da sola alla prossima apertura, oppure subito con «Aggiorna ora».')}</p>
    ${AGG.avviso ? `<p class="err" role="alert">${esc(AGG.avviso)}</p>` : ''}
    <button class="tasto pri pieno" data-az="aggiorna-ora" ${AGG.lavoro ? 'disabled' : ''}>${AGG.lavoro ? tr('Aggiorno l’app…') : tr('Aggiorna ora')}</button></div>`;
}
function aggiornaOra(){
  if(AGG.lavoro) return;
  if(occupata()){ AGG.avviso = tr('C’è qualcosa di non finito: un modulo o un lavoro in corso. Finiscilo o chiudilo, poi tocca di nuovo «Aggiorna ora».'); disegnaFoglio(); return; }
  const w = versioneInAttesa();
  AGG = {lavoro:true, avviso:''}; disegnaFoglio();
  /* la pagina si ricarica al cambio di versione (controllerchange); se non arriva, si ricarica da sé */
  if(w){ try{ w.postMessage('attiva'); }catch(e){} }
  setTimeout(() => location.reload(), w ? 5000 : 0);
}
/* Interruttore d'emergenza, dal lato della pagina: il service worker fa lo stesso da sé (sorgenti/sw.js), ma basta che ci
   riesca uno dei due. Si toglie il service worker, se c'è ancora, e si cancella la copia dei file di questa app. Se la
   pagina è ancora servita dal service worker, si ricarica dalla rete: una volta sola, perché una pagina già ricaricata
   non si ricarica di nuovo. Dopo, il service worker non c'è più. */
async function scartaCopia(){
  try{ const r = await navigator.serviceWorker.getRegistration(); if(r) await r.unregister(); }catch(e){}
  try{
    const c = MEM.file ? await MEM.file.open('dl_app') : null, base = new URL('./', location.href).href;
    if(c) for(const k of await c.keys()) if(k.url.startsWith(base)) await c.delete(k);
  }catch(e){}
  if(!navigator.serviceWorker.controller) return;
  let ricaricata = false;
  try{ const n = performance.getEntriesByType('navigation')[0]; ricaricata = n ? n.type==='reload' : !!(performance.navigation && performance.navigation.type===1); }catch(e){}
  if(!ricaricata) location.reload();
}
/* Lo stato della copia, dalla registrazione del service worker e dai suoi messaggi (riga in «Senza connessione», app5.js).
   Se c'è un service worker attivo l'app si apre senza rete, anche mentre si prepara una versione più nuova. */
function leggiStatoCopia(){
  const r = registrazione; if(!r) return;
  if(r.active) Object.assign(COPIA_STATO, {stato:'pronta'});
  else if((r.installing || r.waiting) && COPIA_STATO.stato!=='errore') COPIA_STATO.stato = 'preparazione';
  if(st.foglio==='senzarete') disegnaFoglio();
}
function seguiRegistrazione(r){
  if(!r || registrazione===r) return;
  registrazione = r;
  const segui = w => { if(w) w.addEventListener('statechange', () => {
    if(w.state==='redundant' && !r.active && COPIA_STATO.stato!=='errore') Object.assign(COPIA_STATO, {stato:'errore', file:'', motivo:'rete'});
    leggiStatoCopia();
    if(st.foglio==='impostazioni' && !AGG.lavoro) disegnaFoglio(); }); };   /* «Aggiorna ora» compare appena la versione nuova è pronta */
  segui(r.installing); r.addEventListener('updatefound', () => { segui(r.installing); leggiStatoCopia(); });
  leggiStatoCopia();
}
function avviaCopia(){
  if(!('serviceWorker' in navigator) || !window.isSecureContext || !VERSIONE) return;
  navigator.serviceWorker.addEventListener('message', ev => {
    const d = ev.data; if(!d || d.copia!==true) return;
    const attivo = registrazione && registrazione.active;
    if(d.stato==='preparazione' || d.stato==='installata'){ if(!attivo) Object.assign(COPIA_STATO, {stato:'preparazione', fatti:d.fatti, totale:d.totale}); }
    else if(d.stato==='pronta') COPIA_STATO.stato = 'pronta';
    else if(d.stato==='errore' && !attivo) Object.assign(COPIA_STATO, {stato:'errore', file:String(d.file||''), motivo:String(d.motivo||''), n:d.n});
    if(st.foglio==='senzarete') disegnaFoglio();
  });
  try{ navigator.serviceWorker.startMessages(); }catch(e){}
  /* anche senza rete, se c'è già un service worker lo si legge */
  navigator.serviceWorker.getRegistration().then(seguiRegistrazione).catch(() => {});
  let servita = !!navigator.serviceWorker.controller;   /* alla prima apertura il service worker arriva a pagina aperta: non è una versione nuova */
  /* la versione nuova è entrata in uso (l'ha chiesto questa pagina, in un momento che non disturba): la pagina si ricarica */
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if(servita && !paginaInUscita){ if(occupata() && !AGG.lavoro) ricaricaInAttesa = true; else location.reload(); }
    servita = true; });
  document.addEventListener('visibilitychange', passaAllaVersioneNuova);
  fetch('emergenza.json', {cache:'no-store', credentials:'omit'}).then(r => r.ok ? r.json() : null).then(j => {
    if(!j || !Array.isArray(j.scarta)) return;
    if(j.scarta.includes(VERSIONE) || j.scarta.includes('*')) return scartaCopia();
    return navigator.serviceWorker.register('sw.js').then(seguiRegistrazione);
  }).catch(() => {});
}

/* ======================= L'occhio dei campi segreti =======================
   Regola di Lorenzo del 15/12/2026, che vale sempre: accanto a ogni campo in cui ciò che si scrive compare ad asterischi
   (input type="password": la frase della Redazione, quella delle copie, quelle dei file cifrati…) c'è un tasto con
   l'occhio che mostra e nasconde ciò che si è scritto. Senza vederlo si sbaglia senza accorgersene.
   Non va ricordato campo per campo: lo aggiunge da sé questo osservatore a ogni campo così, anche a quelli che verranno.
   Il campo resta selezionato e la tastiera aperta quando si tocca l'occhio. Lo stato (visibile o no) resta finché il
   foglio è aperto, anche se il foglio si ridisegna (OCCHI_APERTI, per id del campo); alla chiusura del foglio tutto
   torna ad asterischi (chiudi, app3.js). Il campo visibile non porta suggerimenti né correzioni della tastiera. */
const OCCHI_APERTI = new Set();
const ICO_OCCHIO = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.8"/></svg>';
const ICO_OCCHIO_CHIUSO = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.8"/><path d="M4 20 20 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
function mostraOcchio(inp, b, aperto){
  inp.type = aperto ? 'text' : 'password';
  b.setAttribute('aria-pressed', String(aperto));
  b.setAttribute('aria-label', aperto ? tr('Nascondi ciò che hai scritto') : tr('Mostra ciò che hai scritto'));
  b.innerHTML = aperto ? ICO_OCCHIO_CHIUSO : ICO_OCCHIO;
}
function vestiOcchio(inp){
  if(inp.dataset.occhio) return;
  inp.dataset.occhio = '1';
  for(const [k, v] of [['autocomplete','off'], ['autocapitalize','off'], ['autocorrect','off'], ['spellcheck','false']]) if(!inp.hasAttribute(k)) inp.setAttribute(k, v);
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'occhio';
  if(inp.id) b.setAttribute('aria-controls', inp.id);
  /* il tasto sta subito dopo il campo; se il campo non è dentro un riquadro «campo», ne riceve uno tutto suo */
  if(!inp.parentElement.classList.contains('campo')){ const r = document.createElement('span'); r.className = 'campo-occhio'; inp.replaceWith(r); r.appendChild(inp); }
  inp.insertAdjacentElement('afterend', b);
  mostraOcchio(inp, b, !!inp.id && OCCHI_APERTI.has(inp.id));
}
const CAMPO_SEGRETO = 'input[type="password"]:not([data-occhio])';
new MutationObserver(ms => { for(const m of ms) for(const n of m.addedNodes) if(n.nodeType===1){
  if(n.matches(CAMPO_SEGRETO)) vestiOcchio(n); else n.querySelectorAll(CAMPO_SEGRETO).forEach(vestiOcchio); } })
  .observe(document.documentElement, {childList:true, subtree:true});
document.querySelectorAll(CAMPO_SEGRETO).forEach(vestiOcchio);
/* toccando l'occhio il campo non perde la selezione (e la tastiera resta aperta) */
document.addEventListener('pointerdown', ev => { if(ev.target.closest && ev.target.closest('button.occhio')) ev.preventDefault(); }, true);
document.addEventListener('mousedown', ev => { if(ev.target.closest && ev.target.closest('button.occhio')) ev.preventDefault(); }, true);
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('button.occhio'); if(!b) return;
  ev.preventDefault(); ev.stopPropagation();
  const inp = b.previousElementSibling; if(!inp || inp.tagName!=='INPUT') return;
  const aperto = inp.type==='password';
  if(inp.id){ if(aperto) OCCHI_APERTI.add(inp.id); else OCCHI_APERTI.delete(inp.id); }
  mostraOcchio(inp, b, aperto);
  try{ inp.focus({preventScroll:true}); const n = inp.value.length; inp.setSelectionRange(n, n); }catch(e){}
}, true);

/* ======================= Avvio ======================= */
(function avvio(){
  /* Tema: quello scelto in Impostazioni; finché la persona non sceglie, quello del telefono, anche se cambia mentre l'app è
     aperta (T-058; libro mastro, § 11.1, «L'app rispetta le preferenze impostate sul telefono»). Prima del blocco 16 il
     primo accesso era sempre chiaro (decisione del 4 ottobre, superata dal piano di adeguamento). */
  const scelto = MEM.testo('dl_tema', null), scuroTel = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  const temaTel = () => scuroTel && scuroTel.matches ? 'dark' : 'light';
  const tema = scelto==='dark' || scelto==='light' ? scelto : temaTel();
  const metti = t => { document.documentElement.setAttribute('data-theme', t); const m = document.querySelector('meta[name="theme-color"]'); if(m) m.setAttribute('content', t==='dark' ? '#211D18' : '#FFFDF8'); };
  metti(tema);
  if(scuroTel && scuroTel.addEventListener) scuroTel.addEventListener('change', () => {
    if(MEM.testo('dl_tema', null)) return;
    metti(temaTel()); tingiMappa(); if(st.foglio) disegnaFoglio(); if(modoGiornata()) disegnaPins();
  });
  if(st.semplice) $('app').classList.add('semplice');
  testiFissi(); purgeExpired(); ricostruisci();
  st.cal.giorno = oggi();
  initMappa(); avviaArchivio(); tutto();
  if(MEM.testo('dl_guida','0')!=='1'){ st.guida = 0; setTimeout(disegnaGuida, 500); }
  /*@pub*/cercaNovita(); avviaCopia();/*@fine*//*@red*/
  /* prima si controlla l'ingresso di questo dispositivo (dispositivi.js): così gli avvisi e la copia dell'app, che
     passano dal portiere, partono con il lasciapassare rinnovato */
  ingressoPoi(() => { cercaNovita(); avviaCopia(); });/*@fine*/
  setInterval(() => { const p = purgeExpired(); ricostruisci(); if(st.sezione==='mappa') { disegnaChips(); disegnaPins(); disegnaPeek(); } if(p && st.foglio && ['elenco','calendario'].includes(st.foglio)) disegnaFoglio(); novitaSeServe(false); }, 60000);
  window.AGR = Object.assign(window.AGR || {}, {versione:'restyling-3', stato:st, eventi:() => events,
    archivio:() => ({zona:[...ZONA.ids].sort(), lontano:ZONA.lontano, conservati:ARCHIVIO ? ARCHIVIO.quadrantiConservati().sort() : [], pubblici:EV.filter(e => e.archivio).length, finto:ARCHIVIO_FINTO}),
    nascosti:{conta:() => ({voci:NASC.voci.length, visti:nascostiVisti().length, sullaMappa:EV.filter(e => e.nascosto && visibile(e)).length}), controlla:() => controllaNascosti()},
    tr, dloc, lingua:() => lang, versione:VERSIONE, mappa:() => ({fonte:MAPPA.fonte, sulTelefono:MAPPA_LOCALE ? MAPPA_LOCALE.stato() : Promise.resolve(null)}),
    /* da dove l'app prende le cose: sul banco di prova dal repository, altrove dagli indirizzi della configurazione (prove/browser/banco.js) */
    dove:() => ({banco:BANCO, eventi:ARCHIVIO_DOVE, mappa:MAPPA_DOVE, sportelloProva:SPORTELLO_PROVA_DOVE}),
    salvati:{has:id => inCal(id), add:id => { calEvents[id] = true; saveCal(); }, delete:id => { delete calEvents[id]; saveCal(); }},
    foglio(html, scope){ st.foglio = 'html'; st.fHtml = html; st.fScope = scope||''; ultimoFoglio = null; disegnaFoglio(); posizioni(); },
    chiudi(){ chiudi(); },
    aggiorna(){ disegnaChips(); disegnaPeek(); },
    vaiSezione,
    vaiMappa(id){ vaiSezione('mappa'); selezionaEv(id); },
    passerellaStrato(id){ st.strati = new Set([id]); st.subOff.clear(); st.preset = -1; st.tempo = 'tutto'; st.lente = null; st.tipi = {evento:true, og:true}; vaiSezione('mappa'); tutto(); requestAnimationFrame(() => inquadraTutti(visibili())); },
    dati:{strati:LAYERS.map(l => ({id:l.id, label:l.label, pin:l.pin})), temaCol, temiVoc:TEMI_VOC}
  });
  /* «Scarica il PDF» nei fogli di Progetti e Agorà: stampa la carta in anteprima */
  document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('[data-stampa-carta]'); if(!b) return; const c = b.closest('.corpo') && b.closest('.corpo').querySelector('.carta'); if(!c) return;
    const html = `<!DOCTYPE html><html lang="it"><head><meta charset="UTF-8"><title>${esc(NOME)}</title><style>body{font-family:Helvetica,Arial,sans-serif;max-width:720px;margin:24px auto;padding:0 16px;color:#1c1712;font-size:13px;line-height:19px}.cm{text-transform:uppercase;letter-spacing:.06em;font-size:11px;color:#5c5246;font-weight:600}.ct{font-family:Georgia,serif;font-size:24px;line-height:30px;margin:4px 0}.pr{display:grid;grid-template-columns:96px 1fr;gap:8px;border-top:1px solid #ddd;padding:6px 0}.cp,.cr{font-size:11px;color:#5c5246;border-top:1px solid #ddd;padding-top:8px;margin-top:6px}.cs{display:inline-block;font-size:10px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5c5246;border:1px dashed #5c5246;border-radius:6px;padding:2px 8px;margin-bottom:8px}svg{max-width:22px}</style></head><body>${c.innerHTML}</body></html>`;
    const url = URL.createObjectURL(new Blob([html], {type:'text/html'})), w = window.open(url, '_blank'); if(w) setTimeout(() => { try{ w.print(); }catch(e){} }, 700); setTimeout(() => URL.revokeObjectURL(url), 60000); });
})();
})();
