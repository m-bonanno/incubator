import { formatsOf } from './formats.ts';
import { ideaItalian } from './idea-italian.ts';
import type { RunWords } from './run-english.ts';

const { number, time, day } = formatsOf('it-IT', { day: 'numeric', month: 'numeric' });
const closed = ideaItalian.environment;

const filesOf = (many: number) =>
  many === 1 ? '1 file cambiato' : `${number(many)} file cambiati`;

export const runItalian: RunWords = {
  start: 'Inizia…',
  startOf: (title) => `Inizia «${title}»`,
  startSentence: (name) => `${name}. La fa Claude, su questo computer.`,
  happens: 'Che cosa succede, se inizi',
  parts: {
    before: 'Il punto di partenza',
    test: 'Scrivere il test',
    change: 'La modifica',
    review: 'La seconda lettura',
    text: 'La descrizione',
    sending: 'Su GitHub',
  },
  partsText: {
    before:
      "Provo il progetto com'è adesso, senza cambiare niente. Se un controllo non passa, mi fermo lì.",
    test: "Claude scrive una prova di quello che chiede l'issue. Adesso deve fallire: passerà con la modifica.",
    change: 'Claude la scrive. Poi il test e tutti i controlli devono passare.',
    review:
      "Un altro Claude, che non l'ha scritta, la rilegge e la corregge. Poi ripeto i controlli.",
    text: 'Claude scrive che cosa cambia. Poi leggi tutto tu: su GitHub va solo con il tuo sì.',
    sending: 'Creo il ramo, ci metto la modifica e apro la pull request.',
  },
  partIs: {
    waiting: 'Aspetta',
    running: 'In corso',
    done: 'A posto',
    failed: 'Non va',
    stopped: 'Fermo',
  },
  uses: 'Usa il tuo piano Claude. Puoi metterla in pausa o fermarla quando vuoi.',
  begin: 'Sì, inizia',
  toChecks: 'Vedi i suoi controlli',
  toProfile: 'Apri il suo profilo',
  gone: 'Questa issue non è più in «Prossime».',
  readAgain: 'Rileggila',

  there: "C'è già un lavoro",
  thereText: (files) =>
    `Avevi fermato questa issue. Quello che era fatto è ancora su questo computer: ${filesOf(files)}.`,
  thereNotKnown:
    'Avevi fermato questa issue. Quello che era fatto è ancora su questo computer, ma non ho letto quali file ha cambiato Claude per ultimi.',
  fromThere: "Riprendi da dov'era",
  fromZero: 'Ricomincia da capo…',
  fromZeroTitle: 'Ricominciare da capo?',
  fromZeroText:
    'Quello che Claude ha fatto per questa issue si cancella da questo computer, e non si può recuperare. Poi si riparte dai file come sono adesso su GitHub.',
  fromZeroAct: 'Cancella e ricomincia',
  cannot: {
    text: "Il testo dell'issue adesso è un altro, quindi non si può riprendere da lì.",
    base: 'Il ramo di base del repository adesso è un altro, quindi non si può riprendere da lì.',
    checks: 'I controlli del repository adesso sono altri, quindi non si può riprendere da lì.',
    history:
      'La storia del ramo di base è stata riscritta su GitHub, quindi non si può riprendere da lì.',
    trouble: 'Era finito in un modo che non può andare avanti, quindi non si può riprendere da lì.',
  },

  reach: 'Che cosa può toccare Claude',
  reachText:
    'Una copia dei file di questo repository, in un ambiente chiuso, e il servizio di Claude. Non raggiunge GitHub, il resto di internet o il resto di questo computer.',
  stays: 'Che cosa resta',
  staysText:
    'La copia con la modifica resta su questo computer finché non la butti, o finché la sua pull request non è su GitHub.',

  open: 'Apri',
  openOf: (title) => `Apri il lavoro su «${title}»`,
  unreadable:
    "Il lavoro in corso non si può leggere, quindi non parte nessuna issue. Ho lasciato tutto dov'è: sistema il file, poi chiudi e riapri Monster Oven. Se invece lo togli, quando riapri si cancella anche quello che Claude ha fatto, e non si può recuperare.",

  is: {
    'at work': 'In corso',
    pausing: 'La sto mettendo in pausa…',
    stopping: 'La sto fermando…',
    waiting: 'Aspetta il suo turno',
    question: 'Una domanda per te',
    held: 'Si è fermata',
    ready: 'Pronta da leggere',
    sending: 'La sto mandando su GitHub…',
    opened: 'La sua pull request è aperta',
    stopped: "L'hai fermata",
  },
  paused: 'In pausa',
  begins: 'Preparo il lavoro',
  looks: 'Guardo cosa ha cambiato Claude',
  since: (time) => `Da ${time}. Quanto manca non si sa.`,
  sinceInAll: (time, all) =>
    `Da ${time}. In tutto ha lavorato ${all}, senza contare le attese. Quanto manca non si sa.`,
  goesOn:
    'Puoi uscire e tornare: va avanti finché Monster Oven è aperto sul computer. Quando aspetta te, la trovi in «Tocca a te».',
  again: "Il primo tentativo non andava bene. Questo è il secondo, e l'ultimo.",
  waitsLong: "Claude sta facendo altro. Questa issue va avanti da sola quando c'è posto.",
  pause: 'Metti in pausa',
  stop: 'Ferma',
  pauseOrStop:
    "In pausa resta nel Lavoro, e intanto può partire un'altra issue. Se la fermi torna in «Da valutare». Quello che è fatto resta su questo computer.",
  stopOnly: 'Se la fermi torna in «Da valutare». Quello che è fatto resta su questo computer.',
  aside: 'Mettila da parte',
  asideText: 'Torna in «Da valutare», e il lavoro resta su questo computer.',
  asideFromHere:
    'Torna in «Da valutare», e il lavoro resta su questo computer: se la inizi di nuovo, puoi riprendere da qui.',
  notWanted: 'Non la vuoi?',
  stoppedText:
    "L'issue non è più nel Lavoro, e niente va avanti da solo. Quello che era fatto è ancora su questo computer. Per andare avanti, metti l'issue in «Prossime» e iniziala: scegli tu se riprendere da dov'era o ricominciare da capo.",
  stoppedOnGitHub: {
    asked:
      "Quando l'hai fermata, una richiesta era già partita per GitHub. Chiedo da solo se è arrivata. Finché non lo so questa issue non riparte: così niente nasce due volte. Se butti il lavoro prima, guarda su GitHub se c'è la sua pull request.",
    branch: 'Il suo ramo è già su GitHub, senza la modifica. Lì non cancello niente.',
    commit:
      'Il suo ramo è già su GitHub, con la modifica e senza pull request. Lì non cancello niente.',
  },
  stoppedList: 'Fermate, con il lavoro rimasto qui',
  readyTitle: 'Leggila, poi decidi',
  large: (files, lines) =>
    `Il lavoro è diventato grande: ${number(files)} file e ${lines === 1 ? '1 riga cambiata' : `${number(lines)} righe cambiate`}. Leggilo tutto prima di mandarlo.`,
  readyText:
    'Claude ha finito, e ho visto passare tutti i controlli. In fondo decidi se mandarla su GitHub.',
  toSending: "Vai all'invio",
  movedText: (wasRead) =>
    `Intanto altri hanno cambiato il repository: la modifica ora è su com'è adesso, e lì i controlli sono passati.${wasRead ? ' Può avere righe diverse da quelle che avevi letto, quindi aspetta il tuo sì.' : ''}`,
  solvedText: (wasRead) =>
    `Altri avevano cambiato le stesse parti del repository, e Claude ha messo insieme le due cose.${wasRead ? ' Quindi la modifica può non essere più quella che avevi letto.' : ''}`,

  asked: {
    field: 'Vuoi cambiare qualcosa prima?',
    hint: 'Scrivilo con parole tue. Claude la cambia, ripete i controlli e la seconda lettura, e poi la rileggi. Su GitHub non va niente.',
    waits: "Claude sta facendo un'altra issue: questa riparte da sola quando ha finito.",
    act: 'Chiedi la modifica',
    clear: 'Cancella il testo',
    sendWaits: 'Qui sotto hai scritto una modifica: chiedila, oppure cancella il testo.',
    toField: 'Vai a chiedere una modifica',
    readyText:
      'Claude ha finito, e ho visto passare tutti i controlli. In fondo la mandi su GitHub, o chiedi una modifica.',
    since: (time, all) =>
      `Da ${time}. In tutto ${all}, compreso il lavoro che avevi già letto. Quanto manca non si sa.`,
    checksBefore: (many) =>
      many === 1
        ? '1 controllo, prima di quello che hai chiesto'
        : `${number(many)} controlli, prima di quello che hai chiesto`,
    partsText: {
      change:
        'Claude fa quello che hai chiesto. Poi il test e tutti i controlli devono passare di nuovo.',
      review: 'Si ripete, perché la modifica non è più quella che era stata letta.',
      text: 'Claude la scrive di nuovo. Poi rileggi tu: su GitHub va solo con il tuo sì.',
    },
    held: 'Claude ha provato due volte a fare quello che hai chiesto. Il lavoro che avevi già letto è ancora qui.',
    resumeTwo: 'Se riprendi, fa altri due tentativi da qui.',
    back: "Torna a com'era",
    backText:
      "Se torni a com'era, ritrovi il lavoro che avevi già letto, senza questa modifica, e le tue parole nel campo.",
    backWaiting:
      "Claude non ha ancora iniziato quello che hai chiesto. Se torni a com'era non si perde niente: ritrovi il lavoro che avevi già letto, e le tue parole nel campo.",
    backAsk: "Torna a com'era…",
    backAskText: 'Toglie solo quello che Claude ha fatto per questa richiesta.',
    backAskEarlier:
      "Toglie quello che Claude ha fatto per l'ultima richiesta che ha cambiato qualcosa.",
    backTitle: "Tornare a com'era?",
    backSure:
      'Quello che Claude ha fatto per la tua ultima richiesta si cancella da questo computer, e non si può recuperare. Ritrovi il lavoro di prima, e le tue parole nel campo. Su GitHub non cambia niente.',
    backSureEarlier:
      "Quello che Claude ha fatto per l'ultima richiesta che ha cambiato qualcosa si cancella da questo computer, e non si può recuperare. Ritrovi il lavoro di prima, e le tue parole nel campo. Su GitHub non cambia niente.",
    backMoved:
      "Intanto altri hanno cambiato il repository: prima lo metto su com'è adesso e ripeto tutti i controlli, quindi non è pronto subito.",
    wentBack: {
      'as it was':
        "È tornata com'era prima della tua ultima richiesta. Le tue parole sono nel campo in fondo: cambiale e chiedi di nuovo, oppure cancellale per mandarla così.",
      'on the new base':
        "È tornata com'era prima della tua ultima richiesta, ma sul repository com'è adesso: può avere righe diverse da quelle che avevi letto. Lì ho visto passare tutti i controlli. Le tue parole sono nel campo in fondo: cambiale e chiedi di nuovo, oppure cancellale per mandarla così.",
    },
    goesBack:
      "Torno al lavoro di prima della tua ultima richiesta. Intanto altri hanno cambiato il repository, quindi lo metto su com'è adesso e ripeto tutti i controlli. Poi lo rileggi tu.",
    changedTitle: 'Leggi che cosa è cambiato, poi decidi',
    changedText:
      'Claude ha risposto a quello che hai chiesto, e ho visto passare tutti i controlli.',
    yours: 'Hai chiesto',
    answer: 'Claude risponde',
    lines: "Che cosa è cambiato da quando l'hai letta",
    whole: "Da qui in giù c'è di nuovo tutto il lavoro, per intero.",
    unchangedTitle: 'Claude non ha cambiato niente',
    unchangedText: "Qui sotto ti dice perché. Il lavoro è rimasto come l'avevi letto.",
    asIdea: 'Apri come nuova idea…',
    before: 'Che cosa avevi chiesto prima',
  },

  sendTitle: 'La mandi su GitHub?',
  toKnow: (list) => `Da sapere prima: ${list}.`,
  leftAsIs: (many) =>
    many === 1
      ? "1 cosa trovata e lasciata com'è"
      : `${number(many)} cose trovate e lasciate come sono`,
  somethingNotTried: 'qualcosa non è stato provato',
  sendText:
    'Apre una pull request, cioè una proposta: la legge chi vede il repository. Nel progetto non entra ancora: per unirla ti chiedo un altro sì.',
  send: 'Mandala su GitHub',
  sendFrom: (branch, account) =>
    `Parte con il tuo account GitHub «${account}», nel ramo ${branch}. Se intanto altri hanno cambiato il repository, prima ci metto sopra la modifica e ripeto tutti i controlli.`,
  noAccount:
    'Non so ancora con quale account di GitHub partirebbe. Lo leggo entro un minuto, e poi qui trovi il pulsante.',
  privateText:
    'Non ho mandato niente. Quello che va su GitHub lo legge chiunque veda il repository. Decidi tu.',
  privateIn: {
    title: 'Nel titolo della pull request',
    text: 'Nel testo della pull request',
    branch: 'Nel nome del ramo',
    file: 'In un file',
  },
  notPrivate: 'Non è privato: mandala su GitHub',
  sendingText:
    'Guardo ancora una volta che sia tutto come quando ho provato i controlli, poi la mando.',
  sendingWaits:
    'Una richiesta era già partita. Continuo a chiedere da solo se è arrivata: così niente nasce due volte.',
  openedText: (pull) =>
    `È la PR ${String(pull)} su GitHub, che fa girare i suoi controlli. La trovi nei «Controlli» appena la leggo da lì, di solito entro un minuto, e quando sono verdi in «Il tuo OK».`,
  justOpened: 'PR appena aperte',
  justOpenedText: "GitHub l'ha appena ricevuta. I suoi controlli li leggo tra circa un minuto.",
  cannotSend: {
    mode: (files) =>
      `Non posso mandare file che sono programmi o collegamenti: ${files}. Su GitHub non è andato niente. Fai questa issue a mano, oppure buttala.`,
    rewritten: (files) =>
      `GitHub ha questi file diversi da come me li ha dati: ${files}. Mandarli cancellerebbe qualcosa, quindi non è andato niente. Fai questa issue a mano, oppure buttala.`,
    unfit: (files) =>
      `Per ora non posso dare questa pull request a Claude: cambia file delle regole, dei pacchetti o che non sono testo: ${files}. Su GitHub non è andato niente. Butta questo lavoro: la pull request resta com'è.`,
  },
  notTaken: {
    branch:
      'GitHub non ha voluto il ramo, quindi non è andato niente. Sotto leggi il nome che avrà al prossimo tentativo.',
    commit: 'GitHub non ha voluto il commit. Il ramo è già lì, senza la modifica.',
    pull: 'GitHub non ha voluto la pull request. Il ramo con la modifica è già lì.',
    update: "GitHub non ha voluto l'aggiornamento, quindi la pull request è com'era.",
  },
  gitHubSays: (words) => `Dice: «${words}».`,
  notTakenNext: 'Quando hai sistemato, riprendi: quello che è già lì non lo faccio due volte.',

  steps: 'I passi',
  step: {
    test: 'Claude scrive il test',
    fails: 'Vedo il test fallire',
    change: 'Claude scrive la modifica',
    review: 'Un altro Claude rilegge la modifica',
    base: "Metto la modifica sul repository com'è adesso",
    solve: 'Claude risolve il conflitto',
    asked: 'Claude fa quello che hai chiesto',
    why: 'Claude dice che cosa non va',
    'fails again': 'Vedo fallire di nuovo i test senza la modifica',
    text: 'Claude scrive il testo della pull request',
    branch: 'Creo il ramo su GitHub',
    commit: 'Ci metto la modifica, in un commit',
    pull: 'Apro la pull request',
    update: 'Aggiorno la pull request, con un commit in più',
  },
  noWhy: 'Claude non ha detto che cosa non va',
  check: (name) => `Controllo «${name}»`,
  noPrint: "Non ha stampato niente, oppure non c'è più perché Monster Oven si è chiuso.",
  notPassed: (many, names) =>
    many === 1 ? `Il controllo «${names}» non passa` : `Questi controlli non passano: ${names}`,
  howDone: 'Come è stata fatta',
  allWell: 'Tutti i passi a posto',
  allWellIn: (all) => `Tutti i passi a posto, in ${all} di lavoro, senza contare le attese`,

  found: 'Che cosa ha trovato la seconda lettura',
  foundNothing: 'Niente da correggere.',
  foundBy: 'Sono parole di Claude, che ha riletto la modifica senza averla scritta.',
  findingIs: { fixed: 'Corretta', left: "Lasciata com'è" },
  because: (why) => `Perché: ${why}`,
  seeFixed: (many) =>
    many === 1 ? 'Vedi la cosa corretta' : `Vedi le ${number(many)} cose corrette`,
  serious: 'Grave',
  notTried: 'Che cosa non è stato provato',
  correct: 'Falla correggere',
  accept: 'Vai avanti lo stesso',
  pullText: 'Che cosa cambia',
  pullTextOf:
    "Su GitHub si legge così. La prima parte l'ha scritta Claude. L'ultima, su come è stata provata, è mia: quello che ho visto, e quello che la seconda lettura dice di avere fatto.",

  files: filesOf,
  filesSoFar: 'Che cosa ha cambiato finora',
  filesOld:
    "Claude ha lavorato dopo l'ultima volta che ho letto i suoi file: quello che ha cambiato da allora non è qui.",
  fileIs: { new: 'Nuovo', changed: 'Cambiato', deleted: 'Cancellato' },
  odd: 'È un collegamento, oppure è diventato un programma o non lo è più.',
  lines: 'Vedi le righe',
  linesOf: (path) => `Le righe di ${path}`,
  readingLines: 'Leggo le righe…',
  notText: 'Non è testo: non ha righe da mostrare.',
  tooMany: 'Le sue righe sono troppe per mostrarle qui.',

  throwAway: 'Butta il lavoro…',
  throwAwayTitle: 'Buttare questo lavoro?',
  throwAwayText:
    'Quello che ha fatto Claude si cancella da questo computer, e non si può recuperare. Su GitHub non cambia niente.',
  andToTriage: "L'issue torna in «Da valutare».",
  throwAwayAct: 'Butta',
  claudeSays: 'Con le parole di Claude:',
  hint: {
    field: 'Un suggerimento per Claude, se ne hai uno',
    text: 'Con parole tue. Puoi anche lasciarlo vuoto.',
    blocked:
      'Con parole tue. Se lo lasci vuoto Claude riprova e basta, e può fermarsi di nuovo per lo stesso motivo.',
  },

  trouble: {
    paused: "L'hai messa in pausa. Quello che era fatto è rimasto: riprendi quando vuoi.",
    interrupted:
      'Monster Oven si è chiuso mentre lavorava. Quello che era fatto è rimasto: riprendi quando vuoi.',
    'signed out': "Claude ti chiede di rifare l'accesso. Quello che era fatto è rimasto.",
    unreachable:
      'Claude non si raggiunge. Controlla la connessione, poi riprendi: quello che era fatto è rimasto.',
    'no model':
      'Nel tuo piano Claude manca il modello di questo passo: Sonnet scrive, e Opus rilegge.',
    'no session':
      'La sessione di Claude non si può riprendere. Riprendi: una nuova va avanti dai file così come sono.',
    'too long':
      'Claude non ha finito in tempo. Quello che era fatto è rimasto: riprendi per andare avanti.',
    unexpected: 'Si è fermata, e Monster Oven non sa perché. Riprendi per riprovare.',
    'no skill':
      "Nell'ambiente chiuso manca la skill che guida questo passo (execute-plan-tasks, self-review o handover), quindi a Claude non ho chiesto niente.",
    serious:
      "La seconda lettura ha trovato una cosa grave che non ha potuto correggere. La trovi qui sotto. Puoi farla correggere, andare avanti lo stesso, o mettere l'issue da parte.",
    'not ready': 'Claude non è pronto su questo computer.',
    'not written':
      'Il diario non si è potuto scrivere, quindi non sono andato avanti. Riprendi per riprovare.',
    'not filled': 'I file non si sono potuti mettere dove lavora Claude. Riprendi per riprovare.',
    'not copied': "I file non si sono potuti mettere nell'ambiente chiuso. Riprendi per riprovare.",
    'no packages':
      'I pacchetti del repository non si sono potuti installare. Guarda cosa è stato stampato, poi riprendi per riprovare.',
    'no branch': "Il ramo del suo profilo non c'è più su GitHub.",
    'too large': 'Il repository è troppo grande per copiarlo qui.',
    'no lockfile':
      "Accanto al suo package.json non c'è un package-lock.json, quindi qui non si può provare.",
    'other packages':
      "Alcuni suoi pacchetti non vengono dall'indirizzo di npm. Per ora non li scarico, quindi qui non si può provare.",
    'to confirm':
      'Le regole di questo repository sono cambiate su GitHub. Riconfermale dalla prima pagina, poi riprendi.',
    'not ours':
      "Nel ramo di questa issue, su GitHub, c'è qualcosa che non ho messo io. Non ci scrivo sopra. Guardalo lì, poi decidi se fare questa issue a mano o buttarla.",
    'branch gone':
      'Quello che avevo già messo su GitHub per questa issue non è più lì come lo avevo lasciato. Riprendi: rifaccio quello che manca.',
    'issue closed':
      "L'issue su GitHub è chiusa, o non c'è più, quindi non è andato altro. Se è ancora da fare riaprila, poi riprendi.",
    'not listed': 'Il suo repository non è più in Monster Oven. Aggiungilo di nuovo, poi riprendi.',
    'already there':
      "Intanto nel repository è arrivato tutto quello che faceva questa modifica, quindi non c'è niente da mandare. Butta il lavoro, e chiudi l'issue se è fatta.",
    'base moves':
      "Due volte ho messo la modifica sul repository com'era, e ogni volta altri l'hanno cambiato mentre facevo girare i controlli. Su GitHub non è andato niente. Riprendi per riprovare.",
    'branch moved':
      "Qualcuno ha messo dell'altro in questa pull request, e non ci scrivo sopra. Riprendi: ricomincio da quello che c'è adesso.",
    'pull closed':
      'La pull request su GitHub non è più aperta: è stata unita o chiusa. Quindi non è andato niente. Butta questo lavoro.',
    'no conflict':
      "La pull request non è più in conflitto, quindi non c'è niente da risolvere. Butta questo lavoro: su GitHub resta com'è.",
    'change too large':
      "La modifica è più grande di un'issue piccola: più di 10 file o di 400 righe. Leggila, poi buttala e rendi l'issue più piccola.",
  },
  ofPull: {
    toSolve: 'Falla risolvere a Claude…',
    solve: 'Falla risolvere a Claude',
    solveText: (account) =>
      `Claude mette insieme le due modifiche su questo computer, e ti fa una domanda quando non può sapere che cosa tenere. Un altro Claude rilegge, e io faccio girare tutti i controlli. Poi aggiorno questa stessa PR, con l'account di GitHub «${account}»: la legge chiunque veda il repository. Niente si unisce senza di te.`,
    uses: 'Usa il tuo piano Claude. Puoi metterla in pausa in ogni momento.',
    cannotSolve:
      'Per ora posso dare a Claude solo le PR che ho aperto da qui, verso il ramo di base del repository.',
    parts: { before: 'Il punto di partenza', change: 'Le due modifiche insieme' },
    partsText: {
      before:
        "Provo il progetto com'è adesso, senza questa pull request. Se un controllo non passa, si ferma lì.",
      change: 'Claude mette insieme le due cose. Poi tutti i controlli devono passare.',
      sending: 'Metto un commit in più nel suo ramo.',
    },
    atWork: 'Il suo conflitto è nel «Lavoro»: lì vedi come va.',
    justUpdated: "L'ho appena aggiornata. I suoi controlli li leggo tra circa un minuto.",
    opened: 'La sua pull request è aggiornata',
    openedText: (pull) =>
      `È la PR ${String(pull)} su GitHub, che fa girare i suoi controlli. La trovi nei «Controlli» appena la leggo da lì, di solito entro un minuto, e quando sono verdi in «Il tuo OK». Prima che la unisci, la sua pagina dice che cosa ha tenuto Claude.`,
    readyText:
      "La modifica è sul repository com'è adesso, e lì ho visto passare tutti i controlli. Su GitHub non è ancora andato niente.",
    sendTitle: 'Aggiorni la pull request?',
    sendText:
      'Nel suo ramo va un commit in più, dopo quelli che ci sono: lo legge chi vede il repository. Per unirla ti chiedo un altro sì.',
    send: 'Aggiorna la pull request',
    notPrivate: 'Non è privato: aggiorna la pull request',
    sendFrom: (branch, account) =>
      `Parte con il tuo account GitHub «${account}», nel ramo ${branch}.`,
    pauseOnly:
      "In pausa resta nel Lavoro, e intanto può partire un'issue. Quello che è fatto resta su questo computer.",
    thrown: "La pull request resta aperta su GitHub, com'è.",
    alreadyThere:
      "Intanto nel repository è arrivato tutto quello che faceva questa modifica, quindi non c'è niente da aggiornare. Butta questo lavoro, e chiudi la pull request su GitHub se non ti serve.",
    tooLarge:
      "Con il conflitto risolto, la modifica è più grande di un'issue piccola: più di 10 file o di 400 righe. Su GitHub non è andato niente. Butta questo lavoro: la pull request resta com'è.",
    mode: (files) =>
      `Non posso mandare file che sono programmi o collegamenti: ${files}. Su GitHub non è andato niente. Butta questo lavoro: la pull request resta com'è.`,
    rewritten: (files) =>
      `GitHub ha questi file diversi da come me li ha dati: ${files}. Mandarli cancellerebbe qualcosa, quindi non è andato niente. Butta questo lavoro: la pull request resta com'è.`,
    otherNow:
      "Quello in cui va questa pull request non è più com'era quando ho iniziato, quindi quello che è fatto può essere sbagliato. Su GitHub non è andato niente. Butta questo lavoro, e ricomincia se è ancora in conflitto.",
  },
  solved: 'Come Claude ha risolto il conflitto',
  solvedBy: 'Sono parole di Claude, che ha messo insieme le due modifiche.',
  beforeReading: 'Queste parole sono di prima della seconda lettura, che poi ha messo a posto:',
  solvedIn: (files) => `Conflitto in: ${files}`,
  solvedApart:
    "In questi file non ho potuto mettere le due versioni una accanto all'altra: guarda se sono finiti come vuoi.",
  staysThere: "c'è ancora",
  goneNow: "non c'è più",
  solvedChecks: 'Nessun file era in conflitto, ma con le due insieme i controlli non erano verdi',
  otherAccount: (account) =>
    `Adesso gh è collegato con l'account di GitHub «${account}», e non con quello che avevi letto qui. Quindi non è andato altro. Se va bene così, riprendi. Se no, cambia account con gh auth switch.`,
  limit:
    'Il tuo piano Claude ha raggiunto il limite. Quello che era fatto è rimasto: riprendi più tardi.',
  limitUntil: (until) =>
    `Il tuo piano Claude ha raggiunto il limite. Quello che era fatto è rimasto: puoi riprendere dalle ${time(until)} del ${day(until)}.`,
  notGreenBefore: (names) =>
    `Non sono verdi sul repository com'è, senza questa modifica: ${names}. Sistemali lì, poi riprendi.`,
  protectedFiles: (files) =>
    `Claude ha cambiato file che non deve toccare: ${files}. Questa modifica non la usa nessuno. Riprendi per farli rimettere a posto, oppure buttala.`,
  notTextFiles: (files) =>
    `Quello che è cambiato in questi file non si può mostrare, perché non sono testo: ${files}. Quindi questa modifica non la può leggere nessuno. Riprendi per farli rimettere com'erano, oppure buttala.`,
  otherNow: {
    text: "Il testo dell'issue è cambiato su GitHub da quando è iniziata, quindi quello che è fatto può essere sbagliato. Mettila da parte: l'issue torna in «Da valutare», e lì leggi il testo nuovo.",
    base: 'Il ramo di base del repository è un altro da quando è iniziata, quindi quello che è fatto può essere sbagliato. Mettila da parte, e iniziala di nuovo da quello nuovo.',
    checks:
      'I controlli del repository sono altri da quando è iniziata, quindi quello che ho visto non basta più. Mettila da parte, e iniziala di nuovo con quelli nuovi.',
    history:
      'La storia del ramo di base è stata riscritta su GitHub da quando è iniziata. Il mio ramo riporterebbe quello che ne è stato tolto, quindi non è andato altro. Mettila da parte, poi ricominciala da capo.',
    'base gone':
      'Su GitHub non trovo più il ramo di base, o il commit da cui è iniziata, quindi non è andato altro. Se il ramo adesso ha un altro nome, sceglilo nel profilo del repository. Poi metti da parte questa issue, e iniziala di nuovo.',
  },
  failedTwice: {
    'nothing changed': 'Claude ha detto due volte di avere finito, e non aveva cambiato niente.',
    'not only tests':
      "Claude doveva scrivere solo il test, e due volte ha cambiato anche dell'altro.",
    'test passes':
      'Due volte il test scritto da Claude era già verde senza la modifica, quindi non prova niente.',
    'checks red':
      'Claude ci ha provato due volte, e con la modifica non passano tutti i controlli. Qui sotto vedi il secondo tentativo.',
    'nothing given':
      'Claude ha detto due volte di avere finito, e non ha dato quello che gli avevo chiesto.',
    'still in conflict': "Due volte Claude ha lasciato una parte del conflitto com'era.",
    'too large now':
      "Due volte, con il conflitto risolto, la modifica era più grande di un'issue piccola: più di 10 file o di 400 righe.",
    'other title':
      'Due volte Claude ha scritto un titolo che non segue la regola di questo repository.',
  },
  failedNext: 'Riprendi per altri due tentativi, oppure buttala.',
  projectSafe:
    'Il tuo progetto non è cambiato: il problema è solo nella copia su cui lavora Claude.',
  gaveUp: {
    'no test':
      'Claude dice che questa issue non può avere un test. Senza, non posso vedere che è fatta: buttala, e falla a mano.',
    larger:
      "Claude dice che questa non è un'issue piccola. Buttala, e mettila in «Prossime» con un piano.",
    blocked:
      'Claude non è riuscito ad andare avanti. Qui sotto dice perché. Riprendi per farlo riprovare.',
  },

  environment: {
    ...closed,
    title: 'Prima di iniziare',
    text: {
      ...closed.text,
      'no containers':
        "Claude lavora in un ambiente chiuso, fatto con WSL, una parte di Windows. Qui manca o è vecchia. In un terminale esegui wsl --update, o wsl --install se non c'è. Poi ricontrolla. Su Linux per ora non parte nessun lavoro.",
    },
  },
};
