import {
  originOf,
  stillHolds,
  whyNotConfirm,
  type Choices,
  type Draft,
  type Looked,
} from '@monster-oven/core';

/** Without a base when it is not there: the person has to choose one. */
function draftOn(
  { facts, offered }: Looked,
  draft: Pick<Draft, 'way' | 'checks'>,
  release: Draft['release'],
): Draft {
  const held = stillHolds({ ...draft, ...(release && { release }) }, facts, offered);
  return {
    ...(facts.base.is === 'there' && { base: facts.base.name }),
    ...(held.way && { way: held.way }),
    ...(held.release && { release: held.release }),
    checks: held.checks,
  };
}

/** What the form shows at first: what was confirmed before, or else what is supposed. */
export function draftOf(looked: Looked): Draft {
  const { choices, supposed } = looked;
  return choices
    ? draftOn(looked, choices, choices.release)
    : draftOn(looked, { checks: [] }, supposed.release);
}

/** The same draft on what was read later: what the person had not touched is supposed again. */
export function redraft(draft: Draft, before: Looked, now: Looked): Draft {
  const touched = originOf(draft.release, before.supposed.release) === 'chosen';
  return draftOn(now, draft, touched ? draft.release : now.supposed.release);
}

/** Undefined while something has to be chosen. */
export function choicesOf(draft: Draft, { facts, offered }: Looked): Choices | undefined {
  if (whyNotConfirm(facts, draft, offered).length > 0) return undefined;
  const { way, ...rest } = draft as Choices;
  return { ...rest, ...(way && facts.ways.list.length > 1 && { way }) };
}
