import {
  checkKey,
  workflowsOn,
  type Facts,
  type Profile,
  type Release,
  type RequiredCheck,
  type Unhandled,
} from './profile.ts';
import { canRelease } from './release.ts';

type Compared =
  'defaultBranch' | 'ways' | 'checks' | 'approvals' | 'upToDate' | 'account' | 'unhandled';

interface Was<P extends string, Before, After = Before> {
  readonly point: P;
  /** What was confirmed. */
  readonly before: Before;
  /** What GitHub says now. */
  readonly after: After;
}

export type Change =
  | { readonly [P in Compared]: Was<P, Facts[P]> }[Compared]
  | Was<'base', Facts['base']>
  | Was<
      'release',
      Release,
      | { readonly is: 'gone' | 'off' }
      /** Where it was said that nothing releases by itself. */
      | { readonly is: 'possible'; readonly by: readonly string[] }
    >;

/** The same text for the same value: GitHub gives its lists and its settings in no set order. */
function textOf(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(textOf).sort().join()}]`;
  if (typeof value !== 'object' || value === null) return JSON.stringify(value);
  const all = Object.entries(value).map(([name, one]) => `${JSON.stringify(name)}:${textOf(one)}`);
  return `{${all.sort().join()}}`;
}

/** What is told of a part alone is the same as the whole of it: what is missing is not a change. */
function isSame(before: unknown, now: unknown): boolean {
  if (typeof now === 'object' && now !== null && 'whole' in now && !now.whole) {
    return textOf({ ...(before as object), whole: false }) === textOf(now);
  }
  return textOf(before) === textOf(now);
}

const startedByAMerge = (facts: Facts): ReadonlySet<string> =>
  new Set(workflowsOn(facts).flatMap(({ path, afterMerge }) => (afterMerge ? [path] : [])));

function releaseChange({ facts, choices: { release } }: Profile, now: Facts): Change[] {
  if (release.how === 'by itself') {
    if (!now.workflows.told) return [];
    const flow = now.workflows.value.find(({ path }) => path === release.workflow);
    if (flow && !flow.off) return [];
    return [{ point: 'release', before: release, after: { is: flow ? 'off' : 'gone' } }];
  }
  const [could, started, starts] = [
    canRelease(facts),
    startedByAMerge(facts),
    startedByAMerge(now),
  ];
  const by = [...canRelease(now)].filter(
    (path) => !could.has(path) || (starts.has(path) && !started.has(path)),
  );
  return by.length === 0
    ? []
    : [{ point: 'release', before: release, after: { is: 'possible', by } }];
}

const COMPARED: readonly Compared[] = [
  'defaultBranch',
  'ways',
  'checks',
  'approvals',
  'upToDate',
  'account',
  'unhandled',
];

/** Empty when what was confirmed still holds. `now` is what `settled` gives. */
export function changesBetween(profile: Profile, now: Facts): readonly Change[] {
  const { facts } = profile;
  const base: Change = { point: 'base', before: facts.base, after: now.base };
  if (now.base.is === 'gone') return [base];
  // The default branch that was renamed is one change, not two.
  const { to } = now.base.is === 'renamed' ? now.base : { to: undefined };
  const isTold = to === now.defaultBranch && facts.base.name === facts.defaultBranch;
  return [
    ...(to === undefined ? [] : [base]),
    ...COMPARED.filter(
      (point) => !isSame(facts[point], now[point]) && !(isTold && point === 'defaultBranch'),
    ).map((point) => ({ point, before: facts[point], after: now[point] }) as Change),
    ...releaseChange(profile, now),
  ];
}

const together = <T>(one: readonly T[], other: readonly T[], key: (item: T) => string): T[] => [
  ...new Map([...one, ...other].map((item) => [key(item), item])).values(),
];

/**
 * What GitHub says now, where what this read could not tell keeps the `last` value that is known.
 * Of a part alone only what is sure is taken: one more check, one way less, a higher number.
 */
export function settled(confirmed: Facts, read: Facts, last: Facts = confirmed): Facts {
  if (read.base.is === 'gone') return { ...last, base: read.base };
  const { ways, checks, approvals, unhandled, upToDate, workflows } = read;
  // Who never sees the whole of a point has what they confirmed to compare it with: or one check
  // more, once seen, would stay for ever.
  const known = <P extends 'ways' | 'checks' | 'approvals' | 'unhandled'>(point: P): Facts[P] =>
    (confirmed[point].whole ? last : confirmed)[point];
  return {
    ...read,
    protection: read.protection === 'unknown' ? last.protection : read.protection,
    ways: ways.whole
      ? ways
      : { list: known('ways').list.filter((way) => ways.list.includes(way)), whole: false },
    checks: checks.whole
      ? checks
      : {
          list: together<RequiredCheck>(known('checks').list, checks.list, checkKey),
          whole: false,
        },
    approvals: approvals.whole
      ? approvals
      : { count: Math.max(known('approvals').count, approvals.count), whole: false },
    unhandled: unhandled.whole
      ? unhandled
      : {
          list: together<Unhandled>(known('unhandled').list, unhandled.list, textOf),
          whole: false,
        },
    upToDate: upToDate.told ? upToDate : last.upToDate,
    workflows: workflows.told ? workflows : last.workflows,
  };
}

/**
 * Whether the person has to confirm the profile again. Until then nothing new starts in the
 * repository and nothing is merged: every part that starts or merges asks it here.
 */
export const isToConfirm = ({ changes = [] }: { readonly changes?: readonly Change[] }): boolean =>
  changes.length > 0;
