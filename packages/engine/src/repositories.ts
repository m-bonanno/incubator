import { randomUUID } from 'node:crypto';
import {
  changesBetween,
  isToConfirm,
  pullState,
  releaseOf,
  requiredOf,
  settled,
  supposeNames,
  supposeRelease,
  waitsFor,
  whyNot,
  whyNotConfirm,
  type Choices,
  type Facts,
  type Looked,
  type MergedPull,
  type Offered,
  type Open,
  type OpenPull,
  type PullToRead,
  type Profile,
  type Refused,
  type RepositoryState,
  type State,
  type ToPress,
} from '@monster-oven/core';
import type { Gh } from './gh.ts';
import type { Watch } from './next.ts';
import type { Kept, ProfilesFile } from './profiles-file.ts';
import { bothOf } from './rate.ts';
import { createReadMerged, holds, type ReadMerged } from './read-merged.ts';
import { readPull, type OnePull, type ReadPull } from './read-open.ts';
import { readMine, type Mine } from './read-mine.ts';
import { readBranches, readProfile, readSeen, type Ids } from './read-profile.ts';
import { createReading, type Known } from './reading.ts';
import { without } from './without.ts';

export class Refusal extends Error {
  readonly kind: Refused;

  constructor(kind: Refused) {
    super(kind);
    this.kind = kind;
  }
}

export interface Confirmed {
  readonly id: number;
  readonly seen: string;
  readonly choices: Choices;
}

/** One pull request and the rules of its repository, as GitHub has them now. */
export interface PullNow {
  readonly pull: OpenPull & PullToRead & Pick<OnePull, 'commit' | 'headline' | 'account'>;
  readonly press: ToPress;
  readonly profile: Profile;
  readonly facts: Facts;
  /** The names of the checks that count. */
  readonly required: readonly string[];
}

export interface Repositories {
  /** From now on what is open in each is read, over and over, until the stop. */
  start(): void;
  stop(): void;
  /** What any part of the engine reads, with no page. */
  state(): Pick<State, 'repositories' | 'unreadable' | 'failure' | 'restsUntil'>;
  /** How GitHub is asked about one that was added. */
  idsOf(id: number): Ids;
  /** Asked of GitHub now, and not what was read before. */
  pullNow(id: number, number: number): Promise<PullNow>;
  /** What is open in it is read again, without waiting for its turn. */
  readSoon(id: number): void;
  /** Looks again at a file that could not be read. */
  refresh(): Promise<void>;
  mine(): Promise<{ readonly repositories: readonly Offered[]; readonly whole: boolean }>;
  look(id: number, base?: string): Promise<Looked>;
  confirm(what: Confirmed): Promise<void>;
  /** Which of its own checks run here. */
  confirmChecks(id: number, names: readonly string[]): Promise<void>;
  remove(id: number): Promise<void>;
}

/** What was told of a repository, for the person to confirm. */
interface Seen {
  readonly kept: Pick<Kept, 'id' | 'nodeId' | 'name'>;
  readonly facts: Facts;
  readonly offered: readonly string[];
  /** Its place among all the reads of rules. */
  readonly turn: number;
}
interface Latest extends Pick<Seen, 'facts' | 'turn'> {
  readonly mayGoRound: boolean | undefined;
}

/** Worked out each time, not kept: once GitHub goes back, nothing is left to take away. */
function changesOf({ profile, now }: Kept): Pick<RepositoryState, 'changes'> {
  const changes = now ? changesBetween(profile, now) : [];
  return changes.length === 0 ? {} : { changes };
}

/** The state of a pull request is worked out here, not kept: it follows the profile. */
function pullsOf(
  { profile, now }: { readonly profile: Profile; readonly now?: Facts },
  mayGoRound: boolean | undefined,
) {
  const required = requiredOf(profile, now);
  const facts = now ?? profile.facts;
  return <T extends ReadPull>({ checks, merge, review, ...pull }: T) => {
    const known = {
      ...pull,
      ...(pull.base === profile.choices.base ? { state: pullState(required, checks) } : {}),
    };
    return { ...known, waits: waitsFor({ ...known, merge, review }, facts, mayGoRound) };
  };
}

function openOf(
  { issues, pulls, readAt, account }: NonNullable<Known['open']>,
  one: Parameters<typeof pullsOf>[0],
  mayGoRound: boolean | undefined,
): Open {
  const list = pulls.list.map(pullsOf(one, mayGoRound));
  return {
    ...{ readAt, issues, pulls: { total: pulls.total, list } },
    ...(account === undefined ? {} : { account }),
  };
}

/** What became of each follows from the workflow that the person chose. */
const mergedOf = (
  list: readonly ReadMerged[],
  { choices: { release } }: Profile,
): readonly MergedPull[] =>
  list.map(({ version, tagCommitAt, runs, whole, versionKnown, commit: _, ...pull }) => ({
    ...pull,
    release: releaseOf(release, {
      ...{ version, tagCommitAt, whole, versionKnown },
      run: runs.find(({ path }) => release.how === 'by itself' && path === release.workflow),
    }),
  }));

