import { NO_ORDER, openNextFile, type KeptOrder } from '../next-file.ts';

/** An order of about a megabyte, all of one letter: a mix of two would show. */
export const large = (letter: string): KeptOrder => ({
  ...NO_ORDER,
  next: Array.from({ length: 20 }, (_, at) => ({
    ...{ repository: 7, number: at + 1, nodeId: letter, title: letter, url: letter },
    ...{ body: letter.repeat(50_000), size: 'full', mine: true },
  })),
});

// Run as a program, it writes the two orders in turn until it is killed.
if (import.meta.main) {
  const file = await openNextFile(process.argv[2] ?? '');
  await file.write(large('a'));
  for (;;) {
    process.stdout.write('a');
    await file.write(large('b'));
    process.stdout.write('b');
    await file.write(large('a'));
  }
}
