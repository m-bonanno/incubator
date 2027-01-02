import type { StationName } from '../stations.ts';
import { formatsOf } from './formats.ts';

const { number } = formatsOf('en-GB', { day: 'numeric', month: 'short' });

type WithCards = Exclude<StationName, 'issues' | 'preparation'>;

/** The words of whose turn it is and of how things go, on the first page. */
export const glanceEnglish = {
  yours: 'Your turn',
  forYou: (many: number) => `${number(many)} for you`,
  going: (many: number) => `${number(many)} under way`,
  well: (many: number) => `${number(many)} went well`,
  /** What is broken, and is not for the person. */
  broken: (many: number) => `${number(many)} went wrong`,
  still: (many: number) => `${number(many)} not started`,

  title: (many: number) =>
    many === 1 ? 'Your turn: 1 thing' : `Your turn: ${number(many)} things`,
  none: 'Nothing is up to you now',
  noneText: 'When something waits for you, you find it here.',
  /** When not all could be read. */
  noneRead: 'In what I could read, nothing is up to you',
  noneReadText: 'I could not read everything. When I can, something may wait for you here.',

  in: {
    work: 'in “Work”',
    checks: 'in “Checks”',
    'your ok': 'in “Your OK”',
    merged: 'in “Merged and released”',
  } satisfies Readonly<Record<WithCards, string>>,
  idea: 'An idea',

  /** What Claude asks, in its words. */
  asked: (question: string) => `“${question}”`,
  answer: 'Answer',
  seeFailed: 'See what failed',
  fails: (name: string) => `“${name}” does not pass. On GitHub you read why`,
  failMany: (names: string, others: number): string =>
    `${names}${others > 0 ? ` and ${number(others)} more` : ''} do not pass. On GitHub you read why`,
  /** When GitHub does not say which. */
  failsText: 'A check does not pass. On GitHub you read why',
  readMergeText: 'It is ready: only your yes is missing',
  readSend: 'Read, then send it',
  readSendText: 'Claude has finished: read what it did',
  readIdea: 'Read, then create',
  canSolveText: 'It touches the same parts as another change. Claude can put the two together',
  conflictText: 'It touches the same parts as another change: it is solved on GitHub',
  notMerged: 'Not merged',

  asks: 'It asks you something',
  finished: 'Finished',

  meanwhile: 'Meanwhile',
  atWork: 'Under way',
  checksGoing: (many: number) =>
    many === 1 ? '1 PR in the checks' : `${number(many)} PRs in the checks`,
  mergesGoing: (many: number) =>
    many === 1 ? '1 PR being merged' : `${number(many)} PRs being merged`,
  releasesGoing: (many: number) =>
    many === 1 ? '1 release going on' : `${number(many)} releases going on`,
  idle: 'Claude is not working now.',
  elsewhere: 'Claude is at work in another repository.',
  toStart: 'To start, read an issue below.',
};

export type GlanceWords = typeof glanceEnglish;
