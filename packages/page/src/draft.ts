import {
  originOf,
  stillHolds,
  whyNotConfirm,
  type Change,
  type Choices,
  type Draft,
  type Looked,
} from '@monster-oven/core';

const POINTS = { way: 'ways', release: 'release' } as const;

/** Without what the person said of rules that have changed since: they choose it again. */
function withoutChanged(draft: Draft, now: Looked, before?: Looked): Draft {
  const changeOf = (looked: Looked | undefined, point: Change['point']) =>
    looked?.changes?.find((one) => one.point === point);
  const isNew = (point: Change['point']) => {
    const change = changeOf(now, point);
    return change && JSON.stringify(change) !== JSON.stringify(changeOf(before, point));
  };
  const kept = Object.entries(draft).filter(
    ([name]) => !(name === 'way' || name === 'release') || !isNew(POINTS[name]),
  );
  return Object.fromEntries(kept) as unknown as Draft;
}

/** Without a base when it is not there: the person has to choose one. */
function draftOn(
  { facts, offered }: Looked,
  draft: Pick<Draft, 'way' | 'checks' | 'names'>,
  release: Draft['release'],
): Draft {
  const held = stillHolds({ ...draft, ...(release && { release }) }, facts, offered);
  return {
    ...(facts.base.is === 'there' && { base: facts.base.name }),
    ...(held.way && { way: held.way }),
    ...(held.release && { release: held.release }),
    checks: held.checks,
    ...(held.names && { names: held.names }),
  };
}

/** What the form shows at first: what was confirmed before, or else what is supposed. */
export function draftOf(looked: Looked): Draft {
  const { choices, supposed } = looked;
  return choices
    ? withoutChanged(draftOn(looked, { ...supposed, ...choices }, choices.release), looked)
    : draftOn(looked, { checks: [], names: supposed.names }, supposed.release);
}

/** The same draft on what was read later: what the person had not touched is supposed again. */
export function redraft(draft: Draft, before: Looked, now: Looked): Draft {
  const touched = originOf(draft.release, before.supposed.release) === 'chosen';
  const next = draftOn(now, draft, touched ? draft.release : now.supposed.release);
  return withoutChanged(next, now, before);
}

/** Undefined while something has to be chosen. */
export function choicesOf(draft: Draft, { facts, offered }: Looked): Choices | undefined {
  if (whyNotConfirm(facts, draft, offered).length > 0) return undefined;
  const { way, ...rest } = draft as Choices;
  return { ...rest, ...(way && facts.ways.list.length > 1 && { way }) };
}
