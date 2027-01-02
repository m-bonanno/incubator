import type { NextWords } from './next-english.ts';

export const nextItalian: NextWords = {
  title: 'Prossime',
  triage: 'Da valutare',
  nothingStarts:
    "Le brevi partono con il loro bottone, una alla volta. Le complete aspettano: la Preparazione non c'è ancora.",
  shared: (all) =>
    `L'ordine è uno solo per tutti i repository. Per vederlo e cambiarlo intero, scegli «${all}».`,
  forgets: (many) =>
    many === 1
      ? 'La sua issue esce da «Prossime»: se lo aggiungi di nuovo, la devi rimettere tu.'
      : `Le sue ${String(many)} issue escono da «Prossime»: se lo aggiungi di nuovo, le devi rimettere tu.`,
  none: "Ancora nessuna. Apri il menu di un'issue, leggila e mettila qui.",
  noneLeft: 'Niente da valutare',
  unreadable:
    "L'ordine salvato non si può leggere. Ho lasciato il file dov'è: sistemalo o toglilo, poi chiudi e riapri Monster Oven.",

  acts: (title) => `Cosa fare di «${title}»`,
  actsAt: (title, place) => `Cosa fare di «${title}», posto ${String(place)}`,
  read: 'Leggi e metti in «Prossime»…',
  change: 'Leggi, cambia misura o posto…',
  up: 'Sposta su',
  down: 'Sposta giù',
  toTriage: 'Riporta in «Da valutare»',
  place: (place) => `Posto ${String(place)}`,
  moved: (title, place) => `«${title}» ora è al posto ${String(place)}.`,
  sentBack: (title) => `«${title}» è di nuovo in «Da valutare».`,

  size: { full: 'Completa', short: 'Breve' },
  fullWaits: "Completa: aspetta la Preparazione, che non c'è ancora",
  sizeText: {
    full: 'Prima Claude scrive cosa fare e come, e tu lo approvi. Poi il lavoro.',
    short:
      'Per una correzione piccola: salta la Preparazione, e la fai partire con il suo bottone.',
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
  choice: 'La tua scelta',
  sizeLabel: 'Misura',
  alwaysFull:
    "Sempre completa, perché non l'hai scritta tu. Un'issue la può scrivere chiunque, quindi prima del lavoro vedi il piano. Per ora aspetta: la Preparazione non c'è ancora.",
  placeLabel: 'Posto',
  first: '1. Prima di tutte le altre',
  after: (place, name) => `${String(place)}. Dopo ${name}`,
  keeps:
    "Il testo che leggi qui resta salvato su questo computer. Se cambia su GitHub, l'issue torna in «Da valutare».",
  put: 'Metti in «Prossime»',
  twice: 'Se la metti in «Prossime», si può fare una seconda volta.',
  putAllTheSame: 'Metti lo stesso in «Prossime»',
  save: 'Salva',
};
