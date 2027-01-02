import type { NextWords } from './next-english.ts';

export const nextItalian: NextWords = {
  title: 'Prossime',
  triage: 'Da valutare',
  chosen:
    'Quelle che hai scelto, nel tuo ordine. Claude ne fa una alla volta, e nessuna parte da sola.',
  waitNow: (title) =>
    `Quelle che hai scelto, nel tuo ordine. La prossima la inizi quando Claude ha finito «${title}», o se la metti in pausa.`,
  triageText: 'Leggine una: da lì la inizi, o la metti in «Prossime».',
  triageBusy: 'Leggine una, e mettila in «Prossime».',
  readStart: 'Leggi, poi inizia',
  readChoose: 'Leggi, poi scegli',
  shared: (all) =>
    `L'ordine è uno solo per tutti i repository. Per vederlo e cambiarlo intero, scegli «${all}».`,
  forgets: (many) =>
    many === 1
      ? 'La sua issue esce da «Prossime»: se lo aggiungi di nuovo, la devi rimettere tu.'
      : `Le sue ${String(many)} issue escono da «Prossime»: se lo aggiungi di nuovo, le devi rimettere tu.`,
  none: 'Ancora nessuna.',
  chooseOne: 'Ancora nessuna. Scegline una qui sotto.',
  noneLeft: 'Niente da valutare',
  unreadable:
    "L'ordine salvato non si può leggere. Ho lasciato il file dov'è: sistemalo o toglilo, poi chiudi e riapri Monster Oven.",

  acts: (title) => `Cosa fare di «${title}»`,
  change: 'Leggi, cambia la tua scelta…',
  up: 'Sposta su',
  down: 'Sposta giù',
  toTriage: 'Riporta in «Da valutare»',
  movedFirst: (title) => `«${title}» ora è prima di tutte.`,
  movedAfter: (title, other) => `«${title}» ora è dopo «${other}».`,
  putDone: (title) => `«${title}» è in «Prossime».`,
  sentBack: (title) => `«${title}» è di nuovo in «Da valutare».`,

  size: { full: 'Con un piano', short: 'Breve' },
  fullWaits: "Aspetta la Preparazione, che non c'è ancora",
  sizeText: {
    full: "Prima Claude scrive un piano, e tu lo approvi. Questa parte non c'è ancora: per ora può solo aspettare in «Prossime».",
    short: 'Per una correzione piccola, senza un piano.',
  },
  changed: 'Testo cambiato',
  changedText: 'Era in «Prossime», poi il suo testo è cambiato su GitHub. Rileggila.',

  byYou: (name) => `${name}, scritta da te`,
  by: (name, author) => `${name}, scritta da ${author}`,
  byNobody: (name) => `${name}, scritta da un account cancellato`,
  reading: "Leggo l'issue da GitHub…",
  text: "Il testo dell'issue",
  noText: 'Non ha un testo, solo il titolo.',
  comments: 'I commenti non sono qui: li trovi su GitHub.',
  onGitHub: 'Apri su GitHub',
  choice: 'Che cosa ne fai?',
  sizeLabel: 'Come la fa Claude',
  alwaysFull:
    "Sempre con un piano, perché non l'hai scritta tu. Un'issue la può scrivere chiunque, quindi prima del lavoro vedi il piano. Questa parte non c'è ancora: per ora può solo aspettare in «Prossime».",
  startText: 'Prima ti mostro che cosa succede. Parte solo dopo un altro sì.',
  oneAtWork: (title) =>
    `Claude sta facendo «${title}», e ne fa una alla volta. Questa la inizi dopo, da «Prossime», o adesso se metti in pausa l'altra.`,
  orLater: 'Oppure più tardi',
  placeLabel: 'Posto in «Prossime»',
  first: 'Prima di tutte',
  after: (title) => `Dopo «${title}»`,
  keeps: 'Se il testo cambia su GitHub, ti chiedo di rileggerlo.',
  put: 'Metti in «Prossime»',
  twice: 'Se vai avanti, si può fare una seconda volta.',
  putAllTheSame: 'Metti lo stesso in «Prossime»',
  save: 'Salva',
};
