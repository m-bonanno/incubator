import type { Failure, FailureKind, OpenPull, PullState, WhyUnknown } from '@monster-oven/core';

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
const sentences = (all: readonly string[]) => all.join('. ');

const UNKNOWN: Words<Exclude<WhyUnknown, 'app not told' | 'not counted'>> = {
  'not read': 'GitHub non ha dato i controlli di questa PR',
  'not whole': 'I controlli sono troppi, e non sono stati letti tutti',
  'merge has checks': "GitHub ha dei controlli anche sulla prova dell'unione",
  'merge not ready': "GitHub sta preparando la prova dell'unione",
  'required not told': 'GitHub non dice tutti i controlli che richiede',
};

/** What the eye meets first, and what is beside it. */
export interface PullWords {
  readonly label: string;
  readonly why?: string;
}

function stateWords(state: PullState): PullWords {
  switch (state.is) {
    case 'green':
      return {
        label: 'Verde',
        ...(state.skipped.length > 0 && { why: `Saltati: ${listed(state.skipped)}` }),
      };
    case 'red':
      return {
        label: 'Rossa',
        why: listed(state.failed.map(({ name, word }) => `${name} (${FAILED[word] ?? word})`)),
      };
    case 'waiting': {
      const { running, notStarted } = state;
      const why = [
        ...(running.length > 0 ? [`Non finiti: ${listed(running)}`] : []),
        ...(notStarted.length > 0 ? [`Non partiti: ${listed(notStarted)}`] : []),
      ];
      return { label: 'In attesa', why: sentences(why) };
    }
    case 'no required check':
      return { label: 'Nessun controllo richiesto' };
    case 'unknown': {
      const names = listed(state.names);
      if (state.why === 'app not told') {
        return { label: 'Non si sa', why: `GitHub non dice quale app ha risposto a ${names}` };
      }
      if (state.why === 'not counted') {
        return {
          label: 'Non si sa',
          why: `GitHub potrebbe non contare la risposta di ${names}`,
        };
      }
      const label = state.why === 'merge not ready' ? 'Non si sa ancora' : 'Non si sa';
      return { label, why: UNKNOWN[state.why] };
    }
  }
}

/** The checks of a PR in conflict: none of these words may make it look ready. */
function checksWords(state: PullState): string {
  const { label, why } = stateWords(state);
  switch (state.is) {
    case 'green':
      return sentences(['I controlli sono passati', ...(why === undefined ? [] : [why])]);
    case 'red':
      return `Controlli rossi: ${why ?? ''}`;
    case 'waiting':
      return `Controlli in attesa. ${why ?? ''}`;
    case 'no required check':
      return label;
    case 'unknown':
      return `I controlli non si sanno: ${why ?? ''}`;
  }
}

export function pullWords({ conflict, base, state }: OpenPull): PullWords {
  const other = `Va nel ramo ${base}: i suoi controlli non si guardano`;
  if (conflict === 'yes') {
    const checks = state ? checksWords(state) : other;
    return { label: 'In conflitto', why: sentences(['Così non si può unire', checks]) };
  }
  const { label, why } = state ? stateWords(state) : { label: 'Altro ramo', why: other };
  const said = state?.is === 'unknown' && state.why === 'merge not ready';
  const all = [
    ...(why === undefined ? [] : [why]),
    ...(conflict === 'not known yet' && !said ? ['Se è in conflitto non si sa ancora'] : []),
  ];
  return all.length === 0 ? { label } : { label, why: sentences(all) };
}

export const count = (many: number): string =>
  many.toLocaleString('it-IT', { useGrouping: 'always' });

const howMany = (many: number, one: string, more: string) =>
  many === 0 ? `nessuna ${one}` : `${count(many)} ${many === 1 ? one : more}`;

export function openWords({
  issues,
  pulls,
}: {
  readonly issues: number;
  readonly pulls: number;
}): string {
  const words = `${howMany(issues, 'issue aperta', 'issue aperte')}, ${howMany(pulls, 'PR aperta', 'PR aperte')}`;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export const newestOf = (here: number, total: number, repository?: string): string => {
  // GitHub can count some that it does not let this account read.
  const words =
    here === 0
      ? `aperte ma non lette: ${count(total)}`
      : `qui ci sono le ${count(here)} più nuove su ${count(total)}`;
  return repository === undefined
    ? words.charAt(0).toUpperCase() + words.slice(1)
    : `Di ${repository}, ${words}`;
};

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
