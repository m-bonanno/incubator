import type { Failure, FailureKind, PullState, WhyUnknown } from '@monster-oven/core';

type Words<T extends string> = Readonly<Record<T, string>>;

/** GitHub's words that say why a check did not pass. */
const FAILED: Readonly<Partial<Record<string, string>>> = {
  FAILURE: 'fallito',
  ERROR: 'errore',
  CANCELLED: 'annullato',
  TIMED_OUT: 'tempo scaduto',
  ACTION_REQUIRED: 'aspetta un intervento',
  STALE: 'abbandonato',
  STARTUP_FAILURE: 'non è riuscito a partire',
};

const listed = (names: readonly string[] = []) => names.join(', ');

const UNKNOWN: Words<Exclude<WhyUnknown, 'app not told' | 'not counted'>> = {
  'not read': 'Non si sa: GitHub non ha dato i controlli di questa PR',
  'not whole': 'Non si sa: i controlli sono troppi, e non sono stati letti tutti',
  'merge has checks': "Non si sa: GitHub ha dei controlli anche sulla prova dell'unione",
  'merge not ready': "Non si sa ancora: GitHub sta preparando la prova dell'unione",
  'required not told': 'Non si sa: GitHub non dice tutti i controlli che richiede',
};

export function stateWords(state: PullState): string {
  switch (state.is) {
    case 'green':
      return state.skipped.length === 0 ? 'Verde' : `Verde. Saltati: ${listed(state.skipped)}`;
    case 'red':
      return `Rossa: ${listed(state.failed.map(({ name, word }) => `${name} (${FAILED[word] ?? word})`))}`;
    case 'waiting': {
      const running = state.running.length === 0 ? '' : `: ${listed(state.running)}`;
      const missing =
        state.notStarted.length === 0 ? '' : `. Non partiti: ${listed(state.notStarted)}`;
      return `In attesa${running}${missing}`;
    }
    case 'no required check':
      return 'Nessun controllo richiesto';
    case 'unknown':
      if (state.why === 'app not told') {
        return `Non si sa: GitHub non dice quale app ha risposto a ${listed(state.names)}`;
      }
      if (state.why === 'not counted') {
        return `Non si sa: GitHub potrebbe non contare la risposta di ${listed(state.names)}`;
      }
      return UNKNOWN[state.why];
  }
}

const timeOf = (at: number) =>
  new Date(at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

export function readAt(at: number): string {
  const day = new Date(at);
  if (day.toDateString() === new Date().toDateString()) return `Letto alle ${timeOf(at)}`;
  const date = day.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' });
  return `Letto il ${date} alle ${timeOf(at)}`;
}

const NOT_READING: Words<Exclude<FailureKind, 'limit'>> = {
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
};

/** No button goes with these: Monster Oven tries again by itself. */
export function notReading({ kind, until }: Failure): string {
  if (kind !== 'limit') return NOT_READING[kind];
  const again = until === undefined ? 'più tardi' : `dalle ${timeOf(until)}`;
  return `Le letture che GitHub permette sono finite. Monster Oven ricomincia da solo ${again}.`;
}

export const resting = (until: number): string =>
  `Restano poche letture di GitHub per quest'ora. Monster Oven ricomincia da solo dalle ${timeOf(until)}.`;
