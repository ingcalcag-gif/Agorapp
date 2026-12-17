/* La pagina d'ingresso dell'app della redazione (16/12/2026, giorno 5 della Fase 2: fine della voce T-065; documento:
   docs/accesso-redazione.md). Il montaggio la mette in dist/redazione/ingresso/ con, davanti, i moduli della memoria
   (memoria.js) e dell'ingresso (ingresso.js): è l'unica pagina che il portiere consegna a chi non ha il lasciapassare.

   Che cosa fa: chiede al portiere se questo dispositivo è dentro; se ha già la tessera prova a entrare da solo; altrimenti
   chiede la parola d'invito, crea la tessera e mostra il codice di controllo da leggere a voce; poi aspetta il via
   libera e apre l'app. Dove il portiere non c'è (l'app aperta dal repository) lo dice e lascia aprire l'app.

   Non salva nulla oltre alla tessera (voce «red_ingresso» dell'elenco chiuso, memoria.js). Non scrive codice nella
   pagina: cambia soltanto testi e parti nascoste. */
(function () {
  'use strict';
  const M = window.AGR_MODULI, $ = id => document.getElementById(id);
  const APP = new URL('../', location.href).href, SEGNO = '#ingresso';
  let I = null;
  try { I = M.ingresso.crea({ deposito: M.memoria.crea({ redazione: true }).base, porta: new URL('porta', location.href).href, origine: location.origin }); } catch (e) { I = null; }
  const PARTI = ['s-invito', 's-attesa', 's-scaduto', 's-avvio', 's-dentro', 's-riprova'];
  let avvioAperto = false, giro = null, lavoro = false;

  const ora = iso => { try { return new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
  const giorno = iso => { try { return new Date(iso).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return ''; } };
  function mostra(parti, stato) {
    for (const p of PARTI) $(p).hidden = !parti.includes(p);
    $('stato').textContent = stato || ''; $('stato').hidden = !stato;
    if (giro && !parti.includes('s-attesa')) { clearInterval(giro); giro = null; }
  }
  function errore(testo) { $('errore').textContent = testo || ''; $('errore').hidden = !testo; }
  function occupa(si) { lavoro = si; for (const b of document.querySelectorAll('button')) b.disabled = si; }
  /* il motivo di un rifiuto del portiere, in parole */
  function perche(e) {
    const m = e && e.motivo, c = (e && e.corpo) || {};
    const T = {
      rete: 'Non riesco a raggiungere il servizio: controlla la connessione e riprova.',
      memoria: 'Questo browser non lascia salvare la tessera del dispositivo. Succede in navigazione privata: apri la pagina in una finestra normale.',
      invito: 'La parola d’invito non è giusta, oppure è già stata usata o è scaduta. Controlla di averla scritta bene; se non va, chiedine una nuova.',
      codice: 'Il codice di primo avvio non è giusto.',
      chiuso: 'Il primo avvio è chiuso: tra i segreti del portiere non c’è un codice.',
      fermo: 'Troppi tentativi sbagliati: le richieste nuove sono ferme fino alle ' + ora(c.fino) + '. Chi è già entrato non è toccato.',
      tempo: 'L’ora di questo dispositivo non corrisponde: regola data e ora e riprova.',
      troppi: 'L’elenco dei dispositivi è pieno: avvisa chi gestisce i dispositivi.',
      origine: 'Questa pagina è aperta da un indirizzo diverso da quello che il portiere si aspetta.',
      configurazione: 'Il portiere non lavora: gli manca una variabile o un segreto (' + (Array.isArray(c.manca) ? c.manca.join(', ') : '') + ').',
      luogo: 'Il portiere non lavora perché sta girando fuori dall’Unione europea, o non sa dove gira.',
      illeggibile: 'Il portiere non riesce a leggere il suo elenco dei dispositivi e si è fermato: avvisa il Responsabile infrastruttura.',
      deposito: 'Il portiere non riesce a entrare nel suo spazio di archiviazione (risposta ' + (Number(c.codice) || 'assente') + '): avvisa il Responsabile infrastruttura.'
    };
    return T[m] || 'Il portiere non ha finito il lavoro (' + String(m || 'guasto').slice(0, 30) + (e && e.stato ? ', risposta ' + e.stato : '') + '). Riprova tra poco.';
  }
  async function mioCodice() {
    let c = ''; try { c = await I.codice(); } catch (e) { c = ''; }
    $('mio-codice').textContent = c; $('mio').hidden = !c;
    return c;
  }

  /* dentro: si apre l'app. Se il portiere ha appena rimandato qui dall'app (il segno nell'indirizzo), non si riprova
     da soli: la pagina mostra il collegamento, così non si gira in tondo. */
  async function dentro(appena) {
    if (appena) {
      let s = null; try { s = await I.stato(); } catch (e) { s = null; }
      if (s && !s.dentro) { mostra([], ''); return errore('Il via libera c’è, ma il lasciapassare non è tornato indietro: questo browser rifiuta i cookie di questo indirizzo, oppure qualcosa li toglie per strada. Senza, l’app non si apre.'); }
    }
    mostra(['s-dentro'], 'Sei dentro.');
    if (location.hash === SEGNO) return errore('L’app non si è aperta da sola. Tocca «Apri l’app»; se torni qui, chiudi la pagina e riaprila.');
    location.replace(APP + SEGNO);
  }
  async function attesa() {
    const c = await mioCodice();
    $('codice').textContent = c;
    mostra(['s-attesa'], '');
    /* ogni sei secondi, per dieci minuti: appena arriva il via libera l'app si apre */
    if (!giro) { let giri = 0; giro = setInterval(() => { if (++giri > 100) { clearInterval(giro); giro = null; return; } if (!lavoro && document.visibilityState === 'visible') prova(true); }, 6000); }
  }
  function chiedi(testo) {
    mostra(avvioAperto ? ['s-invito', 's-avvio'] : ['s-invito'], testo || '');
  }
  /* prova a entrare con la tessera che c'è. zitta: dal giro d'attesa, senza cambiare la pagina se non c'è nulla di nuovo */
  async function prova(zitta) {
    if (lavoro) return;
    if (!zitta) { errore(''); occupa(true); }
    try {
      const r = await I.entra();
      if (r.esito === 'dentro') return await dentro(true);
      if (r.esito === 'attesa') { if (!zitta) await attesa(); return; }
      chiedi('');
    } catch (e) {
      if (zitta && e.motivo === 'rete') return;
      if (e.motivo === 'tolto') chiedi('Questo dispositivo non ha più il via libera. Per rientrare serve una nuova parola d’invito.');
      else if (e.motivo === 'sconosciuto') chiedi('Il portiere non conosce questo dispositivo: la richiesta non è stata accolta, oppure è passato troppo tempo. Serve una nuova parola d’invito.');
      else if (e.motivo === 'scaduto') { $('scaduto-quando').textContent = e.corpo && e.corpo.scaduto ? 'È scaduto il ' + giorno(e.corpo.scaduto) + '.' : ''; mostra(['s-scaduto'], ''); }
      else if (!zitta) { errore(perche(e)); if ($('s-attesa').hidden && $('s-scaduto').hidden) mostra(['s-riprova'], ''); }
    } finally { if (!zitta) occupa(false); }
  }
  async function richiedi() {
    const parola = $('invito').value.trim();
    if (lavoro) return;
    if (parola.split(/\s+/).filter(Boolean).length < 3) return errore('La parola d’invito è fatta di tre parole.');
    errore(''); occupa(true);
    try {
      const r = await I.richiedi(parola);
      $('invito').value = '';
      if (r.esito === 'ammesso') { occupa(false); return prova(); }
      await attesa();
    } catch (e) { errore(perche(e)); }
    finally { occupa(false); }
  }
  async function primoAvvio() {
    const codice = $('avvio').value.trim();
    if (lavoro || !codice) return;
    errore(''); occupa(true);
    try { await I.avvia(codice); $('avvio').value = ''; await mioCodice(); await dentro(true); }
    catch (e) { errore(perche(e)); }
    finally { occupa(false); }
  }

  async function avvio() {
    if (!I) { mostra([], ''); return errore(perche({ motivo: 'memoria' })); }
    let s;
    try { s = await I.stato(); }
    catch (e) {
      /* a questo indirizzo non c'è un portiere: l'app è aperta dal repository, e si apre senza chiedere l'ingresso */
      if (e.motivo === 'assente') return mostra(['s-dentro'], 'A questo indirizzo non c’è un portiere: qui l’app si apre senza chiedere l’ingresso.');
      mostra(['s-riprova'], ''); return errore(perche(e));
    }
    avvioAperto = !!s.avvio;
    let t = null;
    try { t = await I.tessera(); } catch (e) { mostra([], ''); return errore(perche({ motivo: 'memoria' })); }
    await mioCodice();
    if (s.dentro) return dentro(false);
    if (!t) return chiedi('');
    $('stato').textContent = 'Riconosco il dispositivo…';
    return prova();
  }

  $('b-richiedi').addEventListener('click', richiedi);
  $('b-avvia').addEventListener('click', primoAvvio);
  $('b-riprova').addEventListener('click', () => prova());
  $('b-riprova2').addEventListener('click', () => prova());
  $('b-riprova3').addEventListener('click', () => { errore(''); mostra([], 'Un attimo…'); avvio(); });
  $('invito').addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); richiedi(); } });
  $('avvio').addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); primoAvvio(); } });
  avvio();
})();
