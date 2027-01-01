import { facts } from '../../../core/src/fixtures/facts.ts';
import { openProfilesFile, type Kept } from '../profiles-file.ts';

/** A list of about a megabyte, all of one letter: a mix of two would show. */
export function large(letter: string): Kept[] {
  return Array.from({ length: 200 }, (_, index) => ({
    id: index + 1,
    nodeId: `R_${String(index + 1)}`,
    name: letter.repeat(4_000),
    profile: {
      facts: facts(),
      choices: { base: letter, way: 'squash', checks: [], release: { how: 'never' } },
    },
  }));
}

// Run as a program, it writes the two lists in turn until it is killed.
if (import.meta.main) {
  const file = await openProfilesFile(process.argv[2] ?? '');
  await file.write(large('a'));
  for (;;) {
    process.stdout.write('a');
    await file.write(large('b'));
    process.stdout.write('b');
    await file.write(large('a'));
  }
}
