import { writeSync } from 'node:fs';
import type { Thing } from '@monster-oven/core';
import { createActs, type ActKind, type Asked, type Did } from '../acts.ts';
import { createJournal, realFiles } from '../journal.ts';
import { kinds } from './entries.ts';

/** Where it stops for good, to be killed there. */
export type Stop = 'begin' | 'do' | 'end' | 'none';

const [dataDir = '', url = '', quietMs = '', stop = 'none'] = process.argv.slice(2);

// Not process.stdout: what it holds back would be lost at the stop.
const say = (line: string) => writeSync(1, `${line}\n`);

function stopHere(): void {
  say('stopped');
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
}

async function askWorld<Answer>(path: string, values: Record<string, string>): Promise<Answer> {
  const query = new URLSearchParams(values).toString();
  const answer = await fetch(`${url}/${path}?${query}`, { signal: AbortSignal.timeout(20_000) });
  return (await answer.json()) as Answer;
}

const kind: ActKind<{ on: Thing; decision: string }> = {
  name: 'first',
  after: 'yes',
  on: ({ on }) => on,
  inputOf: ({ on, decision }) => ({ on, decision }),
  stillMeant: () => Promise.resolve(true),
  do: ({ decision }, act) => {
    if (stop === 'do') stopHere();
    return askWorld<Did>('do', { act, decision });
  },
  ask: ({ act }) => askWorld<Asked>('ask', { act }),
};

const journal = createJournal({
  dataDir,
  kinds,
  log: say,
  files: {
    ...realFiles,
    write: (file, data, ...where) => {
      if (data.includes(`"entry":"${stop}"`)) stopHere();
      const written = realFiles.write(file, data, ...where);
      const [, entry] = /"entry":"(\w+)"/.exec(data.toString('latin1')) ?? [];
      if (entry !== undefined) say(entry);
      return written;
    },
  },
});
createActs({ journal, kinds: [kind], quietMs: Number(quietMs), log: say });
journal.onUsable(() => say('usable'));
await journal.start();
