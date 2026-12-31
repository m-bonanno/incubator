import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { electronPath } from './open-app.ts';

export default async function setup(): Promise<() => Promise<void>> {
  // Asking for the path downloads Electron when it is missing: never inside a test's time.
  electronPath();
  const folder = await mkdtemp(join(tmpdir(), 'monster-oven-app-'));
  process.env.APP_TESTS_FOLDER = folder;
  // Once, at the end: Windows holds the files of a process for seconds after its end.
  return () => rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
