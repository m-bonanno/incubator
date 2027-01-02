import type { Names } from './names.ts';

/** "Not told" is apart from every value: `false`, `0` and an empty list are things GitHub said. */
export type Told<T> = { readonly told: true; readonly value: T } | { readonly told: false };

export type Way = 'squash' | 'merge' | 'rebase';

export interface RequiredCheck {
  readonly name: string;
  /** The number of the GitHub App that alone can answer it. */
  readonly app?: number;
}

/** A rule, or a setting inside one, that is on and that the profile has no point for. */
export interface Unhandled {
  readonly source: 'ruleset' | 'classic';
  readonly rule: string;
  readonly setting?: string;
  readonly value?: unknown;
}

export interface Workflow {
  readonly path: string;
  readonly name: string;
  readonly off: boolean;
  /** Something in it says that it releases. */
  readonly sign: boolean;
  /** A merge into the base branch starts it. */
  readonly afterMerge: boolean;
}

/** What GitHub tells of a repository, for one base branch. */
export interface Facts {
  readonly base:
    | { readonly name: string; readonly is: 'there' | 'gone' }
    | { readonly name: string; readonly is: 'renamed'; readonly to: string };
  readonly defaultBranch: string;
  readonly protection: 'none' | 'some' | 'partly hidden' | 'not offered' | 'unknown';
  /** Not whole: the branch may exclude some of these. */
  readonly ways: { readonly list: readonly Way[]; readonly whole: boolean };
  /** Not whole: GitHub may require more. The same for the approvals. */
  readonly checks: { readonly list: readonly RequiredCheck[]; readonly whole: boolean };
  readonly approvals: { readonly count: number; readonly whole: boolean };
  readonly upToDate: Told<boolean>;
  readonly unhandled: { readonly list: readonly Unhandled[]; readonly whole: boolean };
  readonly account: 'administrator' | 'write' | 'none';
  readonly workflows: Told<readonly Workflow[]>;
  readonly releaseFiles: readonly string[];
  readonly tags: number;
  readonly releases: number;
}

export type Release =
  { readonly how: 'by itself'; readonly workflow: string } | { readonly how: 'by hand' | 'never' };

export interface Choices {
  readonly base: string;
  /** Not there when one way alone was left: GitHub decided it. */
  readonly way?: Way;
  readonly checks: readonly string[];
  readonly release: Release;
  /** Not there when it was confirmed before this was asked. */
  readonly names?: Names;
}

/** What the person has chosen so far. */
export type Draft = Omit<Choices, 'base' | 'release'> & {
  readonly base?: string;
  readonly release?: Release | { readonly how: 'by itself' };
};

/** What was confirmed: what GitHub told then, and what the person chose. */
export interface Profile {
  readonly facts: Facts;
  readonly choices: Choices;
}

export type NotYet =
  | 'no base'
  | 'cannot write'
  | 'no way left'
  | 'no way chosen'
  | 'way not allowed'
  | 'check not offered'
  | 'no release'
  | 'no workflow';

/** The workflows of the base branch that are turned on. */
export function workflowsOn(facts: Facts): readonly Workflow[] {
  return facts.workflows.told ? facts.workflows.value.filter(({ off }) => !off) : [];
}

const isOn = (facts: Facts, path: string) => workflowsOn(facts).some((one) => one.path === path);

/** Empty when the draft can be confirmed: it is then a `Choices`. */
export function whyNotConfirm(
  facts: Facts,
  { base, way, checks, release }: Draft,
  offered: readonly string[],
): NotYet[] {
  const ways = facts.ways.list;
  const reasons: [NotYet, boolean][] = [
    ['no base', base === undefined || facts.base.is !== 'there'],
    ['cannot write', facts.account === 'none'],
    ['no way left', ways.length === 0],
    ['no way chosen', ways.length > 1 && way === undefined],
    ['way not allowed', way !== undefined && !ways.includes(way)],
    ['check not offered', checks.some((name) => !offered.includes(name))],
    ['no release', release === undefined],
    [
      'no workflow',
      release?.how === 'by itself' && !('workflow' in release && isOn(facts, release.workflow)),
    ],
  ];
  return reasons.filter(([, holds]) => holds).map(([reason]) => reason);
}

/** The draft without what these facts do not allow: it has to be chosen again. */
export function stillHolds(draft: Draft, facts: Facts, offered: readonly string[]): Draft {
  const { way, release, checks, ...rest } = draft;
  const kept =
    release?.how === 'by itself' && 'workflow' in release && !isOn(facts, release.workflow)
      ? ({ how: 'by itself' } as const)
      : release;
  return {
    ...rest,
    ...(way !== undefined && facts.ways.list.includes(way) ? { way } : {}),
    checks: checks.filter((name) => offered.includes(name)),
    ...(kept === undefined ? {} : { release: kept }),
  };
}

export function supposeBase(facts: Facts): string {
  return facts.base.is === 'renamed' ? facts.base.to : facts.defaultBranch;
}

export type Origin = 'to choose' | 'supposed' | 'chosen' | 'confirmed';

const sameRelease = (one: object, other: object) => {
  const all = new Set([...Object.keys(one), ...Object.keys(other)]);
  return [...all].every((key) => Reflect.get(one, key) === Reflect.get(other, key));
};

type Value = string | object | undefined;

const isSame = (one: Value, other: Value) =>
  typeof one === 'object' && typeof other === 'object' ? sameRelease(one, other) : one === other;

/** Computed, not kept: a value chosen by hand that is the one supposed is "supposed". */
export function originOf(value: Value, supposed: Value, confirmed?: Value): Origin {
  if (value === undefined) return 'to choose';
  if (isSame(value, confirmed)) return 'confirmed';
  return isSame(value, supposed) ? 'supposed' : 'chosen';
}

/** The way chosen, or the only one that GitHub leaves. */
export function wayOf({ facts, choices }: Profile): Way | undefined {
  return choices.way ?? (facts.ways.list.length === 1 ? facts.ways.list[0] : undefined);
}

export interface Counted extends RequiredCheck {
  readonly byGitHub: boolean;
}

/** `whole` is false when it is not known whether GitHub requires more. */
export interface RequiredChecks {
  readonly list: readonly Counted[];
  readonly whole: boolean;
}

export const checkKey = ({ name, app }: RequiredCheck): string => JSON.stringify([name, app]);

/**
 * The checks that a pull request needs. What GitHub requires `now` counts at once, before it is
 * confirmed; what it no longer requires counts until the person confirms.
 */
export function requiredOf(profile: Profile, now?: Facts): RequiredChecks {
  const all: Counted[] = [
    ...[...profile.facts.checks.list, ...(now?.checks.list ?? [])].map((check) => ({
      ...check,
      byGitHub: true,
    })),
    ...profile.choices.checks.map((name) => ({ name, byGitHub: false })),
  ];
  const list = new Map<string, Counted>();
  for (const check of all) {
    const key = checkKey(check);
    if (!list.has(key)) list.set(key, check);
  }
  return { list: [...list.values()], whole: (now ?? profile.facts).checks.whole };
}
