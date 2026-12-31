/** Whether the journal can be used, and if not why. */
export type JournalState = 'usable' | 'damaged' | 'newer' | 'unavailable' | 'led elsewhere';

/** GitHub's number, or a UUID made by the program or by Claude Code. Never a name or a path. */
export type Id = number | string;

const WHATS = ['issue', 'pull', 'session', 'worktree', 'task', 'group', 'check'] as const;

/** What an act or a decision is on. `repository` is GitHub's number for it. */
export interface Thing {
  readonly repository: number;
  readonly what: (typeof WHATS)[number];
  readonly id: Id;
  /** Of a check, and only of a check. */
  readonly run?: Id;
}

/** What an act made, to find it again. */
export interface Found {
  readonly issue?: Id;
  readonly pull?: Id;
  readonly run?: Id;
  readonly session?: Id;
  readonly commit?: string;
}

const REASONS = ['refused', 'moved'] as const;
/** `moved`: the commit is no longer the one there. */
export type Reason = (typeof REASONS)[number];

export type DecisionField = 'size' | 'place' | 'commit' | 'text';

export interface Kinds {
  readonly acts: ReadonlySet<string>;
  /** Each kind of decision with the fields that it has. */
  readonly decisions: ReadonlyMap<string, readonly DecisionField[]>;
}

export interface Begin {
  readonly entry: 'begin';
  readonly act: string;
  readonly kind: string;
  readonly on: Thing;
  /** The decision that the act follows. */
  readonly for?: string;
}

export interface End {
  readonly entry: 'end';
  readonly act: string;
  readonly outcome: 'done' | 'failed' | 'interrupted';
  readonly by: 'program' | 'world' | 'owner';
  readonly reason?: Reason;
  readonly found?: Found;
}

/** The world said something else than an act that had ended. */
export interface World {
  readonly entry: 'world';
  readonly act: string;
  readonly happened: boolean;
  readonly found?: Found;
}

export interface Decision {
  readonly entry: 'decision';
  readonly decision: string;
  readonly kind: string;
  readonly on: Thing;
  readonly size?: 'full' | 'short';
  readonly place?: number;
  readonly commit?: string;
  /** A fingerprint of the text, never the text. */
  readonly text?: string;
}

/** An act of this kind can never follow this decision any more. */
export interface Void {
  readonly entry: 'void';
  readonly decision: string;
  readonly kind: string;
}

export interface Question {
  readonly entry: 'question';
  readonly question: string;
  readonly session: Id;
  readonly state: 'open' | 'closed';
}

/** A failed attempt at a piece of work. */
export interface Attempt {
  readonly entry: 'attempt';
  readonly on: Thing;
  readonly session?: Id;
}

/** What is written, before the journal says when. */
export type Said = Begin | End | World | Decision | Void | Question | Attempt;

interface Stamp {
  readonly v: 1;
  readonly at: string;
}
export type Entry = Said & Stamp;

type Fits = (value: unknown) => boolean;

const matches =
  (form: RegExp): Fits =>
  (value) =>
    typeof value === 'string' && form.test(value);
const among =
  (values: readonly unknown[]): Fits =>
  (value) =>
    values.includes(value);

const isUuid = matches(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/);
const isNumber: Fits = (value) => Number.isSafeInteger(value) && (value as number) > 0;
const isId: Fits = (value) => isNumber(value) || isUuid(value);
const isCommit = matches(/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/);
const isTime: Fits = (value) => {
  if (typeof value !== 'string') return false;
  const time = new Date(value);
  return !Number.isNaN(time.getTime()) && time.toISOString() === value;
};

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isThing: Fits = (value) => {
  if (!isRecord(value)) return false;
  const { repository, what, id, run, ...others } = value;
  if (Object.keys(others).length > 0) return false;
  if (!isNumber(repository) || !among(WHATS)(what) || !isId(id)) return false;
  return what === 'check' ? isId(run) : !('run' in value);
};

const FOUND: Readonly<Record<keyof Found, Fits>> = {
  issue: isId,
  pull: isId,
  run: isId,
  session: isId,
  commit: isCommit,
};
const isFound: Fits = (value) =>
  isRecord(value) &&
  Object.keys(value).length > 0 &&
  Object.entries(value).every(
    ([name, one]) => Object.hasOwn(FOUND, name) && FOUND[name as keyof Found](one),
  );

