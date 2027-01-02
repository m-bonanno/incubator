import { formatsOf } from './formats.ts';
import type { IdeaWords } from './idea-english.ts';

const { number, time, day } = formatsOf('it-IT', { day: 'numeric', month: 'numeric' });
const issues = (many: number) => `${number(many)} issue`;

export const ideaItalian: IdeaWords = {
  new: 'Nuova idea',
  newFor: (name) => `Nuova idea per ${name}`,
  newSentence: 'Scrivila con parole tue. Claude la trasforma in issue.',
  forWhich: 'Per quale repository',
  pick: 'Scegli un repository',
  toConfirm: (name) => `${name} (regole da riconfermare)`,
  yours: 'La tua idea',
  yoursText: 'Che cosa vuoi, e perché ti serve. Se non sai una cosa, scrivilo.',
  begin: 'Parlane con Claude',
  missing: {
    claude: 'Prima Claude deve essere pronto: guarda qui sopra.',
    repository: 'Prima scegli un repository.',
    text: 'Prima scrivi la tua idea.',
    shorter: 'Prima accorcia la tua idea.',
  },
  inTheEnd: 'Claude ti fa qualche domanda. Su GitHub non va niente finché non hai letto le issue.',
  tooLong: (here, most) =>
    `Troppo lungo: ${number(here)} caratteri, e il massimo è ${number(most)}.`,

  list: 'Idee in corso',
  open: 'Apri',
  resume: 'Riprendi',
  unreadable: "Un'idea salvata non si può leggere. L'ho lasciata dov'è.",
  folderIs: (path) => `La cartella è ${path}`,
  line: {
    first: 'Claude legge il repository',
    thinks: 'Claude ci pensa',
    waits: 'In attesa: Claude è su un altro lavoro',
    held: 'Si è fermata',
    question: 'Una domanda ti aspetta',
    toRead: (many) =>
      many === 0 ? 'Niente da creare: leggi perché' : `${issues(many)} da leggere`,
    creating: (many) => (many === 1 ? "L'issue sta nascendo" : 'Le issue stanno nascendo'),
    waitsGitHub: 'Aspetto GitHub',
    created: (many) => (many === 1 ? 'È nata 1 issue' : `Sono nate ${issues(many)}`),
  },

  sentence: (name) => `Idea per ${name}. Puoi uscire e riprendere quando vuoi.`,
  decided: 'Già deciso',
  throwAway: "Butta l'idea…",
  throwAwayTitle: 'Buttare questa idea?',
  throwAwayText:
    'Quello che hai scritto e risposto si cancella da questo computer. Quello che è già su GitHub resta lì.',
  throwAwayAct: 'Butta',
  takeOffText:
    'Le sue idee si fermano dove sono e restano qui. Su GitHub non nasce più niente da loro. Possono andare avanti se lo aggiungi di nuovo.',
  canGoOn: "Può andare avanti da dov'era.",
  move: "Sposta lì l'idea",
  moveText:
    "Puoi spostare l'idea su un altro repository. Claude legge quello, poi prepara di nuovo le issue da quello che hai deciso.",

  firstLong:
    'Claude legge i file e le issue del repository. Per la prima domanda può volerci qualche minuto.',
  thinksLong: 'Claude pensa a cosa viene dopo.',
  waitsLong: 'Claude è su un altro lavoro: questa idea va avanti da sola quando quello è finito.',
  goesOn: 'Puoi uscire da questa pagina: va avanti da sola finché Monster Oven è aperto.',

  question: (at) => `Domanda ${String(at)}`,
  recommended: (answer) => `${answer} (consigliata)`,
  why: (why) => `Perché consiglio la prima: ${why}`,
  other: "Un'altra risposta",
  otherText: 'La scrivi tu, qui sotto.',
  answer: 'La tua risposta',
  answerText: 'Anche per aggiungere qualcosa a quella che hai scelto.',
  send: 'Manda la risposta',
  enoughText:
    'Hai già deciso abbastanza? Preparo le issue senza questa risposta. Le leggi prima che nascano.',
  enough: 'Prepara le issue',

  issues: 'Issue di questa idea',
  toRead: (many) => `${issues(many)} da leggere`,
  toReadText: (many) =>
    many === 1
      ? 'Leggila. Se va bene la creo su GitHub, e la trovi in «Da valutare». Claude non la inizia da solo.'
      : 'Leggile. Se vanno bene le creo su GitHub, e le trovi in «Da valutare». Claude non le inizia da solo.',
  nothing: 'Niente da creare',
  after: (titles) => `Dopo ${titles}`,
  alone: 'Si può iniziare subito',
  create: (many) => (many === 1 ? "Crea l'issue" : `Crea le ${issues(many)}`),
  createRest: (many) =>
    many === 1 ? 'Crea quella che manca' : `Crea le ${number(many)} che mancano`,
  change: 'Vuoi cambiare qualcosa?',
  changeText: (many) =>
    many === 1
      ? "Dillo con parole tue. L'issue torna qui, da rileggere."
      : 'Dillo con parole tue. Le issue tornano qui, da rileggere.',
  askChange: (many) =>
    many === 0
      ? 'Chiedi la modifica'
      : many === 1
        ? 'Chiedi a Claude di cambiarla'
        : 'Chiedi a Claude di cambiarle',
  changeAsked: 'Hai chiesto di cambiare',
  there: "C'era già",
  thereClosed: 'chiusa',

  privateTitle: (many) =>
    many === 1 ? 'Ho trovato un dato privato' : `Ho trovato ${number(many)} dati privati`,
  privateText: 'Non ho creato niente. Le issue le legge chiunque veda il repository. Decidi tu.',
  privateKind: {
    email: 'Un indirizzo email',
    phone: 'Un numero di telefono',
    secret: 'Una password o una chiave',
    path: 'Una cartella di un computer',
    computer: 'Il nome di questo computer o di chi lo usa',
  },
  takeOut: 'Toglilo',
  takeOutWords: (found) =>
    `Togli dalle issue questi dati privati, e lascia il resto com'è: ${found}`,
  notPrivate: (many) =>
    many === 1 ? "Non è privato: crea l'issue" : 'Non è privato: crea le issue',

  creating: (many) =>
    many === 1 ? "Creo l'issue su GitHub." : "Creo le issue su GitHub, una dopo l'altra.",
  creationWaits: {
    answer: 'GitHub ci mette più del solito a rispondere. Lo aspetto.',
    certainty:
      'Una richiesta a GitHub si è interrotta, e quella issue può ancora arrivare. Aspetto circa mezzo minuto, poi guardo: così non nasce due volte.',
    github: 'Continuo a provare da solo. Nessuna issue nasce due volte.',
  },
  lastOne: "Guardo solo se l'issue che era in viaggio è arrivata su GitHub. Non ne nascono altre.",
  created: (many) => (many === 1 ? 'È nata 1 issue' : `Sono nate ${issues(many)}`),
  createdText: (many) =>
    many === 1
      ? 'È su GitHub, in «Da valutare». Non comincia da sola.'
      : 'Sono su GitHub, in «Da valutare». Nessuna comincia da sola.',
  openOnGitHub: (name) => `Apri ${name}`,
  done: 'Fatto',
  doneText: (many) =>
    `L'idea sparisce da qui. ${many === 1 ? "L'issue resta" : 'Le issue restano'} su GitHub.`,

  trouble: {
    limit: 'Il tuo piano Claude ha raggiunto il limite.',
    'signed out': "Claude ti chiede di rifare l'accesso.",
    unreachable: 'Claude non si raggiunge. Controlla la connessione, poi riprendi.',
    'no model': "Il tuo piano Claude non ha il modello dell'intervista, Opus.",
    'no session':
      "L'intervista non si può riprendere da dov'era. Riprendi: ricomincia da quello che hai deciso.",
    'too long': 'Claude non ha finito in tempo. Riprendi: le tue risposte ci sono tutte.',
    unexpected: 'Claude si è fermato, e Monster Oven non sa perché. Riprendi per riprovare.',
    'no skill': "Nell'ambiente chiuso manca l'intervista (grill-me), quindi non può cominciare.",
    'not ready': 'Claude non è pronto su questo computer.',
    'not written': 'Il diario non si è potuto scrivere, quindi non ho fatto niente. Riprova.',
    'not filled':
      "I file del repository non si sono potuti mettere nell'ambiente chiuso. Riprendi per riprovare.",
    'too large': "Il repository è troppo grande per l'intervista.",
    'no question': 'Claude ha risposto due volte senza una domanda per te. Riprendi per riprovare.',
    'not created':
      'GitHub non ha creato questa issue. Non si è perso niente: riprova, o guarda il repository su GitHub.',
    'not listed':
      'Il suo repository non è più in Monster Oven, quindi questa idea è ferma. Per andare avanti lì, aggiungilo di nuovo.',
  },
  limitUntil: (until) =>
    `Il tuo piano Claude ha raggiunto il limite. Puoi riprendere dalle ${time(until)} del ${day(until)}.`,

  environment: {
    title: 'Prima di cominciare',
    text: {
      'not known': 'Controllo se Claude è pronto…',
      'no containers':
        "Claude lavora in un ambiente chiuso, fatto con WSL, una parte di Windows. Qui manca o è vecchia. In un terminale esegui wsl --update, o wsl --install se non c'è. Poi ricontrolla. Su Linux per ora le idee non ci sono.",
      'not prepared':
        "Claude lavora in un ambiente chiuso su questo computer, dove vede un solo repository e nient'altro. Per prepararlo ci vogliono qualche minuto e circa 1 GB di disco. Dopo un aggiornamento di Monster Oven può servire rifarlo.",
      'made for another':
        "Un ambiente chiuso c'è già, ma per un'altra versione di Monster Oven: a questa ne serve uno nuovo. Ci vogliono qualche minuto e circa 1 GB di disco.",
      preparing: "Preparo l'ambiente chiuso. Può volerci qualche minuto.",
      'preparing failed':
        "L'ambiente chiuso non si è potuto preparare. Controlla la connessione e lo spazio sul disco, poi riprova.",
      'signed out':
        'Accedi a Claude con il suo comando: si apre una finestra, e segui quello che ti dice. Monster Oven non vede mai la tua password.',
      'signing in':
        "Finisci nella finestra che si è aperta. Se il browser non si apre da solo, tieni premuto Ctrl e fai clic sull'indirizzo in quella finestra, o copialo nel tuo browser. Se il browser ti dà un codice, incollalo nella finestra e premi Invio. Poi questa pagina va avanti da sola. Per smettere, chiudi la finestra.",
      unexpected: "L'ambiente chiuso non ha risposto come doveva. Ricontrolla tra poco.",
    },
    prepare: "Prepara l'ambiente",
    signIn: 'Accedi a Claude',
    look: 'Ricontrolla',
  },
};
