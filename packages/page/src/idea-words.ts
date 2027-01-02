import type { IdeaState, IdeaTrouble, Proposal } from '@monster-oven/core';
import type { Words } from './languages/english.ts';
import { brief } from './open-words.ts';
import { problem } from './words.ts';

/** Its own name, or the first line of what the person wrote until it has one. */
export function ideaName({ title, text }: IdeaState): string {
  if (title !== undefined) return title;
  const [line = ''] = text.trim().split('\n');
  return brief(line, 80);
}

export function troubleOf(words: Words, trouble: IdeaTrouble): string {
  if (trouble.why === 'github') return problem(words, trouble.failure);
  const { why, until } = trouble;
  return why === 'limit' && until !== undefined
    ? words.idea.limitUntil(until)
    : words.idea.trouble[why];
}

/** Where it is, in one line of the list. */
export function lineOfIdea({ idea: { line } }: Words, { now, trouble }: IdeaState): string {
  if (trouble?.why === 'not listed') return line.held;
  switch (now.is) {
    case 'working':
      return now.waits ? line.waits : now.first ? line.first : line.thinks;
    case 'held':
      return line.held;
    case 'question':
      return line.question;
    case 'to read':
      return line.toRead(leftOf(now.proposal));
    case 'creating':
      return now.waits ? line.waitsGitHub : line.creating(now.proposal.issues.length);
    case 'created':
      return line.created(now.proposal.issues.length);
  }
}

export const leftOf = ({ issues }: Proposal): number =>
  issues.filter(({ created }) => !created).length;

/** The names of those that it comes after, as they are on GitHub when they are there. */
export function afterOf({ issues }: Proposal, after: readonly number[]): string {
  return after
    .flatMap((place) => issues[place - 1] ?? [])
    .map(({ title, created }) => (created ? `#${String(created.number)}` : `«${title}»`))
    .join(', ');
}
