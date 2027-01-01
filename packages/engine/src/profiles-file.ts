import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { Facts, Profile } from '@monster-oven/core';
import { fields, id, isFacts, isProfile, list, text } from './shapes.ts';
import { codeOf, nextOf, writeWhole } from './whole-file.ts';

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

export async function openProfilesFile(dataDir: string): Promise<ProfilesFile> {
  const path = join(dataDir, 'profiles.json');
  // Left by a crash: it was never confirmed, and could hold a profile that was taken off.
  await rm(nextOf(path), { force: true });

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
      const written = last.then(() => writeWhole(path, { version: VERSION, repositories }));
      last = written.catch(() => undefined);
      return written;
    },
  };
}
