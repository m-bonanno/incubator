import { formatsOf } from './formats.ts';
import type { GlanceWords } from './glance-english.ts';

const { number } = formatsOf('it-IT', { day: 'numeric', month: 'short' });

export const glanceItalian: GlanceWords = {
  yours: 'Tocca a te',
  forYou: (many) => `${number(many)} per te`,
  going: (many) => `${number(many)} in corso`,
  well: (many) => `${number(many)} a posto`,
  broken: (many) => `${number(many)} non ${many === 1 ? 'va' : 'vanno'}`,
  still: (many) => `${number(many)} non ${many === 1 ? 'iniziata' : 'iniziate'}`,

  title: (many) => (many === 1 ? 'Tocca a te: 1 cosa' : `Tocca a te: ${number(many)} cose`),
  none: 'Adesso niente tocca a te',
  noneText: 'Quando qualcosa ti aspetta, lo trovi qui.',
  noneRead: 'In quello che ho potuto leggere, niente tocca a te',
  noneReadText: 'Non ho potuto leggere tutto. Quando ci riesco, qui può esserci qualcosa per te.',

  in: {
    work: 'nel «Lavoro»',
    checks: 'nei «Controlli»',
    'your ok': 'in «Il tuo OK»',
    merged: 'in «Unite e rilasciate»',
  },
  idea: "Un'idea",

  asked: (question) => `«${question}»`,
  answer: 'Rispondi',
  seeFailed: 'Vedi cosa è fallito',
  fails: (name) => `«${name}» non passa. Su GitHub leggi perché`,
  failMany: (names, others) =>
    `Non passano ${names}${others > 0 ? ` e altri ${number(others)}` : ''}. Su GitHub leggi perché`,
  failsText: 'Un controllo non passa. Su GitHub leggi perché',
  readMergeText: 'È pronta: manca solo il tuo sì',
  readSend: 'Leggi, poi mandala',
  readSendText: 'Claude ha finito: leggi cosa ha fatto',
  readIdea: 'Leggi, poi crea',
  canSolveText: "Tocca le stesse parti di un'altra modifica. Claude può metterle insieme",
  conflictText: "Tocca le stesse parti di un'altra modifica: si risolve su GitHub",
  notMerged: 'Non unita',

  asks: 'Ti fa una domanda',
  finished: 'Finita',

  meanwhile: 'Intanto',
  atWork: 'In corso',
  checksGoing: (many) => `${number(many)} PR nei controlli`,
  mergesGoing: (many) => `${number(many)} PR che si ${many === 1 ? 'sta' : 'stanno'} unendo`,
  releasesGoing: (many) => `${number(many)} ${many === 1 ? 'rilascio' : 'rilasci'} in corso`,
  idle: 'Claude adesso non sta lavorando.',
  elsewhere: 'Claude sta lavorando in un altro repository.',
  toStart: "Per iniziare, leggi un'issue qui sotto.",
};
