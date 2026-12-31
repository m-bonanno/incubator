import { COUNTED_EVENTS } from './events.ts';
import type { RequiredCheck } from './profile.ts';

/** One answer on the last commit of a pull request. */
export interface CheckAnswer {
  readonly name: string;
  /** Not there when GitHub does not tell it: a commit status never has one. */
  readonly app?: number;
  /** The run of a workflow that gave it. */
  readonly run?: { readonly workflow: number; readonly event: string; readonly number: number };
  readonly result: 'passed' | 'skipped' | 'failed' | 'pending';
  /** GitHub's own word. */
  readonly word: string;
}

export interface PullChecks {
  readonly list: readonly CheckAnswer[];
  readonly whole: boolean;
  /** GitHub's test merge: checks of its own count in place of those of the last commit. */
  readonly merge: 'none' | 'has checks' | 'not ready';
}

export type WhyUnknown =
  | 'not read'
  | 'not whole'
  | 'merge has checks'
  | 'merge not ready'
  | 'required not told'
  | 'app not told'
  | 'not counted';

export type PullState =
  | { readonly is: 'green'; readonly skipped: readonly string[] }
  | {
      readonly is: 'red';
      readonly failed: readonly { readonly name: string; readonly word: string }[];
    }
  | {
      readonly is: 'waiting';
      readonly running: readonly string[];
      readonly notStarted: readonly string[];
    }
  | { readonly is: 'no required check' }
  | { readonly is: 'unknown'; readonly why: WhyUnknown; readonly names?: readonly string[] };

type Found =
  | 'passed'
  | 'skipped'
  | 'running'
  | 'not started'
  | 'app not told'
  | 'not counted'
  | { readonly failed: string };

const flowOf = ({ run }: CheckAnswer) => run && JSON.stringify([run.workflow, run.event]);
const passed = ({ result }: CheckAnswer) => result === 'passed' || result === 'skipped';

/** Those of the last run of each workflow, for each event that starts it. */
function ofLatestRuns(list: readonly CheckAnswer[]): CheckAnswer[] {
  const latest = new Map<string | undefined, number>();
  for (const answer of list) {
    const flow = flowOf(answer);
    latest.set(flow, Math.max(latest.get(flow) ?? 0, answer.run?.number ?? 0));
  }
  return list.filter((answer) => (answer.run?.number ?? 0) === latest.get(flowOf(answer)));
}

/** A job that waits for another has no answer yet: only the others of its run tell that it will. */
function isStillToCome(name: string, all: readonly CheckAnswer[], latest: readonly CheckAnswer[]) {
  const workflows = new Set(
    all.flatMap((one) => (one.name === name && one.run ? [one.run.workflow] : [])),
  );
  const gave = new Set(latest.filter((one) => one.name === name).map(flowOf));
  return latest.some(
    (one) =>
      one.run !== undefined &&
      workflows.has(one.run.workflow) &&
      one.result === 'pending' &&
      !gave.has(flowOf(one)),
  );
}

function find({ name, app }: RequiredCheck, list: readonly CheckAnswer[]): Found {
  const all = list.filter(({ run }) => !run || COUNTED_EVENTS.has(run.event));
  const latest = ofLatestRuns(all);
  const named = latest.filter((one) => one.name === name);
  const sure = named.filter((one) => app === undefined || one.app === app);
  const unsure = named.filter((one) => app !== undefined && one.app === undefined);

  const failed = sure.find(({ result }) => result === 'failed');
  if (failed) return { failed: failed.word };
  if (sure.some(({ result }) => result === 'pending') || isStillToCome(name, all, latest)) {
    return 'running';
  }
  if (unsure.length > 0 && !(sure.length > 0 && unsure.every(passed))) return 'app not told';
  if (sure.length > 0)
    return sure.some(({ result }) => result === 'skipped') ? 'skipped' : 'passed';
  // GitHub's own setups, such as CodeQL's: its docs do not say whether they count.
  const byItself = list.some((one) => one.name === name && one.run?.event === 'dynamic');
  return byItself ? 'not counted' : 'not started';
}

/** Green only when everything that has to be known for it is known. */
export function pullState(
  required: { readonly list: readonly RequiredCheck[]; readonly whole: boolean },
  checks: PullChecks | undefined,
): PullState {
  if (required.list.length === 0 && required.whole) return { is: 'no required check' };
  if (!checks) return { is: 'unknown', why: 'not read' };
  if (checks.merge === 'has checks') return { is: 'unknown', why: 'merge has checks' };
  if (!checks.whole) return { is: 'unknown', why: 'not whole' };

  const found = required.list.map((one) => ({ name: one.name, is: find(one, checks.list) }));
  const names = (wanted: Found) => [
    ...new Set(found.filter(({ is }) => is === wanted).map(({ name }) => name)),
  ];
  const failed = new Map(
    found.flatMap(({ name, is }) => (typeof is === 'object' ? [[name, is.failed] as const] : [])),
  );
  if (failed.size > 0) {
    return { is: 'red', failed: [...failed].map(([name, word]) => ({ name, word })) };
  }
  const [running, notStarted] = [names('running'), names('not started')];
  if (running.length + notStarted.length > 0) return { is: 'waiting', running, notStarted };
  for (const why of ['app not told', 'not counted'] as const) {
    if (names(why).length > 0) return { is: 'unknown', why, names: names(why) };
  }
  if (!required.whole) return { is: 'unknown', why: 'required not told' };
  if (checks.merge === 'not ready') return { is: 'unknown', why: 'merge not ready' };
  return { is: 'green', skipped: names('skipped') };
}
