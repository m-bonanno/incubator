import { workflowsOn, type Facts, type Release, type Workflow } from './profile.ts';

/** The words that say that something releases, also inside a longer one. */
export const RELEASE_WORDS = /release|publish|deploy/i;

const fileOf = ({ path }: Workflow) => path.slice(path.lastIndexOf('/') + 1);

/** The paths of all that can make a release: what is off cannot. */
export function canRelease(facts: Facts): ReadonlySet<string> {
  const flows = workflowsOn(facts).filter(({ sign }) => sign);
  return new Set([...flows.map(({ path }) => path), ...facts.releaseFiles]);
}

/** Undefined when the workflows are not told: then there is nothing to suppose it from. */
export function supposeRelease(facts: Facts): Release | undefined {
  if (!facts.workflows.told) return undefined;
  const byItself = workflowsOn(facts).filter(({ sign, afterMerge }) => sign && afterMerge);
  const named = byItself.find((one) => RELEASE_WORDS.test(`${one.name} ${fileOf(one)}`));
  const first = named ?? byItself[0];
  if (first) return { how: 'by itself', workflow: first.path };
  const signs =
    facts.workflows.value.some(({ sign }) => sign) ||
    facts.releaseFiles.length > 0 ||
    facts.tags > 0 ||
    facts.releases > 0;
  return { how: signs ? 'by hand' : 'never' };
}

/** A tag of GitHub with a number in it. */
export interface Version {
  readonly name: string;
  readonly url: string;
  /** When it came out, in milliseconds. Not there when the tag has no release. */
  readonly at?: number;
}

/** As semantic versions have it: only those who ask for it get it. Before the numbers is a name. */
export const isBeta = (name: string): boolean => /\d\.\d+-/.test(name);

/** What GitHub tells of the release of one commit. */
export interface ToldRelease {
  /** The first one that holds it. */
  readonly version?: Version | undefined;
  /** When the commit of its tag was made: also where no release on GitHub says when it came out. */
  readonly tagCommitAt?: number | undefined;
  /** The one that the merge started, of the workflow in the profile. */
  readonly run?:
    | {
        /** `skipped`: it can be that of another change, which began on the same commit. */
        readonly is: 'running' | 'ended' | 'failed' | 'cancelled' | 'skipped';
        readonly url: string;
        /** In milliseconds. */
        readonly began: number;
        /** When it last changed: the end, for one that is over. */
        readonly ended: number;
      }
    | undefined;
  /** No run was left out: one that is not there is not there. */
  readonly whole: boolean;
  /** Without it, that no version holds it is not known. */
  readonly versionKnown: boolean;
}

export type ReleaseState =
  | {
      readonly is: 'out';
      readonly version: Version;
      /** Its own release failed, and a later one brought it out. */
      readonly hadFailed?: true;
      /** It came out while its own release was at work. */
      readonly byItsRun?: true;
    }
  | { readonly is: 'at work'; readonly url: string; readonly since: number }
  /** `version`: its tag was there already, and what had to follow is not known to have been done. */
  | {
      readonly is: 'failed';
      readonly url: string;
      readonly at: number;
      readonly version?: Version;
    }
  /** `nothing`: it ended, and no version holds the change. */
  | { readonly is: 'cancelled' | 'nothing'; readonly url: string }
  | { readonly is: 'not started' | 'by hand' | 'never' | 'not known' };

/** A tag says it, and not the run of the change: a later release can hold one that failed. */
export function releaseOf(
  release: Release,
  { version, tagCommitAt, run, whole, versionKnown }: ToldRelease,
): ReleaseState {
  if (version) {
    const { at } = version;
    const isLater = run !== undefined && at !== undefined && at > run.ended;
    if (run?.is === 'failed') {
      // The commit of a tag says it too: one on the change itself is from before its run.
      if ((at ?? tagCommitAt ?? 0) > run.ended) return { is: 'out', version, hadFailed: true };
      return { is: 'failed', url: run.url, at: run.ended, version };
    }
    const byItsRun =
      run !== undefined &&
      at !== undefined &&
      at >= run.began &&
      (run.is === 'running' || !isLater);
    return { is: 'out', version, ...(byItsRun && { byItsRun }) };
  }
  if (run?.is === 'running') return { is: 'at work', url: run.url, since: run.began };
  if (!versionKnown) return { is: 'not known' };
  if (release.how !== 'by itself') return { is: release.how };
  if (run?.is === 'failed') return { is: 'failed', url: run.url, at: run.ended };
  if (run?.is === 'cancelled') return { is: 'cancelled', url: run.url };
  if (!whole || run?.is === 'skipped') return { is: 'not known' };
  return run ? { is: 'nothing', url: run.url } : { is: 'not started' };
}

/**
 * What comes out of the branch of these. What holds one of them can be of another branch, so what
 * the own release of a change made comes first. After it only a beta says something: a version for
 * everybody holds what was in the betas too.
 */
export function makesOf(
  merged: readonly { readonly release: ReleaseState }[],
): 'beta' | 'version' | undefined {
  const named = merged.flatMap(({ release }) =>
    (release.is === 'out' || release.is === 'failed') && release.version
      ? [{ beta: isBeta(release.version.name), own: 'byItsRun' in release }]
      : [],
  );
  if (named.some(({ beta, own }) => own && beta)) return 'beta';
  if (named.some(({ own }) => own)) return 'version';
  return named.some(({ beta }) => beta) ? 'beta' : undefined;
}

const SEMANTIC_RELEASE = /^(?:\.releaserc(?:\..+)?|release\.config\..+)$/;
const TITLE = /^(?<type>[a-z]+)(?:\([^)]*\))?(?<breaking>!)?: /;
/** Those of semantic-release, when the repository has none of its own. */
const RELEASES: ReadonlySet<string | undefined> = new Set(['feat', 'fix', 'perf', 'revert']);

export type ComesOut = 'beta' | 'version' | 'nothing' | 'by hand' | 'never' | 'not known';

/**
 * What a merge usually brings out. Only semantic-release tells it before, by the title that the
 * commit will have; a repository can have rules of its own, so the page never says that it is sure.
 */
export function comesOut(
  release: Release,
  {
    releaseFiles,
    title,
    makes,
  }: {
    readonly releaseFiles: readonly string[];
    /** Not there when the merge keeps the commits as they are. */
    readonly title: string | undefined;
    /** What comes out of the branch, by `makesOf`. */
    readonly makes: 'beta' | 'version' | undefined;
  },
): ComesOut {
  if (release.how !== 'by itself') return release.how;
  const { type, breaking } = TITLE.exec(title ?? '')?.groups ?? {};
  if (type === undefined || !releaseFiles.some((file) => SEMANTIC_RELEASE.test(file))) {
    return 'not known';
  }
  if (breaking === undefined && !RELEASES.has(type)) return 'nothing';
  return makes ?? 'not known';
}
