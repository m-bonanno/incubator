import type { Size } from '@monster-oven/core';

type Each<T extends string> = Readonly<Record<T, string>>;

/** The words of what comes next, and of the page where an issue is read. */
export const nextEnglish = {
  title: 'Next',
  triage: 'To triage',
  chosen: 'Those you chose, in your order. Claude does one at a time, and none starts by itself.',
  /** While Claude is at one. */
  waitNow: (title: string) =>
    `Those you chose, in your order. You start the next one when Claude has finished “${title}”, or if you pause it.`,
  triageText: 'Read one: from there you start it, or put it in “Next”.',
  triageBusy: 'Read one, and put it in “Next”.',
  readStart: 'Read, then start',
  /** While none can start. */
  readChoose: 'Read, then choose',
  /** When one repository is shown, and issues of others are in the order too. */
  shared: (all: string) =>
    `There is one order for all the repositories. To see and change all of it, choose “${all}”.`,
  /** When its repository is taken off. */
  forgets: (many: number) =>
    many === 1
      ? 'Its issue leaves “Next”: if you add it again, you have to put it back yourself.'
      : `Its ${String(many)} issues leave “Next”: if you add it again, you have to put them back yourself.`,
  none: 'None yet.',
  chooseOne: 'None yet. Choose one below.',
  noneLeft: 'Nothing left to triage',
  unreadable:
    'The saved order cannot be read. I left the file where it is: put it right or remove it, then close and reopen Monster Oven.',

  /** The name of the menu of a card. */
  acts: (title: string) => `What to do with “${title}”`,
  change: 'Read it, change your choice…',
  up: 'Move up',
  down: 'Move down',
  toTriage: 'Send back to “To triage”',
  movedFirst: (title: string) => `“${title}” is now before all the others.`,
  movedAfter: (title: string, other: string) => `“${title}” is now after “${other}”.`,
  putDone: (title: string) => `“${title}” is in “Next”.`,
  sentBack: (title: string) => `“${title}” is in “To triage” again.`,

  size: { full: 'With a plan', short: 'Short' } satisfies Each<Size>,
  /** Until Preparation is there. */
  fullWaits: 'It waits for Preparation, which is not there yet',
  sizeText: {
    full: 'First Claude writes a plan, and you approve it. This part is not there yet: for now it can only wait in “Next”.',
    short: 'For a small correction, with no plan.',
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
  choice: 'What do you do with it?',
  sizeLabel: 'How Claude does it',
  alwaysFull:
    'Always with a plan, because you did not write it. Anybody can write an issue, so you see the plan before the work. This part is not there yet: for now it can only wait in “Next”.',
  startText: 'First I show you what happens. It starts only after another yes.',
  oneAtWork: (title: string) =>
    `Claude is doing “${title}”, and does one at a time. You start this one afterwards, from “Next”, or now if you pause the other.`,
  orLater: 'Or later',
  placeLabel: 'Place in “Next”',
  first: 'Before all the others',
  after: (title: string) => `After “${title}”`,
  keeps: 'If the text changes on GitHub, I ask you to read it again.',
  put: 'Put it in “Next”',
  /** After the open PRs that close it. */
  twice: 'If you go on, it can be done a second time.',
  putAllTheSame: 'Put it in “Next” all the same',
  save: 'Save',
};

export type NextWords = typeof nextEnglish;
