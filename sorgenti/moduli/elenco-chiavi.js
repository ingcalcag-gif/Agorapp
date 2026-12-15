/* L'elenco delle chiavi ammesse dagli sportelli: il file «chiavi.json» (15/12/2026, giorno 4 della Fase 2: voce T-065 del
   piano di adeguamento; documenti: docs/chiavi-redazione.md, docs/sportello-pubblicazione.md, «Le chiavi ammesse»).
   Questo modulo entra soltanto nell'app della redazione.

   Libro mastro, § 2.4 («Le chiavi», «La pubblicazione firmata»): gli sportelli accettano un pacchetto soltanto se porta
   la firma di un dispositivo della Redazione. Quali dispositivi, lo dice un file solo, riservato/chiavi.json, che i tre
   sportelli leggono dallo spazio riservato. Quel file non arriva mai con un pacchetto: su Bunny lo mette a mano il
   Responsabile infrastruttura, con l'accesso all'account. Fino al 15/12/2026 andava scritto a mano a partire dalle
   parti pubbliche scaricate dalla schermata «Chiavi»: una lettera sbagliata e lo sportello non riconosceva più nessuno.
   Qui c'è ciò che serve a prepararlo senza scriverlo: si parte dall'elenco in uso (o da un elenco vuoto), si aggiungono
   le parti pubbliche di un dispositivo o un avviso di revoca, e si ottiene il testo del file nuovo.

   La forma del file è quella che gli sportelli leggono (sportelli/pubblicazione.js, «ammetti» e «revoca», che nello
   sportello di prova scrivono lo stesso file):

     { "ammesse":  [{ "dispositivo", "impronta", "pubblica", "dal", "cifratura": { "pubblica", "impronta" } }],
       "revocate": [{ "dispositivo", "impronta", "quando" }] }

   Regole, le stesse dello sportello: l'impronta deve essere quella della parte pubblica; una firma revocata non si può
   riammettere (il dispositivo se ne fa una nuova); la revoca toglie il dispositivo dagli ammessi. In più, qui: il file
   delle parti pubbliche deve portare anche la parte pubblica di cifratura (il «lucchetto» delle segnalazioni), come
   tutti quelli che l'app fa scaricare; un dispositivo già nell'elenco resta com'è, con la sua data.

   Nel file ci sono soltanto parti pubbliche: nulla di segreto. Il modulo non scarica e non salva nulla.
   Nel browser si trova in window.AGR_MODULI.elencoChiavi (dopo pacchetto.js); in Node con require(). */
