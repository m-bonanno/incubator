import type { RepositoryState } from '@monster-oven/core';
import type { StationName } from './stations.ts';

/** The words of the first page that are not of an issue, a pull request or a failure. */
export const PAGE = {
  all: 'Tutti',
  allTitle: 'Tutti i repository',
  add: 'Aggiungi un repository',
  first: 'Aggiungi il primo repository',
  firstText:
    'Le sue issue e le sue PR compaiono qui. Per ora Monster Oven legge soltanto: su GitHub non cambia niente.',
  notRead: 'Non ancora letto',
  notReadable: 'non si legge',
  noState: 'Lo stato non si può leggere',
  noProfiles:
    'I profili salvati non si possono leggere. Finché è così non puoi aggiungere repository.',
  profile: 'Vedi il profilo',
  takeOff: 'Togli',
  cancel: 'Annulla',
  close: 'Chiudi',
  takeOffText: 'Monster Oven dimentica il suo profilo. Su GitHub non cambia niente.',
  draft: 'Bozza',
  rules: 'Secondo le regole che hai confermato: se cambiano su GitHub, qui non si vede ancora.',
  back: { red: 'se è rosso', sentBack: 'se chiedi una modifica', broken: 'se si rompe' },
} as const;

export const lookWords = (many: number): string => `${String(many)} da guardare`;
export const lookOfPulls = (many: number): string => `${String(many)} PR da guardare`;
export const notReadOf = (names: readonly string[]): string =>
  `${PAGE.notRead}: ${names.join(', ')}`;
export const actionsFor = (name: string): string => `Azioni per ${name}`;
export const takeOffTitle = (name: string): string => `Togliere ${name}?`;
export const showRest = (many: number): string => `Mostra le altre ${String(many)}`;
export const fileIs = (path: string): string => `Il file è ${path}`;

export const EMPTY: Readonly<Record<StationName, string>> = {
  Issue: 'Nessuna issue aperta',
  Preparazione: 'Niente qui',
  Lavoro: 'Niente qui',
  Controlli: 'Nessuna PR aperta',
  'Il tuo OK': 'Niente qui',
  'Unite e rilasciate': 'Le PR unite non si leggono ancora',
};

export const PANEL = { issues: 'Issue aperte', pulls: 'PR aperte' } as const;

const DOES: Readonly<Record<StationName, string>> = {
  Issue: "Quello che c'è da fare",
  Preparazione: 'Claude scrive cosa fare e come',
  Lavoro: 'Un passo alla volta, sempre provato',
  Controlli: 'GitHub prova la modifica',
  'Il tuo OK': 'Niente si unisce senza di te',
  'Unite e rilasciate': 'Ogni repository rilascia a modo suo',
};

const RELEASES = {
  'by itself': 'La versione esce da sola',
  'by hand': 'La versione la fai uscire tu',
  never: 'Qui non escono versioni',
} as const;

/** What a station does. The last one depends on the repository, when one is shown. */
export function doesWords(name: StationName, repositories: readonly RepositoryState[]): string {
  const [one, ...others] = repositories;
  return name === 'Unite e rilasciate' && one && others.length === 0
    ? RELEASES[one.profile.choices.release.how]
    : DOES[name];
}
