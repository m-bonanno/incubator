import { formatsOf } from './formats.ts';
import { ideaItalian } from './idea-italian.ts';
import type { TrialWords } from './trial-english.ts';

const { time, day } = formatsOf('it-IT', { day: 'numeric', month: 'short' });
const closed = ideaItalian.environment;

export const trialItalian: TrialWords = {
  open: 'Prova i suoi controlli',
  title: (name) => `I controlli di ${name}`,
  sentence: 'Quelli scritti nel repository. Girano qui, su una copia dei suoi file.',

  row: 'I suoi controlli',
  rowText: 'I comandi che il repository ha scritto per controllarsi da solo.',
  rowChosen: (names) => `Qui girano: ${names}`,
  rowSee: 'Vedili e provali',

  safe: 'Che cosa possono raggiungere',
  safeText:
    'Girano in un ambiente chiuso. Non vedono questo computer, né i tuoi accessi, né internet. I pacchetti si scaricano prima, solo da npm, e i loro script di installazione non partono.',
  stays: 'Che cosa resta',
  staysText:
    'Quello che stampano resta su questo computer, finché non chiudi Monster Oven. La copia si cancella alla fine, o quando chiudi Monster Oven. Se il programma si interrompe di colpo, alla prossima apertura.',

  choose: 'Quali faccio girare?',
  chooseText: 'Ho segnato quelli che dal nome sembrano controlli. Confermi una volta sola.',
  chooseAgain: 'Sono segnati quelli che hai confermato.',
  chooseLabel: 'Comandi del suo package.json',
  chooseNone: 'Segnane almeno uno.',
  confirm: 'Conferma',
  reading: 'Leggo i controlli da GitHub…',
  noScripts:
    "Questo progetto non ha comandi per controllarsi da solo. Si scrivono nel suo file package.json. Quando su GitHub ce n'è uno, torna qui.",
  cannot: {
    'no branch': "Il ramo del suo profilo non c'è più su GitHub. Scegline un altro nel profilo.",
    'not node':
      'Per ora so provare solo i progetti fatti con JavaScript e npm, e questo non sembra uno di quelli. Non devi fare niente: il resto di Monster Oven funziona lo stesso.',
    'no lockfile':
      'Qui manca il file package-lock.json, che dice quali pacchetti scaricare. Il progetto può crearlo con npm install. Quando è su GitHub, torna qui. I progetti che usano pnpm o yarn per ora non si possono provare.',
    'not readable':
      "Il file package.json, dove sono scritti i suoi comandi, non si può leggere. Forse c'è un errore dentro. Quando è corretto su GitHub, torna qui.",
  },

  ready: 'Da provare',
  readyText: (names) => `Girano questi, uno dopo l'altro: ${names}.`,
  try: 'Prova i controlli',
  toIssue: "Torna all'issue",
  again: 'Prova di nuovo',
  change: 'Cambia i controlli',
  stop: 'Ferma',

  running: 'I controlli girano',
  stopping: 'Li sto fermando…',
  now: (name) => `Adesso: ${name}`,
  goesOn: 'Puoi uscire da questa pagina: vanno avanti finché Monster Oven è aperto.',
  result: {
    green: 'Tutti verdi',
    red: "C'è del rosso",
    unclear: "Non si sa com'è andata",
    stopped: 'Fermati',
    'not begun': 'I controlli non sono partiti',
  },
  today: (at) => `oggi alle ${time(at)}`,
  on: (at) => `il ${day(at)} alle ${time(at)}`,
  onCommit: (commit, base) => `sul commit ${commit} di ${base}`,
  tried: (when, on) => `Provati ${when}${on === undefined ? '' : ` ${on}`}.`,
  cut: (when) =>
    `${when} i controlli si sono interrotti: Monster Oven si è chiuso prima della fine. Non si sa com'è andata.`,
  see: 'Vedili',

  copy: 'Copia dei file',
  packages: 'Pacchetti da npm',
  is: {
    waiting: 'Aspetta',
    running: 'In corso',
    green: 'Verde',
    red: 'Rosso',
    'too long': 'Tempo scaduto',
    stopped: 'Fermato',
    unclear: 'Non si sa',
    'not run': 'Non partito',
  },
  done: 'Fatto',
  failed: 'Non riuscito',
  took: (ms) => {
    const seconds = Math.floor(ms / 1_000);
    if (seconds === 0) return 'meno di 1 s';
    const minutes = Math.floor(seconds / 60);
    return minutes === 0
      ? `${String(seconds)} s`
      : `${String(minutes)} min e ${String(seconds % 60)} s`;
  },
  maybeClosed:
    "Può essere rosso anche solo per l'ambiente chiuso: lì dentro non c'è internet, e gli script di installazione dei pacchetti non partono.",
  printed: 'La fine di quello che ha stampato',
  printedNothing: 'Non ha stampato niente.',

  trouble: {
    'no branch': "Il ramo del suo profilo non c'è più su GitHub.",
    'too large': 'Il repository è troppo grande per copiarlo qui.',
    'no lockfile': "Accanto al suo package.json non c'è un package-lock.json.",
    'other packages':
      "Alcuni suoi pacchetti non vengono dall'indirizzo di npm. Per ora non li scarico.",
    'not copied': "I file non si sono potuti mettere nell'ambiente chiuso. Riprova.",
  },

  environment: {
    ...closed,
    title: 'Prima di provarli',
    text: {
      ...closed.text,
      'not known': "Controllo se c'è l'ambiente chiuso…",
      'no containers':
        "I controlli girano in un ambiente chiuso, fatto con WSL, una parte di Windows. Qui manca o è vecchia. In un terminale esegui wsl --update, o wsl --install se non c'è. Poi ricontrolla. Su Linux per ora non si possono provare.",
      'not prepared':
        'I controlli girano in un ambiente chiuso su questo computer. Per prepararlo ci vogliono qualche minuto e circa 1 GB di disco. Dopo un aggiornamento di Monster Oven può servire rifarlo.',
    },
  },
};
