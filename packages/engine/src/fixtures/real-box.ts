import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { expect } from 'vitest';
import { createBox, type Box } from '../box.ts';
import { markOf } from '../lead.ts';
import { killChildren } from './child.ts';

/** Of every container, volume and image of the tests, and of none of a person. */
export const PREFIX = 'monster-oven-try';
const run = promisify(execFile);
export const wslc = async (...args: string[]) =>
  (await run('wslc', args, { timeout: 50_000 })).stdout.replaceAll('\0', '');

export interface RealBox {
  readonly folder: string;
  readonly box: Box;
  readonly image: string;
  /** What the names of this app begin with. */
  readonly own: string;
  readonly end: () => Promise<void>;
}

/** The real containers of Windows, with the image made from the files as they are now. */
export async function openRealBox(): Promise<RealBox> {
  const folder = await mkdtemp(join(tmpdir(), 'monster-oven-container-'));
  const box = createBox({
    env: process.env as Record<string, string>,
    cwd: folder,
    prefix: PREFIX,
  });

  async function takeAllAway(): Promise<void> {
    // Also what a run that was killed has left: its data had another folder.
    const named = new RegExp(`(?<="Names?":"/?)${PREFIX}-[0-9a-z-]+`, 'g');
    const containers = await wslc('list', '--all', '--no-trunc', '--format', 'json');
    for (const name of containers.match(named) ?? []) await wslc('remove', '--force', name);
    const volumes = await wslc('volume', 'list', '--format', 'json');
    for (const name of volumes.match(named) ?? []) await wslc('volume', 'remove', name);
  }

  expect(await box.canRun()).toBe(true);
  await takeAllAway();
  expect(await box.prepare()).toBe(true);
  expect(await box.isPrepared()).toBe(true);
  const [name] =
    new RegExp(`${PREFIX}-session[^"]*"[^\\n]*`).exec(await wslc('images', '--format', 'json')) ??
    [];
  const [, tag] = /"Tag":"([0-9a-f]{12})"/.exec(name ?? '') ?? [];
  return {
    folder,
    box,
    image: `${PREFIX}-session:${tag ?? ''}`,
    own: `${PREFIX}-${markOf(folder).slice(0, 12)}`,
    async end() {
      await killChildren();
      await takeAllAway();
      box.close();
      await rm(folder, { recursive: true, force: true });
    },
  };
}
