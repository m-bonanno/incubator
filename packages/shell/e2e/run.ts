import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { electronPath } from './open-app.ts';
import { makePaths } from './stand-in/make.ts';
import { takeTurn, turnName } from './turn.ts';

/** What the apps of one run need, once it is its turn. Gives how to end it, with nothing left. */
export async function beginRun(waiting: () => void): Promise<() => Promise<void>> {
  // Asking for the path downloads Electron when it is missing: never inside a test's time.
  electronPath();
  const leave = await takeTurn(turnName(), waiting);
  const folder = await mkdtemp(join(tmpdir(), 'monster-oven-app-'));
  process.env.APP_TESTS_FOLDER = folder;
  const paths = await makePaths(folder);
  for (const real of (process.env.TRIAL_REAL ?? '').split(' ').filter(Boolean))
    await rm(join(paths.with, `${real}.exe`));
  process.env.APP_TESTS_PATH_WITH_GH = paths.with;
  process.env.APP_TESTS_PATH_WITHOUT_GH = paths.without;
  return async () => {
    leave();
    // Once, at the end: Windows holds the files of a process for seconds after its end.
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  };
}
