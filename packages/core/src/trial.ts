import type { Failure } from './failure.ts';

/** A script of a repository's `package.json`. */
export interface OwnScript {
  readonly name: string;
  /** What it runs, only to be read. */
  readonly runs: string;
}

/** What a repository has written to check itself, or why Monster Oven cannot try it. */
export type OwnChecks =
  | {
      readonly is: 'there';
      readonly scripts: readonly OwnScript[];
      /** Those that are checks by their name. */
      readonly supposed: readonly string[];
    }
  | { readonly is: 'no branch' | 'not node' | 'no lockfile' | 'not readable' };

/** The names that people give to a check that ends by itself and changes nothing. */
const CHECKS = new Set([
  ...['format:check', 'check', 'lint', 'typecheck', 'type-check', 'build', 'test'],
]);
/** What npm runs by itself. */
const BY_ITSELF = new Set([
  ...['preinstall', 'install', 'postinstall', 'prepublish', 'prepublishOnly', 'publish'],
  ...['postpublish', 'preprepare', 'prepare', 'postprepare', 'prepack', 'pack', 'postpack'],
  ...['preversion', 'version', 'postversion', 'dependencies'],
]);
const NO_TEST = /^echo "Error: no test specified" && exit 1$/;
/** One that begins with `-` would be an option of npm. */
const NAME = /^[^-\s\p{C}][^\s\p{C}]{0,99}$/u;

function scriptsIn(manifest: object): OwnScript[] {
  const { scripts } = manifest as { scripts?: unknown };
  if (typeof scripts !== 'object' || scripts === null) return [];
  const isAround = (name: string) =>
    ['pre', 'post'].some(
      (side) => name.startsWith(side) && Object.hasOwn(scripts, name.slice(side.length)),
    );
  return Object.entries(scripts).flatMap(([name, runs]: [string, unknown]) =>
    typeof runs === 'string' &&
    NAME.test(name) &&
    !BY_ITSELF.has(name) &&
    !isAround(name) &&
    !NO_TEST.test(runs)
      ? [{ name, runs }]
      : [],
  );
}

/** From the names at the root of a branch, if it is there, and its `package.json` if it was read. */
export function ownChecksOf(
  files: readonly string[] | undefined,
  manifest: string | undefined,
): OwnChecks {
  if (!files) return { is: 'no branch' };
  if (!files.includes('package.json')) return { is: 'not node' };
  if (!files.includes('package-lock.json')) return { is: 'no lockfile' };
  let read: unknown;
  try {
    read = JSON.parse(manifest ?? '');
  } catch {
    // Said below.
  }
  if (typeof read !== 'object' || read === null || Array.isArray(read)) {
    return { is: 'not readable' };
  }
  const scripts = scriptsIn(read);
  return {
    is: 'there',
    scripts,
    supposed: scripts.map(({ name }) => name).filter((name) => CHECKS.has(name)),
  };
}

/** One step of a trial, as it really is. */
export interface TrialStep {
  readonly what: 'copy' | 'packages' | 'check';
  /** Of the check. */
  readonly name?: string;
  readonly is:
    | 'waiting'
    | 'running'
    | 'green'
    | 'red'
    /** It had no end within its time. */
    | 'too long'
    | 'stopped'
    /** It did not say how it ended. */
    | 'unclear'
    /** What was before it did not go well. */
    | 'not run';
  /** How long it took, or has taken until now. */
  readonly ms?: number;
  /** The end of what it printed, when it did not go well. */
  readonly printed?: string;
}

/** Why the files of the repository were not copied. */
export type TrialTrouble =
  | { readonly why: 'github'; readonly failure: Failure }
  | {
      readonly why:
        | 'no branch'
        | 'too large'
        /** No `package.json` with its `package-lock.json`. */
        | 'no lockfile'
        /** Some packages do not come from npm's own address. */
        | 'other packages'
        | 'not copied';
    };

/** One run of a repository's own checks, on a copy of its files. */
export interface Trial {
  readonly repository: number;
  readonly base: string;
  /** When it began, in milliseconds. */
  readonly at: number;
  /** What is tried: the base can move meanwhile. */
  readonly commit?: string;
  /** `stopping`: the person asked for it, and something still runs. */
  readonly is: 'running' | 'stopping' | 'over';
  readonly steps: readonly TrialStep[];
  readonly trouble?: TrialTrouble;
}

/** One that the end of the program cut: nothing else is known of it. */
export type CutTrial = Pick<Trial, 'repository' | 'at'>;

export type TrialResult = 'green' | 'red' | 'unclear' | 'stopped' | 'not begun';

/** Undefined until it is over. */
export function resultOf({ is, steps }: Trial): TrialResult | undefined {
  if (is !== 'over') return undefined;
  const has = (...what: TrialStep['is'][]) => steps.some((step) => what.includes(step.is));
  if (has('stopped')) return 'stopped';
  if (steps.some((step) => step.what !== 'check' && step.is !== 'green')) return 'not begun';
  // What is certain is not hidden by what is not.
  if (has('red', 'too long')) return 'red';
  return has('unclear', 'not run') ? 'unclear' : 'green';
}
