import type { Words } from './english.ts';
import { formatsOf, upperFirst } from './formats.ts';
import { ideaItalian } from './idea-italian.ts';
import { nextItalian } from './next-italian.ts';
import { runItalian } from './run-italian.ts';
import { trialItalian } from './trial-italian.ts';

const { number, time, day } = formatsOf('it-IT', { day: '2-digit', month: '2-digit' });
const howMany = (many: number, one: string, more: string) =>
  many === 0 ? `nessuna ${one}` : `${number(many)} ${many === 1 ? one : more}`;

export const italian: Words = {
  name: 'Italiano',
  language: 'Lingua',

  page: {
    all: 'Tutti',
    allTitle: 'Tutti i repository',
    repository: 'Repository',
    stations: 'Stazioni',
    add: 'Aggiungi un repository',
    first: 'Aggiungi il primo repository',
    firstText:
      "Le sue issue e le sue PR compaiono qui. Da qui puoi anche trasformare un'idea in issue. Su GitHub non cambia niente finché non premi tu.",
    notRead: 'Non ancora letto',
    notReadOf: (names) => `Non ancora letto: ${names}`,
    notReadable: 'non si legge',
    rulesNotRead:
      'Le regole su GitHub non si sono potute rileggere: un cambiamento può non vedersi ancora.',
    noState: 'Lo stato non si può leggere',
    noProfiles:
      'I profili salvati non si possono leggere. Finché è così non puoi aggiungere repository.',
    fileIs: (path) => `Il file è ${path}`,
    look: (many) => `${String(many)} da guardare`,
    lookOfPulls: (many) => `${String(many)} PR da guardare`,
    open: (issues, pulls) =>
      upperFirst(
        `${howMany(issues, 'issue aperta', 'issue aperte')}, ${howMany(pulls, 'PR aperta', 'PR aperte')}`,
      ),
    readToday: (at) => `Letto alle ${time(at)}`,
    readOn: (at) => `Letto il ${day(at)} alle ${time(at)}`,
    actionsFor: (name) => `Azioni per ${name}`,
    profile: 'Vedi il profilo',
    takeOff: 'Togli',
    takeOffTitle: (name) => `Togliere ${name}?`,
    takeOffText: 'Monster Oven dimentica il suo profilo. Su GitHub non cambia niente.',
    cancel: 'Annulla',
    close: 'Chiudi',
    back: 'Indietro',
    again: 'Riprova',
  },

  station: {
    issues: 'Issue',
    preparation: 'Preparazione',
    work: 'Lavoro',
    checks: 'Controlli',
    'your ok': 'Il tuo OK',
    merged: 'Unite e rilasciate',
  },
  does: {
    issues: "Quello che c'è da fare",
    preparation: 'Claude scrive cosa fare e come',
    work: 'Un passo alla volta, sempre provato',
    checks: 'GitHub prova la modifica',
    'your ok': 'Niente si unisce senza di te',
    merged: 'Ogni repository rilascia a modo suo',
  },
  releasesHere: {
    'by itself': 'La versione esce da sola',
    'by hand': 'La versione la fai uscire tu',
    never: 'Qui non escono versioni',
  },
  empty: {
    issues: 'Nessuna issue aperta',
    preparation: 'Niente qui',
    work: 'Niente qui',
    checks: 'Nessuna PR aperta',
    'your ok': 'Niente qui',
    merged: 'Le PR unite non si leggono ancora',
  },
  wayBack: { red: 'se è rosso', sentBack: 'se chiedi una modifica', broken: 'se si rompe' },
  cards: {
    pulls: 'PR aperte',
    rest: (many) => `Mostra le altre ${String(many)}`,
    newest: (here, total, repository) => {
      const words =
        here === 0
          ? `aperte ma non lette: ${number(total)}`
          : `qui ci sono le ${number(here)} più nuove su ${number(total)}`;
      return repository === undefined ? upperFirst(words) : `Di ${repository}, ${words}`;
    },
  },

  pull: {
    draft: 'Bozza',
    by: (author) => `di ${author}`,
    noAuthor: 'account cancellato',
    rules:
      'Secondo le regole che hai confermato e quelle che GitHub ha adesso, rilette circa ogni cinque minuti.',
    green: 'Verde',
    red: 'Rossa',
    waiting: 'In attesa',
    noCheck: 'Nessun controllo richiesto',
    unknown: 'Non si sa',
    unknownYet: 'Non si sa ancora',
    otherBranch: 'Altro ramo',
    conflict: 'In conflitto',
    cannotMerge: 'Così non si può unire',
    conflictUnknown: 'Se è in conflitto non si sa ancora',
    goesInto: (branch) => `Va nel ramo ${branch}: i suoi controlli non si guardano`,
    skipped: (names) => `Saltati: ${names}`,
    notFinished: (names) => `Non finiti: ${names}`,
    notStarted: (names) => `Non partiti: ${names}`,
    checksPassed: 'I controlli sono passati',
    checksRed: (why) => `Controlli rossi: ${why}`,
    checksWaiting: (why) => `Controlli in attesa. ${why}`,
    checksUnknown: (why) => `I controlli non si sanno: ${why}`,
    appNotTold: (names) => `GitHub non dice quale app ha risposto a ${names}`,
    notCounted: (names) => `GitHub potrebbe non contare la risposta di ${names}`,
    whyUnknown: {
      'not read': 'GitHub non ha dato i controlli di questa PR',
      'not whole': 'I controlli sono troppi, e non sono stati letti tutti',
      'merge has checks': "GitHub ha dei controlli anche sulla prova dell'unione",
      'merge not ready': "GitHub sta preparando la prova dell'unione",
      'required not told': 'GitHub non dice tutti i controlli che richiede',
    },
    failed: {
      FAILURE: 'fallito',
      ERROR: 'errore',
      CANCELLED: 'annullato',
      TIMED_OUT: 'tempo scaduto',
      ACTION_REQUIRED: 'aspetta un intervento',
      STALE: 'abbandonato',
      STARTUP_FAILURE: 'non è riuscito a partire',
    },
  },

  notReading: {
    missing:
      'gh, il programma con cui Monster Oven legge GitHub, non si trova. Installalo da cli.github.com, poi chiudi e riapri Monster Oven.',
    'signed out': 'gh non è collegato al tuo account GitHub. Esegui gh auth login in un terminale.',
    refused: "GitHub non accetta l'accesso di gh. Esegui gh auth login in un terminale.",
    'bad configuration':
      'gh non riesce a leggere la sua configurazione. Prova gh auth status in un terminale: ti dice quale file non va.',
    'no network': 'GitHub non si raggiunge. Monster Oven riprova da solo ogni minuto.',
    'no answer': 'GitHub non ha risposto in tempo. Monster Oven riprova da solo ogni minuto.',
    unexpected:
      "L'ultima lettura di issue e PR non è riuscita, e Monster Oven non sa perché. Riprova da solo ogni minuto.",
    'not found':
      'GitHub non trova più questo repository: può essere stato cancellato, o il tuo account non può più vederlo.',
  },
  limitOver: (until) =>
    `Le letture che GitHub permette sono finite. Monster Oven ricomincia da solo ${until === undefined ? 'più tardi' : `dalle ${time(until)}`}.`,
  resting: (until) =>
    `Restano poche letture di GitHub per quest'ora. Monster Oven ricomincia da solo dalle ${time(until)}.`,

  problem: {
    missing:
      'gh, il programma con cui Monster Oven legge GitHub, non si trova. Installalo da cli.github.com. Se poi «Riprova» non basta, chiudi e riapri Monster Oven.',
    'signed out':
      'gh non è collegato al tuo account GitHub. Esegui gh auth login in un terminale, poi riprova.',
    refused:
      "GitHub non accetta l'accesso di gh. Esegui gh auth login in un terminale, poi riprova.",
    'bad configuration':
      'gh non riesce a leggere la sua configurazione. Prova gh auth status in un terminale: ti dice quale file non va.',
    'no network': 'GitHub non si raggiunge. Controlla la connessione, poi riprova.',
    'no answer': 'GitHub non ha risposto in tempo. Controlla la connessione, poi riprova.',
    unexpected:
      'La lettura da GitHub non è riuscita, e Monster Oven non sa perché. Riprova tra poco.',
    'not found':
      'GitHub non trova più questo repository: può essere stato cancellato, o il tuo account non può più vederlo.',
    'not listed': "Questo repository non è più nell'elenco. Torna indietro e sceglilo di nuovo.",
    'look again': 'Ho riletto le regole da GitHub: controllale e conferma di nuovo.',
    unreadable:
      'I profili salvati non si possono leggere: finché è così non se ne può aggiungere, cambiare o togliere nessuno.',
    'not written':
      'I profili non si sono potuti scrivere sul disco, e niente è cambiato. Prova di nuovo.',
    'to confirm':
      'Le regole di questo repository sono cambiate su GitHub: riconfermale, poi torna qui.',
    'no journal':
      'Il diario non si può usare: per sicurezza non parte nulla. La prima pagina dice perché.',
    'not ready': 'Claude non è ancora pronto su questo computer.',
    'moved on': "Intanto è andata avanti: eccola com'è adesso.",
    private: "Nelle issue c'è un dato privato: prima decidi cosa farne.",
    'not saved': 'Non si è potuto scrivere sul disco, e niente è cambiato. Riprova.',
    'not open': 'Su GitHub questa issue non è più aperta: è stata chiusa, cancellata o spostata.',
    'read again': "Questo testo va riletto prima di scegliere. Torna indietro e riapri l'issue.",
    'other order': "L'ordine intanto è cambiato: guarda com'è adesso, poi riprova.",
    'too many': 'Di questo repository ce ne sono già cento: prima togline qualcuna.',
    'unreadable next': "L'ordine salvato non si può leggere: finché è così non si può cambiare.",
    'no environment': "L'ambiente chiuso non è pronto: prima preparalo, da questa pagina.",
    'already trying':
      'Stanno già girando i controlli di un repository: aspetta che finiscano, o fermali.',
    'no checks':
      'Nessuno ha ancora confermato quali controlli di questo repository girano qui. Senza, non potrei vedere se il lavoro va bene.',
    'no test':
      'Nessuno dei controlli confermati si chiama «test». Senza, non potrei vedere se il lavoro va bene.',
    full: "Per ora partono solo le issue brevi. Una completa aspetta la Preparazione, che non c'è ancora.",
    'at work':
      "Claude fa un'issue alla volta, e adesso ne sta facendo un'altra. Aspetta che finisca, o mettila in pausa dal Lavoro.",
    'has work': "Per questa issue c'è già un lavoro: di' se riprendere da dov'era.",
    'text changed':
      "Il suo testo è cambiato su GitHub da quando l'hai letta, quindi non è partito niente. È di nuovo in «Da valutare»: leggila, e rimettila.",
    'other checks':
      'I controlli del repository vanno riletti. Torna indietro e riapri questa pagina.',
    broken: 'Il motore non ha risposto come doveva. Riprova.',
  },
  problemLimit: (until) =>
    `Le letture che GitHub permette sono finite. ${until === undefined ? 'Riprova più tardi.' : `Si può riprovare dalle ${time(until)}.`}`,

  choose: {
    sentence: 'Scegli tra quelli del tuo account GitHub.',
    how: 'Scrivi una parte del nome, poi scegli.',
    search: 'Cerca per nome',
    noMatch: 'Nessun repository con questo nome.',
    reading: 'Leggo i tuoi repository…',
    notWhole:
      "Questo elenco non è completo: un'organizzazione chiede di accedere con il suo single sign-on, e finché non lo fai GitHub non mostra i suoi repository.",
    none: 'Questo account non ha nessun repository.',
    whyNot: {
      added: 'già aggiunto',
      archived: 'archiviato',
      'no issues': 'le issue sono spente',
      'no pull requests': 'le pull request sono spente',
      empty: 'vuoto',
      'cannot write': 'il tuo account non può scriverci',
    },
  },

  form: {
    titleNew: (name) => `Aggiungi ${name}`,
    titleAdded: (name) => `Il profilo di ${name}`,
    sentence: 'Controlla come funziona, poi confermi tutto insieme.',
    readingRepository: 'Leggo le regole di questo repository…',
    readingBranch: 'Leggo le regole di questo ramo',
    toCheck: 'Da controllare',
    toldByGitHub: 'Dette da GitHub',
    origin: { 'to choose': 'Scegli tu', supposed: 'Supposto', chosen: 'Scelto da te' },
    pick: 'Scegli',
    base: 'Ramo di base',
    baseDefault: 'È quello predefinito su GitHub.',
    baseGone: (name) => `Il ramo «${name}» non è più su GitHub.`,
    baseRenamed: (from, to) => `Su GitHub «${from}» ora si chiama «${to}».`,
    searchBranch: 'Cerca un ramo',
    noBranch: 'Nessun ramo con questo nome.',
    way: 'Come si unisce',
    ways: {
      squash: 'Un commit per PR',
      merge: 'Commit di unione',
      rebase: 'Tutti i commit, in fila',
    },
    waysAllowed: (many) => `GitHub permette ${String(many)} modi.`,
    waysPerhaps: (many) =>
      `Il repository permette ${String(many)} modi, ma questo ramo potrebbe vietarne qualcuno.`,
    wayPerhaps: 'Questo ramo potrebbe vietarlo: non si sa.',
    release: 'Quando esce una versione',
    releases: { 'by itself': "Da sola, dopo un'unione", 'by hand': 'A mano', never: 'Mai' },
    workflow: 'Workflow che rilascia',
    pickWorkflow: 'Scegli il workflow',
    workflowOff: (file) => `${file}, spento`,
    signs: {
      notTold: 'Non si sa quali workflow ci sono.',
      byItself: (file) => `C'è un workflow di rilascio: ${file}.`,
      notByMerge: (file) => `C'è un workflow di rilascio che un'unione non avvia: ${file}.`,
      off: (file) => `C'è un workflow di rilascio, ma è spento: ${file}.`,
      noWorkflow: 'Nessun workflow su questo ramo.',
      tool: (file) => `C'è il file di uno strumento di rilascio: ${file}.`,
      released: 'Ci sono già dei tag o delle versioni.',
      none: 'Nessun segno di un rilascio.',
    },
    otherChecks: 'Altri controlli',
    checksThatCount: 'Controlli che contano',
    checksCount: 'Contano come quelli di GitHub.',
    checksNone: 'GitHub non ne richiede. Questi si sono visti sulle ultime PR.',
    checksPerhaps: 'GitHub potrebbe richiederne altri: per ora non si sa.',
    addCheck: 'Aggiungi un controllo',
    requiredChecks: 'Controlli richiesti',
    seeChecks: (many) => (many === 1 ? 'Vedi il controllo' : `Vedi i ${String(many)} controlli`),
    app: (id) => `App numero ${String(id)}`,
    neverGreen: 'Nessuna PR di questo repository sarà detta verde.',
    approvals: 'Approvazioni richieste',
    upToDate: 'Da aggiornare prima di unire',
    account: 'Cosa puoi fare tu',
    accounts: { administrator: 'Amministratore', write: 'Scrivere', none: 'Non puoi scrivere' },
    yes: 'Sì',
    no: 'No',
    noWay: 'Nessuno',
    noChecks: 'Nessuno',
    noApprovals: 'Nessuna',
    unknown: 'Non si sa',
    atLeast: (many) => `Almeno ${String(many)}`,
    protection: {
      none: 'Il ramo non ha protezioni.',
      'not offered':
        'GitHub non offre protezioni per questo repository: è privato, su un piano gratuito.',
      'partly hidden':
        'Il tuo account non può vedere tutte le protezioni: quello che manca qui sotto non si sa.',
      unknown:
        'GitHub ha dato una risposta che Monster Oven non conosce: le protezioni non si sanno tutte. Finché è così, nessuna PR sarà detta verde.',
    },
    notHandled: 'Presente, ma non gestito',
    ruleNotHandled: (name) => `${name}: la regola c'è, ma Monster Oven non la gestisce.`,
    settingNotHandled: (name) => `${name}: l'impostazione c'è, ma Monster Oven non la gestisce.`,
    mayRefuse: "GitHub potrebbe rifiutare l'unione.",
    rules: {
      branch_name_pattern: 'Nome dei rami',
      code_scanning: 'Analisi del codice',
      commit_author_email_pattern: "Email dell'autore dei commit",
      commit_message_pattern: 'Messaggio dei commit',
      committer_email_pattern: 'Email di chi fa i commit',
      copilot_code_review: 'Revisione di Copilot',
      creation: 'Creazione del ramo limitata',
      deletion: 'Cancellazione del ramo limitata',
      file_extension_restriction: 'Tipi di file vietati',
      file_path_restriction: 'Percorsi di file vietati',
      max_file_path_length: 'Lunghezza dei percorsi di file',
      max_file_size: 'Dimensione dei file',
      merge_queue: 'Coda di unione',
      non_fast_forward: 'Push forzati vietati',
      required_deployments: 'Pubblicazioni richieste',
      required_signatures: 'Commit firmati',
      update: 'Aggiornamenti del ramo limitati',
      workflows: 'Workflow richiesti',
      enforce_admins: 'Regole valide anche per gli amministratori',
      lock_branch: 'Ramo in sola lettura',
      required_conversation_resolution: 'Conversazioni da risolvere',
      restrictions: 'Persone che possono scrivere sul ramo',
      bypass_pull_request_allowances: 'Persone che possono saltare la PR',
      dismiss_stale_reviews: 'Approvazioni annullate da un nuovo push',
      dismiss_stale_reviews_on_push: 'Approvazioni annullate da un nuovo push',
      dismissal_restrictions: 'Persone che possono annullare le approvazioni',
      require_code_owner_review: 'Approvazione dei responsabili del codice',
      require_code_owner_reviews: 'Approvazione dei responsabili del codice',
      require_last_push_approval: "Approvazione dell'ultimo push",
      required_review_thread_resolution: 'Conversazioni da risolvere',
      required_reviewers: 'Revisori richiesti',
    },
    confirm: 'Conferma',
    confirmNew: 'Conferma e aggiungi',
    notYet: {
      'no base': 'Prima scegli un ramo che esiste',
      'cannot write': 'Il tuo account non può scrivere in questo repository',
      'no way left': 'GitHub non permette nessun modo di unire su questo ramo',
      'no way chosen': 'Prima scegli come si unisce',
      'no release': 'Prima scegli quando esce una versione',
      'no workflow': 'Prima scegli il workflow che rilascia',
      'way not allowed': 'Prima scegli come si unisce',
      'check not offered': 'Prima scegli di nuovo i controlli',
    },
    next: 'Cosa succede dopo',
    nextText:
      "Vedi le sue issue e le sue PR, e puoi trasformare un'idea in issue. Claude può farne una breve su questo computer. Per ora su GitHub non ne va niente, e da qui non si unisce niente.",
    leave: 'Se esci adesso',
    leaveAdded: 'Resta il profilo che hai confermato.',
    leaveNew: 'Non si aggiunge niente. Su GitHub non cambia nulla.',
  },

  changed: {
    chip: 'Da riconfermare',
    mark: 'regole da riconfermare',
    toConfirm: 'Regole da riconfermare',
    toConfirmOf: (name) => `${name}: regole da riconfermare`,
    held: (many) =>
      `Su GitHub ${many === 1 ? 'è cambiata 1 regola' : `sono cambiate ${String(many)} regole`}. Finché non confermi, qui non parte niente di nuovo e niente si unisce.`,
    see: 'Leggi cosa è cambiato',
    title: (name) => `Le regole di ${name} sono cambiate`,
    sentence: 'Su GitHub non sono più come le avevi confermate.',
    asBefore: 'Su GitHub è tornato tutto come lo avevi confermato: non devi riconfermare niente.',
    count: (many) => (many === 1 ? '1 regola cambiata' : `${String(many)} regole cambiate`),
    before: 'Prima',
    now: 'Adesso',
    until:
      'Finché non confermi, in questo repository non parte niente di nuovo e niente si unisce. Issue e PR si leggono ancora.',
    goesAway: "Se su GitHub torna tutto come prima, l'avviso si toglie da solo.",
    confirm: 'Conferma le regole nuove',
    open: 'Apri su GitHub',
    defaultBranch: 'Ramo predefinito su GitHub',
    baseGone: 'Non è più su GitHub: scegli un altro ramo',
    baseRenamed: (to) => `Ora si chiama «${to}»`,
    added: (names) => `Nuovi: ${names}`,
    gone: (names) => `Tolti: ${names}`,
    otherValue: (names) => `Con un altro valore: ${names}`,
    workflowGone: 'Il workflow non è più su questo ramo',
    workflowOff: 'Il workflow è spento',
    canRelease: (files) => `C'è qualcosa di nuovo che può rilasciare: ${files}`,
  },

  journal: {
    damaged:
      'Il diario è rovinato e non si legge. Per sicurezza non parte nulla. Puoi metterlo da parte e ricominciare da quello che dice GitHub: il file resta sul computer, ma i tuoi sì andranno ridati.',
    newer:
      'Il diario è stato scritto da una versione più nuova di Monster Oven. Per sicurezza non parte nulla. Apri quella versione.',
    unavailable:
      "Il diario non si può aprire o scrivere. Per sicurezza non parte nulla. Controlla che il disco non sia pieno e che la cartella dell'app si possa scrivere.",
    'led elsewhere':
      'Un altro motore di Monster Oven sta ancora usando il diario. Per sicurezza non parte nulla. Quando avrà finito, questo andrà avanti da solo.',
    setAside: 'Metti da parte',
  },

  idea: ideaItalian,
  next: nextItalian,
  run: runItalian,
  trial: trialItalian,

  stopped: {
    failed: {
      title: 'Il motore non è partito',
      text: "Senza il motore Monster Oven non può mostrare nulla. Prova ad avviarlo di nuovo. Se non basta, chiudi la finestra e riapri l'app: il motivo è scritto nel terminale.",
    },
    lost: {
      title: 'Il motore si è fermato',
      text: 'Quello che vedevi non è più aggiornato. Avvialo di nuovo per continuare.',
    },
    start: 'Avvia di nuovo',
  },
};
