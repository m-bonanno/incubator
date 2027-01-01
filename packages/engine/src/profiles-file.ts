import { join } from 'node:path';
import type { Facts, Profile } from '@monster-oven/core';
import { fields, id, isFacts, isProfile, list, text, type Shape } from './shapes.ts';
import { openWhole } from './whole-file.ts';

/** A repository that was added, with the profile that the person confirmed. */
export interface Kept {
  readonly id: number;
  readonly nodeId: string;
  readonly name: string;
  readonly profile: Profile;
  /** The repository's own checks that the person confirmed, in their order. */
  readonly ownChecks?: readonly string[];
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
interface Content {
  readonly version: typeof VERSION;
  readonly repositories: readonly Kept[];
}
const isOurs = fields({
  version: (value) => value === VERSION,
  repositories: list(
    fields(
      { id, nodeId: text, name: text, profile: isProfile },
      { now: isFacts, ownChecks: list(text) },
    ),
  ),
}) as Shape<Content>;

export async function openProfilesFile(dataDir: string): Promise<ProfilesFile> {
  const file = await openWhole(join(dataDir, 'profiles.json'), isOurs, {
    version: VERSION,
    repositories: [],
  });
  return {
    async read() {
      const read = await file.read();
      return read.readable ? { readable: true, repositories: read.content.repositories } : read;
    },
    write: (repositories) => file.write({ version: VERSION, repositories }),
  };
}