(function (radice, fabbrica) {
  const nodo = typeof module === 'object' && module.exports && typeof require === 'function';
  const P = nodo ? require('./pacchetto.js') : (radice.AGR_MODULI || {}).pacchetto;
  const m = fabbrica(P);
  if (nodo) module.exports = m;
  else (radice.AGR_MODULI = radice.AGR_MODULI || {}).elencoChiavi = m;
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  if (!P) throw new Error('elenco delle chiavi: serve prima pacchetto.js');

  const NOME_FILE = 'chiavi.json';   // il nome esatto con cui gli sportelli lo cercano nello spazio riservato
  const TIPO_PUBBLICHE = 'chiavi-pubbliche-redazione', TIPO_REVOCA = 'revoca-chiave-redazione';
  const PUBBLICA = /^[A-Za-z0-9_-]{80,100}$/;
  const MAX_VOCI = 200, MAX_NOME = 80;
  const QUANDO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

  /* Un errore con un motivo breve, che la schermata traduce in una frase:
     «elenco» (il file dell'elenco in uso non è nella forma attesa), «pubbliche» (non è il file delle parti pubbliche
     fatto dall'app, o è stato cambiato), «revocata» (quella firma è revocata: non si riammette), «avviso» (non è un
     avviso di revoca). */
  function errore(motivo, dettaglio) { const e = new Error('Elenco delle chiavi ammesse, ' + motivo + (dettaglio ? ' (' + dettaglio + ')' : '')); e.motivo = motivo; return e; }
  const oggetto = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const daTesto = (x, motivo) => { if (typeof x !== 'string') return x; try { return JSON.parse(x); } catch (e) { throw errore(motivo, 'non è JSON'); } };
  const nome = x => String(x == null ? '' : x).slice(0, MAX_NOME);
  const iso = quando => new Date(quando == null ? Date.now() : quando).toISOString();

  /* Una parte pubblica con la sua impronta: vera soltanto se l'impronta è quella di quella parte pubblica. */
  async function coppiaGiusta(x, cripto) {
    return oggetto(x) && typeof x.pubblica === 'string' && PUBBLICA.test(x.pubblica) && typeof x.impronta === 'string' && P.IMPRONTA.test(x.impronta) &&
      (await P.impronta(x.pubblica, cripto)) === x.impronta;
  }

  const vuoto = () => ({ ammesse: [], revocate: [] });

  /* leggi(testo o oggetto) → l'elenco, controllato voce per voce e riscritto nella forma degli sportelli.
     Un elenco fuori forma fa nascere l'errore «elenco»: non si corregge a occhio un file da cui dipende chi può
     pubblicare. Una voce ammessa la cui firma risulta anche revocata esce dagli ammessi, come farebbe lo sportello. */
  async function leggi(x, cripto) {
    const k = daTesto(x, 'elenco');
    if (!oggetto(k)) throw errore('elenco', 'non è un elenco di chiavi');
    /* i file che la schermata «Chiavi» fa scaricare hanno un «tipo»: l'elenco no. Così chi sceglie per sbaglio il file
       delle parti pubbliche, la copia di riserva o un avviso di revoca lo sa subito. */
    if (typeof k.tipo === 'string') throw errore('elenco', 'è un altro file: ' + k.tipo.slice(0, 40));
    const amm = k.ammesse === undefined ? [] : k.ammesse, rev = k.revocate === undefined ? [] : k.revocate;
    if (!Array.isArray(amm) || !Array.isArray(rev) || amm.length > MAX_VOCI || rev.length > MAX_VOCI) throw errore('elenco', 'ammesse e revocate devono essere due elenchi');
    const revocate = [], viste = new Set();
    for (const r of rev) {
      if (!oggetto(r) || typeof r.impronta !== 'string' || !P.IMPRONTA.test(r.impronta) || (r.quando !== undefined && (typeof r.quando !== 'string' || !QUANDO.test(r.quando)))) throw errore('elenco', 'una revoca non è nella forma attesa');
      if (viste.has(r.impronta)) continue;
      viste.add(r.impronta);
      revocate.push(Object.assign({ dispositivo: nome(r.dispositivo), impronta: r.impronta }, r.quando ? { quando: r.quando } : {}));
    }
    const ammesse = [], gia = new Set();
    for (const a of amm) {
      if (!(await coppiaGiusta(a, cripto)) || (a.dal !== undefined && (typeof a.dal !== 'string' || !QUANDO.test(a.dal)))) throw errore('elenco', 'un dispositivo ammesso non è nella forma attesa');
      if (a.cifratura !== undefined && !(await coppiaGiusta(a.cifratura, cripto))) throw errore('elenco', 'la parte di cifratura di un dispositivo non è nella forma attesa');
      if (viste.has(a.impronta) || gia.has(a.impronta)) continue;   // revocata, oppure scritta due volte
      gia.add(a.impronta);
      ammesse.push(Object.assign({ dispositivo: nome(a.dispositivo), impronta: a.impronta, pubblica: a.pubblica }, a.dal ? { dal: a.dal } : {},
        a.cifratura ? { cifratura: { pubblica: a.cifratura.pubblica, impronta: a.cifratura.impronta } } : {}));
    }
    return { ammesse, revocate };
  }

  /* ammetti(elenco, parti pubbliche di un dispositivo, quando) → {elenco, impronta, nuovo}.
     Le parti pubbliche sono il file «chiavi-pubbliche-…json» della schermata «Chiavi», come testo o come oggetto.
     nuovo: false se quel dispositivo era già tra gli ammessi (l'elenco torna com'era). */
  async function ammetti(elenco, pubbliche, quando, cripto) {
    const p = daTesto(pubbliche, 'pubbliche');
    if (!oggetto(p) || p.tipo !== TIPO_PUBBLICHE || !(await coppiaGiusta(p.firma, cripto)) || !(await coppiaGiusta(p.cifratura, cripto))) throw errore('pubbliche');
    const k = await leggi(elenco || vuoto(), cripto), imp = p.firma.impronta;
    if (k.revocate.some(x => x.impronta === imp)) throw errore('revocata');
    if (k.ammesse.some(x => x.impronta === imp)) return { elenco: k, impronta: imp, nuovo: false };
    k.ammesse.push({ dispositivo: nome(p.dispositivo), impronta: imp, pubblica: p.firma.pubblica, dal: iso(quando), cifratura: { pubblica: p.cifratura.pubblica, impronta: p.cifratura.impronta } });
    return { elenco: k, impronta: imp, nuovo: true };
  }

  /* revoca(elenco, avviso di revoca, quando) → {elenco, impronta, nuovo, tolto}.
     L'avviso è il file «revoca-…json» della schermata «Chiavi». tolto: true se quel dispositivo era tra gli ammessi. */
  async function revoca(elenco, avviso, quando, cripto) {
    const a = daTesto(avviso, 'avviso');
    if (!oggetto(a) || a.tipo !== TIPO_REVOCA || typeof a.impronta !== 'string' || !P.IMPRONTA.test(a.impronta)) throw errore('avviso');
    const k = await leggi(elenco || vuoto(), cripto), prima = k.ammesse.length;
    k.ammesse = k.ammesse.filter(x => x.impronta !== a.impronta);
    const tolto = k.ammesse.length < prima;
    if (k.revocate.some(x => x.impronta === a.impronta)) return { elenco: k, impronta: a.impronta, nuovo: false, tolto };
    k.revocate.push({ dispositivo: nome(a.dispositivo), impronta: a.impronta, quando: iso(quando) });
    return { elenco: k, impronta: a.impronta, nuovo: true, tolto };
  }

  /* Il testo del file, come va messo nello spazio riservato. */
  const testo = elenco => JSON.stringify({ ammesse: (elenco && elenco.ammesse) || [], revocate: (elenco && elenco.revocate) || [] }, null, 1) + '\n';

  return { NOME_FILE, TIPO_PUBBLICHE, TIPO_REVOCA, MAX_VOCI, vuoto, leggi, ammetti, revoca, testo };
});
