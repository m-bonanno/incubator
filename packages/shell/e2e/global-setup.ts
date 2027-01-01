import { rm } from 'node:fs/promises';
import { FAILURES } from './failures.ts';
import { beginRun } from './run.ts';

export default async function setup(): Promise<() => Promise<void>> {
  const end = await beginRun(() => {
    console.warn('A real app is in use on this computer: waiting for the turn');
  });
  await rm(FAILURES, { recursive: true, force: true });
  return end;
}
