import { open, readFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import type { Facts, Profile } from '@monster-oven/core';
import { fields, id, isFacts, isProfile, list, text } from './shapes.ts';

/** A repository that was added, with the profile that the person confirmed. */
export interface Kept {
  readonly id: number;
  readonly nodeId: string;
  readonly name: string;
  readonly profile: Profile;
  /** What GitHub said last, as `settled` gives it. Not there until it was read once. */
  readonly now?: Facts;
}

export type Read =
  | { readonly readable: true; readonly repositories: readonly Kept[] }
  | { readonly readable: false; readonly path: string };

export interface ProfilesFile {
  read(): Promise<Read>;
  /** The old list or the new one is on the disk, whole, whenever the process ends. */
  write(repositories: readonly Kept[]): Promise<void>;
}

const VERSION = 1;
const isOurs = fields({
  version: (value) => value === VERSION,
  repositories: list(
    fields({ id, nodeId: text, name: text, profile: isProfile }, { now: isFacts }),
  ),
}) as (value: unknown) => value is { readonly repositories: readonly Kept[] };

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code ?? '';

/** On Windows an antivirus that reads the file can have the rename refused for a moment. */
async function renameSoon(from: string, to: string): Promise<void> {
  for (let left = 10; ; left -= 1) {
    try {
      await rename(from, to);
      return;
    } catch (error) {
      if (left === 0 || !['EPERM', 'EACCES', 'EBUSY'].includes(codeOf(error))) throw error;
      await wait(100);
    }
  }
}

export async function openProfilesFile(dataDir: string): Promise<ProfilesFile> {
  const path = join(dataDir, 'profiles.json');
  const next = `${path}.new`;
  // Left by a crash: it was never confirmed, and could hold a profile that was taken off.
  await rm(next, { force: true });

  async function writeNow(repositories: readonly Kept[]): Promise<void> {
    try {
      const file = await open(next, 'w');
      try {
        await file.writeFile(JSON.stringify({ version: VERSION, repositories }));
        await file.sync();
      } finally {
        await file.close();
      }
      await renameSoon(next, path);
    } catch (error) {
      await rm(next, { force: true });
      throw error;
    }
  }

  let last: Promise<unknown> = Promise.resolve();
  return {
    async read() {
      try {
        const content: unknown = JSON.parse(await readFile(path, 'utf8'));
        if (isOurs(content)) return { readable: true, repositories: content.repositories };
      } catch (error) {
        if (codeOf(error) === 'ENOENT') return { readable: true, repositories: [] };
      }
      return { readable: false, path };
    },
    write(repositories) {
      const written = last.then(() => writeNow(repositories));
      last = written.catch(() => undefined);
      return written;
    },
  };
}