const DECISION_FIELDS: Readonly<Record<DecisionField, Fits>> = {
  size: among(['full', 'short']),
  place: (value) => value === 0 || isNumber(value),
  commit: isCommit,
  text: matches(/^[0-9a-f]{64}$/),
};

interface Form {
  readonly needs: Readonly<Record<string, Fits>>;
  readonly mayHave?: Readonly<Record<string, Fits>>;
}

/** The fields of an entry, in the order in which they are looked at. */
function formOf(value: Readonly<Record<string, unknown>>, kinds: Kinds): Form | undefined {
  const isAct: Fits = (kind) => typeof kind === 'string' && kinds.acts.has(kind);
  switch (value.entry) {
    case 'begin':
      return { needs: { act: isUuid, kind: isAct, on: isThing }, mayHave: { for: isUuid } };
    case 'end': {
      const needs = {
        act: isUuid,
        outcome: among(['done', 'failed', 'interrupted']),
        by: among(['program', 'world', 'owner']),
      };
      if (value.outcome === 'failed') return { needs: { ...needs, reason: among(REASONS) } };
      return value.outcome === 'done' ? { needs, mayHave: { found: isFound } } : { needs };
    }
    case 'world':
      return {
        needs: { act: isUuid, happened: among([true, false]) },
        mayHave: { found: isFound },
      };
    case 'decision': {
      const fields = kinds.decisions.get(value.kind as string);
      const own = (fields ?? []).map((name) => [name, DECISION_FIELDS[name]] as const);
      return {
        needs: {
          decision: isUuid,
          kind: () => fields !== undefined,
          on: isThing,
          ...Object.fromEntries(own),
        },
      };
    }
    case 'void':
      return { needs: { decision: isUuid, kind: isAct } };
    case 'question':
      return { needs: { question: isUuid, session: isId, state: among(['open', 'closed']) } };
    case 'attempt':
      return { needs: { on: isThing }, mayHave: { session: isId } };
    default:
      return undefined;
  }
}

const NAMES: ReadonlySet<string> = new Set([
  ...['v', 'at', 'entry', 'act', 'kind', 'on', 'for', 'outcome', 'by', 'reason', 'found'],
  ...['happened', 'decision', 'size', 'place', 'commit', 'text', 'question', 'session', 'state'],
]);

/**
 * The entry itself, or the field for which it is refused. A name that came from outside is never
 * told, nor is a value: what is refused can end in the log.
 */
export function checkEntry(value: unknown, kinds: Kinds): Entry | { readonly refused: string } {
  if (!isRecord(value)) return { refused: 'entry' };
  if (value.v !== 1) return { refused: 'v' };
  if (!isTime(value.at)) return { refused: 'at' };
  const form = formOf(value, kinds);
  if (!form) return { refused: 'entry' };

  const { needs, mayHave = {} } = form;
  for (const [name, fits] of Object.entries(needs)) {
    if (!fits(value[name])) return { refused: name };
  }
  for (const [name, one] of Object.entries(value)) {
    if (name === 'v' || name === 'at' || name === 'entry' || Object.hasOwn(needs, name)) continue;
    if (Object.hasOwn(mayHave, name) && mayHave[name]?.(one)) continue;
    return { refused: NAMES.has(name) ? name : 'another field' };
  }
  return value as unknown as Entry;
}

/** One text for one thing. Two runs of one check are the same thing. */
export function thingKey({ repository, what, id }: Thing): string {
  return `${String(repository)}/${what}/${String(id)}`;
}

/** An act that follows a decision, as far as the journal knows. */
export interface ActFor {
  readonly act: string;
  readonly kind: string;
  readonly outcome: 'open' | End['outcome'];
  /** Also when the world said later that it is not there. */
  readonly everHappened: boolean;
  readonly found: Found | undefined;
}

