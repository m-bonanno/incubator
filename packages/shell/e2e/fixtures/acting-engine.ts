import { writeSync } from 'node:fs';
import { startEngine } from '@monster-oven/engine';
import { createActing, type Acting } from '../../../engine/src/fixtures/made-up-act.ts';
import { noWork } from '../../../engine/src/fixtures/no-work.ts';

/** The real engine with a made-up act. What it does is in the program that a test writes. */
export async function startActingEngine(options: Omit<Acting, 'dataDir'>): Promise<void> {
  const { MONSTER_OVEN_PAGE: pageDir = '', MONSTER_OVEN_DATA: dataDir = '' } = process.env;
  // Not console: what it holds back would be lost at the stop.
  const { journal, acts } = createActing({ ...options, dataDir }, (line) =>
    writeSync(2, `The engine said: ${line}\n`),
  );
  const { port, secret, stopped } = await startEngine({
    pageDir,
    dataDir,
    gh: {
      ask: () => Promise.reject(new Error('made up')),
      fetch: () => Promise.reject(new Error('made up')),
      close: () => undefined,
    },
    work: { ...noWork(journal, dataDir), journal, acts },
    own: [],
  });
  process.parentPort.postMessage({ port, secret });
  await stopped;
  acts.stop();
  process.exit(0);
}
