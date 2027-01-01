import { existsSync, readFileSync } from 'node:fs';

/** Those that npm reads, the first one before the other. */
const LISTS = ['npm-shrinkwrap.json', 'package-lock.json'];
const NPM = 'https://registry.npmjs.org/';
const VERSION = /^(?:npm:.+@)?\d+\.\d+\.\d+(?:[-+][\w.+-]+)?$/;

interface Entry {
  readonly version?: unknown;
  readonly resolved?: unknown;
  readonly link?: unknown;
  readonly packages?: unknown;
  readonly dependencies?: unknown;
}

const isEntry = (value: unknown): value is Entry => typeof value === 'object' && value !== null;
const entriesOf = (value: unknown) => (isEntry(value) ? Object.values(value).filter(isEntry) : []);

/** Of npm's own address, or in the repository. Without one, npm asks its own address. */
const isKnown = (place: unknown) =>
  place === undefined ||
  (typeof place === 'string' && (place.startsWith(NPM) || place.startsWith('file:')));

/** That of a link is a folder, whatever it looks like. Without one, npm takes an address in the version. */
const isNewKnown = ({ version, resolved, link }: Entry): boolean =>
  link === true ||
  (isKnown(resolved) &&
    (resolved !== undefined || typeof version !== 'string' || !/[:/]/.test(version)));

/** In the oldest files a package is inside another, and its address can be in place of its version. */
const isOldKnown = ({ version, resolved, dependencies }: Entry): boolean =>
  (isKnown(version) || (typeof version === 'string' && VERSION.test(version))) &&
  isKnown(resolved) &&
  entriesOf(dependencies).every(isOldKnown);

/** Whether each package comes from npm's own address, or is in the repository already. */
export function isAllFromNpm(lock: unknown): boolean {
  if (!isEntry(lock)) return true;
  return (
    entriesOf(lock.packages).every(isNewKnown) && entriesOf(lock.dependencies).every(isOldKnown)
  );
}

/** One that cannot be read says nothing of addresses: npm tells what is wrong. */
export function isToAsk(text: string): boolean {
  let lock: unknown;
  try {
    lock = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return true;
  }
  return isAllFromNpm(lock);
}

if (import.meta.main) {
  const there = LISTS.filter((name) => existsSync(name));
  process.exitCode = there.every((name) => isToAsk(readFileSync(name, 'utf8'))) ? 0 : 1;
}
