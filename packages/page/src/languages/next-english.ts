import type { Size } from '@monster-oven/core';

type Each<T extends string> = Readonly<Record<T, string>>;

/** The words of what comes next, and of the page where an issue is read. */
export const nextEnglish = {
  title: 'Next',
  triage: 'To triage',
  nothingStarts:
    'The short ones start with their button, one at a time. The full ones wait: Preparation is not there yet.',
  /** When one repository is shown, and issues of others are in the order too. */
  shared: (all: string) =>
    `There is one order for all the repositories. To see and change all of it, choose “${all}”.`,
  /** When its repository is taken off. */
  forgets: (many: number) =>
    many === 1
      ? 'Its issue leaves “Next”: if you add it again, you have to put it back yourself.'
      : `Its ${String(many)} issues leave “Next”: if you add it again, you have to put them back yourself.`,
  none: 'None yet. Open the menu of an issue, read it, and put it here.',
  noneLeft: 'Nothing left to triage',
  unreadable:
    'The saved order cannot be read. I left the file where it is: put it right or remove it, then close and reopen Monster Oven.',

  /** The name of the menu of a card. */
  acts: (title: string) => `What to do with “${title}”`,
  actsAt: (title: string, place: number) => `What to do with “${title}”, place ${String(place)}`,
  read: 'Read it and put it in “Next”…',
  change: 'Read it, change its size or place…',
  up: 'Move up',
  down: 'Move down',
  toTriage: 'Send back to “To triage”',
  place: (place: number) => `Place ${String(place)}`,
  moved: (title: string, place: number) => `“${title}” is now at place ${String(place)}.`,
  sentBack: (title: string) => `“${title}” is in “To triage” again.`,

  size: { full: 'Full', short: 'Short' } satisfies Each<Size>,
  /** In place of its name where it is chosen, until Preparation is there. */
  fullWaits: 'Full: it waits for Preparation, which is not there yet',
  sizeText: {
    full: 'Claude first writes what to do and how, and you approve it. Then the work.',
    short: 'For a small fix: it skips Preparation, and you start it with its button.',
  } satisfies Each<Size>,
  changed: 'Text changed',
  changedText: 'It was in “Next”, then its text changed on GitHub. Read it again.',

  byYou: (name: string) => `${name}, written by you`,
  by: (name: string, author: string) => `${name}, written by ${author}`,
  byNobody: (name: string) => `${name}, written by an account that was deleted`,
  reading: 'Reading the issue from GitHub…',
  text: 'The text of the issue',
  noText: 'It has no text, only its title.',
  comments: 'The comments are not here: you find them on GitHub.',
  onGitHub: 'Open on GitHub',
  choice: 'Your choice',
  sizeLabel: 'Size',
  alwaysFull:
    'Always full, because you did not write it. Anybody can write an issue, so you see the plan before the work. For now it waits: Preparation is not there yet.',
  placeLabel: 'Place',
  first: '1. Before all the others',
  after: (place: number, name: string) => `${String(place)}. After ${name}`,
  keeps:
    'The text you read here is kept on this computer. If it changes on GitHub, the issue goes back to “To triage”.',
  put: 'Put in “Next”',
  /** After the open PRs that close it. */
  twice: 'If you put it in “Next”, it can be done a second time.',
  putAllTheSame: 'Put in “Next” all the same',
  save: 'Save',
};

export type NextWords = typeof nextEnglish;