/** What follows from the entries, taken in their order. Times are never compared. */
export interface Memory {
  /** Whether the entry makes sense after those before it. Nothing changes. */
  readonly canTake: (entry: Said) => boolean;
  readonly take: (entry: Entry) => boolean;
  readonly open: () => readonly (Begin & Stamp)[];
  /** Whether an act happened. Undefined when it is open, or not known. */
  readonly lastSaid: (act: string) => boolean | undefined;
  readonly decisions: () => readonly (Decision & Stamp)[];
  readonly hasDecision: (decision: string) => boolean;
  readonly actsFor: (decision: string) => readonly ActFor[];
  readonly isVoid: (decision: string, kind: string) => boolean;
  readonly questions: () => readonly (Question & Stamp)[];
  /** How many attempts failed. */
  readonly attempts: (thing: Thing) => number;
}

interface KnownAct {
  readonly begin: Begin & Stamp;
  outcome: ActFor['outcome'];
  happened: boolean | undefined;
  everHappened: boolean;
  found: Found | undefined;
}

export function createMemory(): Memory {
  const acts = new Map<string, KnownAct>();
  const open = new Map<string, Begin & Stamp>();
  const decisions = new Map<string, Decision & Stamp>();
  const following = new Map<string, KnownAct[]>();
  const voids = new Set<string>();
  const questions = new Map<string, Question & Stamp>();
  const attempts = new Map<string, number>();

  const voidKey = (decision: string, kind: string) => `${decision}/${kind}`;

  function canTake(entry: Said): boolean {
    switch (entry.entry) {
      case 'begin':
        return !acts.has(entry.act) && (entry.for === undefined || decisions.has(entry.for));
      case 'end':
        return open.has(entry.act);
      case 'world':
        return acts.has(entry.act) && !open.has(entry.act);
      case 'decision':
        return !decisions.has(entry.decision);
      case 'void':
        return decisions.has(entry.decision) && !voids.has(voidKey(entry.decision, entry.kind));
      case 'question':
        return entry.state === 'open'
          ? !questions.has(entry.question)
          : questions.get(entry.question)?.state === 'open';
      case 'attempt':
        return true;
    }
  }

  function begin(entry: Begin & Stamp): void {
    const act: KnownAct = {
      begin: entry,
      outcome: 'open',
      happened: undefined,
      everHappened: false,
      found: undefined,
    };
    acts.set(entry.act, act);
    open.set(entry.act, entry);
    if (entry.for === undefined) return;
    const others = following.get(entry.for);
    if (others) others.push(act);
    else following.set(entry.for, [act]);
  }

  function learn(id: string, happened: boolean, found: Found | undefined): void {
    const act = acts.get(id);
    if (!act) return;
    act.happened = happened;
    act.everHappened ||= happened;
    act.found = found ?? act.found;
  }

  function take(entry: Entry): boolean {
    if (!canTake(entry)) return false;
    switch (entry.entry) {
      case 'begin':
        begin(entry);
        break;
      case 'end': {
        const act = acts.get(entry.act);
        if (act) act.outcome = entry.outcome;
        open.delete(entry.act);
        learn(entry.act, entry.outcome === 'done', entry.found);
        break;
      }
      case 'world':
        learn(entry.act, entry.happened, entry.found);
        break;
      case 'decision':
        decisions.set(entry.decision, entry);
        break;
      case 'void':
        voids.add(voidKey(entry.decision, entry.kind));
        break;
      case 'question':
        questions.set(entry.question, entry);
        break;
      case 'attempt': {
        const key = thingKey(entry.on);
        attempts.set(key, (attempts.get(key) ?? 0) + 1);
      }
    }
    return true;
  }

  return {
    canTake,
    take,
    open: () => [...open.values()],
    lastSaid: (act) => acts.get(act)?.happened,
    decisions: () => [...decisions.values()],
    hasDecision: (decision) => decisions.has(decision),
    actsFor: (decision) =>
      (following.get(decision) ?? []).map(({ begin: { act, kind }, ...known }) => ({
        act,
        kind,
        outcome: known.outcome,
        everHappened: known.everHappened,
        found: known.found,
      })),
    isVoid: (decision, kind) => voids.has(voidKey(decision, kind)),
    questions: () => [...questions.values()].filter(({ state }) => state === 'open'),
    attempts: (thing) => attempts.get(thingKey(thing)) ?? 0,
  };
}
