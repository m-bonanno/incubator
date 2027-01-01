import { isSameIssue, type IssueRef, type NextIssue } from '@monster-oven/core';

type Order = readonly NextIssue[];

/** Also where its card is found on the page. */
export const keyOf = ({ repository, number }: IssueRef): string =>
  `${String(repository)}-${String(number)}`;

/** Its place among all, from 1. Zero when it is not there. */
export const placeIn = (order: Order, one: IssueRef): number =>
  order.findIndex((other) => isSameIssue(other, one)) + 1;

/** The one that it comes after now. */
export const before = (order: Order, one: IssueRef): NextIssue | null =>
  order[placeIn(order, one) - 2] ?? null;

/**
 * After which one it goes, one step up or down among those that are `shown`: with one repository
 * alone on the page, a step passes those of the others too. Undefined where there is no step.
 */
export function step(
  order: Order,
  shown: Order,
  one: IssueRef,
  way: 'up' | 'down',
): IssueRef | null | undefined {
  const other = shown[placeIn(shown, one) - 1 + (way === 'up' ? -1 : 1)];
  if (!other) return undefined;
  return way === 'down' ? other : before(order, other);
}

/** What draws nothing, or turns the words around it, is shown by its number: it was written too. */
export const visible = (text: string): string =>
  text.replaceAll(
    // The two that join the letters of some languages and the parts of an emoji stay.
    /(?![\n\t\u200c\u200d])[\p{Cc}\p{Cf}]/gu,
    (one) => `⟨U+${(one.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}⟩`,
  );
