import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FAILURES } from './failures.ts';
import { electronPath } from './open-app.ts';
import { makePaths } from './stand-in/make.ts';

export default async function setup(): Promise<() => Promise<void>> {
  // Asking for the path downloads Electron when it is missing: never inside a test's time.
  electronPath();
  await rm(FAILURES, { recursive: true, force: true });
  const folder = await mkdtemp(join(tmpdir(), 'monster-oven-app-'));
  process.env.APP_TESTS_FOLDER = folder;
  const paths = await makePaths(folder);
  process.env.APP_TESTS_PATH_WITH_GH = paths.with;
  process.env.APP_TESTS_PATH_WITHOUT_GH = paths.without;
  // Once, at the end: Windows holds the files of a process for seconds after its end.
  return () => rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
