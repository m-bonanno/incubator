import { writeSync } from 'node:fs';
import type { Choices } from '@monster-oven/core';
import { createBox } from '../box.ts';
import { createJournal } from '../journal.ts';
import { createTrials } from '../trials.ts';
import { repository } from './made-up-github.ts';
import { pretendAsk } from './pretend-ask.ts';

/** An engine that tries the checks of a repository, to be killed. */
const [dataDir = '', what = ''] = process.argv.slice(2);
const say = (line: string) => writeSync(1, `${line}\n`);

const box = createBox({ env: {}, cwd: dataDir, program: process.execPath });
const journal = createJournal({
  dataDir,
  kinds: { acts: new Set(), decisions: new Map() },
  log: say,
});
const profile = { choices: { base: 'main' } as Choices };
const trials = createTrials({
  gh: { ask: pretendAsk(repository({ id: 7 })), fetch: () => Promise.resolve(Buffer.from('x')) },
  journal,
  box: box.trials,
  sessions: { environment: () => 'ready' },
  repositories: {
    idsOf: () => ({ id: 7, nodeId: 'R_7', name: 'made-up' }),
    confirmChecks: () => Promise.resolve(),
    state: () => ({
      repositories: [{ id: 7, name: 'made-up', profile, ownChecks: ['lint'] } as never],
    }),
  },
});
await journal.start();
say('usable');
if (what === 'try') await trials.begin({ id: 7 });
setInterval(() => {
  const { trial } = trials.state();
  if (trial) say([trial.is, ...trial.steps.map(({ is }) => is)].join(' '));
}, 50);