/** More than a person can have open: the oldest is forgotten, and has to be looked at again. */
const MOST_SEEN = 50;

export async function createRepositories(options: {
  readonly gh: Gh;
  readonly file: ProfilesFile;
  readonly watch: Watch;
}): Promise<Repositories> {
  const { gh, file, watch } = options;
  let kept: readonly Kept[] = [];
  let unreadable: string | undefined;
  let choosable: ReadonlyMap<number, Mine> = new Map();
  const seen = new Map<string, Seen>();
  /** What GitHub said last of the base that was confirmed, as it said it. */
  const latest = new Map<number, Latest>();
  let turns = 0;

  const readMerged = createReadMerged(gh);
  const reading = createReading(
    gh,
    () => kept,
    async (one) => {
      turns += 1;
      const turn = turns;
      const first = await readProfile(gh, one, one.profile.choices.base);
      const { base } = first.facts;
      if (base.is !== 'renamed') {
        await noteRules(one, { ...first, turn });
        return first.spent;
      }
      const renamed = await readProfile(gh, one, base.to);
      await noteRules(one, { ...renamed, facts: { ...renamed.facts, base }, turn });
      return bothOf(first.spent, renamed.spent);
    },
    watch,
    (one) => readMerged(one, one.profile.choices.base),
  );

  let last: Promise<unknown> = Promise.resolve();
  /** What reads or changes the memory and the file waits for the one before. */
  function inTurn(act: () => Promise<void>): Promise<void> {
    const done = last.then(act);
    last = done.catch(() => undefined);
    return done;
  }

  function saidWhyNotWritten(error: unknown): void {
    const { code = 'no code' } = error as NodeJS.ErrnoException;
    console.error(`The profiles were not written: ${code}`);
  }

  /** In the file too, so that the next start knows it with no network. */
  const noteRules = (
    { id, profile }: Kept,
    { facts, mayGoRound, turn }: Omit<Latest, 'mayGoRound'> & Partial<Latest>,
  ) =>
    inTurn(async () => {
      const said = { facts, mayGoRound, turn };
      const one = added(id);
      // What was asked before a confirm says nothing of what was confirmed.
      if (one?.profile !== profile || said.turn < (latest.get(id)?.turn ?? 0)) return;
      latest.set(id, said);
      const now = settled(profile.facts, said.facts, one.now);
      if (JSON.stringify(now) === JSON.stringify(one.now)) return;
      kept = kept.map((other) => (other.id === id ? { ...one, now } : other));
      await file.write(kept).catch(saidWhyNotWritten);
    });

  async function load(): Promise<void> {
    const read = await file.read();
    if (read.readable) {
      kept = read.repositories;
      await watch.only(kept.map(({ id }) => id));
    }
    unreadable = read.readable ? undefined : read.path;
    reading.wake();
  }
  await load();

  const change = (update: (now: readonly Kept[]) => readonly Kept[]) =>
    inTurn(async () => {
      if (unreadable !== undefined) throw new Refusal('unreadable');
      const next = update(kept);
      try {
        await file.write(next);
      } catch (error) {
        saidWhyNotWritten(error);
        throw new Refusal('not written');
      }
      kept = next;
      await watch.only(kept.map(({ id }) => id));
      reading.wake();
    });

  const added = (id: number) => kept.find((one) => one.id === id);

  async function read(ids: { readonly id: number; readonly nodeId: string }, base: string) {
    const [{ name, facts, mayGoRound }, { titles, names, apps }] = await Promise.all([
      readProfile(gh, ids, base),
      readSeen(gh, ids, base),
    ]);
    return { name, facts, mayGoRound, titles, names, apps };
  }

  function stateOf(one: Kept): RepositoryState {
    const { id, name, profile, ownChecks } = one;
    const { open, merged, versions, failure, rulesNotRead } = reading.of(id);
    return {
      id,
      name: open?.name ?? name,
      profile,
      ...(ownChecks ? { ownChecks } : {}),
      ...changesOf(one),
      ...(rulesNotRead ? { rulesNotRead } : {}),
      ...(open ? { open: openOf(open, one, latest.get(id)?.mayGoRound) } : {}),
      ...(merged ? { merged: mergedOf(merged, profile) } : {}),
      ...(versions ? { versions } : {}),
      ...(failure ? { failure } : {}),
    };
  }

  return {
    start: () => {
      reading.start();
    },
    stop: () => {
      reading.stop();
    },

    state() {
      const [failure, restsUntil] = [reading.failure(), reading.restsUntil()];
      return {
        repositories: kept.map(stateOf),
        ...(unreadable === undefined ? {} : { unreadable }),
        ...(failure ? { failure } : {}),
        ...(restsUntil === undefined ? {} : { restsUntil }),
      };
    },

    idsOf(id) {
      const one = added(id);
      if (!one) throw new Refusal('not listed');
      return one;
    },

    async pullNow(id, number) {
      const before = added(id);
      if (!before) throw new Refusal('not listed');
      turns += 1;
      const turn = turns;
      const [rules, pull] = await Promise.all([
        readProfile(gh, before, before.profile.choices.base),
        readPull(gh, before, number),
      ]);
      await noteRules(before, { ...rules, turn });
      const one = added(id);
      if (one?.profile !== before.profile) throw new Refusal('look again');
      const { is, ...known } = pullsOf(one, rules.mayGoRound)(without(pull, 'branch'));
      const { commit, base, account } = known;
      const facts = one.now ?? one.profile.facts;
      const { upToDate } = facts;
      // GitHub says only that it is blocked, and going round the approval goes round this too.
      const canBeBehind =
        known.waits === 'your ok, with no approval' && !(upToDate.told && !upToDate.value);
      const isBehind = canBeBehind && !(await holds(gh, id, `refs/heads/${base}`, commit));
      const waits = isBehind ? 'an update' : known.waits;
      return {
        pull: { ...known, waits },
        press: { is, commit, account, waits, isToConfirm: isToConfirm(changesOf(one)) },
        profile: one.profile,
        facts,
        required: requiredOf(one.profile, one.now).list.map(({ name }) => name),
      };
    },

    readSoon: (id) => {
      reading.readSoon(id);
    },

    refresh: () =>
      inTurn(async () => {
        if (unreadable !== undefined) await load();
      }),

    async mine() {
      const { list, whole } = await readMine(gh);
      const ids = new Set(kept.map(({ id }) => id));
      const all = list.map((one) => ({ one, reason: whyNot(one, ids) }));
      choosable = new Map(
        all.filter(({ reason }) => reason === undefined).map(({ one }) => [one.id, one]),
      );
      const repositories = all.map(({ one: { id, name }, reason }) => ({
        id,
        name,
        ...(reason === undefined ? {} : { whyNot: reason }),
      }));
      return { repositories, whole };
    },

    async look(id, base) {
      const before = added(id);
      const listed = choosable.get(id);
      const nodeId = (before ?? listed)?.nodeId;
      const confirmed = before?.profile.choices.base;
      const asked = base ?? confirmed ?? listed?.defaultBranch;
      if (nodeId === undefined || asked === undefined) throw new Refusal('not listed');

      const ids = { id, nodeId };
      turns += 1;
      const turn = turns;
      const [first, branches] = await Promise.all([read(ids, asked), readBranches(gh, ids)]);
      const to = first.facts.base.is === 'renamed' ? first.facts.base.to : undefined;
      const { name, facts, mayGoRound, titles, names, apps } =
        to === undefined ? first : await read(ids, to);
      // It is a read of the rules like any other, and what the person sees agrees with the mark.
      if (before && asked === confirmed) {
        await noteRules(before, {
          facts: { ...facts, base: first.facts.base },
          ...{ mayGoRound, turn },
        });
      }
      const after = added(id);
      if (before && !after) throw new Refusal('look again');

      const own = before && asked === confirmed ? before.profile.choices.checks : [];
      const offered = [...new Set([...names, ...own])].sort((one, other) =>
        one.localeCompare(other),
      );
      const release = supposeRelease(facts);
      const key = randomUUID();
      seen.set(key, { kept: { id, nodeId, name }, facts, offered, turn });
      const [oldest] = seen.keys();
      if (seen.size > MOST_SEEN && oldest !== undefined) seen.delete(oldest);
      return {
        seen: key,
        id,
        name,
        facts,
        ...(to === undefined ? {} : { renamed: { from: asked, to } }),
        supposed: {
          base: to ?? facts.defaultBranch,
          ...(release ? { release } : {}),
          names: supposeNames(titles),
        },
        offered,
        apps,
        branches,
        ...(before ? { choices: before.profile.choices } : {}),
        ...(after && asked === confirmed ? changesOf(after) : {}),
      };
    },

    confirm: ({ id, seen: key, choices }) =>
      change((now) => {
        const told = seen.get(key);
        if (
          told?.kept.id !== id ||
          told.facts.base.name !== choices.base ||
          whyNotConfirm(told.facts, choices, told.offered).length > 0
        ) {
          throw new Refusal('look again');
        }
        // A rule that changed while the person was reading was not confirmed.
        const newer = latest.get(id);
        const isNewer = newer && newer.turn > told.turn && newer.facts.base.name === choices.base;
        const ownChecks = now.find((other) => other.id === id)?.ownChecks;
        const one: Kept = {
          ...told.kept,
          ...(ownChecks ? { ownChecks } : {}),
          profile: { facts: told.facts, choices },
          ...(isNewer ? { now: settled(told.facts, newer.facts) } : {}),
        };
        return now.some((other) => other.id === id)
          ? now.map((other) => (other.id === id ? one : other))
          : [...now, one];
      }),

    confirmChecks: (id, ownChecks) =>
      change((now) => {
        if (!now.some((one) => one.id === id)) throw new Refusal('not listed');
        return now.map((one) => (one.id === id ? { ...one, ownChecks } : one));
      }),

    remove: (id) =>
      change((now) => {
        for (const [key, told] of seen) if (told.kept.id === id) seen.delete(key);
        return now.filter((one) => one.id !== id);
      }),
  };
}
