/**
 * How a repository calls its branches and its pull requests. `conventional`: each title begins with
 * the type of the change, as in `fix: round the total`, and so does the name of its branch.
 */
export type Names = 'conventional' | 'free';

const TYPED = /^([a-z]+)(?:\([^()]*\))?!?: (\S.*)$/s;
const MOST_WORDS = 40;

/** Whether a pull request is called as its repository calls them. */
export const isNamed = (title: string, names: Names): boolean =>
  names === 'free' ? title !== '' : TYPED.test(title);

/** From the titles of its latest pull requests. */
export function supposeNames(titles: readonly string[]): Names {
  const typed = titles.filter((title) => TYPED.test(title)).length;
  return typed * 2 > titles.length ? 'conventional' : 'free';
}

function wordsOf(title: string): string {
  const all = title
    .normalize('NFKD')
    .replaceAll(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word !== '')
    .join('-');
  if (all.length <= MOST_WORDS) return all;
  const end = all.lastIndexOf('-', MOST_WORDS);
  return all.slice(0, end === -1 ? MOST_WORDS : end);
}

/** With a part of the run's own id in it, so that a branch of that name can only be its own. */
export function branchOf({
  names,
  title,
  number,
  run,
}: {
  readonly names: Names;
  /** Of the pull request. */
  readonly title: string;
  /** Of the issue. */
  readonly number: number;
  readonly run: string;
}): string {
  const typed = names === 'conventional' ? TYPED.exec(title) : null;
  const [, type, rest = ''] = typed ?? [];
  const words = [number, wordsOf(type === undefined ? title : rest), run.slice(0, 8)];
  const name = words.filter((word) => word !== '').join('-');
  return type === undefined ? name : `${type}/${name}`;
}
