export type Step = 'pending' | 'in_progress' | 'completed';

export type PlanChange =
  | { readonly kind: 'list'; readonly steps: readonly Step[] }
  | { readonly kind: 'advance' }
  | { readonly kind: 'mark'; readonly done?: readonly number[]; readonly start?: number }
  | { readonly kind: 'wrap-up' };

function advanced(steps: readonly Step[]): Step[] {
  const current = steps.indexOf('in_progress');
  const next = steps.indexOf('pending');
  return steps.map((step, i) => {
    if (i === current) return 'completed';
    return i === next ? 'in_progress' : step;
  });
}

export function stepsAfter(
  steps: readonly Step[] | undefined,
  change: PlanChange,
): Step[] | undefined {
  if (change.kind === 'list') return [...change.steps];
  if (steps === undefined) return undefined;
  if (change.kind === 'advance') return advanced(steps);
  if (change.kind === 'wrap-up') return steps.map(() => 'completed');
  return steps.map((step, i) => {
    if (change.start === i + 1) return 'in_progress';
    return change.done?.includes(i + 1) ? 'completed' : step;
  });
}

interface Count {
  readonly done: number;
  readonly total: number;
}

export type Progress = Count & { readonly of: 'steps' | 'checks' };

/** Steps or checks that were counted, never a share of time: undefined when neither is known. */
export function progressOf(work: {
  readonly steps?: readonly Step[];
  readonly checks?: Count;
}): Progress | undefined {
  if (work.checks && work.checks.total > 0) return { of: 'checks', ...work.checks };
  if (!work.steps || work.steps.length === 0) return undefined;
  const done = work.steps.filter((step) => step === 'completed').length;
  return { of: 'steps', done, total: work.steps.length };
}
