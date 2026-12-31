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
