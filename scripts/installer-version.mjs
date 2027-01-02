const DESCRIBED = /^v(\d+)\.(\d+)\.(\d+)(-[0-9a-z.-]+?)?-(\d+)-g[0-9a-f]+$/;

/**
 * The version of an app made from a commit, by what `git describe --long --dirty` says of it. It
 * comes after the release before it and before the one that follows, so that the next is an update.
 */
export function installerVersion(described) {
  if (described.endsWith('-dirty'))
    throw new Error('There are changes that are not committed: commit them, or give a --version');
  const [, major, minor, patch, beta, commits] = DESCRIBED.exec(described) ?? [];
  if (major === undefined) throw new Error(`No release in "${described}"`);
  const release = `${major}.${minor}.${patch}${beta ?? ''}`;
  if (commits === '0') return release;
  return beta ? `${release}.${commits}` : `${major}.${minor}.${Number(patch) + 1}-0.${commits}`;
}
