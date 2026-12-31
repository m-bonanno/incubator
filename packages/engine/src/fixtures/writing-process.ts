import { writeSync } from 'node:fs';
import { createJournal } from '../journal.ts';
import { begin, end, kinds, thing } from './entries.ts';

const [dataDir = ''] = process.argv.slice(2);
const journal = createJournal({ dataDir, kinds });
await journal.start();

// Not process.stdout, which on Windows waits for a pause that never comes.
for (let n = 1; ; n++) {
  if (journal.write(begin(n, thing(n))).written) writeSync(1, `begin ${String(n)}\n`);
  if (journal.write(end(n)).written) writeSync(1, `end ${String(n)}\n`);
}
