import { readFileSync } from 'node:fs';

const NPM = 'https://registry.npmjs.org/';
/** Where a package comes from: in the oldest files, for a git one, it is in the place of the version. */
const PLACES = new Set(['resolved', 'version']);

const isNear = (place: string) =>
  place.startsWith(NPM) || /^(?:file|npm):/.test(place) || !/^[a-z+]+:/i.test(place);

/** Whether each package comes from npm's own address, or is in the repository already. */
export function isAllFromNpm(lock: unknown): boolean {
  if (typeof lock !== 'object' || lock === null) return true;
  return Object.entries(lock).every(([name, value]) =>
    typeof value === 'string' ? !PLACES.has(name) || isNear(value) : isAllFromNpm(value),
  );
}

/** One that cannot be read says nothing of addresses: npm refuses it, and tells what is wrong. */
export function isToAsk(text: string): boolean {
  let lock: unknown;
  try {
    lock = JSON.parse(text);
  } catch {
    return true;
  }
  return isAllFromNpm(lock);
}

if (import.meta.main) {
  process.exitCode = isToAsk(readFileSync('package-lock.json', 'utf8')) ? 0 : 1;
}
