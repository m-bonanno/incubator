import { writeSync } from 'node:fs';
import { createActing, type Stop } from './made-up-act.ts';

const [dataDir = '', url = '', quietMs = '', stop] = process.argv.slice(2);

// Not process.stdout: what it holds back would be lost at the stop.
const { journal } = createActing(
  { dataDir, url, quietMs: Number(quietMs), stop: stop as Stop },
  (line) => writeSync(1, `${line}\n`),
);
await journal.start();
