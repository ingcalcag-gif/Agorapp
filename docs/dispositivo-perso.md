# Un dispositivo della Redazione perso o rubato: la procedura

Decisione della Direzione del 22/12/2026 sulle chiavi dopo la perdita di un dispositivo; procedura approvata il 25/12/2026. Libro mastro, § 2.4 («Le chiavi»), §§ 3.11 e 3.12; artt. 25, 32, 33 e 34 GDPR. Come funzionano chiavi, revoca e via libera: `docs/chiavi-redazione.md` e `docs/accesso-redazione.md`.

Vale per un computer o un telefono con le chiavi della Redazione, perso o rubato. **Prima si revoca, poi si ragiona**: revocare per errore costa mezz'ora di lavoro, non revocare può costare molto di più.

## Che cosa ferma la revoca, e che cosa no

- La revoca ferma **la firma** del dispositivo perso: da quel momento gli sportelli rifiutano ogni suo comando («revocata»). Non può più pubblicare, né scaricare le segnalazioni, né leggere l'Archivio.
- Togliere il **via libera** gli chiude l'app della redazione entro cinque minuti.
- La revoca **non cambia le chiavi comuni**, che sono le stesse su tutti i dispositivi della Redazione: cifratura (quella che apre le segnalazioni), registro delle fonti, marcatore, cassaforte (`docs/chiavi-redazione.md`, «Più dispositivi»). Chi ha il dispositivo sbloccato le ha ancora; senza la firma, però, dagli sportelli non scarica più nulla. Il comando che rinnova le chiavi comuni si costruisce dopo il lancio, insieme alle chiavi divise per ruoli e prima che entri un'altra redazione. Fino ad allora le chiavi della Redazione stanno su un solo dispositivo.

## Subito

1. **Annotare data e ora in cui ci si accorge della perdita.** Da lì partono le 72 ore per avvisare il Garante, se servirà.
2. **Entrare nell'app da un altro dispositivo.** Se ce n'è uno già ammesso, si usa quello. Se c'era soltanto quello perso: su Bunny, nello script del portiere, si aggiunge il segreto `CODICE_PRIMO_AVVIO`, poi Publish. Deve avere almeno 20 caratteri: vanno bene sei parole a caso scritte su un foglio, perché l'app che di solito lo genera, in quel momento, non si può aprire. Poi si apre l'app sul dispositivo nuovo e si entra dal riquadro «Primo avvio».
3. **Rimettere le chiavi, con una firma nuova.** REDAZIONE → Chiavi → «Ho già una copia di riserva» → il file e la frase → un nome nuovo → «Aggiungi come dispositivo in più». **Non** «Ripristina su questo dispositivo»: riporterebbe la stessa firma che sta per essere revocata. Se il dispositivo aveva già le sue chiavi, questo passo si salta.
4. **Preparare la revoca.** REDAZIONE → Chiavi → «Altri dispositivi della Redazione» → accanto al dispositivo perso, «Avviso di revoca».
5. **Mettere la revoca su Bunny.** Storage → `particity-riservato` → scaricare `chiavi.json`. Nell'app: Chiavi → «Prepara chiavi.json» → aprire il file in uso → aggiungere questo dispositivo, se è nuovo → aggiungere la revoca → scaricare il file e caricarlo al posto di quello di prima. **Da qui chi ha il dispositivo perso non può più pubblicare né scaricare nulla dagli sportelli.**
6. **Togliere il via libera.** REDAZIONE → Dispositivi → «Togli», due tocchi. Al dispositivo perso l'app si chiude entro cinque minuti. Dopo il lancio, se il tasto è rifiutato, prima si fa questo: su Bunny, nello script del portiere, nella variabile `IMPRONTE_DIREZIONE` si mette la firma nuova al posto di quella vecchia (si legge in Chiavi), poi Publish.
7. **Togliere il codice di primo avvio**, se era stato rimesso: si cancella il segreto, poi Publish.

## Entro la giornata

8. **Cambiare le password degli account aperti su quel dispositivo**: Bunny, Proton, GitHub, IONOS. In ognuno si sceglie «esci da tutte le sessioni». Se si è perso il telefono con Aegis, si usano i codici di riserva su carta.
9. **Guardare che cosa c'era sopra.** Con il dispositivo sbloccato si aprono il registro delle fonti, le password degli eventi nascosti in corso, gli eventi preparati e i file scaricati a mano. Le segnalazioni no: l'app non le salva.
10. **Valutare la violazione** (§ 3.12) e scriverla nel registro delle violazioni, anche se è solo un sospetto. Se per le persone c'è un rischio non improbabile, il Garante va avvisato entro 72 ore dal passo 1.
11. **Avvisare chi segue il codice, senza password né chiavi**, per controllare insieme che la revoca sia arrivata: uno sportello risponde «revocata» a un comando del dispositivo perso soltanto se il file `chiavi.json` nuovo è al suo posto.

## I casi vicini

- **Il dispositivo è solo rotto** ed è rimasto in mano alla Redazione: si usa la copia di riserva con «Ripristina su questo dispositivo». Stesse chiavi, stessa firma, nessuna revoca.
- **Il caso peggiore**: qualcuno ha il dispositivo sbloccato e anche la password dello spazio riservato di Bunny. Potrebbe aprire le segnalazioni in attesa. Si cambia subito la password dello spazio (e la si riconsegna agli script), il modulo «Segnala» torna alla posta (`segnalazioni.sportello` a `false` in `sorgenti/config.js`, poi montaggio e consegna) e si rifanno tutte le chiavi da capo.

## Da fare una volta sola, prima dei primi eventi veri

- [ ] Le chiavi stanno soltanto sul computer, non sul telefono.
- [ ] Il computer ha il blocco dello schermo e il disco cifrato.
- [ ] La copia di riserva delle chiavi è su una chiavetta cifrata, lontana dal computer.
- [ ] La frase è su carta, in un posto diverso dalla chiavetta.
- [ ] I codici di riserva di Aegis sono su carta.
- [ ] Una prova generale, facendo finta che il computer sia perso.

## Dove sta nel codice

| Passo | Dove |
| --- | --- |
| Copia di riserva, «Aggiungi come dispositivo in più», «Avviso di revoca» | `sorgenti/moduli/chiavi.js`; schermata «Chiavi» in `sorgenti/redazione/` |
| «Prepara chiavi.json», con dispositivi ammessi e revocati | `sorgenti/moduli/elenco-chiavi.js`; prova `prove/elenco-chiavi.js` |
| Rifiuto «revocata» alla porta firmata dei tre sportelli | `sportelli/pubblicazione.js`, `sportelli/segnalazioni.js`, `sportelli/archivio.js`; prove `prove/sportello.js`, `prove/segnalazioni.js`, `prove/archivio-registri.js` |
| Via libera tolto, codice di primo avvio, `IMPRONTE_DIREZIONE` | `sportelli/portiere.js`, `sportelli/bunny-portiere.js`, `sorgenti/redazione/dispositivi.js`; prove `prove/portiere.js`, `prove/browser/dispositivi.js`, `prove/browser/ingresso.js` |
